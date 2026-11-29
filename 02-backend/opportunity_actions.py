"""Client-facing checks linked to the notice or to a specific extracted clause."""

import re
from unicodedata import normalize

from opportunity_requirements import build_requirements


def _normalized(text: str) -> str:
    return normalize("NFKD", text).encode("ascii", "ignore").decode().lower()


def build_actions(offer: dict, sections: list[dict], controls: dict, documents=()) -> list[dict]:
    notice = {"reference": offer["source_ref"], "url": offer.get("url")}
    actions = []
    if offer["deadline"]:
        deadline = " à ".join(filter(None, (offer["deadline"], offer.get("deadline_time"))))
        actions.append({
            "status": "published",
            "title": "Dépôt des devis" if offer["opportunity_type"] == "bon_commande" else "Dépôt des offres",
            "action": f"Date et heure limites de dépôt : {deadline}.",
            "source": notice,
        })
    requirements = build_requirements(offer, documents)
    actions.extend(requirements)

    rules = (
        ("profondeur d'utilisation minimale", "Profondeur minimale"),
        ("visite obligatoire", "Modalités de visite"),
        ("delai d'execution", "Délai d’exécution"),
        ("caution provisoire", "Caution provisoire"),
        ("fiches techniques", "Fiches techniques"),
    )
    lots = offer.get("lots", [])
    for marker, title in rules:
        if lots and marker in {"delai d'execution", "caution provisoire"}:
            continue
        if marker == "fiches techniques" and any(item["title"] == "Documentation technique par article" for item in requirements):
            continue
        for section in sections:
            lines = [line.strip() for line in (section.get("texte") or "").splitlines() if line.strip()]
            for i, line in enumerate(lines):
                if marker not in _normalized(line.replace("’", "'")):
                    continue
                number = str(section.get("numero") or "")
                heading = str(section.get("titre") or "")
                article = heading if heading.startswith(f"{number}.") else " ".join(filter(None, (number, heading)))
                pages = re.sub(r"^(?:p(?:ages?)?\.?)\s*", "", str(section.get("pages_section") or ""),
                               flags=re.I)
                actions.append({
                    "status": "document",
                    "title": title,
                    "action": line,
                    "excerpt": " ".join(lines[i:i + 2])[:300],
                    "source": {
                        **notice,
                        "filename": section.get("filename"),
                        "article": article,
                        "pages": pages,
                    },
                })
                break
            else:
                continue
            break

    if offer["opportunity_type"] == "bon_commande":
        actions.append({
            "status": "verify",
            "title": "Conformité du produit et capacité de livraison",
            "action": "La fiche du produit proposé et sa disponibilité ne sont pas établies par l’avis. La conformité et la capacité de livraison restent à confirmer côté entreprise.",
            "source": notice,
        })
    elif offer.get("guarantee_status") == "capacity_unknown" or any(
        lot.get("guarantee_status") == "capacity_unknown" for lot in lots
    ):
        actions.append({
            "status": "verify",
            "title": "Capacité de cautionnement de l’entreprise",
            "action": "Le profil de l’entreprise ne renseigne pas de plafond de garantie. La capacité à constituer les cautions publiées reste à établir.",
            "source": notice,
        })
    elif not lots and controls.get("caution_vs_capacite") == "inconnu" and offer.get("guarantee") is None:
        actions.append({
            "status": "verify", "title": "Montant de caution non établi",
            "action": "Les données extraites ne permettent pas d’établir le montant ou une dispense de caution provisoire.",
            "source": notice,
        })
    return actions
