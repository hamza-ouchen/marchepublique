"""Extract portal ZIPs saved in documents_offres_aomaroc/a_telecharger.

DB-only ingestion. Uses a process pool for PDF text extraction so the local
4-core machine can make progress while the download worker is still running.
"""
from __future__ import annotations

import json
import os
import re
import sys
import threading
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DOWNLOAD_DIR = ROOT / "documents_offres_aomaroc" / "a_telecharger"
STATE_FILE = ROOT / "portal-documents" / "download-extraction-state.json"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "04-langgraph"))
sys.path.insert(0, str(ROOT / "04-langgraph" / "inspecteur"))

from a2a_env import charger_env  # noqa: E402

charger_env()
os.environ["SOU9NA_OCR"] = "0"

import cps_extract  # noqa: E402
import cps_ingest  # noqa: E402
import db_cps  # noqa: E402
from inspecteur import cps_dce  # noqa: E402
from portal_documents_worker import apply_fields  # noqa: E402

MAX_PDF_BYTES = cps_ingest.MAX_PDF_BYTES
_STATE_LOCK = threading.Lock()


def extract_task(pdf_bytes: bytes) -> dict:
    info = cps_extract.extract_text(pdf_bytes)
    return {"info": info, "sections": cps_extract.split_into_sections(info["text"])}


def load_state() -> dict:
    if STATE_FILE.exists():
        try:
            return json.loads(STATE_FILE.read_text(encoding="utf8"))
        except Exception:
            pass
    return {"done": {}, "stats": {"zips": 0, "documents": 0, "scanned": 0,
                                  "sections": 0, "characters": 0, "failed": 0}}


def save_state(state: dict) -> None:
    with _STATE_LOCK:
        STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(state, ensure_ascii=False, indent=1)
        for attempt in range(6):
            try:
                STATE_FILE.write_text(payload, encoding="utf8")
                return
            except OSError:
                if attempt == 5:
                    try:
                        STATE_FILE.write_text(payload, encoding="utf8")
                    except OSError:
                        pass
                    return
                time.sleep(0.25 * (attempt + 1))


def reference_map() -> tuple[dict[tuple[str, str], str], dict[str, str]]:
    rows = db_cps.query(
        "SELECT reference, source_url FROM tenders WHERE source_url IS NOT NULL"
    )
    by_pair: dict[tuple[str, str], str] = {}
    by_ref: dict[str, str] = {}
    for row in rows:
        url = row.get("source_url") or ""
        query = parse_qs(urlparse(url).query)
        ref = (query.get("refConsultation") or [None])[0]
        org = (query.get("orgAcronyme") or [None])[0]
        if ref and org:
            by_pair[(str(ref), str(org).lower())] = row["reference"]
        bracket = re.search(r"\[consultation:([a-z0-9]+):(\d+)\]", row["reference"] or "", re.I)
        if bracket:
            by_pair[(bracket.group(2), bracket.group(1).lower())] = row["reference"]
        if ref:
            by_ref.setdefault(str(ref), row["reference"])
    return by_pair, by_ref


def iter_zip_pdfs(path: Path):
    with zipfile.ZipFile(path) as archive:
        for entry in archive.infolist():
            if entry.is_dir() or not entry.filename.lower().endswith(".pdf"):
                continue
            try:
                yield entry.filename, archive.read(entry)
            except (OSError, zipfile.BadZipFile, RuntimeError):
                continue


def main() -> None:
    DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)
    state = load_state()
    done = state.setdefault("done", {})
    stats = state.setdefault("stats", {"zips": 0, "documents": 0, "scanned": 0,
                                       "sections": 0, "characters": 0, "failed": 0})
    stats.setdefault("scanned", 0)
    by_pair, by_ref = reference_map()
    paths = sorted(DOWNLOAD_DIR.glob("*.zip"), key=lambda p: p.stat().st_size)
    pending = [p for p in paths if p.name not in done]
    print(json.dumps({"event": "start", "zips": len(paths), "pending": len(pending),
                      "references": len(by_pair)}), flush=True)

    def resolve(path: Path) -> str | None:
        stem = path.stem
        if "_" in stem:
            refc, org = stem.rsplit("_", 1)
            found = by_pair.get((refc, org.lower()))
            if found:
                return found
        return by_ref.get(stem)

    def process(path: Path) -> dict:
        ref = resolve(path)
        out = {"zip": path.name, "reference": ref, "documents": 0, "scanned": 0,
               "sections": 0, "characters": 0, "error": None}
        if not ref:
            out["error"] = "reference_not_found"
            return out
        try:
            pdfs = list(iter_zip_pdfs(path))
            for name, pdf in pdfs:
                if len(pdf) > MAX_PDF_BYTES:
                    continue
                pre = pool.submit(extract_task, pdf).result()
                result = cps_ingest.ingest_cps(
                    ref, pdf, source_url=None,
                    doc_type=cps_dce.classify_doc_type(name), filename=name,
                    storage_uploader=None, extraction_result=pre["info"],
                    sections_result=pre["sections"],
                )
                if result.get("document_id"):
                    out["documents"] += 1
                    if result.get("status") == "extracted":
                        out["sections"] += int(result.get("sections") or 0)
                        out["characters"] += int(result.get("char_count") or 0)
                    else:
                        out["scanned"] += 1
            if out["documents"]:
                apply_fields(ref)
        except Exception as exc:  # noqa: BLE001
            out["error"] = f"{type(exc).__name__}: {exc}"[:180]
        return out

    global pool
    with ProcessPoolExecutor(max_workers=1) as pool:
        with ThreadPoolExecutor(max_workers=2) as threads:
            futures = {threads.submit(process, p): p for p in pending}
            for future in as_completed(futures):
                path = futures[future]
                try:
                    result = future.result()
                except Exception as exc:  # noqa: BLE001
                    result = {"zip": path.name, "error": f"{type(exc).__name__}: {exc}"[:180]}
                if result.get("error"):
                    stats["failed"] += 1
                else:
                    stats["zips"] += 1
                    stats["documents"] += result.get("documents", 0)
                    stats["scanned"] += result.get("scanned", 0)
                    stats["sections"] += result.get("sections", 0)
                    stats["characters"] += result.get("characters", 0)
                done[path.name] = result
                save_state(state)
                if len(done) % 10 == 0:
                    print(json.dumps({"event": "progress", **stats,
                                      "done": len(done), "remaining": len(pending) - len(done)}),
                          flush=True)
    save_state(state)
    print(json.dumps({"event": "done", **stats, "done": len(done)}), flush=True)
    if db_cps._POOL is not None:
        db_cps._POOL.close()


if __name__ == "__main__":
    main()
