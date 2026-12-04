import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { formatDate } from "../util";

/* "What happened to my report?": the sender types the reference they were given (PTK-…) and sees its
   status and the editor's reply. Never the message or anyone's contact. */

interface Status { reference: string; kind: string; status: "new" | "in_review" | "resolved" | "rejected"; received_on: string; closed_on: string | null; reply: string | null; place: { name_en: string; name_te: string | null; path: string } | null }
type T3 = [string, string, string];

const STATUS: Record<Status["status"], { icon: string; label: T3 }> = {
  new: { icon: "📨", label: ["Received, waiting for an editor", "అందింది, ఎడిటర్ కోసం వేచి ఉంది", "ಸ್ವೀಕರಿಸಲಾಗಿದೆ, ಸಂಪಾದಕರಿಗಾಗಿ ಕಾಯುತ್ತಿದೆ"] },
  in_review: { icon: "🔎", label: ["An editor is checking it", "ఎడిటర్ పరిశీలిస్తున్నారు", "ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದಾರೆ"] },
  resolved: { icon: "✅", label: ["Done: the site has been updated", "పూర్తయింది: సైట్ సరిచేశాం", "ಮುಗಿದಿದೆ: ಸೈಟ್ ನವೀಕರಿಸಲಾಗಿದೆ"] },
  rejected: { icon: "ℹ️", label: ["Closed without a change", "మార్పు లేకుండా ముగించాం", "ಬದಲಾವಣೆ ಇಲ್ಲದೆ ಮುಚ್ಚಲಾಗಿದೆ"] },
};

export function ReportStatus({ initial = "" }: { initial?: string }) {
  const { lang, locale, pick } = useLang();
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const T = (x: T3) => x[i];
  const [input, setInput] = useState(initial);
  const [ref, setRef] = useState(initial.trim().toUpperCase());
  const q = useQuery({ queryKey: ["report-status", ref], enabled: /^PTK-[A-Z0-9]{6}$/.test(ref), retry: false,
    queryFn: () => request<Status>(`/submissions/${encodeURIComponent(ref)}`) });
  return (
    <section className="panel" aria-labelledby="rs-h" style={{ marginTop: 24, maxWidth: 640 }}>
      <h2 id="rs-h" style={{ marginTop: 0 }}>{T(["What happened to my report?", "నా సమాచారం ఏమైంది?", "ನನ್ನ ವರದಿ ಏನಾಯಿತು?"])}</h2>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setRef(input.trim().toUpperCase()); }}>
        <div className="field m-0 min-w-48 flex-1"><label htmlFor="rs-ref">{T(["Your reference", "మీ రిఫరెన్స్", "ನಿಮ್ಮ ಉಲ್ಲೇಖ"])}</label>
          <input id="rs-ref" className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="PTK-ABC234" maxLength={12} /></div>
        <button className="btn">{T(["Check", "చూడండి", "ನೋಡಿ"])}</button>
      </form>
      {ref && !/^PTK-[A-Z0-9]{6}$/.test(ref) && <p className="error-box" role="alert">{T(["A reference looks like PTK-ABC234.", "రిఫరెన్స్ PTK-ABC234 లాగా ఉంటుంది.", "ಉಲ್ಲೇಖ PTK-ABC234 ರಂತೆ ಇರುತ್ತದೆ."])}</p>}
      {q.isError && <p className="error-box" role="alert">{T(["No report with that reference.", "ఆ రిఫరెన్స్‌తో ఏ సమాచారం లేదు.", "ಆ ಉಲ್ಲೇಖದ ವರದಿ ಇಲ್ಲ."])}</p>}
      {q.data && (
        <div role="status" style={{ marginTop: 12 }}>
          <p className="m-0 text-lg"><strong>{STATUS[q.data.status].icon} {T(STATUS[q.data.status].label)}</strong></p>
          <p className="small muted m-0">{q.data.reference} · {T(["Received", "అందిన తేదీ", "ಸ್ವೀಕರಿಸಿದ ದಿನ"])} {formatDate(q.data.received_on, locale)}
            {q.data.closed_on && <> · {T(["Closed", "ముగిసిన తేదీ", "ಮುಚ್ಚಿದ ದಿನ"])} {formatDate(q.data.closed_on, locale)}</>}</p>
          {q.data.place && <p className="m-0">📍 <Link to={q.data.place.path}>{pick(q.data.place.name_en, q.data.place.name_te)}</Link></p>}
          {q.data.reply && <p className="m-0" style={{ marginTop: 8 }}>💬 {q.data.reply}</p>}
        </div>
      )}
    </section>
  );
}
