"use client";

import Link from "next/link";
import { DashboardIcon } from "@/app/dashboard/dashboard-icon";
import styles from "@/app/dashboard/dashboard.module.css";
import { followingLabels } from "@/lib/tender-i18n";
import type { Lang } from "@/lib/types";

export type CompanyTab = "feed" | "dossiers" | "profile" | "alerts";
export type PreparationView = "vault" | "suppliers" | "alerts";

export function companyTabs(lang: Lang, catalog = false) {
  const ar = lang === "ar";
  return [
    ["feed", catalog ? (ar ? "العروض" : "Offres") : (ar ? "نظرة عامة" : "Vue d’ensemble"), "grid"],
    ["dossiers", followingLabels[lang].saved, "folder"],
    ["profile", ar ? "ملف الشركة" : "Profil entreprise", "building"],
    ["alerts", ar ? "التنبيهات والملخصات" : "Alertes et synthèses", "bell"],
  ] as const;
}

export default function CompanySidebar({ lang, tab, catalog, selectTab, savedCount, preparationEnabled, preparationView }: {
  lang: Lang;
  tab?: CompanyTab;
  catalog?: boolean;
  selectTab?: (tab: CompanyTab) => void;
  savedCount?: number;
  preparationEnabled?: boolean;
  preparationView?: PreparationView;
}) {
  const ar = lang === "ar";
  const tools = [
    ["vault", ar ? "الخزنة" : "Coffre-fort", "shield"],
    ["suppliers", ar ? "المورّدون" : "Fournisseurs", "users"],
    ["alerts", ar ? "تنبيهات التحضير" : "Alertes de préparation", "clock"],
  ] as const;
  const toolsLabel = ar ? "أدوات التحضير" : "Outils de préparation";
  const prepLabel = ar ? "التحضير" : "Préparation";
  const toolLinks = tools.map(([view, label, icon]) => (
    <Link key={view} href={`/preparation?view=${view}`} aria-current={preparationView === view ? "page" : undefined}>
      <DashboardIcon name={icon}/><span>{label}</span>
    </Link>
  ));
  return (
    <aside className={styles.sidebar} data-company-sidebar>
      <Link href="/dashboard" className={styles.brand} aria-label="Sou9na">
        <span className={styles.brandMark} aria-hidden="true"><span/></span><span>Sou9na</span>
      </Link>
      {preparationEnabled && <details className={styles.mobileTools}>
        <summary><DashboardIcon name="folder"/>{prepLabel}</summary>
        <nav aria-label={toolsLabel}>{toolLinks}</nav>
      </details>}
      <nav aria-label={ar ? "التنقل الرئيسي" : "Navigation principale"} className={styles.nav}>
        {companyTabs(lang, catalog).map(([id, label, icon]) => {
          const content = <><DashboardIcon name={icon}/><span>{label}</span>{id === "dossiers" && !!savedCount && <small>{savedCount}</small>}</>;
          const current = tab === id ? "page" : undefined;
          if (selectTab) return <button key={id} type="button" aria-current={current} onClick={() => selectTab(id)}>{content}</button>;
          const href = id === "feed" ? (catalog ? "/offres" : "/dashboard") : `/dashboard?section=${id}`;
          return <Link key={id} href={href} aria-current={current}>{content}</Link>;
        })}
      </nav>
      {preparationEnabled && <nav aria-label={toolsLabel} className={styles.toolNav}><p>{prepLabel}</p>{toolLinks}</nav>}
    </aside>
  );
}
