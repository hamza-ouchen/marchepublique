from bid_decision import build_bid_actions, lot_risks
from lot_finance import lot_financial_status


def test_pilot_decisions_keep_guarantee_and_budget_independent():
    company = {"max_guarantee": 7000, "budget_min": 50000, "budget_max": 600000}
    lots = [
        {"number": 1, "estimate_mad": 470112, "guarantee_mad": 5600},
        {"number": 2, "estimate_mad": 719532, "guarantee_mad": 8600},
    ]
    for lot in lots:
        lot.update(lot_financial_status(lot, company))
        lot["documented_risks"] = lot_risks(lot, company)
    assert [(l["budget_status"], l["guarantee_status"]) for l in lots] == [
        ("within", "within"), ("above", "above"),
    ]
    actions = build_bid_actions({"source_ref": "15FSJESAC/2026", "lots": lots}, company, [])
    assert not any(a["status"] == "decision" for a in actions)
    assert any(a["status"] == "risk" and "1 600 MAD" in " ".join(a["action"].split()) for a in actions)
    assert any(a["status"] == "risk" and "119 532 MAD" in " ".join(a["action"].split()) for a in actions)


def test_zero_capacity_is_distinct_from_unknown_and_exempt():
    lot = {"estimate_mad": 10, "guarantee_mad": 5}
    assert lot_financial_status(lot, {"max_guarantee": 0})["guarantee_status"] == "above"
    assert lot_financial_status(lot, {})["guarantee_status"] == "capacity_unknown"
    assert lot_financial_status({**lot, "guarantee_mad": 0}, {"max_guarantee": 0})["guarantee_status"] == "not_required"
