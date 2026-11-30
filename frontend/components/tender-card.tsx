import Link from "next/link";
import { decisionAmounts, formatDate, formatMoney, formatRegion, opportunityHref, verdictLabels } from "@/lib/tender-presentation";
import { followingLabels } from "@/lib/tender-i18n";
import { nextTask } from "./decision-brief";
import { DecisionStatuses, TenderDeadline } from "./decision-status";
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
    <div className="bid-main"><div className="bid-meta"><span className={"verdict-tag "+(pending?"study":o.verdict)}>
      <span aria-hidden="true">{pending || o.verdict === "study" ? "◷" : o.verdict === "go" ? "✓" : "×"}</span> {verdictLabels[lang][pending?"pending":o.verdict]}{scope}</span>
      <bdi dir="ltr">{o.source_ref}</bdi></div>
      <h2><Link href={opportunityHref(o.id)} title={o.title[lang]}>{o.card_title || o.title[lang]}</Link></h2>
      <p className="bid-buyer"><bdi>{o.buyer[lang]}</bdi>{o.city && <> · <bdi dir="ltr">{formatRegion(o.city)}</bdi></>}</p>
      <DecisionStatuses offer={o} lang={lang}/>
      <p className="bid-task" title={o.decision_reason}><span>{ar?"الخطوة التالية":"À faire"}</span> {nextTask(o,lang)}</p>
    </div>
    <div className="bid-numbers"><div><span>{ar?"آخر أجل":"Clôture"}</span><TenderDeadline offer={o} lang={lang}/></div>
      <div><span>{ar?"التقدير":"Estimation"}{scope}</span><strong>{estimate==null?unknown:<bdi dir="ltr">{formatMoney(estimate)}</bdi>}</strong></div>
      <div><span>{ar?"الضمان":"Caution"}{scope}</span><strong>{exempt?(ar?"غير مطلوب":"Non exigée"):guarantee==null?unknown:<bdi dir="ltr">{formatMoney(guarantee)}</bdi>}</strong></div></div>
    <footer><span className="bid-score">{o.match_score!=null && !pending && <>{ar?"المطابقة":"Match"} <bdi dir="ltr">{o.match_score}/100</bdi>{o.review?.calculated_at && <> · {ar?"حُسب في":"Calculé le"} {formatDate(o.review.calculated_at,lang)}</>}</>}</span>
      <div><button type="button" className="review-secondary" disabled={downloading} onClick={onDownload}><span aria-hidden="true">↓ </span>{downloading?"…":ar?"تحميل ملف المناقصة":"Télécharger le DCE"}</button>
      <button type="button" className="review-secondary" disabled={saving} aria-pressed={o.saved} onClick={onSave}>{followingLabels[lang][o.saved?"unfollow":"follow"]}</button>
      <button type="button" className="review-primary" onClick={onReview}>{ar?"عرض التحليل":"Voir l’analyse"} <span aria-hidden="true">{ar?"←":"→"}</span></button></div></footer>
  </article>;
}
