import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";

/** Share to WhatsApp (or the phone's share sheet). `path` is a page on this site. */
export function ShareButton({ text, path, small = true }: { text: string; path?: string; small?: boolean }) {
  const { pick } = useLang();
  const url = `${window.location.origin}${path ?? window.location.pathname}`;
  const onClick = async (e: React.MouseEvent) => {
    if (navigator.share) {
      e.preventDefault();
      await navigator.share({ text, url }).catch(() => undefined);
    }
  };
  return (
    <a className={`btn btn-whatsapp${small ? " btn-small" : ""}`} href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`}
      target="_blank" rel="noopener noreferrer" onClick={onClick}>
      {pick("Share", "షేర్ చేయండి")}
    </a>
  );
}

const REASONS: [string, string, string][] = [
  ["scam", "Scam or asks for money", "మోసం / డబ్బు అడుగుతున్నారు"],
  ["wrong", "Wrong or out of date", "తప్పు / పాత సమాచారం"],
  ["offensive", "Offensive", "అసభ్యకరం"],
  ["private", "Shares someone's private details", "ఇతరుల వ్యక్తిగత వివరాలు"],
  ["other", "Something else", "ఇంకేదైనా"],
];

/** "Report this post" for community board posts and jobs. Three reports hide a post until an editor checks it. */
export function ReportButton({ kind, id }: { kind: "board" | "job"; id: number }) {
  const { pick } = useLang();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("scam");
  const [detail, setDetail] = useState("");
  const m = useMutation({ mutationFn: () => request("/report", { body: { kind, id, reason, detail: detail || null } }) });
  if (m.isSuccess) return <span className="small muted">✓ {pick("Thanks, our editors will check it.", "ధన్యవాదాలు, ఎడిటర్లు పరిశీలిస్తారు.")}</span>;
  if (!open) return <button type="button" className="link-btn small" onClick={() => setOpen(true)}>⚑ {pick("Report", "ఫిర్యాదు")}</button>;
  return (
    <form className="report-box" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <fieldset>
        <legend className="small">{pick("What's wrong with this post?", "ఈ పోస్టులో సమస్య ఏమిటి?")}</legend>
        {REASONS.map(([k, en, te]) => (
          <label key={k} className="check small"><input type="radio" name={`r-${kind}-${id}`} checked={reason === k} onChange={() => setReason(k)} /> {pick(en, te)}</label>
        ))}
      </fieldset>
      <input className="input" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={500}
        placeholder={pick("Anything else we should know? (optional)", "ఇంకేమైనా చెప్పాలా? (ఐచ్ఛికం)")} aria-label={pick("Details", "వివరాలు")} />
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="btn-row"><button className="btn btn-small" disabled={m.isPending}>{pick("Send report", "ఫిర్యాదు పంపండి")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{pick("Cancel", "రద్దు")}</button></div>
    </form>
  );
}
