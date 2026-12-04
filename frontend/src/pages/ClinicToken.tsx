import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { useTitle } from "../util";

/* The clinic's own page: the assistant taps "Next" as each patient goes in, and the doctors page shows
   "Now seeing token 14". The key is in the address after "#", so it never reaches server logs; this
   phone remembers it so the page opens straight away tomorrow. Nothing about patients is stored. */

interface State {
  doctor: string; doctor_te: string | null; clinic: string | null; town: string | null; published: boolean;
  token: { now: number | null; state: "running" | "paused" | "closed"; at: string | null } | null;
}
type Action = { action: "next" | "back" | "set" | "pause" | "resume" | "close"; value?: number };
type T3 = [string, string, string];

const STORE = "mana-ooru-clinic-key";
const read = () => { try { return localStorage.getItem(STORE) || ""; } catch { return ""; } };
const save = (k: string) => { try { localStorage.setItem(STORE, k); } catch { /* private mode: works for this visit */ } };

async function call<R>(key: string, init?: RequestInit): Promise<R> {
  const r = await fetch("/api/clinic-token", { ...init, headers: { "X-Clinic-Key": key, "X-Location": ooruSlug(), "Content-Type": "application/json" } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail ?? `Error ${r.status}`);
  return r.json();
}

export function ClinicToken() {
  const { lang } = useLang();
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  useTitle(T(["Clinic token", "క్లినిక్ టోకెన్", "ಕ್ಲಿನಿಕ್ ಟೋಕನ್"]));
  const [key, setKey] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) { save(h); history.replaceState(null, "", window.location.pathname); }
    setKey(h || read());
  }, []);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["clinic-token", key], enabled: !!key, retry: false, queryFn: () => call<State>(key) });
  const m = useMutation({
    mutationFn: (a: Action) => call<State>(key, { method: "POST", body: JSON.stringify(a) }),
    onSuccess: (d) => qc.setQueryData(["clinic-token", key], d),
  });
  const s = q.data;
  const tk = s?.token;
  const state = tk?.state ?? "running";
  const go = (a: Action) => m.mutate(a);
  const big = { fontSize: "1.375rem", padding: "18px 12px", minHeight: 72 };
  return (
    <div className="wrap" style={{ maxWidth: 520 }}>
      <h1>{T(["Clinic token", "క్లినిక్ టోకెన్", "ಕ್ಲಿನಿಕ್ ಟೋಕನ್"])}</h1>
      {!key && <p className="panel panel-mist">{T(["Open the private link the site editors sent the clinic.", "సైట్ ఎడిటర్లు క్లినిక్‌కు పంపిన ప్రైవేట్ లింక్ తెరవండి.", "ಸೈಟ್ ಸಂಪಾದಕರು ಕ್ಲಿನಿಕ್‌ಗೆ ಕಳುಹಿಸಿದ ಖಾಸಗಿ ಲಿಂಕ್ ತೆರೆಯಿರಿ."])}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {s && (
        <>
          <p style={{ margin: 0 }}><strong>{lang !== "en" && s.doctor_te ? s.doctor_te : s.doctor}</strong>{s.clinic ? ` · ${s.clinic}` : ""}{s.town ? ` · ${s.town}` : ""}</p>
          {!s.published && <p className="small panel panel-mist">{T(["This doctor isn't on the site yet, so patients can't see the token until an editor publishes it.", "ఈ డాక్టర్ ఇంకా సైట్‌లో లేరు; ఎడిటర్ ప్రచురించే వరకు టోకెన్ కనిపించదు.", "ಈ ವೈದ್ಯರು ಇನ್ನೂ ಸೈಟ್‌ನಲ್ಲಿ ಇಲ್ಲ; ಸಂಪಾದಕರು ಪ್ರಕಟಿಸುವವರೆಗೆ ಟೋಕನ್ ಕಾಣಿಸುವುದಿಲ್ಲ."])}</p>}
          <div className="panel" role="status" aria-live="polite" style={{ textAlign: "center", margin: "16px 0" }}>
            <div className="small muted">{state === "closed" ? T(["Closed for today", "ఈరోజుకు ముగిసింది", "ಇಂದಿಗೆ ಮುಗಿದಿದೆ"])
              : state === "paused" ? T(["Paused: doctor away", "ఆపారు: డాక్టర్ లేరు", "ನಿಲ್ಲಿಸಲಾಗಿದೆ: ವೈದ್ಯರು ಇಲ್ಲ"])
              : T(["Now seeing token", "ఇప్పుడు టోకెన్", "ಈಗ ಟೋಕನ್"])}</div>
            <div style={{ fontSize: "4.5rem", fontWeight: 800, lineHeight: 1.1 }}>{tk?.now ?? 0}</div>
            {!tk && <div className="small muted">{T(["Not started today. Tap Next when the first patient goes in.", "ఈరోజు మొదలవలేదు. మొదటి రోగి లోపలికి వెళ్లగానే 'తర్వాత' నొక్కండి.", "ಇಂದು ಆರಂಭವಾಗಿಲ್ಲ. ಮೊದಲ ರೋಗಿ ಒಳಗೆ ಹೋದಾಗ 'ಮುಂದೆ' ಒತ್ತಿ."])}</div>}
          </div>
          <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 2fr" }}>
            <button type="button" className="btn btn-quiet" style={big} disabled={m.isPending || !tk?.now} onClick={() => go({ action: "back" })}>− 1</button>
            <button type="button" className="btn" style={big} disabled={m.isPending} onClick={() => go({ action: "next" })}>{T(["Next ➜", "తర్వాత ➜", "ಮುಂದೆ ➜"])}</button>
          </div>
          <form className="flex gap-2" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); const v = Number(typed); if (typed && v >= 0 && v <= 999) { go({ action: "set", value: v }); setTyped(""); } }}>
            <label className="sr-only" htmlFor="tk-set">{T(["Token number", "టోకెన్ నంబర్", "ಟೋಕನ್ ಸಂಖ್ಯೆ"])}</label>
            <input id="tk-set" className="input" inputMode="numeric" pattern="[0-9]*" maxLength={3} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))}
              placeholder={T(["Set a number", "నంబర్ ఇవ్వండి", "ಸಂಖ್ಯೆ ನೀಡಿ"])} style={{ flex: 1 }} />
            <button className="btn btn-quiet" disabled={!typed || m.isPending}>{T(["Set", "ఉంచు", "ಹೊಂದಿಸಿ"])}</button>
          </form>
          <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 12 }}>
            {state === "paused"
              ? <button type="button" className="btn btn-quiet" disabled={m.isPending} onClick={() => go({ action: "resume" })}>▶️ {T(["Doctor is back", "డాక్టర్ వచ్చారు", "ವೈದ್ಯರು ಬಂದಿದ್ದಾರೆ"])}</button>
              : <button type="button" className="btn btn-quiet" disabled={m.isPending || state === "closed"} onClick={() => go({ action: "pause" })}>⏸️ {T(["Doctor away", "డాక్టర్ లేరు", "ವೈದ್ಯರು ಇಲ್ಲ"])}</button>}
            <button type="button" className="btn btn-quiet" disabled={m.isPending || state === "closed"} onClick={() => { if (confirm(T(["Close the OPD for today?", "ఈరోజు ఓపీడీ ముగించాలా?", "ಇಂದಿನ ಒಪಿಡಿ ಮುಗಿಸಬೇಕೇ?"]))) go({ action: "close" }); }}>🔒 {T(["Close for today", "ఈరోజుకు ముగించు", "ಇಂದಿಗೆ ಮುಗಿಸಿ"])}</button>
          </div>
          {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
          <p className="small muted" style={{ marginTop: 24 }}>{T([
            "Patients see this number on the doctors page. Tomorrow it starts again from 0. This phone remembers the link; keep it private, and ask the editors for a new one if it was shared by mistake.",
            "రోగులు ఈ నంబర్‌ను డాక్టర్ల పేజీలో చూస్తారు. రేపు మళ్లీ 0 నుండి మొదలవుతుంది. ఈ ఫోన్ లింక్‌ను గుర్తుంచుకుంటుంది; దాన్ని ప్రైవేట్‌గా ఉంచండి.",
            "ರೋಗಿಗಳು ಈ ಸಂಖ್ಯೆಯನ್ನು ವೈದ್ಯರ ಪುಟದಲ್ಲಿ ನೋಡುತ್ತಾರೆ. ನಾಳೆ ಮತ್ತೆ 0 ರಿಂದ ಆರಂಭ. ಈ ಫೋನ್ ಲಿಂಕ್ ನೆನಪಿಟ್ಟುಕೊಳ್ಳುತ್ತದೆ; ಅದನ್ನು ಖಾಸಗಿಯಾಗಿ ಇಡಿ.",
          ])}</p>
        </>
      )}
    </div>
  );
}
