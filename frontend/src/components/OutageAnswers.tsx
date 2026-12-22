import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { timeAgo } from "../util";
import { contestDevice } from "./contest";

/* "Is it just me?" on a power or water cut: say yours is out too, or that it's back. One answer per phone and the
   latest counts. When the last three all say it's back, the server marks the cut as over and it soon leaves the list. */

export interface Outage { out: number; back: number; back_at: string | null }
type Answer = "out" | "back";
const KEY = "mana-ooru-outage-answers";

function saved(): Record<string, Answer> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Answer>; } catch { return {}; }
}
function remember(id: number, a: Answer | null) {
  const { [id]: _, ...rest } = saved();
  const next = Object.entries(a ? { ...rest, [id]: a } : rest).slice(-20); // old cuts drop off
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next))); } catch { /* private mode: fine */ }
}

export function OutageAnswers({ id, kind, outage, asOf }: { id: number; kind: string; outage: Outage; asOf: string }) {
  const { lang, locale } = useLang();
  const t = (en: string, te: string, kn: string) => (lang === "kn" ? kn : lang === "te" ? te : en);
  const [mine, setMine] = useState<Answer | null>(() => saved()[id] ?? null);
  const m = useMutation({
    mutationFn: (answer: Answer | null) => request<Outage & { at: string }>(`/area-updates/outage/${id}`, { body: { device: contestDevice(), answer } }),
    onSuccess: (_, answer) => { remember(id, answer); setMine(answer); },
  });
  // Our own answer's result is newer than the list until the list is loaded again.
  const now = m.data && new Date(m.data.at) > new Date(asOf) ? m.data : outage;
  const water = kind === "water";
  const out = water ? t("No water here too", "మాకూ నీళ్లు లేవు", "ನಮಗೂ ನೀರಿಲ್ಲ") : t("My power is out too", "మాకూ కరెంట్ లేదు", "ನಮಗೂ ವಿದ್ಯುತ್ ಇಲ್ಲ");
  const back = water ? t("Water is back", "నీళ్లు వచ్చాయి", "ನೀರು ಬಂದಿದೆ") : t("Power is back", "కరెంట్ వచ్చింది", "ವಿದ್ಯುತ್ ಬಂದಿದೆ");
  const counts = [
    now.out > 0 && t(`${now.out} say it's out`, `లేదని చెప్పినవారు: ${now.out}`, `ಇಲ್ಲ ಎಂದವರು: ${now.out}`),
    now.back > 0 && t(`${now.back} say it's back`, `వచ్చిందని చెప్పినవారు: ${now.back}`, `ಬಂದಿದೆ ಎಂದವರು: ${now.back}`),
  ].filter(Boolean).join(" · ");
  const button = (a: Answer, icon: string, text: string) => (
    <button type="button" className="oa-btn" aria-pressed={mine === a} disabled={m.isPending} onClick={() => m.mutate(mine === a ? null : a)}>
      <span aria-hidden="true">{icon}</span> {text}</button>);
  return (
    <div className="oa" data-testid="outage-answers">
      <p role="status">{now.back_at
        ? <strong>✅ {t(`Neighbours say it's back (${timeAgo(now.back_at, locale)})`, `వచ్చిందని ఇరుగుపొరుగు చెప్పారు (${timeAgo(now.back_at, locale)})`, `ಬಂದಿದೆ ಎಂದು ನೆರೆಹೊರೆಯವರು ಹೇಳಿದ್ದಾರೆ (${timeAgo(now.back_at, locale)})`)}</strong>
        : <><strong>{t("Is it just me?", "నాకు మాత్రమేనా?", "ನನಗೆ ಮಾತ್ರವೇ?")}</strong> {counts || t("No answers yet.", "ఇంకా సమాధానాలు లేవు.", "ಇನ್ನೂ ಉತ್ತರಗಳಿಲ್ಲ.")}</>}</p>
      <div className="oa-row" role="group" aria-label={t("Is it just me?", "నాకు మాత్రమేనా?", "ನನಗೆ ಮಾತ್ರವೇ?")}>
        {button("out", water ? "🚱" : "🙋", now.back_at ? t("Still out here", "మాకు ఇంకా లేదు", "ನಮಗೆ ಇನ್ನೂ ಇಲ್ಲ") : out)}
        {button("back", water ? "💧" : "💡", back)}
      </div>
      {mine && <p className="small muted">{t("Your answer is counted. Tap it again to take it back.", "మీ సమాధానం లెక్కించాం. వెనక్కి తీసుకోవడానికి మళ్లీ నొక్కండి.", "ನಿಮ್ಮ ಉತ್ತರ ಎಣಿಸಲಾಗಿದೆ. ಹಿಂಪಡೆಯಲು ಮತ್ತೆ ಒತ್ತಿ.")}</p>}
      {m.isError && <p className="small oa-err" role="alert">{t("Couldn't send. Try again.", "పంపలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    </div>
  );
}
