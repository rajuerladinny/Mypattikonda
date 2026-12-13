/* Ask the directory (Kodigehalli pilot, M9): "Which supermarket is open near me?" in English, Kannada,
 * Telugu or Hindi. The server matches words to filters and answers from checked listings only, so this box
 * never shows anything that isn't in a listing. It shows which filters it understood and offers a wider
 * search; when nothing matches it says so, with a clearly labelled external search. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, request, type PlaceCard as Card } from "../api";
import { useLang } from "../i18n";
import { DirectoryFallback } from "./DirectoryFallback";
import { PlaceCard } from "./PlaceCard";

interface Rental { id: number; title: string; bedrooms: number | null; price_rupees: number; locality: string | null; area: string | null; updated: string | null }
interface Answer {
  filters: string[]; understood: boolean; notes: string[]; kind?: "rentals";
  point: { lat: number; lng: number; from: string } | null;
  items: (Card | Rental)[]; total: number; unknown_hours: Card[];
  wider?: { radius_km: number | null; drop_open_now: boolean } | null;
}

const EXAMPLES: [string, string, string][] = [  // en, kn, te
  ["Which supermarket is open near me?", "ನನ್ನ ಹತ್ತಿರ ಯಾವ ಸೂಪರ್ ಮಾರ್ಕೆಟ್ ಈಗ ತೆರೆದಿದೆ?", "నా దగ్గర ఏ సూపర్ మార్కెట్ ఇప్పుడు తెరిచి ఉంది?"],
  ["Find a bike mechanic within 2 km", "2 ಕಿಮೀ ಒಳಗೆ ಬೈಕ್ ಮೆಕ್ಯಾನಿಕ್", "2 కిమీ లోపల బైక్ మెకానిక్"],
  ["Which vegetable shops deliver here?", "ಯಾವ ತರಕಾರಿ ಅಂಗಡಿಗಳು ಇಲ್ಲಿಗೆ ಡೆಲಿವರಿ ಮಾಡುತ್ತವೆ?", "ఏ కూరగాయల షాపులు ఇక్కడికి డెలివరీ చేస్తాయి?"],
  ["Where can I walk for dinner?", "ಊಟಕ್ಕೆ ನಡೆದು ಎಲ್ಲಿಗೆ ಹೋಗಬಹುದು?", "డిన్నర్ కోసం నడిచి ఎక్కడికి వెళ్ళవచ్చు?"],
];

export function AskDirectory({ area, lat, lng }: { area?: string; lat?: number; lng?: number }) {
  const { lang, pick } = useLang();
  const say = (en: string, kn: string, te: string) => (lang === "kn" ? kn : pick(en, te));
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [wider, setWider] = useState(false);
  const cats = useQuery({ queryKey: ["categories", "all"], queryFn: () => api.categories(), staleTime: 10 * 60_000 });
  const q = useQuery({
    queryKey: ["ask-directory", asked, area, lat, lng],
    enabled: asked.length >= 2,
    queryFn: () => request<Answer>("/ask-directory", { params: { q: asked, area, lat, lng } }),
  });
  const catName = (slug: string) => {
    const c = cats.data?.find((x) => x.slug === slug);
    return c ? pick(c.name_en, c.name_te) : slug;
  };
  const chip = (f: string) => {
    const [k, v] = f.split(":");
    if (k === "category") return catName(v);
    if (k === "within_km") return say(`within ${v} km`, `${v} ಕಿಮೀ ಒಳಗೆ`, `${v} కి.మీ. లోపల`);
    if (k === "bedrooms") return `${v} BHK`;
    return ({
      open_now: say("open now", "ಈಗ ತೆರೆದಿದೆ", "ఇప్పుడు తెరిచి ఉంది"),
      delivers: say("delivers to your area", "ನಿಮ್ಮ ಪ್ರದೇಶಕ್ಕೆ ಡೆಲಿವರಿ", "మీ ఏరియాకు డెలివరీ"),
      walk: say("walking distance (straight line)", "ನಡೆಯುವ ದೂರ (ನೇರ ರೇಖೆ)", "నడక దూరం (సరళ రేఖ)"),
      rent: say("for rent", "ಬಾಡಿಗೆಗೆ", "అద్దెకు"),
    } as Record<string, string>)[k] ?? f;
  };
  const ask = (s: string) => { setText(s); setAsked(s.trim()); setWider(false); };
  const a = q.data;
  const places = (a?.kind === "rentals" ? [] : a?.items ?? []) as Card[];
  return (
    <section className="ask-dir panel" aria-labelledby="ask-dir-h">
      <h2 id="ask-dir-h" style={{ marginTop: 0 }}>{say("Ask the directory", "ಡೈರೆಕ್ಟರಿಯನ್ನು ಕೇಳಿ", "డైరెక్టరీని అడగండి")}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{say("Type in English, ಕನ್ನಡ, తెలుగు or हिंदी. Answers come only from checked listings.",
        "English, ಕನ್ನಡ, తెలుగు ಅಥವಾ हिंदी ಯಲ್ಲಿ ಬರೆಯಿರಿ. ಉತ್ತರಗಳು ಪರಿಶೀಲಿಸಿದ ಪಟ್ಟಿಗಳಿಂದ ಮಾತ್ರ.",
        "English, ಕನ್ನಡ, తెలుగు లేదా हिंदी లో అడగండి. జవాబులు తనిఖీ చేసిన లిస్టింగ్‌ల నుండి మాత్రమే.")}</p>
      <form className="ask-dir-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label htmlFor="ask-dir-q" className="sr-only">{say("Your question", "ನಿಮ್ಮ ಪ್ರಶ್ನೆ", "మీ ప్రశ్న")}</label>
        <input id="ask-dir-q" className="input" value={text} maxLength={200} onChange={(e) => setText(e.target.value)}
          placeholder={say(EXAMPLES[0][0], EXAMPLES[0][1], EXAMPLES[0][2])} />
        <button className="btn" disabled={text.trim().length < 2}>{say("Ask", "ಕೇಳಿ", "అడగండి")}</button>
      </form>
      {!asked && <div className="chips" style={{ marginTop: 8 }}>
        {EXAMPLES.slice(1).map((ex) => { const s = say(ex[0], ex[1], ex[2]); return <button key={s} type="button" className="chip" onClick={() => ask(s)}>{s}</button>; })}
      </div>}
      {q.isFetching && <p className="small muted" role="status">{say("Looking…", "ಹುಡುಕುತ್ತಿದೆ…", "వెతుకుతోంది…")}</p>}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {a && !q.isFetching && <div aria-live="polite">
        {!a.understood ? <p>{say("Sorry, I couldn't tell what kind of place you mean. Try a word like supermarket, mechanic, school or restaurant.",
          "ಕ್ಷಮಿಸಿ, ಯಾವ ರೀತಿಯ ಸ್ಥಳ ಎಂದು ತಿಳಿಯಲಿಲ್ಲ. ಸೂಪರ್ ಮಾರ್ಕೆಟ್, ಮೆಕ್ಯಾನಿಕ್, ಶಾಲೆ ಅಥವಾ ಹೋಟೆಲ್ ಎಂದು ಬರೆಯಿರಿ.",
          "క్షమించండి, ఏ రకమైన చోటు అని అర్థం కాలేదు. సూపర్ మార్కెట్, మెకానిక్, స్కూల్ లేదా హోటల్ లాంటి పదం వాడండి.")}</p> : <>
          <p className="small" style={{ marginBottom: 4 }}>{say("Showing", "ತೋರಿಸುತ್ತಿರುವುದು", "చూపిస్తున్నవి")}: {a.filters.map((f) => <span key={f} className="tag" style={{ marginInlineEnd: 4 }}>{chip(f)}</span>)}</p>
          {a.notes.includes("approximate_category") && <p>{say("Closest spelling match. Check the category above.", "ಹತ್ತಿರದ ಪದ ಹೊಂದಾಣಿಕೆ. ಮೇಲಿನ ವಿಭಾಗ ಪರಿಶೀಲಿಸಿ.", "దగ్గరి పదం ఆధారంగా. పైన వర్గాన్ని చూడండి.")}</p>}
          {a.notes.includes("no_point") && <p className="small">{say("To measure distance, choose your area above or use 📍 Near me.", "ದೂರ ಅಳೆಯಲು ಮೇಲೆ ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ ಅಥವಾ 📍 ನನ್ನ ಹತ್ತಿರ ಬಳಸಿ.", "దూరం కొలవడానికి పైన మీ ఏరియా ఎంచుకోండి లేదా 📍 నా దగ్గర వాడండి.")}</p>}
          {a.notes.includes("delivers_needs_area") && <p className="small">{say("Choose your area to see who delivers there.", "ಯಾರು ಡೆಲಿವರಿ ಮಾಡುತ್ತಾರೆ ಎಂದು ನೋಡಲು ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ.", "ఎవరు డెలివరీ చేస్తారో చూడటానికి మీ ఏరియా ఎంచుకోండి.")}</p>}
          {a.filters.includes("walk") && <p className="small muted">{say("Distances are straight-line, not walking routes. Open directions on each listing before you set out.", "ದೂರಗಳು ನೇರ ರೇಖೆಯವು, ನಡೆಯುವ ದಾರಿ ಅಲ್ಲ. ಹೊರಡುವ ಮೊದಲು ಪ್ರತಿ ಪಟ್ಟಿಯಲ್ಲಿ ದಾರಿ ನೋಡಿ.", "దూరాలు సరళ రేఖలో, నడిచే దారి కాదు. బయలుదేరే ముందు ప్రతి లిస్టింగ్‌లో దారి చూడండి.")}</p>}
          {a.kind === "rentals" ? <Rentals a={a} say={say} /> : <>
            {places.length > 0 && <ul className="cards-grid" style={{ marginTop: 8 }}>{places.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>}
            {a.total === 0 && <p><strong>{say("No checked listings match all of these yet.", "ಇವೆಲ್ಲಕ್ಕೂ ಹೊಂದುವ ಪರಿಶೀಲಿಸಿದ ಪಟ್ಟಿಗಳು ಇನ್ನೂ ಇಲ್ಲ.", "వీటన్నిటికీ సరిపోయే తనిఖీ చేసిన లిస్టింగ్‌లు ఇంకా లేవు.")}</strong></p>}
            {a.unknown_hours.length > 0 && <details style={{ marginTop: 8 }}>
              <summary className="small">{say(`${a.unknown_hours.length} more with unknown opening hours`, `ತೆರೆಯುವ ಸಮಯ ಗೊತ್ತಿಲ್ಲದ ಇನ್ನೂ ${a.unknown_hours.length}`, `తెరిచే సమయం తెలియని మరో ${a.unknown_hours.length}`)}</summary>
              <p className="small muted">{say("We don't know if these are open now. Call before going.", "ಇವು ಈಗ ತೆರೆದಿವೆಯೇ ಎಂದು ಗೊತ್ತಿಲ್ಲ. ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ.", "ఇవి ఇప్పుడు తెరిచి ఉన్నాయో తెలియదు. వెళ్లే ముందు ఫోన్ చేయండి.")}</p>
              <ul className="cards-grid">{a.unknown_hours.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
            </details>}
            {a.wider && !wider && <button type="button" className="btn btn-quiet btn-small" style={{ marginTop: 8 }} onClick={() => {
              const words = [asked.replace(/\d+(\.\d+)?\s*(km|kms|ಕಿಮೀ|కిమీ|किमी)/gi, "")];
              if (a.wider?.radius_km) words.push(`${a.wider.radius_km} km`);
              let next = words.join(" ");
              if (a.wider?.drop_open_now) next = next.replace(/\b(open|now)\b|ತೆರೆದ\S*|ಈಗ|తెరిచి|ఇప్పుడు|खुल\S*|अभी/gi, "");
              setWider(true); setText(next.trim()); setAsked(next.trim());
            }}>{say("Search wider", "ಇನ್ನಷ್ಟು ವಿಸ್ತಾರವಾಗಿ ಹುಡುಕಿ", "ఇంకా విస్తృతంగా వెతకండి")}</button>}
            {a.total === 0 && a.filters.find((f) => f.startsWith("category:")) && <DirectoryFallback category={catName(a.filters.find((f) => f.startsWith("category:"))!.split(":")[1])} />}
          </>}
          <p className="small" style={{ marginBottom: 0 }}>{say("Missing a place?", "ಸ್ಥಳ ಕಾಣುತ್ತಿಲ್ಲವೇ?", "చోటు కనిపించలేదా?")} <Link to="/add-place">{say("Suggest it", "ಸೂಚಿಸಿ", "సూచించండి")}</Link></p>
        </>}
      </div>}
    </section>
  );
}

function Rentals({ a, say }: { a: Answer; say: (en: string, kn: string, te: string) => string }) {
  const rows = a.items as Rental[];
  if (!rows.length) return <p><strong>{say("No approved rental listings match yet.", "ಹೊಂದುವ ಅನುಮೋದಿತ ಬಾಡಿಗೆ ಪಟ್ಟಿಗಳು ಇನ್ನೂ ಇಲ್ಲ.", "సరిపోయే ఆమోదించిన అద్దె లిస్టింగ్‌లు ఇంకా లేవు.")}</strong>{" "}
    <Link to="/property/post">{say("Post a rental", "ಬಾಡಿಗೆ ಪೋಸ್ಟ್ ಮಾಡಿ", "అద్దె పోస్ట్ చేయండి")}</Link></p>;
  return <ul className="plain-list">{rows.map((r) => <li key={r.id}>
    <Link to={`/property/${r.id}`}><strong>{r.title}</strong></Link> · ₹{r.price_rupees.toLocaleString("en-IN")}
    <span className="small muted"> · {[r.locality, r.area].filter(Boolean).join(", ")}{r.updated ? ` · ${say("updated", "ನವೀಕರಿಸಿದ್ದು", "నవీకరించింది")} ${r.updated}` : ""}</span>
  </li>)}</ul>;
}
