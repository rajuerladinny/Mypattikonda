import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { about } from "../../components/distText";
import { ShareButton } from "../../components/Share";
import { TownPageTop } from "../../components/TownPageTop";
import { KIND_ICON, kmText, useVillages, VillageRow, type Village } from "../../components/villages";
import { useLang } from "../../i18n";
import { appWords } from "../../inApp";
import { districtLine, useOoru } from "../../ooru";

/* One village near a town: how far it is, what is there (the closest to its centre first), what its editor wrote, and the
   other villages. The same page for every village of every town; the places come from the map data (backend villages.py). */

export interface Around { id: string; name: string; kind: string; kind_en: string; kind_te: string; lat: number; lon: number; dist: number }

const PARTS: { id: string; en: string; te: string; kinds: string[] }[] = [
  { id: "care", en: appWords("Health and school", "Schools"), te: appWords("వైద్యం, చదువు", "పాఠశాలలు"), kinds: ["hospital", "clinic", "pharmacy", "school"] },
  { id: "temples", en: "Temples and sights", te: "గుళ్లు, చూడదగ్గవి", kinds: ["heritage", "temple", "worship"] },
  { id: "travel", en: "Travel, money and fuel", te: "ప్రయాణం, డబ్బు, ఇంధనం", kinds: ["bus", "train", "bank", "atm", "loan", "fuel", "gas"] },
  { id: "shops", en: "Shops and offices", te: "దుకాణాలు, కార్యాలయాలు", kinds: ["grocery", "food", "hall", "vehicles", "office"] },
];
// Jumps to the first place of these kinds.
const JUMPS: [icon: string, en: string, te: string, kinds: string[]][] = [
  ["🏥", "Health", "వైద్యం", ["hospital", "clinic", "pharmacy"]], ["🎓", "School", "పాఠశాల", ["school"]], ["🛕", "Temples", "గుళ్లు", ["temple", "worship"]],
  ["🪨", "Sights", "చూడదగ్గవి", ["heritage"]], ["🚌", "Travel", "ప్రయాణం", ["bus", "train"]], ["🏦", "Money", "డబ్బు", ["bank", "atm", "loan"]],
  ["⛽", "Fuel", "ఇంధనం", ["fuel", "gas"]], ["🛒", "Shops", "దుకాణాలు", ["grocery", "food", "hall", "vehicles"]], ["🏛️", "Offices", "కార్యాలయాలు", ["office"]],
];

const ART = <svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="76" cy="20" r="10" fill="#ffd166" /><path d="M14 50h7v38h-7z" fill="#7a5230" />
  <circle cx="17" cy="42" r="15" fill="#2f8f63" /><circle cx="27" cy="50" r="9" fill="#3ba876" /><path d="M34 60 62 36l28 24z" fill="#c8452f" />
  <path d="M40 60h44v28H40z" fill="#fff4dc" /><path d="M56 68h12v20H56z" fill="#146145" /><path d="M44 66h8v8h-8zM72 66h8v8h-8z" fill="#9fc9e8" />
  <path d="M4 88h88" stroke="#dcece4" strokeWidth="3" /></svg>;

const mapAt = (p: { lat: number; lon: number }) => "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: `${p.lat},${p.lon}` });

const FIRST = 6;
/** The closest few, and the rest on a tap: a town like Dhone has more than twenty schools and hospitals. */
function Rows({ rows }: { rows: Around[] }) {
  const { pick, lang } = useLang();
  const [all, setAll] = useState(rows.length <= FIRST + 1);
  return (
    <>
      <ul className="village-list">{rows.map((p, i) => (
        <li key={p.id} id={p.id} hidden={!all && i >= FIRST}><a href={mapAt(p)} target="_blank" rel="noopener">
          <i style={{ background: KIND_ICON[p.kind]?.[1] }} aria-hidden="true">{KIND_ICON[p.kind]?.[0]}</i>
          <span><small>{pick(p.kind_en, p.kind_te)}</small><b>{p.name}</b></span><strong>{about(p.dist, lang)}</strong></a></li>))}</ul>
      {!all && <button type="button" className="btn btn-quiet mt-3" onClick={() => setAll(true)}>{pick(`Show all ${rows.length}`, `మొత్తం ${rows.length} చూపించు`)}</button>}
    </>
  );
}

export function VillagePage({ v, around, feed, listings }: { v: Village; around: Around[]; feed: ReactNode; listings: ReactNode }) {
  const { pick, lang } = useLang();
  const { town } = useOoru();
  const others = (useVillages().data ?? []).filter((x) => x.slug !== v.slug && x.near);
  const name = pick(v.name_en, v.name_te);
  const mandal = pick(v.mandal ?? "", v.mandal_te ?? v.mandal);
  const words = pick(v.summary_en ?? "", v.summary_te);
  const jumps = JUMPS.map((j) => ({ j, to: around.find((p) => j[3].includes(p.kind)) })).filter((x) => x.to);
  return (
    <>
      <TownPageTop title={name} line={`${pick("Near {town}", "{townTe} దగ్గర")} · ${v.district_en ? pick(`${v.district_en} district`, `${v.district_te ?? v.district_en} జిల్లా`) : districtLine(town, lang).split(" · ")[0]}`} art={ART}>
        <div className="village-facts">
          {v.road_km && <div><small>{pick("Road from {town}", "{townTe} నుండి రోడ్డు దూరం")}</small><b>{kmText(v.road_km, lang)}</b></div>}
          {mandal && <div><small>{pick("Mandal", "మండలం")}</small><b>{mandal}</b></div>}
          {words && <p>{words}{v.stories && <> <Link to="/stories">{pick("Read the stories", "కథలు చదవండి")} →</Link></>}</p>}
        </div>
        <div className="village-acts">
          {v.site && <a className="btn" href={v.site}>{pick(`Open the ${v.name_en} site`, `${v.name_te ?? v.name_en} సైట్ తెరవండి`)} →</a>}
          {v.latitude != null && v.longitude != null && <a className="btn" target="_blank" rel="noopener"
            href={"https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", destination: `${v.latitude},${v.longitude}` })}>🧭 {pick("Directions", "దారి చూపు")}</a>}
          <ShareButton small={false} text={v.road_km ? pick(`${v.name_en}: ${kmText(v.road_km, "en")} from {town}`, `${v.name_te ?? v.name_en}: {townTe} నుండి ${kmText(v.road_km, "te")}`) : name} />
        </div>
      </TownPageTop>
      <div className="wrap page-body">
        {jumps.length > 2 && <nav className="village-jump" aria-label={pick("On this page", "ఈ పేజీలో")}>
          {jumps.map(({ j, to }) => <a key={j[1]} href={`#${to!.id}`} onClick={(e) => { e.preventDefault(); (document.querySelector(`[id="${to!.id}"]:not([hidden])`) ?? document.getElementById(`v-${PARTS.find((x) => x.kinds.includes(to!.kind))!.id}`))?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}>
            <span aria-hidden="true">{j[0]}</span>{pick(j[1], j[2])}</a>)}</nav>}
        {feed}
        <div className="village-two">
          {PARTS.map((part) => {
            const rows = around.filter((p) => part.kinds.includes(p.kind));
            return rows.length > 0 && (
              <section key={part.id} className="page-part" aria-labelledby={`v-${part.id}`}>
                <h2 id={`v-${part.id}`}>{pick(part.en, part.te)}</h2>
                <Rows rows={rows} />
              </section>);
          })}
        </div>
        {around.length > 0 && <p className="small muted mt-3">{pick("Straight-line distance from the village centre. Tap a place to see it on the map. From OpenStreetMap and Overture maps; check before you go.",
          "ఊరి మధ్య నుండి నేరుగా కొలిచిన దూరం. మ్యాప్‌లో చూడటానికి స్థలంపై నొక్కండి. OpenStreetMap, Overture మ్యాప్‌ల నుండి; వెళ్లే ముందు సరిచూసుకోండి.")}</p>}
        {listings}
        {!v.site && <Link className="tell-card" to={`/add-place?in=${v.slug}`}><span aria-hidden="true">✍️</span>
          <span><b>{pick(`Do you live in ${v.name_en}?`, `మీరు ${v.name_te ?? v.name_en}లో ఉంటారా?`)}</b><small>{pick("Add a shop or service we missed. It's free.", "ఇక్కడ లేని దుకాణం, సేవ చేర్చండి. ఉచితం.")}</small></span><span aria-hidden="true">→</span></Link>}
        {!v.site && <p className="mt-2"><Link to="/contact?type=other">{pick(appWords("Is a temple, school or hospital missing? Tell us", "Is a temple or school missing? Tell us"), appWords("గుడి, పాఠశాల, ఆసుపత్రి లేవా? మాకు చెప్పండి", "గుడి, పాఠశాల లేవా? మాకు చెప్పండి"))} →</Link></p>}
        {others.length > 0 && <section className="page-part village-others" aria-labelledby="v-others">
          <h2 id="v-others">{pick("Other villages nearby", "చుట్టుపక్కల ఇతర ఊళ్లు")}</h2><p className="muted">{pick("Distances are from {town}", "దూరాలు {townTe} నుండి")}</p>
          <VillageRow rows={others} /></section>}
        <p className="mt-4"><Link to="/towns">{pick("All nearby towns and villages", "చుట్టుపక్కల అన్ని ఊళ్లు")} →</Link></p>
      </div>
    </>
  );
}
