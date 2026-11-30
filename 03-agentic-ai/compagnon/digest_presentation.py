"""Render the daily decision brief shared by email and dry-run previews."""
from datetime import date
from html import escape
from urllib.parse import quote, urlsplit, urlunsplit

_LABELS = {"GO": "À préparer", "A_ETUDIER": "À étudier", "NO_GO": "À écarter"}


def render_digest(company: str, day: str, content: dict) -> dict[str, str]:
    dashboard = content["lien_dashboard"]
    parsed = urlsplit(dashboard)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("URL du tableau de bord invalide")
    items = content.get("top_matchs", [])
    cards = []
    for item in items:
        ref = str(item["reference"])
        label = _LABELS.get(item.get("verdict"), "À étudier")
        scope = f" · Lot {item['lot_number']}" if item.get("lot_number") else ""
        detail = urlunsplit((parsed.scheme, parsed.netloc, "/offres", "reference=" + quote(ref, safe=""), ""))
        risks = [str(r) for r in item.get("risques", []) if r][:2]
        citation = item.get("citation") or {}
        source = " · ".join(str(citation[k]) for k in ("reference", "article", "pages") if citation.get(k))
        note = item.get("decision_reason") or citation.get("constat") or ""
        points = "".join(f"<li>{escape(r)}</li>" for r in risks)
        risks_html = f'<ul style="padding-left:20px">{points}</ul>' if points else ""
        deadline = " · ".join(str(item[k]) for k in ("remise", "heure_remise") if item.get(k))
        cards.append(f"""
          <table role="presentation" width="100%" style="background:#fff;border:1px solid #d6e4dc;border-radius:12px;margin:0 0 14px">
            <tr><td style="padding:20px">
              <p style="margin:0;color:#19604a;font-size:13px"><strong>{escape(label + scope)}</strong> · {escape(ref)}</p>
              <h2 style="font-size:18px;margin:8px 0">{escape(str(item["objet"]))}</h2>
              <p style="margin:0;color:#52635b;font-size:13px">{escape(deadline or 'Clôture à confirmer')}</p>
              {f'<p>{escape(str(note))}</p>' if note else ''}
              {risks_html}
              {f'<p style="color:#52635b;font-size:12px">{escape(source)}</p>' if source else ''}
              <a href="{escape(detail)}" style="color:#17654b;font-weight:bold">Consulter le dossier →</a>
            </td></tr>
          </table>""")
    counts = content.get("verdicts", {})
    summary = " · ".join(f"{counts.get(key, 0)} {label}" for key, label in
                         (("go", "à préparer"), ("a_etudier", "à étudier"), ("no_go", "à écarter")))
    display_day = date.fromisoformat(day).strftime("%d/%m/%Y")
    return {
        "nom_client": company,
        "nb_appels_offres": str(len(items)),
        "lien_dashboard": dashboard,
        "sujet": f"Sou9na — {len(items)} dossiers dans votre synthèse du {display_day}",
        "corps_html": f"""<div lang="fr" style="background:#f1f5f2;padding:24px;font-family:Arial,sans-serif;color:#163526">
          <div style="max-width:620px;margin:auto">
            <div style="background:#173e31;color:#fff;border-radius:12px;padding:24px">
              <p style="margin:0;font-weight:bold">Sou9na</p>
              <h1 style="font-size:25px;margin:8px 0">Votre synthèse du {display_day}</h1>
              <p style="margin:0">{escape(company)} · {escape(summary)}</p>
            </div>
            <div style="margin:18px 0">{''.join(cards) or '<p>Aucun dossier ouvert et documenté dans cette sélection.</p>'}</div>
            <p><a href="{escape(dashboard)}" style="background:#173e31;color:#fff;border-radius:8px;padding:12px 18px;display:inline-block;text-decoration:none">Ouvrir Sou9na</a></p>
          </div>
        </div>""",
    }


# Body for the Meta template `digest` (fr), in the registry's positional order.
WHATSAPP_BODY = (
    "Bonjour {{1}}, votre synthèse Sou9na est prête. "
    "{{2}} dossier(s) à examiner. Consultez les priorités, les échéances "
    "et les pièces officielles dans votre espace Sou9na : {{3}}."
)
