from opportunity_actions import build_actions
from opportunity_requirements import build_requirements


def test_purchase_notice_action_references_actual_requirement():
    offer = {
        "deadline": "2026-11-30",
        "deadline_time": "16:30",
        "source_ref": "38/2026/INRH/CRC",
        "opportunity_type": "bon_commande",
        "url": "https://www.marchespublics.gov.ma/bdc/entreprise/consultation/show/411351",
    }
    sections = [{
        "numero": "2",
        "titre": "Caisson étanche",
        "texte": "Profondeur d’utilisation minimale de 50 mètres.",
        "filename": "Avis 38 2026 INRH CRC.pdf",
        "pages_section": "1",
    }]
    actions = build_actions(offer, sections, {"caution_vs_capacite": "inconnu"})
    assert [item["status"] for item in actions] == ["published", "document", "verify"]
    assert "16:30" in actions[0]["action"]
    assert "50 mètres" in actions[1]["excerpt"]
    assert actions[1]["source"]["filename"] == sections[0]["filename"]
    assert actions[1]["source"]["pages"] == "1"
    assert all("caution" not in item["title"].lower() for item in actions)


def test_requirements_keep_submission_stage_and_real_page_numbers():
    offer = {"source_ref": "EX/2026", "opportunity_type": "appel_offres",
             "lots": [{"number": 1}]}
    rc = {"filename": "RC.pdf", "extracted_text": """
----- PAGE 2 -----
Article 5 : Conditions requises des concurrents
Le candidat doit disposer de deux références de fourniture de matériels.
Article 6 : Présentation des dossiers des concurrents et pièces justificatives à fournir
1- Pour chaque concurrent, au moment de la présentation des offres :
La déclaration sur l’honneur.
----- PAGE 3 -----
2 - Pour le concurrent auquel il est envisagé d’attribuer le marché :
Une attestation de régularité fiscale de moins d’un an.
II. Le deuxième dossier électronique
L’acte d’engagement et le bordereau des prix.
"""}
    cps = {"filename": "CPS.pdf", "extracted_text": """
----- PAGE 4 -----
Article 2 : Consistance des matériels
- Lot n° 1 : Équipements
Article Désignation Quantité
1 Câble RJ45 3 m 30
Article 30 : Prescriptions techniques
----- PAGE 15 -----
LOT 1 : Équipements
Prix n°1 : Câble Ethernet de catégorie 6.
----- PAGE 16 -----
Page 16 et dernière
Lot 1 : reprise du titre
"""}
    actions = {item["title"]: item for item in build_requirements(offer, [rc, cps])}
    eligibility = actions["Qualifications et conditions · Conditions requises des concurrents"]
    assert "deux références" in eligibility["action"] and eligibility["source"]["article"] == "Article 5"
    deposit = actions["Pièces administratives au dépôt"]
    assert deposit["source"]["pages"] == "2" and "déclaration" in deposit["action"]
    award = actions["Pièces demandées à l’attributaire pressenti"]
    assert award["source"]["pages"] == "3" and "fiscale" in award["action"]
    assert "fiscale" not in deposit["action"]
    rows = actions["Lot 1 · articles et quantités"]
    assert "Câble RJ45 3 m × 30" in rows["action"] and rows["source"]["article"] == "Article 2"
    assert actions["Lot 1 · prescriptions techniques"]["source"]["pages"] == "15"
    assert all(item["status"] == "document" for item in actions.values())


def test_conflicting_quantities_are_marked_unclear_with_a_reason():
    offer = {"source_ref": "EX/2026", "opportunity_type": "appel_offres",
             "lots": [{"number": 1}]}
    cps = {"filename": "CPS.pdf", "extracted_text": """
----- PAGE 5 -----
Article 2 : Consistance
Lot 1 : Équipements
Article Désignation Quantité
1 Routeur 8
2 Switch 4
"""}
    bpu = {"filename": "BDPE_LOT_1.pdf", "extracted_text": """
----- PAGE 1 -----
Article Désignation Quantité Prix unitaire (HT)
1 Routeur 12 -
2 Switch 4 -
"""}
    actions = build_requirements(offer, [cps, bpu])
    disputed = next(item for item in actions if "divergentes" in item["title"])
    assert disputed["status"] == "verify" and "articles 1" in disputed["action"]
    confirmed = next(item for item in actions if "articles et quantités" in item["title"])
    assert "Switch × 4" in confirmed["action"] and "Routeur" not in confirmed["action"]
