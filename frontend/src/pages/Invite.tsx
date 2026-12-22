import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ShareButton } from "../components/Share";
import { shareLink } from "../components/shareLink";
import { useWords } from "../components/stockText";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

/* Invite neighbours: a link the resident chooses to make. The key to it stays on this phone; the server keeps a count
   and nothing about anyone (backend/app/routers/invites.py). */

interface Mine { code: string; key: string }
const mineKey = (town: string) => `mana-ooru-invite:${town}`;
const usedKey = (town: string) => `mana-ooru-invited:${town}`;
function read(town: string): Mine | null {
  try { const m = JSON.parse(localStorage.getItem(mineKey(town)) ?? "null"); return m?.code && m?.key ? m : null; } catch { return null; }
}
function write(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); return true; } catch { return false; }
}

export function Invite() {
  const { w } = useWords();
  const { lang } = useLang();
  const { town } = useOoru();
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  const [mine, setMine] = useState(() => read(town.slug));
  const [asking, setAsking] = useState(false);
  useTitle(w("Invite neighbours", "ఇరుగుపొరుగును ఆహ్వానించండి", "ನೆರೆಹೊರೆಯವರನ್ನು ಆಹ್ವಾನಿಸಿ"));
  const headers = { "X-Invite-Key": mine?.key ?? "" };
  const q = useQuery({ queryKey: ["invite", mine?.code], enabled: !!mine, retry: false,
    queryFn: () => request<{ used: number; created_on: string }>(`/invites/${mine!.code}`, { headers }) });
  const gone = q.error instanceof ApiError && q.error.status === 404;
  const make = useMutation({ mutationFn: () => request<Mine>("/invites", { method: "POST" }),
    onSuccess: (m) => { write(mineKey(town.slug), JSON.stringify(m)); setMine(m); } });
  const forget = () => { write(mineKey(town.slug), null); setMine(null); setAsking(false); };
  const remove = useMutation({ mutationFn: () => request(`/invites/${mine!.code}`, { method: "DELETE", headers }),
    onSuccess: forget, onError: (e) => { if (e instanceof ApiError && e.status === 404) forget(); } });
  const failed = w("That didn't work. Check your internet and try again.", "అది జరగలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.", "ಅದು ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.");
  return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 20, paddingBottom: 40 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{w("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {w("Invite neighbours", "ఇరుగుపొరుగును ఆహ్వానించండి", "ನೆರೆಹೊರೆಯವರನ್ನು ಆಹ್ವಾನಿಸಿ")}</nav>
      <h1>{w(`Invite neighbours to ${name}'s guide`, `${name} గైడ్‌కు ఇరుగుపొరుగును ఆహ్వానించండి`, `${name} ಮಾರ್ಗದರ್ಶಿಗೆ ನೆರೆಹೊರೆಯವರನ್ನು ಆಹ್ವಾನಿಸಿ`)}</h1>
      {!mine || gone ? (
        <div className="panel panel-mist">
          {gone && <p className="mt-0">{w("Your old link was deleted because nobody had used it for a long time.", "చాలా కాలం ఎవరూ వాడనందున మీ పాత లింక్ తొలగించబడింది.", "ಬಹಳ ಕಾಲ ಯಾರೂ ಬಳಸದ ಕಾರಣ ನಿಮ್ಮ ಹಳೆಯ ಲಿಂಕ್ ಅಳಿಸಲಾಗಿದೆ.")}</p>}
          <p className="mt-0">{w("Make a link to send to people you know. You'll see how many phones used it.", "తెలిసినవారికి పంపడానికి ఒక లింక్ చేయండి. ఎన్ని ఫోన్లు వాడాయో మీకు కనిపిస్తుంది.", "ಪರಿಚಯದವರಿಗೆ ಕಳುಹಿಸಲು ಲಿಂಕ್ ಮಾಡಿ. ಎಷ್ಟು ಫೋನ್‌ಗಳು ಬಳಸಿದವು ಎಂದು ನಿಮಗೆ ಕಾಣುತ್ತದೆ.")}</p>
          <button type="button" className="btn" disabled={make.isPending} onClick={() => make.mutate()}>{w("Make my invite link", "నా ఆహ్వాన లింక్ చేయండి", "ನನ್ನ ಆಹ್ವಾನ ಲಿಂಕ್ ಮಾಡಿ")}</button>
          {make.isError && <p className="error-box" role="alert">{failed}</p>}
        </div>
      ) : (
        <div className="panel panel-mist">
          <p className="mt-0" data-testid="invite-count" aria-live="polite">
            {q.data ? <><strong className="text-3xl">{q.data.used}</strong> {(q.data.used === 1 ? w("phone used your link", "ఫోన్ మీ లింక్ వాడింది", "ಫೋನ್ ನಿಮ್ಮ ಲಿಂಕ್ ಬಳಸಿದೆ")
              : w("phones used your link", "ఫోన్లు మీ లింక్ వాడాయి", "ಫೋನ್‌ಗಳು ನಿಮ್ಮ ಲಿಂಕ್ ಬಳಸಿವೆ"))}</>
              : q.isError ? w("The count can't be read right now. Your link still works.", "ఇప్పుడు సంఖ్య చూపలేకపోతున్నాం. మీ లింక్ పని చేస్తుంది.", "ಈಗ ಸಂಖ್ಯೆ ತೋರಿಸಲು ಆಗುತ್ತಿಲ್ಲ. ನಿಮ್ಮ ಲಿಂಕ್ ಕೆಲಸ ಮಾಡುತ್ತದೆ.") : "…"}</p>
          <p className="small break-all" data-testid="invite-link">{shareLink(`/invite/${mine.code}`, lang)}</p>
          <ShareButton small={false} path={`/invite/${mine.code}`}
            text={w(`${name} on Mana Ooru: nearby shops, services, buses and notices. Free, no account needed.`, `మన ఊరులో ${name}: దగ్గరి దుకాణాలు, సేవలు, బస్సులు, ప్రకటనలు. ఉచితం, ఖాతా అక్కర్లేదు.`, `ಮನ ಊರಿನಲ್ಲಿ ${name}: ಹತ್ತಿರದ ಅಂಗಡಿ, ಸೇವೆ, ಬಸ್ ಮತ್ತು ಸೂಚನೆಗಳು. ಉಚಿತ, ಖಾತೆ ಬೇಕಿಲ್ಲ.`)} />
          <div className="mt-4">{asking ? <>
            <p>{w("Delete the link and its count? The link will still open the site, but nothing is counted.", "లింక్, సంఖ్య తొలగించాలా? లింక్ సైట్‌ను తెరుస్తుంది, కానీ ఏదీ లెక్కించబడదు.", "ಲಿಂಕ್ ಮತ್ತು ಸಂಖ್ಯೆ ಅಳಿಸಬೇಕೇ? ಲಿಂಕ್ ಸೈಟ್ ತೆರೆಯುತ್ತದೆ, ಆದರೆ ಏನೂ ಎಣಿಸುವುದಿಲ್ಲ.")}</p>
            <div className="btn-row"><button type="button" className="btn btn-small" disabled={remove.isPending} onClick={() => remove.mutate()}>{w("Delete", "తొలగించు", "ಅಳಿಸಿ")}</button>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => setAsking(false)}>{w("Keep it", "ఉంచండి", "ಇರಲಿ")}</button></div></>
            : <button type="button" className="linklike small" onClick={() => setAsking(true)}>{w("Delete my link", "నా లింక్ తొలగించండి", "ನನ್ನ ಲಿಂಕ್ ಅಳಿಸಿ")}</button>}</div>
          {remove.isError && <p className="error-box" role="alert">{failed}</p>}
        </div>)}
      <p className="small muted" style={{ marginTop: 14 }}>🔒 {w("We keep only the link and a number. Not your name, and not who opened it. Only this phone can see the count, and there is no reward.",
        "మేము లింక్, ఒక సంఖ్య మాత్రమే ఉంచుతాం. మీ పేరు గానీ, ఎవరు తెరిచారో గానీ ఉండదు. సంఖ్య ఈ ఫోన్‌లోనే కనిపిస్తుంది, బహుమతి ఏమీ లేదు.",
        "ನಾವು ಲಿಂಕ್ ಮತ್ತು ಒಂದು ಸಂಖ್ಯೆ ಮಾತ್ರ ಇಡುತ್ತೇವೆ. ನಿಮ್ಮ ಹೆಸರಾಗಲಿ, ಯಾರು ತೆರೆದರು ಎಂಬುದಾಗಲಿ ಇಲ್ಲ. ಸಂಖ್ಯೆ ಈ ಫೋನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಕಾಣುತ್ತದೆ, ಬಹುಮಾನ ಇಲ್ಲ.")}{" "}
        <Link to="/privacy">{w("Privacy", "గోప్యత", "ಗೌಪ್ಯತೆ")}</Link></p>
    </div>
  );
}

/** Where an invite link opens. The phone is counted once, and only when its owner taps to go on. */
export function Invited() {
  const { w } = useWords();
  const { lang } = useLang();
  const { town } = useOoru();
  const { code = "" } = useParams();
  const go = useNavigate();
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  const own = read(town.slug)?.code === code;
  const [before] = useState(() => { try { return localStorage.getItem(usedKey(town.slug)) !== null; } catch { return true; } });
  const counts = !own && !before && /^[0-9a-f]{12}$/.test(code);
  useTitle(w("You're invited", "మీకు ఆహ్వానం", "ನಿಮಗೆ ಆಹ್ವಾನ"));
  const start = () => {
    if (counts && write(usedKey(town.slug), "1")) request(`/invites/${code}/use`, { method: "POST" }).catch(() => undefined);
    go("/");
  };
  return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 32, paddingBottom: 48 }}>
      <h1>💌 {w(`A neighbour invited you to ${name}'s guide`, `${name} గైడ్‌కు మీ ఇరుగుపొరుగు ఆహ్వానించారు`, `${name} ಮಾರ್ಗದರ್ಶಿಗೆ ನೆರೆಹೊರೆಯವರು ನಿಮ್ಮನ್ನು ಆಹ್ವಾನಿಸಿದ್ದಾರೆ`)}</h1>
      <p>{w("Nearby shops, services, buses and notices in one place. Free, no account needed.", "దగ్గరి దుకాణాలు, సేవలు, బస్సులు, ప్రకటనలు ఒకే చోట. ఉచితం, ఖాతా అక్కర్లేదు.", "ಹತ್ತಿರದ ಅಂಗಡಿ, ಸೇವೆ, ಬಸ್ ಮತ್ತು ಸೂಚನೆಗಳು ಒಂದೇ ಕಡೆ. ಉಚಿತ, ಖಾತೆ ಬೇಕಿಲ್ಲ.")}</p>
      <button type="button" className="btn" onClick={start}>{w(`Open ${name}`, `${name} తెరవండి`, `${name} ತೆರೆಯಿರಿ`)} →</button>
      {own ? <p className="small" style={{ marginTop: 14 }}><Link to="/invite">{w("This is your own link. See its count →", "ఇది మీ సొంత లింక్. సంఖ్య చూడండి →", "ಇದು ನಿಮ್ಮದೇ ಲಿಂಕ್. ಸಂಖ್ಯೆ ನೋಡಿ →")}</Link></p>
        : counts && <p className="small muted" style={{ marginTop: 14 }} data-testid="invite-note">🔒 {w("When you tap, the person who invited you sees one more phone in their count. Nothing about you is sent.",
          "మీరు నొక్కితే, ఆహ్వానించినవారి సంఖ్యలో ఒక ఫోన్ పెరుగుతుంది. మీ గురించి ఏమీ పంపబడదు.",
          "ನೀವು ಒತ್ತಿದಾಗ, ಆಹ್ವಾನಿಸಿದವರ ಸಂಖ್ಯೆಯಲ್ಲಿ ಒಂದು ಫೋನ್ ಹೆಚ್ಚಾಗುತ್ತದೆ. ನಿಮ್ಮ ಬಗ್ಗೆ ಏನೂ ಕಳುಹಿಸುವುದಿಲ್ಲ.")}{" "}
          <Link to="/">{w("Go on without being counted", "లెక్కించకుండా వెళ్ళండి", "ಎಣಿಸದೆ ಮುಂದುವರಿಯಿರಿ")}</Link></p>}
    </div>
  );
}
