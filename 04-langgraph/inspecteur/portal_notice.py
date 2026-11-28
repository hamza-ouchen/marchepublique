"""Only the portal's explicit bid-closing field supplies a tender deadline."""

import re
from datetime import date
from html import unescape
from unicodedata import normalize

if __package__:
    from .tender_times import clock_after_date
else:
    from tender_times import clock_after_date

_MONTHS = {
    "jan": 1, "fev": 2, "mar": 3, "avr": 4, "mai": 5, "jui": 6,
    "juil": 7, "aou": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def _text(markup: str) -> str:
    visible = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", markup, flags=re.I | re.S)
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", visible)).split())


def historical_notice(markup: str) -> str | None:
    """Return the archive kind shown in the notice header, if any."""
    text = normalize("NFKD", _text(markup)).encode("ascii", "ignore").decode().lower()
    if re.search(r"type d'?annonce\s*:\s*(?:annonce de\s+)?resultats? definitifs?\b", text):
        return "resultat_definitif"
    if re.search(r"type d'?annonce\s*:\s*(?:annonce d'?\s*)?extrait (?:de\s+)?(?:pv|proces.verbal)\b", text):
        return "extrait_pv"
    return None


def bid_deadline_text(markup: str) -> str:
    """Read the value immediately following the submission label."""
    if historical_notice(markup):
        return ""
    match = re.search(
        r"Date(?:\s+et\s+heure)?\s+limite\s+de\s+remise\s+des\s+plis\s*:?\s*"
        r"((?:(?:Lun|Mar|Mer|Jeu|Ven|Sam|Dim)\.?\s+)?\d{1,2}\s+"
        r"[A-Za-zÀ-ÿ]{3,9}\.?\s+\d{4}(?:\s+(?:à\s+)?\d{1,2}[:h]\d{2})?)",
        _text(markup), re.I,
    )
    return match.group(1) if match else ""


def bid_deadline(markup: str) -> tuple[date | None, str | None]:
    value = bid_deadline_text(markup)
    match = re.search(r"(\d{1,2})\s+([A-Za-zÀ-ÿ]+)\.?\s+(\d{4})", value)
    if not match:
        return None, None
    day, month, year = match.groups()
    month = normalize("NFKD", month).encode("ascii", "ignore").decode().lower()
    key = "juil" if month.startswith("juil") else month[:3]
    try:
        return date(int(year), _MONTHS[key], int(day)), clock_after_date(value[match.end():])
    except (KeyError, ValueError):
        return None, None
