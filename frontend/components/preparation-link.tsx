"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { preparation } from "@/lib/preparation";
import type { Lang, Opportunity } from "@/lib/types";

export function preparationHref(offer: Opportunity) {
  const query = new URLSearchParams({ reference: offer.id });
  if (offer.best_lot != null) query.set("lot", String(offer.best_lot));
  return "/preparation?" + query;
}

export default function PreparationLink({ lang, offer }: { lang: Lang; offer?: Opportunity }) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    void preparation<{ enabled: boolean }>("/capabilities").then(result => {
      if (active) setAvailable(result.enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!available || (offer && !offer.saved)) return null;
  const ar = lang === "ar";
  if (offer) return <Link className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-bold text-greenbrand" href={preparationHref(offer)}>
    {ar ? "تحضير العرض" : "Préparer l’offre"}
  </Link>;
  return <nav aria-label={ar ? "أدوات التحضير" : "Outils de préparation"} className="mx-auto flex w-full max-w-[1400px] flex-wrap gap-2 px-4 pt-3 lg:px-8">
    {([["vault", "Coffre-fort", "الخزنة"], ["suppliers", "Fournisseurs", "المورّدون"], ["alerts", "Alertes de préparation", "تنبيهات التحضير"]] as const).map(([view, fr, arabic]) =>
      <Link key={view} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-bold text-greenbrand" href={`/preparation?view=${view}`}>
        {ar ? arabic : fr}
      </Link>)}
  </nav>;
}
