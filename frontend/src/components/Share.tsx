import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { trackShare, type ShareCard } from "./shareCount";
import { shareLink, thisPageLink } from "./shareLink";

/** Share a page: WhatsApp first (how most people here share), then Facebook, Instagram and more.
 *  Instagram has no "share a link" address for websites, so on phones "Instagram & more" opens the
 *  phone's own share sheet (Instagram Stories and Direct are there); elsewhere it copies the link. */
export function ShareButton({ text, path, area, small = true, card }: { text: string; path?: string; area?: string; small?: boolean; card?: ShareCard }) {
  const counted = () => { if (card) trackShare(card); };
  const { pick, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const url = path ? shareLink(path, lang, area) : thisPageLink(lang);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${text}\n${url}`); counted(); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* old browser */ }
  };
  const sz = small ? " btn-small" : "";
  return (
    <div className="share" ref={ref}>
      <a className={`btn btn-whatsapp${sz}`} href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={counted}>WhatsApp</a>
      <button type="button" className={`btn btn-quiet${sz}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {pick("Share", "షేర్")} ▾
      </button>
      {open && (
        <div className="share-menu" role="menu">
          <a role="menuitem" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <span className="share-ico fb" aria-hidden="true">f</span> Facebook</a>
          {canShare ? (
            <button role="menuitem" type="button" onClick={() => { setOpen(false); counted(); navigator.share({ text, url }).catch(() => undefined); }}>
              <span className="share-ico ig" aria-hidden="true">◎</span> {pick("Instagram & more apps", "ఇన్‌స్టాగ్రామ్, ఇతర యాప్‌లు")}</button>
          ) : (
            <button role="menuitem" type="button" onClick={copy}>
              <span className="share-ico ig" aria-hidden="true">◎</span> {pick("Instagram: copy link", "ఇన్‌స్టాగ్రామ్: లింక్ కాపీ")}</button>
          )}
          <button role="menuitem" type="button" onClick={copy}><span className="share-ico" aria-hidden="true">🔗</span> {copied ? pick("Copied ✓", "కాపీ అయింది ✓") : pick("Copy link", "లింక్ కాపీ")}</button>
          {copied && <p className="small muted share-tip">{pick("Paste it in an Instagram story (link sticker), bio or message.", "ఇన్‌స్టాగ్రామ్ స్టోరీ (లింక్ స్టిక్కర్), బయో లేదా మెసేజ్‌లో పేస్ట్ చేయండి.")}</p>}
        </div>
      )}
    </div>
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
export function ReportButton({ kind, id }: { kind: "board" | "job" | "wish" | "news" | "question" | "answer" | "property" | "notice"; id: number }) {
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
