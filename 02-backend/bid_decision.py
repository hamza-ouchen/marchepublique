"""Documented next steps for the decision to prepare a bid."""


def _mad(value):
    return f"{value:,.2f}".replace(",", " ").replace(".", ",") + " MAD"


def build_bid_actions(offer, company, requirements):
    reference = {"reference": offer["source_ref"], "url": offer.get("url")}
    plan = []

    def add(title, action, source=reference, status="recommendation"):
        plan.append({"status": status, "title": title, "action": action, "source": source})

    def lot_source(lot, field):
        sources = lot.get("sources", {}).get(field) or []
        if not sources:
            return reference
        source = sources[0]
        return {**reference, "filename": source.get("document"), "pages": source.get("page"),
                "article": f"Article {source['article']}" if source.get("article") else None}

    lots = offer.get("lots") or []
    execution_risks = {}
    for lot in lots:
        if lot.get("sector_status") == "outside_sector":
            continue
        number = lot["number"]
        label = f"Lot {number}"
        guarantee_status, budget_status = lot.get("guarantee_status"), lot.get("budget_status")
        guarantee = lot.get("guarantee_mad")
        amount = lot.get("estimate_mad")
        if guarantee_status == "above":
            gap = guarantee - float(company["max_guarantee"])
            add(f"{label} · Ne pas engager la préparation",
                f"La caution publiée est de {_mad(guarantee)}, soit {_mad(gap)} au-dessus du plafond déclaré "
                f"de {_mad(company['max_guarantee'])}. Obtenir une capacité révisée et confirmée par l’établissement "
                "de garantie avant de reprendre la préparation.", lot_source(lot, "guarantee_mad"), "decision")
        elif budget_status == "above":
            add(f"{label} · Chiffrer avant de décider",
                f"L’estimation publiée de {_mad(amount)} dépasse votre budget cible de {_mad(company['budget_max'])}. "
                "Chiffrer les achats et l’exécution avant d’autoriser une exception à votre cible.",
                lot_source(lot, "estimate_mad"), "decision")
        elif guarantee_status in {"unknown", "capacity_unknown"} or budget_status in {"unknown", "below"}:
            add(f"{label} · Décision en attente de chiffrage",
                "Consolider les postes du bordereau et la marge attendue avant d’engager la préparation.",
                lot_source(lot, "estimate_mad"), "decision")
        elif lot.get("verdict") in (None, "go"):
            text = ("Le dossier indique une dispense de caution." if guarantee_status == "not_required" else
                    f"La caution de {_mad(guarantee)} est dans votre plafond de {_mad(company['max_guarantee'])}.")
            add(f"{label} · Priorité à la préparation",
                f"{text} L’estimation est dans votre budget cible. Confirmer les coûts, la conformité des articles "
                "et la disponibilité fournisseur avant la décision de dépôt.",
                lot_source(lot, "guarantee_mad"), "decision")
        if budget_status == "above":
            over = amount - float(company["budget_max"])
            add(f"{label} · Risque de budget",
                f"L’estimation dépasse la cible interne de {_mad(over)}. Comparer le coût réel, les frais et la marge "
                "au budget que votre entreprise peut engager.", lot_source(lot, "estimate_mad"), "risk")
        if guarantee_status == "unknown":
            add(f"{label} · Caution non établie",
                "Aucune valeur utilisable ne permet de comparer la caution de ce lot au plafond de l’entreprise.",
                lot_source(lot, "guarantee_mad"), "verify")
        execution = lot.get("execution") or {}
        if execution.get("label"):
            term = execution["label"]
            if execution.get("starts_from"):
                term += " (point de départ : " + execution["starts_from"] + ")"
            source = lot_source(lot, "execution")
            key = (term, source.get("filename"), source.get("article"), source.get("pages"))
            execution_risks.setdefault(key, (source, []))[1].append(str(number))
    for (term, _, _, _), (source, numbers) in execution_risks.items():
        label = ("Lot " if len(numbers) == 1 else "Lots ") + ", ".join(numbers)
        add(f"{label} · Risque de disponibilité",
            f"Le délai publié est de {term}. Demander des délais écrits aux fournisseurs et intégrer une marge "
            "pour la livraison ou le remplacement des articles.", source, "risk")

    by_title = {item["title"]: item for item in requirements if item["status"] == "document"}
    technical = by_title.get("Documentation technique par article")
    if technical:
        add("Éviter l’écartement pour dossier technique incomplet",
            "Pour le lot retenu, attribuer une fiche fabricant ou une notice à chaque ligne du bordereau. "
            "Indiquer la page qui démontre chaque spécification minimale et isoler les écarts avant le dépôt.",
            technical["source"])
    financial = by_title.get("Pièces de l’offre financière")
    if financial:
        add("Fixer votre prix plancher avant de finaliser l’offre",
            "Chiffrer les achats, la livraison, la garantie et les frais financiers par ligne. Ajouter une provision "
            "pour les aléas et la marge minimale. Contrôler les quantités, les totaux HT et la TVA du bordereau.",
            financial["source"])
    admin = by_title.get("Pièces administratives au dépôt")
    if admin:
        add("Prévenir un rejet administratif",
            "Attribuer les pièces de dépôt à une personne de l’équipe. Contrôler le signataire, le reçu de caution "
            "lorsqu’il est exigé et la présence des fichiers dans leurs enveloppes avant l’envoi.",
            admin["source"])
    return plan
