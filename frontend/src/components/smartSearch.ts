/* Search that runs on the phone: a small Rust program compiled to WebAssembly (wasm/search, built with
   scripts/build-wasm.sh). It is loaded the first time someone taps a search box, gets the town's index once
   (/api/search-index), and then answers every key press itself: instant, forgiving of spelling, and matching
   across Telugu, Kannada and English letters ("tamata" finds టమాటా prices). It keeps working with no signal. */

import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import wasmUrl from "../wasm/search.wasm?url";

export type Hit = { url: string; icon: string; name: string; sub: string | null };
type Item = { url: string; kind: string; name_en: string; name_te: string | null; sub_en: string | null; sub_te: string | null; names: string[]; keywords: string[] };
type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  search_load: (p: number, n: number) => number;
  search_query: (p: number, n: number, limit: number) => bigint;
};

/** The site's own pages, with the words people use for them in English, Telugu and Kannada. */
export const PAGES: { to: string; icon: string; en: string; te: string; kn: string; words: string }[] = [
  { to: "/market-prices", icon: "🍅", en: "Market prices", te: "మార్కెట్ ధరలు", kn: "ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು", words: "mandi price rate tomato onion groundnut cotton dharalu ధర టమాటా ఉల్లి వేరుశనగ పత్తి ಬೆಲೆ ಟೊಮೆಟೊ" },
  { to: "/buses", icon: "🚌", en: "Buses", te: "బస్సులు", kn: "ಬಸ್‌ಗಳು", words: "bus timings apsrtc ksrtc rtc బస్సు సమయాలు ಬಸ್ ಸಮಯ" },
  { to: "/trains", icon: "🚆", en: "Trains", te: "రైళ్లు", kn: "ರೈಲುಗಳು", words: "train railway station రైలు స్టేషన్ ರೈಲು ನಿಲ್ದಾಣ" },
  { to: "/journey", icon: "🧭", en: "Plan a journey", te: "ప్రయాణం ప్లాన్", kn: "ಪ್ರಯಾಣ ಯೋಜನೆ", words: "journey route how to reach travel planner change bus train ప్రయాణం ఎలా వెళ్ళాలి ಪ್ರಯಾಣ ಹೇಗೆ ಹೋಗುವುದು" },
  { to: "/distance", icon: "🛣️", en: "Road distances", te: "రోడ్డు దూరాలు", kn: "ರಸ್ತೆ ದೂರಗಳು", words: "distance km kilometre how far road route railway station to bus stand దూరం ఎంత దూరం కిలోమీటర్లు ದೂರ ಎಷ್ಟು ದೂರ ಕಿಲೋಮೀಟರ್" },
  { to: "/whatsapp-sim", icon: "📱", en: "WhatsApp SIM rule", te: "వాట్సాప్ సిమ్ నియమం", kn: "ವಾಟ್ಸಾಪ್ ಸಿಮ್ ನಿಯಮ", words: "sim binding telegram whatsapp verify rule 1 january 2027 వాట్సాప్ సిమ్ ವಾಟ್ಸಾಪ್ ಸಿಮ್" },
  { to: "/ugadi", icon: "🌿", en: "Ugadi", te: "ఉగాది", kn: "ಯುಗಾದಿ", words: "festival yugadi new year telugu kannada pachadi bevu bella panchangam greeting wishes పండుగ కొత్త సంవత్సరం పచ్చడి పంచాంగం శుభాకాంక్షలు ಹಬ್ಬ ಹೊಸ ವರ್ಷ ಬೇವು ಬೆಲ್ಲ ಪಂಚಾಂಗ ಶುಭಾಶಯ" },
  { to: "/shivaratri", icon: "🔱", en: "Maha Shivaratri", te: "మహా శివరాత్రి", kn: "ಮಹಾ ಶಿವರಾತ್ರಿ", words: "festival shiva sivaratri shivratri jagaram greeting wishes temples పండుగ శివుడు జాగరణ శివాలయం శుభాకాంక్షలు ಹಬ್ಬ ಶಿವ ಜಾಗರಣೆ ದೇವಾಲಯ" },
  { to: "/sankranti", icon: "🌸", en: "Sankranti", te: "సంక్రాంతి", kn: "ಸಂಕ್ರಾಂತಿ", words: "festival bhogi kanuma pongal muggulu muggu rangoli greeting wishes పండుగ భోగి కనుమ ముగ్గులు శుభాకాంక్షలు ಹಬ್ಬ ರಂಗೋಲಿ ಎಳ್ಳು ಬೆಲ್ಲ" },
  { to: "/trips", icon: "🧳", en: "Family trips", te: "కుటుంబ యాత్రలు", kn: "ಕುಟುಂಬ ಪ್ರವಾಸಗಳು", words: "trip tour holiday vacation itinerary hyderabad vizag araku mysore mysuru amaravati యాత్ర టూర్ ಪ್ರವಾಸ" },
  { to: "/metro", icon: "🚇", en: "Metro route and stations", te: "నమ్మ మెట్రో మార్గం", kn: "ನಮ್ಮ ಮೆಟ್ರೋ ಮಾರ್ಗ", words: "namma metro rapid dmrc bmrcl purple green yellow line మెట్రో ಮೆಟ್ರೋ" },
  { to: "/doctors", icon: "🩺", en: "Doctors", te: "వైద్యులు", kn: "ವೈದ್ಯರು", words: "doctor hospital clinic opd వైద్యుడు ఆసుపత్రి డాక్టర్ ಆಸ್ಪತ್ರೆ ಡಾಕ್ಟರ್" },
  { to: "/emergency", icon: "🆘", en: "Emergency numbers", te: "అత్యవసర నంబర్లు", kn: "ತುರ್ತು ಸಂಖ್ಯೆಗಳು", words: "police ambulance 108 100 fire emergency పోలీస్ అంబులెన్స్ ಪೊಲೀಸ್ ಆಂಬುಲೆನ್ಸ್" },
  { to: "/blood", icon: "🩸", en: "Need blood", te: "రక్తం కావాలి", kn: "ರಕ್ತ ಬೇಕು", words: "blood donor రక్తదాత ರಕ್ತದಾನಿ" },
  { to: "/weather", icon: "🌦️", en: "Weather", te: "వాతావరణం", kn: "ಹವಾಮಾನ", words: "rain forecast temperature వర్షం ಮಳೆ" },
  { to: "/timings", icon: "🕰️", en: "Rahu kalam today", te: "నేటి రాహుకాలం", kn: "ಇಂದಿನ ರಾಹುಕಾಲ", words: "rahukalam yamagandam sunrise sunset రాహుకాలం సూర్యోదయం ರಾಹುಕಾಲ" },
  { to: "/holidays", icon: "🎉", en: "Holidays and festivals", te: "సెలవులు, పండుగలు", kn: "ರಜೆಗಳು, ಹಬ್ಬಗಳು", words: "holiday festival సెలవు పండుగ ರಜೆ ಹಬ್ಬ" },
  { to: "/deadlines", icon: "⏳", en: "Last dates to apply", te: "దరఖాస్తు చివరి తేదీలు", kn: "ಅರ್ಜಿಯ ಕೊನೆಯ ದಿನಾಂಕಗಳು", words: "last date apply application exam admission దరఖాస్తు ಅರ್ಜಿ" },
  { to: "/schemes", icon: "📋", en: "Government schemes", te: "ప్రభుత్వ పథకాలు", kn: "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು", words: "scheme pension welfare పథకం పింఛను ಯೋಜನೆ ಪಿಂಚಣಿ" },
  { to: "/guides", icon: "📄", en: "Certificates: how to apply", te: "సర్టిఫికెట్లు: ఎలా దరఖాస్తు", kn: "ಪ್ರಮಾಣಪತ್ರಗಳು", words: "certificate income caste aadhaar meeseva ration సర్టిఫికెట్ ఆధార్ మీసేవ రేషన్ ಆಧಾರ್" },
  { to: "/banks", icon: "🏦", en: "Bank IFSC codes", te: "బ్యాంక్ IFSC కోడ్‌లు", kn: "ಬ್ಯಾಂಕ್ IFSC", words: "bank ifsc branch atm బ్యాంక్ ಬ್ಯಾಂಕ್" },
  { to: "/directory", icon: "🧭", en: "PIN code, offices, services", te: "పిన్ కోడ్, కార్యాలయాలు", kn: "ಪಿನ್ ಕೋಡ್, ಕಚೇರಿಗಳು", words: "pin code pincode std office mro tahsildar post కార్యాలయం ಕಚೇರಿ" },
  { to: "/tirumala", icon: "🛕", en: "Tirumala darshan", te: "తిరుమల దర్శనం", kn: "ತಿರುಮಲ ದರ್ಶನ", words: "ttd tirupati darshan ticket తిరుపతి టీటీడీ ತಿರುಪತಿ" },
  { to: "/temples", icon: "🛕", en: "Temples", te: "దేవాలయాలు", kn: "ದೇವಾಲಯಗಳು", words: "temple gudi గుడి ఆలయం ಗುಡಿ" },
  { to: "/jobs", icon: "💼", en: "Jobs", te: "ఉద్యోగాలు", kn: "ಉದ್ಯೋಗಗಳು", words: "job work vacancy ఉద్యోగం పని ಉದ್ಯೋಗ ಕೆಲಸ" },
  { to: "/property", icon: "🏡", en: "Property: houses and land for sale", te: "అమ్మకానికి ఇళ్లు, భూములు", kn: "ಮಾರಾಟಕ್ಕೆ ಮನೆ, ಭೂಮಿ", words: "property sale buy house land real estate flat ఆస్తి ఇల్లు అమ్మకం భూమి ಆಸ್ತಿ ಮನೆ ಭೂಮಿ" },
  { to: "/plots", icon: "📐", en: "Plots and house sites for sale", te: "ఇంటి స్థలాలు", kn: "ನಿವೇಶನಗಳು", words: "plot site layout venture gajam sq yard స్థలం ప్లాటు వెంచర్ లేఅవుట్ గజాలు ನಿವೇಶನ ಸೈಟ್" },
  { to: "/rentals", icon: "🏠", en: "Houses and rooms to rent", te: "అద్దెకు ఇళ్లు", kn: "ಬಾಡಿಗೆ ಮನೆಗಳು", words: "rent house room to-let అద్దె ఇల్లు ಬಾಡಿಗೆ ಮನೆ" },
  { to: "/farmers", icon: "🌾", en: "Farmer corner", te: "రైతు మూల", kn: "ರೈತರ ಮೂಲೆ", words: "farmer crop agriculture రైతు పంట ರೈತ ಬೆಳೆ" },
  { to: "/notices", icon: "📢", en: "Notices", te: "ప్రకటనలు", kn: "ಪ್ರಕಟಣೆಗಳು", words: "notice power cut water ప్రకటన కరెంట్ నీళ్లు ಪ್ರಕಟಣೆ" },
  { to: "/updates", icon: "📣", en: "Area updates", te: "ప్రాంత సమాచారం", kn: "ಪ್ರದೇಶದ ಮಾಹಿತಿ", words: "area updates outage road closed neighbourhood today ప్రాంతం సమాచారం ಪ್ರದೇಶ ಮಾಹಿತಿ" },
  { to: "/issues", icon: "🛠️", en: "Local issues", te: "స్థానిక సమస్యలు", kn: "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು", words: "streetlight garbage pothole drain leak complaint broken issue వీధి దీపం చెత్త గుంత కాలువ ఫిర్యాదు ಬೀದಿ ದೀಪ ಕಸ ಗುಂಡಿ ಚರಂಡಿ ದೂರು" },
  { to: "/events", icon: "📅", en: "Events", te: "కార్యక్రమాలు", kn: "ಕಾರ್ಯಕ್ರಮಗಳು", words: "event program కార్యక్రమం ಕಾರ್ಯಕ್ರಮ" },
  { to: "/missing", icon: "🔎", en: "Lost and found", te: "పోయినవి, దొరికినవి", kn: "ಕಳೆದುಹೋದವು", words: "lost found missing పోయింది దొరికింది ಕಾಣೆ" },
  { to: "/ask", icon: "💬", en: "Ask the town", te: "ఊరిని అడగండి", kn: "ಊರನ್ನು ಕೇಳಿ", words: "question ask ప్రశ్న ಪ್ರಶ್ನೆ" },
  { to: "/alerts", icon: "🔔", en: "Alerts on your phone", te: "ఫోన్‌లో హెచ్చరికలు", kn: "ಫೋನ್‌ನಲ್ಲಿ ಎಚ್ಚರಿಕೆ", words: "alert notification హెచ్చరిక ಎಚ್ಚರಿಕೆ" },
  { to: "/list-your-shop", icon: "🏪", en: "List your shop", te: "మీ దుకాణం చేర్చండి", kn: "ನಿಮ್ಮ ಅಂಗಡಿ ಸೇರಿಸಿ", words: "add shop business దుకాణం ಅಂಗಡಿ" },
];

const ICON: Record<string, string> = { place: "📍", bus: "🚌", doctor: "🩺", distance: "🛣️" };
const SEP_F = "\u001f";
const SEP_R = "\u001e";
const clean = (s: string) => s.replace(/[\u001e\u001f]/g, " ");

type Engine = { load: (raw: string) => void; query: (q: string, limit: number) => { id: string; score: number }[] };
let engine: Promise<Engine> | null = null;

export async function createSearchEngine(): Promise<Engine> {
    const { instance } = await WebAssembly.instantiate(await (await fetch(wasmUrl)).arrayBuffer(), {});
    const w = instance.exports as unknown as Exports;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const put = (s: string): [number, number] => {
      const b = enc.encode(s);
      const p = w.alloc(b.length);
      new Uint8Array(w.memory.buffer, p, b.length).set(b);
      return [p, b.length];
    };
    let loaded = "";
    const e: Engine = {
      query: (q, limit) => {
        const [p, n] = put(q);
        try {
          const v = BigInt.asUintN(64, w.search_query(p, n, limit));
          const rp = Number(v >> 32n), rn = Number(v & 0xffffffffn);
          const out = JSON.parse(dec.decode(new Uint8Array(w.memory.buffer, rp, rn)));
          w.dealloc(rp, rn);
          return out;
        } finally { w.dealloc(p, n); }
      },
      load: (raw) => {
        if (raw === loaded) return; // the same index: nothing to do
        const [p, n] = put(raw);
        w.search_load(p, n);
        w.dealloc(p, n);
        loaded = raw;
      },
    };
    return e;
}

function loadEngine(): Promise<Engine> {
  engine ??= createSearchEngine();
  engine.catch(() => { engine = null; });
  return engine;
}

type Built = { raw: string; entries: { url: string; icon: string; en: string; te: string | null; kn: string | null; sub_en: string | null; sub_te: string | null }[] };

function build(items: Item[], pageOk: (to: string) => boolean): Built {
  const entries: Built["entries"] = [];
  const recs: string[] = [];
  for (const p of PAGES.filter((x) => pageOk(x.to))) {
    recs.push([String(entries.length), `T${p.en}`, `T${p.te}`, `T${p.kn}`, `K${p.words}`].map(clean).join(SEP_F));
    entries.push({ url: p.to, icon: p.icon, en: p.en, te: p.te, kn: p.kn, sub_en: null, sub_te: null });
  }
  for (const it of items) {
    recs.push([String(entries.length), ...it.names.map((n) => `T${n}`), ...it.keywords.map((k) => `K${k}`)].map(clean).join(SEP_F));
    entries.push({ url: it.url, icon: ICON[it.kind] ?? "📍", en: it.name_en, te: it.name_te, kn: null, sub_en: it.sub_en, sub_te: it.sub_te });
  }
  return { raw: recs.join(SEP_R), entries };
}

/** Suggestions for what has been typed so far. Loads nothing until `active` (the box was tapped). */
export function useSmartSearch(active: boolean, pageOk: (to: string) => boolean, lang: string) {
  const index = useQuery({ queryKey: ["search-index"], queryFn: () => request<{ items: Item[] }>("/search-index"), enabled: active, staleTime: 600_000 });
  const eng = useQuery({ queryKey: ["search-wasm"], queryFn: loadEngine, enabled: active, staleTime: Infinity, gcTime: Infinity, retry: 1 });
  const built = index.data ? build(index.data.items, pageOk) : null;
  const ready = !!(built && eng.data);
  if (ready) eng.data!.load(built.raw);
  const suggest = (q: string, limit = 6): Hit[] => {
    if (!ready || !q.trim()) return [];
    const seen = new Set<string>();
    const out: Hit[] = [];
    const found = eng.data!.query(q, limit * 2);
    const top = found[0]?.score ?? 0;
    for (const { id, score } of found) {
      if (score < top - 30) break; // much weaker than the best match: leave it out
      const e = built!.entries[Number(id)];
      if (!e || seen.has(e.url + e.en)) continue;
      seen.add(e.url + e.en);
      const name = lang === "te" ? e.te || e.en : lang === "kn" ? e.kn || e.en : e.en;
      const sub = lang === "te" ? e.sub_te || e.sub_en : e.sub_en;
      out.push({ url: e.url, icon: e.icon, name, sub });
      if (out.length === limit) break;
    }
    return out;
  };
  return { ready, suggest };
}
