"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { CompanyDocument, CompanyDocumentType, Lang } from "@/lib/types";

const categories: Record<CompanyDocumentType, Record<Lang, string>> = {
  cnss: { fr: "Attestation de régularité CNSS", ar: "شهادة الوضعية لدى الصندوق الوطني للضمان الاجتماعي" },
  fiscal: { fr: "Attestation de régularité fiscale", ar: "شهادة الوضعية الجبائية" },
  rc: { fr: "Extrait du registre du commerce", ar: "مستخرج من السجل التجاري" },
  ice: { fr: "Justificatif ICE", ar: "وثيقة المعرّف الموحد للمقاولة" },
  qualification: { fr: "Qualification, classification ou agrément", ar: "شهادة التأهيل أو التصنيف أو الاعتماد" },
  certification: { fr: "Certification ou autorisation fabricant", ar: "شهادة مطابقة أو ترخيص من المُصنّع" },
  reference: { fr: "Attestation de référence d’un client", ar: "شهادة مرجعية من عميل" },
  authority: { fr: "Pouvoir de signature", ar: "تفويض التوقيع" },
  financial: { fr: "Justificatif de capacité financière", ar: "إثبات القدرة المالية" },
  insurance: { fr: "Attestation d’assurance", ar: "شهادة التأمين" },
  other: { fr: "Autre justificatif", ar: "وثيقة أخرى" },
};
const core = ["cnss", "fiscal", "rc"] as const;
const control = "mt-1 min-h-11 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";
const action = "inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-xs font-bold hover:bg-paper focus-visible:outline focus-visible:outline-greenbrand disabled:opacity-50";

function readAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function CompanyEvidence({ lang }: { lang: Lang }) {
  const tr = (fr: string, ar: string) => lang === "ar" ? ar : fr;
  const [documents, setDocuments] = useState<CompanyDocument[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [type, setType] = useState<CompanyDocumentType | "">("");
  const [issued, setIssued] = useState("");
  const [expires, setExpires] = useState("");
  const [editing, setEditing] = useState<CompanyDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const category = useRef<HTMLSelectElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    api.profileDocuments().then((data) => {
      if (active) setDocuments(data);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [revision]);

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" }).format(new Date());
  const dateLabel = (value: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
    dateStyle: "medium", timeZone: "UTC",
  }).format(new Date(value));
  const expired = (document: CompanyDocument) => document.expires_on !== null && document.expires_on < today;
  const covered = core.filter((key) => documents?.some((document) => document.document_type === key && !expired(document))).length;

  function reset() {
    setEditing(null);
    setType("");
    setIssued("");
    setExpires("");
    if (fileInput.current) fileInput.current.value = "";
  }

  function prepare(key: CompanyDocumentType, document: CompanyDocument | null = null) {
    reset();
    setError("");
    setNotice("");
    setType(key);
    setEditing(document);
    setIssued(document?.issued_on ?? "");
    setExpires(document?.expires_on ?? "");
    category.current?.focus();
  }

  async function save() {
    if (!type || busy) return;
    setError("");
    setNotice("");
    if (issued && expires && expires < issued) {
      setError(tr("La date d’expiration précède la date de délivrance.", "تاريخ الانتهاء يسبق تاريخ الإصدار."));
      return;
    }
    const file = fileInput.current?.files?.[0];
    if (!editing && (!file || !/\.pdf$/i.test(file.name) || file.size > 2_097_152 || file.name.length > 180)) {
      setError(tr("Choisissez un PDF de 2 Mio maximum avec un nom de 180 caractères maximum.", "اختر ملف PDF بحجم لا يتجاوز 2 ميبيبايت وباسم لا يتجاوز 180 حرفًا."));
      return;
    }
    setBusy(true);
    try {
      const details = { document_type: type, issued_on: issued || null, expires_on: expires || null };
      const saved = editing
        ? await api.updateProfileDocument(editing.sha256, details)
        : await api.uploadProfileDocument({ ...details, filename: file!.name, content_base64: await readAsBase64(file!) });
      setDocuments((items) => editing
        ? (items ?? []).map((item) => item.sha256 === saved.sha256 ? saved : item)
        : [saved, ...(items ?? [])]);
      setNotice(editing ? tr("Informations mises à jour.", "تم تحديث معلومات الوثيقة.") : tr("Pièce ajoutée au dossier.", "تمت إضافة الوثيقة إلى الملف."));
      reset();
    } catch (err) {
      setError(lang === "fr" && err instanceof Error ? err.message : tr("L’enregistrement a échoué.", "تعذر حفظ الوثيقة. تحقق من الملف أو أعد المحاولة."));
    } finally {
      setBusy(false);
    }
  }

  async function manage(document: CompanyDocument, remove: boolean) {
    if (busy || (remove && !window.confirm(tr(`Supprimer « ${document.filename} » du dossier ?`, `حذف «${document.filename}» من الملف؟`)))) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (remove) {
        await api.deleteProfileDocument(document.sha256);
        setDocuments((items) => (items ?? []).filter((item) => item.sha256 !== document.sha256));
        if (editing?.sha256 === document.sha256) reset();
        setNotice(tr("Pièce retirée.", "تم حذف الوثيقة."));
      } else {
        await api.downloadProfileDocument(document);
      }
    } catch {
      setError(remove ? tr("Suppression impossible.", "تعذر حذف الوثيقة.") : tr("Téléchargement impossible.", "تعذر تنزيل الوثيقة."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="company-evidence" aria-labelledby="company-evidence-heading" className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id="company-evidence-heading" className="font-display text-xl font-bold text-ink">{tr("Pièces justificatives", "الوثائق الداعمة")}</h3>
          <p className="mt-1 text-sm text-muted">{tr(
            "Déposez vos pièces réutilisables. Les exigences et la validité des pièces s’apprécient pour chaque consultation.",
            "أضف الوثائق التي يمكن إعادة استخدامها. تُراجع المتطلبات وصلاحية الوثائق حسب كل طلب عروض.",
          )}</p>
        </div>
        {documents && <span className="rounded-full bg-paper px-3 py-1.5 text-xs font-bold text-ink">
          {tr(`${covered}/3 pièces de base déposées et non signalées expirées`, `${covered} من 3 وثائق أساسية مودعة وغير مسجّلة كمنتهية`)}
        </span>}
      </div>

      {loadError ? (
        <div className="mt-4 rounded-lg bg-paper p-3 text-sm">
          {tr("Les pièces sont temporairement indisponibles.", "الوثائق غير متاحة مؤقتًا.")}
          <button className={action} onClick={() => { setLoadError(false); setRevision((value) => value + 1); }}>
            {tr("Réessayer", "إعادة المحاولة")}
          </button>
        </div>
      ) : !documents ? (
        <p role="status" className="mt-4 text-sm text-muted">{tr("Chargement des pièces…", "جارٍ تحميل الوثائق…")}</p>
      ) : (
        <>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {core.map((key) => {
              const available = documents.filter((document) => document.document_type === key);
              const ready = available.some((document) => !expired(document));
              return (
                <button key={key} type="button" disabled={busy} onClick={() => prepare(key)}
                  className="min-w-0 rounded-xl border border-line bg-paper/40 p-3 text-start hover:border-greenbrand focus-visible:outline focus-visible:outline-greenbrand disabled:opacity-50">
                  <span className="block text-sm font-bold text-ink">{categories[key][lang]}</span>
                  <span className={`mt-1 block text-xs ${ready ? "text-greenbrand" : "text-amber-800"}`}>
                    {ready ? tr("Déposée · ajouter une version", "مودعة · إضافة نسخة") : available.length
                      ? tr("Expirée selon la date saisie · renouveler", "منتهية حسب التاريخ المدخل · تجديد")
                      : tr("À déposer", "في انتظار الإيداع")}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-5 rounded-xl border border-line bg-paper/30 p-4">
            <h4 className="text-sm font-bold text-ink">{editing ? tr("Modifier la pièce", "تعديل الوثيقة") : tr("Ajouter une pièce", "إضافة وثيقة")}</h4>
            <p className="mt-1 break-words text-xs text-muted">
              {editing ? editing.filename : tr("PDF · 2 Mio maximum. Saisissez uniquement les dates figurant sur la pièce.", "PDF حتى 2 ميبيبايت. أدخل التواريخ الواردة في الوثيقة فقط.")}
            </p>
            <fieldset disabled={busy} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-xs font-bold text-ink">
                {tr("Catégorie", "فئة الوثيقة")}
                <select ref={category} required value={type} onChange={(event) => setType(event.target.value as CompanyDocumentType | "")} className={control}>
                  <option value="">{tr("Choisir une catégorie", "اختر فئة الوثيقة")}</option>
                  {(Object.keys(categories) as CompanyDocumentType[]).map((key) => <option key={key} value={key}>{categories[key][lang]}</option>)}
                </select>
              </label>
              {!editing && <label className="min-w-0 text-xs font-bold text-ink">
                {tr("Fichier PDF", "ملف PDF")}
                <input ref={fileInput} required type="file" accept=".pdf,application/pdf" className={control} />
              </label>}
              <label className="min-w-0 text-xs font-bold text-ink">
                {tr("Date de délivrance (facultative)", "تاريخ الإصدار (اختياري)")}
                <input type="date" value={issued} onChange={(event) => setIssued(event.target.value)} className={control} />
              </label>
              <label className="min-w-0 text-xs font-bold text-ink">
                {tr("Date d’expiration (facultative)", "تاريخ الانتهاء (اختياري)")}
                <input type="date" min={issued || undefined} value={expires} onChange={(event) => setExpires(event.target.value)} className={control} />
              </label>
            </fieldset>
            <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={busy} type="submit" className="min-h-11 rounded-lg bg-greenbrand px-4 text-sm font-bold text-white hover:bg-[#18553f] disabled:opacity-50">
                {editing ? tr("Enregistrer la pièce", "حفظ التعديلات") : tr("Déposer le PDF", "إيداع ملف PDF")}
              </button>
              {editing && <button disabled={busy} type="button" className={action} onClick={reset}>{tr("Annuler", "إلغاء")}</button>}
            </div>
          </form>

          <div aria-live="polite" className="mt-3 space-y-1 text-sm">
            {notice && <p className="text-greenbrand">{notice}</p>}
            {error && <p role="alert" className="text-red-800">{error}</p>}
          </div>
          <div className="mt-4">
            <h4 className="text-sm font-bold text-ink">{tr("Pièces déposées", "الوثائق المودعة")} <span className="ms-1 font-normal text-muted">({documents.length})</span></h4>
            <p className="mt-1 text-xs text-muted">{documents.length
              ? tr("Pièces et dates déclarées par l’entreprise. Contrôle de validité à effectuer pour la consultation visée.", "الوثائق والتواريخ مصرّح بها من طرف الشركة. تُراجع الصلاحية عند دراسة طلب العروض المعني.")
              : tr("Aucun PDF déposé pour le moment.", "لم يُودع أي ملف PDF حتى الآن.")}</p>
            <ul className="mt-2 divide-y divide-line">
              {documents.map((document) => (
                <li key={document.sha256} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
                  <div className="min-w-0 flex-1 basis-56 space-y-0.5">
                    <p className="text-sm font-bold text-ink">{categories[document.document_type][lang]}</p>
                    <p className="break-all text-xs text-muted" dir="auto">{document.filename}</p>
                    {document.issued_on && <p className="text-xs text-muted">{tr("Délivrée le", "صدرت في")} {dateLabel(document.issued_on)}</p>}
                    <p className={`text-xs ${expired(document) ? "font-bold text-amber-800" : "text-muted"}`}>
                      {document.expires_on ? `${expired(document) ? tr("Expirée depuis le", "انتهت في") : tr("Expiration déclarée le", "تاريخ الانتهاء المصرّح به")} ${dateLabel(document.expires_on)}`
                        : tr("Date d’expiration non renseignée", "تاريخ الانتهاء غير مدخل")}
                    </p>
                  </div>
                  <div className="flex flex-wrap">
                    <button type="button" disabled={busy} className={action + " text-greenbrand"} onClick={() => void manage(document, false)}>{tr("Télécharger", "تنزيل")}</button>
                    <button type="button" disabled={busy} className={action + " text-ink"} onClick={() => prepare(document.document_type, document)}>{tr("Modifier", "تعديل")}</button>
                    <button type="button" disabled={busy} className={action + " text-red-800"} onClick={() => void manage(document, true)}>{tr("Retirer", "حذف")}</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
