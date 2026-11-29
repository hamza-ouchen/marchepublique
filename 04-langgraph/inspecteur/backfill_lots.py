"""Review extracted lot data, or persist it with --apply after reviewing a dry run."""

import argparse
import json
import os
from collections import Counter, defaultdict
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from a2a_env import charger_env
from inspecteur.tender_lots import extract_lots

_CANDIDATES = r"""
    SELECT t.reference, t.objet, t.lots FROM tenders t
    WHERE (%s::text IS NULL AND (
        cardinality(t.lots) > 1
        OR t.objet ~* '\men\s+(?:[2-9]|[1-9][0-9]+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+lots\M'
        OR EXISTS (
            SELECT 1 FROM tender_documents d
            WHERE d.reference = t.reference AND d.statut IN ('extracted', 'ready')
              AND left(d.extracted_text, 6500) ~* 'lot\s*(n[°o.]?\s*)?2\s*[:;–-]'
        )
    )) OR t.reference = %s
    ORDER BY t.reference
"""


def run(conn, reference=None, apply=False):
    if not apply:
        conn.execute("SET TRANSACTION READ ONLY")
    conn.execute("SET LOCAL statement_timeout = '45s'")
    tenders = conn.execute(_CANDIDATES, (reference, reference)).fetchall()
    report = Counter()
    for start in range(0, len(tenders), 35):
        batch = tenders[start:start + 35]
        docs = defaultdict(list)
        for row in conn.execute("""
            SELECT reference, id, filename, extracted_text FROM tender_documents
            WHERE reference = ANY(%s) AND statut IN ('extracted', 'ready')
              AND NULLIF(btrim(extracted_text), '') IS NOT NULL
            ORDER BY id
        """, ([tender["reference"] for tender in batch],)):
            docs[row["reference"]].append(row)
        updates = []
        for tender in batch:
            ref = tender["reference"]
            lots = extract_lots(tender, docs[ref])
            report["candidates"] += 1
            if not lots:
                report["unresolved_tenders"] += 1
            else:
                report["multilot_tenders"] += 1
                report["lots"] += len(lots)
                for lot in lots:
                    report["complete_lots"] += all(lot[field] is not None for field in (
                        "estimate_mad", "guarantee_mad", "execution",
                    ))
                    report["conflicts"] += len(lot["conflicts"])
                    for field in ("estimate_mad", "guarantee_mad", "execution"):
                        report[field] += lot[field] is not None
                updates.append((Jsonb(lots), ref, Jsonb(lots)))
            if reference:
                print(json.dumps({"reference": ref, "lots": lots}, ensure_ascii=False), flush=True)
        if apply and updates:
            conn.execute("SET LOCAL lock_timeout = '4s'")
            with conn.cursor() as cur:
                cur.executemany(
                    "UPDATE tenders SET lot_details=%s WHERE reference=%s AND lot_details IS DISTINCT FROM %s",
                    updates,
                )
                report["changed_tenders"] += cur.rowcount
            conn.commit()
    print(json.dumps({"mode": "apply" if apply else "dry-run", **report}, ensure_ascii=False), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    charger_env()
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row,
                         connect_timeout=8, prepare_threshold=None) as conn:
        if args.apply and not conn.execute("""
            SELECT EXISTS (
                SELECT 1 FROM pg_attribute
                WHERE attrelid = 'public.tenders'::regclass
                  AND attname = 'lot_details' AND NOT attisdropped
            )
        """).fetchone()["exists"]:
            conn.execute("SET LOCAL lock_timeout = '4s'")
            migration = Path(__file__).resolve().parents[2] / "02-backend/migrations/026_tender_lot_details.sql"
            conn.execute(migration.read_text(encoding="utf-8"))
            conn.commit()
            conn.execute("SET LOCAL lock_timeout = '4s'")
        run(conn, args.reference, args.apply)


if __name__ == "__main__":
    main()
