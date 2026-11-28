from opportunity_actions import build_actions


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
