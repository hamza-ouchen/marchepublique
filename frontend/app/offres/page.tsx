"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { decisionAmounts, formatDeadline, formatMoney, formatRegion, sourceHref, verdictLabels } from "@/lib/tender-presentation";
import { getAuth } from "@/app/lib";
import BrandLoader from "@/app/brand-loader";
import OpportunityLots from "@/components/opportunity-lots";
import type { Lang, OpportunityAction, OpportunityDetail } from "@/lib/types";

const T: Record<Lang, Record<string, string>> = {
  fr: {
    back: "Tableau de bord",
    langSwitch: "العربية",
    loading: "Ouverture du dossier…",
    missingRef: "Référence d’offre manquante.",
    unavailable: "Dossier indisponible",
    backBoard: "Retour au tableau de bord",
    deadline: "Date limite",
    estimate: "Estimation",
    guarantee: "Caution provisoire",
    confidence: "Confiance documentaire",
    confEleve: "Élevée",
    confMoyen: "Moyenne",
    confFaible: "Faible",
    notRequired: "Non exigée",
    outOfBudget: "Hors budget",
    match: "Match",
    lot: "Lot",
    verdictGo: "GO",
    verdictStudy: "À étudier",
    verdictNogo: "NO-GO",
    tabDecision: "Décision",
    tabLots: "Lots",
    tabRequirements: "Exigences",
    tabAnalysis: "Points à vérifier",
    tabDocuments: "Documents",
    decisionTitle: "Décision de soumission",
    verifyShort: "À vérifier",
    quantities: "quantités",
    checklist: "pièces à remettre",
    requirementsTitle: "Exigences et pièces à remettre",
    requirementsEmpty: "Les pièces à remettre restent à établir à partir des documents officiels.",
    checksTitle: "Points à vérifier dans le dossier",
    checksEmpty: "Aucun point supplémentaire consigné dans cette analyse.",
    evidenceTitle: "Justifications et références",
    docsTitle: "Documents du dossier",
    docsEmpty: "Aucune pièce indexée. Le bouton ZIP permet de récupérer le dossier officiel.",
    sectionsTitle: "Articles extraits du dossier",
    article: "Extrait",
    actionsTitle: "Actions du dossier",
    save: "Suivre le dossier",
    saved: "Dossier suivi",
    zipButton: "Télécharger le dossier ZIP",
    pdfButton: "Télécharger le rapport PDF",
    zipShort: "ZIP ↓",
    retrieving: "Récupération…",
    preparing: "Préparation du PDF…",
    official: "Consulter l’avis officiel ↗",
    zipWait: "La récupération initiale du dossier officiel peut prendre quelques instants.",
    downloadFail: "Le document n’a pas pu être téléchargé.",
    saveFail: "Le suivi du dossier n’a pas pu être mis à jour.",
    page: "p.",
  },
  ar: {
    back: "لوحة التحكم",
    langSwitch: "Français",
    loading: "جارٍ فتح الملف…",
    missingRef: "مرجع العرض مفقود.",
    unavailable: "الملف غير متاح",
    backBoard: "العودة إلى لوحة التحكم",
    deadline: "آخر أجل",
    estimate: "التقدير",
    guarantee: "الكفالة المؤقتة",
    confidence: "موثوقية المستندات",
    confEleve: "عالية",
    confMoyen: "متوسطة",
    confFaible: "منخفضة",
    notRequired: "غير مطلوبة",
    outOfBudget: "خارج الميزانية",
    match: "التوافق",
    lot: "الحصة",
    verdictGo: "تقديم",
    verdictStudy: "للدراسة",
    verdictNogo: "لا يقدم",
    tabDecision: "القرار",
    tabLots: "الحصص",
    tabRequirements: "المتطلبات",
    tabAnalysis: "نقاط التحقق",
    tabDocuments: "الوثائق",
    decisionTitle: "قرار التقديم",
    verifyShort: "للتحقق",
    quantities: "الكميات",
    checklist: "الوثائق المطلوبة",
    requirementsTitle: "المتطلبات والوثائق المطلوبة",
    requirementsEmpty: "الوثائق المطلوبة مستنتجة من الملفات الرسمية.",
    checksTitle: "نقاط يجب التحقق منها في الملف",
    checksEmpty: "لا توجد نقاط إضافية مسجلة في هذا التحليل.",
    evidenceTitle: "التبريرات والمراجع",
    docsTitle: "وثائق الملف",
    docsEmpty: "لا توجد وثيقة مفهرسة. زر ZIP يسمح باسترجاع الملف الرسمي.",
    sectionsTitle: "المقتطفات المستخرجة من الملف",
    article: "مقتطف",
    actionsTitle: "إجراءات الملف",
    save: "متابعة الملف",
    saved: "الملف متابع",
    zipButton: "تنزيل ملف ZIP",
    pdfButton: "تنزيل التقرير PDF",
    zipShort: "ZIP ↓",
    retrieving: "جارٍ الاسترجاع…",
    preparing: "جارٍ إعداد PDF…",
    official: "الاطلاع على الإعلان الرسمي ↗",
    zipWait: "قد يستغرق استرجاع الملف الرسمي الأولي بضع لحظات.",
    downloadFail: "تعذر تنزيل المستند.",
    saveFail: "تعذر تحديث متابعة الملف.",
    page: "ص.",
  },
};

const actionLabels: Record<Lang, Record<OpportunityAction["status"], string>> = {
  fr: {
    published: "Publié",
    document: "Exigence du dossier",
    verify: "À confirmer",
    decision: "Décision conseillée",
    risk: "Point d’attention",
    recommendation: "Action recommandée",
  },
  ar: {
    published: "منشور",
    document: "شرط في الملف",
    verify: "للتأكيد",
    decision: "القرار المقترح",
    risk: "نقطة انتباه",
    recommendation: "الإجراء الموصى به",
  },
};

function sourceCaption(item: OpportunityAction, lang: Lang) {
  const t = T[lang];
  return [
    item.source.filename || item.source.reference,
    item.source.article,
    item.source.pages ? `${t.page} ${item.source.pages}` : null,
  ].filter(Boolean).join(" · ");
}

function ActionCard({ item, reference, lang, expanded = false }: { item: OpportunityAction; reference: string; lang: Lang; expanded?: boolean }) {
  const t = T[lang];
  const attention = item.status === "risk" || item.status === "verify";
  const source = sourceCaption(item, lang);
  const href = item.source.filename ? sourceHref(reference, item.source.filename, item.source.pages) : item.source.url;
  const lines = item.action.split(" • ");

  return (
    <article className={expanded ? "pb-1" : `rounded-xl border p-5 ${attention ? "border-amberbrand/25 bg-amberbg/50" : "border-line/80 bg-surface"}`}>
      {!expanded && (
        <>
          <p className={`text-xs font-bold ${attention ? "text-amberbrand" : "text-greenbrand"}`}>
            {actionLabels[lang][item.status]}
          </p>
          <h3 className="premium-title mt-1 text-base font-bold text-ink">{item.title}</h3>
        </>
      )}
      {lines.length > 1 ? (
        <ul className="mt-2 list-disc space-y-1 ps-4 text-sm leading-relaxed text-ink/80">
          {lines.map((line, index) => <li key={index}>{line}</li>)}
        </ul>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-ink/80">{item.action}</p>
      )}
      {item.excerpt && item.excerpt !== item.action && (
        <blockquote className="mt-3 border-s-2 border-line ps-3 text-xs leading-relaxed text-muted" dir="auto">
          {item.excerpt}
        </blockquote>
      )}
      <p className="mt-3 break-words text-xs text-muted">{href ? <a className="text-greenbrand underline" href={href}>{source}</a> : source}</p>
      {!expanded && attention && <span className="sr-only">{t.verifyShort}</span>}
    </article>
  );
}

const sectionTitle = "premium-title text-2xl font-semibold text-ink";
const secondary = "premium-btn premium-btn-secondary w-full";
const primary = "premium-btn premium-btn-primary w-full";

export default function OfferDetailPage() {
  const [lang, setLang] = useState<Lang>("fr");
  const [detail, setDetail] = useState<OpportunityDetail | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"zip" | "pdf" | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const t = (key: string) => T[lang][key] ?? key;

  useEffect(() => {
    const saved: Lang = window.localStorage.getItem("sou9na-lang") === "ar" ? "ar" : "fr";
    setLang(saved);
    document.documentElement.lang = saved;
    document.documentElement.dir = saved === "ar" ? "rtl" : "ltr";

    if (!getAuth()) {
      window.location.replace("/login");
      return;
    }

    const ref = new URLSearchParams(window.location.search).get("reference") || "";
    if (!ref) {
      setError(T[saved].missingRef);
      return;
    }
    setReference(ref);

    let request = 0;
    function refresh() {
      const id = ++request;
      api.opportunityDetail(ref).then((result) => {
        if (id !== request) return;
        setDetail(result);
        setError("");
      }).catch((err: Error) => {
        if (id !== request) return;
        setDetail(null);
        setError(err.message || T[saved].unavailable);
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      request += 1;
      window.removeEventListener("focus", refresh);
    };
  }, []);

  function toggleLang() {
    const next: Lang = lang === "fr" ? "ar" : "fr";
    setLang(next);
    window.localStorage.setItem("sou9na-lang", next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }

  async function download(kind: "zip" | "pdf") {
    if (busy) return;
    setBusy(kind);
    setDownloadError("");
    try {
      await (kind === "zip" ? api.downloadArchive(reference) : api.downloadReport(reference));
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : t("downloadFail"));
    } finally {
      setBusy(null);
    }
  }

  if (!detail && !error) return <BrandLoader label={t("loading")} />;
  if (!detail) {
    return (
      <main className="premium-app grid min-h-screen place-items-center bg-paper p-6 text-ink" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <div className="premium-surface w-full max-w-md p-8 text-center">
          <h1 className={sectionTitle}>{t("unavailable")}</h1>
          <p className="mb-6 mt-2 text-sm text-muted">{error}</p>
          <Link className={secondary} href="/dashboard">{t("backBoard")}</Link>
        </div>
      </main>
    );
  }

  const { company, opportunity: o, analysis: a, documents, sections } = detail;

  async function toggleSaved() {
    setSaving(true);
    setSaveError("");
    try {
      await api.save(company.company_id, o.id, !o.saved);
      setDetail((current) => current && {
        ...current,
        opportunity: { ...current.opportunity, saved: !o.saved },
      });
    } catch {
      setSaveError(t("saveFail"));
    } finally {
      setSaving(false);
    }
  }

  const actions = a.actions || [];
  const decisions = actions.filter((item) => item.status === "decision");
  const checks = actions.filter((item) => item.status === "risk" || item.status === "verify");
  const recommendations = actions.filter((item) => item.status === "recommendation");
  const requirements = actions.filter((item) => item.status === "document");
  const duplicateChecks = new Set([o.decision_reason, ...checks.map((item) => item.action)]);
  const otherChecks = Array.from(new Set(a.points_to_verify || [])).filter((point) => !duplicateChecks.has(point));
  const score = o.multi_lot && !o.best_lot ? null : o.match_score;
  const deadline = formatDeadline(o.deadline, o.deadline_time, lang);
  const financials = decisionAmounts(o);
  const verdicts: Record<"go" | "study" | "nogo", { label: string; color: string }> = {
    go: { label: t("verdictGo"), color: "bg-greenbg text-greenbrand border-greenbrand/20" },
    study: { label: t("verdictStudy"), color: "bg-amberbg text-amberbrand border-amberbrand/20" },
    nogo: { label: t("verdictNogo"), color: "bg-redbg text-redbrand border-redbrand/20" },
  };
  const verdict = verdicts[o.verdict] ?? verdicts.study;
  const confidenceLabels: Record<string, string> = {
    eleve: t("confEleve"),
    moyen: t("confMoyen"),
    faible: t("confFaible"),
  };
  const scope = o.best_lot == null ? "" : ` · ${t("lot")} ${o.best_lot}`;
  const tabs = [
    ["decision", t("tabDecision")],
    ...(o.multi_lot ? [["lots", t("tabLots")]] : []),
    ["exigences", t("tabRequirements")],
    ["analyse", t("tabAnalysis")],
    ["documents", t("tabDocuments")],
  ];

  return (
    <div className="premium-app min-h-screen bg-paper text-ink" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-surface/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1300px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <Link href="/dashboard" className="premium-btn premium-btn-secondary !px-3 !py-2 !text-xs">
            <svg className="h-4 w-4 rtl:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 12H5m6 6-6-6 6-6" />
            </svg>
            {t("back")}
          </Link>
          <div className="flex items-center gap-3">
            <span className="premium-title text-xl font-semibold text-greenbrand">Sou9na</span>
            <button type="button" onClick={toggleLang} className="premium-btn premium-btn-secondary !px-3 !py-2 !text-xs">
              <svg className="h-4 w-4 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
              </svg>
              {t("langSwitch")}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1300px] px-4 pb-16 pt-6 sm:px-8">
        <header className="premium-surface premium-fade-in rounded-[20px] border-t-4 border-t-greenbrand p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted">
                <bdi className="font-mono text-ink">{o.source_ref}</bdi>
                {formatRegion(o.city) && <> · {formatRegion(o.city)}</>}
              </p>
              <h1 className="premium-title mt-2 max-w-5xl break-words text-2xl font-bold sm:text-3xl lg:text-[2.4rem]">
                {o.title[lang] || o.title.fr}
              </h1>
              {(o.buyer[lang] || o.buyer.fr) && (
                <p className="mt-2 text-sm leading-relaxed text-muted">{o.buyer[lang] || o.buyer.fr}</p>
              )}
            </div>
            <span className={`premium-chip !px-3 !py-1.5 !text-xs border ${verdict.color}`}>{verdictLabels[lang][score == null ? "pending" : o.verdict]}{scope}</span>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-line/80 pt-5 text-sm lg:grid-cols-4">
            <div><dt className="text-muted">{t("deadline")}</dt><dd className="mt-1 font-semibold"><bdi>{deadline}</bdi></dd></div>
            <div><dt className="text-muted">{t("estimate")}{scope}</dt><dd className="mt-1 font-semibold"><bdi>{formatMoney(financials.estimate, lang)}</bdi></dd></div>
            <div>
              <dt className="text-muted">{t("guarantee")}{scope}</dt>
              <dd className="mt-1 font-semibold">
                <bdi>{financials.exempt ? t("notRequired") : formatMoney(financials.guarantee, lang)}</bdi>
              </dd>
            </div>
            <div><dt className="text-muted">{t("confidence")}</dt><dd className="mt-1 font-semibold">{confidenceLabels[o.confidence] ?? o.confidence}</dd></div>
          </dl>
        </header>

        <nav aria-label={t("tabAnalysis")} className="premium-tabs mb-7 mt-4 flex flex-wrap gap-x-6 gap-y-1 border-b border-line">
          {tabs.map(([id, label]) => (
            <a key={id} href={"#" + id}>{label}</a>
          ))}
        </nav>

        <section id="decision" className="mb-6 scroll-mt-24 space-y-4">
          <div className="premium-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className={sectionTitle}>{t("decisionTitle")}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {score !== null && <span className="premium-chip">{t("match")} <bdi>{score}/100</bdi>{scope}</span>}
                {o.budget_status === "above" && <span className="premium-chip premium-chip-warn">{t("outOfBudget")}</span>}
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink">{o.decision_reason || a.summary}</p>
            {!o.multi_lot && !!o.evidence_gaps?.length && (
              <p className="mt-3 text-sm text-amberbrand">
                {t("verifyShort")} · {o.evidence_gaps.map((field) => field === "quantities" ? t("quantities") : t("checklist")).join(" · ")}
              </p>
            )}
            {a.score_note && <p className="mt-2 text-sm text-muted">{a.score_note}</p>}
          </div>
          {decisions.length > 0 && (
            <div className="grid gap-3 xl:grid-cols-2">
              {decisions.map((item, index) => <ActionCard reference={o.id} key={index} item={item} lang={lang} />)}
            </div>
          )}
        </section>

        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-1">
            {o.multi_lot && (
              <section id="lots" className="scroll-mt-24"><OpportunityLots reference={o.id} lots={o.lots ?? []} lang={lang} /></section>
            )}

            <section id="exigences" className="scroll-mt-24 space-y-3">
              <h2 className={sectionTitle}>{t("requirementsTitle")}</h2>
              {requirements.length > 0 ? (
                <div className="premium-surface-flat divide-y divide-line/80 overflow-hidden">
                  {requirements.map((item, index) => (
                    <details key={index}>
                      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink hover:bg-paper/60">
                        {item.title}
                        <span className="ms-2 inline-block text-xs font-normal text-muted">{sourceCaption(item, lang)}</span>
                      </summary>
                      <div className="px-4 pb-3"><ActionCard reference={o.id} item={item} lang={lang} expanded /></div>
                    </details>
                  ))}
                </div>
              ) : (
                <p className="premium-surface-flat p-4 text-sm text-muted">{t("requirementsEmpty")}</p>
              )}
            </section>

            <section id="analyse" className="scroll-mt-24 space-y-4">
              <h2 className={sectionTitle}>{t("checksTitle")}</h2>
              {checks.length > 0 && (
                <div className="grid gap-3 xl:grid-cols-2">
                  {checks.map((item, index) => <ActionCard reference={o.id} key={index} item={item} lang={lang} />)}
                </div>
              )}
              {otherChecks.length > 0 && (
                <ul className="list-disc space-y-2 rounded-xl border border-amberbrand/25 bg-amberbg/60 py-4 ps-8 pe-4 text-sm">
                  {otherChecks.map((point) => <li key={point}>{point}</li>)}
                </ul>
              )}
              {recommendations.length > 0 && (
                <div className="grid gap-3 xl:grid-cols-2">
                  {recommendations.map((item, index) => <ActionCard reference={o.id} key={index} item={item} lang={lang} />)}
                </div>
              )}
              {checks.length === 0 && otherChecks.length === 0 && recommendations.length === 0 && (
                <p className="premium-surface-flat p-4 text-sm text-muted">{t("checksEmpty")}</p>
              )}
              {!!a.evidence?.length && (
                <details className="premium-surface-flat">
                  <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-greenbrand">{t("evidenceTitle")}</summary>
                  <ul className="divide-y divide-line/80 border-t border-line/80 px-5">
                    {a.evidence.map((item, index) => (
                      <li className="py-3 text-sm" key={index}>
                        <p>{item.constat}</p>
                        <p className="mt-1 text-xs text-muted">
                          {item.reference && /\.pdf$/i.test(item.reference) ? <a className="text-greenbrand underline" href={sourceHref(o.id, item.reference, item.pages)}>
                            {[item.reference, item.article, item.pages && t("page") + " " + item.pages].filter(Boolean).join(" · ")}
                          </a> : item.reference}
                        </p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            <section id="documents" className="scroll-mt-24 space-y-4">
              <h2 className={sectionTitle}>{t("docsTitle")}</h2>
              {documents.length > 0 ? (
                <ul className="premium-surface-flat divide-y divide-line/80">
                  {documents.map((doc, index) => (
                    <li key={index}>
                      {/\.pdf$/i.test(doc.filename) ? <a className="block break-words p-4 text-sm font-semibold text-greenbrand underline" href={sourceHref(o.id, doc.filename)}>
                        {doc.filename}
                      </a> : <button type="button" disabled={!!busy} onClick={() => void download("zip")} className="p-4 text-sm text-greenbrand underline">
                        {doc.filename} · {t("zipButton")}
                      </button>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">{t("docsEmpty")}</p>
              )}
              {sections.length > 0 && (
                <details className="premium-surface-flat">
                  <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-greenbrand">{t("sectionsTitle")}</summary>
                  <ul className="divide-y divide-line/80 border-t border-line/80 px-5">
                    {sections.map((sec, index) => (
                      <li key={index} className="py-3">
                        <p className="text-sm font-semibold">{sec.titre || sec.numero || t("article")}</p>
                        <p className="text-xs text-muted"><a className="text-greenbrand underline" href={sourceHref(o.id, sec.filename, sec.pages)}>{sec.filename}{sec.pages ? ` · ${sec.pages}` : ""}</a></p>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/80">{sec.texte}</p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          </div>

          <aside aria-label={t("actionsTitle")} className="row-start-1 space-y-4 lg:sticky lg:top-24 lg:col-start-2">
            <section className="premium-surface p-5">
              <p className="premium-eyebrow">{t("actionsTitle")}</p>
              <h2 className="premium-title mt-1 text-xl font-semibold">{t("decisionTitle")}</h2>
              <div className="mt-5 grid gap-2.5">
                <button type="button" className={secondary} disabled={saving} aria-pressed={o.saved} onClick={() => void toggleSaved()}>
                  {o.saved ? t("saved") : t("save")}
                </button>
                <button type="button" className={primary} disabled={!!busy} onClick={() => void download("zip")}>
                  {busy === "zip" ? t("retrieving") : t("zipButton")}
                </button>
                <button type="button" className={secondary} disabled={!!busy} onClick={() => void download("pdf")}>
                  {busy === "pdf" ? t("preparing") : t("pdfButton")}
                </button>
              </div>

              {downloadError && <p role="alert" className="premium-alert mt-4">{downloadError}</p>}
              {saveError && <p role="alert" className="premium-alert mt-4">{saveError}</p>}
              {busy === "zip" && <p role="status" className="mt-3 text-xs leading-relaxed text-muted">{t("zipWait")}</p>}
              {o.url && (
                <a href={o.url} target="_blank" rel="noreferrer" className="mt-5 block text-center text-xs font-semibold text-greenbrand underline underline-offset-4">
                  {t("official")}
                </a>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
