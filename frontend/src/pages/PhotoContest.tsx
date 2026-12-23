import { Img } from "../components/lowData";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { ReportButton, ShareButton } from "../components/Share";
import { contestDevice } from "../components/contest";
import { KEEP_DETAIL, useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { useTitle } from "../util";

/* The town's weekly photo contest: a new theme every Monday, photos shown after an editor checks them,
   one vote per phone (it can move), and last week's winner at the top. */

type Theme = { emoji: string; en: string; te: string; kn: string; tip_en: string; tip_te: string; tip_kn: string };
type Variant = { width: number; height: number; url: string };
export type Entry = { author?: string; id: number; name: string; caption: string | null; src: string; width: number; height: number; variants: Variant[]; votes: number };
export type Winner = Entry & { number: number; theme: Theme };
export interface Contest {
  enabled: true; week: string; number: number; ends_at: string; theme: Theme; next_theme: Theme;
  entries: Entry[]; my_vote: number | null; voters: number; winners: Winner[];
}

type Say = (en: string, te: string, kn: string) => string;

export function useSay(): Say {
  const { lang, pick } = useLang();
  return (en, te, kn) => (lang === "kn" ? kn : pick(en, te));
}
export const themeName = (say: Say, t: Theme) => say(t.en, t.te, t.kn);

function Photo({ e, sizes }: { e: Entry; sizes: string }) {
  return <Img src={e.src} srcSet={e.variants.map((v) => `${v.url} ${v.width}w`).join(", ") || undefined} sizes={sizes}
    width={e.width} height={e.height} alt={e.caption ?? e.name} loading="lazy" decoding="async" />;
}

function useCountdown(until: string | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  if (!until) return null;
  const left = Math.max(0, new Date(until).getTime() - now);
  return { days: Math.floor(left / 86_400_000), hours: Math.floor((left % 86_400_000) / 3_600_000) };
}

export function PhotoContest() {
  const say = useSay();
  const qc = useQueryClient();
  const device = contestDevice();
  const q = useQuery({ queryKey: ["contest", device], queryFn: () => request<Contest | { enabled: false }>("/contest", { params: { device } }) });
  useTitle(say("Photo contest", "ఫోటో పోటీ", "ಫೋಟೋ ಸ್ಪರ್ಧೆ"));
  const vote = useMutation({
    mutationFn: (entry_id: number) => request<{ my_vote: number; votes: Record<string, number> }>("/contest/vote", { body: { entry_id, device } }),
    onSuccess: (r) => qc.setQueryData<Contest | { enabled: false }>(["contest", device], (old) => old && old.enabled
      ? { ...old, my_vote: r.my_vote, voters: Object.values(r.votes).reduce((a, b) => a + b, 0),
          entries: old.entries.map((e) => ({ ...e, votes: r.votes[String(e.id)] ?? 0 })) } : old),
  });
  const left = useCountdown(q.data?.enabled ? q.data.ends_at : undefined);
  const c = q.data;
  if (!c) return <div className="wrap" style={{ paddingTop: 40 }}><h1>📸 {say("Photo contest", "ఫోటో పోటీ", "ಫೋಟೋ ಸ್ಪರ್ಧೆ")}</h1><p className="muted">…</p></div>;
  if (!c.enabled) return <div className="wrap" style={{ paddingTop: 40 }}><h1>📸 {say("Photo contest", "ఫోటో పోటీ", "ಫೋಟೋ ಸ್ಪರ್ಧೆ")}</h1><p>{say("There is no photo contest in this town yet.", "ఈ ఊరిలో ఇంకా ఫోటో పోటీ లేదు.", "ಈ ಊರಿನಲ್ಲಿ ಇನ್ನೂ ಫೋಟೋ ಸ್ಪರ್ಧೆ ಇಲ್ಲ.")}</p></div>;
  const champ = c.winners[0];
  const top = Math.max(0, ...c.entries.map((e) => e.votes));

  return (
    <div className="wrap pc">
      <section className="pc-hero">
        <span aria-hidden="true" className="pc-hero-emoji">{c.theme.emoji}</span>
        <div>
          <p className="pc-kicker">📸 {say(`Photo contest · week ${c.number}`, `ఫోటో పోటీ · వారం ${c.number}`, `ಫೋಟೋ ಸ್ಪರ್ಧೆ · ವಾರ ${c.number}`)}</p>
          <h1>{themeName(say, c.theme)}</h1>
          <p className="pc-tip">{say(c.theme.tip_en, c.theme.tip_te, c.theme.tip_kn)}</p>
          {left && <p className="pc-chips">
            <span>⏳ {say(`${left.days}d ${left.hours}h left`, `ఇంకా ${left.days} రోజులు ${left.hours} గం.`, `ಇನ್ನು ${left.days} ದಿನ ${left.hours} ಗಂ.`)}</span>
            <span>🗳️ {say(`${c.voters} votes`, `${c.voters} ఓట్లు`, `${c.voters} ಮತಗಳು`)}</span>
            <span>🖼️ {say(`${c.entries.length} photos`, `${c.entries.length} ఫోటోలు`, `${c.entries.length} ಫೋಟೋಗಳು`)}</span></p>}
          <div className="btn-row">
            <a className="btn pc-cta" href="#send">{say("Send your photo", "మీ ఫోటో పంపండి", "ನಿಮ್ಮ ಫೋಟೋ ಕಳುಹಿಸಿ")} →</a>
            <ShareButton path="/photo-contest" text={`📸 ${themeName(say, c.theme)}: ${say("this week's photo contest. Send a photo or vote!", "ఈ వారం ఫోటో పోటీ. ఫోటో పంపండి లేదా ఓటు వేయండి!", "ಈ ವಾರದ ಫೋಟೋ ಸ್ಪರ್ಧೆ. ಫೋಟೋ ಕಳುಹಿಸಿ ಅಥವಾ ಮತ ಹಾಕಿ!")}`} />
          </div>
        </div>
      </section>

      {champ && (
        <section className="pc-champ">
          <div className="pc-champ-photo"><Photo e={champ} sizes="(min-width: 900px) 520px, 100vw" /></div>
          <div>
            <p className="pc-kicker">🏆 {say("Last week's winner", "గత వారం విజేత", "ಕಳೆದ ವಾರದ ವಿಜೇತ")} · {champ.theme.emoji} {themeName(say, champ.theme)}</p>
            <h2>{champ.name}</h2>
            {champ.caption && <p>{champ.caption}</p>}
            <p className="small">❤️ {say(`${champ.votes} votes`, `${champ.votes} ఓట్లు`, `${champ.votes} ಮತಗಳು`)}</p>
          </div>
        </section>)}

      <h2>{say("Vote for your favourite", "మీకు నచ్చిన ఫోటోకు ఓటు వేయండి", "ನಿಮಗಿಷ್ಟದ ಫೋಟೋಗೆ ಮತ ಹಾಕಿ")}</h2>
      <p className="muted small">{say("One vote per phone. Changed your mind? Tap another photo before Sunday midnight.",
        "ఒక్కో ఫోన్‌కు ఒక్క ఓటు. మనసు మారిందా? ఆదివారం అర్ధరాత్రి లోపు మరో ఫోటో నొక్కండి.",
        "ಒಂದು ಫೋನ್‌ಗೆ ಒಂದು ಮತ. ಮನಸ್ಸು ಬದಲಾಯಿತೇ? ಭಾನುವಾರ ಮಧ್ಯರಾತ್ರಿಯೊಳಗೆ ಬೇರೆ ಫೋಟೋ ಒತ್ತಿ.")}</p>
      {c.entries.length === 0
        ? <p className="pc-empty">🌟 {say("No photos yet this week. Be the first!", "ఈ వారం ఇంకా ఫోటోలు లేవు. మొదటివారు మీరే అవ్వండి!", "ಈ ವಾರ ಇನ್ನೂ ಫೋಟೋ ಇಲ್ಲ. ನೀವೇ ಮೊದಲಿಗರಾಗಿ!")}</p>
        : <ul className="pc-grid">
          {c.entries.map((e) => {
            const mine = c.my_vote === e.id;
            return (
              <li key={e.id} id={`photo-${e.id}`} className={mine ? "pc-mine" : undefined}>
                <div className="pc-photo"><Photo e={e} sizes="(min-width: 900px) 33vw, (min-width: 600px) 50vw, 100vw" />
                  {top > 0 && e.votes === top && <span className="pc-lead">🔥 {say("Leading", "ముందంజలో", "ಮುಂದಿದೆ")}</span>}</div>
                <div className="pc-meta">
                  <div><strong>{e.name}</strong>{e.caption && <span className="small muted"> · {e.caption}</span>}</div>
                  <button type="button" className={`pc-vote${mine ? " on" : ""}`} aria-pressed={mine} disabled={vote.isPending}
                    onClick={() => vote.mutate(e.id)}>
                    <span aria-hidden="true">{mine ? "❤️" : "🤍"}</span> {e.votes}
                    <span className="sr-only">{say("vote for this photo", "ఈ ఫోటోకు ఓటు", "ಈ ಫೋಟೋಗೆ ಮತ")}</span>
                  </button>
                </div>
                <div className="post-actions"><ReportButton kind="contest" id={e.id} author={e.author} name={e.name} /></div>
              </li>);
          })}
        </ul>}
      {c.my_vote != null && <p className="small"><Link to="/me">🏅 {say("Your vote counts towards your badges →", "మీ ఓటు మీ బ్యాడ్జ్‌లకు లెక్కలోకి →", "ನಿಮ್ಮ ಮತ ನಿಮ್ಮ ಬ್ಯಾಡ್ಜ್‌ಗೆ ಸೇರುತ್ತದೆ →")}</Link></p>}
      {vote.error && <p className="error" role="alert">{(vote.error as Error).message}</p>}

      <SendPhoto theme={c.theme} next={c.next_theme} say={say} device={device} />

      {c.winners.length > 1 && (
        <>
          <h2>🏆 {say("Past winners", "గత విజేతలు", "ಹಿಂದಿನ ವಿಜೇತರು")}</h2>
          <ul className="pc-hall">
            {c.winners.slice(1).map((w) => (
              <li key={w.id}><Photo e={w} sizes="200px" />
                <span><strong>{w.name}</strong><br /><span className="small">{w.theme.emoji} {themeName(say, w.theme)}</span></span></li>))}
          </ul>
        </>)}
    </div>
  );
}

function SendPhoto({ theme, next, say, device }: { theme: Theme; next: Theme; say: Say; device: string }) {
  const qc = useQueryClient();
  const { file, choose: setFile, busy } = useShrunkPhoto(KEEP_DETAIL);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const m = useMutation({
    mutationFn: (form: FormData) => request("/contest/entries", { form }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contest"] }),
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("consent", form.get("consent") ? "true" : "false");
    form.set("device", device);
    if (file) form.set("file", file);
    if (!form.get("website")) form.delete("website");
    m.mutate(form);
  };
  return (
    <section id="send" className="pc-send">
      <h2>📤 {say("Send your photo", "మీ ఫోటో పంపండి", "ನಿಮ್ಮ ಫೋಟೋ ಕಳುಹಿಸಿ")}: {theme.emoji} {themeName(say, theme)}</h2>
      {m.isSuccess ? (
        <div className="success" role="status">
          <p><strong>🎉 {say("Got it!", "అందింది!", "ತಲುಪಿತು!")}</strong> {say("Your photo appears here once an editor has checked it, usually the same day. Then ask your friends to vote!",
            "ఎడిటర్ సరిచూశాక (సాధారణంగా అదే రోజు) మీ ఫోటో ఇక్కడ కనిపిస్తుంది. తర్వాత మీ స్నేహితులను ఓటు వేయమనండి!",
            "ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದ ನಂತರ (ಸಾಮಾನ್ಯವಾಗಿ ಅದೇ ದಿನ) ನಿಮ್ಮ ಫೋಟೋ ಇಲ್ಲಿ ಕಾಣುತ್ತದೆ. ನಂತರ ಸ್ನೇಹಿತರಿಗೆ ಮತ ಹಾಕಲು ಹೇಳಿ!")}</p>
          <button type="button" className="btn btn-small" onClick={() => { m.reset(); setFile(null); }}>{say("Send another", "మరొకటి పంపండి", "ಇನ್ನೊಂದು ಕಳುಹಿಸಿ")}</button>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="pc-file">{say("Photo", "ఫోటో", "ಫೋಟೋ")}</label>
            <input id="pc-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {preview && <img src={preview} alt="" className="pc-preview" />}
          </div>
          <div className="field"><label htmlFor="pc-name">{say("Your name (shown with the photo)", "మీ పేరు (ఫోటోతో కనిపిస్తుంది)", "ನಿಮ್ಮ ಹೆಸರು (ಫೋಟೋ ಜೊತೆ ಕಾಣುತ್ತದೆ)")}</label>
            <input id="pc-name" name="name" className="input" required minLength={2} maxLength={60} /></div>
          <div className="field"><label htmlFor="pc-cap">{say("A few words about it (optional)", "దీని గురించి కొన్ని మాటలు (ఐచ్ఛికం)", "ಇದರ ಬಗ್ಗೆ ಕೆಲವು ಮಾತು (ಐಚ್ಛಿಕ)")}</label>
            <input id="pc-cap" name="caption" className="input" maxLength={200} /></div>
          <div className="hp" aria-hidden="true"><label>Leave empty <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <label className="check"><input type="checkbox" name="consent" required /> {say(
            "I took this photo myself, and everyone in it agreed to be in it.",
            "ఈ ఫోటో నేనే తీశాను, ఇందులో ఉన్నవారందరూ ఒప్పుకున్నారు.",
            "ಈ ಫೋಟೋ ನಾನೇ ತೆಗೆದಿದ್ದೇನೆ, ಇದರಲ್ಲಿರುವ ಎಲ್ಲರೂ ಒಪ್ಪಿದ್ದಾರೆ.")}</label>
          <button className="btn" disabled={m.isPending || !file || busy}>{m.isPending ? "…" : say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
          {m.error && <p className="error" role="alert">{(m.error as Error).message}</p>}
          <p className="small muted">{say("Two photos a week per phone. Next week's theme:", "ఒక్కో ఫోన్ నుంచి వారానికి రెండు ఫోటోలు. వచ్చే వారం అంశం:", "ಒಂದು ಫೋನ್‌ನಿಂದ ವಾರಕ್ಕೆ ಎರಡು ಫೋಟೋ. ಮುಂದಿನ ವಾರದ ವಿಷಯ:")} {next.emoji} {themeName(say, next)}.
            {" "}<Link to="/privacy">{say("Privacy", "గోప్యత", "ಗೌಪ್ಯತೆ")}</Link></p>
        </form>)}
    </section>
  );
}
