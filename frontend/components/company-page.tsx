"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import styles from "@/app/dashboard/dashboard.module.css";
import ChatPanel from "@/components/chat-panel";
import CompanySidebar, { type PreparationView } from "@/components/company-sidebar";
import { preparation } from "@/lib/preparation";
import type { Lang } from "@/lib/types";

export default function CompanyPage({ children, lang, onLanguage, section, label, company = true, companyId, preparationView, preparationEnabled }: {
  children: ReactNode;
  lang: Lang;
  onLanguage: () => void;
  section: "offers" | "preparation";
  label: string;
  company?: boolean;
  companyId?: string;
  preparationView?: PreparationView;
  preparationEnabled?: boolean;
}) {
  const [enabled, setEnabled] = useState(false);
  const ar = lang === "ar";
  useEffect(() => {
    if (!company || preparationEnabled !== undefined) return;
    let active = true;
    void preparation<{ enabled: boolean }>("/capabilities").then(data => {
      if (active) setEnabled(data.enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, [company, preparationEnabled]);
  return (
    <div className={`client-workspace ${styles.workspace} ${company ? "" : styles.withoutSidebar}`} dir={ar ? "rtl" : "ltr"} lang={lang} data-company-workspace>
      <a className={styles.skip} href="#company-content">{ar ? "انتقل إلى المحتوى" : "Aller au contenu"}</a>
      {company && <CompanySidebar lang={lang} tab={section === "offers" ? "feed" : undefined} catalog preparationEnabled={preparationEnabled ?? enabled} preparationView={preparationView}/>}
      <div className={styles.content}>
        <header className={styles.topbar}>
          <nav className={styles.breadcrumb} aria-label={ar ? "مسار الصفحة" : "Fil d’Ariane"}>
            <Link href={section === "offers" ? "/offres" : "/dashboard"}>{section === "offers" ? (ar ? "العروض" : "Offres") : (ar ? "لوحة التحكم" : "Tableau de bord")}</Link>
            <span aria-hidden="true">/</span><strong>{label}</strong>
          </nav>
          <div className={styles.headerTools}>
            {company && <ChatPanel lang={lang} companyId={companyId}/>}
            <button type="button" className={styles.language} onClick={onLanguage} lang={ar ? "fr" : "ar"}>{ar ? "Français" : "العربية"}</button>
          </div>
        </header>
        <main id="company-content" className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
