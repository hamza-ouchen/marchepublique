import Link from "next/link";
import { decisionAmounts, formatDeadline, formatMoney, formatRegion, opportunityHref, verdictLabels } from "@/lib/tender-presentation";
import { nextTask } from "./decision-brief";
import type { Lang, Opportunity } from "@/lib/types";

export default function TenderCard({offer:o,lang,onReview,onSave,onDownload,saving,downloading}: {
  offer: Opportunity; lang: Lang; onReview:()=>void; onSave:()=>void; onDownload:()=>void; saving:boolean; downloading:boolean;
}) {
  const ar = lang === "ar";
  const {estimate,guarantee,exempt}=decisionAmounts(o);
  const pending=o.multi_lot && o.best_lot == null;
  const scope=o.best_lot == null ? "" : (ar?" · الحصة ":" · Lot ")+o.best_lot;
  const unknown=ar?"غير محدّد":"Non établie";
  return <article className="bid-card">
    <div className="bid-main"><div className="bid-meta"><span className={"verdict-tag "+(pending?"study":o.verdict)}>{verdictLabels[lang][pending?"pending":o.verdict]}{scope}</span>
      <bdi>{o.source_ref}</bdi></div>
      <h2><Link href={opportunityHref(o.id)} title={o.title[lang]}>{o.card_title || o.title[lang]}</Link></h2>
      <p className="bid-buyer">{o.buyer[lang]}{o.city && " · "+formatRegion(o.city)}</p>
      {o.decision_reason && <p className="bid-reason" dir="auto">{o.decision_reason}</p>}
      <p className="bid-task"><span>{ar?"الخطوة التالية":"À faire"}</span> {nextTask(o,lang)}</p>
    </div>
    <div className="bid-numbers"><div><span>{ar?"آخر أجل":"Clôture"}</span><strong>{formatDeadline(o.deadline,o.deadline_time,lang)}</strong></div>
      <div><span>{ar?"التقدير":"Estimation"}{scope}</span><strong>{estimate==null?unknown:formatMoney(estimate,lang)}</strong></div>
      <div><span>{ar?"الضمان":"Caution"}{scope}</span><strong>{exempt?(ar?"غير مطلوب":"Non exigée"):guarantee==null?unknown:formatMoney(guarantee,lang)}</strong></div></div>
    <footer><span className="bid-score">{o.match_score!=null && !pending && <>{ar?"المطابقة":"Match"} <bdi>{o.match_score}/100</bdi></>}</span>
      <div><button type="button" className="bid-text" disabled={downloading} onClick={onDownload}>{downloading?"…":"DCE ZIP"}</button>
      <button type="button" className="review-secondary" disabled={saving} aria-pressed={o.saved} onClick={onSave}>{o.saved?(ar?"متابَع":"Suivi"):(ar?"متابعة":"Suivre")}</button>
      <button type="button" className="review-primary" onClick={onReview}>{ar?"عرض التحليل":"Voir l’analyse"} <span aria-hidden="true">{ar?"←":"→"}</span></button></div></footer>
  </article>;
}
