"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getAuth } from "../lib";

export default function SourcePage() {
  const [file, setFile] = useState({ reference: "", filename: "", page: "" });
  const [url, setUrl] = useState("");
  const [pdf, setPdf] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ar, setAr] = useState(false);
  useEffect(() => {
    if (!getAuth()) {
      window.location.replace("/login?source=" + encodeURIComponent(window.location.search));
      return;
    }
    const arabic = localStorage.getItem("sou9na-lang") === "ar";
    setAr(arabic);
    const query = new URLSearchParams(window.location.search);
    const reference = query.get("reference") || "";
    const filename = query.get("filename") || "";
    const page = query.get("page") || "";
    setFile({ reference, filename, page });
    if (!reference || !filename) {
      setError(arabic ? "مرجع الوثيقة غير مكتمل." : "Référence de pièce incomplète.");
      return;
    }
    let active = true;
    let objectUrl = "";
    api.sourceFile(reference, filename).then((blob) => {
      if (!active) return;
      const isPdf = blob.type === "application/pdf";
      if (!isPdf && !blob.type.startsWith("application/vnd.openxmlformats-officedocument.")) throw new Error("Pièce individuelle indisponible.");
      setPdf(isPdf);
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl + (/^[1-9]\d*$/.test(page) ? "#page=" + page : ""));
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, []);

  async function archive() {
    setBusy(true);
    try { await api.downloadArchive(file.reference); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="flex h-screen flex-col bg-paper text-ink" dir={ar ? "rtl" : "ltr"}>
    <header className="flex flex-wrap items-center justify-between gap-3 p-4">
      <h1 className="font-semibold"><bdi>{file.reference} · {file.filename}</bdi>{file.page && ` · ${ar ? "ص." : "p."} ${file.page}`}</h1>
      {url && <a className="text-greenbrand underline" download={file.filename} href={url}>{ar ? "تحميل الوثيقة" : "Télécharger la pièce"}</a>}
    </header>
    {url && pdf ? <iframe src={url} title={file.filename} className="w-full flex-1" /> : url ?
      <p className="p-4 text-sm text-muted">{ar ? "الوثيقة الأصلية جاهزة للتحميل." : "La pièce originale est prête à télécharger."}</p> :
      <section className="space-y-3 p-4">
        <p role="status">{error || (ar ? "جارٍ فتح الوثيقة…" : "Ouverture de la pièce…")}</p>
        {error && file.reference && <button className="text-greenbrand underline" type="button" disabled={busy} onClick={archive}>
          {ar ? "تحميل الملف الرسمي (ZIP)" : "Télécharger le dossier officiel (ZIP)"}
        </button>}
      </section>}
  </main>;
}
