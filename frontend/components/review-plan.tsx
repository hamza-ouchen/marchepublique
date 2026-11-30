import { sourceHref } from "@/lib/tender-presentation";
import type { Lang, OpportunityAction, OpportunityDetail } from "@/lib/types";

const copy = {
  fr: {
    risks: "Risques et clauses", checks: "À vérifier avant dépôt", steps: "Plan de préparation",
    emptyRisks: "Aucun risque documenté dans les passages analysés.",
    emptyChecks: "Aucune vérification supplémentaire relevée dans l’analyse.",
    emptySteps: "Consultez les pièces et exigences dans le dossier complet.",
    more: "Afficher les autres éléments", note: "Point issu de l’analyse", source: "Source",
  },
  ar: {
    risks: "المخاطر والبنود", checks: "للتحقق قبل الإيداع", steps: "خطة التحضير",
    emptyRisks: "لم تُرصد مخاطر موثّقة في المقاطع المحلّلة.",
    emptyChecks: "لم يرصد التحليل نقاط تحقق إضافية.",
    emptySteps: "راجع الوثائق والمتطلبات في الملف الكامل.",
    more: "عرض العناصر الأخرى", note: "نقطة من التحليل", source: "المصدر",
  },
};

function Action({ item, reference, lang }: { item: OpportunityAction; reference: string; lang: Lang }) {
  const { filename, article, pages } = item.source;
  return <li className="plan-item">
    <div><strong dir="auto">{item.title}</strong><p dir="auto">{item.action}</p></div>
    {filename && <a className="plan-source" href={sourceHref(reference, filename, pages)}>
      <span>{copy[lang].source}</span><bdi dir="ltr">{[filename, article, pages && (lang === "ar" ? "ص. " : "p. ") + pages].filter(Boolean).join(" · ")}</bdi>
      <span aria-hidden="true">↗</span>
    </a>}
  </li>;
}

export default function ReviewPlan({ detail, lang }: { detail: OpportunityDetail; lang: Lang }) {
  const t = copy[lang];
  const actions = detail.analysis.actions ?? [];
  const seen = new Set<string>();
  const unique = actions.filter(item => {
    const key = [item.status, item.title, item.action, item.source.filename].join("\n");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const risks = unique.filter(item => item.status === "risk" || (item.status === "document" && item.title.startsWith("Pénalités de retard")));
  const checks = unique.filter(item => item.status === "verify");
  const covered = new Set(unique.map(item => item.action));
  const points: OpportunityAction[] = (detail.analysis.points_to_verify ?? [])
    .filter(point => !covered.has(point))
    .map(point => ({ status: "verify", title: t.note, action: point, source: { reference: detail.opportunity.source_ref } }));
  const groups = [
    { title: t.risks, items: risks, empty: t.emptyRisks, tone: "risk", icon: "!" },
    { title: t.checks, items: [...checks, ...points], empty: t.emptyChecks, tone: "check", icon: "?" },
    { title: t.steps, items: unique.filter(item => item.status === "recommendation"), empty: t.emptySteps, tone: "step", icon: "✓" },
  ];
  const render = (items: OpportunityAction[]) => items.map((item, index) =>
    <Action key={index} item={item} reference={detail.opportunity.id} lang={lang}/>);

  return <div className="review-plan">
    {groups.map(({ title, items, empty, tone, icon }) => <section key={tone} data-tone={tone} className="plan-panel">
      <header className="plan-heading"><span aria-hidden="true">{icon}</span><h2>{title}</h2><b>{items.length}</b></header>
      {items.length ? <ol>{render(items.slice(0, 2))}</ol> : <p className="plan-empty">{empty}</p>}
      {items.length > 2 && <details><summary>{t.more} ({items.length - 2})</summary><ol start={3}>{render(items.slice(2))}</ol></details>}
    </section>)}
  </div>;
}
