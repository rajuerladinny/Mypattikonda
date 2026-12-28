import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { OwnerAlerts } from "./StockAlerts";
import { useWords } from "./stockText";

/* The shop owner's private page: taking enquiries, and messages to share. */

type Draft = { kind: "intro" | "offer" | "prices"; title: string | null; text: Record<string, string> };
export type OwnerToolsData = { published: boolean; path: string; second_lang: "te" | "kn" | "hi"; alerts: boolean;
  enquiries: { can: boolean; always: boolean; on: boolean; asked?: boolean }; drafts: Draft[] };

export const useOwnerTools = (ownerKey: string) => useQuery({ queryKey: ["owner-tools", ownerKey], enabled: !!ownerKey, retry: false,
  queryFn: () => request<OwnerToolsData>("/owner/tools", { headers: { "X-Owner-Key": ownerKey } }) });

/** Above the list of enquiries: the switch (shops only; wedding services always take them) and the phone alert. */
export function EnquirySwitch({ ownerKey, alert }: { ownerKey: string; alert: boolean }) {
  const { w } = useWords();
  const qc = useQueryClient();
  const q = useOwnerTools(ownerKey);
  const [want, setWant] = useState<boolean>(); // the tick shows at once, before the answer is back
  const turn = useMutation({ mutationFn: (on: boolean) => request("/owner/enquiries", { method: "PUT", headers: { "X-Owner-Key": ownerKey }, body: { on } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["owner-tools", ownerKey] }), onSettled: () => setWant(undefined) });
  const e = q.data?.enquiries;
  if (!e) return null;
  return <>
    {!e.always && <label className="owner-switch"><input type="checkbox" checked={want ?? e.on} disabled={turn.isPending} onChange={(x) => { setWant(x.target.checked); turn.mutate(x.target.checked); }} />
      <span><strong>{w("Let customers send us enquiries", "కస్టమర్లు మాకు ఎంక్వైరీ పంపవచ్చు", "ಗ್ರಾಹಕರು ನಮಗೆ ವಿಚಾರಣೆ ಕಳುಹಿಸಬಹುದು")}</strong>
        <small>{w("Your page then shows “Send enquiry”. They leave a name and number, and you call back. Works as soon as you tick it.",
          "అప్పుడు మీ పేజీలో “ఎంక్వైరీ పంపండి” కనిపిస్తుంది. వారు పేరు, నంబర్ ఇస్తారు; మీరు ఫోన్ చేయండి. టిక్ చేయగానే పనిచేస్తుంది.",
          "ಆಗ ನಿಮ್ಮ ಪುಟದಲ್ಲಿ “ವಿಚಾರಣೆ ಕಳುಹಿಸಿ” ಕಾಣುತ್ತದೆ. ಅವರು ಹೆಸರು, ಸಂಖ್ಯೆ ಕೊಡುತ್ತಾರೆ; ನೀವು ಕರೆ ಮಾಡಿ. ಟಿಕ್ ಮಾಡಿದ ತಕ್ಷಣ ಕೆಲಸ ಮಾಡುತ್ತದೆ.")}</small></span></label>}
    {turn.isError && <p className="error-box" role="alert">{turn.error.message}</p>}
    {e.on && alert && <OwnerAlerts ownerKey={ownerKey} />}
  </>;
}

/** Asked once, when the page is live: does the shop want enquiries? After a yes, this phone's alert is the next step. */
export function EnquiryAsk({ ownerKey }: { ownerKey: string }) {
  const { w } = useWords();
  const qc = useQueryClient();
  const e = useOwnerTools(ownerKey).data?.enquiries;
  const answer = useMutation({ mutationFn: (on: boolean) => request<{ on: boolean }>("/owner/enquiries", { method: "PUT", headers: { "X-Owner-Key": ownerKey }, body: { on } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["owner-tools", ownerKey] }) });
  if (!e || !e.can || e.always || (!answer.data && (e.on || e.asked !== false))) return null;
  return <section className="panel mt-4" aria-labelledby="ea-h" data-testid="enquiry-ask">
    {!answer.data ? <>
      <h2 id="ea-h" className="mt-0">✉️ {w("Do you want enquiries from customers?", "కస్టమర్ల నుంచి ఎంక్వైరీలు కావాలా?", "ಗ್ರಾಹಕರಿಂದ ವಿಚಾರಣೆಗಳು ಬೇಕೇ?")}</h2>
      <p>{w("A customer leaves a name and number on your page, and you call back. It is free.", "కస్టమర్ మీ పేజీలో పేరు, నంబర్ ఇస్తారు; మీరు తిరిగి ఫోన్ చేయండి. ఇది ఉచితం.",
        "ಗ್ರಾಹಕರು ನಿಮ್ಮ ಪುಟದಲ್ಲಿ ಹೆಸರು, ಸಂಖ್ಯೆ ಕೊಡುತ್ತಾರೆ; ನೀವು ಮರಳಿ ಕರೆ ಮಾಡಿ. ಇದು ಉಚಿತ.")}</p>
      <div className="btn-row">
        <button type="button" className="btn" disabled={answer.isPending} onClick={() => answer.mutate(true)}>{w("Yes, take enquiries", "అవును, కావాలి", "ಹೌದು, ಬೇಕು")}</button>
        <button type="button" className="btn btn-quiet" disabled={answer.isPending} onClick={() => answer.mutate(false)}>{w("No, only calls", "వద్దు, ఫోన్ చాలు", "ಬೇಡ, ಕರೆ ಸಾಕು")}</button>
      </div>
      {answer.isError && <p className="error-box" role="alert">{answer.error.message}</p>}
    </> : answer.data.on ? <>
      <h2 id="ea-h" className="mt-0">✅ {w("Customers can now send enquiries", "కస్టమర్లు ఇప్పుడు ఎంక్వైరీ పంపవచ్చు", "ಗ್ರಾಹಕರು ಈಗ ವಿಚಾರಣೆ ಕಳುಹಿಸಬಹುದು")}</h2>
      <p>{w("One more step: let this phone tell you when one comes. Tap the button, then tap Allow.", "ఇంకో అడుగు: ఎంక్వైరీ రాగానే ఈ ఫోన్ చెప్పేలా చేయండి. బటన్ నొక్కి, Allow నొక్కండి.",
        "ಇನ್ನೊಂದು ಹಂತ: ವಿಚಾರಣೆ ಬಂದಾಗ ಈ ಫೋನ್ ತಿಳಿಸಲಿ. ಬಟನ್ ಒತ್ತಿ, ನಂತರ Allow ಒತ್ತಿ.")}</p>
      <OwnerAlerts ownerKey={ownerKey} />
    </> : <p id="ea-h" className="m-0" role="status">{w("Noted. You can switch enquiries on any time, further down this page.", "సరే. ఈ పేజీలో కింద ఎప్పుడైనా ఎంక్వైరీలు ఆన్ చేయవచ్చు.",
      "ಸರಿ. ಈ ಪುಟದಲ್ಲಿ ಕೆಳಗೆ ಯಾವಾಗ ಬೇಕಾದರೂ ವಿಚಾರಣೆಗಳನ್ನು ಆನ್ ಮಾಡಬಹುದು.")}</p>}
  </section>;
}

export function OwnerShare({ ownerKey }: { ownerKey: string }) {
  const { w } = useWords();
  const { lang } = useLang();
  const q = useOwnerTools(ownerKey);
  const [n, setN] = useState(0);
  const [write, setWrite] = useState<string>();
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<"yes" | "no">();
  if (!q.data?.published || !q.data.drafts.length) return null;
  const { drafts } = q.data;
  const draft = drafts[n] ?? drafts[0];
  const langs = Object.keys(draft.text);
  const inLang = write && langs.includes(write) ? write : langs.includes(lang) ? lang : "en";
  const id = `${n}:${inLang}`;
  const text = edited[id] ?? draft.text[inLang];
  const name = (d: Draft) => d.kind === "intro" ? w("About our shop", "మా దుకాణం గురించి", "ನಮ್ಮ ಅಂಗಡಿಯ ಬಗ್ಗೆ")
    : d.kind === "prices" ? w("Today's prices", "ఈ రోజు ధరలు", "ಇಂದಿನ ಬೆಲೆಗಳು") : `${w("Offer", "ఆఫర్", "ಆಫರ್")}: ${d.title}`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied("yes"); } catch { setCopied("no"); } };
  return (
    <section className="panel mt-8" aria-labelledby="os-h" data-testid="owner-share">
      <h2 id="os-h">📣 {w("Tell your customers", "మీ కస్టమర్లకు చెప్పండి", "ನಿಮ್ಮ ಗ್ರಾಹಕರಿಗೆ ತಿಳಿಸಿ")}</h2>
      <p>{w("Ready-made messages from what is published about your shop. Read, change what you like, then share. Nothing is sent until you send it.",
        "మీ దుకాణం గురించి ప్రచురించిన వివరాలతో తయారైన సందేశాలు. చదివి, కావలసినవి మార్చి, పంపండి. మీరు పంపే వరకు ఏదీ వెళ్లదు.",
        "ನಿಮ್ಮ ಅಂಗಡಿಯ ಬಗ್ಗೆ ಪ್ರಕಟವಾದ ವಿವರಗಳಿಂದ ಸಿದ್ಧವಾದ ಸಂದೇಶಗಳು. ಓದಿ, ಬೇಕಾದುದನ್ನು ಬದಲಿಸಿ, ಹಂಚಿಕೊಳ್ಳಿ. ನೀವು ಕಳುಹಿಸುವವರೆಗೆ ಏನೂ ಹೋಗುವುದಿಲ್ಲ.")}</p>
      <div className="seg owner-drafts" role="group" aria-label={w("Message", "సందేశం", "ಸಂದೇಶ")}>
        {drafts.map((d, i) => <button key={i} type="button" aria-pressed={i === n} onClick={() => { setN(i); setCopied(undefined); }}>{name(d)}</button>)}
      </div>
      {langs.length > 1 && <div className="seg mt-2" role="group" aria-label={w("Language", "భాష", "ಭಾಷೆ")}>
        {langs.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === inLang} onClick={() => { setWrite(l); setCopied(undefined); }}>{{ en: "English", te: "తెలుగు", kn: "ಕನ್ನಡ" }[l]}</button>)}
      </div>}
      <div className="field mt-3"><label htmlFor="os-text">{w("Your message", "మీ సందేశం", "ನಿಮ್ಮ ಸಂದೇಶ")}</label>
        <textarea id="os-text" lang={inLang} rows={9} value={text} onChange={(e) => { setEdited({ ...edited, [id]: e.target.value }); setCopied(undefined); }} /></div>
      <div className="btn-row mt-3">
        <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{w("Share on WhatsApp", "వాట్సాప్‌లో పంపండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ")}</a>
        <button type="button" className="btn btn-quiet" onClick={copy}>{copied === "yes" ? w("Copied", "కాపీ అయింది", "ನಕಲಿಸಲಾಗಿದೆ") : w("Copy", "కాపీ", "ನಕಲಿಸಿ")}</button>
        {edited[id] !== undefined && <button type="button" className="btn btn-quiet" onClick={() => { const next = { ...edited }; delete next[id]; setEdited(next); }}>{w("Start again", "మళ్లీ మొదటినుంచి", "ಮೊದಲಿನಿಂದ")}</button>}
      </div>
      {copied === "no" && <p className="small" role="status">{w("Couldn't copy. Select the text above and copy it.", "కాపీ కాలేదు. పై వచనాన్ని ఎంచుకుని కాపీ చేయండి.", "ನಕಲಿಸಲಾಗಲಿಲ್ಲ. ಮೇಲಿನ ಪಠ್ಯವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ ನಕಲಿಸಿ.")}</p>}
      <h3 className="mt-6">🪪 {w("Cards and a counter sign", "కార్డులు, కౌంటర్ బోర్డు", "ಕಾರ್ಡ್‌ಗಳು ಮತ್ತು ಕೌಂಟರ್ ಫಲಕ")}</h3>
      <p>{w("Print business cards or a sign with a QR code that opens your page.", "మీ పేజీని తెరిచే QR కోడ్‌తో బిజినెస్ కార్డులు లేదా బోర్డు ప్రింట్ చేయండి.", "ನಿಮ್ಮ ಪುಟ ತೆರೆಯುವ QR ಕೋಡ್ ಇರುವ ಬಿಸಿನೆಸ್ ಕಾರ್ಡ್ ಅಥವಾ ಫಲಕ ಮುದ್ರಿಸಿ.")}</p>
      <Link className="btn btn-secondary" to="/owner/card">🖨️ {w("Make cards or a sign", "కార్డులు లేదా బోర్డు చేయండి", "ಕಾರ್ಡ್ ಅಥವಾ ಫಲಕ ಮಾಡಿ")}</Link>
    </section>
  );
}
