import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ooruSlug } from "../ooru";
import { useLang } from "../i18n";
import { inr } from "../util";

type R = { day: string; gold22: number | null; gold24: number | null; silver: number | null } | null;

/** A jeweller's morning rate entry, at the top of its private shop page. Hidden for other shops. */
export function OwnerGoldRates({ ownerKey }: { ownerKey: string }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const headers = { "X-Owner-Key": ownerKey, "X-Location": ooruSlug() };
  const q = useQuery({ queryKey: ["owner-gold", ownerKey], retry: false,
    queryFn: async () => (await fetch("/api/owner/metal-rates", { headers })).json() as Promise<{ jeweller: boolean; today?: R; last?: R }> });
  const [f, setF] = useState({ gold22: "", gold24: "", silver: "" });
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const src = q.data?.today ?? q.data?.last; // start from today's entry, else the last one, to change only what moved
    if (src) setF({ gold22: src.gold22?.toString() ?? "", gold24: src.gold24?.toString() ?? "", silver: src.silver?.toString() ?? "" });
  }, [q.data]);
  const save = useMutation({
    mutationFn: async () => {
      const num = (s: string) => (s.trim() ? Number(s.replace(/[,\s₹]/g, "")) : null);
      const r = await fetch("/api/owner/metal-rates", { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ gold22: num(f.gold22), gold24: num(f.gold24), silver: num(f.silver), confirm }) });
      const d = await r.json();
      if (r.status === 409) setConfirm(true); // a big move: the next Save confirms it
      if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : d.detail?.map((x: { msg: string }) => x.msg.replace(/^Value error, /, "")).join(" "));
      return d;
    },
    onSuccess: () => { setConfirm(false); q.refetch(); },
  });
  if (!q.data?.jeweller) return null;
  const field = (k: keyof typeof f, label: string) => (
    <div className="field"><label htmlFor={`g-${k}`}>{label}</label>
      <input id={`g-${k}`} className="input" inputMode="numeric" value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setConfirm(false); }} placeholder="₹" /></div>);
  return (
    <section className="panel" style={{ marginBottom: 24, borderColor: "var(--turmeric)" }} aria-labelledby="gold-h">
      <h2 id="gold-h" style={{ marginTop: 0 }}>🪙 {say("Today's gold and silver rate", "నేటి బంగారం, వెండి ధర", "ಇಂದಿನ ಚಿನ್ನ, ಬೆಳ್ಳಿ ದರ")}</h2>
      <p className="muted small">{say("Shown on the site with your shop's name as soon as you save. Change only what moved since yesterday.",
        "సేవ్ చేయగానే మీ దుకాణం పేరుతో సైట్‌లో కనిపిస్తుంది. నిన్నటి నుండి మారినవి మాత్రమే మార్చండి.",
        "ಉಳಿಸಿದ ತಕ್ಷಣ ನಿಮ್ಮ ಅಂಗಡಿಯ ಹೆಸರಿನೊಂದಿಗೆ ಸೈಟ್‌ನಲ್ಲಿ ಕಾಣುತ್ತದೆ.")}</p>
      {q.data.today
        ? <p className="success" role="status">✅ {say("Today's rate is on the site", "నేటి ధర సైట్‌లో ఉంది", "ಇಂದಿನ ದರ ಸೈಟ್‌ನಲ್ಲಿದೆ")}{q.data.today.gold22 ? `: 22K ${inr(q.data.today.gold22)}` : ""}</p>
        : <p className="notice">{say("Not given yet today.", "ఈరోజు ఇంకా ఇవ్వలేదు.", "ಇಂದು ಇನ್ನೂ ನೀಡಿಲ್ಲ.")}</p>}
      <form className="form" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="grid-3" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
          {field("gold22", say("22 carat, per gram", "22 క్యారెట్, గ్రాముకు", "22 ಕ್ಯಾರೆಟ್, ಗ್ರಾಂಗೆ"))}
          {field("gold24", say("24 carat, per gram", "24 క్యారెట్, గ్రాముకు", "24 ಕ್ಯಾರೆಟ್, ಗ್ರಾಂಗೆ"))}
          {field("silver", say("Silver, per kg", "వెండి, కిలోకు", "ಬೆಳ್ಳಿ, ಕೆಜಿಗೆ"))}
        </div>
        {save.isError && <p className="error-box" role="alert">{save.error.message}</p>}
        <div><button className="btn" disabled={save.isPending}>{confirm ? say("Yes, save this rate", "అవును, ఈ ధర సేవ్ చేయండి", "ಹೌದು, ಉಳಿಸಿ") : say("Save today's rate", "నేటి ధర సేవ్ చేయండి", "ಇಂದಿನ ದರ ಉಳಿಸಿ")}</button></div>
      </form>
    </section>);
}
