"""Client-facing checks linked to the notice or to a specific extracted clause."""

import re
from unicodedata import normalize


def _normalized(text: str) -> str:
    return normalize("NFKD", text).encode("ascii", "ignore").decode().lower()


def build_actions(offer: dict, sections: list[dict], controls: dict) -> list[dict]:
    notice = {"reference": offer["source_ref"], "url": offer.get("url")}
    actions = []
    if offer["deadline"]:
        deadline = " à ".join(filter(None, (offer["deadline"], offer.get("deadline_time"))))
        actions.append({
            "status": "published",
            "title": "Dépôt des devis" if offer["opportunity_type"] == "bon_commande" else "Dépôt des offres",
            "action": f"Préparer le dépôt avant le {deadline}. Vérifier les éventuels rectificatifs sur le portail.",
            "source": notice,
        })

    rules = (
        ("profondeur d'utilisation minimale", "Profondeur minimale",
         "Vérifier la profondeur certifiée sur la fiche du matériel proposé."),
        ("visite obligatoire", "Modalités de visite",
         "Lire les conditions de visite et conserver le justificatif si le dossier le demande."),
        ("delai d'execution", "Délai d’exécution",
         "Comparer le délai contractuel et son point de départ avec votre planning."),
        ("caution provisoire", "Caution provisoire",
         "Vérifier le montant, la forme et la date de validité demandés."),
        ("fiches techniques", "Fiches techniques",
         "Relever les fiches demandées et leur mode de transmission dans cette pièce."),
    )
    for marker, title, action in rules:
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
                    "action": action,
                    "excerpt": " ".join(lines[i:i + 2])[:200],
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
            "action": "Comparer chaque caractéristique minimale de l’avis à la fiche fabricant et confirmer la disponibilité avant de chiffrer.",
            "source": notice,
        })
    elif controls.get("caution_vs_capacite") in {"risque", "inconnu", "ko"} and not any(
        item["title"] == "Caution provisoire" for item in actions
    ):
        actions.append({
            "status": "verify",
            "title": "Caution à confirmer",
            "action": "Relever le montant dans l’avis ou le règlement de consultation et vérifier sa compatibilité avec votre capacité financière.",
            "source": notice,
        })
    return actions
