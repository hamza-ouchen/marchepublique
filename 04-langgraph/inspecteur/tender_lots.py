"""Extract sourced, lot-scoped terms from public consultation documents."""

import re
import unicodedata
from decimal import Decimal

_FRENCH_FOLD = str.maketrans({
    char: unicodedata.normalize("NFD", char)[0].lower()
    for char in "ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸàâäçéèêëîïôöùûüÿ"
} | {"’": "'", "º": "°", "İ": "i"})

def normalized(value):
    # Preserve offsets so excerpts and PDF pages still refer to the raw text.
    return str(value or "").translate(_FRENCH_FOLD).lower()


_LOT = r"(?<![A-Za-z0-9])lot[ \t]*(?:n[°o.]?[ \t]*)?(\d{1,3})(?!\d)"
_LOT_TITLE = re.compile(rf"{_LOT}[ \t]*[-–:.)|][ \t]*([^\n;]+)", re.I)
_DOC_LOT_TITLE = re.compile(rf"^\s*[•–-]?[ \t]*{_LOT}[ \t]*[-–:.)|][ \t]*([^\n;]+)", re.I | re.M)
_LOT_HEADING = re.compile(rf"^[ \t]*[•–-]?[ \t]*{_LOT}[ \t]*[:–.-]", re.M)
_NUMBER = r"((?:\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{1,2})?)"
_AMOUNT = re.compile(rf"(?<!\d){_NUMBER}\s*(?:mad|dhs?|dirhams)\b", re.I)
_CELL_AMOUNT = re.compile(rf"{_NUMBER}(?:\s*(?:mad|dhs?|dirhams))?(?:\s*(?:ttc|ht))?", re.I)
_FIELDS = re.compile(
    r"(?P<estimate_mad>\bestimation\b|\bmontant (?:estimatif|previsionnel)\b)"
    r"|(?P<guarantee_mad>\bcaution(?:nement)? provisoire\b)"
    r"|(?P<stop>\bcaution(?:nement)? definitif\b|\bdate (?:et heure )?limite\b"
    r"|\ble contenu,? la presentation\b|\bprix de reference\b)", re.I,
)
_EXECUTION = re.compile(r"\b(?:delai|duree)\s+(?:d[' ]execution|de livraison)\b", re.I)
_DURATION = re.compile(r"(?<!\d)(\d{1,4})\s*\)?\s*(jours?|semaines?|mois)\b(?:\s+(ouvres?|ouvrables?|calendaires?))?", re.I)
_MULTI = re.compile(r"\b(?:en|alloti en)\s+([2-9]|[1-9]\d{1,2}|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)(?:\s*\(\d+\))?\s+lots\b")
_COUNTS = dict(zip(("deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"), range(2, 11)))
_SHARED = re.compile(r"\bpour\s+(?:chaque lot|chacun des lots|(?:tous )?les (?:deux |trois |quatre |\d+\s+)?lots)\b")
_PAGE = re.compile(r"----- PAGE (\d+) -----", re.I)
_ARTICLE = re.compile(r"\barticle\s+(\d+)\s*[.:]", re.I)


def _money(raw):
    raw = re.sub(r"[\s\u202f\u00a0]", "", raw)
    suffix = re.search(r"[,.](\d{1,2})$", raw)
    whole = raw[:suffix.start()] if suffix else raw
    amount = Decimal(whole.replace(".", "")) + (Decimal("0." + suffix[1]) if suffix else 0)
    return float(amount)


def _source(document, raw, offset, excerpt):
    pages = list(_PAGE.finditer(raw, 0, offset))
    articles = list(_ARTICLE.finditer(raw, 0, offset))
    return {
        "document": document.get("filename"),
        "document_id": document.get("id"),
        "page": int(pages[-1][1]) if pages else None,
        "article": articles[-1][1] if articles else None,
        "excerpt": " ".join(excerpt.split())[:250],
    }


def _candidate_title(value):
    title = " ".join(value.strip(" -:.;").split())
    if not re.search(r"[A-Za-zÀ-ÿ\u0600-\u06ff]", title) or re.match(
        r"(?:\d|\b(?:néant|sans caution|délai)\b)", title, re.I,
    ):
        return ""
    return title[:220]


def is_multi_lot(tender):
    return bool(_MULTI.search(normalized(tender.get("objet")))) or sum(
        bool((m := _LOT_TITLE.search(label)) and _candidate_title(m[2]))
        for label in tender.get("lots") or ()
    ) > 1


def _financial_tables(raw, document):
    """Read column-based avis tables when their headings and row alignment survive extraction."""
    if "\t" not in raw and "|" not in raw:
        return
    columns = {}
    for line in re.finditer(r"[^\n]+", raw):
        cells = [cell.strip() for cell in re.split(r"\t|\|", line[0])]
        if len(cells) < 3:
            if columns and line[0].strip():
                columns = {}
            continue
        headings = {}
        for index, cell in enumerate(cells):
            for field in _FIELDS.finditer(normalized(cell)):
                if field.lastgroup != "stop":
                    headings[field.lastgroup] = index
        if len(headings) == 2:
            columns = headings
            continue
        if not columns or max(columns.values()) >= len(cells):
            continue
        lot = re.search(_LOT, line[0], re.I)
        if not lot:
            columns = {}
            continue
        lot_cell = next((cell for cell in cells if re.search(_LOT, cell, re.I)), "")
        title = _LOT_TITLE.search(lot_cell)
        for field, index in columns.items():
            cell = cells[index]
            amount = _CELL_AMOUNT.fullmatch(normalized(cell))
            if amount or (field == "guarantee_mad" and normalized(cell) in {"neant", "non exigee"}):
                yield int(lot[1]), _candidate_title(title[2]) if title else "", field, (
                    _money(amount[1]) if amount else 0.0
                ), _source(document, raw, line.start(), line[0])


def extract_lots(tender, documents):
    """Return [] for single lots and leave absent or conflicting fields unknown."""
    titles = {}
    for label in tender.get("lots") or ():
        for match in _LOT_TITLE.finditer(label):
            if title := _candidate_title(match[2]):
                titles[int(match[1])] = title
    for match in _LOT_TITLE.finditer(tender.get("objet") or ""):
        if title := _candidate_title(match[2]):
            titles.setdefault(int(match[1]), title)

    values = {}
    shared = []
    ids = set(titles)
    # The portal may publish a lot number before the corresponding DCE is available.
    if declared := _MULTI.search(normalized(tender.get("objet"))):
        declared_count = int(declared[1]) if declared[1].isdigit() else _COUNTS[declared[1]]
        ids.update(range(1, declared_count + 1))
    for document in documents:
        raw = (document.get("extracted_text") or "").replace("\u202f", " ").replace("\u00a0", " ")
        if not raw.strip() or re.match(r"b[dp]pe?(?:\b|_)|bordereau", document.get("filename") or "", re.I):
            continue
        text = normalized(raw)
        for number, title, field, value, source in _financial_tables(raw, document):
            if field == "estimate_mad" and not value:
                continue
            if title:
                titles.setdefault(number, title)
            ids.add(number)
            values.setdefault((number, field), []).append((value, source))
        # Use candidate titles only from the opening pages, away from price-item tables.
        opening = raw[:7000].split("----- PAGE 3 -----", 1)[0]
        for match in _DOC_LOT_TITLE.finditer(opening):
            if title := _candidate_title(match[2]):
                number = int(match[1])
                if number not in titles or title.lower().startswith(titles[number].lower()):
                    titles[number] = title
                    if is_multi_lot(tender) or _MULTI.search(normalized(opening)):
                        ids.add(number)

        fields = list(_FIELDS.finditer(text))
        for index, field in enumerate(fields):
            if field.lastgroup == "stop":
                continue
            end = min(field.end() + 1600, fields[index + 1].start() if index + 1 < len(fields) else len(text))
            block = text[field.end():end]
            matches = list(re.finditer(_LOT, block, re.I))
            # Some notices group the estimate and guarantee under each lot's heading.
            nearby = text[max(0, field.start() - 350):field.start()]
            headings = list(_LOT_HEADING.finditer(nearby))
            labelled = block[:matches[0].start()] if matches else block
            amount = _AMOUNT.search(labelled[:115])
            if headings and amount and re.fullmatch(
                r"[ \t]*(?:(?:du cout|du marche|de la depense)(?: ttc)?)?[ \t]*:[ \t]*",
                labelled[:amount.start()],
            ):
                heading = headings[-1]
                number = int(heading[1])
                if number in ids and nearby[heading.end():].count("\n") <= 4:
                    value = _money(amount[1])
                    if value or field.lastgroup == "guarantee_mad":
                        stop = field.end() + amount.end()
                        values.setdefault((number, field.lastgroup), []).append(
                            (value, _source(document, raw, field.start(), raw[field.start():stop]))
                        )
            for j, lot in enumerate(matches):
                start = field.end() + lot.start()
                limit = min(lot.end() + 115, matches[j + 1].start() if j + 1 < len(matches) else len(block))
                detail = block[lot.end():limit]
                amount = _AMOUNT.search(detail)
                explicit_zero = re.match(r"[\s:–.-]*(?:neant|sans caution|non exigee?)\b", detail)
                if not amount and not (explicit_zero and field.lastgroup == "guarantee_mad"):
                    continue
                value = _money(amount[1]) if amount else 0.0
                if field.lastgroup == "estimate_mad" and not value:
                    continue
                stop = field.end() + lot.end() + (amount.end() if amount else explicit_zero.end())
                number = int(lot[1])
                ids.add(number)
                values.setdefault((number, field.lastgroup), []).append(
                    (value, _source(document, raw, start, raw[start:stop]))
                )

        for match in _EXECUTION.finditer(text):
            # A legal security deadline or an unrelated article cannot supply execution time.
            boundary = re.search(r"\b(?:article\s+\d+|caution(?:nement)?|penalites)\b", text[match.end():match.end() + 330])
            end = match.end() + (boundary.start() if boundary else 330)
            body = text[match.end():end]
            listed = list(re.finditer(_LOT, body))
            if len(listed) > 1 and re.fullmatch(r"[\s:–-]*(?:par lot[\s:–-]*)?", body[:listed[0].start()]):
                for index, lot in enumerate(listed):
                    limit = listed[index + 1].start() if index + 1 < len(listed) else len(body)
                    segment = body[lot.end():limit]
                    if duration := _DURATION.search(segment[:75]):
                        number = int(lot[1])
                        offset = match.end() + lot.start()
                        ids.add(number)
                        value = _execution_value(duration, segment[duration.end():])
                        source = _source(document, raw, offset, raw[offset:match.end() + limit])
                        if int(duration[1]) > 0:
                            values.setdefault((number, "execution"), []).append((value, source))
                continue
            duration = _DURATION.search(body[:215])
            if not duration or int(duration[1]) <= 0:
                continue
            start = max(0, match.start() - 65)
            clause = text[start:match.end() + duration.end()]
            value = _execution_value(duration, body[duration.end():])
            source = _source(document, raw, match.start(), raw[match.start():min(end, match.end() + duration.end() + 120)])
            if _SHARED.search(clause) and not re.search(r"\b(?:selon|suivant)\s+(?:le|chaque)\s+lot\b", clause):
                shared.append((value, source))
            elif lot := re.search(_LOT, clause, re.I):
                number = int(lot[1])
                ids.add(number)
                values.setdefault((number, "execution"), []).append((value, source))

    if len(ids) < 2:
        return []
    result = []
    for number in sorted(ids):
        row = {"number": number, "title": titles.get(number), "sources": {}, "conflicts": []}
        for field in ("estimate_mad", "guarantee_mad", "execution"):
            readings = values.get((number, field), []) + (shared if field == "execution" else [])
            variants = {str(value): value for value, _ in readings}
            row[field] = next(iter(variants.values())) if len(variants) == 1 else None
            if readings:
                row["sources"][field] = list({(s["document_id"], s["page"], s["excerpt"]): s
                                              for _, s in readings}.values())
            if len(variants) > 1:
                row["conflicts"].append(field)
        result.append(row)
    return result


def _execution_value(duration, condition):
    unit = duration[2]
    return {
        "days": int(duration[1]) * (7 if unit.startswith("semaine") else 1) if unit != "mois" else None,
        "label": " ".join(duration[0].replace(")", "").split()),
        "unit": unit,
        "starts_from": "ordre de service" if "ordre de service" in condition else None,
    }
