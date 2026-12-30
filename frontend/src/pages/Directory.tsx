import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ApiError, request, type PlaceCard as Card } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

/* Milestone 6: "Pattikonda at a glance" (key facts with sources, and every essential service), and
   Milestone 7: how-to guides for certificates and documents. */

interface Fact { key: string; label_en: string; label_te: string | null; value: string; value_te?: string | null; source: string }
interface GuideCard { slug: string; icon: string; title_en: string; title_te: string | null; summary_en: string; summary_te: string | null }
interface Directory { facts: Fact[]; bank_branches: number; groups: { slug: string; name_en: string; name_te: string | null; places: Card[]; on_map?: boolean }[]; guides: GuideCard[] }

const ICON: Record<string, string> = {
  "government-offices": "🏛️", police: "👮", "post-offices": "📮", sachivalayam: "🏢", "meeseva-aadhaar": "🪪", hospitals: "🏥",
  pharmacies: "💊", "ration-shops": "🍚", "gas-agencies": "🔥", "petrol-bunks": "⛽", "banks-atms": "🏧", "agri-services": "🧪", veterinary: "🐄",
};

function GuideTile({ g }: { g: GuideCard }) {
  const { pick } = useLang();
  return (
    <li>
      <Link to={`/guides/${g.slug}`} className="flex h-full items-start gap-3 rounded-2xl border border-clay bg-white p-4 text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:border-leaf-200">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-turmeric-50 text-xl">{g.icon}</span>
        <span className="flex flex-col gap-1"><strong>{pick(g.title_en, g.title_te)}</strong><span className="text-sm text-ink-2">{pick(g.summary_en, g.summary_te)}</span></span>
      </Link>
    </li>
  );
}

export function Directory() {
  const { pick } = useLang();
  const title = pick("{town} at a glance", "{townTe} ఒక్క చూపులో");
  useTitle(title);
  const q = useQuery({ queryKey: ["directory"], queryFn: () => request<Directory>("/directory") });
  const d = q.data;
  const filled = d?.groups.filter((g) => g.places.length > 0) ?? [];
  // Bank branches are on their own page and the town's list has its own pages, so those kinds aren't missing.
  const empty = d?.groups.filter((g) => g.places.length === 0 && !g.on_map && !(g.slug === "banks-atms" && d.bank_branches > 0)) ?? [];
  return (
    <div className="wrap" style={{ maxWidth: 1040 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Directory", "డైరెక్టరీ")}</nav>
      <h1>🧭 {title}</h1>
      <p className="muted">{pick("Codes, offices and everyday services in one place.", "కోడ్‌లు, కార్యాలయాలు, రోజువారీ సేవలు ఒకే చోట.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 300 }} aria-hidden="true" />}
      {d && (
        <>
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
            {d.facts.map((f) => (
              <li key={f.key} className={`rounded-2xl border border-clay bg-white p-4 shadow-card ${f.value.length > 40 ? "col-span-2" : ""}`} title={`${pick("Source", "మూలం")}: ${f.source}`}>
                <span className="block text-xs font-bold uppercase tracking-wider text-ink-2">{pick(f.label_en, f.label_te)}</span>
                <span className={`font-display font-extrabold text-leaf-700 ${f.value.length > 40 || /\S{12}/.test(f.value) ? "text-lg" : "text-2xl"}`} translate="no">{pick(f.value, f.value_te)}</span>
              </li>))}
            {d.bank_branches > 0 && <li>
              <Link to="/banks" className="block h-full rounded-2xl border border-clay bg-white p-4 no-underline shadow-card hover:border-leaf-200">
                <span className="block text-xs font-bold uppercase tracking-wider text-ink-2">{pick("Bank branches", "బ్యాంకు శాఖలు")}</span>
                <span className="font-display text-2xl font-extrabold text-leaf-700">{d.bank_branches}</span>
                <span className="block text-sm text-leaf-700">IFSC →</span>
              </Link>
            </li>}
          </ul>
          <details className="mt-2 text-sm text-ink-2"><summary className="cursor-pointer">{pick("Where these facts come from", "ఈ వివరాలు ఎక్కడివి")}</summary>
            <ul className="mt-2">{d.facts.map((f) => <li key={f.key}>{pick(f.label_en, f.label_te)}: {f.source}</li>)}</ul></details>

          {d.guides.length > 0 && (
            <section className="mt-10" aria-labelledby="dg-h">
              <div className="section-head"><h2 id="dg-h" className="m-0">📄 {pick("How to get certificates and documents", "సర్టిఫికెట్లు, పత్రాలు ఎలా పొందాలి")}</h2>
                <Link to="/guides">{pick("All guides", "అన్ని గైడ్‌లు")} →</Link></div>
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">{d.guides.slice(0, 6).map((g) => <GuideTile key={g.slug} g={g} />)}</ul>
            </section>
          )}

          {filled.map((g) => (
            <section key={g.slug} id={`d-${g.slug}`} className="mt-10" aria-labelledby={`dh-${g.slug}`}>
              <h2 id={`dh-${g.slug}`}>{ICON[g.slug] ?? "📍"} {pick(g.name_en, g.name_te)}</h2>
              <ul className="cards-grid grid-3">{g.places.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
            </section>
          ))}
          {empty.length > 0 && (
            <section className="panel panel-mist mt-10">
              <h2 className="mt-0 text-lg">{pick("Still being collected", "ఇంకా సేకరిస్తున్నాం")}</h2>
              <p className="mb-3">{empty.map((g) => `${ICON[g.slug] ?? "📍"} ${pick(g.name_en, g.name_te)}`).join(" · ")}</p>
              <p className="m-0 text-sm">{pick("Know the address, phone number or timings of one of these? ", "వీటిలో దేని చిరునామా, ఫోన్, సమయాలు అయినా తెలుసా? ")}
                <Link to="/contact?type=new_listing">{pick("Tell us", "మాకు చెప్పండి")}</Link> — {pick("an editor checks it before it appears.", "కనిపించే ముందు ఎడిటర్ పరిశీలిస్తారు.")}</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- guides ---------- */

export function Guides() {
  const { pick } = useLang();
  const { town } = useOoru();
  const title = pick("How-to guides: certificates, documents and money", "ఎలా చేయాలి: సర్టిఫికెట్లు, పత్రాలు, డబ్బు");
  useTitle(title);
  const q = useQuery({ queryKey: ["guides"], queryFn: () => request<GuideCard[]>("/guides") });
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Guides", "గైడ్‌లు")}</nav>
      <h1>📄 {title}</h1>
      <p className="muted">{pick("Where to go, what to bring and the steps, in plain words." + (town.second_lang === "hi" ? "" : " Most of these are done at your village or ward secretariat (Sachivalayam)."),
        "ఎక్కడికి వెళ్లాలి, ఏమి తీసుకెళ్లాలి, దశలు — సులభంగా. ఇవి చాలావరకు మీ గ్రామ/వార్డు సచివాలయంలో జరుగుతాయి.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">{q.data?.map((g) => <GuideTile key={g.slug} g={g} />)}</ul>
      <p className="small muted" style={{ marginTop: 24 }}>{pick("Beware of agents who charge extra to 'get it done fast'. Pay only at the official counter and keep the receipt.",
        "'త్వరగా చేయిస్తాం' అని అదనంగా డబ్బు అడిగే దళారులతో జాగ్రత్త. అధికారిక కౌంటర్‌లోనే చెల్లించి రసీదు తీసుకోండి.")}</p>
    </div>
  );
}

interface Guide extends GuideCard {
  where_en: string; where_te: string | null; documents: { en: string; te?: string | null }[]; steps: { en: string; te?: string | null }[];
  tips_en: string | null; tips_te: string | null; online_url: string | null; online_label: string | null; directory_category: string | null;
  check_en: string; check_te: string; kind?: "certificate" | "howto";
}

export function GuidePage() {
  const { slug = "" } = useParams();
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["guide", slug], queryFn: () => request<Guide>(`/guides/${encodeURIComponent(slug)}`), retry: unlessMissing });
  const g = q.data;
  const howto = g?.kind === "howto";
  const heading = g ? (howto ? pick(g.title_en, g.title_te) : pick(`How to get: ${g.title_en}`, `ఎలా పొందాలి: ${g.title_te ?? g.title_en}`)) : "";
  useTitle(g ? heading : pick("Guides", "గైడ్‌లు"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!g) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/guides">{pick("Guides", "గైడ్‌లు")}</Link> / {pick(g.title_en, g.title_te)}</nav>
      <h1>{g.icon} {pick(g.title_en, g.title_te)}</h1>
      <p className="text-lg">{pick(g.summary_en, g.summary_te)}</p>
      <section className="panel mt-4"><h2 className="mt-0 text-xl">📍 {howto ? pick("Where to look", "ఎక్కడ చూడాలి") : pick("Where to apply", "ఎక్కడ దరఖాస్తు చేయాలి")}</h2>
        <p className="mb-2">{pick(g.where_en, g.where_te)}</p>
        {g.directory_category && <Link to={`/directory#d-${g.directory_category}`} className="text-sm">{pick("Find the nearest one in the directory", "డైరెక్టరీలో దగ్గరిది చూడండి")} →</Link>}
      </section>
      {g.documents.length > 0 && (
        <section className="panel mt-4"><h2 className="mt-0 text-xl">🗂️ {howto ? pick("Keep ready", "సిద్ధంగా ఉంచుకోండి") : pick("Take with you", "తీసుకెళ్లవలసినవి")}</h2>
          <ul className="m-0 grid list-none gap-2 p-0">{g.documents.map((d, i) => (
            <li key={i}><label className="check"><input type="checkbox" /> {pick(d.en, d.te)}</label></li>))}</ul>
          {!howto && <p className="small muted mb-0">{pick("Tick them off as you pack. Take photocopies as well as the originals.", "సర్దుకుంటూ టిక్ పెట్టండి. ఒరిజినల్స్‌తో పాటు జిరాక్స్ కాపీలూ తీసుకెళ్లండి.")}</p>}
        </section>
      )}
      {g.steps.length > 0 && (
        <section className="panel mt-4"><h2 className="mt-0 text-xl">👣 {pick("Steps", "దశలు")}</h2>
          <ol className="m-0 grid list-none gap-3 p-0">{g.steps.map((s, i) => (
            <li key={i} className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-leaf-700 font-bold text-white">{i + 1}</span><span className="pt-1">{pick(s.en, s.te)}</span></li>))}</ol>
        </section>
      )}
      {(g.tips_en || g.tips_te) && <p className="notice mt-4">💡 {pick(g.tips_en ?? "", g.tips_te)}</p>}
      <p className="notice mt-4">⚠️ {pick(g.check_en, g.check_te)}</p>
      <div className="btn-row mt-4">
        {g.online_url && <a className="btn" href={g.online_url} target="_blank" rel="noopener noreferrer">{g.online_label ?? pick("Official website", "అధికారిక వెబ్‌సైట్")} ↗</a>}
        <ShareButton text={`${g.icon} ${heading}`} />
      </div>
      <p className="small muted mt-6">{pick("Something wrong or out of date? ", "ఏదైనా తప్పుగా లేదా పాతగా ఉందా? ")}<Link to="/contact?type=correction">{pick("Tell us", "మాకు చెప్పండి")}</Link></p>
    </div>
  );
}
