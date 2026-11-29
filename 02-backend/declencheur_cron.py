"""Point d'entrée cron : POST /cron/run sur FastAPI.

Le planificateur n'appelle jamais directement le scrape ni le pipeline :
il frappe uniquement FastAPI, qui pose un job ; le worker délègue ensuite
au RÉGISSEUR via A2A.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

_ENV = Path(__file__).resolve().parent / ".env"
if _ENV.is_file():
    for _ligne in _ENV.read_text(encoding="utf-8-sig").splitlines():
        _ligne = _ligne.strip()
        if _ligne and not _ligne.startswith("#") and "=" in _ligne:
            _cle, _valeur = _ligne.split("=", 1)
            os.environ.setdefault(_cle.strip(), _valeur.strip())

secret = os.environ.get("CRON_SECRET", "")
company = os.environ.get("SOU9NA_CRON_COMPANY", "")
base = os.environ.get("SOU9NA_API_URL", "http://127.0.0.1:8000").rstrip("/")
mode = sys.argv[1] if len(sys.argv) > 1 else "auto"

if not secret:
    print("CRON_SECRET manquant", file=sys.stderr)
    sys.exit(2)

cible = f"&company={urllib.parse.quote(company)}" if company else ""
requete = urllib.request.Request(
    f"{base}/cron/run?mode={mode}{cible}",
    headers={"X-Cron-Secret": secret, "Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(requete, timeout=30) as reponse:
        print(json.dumps(json.loads(reponse.read().decode("utf-8")),
                         ensure_ascii=False))
except urllib.error.HTTPError as exc:
    print(f"FastAPI a refusé le run : HTTP {exc.code} — {exc.read().decode()[:300]}",
          file=sys.stderr)
    sys.exit(1)
except urllib.error.URLError as exc:
    print(f"FastAPI indisponible : {exc}", file=sys.stderr)
    sys.exit(1)
