import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { useWords } from "../../components/stockText";
import { useLang } from "../../i18n";
import { auth } from "./Admin";

type Bot = { last_visit: string | null; sitemap: string | null };
type Town = { slug: string; name_en: string; name_te: string; second_lang: string | null; pages: number; google: number; google_recent: number; bing: number; people: Record<string, number> };
type Report = {
  days: number; counting_since: string | null; bots: { google: Bot; bing: Bot }; towns: Town[];
  told_bing?: { on: boolean; pages: number; told: number; at: string | null; accepted: boolean | null };
  landing: { path: string; people: number }[]; refused: { page: string; status: number; at: string }[];
};

const NAMES: Record<string, string> = { google: "Google", bing: "Bing", duckduckgo: "DuckDuckGo", yahoo: "Yahoo", whatsapp: "WhatsApp", facebook: "Facebook", instagram: "Instagram", youtube: "YouTube" };
const search = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

/** Which of our pages Google and Bing have read, and how many people arrive from them (backend: app/found.py). */
export function Found() {
  const { w } = useWords();
  const { lang, locale } = useLang();
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ["admin-found", days], queryFn: () => request<Report>("/admin/found", { ...auth, params: { days } }), placeholderData: keepPreviousData, staleTime: 0 });
  const d = q.data;
  const n = (x: number) => x.toLocaleString("en-IN");
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
    : w("Not seen yet", "ఇంకా కనిపించలేదు", "ಇನ್ನೂ ಕಂಡಿಲ್ಲ"));
  const since = (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const sum = (kind: string) => d!.towns.reduce((t, x) => t + (x.people[kind] ?? 0), 0);
  const kinds = d ? [...Object.keys(NAMES), "ai"].map((k) => [k, sum(k)] as const).filter(([k, c]) => c || k === "google") : [];
  const facts: [string, string][] = d ? [
    [w("Google last read a page", "Google చివరిగా పేజీ చదివింది", "Google ಕೊನೆಯದಾಗಿ ಪುಟ ಓದಿದ್ದು"), when(d.bots.google.last_visit)],
    [w("Google last read our sitemap", "Google చివరిగా సైట్‌మ్యాప్ చదివింది", "Google ಕೊನೆಯದಾಗಿ ಸೈಟ್‌ಮ್ಯಾಪ್ ಓದಿದ್ದು"), when(d.bots.google.sitemap)],
    [w("Bing last read a page", "Bing చివరిగా పేజీ చదివింది", "Bing ಕೊನೆಯದಾಗಿ ಪುಟ ಓದಿದ್ದು"), when(d.bots.bing.last_visit)],
  ] : [];

  return (
    <section className="mb-6 rounded-2xl border border-clay bg-white p-4" aria-labelledby="found-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="found-title" className="m-0">{w("Found on Google", "Google లో కనిపించడం", "Google ನಲ್ಲಿ ಕಾಣಿಸುವುದು")}</h3>
        <div className="flex gap-2" role="group" aria-label={w("Period", "కాలం", "ಅವಧಿ")}>
          {[7, 30, 90].map((x) => (
            <button key={x} type="button" aria-pressed={days === x} onClick={() => setDays(x)}
              className={`min-h-11 rounded-full border px-4 font-semibold ${days === x ? "border-leaf-700 bg-leaf-700 text-white" : "border-clay bg-white text-ink hover:bg-sand"}`}>
              {w(`${x} days`, `${x} రోజులు`, `${x} ದಿನ`)}</button>))}
        </div>
      </div>
      {q.isError && !d ? <button type="button" className="btn btn-small mt-3" onClick={() => q.refetch()}>{w("Try again", "మళ్ళీ ప్రయత్నించండి", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button>
        : !d ? <p role="status">{w("Loading…", "లోడ్ అవుతోంది…", "ಲೋಡ್ ಆಗುತ್ತಿದೆ…")}</p> : <>
          <p className="text-sm text-ink-2">{w(
            "Google must read a page before it can show it. Reading it does not mean Google shows it: Search Console tells you that.",
            "Google ఒక పేజీని చూపించే ముందు దాన్ని చదవాలి. చదివినంత మాత్రాన చూపిస్తుందని కాదు: అది Search Console చెబుతుంది.",
            "Google ಒಂದು ಪುಟವನ್ನು ತೋರಿಸುವ ಮೊದಲು ಅದನ್ನು ಓದಬೇಕು. ಓದಿದೆ ಎಂದರೆ ತೋರಿಸುತ್ತದೆ ಎಂದಲ್ಲ: ಅದನ್ನು Search Console ತಿಳಿಸುತ್ತದೆ.")}</p>
          {d.counting_since && <p className="text-sm" role="note" data-testid="found-since">{w(
            `Counted since ${since(d.counting_since)}. Pages Google read before that, mostly in the older towns, are not in these numbers until it reads them again.`,
            `${since(d.counting_since)} నుంచి లెక్క. అంతకు ముందు Google చదివిన పేజీలు (ఎక్కువగా పాత ఊళ్లవి) మళ్లీ చదివే వరకు ఈ లెక్కలో ఉండవు.`,
            `${since(d.counting_since)} ರಿಂದ ಎಣಿಕೆ. ಅದಕ್ಕೂ ಮೊದಲು Google ಓದಿದ ಪುಟಗಳು (ಹೆಚ್ಚಾಗಿ ಹಳೆಯ ಊರುಗಳವು) ಮತ್ತೆ ಓದುವವರೆಗೆ ಈ ಲೆಕ್ಕದಲ್ಲಿರುವುದಿಲ್ಲ.`)}</p>}
          {!d.counting_since && <p className="rounded-xl bg-turmeric-50 p-3" role="note">{w(
            "Nothing counted yet. Counting starts with this version, so give Google a few days to come by.",
            "ఇంకా ఏమీ లెక్కించలేదు. ఈ వెర్షన్‌తో లెక్క మొదలైంది, Google రావడానికి కొన్ని రోజులు ఇవ్వండి.",
            "ಇನ್ನೂ ಏನೂ ಎಣಿಸಿಲ್ಲ. ಈ ಆವೃತ್ತಿಯಿಂದ ಎಣಿಕೆ ಆರಂಭ, Google ಬರಲು ಕೆಲವು ದಿನ ಕೊಡಿ.")}</p>}
          <dl className="grid gap-3 sm:grid-cols-3">
            {facts.map(([label, value]) => <div key={label} className="rounded-xl bg-leaf-50 p-3"><dt className="text-sm">{label}</dt><dd className="m-0 font-bold text-leaf-900">{value}</dd></div>)}
          </dl>

          {d.told_bing?.on && <p className={`mt-3 rounded-xl p-3 ${d.told_bing.accepted === false ? "border border-tomato-600" : "bg-leaf-50"}`} role="note" data-testid="told-bing">
            {w("The site tells Bing about new and changed pages by itself, up to 100 an hour.", "కొత్త, మారిన పేజీల గురించి సైట్ తనంతట తానే Bing కి చెబుతుంది, గంటకు 100 వరకు.", "ಹೊಸ, ಬದಲಾದ ಪುಟಗಳ ಬಗ್ಗೆ ಸೈಟ್ ತಾನಾಗಿಯೇ Bing ಗೆ ತಿಳಿಸುತ್ತದೆ, ಗಂಟೆಗೆ 100 ರವರೆಗೆ.")}{" "}
            <b>{w(`Told so far: ${n(d.told_bing.told)} of ${n(d.told_bing.pages)}.`, `ఇప్పటివరకు చెప్పినవి: ${n(d.told_bing.pages)} లో ${n(d.told_bing.told)}.`, `ಇದುವರೆಗೆ ತಿಳಿಸಿದ್ದು: ${n(d.told_bing.pages)} ರಲ್ಲಿ ${n(d.told_bing.told)}.`)}</b>
            {d.told_bing.at && <> {w("Last time:", "చివరిసారి:", "ಕೊನೆಯ ಬಾರಿ:")} {when(d.told_bing.at)}.</>}
            {d.told_bing.accepted === false && <> {w("Bing did not accept it. The site tries again every hour.", "Bing దాన్ని తీసుకోలేదు. సైట్ ప్రతి గంటకు మళ్ళీ ప్రయత్నిస్తుంది.", "Bing ಅದನ್ನು ಸ್ವೀಕರಿಸಲಿಲ್ಲ. ಸೈಟ್ ಪ್ರತಿ ಗಂಟೆಗೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುತ್ತದೆ.")}</>}</p>}

          <h4 className="mb-2 mt-4">{w("Town by town", "ఊరి వారీగా", "ಊರಿನ ಪ್ರಕಾರ")}</h4>
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2" data-testid="found-towns">
            {d.towns.map((t) => (
              <li key={t.slug} className="rounded-xl border border-clay p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-lg">{lang === (t.second_lang ?? "te") ? t.name_te : t.name_en}</strong>
                  <a className="inline-flex min-h-11 items-center font-semibold" href={search(`mana ooru ${t.name_en}`)} target="_blank" rel="noreferrer">
                    {w("Try the search", "వెతికి చూడండి", "ಹುಡುಕಿ ನೋಡಿ")}<span className="sr-only"> {t.name_en}</span><span aria-hidden="true"> ↗</span></a>
                </div>
                <p className="my-1">{w(`Google has read ${n(t.google)} of ${n(t.pages)} pages`, `Google ${n(t.pages)} పేజీల్లో ${n(t.google)} చదివింది`, `Google ${n(t.pages)} ಪುಟಗಳಲ್ಲಿ ${n(t.google)} ಓದಿದೆ`)}</p>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-leaf-700" style={{ width: `${t.pages ? (t.google / t.pages) * 100 : 0}%` }} /></div>
                <p className="mb-0 mt-2 text-sm text-ink-2">
                  {w(`${n(t.google_recent)} of them in ${days} days`, `వాటిలో ${days} రోజుల్లో ${n(t.google_recent)}`, `ಅವುಗಳಲ್ಲಿ ${days} ದಿನಗಳಲ್ಲಿ ${n(t.google_recent)}`)}
                  {" · "}{w(`Bing: ${n(t.bing)}`, `Bing: ${n(t.bing)}`, `Bing: ${n(t.bing)}`)}
                  {" · "}{w(`Visits from Google: ${n(t.people.google ?? 0)}`, `Google నుండి సందర్శనలు: ${n(t.people.google ?? 0)}`, `Google ನಿಂದ ಭೇಟಿಗಳು: ${n(t.people.google ?? 0)}`)}</p>
              </li>))}
          </ul>

          <div className="split mt-4">
            <div>
              <h4 className="mb-2 mt-4">{w("How people arrive", "ప్రజలు ఎలా వస్తున్నారు", "ಜನರು ಹೇಗೆ ಬರುತ್ತಾರೆ")}</h4>
              <table className="admin-table"><tbody>{kinds.map(([k, c]) => <tr key={k}><td>{NAMES[k] ?? w("AI answers", "AI సమాధానాలు", "AI ಉತ್ತರಗಳು")}</td><td style={{ textAlign: "right" }}>{n(c)}</td></tr>)}</tbody></table>
              <p className="mt-2 text-sm text-ink-2">{w("Links opened inside the WhatsApp app usually don't say where they came from, so WhatsApp is counted too low.",
                "WhatsApp యాప్‌లో తెరిచిన లింకులు ఎక్కడి నుండి వచ్చాయో సాధారణంగా చెప్పవు, కాబట్టి WhatsApp లెక్క తక్కువగా ఉంటుంది.",
                "WhatsApp ಆ್ಯಪ್‌ನಲ್ಲಿ ತೆರೆದ ಲಿಂಕ್‌ಗಳು ಎಲ್ಲಿಂದ ಬಂದವೆಂದು ಸಾಮಾನ್ಯವಾಗಿ ಹೇಳುವುದಿಲ್ಲ, ಆದ್ದರಿಂದ WhatsApp ಎಣಿಕೆ ಕಡಿಮೆ ಇರುತ್ತದೆ.")}</p>
            </div>
            <div>
              <h4 className="mb-2 mt-4">{w("Pages people find by searching", "వెతికి కనుగొనే పేజీలు", "ಹುಡುಕಿ ಕಂಡುಕೊಳ್ಳುವ ಪುಟಗಳು")}</h4>
              {d.landing.length === 0 ? <p>{w("None yet.", "ఇంకా లేవు.", "ಇನ್ನೂ ಇಲ್ಲ.")}</p>
                : <table className="admin-table"><tbody>{d.landing.map((x) => <tr key={x.path}><td className="break-all">{x.path === "/" ? `/ (${w("Pattikonda home page", "పత్తికొండ హోమ్ పేజీ", "ಪತ್ತಿಕೊಂಡ ಮುಖಪುಟ")})` : x.path}</td><td style={{ textAlign: "right" }}>{n(x.people)}</td></tr>)}</tbody></table>}
            </div>
          </div>
          {d.refused.length > 0 && <div role="note" className="mt-4 rounded-xl border border-tomato-600 p-3" data-testid="found-refused">
            <h4 className="m-0">{w("Google could not open these pages", "ఈ పేజీలను Google తెరవలేకపోయింది", "ಈ ಪುಟಗಳನ್ನು Google ತೆರೆಯಲಾಗಲಿಲ್ಲ")}</h4>
            <ul className="mb-0 mt-2">{d.refused.map((r) => <li key={r.page} className="break-all">{r.page} · {r.status} · {when(r.at)}</li>)}</ul></div>}
          <p className="mb-0 mt-3 flex flex-wrap gap-2">
            <a className="btn btn-small" href={search("site:mana-ooru.com")} target="_blank" rel="noreferrer">{w("See our pages on Google", "Google లో మన పేజీలు చూడండి", "Google ನಲ್ಲಿ ನಮ್ಮ ಪುಟಗಳನ್ನು ನೋಡಿ")} ↗</a>
            <a className="btn btn-small btn-secondary" href="https://search.google.com/search-console" target="_blank" rel="noreferrer">{w("Open Search Console", "Search Console తెరవండి", "Search Console ತೆರೆಯಿರಿ")} ↗</a></p>
        </>}
    </section>
  );
}
