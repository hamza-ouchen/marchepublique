"""Compare published lot amounts with the independently declared company limits."""


def lot_financial_status(lot, company):
    estimate = lot.get("estimate_mad")
    guarantee = lot.get("guarantee_mad")
    minimum = company.get("budget_min")
    maximum = company.get("budget_max")
    guarantee_limit = company.get("max_guarantee")
    budget = "unknown"
    if estimate is not None:
        if maximum is not None and estimate > float(maximum):
            budget = "above"
        elif minimum is not None and estimate < float(minimum):
            budget = "below"
        elif minimum is not None or maximum is not None:
            budget = "within"
    if guarantee is None:
        caution = "unknown"
    elif guarantee == 0:
        caution = "not_required"
    elif guarantee_limit is None:
        caution = "capacity_unknown"
    else:
        caution = "within" if guarantee <= float(guarantee_limit) else "above"
    return {"budget_status": budget, "guarantee_status": caution}
