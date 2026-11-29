"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, formatDate, formatMoney } from "@/lib/api";
import { getAuth } from "@/app/lib";
import BrandLoader from "@/app/brand-loader";
import OpportunityLots from "@/components/opportunity-lots";
import type { OpportunityAction, OpportunityDetail } from "@/lib/types";

const actionLabels = {
  published: "Publié",
  document: "Exigence du dossier",
  verify: "À confirmer",
  decision: "Décision conseillée",
  risk: "Point d’attention",
  recommendation: "Action recommandée",
};

function ActionCard({ item }: { item: OpportunityAction }) {
  const attention = item.status === "risk" || item.status === "verify";
  const source = [
    item.source.filename || item.source.reference,
    item.source.article,
    item.source.pages ? `p. ${item.source.pages}` : null,
  ].filter(Boolean).join(" · ");
  const lines = item.action.split(" • ");
  return (
    <article className={`rounded-xl border p-5 ${attention ? "border-amberbrand/25 bg-amberbg/50" : "border-line bg-white"}`}>
      <p className={`text-[11px] font-bold ${attention ? "text-amberbrand" : "text-greenbrand"}`}>{actionLabels[item.status]}</p>
      <h3 className="mt-1 text-base font-bold text-ink">{item.title}</h3>
      {lines.length > 1 ? (
        <ul className="mt-2 list-disc space-y-1 ps-4 text-sm leading-relaxed text-ink/80">
          {lines.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm leading-relaxed text-ink/80">{item.action}</p>}
      {item.excerpt && item.excerpt !== item.action && (
        <blockquote className="mt-3 border-s-2 border-line ps-3 text-xs leading-relaxed text-muted" dir="auto">{item.excerpt}</blockquote>
      )}
      <p className="mt-3 break-words text-xs text-muted">{source}</p>
    </article>
  );
}

const sectionTitle = "font-display text-2xl font-semibold tracking-tight text-ink";
const primary = "rounded-lg bg-greenbrand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#18553f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-greenbrand disabled:opacity-60";
const secondary = "rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-greenbrand hover:text-greenbrand disabled:opacity-60";

export default function OfferDetailPage() {
  const [detail, setDetail] = useState<OpportunityDetail | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"zip" | "pdf" | null>(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    if (!getAuth()) {
      window.location.replace("/login");
      return;
    }
    const ref = new URLSearchParams(window.location.search).get("reference") || "";
    if (!ref) {
      setError("Référence d’offre manquante.");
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
        setError(err.message || "Dossier indisponible.");
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      request += 1;
      window.removeEventListener("focus", refresh);
    };
  }, []);

  async function download(kind: "zip" | "pdf") {
    if (busy) return;
    setBusy(kind);
    setDownloadError("");
    try {
      await (kind === "zip" ? api.downloadArchive(reference) : api.downloadReport(reference));
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Le document n’a pas pu être téléchargé.");
    } finally {
      setBusy(null);
    }
  }

  if (!detail && !error) return <BrandLoader label="Ouverture du dossier…" />;
  if (!detail) return (
    <main className="grid min-h-screen place-items-center bg-paper p-6 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8">
        <h1 className={sectionTitle}>Dossier indisponible</h1>
        <p className="mb-5 mt-2 text-sm text-muted">{error}</p>
        <Link className={secondary} href="/dashboard">Retour au tableau de bord</Link>
      </div>
    </main>
  );

  const { opportunity: o, analysis: a, documents, sections } = detail;
  const actions = a.actions || [];
  const decisions = actions.filter((item) => item.status === "decision");
  const checks = actions.filter((item) => ["risk", "verify", "recommendation"].includes(item.status));
  const requirements = actions.filter((item) => item.status === "document" || item.status === "published");
  const score = o.multi_lot && !o.best_lot ? null : o.match_score;
  const deadline = [formatDate(o.deadline, "fr"), o.deadline_time].filter(Boolean).join(" à ");
  const tabs = [
    ["synthese", "Synthèse"],
    ...(o.multi_lot ? [["lots", "Lots"]] : []),
    ["analyse", "Analyse"],
    ["documents", "Documents"],
  ];

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1300px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Link href="/dashboard" className="text-sm font-semibold text-greenbrand hover:underline">← Tableau de bord</Link>
          <span className="font-display text-xl font-semibold tracking-tight text-greenbrand">Sou9na</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1300px] px-4 pb-16 pt-6 sm:px-8">
        <section id="synthese" className="overflow-hidden rounded-2xl bg-[#12372c] bg-gradient-to-br from-[#143c30] to-[#0d2a22] text-white">
          <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-100/80">
                <span>Dossier complet</span><span aria-hidden="true">/</span><span className="font-mono">{o.source_ref}</span>
              </div>
              <h1 className="mt-4 max-w-5xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-[2.8rem]">{o.title.fr}</h1>
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-emerald-50/80">{o.buyer.fr}</p>
            </div>
            <div className="border-t border-white/20 pt-5 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
              <p className="text-sm font-semibold text-emerald-100/90">{o.best_lot ? `Meilleur lot · Lot ${o.best_lot}` : "Match"}</p>
              <p className="mt-1 font-display text-5xl leading-none">{score ?? "—"}{score !== null && <span className="text-lg text-emerald-100/65"> /100</span>}</p>
              <p className="mt-3 text-sm font-semibold">{o.verdict === "go" ? "À préparer" : o.verdict === "nogo" ? "À écarter" : "À étudier"}</p>
              {o.budget_status === "above" && <p className="mt-1 text-sm font-semibold text-amber-200">Hors budget</p>}
              {o.decision_reason && <p className="mt-1 text-sm leading-relaxed text-emerald-50">{o.decision_reason}</p>}
              {!o.multi_lot && !!o.evidence_gaps?.length && <p className="mt-1 text-sm text-amber-200">
                À vérifier · {o.evidence_gaps.map((field) => field === "quantities" ? "quantités" : "pièces à remettre").join(" · ")}
              </p>}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/15 bg-black/10 px-6 py-5 text-sm sm:px-9 lg:grid-cols-4">
            <div><dt className="text-xs text-emerald-100/75">Date limite</dt><dd className="mt-1 font-semibold">{deadline}</dd></div>
            <div><dt className="text-xs text-emerald-100/75">Localisation</dt><dd className="mt-1 font-semibold">{o.city || "—"}</dd></div>
            {o.multi_lot ? (
              <div><dt className="text-xs text-emerald-100/75">Périmètre</dt><dd className="mt-1 font-semibold">{o.lots?.length ? `${o.lots.length} lots` : "Marché alloti"}</dd></div>
            ) : (
              <div><dt className="text-xs text-emerald-100/75">Montant estimatif</dt><dd className="mt-1 font-semibold">{formatMoney(o.amount, "fr")}</dd></div>
            )}
            <div><dt className="text-xs text-emerald-100/75">{o.multi_lot ? "Confiance de l’analyse" : "Caution provisoire"}</dt><dd className="mt-1 font-semibold">{o.multi_lot ? { eleve: "Élevée", moyen: "Moyenne", faible: "Faible" }[o.confidence] : formatMoney(o.guarantee, "fr")}</dd></div>
          </dl>
        </section>

        <nav aria-label="Sections du dossier" className="mb-7 mt-4 flex flex-wrap gap-x-6 gap-y-1 border-b border-line">
          {tabs.map(([id, label]) => <a key={id} href={"#" + id} className="border-b-2 border-transparent px-1 py-3 text-sm font-semibold text-muted hover:border-greenbrand hover:text-greenbrand">{label}</a>)}
        </nav>

        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_295px]">
          <div className="min-w-0 space-y-9">
            {(decisions.length > 0 || a.score_note) && (
              <section aria-label="Décision conseillée" className="space-y-3">
                {decisions.length > 0 && <><h2 className={sectionTitle}>Quelle décision prendre ?</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {decisions.map((item, i) => <ActionCard key={i} item={item} />)}
                  </div></>}
                {a.score_note && <p className="text-xs leading-relaxed text-muted">{a.score_note}</p>}
              </section>
            )}

            {o.multi_lot && <section id="lots" className="scroll-mt-6"><OpportunityLots lots={o.lots ?? []} /></section>}

            <section id="analyse" className="scroll-mt-6 space-y-4">
              <h2 className={sectionTitle}>Analyse et préparation</h2>
              {checks.length > 0 && <div className="grid gap-3 xl:grid-cols-2">
                {checks.map((item, i) => <ActionCard key={i} item={item} />)}
              </div>}
              {a.points_to_verify.length > 0 && <ul className="list-disc space-y-2 rounded-xl border border-amberbrand/25 bg-amberbg/50 py-4 ps-8 pe-4 text-sm">
                {a.points_to_verify.map((point, i) => <li key={i}>{point}</li>)}
              </ul>}
              {requirements.length > 0 && (
                <details className="group rounded-xl border border-line bg-white">
                  <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-greenbrand">Exigences et pièces à remettre <span className="ms-2 font-normal text-muted">({requirements.length})</span></summary>
                  <div className="space-y-3 border-t border-line p-4">{requirements.map((item, i) => <ActionCard key={i} item={item} />)}</div>
                </details>
              )}
              {a.evidence.length > 0 && (
                <details className="rounded-xl border border-line bg-white">
                  <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-greenbrand">Justifications et références</summary>
                  <ul className="divide-y divide-line border-t border-line px-5">
                    {a.evidence.map((item, i) => <li className="py-3 text-sm" key={i}>
                      <p>{item.constat}</p>
                      <p className="mt-1 text-xs text-muted">{[item.reference, item.article, item.pages ? `p. ${item.pages}` : null].filter(Boolean).join(" · ")}</p>
                    </li>)}
                  </ul>
                </details>
              )}
            </section>

            <section id="documents" className="scroll-mt-6 space-y-4">
              <h2 className={sectionTitle}>Documents du dossier</h2>
              {downloadError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-redbrand">{downloadError}</p>}
              {documents.length > 0 ? (
                <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                  {documents.map((doc, i) => <li key={i}>
                    <button type="button" disabled={!!busy} onClick={() => void download("zip")}
                      aria-label={`Télécharger le ZIP complet contenant ${doc.filename}`}
                      className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-greenbg focus-visible:outline focus-visible:outline-offset-[-3px] focus-visible:outline-greenbrand disabled:opacity-60 sm:px-5">
                      <span className="rounded bg-greenbg px-2 py-1 text-[10px] font-bold text-greenbrand">{doc.doc_type || "PIÈCE"}</span>
                      <span className="min-w-0 flex-1 break-words text-sm font-semibold">{doc.filename}</span>
                      <span className="shrink-0 text-xs font-semibold text-greenbrand">{busy === "zip" ? "Récupération…" : "ZIP ↓"}</span>
                    </button>
                  </li>)}
                </ul>
              ) : <p className="text-sm text-muted">Aucune pièce indexée. Le bouton ZIP permet de récupérer le dossier officiel.</p>}
              {sections.length > 0 && (
                <details className="rounded-xl border border-line bg-white">
                  <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-greenbrand">Articles extraits du dossier</summary>
                  <ul className="divide-y divide-line border-t border-line px-5">
                    {sections.map((sec, i) => <li key={i} className="py-3">
                      <p className="text-sm font-semibold">{sec.titre || sec.numero || "Extrait"}</p>
                      <p className="text-xs text-muted">{sec.filename}{sec.pages ? ` · ${sec.pages}` : ""}</p>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/80">{sec.texte}</p>
                    </li>)}
                  </ul>
                </details>
              )}
            </section>
          </div>

          <aside aria-label="Téléchargements" className="order-first space-y-4 lg:sticky lg:top-5 lg:order-none">
            <section className="rounded-xl border border-line bg-white p-5">
              <h2 className="font-display text-xl font-semibold">Téléchargements</h2>
              <div className="mt-4 grid gap-2">
                <button type="button" className={primary} disabled={!!busy} onClick={() => void download("zip")}>
                  {busy === "zip" ? "Récupération du ZIP…" : "Télécharger le dossier ZIP"}
                </button>
                <button type="button" className={secondary} disabled={!!busy} onClick={() => void download("pdf")}>
                  {busy === "pdf" ? "Préparation du PDF…" : "Télécharger le rapport PDF"}
                </button>
              </div>
              {busy === "zip" && <p role="status" className="mt-3 text-xs leading-relaxed text-muted">La récupération initiale du dossier officiel peut prendre quelques instants.</p>}
              {downloadError && <p role="alert" className="mt-3 text-xs leading-relaxed text-redbrand">{downloadError}</p>}
              {o.url && <a href={o.url} target="_blank" rel="noreferrer" className="mt-4 block text-center text-xs font-semibold text-greenbrand underline underline-offset-4">Consulter l’avis officiel ↗</a>}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
