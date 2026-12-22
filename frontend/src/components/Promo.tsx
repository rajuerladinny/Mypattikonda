import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { useWords } from "./stockText";
import { formatDate } from "../util";
import type { Prices } from "../pages/Business";
import { withOoru } from "../ooru";

/* Milestone 9: counting taps for business reports, the "highlight your post" offer, and the shop
   owner's own numbers. */

export type PromoKind = "offer" | "sponsor" | "featured" | "place" | "board" | "job" | "card" | "message";

/** Count a tap (call, WhatsApp, link) for the business's report. Fire-and-forget; never blocks the tap. */
export function trackTap(kind: PromoKind, id: number | null | undefined) {
  if (!id) return;
  const body = JSON.stringify({ kind, id });
  try {
    if (navigator.sendBeacon?.(withOoru("/api/promo/click"), new Blob([body], { type: "application/json" }))) return;
  } catch { /* fall through */ }
  fetch(withOoru("/api/promo/click"), { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

/** After posting a board post, job or rental: pay by UPI to keep it at the top with a star.
 *  A rental is a board post (same price and days), worded as a "listing", with Kannada in Kannada towns. */
export function HighlightOffer({ kind, reference, rental = false, deal }: { kind: "board" | "job" | "property"; reference: string; rental?: boolean; deal?: "rent" | "sale" }) {
  const { pick: pick2, lang } = useLang();
  const pick = (en: string, te: string, kn?: string) => (lang === "kn" ? kn ?? en : pick2(en, te));
  const pr = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices"), staleTime: 600_000 }).data;
  const [ref, setRef] = useState("");
  const m = useMutation({ mutationFn: () => request("/highlight", { body: { kind, reference, payment_ref: ref } }) });
  if (!pr?.upi_id) return null;
  // Property listings are live at once; a sale (house, plot, land) costs more than a rental to highlight.
  const live = kind === "property";
  if (live) rental = deal === "rent";
  const price = live ? (deal === "sale" ? pr.highlight_sale ?? 99 : pr.highlight_rent ?? 49) : kind === "board" ? pr.highlight_board : pr.highlight_job;
  const days = kind === "job" ? 15 : 7;
  const upi = `upi://pay?pa=${encodeURIComponent(pr.upi_id)}&pn=${encodeURIComponent(pr.payee ?? "Mana Ooru")}&am=${price}&cu=INR&tn=${encodeURIComponent(`Highlight ${reference}`)}`;
  const what = rental ? pick("listing", "ప్రకటన", "ಜಾಹೀರಾತು") : kind === "board" ? pick("post", "పోస్టు", "ಪೋಸ್ಟ್") : pick("job", "ఉద్యోగ ప్రకటన", "ಉದ್ಯೋಗ ಜಾಹೀರಾತು");
  return (
    <section className="mt-6 rounded-3xl border-2 border-turmeric-400 bg-turmeric-50 p-5 text-left" aria-labelledby="hl-h">
      <h2 id="hl-h" className="mt-0 text-xl">★ {live && deal === "sale"
        ? pick(`Find a buyer sooner: highlight it for ₹${price}`, `త్వరగా కొనేవారి కోసం: ₹${price}కి హైలైట్ చేయండి`, `ಬೇಗ ಖರೀದಿದಾರರು ಸಿಗಲು: ₹${price}ಕ್ಕೆ ಹೈಲೈಟ್ ಮಾಡಿ`)
        : rental
        ? pick(`Find a tenant sooner: highlight it for ₹${price}`, `త్వరగా అద్దెకు: ₹${price}కి హైలైట్ చేయండి`, `ಬೇಗ ಬಾಡಿಗೆದಾರರು ಸಿಗಲು: ₹${price}ಕ್ಕೆ ಹೈಲೈಟ್ ಮಾಡಿ`)
        : pick(`Get more replies: highlight it for ₹${price}`, `ఎక్కువ స్పందన కోసం: ₹${price}కి హైలైట్ చేయండి`, `ಹೆಚ್ಚು ಪ್ರತಿಕ್ರಿಯೆಗೆ: ₹${price}ಕ್ಕೆ ಹೈಲೈಟ್ ಮಾಡಿ`)}</h2>
      <p>{live ? pick(`Your listing stays at the top with a star for ${days} days, on this page and on the home page.`,
        `మీ ప్రకటన ${days} రోజులు నక్షత్రంతో ఈ పేజీలో, హోమ్ పేజీలో పైన ఉంటుంది.`,
        `ನಿಮ್ಮ ಜಾಹೀರಾತು ${days} ದಿನ ನಕ್ಷತ್ರದೊಂದಿಗೆ ಮೇಲೆ ಇರುತ್ತದೆ.`)
        : pick(`Your ${what} stays at the top with a star for ${days} days, once it's approved.`,
        `ఆమోదించిన తర్వాత మీ ${what} ${days} రోజులు నక్షత్రంతో పైన ఉంటుంది.`,
        `ಅನುಮೋದನೆಯ ನಂತರ ನಿಮ್ಮ ${what} ${days} ದಿನ ನಕ್ಷತ್ರದೊಂದಿಗೆ ಮೇಲೆ ಇರುತ್ತದೆ.`)}</p>
      {m.isSuccess ? <p className="success m-0">{pick("Thank you! An editor will check the payment and highlight it.", "ధన్యవాదాలు! ఎడిటర్ చెల్లింపు చూసి హైలైట్ చేస్తారు.", "ಧನ್ಯವಾದ! ಸಂಪಾದಕರು ಪಾವತಿ ಪರಿಶೀಲಿಸಿ ಹೈಲೈಟ್ ಮಾಡುತ್ತಾರೆ.")}</p> : (
        <>
          <p className="text-sm">1. {pick("Pay by any UPI app to", "ఏదైనా UPI యాప్‌తో చెల్లించండి:", "ಯಾವುದೇ UPI ಆ್ಯಪ್‌ನಿಂದ ಪಾವತಿಸಿ:")} <strong>{pr.upi_id}</strong> · <a href={upi}>{pick("Open UPI app", "UPI యాప్ తెరవండి", "UPI ಆ್ಯಪ್ ತೆರೆಯಿರಿ")}</a></p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
            <div className="field m-0 min-w-56 flex-1"><label htmlFor="hl-ref">2. {pick("UPI reference number", "UPI రిఫరెన్స్ నంబర్", "UPI ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ")}</label>
              <input id="hl-ref" className="input" required minLength={4} maxLength={60} value={ref} onChange={(e) => setRef(e.target.value)} /></div>
            <button className="btn" disabled={m.isPending}>{pick("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
          </form>
          {m.isError && <p className="error-box mt-2" role="alert">{m.error.message}</p>}
        </>
      )}
    </section>
  );
}

interface Report {
  days: number; page_views: number; taps: number; featured_views: number; featured_until: string | null;
  plan: { plan: string; ends_on: string; offers_per_month: number; offers_left: number } | null;
  offers: { title: string; views: number; clicks: number }[];
  page_views_before?: number | null; card_visits?: number; message_visits?: number;
  weeks?: { from: string; views: number; taps: number }[];
}

/** On the shop owner's private page: how the shop did in the last 30 days. */
export function OwnerReport({ ownerKey }: { ownerKey: string }) {
  const { locale } = useLang();
  const { w, day } = useWords();
  const q = useQuery({ queryKey: ["owner-report", ownerKey], retry: false, queryFn: () => request<Report>("/owner/report", { headers: { "X-Owner-Key": ownerKey } }) });
  const r = q.data;
  if(q.isError)return <p role="alert">{w("Report unavailable.","నివేదిక అందుబాటులో లేదు.","ವರದಿ ಲಭ್ಯವಿಲ್ಲ.")} <button onClick={()=>q.refetch()}>{w("Retry","మళ్ళీ ప్రయత్నించండి","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button></p>;
  if (!r) return null;
  const views=r.offers.reduce((n,o)=>n+o.views,0);
  const clicks=r.offers.reduce((n,o)=>n+o.clicks,0);
  const tile = (label: string, value: number | string) => (
    <li className="rounded-2xl border border-clay bg-white p-4 text-center shadow-sm">
      <span className="owner-count block font-display text-3xl font-extrabold text-leaf-700">{value}</span><span className="text-sm text-ink-2">{label}</span></li>);
  return (
    <section className="panel mt-8" aria-labelledby="or-h">
      <h2 id="or-h">📊 {w("Your shop in the last 30 days", "గత 30 రోజుల్లో మీ దుకాణం", "ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ ನಿಮ್ಮ ಅಂಗಡಿ")}</h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
        {tile(w("page views", "పేజీ వీక్షణలు", "ಪುಟ ವೀಕ್ಷಣೆಗಳು"), r.page_views)}
        {tile(w("taps on Call / WhatsApp", "కాల్ / వాట్సాప్ నొక్కినవారు", "ಕರೆ / ವಾಟ್ಸಾಪ್ ಒತ್ತಿದ್ದು"), r.taps)}
        {!!r.card_visits && tile(w("visits from your card or sign", "మీ కార్డు / బోర్డు నుంచి సందర్శనలు", "ನಿಮ್ಮ ಕಾರ್ಡ್ / ಫಲಕದಿಂದ ಭೇಟಿಗಳು"), r.card_visits)}
        {!!r.message_visits && tile(w("visits from messages you shared", "మీరు పంపిన సందేశాల నుంచి సందర్శనలు", "ನೀವು ಹಂಚಿದ ಸಂದೇಶಗಳಿಂದ ಭೇಟಿಗಳು"), r.message_visits)}
        {r.plan && tile(w("offers left this month","ఈ నెల మిగిలిన ఆఫర్లు","ಈ ತಿಂಗಳು ಉಳಿದ ಆಫರ್‌ಗಳು"),r.plan.offers_left+" / "+r.plan.offers_per_month)}
        {!!r.offers.length && tile(w("offer views","ఆఫర్ వీక్షణలు","ಆಫರ್ ವೀಕ್ಷಣೆಗಳು"),views)}
        {!!r.offers.length && tile(w("offer taps","ఆఫర్ ట్యాపులు","ಆಫರ್ ಒತ್ತಿದ್ದು"),clicks)}
        {views>0 && tile(w("offer taps per 100 views","100 వీక్షణలకు ట్యాపులు","100 ವೀಕ್ಷಣೆಗೆ ಒತ್ತಿದ್ದು"),(100*clicks/views).toFixed(1))}
        {r.featured_until && tile(w("times shown at the top of Shop Listings", "షాప్ లిస్టింగ్స్ పైన కనిపించిన సార్లు", "ಅಂಗಡಿ ಪಟ್ಟಿಯ ಮೇಲೆ ಕಾಣಿಸಿದ ಸಲ"), r.featured_views)}
      </ul>
      {!!r.page_views_before && <p className="mt-3 mb-0">{w(`The 30 days before that: ${r.page_views_before} page views.`, `అంతకు ముందు 30 రోజుల్లో: ${r.page_views_before} పేజీ వీక్షణలు.`, `ಅದಕ್ಕೂ ಹಿಂದಿನ 30 ದಿನಗಳಲ್ಲಿ: ${r.page_views_before} ಪುಟ ವೀಕ್ಷಣೆಗಳು.`)}</p>}
      {r.weeks?.some((x) => x.views > 0) && <table className="owner-weeks">
        <caption>{w("Page views, week by week", "వారం వారీగా పేజీ వీక్షణలు", "ವಾರವಾರು ಪುಟ ವೀಕ್ಷಣೆಗಳು")}</caption>
        <tbody>{r.weeks.map((x) => <tr key={x.from}><th scope="row">{day(x.from)}</th>
          <td><span aria-hidden="true" style={{ width: `${(100 * x.views) / Math.max(...r.weeks!.map((y) => y.views))}%` }} /></td><td>{x.views}</td></tr>)}</tbody>
      </table>}
      {r.offers.length > 0 && (
        <ul className="mt-4 grid list-none gap-1 p-0 text-sm">
          {r.offers.map((o, i) => <li key={i}>🏷️ {o.title}: {w(`seen ${o.views} times, ${o.clicks} taps`, `${o.views} సార్లు చూశారు, ${o.clicks} సార్లు నొక్కారు`, `${o.views} ಸಲ ನೋಡಲಾಗಿದೆ, ${o.clicks} ಸಲ ಒತ್ತಲಾಗಿದೆ`)}</li>)}
        </ul>
      )}
      <p className="small muted mb-0 mt-3">
        {r.plan ? w(`Your ${r.plan.plan === "premium" ? "Premium" : "Plus"} plan runs until ${formatDate(r.plan.ends_on, locale)}.`, `మీ ${r.plan.plan === "premium" ? "ప్రీమియం" : "ప్లస్"} ప్లాన్ ${formatDate(r.plan.ends_on, locale)} వరకు.`, `ನಿಮ್ಮ ${r.plan.plan === "premium" ? "ಪ್ರೀಮಿಯಂ" : "ಪ್ಲಸ್"} ಯೋಜನೆ ${formatDate(r.plan.ends_on, locale)} ರವರೆಗೆ.`)
          : r.featured_until ? w(`Featured until ${formatDate(r.featured_until, locale)}.`, `${formatDate(r.featured_until, locale)} వరకు ఫీచర్డ్.`, `${formatDate(r.featured_until, locale)} ರವರೆಗೆ ಮುಂಚೂಣಿಯಲ್ಲಿ.`)
            : w("Want more customers? See plans on the Grow your business page.", "ఎక్కువ కస్టమర్లు కావాలా? 'మీ వ్యాపారం పెంచుకోండి' పేజీలో ప్లాన్లు చూడండి.", "ಹೆಚ್ಚು ಗ್ರಾಹಕರು ಬೇಕೇ? ‘ವ್ಯಾಪಾರ ಬೆಳೆಸಿ’ ಪುಟದಲ್ಲಿ ಯೋಜನೆಗಳನ್ನು ನೋಡಿ.")}
        {" "}{w("Counts only; we don't record who visited.", "లెక్కలు మాత్రమే; ఎవరు చూశారో నమోదు చేయము.", "ಎಣಿಕೆ ಮಾತ್ರ; ಯಾರು ನೋಡಿದರು ಎಂದು ದಾಖಲಿಸುವುದಿಲ್ಲ.")}
      </p>
    </section>
  );
}
