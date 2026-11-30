"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DecisionBrief from "./decision-brief";
import OpportunityLots from "./opportunity-lots";
import ReviewPlan from "./review-plan";
import SourceReference from "./source-reference";
import PreparationLink from "./preparation-link";
import { api } from "@/lib/api";
import { formatRegion, opportunityHref } from "@/lib/tender-presentation";
import { followingLabels } from "@/lib/tender-i18n";
import type { Lang, Opportunity, OpportunityAction, OpportunityDetail } from "@/lib/types";

const scheduleLine = /^\d+\.\s+(.+?)\s+×\s+\S/;

function OfferOverview({ offer, actions, lang }: {
  offer: Opportunity;
  actions: OpportunityAction[];
  lang: Lang;
}) {
  const ar = lang === "ar";
  const selected = offer.multi_lot ? offer.best_lot : null;
  const lot = offer.lots?.find(item => item.number === selected);
  const scope = (lot?.title || offer.card_title || offer.title[lang])?.trim().replace(/[\s.;]+$/, "");
  const subject = scope && scope.length > 144 ? scope.slice(0, 144).replace(/\s+\S*$/, "") + "…" : scope;
  const schedule = actions.filter(action => action.category === "quantities"
    && (!offer.multi_lot || (selected != null && action.lot === selected)))
    .map(action => ({
      action,
      examples: action.action.split(" • ").flatMap(line => {
        const row = scheduleLine.exec(line);
        return row && row[1].length <= 85 ? [row[1]] : [];
      }).slice(0, 2),
    })).find(item => item.examples.length > 0);
  if (!subject) return null;

  return <section className="mb-5 rounded-xl border border-line bg-paper/40 px-4 py-3 sm:px-5" aria-labelledby="offer-overview-title">
    <h2 id="offer-overview-title" className="text-sm font-bold text-greenbrand">
      {ar ? "ما المطلوب في هذه الصفقة؟" : "L’offre en bref"}
    </h2>
    <p className="mt-1 text-sm leading-relaxed text-ink">
      {lot?.title && <strong className="me-2 font-semibold">{ar ? `الحصة ${lot.number}` : `Lot ${lot.number}`} ·</strong>}
      <bdi dir="auto">{subject}{subject.endsWith("…") ? "" : "."}</bdi>
    </p>
    {schedule && <p className="mt-1 text-sm leading-relaxed text-muted">
      {ar ? "من نطاق العمل" : "Prestations prévues, entre autres"} · {schedule.examples.map((example, index) => (
        <span key={index}>{index > 0 && " · "}<bdi dir="auto">{example}</bdi></span>
      ))}
    </p>}
    {schedule?.action.source.filename && <SourceReference source={schedule.action.source} reference={offer.id} lang={lang} excerpt={schedule.action.action}/>}
  </section>;
}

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
  const factors = [["secteur", ar ? "القطاع" : "Secteur",25],["region",ar ? "الجهة" : "Région",15],
    ["size",ar ? "الميزانية المستهدفة" : "Budget cible",20],["caution",ar ? "الضمان" : "Caution",10],
    ["delai",ar ? "التنفيذ" : "Exécution",10],["keywords",ar ? "التأهيلات" : "Qualifications",15],["history",ar ? "السجل" : "Historique",5]] as const;
  return <dialog ref={node} className="review-drawer" aria-labelledby="review-title" dir={ar?"rtl":"ltr"} onCancel={onClose}
    onClick={event => { if (event.target === node.current) { const rect = node.current.getBoundingClientRect(); if(event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}>
    <div className="review-drawer-shell">
      <header className="drawer-top"><span>{ar ? "تحليل الفرصة" : "Analyse de l’opportunité"}</span><button type="button" onClick={onClose} aria-label={ar ? "إغلاق" : "Fermer"}>×</button></header>
      <div className="drawer-scroll">
        <div className="review-heading"><bdi dir="ltr">{o.source_ref}</bdi><h1 id="review-title" dir="auto">{o.official_title || o.title[lang]}</h1>
          <p><bdi>{o.buyer[lang]}</bdi>{o.city && <> · <bdi dir="ltr">{formatRegion(o.city)}</bdi></>}</p></div>
        <OfferOverview offer={o} actions={detail?.analysis.actions ?? []} lang={lang}/>
        <div className="review-layout">
          <DecisionBrief offer={o} lang={lang} analysis={detail?.analysis} showPenalty={false}/>
          {detail ? <ReviewPlan detail={detail} lang={lang}/> : <section className="plan-panel plan-pending">
            {!error ? <p role="status">{ar ? "جارٍ تحميل المخاطر والمراجع…" : "Chargement des risques et des pièces citées…"}</p>
              : <button type="button" className="review-secondary" onClick={()=>setAttempt(v=>v+1)}>{ar ? "إعادة تحميل التحليل" : "Réessayer de charger l’analyse"}</button>}
          </section>}
        </div>
        {o.multi_lot && <details className="review-disclosure"><summary>{ar ? "مقارنة الحصص" : "Comparer les lots"}</summary><OpportunityLots reference={o.id} lots={o.lots ?? []} lang={lang}/></details>}
        {!o.multi_lot && <details className="review-disclosure"><summary>{ar ? "تفاصيل احتساب المطابقة" : "Comprendre le Match"}</summary>
          <p>{ar ? "مساهمة كل عامل في آخر تقييم مسجل." : "Contribution de chaque facteur au dernier score enregistré."}</p>
          <dl>{factors.map(([key,label,max]) => <div key={key}><dt>{label}</dt><dd>{typeof o.breakdown[key] === "number" ? o.breakdown[key] + " / " + max : "—"}</dd></div>)}</dl></details>}
      </div>
      <footer className="drawer-actions flex-wrap gap-2"><button type="button" className="review-secondary" disabled={saving} onClick={onSave}>{followingLabels[lang][offer.saved ? "unfollow" : "follow"]}</button>
        <PreparationLink lang={lang} offer={{...o, saved:offer.saved}}/>
        <Link className="review-primary" href={opportunityHref(o.id)}>{ar?"فتح الملف الكامل":"Voir le dossier complet"} <span aria-hidden="true">↗</span></Link></footer>
    </div>
  </dialog>;
}
