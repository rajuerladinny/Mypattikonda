import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { ReportButton, ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";

/* Milestone 4 for farmers: equipment hire and farm work (posted on the moderated community board),
   and the Farmer corner (advice from the forecast, MSP, procurement dates). */

const MACHINES: [string, string, string, string][] = [
  ["tractor", "Tractor", "ట్రాక్టర్", "🚜"], ["harvester", "Harvester", "హార్వెస్టర్", "🌾"], ["sprayer", "Sprayer", "స్ప్రేయర్", "💦"],
  ["rotavator", "Rotavator", "రోటవేటర్", "⚙️"], ["cultivator", "Cultivator", "కల్టివేటర్", "🔧"], ["trolley", "Trolley", "ట్రాలీ", "🛻"],
  ["jcb", "JCB", "జేసీబీ", "🏗️"], ["drone", "Spray drone", "స్ప్రే డ్రోన్", "🚁"], ["other", "Other", "ఇతర", "🛠️"],
];
const WORK: [string, string, string, string][] = [["needed", "Workers needed", "కూలీలు కావాలి", "📣"], ["available", "Available for work", "పనికి సిద్ధం", "🙋"]];
const UNITS: [string, string, string][] = [["hour", "per hour", "గంటకు"], ["acre", "per acre", "ఎకరాకు"], ["day", "per day", "రోజుకు"], ["trip", "per trip", "ట్రిప్‌కు"]];

interface Post { author?: string | null;
  id: number; kind: "hire" | "work"; subtype: string | null; price_unit: string | null; title: string; description: string; area: string | null;
  price_rupees: number | null; contact_name: string; contact_phone: string; expires_on: string;
}

export function FarmHire() {
  const { pick, locale } = useLang();
  const title = pick("Farm machines on hire and farm work", "వ్యవసాయ యంత్రాలు అద్దెకు, వ్యవసాయ పనులు");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get("tab") as "hire" | "work") || "hire";
  const sub = sp.get("type") ?? "";
  const q = useQuery({ queryKey: ["farm-board", tab, sub], queryFn: () => request<Post[]>("/board", { params: { kind: tab, subtype: sub || undefined } }) });
  const [posting, setPosting] = useState(false);
  const opts = tab === "hire" ? MACHINES : WORK;
  const label = (p: Post) => (p.kind === "hire" ? MACHINES : WORK).find(([k]) => k === p.subtype);
  const unit = (u: string | null) => UNITS.find(([k]) => k === u);
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/farmers">{pick("Farmer corner", "రైతు మూల")}</Link> / {pick("Farm hire", "అద్దె యంత్రాలు")}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>🚜 {title}</h1>
        <button type="button" className="btn" onClick={() => setPosting(!posting)}>＋ {pick("Post", "పోస్ట్ చేయండి")}</button></div>
      <p className="muted">{pick("Hire a tractor, harvester or sprayer near {town}, or find workers and work. Call the owner directly; every post is checked by our editors.",
        "{townTe} దగ్గర ట్రాక్టర్, హార్వెస్టర్, స్ప్రేయర్ అద్దెకు; కూలీలు, పనులు. నేరుగా ఫోన్ చేయండి; ప్రతి పోస్టును ఎడిటర్లు పరిశీలిస్తారు.")}</p>
      {posting && <FarmPostForm kind={tab} onDone={() => setPosting(false)} />}
      <div className="seg" role="group" style={{ marginBottom: 10 }}>
        <button type="button" aria-pressed={tab === "hire"} onClick={() => setSp({ tab: "hire" })}>🚜 {pick("Machines on hire", "అద్దె యంత్రాలు")}</button>
        <button type="button" aria-pressed={tab === "work"} onClick={() => setSp({ tab: "work" })}>👨‍🌾 {pick("Farm work", "వ్యవసాయ పనులు")}</button>
      </div>
      <ul className="chips" style={{ marginBottom: 16 }}>
        <li><button type="button" className={`chip${!sub ? " chip-on" : ""}`} aria-pressed={!sub} onClick={() => setSp({ tab })}>{pick("All", "అన్నీ")}</button></li>
        {opts.map(([k, en, te, icon]) => <li key={k}><button type="button" className={`chip${sub === k ? " chip-on" : ""}`} aria-pressed={sub === k} onClick={() => setSp({ tab, type: k })}>{icon} {pick(en, te)}</button></li>)}
      </ul>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("No posts here yet. Have a tractor or need workers? Post it, it's free.", "ఇంకా పోస్టులు లేవు. ట్రాక్టర్ ఉందా, కూలీలు కావాలా? ఉచితంగా పోస్ట్ చేయండి.")}</p>}
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
        {q.data?.map((p) => {
          const l = label(p), u = unit(p.price_unit);
          return (
            <li key={p.id} className="panel flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {l && <span className="tag !bg-leaf-100 !text-leaf-800">{l[3]} {pick(l[1], l[2])}</span>}
                {p.price_rupees !== null && <span className="tag !bg-turmeric-100 !text-turmeric-800">₹{p.price_rupees.toLocaleString("en-IN")}{u && ` ${pick(u[1], u[2])}`}</span>}
              </div>
              <h2 className="m-0 text-lg">{p.title}</h2>
              {p.area && <p className="m-0 text-sm text-ink-2">📍 {p.area}</p>}
              <p className="m-0 whitespace-pre-wrap">{p.description}</p>
              <div className="btn-row mt-auto pt-2" style={{ alignItems: "center" }}>
                <a className="btn btn-small" href={telHref(p.contact_phone)}>📞 {p.contact_name}</a>
                <a className="btn btn-small btn-whatsapp" href={`https://wa.me/91${p.contact_phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <span className="text-sm text-ink-2">{pick("Until", "వరకు")} {formatDate(p.expires_on, locale)}</span>
              </div>
              <div className="post-actions"><ShareButton text={`${l?.[3] ?? "🚜"} ${p.title}${p.area ? ` · ${p.area}` : ""}`} path={`/farm-hire?tab=${p.kind}`} /><ReportButton kind="board" id={p.id} author={p.author} name={p.contact_name} /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FarmPostForm({ kind: initial, onDone }: { kind: "hire" | "work"; onDone: () => void }) {
  const { pick, lang } = useLang();
  const [kind, setKind] = useState(initial);
  const [f, setF] = useState({ subtype: "", title: "", description: "", area: "", price_rupees: "", price_unit: "hour", contact_name: "", contact_phone: "", website: "" });
  const [agree, setAgree] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({ mutationFn: () => request<{ reference: string; manage_key: string }>("/board", { body: {
    kind, subtype: f.subtype, title: f.title, description: f.description, area: f.area || null, price_rupees: f.price_rupees ? Number(f.price_rupees) : null,
    price_unit: f.price_rupees ? f.price_unit : null, contact_name: f.contact_name, contact_phone: f.contact_phone, lang, agree, website: f.website || null, days_open: 30 } }) });
  if (m.isSuccess) return (
    <div className="success" role="status" style={{ marginBottom: 16 }}>
      <p style={{ marginTop: 0 }}><strong>{pick("Thank you! An editor will check your post soon.", "ధన్యవాదాలు! ఎడిటర్ త్వరలో పరిశీలిస్తారు.")}</strong></p>
      <p>{pick("To remove it later, keep this reference and code:", "తర్వాత తీసేయడానికి ఈ రిఫరెన్స్, కోడ్ దాచుకోండి:")} <strong>{m.data.reference}</strong> · <code style={{ wordBreak: "break-all" }}>{m.data.manage_key}</code> (<Link to="/board/manage">{pick("manage", "నిర్వహించండి")}</Link>)</p>
      <button type="button" className="btn btn-quiet btn-small" onClick={onDone}>{pick("Close", "మూసివేయండి")}</button>
    </div>
  );
  const opts = kind === "hire" ? MACHINES : WORK;
  return (
    <form className="form panel" style={{ marginBottom: 20, maxWidth: 720 }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <div className="seg" role="group">
        <button type="button" aria-pressed={kind === "hire"} onClick={() => { setKind("hire"); setF({ ...f, subtype: "", price_unit: "hour" }); }}>🚜 {pick("I hire out a machine", "యంత్రం అద్దెకు ఇస్తాను")}</button>
        <button type="button" aria-pressed={kind === "work"} onClick={() => { setKind("work"); setF({ ...f, subtype: "", price_unit: "day" }); }}>👨‍🌾 {pick("Farm work", "వ్యవసాయ పని")}</button>
      </div>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend>{kind === "hire" ? pick("Which machine?", "ఏ యంత్రం?") : pick("Which one?", "ఏది?")}</legend>
        <div className="chips" style={{ marginTop: 0 }}>{opts.map(([k, en, te, icon]) => (
          <button key={k} type="button" className={`chip${f.subtype === k ? " chip-on" : ""}`} aria-pressed={f.subtype === k} onClick={() => setF({ ...f, subtype: k })}>{icon} {pick(en, te)}</button>))}</div>
      </fieldset>
      <div className="field"><label htmlFor="fp-t">{pick("Title", "శీర్షిక")}</label><input id="fp-t" className="input" required minLength={4} maxLength={140} value={f.title} onChange={set("title")}
        placeholder={kind === "hire" ? pick("e.g. Tractor with rotavator for hire", "ఉదా: రోటవేటర్‌తో ట్రాక్టర్ అద్దెకు") : pick("e.g. 10 workers needed for groundnut harvest", "ఉదా: వేరుశనగ కోతకు 10 మంది కూలీలు కావాలి")} /></div>
      <div className="field"><label htmlFor="fp-d">{pick("Details (villages you go to, dates, what's included)", "వివరాలు (ఏ ఊళ్లకు, తేదీలు, ఏమేమి)")}</label><textarea id="fp-d" required minLength={10} maxLength={1500} rows={4} value={f.description} onChange={set("description")} /></div>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="fp-a">{pick("Village / area", "ఊరు / ప్రాంతం")}</label><input id="fp-a" className="input" maxLength={120} value={f.area} onChange={set("area")} /></div>
        <div className="field"><label htmlFor="fp-p">{kind === "hire" ? pick("Rate (₹, optional)", "రేటు (₹, ఐచ్ఛికం)") : pick("Wage (₹, optional)", "కూలీ (₹, ఐచ్ఛికం)")}</label>
          <div className="flex gap-2"><input id="fp-p" className="input" type="number" min={0} value={f.price_rupees} onChange={set("price_rupees")} />
            <select aria-label={pick("per", "కు")} value={f.price_unit} onChange={set("price_unit")} style={{ maxWidth: 150 }}>{UNITS.map(([k, en, te]) => <option key={k} value={k}>{pick(en, te)}</option>)}</select></div></div>
        <div className="field"><label htmlFor="fp-n">{pick("Your name", "మీ పేరు")}</label><input id="fp-n" className="input" required minLength={2} maxLength={80} value={f.contact_name} onChange={set("contact_name")} /></div>
        <div className="field"><label htmlFor="fp-ph">{pick("Mobile number", "మొబైల్ నంబర్")}</label><input id="fp-ph" className="input" type="tel" required value={f.contact_phone} onChange={set("contact_phone")} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required /> {pick("Show my name and phone number on the post so people can call me.", "ప్రజలు ఫోన్ చేయడానికి నా పేరు, నంబర్ పోస్టులో చూపించండి.")}</label>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="btn-row"><button className="btn" disabled={m.isPending || !f.subtype}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{pick("Cancel", "రద్దు")}</button></div>
    </form>
  );
}

/* ---------- Farmer corner ---------- */

interface Farmers {
  advice: { key: string; level: "go" | "wait" | "stop"; en: string; te: string }[];
  weather_days: { date: string; min_c: number; max_c: number; rain_mm: number; rain_prob: number | null; symbol: string | null }[];
  msp: { crop_en: string; crop_te: string | null; price: number }[];
  season: string; source_url: string | null;
  procurement: { title_en: string; title_te: string | null; place: string | null; starts_on: string | null; ends_on: string | null }[];
}

const LEVEL = {
  go: { cls: "border-leaf-200 bg-leaf-50", badge: "bg-leaf-700 text-white", en: "Go ahead", te: "చేయవచ్చు", icon: "✅" },
  wait: { cls: "border-turmeric-200 bg-turmeric-50", badge: "bg-turmeric-400 text-ink", en: "Take care", te: "జాగ్రత్త", icon: "⚠️" },
  stop: { cls: "border-tomato-200 bg-tomato-50", badge: "bg-tomato-600 text-white", en: "Don't", te: "వద్దు", icon: "⛔" },
};
const TOPIC: Record<string, [string, string, string]> = {
  spray: ["💦", "Spraying", "పిచికారీ"], harvest: ["🌾", "Harvest and drying", "కోత, ఆరబెట్టడం"], sowing: ["🌱", "Sowing", "విత్తనం"],
  heat: ["🌡️", "Heat", "వేడి"], cold: ["🌙", "Cool nights", "చల్లని రాత్రులు"],
};

export function Farmers() {
  const { pick, locale } = useLang();
  const title = pick("Farmer corner", "రైతు మూల");
  useTitle(title);
  const q = useQuery({ queryKey: ["farmers"], queryFn: () => request<Farmers>("/farmers") });
  const d = q.data;
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric" }).format(new Date(iso + "T12:00:00"));
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <h1>👨‍🌾 {title}</h1>
      <p className="muted">{pick("Today's farm advice from the {town} weather forecast, support prices and procurement dates, and where to get help.",
        "{townTe} వాతావరణ సూచన ఆధారంగా నేటి వ్యవసాయ సలహాలు, మద్దతు ధరలు, కొనుగోలు తేదీలు, సహాయం ఎక్కడ దొరుకుతుందో.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 260 }} aria-hidden="true" />}
      {d && (
        <>
          <section aria-labelledby="adv-h">
            <h2 id="adv-h">{pick("Today's advice", "నేటి సలహాలు")}</h2>
            {d.advice.length === 0 ? <p className="panel panel-mist">{pick("The forecast isn't available right now.", "ప్రస్తుతం వాతావరణ సూచన అందుబాటులో లేదు.")}</p> : (
              <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
                {d.advice.map((a) => {
                  const L = LEVEL[a.level], T = TOPIC[a.key] ?? ["🌿", a.key, a.key];
                  return (
                    <li key={a.key} className={`flex gap-3 rounded-3xl border p-4 shadow-card ${L.cls}`}>
                      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-2xl">{T[0]}</span>
                      <span className="flex flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2"><strong>{pick(T[1], T[2])}</strong>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${L.badge}`}>{L.icon} {pick(L.en, L.te)}</span></span>
                        <span>{pick(a.en, a.te)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {d.weather_days.length > 0 && (
              <ul className="m-0 mt-4 flex list-none gap-2 overflow-x-auto p-0">
                {d.weather_days.map((w) => (
                  <li key={w.date} className="min-w-24 flex-1 rounded-2xl border border-clay bg-white p-3 text-center text-sm shadow-sm">
                    <div className="font-semibold">{day(w.date)}</div>
                    <div className="text-ink-2">{w.max_c}° / {w.min_c}°</div>
                    <div className={w.rain_mm >= 2 ? "font-semibold text-leaf-700" : "text-ink-2"}>💧 {w.rain_mm} mm</div>
                  </li>))}
              </ul>
            )}
            <p className="small muted" style={{ marginTop: 8 }}>{pick("General advice from the forecast. For your crop, ask the village agriculture assistant (Rythu Seva Kendram).",
              "వాతావరణ సూచన ఆధారిత సాధారణ సలహా. మీ పంటకు సంబంధించి గ్రామ వ్యవసాయ సహాయకుడిని (రైతు సేవా కేంద్రం) అడగండి.")} <Link to="/weather">{pick("Full forecast", "పూర్తి వాతావరణం")}</Link></p>
          </section>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
            <section className="panel" aria-labelledby="msp-h">
              <h2 id="msp-h" className="mb-1">{pick("Minimum support prices (MSP)", "కనీస మద్దతు ధరలు (MSP)")}</h2>
              <p className="small muted">{d.season} · {pick("₹ per quintal", "క్వింటాకు ₹")}{d.source_url && <> · <a href={d.source_url} target="_blank" rel="noopener noreferrer">{pick("Official source", "అధికారిక మూలం")} ↗</a></>}</p>
              <table className="admin-table"><tbody>
                {d.msp.map((m) => <tr key={m.crop_en}><td>{pick(m.crop_en, m.crop_te)}</td><td className="text-right font-bold">₹{m.price.toLocaleString("en-IN")}</td></tr>)}
              </tbody></table>
              <p className="small muted" style={{ marginBottom: 0 }}>{pick("Selling below MSP? Ask about the government procurement centre (PACS / market yard).", "MSP కంటే తక్కువకు అమ్ముతున్నారా? ప్రభుత్వ కొనుగోలు కేంద్రం (PACS / మార్కెట్ యార్డ్) గురించి అడగండి.")}</p>
            </section>
            <section className="panel" aria-labelledby="proc-h">
              <h2 id="proc-h">{pick("Procurement centres", "కొనుగోలు కేంద్రాలు")}</h2>
              {d.procurement.length === 0 ? <p className="muted">{pick("No procurement dates announced yet. Turn on alerts to hear first.", "ఇంకా కొనుగోలు తేదీలు ప్రకటించలేదు. ముందుగా తెలుసుకోవడానికి అలర్ట్‌లు ఆన్ చేయండి.")}</p> : (
                <ul className="m-0 grid list-none gap-2 p-0">{d.procurement.map((p, i) => (
                  <li key={i} className="rounded-2xl border border-clay bg-cream p-3">
                    <strong>{pick(p.title_en, p.title_te)}</strong>
                    <div className="text-sm text-ink-2">{[p.place, p.starts_on && formatDate(p.starts_on, locale), p.ends_on && `→ ${formatDate(p.ends_on, locale)}`].filter(Boolean).join(" · ")}</div>
                  </li>))}</ul>
              )}
              <Link className="btn btn-quiet btn-small" to="/alerts" style={{ marginTop: 12 }}>🔔 {pick("Get alerts", "అలర్ట్‌లు")}</Link>
            </section>
          </div>

          <section className="mt-8" aria-labelledby="help-h">
            <h2 id="help-h">{pick("More for farmers", "రైతుల కోసం మరిన్ని")}</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
              {([["/market-prices", "🍅", "Today's market prices", "నేటి మార్కెట్ ధరలు"], ["/farm-hire", "🚜", "Machines on hire, farm work", "అద్దె యంత్రాలు, పనులు"],
                ["/schemes", "📋", "Schemes for farmers", "రైతు పథకాలు"], ["/shops?category=seeds-fertilisers", "🌱", "Seeds and fertiliser shops", "విత్తనాలు, ఎరువుల దుకాణాలు"],
                ["/services", "🧪", "Agriculture office, soil testing", "వ్యవసాయ కార్యాలయం, భూసార పరీక్ష"], ["/alerts", "🔔", "Price alerts on your phone", "ఫోన్‌లో ధర అలర్ట్‌లు"], ["/agri", "🌱", "Natural farming and agri business ideas", "ప్రకృతి వ్యవసాయం, వ్యాపార ఆలోచనలు"]] as const).map(([to, icon, en, te]) => (
                <li key={to}><Link to={to} className="flex h-full items-center gap-3 rounded-2xl border border-clay bg-white p-4 font-semibold text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:border-leaf-200">
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-leaf-50 text-xl">{icon}</span>{pick(en, te)}</Link></li>))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
