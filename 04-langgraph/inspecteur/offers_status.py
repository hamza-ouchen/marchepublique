"""Reconcile consultation status from the official portal detail page."""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date
from typing import Any

import requests

from . import config, db
from .portal_notice import bid_deadline, historical_notice

_tls: dict[str, Any] = {}


def _session() -> requests.Session:
    if "s" not in _tls:
        s = requests.Session()
        s.headers.update({"User-Agent": config.USER_AGENT})
        _tls["s"] = s
    return _tls["s"]


def parse_deadline_value(detail_html: str) -> date | None:
    """Deadline confirmed on the official consultation notice."""
    return bid_deadline(detail_html)[0]


def refresh_one(tender: dict[str, Any], today: date) -> dict[str, Any]:
    """Rafraîchit UNE offre depuis sa page de détail. Ne lève pas."""
    ref = tender.get("reference") or ""
    url = tender.get("source_url") or ""
    if "refConsultation" not in url:
        return {"reference": ref, "status": "skipped", "reason": "no_detail_url"}
    try:
        r = _session().get(url, timeout=config.REQUEST_TIMEOUT_S)
    except requests.RequestException as exc:
        return {"reference": ref, "status": "error", "reason": str(exc)[:100]}
    if r.status_code != 200:
        return {"reference": ref, "status": "error", "reason": f"http {r.status_code}"}
    status, deadline = reconcile_details(ref, url, r.text, today)
    return {"reference": ref, "status": status, "deadline": str(deadline) if deadline else None}


def reconcile_details(reference: str, source_url: str, markup: str, today: date) -> tuple[str, date | None]:
    """Apply only a confirmed archive type or a confirmed submission date."""
    kind = historical_notice(markup)
    if kind:
        db.close_portal_notice(reference, source_url, kind)
        return "archived", None
    deadline, clock = bid_deadline(markup)
    if not deadline:
        return "unverified", None
    db.set_tender_deadline(reference, deadline, clock)
    if deadline < today:
        db.close_portal_notice(reference, source_url)
        return "closed", deadline
    return "ouvert", deadline


def refresh(minutes: float | None = None, workers: int | None = None,
            limit: int = 100000) -> dict[str, int]:
    """Vérifie les offres sans échéance et celles susceptibles d’être archivées."""
    minutes = minutes if minutes is not None else config.AUDIT_MINUTES
    workers = workers or config.AUDIT_WORKERS
    today = date.today()
    tenders = db.tenders_for_status_check(limit)
    print(f"[status] {len(tenders)} offre(s) à rafraîchir", flush=True)
    stats: dict[str, int] = {"ouvert": 0, "closed": 0, "archived": 0, "unverified": 0, "error": 0, "skipped": 0}
    t0 = time.monotonic()
    batch = max(workers * 4, 16)
    for i in range(0, len(tenders), batch):
        if time.monotonic() - t0 > minutes * 60.0:
            print("[status] budget atteint, arrêt propre", flush=True)
            break
        chunk = tenders[i:i + batch]
        with ThreadPoolExecutor(max_workers=workers) as ex:
            futs = {ex.submit(refresh_one, t, today): t for t in chunk}
            for fut in as_completed(futs):
                try:
                    res = fut.result()
                except Exception as exc:
                    res = {"reference": futs[fut].get("reference", "?"),
                           "status": "error", "reason": str(exc)[:100]}
                stats[res["status"]] = stats.get(res["status"], 0) + 1
        print(f"[status] {sum(stats.values())}/{len(tenders)} | "
              f"{stats} ({time.monotonic()-t0:.0f}s)", flush=True)
    return stats
