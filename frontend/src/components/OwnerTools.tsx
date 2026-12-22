import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { OwnerAlerts } from "./StockAlerts";
import { useWords } from "./stockText";

/* The shop owner's private page: taking enquiries, and messages to share. */

type Draft = { kind: "intro" | "offer" | "prices"; title: string | null; text: Record<string, string> };
export type OwnerToolsData = { published: boolean; path: string; second_lang: "te" | "kn"; alerts: boolean;
  enquiries: { can: boolean; always: boolean; on: boolean }; drafts: Draft[] };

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
