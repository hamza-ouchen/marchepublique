"""OCR scanned tender documents from the locally saved ZIPs.

Priority pass (default): only filenames containing avis / rc / cps.
Full pass: --all, for every remaining document with statut='echec'.
DB-only: no storage upload, no portal access.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DOWNLOAD_DIR = ROOT / "documents_offres_aomaroc" / "a_telecharger"
STATE_FILE = ROOT / "portal-documents" / "ocr-state.json"
TESSDATA = ROOT / "ocr-tessdata"
for p in (ROOT, ROOT / "04-langgraph", ROOT / "04-langgraph" / "inspecteur"):
    sys.path.insert(0, str(p))

from a2a_env import charger_env  # noqa: E402

charger_env()
os.environ["TESSDATA_PREFIX"] = str(TESSDATA)
os.environ["OMP_THREAD_LIMIT"] = "1"

import cps_extract  # noqa: E402
import cps_ingest  # noqa: E402
import db_cps  # noqa: E402
from portal_documents_worker import apply_fields  # noqa: E402

DPI = int(os.environ.get("SOU9NA_OCR_DPI", "100"))
# Plafonné à 2 : au-delà, Tesseract + les images page épuisent la RAM (4 Go).
WORKERS = max(1, min(2, int(os.environ.get("SOU9NA_OCR_WORKERS", "1"))))
TESSERACT_CMD = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
_STATE_LOCK = threading.Lock()
_PRIORITY = "--all" not in sys.argv


def ocr_task(pdf_bytes: bytes) -> tuple[str, int]:
    import tempfile

    import pymupdf
    import pytesseract

    os.environ["TESSDATA_PREFIX"] = str(TESSDATA)
    os.environ["OMP_THREAD_LIMIT"] = "1"
    pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
    pages: list[str] = []
    with tempfile.TemporaryDirectory(prefix="sou9na-ocr-") as folder:
        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
            for index, page in enumerate(doc, 1):
                pix = page.get_pixmap(dpi=DPI, colorspace=pymupdf.csGRAY)
                image_path = os.path.join(folder, f"page-{index}.png")
                pix.save(image_path)
                text = pytesseract.image_to_string(
                    image_path, lang="fra+ara", config="--oem 1 --psm 6", timeout=90
                )
                pages.append(f"----- PAGE {index} -----\n{text or ''}")
    return "\n\n".join(pages), len(pages)


def load_state() -> dict:
    if STATE_FILE.exists():
        try:
            state = json.loads(STATE_FILE.read_text(encoding="utf8"))
            state.setdefault("done", {})
            state.setdefault("stats", {"documents": 0, "sections": 0, "characters": 0,
                                       "failed": 0, "not_found": 0})
            return state
        except Exception:
            pass
    return {"done": {}, "stats": {"documents": 0, "sections": 0,
                                  "characters": 0, "failed": 0, "not_found": 0}}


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


def is_priority(filename: str) -> bool:
    name = (filename or "").lower()
    return any(token in name for token in ("avis", "rc", "cps", "reglement", "règlement"))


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
    state = load_state()
    done = state["done"]
    stats = state["stats"]
    rows = db_cps.query(
        "SELECT reference, sha256, filename, doc_type FROM tender_documents "
        "WHERE statut = 'echec' AND sha256 IS NOT NULL"
    )
    targets: dict[str, dict] = {}
    for row in rows:
        digest = row.get("sha256")
        if not digest or digest in done:
            continue
        if _PRIORITY and not is_priority(row.get("filename") or ""):
            continue
        targets[digest] = row
    print(json.dumps({"event": "start", "mode": "priority" if _PRIORITY else "all",
                      "targets": len(targets), "dpi": DPI, "workers": WORKERS}), flush=True)
    if not targets:
        return

    touched: set[str] = set()
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for zip_path in sorted(DOWNLOAD_DIR.glob("*.zip")):
            work = []
            for name, pdf in iter_zip_pdfs(zip_path):
                digest = hashlib.sha256(pdf).hexdigest()
                row = targets.get(digest)
                if row:
                    work.append((digest, row, name, pdf))
            if not work:
                continue
            futures = [(item, pool.submit(ocr_task, item[3])) for item in work]
            for (digest, row, name, pdf), future in futures:
                try:
                    text, pages = future.result()
                    info = {
                        "sha256": digest,
                        "extraction": "ocr_tesseract_fra_fast",
                        "text": text,
                        "char_count": cps_extract.text_length(text),
                        "pages": pages,
                    }
                    result = cps_ingest.ingest_cps(
                        row["reference"], pdf, source_url=None,
                        doc_type=row.get("doc_type") or "CPS", filename=name,
                        storage_uploader=None,
                        extraction_result=info,
                        sections_result=cps_extract.split_into_sections(text),
                    )
                    if result.get("status") in ("extracted", "ready", "skipped"):
                        done[digest] = {"reference": row["reference"], "filename": name,
                                        "status": result.get("status")}
                        touched.add(row["reference"])
                        stats["documents"] += 1
                        stats["sections"] += int(result.get("sections") or 0)
                        stats["characters"] += int(result.get("char_count") or 0)
                    else:
                        stats["failed"] += 1
                except Exception as exc:  # noqa: BLE001
                    stats["failed"] += 1
                    print(json.dumps({"event": "error", "digest": digest[:12],
                                      "error": f"{type(exc).__name__}: {exc}"[:160]}), flush=True)
                save_state(state)
                if stats["documents"] and stats["documents"] % 20 == 0:
                    print(json.dumps({"event": "progress", **stats, "done": len(done)}), flush=True)
    for reference in touched:
        try:
            apply_fields(reference)
        except Exception:
            pass
    save_state(state)
    print(json.dumps({"event": "done", **stats, "done": len(done)}), flush=True)
    if db_cps._POOL is not None:
        db_cps._POOL.close()


if __name__ == "__main__":
    main()
