"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { preparation, preparationDownload } from "@/lib/preparation";
import { opportunityHref, sourceHref } from "@/lib/tender-presentation";
import { api } from "@/lib/api";
import type { Lang, Opportunity } from "@/lib/types";

type Locator = { filename?: string; article?: string; pages?: string; initial_stage?: string };
type VaultDoc = { id: string; version_id: string; title: string; filename: string; status: string; document_type: string; expiry_date?: string; scan_status: string };
type Vault = { types: { code: string; label_fr: string; label_ar: string }[]; documents: VaultDoc[] };
type Item = { id: string; title: string; requirement: string; source: Locator; stage: string; assignee?: string; due_date?: string; comments?: string; document_version_id?: string; confirmation?: string; document_status: string };
type Line = { id: string; number: string; designation: string; quantity: string | null; unit: string | null; unit_price: string | null; unit_cost: string | null; vat: string | null; technical_version_id?: string; technical_reviewed?: boolean };
type Draft = { id: string; version: number; text_content: string; missing: string[]; approved_at?: string; official_filename?: string; provenance: Record<string, unknown> };
type Supplier = { id: string; name: string; contact_id?: string; email?: string; phone?: string; opted_out_at?: string };
type Room = {
  room: { id: string; reference: string; lot: number; title: string; readiness: string; scope_reviewed: boolean; opening_date?: string; opening_source?: Locator };
  items: Item[]; lines: Line[]; drafts: Draft[]; rfqs: { id: string; state: string; response_due: string }[];
  assumptions: Record<string, string | null>; estimate: string | null;
  pricing: { ht: string; vat: string; ttc: string; profit: string | null; margin: string | null; complete: boolean };
  audit: { code: string; severity: string; message: string; source?: Locator }[];
};
type Rfq = {
  rfq: { id: string; state: string; response_due: string };
  lines: { price_line_id: string; snapshot: Line }[];
  recipients: { contact_id: string; state: string; name: string; email_link?: string; whatsapp_link?: string }[];
  quotes: { id: string; price_line_id: string; contact_id: string; unit_cost: string; currency: string; lowest: boolean; expired: boolean;
    conformity: string; confirmed_at?: string; expires_on?: string; lead_days?: number; warranty?: string; brand?: string }[];
  text: string;
};
type Preference = { enabled: boolean; language: Lang; quiet_start?: string; quiet_end?: string; email_enabled?: boolean; whatsapp_enabled?: boolean };
type Notification = { id: string; kind: string; seen_at?: string; payload: { events: { ref: string; due: string; remaining: number }[] } };
type Command = (work: () => Promise<unknown>) => void;
type T = (fr: string, ar: string) => string;

const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";
const actionClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-greenbrand px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const linkClass = "inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-bold text-greenbrand";
const panel = "space-y-3 rounded-xl border border-line bg-white p-4 sm:p-5";
const grid = "grid min-w-0 gap-3 sm:grid-cols-2";
const dash = "—";
const flat = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (form: FormData, key: string) => flat(form, key) || null;
const money = (value: string | null, ar: boolean) => {
  if (value == null) return dash;
  const [integer, cents] = value.split(".");
  const group = new Intl.NumberFormat(ar ? "ar-MA" : "fr-MA").format(BigInt(integer));
  return `${group}${cents && /[1-9]/.test(cents) ? "," + cents : ""} MAD`;
};

function Field({ label, name, type = "text", value, required = false, long = false }: {
  label: string; name: string; type?: string; value?: string | null; required?: boolean; long?: boolean;
}) {
  return <label className="block min-w-0 space-y-1 text-xs font-bold text-ink">{label}
    {long ? <textarea className={fieldClass} rows={3} name={name} defaultValue={value ?? ""} required={required}/>
      : <input className={fieldClass} name={name} defaultValue={value ?? ""} required={required} type={type}
          inputMode={type === "number" ? "decimal" : undefined} step={type === "number" ? "any" : undefined}
          dir={["email","tel","date","time","number"].includes(type) ? "ltr" : "auto"}/>}
  </label>;
}

function Form({ children, submit, onSubmit, submitText }: {
  children: ReactNode; onSubmit(form: FormData): void; submit?: boolean; submitText: string;
}) {
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  }
  return <form onSubmit={handle} className="space-y-3">
    <fieldset className={grid} disabled={submit}>{children}</fieldset>
    <button className={actionClass} type="submit" disabled={submit}>{submitText}</button>
  </form>;
}

function Cite({ reference, source }: { reference: string; source?: Locator }) {
  if (!source?.filename) return null;
  return <a className={linkClass} href={sourceHref(reference, source.filename, source.pages)}>
    <bdi dir="ltr">{[source.filename, source.article, source.pages && "p. " + source.pages].filter(Boolean).join(" · ")}</bdi>
  </a>;
}

function encode(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(file);
  });
}

function VaultView({ data, t, run, busy }: { data: Vault; t: T; run: Command; busy: boolean }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [cards, setCards] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [replacement, setReplacement] = useState<VaultDoc | null>(null);
  const [history, setHistory] = useState<{ id: string; version: number; filename: string; scan_status: string }[]>([]);
  const statuses: Record<string, string> = {
    valid: t("✓ Valide", "✓ صالحة"), expiring: t("! Expire bientôt", "! تنتهي قريبًا"), expired: t("× Expiré", "× منتهية"),
    unknown: t("? Validité inconnue", "? الصلاحية غير محددة"), quarantined: t("! En quarantaine", "! في الحجر"),
  };
  return <>
    <section className={panel}>
      <h2 className="font-bold">{replacement ? t("Nouvelle version", "إصدار جديد") : t("Ajouter une pièce", "إضافة وثيقة")}</h2>
      <p className="text-sm text-muted">{t("PDF, DOCX, XLSX, PNG ou JPEG · 6 Mio maximum. Les pièces à contrôler restent en quarantaine.",
        "ملف PDF أو DOCX أو XLSX أو PNG أو JPEG حتى 6 ميبيبايت. تبقى الوثائق في الحجر إلى حين الفحص.")}</p>
      <p className="text-xs text-muted">{t("Le catalogue des types reste à valider par un expert. Les exigences figurent dans chaque DCE.",
        "تصنيف أنواع الوثائق يحتاج اعتماد خبير. توجد المتطلبات في ملف كل مناقصة.")}</p>
      <Form submit={busy} submitText={t("Déposer la pièce", "إيداع الوثيقة")} onSubmit={form => run(async () => {
        if (!file || file.size > 6 * 1024 * 1024) throw new Error(t("Choisissez un fichier de 6 Mio maximum.", "اختر ملفًا لا يتجاوز 6 ميبيبايت."));
        await preparation("/vault", "POST", {
          document_type: flat(form,"document_type"), title: flat(form,"title"), issuer: flat(form,"issuer"),
          issue_date: flat(form,"issue_date"), expiry_date: optional(form,"expiry_date"), notes: optional(form,"notes"),
          expiry_not_applicable: form.has("no_expiry"), document_id: replacement?.id ?? null,
          filename:file.name, content_base64:await encode(file),
        });
        setFile(null); setReplacement(null);
      })}>
        <label className="block space-y-1 text-xs font-bold">{t("Type", "النوع")}<select key={replacement?.id ?? "new"} name="document_type" className={fieldClass} defaultValue={replacement?.document_type}>
          {data.types.map(item=><option key={item.code} value={item.code}>{t(item.label_fr,item.label_ar)}</option>)}
        </select></label>
        <Field key={replacement?.id ?? "new"} label={t("Intitulé", "العنوان")} name="title" value={replacement?.title} required/>
        <Field label={t("Émetteur", "الجهة المصدرة")} name="issuer" required/>
        <Field label={t("Date d’émission", "تاريخ الإصدار")} name="issue_date" type="date" required/>
        <Field label={t("Date d’expiration", "تاريخ الانتهاء")} name="expiry_date" type="date"/>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input name="no_expiry" type="checkbox"/>{t("Le document indique une validité sans échéance","تؤكد الوثيقة أن صلاحيتها بلا أجل")}</label>
        <Field label={t("Notes", "ملاحظات")} name="notes" long/>
        <div className="space-y-2 rounded-lg border border-dashed border-line p-3" onDragOver={event=>event.preventDefault()}
          onDrop={event=>{event.preventDefault(); setFile(event.dataTransfer.files[0] ?? null);}}>
          <label className="block space-y-1 text-xs font-bold">{t("Déposez ou choisissez un fichier","أفلت الملف أو اختره")}
            <input className={fieldClass} type="file" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg" onChange={event=>setFile(event.target.files?.[0] ?? null)}/></label>
          <label className="block space-y-1 text-xs font-bold">{t("Photo depuis le téléphone","التقاط صورة بالهاتف")}
            <input className={fieldClass} type="file" accept="image/png,image/jpeg" capture="environment" onChange={event=>setFile(event.target.files?.[0] ?? null)}/></label>
          <p aria-live="polite" className="break-all text-sm">{file?.name}</p>
        </div>
      </Form>
      {replacement && <button className={linkClass} onClick={()=>setReplacement(null)}>{t("Annuler la nouvelle version","إلغاء الإصدار الجديد")}</button>}
    </section>
    <section className={panel}>
      <div className={grid}>
        <input value={search} onChange={event=>setSearch(event.target.value)} className={fieldClass} aria-label={t("Rechercher","بحث")} placeholder={t("Rechercher une pièce","ابحث عن وثيقة")}/>
        <select value={status} onChange={event=>setStatus(event.target.value)} className={fieldClass} aria-label={t("État","الحالة")}>
          <option value="">{t("Tous les états","جميع الحالات")}</option>{Object.entries(statuses).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select>
        <select value={type} onChange={event=>setType(event.target.value)} className={fieldClass} aria-label={t("Type de pièce","نوع الوثيقة")}>
          <option value="">{t("Tous les types","جميع الأنواع")}</option>{data.types.map(item=><option value={item.code} key={item.code}>{t(item.label_fr,item.label_ar)}</option>)}</select>
        <button className={linkClass} onClick={()=>setCards(value=>!value)}>{cards?t("Vue liste","عرض قائمة"):t("Vue grille","عرض شبكة")}</button>
      </div>
      {!data.documents.length && <p className="text-sm text-muted">{t("Déposez votre première pièce pour commencer votre coffre.","أودع وثيقتك الأولى لبدء استخدام الخزنة.")}</p>}
      <ul className={cards ? grid : "space-y-3"}>{data.documents.filter(doc=>(!status||doc.status===status)&&(!type||doc.document_type===type)
        &&`${doc.title} ${doc.filename}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(doc=>
        <li key={doc.id} className="min-w-0 space-y-2 rounded-lg border border-line p-3">
          <p className="break-words font-bold" dir="auto">{doc.title}</p>
          <p className="text-sm">{statuses[doc.status] ?? doc.status} {doc.expiry_date && <bdi dir="ltr"> · {doc.expiry_date}</bdi>}</p>
          <div className="flex flex-wrap gap-2">
            <button className={linkClass} onClick={()=>run(async()=>setHistory(await preparation(`/vault/${doc.id}/versions`)))}>{t("Versions","الإصدارات")}</button>
            <button className={linkClass} onClick={()=>{setReplacement(doc); window.scrollTo({top:0,behavior:"smooth"});}}>{t("Remplacer","استبدال")}</button>
            {doc.scan_status==="clean"&&<button className={linkClass} onClick={()=>run(()=>preparationDownload(`/vault/versions/${doc.version_id}/download`,doc.filename))}>{t("Télécharger","تنزيل")}</button>}
            <button className={linkClass} onClick={()=>{if(window.confirm(t("Supprimer cette pièce et ses versions ?","حذف هذه الوثيقة وإصداراتها؟")))run(()=>preparation(`/vault/${doc.id}`,"DELETE"));}}>{t("Supprimer","حذف")}</button>
          </div>
        </li>)}</ul>
      {history.length>0&&<ul className="space-y-2" aria-label={t("Versions de la pièce","إصدارات الوثيقة")}>{history.map(version=><li key={version.id}>
        <bdi dir="auto">v{version.version} · {version.filename}</bdi>{" "}
        {version.scan_status==="clean"?<button className={linkClass} onClick={()=>run(()=>preparationDownload(`/vault/versions/${version.id}/download`,version.filename))}>{t("Télécharger","تنزيل")}</button>:statuses.quarantined}
      </li>)}</ul>}
    </section>
  </>;
}

function SuppliersView({ suppliers, t, run, busy }: { suppliers: Supplier[]; t:T; run:Command; busy:boolean }) {
  return <>
    <section className={panel}><h2 className="font-bold">{t("Ajouter un fournisseur","إضافة مورّد")}</h2>
      <Form submit={busy} submitText={t("Enregistrer","حفظ")} onSubmit={form=>run(()=>preparation("/suppliers","POST",{
        name:flat(form,"name"), city:optional(form,"city"), email:optional(form,"email"), phone:optional(form,"phone"),
        purpose_note:optional(form,"purpose"), terms:optional(form,"terms"), whatsapp_opt_in:form.has("whatsapp"),
        categories:flat(form,"categories").split(",").map(value=>value.trim()).filter(Boolean),
        notes:optional(form,"notes"),rating:optional(form,"rating")===null?null:Number(flat(form,"rating")),
      }))}>
        <Field label={t("Raison sociale","الاسم التجاري")} name="name" required/><Field label={t("Ville","المدينة")} name="city"/>
        <Field label={t("Adresse électronique","البريد الإلكتروني")} name="email" type="email"/><Field label={t("Téléphone +212…","الهاتف +212…")} name="phone" type="tel"/>
        <Field label={t("Motif de conservation du contact","سبب الاحتفاظ ببيانات الاتصال")} name="purpose"/>
        <Field label={t("Conditions de paiement et livraison","شروط الدفع والتسليم")} name="terms" long/>
        <Field label={t("Catégories, séparées par des virgules","الفئات مفصولة بفواصل")} name="categories"/>
        <Field label={t("Évaluation interne (1 à 5)","التقييم الداخلي (من 1 إلى 5)")} name="rating" type="number"/>
        <Field label={t("Notes internes","ملاحظات داخلية")} name="notes" long/>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="whatsapp"/>{t("Consentement WhatsApp obtenu","تم الحصول على موافقة واتساب")}</label>
      </Form>
    </section>
    <section className={panel}><h2 className="font-bold">{t("Importer un CSV","استيراد ملف CSV")}</h2>
      <Form submit={busy} submitText={t("Importer","استيراد")} onSubmit={form=>run(async()=>{
        const file=form.get("csv");
        if(!(file instanceof File) || !file.size || file.size>80000) throw new Error(t("Choisissez un CSV de 80 Ko maximum.","اختر ملف CSV بحجم لا يتجاوز 80 كيلوبايت."));
        await preparation("/suppliers/import","POST",{csv:await file.text()});
      })}><label className="block space-y-1 text-xs font-bold">{t("Colonnes","الأعمدة")} <bdi dir="ltr">name, city, email, phone, purpose_note</bdi><input name="csv" type="file" accept=".csv" required className={fieldClass}/></label></Form>
    </section>
    <section className={panel}><h2 className="font-bold">{t("Annuaire","دليل المورّدين")}</h2>
      {suppliers.length===0&&<p className="text-sm text-muted">{t("Aucun fournisseur enregistré.","لا يوجد مورّد مسجّل.")}</p>}
      <ul className="divide-y divide-line">{suppliers.map(supplier=><li key={supplier.id} className="space-y-2 py-3">
        <strong dir="auto">{supplier.name}</strong><p className="break-all text-sm"><bdi dir="ltr">{supplier.email || supplier.phone || dash}</bdi></p>
        <div className="flex flex-wrap gap-2">
          {supplier.contact_id&&!supplier.opted_out_at&&<button className={linkClass} onClick={()=>run(()=>preparation(`/suppliers/${supplier.id}/opt-out`,"POST"))}>{t("Désinscrire","إيقاف التواصل")}</button>}
          {supplier.opted_out_at&&<span className="text-sm">{t("Contact désinscrit","تم إيقاف التواصل")}</span>}
          <button className={linkClass} onClick={()=>{if(window.confirm(t("Supprimer ce fournisseur et ses contacts ?","حذف المورّد وبياناته؟")))run(()=>preparation(`/suppliers/${supplier.id}`,"DELETE"));}}>{t("Supprimer","حذف")}</button>
        </div>
      </li>)}</ul>
    </section>
  </>;
}

function Checklist({ data, vault, t, run, busy }: { data:Room; vault:Vault; t:T; run:Command; busy:boolean }) {
  const uri=`/rooms/${data.room.id}`;
  const blockers=new Set(data.audit.filter(issue=>issue.severity==="blocker").map(issue=>issue.code));
  const ready=(item:Item)=>item.confirmation==="reviewed"&&["valid","expiring"].includes(item.document_status);
  const reviewed=data.items.filter(ready).length;
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{t("Checklist citée","قائمة الوثائق ومصادرها")}</h2><span className="text-sm">{reviewed}/{data.items.length} {t("pièces reliées et revues","وثائق مرتبطة ومراجعة")}</span></div>
    <progress value={reviewed} max={Math.max(1,data.items.length)} className="w-full accent-greenbrand" aria-label={t("Pièces reliées et revues","الوثائق المرتبطة والمراجعة")}/>
    {data.items.length===0&&<p className="text-sm">{t("Aucune exigence exploitable. Consultez le dossier officiel.","لا توجد متطلبات قابلة للاستخراج. راجع الملف الرسمي.")}</p>}
    {data.items.map(item=><details key={item.id} className="rounded-lg border border-line p-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
        <span aria-hidden="true">{ready(item)?"✓":item.document_status==="expired"?"×":"?"}</span>
        <span dir="auto">{item.title}</span>
        {item.document_status==="expired"&&<span className="text-xs text-red-800">{t("Expiré","منتهية")}</span>}
      </summary>
      <p dir="auto" className="my-2 whitespace-pre-line text-sm">{item.requirement}</p><Cite reference={data.room.reference} source={item.source}/>
      <Form submit={busy} submitText={t("Enregistrer le suivi","حفظ المتابعة")} onSubmit={form=>run(()=>preparation(`${uri}/items/${item.id}`,"PATCH",{
        assignee:optional(form,"assignee"),due_date:optional(form,"due"),comments:optional(form,"comments"),
        document_version_id:optional(form,"doc"),stage:flat(form,"stage")||item.stage,confirmation:optional(form,"confirmation"),
      }))}>
        <label className="space-y-1 text-xs font-bold">{t("Étape","المرحلة")}<select name="stage" className={fieldClass} defaultValue={item.stage} disabled={item.source.initial_stage!=="unclassified"}>
          <option value="unclassified">{t("À établir","تحتاج تحديدًا")}</option><option value="submission">{t("Au dépôt","عند الإيداع")}</option>
          <option value="after_selection">{t("Après sélection","بعد الاختيار")}</option>
        </select></label>
        <label className="space-y-1 text-xs font-bold">{t("Version du coffre","إصدار من الخزنة")}<select name="doc" className={fieldClass} defaultValue={item.document_version_id??""}>
          <option value="">{t("Manquant","ناقص")}</option>{vault.documents.map(doc=><option key={doc.id} value={doc.version_id}>{doc.title} · {doc.status}</option>)}
        </select></label>
        <label className="space-y-1 text-xs font-bold">{t("Revue de l’entreprise","مراجعة الشركة")}<select name="confirmation" className={fieldClass} defaultValue={item.confirmation??""}>
          <option value="">{t("À contrôler","للمراجعة")}</option><option value="to_sign">{t("À signer","للتوقيع")}</option><option value="reviewed">{t("Pièce vérifiée par l’entreprise","وثيقة راجعتها الشركة")}</option>
        </select></label>
        <Field label={t("Responsable","المسؤول")} name="assignee" value={item.assignee}/><Field label={t("Échéance interne","الأجل الداخلي")} name="due" type="date" value={item.due_date}/>
        <Field label={t("Commentaire","تعليق")} name="comments" value={item.comments} long/>
      </Form>
    </details>)}
    <button className={linkClass} disabled={!data.items.length||busy||!blockers.has("scope")} onClick={()=>{if(window.confirm(t("Confirmez-vous avoir comparé cette checklist au DCE ?","هل تؤكد مقارنة هذه القائمة بالملف الرسمي؟")))run(()=>preparation(`${uri}/review-scope`,"POST"));}}>
      {data.room.scope_reviewed?t("Périmètre revu","تمت مراجعة النطاق"):t("Confirmer la comparaison avec le DCE","تأكيد المقارنة بالملف الرسمي")}
    </button>
  </section>;
}

function Drafts({ data,t,run,busy }: {data:Room;t:T;run:Command;busy:boolean}) {
  const uri=`/rooms/${data.room.id}/drafts`;
  const formUri=`/rooms/${data.room.id}/official-forms`;
  const [changes,setChanges]=useState<unknown>(null);
  const [models,setModels]=useState<{filename:string;supported:boolean}[]>([]);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    let active=true;
    void preparation<typeof models>(formUri).then(list=>{if(active){setModels(list);setLoaded(true);}})
      .catch(()=>{if(active)setLoaded(false);});
    return()=>{active=false;};
  },[formUri]);
  return <section className={panel}><h2 className="font-bold">{t("Brouillons à vérifier et signer","مسودات للمراجعة والتوقيع")}</h2>
    {models.length>0&&<div className="space-y-3 rounded-lg border border-line bg-paper p-3">
      <h3 className="font-bold">{t("Modèles officiels du DCE","النماذج الرسمية لملف المناقصة")}</h3>
      <ul className="flex flex-wrap gap-2">{models.map(model=><li key={model.filename}><Cite reference={data.room.reference} source={model}/></li>)}</ul>
      {data.items.length>0&&models.some(model=>model.supported)&&<Form submit={busy} submitText={t("Préremplir le modèle officiel","تعبئة النموذج الرسمي مبدئيًا")} onSubmit={form=>run(()=>preparation(formUri,"POST",{
        item_id:flat(form,"item"),filename:flat(form,"filename"),individual_company:form.has("individual"),
      }))}>
        <label className="space-y-1 text-xs font-bold">{t("Modèle à préremplir","النموذج المراد تعبئته")}<select name="filename" className={fieldClass}>
          {models.filter(model=>model.supported).map(model=><option key={model.filename} value={model.filename}>{model.filename}</option>)}
        </select></label>
        <label className="space-y-1 text-xs font-bold">{t("Pièce de la checklist associée","الوثيقة المرتبطة من القائمة")}<select name="item" className={fieldClass}>
          {data.items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="individual" required/>
          {t("La société soumissionne seule, en tant que personne morale.","تترشح الشركة منفردة بصفتها شخصًا اعتباريًا.")}</label>
      </Form>}
    </div>}
    {data.items.length>0&&<Form submit={busy} submitText={t("Générer le brouillon","إنشاء المسودة")} onSubmit={form=>run(()=>preparation(uri,"POST",{
      item_id:flat(form,"item"),kind:flat(form,"kind"),team:optional(form,"team"),equipment:optional(form,"equipment"),
    }))}>
      <label className="space-y-1 text-xs font-bold">{t("Exigence","المتطلب")}<select name="item" className={fieldClass}>{data.items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label className="space-y-1 text-xs font-bold">{t("Type de brouillon","نوع المسودة")}<select name="kind" className={fieldClass}>
        <option value="technical_memo">{t("Note sur les moyens","مذكرة الوسائل")}</option>{loaded&&!models.length&&<option value="company_identification">{t("Fiche d’identité d’entreprise","بطاقة تعريف الشركة")}</option>}
      </select></label>
      <Field name="team" label={t("Moyens humains mobilisables","الوسائل البشرية المتاحة")} long/>
      <Field name="equipment" label={t("Moyens techniques mobilisables","الوسائل التقنية المتاحة")} long/>
    </Form>}
    {data.drafts.map(draft=><details key={draft.id} className="rounded-lg border border-line p-3">
      <summary className="min-h-11 cursor-pointer font-semibold">{t("Version","الإصدار")} <bdi dir="ltr">{draft.version}</bdi> · {draft.approved_at?t("Vérifiée, non signée","مراجَعة وغير موقّعة"):t("Brouillon","مسودة")}{draft.official_filename&&<bdi className="ms-2 break-all" dir="ltr">{draft.official_filename}</bdi>}</summary>
      <p className="whitespace-pre-line break-words text-sm" dir="auto">{draft.text_content}</p>
      {draft.missing.length>0&&<ul className="list-inside list-disc text-sm text-muted">{draft.missing.map(value=><li key={value} dir="auto">{value}</li>)}</ul>}
      <details><summary className="min-h-11 cursor-pointer text-sm">{t("Provenance","مصادر البيانات")}</summary><pre className="whitespace-pre-wrap break-all text-xs" dir="auto">{JSON.stringify(draft.provenance,null,2)}</pre></details>
      <div className="flex flex-wrap gap-2">
        {(draft.official_filename?["docx"]:["docx","pdf"]).map(format=><button className={linkClass} key={format} onClick={()=>run(()=>preparationDownload(`${uri}/${draft.id}/download?format=${format}`,draft.official_filename?`brouillon-${draft.official_filename}`:`brouillon.${format}`))}>{format.toUpperCase()}</button>)}
        <button className={linkClass} onClick={()=>run(async()=>setChanges(await preparation(`${uri}/${draft.id}/diff`)))}>{t("Comparer les versions","مقارنة الإصدارات")}</button>
        {!draft.approved_at&&<button className={linkClass} disabled={busy||!!draft.missing.length} onClick={()=>{if(window.confirm(t("Approuver cette version non signée ?","الموافقة على هذه النسخة غير الموقعة؟")))run(()=>preparation(`${uri}/${draft.id}/approve`,"POST"));}}>{t("Approuver après revue","اعتماد بعد المراجعة")}</button>}
      </div>
    </details>)}
    {changes!==null&&<pre className="whitespace-pre-wrap break-all text-xs" dir="auto">{JSON.stringify(changes,null,2)}</pre>}
  </section>;
}

function SpreadsheetSuggestions({ path,importPath,vault,t,run,busy }: {path:string;importPath?:string;vault:Vault;t:T;run:Command;busy:boolean}) {
  const [preview,setPreview]=useState<{rows:Record<string,string>[];source:{filename:string;version_id:string}}|null>(null);
  const spreadsheets=vault.documents.filter(doc=>doc.scan_status==="clean"&&
    (doc.filename.toLowerCase().endsWith(".xlsx")||(!importPath&&doc.filename.toLowerCase().endsWith(".pdf"))));
  if(!spreadsheets.length) return null;
  return <details className="rounded-lg border border-line p-3">
    <summary className="min-h-11 cursor-pointer font-semibold">{importPath?t("Lire les valeurs d’un classeur","قراءة القيم من ملف Excel"):t("Lire un devis Excel ou PDF","قراءة عرض سعر بصيغة Excel أو PDF")}</summary>
    <Form submit={busy} submitText={t("Afficher les suggestions","عرض القيم المقترحة")} onSubmit={form=>run(async()=>{
      setPreview(await preparation(path,"POST",{version_id:flat(form,"source")}));
    })}>
      <label className="block space-y-1 text-xs font-bold">{t("Fichier contrôlé dans le coffre","ملف مفحوص في الخزنة")}<select name="source" className={fieldClass} required>
        {spreadsheets.map(doc=><option key={doc.id} value={doc.version_id}>{doc.title}</option>)}
      </select></label>
    </Form>
    {preview && <div className="space-y-2 pt-3">
      <p className="text-sm">{t("Vérifiez les valeurs puis reportez-les dans le formulaire.","تحقق من القيم ثم انقلها إلى الاستمارة.")} <bdi dir="ltr">{preview.source.filename}</bdi></p>
      {!preview.rows.length&&<p className="text-sm">{t("Aucune ligne lisible. Saisissez les valeurs depuis la pièce.","لم تُقرأ أي بنود. أدخل القيم من الوثيقة.")}</p>}
      <form onSubmit={event=>{
        event.preventDefault();
        if(!importPath) return;
        const form=new FormData(event.currentTarget);
        run(()=>preparation(importPath,"POST",{version_id:preview.source.version_id,articles:form.getAll("articles")}));
      }}>
        <ul className="max-h-64 divide-y divide-line overflow-auto">{preview.rows.map((item,index)=><li className="break-words py-2 text-sm" key={index} dir="auto">
          <label className="flex min-h-11 items-center gap-2">
            {importPath&&/^[0-9A-Za-z_-]{1,20}$/.test(item.Article)&&<input type="checkbox" name="articles" value={item.Article}/>}
            {Object.entries(item).map(([key,value])=>`${key} · ${value || dash}`).join(" | ")}
          </label>
        </li>)}</ul>
        {importPath&&<button type="submit" className={actionClass} disabled={busy}>{t("Importer les lignes vérifiées","استيراد البنود بعد التحقق")}</button>}
      </form>
    </div>}
  </details>;
}

function Pricing({ data,vault,t,run,busy }: {data:Room;vault:Vault;t:T;run:Command;busy:boolean}) {
  const uri=`/rooms/${data.room.id}/pricing`;
  const [number,setNumber]=useState("");
  const line=data.lines.find(row=>row.number===number);
  return <>
    <section className={panel}><h2 className="font-bold">{t("Chiffrage du lot","تسعير الحصة")}</h2>
      <dl className={grid}>{([["Estimation publiée","التقدير المنشور",data.estimate],["Prix HT","السعر دون الضريبة",data.pricing.ht],
        ["TVA","الضريبة",data.pricing.vat],["Prix TTC","السعر شامل الضريبة",data.pricing.ttc],["Bénéfice brut","الربح الإجمالي",data.pricing.profit]] as const).map(([fr,ar,value])=>
        <div key={fr} className="rounded-lg bg-paper p-3"><dt className="text-xs">{t(fr,ar)}</dt><dd className="font-bold"><bdi dir="ltr">{money(value,t("fr","ar")==="ar")}</bdi></dd></div>
      )}<div className="rounded-lg bg-paper p-3"><dt className="text-xs">{t("Marge sur prix de vente","الهامش على سعر البيع")}</dt><dd><bdi dir="ltr">{data.pricing.margin==null?dash:`${data.pricing.margin} %`}</bdi></dd></div></dl>
      {!data.pricing.complete&&<p className="text-sm" role="status">{t("Totaux provisoires. Certaines quantités, prix ou taux manquent.","المجاميع مؤقتة. بعض الكميات والأسعار أو النسب ناقصة.")}</p>}
      <div className="flex flex-wrap gap-2">
        {data.lines.map(row=><button className={linkClass} key={row.id} onClick={()=>setNumber(row.number)} aria-pressed={number===row.number}>
          <bdi dir="ltr">{row.number}</bdi><span className="ms-2" dir="auto">{row.designation}</span>
        </button>)}
        <button className={linkClass} onClick={()=>setNumber("")}>{t("Nouvelle ligne","سطر جديد")}</button>
      </div>
      <Form key={line?.id??"new"} submit={busy} submitText={t("Enregistrer la ligne","حفظ السطر")} onSubmit={form=>run(()=>preparation(`${uri}/lines`,"PUT",{
        number:flat(form,"number"),designation:flat(form,"description"),quantity:optional(form,"quantity"),unit:optional(form,"unit"),
        unit_cost:optional(form,"cost"),unit_price:optional(form,"price"),vat:optional(form,"vat"),
        technical_version_id:optional(form,"technical"),technical_reviewed:form.has("technical_reviewed"),
      }))}>
        <Field label={t("N° article","رقم البند")} name="number" value={line?.number} required/>
        <Field label={t("Désignation","الوصف")} name="description" value={line?.designation} required/>
        <Field label={t("Quantité · à établir si inconnue","الكمية · تحتاج تحديدًا إن كانت مجهولة")} name="quantity" type="number" value={line?.quantity}/>
        <Field label={t("Unité","الوحدة")} name="unit" value={line?.unit}/>
        <Field label={t("Coût unitaire MAD","تكلفة الوحدة بالدرهم")} name="cost" type="number" value={line?.unit_cost}/>
        <Field label={t("Prix unitaire HT MAD","سعر الوحدة دون الضريبة بالدرهم")} name="price" type="number" value={line?.unit_price}/>
        <Field label={t("TVA applicable (%) · à confirmer","الضريبة المطبقة (%) · للتأكيد")} name="vat" type="number" value={line?.vat}/>
        <label className="space-y-1 text-xs font-bold">{t("Fiche technique de l’article","البطاقة التقنية للبند")}<select name="technical" className={fieldClass} defaultValue={line?.technical_version_id??""}>
          <option value="">{dash}</option>{vault.documents.filter(doc=>doc.document_type==="technical").map(doc=><option key={doc.id} value={doc.version_id}>{doc.title}</option>)}
        </select></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input name="technical_reviewed" type="checkbox" defaultChecked={line?.technical_reviewed}/>
          {t("Fiche comparée aux prescriptions","تمت مقارنة البطاقة بالمواصفات")}</label>
      </Form>
      <button className={linkClass} disabled={!data.pricing.complete||busy} onClick={()=>run(()=>preparationDownload(`${uri}/export`,"chiffrage.zip",true))}>{t("Exporter le chiffrage Excel et PDF","تصدير التسعير بصيغتي Excel وPDF")}</button>
      <SpreadsheetSuggestions path={`${uri}/preview-xlsx`} importPath={`${uri}/import-xlsx`} vault={vault} t={t} run={run} busy={busy}/>
    </section>
    <section className={panel}><h2 className="font-bold">{t("Hypothèses de coût et de marge","افتراضات التكلفة والهامش")}</h2>
      <Form submit={busy} submitText={t("Enregistrer les hypothèses","حفظ الافتراضات")} onSubmit={form=>run(()=>preparation(`${uri}/assumptions`,"PUT",{
        transport:optional(form,"transport"),warranty:optional(form,"warranty"),finance:optional(form,"finance"),contingency:optional(form,"contingency"),
        minimum_margin:optional(form,"minimum_margin"),
      }))}>
        {([["transport","Transport (MAD)","النقل (درهم)"],["warranty","Garantie (MAD)","الضمان (درهم)"],
          ["finance","Financement (MAD)","التمويل (درهم)"],["contingency","Imprévus (MAD)","الطوارئ (درهم)"],
          ["minimum_margin","Marge minimale (%)","الحد الأدنى للهامش (%)"]] as const).map(([name,fr,ar])=>
          <Field key={name} name={name} label={t(fr,ar)} type="number" value={data.assumptions[name]}/>)}
      </Form>
    </section>
  </>;
}

function Rfqs({ data,suppliers,vault,t,lang,run,busy,mail }: {data:Room;suppliers:Supplier[];vault:Vault;t:T;lang:Lang;run:Command;busy:boolean;mail:boolean}) {
  const [selected,setSelected]=useState<Rfq | null>(null);
  const [contact,setContact]=useState("");
  const uri=selected?`/rfqs/${selected.rfq.id}`:"";
  const delivery:Record<string,string>={
    prepared:t("Préparé","مُحضَّر"),dispatching:t("Envoi en cours","جارٍ الإرسال"),sent:t("Envoyé","أُرسل"),
    ambiguous:t("Statut à vérifier","الحالة تحتاج تحققًا"),blocked:t("Envoi bloqué","الإرسال متوقف"),
  };
  async function reload() { if(uri) setSelected(await preparation<Rfq>(uri)); }
  return <section className={panel}><h2 className="font-bold">{t("Demandes de prix et devis","طلبات الأسعار وعروض المورّدين")}</h2>
    <Form submit={busy} submitText={t("Préparer une demande de prix","تحضير طلب أسعار")} onSubmit={form=>run(async()=>{
      const result=await preparation<{id:string}>(`/rooms/${data.room.id}/rfqs`,"POST",{
        contact_ids:form.getAll("contact"),line_ids:form.getAll("line"),response_due:flat(form,"due"),language:lang,
      });
      setSelected(await preparation<Rfq>(`/rfqs/${result.id}`));
    })}>
      <fieldset className="min-w-0 rounded border border-line p-2"><legend className="text-xs font-bold">{t("Fournisseurs","المورّدون")}</legend>
        {suppliers.filter(s=>s.contact_id&&!s.opted_out_at).map(s=><label className="flex min-h-11 items-center gap-2 text-sm" key={s.id}><input type="checkbox" name="contact" value={s.contact_id}/>{s.name}</label>)}
      </fieldset>
      <fieldset className="min-w-0 rounded border border-line p-2"><legend className="text-xs font-bold">{t("Lignes du bordereau","بنود جدول الأسعار")}</legend>
        {data.lines.map(line=><label className="flex min-h-11 items-center gap-2 text-sm" key={line.id}><input type="checkbox" name="line" value={line.id} disabled={line.quantity==null}/><span dir="auto">{line.number} · {line.designation}</span></label>)}
      </fieldset>
      <Field label={t("Date de réponse","تاريخ الرد")} name="due" type="date" required/>
    </Form>
    <div className="flex flex-wrap gap-2">{data.rfqs.map(row=><button className={linkClass} key={row.id} onClick={()=>run(async()=>setSelected(await preparation<Rfq>(`/rfqs/${row.id}`)))}>
      <bdi dir="ltr">{row.response_due}</bdi> · {row.state==="approved"?t("Approuvée","معتمدة"):t("Brouillon","مسودة")}
    </button>)}</div>
    {selected&&<>
      <p className="whitespace-pre-line break-words text-sm" dir="auto">{selected.text}</p>
      <SpreadsheetSuggestions key={selected.rfq.id} path={`${uri}/quotes/preview`} vault={vault} t={t} run={run} busy={busy}/>
      <div className="flex flex-wrap gap-2">
        {selected.rfq.state!=="approved"&&<button className={actionClass} disabled={busy} onClick={()=>{if(window.confirm(t("Approuver la demande et ses destinataires ?","اعتماد الطلب والمستلمين؟")))run(async()=>setSelected(await preparation<Rfq>(`${uri}/approve`,"POST")));}}>{t("Approuver la demande","اعتماد الطلب")}</button>}
        <button className={linkClass} onClick={()=>run(()=>preparationDownload(`${uri}/export`,"demande-de-prix.zip",true))}>{t("Exporter la demande","تصدير الطلب")}</button>
      </div>
      <ul className="divide-y divide-line">{selected.recipients.map(r=><li key={r.contact_id} className="space-y-2 py-3">
        <strong>{r.name}</strong> <span className="text-xs" dir="auto">{delivery[r.state]??r.state}</span>
        {selected.lines.some(line=>!selected.quotes.some(q=>q.contact_id===r.contact_id&&q.price_line_id===line.price_line_id))&&
          <details><summary className="min-h-11 cursor-pointer text-sm">{t("! Lignes sans réponse","! بنود بلا رد")}</summary>
            <ul className="space-y-1 text-sm">{selected.lines.filter(line=>!selected.quotes.some(q=>q.contact_id===r.contact_id&&q.price_line_id===line.price_line_id))
              .map(line=><li key={line.price_line_id} dir="auto">{line.snapshot.number} · {line.snapshot.designation}</li>)}</ul></details>}
        <div className="flex flex-wrap gap-2">
          {r.email_link&&<a className={linkClass} href={r.email_link}>{t("Préparer dans ma messagerie","فتح المسودة في البريد")}</a>}
          {r.whatsapp_link&&<a className={linkClass} href={r.whatsapp_link} target="_blank" rel="noreferrer">WhatsApp ↗</a>}
          {mail&&r.email_link&&r.state==="prepared"&&<button className={linkClass} disabled={busy} onClick={()=>{if(window.confirm(t("Envoyer par e-mail à ce fournisseur ?","إرسال الطلب إلى هذا المورّد بالبريد؟")))run(async()=>{
              await preparation(`${uri}/recipients/${r.contact_id}/send`,"POST",undefined,true); await reload();
            });}}>{t("Envoyer via Sou9na","الإرسال عبر Sou9na")}</button>}
        </div>
      </li>)}</ul>
      {selected.rfq.state==="approved"&&<Form submit={busy} submitText={t("Ajouter une ligne de devis","إضافة سطر من عرض سعر")} onSubmit={form=>run(async()=>{
        await preparation(`${uri}/quotes`,"POST",{contact_id:contact,currency:flat(form,"currency").toUpperCase(),expires_on:optional(form,"valid"),
          lead_days:optional(form,"days")===null?null:Number(flat(form,"days")),warranty:optional(form,"warranty"),
          document_version_id:optional(form,"source"),
          lines:[{line_id:flat(form,"line"),unit_cost:flat(form,"cost"),brand:optional(form,"brand"),
            page:optional(form,"page")===null?null:Number(flat(form,"page")),notes:optional(form,"notes"),
            conformity:flat(form,"conformity"),confirmed:form.has("confirmed")}],});
        await reload();
      })}>
        <label className="space-y-1 text-xs font-bold">{t("Fournisseur","المورّد")}<select className={fieldClass} required value={contact} onChange={event=>setContact(event.target.value)}>
          <option value="">{dash}</option>{selected.recipients.map(r=><option key={r.contact_id} value={r.contact_id}>{r.name}</option>)}
        </select></label>
        <label className="space-y-1 text-xs font-bold">{t("Ligne","البند")}<select className={fieldClass} name="line" required>
          {selected.lines.map(line=><option key={line.price_line_id} value={line.price_line_id}>{line.snapshot.number} · {line.snapshot.designation}</option>)}
        </select></label>
        <Field label={t("Prix unitaire HT","السعر الوحدوي دون الضريبة")} name="cost" type="number" required/>
        <Field label={t("Devise (ex. MAD)","العملة (مثلاً MAD)")} name="currency" required/>
        <Field label={t("Valable jusqu’au","صالح إلى")} name="valid" type="date"/>
        <Field label={t("Délai (jours)","أجل التسليم (أيام)")} name="days" type="number"/>
        <Field label={t("Garantie","الضمان")} name="warranty"/>
        <Field label={t("Marque ou modèle","العلامة أو الطراز")} name="brand"/>
        <label className="space-y-1 text-xs font-bold">{t("Pièce source du devis","الوثيقة المصدر لعرض السعر")}<select name="source" className={fieldClass}>
          <option value="">{t("Saisie manuelle","إدخال يدوي")}</option>{vault.documents.map(doc=><option key={doc.id} value={doc.version_id}>{doc.title}</option>)}
        </select></label>
        <Field label={t("Page de la pièce source","صفحة المصدر")} name="page" type="number"/>
        <Field label={t("Note de conformité","ملاحظة المطابقة")} name="notes" long/>
        <label className="space-y-1 text-xs font-bold">{t("Conformité","المطابقة")}<select name="conformity" className={fieldClass}>
          <option value="unknown">{t("À établir","تحتاج تحديدًا")}</option><option value="conforming">{t("Conforme","مطابق")}</option><option value="nonconforming">{t("Non conforme","غير مطابق")}</option>
        </select></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="confirmed"/>{t("J’ai vérifié cette ligne","راجعت هذا السطر")}</label>
      </Form>}
      {selected.quotes.length>0&&<div className="overflow-x-auto"><table className="w-full min-w-[35rem] text-start text-sm">
        <caption className="py-2 text-start font-bold">{t("Comparaison des réponses","مقارنة عروض المورّدين")}</caption>
        <thead><tr>{[t("Fournisseur","المورّد"),t("Article","البند"),t("Prix","السعر"),t("Contrôle","المراجعة")].map(label=><th className="px-2 text-start" key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{selected.quotes.map(q=><tr key={q.id+q.price_line_id} className="border-t border-line">
          <td className="p-2">{selected.recipients.find(r=>r.contact_id===q.contact_id)?.name??dash}</td>
          <td className="p-2">{selected.lines.find(l=>l.price_line_id===q.price_line_id)?.snapshot.designation??dash}</td>
          <td className="p-2"><bdi dir="ltr">{q.unit_cost} {q.currency}</bdi></td>
          <td className="p-2">{q.expired?t("! Expiré","! منتهٍ"):q.lowest?t("✓ Plus bas confirmé","✓ الأدنى المؤكد"):q.conformity==="nonconforming"?t("× Non conforme","× غير مطابق"):t("À comparer","للمقارنة")}
            <p className="text-xs text-muted">{q.expires_on?<bdi dir="ltr">{q.expires_on}</bdi>:t("Validité à préciser","الصلاحية تحتاج تحديدًا")}</p>
            {[q.brand,q.lead_days!=null?`${q.lead_days} ${t("jours","يوم")}`:null,q.warranty].filter(Boolean).length>0&&
              <p className="text-xs text-muted" dir="auto">{[q.brand,q.lead_days!=null?`${q.lead_days} ${t("jours","يوم")}`:null,q.warranty].filter(Boolean).join(" · ")}</p>}
            {!q.confirmed_at&&<button className={linkClass} onClick={()=>run(async()=>{await preparation(`${uri}/quotes/${q.id}/lines/${q.price_line_id}/confirm`,"POST");await reload();})}>{t("Confirmer la ligne","تأكيد السطر")}</button>}
            {q.confirmed_at && q.expires_on && !q.expired && q.currency==="MAD" && q.conformity==="conforming" &&
              <button className={linkClass} onClick={()=>run(()=>preparation(`${uri}/quotes/${q.id}/lines/${q.price_line_id}/use-cost`,"POST"))}>{t("Utiliser ce coût","استخدام هذه التكلفة")}</button>}
          </td>
        </tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}

function AlertsView({ list,prefs,t,run,busy }: {list:Notification[];prefs:Record<string,Preference>;t:T;run:Command;busy:boolean}) {
  const labels:Record<string,string>={deadline:t("Date de remise","أجل الإيداع"),expiry:t("Expiration d’une pièce","انتهاء وثيقة"),
    blockers:t("Points bloquants","نقاط مانعة"),rfq_due:t("Réponse fournisseur","رد المورّد"),quote_expiry:t("Expiration d’un devis","انتهاء عرض السعر")};
  return <>
    <section className={panel}><h2 className="font-bold">{t("Notifications","التنبيهات")}</h2>
      {list.length===0&&<p className="text-sm text-muted">{t("Aucun rappel pour le moment.","لا توجد تذكيرات حاليًا.")}</p>}
      {list.map(note=><article key={note.id} className="rounded-lg border border-line p-3">
        <h3 className="font-bold">{note.seen_at?"✓":"•"} {labels[note.kind]??note.kind}</h3>
        <ul>{note.payload.events.map((event,index)=><li key={event.ref+index} className="text-sm"><bdi dir="ltr">{event.ref} · {event.due}</bdi></li>)}</ul>
        {!note.seen_at&&<button className={linkClass} onClick={()=>run(()=>preparation(`/notifications/${note.id}/seen`,"PUT"))}>{t("Marquer comme lue","وضع علامة مقروء")}</button>}
      </article>)}
    </section>
    <section className={panel}><h2 className="font-bold">{t("Préférences de rappels","تفضيلات التذكيرات")}</h2>
      {Object.entries(prefs).map(([kind,pref])=><details key={kind} className="rounded-lg border border-line p-3"><summary className="min-h-11 cursor-pointer font-semibold">{labels[kind]??kind}</summary>
        <Form submit={busy} submitText={t("Enregistrer","حفظ")} onSubmit={form=>run(()=>preparation(`/preferences/${kind}`,"PUT",{
          enabled:form.has("enabled"),language:flat(form,"lang"),quiet_start:optional(form,"start"),quiet_end:optional(form,"end"),
          email_enabled:form.has("email"),whatsapp_enabled:form.has("whatsapp"),
        }))}>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={pref.enabled}/>{t("Rappels dans Sou9na","تنبيهات داخل Sou9na")}</label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked={pref.email_enabled}/>{t("Copie par e-mail","نسخة بالبريد")}</label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="whatsapp" defaultChecked={pref.whatsapp_enabled}/>{t("Copie par WhatsApp","نسخة عبر واتساب")}</label>
          <label className="space-y-1 text-xs font-bold">{t("Langue","اللغة")}<select className={fieldClass} name="lang" defaultValue={pref.language}><option value="fr">Français</option><option value="ar">العربية</option></select></label>
          <Field name="start" type="time" label={t("Début des heures calmes","بداية وقت الهدوء")} value={pref.quiet_start}/>
          <Field name="end" type="time" label={t("Fin des heures calmes","نهاية وقت الهدوء")} value={pref.quiet_end}/>
        </Form>
      </details>)}
    </section>
  </>;
}

export default function PreparationPage() {
  const [lang,setLang]=useState<Lang>("fr");
  const t:T=(fr,ar)=>lang==="ar"?ar:fr;
  const [view,setView]=useState("room");
  const [reference,setReference]=useState("");
  const [lot,setLot]=useState("");
  const [offer,setOffer]=useState<Opportunity|null>(null);
  const [room,setRoom]=useState<Room|null>(null);
  const [vault,setVault]=useState<Vault>({types:[],documents:[]});
  const [suppliers,setSuppliers]=useState<Supplier[]>([]);
  const [notifications,setNotifications]=useState<Notification[]>([]);
  const [prefs,setPrefs]=useState<Record<string,Preference>>({});
  const [available,setAvailable]=useState<boolean|null>(null);
  const [mail,setMail]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [tab,setTab]=useState("checklist");
  const [notice,setNotice]=useState("");

  useEffect(()=>{
    const query=new URLSearchParams(window.location.search);
    const language:Lang=localStorage.getItem("sou9na-lang")==="ar"?"ar":"fr";
    setLang(language); document.documentElement.dir=language==="ar"?"rtl":"ltr";
    const nextView=query.get("view")??"room";
    const ref=query.get("reference")??"";
    setView(nextView); setReference(ref); setLot(query.get("lot")??"");
    if(query.get("section")==="devis") setTab("devis");
    let current=true;
    void preparation<{enabled:boolean;rfq_email:boolean}>("/capabilities").then(async capability=>{
      if(!current) return;
      setAvailable(capability.enabled); setMail(capability.rfq_email);
      if(!capability.enabled) return;
      const [stored,contacts,alerts,settings]=await Promise.all([
        preparation<Vault>("/vault"),preparation<Supplier[]>("/suppliers"),
        preparation<Notification[]>("/notifications"),preparation<Record<string,Preference>>("/preferences"),
      ]);
      if(!current) return;
      setVault(stored);setSuppliers(contacts);setNotifications(alerts);setPrefs(settings);
      if(ref) {
        const detail=await api.opportunityDetail(ref);
        if(current) setOffer(detail.opportunity);
      }
    }).catch(e=>{if(current){setAvailable(previous=>previous??false);setError(e.message);}});
    return()=>{current=false;};
  },[]);

  const run:Command=(command)=>{
    if(busy) return;
    setBusy(true);setError("");setNotice("");
    void command().then(async()=>{
      const [stored,contacts,alerts,settings]=await Promise.all([
        preparation<Vault>("/vault"),preparation<Supplier[]>("/suppliers"),
        preparation<Notification[]>("/notifications"),preparation<Record<string,Preference>>("/preferences"),
      ]);
      setVault(stored);setSuppliers(contacts);setNotifications(alerts);setPrefs(settings);
      if(room) setRoom(await preparation<Room>(`/rooms/${room.room.id}`));
      setNotice(t("Action terminée.","تم تنفيذ الإجراء."));
    }).catch(e=>setError(e instanceof Error?e.message:t("Action indisponible.","الإجراء غير متاح.")))
      .finally(()=>setBusy(false));
  };
  const tabs=([["checklist","Checklist","قائمة التحقق"],["documents","Documents","الوثائق"],
    ["devis","Devis","عروض الأسعار"],["price","Chiffrage","التسعير"],["audit","Contrôle","المراجعة"],["export","Export","التصدير"]] as const);
  const roomUri=room?`/rooms/${room.room.id}`:"";
  const title=view==="vault"?t("Coffre-fort","الخزنة"):view==="suppliers"?t("Fournisseurs","المورّدون"):view==="alerts"?t("Alertes de préparation","تنبيهات التحضير"):t("Préparer l’offre","تحضير العرض");
  return <main dir={lang==="ar"?"rtl":"ltr"} className="min-h-screen bg-paper p-3 text-ink sm:p-6">
    <div className="mx-auto max-w-5xl space-y-4">
      <header className={panel}>
        <div className="flex flex-wrap justify-between gap-2"><Link className={linkClass} href="/dashboard">{t("Retour au tableau de bord","العودة إلى لوحة التحكم")}</Link>
          <button className={linkClass} onClick={()=>{const next=lang==="fr"?"ar":"fr";setLang(next);document.documentElement.dir=next==="ar"?"rtl":"ltr";localStorage.setItem("sou9na-lang",next);}}>{lang==="fr"?"العربية":"Français"}</button>
        </div>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="max-w-xl text-sm text-muted">{t("Sou9na aide à préparer et contrôler. L’entreprise vérifie, signe et dépose elle-même le dossier.",
          "تساعد Sou9na في التحضير والمراجعة. تتولى الشركة التحقق والتوقيع وإيداع الملف بنفسها.")}</p>
        {!!reference&&<Link className={linkClass} href={opportunityHref(reference)}>{t("Dossier de la consultation","ملف المناقصة")} <bdi className="ms-2" dir="ltr">{reference}</bdi></Link>}
        {available&&<nav aria-label={t("Outils","الأدوات")} className="flex flex-wrap gap-2">
          {([["vault","Coffre-fort","الخزنة"],["suppliers","Fournisseurs","المورّدون"],["alerts","Notifications","التنبيهات"]] as const).map(([key,fr,ar])=>
            <button className={linkClass} key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{t(fr,ar)}{key==="alerts"&&notifications.some(n=>!n.seen_at)&&" •"}</button>)}
          {reference&&<button className={linkClass} onClick={()=>setView("room")}>{t("Salle de préparation","مساحة التحضير")}</button>}
        </nav>}
      </header>
      {error&&<p className={panel+" text-red-800"} role="alert">{error}</p>}
      {notice&&<p className="text-sm text-greenbrand" role="status">{notice}</p>}
      {available===null&&<p className={panel} role="status">{t("Chargement…","جارٍ التحميل…")}</p>}
      {available===false&&<p className={panel}>{t("Assistant indisponible pour cette session.","المساعد غير متاح في هذه الجلسة.")}</p>}
      {available&&view==="vault"&&<VaultView data={vault} t={t} run={run} busy={busy}/>}
      {available&&view==="suppliers"&&<SuppliersView suppliers={suppliers} t={t} run={run} busy={busy}/>}
      {available&&view==="alerts"&&<AlertsView list={notifications} prefs={prefs} t={t} run={run} busy={busy}/>}
      {available&&view==="room"&&<>
        <section className={panel}>
          {offer?<><h2 className="font-bold" dir="auto">{offer.official_title??offer.title[lang]}</h2>
            {offer.multi_lot&&<label className="block space-y-1 text-xs font-bold">{t("Lot à préparer","الحصة المراد تحضيرها")}<select className={fieldClass} value={lot} onChange={event=>{setLot(event.target.value);setRoom(null);}}>
              <option value="">{t("Sélectionner un lot","اختر حصة")}</option>
              {offer.lots?.map(l=><option key={l.number} value={l.number}>{l.number} · {l.title}</option>)}
            </select></label>}
            {!room&&<button className={actionClass} disabled={busy||(offer.multi_lot&&!lot)} onClick={()=>run(async()=>{
              setRoom(await preparation<Room>("/rooms","POST",{reference,lot:offer.multi_lot?Number(lot):null}));
            })}>{t("Ouvrir la salle de préparation","فتح مساحة التحضير")}</button>}
          </>:<p className="text-sm">{reference?t("Chargement de la consultation…","جارٍ تحميل المناقصة…"):t("Ouvrez une consultation suivie depuis Mes dossiers.","افتح مناقصة تتابعها من «ملفاتي».")}</p>}
          {room&&<nav className="flex flex-wrap gap-2" aria-label={t("Sections de préparation","أقسام التحضير")}>
            {tabs.map(([key,fr,ar])=><button key={key} className={tab===key?actionClass:linkClass} aria-pressed={tab===key} onClick={()=>setTab(key)}>{t(fr,ar)}</button>)}
          </nav>}
        </section>
        {room&&tab==="checklist"&&<Checklist data={room} vault={vault} t={t} run={run} busy={busy}/>}
        {room&&tab==="documents"&&<Drafts data={room} t={t} run={run} busy={busy}/>}
        {room&&tab==="devis"&&<Rfqs data={room} suppliers={suppliers} vault={vault} t={t} lang={lang} run={run} busy={busy} mail={mail}/>}
        {room&&tab==="price"&&<Pricing data={room} vault={vault} t={t} run={run} busy={busy}/>}
        {room&&tab==="audit"&&<section className={panel}><h2 className="font-bold">{t("Contrôle avant dépôt","المراجعة قبل الإيداع")}</h2>
          <details className="rounded-lg border border-line p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">{t("Date d’ouverture publiée","تاريخ فتح الأظرفة المنشور")}
              {room.room.opening_date&&<bdi dir="ltr"> · {room.room.opening_date}</bdi>}</summary>
            <Cite reference={reference} source={room.room.opening_source}/>
            <Form submit={busy} submitText={t("Confirmer la date citée","تأكيد التاريخ الموثّق")} onSubmit={form=>run(()=>preparation(`${roomUri}/opening`,"PUT",{
              opening_date:flat(form,"opening"),filename:flat(form,"filename"),page:optional(form,"page")===null?null:Number(flat(form,"page")),article:optional(form,"article"),
            }))}>
              <Field name="opening" type="date" label={t("Date d’ouverture","تاريخ الفتح")} value={room.room.opening_date} required/>
              <Field name="filename" label={t("Nom de la pièce citée","اسم الوثيقة المصدر")} value={room.room.opening_source?.filename} required/>
              <Field name="page" type="number" label={t("Page","الصفحة")} value={room.room.opening_source?.pages?String(room.room.opening_source.pages):null}/>
              <Field name="article" label={t("Article","المادة")} value={room.room.opening_source?.article}/>
            </Form>
          </details>
          {room.audit.length===0&&<p className="text-sm">{t("✓ Contrôles disponibles satisfaits.","✓ اجتياز الفحوص المتاحة.")}</p>}
          {room.audit.map((issue,index)=><div key={issue.code+index} className="space-y-1 border-t border-line py-2 text-sm">
            <p dir="auto">{issue.severity==="blocker"?"×":"!"} {issue.message}</p><Cite reference={reference} source={issue.source}/>
          </div>)}
          <button className={actionClass} disabled={busy||room.audit.some(issue=>issue.severity==="blocker")} onClick={()=>{if(window.confirm(t("Approuver la préparation du dossier ?","اعتماد جاهزية الملف؟")))run(()=>preparation(`${roomUri}/approve`,"POST"));}}>
            {room.room.readiness==="ready"?t("✓ Préparation approuvée","✓ تم اعتماد التحضير"):t("Approuver la préparation","اعتماد التحضير")}</button>
        </section>}
        {room&&tab==="export"&&<section className={panel}><h2 className="font-bold">{t("Exporter le dossier à déposer","تصدير الملف للإيداع")}</h2>
          <p className="text-sm text-muted">{t("ZIP avec bordereau, pièces jointes, manifeste et rapport. Vérifiez les enveloppes et signez les pièces requises avant le dépôt.",
            "ملف ZIP يتضمن جدول الأسعار والوثائق والجرد والتقرير. راجع الأظرفة ووقّع الوثائق اللازمة قبل الإيداع.")}</p>
          <button className={actionClass} disabled={busy||room.room.readiness!=="ready"} onClick={()=>run(()=>preparationDownload(`${roomUri}/export`,"dossier-a-verifier.zip",true))}>{t("Télécharger le ZIP","تنزيل ملف ZIP")}</button>
        </section>}
      </>}
    </div>
  </main>;
}
