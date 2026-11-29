import Link from "next/link";
import { decisionAmounts, formatDeadline, formatMoney, formatRegion, opportunityHref } from "@/lib/tender-presentation";
import type { Lang, Opportunity } from "@/lib/types";

const copy = {
  fr: {
    types: { appel_offres: "Appel d’offres", bon_commande: "Bon de commande", consultation: "Consultation" },
    verdict: { go: "GO", study: "À étudier", nogo: "NO-GO" },
    match: "Match", lot: "Lot", deadline: "Date limite", region: "Région",
    estimate: "Estimation", guarantee: "Caution provisoire", exempt: "Non exigée", unknown: "Non établie",
    perLot: "Voir les lots", budget: "Hors budget",
    review: "Voir l’analyse", download: "DCE ZIP", loading: "Téléchargement…", save: "Enregistrer", saved: "Enregistré",
  },
  ar: {
    types: { appel_offres: "طلب عروض", bon_commande: "سند طلب", consultation: "استشارة" },
    verdict: { go: "يمكن التحضير", study: "قيد الدراسة", nogo: "غير مناسب" },
    match: "المطابقة", lot: "الحصة", deadline: "آخر أجل", region: "الجهة",
    estimate: "المبلغ التقديري", guarantee: "الضمان المؤقت", exempt: "غير مطلوب", unknown: "لم يُحدَّد",
    perLot: "عرض الحصص", budget: "فوق الميزانية",
    review: "عرض التحليل", download: "ملف ZIP", loading: "جارٍ التنزيل…", save: "حفظ", saved: "تم الحفظ",
  },
};

const verdictStyles = {
  go: "bg-greenbg text-[#15543f]",
  study: "bg-amberbg text-[#74490d]",
  nogo: "bg-redbg text-[#8f3028]",
};

const quietButton = "inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink transition hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-greenbrand disabled:opacity-50 sm:px-3 sm:text-sm";

type CardOffer = Pick<Opportunity, "id" | "source_ref" | "title" | "card_title" | "buyer" | "city" | "opportunity_type" |
  "deadline" | "deadline_time" | "amount" | "guarantee" | "guarantee_status" | "multi_lot" | "lots" | "best_lot" |
  "match_score" | "verdict" | "decision_reason" | "reasons" | "budget_status" | "saved">;

export default function TenderCard({ offer, lang, downloading, downloadDisabled, onSave, onDownload }: {
  offer: CardOffer; lang: Lang; downloading: boolean; downloadDisabled: boolean;
  onSave: () => void; onDownload: () => void;
}) {
  const t = copy[lang];
  const title = offer.card_title || offer.title[lang];
  const score = offer.multi_lot && offer.best_lot == null ? null : offer.match_score;
  const { estimate, guarantee, exempt } = decisionAmounts(offer);
  const scope = offer.best_lot == null ? "" : ` · ${t.lot} ${offer.best_lot}`;
  const unavailable = offer.multi_lot && !scope ? t.perLot : t.unknown;
  const reason = offer.decision_reason || offer.reasons[0];

  const href = opportunityHref(offer.id);
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-white transition hover:border-greenbrand/40">
      <div className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,0.82fr)] lg:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
            <bdi className="font-mono font-semibold text-ink">{offer.source_ref}</bdi>
            <span>{t.types[offer.opportunity_type]}</span>
          </div>
          <h3 className="mt-2 break-words font-display text-lg font-bold leading-tight text-ink sm:text-xl">
            <Link href={href} title={offer.title[lang]} className="rounded-sm hover:text-greenbrand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-greenbrand">{title}</Link>
          </h3>
          {offer.buyer[lang] && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{offer.buyer[lang]}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className={`rounded-md px-2 py-1 text-xs font-bold ${verdictStyles[offer.verdict]}`}>{t.verdict[offer.verdict]}</span>
            {score !== null && <span className="font-semibold text-ink">{t.match} <bdi className="tabular-nums">{score}/100</bdi>{scope}</span>}
            {offer.budget_status === "above" && <span className="rounded-md bg-amberbg px-2 py-1 text-xs font-bold text-[#74490d]">{t.budget}</span>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-paper/55 px-3 py-3 sm:px-4">
          <div className="min-w-0"><dt className="text-xs text-muted">{t.deadline}</dt><dd className="mt-0.5 text-sm font-bold text-ink"><bdi>{formatDeadline(offer.deadline, offer.deadline_time, lang)}</bdi></dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">{t.region}</dt><dd className="mt-0.5 text-sm font-semibold text-ink">{formatRegion(offer.city) || "—"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">{t.estimate}{scope}</dt><dd className="mt-0.5 text-sm font-bold text-ink"><bdi>{estimate == null ? unavailable : formatMoney(estimate, lang)}</bdi></dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">{t.guarantee}{scope}</dt><dd className="mt-0.5 text-sm font-semibold text-ink"><bdi>{exempt ? t.exempt : guarantee == null ? unavailable : formatMoney(guarantee, lang)}</bdi></dd></div>
        </dl>
      </div>
      <div className="flex flex-col gap-2 border-t border-line/70 px-4 py-2 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
        {reason && <p className="text-sm leading-relaxed text-muted">{reason}</p>}
        <div className="flex flex-wrap items-center gap-2 lg:ms-auto lg:shrink-0">
          <button type="button" onClick={onSave} aria-pressed={offer.saved} className={quietButton}>
            <span aria-hidden="true" className={offer.saved ? "text-amberbrand" : ""}>{offer.saved ? "\u2605" : "\u2606"}</span>
            {offer.saved ? t.saved : t.save}
          </button>
          <button type="button" onClick={onDownload} disabled={downloadDisabled} className={quietButton}>{downloading ? t.loading : t.download}</button>
          <Link href={href} className="inline-flex min-h-11 items-center rounded-lg bg-greenbrand px-3 text-sm font-bold text-white hover:bg-[#18553f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-greenbrand">
            {t.review}
          </Link>
        </div>
      </div>
    </article>
  );
}
