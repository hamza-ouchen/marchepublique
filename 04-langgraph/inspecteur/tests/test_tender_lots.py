from inspecteur.tender_lots import extract_lots


TENDER = {"lots": ["Lot 1 - Achat de matériels informatiques", "Lot 2 - Fournitures informatiques"]}
NOTICE = {"id": 1, "filename": "Avis.pdf", "extracted_text": """
----- PAGE 1 -----
Montant du cautionnement provisoire est de :
• LOT n° 1 : 5 600,00 DH
• LOT n° 2 : 8 600,00 DH
L’Estimation du coût par lot :
• Lot n° 1 : 470 112,00 DH TTC
• Lot n° 2 : 719 532,00 DHS TTC
Le contenu, la présentation
"""}
CPS = {"id": 2, "filename": "CPS.pdf", "extracted_text": """
----- PAGE 8 -----
Article 12. : Délai d’exécution et lieux de livraison
Pour chaque lot : Le délai d’exécution du marché est fixé à Quarante Cinq (45)
jours à compter de la date indiquée dans l’ordre de service.
----- PAGE 9 -----
Article 15. : Le cautionnement définitif doit être constitué dans un délai de 20 jours
"""}


def test_published_amounts_and_execution_match_the_correct_lots():
    one, two = extract_lots(TENDER, [NOTICE, CPS])
    assert (one["estimate_mad"], one["guarantee_mad"]) == (470112, 5600)
    assert (two["estimate_mad"], two["guarantee_mad"]) == (719532, 8600)
    assert one["execution"]["days"] == two["execution"]["days"] == 45
    assert one["execution"]["starts_from"] == "ordre de service"
    assert one["sources"]["execution"][0]["page"] == 8
    assert one["sources"]["execution"][0]["article"] == "12"


def test_unknown_guarantee_is_distinct_from_explicit_exemption():
    notice = {"id": 1, "filename": "Avis.pdf", "extracted_text": "Caution provisoire :\nLot 1 : Néant\n"}
    one, two = extract_lots(TENDER, [notice])
    assert one["guarantee_mad"] == 0
    assert two["guarantee_mad"] is None
    assert two["estimate_mad"] is None


def test_conflicting_estimates_are_flagged():
    different = {"id": 3, "filename": "Avis bis.pdf",
                 "extracted_text": "Estimation du coût : Lot 1 : 510 000 MAD\n"}
    one, two = extract_lots(TENDER, [NOTICE, different])
    assert one["estimate_mad"] is None and one["conflicts"] == ["estimate_mad"]
    assert two["estimate_mad"] == 719532


def test_table_columns_supply_each_lot_amount_and_ignore_article_numbers():
    notice = {"id": 3, "filename": "Avis.docx", "extracted_text": """
Référence	Lots	Estimation DH TTC	Caution provisoire
11/2026	Lot N°1 : Laboratoires	200 640,00	4 000,00 DH
	Lot N°2 : Digital	441 600,00	8 000,00 DH
"""}
    one, two = extract_lots({"lots": []}, [notice])
    assert (one["estimate_mad"], one["guarantee_mad"]) == (200640, 4000)
    assert (two["estimate_mad"], two["guarantee_mad"]) == (441600, 8000)
    assert extract_lots({"lots": ["Lot 1", "Lot 15"]}, []) == []


def test_terms_grouped_by_lot_and_listed_execution():
    notice = {"id": 4, "filename": "Avis.pdf", "extracted_text": """
Lot N°1 : Achat de matériels informatiques
Estimation du coût : 30 000 DH TTC
Caution provisoire : 300 DH
Lot N°2 : Fournitures informatiques
Estimation du coût : 60 000 DH TTC
Caution provisoire : 500 DH
Délai d’exécution : lot 1 : 30 jours à compter de l’ordre de service ; lot 2 : 2 mois
"""}
    one, two = extract_lots(TENDER, [notice])
    assert (one["estimate_mad"], one["guarantee_mad"]) == (30000, 300)
    assert (two["estimate_mad"], two["guarantee_mad"]) == (60000, 500)
    assert one["execution"]["days"] == 30
    assert one["execution"]["starts_from"] == "ordre de service"
    assert two["execution"]["label"] == "2 mois"
