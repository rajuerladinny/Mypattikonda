import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, request } from "../api";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { currentPush, isIOS, phonePush, pushSupported } from "../push";
import { rupees, useWords, type StockItem } from "./stockText";

/* Phone alerts for pilot shops: the shop hears of new requests, a resident hears the shop's answer or a lower price.
   They don't sign the phone up for the town's own alerts. */

const SHOP = () => "mana-ooru-shop-key:" + ooruSlug();
/** The owner's private key, kept only on a phone where they turned on alerts, so tapping an alert opens their page. */
export const rememberedShop = () => { try { return localStorage.getItem(SHOP()); } catch { return null; } };
const remember = (key: string | null) => { try { if (key) localStorage.setItem(SHOP(), key); else localStorage.removeItem(SHOP()); } catch { /* private mode */ } };

/** Asks for permission, then sends this phone's alert address to `path`. */
export function useTurnOn<T = unknown>(path: string, more: object, headers: Record<string, string> | undefined, done: (answer: T) => void) {
  const { w } = useWords();
  const { lang } = useLang();
  return useMutation({
    mutationFn: async () => {
      if (!pushSupported()) throw new Error(isIOS()
        ? w("On an iPhone, first add this site to your Home Screen (Share → Add to Home Screen) and open it from there.", "ఐఫోన్‌లో ముందు ఈ సైట్‌ను హోమ్ స్క్రీన్‌కు చేర్చి (Share → Add to Home Screen), అక్కడి నుంచి తెరవండి.", "ಐಫೋನ್‌ನಲ್ಲಿ ಮೊದಲು ಈ ಸೈಟ್ ಅನ್ನು ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ (Share → Add to Home Screen), ಅಲ್ಲಿಂದ ತೆರೆಯಿರಿ.")
        : w("This browser can't show alerts. Try Chrome.", "ఈ బ్రౌజర్‌లో అలర్ట్‌లు రావు. Chrome వాడండి.", "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಎಚ್ಚರಿಕೆಗಳು ಬರುವುದಿಲ್ಲ. Chrome ಬಳಸಿ."));
      const sub = await phonePush(await api.pushConfig());
      if (typeof sub === "string") throw new Error(w("Alerts are blocked for this site. Allow notifications in your browser's settings.", "ఈ సైట్‌కు అలర్ట్‌లు ఆపి ఉన్నాయి. బ్రౌజర్ సెట్టింగ్‌లలో నోటిఫికేషన్‌లను అనుమతించండి.", "ಈ ಸೈಟ್‌ಗೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ತಡೆಯಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ."));
      const { endpoint, keys } = sub.toJSON();
      return request<T>(path, { headers, body: { endpoint, keys, lang, ...more } });
    },
    onSuccess: done,
  });
}
const Problem = ({ error }: { error: Error | null }) => (error ? <span className="stock-flag" role="alert">{error.message}</span> : null);

export function RequestAlert({ reference, secret, on, done }: { reference: string; secret: string; on: boolean; done: () => void }) {
  const { w } = useWords();
  const turn = useTurnOn(`/reservations/${reference}/alerts`, { key: secret }, undefined, done);
  if (on) return <small>🔔 {w("This phone will be told when the shop answers.", "దుకాణం జవాబు ఇవ్వగానే ఈ ఫోన్‌కు తెలుస్తుంది.", "ಅಂಗಡಿ ಉತ್ತರಿಸಿದಾಗ ಈ ಫೋನ್‌ಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.")}</small>;
  return <><button type="button" disabled={turn.isPending} onClick={() => turn.mutate()}>🔔 {w("Tell me when the shop answers", "దుకాణం జవాబు ఇస్తే చెప్పండి", "ಅಂಗಡಿ ಉತ್ತರಿಸಿದಾಗ ತಿಳಿಸಿ")}</button><Problem error={turn.error} /></>;
}

export function OwnerAlerts({ ownerKey }: { ownerKey: string }) {
  const { w } = useWords();
  const headers = { "X-Owner-Key": ownerKey };
  const q = useQuery({ queryKey: ["owner-alerts", ownerKey], retry: false, queryFn: async () => {
    const sub = pushSupported() ? await currentPush() : null;
    return sub ? (await request<{ on: boolean }>("/owner/stock/alerts/status", { headers, body: { endpoint: sub.endpoint } })).on : false;
  } });
  const turn = useTurnOn("/owner/stock/alerts", {}, headers, () => { remember(ownerKey); void q.refetch(); });
  const off = useMutation({ mutationFn: async () => {
    const sub = await currentPush();
    if (sub) await request("/owner/stock/alerts/off", { headers, body: { endpoint: sub.endpoint } });
    remember(null);
  }, onSuccess: () => q.refetch() });
  if (q.isPending) return null;
  return <div className="owner-alerts" data-testid="owner-alerts">{q.data
    ? <p>🔔 {w("This phone is told about new requests.", "కొత్త అభ్యర్థనలు ఈ ఫోన్‌కు తెలుస్తాయి.", "ಹೊಸ ವಿನಂತಿಗಳನ್ನು ಈ ಫೋನ್‌ಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.")} <button type="button" className="btn btn-small btn-quiet" disabled={off.isPending} onClick={() => off.mutate()}>{w("Turn off", "ఆపండి", "ನಿಲ್ಲಿಸಿ")}</button></p>
    : <><button type="button" className="btn btn-small" disabled={turn.isPending} onClick={() => turn.mutate()}>🔔 {w("Tell this phone about new requests", "కొత్త అభ్యర్థనలు ఈ ఫోన్‌కు చెప్పండి", "ಹೊಸ ವಿನಂತಿಗಳನ್ನು ಈ ಫೋನ್‌ಗೆ ತಿಳಿಸಿ")}</button>
      <small>{w("This phone then remembers your private link, so use only your own phone.", "అప్పుడు ఈ ఫోన్ మీ ప్రైవేట్ లింక్‌ను గుర్తుంచుకుంటుంది, కాబట్టి మీ సొంత ఫోన్‌లోనే వాడండి.", "ಆಗ ಈ ಫೋನ್ ನಿಮ್ಮ ಖಾಸಗಿ ಲಿಂಕ್ ಅನ್ನು ನೆನಪಿಟ್ಟುಕೊಳ್ಳುತ್ತದೆ, ಆದ್ದರಿಂದ ನಿಮ್ಮ ಸ್ವಂತ ಫೋನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಬಳಸಿ.")}</small></>}
    {turn.isSuccess && q.data && <small role="status">{w("We sent a test alert to this phone just now. Didn't see it? Allow notifications for your browser in the phone's settings.",
      "ఇప్పుడే ఈ ఫోన్‌కు ఒక పరీక్ష అలర్ట్ పంపాం. కనిపించలేదా? ఫోన్ సెట్టింగ్స్‌లో మీ బ్రౌజర్‌కు నోటిఫికేషన్లు అనుమతించండి.",
      "ಈಗಷ್ಟೇ ಈ ಫೋನ್‌ಗೆ ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿದ್ದೇವೆ. ಕಾಣಿಸಲಿಲ್ಲವೇ? ಫೋನ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಬ್ರೌಸರ್‌ಗೆ ಅಧಿಸೂಚನೆಗಳನ್ನು ಅನುಮತಿಸಿ.")}</small>}
    <Problem error={turn.error ?? off.error} /></div>;
}

type Watch = { id: number; item_id: number; below_paise: number };

export function PriceAlert({ item, slug }: { item: StockItem; slug: string }) {
  const { w } = useWords();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const queryKey = ["stock-price-alerts"];
  const mine = useQuery({ queryKey, retry: false, staleTime: 60_000, queryFn: async () => {
    const sub = pushSupported() ? await currentPush() : null;
    return sub ? request<Watch[]>("/stock-price-alerts/list", { body: { endpoint: sub.endpoint } }) : [];
  } });
  const refresh = () => { setOpen(false); void qc.invalidateQueries({ queryKey }); };
  const turn = useTurnOn(`/places/${slug}/items/${item.id}/price-alert`, { below_paise: Math.round(Number(price) * 100) }, undefined, refresh);
  const off = useMutation({ mutationFn: async (id: number) => {
    const sub = await currentPush();
    if (sub) await request(`/stock-price-alerts/${id}/delete`, { body: { endpoint: sub.endpoint } });
  }, onSuccess: refresh });
  const set = mine.data?.find((a) => a.item_id === item.id);
  if (set) return <p className="price-alert" data-testid="price-alert">🔔 {w(`You'll be told once at ${rupees(set.below_paise)} or less.`, `${rupees(set.below_paise)} లేదా తక్కువైతే ఒకసారి చెబుతాం.`, `${rupees(set.below_paise)} ಅಥವಾ ಕಡಿಮೆಯಾದರೆ ಒಮ್ಮೆ ತಿಳಿಸುತ್ತೇವೆ.`)}{" "}
    <button type="button" disabled={off.isPending} onClick={() => off.mutate(set.id)}>{w("Remove", "తీసివేయండి", "ತೆಗೆಯಿರಿ")}</button></p>;
  return <div className="price-alert" data-testid="price-alert">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>🔔 {w("Tell me if it gets cheaper", "ధర తగ్గితే చెప్పండి", "ಬೆಲೆ ಇಳಿದರೆ ತಿಳಿಸಿ")}</button>
    {open && <form onSubmit={(e) => { e.preventDefault(); turn.mutate(); }}>
      <label>{w("At this price or less (₹)", "ఈ ధర లేదా తక్కువైతే (₹)", "ಈ ಬೆಲೆ ಅಥವಾ ಕಡಿಮೆ (₹)")}
        <input type="number" inputMode="decimal" required min={0.5} max={(item.paise - 1) / 100} step={0.01} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
      <button className="btn btn-small" disabled={turn.isPending}>{w("Set alert", "అలర్ట్ పెట్టండి", "ಎಚ್ಚರಿಕೆ ಇಡಿ")}</button>
      <Problem error={turn.error} /></form>}
  </div>;
}
