import { appCut, appWords, forApp } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { PlaceCard } from "../api";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { placePath, useTitle } from "../util";

/* "Going to Mantralayam?": a page for pilgrims from Bengaluru and Karnataka who pass through the town on
   the way to Mantralayam. It shows only what the site already knows (the town's own listings, the bus
   timetable and the Mantralayam visit page), in Kannada, English and Telugu. Empty parts are hidden, and
   demo listings are never shown to travellers. */

type L3 = "en" | "kn" | "te";
type T3 = [string, string, string]; // English, Kannada, Telugu
const LANG_KEY = "ptk-route-lang";

const STOPS = forApp<{ key: string; icon: string; cats: string[]; title: T3; hint: T3 }>([
  { key: "food", icon: "🍛", cats: ["restaurants"], title: ["Meals and tiffin", "ಊಟ ಮತ್ತು ತಿಂಡಿ", "భోజనం, టిఫిన్"],
    hint: ["Hotels and tiffin centres in town", "ಊರಿನ ಹೋಟೆಲ್‌ಗಳು ಮತ್ತು ತಿಂಡಿ ಕೇಂದ್ರಗಳು", "ఊరిలోని హోటళ్లు, టిఫిన్ సెంటర్లు"] },
  { key: "fuel", icon: "⛽", cats: ["petrol-bunks"], title: ["Petrol and diesel", "ಪೆಟ್ರೋಲ್ ಮತ್ತು ಡೀಸೆಲ್", "పెట్రోల్, డీజిల్"],
    hint: ["Fill up before the last stretch", "ಕೊನೆಯ ಪ್ರಯಾಣಕ್ಕೆ ಮುಂಚೆ ಇಂಧನ ತುಂಬಿಸಿ", "చివరి దూరానికి ముందు నింపుకోండి"] },
  { key: "atm", icon: "🏧", cats: ["banks-atms"], title: ["Banks and ATMs", "ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ", "బ్యాంకులు, ఏటీఎంలు"],
    hint: ["Cash for offerings and small shops", "ಸೇವೆ ಮತ್ತು ಸಣ್ಣ ಅಂಗಡಿಗಳಿಗೆ ನಗದು", "కానుకలు, చిన్న దుకాణాలకు నగదు"] },
  { key: "health", icon: "🏥", cats: ["hospitals", "pharmacies"], title: ["Hospitals and medicals", "ಆಸ್ಪತ್ರೆ ಮತ್ತು ಮೆಡಿಕಲ್", "ఆసుపత్రులు, మెడికల్స్"],
    hint: ["If someone feels unwell on the way", "ದಾರಿಯಲ್ಲಿ ಯಾರಿಗಾದರೂ ಅಸ್ವಸ್ಥವಾದರೆ", "దారిలో ఎవరికైనా బాగోలేకపోతే"] },
  { key: "stay", icon: "🛏️", cats: ["hotels-lodges"], title: ["Rooms and lodges", "ಕೊಠಡಿ ಮತ್ತು ಲಾಡ್ಜ್", "గదులు, లాడ్జీలు"],
    hint: ["For a night's rest on a long drive", "ದೂರದ ಪ್ರಯಾಣದಲ್ಲಿ ರಾತ್ರಿ ವಿಶ್ರಾಂತಿಗೆ", "దూర ప్రయాణంలో రాత్రి విశ్రాంతికి"] },
]);

const SIGHTS: { to: string; icon: string; title: T3; body: T3 }[] = [
  { to: "/market-prices", icon: "🍅", title: ["The tomato market", "ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆ", "టమాటా మార్కెట్"],
    body: ["One of the big tomato markets of the region, busiest in the morning. See today's prices.",
      "ಈ ಭಾಗದ ದೊಡ್ಡ ಟೊಮೆಟೊ ಮಾರುಕಟ್ಟೆಗಳಲ್ಲಿ ಒಂದು, ಬೆಳಿಗ್ಗೆ ಹೆಚ್ಚು ಚಟುವಟಿಕೆ. ಇಂದಿನ ಬೆಲೆ ನೋಡಿ.",
      "ఈ ప్రాంతంలో పెద్ద టమాటా మార్కెట్లలో ఒకటి, ఉదయం ఎక్కువ సందడి. నేటి ధరలు చూడండి."] },
  { to: "/temples", icon: "🛕", title: ["Temples in town", "ಊರಿನ ದೇವಾಲಯಗಳು", "ఊరిలోని దేవాలయాలు"],
    body: ["Stop for a darshan on the way, with timings where we have them.",
      "ದಾರಿಯಲ್ಲಿ ದರ್ಶನಕ್ಕೆ ನಿಲ್ಲಿ, ಸಮಯ ಲಭ್ಯವಿದ್ದರೆ ಜೊತೆಗಿದೆ.",
      "దారిలో దర్శనానికి ఆగండి, సమయాలు ఉన్నచోట ఇచ్చాం."] },
  { to: "/stories", icon: "📜", title: ["Jonnagiri's Ashoka inscription", "ಜೊನ್ನಗಿರಿಯ ಅಶೋಕ ಶಾಸನ", "జొన్నగిరి అశోకుని శాసనం"],
    body: ["Rock edicts of Emperor Ashoka, more than 2,000 years old, close to town.",
      "ಊರಿನ ಹತ್ತಿರವೇ, 2,000 ವರ್ಷಕ್ಕೂ ಹಳೆಯ ಸಾಮ್ರಾಟ್ ಅಶೋಕನ ಶಿಲಾಶಾಸನಗಳು.",
      "ఊరికి దగ్గరలో, 2,000 ఏళ్లకు పైబడిన అశోక చక్రవర్తి శిలాశాసనాలు."] },
];

const HELP: { tel: string; icon: string; title: T3 }[] = [
  { tel: "112", icon: "🚨", title: ["Police and all emergencies", "ಪೊಲೀಸ್ ಮತ್ತು ಎಲ್ಲಾ ತುರ್ತು", "పోలీసు, అన్ని అత్యవసరాలు"] },
  { tel: "108", icon: "🚑", title: ["Ambulance", "ಆಂಬ್ಯುಲೆನ್ಸ್", "అంబులెన్స్"] },
  { tel: "1033", icon: "🛣️", title: ["Highway helpline (NHAI)", "ಹೆದ್ದಾರಿ ಸಹಾಯವಾಣಿ (NHAI)", "హైవే హెల్ప్‌లైన్ (NHAI)"] },
];

function startLang(site: string): L3 {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "kn" || saved === "te") return saved;
  } catch { /* private mode */ }
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("kn")) return "kn";
  return site === "en" ? "en" : "te";
}

export function MantralayamRoute() {
  const { lang: siteLang } = useLang();
  const [lang, setLang] = useState<L3>(() => startLang(siteLang));
  const i = lang === "en" ? 0 : lang === "kn" ? 1 : 2;
  const t3 = (x: T3) => x[i];
  const choose = (l: L3) => { setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode */ } };
  useTitle(t3(["Going to Mantralayam? Stop at Pattikonda", "ಮಂತ್ರಾಲಯಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೀರಾ? ಪತ್ತಿಕೊಂಡದಲ್ಲಿ ನಿಲ್ಲಿ", "మంత్రాలయం వెళ్తున్నారా? పత్తికొండలో ఆగండి"]));

  const mantralayam = useQuery({ queryKey: ["place", "mantralayam"], queryFn: () => api.place("mantralayam") });
  const buses = useQuery({ queryKey: ["bus-routes", "Mantralayam"], queryFn: () => api.busRoutes("Mantralayam") });
  const km = mantralayam.data?.town_km ?? null;
  const routes = (buses.data ?? []).filter((r) => /mantral/i.test(r.destination) && (r.departures?.length || r.confirmed_departures.length));

  return (
    <div className="wrap max-w-5xl py-8 sm:py-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-turmeric-100 via-turmeric-50 to-tomato-50 p-6 shadow-card ring-1 ring-turmeric-200 sm:p-8">
        <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-tomato-500/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-ink-2 ring-1 ring-turmeric-200">
            🚗 {t3(["Bengaluru · Karnataka → Mantralayam", "ಬೆಂಗಳೂರು · ಕರ್ನಾಟಕ → ಮಂತ್ರಾಲಯ", "బెంగళూరు · కర్ణాటక → మంత్రాలయం"])}</p>
          <div className="inline-flex rounded-full bg-white p-1 shadow-sm ring-1 ring-clay" role="group" aria-label="Language / ಭಾಷೆ / భాష">
            {([["kn", "ಕನ್ನಡ"], ["en", "English"], ["te", "తెలుగు"]] as [L3, string][]).map(([k, label]) => (
              <button key={k} type="button" onClick={() => choose(k)} aria-pressed={lang === k} lang={k}
                className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold transition ${lang === k ? "bg-leaf-700 text-white" : "text-ink hover:bg-sand"}`}>{label}</button>
            ))}
          </div>
        </div>
        <h1 className="relative mb-2 mt-5 text-[clamp(1.75rem,3vw+1rem,2.75rem)] leading-tight" lang={lang}>
          🛕 {t3(["Going to Mantralayam?", "ಮಂತ್ರಾಲಯಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೀರಾ?", "మంత్రాలయం వెళ్తున్నారా?"])}</h1>
        <p className="relative mb-4 max-w-[60ch] text-lg text-ink-2" lang={lang}>
          {t3([appWords("Many pilgrims pass through Pattikonda on the way. Here is what you need for a comfortable stop: food, fuel, cash, medical help and buses.", "Many pilgrims pass through Pattikonda on the way. Here is what you need for a comfortable stop: food, fuel, cash and buses."),
            appCut("ದಾರಿಯಲ್ಲಿ ಅನೇಕ ಭಕ್ತರು ಪತ್ತಿಕೊಂಡದ ಮೂಲಕ ಹಾದುಹೋಗುತ್ತಾರೆ. ಆರಾಮವಾಗಿ ನಿಲ್ಲಲು ಬೇಕಾದ ಎಲ್ಲವೂ ಇಲ್ಲಿದೆ: ಊಟ, ಇಂಧನ, ನಗದು, ವೈದ್ಯಕೀಯ ಸಹಾಯ ಮತ್ತು ಬಸ್‌ಗಳು.", ", ವೈದ್ಯಕೀಯ ಸಹಾಯ"),
            appCut("దారిలో చాలామంది భక్తులు పత్తికొండ మీదుగా వెళ్తారు. హాయిగా ఆగడానికి కావలసినవన్నీ ఇక్కడ: భోజనం, ఇంధనం, నగదు, వైద్య సహాయం, బస్సులు.", " వైద్య సహాయం,")])}</p>
        <div className="relative flex flex-wrap items-center gap-3">
          {km != null && (
            <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-leaf-700 px-4 font-bold text-white shadow-sm" lang={lang}>
              📍 {t3([`Mantralayam is about ${Math.round(km)} km away (straight line)`, `ಮಂತ್ರಾಲಯ ಸುಮಾರು ${Math.round(km)} ಕಿ.ಮೀ ದೂರ (ನೇರ ರೇಖೆ)`, `మంత్రాలయం సుమారు ${Math.round(km)} కి.మీ దూరం (సరళ రేఖ)`])}</span>)}
          <ShareButton small={false} path="/mantralayam-route"
            text={t3([appWords("Going to Mantralayam via Pattikonda? Food, fuel, ATMs, hospitals and buses on the way:", "Going to Mantralayam via Pattikonda? Food, fuel, ATMs and buses on the way:"),
              appCut("ಪತ್ತಿಕೊಂಡ ಮೂಲಕ ಮಂತ್ರಾಲಯಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೀರಾ? ದಾರಿಯಲ್ಲಿ ಊಟ, ಇಂಧನ, ಎಟಿಎಂ, ಆಸ್ಪತ್ರೆ ಮತ್ತು ಬಸ್ ಮಾಹಿತಿ:", ", ಆಸ್ಪತ್ರೆ"),
              appCut("పత్తికొండ మీదుగా మంత్రాలయం వెళ్తున్నారా? దారిలో భోజనం, ఇంధనం, ఏటీఎం, ఆసుపత్రి, బస్సుల వివరాలు:", " ఆసుపత్రి,")])} />
        </div>
      </section>

      <h2 className="mb-1 mt-10 text-2xl" lang={lang}>{t3(["Stop in Pattikonda", "ಪತ್ತಿಕೊಂಡದಲ್ಲಿ ನಿಲ್ಲಿ", "పత్తికొండలో ఆగండి"])}</h2>
      <p className="mb-5 text-ink-2" lang={lang}>{t3(["Listed and checked by local editors. Tap a place for the phone number, timings and directions.",
        "ಸ್ಥಳೀಯ ಸಂಪಾದಕರು ಸೇರಿಸಿ ಪರಿಶೀಲಿಸಿದವು. ಫೋನ್ ನಂಬರ್, ಸಮಯ ಮತ್ತು ದಾರಿಗಾಗಿ ಸ್ಥಳದ ಮೇಲೆ ಒತ್ತಿ.",
        "స్థానిక ఎడిటర్లు చేర్చి సరిచూసినవి. ఫోన్ నంబర్, సమయాలు, దారి కోసం ప్రదేశాన్ని నొక్కండి."])}</p>
      <StopGroups t3={t3} lang={lang} />

      {routes.length > 0 && (
        <section className="mt-10" aria-labelledby="mr-buses">
          <h2 id="mr-buses" className="mb-4 text-2xl" lang={lang}>🚌 {t3(["Buses from Pattikonda to Mantralayam", "ಪತ್ತಿಕೊಂಡದಿಂದ ಮಂತ್ರಾಲಯಕ್ಕೆ ಬಸ್‌ಗಳು", "పత్తికొండ నుంచి మంత్రాలయం బస్సులు"])}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {routes.map((r) => {
              const times = r.departures?.length ? r.departures.map((d) => d.time) : r.confirmed_departures;
              return (
                <Link key={r.slug} to={`/buses/${r.slug}`} className="group rounded-3xl border border-clay bg-white p-5 text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
                  <strong className="block text-lg">{r.origin} → {r.destination}</strong>
                  <span className="block text-sm text-ink-2">{r.operator} · {r.boarding_point}</span>
                  <span className="mt-3 flex flex-wrap gap-2">{times.slice(0, 8).map((x) => (
                    <span key={x} className="rounded-full bg-sand px-3 py-1 text-sm font-semibold">{x.slice(0, 5)}</span>))}</span>
                </Link>);
            })}
          </div>
        </section>
      )}

      <section className="mt-10" aria-labelledby="mr-sights">
        <h2 id="mr-sights" className="mb-4 text-2xl" lang={lang}>{t3(["Worth a short stop", "ಸ್ವಲ್ಪ ಹೊತ್ತು ನಿಲ್ಲಲು ಯೋಗ್ಯ", "కాసేపు ఆగి చూడదగినవి"])}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {SIGHTS.map((s) => (
            <Link key={s.to} to={s.to} className="group flex flex-col gap-2 rounded-3xl border border-clay bg-white p-5 text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-sand text-2xl">{s.icon}</span>
              <strong className="text-lg" lang={lang}>{t3(s.title)}</strong>
              <span className="text-sm text-ink-2" lang={lang}>{t3(s.body)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="rounded-3xl bg-gradient-to-br from-leaf-700 to-leaf-900 p-6 text-white shadow-card">
          <h2 className="mb-4 text-xl text-white" lang={lang}>🆘 {t3(["Help on the road", "ದಾರಿಯಲ್ಲಿ ಸಹಾಯ", "దారిలో సహాయం"])}</h2>
          <ul className="m-0 grid list-none gap-2 p-0">
            {HELP.map((h) => (
              <li key={h.tel}>
                <a href={`tel:${h.tel}`} className="flex min-h-12 items-center gap-3 rounded-2xl bg-white/10 px-4 text-white no-underline ring-1 ring-white/15 transition hover:bg-white/20">
                  <span aria-hidden="true" className="text-xl">{h.icon}</span>
                  <span className="flex-1 font-semibold" lang={lang}>{t3(h.title)}</span>
                  <strong className="text-lg text-turmeric-200">{h.tel}</strong>
                </a>
              </li>
            ))}
          </ul>
          <Link to="/emergency" className="mt-4 inline-block font-semibold text-turmeric-200" lang={lang}>{t3(["All emergency numbers in Pattikonda →", "ಪತ್ತಿಕೊಂಡದ ಎಲ್ಲಾ ತುರ್ತು ನಂಬರ್‌ಗಳು →", "పత్తికొండ అన్ని అత్యవసర నంబర్లు →"])}</Link>
        </div>
        <div className="flex flex-col justify-center gap-3 rounded-3xl border border-clay bg-white p-6 shadow-card">
          <h2 className="m-0 text-xl" lang={lang}>🙏 {t3(["At Mantralayam", "ಮಂತ್ರಾಲಯದಲ್ಲಿ", "మంత్రాలయంలో"])}</h2>
          <p className="m-0 text-ink-2" lang={lang}>{t3(["Sri Raghavendra Swamy's Brindavana on the Tungabhadra: highlights, festivals and tips for your visit.",
            "ತುಂಗಭದ್ರಾ ತೀರದ ಶ್ರೀ ರಾಘವೇಂದ್ರ ಸ್ವಾಮಿಗಳ ಬೃಂದಾವನ: ಮುಖ್ಯಾಂಶಗಳು, ಉತ್ಸವಗಳು ಮತ್ತು ಭೇಟಿಗೆ ಸಲಹೆಗಳು.",
            "తుంగభద్ర తీరంలో శ్రీ రాఘవేంద్ర స్వామి బృందావనం: విశేషాలు, ఉత్సవాలు, దర్శనానికి సలహాలు."])}</p>
          {mantralayam.data && (
            <Link to={placePath(mantralayam.data)} className="inline-flex min-h-11 items-center self-start rounded-full bg-leaf-700 px-5 font-bold text-white no-underline shadow-sm transition hover:bg-leaf-900" lang={lang}>
              {t3(["About Mantralayam →", "ಮಂತ್ರಾಲಯದ ಬಗ್ಗೆ →", "మంత్రాలయం గురించి →"])}</Link>)}
        </div>
      </section>

      <p className="mt-10 rounded-3xl bg-sand p-5 text-ink-2" lang={lang}>
        {t3([appWords("Run a hotel, petrol bunk, lodge or medical shop in Pattikonda? Travellers are looking for you. ", "Run a hotel, petrol bunk or lodge in Pattikonda? Travellers are looking for you. "),
          appCut("ಪತ್ತಿಕೊಂಡದಲ್ಲಿ ಹೋಟೆಲ್, ಪೆಟ್ರೋಲ್ ಬಂಕ್, ಲಾಡ್ಜ್ ಅಥವಾ ಮೆಡಿಕಲ್ ಅಂಗಡಿ ನಡೆಸುತ್ತೀರಾ? ಪ್ರಯಾಣಿಕರು ನಿಮ್ಮನ್ನು ಹುಡುಕುತ್ತಿದ್ದಾರೆ. ", " ಅಥವಾ ಮೆಡಿಕಲ್ ಅಂಗಡಿ"),
          appCut("పత్తికొండలో హోటల్, పెట్రోల్ బంక్, లాడ్జ్ లేదా మెడికల్ షాప్ నడుపుతున్నారా? ప్రయాణికులు మీ కోసం వెతుకుతున్నారు. ", " లేదా మెడికల్ షాప్")])}
        <Link to="/list-your-shop" className="font-bold">{t3(["Add your place →", "ನಿಮ್ಮ ಸ್ಥಳ ಸೇರಿಸಿ →", "మీ ప్రదేశాన్ని చేర్చండి →"])}</Link>
      </p>
    </div>
  );
}

function StopGroups({ t3, lang }: { t3: (x: T3) => string; lang: L3 }) {
  const results = useQuery({
    queryKey: ["mantralayam-route-stops"],
    queryFn: async () => Promise.all(STOPS.map((g) => api.places({ category: g.cats, limit: 8 }).then((r) => r.items.filter((p) => !p.is_fictional).slice(0, 6)).catch(() => [] as PlaceCard[]))),
  });
  if (results.isLoading) return <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />;
  const groups = STOPS.map((g, n) => ({ ...g, items: results.data?.[n] ?? [] })).filter((g) => g.items.length > 0);
  if (groups.length === 0) return (
    <p className="rounded-3xl border border-dashed border-clay bg-white p-5 text-ink-2" lang={lang}>
      {t3(["Places for travellers are being added by local editors. Check back soon.",
        "ಪ್ರಯಾಣಿಕರಿಗಾಗಿ ಸ್ಥಳಗಳನ್ನು ಸ್ಥಳೀಯ ಸಂಪಾದಕರು ಸೇರಿಸುತ್ತಿದ್ದಾರೆ. ಸ್ವಲ್ಪ ದಿನದಲ್ಲಿ ಮತ್ತೆ ನೋಡಿ.",
        "ప్రయాణికుల కోసం ప్రదేశాలను స్థానిక ఎడిటర్లు చేరుస్తున్నారు. త్వరలో మళ్లీ చూడండి."])}</p>);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {groups.map((g) => (
        <section key={g.key} className="rounded-3xl border border-clay bg-white p-5 shadow-card" aria-labelledby={`mr-${g.key}`}>
          <div className="mb-3 flex items-center gap-3">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-sand text-2xl">{g.icon}</span>
            <span>
              <h3 id={`mr-${g.key}`} className="m-0 text-lg" lang={lang}>{t3(g.title)}</h3>
              <span className="text-sm text-ink-2" lang={lang}>{t3(g.hint)}</span>
            </span>
          </div>
          <ul className="m-0 grid list-none gap-1 p-0">
            {g.items.map((p) => (
              <li key={p.slug}>
                <Link to={placePath(p)} className="group flex min-h-12 items-center gap-3 rounded-2xl px-2 text-ink no-underline transition hover:bg-sand">
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">{lang === "te" && p.name_te ? p.name_te : p.name_en}</strong>
                    {(p.landmark || p.locality) && <span className="block truncate text-sm text-ink-2">{p.landmark || p.locality}</span>}
                  </span>
                  {p.open_status && (
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${p.open_status.is_open ? "bg-leaf-50 text-leaf-700" : "bg-tomato-50 text-tomato-700"}`} lang={lang}>
                      {p.open_status.is_open ? t3(["Open", "ತೆರೆದಿದೆ", "తెరిచి ఉంది"]) : t3(["Closed", "ಮುಚ್ಚಿದೆ", "మూసి ఉంది"])}</span>)}
                  <span aria-hidden="true" className="text-xl text-ink-2 transition group-hover:translate-x-0.5">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
