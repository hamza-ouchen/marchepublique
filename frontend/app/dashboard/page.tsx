"use client";

// Tableau de bord entreprise — design premium "Sou9na" (paper / encre /
// vert émeraude / safran / terracotta), porté depuis le mockup soukna.
// Données de démonstration, bilingue FR/AR avec bascule RTL.

import { useEffect, useMemo, useRef, useState } from "react";
import OpportunityReview from "@/components/opportunity-review";
import ChatPanel from "@/components/chat-panel";
import TenderCard from "@/components/tender-card";
import { formatDate as fmtDate, formatRegion, opportunityHref } from "@/lib/tender-presentation";
import { api } from "@/lib/api";
import type { CompanyProfile, Opportunity } from "@/lib/types";
import { clearAuth, getAuth } from "../lib";
import BrandLoader from "../brand-loader";

// ------------------------------------------------------------------ types
type Lang = "fr" | "ar";
type Verdict = "go" | "study" | "nogo";
type Status = "study" | "prep" | "submitted" | "lost";

type Opp = Opportunity & { sector: keyof typeof SECTORS };

const SECTORS = {
  it: { fr: "Informatique", ar: "المعلوميات" },
  btp: { fr: "BTP", ar: "البناء والأشغال" },
  fournitures: { fr: "Fournitures", ar: "التوريدات" },
  services: { fr: "Services et maintenance", ar: "الخدمات والصيانة" },
  conseil: { fr: "Conseil et études", ar: "الاستشارة والدراسات" },
} as const;

const CITIES = ["Casablanca", "Rabat", "Tanger", "Marrakech", "Agadir"];

// ------------------------------------------------------------------ i18n
const T: Record<Lang, Record<string, string>> = {
  fr: {
    espacePro: "Espace Pro",
    searchPlaceholder: "Mots-clés, acheteur, ville...",
    notifications: "Notifications",
    notifTitle: "Notifications récentes",
    noNotif: "Aucune notification pour l'instant",
    logout: "Déconnexion",
    tabFeed: "Tableau de bord",
    tabDossiers: "Mes Dossiers",
    tabProfile: "Profil Entreprise",
    tabAlerts: "Alertes & Synthèse",

    kpi1Title: "Nouvelles opportunités (24h)",
    kpi1Sub: "Scannées dans les avis publics",
    kpi2Title: "Matchs élevés (GO)",
    kpi2Sub: "Match ≥ seuil de recommandation",
    kpi3Title: "Avis à étudier",
    kpi3Sub: "Points de risque à vérifier",
    kpi4Title: "Dossiers suivis",
    kpi4Tag: "Pipeline actif",
    kpi4Sub: "En cours de préparation",

    filterKeyword: "Filtrer par objet, référence...",
    allSectors: "Tous les secteurs",
    allCities: "Toutes les villes",
    allVerdicts: "Tous les verdicts",
    allTypes: "Tous les types",
    typeAO: "Appel d'offres",
    typeBC: "Bon de commande",
    typeConsult: "Consultation",
    verdictGo: "✓ GO uniquement",
    verdictStudy: "! À étudier",
    verdictNogo: "× NO-GO",
    new24: "Nouveaux 24h",
    resetBtn: "Réinitialiser",
    oppsFound: "opportunités trouvées selon vos critères",
    sortBy: "Trier par :",
    sortMatch: "Score de Match (Décroissant)",
    sortDeadline: "Échéance imminente",
    noResultsTitle: "Aucune opportunité ne correspond à ces filtres",
    noResultsText: "Essayez de modifier votre recherche ou de réinitialiser vos filtres.",
    newBadge: "NOUVEAU",
    seeAnalysis: "Voir l'analyse",
    match: "MATCH",
    keyDeadline: "Date d'échéance",
    keyCity: "Localisation",
    keyBudget: "Budget / Montant",
    keySector: "Secteur",
    keyGuarantee: "Caution provisoire",
    notProvided: "Non renseigné",

    drawerSubtitle: "Analyse d'opportunité Sou9na",
    matchLabel: "MATCH /100",
    breakdownHeader: "Détail des facteurs de Match",
    sectorFit: "Adéquation sectorielle",
    keywordFit: "Mots-clés & Métier",
    regionFit: "Proximité géographique",
    sizeFit: "Capacité & Taille",
    historyFit: "Historique & Références",
    risksHeader: "Points à vérifier dans le dossier",
    noRisks: "Aucun point bloquant identifié dans les pièces analysées.",
    risksNote:
      "Actions de vérification déduites du dossier officiel. Sou9na n'affirme aucune pénalité ni retard non mentionné dans les pièces.",
    recommendationsHeader: "Recommandations",
    adviceHeader: "Conseil Sou9na",
    openFull: "Voir le dossier complet",
    officialSourceTitle: "Document Officiel & CPS",
    officialSourceDesc:
      "Le résumé Sou9na est indicatif. Consultez le dossier de consultation officiel avant tout engagement.",
    openSourceBtn: "Ouvrir l'avis sur le portail",
    closeBtn: "Fermer",
    saveDossier: "Enregistrer dans Mes Dossiers",
    savedDossier: "Dossier Enregistré",

    dossiersTitle: "Suivi des Dossiers & Candidatures",
    dossiersSub:
      "Organisez vos réponses aux appels d'offres et suivez vos pièces administratives.",
    colStudy: "En cours d'étude",
    colPrep: "Dossier en préparation",
    colSubmitted: "Soumis / Clôturé",
    colLost: "Non retenu",
    emptyStudy: "Aucun dossier en étude",
    emptyPrep: "Aucun dossier en préparation",
    emptySubmitted: "Aucun dossier soumis pour le moment",
    emptyLost: "Aucun dossier non retenu",
    notePlaceholder: "Ajouter une note d'équipe...",
    remove: "Retirer",
    statusStudy: "En étude",
    statusPrep: "En préparation",
    statusSubmitted: "Soumis",
    statusLost: "Non retenu",

    profileHeading: "Profil Entreprise & Capacités",
    profileDesc:
      "Mettez à jour vos critères d'entreprise pour recalculer l'algorithme de Match au prochain passage du pipeline.",
    profileNameLabel: "Nom de l'entreprise",
    profileSectorLabel: "Secteur principal",
    profileSizeLabel: "Taille d'entreprise",
    profileCityLabel: "Régions d'intervention (séparées par des virgules)",
    profileGuaranteeLabel: "Caution provisoire maximale (MAD)",
    profileGuaranteeHint: "Capacité par lot. Laissez vide si elle est inconnue. 0 indique qu’aucune caution ne peut être mobilisée.",
    profileKeywordsLabel: "Mots-clés d'activité (séparés par des virgules)",
    budgetMin: "Budget min (MAD)",
    budgetMax: "Budget max (MAD)",
    certsLabel: "Certifications (séparées par ,)",
    qualifLabel: "Qualification / classement",
    expLabel: "Années d'expérience",
    profileNote: "Les conseils financiers s’actualisent après l’enregistrement. Le Match est recalculé au prochain passage du pipeline.",
    saveProfileBtn: "Enregistrer les modifications",

    alertsHeading: "Configuration des Alertes & Synthèse",
    alertsDesc:
      "Choisissez quand et comment recevoir vos opportunités personnalisées par email ou WhatsApp.",
    alertDailyTitle: "Synthèse (Email)",
    alertDailySub: "Recevez chaque matin les marchés filtrés pour votre entreprise.",
    alertWaTitle: "Alertes Instantanées WhatsApp",
    alertWaSub: "Soyez notifié dès qu'un Match dépasse votre seuil.",
    alertThreshTitle: "Seuil minimal de Match pour notification",
    lastDigest: "Dernière synthèse",
    noDigest: "Aucune synthèse reçue pour l'instant.",
    saveAlertsBtn: "Sauvegarder mes préférences",

    savedToast: "Opportunité enregistrée dans Mes Dossiers",
    removedToast: "Opportunité retirée de vos dossiers",
    profileSavedToast: "Profil entreprise sauvegardé ✅",
    alertSavedToast: "Préférences d'alertes enregistrées.",

    verdictGoPill: "GO — À considérer",
    verdictStudyPill: "À étudier",
    verdictNogoPill: "NO-GO",
    reasonGo: "Bonne adéquation sectorielle et géographique. Vérifiez les exigences techniques avant de décider.",
    reasonStudy: "L'opportunité pourrait convenir, mais certaines conditions méritent une vérification.",
    reasonNo: "L'opportunité semble peu adaptée au profil ou présente une contrainte importante.",
    riskDeadline: "Délai à confirmer",
    riskDocs: "Pièces techniques",
    riskGuarantee: "Garantie provisoire élevée",
    riskQualification: "Qualification requise",
    riskVisit: "Visite obligatoire",
    riskPayment: "Conditions de paiement",
    sizeSmall: "TPE / petite entreprise",
    sizePme: "PME",
    sizeLarge: "Grande entreprise",
    footer: "© 2026 Sou9na — Intelligence des marchés publics au Maroc",
  },
  ar: {
    espacePro: "فضاء المقاولة",
    searchPlaceholder: "كلمات مفتاحية، جهة الشراء، المدينة...",
    notifications: "الإشعارات",
    notifTitle: "الإشعارات الأخيرة",
    noNotif: "لا توجد إشعارات حالياً",
    logout: "تسجيل الخروج",
    tabFeed: "لوحة القيادة",
    tabDossiers: "ملفاتي",
    tabProfile: "ملف الشركة",
    tabAlerts: "التنبيهات والملخص",

    kpi1Title: "فرص جديدة (24 ساعة)",
    kpi1Sub: "تم مسحها في الإعلانات العمومية",
    kpi2Title: "توافق مرتفع (تقدّم)",
    kpi2Sub: "توافق فوق حد التوصية",
    kpi3Title: "عروض للدراسة",
    kpi3Sub: "نقاط خطر تتطلب التحقق",
    kpi4Title: "ملفات قيد المتابعة",
    kpi4Tag: "متابعة نشطة",
    kpi4Sub: "قيد التحضير",

    filterKeyword: "تصفية حسب الموضوع أو المرجع...",
    allSectors: "جميع القطاعات",
    allCities: "جميع المدن",
    allVerdicts: "جميع التوصيات",
    allTypes: "كل الأنواع",
    typeAO: "مناقصة",
    typeBC: "أمر بالتأدية",
    typeConsult: "استشارة",
    verdictGo: "✓ تقدّم فقط",
    verdictStudy: "! للدراسة",
    verdictNogo: "× تجاوز",
    new24: "جديد 24س",
    resetBtn: "إعادة ضبط",
    oppsFound: "فرص تم العثور عليها وفق معاييرك",
    sortBy: "ترتيب حسب:",
    sortMatch: "درجة التوافق (تنازلي)",
    sortDeadline: "الاقتراب من آخر أجل",
    noResultsTitle: "لا توجد فرص تطابق هذه المرشحات",
    noResultsText: "جرب تغيير البحث أو إعادة ضبط مرشحات الاختيار.",
    newBadge: "جديد",
    seeAnalysis: "عرض التحليل",
    match: "التوافق",
    keyDeadline: "تاريخ آخر أجل",
    keyCity: "الموقع الجغرافي",
    keyBudget: "الميزانية / المبلغ",
    keySector: "القطاع",
    keyGuarantee: "الضمان المؤقت",
    notProvided: "غير محدد",

    drawerSubtitle: "تحليل الفرصة من Sou9na",
    matchLabel: "التوافق /100",
    breakdownHeader: "تفاصيل عوامل التوافق",
    sectorFit: "ملاءمة القطاع",
    keywordFit: "الكلمات المفتاحية والمهنة",
    regionFit: "القرب الجغرافي",
    sizeFit: "القدرة والحجم",
    historyFit: "السجل والخبرة السابقة",
    risksHeader: "نقاط يجب التحقق منها في الملف",
    noRisks: "لم يتم تحديد أي نقطة حاجزة في المستندات المحللة.",
    risksNote:
      "إجراءات تحقق مستنتجة من الملف الرسمي. لا يؤكد Sou9na أي غرامة أو تأخير غير مذكور في المستندات.",
    recommendationsHeader: "التوصيات",
    adviceHeader: "نصيحة Sou9na",
    openFull: "عرض الملف الكامل",
    officialSourceTitle: "الوثيقة الرسمية ودفتر الشروط",
    officialSourceDesc:
      "ملخص Sou9na إرشادي. يرجى الاطلاع على ملف الاستشارة الرسمي قبل أي التزام.",
    openSourceBtn: "فتح الإعلان على البوابة",
    closeBtn: "إغلاق",
    saveDossier: "حفظ في ملفاتي",
    savedDossier: "تم حفظ الملف",

    dossiersTitle: "متابعة الملفات الترشيحية",
    dossiersSub: "نظم إجاباتك على طلبات العروض وتابع الوثائق الإدارية.",
    colStudy: "قيد الدراسة",
    colPrep: "الملف قيد التحضير",
    colSubmitted: "تم الإرسال / مغلق",
    colLost: "غير مقبول",
    emptyStudy: "لا يوجد ملف قيد الدراسة",
    emptyPrep: "لا يوجد ملف قيد التحضير",
    emptySubmitted: "لا يوجد ملف مرسل حالياً",
    emptyLost: "لا يوجد ملف غير مقبول",
    notePlaceholder: "أضف ملاحظة للفريق...",
    remove: "إزالة",
    statusStudy: "قيد الدراسة",
    statusPrep: "قيد التحضير",
    statusSubmitted: "تم الإرسال",
    statusLost: "غير مقبول",

    profileHeading: "ملف الشركة والقدرات",
    profileDesc:
      "قم بتحديث معايير شركتك لإعادة حساب خوارزمية التوافق في المرور القادم.",
    profileNameLabel: "اسم الشركة",
    profileSectorLabel: "القطاع الرئيسي",
    profileSizeLabel: "حجم الشركة",
    profileCityLabel: "مناطق التدخل (مفصولة بفواصل)",
    profileGuaranteeLabel: "الحد الأقصى للضمان المؤقت (درهم)",
    profileGuaranteeHint: "السقف لحصة واحدة. اتركه فارغًا إذا كان مجهولًا. القيمة 0 تعني أن الشركة لا تستطيع تقديم ضمان.",
    profileKeywordsLabel: "الكلمات المفتاحية للنشاط (مفصولة بفواصل)",
    budgetMin: "الميزانية الدنيا (درهم)",
    budgetMax: "الميزانية القصوى (درهم)",
    certsLabel: "الشهادات (مفصولة بفواصل)",
    qualifLabel: "التصنيف",
    expLabel: "سنوات الخبرة",
    profileNote: "تتحدّث التوصيات المالية بعد الحفظ، وتُعاد حساب درجة المطابقة في دورة التحليل التالية.",
    saveProfileBtn: "حفظ التغييرات",

    alertsHeading: "إعداد التنبيهات والملخص",
    alertsDesc: "اختر وقت وطريقة استلام الفرص المخصصة عبر البريد أو الواتساب.",
    alertDailyTitle: "الملخص (بريد إلكتروني)",
    alertDailySub: "استلم كل صباح الصفقات المفلترة لشركتك.",
    alertWaTitle: "تنبيهات فورية عبر الواتساب",
    alertWaSub: "احصل على إشعار مباشر فور تجاوز درجة التوافق لحدك.",
    alertThreshTitle: "الحد الأدنى للتوافق للإشعار",
    lastDigest: "آخر ملخص",
    noDigest: "لا يوجد ملخص مستلم حالياً.",
    saveAlertsBtn: "حفظ التفضيلات",

    savedToast: "تم حفظ الفرصة في ملفاتي",
    removedToast: "تم إزالة الفرصة من ملفاتك",
    profileSavedToast: "تم حفظ ملف الشركة ✅",
    alertSavedToast: "تم حفظ تفضيلات التنبيهات.",

    verdictGoPill: "تقدّم — ممتازة",
    verdictStudyPill: "للدراسة",
    verdictNogoPill: "تجاوز",
    reasonGo: "توافق جيد مع القطاع والموقع. تحقق من المتطلبات التقنية قبل اتخاذ القرار.",
    reasonStudy: "قد تناسب الفرصة شركتك، لكن بعض الشروط تستحق التحقق.",
    reasonNo: "تبدو الفرصة غير ملائمة للملف أو تتضمن قيداً مهماً.",
    riskDeadline: "تحقق من الأجل",
    riskDocs: "وثائق تقنية",
    riskGuarantee: "ضمان مؤقت مرتفع",
    riskQualification: "مؤهل مطلوب",
    riskVisit: "زيارة إلزامية",
    riskPayment: "شروط الأداء",
    sizeSmall: "مقاولة صغيرة",
    sizePme: "مقاولة متوسطة",
    sizeLarge: "مقاولة كبيرة",
    footer: "© 2026 Sou9na — ذكاء طلبات العروض العمومية بالمغرب",
  },
};

// ------------------------------------------------------------------ mock data
function toOpp(o: Opportunity): Opp {
  const sector = (o.sector in SECTORS ? o.sector : "services") as Opp["sector"];
  const statut: Status =
    o.status === "prep" || o.status === "submitted" || o.status === "lost" ? o.status : "study";
  return {
    ...o,
    sector,
    city: formatRegion(o.city),
    status: statut,
    reasons: Array.from(new Set([o.decision_reason, ...o.reasons].filter((reason): reason is string => Boolean(reason)))),
  };
}

// ------------------------------------------------------------------ page
export default function DashboardPage() {
  const [savingId,setSavingId] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("fr");
  const [tab, setTab] = useState<"feed" | "dossiers" | "profile" | "alerts">("feed");
  const [opps, setOpps] = useState<Opp[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState("");
  const [initStatus, setInitStatus] = useState<"ready" | "running" | "error">("ready");
  const [apiError, setApiError] = useState("");
  const [companyName, setCompanyName] = useState("Sou9na");
  const [companyInitials, setCompanyInitials] = useState("S");
  const [digestInfo, setDigestInfo] = useState<{
    date: string;
    lines: Array<{
      reference: string;
      objet: string;
      match: number;
      remise?: string;
      verdict?: string;
      confiance?: string;
      risques?: string[];
    }>;
    stats: { total: number; go: number; a_etudier: number; no_go: number; dossiers_suivis: number };
  } | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const language = localStorage.getItem("sou9na-lang") === "ar" ? "ar" : "fr";
    setLang(language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    const auth = getAuth();
    if (!auth) {
      window.location.href = "/login";
      return;
    }
    if (auth.role === "admin") {
      window.location.href = "/admin";
    }
  }, []);

  useEffect(() => {
    if (getAuth()?.role !== "entreprise") return;
    let vivant = true;
    let prochain: ReturnType<typeof setTimeout> | undefined;
    function charger() {
      void api.dashboard()
      .then((data) => {
        if (!vivant) return;
        setCompanyId(data.company.company_id);
        setInitStatus(data.init_status);
        if (data.init_status === "running") {
          prochain = setTimeout(charger, 4000);
        }
        setOpps(data.opportunities.map(toOpp));
        const nom = data.company?.nom || "Sou9na";
        setCompanyName(nom);
        setCompanyInitials(
          nom
            .split(/\s+/)
            .slice(0, 2)
            .map((mot) => mot[0] || "")
            .join("")
            .toUpperCase() || "S",
        );
        setDigestInfo({
          date: data.date,
          lines: data.digest?.top_matchs || [],
          stats: data.stats,
        });
        setApiError("");
      })
      .catch((err: Error) => {
        if (vivant) {
          setApiError(err.message || "API indisponible");
          prochain = setTimeout(charger, 10000);
        }
      })
      .finally(() => {
        if (vivant) setLoading(false);
      });
    }
    charger();
    return () => {
      vivant = false;
      clearTimeout(prochain);
    };
  }, []);

  const digestTexte = useMemo(() => {
    if (!digestInfo) return lang === "fr" ? "Chargement du digest…" : "جارٍ تحميل الملخص…";
    const date = new Date(`${digestInfo.date}T12:00:00`);
    const dateFr = Number.isNaN(date.getTime())
      ? digestInfo.date
      : date.toLocaleDateString("fr-MA", { day: "2-digit", month: "long", year: "numeric" });
    const lignes = digestInfo.lines.slice(0, 5).map((m, i) => {
      const risques = (m.risques || []).slice(0, 2).join(" · ") || "—";
      return lang === "fr"
        ? `  ${i + 1}. ${m.objet || m.reference} — ${m.match}/100 · confiance ${m.confiance || "faible"}\n     Risques : ${risques}`
        : `  ${i + 1}. ${m.objet || m.reference} — ${m.match}/100 · الثقة ${m.confiance || "faible"}\n     المخاطر: ${risques}`;
    });
    const s = digestInfo.stats;
    if (lang === "ar") {
      return `مرحباً،\n\nملخص ${dateFr} :\n\n📋 أفرص مختارة :\n${lignes.join("\n") || "  لا توجد فرص"}\n\n📊 توصية تقدّم: ${s.go} · للدراسة: ${s.a_etudier} · تجاوز: ${s.no_go}`;
    }
    return `Bonjour,\n\nVoici votre synthèse du ${dateFr} :\n\n📋 Opportunités sélectionnées :\n${lignes.join("\n") || "  Aucune opportunité"}\n\n📊 GO : ${s.go} · À étudier : ${s.a_etudier} · NO-GO : ${s.no_go}`;
  }, [digestInfo, lang]);

  // filtres
  const [kw, setKw] = useState("");
  const [sector, setSector] = useState("all");
  const [city, setCity] = useState("all");
  const [verdict, setVerdict] = useState("all");
  const [otype, setOtype] = useState("all");
  const [sort, setSort] = useState("score");

  // drawer + notifications
  const [activeId, setActiveId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [fName, setFName] = useState("");
  const [fSector, setFSector] = useState("");
  const [fSize, setFSize] = useState("pme");
  const [fRegions, setFRegions] = useState("");
  const [fGuarantee, setFGuarantee] = useState("");
  const [fBudgetMin, setFBudgetMin] = useState("");
  const [fBudgetMax, setFBudgetMax] = useState("");
  const [fCerts, setFCerts] = useState("");
  const [fQualif, setFQualif] = useState("");
  const [fExp, setFExp] = useState("");
  const [fKeywords, setFKeywords] = useState("");

  useEffect(() => {
    if (tab !== "profile") return;
    let current = true;
    setProfileBusy(true);
    setProfileError("");
    api.profile().then((data) => {
      if (!current) return;
      setProfile(data);
      setFName(data.name);
      setFSector(data.sectors?.[0] ?? "");
      setFSize(data.size ?? "pme");
      setFRegions((data.regions ?? []).join(", "));
      setFGuarantee(data.max_guarantee == null ? "" : String(data.max_guarantee));
      setFBudgetMin(data.budget_min == null ? "" : String(data.budget_min));
      setFBudgetMax(data.budget_max == null ? "" : String(data.budget_max));
      setFCerts((data.certifications ?? []).join(", "));
      setFQualif(data.qualification ?? "");
      setFExp(data.experience_years == null ? "" : String(data.experience_years));
      setFKeywords((data.keywords ?? []).join(", "));
    }).catch((err: Error) => {
      if (current) { setProfile(null); setProfileError(err.message); }
    }).finally(() => {
      if (current) setProfileBusy(false);
    });
    return () => { current = false; };
  }, [tab]);

  // alertes (démo)
  const [waEnabled, setWaEnabled] = useState(true);
  const [mailEnabled, setMailEnabled] = useState(true);
  const [thresh, setThresh] = useState(70);

  const t = (key: string) => T[lang][key] ?? key;

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }

  async function saveProfile() {
    if (!profile || profileBusy) return;
    const list = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
    const number = (value: string) => value === "" ? null : Number(value);
    const budgetMin = number(fBudgetMin);
    const budgetMax = number(fBudgetMax);
    if (budgetMin !== null && budgetMax !== null && budgetMin > budgetMax) {
      setProfileError(lang === "fr" ? "Le budget minimum dépasse le budget maximum." : "الحد الأدنى للميزانية يتجاوز الحد الأقصى.");
      return;
    }
    setProfileError("");
    setProfileBusy(true);
    try {
      const saved = await api.updateProfile({
        name: fName.trim(), sectors: Array.from(new Set([fSector, ...(profile.sectors ?? []).slice(1)].filter(Boolean))),
        size: fSize, regions: list(fRegions), keywords: list(fKeywords),
        max_guarantee: number(fGuarantee), budget_min: budgetMin, budget_max: budgetMax,
        certifications: list(fCerts), qualification: fQualif.trim() || null, experience_years: number(fExp),
      });
      setProfile(saved);
      setCompanyName(saved.name);
      showToast(t("profileSavedToast"));
      void api.dashboard().then((data) => setOpps(data.opportunities.map(toOpp))).catch(() => {});
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setProfileBusy(false);
    }
  }

  async function downloadOriginal(reference: string) {
    setDownloading(reference);
    try {
      await api.downloadArchive(reference);
    } catch (error) {
      showToast(lang === "fr" && error instanceof Error ? error.message : "تعذّر تنزيل ملف ZIP.");
    } finally {
      setDownloading(null);
    }
  }

  function toggleLang() {
    const next: Lang = lang === "fr" ? "ar" : "fr";
    setLang(next);
    localStorage.setItem("sou9na-lang",next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }

  const sectors = useMemo(
    () => Array.from(new Set(opps.map((o) => o.sector))),
    [opps],
  );
  const cities = useMemo(
    () => Array.from(new Set(opps.map((o) => o.city))).sort(),
    [opps],
  );

  const filtered = useMemo(() => {
    const needle = kw.trim().toLowerCase();
    const out = opps.filter((o) => {
      const matchKw =
        !needle ||
        o.title[lang].toLowerCase().includes(needle) ||
        o.buyer[lang].toLowerCase().includes(needle) ||
        o.city.toLowerCase().includes(needle) ||
        o.source_ref.toLowerCase().includes(needle);
      const matchSector = sector === "all" || o.sector === sector;
      const matchCity = city === "all" || o.city === city;
      const matchVerdict = verdict === "all" || o.verdict === verdict;
      const matchType = otype === "all" || o.opportunity_type === otype;
      return matchKw && matchSector && matchCity && matchVerdict && matchType;
    });
    out.sort((a, b) =>
      sort === "deadline"
        ? (a.deadline || "9999").localeCompare(b.deadline || "9999")
        : (b.match_score ?? -1) - (a.match_score ?? -1),
    );
    return out;
  }, [opps, kw, sector, city, verdict, otype, sort, lang]);

  const saved = useMemo(() => opps.filter((o) => o.saved), [opps]);
  const activeOpp = activeId ? opps.find((o) => o.id === activeId) : null;

  const stats = useMemo(
    () => ({
      new24: opps.filter((o) => o.is_new).length,
      go: opps.filter((o) => o.verdict === "go").length,
      study: opps.filter((o) => o.verdict === "study").length,
      saved: opps.filter((o) => o.saved).length,
    }),
    [opps],
  );

  const notifs = useMemo(
    () =>
      opps
        .filter((o) => o.verdict !== "nogo")
        .slice(0, 4)
        .map((o) => ({
          title: o.title[lang],
          city: o.city,
          score: o.match_score,
          deadline: o.deadline,
        })),
    [opps, lang],
  );

  // ---------------------------------------------------------- actions
  async function toggleSave(o: Opp) {
    if (savingId) return;
    setSavingId(o.id);
    try {
      await api.save(companyId,o.id,!o.saved);
      setOpps(prev => prev.map(x => x.id === o.id ? {...x,saved:!o.saved} : x));
      showToast(o.saved ? t("removedToast") : t("savedToast"));
    } catch (err) { showToast((err as Error).message); }
    finally { setSavingId(null); }
  }

  function changeStatus(id: string, status: Status) {
    setOpps((prev) => prev.map((x) => (x.id === id ? { ...x, status } : x)));
    const ref = opps.find((x) => x.id === id)?.id;
    if (ref) {
      void api.update(companyId, ref, status).catch((err: Error) => {
        showToast(err.message);
      });
    }
  }

  function saveNote(id: string, note: string) {
    setOpps((prev) => prev.map((x) => (x.id === id ? { ...x, note } : x)));
    const ref = opps.find((x) => x.id === id)?.id;
    if (ref) {
      void api.update(companyId, ref, undefined, note).catch((err: Error) => {
        showToast(err.message);
      });
    }
  }

  function resetFilters() {
    setKw("");
    setSector("all");
    setCity("all");
    setVerdict("all");
    setOtype("all");
    setSort("score");
  }

  // ---------------------------------------------------------- header
  const headerEl = (
    <header className="sticky top-0 z-40 bg-[#f5f0e6ed] backdrop-blur-md border-b border-line px-4 lg:px-8 py-3">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <a href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-ink">
            <svg className="w-8 h-8 text-greenbrand" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <path d="M20 2 38 20 20 38 2 20Z" fill="currentColor" />
              <path d="M20 10 30 20 20 30 10 20Z" fill="#f5f0e6" />
              <path d="M20 15 25 20 20 25 15 20Z" fill="#c2603a" />
            </svg>
            <span className="font-display">Sou9na</span>
            <span className="text-[10px] uppercase tracking-wider bg-greenbg text-greenbrand px-2 py-0.5 rounded font-bold border border-greenbrand/20 hidden sm:inline-block">
              {t("espacePro")}
            </span>
          </a>
          <div className="hidden md:flex items-center relative w-64 lg:w-80">
            <svg
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 rtl:right-3 rtl:left-auto text-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              aria-label={t("filterKeyword")} value={kw}
              onChange={(e) => {
                setKw(e.target.value);
                setTab("feed");
              }}
              placeholder={t("searchPlaceholder")}
              className="w-full bg-white border border-line rounded-lg pl-9 rtl:pr-9 rtl:pl-3 pr-3 py-1.5 text-xs text-ink placeholder-muted focus:border-greenbrand focus:ring-1 focus:ring-greenbrand transition-all"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleLang}
            type="button"
            className="border border-line bg-white hover:bg-paper px-3 py-1.5 rounded-md text-xs font-semibold text-ink transition-all"
          >
            {lang === "fr" ? "العربية" : "Français"}
          </button>

          <div className="relative">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              type="button"
              className="border border-line bg-white hover:bg-paper p-2 rounded-md text-ink relative transition-all"
              aria-label={t("notifications")}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {notifs.length > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-terra rounded-full ring-2 ring-white" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 rtl:right-auto rtl:left-0 mt-2 w-80 bg-white border border-line rounded-lg shadow-xl p-3 z-50">
                <div className="flex items-center justify-between border-b border-line pb-2 mb-2">
                  <span className="text-xs font-bold text-ink">{t("notifTitle")}</span>
                  <span className="text-[10px] bg-greenbg text-greenbrand px-1.5 py-0.5 rounded font-bold">
                    {notifs.length}
                  </span>
                </div>
                <div className="space-y-2 text-xs max-h-72 overflow-y-auto">
                  {notifs.length === 0 && (
                    <p className="text-muted py-3 text-center">{t("noNotif")}</p>
                  )}
                  {notifs.map((n, i) => (
                    <div key={i} className="p-2 bg-paper/60 rounded border border-line/50">
                      <p className="font-semibold text-ink">
                        {t("match")} {n.score == null ? "—" : n.score + "/100"} — {n.title}
                      </p>
                      <span className="text-[10px] text-muted">
                        {n.city} · {fmtDate(n.deadline, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pl-2 border-l rtl:border-l-0 rtl:border-r rtl:pl-0 rtl:pr-2 border-line">
            <div className="w-8 h-8 rounded-full bg-greenbrand text-white flex items-center justify-center font-bold text-xs shadow-sm">
              {companyInitials}
            </div>
            <div className="hidden lg:block text-left rtl:text-right">
              <div className="text-xs font-bold text-ink leading-none">{companyName}</div>
              <div className="text-[10px] text-muted mt-0.5">{fName}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAuth();
                window.location.href = "/";
              }}
              className="text-[11px] font-semibold text-muted hover:text-redbrand transition-colors ms-2"
            >
              {t("logout")}
            </button>
          </div>
        </div>
      </div>
    </header>
  );

  // ---------------------------------------------------------- tabs
  const tabsEl = (
    <nav className="bg-white border-b border-line px-4 lg:px-8">
      <div className="max-w-[1400px] mx-auto flex items-center gap-1 sm:gap-6 overflow-x-auto no-scrollbar py-1">
        {(
          [
            ["feed", t("tabFeed")],
            ["dossiers", t("tabDossiers")],
            ["profile", t("tabProfile")],
            ["alerts", t("tabAlerts")],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`tab-btn px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium text-muted hover:text-ink transition-all flex items-center gap-2 whitespace-nowrap ${
              tab === id ? "active" : ""
            }`}
          >
            {label}
            {id === "dossiers" && (
              <span className="bg-paper text-ink border border-line text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {saved.length}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );

  // ---------------------------------------------------------- KPI
  const kpisEl = (
    <section className="queue-intro">
      <h1>{lang === "ar" ? "فرص الترشّح" : "Opportunités à arbitrer"}</h1>
      <div className="queue-modes" aria-label={lang === "ar" ? "تصفية حسب القرار" : "Filtrer par décision"}>
        {([["all",lang==="ar"?"الكل":"Toutes",opps.length],["go",lang==="ar"?"للتحضير":"À préparer",stats.go],
          ["study",lang==="ar"?"للدراسة":"À étudier",stats.study],["nogo",lang==="ar"?"غير مناسبة":"NO-GO",opps.filter(o=>o.verdict==="nogo").length]] as const).map(([key,label,count]) =>
          <button key={key} type="button" aria-pressed={verdict===key} onClick={()=>setVerdict(key)}>{label} <b>{count}</b></button>)}
      </div>
    </section>
  );

  function oppCard(o: Opp) {
    return <TenderCard key={o.id} offer={o} lang={lang} onReview={()=>setActiveId(o.id)}
      onSave={()=>void toggleSave(o)} onDownload={()=>void downloadOriginal(o.id)} saving={savingId!==null} downloading={downloading===o.id}/>;
  }

  const feedEl = (
    <section className="space-y-4">
      <div className="bg-white border border-line rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="w-full md:w-1/3">
            <input
              type="text"
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder={t("filterKeyword")}
              className="w-full bg-paper/50 border border-line rounded-md px-3 py-2 text-xs text-ink placeholder-muted focus:bg-white focus:border-greenbrand focus:ring-1 focus:ring-greenbrand transition-all"
            />
          </div>
          <div className="w-full md:w-2/3 flex flex-wrap items-center justify-end gap-2 text-xs">
            <select
              aria-label={t("allSectors")} value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="flex-1 min-w-[130px] bg-paper/50 border border-line rounded-md px-2.5 py-2 text-ink focus:bg-white focus:border-greenbrand"
            >
              <option value="all">{t("allSectors")}</option>
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {SECTORS[s][lang]}
                </option>
              ))}
            </select>
            <select
              aria-label={t("allCities")} value={city}
              onChange={(e) => setCity(e.target.value)}
              className="flex-1 min-w-[120px] bg-paper/50 border border-line rounded-md px-2.5 py-2 text-ink focus:bg-white focus:border-greenbrand"
            >
              <option value="all">{t("allCities")}</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label={t("allTypes")} value={otype}
              onChange={(e) => setOtype(e.target.value)}
              className="flex-1 min-w-[120px] bg-paper/50 border border-line rounded-md px-2.5 py-2 text-ink focus:bg-white focus:border-greenbrand"
            >
              <option value="all">{t("allTypes")}</option>
              <option value="appel_offres">{t("typeAO")}</option>
              <option value="bon_commande">{t("typeBC")}</option>
              <option value="consultation">{t("typeConsult")}</option>
            </select>
            <button
              onClick={resetFilters}
              className="bg-paper hover:bg-line border border-line text-muted hover:text-ink px-3 py-2 rounded-md font-semibold transition-all"
              type="button"
            >
              {t("resetBtn")}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-line/60 text-xs text-muted">
          <div>
            <span className="font-bold text-ink">{filtered.length}</span> {t("oppsFound")}
          </div>
          <div className="flex items-center gap-2">
            <span>{t("sortBy")}</span>
            <select
              aria-label={t("sortBy")} value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-transparent border-0 text-ink font-semibold focus:ring-0 cursor-pointer p-0 text-xs"
            >
              <option value="score">{t("sortMatch")}</option>
              <option value="deadline">{t("sortDeadline")}</option>
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-line rounded-lg p-12 text-center text-muted">
          <h3 className="text-base font-bold text-ink">{t("noResultsTitle")}</h3>
          <p className="text-xs mt-1">{t("noResultsText")}</p>
          <button
            onClick={resetFilters}
            className="mt-4 bg-greenbrand text-white text-xs font-bold px-4 py-2 rounded hover:bg-[#18553f] transition-all"
            type="button"
          >
            {t("resetBtn")}
          </button>
        </div>
      ) : (
        <div className="bid-list">
          {filtered.map(oppCard)}
        </div>
      )}
    </section>
  );

  // ---------------------------------------------------------- dossiers
  function dossierCard(o: Opp) {
    return (
      <div key={o.id} className="bg-white border border-line rounded p-3 shadow-sm space-y-2 text-xs">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-bold text-ink leading-tight"><a className="hover:underline" href={opportunityHref(o.id)}>{o.title[lang]}</a></h4>
          <span className="font-display font-bold text-greenbrand text-xs">{o.multi_lot && !o.best_lot ? "—" : `${o.match_score}%`}</span>
        </div>
        <div className="text-[11px] text-muted">
          {o.city} · {fmtDate(o.deadline, lang)}
        </div>
        <input
          type="text"
          defaultValue={o.note}
          onBlur={(e) => saveNote(o.id, e.target.value)}
          placeholder={t("notePlaceholder")}
          className="w-full bg-paper/50 border border-line rounded px-2 py-1 text-[11px] text-ink placeholder-muted focus:bg-white"
        />
        <div className="flex items-center justify-between pt-1 text-[10px]">
          <select
            value={o.status}
            onChange={(e) => changeStatus(o.id, e.target.value as Status)}
            className="bg-paper border border-line rounded px-1.5 py-0.5 text-ink font-semibold"
          >
            <option value="study">{t("statusStudy")}</option>
            <option value="prep">{t("statusPrep")}</option>
            <option value="submitted">{t("statusSubmitted")}</option>
            <option value="lost">{t("statusLost")}</option>
          </select>
          <button
            onClick={() => toggleSave(o)}
            className="text-redbrand font-bold hover:underline"
            type="button"
          >
            {t("remove")}
          </button>
        </div>
      </div>
    );
  }

  const dossiersEl = (
    <section className="space-y-4">
      <div className="bg-white border border-line rounded-lg p-4 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">{t("dossiersTitle")}</h2>
          <p className="text-xs text-muted">{t("dossiersSub")}</p>
        </div>
        <button
          onClick={() => setTab("feed")}
          className="bg-greenbrand text-white px-3 py-1.5 rounded text-xs font-bold hover:bg-[#18553f] transition-all"
          type="button"
        >
          + {t("tabFeed")}
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {(
          [
            ["study", t("colStudy"), t("emptyStudy"), "bg-amberbrand"],
            ["prep", t("colPrep"), t("emptyPrep"), "bg-terra"],
            ["submitted", t("colSubmitted"), t("emptySubmitted"), "bg-greenbrand"],
            ["lost", t("colLost"), t("emptyLost"), "bg-redbrand"],
          ] as const
        ).map(([status, label, empty, dot]) => {
          const list = saved.filter((o) => o.status === status);
          return (
            <div key={status} className="bg-paper/60 border border-line rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-line">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${dot}`} />
                  {label}
                </span>
                <span className="text-xs font-bold text-muted">{list.length}</span>
              </div>
              <div className="space-y-3">
                {list.length === 0 ? (
                  <div className="text-center text-xs text-muted py-4">{empty}</div>
                ) : (
                  list.map(dossierCard)
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  // ---------------------------------------------------------- profil
  const profileEl = (
    <section className="space-y-4">
      <div className="bg-white border border-line rounded-lg p-6 shadow-sm max-w-3xl mx-auto space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">{t("profileHeading")}</h2>
          <p className="text-xs text-muted mt-1">{t("profileDesc")}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveProfile();
          }}
          className="space-y-4"
        >
          {profileError && <p role="alert" className="text-xs text-red-700">{profileError}</p>}
          <fieldset disabled={!profile || profileBusy} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-bold text-ink">
              {t("profileNameLabel")}
              <input required value={fName} onChange={(e) => setFName(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("profileSectorLabel")}
              <select value={fSector} onChange={(e) => setFSector(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink">
                {(!fSector || !(fSector in SECTORS)) && <option value={fSector}>{fSector || "—"}</option>}
                {sectors.map((s) => (
                  <option key={s} value={s}>{SECTORS[s][lang]}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("profileSizeLabel")}
              <select value={fSize} onChange={(e) => setFSize(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink">
                <option value="petite">{t("sizeSmall")}</option>
                <option value="pme">{t("sizePme")}</option>
                <option value="grande">{t("sizeLarge")}</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("profileCityLabel")}
              <input value={fRegions} onChange={(e) => setFRegions(e.target.value)} placeholder="Casablanca, Rabat"
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("profileGuaranteeLabel")}
              <input type="number" min={0} max={2147483647} step={1} value={fGuarantee} onChange={(e) => setFGuarantee(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
              <span className="mt-1 block font-normal text-muted">{t("profileGuaranteeHint")}</span>
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("budgetMin")}
              <input type="number" min={0} value={fBudgetMin} onChange={(e) => setFBudgetMin(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("budgetMax")}
              <input type="number" min={0} value={fBudgetMax} onChange={(e) => setFBudgetMax(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("certsLabel")}
              <input value={fCerts} onChange={(e) => setFCerts(e.target.value)} placeholder="ISO 9001, ISO 14001"
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("qualifLabel")}
              <input value={fQualif} onChange={(e) => setFQualif(e.target.value)} placeholder="Classe II — Travaux publics"
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("expLabel")}
              <input type="number" min={0} value={fExp} onChange={(e) => setFExp(e.target.value)}
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
            <label className="block text-xs font-bold text-ink">
              {t("profileKeywordsLabel")}
              <input value={fKeywords} onChange={(e) => setFKeywords(e.target.value)} placeholder="maintenance, informatique"
                className="mt-1 w-full bg-paper/50 border border-line rounded px-3 py-2 text-xs font-semibold text-ink" />
            </label>
          </fieldset>
          <div className="pt-4 border-t border-line flex items-center justify-between">
            <span className="text-[11px] text-muted">{t("profileNote")}</span>
            <button type="submit" disabled={!profile || profileBusy}
              className="bg-greenbrand hover:bg-[#18553f] text-white px-5 py-2 rounded text-xs font-bold transition-all shadow-sm">
              {t("saveProfileBtn")}
            </button>
          </div>
        </form>
      </div>
    </section>
  );

  // ---------------------------------------------------------- alertes
  const alertsEl = (
    <section className="space-y-4">
      <div className="bg-white border border-line rounded-lg p-6 shadow-sm max-w-3xl mx-auto space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">{t("alertsHeading")}</h2>
          <p className="text-xs text-muted mt-1">{t("alertsDesc")}</p>
        </div>
        <div className="space-y-4 text-xs">
          <div className="p-4 bg-paper/50 border border-line rounded-lg flex items-center justify-between">
            <div>
              <div className="font-bold text-ink">{t("alertDailyTitle")}</div>
              <div className="text-muted text-[11px]">{t("alertDailySub")}</div>
            </div>
            <input type="checkbox" checked={mailEnabled} onChange={(e) => setMailEnabled(e.target.checked)}
              className="w-4 h-4 accent-greenbrand cursor-pointer" />
          </div>
          <div className="p-4 bg-paper/50 border border-line rounded-lg flex items-center justify-between">
            <div>
              <div className="font-bold text-ink">{t("alertWaTitle")}</div>
              <div className="text-muted text-[11px]">{t("alertWaSub")}</div>
            </div>
            <input type="checkbox" checked={waEnabled} onChange={(e) => setWaEnabled(e.target.checked)}
              className="w-4 h-4 accent-greenbrand cursor-pointer" />
          </div>
          <div className="p-4 bg-paper/50 border border-line rounded-lg space-y-2">
            <div className="flex items-center justify-between font-bold text-ink">
              <span>{t("alertThreshTitle")}</span>
              <span className="text-greenbrand font-extrabold text-sm">{thresh}%</span>
            </div>
            <input type="range" min={50} max={90} step={5} value={thresh}
              onChange={(e) => setThresh(parseInt(e.target.value, 10))}
              className="w-full accent-greenbrand cursor-pointer" />
            <div className="flex justify-between text-[10px] text-muted">
              <span>50%</span><span>70%</span><span>90%</span>
            </div>
          </div>
        </div>
        <div className="pt-4 border-t border-line text-right rtl:text-left">
          <button onClick={() => showToast(t("alertSavedToast"))}
            className="bg-greenbrand hover:bg-[#18553f] text-white px-5 py-2 rounded text-xs font-bold transition-all shadow-sm"
            type="button">
            {t("saveAlertsBtn")}
          </button>
        </div>
        <div className="pt-4 border-t border-line">
          <h3 className="text-xs font-bold text-ink uppercase tracking-wider mb-2">{t("lastDigest")}</h3>
          <div className="hint mb-2">
            {digestInfo?.date || "—"} · {lang === "fr" ? "email" : "بريد إلكتروني"}
          </div>
          <pre className="digest-pre">{digestTexte}</pre>
        </div>
      </div>
    </section>
  );

  // ---------------------------------------------------------- drawer
  const drawerEl = activeOpp ? <OpportunityReview key={activeOpp.id} offer={activeOpp} lang={lang} saving={savingId!==null}
    onClose={()=>setActiveId(null)} onSave={()=>void toggleSave(activeOpp)}/> : null;

  // ---------------------------------------------------------- render
  const preparationSteps = lang === "fr"
    ? [
        "Synchronisation de votre entreprise et de son profil",
        "Analyse des offres documentées correspondantes",
        "Préparation de votre sélection et de vos alertes",
      ]
    : [
        "مزامنة شركتك وملفها التعريفي",
        "تحليل العروض الموثّقة المطابقة",
        "تجهيز قائمتك المختارة وتنبيهاتك",
      ];

  // Le chargement « pro » en 3 étapes est réservé à la PREMIÈRE analyse :
  // le temps est utilisé par le pipeline pour calculer scores et verdicts.
  // Les simples rechargements gardent un loader léger et discret.
  if (initStatus === "running") {
    return (
      <BrandLoader
        label={lang === "fr"
          ? "Préparation de votre espace Sou9na…"
          : "جارٍ تجهيز مساحة Sou9na الخاصة بك…"}
        showProgress
        steps={preparationSteps}
      />
    );
  }

  return (
    <div className="client-workspace min-h-screen text-ink">
      {headerEl}
      {tabsEl}

      <main className="workspace-main mx-auto px-4 lg:px-8 py-6 space-y-6">
        {apiError && (
          <div className="rounded border border-redbrand bg-red-50 px-4 py-3 text-xs text-redbrand">
            {lang === "fr"
              ? `Données indisponibles : ${apiError}. Vérifiez que l'API est démarrée.`
              : `البيانات غير متوفرة: ${apiError}. تحقق من تشغيل الواجهة الخلفية.`}
          </div>
        )}
        {loading && (
          <div className="text-xs text-muted">
            {lang === "fr" ? "Chargement des données réelles…" : "جارٍ تحميل البيانات الحقيقية…"}
          </div>
        )}
        {initStatus === "error" && (
          <div role="alert" className="rounded-lg border border-line bg-white p-4 text-sm text-ink">
            {lang === "fr"
              ? "La première analyse n’a pas abouti. Contactez Sou9na pour relancer la préparation."
              : "تعذّر إتمام التحليل الأول. تواصل مع Sou9na لإعادة تشغيله."}
          </div>
        )}
        {tab === "feed" && initStatus === "ready" && (
          <>
            {kpisEl}
            {feedEl}
          </>
        )}
        {tab === "dossiers" && dossiersEl}
        {tab === "profile" && profileEl}
        {tab === "alerts" && alertsEl}
      </main>

      <footer className="border-t border-line py-5 text-center text-[11px] text-muted">
        {t("footer")}
      </footer>

      {drawerEl}

      {companyId && <ChatPanel lang={lang} companyId={companyId} />}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[80] bg-ink text-white px-4 py-3 rounded-md shadow-xl text-xs max-w-sm">
          {toast}
        </div>
      )}
    </div>
  );
}
