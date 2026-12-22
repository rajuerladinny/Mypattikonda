import { useEffect } from "react";
import type { PlaceCard } from "./api";
import { useOoru } from "./ooru";

export function placePath(p: Pick<PlaceCard, "slug" | "category">): string {
  if (p.slug === "demo") return "/shops/demo/";
  if (p.category.slug === "pattikonda-temples") return `/temples/${p.slug}`;
  switch (p.category.group) {
    case "shops": return `/shops/${p.slug}`;
    case "education": return `/education/${p.slug}`;
    case "movies": return `/cinemas/${p.slug}`;
    case "visit": return `/visit/${p.slug}`;
    default: return `/places/${p.slug}`;
  }
}

const TZ = "Asia/Kolkata";
export function formatShow(iso: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
}
export function formatDate(iso: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: TZ })
    .format(new Date(`${iso}T00:00:00+05:30`));
}
export function shortDate(iso: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: TZ })
    .format(new Date(`${iso}T00:00:00+05:30`));
}
export function inr(rupeesValue: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: rupeesValue % 1 ? 2 : 0 }).format(rupeesValue);
}
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}
export function rupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
}
export function telHref(n: string): string {
  return `tel:${n.replace(/[^\d+]/g, "")}`;
}
export function waNumber(n: string): string {
  const d = n.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}
/** The home page's title as the server wrote it, which is the one search engines should show. */
const served = { path: location.pathname, title: document.title };

export function useTitle(title: string) {
  const { town } = useOoru();
  useEffect(() => {
    if (!title && served.path === location.pathname && served.title) { document.title = served.title; return; }
    document.title = title ? `${title} · Mana Ooru ${town.name_en}` : `Mana Ooru ${town.name_en} · ${town.name_te}`;
  }, [title, town]);
}

export function timeAgo(iso: string, locale = "en-IN"): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

/** Checked more than a year ago (date as YYYY-MM-DD): the page asks people to call before they go. */
export function isStale(day: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(`${day}T12:00:00+05:30`).getTime() > 365 * 86_400_000;
}
