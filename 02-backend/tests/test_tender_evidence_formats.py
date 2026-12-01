from opportunity_requirements import build_requirements, decision_evidence


def test_delay_penalty_and_required_technical_note_use_their_own_pages():
    offer = {"source_ref": "10/2026", "opportunity_type": "appel_offres"}
    documents = [
        {
            "filename": "CPS.pdf",
            "extracted_text": """----- PAGE 12 -----
12
ARTICLE 25 : PENALITES POUR RETARD
Une pénalité par jour calendaire de retard d’un (1) pour mille du montant du marché.
Le montant cumulé est plafonné à huit pour cent (8%) du montant du marché.
Lorsque le plafond des pénalités est atteint, l’autorité compétente peut résilier le marché.
----- PAGE 18 -----
18
BORDEREAU DES PRIX - DETAILS ESTIMATIFS""",
        },
        {
            "filename": "RC.pdf",
            "extracted_text": """----- PAGE 8 -----
8
ARTICLE 18 : LISTE DES PIECES JUSTIFIANT LES CAPACITES ET QUALITES DES CONCURRENTS
B/ Dossier technique
Le concurrent doit présenter :
Une note indiquant les moyens humains et techniques du concurrent.
C/ Offre financière
L’acte d’engagement est exigé.""",
        },
    ]
    actions = build_requirements(offer, documents)
    clause = next(action for action in actions if "penalty" in action)
    assert clause["penalty"]["daily_rate"] == 1
    assert clause["penalty"]["daily_unit"] == "‰"
    assert clause["penalty"]["cap_percent"] == 8
    assert clause["penalty"]["termination_at_cap"]
    assert (clause["source"]["article"], clause["source"]["pages"]) == ("Article 25", "12")
    proof = next(action for action in actions if action.get("category") == "technical_proof")
    assert (proof["source"]["article"], proof["source"]["pages"]) == ("Article 18", "8")
    pending = next(action for action in actions if "quantités non établies" in action["title"])
    assert pending["source"]["pages"] == "18"
    facts = decision_evidence(offer, documents)[None]
    assert facts["qualification_manual"] and facts["checklist"]
    assert not facts["qualification_complete"] and not facts["quantities"]


def test_price_number_unit_and_wrapped_description_on_each_lot():
    offer = {"source_ref": "65IUH2C/2026", "opportunity_type": "appel_offres",
             "multi_lot": True, "lots": [{"number": 1}, {"number": 2}]}
    docs = [{"filename": "CPS.pdf", "extracted_text": """----- PAGE 3 -----
3
Article 2. : Consistance de Matériel
- Lot N°1 : Robotique
Prix N° Désignation des Prestations Unité Quantité
1 Drone de catégorie professionnelle U 3
2
Kit de cellule robotisée
avec architecture ouverte
U 1
----- PAGE 4 -----
4
- Lot N°2 : Réseau
Prix N° Désignation des Prestations Unité Quantité
1 Console KVM format 2U U 1
2 Routeur entreprise U 3"""}]
    evidence = decision_evidence(offer, docs)
    assert all(evidence[lot]["quantities"] for lot in (1, 2))
    assert "Kit de cellule robotisée avec architecture ouverte × 1" in evidence[1]["scope_text"]
    assert "Console KVM format 2U × 1" in evidence[2]["scope_text"]
    assert "Drone" not in evidence[2]["scope_text"]


def test_bordereau_reads_quantity_column_and_ignores_price_and_total():
    offer = {"source_ref": "11/ENSEM/2026", "opportunity_type": "appel_offres"}
    sheet = {
        "filename": "AOO_11_ENSEM_2026_-_BPDE.xlsx",
        "extracted_text": (
            "Art.\tDésignation\tUnité de mesure\tQuantité\tPU HT\tPT HT\n"
            "1\tStation scientifique\tU\t1\t\t0.00\n"
            "2\tPC Portable type 1\tU\t2\t\t0.00\n"
            "TOTAL\t\t\t\t\t0.00"
        ),
    }
    scope = decision_evidence(offer, [sheet])[None]["scope_text"]
    assert scope == "1. Station scientifique × 1 • 2. PC Portable type 1 × 2"


def test_reference_threshold_is_published_but_requires_company_evidence():
    offer = {"source_ref": "65IUH2C/2026", "opportunity_type": "appel_offres",
             "multi_lot": True, "lots": [{"number": 1}, {"number": 2}]}
    docs = [{"filename": "RC LOT 2.pdf", "extracted_text": """----- PAGE 5 -----
Article 6 : Pièces justificatives à fournir
B. Le dossier technique comprend :
Des attestations de référence pour des prestations similaires.
Ne sont acceptées que les attestations dont le montant est supérieur ou égal à 50% du montant de l’estimation (minimum 2 attestations)."""}]
    actions = build_requirements(offer, docs)
    item = next(item for item in actions if item.get("category") == "technical_references")
    assert item["lot"] == 2 and item["source"]["pages"] == "5"
    assert "au moins 2 attestations" in item["action"] and "50 %" in item["action"]
    evidence = decision_evidence(offer, docs)
    assert not evidence[1]["qualification_references"]
    assert evidence[2]["qualification_references"] and not evidence[2]["qualification_complete"]
