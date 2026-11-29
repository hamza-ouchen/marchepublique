"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DecisionBrief from "./decision-brief";
import OpportunityLots from "./opportunity-lots";
import { api } from "@/lib/api";
import { opportunityHref, sourceHref } from "@/lib/tender-presentation";
import type { Lang, Opportunity, OpportunityDetail } from "@/lib/types";

export default function OpportunityReview({ offer, lang, onClose, onSave, saving }: {
  offer: Opportunity; lang: Lang; onClose: () => void; onSave: () => void; saving: boolean;
}) {
  const node = useRef<HTMLDialogElement>(null);
  const [detail,setDetail] = useState<OpportunityDetail | null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    const dialog = node.current!;
    const overflow = document.body.style.overflow;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => { dialog.close(); document.body.style.overflow = overflow; trigger?.focus(); };
  }, []);
  useEffect(() => {
    let current = true;
    setError(false);
    api.opportunityDetail(offer.id).then(value => { if(current) setDetail(value); }).catch(() => { if(current) setError(true); });
    return () => { current = false; };
  }, [offer.id,attempt]);
  const ar = lang === "ar";
  const o = detail?.opportunity ?? offer;
  const recommendations = (detail?.analysis.actions ?? []).filter(item => item.status === "recommendation");
  const factors = [["secteur", ar ? "القطاع" : "Secteur",25],["region",ar ? "الجهة" : "Région",15],
    ["size",ar ? "الميزانية المستهدفة" : "Budget cible",20],["caution",ar ? "الضمان" : "Caution",10],
    ["delai",ar ? "التنفيذ" : "Exécution",10],["keywords",ar ? "التأهيلات" : "Qualifications",15],["history",ar ? "السجل" : "Historique",5]] as const;
  return <dialog ref={node} className="review-drawer" aria-labelledby="review-title" dir={ar?"rtl":"ltr"} onCancel={onClose}
    onClick={event => { if (event.target === node.current) { const rect = node.current.getBoundingClientRect(); if(event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}>
    <div className="review-drawer-shell">
      <header className="drawer-top"><span>{ar ? "تحليل الفرصة" : "Analyse de l’opportunité"}</span><button type="button" onClick={onClose} aria-label={ar ? "إغلاق" : "Fermer"}>×</button></header>
      <div className="drawer-scroll">
        <div className="review-heading"><bdi>{o.source_ref}</bdi><h1 id="review-title">{o.card_title || o.title[lang]}</h1><p>{o.buyer[lang]}</p></div>
        <DecisionBrief offer={o} lang={lang} analysis={detail?.analysis}/>
        {o.multi_lot && <details className="review-disclosure"><summary>{ar ? "مقارنة الحصص" : "Comparer les lots"}</summary><OpportunityLots reference={o.id} lots={o.lots ?? []} lang={lang}/></details>}
        {recommendations.length > 0 && <section className="brief-tasks"><h3>{ar ? "تحضير العرض" : "Préparer la réponse"}</h3>
          {recommendations.slice(0,2).map(item => <div key={item.title}><strong>{item.title}</strong><p>{item.action}</p>
          {item.source.filename && <a className="evidence-anchor" href={sourceHref(o.id,item.source.filename,item.source.pages)}>{[item.source.filename,item.source.article,item.source.pages && "p. "+item.source.pages].filter(Boolean).join(" · ")} ↗</a>}</div>)}</section>}
        {o.risks.length > 0 && <section className="brief-tasks"><h3>{ar ? "نقاط الانتباه" : "Points d’attention"}</h3><ul>{o.risks.map(r => <li key={r} dir="auto">{r}</li>)}</ul></section>}
        {!o.multi_lot && <details className="review-disclosure"><summary>{ar ? "تفاصيل احتساب المطابقة" : "Comprendre le Match"}</summary>
          <p>{ar ? "مساهمة كل عامل في آخر تقييم مسجل." : "Contribution de chaque facteur au dernier score enregistré."}</p>
          <dl>{factors.map(([key,label,max]) => <div key={key}><dt>{label}</dt><dd>{typeof o.breakdown[key] === "number" ? o.breakdown[key] + " / " + max : "—"}</dd></div>)}</dl></details>}
        {!detail && !error && <p role="status">{ar ? "جارٍ تحميل مراجع الملف…" : "Chargement des pièces citées…"}</p>}
        {error && <button className="evidence-anchor" onClick={()=>setAttempt(v=>v+1)}>{ar ? "إعادة تحميل المراجع" : "Réessayer de charger les pièces"}</button>}
      </div>
      <footer className="drawer-actions"><button type="button" className="review-secondary" disabled={saving} onClick={onSave}>{offer.saved ? (ar?"إزالة من المتابعة":"Retirer du suivi") : (ar?"متابعة الملف":"Suivre le dossier")}</button>
        <Link className="review-primary" href={opportunityHref(o.id)}>{ar?"فتح الملف الكامل":"Voir le dossier complet"} <span aria-hidden="true">↗</span></Link></footer>
    </div>
  </dialog>;
}
