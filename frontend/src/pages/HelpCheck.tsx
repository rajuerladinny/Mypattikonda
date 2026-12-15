import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { contestDevice } from "../components/contest";
import { ApartmentChecks } from "../components/ApartmentChecks";
import { AddApartment, AddShop } from "../components/AddPlace";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

export interface CheckPlace {
  id: number; name_en: string; name_te: string | null; address: string | null; locality: string | null;
  category: { slug: string; name_en: string; name_te: string | null };
  latitude: number | null; longitude: number | null; map_url: string | null; landmark: string | null; added_by_resident: boolean; yes: number; no: number;
}
export interface HelpCheckData { places: CheckPlace[]; waiting: number; confirmed_this_week: number; needed: number; credit: string }

export const helpCheck = () => request<HelpCheckData>("/help-check", { params: { device: contestDevice() } });

function useSay() {
  const { lang, pick } = useLang();
  return (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
}

/** Home card: shown only while there are places waiting for residents to check. */
export function HelpCheckCard() {
  const say = useSay();
  const q = useQuery({ queryKey: ["help-check"], queryFn: helpCheck, staleTime: 5 * 60_000, retry: false });
  if (!q.data || q.data.waiting === 0 || q.data.places.length === 0) return null;
  return (
    <Link to="/help-check" className="panel help-check-card">
      <span aria-hidden="true" style={{ fontSize: "1.75rem" }}>🧐</span>
      <span>
        <strong>{say("Help check your town", "మీ ఊరిని సరిచూడడంలో సాయం చేయండి", "ನಿಮ್ಮ ಊರನ್ನು ಪರಿಶೀಲಿಸಲು ಸಹಾಯ ಮಾಡಿ")}</strong>
        <span className="small muted" style={{ display: "block" }}>
          {say(`${q.data.waiting} places from the map are waiting. Is "${q.data.places[0].name_en}" really there?`,
            `మ్యాప్ నుండి ${q.data.waiting} స్థలాలు ఎదురుచూస్తున్నాయి. "${q.data.places[0].name_te ?? q.data.places[0].name_en}" నిజంగా ఉందా?`,
            `ನಕ್ಷೆಯಿಂದ ${q.data.waiting} ಸ್ಥಳಗಳು ಕಾಯುತ್ತಿವೆ. "${q.data.places[0].name_te ?? q.data.places[0].name_en}" ನಿಜವಾಗಿಯೂ ಇದೆಯೇ?`)}
        </span>
      </span>
      <span aria-hidden="true" className="ml-auto">›</span>
    </Link>
  );
}

export function HelpCheck() {
  const say = useSay();
  const { pick } = useLang();
  const { town } = useOoru();
  const qc = useQueryClient();
  useTitle(say("Help check your town", "మీ ఊరిని సరిచూడండి", "ನಿಮ್ಮ ಊರನ್ನು ಪರಿಶೀಲಿಸಿ"));
  const q = useQuery({ queryKey: ["help-check"], queryFn: helpCheck, retry: false });
  const [done, setDone] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: ({ id, answer }: { id: number; answer: "yes" | "no" }) =>
      request<{ result: string | null; slug: string | null }>(`/help-check/${id}`, { body: { device: contestDevice(), answer } }),
    onSuccess: (r) => {
      setDone((n) => n + 1);
      setLast(r.result === "published" ? say("Thanks! That was the last check it needed, so it's now on the site.", "ధన్యవాదాలు! అదే చివరి నిర్ధారణ, ఇప్పుడు సైట్‌లో ఉంది.", "ಧನ್ಯವಾದ! ಅದೇ ಕೊನೆಯ ದೃಢೀಕರಣ, ಈಗ ಸೈಟ್‌ನಲ್ಲಿದೆ.")
        : r.result === "hidden" ? say("Thanks! Enough people said it isn't there, so it won't be shown.", "ధన్యవాదాలు! అది లేదని తగినంత మంది చెప్పారు, కాబట్టి చూపించం.", "ಧನ್ಯವಾದ! ಅದು ಇಲ್ಲ ಎಂದು ಸಾಕಷ್ಟು ಜನ ಹೇಳಿದರು, ಆದ್ದರಿಂದ ತೋರಿಸುವುದಿಲ್ಲ.")
          : say("Thanks! Your answer is counted.", "ధన్యవాదాలు! మీ జవాబు లెక్కించబడింది.", "ಧನ್ಯವಾದ! ನಿಮ್ಮ ಉತ್ತರ ಎಣಿಕೆಯಾಗಿದೆ."));
      qc.invalidateQueries({ queryKey: ["help-check"] });
    },
  });
  const p = q.data?.places[0];
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {say("Help check", "సరిచూడండి", "ಪರಿಶೀಲಿಸಿ")}</nav>
      <h1>{say(`Help check ${town.name_en}`, `${town.name_te}ను సరిచూడండి`, `${town.name_te} ಪರಿಶೀಲಿಸಿ`)}</h1>
      <p>{say(`These places are on OpenStreetMap, the free world map. Before we show them, people who live here tell us if they're really there. When ${q.data?.needed ?? 3} people agree, a place goes on the site by itself.`,
        `ఈ స్థలాలు ఉచిత ప్రపంచ పటం OpenStreetMap‌లో ఉన్నాయి. చూపించే ముందు, ఇక్కడ నివసించే వారు అవి నిజంగా ఉన్నాయో చెబుతారు. ${q.data?.needed ?? 3} మంది ఒప్పుకుంటే, స్థలం తనంతట తానే సైట్‌లోకి వస్తుంది.`,
        `ಈ ಸ್ಥಳಗಳು ಉಚಿತ ವಿಶ್ವ ನಕ್ಷೆ OpenStreetMap‌ನಲ್ಲಿವೆ. ತೋರಿಸುವ ಮೊದಲು, ಇಲ್ಲಿ ವಾಸಿಸುವವರು ಅವು ನಿಜವಾಗಿಯೂ ಇವೆಯೇ ಎಂದು ಹೇಳುತ್ತಾರೆ. ${q.data?.needed ?? 3} ಜನ ಒಪ್ಪಿದರೆ, ಸ್ಥಳ ತಾನಾಗಿಯೇ ಸೈಟ್‌ಗೆ ಬರುತ್ತದೆ.`)}</p>
      {q.data && q.data.confirmed_this_week > 0 && (
        <p className="small muted">{say(`${q.data.confirmed_this_week} places confirmed by residents this week.`, `ఈ వారం నివాసితులు ${q.data.confirmed_this_week} స్థలాలను నిర్ధారించారు.`, `ಈ ವಾರ ನಿವಾಸಿಗಳು ${q.data.confirmed_this_week} ಸ್ಥಳಗಳನ್ನು ದೃಢಪಡಿಸಿದ್ದಾರೆ.`)}</p>
      )}
      {town.slug === "bengaluru" && <AddApartment />}
      {town.slug === "bengaluru" && <AddShop />}
      {town.slug === "bengaluru" && <ApartmentChecks />}
      {last && <p className="notice notice-info" role="status">{last}{done > 1 ? ` (${done})` : ""}</p>}
      {q.isLoading && <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />}
      {q.data && !p && (
        <p className="panel panel-mist">{say("Nothing to check right now. Thank you! New places from the map come in every week.", "ఇప్పుడు సరిచూడాల్సినవి లేవు. ధన్యవాదాలు! ప్రతి వారం మ్యాప్ నుండి కొత్తవి వస్తాయి.", "ಈಗ ಪರಿಶೀಲಿಸಲು ಏನೂ ಇಲ್ಲ. ಧನ್ಯವಾದ! ಪ್ರತಿ ವಾರ ನಕ್ಷೆಯಿಂದ ಹೊಸವು ಬರುತ್ತವೆ.")}</p>
      )}
      {p && (
        <article className="panel help-check" aria-live="polite">
          <p className="topic">{pick(p.category.name_en, p.category.name_te)}</p>
          <h2 style={{ margin: "4px 0" }}>{pick(p.name_en, p.name_te)}</h2>
          {(p.landmark || p.address || p.locality) && <p className="muted" style={{ margin: 0 }}>{[p.landmark, p.address ?? p.locality].filter(Boolean).join(", ")}</p>}
          {p.added_by_resident && <p className="small muted" style={{ margin: "4px 0 0" }}>👤 {say("Added by a resident", "ఒక నివాసి చేర్చారు", "ಒಬ್ಬ ನಿವಾಸಿ ಸೇರಿಸಿದ್ದಾರೆ")}</p>}
          {p.map_url ? <p className="small" style={{ margin: "8px 0 16px" }}><a href={p.map_url} target="_blank" rel="noopener noreferrer">🗺️ {say("See where it is on the map", "మ్యాప్‌లో ఎక్కడుందో చూడండి", "ನಕ್ಷೆಯಲ್ಲಿ ಎಲ್ಲಿದೆ ನೋಡಿ")}</a></p> : <div style={{ height: 12 }} />}
          <p style={{ fontWeight: 600 }}>{say("Is it really there, and still open?", "ఇది నిజంగా ఉందా, ఇంకా తెరిచి ఉందా?", "ಇದು ನಿಜವಾಗಿಯೂ ಇದೆಯೇ, ಇನ್ನೂ ತೆರೆದಿದೆಯೇ?")}</p>
          <div className="btn-row">
            <button className="btn" disabled={m.isPending} onClick={() => m.mutate({ id: p.id, answer: "yes" })}>✅ {say("Yes, it's there", "అవును, ఉంది", "ಹೌದು, ಇದೆ")}</button>
            <button className="btn btn-secondary" disabled={m.isPending} onClick={() => m.mutate({ id: p.id, answer: "no" })}>❌ {say("No, closed or not there", "లేదు, మూసేశారు లేదా లేదు", "ಇಲ್ಲ, ಮುಚ್ಚಿದೆ ಅಥವಾ ಇಲ್ಲ")}</button>
            <button className="btn btn-quiet" onClick={() => qc.setQueryData<HelpCheckData>(["help-check"], (d) => d && { ...d, places: d.places.slice(1) })}>
              {say("I don't know, skip", "తెలియదు, వదిలేయండి", "ಗೊತ್ತಿಲ್ಲ, ಬಿಡಿ")}</button>
          </div>
          {m.isError && <p className="small" role="alert">{(m.error as Error).message}</p>}
        </article>
      )}
      <p className="panel panel-mist" style={{ marginTop: 16 }}>{say("Is a shop or service missing from the site?", "సైట్‌లో ఏదైనా దుకాణం, సేవ లేదా?", "ಸೈಟ್‌ನಲ್ಲಿ ಯಾವುದಾದರೂ ಅಂಗಡಿ, ಸೇವೆ ಇಲ್ಲವೇ?")} <Link to="/add-place">{say("Add it", "చేర్చండి", "ಸೇರಿಸಿ")}</Link></p>
      <p className="small muted" style={{ marginTop: 16 }}>{q.data?.credit} · {say("Phone numbers from the map are shown with their source; tell us if one is wrong.", "మ్యాప్ నుండి వచ్చిన ఫోన్ నంబర్లు మూలంతో చూపిస్తాం; తప్పైతే చెప్పండి.", "ನಕ್ಷೆಯಿಂದ ಬಂದ ಫೋನ್ ಸಂಖ್ಯೆಗಳನ್ನು ಮೂಲದೊಂದಿಗೆ ತೋರಿಸುತ್ತೇವೆ; ತಪ್ಪಾಗಿದ್ದರೆ ತಿಳಿಸಿ.")}</p>
    </div>
  );
}
