import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../api";
import { contestDevice } from "./contest";
import { waLink } from "./DigestText";
import { useLang } from "../i18n";
import { ANCHOR, CITY_CENTRE, HERE_ID, HERE_MAX_KM, hasChosenStart, isAway, metresBetween, saveHere, useFreshHere, useMyApartment } from "./myApartment";
import { thisPageLink } from "./shareLink";

/* "Location first" for the Kodigehalli guide. On a first visit it offers to measure from where the phone is.
   Inside the area the lists re-measure from the phone (the same "Use my location" as My apartment; places without
   a checked position keep their Sowmya Sankalp distance). Outside it, it says how far away the phone is and lets
   the resident ask for their area: only the area's name is sent, never the position, which stays on the phone. */

const STATE_KEY = "mana-ooru-locate:bengaluru";
type Saved = { step: "here" | "apartment" | "browsing" } | { step: "outside"; km: number } | { step: "asked"; km: number; area: string };
type Areas = { areas: { name: string; count: number }[]; kept_days?: number };

function load(): Saved | null {
  try { return JSON.parse(localStorage.getItem(STATE_KEY) ?? "null") as Saved | null; } catch { return null; }
}
function store(s: Saved | null) {
  try { if (s) localStorage.setItem(STATE_KEY, JSON.stringify(s)); else localStorage.removeItem(STATE_KEY); } catch { /* private mode */ }
}

export function LocationFirst() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const [home, choose] = useMyApartment();
  const [saved, setSaved] = useState<Saved | null>(() => load());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [area, setArea] = useState("");
  const [fresh, setFresh] = useState(false); // asked during this visit: show the thank-you in full
  useFreshHere(home, !saved || saved.step === "here");
  const set = (s: Saved | null) => { store(s); setSaved(s); };
  const outside = saved?.step === "outside" || saved?.step === "asked";
  const top = useQuery({ queryKey: ["area-requests"], queryFn: () => request<Areas>("/area-requests"), enabled: outside, staleTime: 60_000, retry: false });
  const ask = useMutation({
    mutationFn: (name: string) => request<{ name: string; count: number } & Areas>("/area-requests", { body: { device: contestDevice(), name } }),
    onSuccess: (r) => { if (saved && "km" in saved) set({ step: "asked", km: saved.km, area: r.name }); setFresh(true); void top.refetch(); },
  });

  // Someone who picks an apartment in the lists has answered the question too.
  // So has someone who shared their location on the home page.
  useEffect(() => {
    if (!hasChosenStart()) return;
    if (home.id === HERE_ID ? saved?.step !== "here" && saved?.step !== "apartment" : !saved) set({ step: home.id === HERE_ID ? "here" : "apartment" });
  }, [home.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    if (!("geolocation" in navigator)) { setError(say("This phone can't share its location. Pick your apartment instead.", "ఈ ఫోన్ స్థానాన్ని పంచుకోలేదు. బదులుగా మీ అపార్ట్‌మెంట్‌ను ఎంచుకోండి.", "ಈ ಫೋನ್ ಸ್ಥಳ ಹಂಚಿಕೊಳ್ಳಲು ಆಗದು. ಬದಲಿಗೆ ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆರಿಸಿ.")); return; }
    setBusy(true); setError("");
    navigator.geolocation.getCurrentPosition((p) => {
      setBusy(false);
      const { latitude: lat, longitude: lon } = p.coords;
      if (saveHere(lat, lon)) set({ step: "here" });
      else set({ step: "outside", km: Math.max(1, Math.round(metresBetween(CITY_CENTRE, { lat, lon }) / 1000)) });
    }, () => {
      setBusy(false);
      setError(say("Location is off for this site. Allow it and tap again, or pick your apartment.", "ఈ సైట్‌కు స్థానం ఆఫ్‌లో ఉంది. అనుమతించి మళ్లీ నొక్కండి, లేదా మీ అపార్ట్‌మెంట్‌ను ఎంచుకోండి.", "ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಆಫ್ ಆಗಿದೆ. ಅನುಮತಿಸಿ ಮತ್ತೆ ಒತ್ತಿ, ಅಥವಾ ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆರಿಸಿ."));
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 });
  };
  const pickApartment = () => {
    set({ step: "apartment" });
    // Open the "Measure distances from…" sheet of the page's green top block.
    setTimeout(() => (document.querySelector('[data-testid="start-change"]') as HTMLButtonElement | null)?.click(), 0);
  };
  const restart = () => { if (home.id === HERE_ID) choose(ANCHOR.id); setFresh(false); set(null); };

  if (saved?.step === "apartment") return null;

  if (!saved) return (
    <section className="locate-card locate-first" data-testid="locate-first" aria-labelledby="locate-title">
      <div className="locate-head">
        <Radar />
        <div>
          <span className="locate-eyebrow">{say("Bengaluru", "బెంగళూరు", "ಬೆಂಗಳೂರು")}</span>
          <h2 id="locate-title">{say("Find shops and services near you", "మీ దగ్గర దుకాణాలు, సేవలు చూడండి", "ನಿಮ್ಮ ಹತ್ತಿರದ ಅಂಗಡಿ ಮತ್ತು ಸೇವೆಗಳು")}</h2>
        </div>
      </div>
      <p className="locate-lead">{say("Choose where distances start. Every list below re-sorts from there.", "దూరాలు ఎక్కడి నుంచి మొదలవ్వాలో ఎంచుకోండి. కింది జాబితాలన్నీ అక్కడి నుంచి సర్దుకుంటాయి.", "ದೂರ ಎಲ್ಲಿಂದ ಆರಂಭವಾಗಬೇಕು ಎಂದು ಆರಿಸಿ. ಕೆಳಗಿನ ಎಲ್ಲಾ ಪಟ್ಟಿಗಳು ಅಲ್ಲಿಂದ ಜೋಡಣೆಯಾಗುತ್ತವೆ.")}</p>
      <div className="locate-choices">
        <button type="button" className="locate-tile locate-tile-main" disabled={busy} aria-busy={busy} onClick={locate} data-testid="locate-use">
          <span className="locate-ico" aria-hidden="true">{busy ? <span className="locate-spin" /> : <Crosshair />}</span>
          <span className="locate-tile-text">
            <b>{busy ? say("Finding you…", "వెతుకుతున్నాం…", "ಹುಡುಕಲಾಗುತ್ತಿದೆ…") : say("Use my location", "నా స్థానం వాడండి", "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ")}</b>
            <small>{say("Distances from where you stand", "మీరు ఉన్న చోటు నుంచి దూరాలు", "ನೀವು ಇರುವಲ್ಲಿಂದ ದೂರ")}</small>
          </span>
          <span className="locate-arrow" aria-hidden="true">→</span>
        </button>
        <button type="button" className="locate-tile" onClick={pickApartment} data-testid="locate-apartment">
          <span className="locate-ico" aria-hidden="true"><Building /></span>
          <span className="locate-tile-text">
            <b>{say("Choose my area or apartment", "నా ప్రాంతం లేదా అపార్ట్‌మెంట్ ఎంచుకుంటాను", "ನನ್ನ ಪ್ರದೇಶ ಅಥವಾ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಆರಿಸುತ್ತೇನೆ")}</b>
            <small>{say("Hoodi, Whitefield, Indiranagar… or your home's gate", "హూడి, వైట్‌ఫీల్డ్, ఇందిరానగర్… లేదా మీ ఇంటి గేటు", "ಹೂಡಿ, ವೈಟ್‌ಫೀಲ್ಡ್, ಇಂದಿರಾನಗರ… ಅಥವಾ ನಿಮ್ಮ ಮನೆಯ ಗೇಟು")}</small>
          </span>
          <span className="locate-arrow" aria-hidden="true">→</span>
        </button>
      </div>
      {error && <p className="locate-error" role="alert">{error}</p>}
      <ul className="locate-trust">
        <li><Lock />{say("Used only to find places near you", "మీ దగ్గరి చోట్లు చూపడానికే వాడతాం", "ನಿಮ್ಮ ಹತ್ತಿರದ ಸ್ಥಳ ಹುಡುಕಲು ಮಾತ್ರ")}</li>
        <li><Ring />{say("Anywhere in Bengaluru", "బెంగళూరులో ఎక్కడైనా", "ಬೆಂಗಳೂರಿನ ಎಲ್ಲಿಯಾದರೂ")}</li>
        <li><Check />{say("No sign-in", "లాగిన్ అక్కర్లేదు", "ಲಾಗಿನ್ ಬೇಡ")}</li>
      </ul>
      <p className="locate-note">{say("Your location isn't linked to you. Kodigehalli has a hand-checked list; the rest of Bengaluru comes from open map data.",
        "మీ స్థానాన్ని మీ పేరుతో ముడిపెట్టం. కొడిగేహళ్లికి చేతితో చూసిన జాబితా ఉంది; మిగతా బెంగళూరు ఓపెన్ మ్యాప్ డేటా నుంచి.",
        "ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ನಿಮ್ಮ ಹೆಸರಿಗೆ ಜೋಡಿಸುವುದಿಲ್ಲ. ಕೊಡಿಗೇಹಳ್ಳಿಗೆ ಕೈಯಿಂದ ಪರಿಶೀಲಿಸಿದ ಪಟ್ಟಿ ಇದೆ; ಉಳಿದ ಬೆಂಗಳೂರು ಮುಕ್ತ ನಕ್ಷೆ ಮಾಹಿತಿಯಿಂದ.")}</p>
    </section>);

  if (saved.step === "here") return home.id === HERE_ID ? (
    <div className="locate-strip locate-live" data-testid="locate-here" role="status">
      <span className="locate-pulse" aria-hidden="true" />
      <span className="locate-strip-text">
        <strong>{say("Around you", "మీ చుట్టూ", "ನಿಮ್ಮ ಸುತ್ತ")} <em>{say("Live", "ప్రత్యక్షం", "ಲೈವ್")}</em></strong>
        <span>{isAway(home) ? say("Distances start from your phone's location. Places come from Bengaluru-wide open map data.", "దూరాలు మీ ఫోన్ స్థానం నుంచి. చోట్లు బెంగళూరు ఓపెన్ మ్యాప్ డేటా నుంచి.", "ದೂರಗಳು ನಿಮ್ಮ ಫೋನ್ ಸ್ಥಳದಿಂದ. ಸ್ಥಳಗಳು ಬೆಂಗಳೂರಿನಾದ್ಯಂತದ ಮುಕ್ತ ನಕ್ಷೆ ಮಾಹಿತಿಯಿಂದ.") : say(`Distances start from your phone's location (within ${HERE_MAX_KM} km of Sowmya Sankalp). Places not on the map yet measure from Sowmya Sankalp.`,
          `దూరాలు మీ ఫోన్ స్థానం నుంచి మొదలవుతాయి. మ్యాప్‌లో ఇంకా గుర్తించని చోట్లు సౌమ్య సంకల్ప్ నుంచి కొలుస్తాం.`,
          `ದೂರಗಳು ನಿಮ್ಮ ಫೋನ್ ಸ್ಥಳದಿಂದ ಆರಂಭ. ನಕ್ಷೆಯಲ್ಲಿ ಇನ್ನೂ ಗುರುತಿಸದ ಸ್ಥಳಗಳನ್ನು ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಅಳೆಯಲಾಗುತ್ತದೆ.`)}</span>
      </span>
      <button type="button" className="locate-chip" onClick={restart}>{say("Change", "మార్చండి", "ಬದಲಿಸಿ")}</button>
    </div>) : null;

  if (saved.step === "browsing") return (
    <div className="locate-strip" data-testid="locate-browsing">
      <span className="locate-strip-ico" aria-hidden="true"><Ring /></span>
      <span className="locate-strip-text"><span>{say("You're outside Bengaluru for now.", "మీరు ప్రస్తుతం బెంగళూరు బయట ఉన్నారు.", "ನೀವು ಸದ್ಯ ಬೆಂಗಳೂರಿನ ಹೊರಗೆ ಇದ್ದೀರಿ.")}</span></span>
      <button type="button" className="locate-chip" onClick={restart}>{say("Check again", "మళ్లీ చూడండి", "ಮತ್ತೆ ನೋಡಿ")}</button>
    </div>);

  const o = saved as Extract<Saved, { km: number }>; // only the outside steps remain here
  const km = o.km;
  const share = o.step === "asked" ? waLink(say(
    `I asked Mana Ooru to cover ${o.area} — a free local guide with nearby shops, schools and services. Ask for your area too: ${thisPageLink(lang)}`,
    `${o.area}ను కవర్ చేయమని మన ఊరును అడిగాను — దగ్గరి దుకాణాలు, బడులు, సేవలతో ఉచిత స్థానిక గైడ్. మీ ప్రాంతం కోసమూ అడగండి: ${thisPageLink(lang)}`,
    `${o.area} ಸೇರಿಸಲು ನಮ್ಮ ಊರು ಅನ್ನು ಕೇಳಿದ್ದೇನೆ — ಹತ್ತಿರದ ಅಂಗಡಿ, ಶಾಲೆ, ಸೇವೆಗಳ ಉಚಿತ ಸ್ಥಳೀಯ ಮಾರ್ಗದರ್ಶಿ. ನಿಮ್ಮ ಪ್ರದೇಶಕ್ಕೂ ಕೇಳಿ: ${thisPageLink(lang)}`)) : "";
  const areas = top.data?.areas ?? [];
  const most = Math.max(1, ...areas.map((a) => a.count));

  return (
    <section className="locate-card locate-away" data-testid="locate-outside" aria-labelledby="locate-title">
      {o.step === "outside" && <div className="locate-gap" aria-hidden="true">
        <span className="locate-gap-end"><i />{say("You", "మీరు", "ನೀವು")}</span>
        <span className="locate-gap-line"><b>{km} km</b></span>
        <span className="locate-gap-end locate-gap-home"><i />{say("Bengaluru", "బెంగళూరు", "ಬೆಂಗಳೂರು")}</span>
      </div>}
      {o.step === "asked" && fresh && <span className="locate-done" aria-hidden="true"><Check /></span>}
      {o.step === "outside" || fresh ? <>
        <span className="locate-eyebrow">{o.step === "asked" ? say("Thank you", "ధన్యవాదాలు", "ಧನ್ಯವಾದ") : say("Outside our area for now", "ప్రస్తుతానికి మా ప్రాంతం బయట", "ಸದ್ಯಕ್ಕೆ ನಮ್ಮ ಪ್ರದೇಶದ ಹೊರಗೆ")}</span>
        <h2 id="locate-title">{o.step === "asked"
          ? say(`${o.area} is asked for`, `${o.area} కోసం అడిగారు`, `${o.area}ಗೆ ಕೇಳಲಾಗಿದೆ`)
          : say(`You're about ${km} km from Bengaluru`, `మీరు బెంగళూరు నుంచి సుమారు ${km} కి.మీ. దూరంలో ఉన్నారు`, `ನೀವು ಬೆಂಗಳೂರಿನಿಂದ ಸುಮಾರು ${km} ಕಿಮೀ ದೂರದಲ್ಲಿದ್ದೀರಿ`)}</h2>
        <p>{o.step === "asked"
          ? say("Share it with neighbours: the areas most people ask for come next.", "పొరుగువారితో పంచుకోండి: ఎక్కువ మంది అడిగిన ప్రాంతాలు ముందు వస్తాయి.", "ನೆರೆಹೊರೆಯವರೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ: ಹೆಚ್ಚು ಜನ ಕೇಳಿದ ಪ್ರದೇಶಗಳು ಮೊದಲು ಬರುತ್ತವೆ.")
          : say("Mana Ooru covers Bengaluru today. Tell us your town or area and we'll add the places most people ask for.", "మన ఊరు ప్రస్తుతం బెంగళూరును కవర్ చేస్తుంది. మీ ఊరు లేదా ప్రాంతం చెప్పండి, ఎక్కువ మంది అడిగినవి జోడిస్తాం.", "ನಮ್ಮ ಊರು ಇಂದು ಬೆಂಗಳೂರು ಮಾತ್ರ. ನಿಮ್ಮ ಊರು ಅಥವಾ ಪ್ರದೇಶ ತಿಳಿಸಿ, ಹೆಚ್ಚು ಜನ ಕೇಳಿದವನ್ನು ಸೇರಿಸುತ್ತೇವೆ.")}</p>
      </> : <>
        <span className="locate-eyebrow">{say("Outside our area for now", "ప్రస్తుతానికి మా ప్రాంతం బయట", "ಸದ್ಯಕ್ಕೆ ನಮ್ಮ ಪ್ರದೇಶದ ಹೊರಗೆ")}</span>
        <h2 id="locate-title">{say(`You asked for ${o.area}`, `మీరు ${o.area} కోసం అడిగారు`, `ನೀವು ${o.area}ಗೆ ಕೇಳಿದ್ದೀರಿ`)}</h2>
      </>}

      {o.step === "outside" && <form className="locate-ask" onSubmit={(e) => { e.preventDefault(); if (area.trim()) ask.mutate(area.trim()); }}>
        <label htmlFor="locate-area">{say("Your area", "మీ ప్రాంతం", "ನಿಮ್ಮ ಪ್ರದೇಶ")}</label>
        <span className="locate-field"><Search />
        <input id="locate-area" data-testid="locate-area" value={area} maxLength={60} autoComplete="off" onChange={(e) => setArea(e.target.value)}
          placeholder={say("e.g. Whitefield", "ఉదా. వైట్‌ఫీల్డ్", "ಉದಾ. ವೈಟ್‌ಫೀಲ್ಡ್")} /></span>
        {areas.length > 0 && <div className="locate-picks" aria-label={say("Most asked", "ఎక్కువగా అడిగినవి", "ಹೆಚ್ಚು ಕೇಳಿದವು")}>{areas.slice(0, 4).map((a) =>
          <button type="button" key={a.name} onClick={() => setArea(a.name)}>{a.name}</button>)}</div>}
        <button type="submit" className="locate-btn locate-go" disabled={ask.isPending || !area.trim()} data-testid="locate-ask">
          {say("Ask for my area", "నా ప్రాంతం కోసం అడగండి", "ನನ್ನ ಪ್ರದೇಶಕ್ಕೆ ಕೇಳಿ")}</button>
        {ask.isError && <p className="locate-error" role="alert">{(ask.error as Error).message}</p>}
        <p className="locate-note">{say("We count area names only — not your location or who asked.", "మేం ప్రాంతం పేర్లు మాత్రమే లెక్కిస్తాం — మీ స్థానం గానీ ఎవరు అడిగారో గానీ కాదు.", "ನಾವು ಪ್ರದೇಶದ ಹೆಸರುಗಳನ್ನು ಮಾತ್ರ ಎಣಿಸುತ್ತೇವೆ — ನಿಮ್ಮ ಸ್ಥಳ ಅಥವಾ ಯಾರು ಕೇಳಿದರು ಎಂಬುದನ್ನಲ್ಲ.")}</p>
      </form>}

      {o.step === "asked" && <a className="locate-btn locate-main" href={share} target="_blank" rel="noopener noreferrer" data-testid="locate-share">
        <WhatsApp />{say("Ask neighbours on WhatsApp", "వాట్సాప్‌లో పొరుగువారిని అడగండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ನೆರೆಹೊರೆಯವರನ್ನು ಕೇಳಿ")}</a>}

      {o.step === "asked" && areas.length > 0 && <div className="locate-top" data-testid="locate-top">
        <strong>{say("Most asked areas", "ఎక్కువగా అడిగిన ప్రాంతాలు", "ಹೆಚ್ಚು ಕೇಳಿದ ಪ್ರದೇಶಗಳು")}</strong>
        <ol>{areas.slice(0, 5).map((a) => <li key={a.name}><span>{a.name} · {a.count}</span><i style={{ width: `${(100 * a.count) / most}%` }} /></li>)}</ol>
      </div>}

      <button type="button" className="locate-btn locate-alt" onClick={() => { setFresh(false); set({ step: "browsing" }); }} data-testid="locate-browse">
        {say("Meanwhile, look around Kodigehalli →", "అప్పటివరకు కొడిగేహళ్లి చూడండి →", "ಅಲ್ಲಿಯವರೆಗೆ ಕೊಡಿಗೇಹಳ್ಳಿ ನೋಡಿ →")}</button>
    </section>);
}

/* Small inline icons: stroke follows the text colour. */
const svg = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const Crosshair = () => <svg {...svg}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>;
const Building = () => <svg {...svg}><path d="M4 21V5l8-3v19M12 21h8V9l-8-2" /><path d="M7.5 8h1M7.5 12h1M7.5 16h1M15.5 12h1M15.5 16h1" /></svg>;
const Lock = () => <svg {...svg} width={14} height={14}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const Ring = () => <svg {...svg} width={14} height={14}><circle cx="12" cy="12" r="9" strokeDasharray="3 3" /><circle cx="12" cy="12" r="2" fill="currentColor" /></svg>;
const Check = () => <svg {...svg} width={14} height={14} strokeWidth={2.6}><path d="M5 12.5l4.5 4.5L19 7" /></svg>;
const Search = () => <svg {...svg} width={18} height={18}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>;
const WhatsApp = () => <svg {...svg} width={18} height={18}><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /><path d="M9.5 9.5c.3 2 2 3.8 4 4.2l1-1 1.6.8-.4 1.3c-3 .3-6.6-3-6.6-6.1l1.3-.4.8 1.6z" fill="currentColor" stroke="none" /></svg>;

/* The covered circle around the pilot apartment: rings, a sweep and a pulsing centre (static when motion is reduced). */
function Radar() {
  return (
    <svg className="locate-radar" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="locate-glow"><stop offset="0" stopColor="#3fa776" stopOpacity="0.35" /><stop offset="1" stopColor="#3fa776" stopOpacity="0" /></radialGradient>
        <linearGradient id="locate-sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1f7a52" stopOpacity="0" /><stop offset="1" stopColor="#1f7a52" stopOpacity="0.45" /></linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#locate-glow)" />
      <circle cx="50" cy="50" r="46" className="locate-r1" />
      <circle cx="50" cy="50" r="31" className="locate-r2" />
      <circle cx="50" cy="50" r="16" className="locate-r2" />
      <g className="locate-sweep"><path d="M50 50 L50 4 A46 46 0 0 1 89.8 27 Z" fill="url(#locate-sweep)" /></g>
      <circle cx="72" cy="34" r="3" className="locate-dot" />
      <circle cx="30" cy="66" r="2.5" className="locate-dot" />
      <circle cx="64" cy="72" r="2" className="locate-dot" />
      <circle cx="50" cy="50" r="9" className="locate-ping" />
      <circle cx="50" cy="50" r="5.5" className="locate-core" />
    </svg>);
}
