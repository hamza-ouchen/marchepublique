"""Extract report requirements and their locators from the archived tender documents."""

import re
from collections import defaultdict
from dataclasses import dataclass
from unicodedata import normalize


def folded(text):
    return normalize("NFKD", text.casefold().replace("’", "'")).encode("ascii", "ignore").decode()


_PAGE = re.compile(r"----- PAGE (\d+) -----")
_ARTICLE = re.compile(r"^article\s+(\d{1,3})\s*[.:\-–\s]+\s*(\S.*)$", re.I)
_LOT = re.compile(r"^[\s•▪–-]*lot\s*(?:n[°o.]?\s*)?(\d{1,3})\s*[:.–-]", re.I)
_ROW = re.compile(r"^(\d{1,4})[ \t]+(.+?)[ \t]+(\d+(?:[,.]\d+)?)(?:[ \t]+-+)?$")
_HEADING = re.compile(r"^article\s+designation\s+quantite\b")
_LOT_FILE = re.compile(r"(?:^|[_ .–-])lot[_ .–-]*(?:n[°o.]?[_ .–-]*)?(\d{1,3})(?=\D|$)", re.I)
_QUALIFICATION_LOT = re.compile(
    r"^[\s•▪–-]*(?:pour\s+le\s+)?lot\s*(?:n[°ºo.]?\s*)?(\d{1,3})\s*(?:[:.–-]|$)", re.I
)
_ELIGIBILITY = re.compile(r"conditions? requises? (?:des|pour les) concurrents|qualifications?|classification|agrement|certifications? exige")
_SUBMISSION = re.compile(r"pieces justificatives a fournir|(?:presentation|contenu|composition) des dossiers? des concurrents")
_TECH_DOCUMENTATION = re.compile(r"(?:depot|presentation).{0,45}documentation technique")
_TECH_SPECS = re.compile(r"prescriptions techniques|specifications techniques")
_SPECS_END = re.compile(r"^page\s+\d+\s*(?:et\s+)?derniere\b|^(?:annexe|bordereau des prix|signe par)\b")
_QUALIFICATION_CODE = re.compile(
    r"\b(?:iso(?:\s*/\s*iec)?\s*\d{4,5}(?::\d{4})?|"
    r"(?:qualification|agrement)\s*(?:n[°o.]?\s*)?[: ]\s*([a-z]{1,4}(?:[.-]?\d+)+))\b", re.I
)
_NO_QUALIFICATION = re.compile(
    r"\b(?:aucun(?:e)? (?:qualification|classification|agrement)(?: (?:particuliere?|specifique))? "
    r"(?:n'est |n.est )?(?:exigee?|requis(?:e)?)|(?:qualification|agrement)\s*:\s*(?:neant|sans objet))\b"
)
_TECHNICAL_CONDITION = re.compile(r"\b(?:certificat(?:ion)?|classification|agrement|qualification|references?\s+(?:de |similaires)|experience|attestations?\s+de\s+reference|capacites?\s+techniques?)\b")
_MANDATORY = re.compile(r"\b(?:doit|doivent|exige[es]*|requis[es]*|obligatoires?|disposer de|titulaire de|sont tenus?)\b")
_REQUIRED_HEADING = re.compile(r"\b(?:qualifications?|agrements?|certifications?)\s+(?:exige[es]*|requis[es]*|obligatoires?)\b")
_SUBSECTION = (
    (r"^i\.\s*le premier dossier", "Pièces signées et premier dossier électronique"),
    (r"^a[.)]\s*le dossier administratif", "Pièces administratives demandées"),
    (r"^1\s*[-.)]\s*pour chaque concurrent", "Pièces administratives au dépôt"),
    (r"^2\s*[-.)]\s*pour le concurrent auquel", "Pièces demandées à l’attributaire pressenti"),
    (r"^b[.)]\s*le dossier technique", "Capacités et contenu du dossier technique"),
    (r"^ii\.\s*le deuxieme dossier", "Pièces de l’offre financière"),
)


@dataclass
class Clause:
    article: str | None
    heading: str
    lines: list


def _lines(document):
    page = None
    for raw in (document.get("extracted_text") or "").splitlines():
        line = " ".join(raw.split())
        if marker := _PAGE.fullmatch(line):
            page = int(marker[1])
        elif line and not re.match(r"^(?:CPS|RC) AO SIMPLIFI[EÉ]\b", line, re.I):
            yield page, line


def _clauses(lines):
    current = None
    for page, line in lines:
        heading = _ARTICLE.match(line)
        if heading and not folded(heading[2]).startswith(("du decret", "de la loi", "de l'arrete")):
            if current:
                yield current
            current = Clause(heading[1], heading[2], [])
        elif current and not line.isdigit():
            current.lines.append((page, line))
    if current:
        yield current


def _pages(lines):
    values = sorted({page for page, _ in lines if page is not None})
    if not values:
        return None
    if len(values) > 1 and values == list(range(values[0], values[-1] + 1)):
        return f"{values[0]}–{values[-1]}"
    return ", ".join(map(str, values))


def _text(lines):
    paragraphs = []
    for _, line in lines:
        bullet = re.match(r"^[▪•◦o-]\s+", line)
        if bullet or re.match(r"^(?:\d+\.\s|[a-z][.)])", line) or not paragraphs:
            paragraphs.append(line[bullet.end():] if bullet else line)
        else:
            paragraphs[-1] += " " + line
    return " • ".join(paragraphs)


def _item(offer, title, text, document=None, article=None, lines=(), status="document"):
    return {
        "status": status, "title": title, "action": text,
        "source": {
            "reference": offer["source_ref"], "url": offer.get("url"),
            "filename": document.get("filename") if document else None,
            "article": f"Article {article}" if article else None, "pages": _pages(lines),
        },
    }


def _parts(clause):
    title, lines = "Pièces justificatives à fournir", []
    for page, line in clause.lines:
        key = folded(line)
        match = next((label for pattern, label in _SUBSECTION if re.match(pattern, key)), None)
        if match:
            if lines:
                yield title, lines
            title, lines = match, []
        elif lines or not re.match(r"^du present decret\s*:\s*$", key):
            lines.append((page, line))
    if lines:
        yield title, lines


def _rows(lines, lot_number=None, *, unresolved=None):
    table = False
    for page, line in lines:
        if scope := _LOT.match(line):
            lot_number = int(scope[1])
            table = False
        elif _HEADING.match(folded(line)):
            table = True
        elif table and lot_number and (row := _ROW.fullmatch(line)):
            yield lot_number, page, row[1], row[2], row[3]
        elif table and lot_number and unresolved is not None and (row := re.match(r"^(\d{1,4})\s+\D", line)):
            unresolved[lot_number].add(row[1])
        elif table and not line.isdigit():
            table = False


def _qualification_evidence(offer, doc, clause, file_lot, technical=False):
    by_lot = defaultdict(list)
    lot = file_lot
    for page, line in clause.lines:
        if scope := _QUALIFICATION_LOT.match(line):
            lot = int(scope[1])
            line = line[scope.end():].strip()
        if line:
            by_lot[lot].append((page, line))
    for lot, lines in by_lot.items():
        body = folded(_text(lines).replace(" • ", "; "))
        keys = []
        unresolved = False
        for statement in re.split(r"(?<=[.;])\s+|\s+•\s+", body):
            if _NO_QUALIFICATION.search(statement):
                continue
            codes = [match[1] or match[0] for match in _QUALIFICATION_CODE.finditer(statement)]
            mandatory = _MANDATORY.search(statement) or _REQUIRED_HEADING.search(folded(clause.heading))
            if codes and mandatory and not re.search(r"\b(?:ou|equivalent|facultatif|non exige|n.est pas|lots?\s+n?[°o.]?\s*\d)\b", statement):
                keys.extend(code.upper() for code in codes)
                unresolved |= bool(re.search(r"\b(?:classe|categorie|references?|experience)\b", statement))
            elif _TECHNICAL_CONDITION.search(statement) and (not technical or _MANDATORY.search(statement)):
                unresolved = True
        explicit_none = bool(_NO_QUALIFICATION.search(body))
        if technical and not (keys or unresolved or explicit_none):
            continue
        yield {
            "lot": lot, "keys": keys,
            "explicit": bool(keys) or explicit_none, "unresolved": unresolved,
            **_item(offer, "Qualifications et conditions", _text(lines), doc, clause.article, lines),
        }


def decision_evidence(offer, documents):
    qualifications = []
    actions = build_requirements(offer, documents, qualifications=qualifications)
    numbers = [lot["number"] for lot in offer.get("lots", [])] or [None]
    amended = any(item["title"].startswith("Portée du rectificatif") for item in actions)
    result = {}
    for number in numbers:
        entries = [item for item in qualifications if item["lot"] is None or item["lot"] == number]
        keys = sorted({key for item in entries for key in item["keys"]})
        scoped = [item for item in actions if item.get("lot") in (None, number)]
        result[number] = {
            "qualification_keys": keys,
            "qualification_complete": any(item["explicit"] for item in entries)
            and not any(item["unresolved"] for item in entries) and not amended,
            "qualification_sources": [{"source": item["source"], "text": item["action"]} for item in entries],
            "checklist": not amended and any(item.get("category") == "submission" for item in scoped),
            "quantities": not amended and any(item.get("category") == "quantities" for item in scoped)
            and not any(item.get("category") == "quantity_conflict" for item in scoped),
            "scope_text": " ".join(item["action"] for item in scoped if item.get("category") == "quantities"),
        }
    return result


def build_requirements(offer, documents, *, qualifications=None):
    actions, pending = [], []
    seen_clauses = set()
    found = set()
    lot_rows = defaultdict(dict)
    alternatives = defaultdict(dict)
    conflicts = defaultdict(set)
    unresolved_rows = defaultdict(set)
    for doc in documents:
        name = doc.get("filename") or ""
        if doc.get("doc_type") == "ADDITIF" or re.search(r"additif|rectificatif", name, re.I):
            body = folded(doc.get("extracted_text") or "")
            if not body or re.search(r"qualific|capacites|dossier (?:administratif|technique)|piece|lot|quantite", body):
                reason = ("Le texte de ce rectificatif n’est pas lisible dans l’archive." if not body else
                          "Le rectificatif peut modifier les exigences ou les lots. Les passages remplacés ne sont pas tous rattachés aux articles d’origine.")
                pending.append(_item(offer, f"Portée du rectificatif · {name}", reason, doc, status="verify"))
            continue
        lines = list(_lines(doc))
        file_scope = _LOT_FILE.search(name)
        file_lot = int(file_scope[1]) if file_scope else None
        if re.match(r"^(?:bdpe|bpu|bordereau)", name, re.I) and (scope := _LOT_FILE.search(name)):
            for lot, page, number, label, quantity in _rows(lines, int(scope[1]), unresolved=unresolved_rows):
                alternatives[lot].setdefault(number, (page, label, quantity, doc, None))
            continue
        for clause in _clauses(lines):
            key = folded(clause.heading)
            source = (doc, clause.article)
            groups = []
            if _ELIGIBILITY.search(key) and clause.lines:
                groups = [(f"Qualifications et conditions · {clause.heading}", clause.lines)]
                found.add("qualifications")
                if qualifications is not None:
                    qualifications.extend(_qualification_evidence(offer, doc, clause, file_lot))
            elif _SUBMISSION.search(key) and clause.lines:
                groups = list(_parts(clause))
                found.add("documents")
                if qualifications is not None:
                    qualifications.extend(_qualification_evidence(offer, doc, clause, file_lot, technical=True))
            elif _TECH_DOCUMENTATION.search(key):
                relevant = []
                for page, line in clause.lines:
                    if folded(line).startswith("a leur reception"):
                        break
                    relevant.append((page, line))
                groups = [("Documentation technique par article", relevant)]
            elif key.startswith("penalites de retard"):
                groups = [("Pénalités de retard prévues par le dossier", clause.lines)]
            elif re.search(r"consistance|detail des (?:lots|fournitures)|designation des", key):
                default_lot = file_lot or (1 if not offer.get("multi_lot") and not offer.get("lots") else None)
                for lot, page, number, label, quantity in _rows(clause.lines, default_lot, unresolved=unresolved_rows):
                    old = lot_rows[lot].setdefault(number, (page, label, quantity, *source))
                    if old[2] != quantity:
                        conflicts[lot].add(number)
            elif _TECH_SPECS.search(key):
                by_lot = defaultdict(list)
                lot = None
                for page, line in clause.lines:
                    if _SPECS_END.match(folded(line)):
                        break
                    if scope := _LOT.match(line):
                        lot = int(scope[1])
                    if lot:
                        by_lot[lot].append((page, line))
                for lot, spec_lines in by_lot.items():
                    actions.append(_item(offer, f"Lot {lot} · prescriptions techniques",
                                         f"Caractéristiques contractuelles des articles composant le lot {lot}.",
                                         *source, spec_lines))
            for title, content in groups:
                if not content:
                    continue
                text = _text(content)
                if folded(text) not in seen_clauses:
                    seen_clauses.add(folded(text))
                    action = _item(offer, title, text, *source, content)
                    if _ELIGIBILITY.search(key):
                        action.update(category="eligibility", lot=file_lot)
                    if _SUBMISSION.search(key):
                        action.update(category="submission", lot=file_lot)
                    actions.append(action)

    scope = {lot["number"] for lot in offer.get("lots", [])} | lot_rows.keys() | alternatives.keys() | unresolved_rows.keys()
    for lot in sorted(scope):
        rows = lot_rows.get(lot, {})
        alternate = alternatives.get(lot, {})
        conflicts[lot].update(number for number in rows.keys() & alternate.keys()
                              if rows[number][2] != alternate[number][2])
        rows = {**alternate, **rows}
        missing = unresolved_rows[lot] - rows.keys()
        if missing:
            pending.append({**_item(offer, f"Lot {lot} · quantités non établies",
                                     f"Quantité illisible pour les articles {', '.join(sorted(missing, key=int))}.",
                                     status="verify"), "category": "quantity_conflict", "lot": lot if offer.get("lots") else None})
        if conflicts[lot]:
            disputed = ", ".join(sorted(conflicts[lot], key=int))
            pending.append({**_item(offer, f"Lot {lot} · quantités divergentes",
                                 f"Les pièces donnent des quantités différentes pour les articles {disputed}.",
                                 status="verify"), "category": "quantity_conflict", "lot": lot if offer.get("lots") else None})
            rows = {number: row for number, row in rows.items() if number not in conflicts[lot]}
        if not rows:
            if not conflicts[lot] and not missing:
                pending.append(_item(offer, f"Lot {lot} · quantités non établies",
                                     "Les pièces analysées ne permettent pas de confirmer les quantités par article. "
                                     "Consulter le bordereau de prix de ce lot dans le dossier officiel.",
                                     status="verify"))
            continue
        by_page = defaultdict(list)
        for number, (page, label, quantity, doc, article) in rows.items():
            by_page[page, doc.get("filename"), article].append(f"{number}. {label} × {quantity}")
        for index, ((page, filename, article), items) in enumerate(by_page.items(), 1):
            suffix = f" · p. {page}" if page is not None and len(by_page) > 1 else (f" · partie {index}" if len(by_page) > 1 else "")
            actions.append({**_item(offer, f"Lot {lot} · articles et quantités{suffix}", " • ".join(items),
                                    {"filename": filename}, article, [(page, "")]),
                            "category": "quantities", "lot": lot if offer.get("lots") else None})
    if offer["opportunity_type"] != "bon_commande":
        for category, title in (("qualifications", "Qualifications non établies"), ("documents", "Pièces à remettre non établies")):
            if category not in found:
                pending.append(_item(offer, title,
                                     "Aucun passage lisible des pièces archivées ne permet d’établir cette liste pour l’appel d’offres.",
                                     status="verify"))
        if offer.get("multi_lot") and not scope:
            pending.append(_item(offer, "Périmètre des lots non établi",
                                 "L’allotissement est signalé, mais aucun tableau lisible ne permet d’identifier les lots et leurs articles.",
                                 status="verify"))
    return actions + pending
