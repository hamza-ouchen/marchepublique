import type { Lang, Opportunity } from "./types";

export const verdictLabels = {
  fr: { go: "GO", study: "À étudier", nogo: "NO-GO", pending: "À confirmer" },
  ar: { go: "يمكن التحضير", study: "قيد الدراسة", nogo: "غير مناسب", pending: "في انتظار التحقق" },
};

export function opportunityHref(reference: string): string {
  return `/offres?reference=${encodeURIComponent(reference)}`;
}

export function sourceHref(reference: string, filename: string, pages?: string | number | null) {
  const params = new URLSearchParams({ reference, filename });
  const page = String(pages ?? "").match(/^(?:p(?:ages?)?\.?\s*)?([1-9]\d*)\b/i);
  if (page) params.set("page", page[1]);
  return "/source?" + params;
}

const regions: Record<string, string> = {
  "beni-mellal-khenifra": "Béni Mellal-Khénifra",
  "casa-settat": "Casablanca-Settat",
  "casablanca-settat": "Casablanca-Settat",
  "dakhla-oued-ed-dahab": "Dakhla-Oued Ed-Dahab",
  "draa-tafilalet": "Drâa-Tafilalet",
  "fes-meknes": "Fès-Meknès",
  "guelmim-oued-noun": "Guelmim-Oued Noun",
  "laayoune-sakia-el-hamra": "Laâyoune-Sakia El Hamra",
  "marrakech-safi": "Marrakech-Safi",
  oriental: "L’Oriental",
  "rabat-sale-kenitra": "Rabat-Salé-Kénitra",
  "souss-massa": "Souss-Massa",
  "tanger-tetouan-al-hoceima": "Tanger-Tétouan-Al Hoceïma",
  "tanger-tetouan-alhoceima": "Tanger-Tétouan-Al Hoceïma",
};

export function formatRegion(value: string): string {
  const label = value.trim();
  const key = label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_]+/g, "-");
  return regions[key] ?? label;
}

const dates = {
  fr: new Intl.DateTimeFormat("fr-MA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" }),
  ar: new Intl.DateTimeFormat("ar-MA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" }),
};

export function formatDate(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : dates[lang].format(date);
}

export function formatDeadline(value: string | null | undefined, time: string | null | undefined, lang: Lang) {
  return value ? [formatDate(value, lang), time?.slice(0, 5)].filter(Boolean).join(" · ") : "—";
}

export function formatMoney(value: number | null | undefined, lang: Lang): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const amount = new Intl.NumberFormat(lang === "ar" ? "ar-MA" : "fr-FR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${amount}\u00a0MAD`;
}

type TenderAmounts = Pick<Opportunity, "multi_lot" | "best_lot" | "lots" | "amount" | "guarantee" | "guarantee_status">;

function knownEstimate(value: number | null | undefined) {
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

export function decisionAmounts(offer: TenderAmounts) {
  const lot = offer.multi_lot ? offer.lots?.find((item) => item.number === offer.best_lot) : undefined;
  if (offer.multi_lot) {
    return { estimate: knownEstimate(lot?.estimate_mad), guarantee: lot?.guarantee_mad, exempt: lot?.guarantee_status === "not_required" || lot?.guarantee_mad === 0 };
  }
  return {
    estimate: knownEstimate(offer.amount),
    guarantee: offer.guarantee === 0 && offer.guarantee_status !== "not_required" ? null : offer.guarantee,
    exempt: offer.guarantee_status === "not_required",
  };
}
