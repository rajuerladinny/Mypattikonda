import { forApp } from "../inApp";
import { agreeFirst } from "../components/posting";
import { OwnerPhotos, type OwnerPhoto } from "../components/OwnerPhotos";
import { OwnerStock } from "../components/ShopStock";
import { rememberedShop } from "../components/StockAlerts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { request, type Notice } from "../api";
import { NoticeItem } from "../components/NoticeList";
import { OwnerOffers } from "./Business";
import { OwnerGoldRates } from "../components/OwnerGoldRates";
import { OwnerPlan } from "../components/OwnerPlan";
import { EnquiryAsk, OwnerShare } from "../components/OwnerTools";
import { PaidLabel } from "../components/Paid";
import { block, EVERY, HoursBlocks, isEmpty, slip, toBlocks, toSpec, useSay, type Block, type Rule } from "../components/HoursBlocks";
import { HoursList } from "../components/HoursList";
import { OwnerDashboard, OwnerSteps } from "../components/OwnerDashboard";
import { HighlightOffer, trackTap } from "../components/Promo";
import { TownChip, TownSelect, type TownRef } from "../components/TownSelect";
import { OwnerEnquiries, OwnerHallCalendar } from "./Weddings";
import { useLang } from "../i18n";
import { formatDate, telHref, todayIST, useTitle } from "../util";
import { ReportButton, ShareButton } from "../components/Share";
import { dailyNeeds } from "../components/dailyNeeds";
import { ooruSlug } from "../ooru";

/* Round 8 pages: community board, blood donors, schemes, exams, towns and the shop owner page.
   Text is written inline in English and Telugu with pick(). */

type Kind = "lost" | "found" | "sell" | "buy" | "rent" | "notice" | "hire" | "work";
// "hire" and "work" posts are made on the Farm hire page (they need the machine / work type).
const KINDS: { k: Kind; en: string; te: string; icon: string; farm?: boolean }[] = [
  { k: "lost", en: "Lost", te: "పోయింది", icon: "🔍" },
  { k: "found", en: "Found", te: "దొరికింది", icon: "🤲" },
  { k: "sell", en: "For sale", te: "అమ్మకానికి", icon: "🏷️" },
  { k: "buy", en: "Wanted", te: "కావాలి", icon: "🛒" },
  { k: "rent", en: "To rent", te: "అద్దెకు", icon: "🏠" },
  { k: "notice", en: "Notice", te: "ప్రకటన", icon: "📢" },
  { k: "hire", en: "Farm hire", te: "వ్యవసాయ యంత్రాలు అద్దెకు", icon: "🚜", farm: true },
  { k: "work", en: "Farm work", te: "వ్యవసాయ పనులు", icon: "👨‍🌾", farm: true },
];
interface Post {
  id: number; kind: Kind; title: string; description: string; area: string | null; price_rupees: number | null;
  author?: string; contact_name: string; contact_phone: string; expires_on: string; published_at: string | null; resolved_at: string | null;
  price_unit?: string | null; town?: TownRef | null; boosted_until?: string | null;
}
const hl = (p: { boosted_until?: string | null }) => !!p.boosted_until && p.boosted_until >= new Date().toISOString().slice(0, 10);
const PER: Record<string, [string, string]> = { hour: ["/hour", "/గంట"], acre: ["/acre", "/ఎకరా"], day: ["/day", "/రోజు"], trip: ["/trip", "/ట్రిప్"] };

function Crumbs({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {children}</nav>;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function Board() {
  const { pick, locale } = useLang();
  const title = pick("Community board", "కమ్యూనిటీ బోర్డు");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const kind = (sp.get("kind") as Kind | null) ?? null;
  const q = useQuery({ queryKey: ["board", kind], queryFn: () => request<Post[]>("/board", { params: { kind: kind ?? undefined } }) });
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <Crumbs>{title}</Crumbs>
      <div className="section-head"><h1 style={{ margin: 0 }}>{title}</h1>
        <div className="btn-row"><Link className="btn" to="/board/post">{pick("Post on the board", "బోర్డులో పెట్టండి")}</Link>
          <Link className="btn btn-quiet" to="/board/manage">{pick("Manage my post", "నా పోస్ట్")}</Link></div></div>
      <p>{pick("Lost something? Found something? Selling a bike or looking for a room? Post it here. Editors check every post before it appears.",
        "ఏదైనా పోయిందా? దొరికిందా? బైక్ అమ్మాలా, గది కావాలా? ఇక్కడ పెట్టండి. ప్రతి పోస్టును ఎడిటర్లు చూసిన తర్వాతే చూపిస్తాం.")}</p>
      <div className="seg" role="group" aria-label={pick("Filter", "వడపోత")} style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <button type="button" aria-pressed={!kind} onClick={() => setSp({})}>{pick("All", "అన్నీ")}</button>
        {KINDS.filter((k) => k.k !== "rent").map((k) => <button key={k.k} type="button" aria-pressed={kind === k.k} onClick={() => setSp({ kind: k.k })}>{k.icon} {pick(k.en, k.te)}</button>)}
        <Link to="/property" className="btn btn-quiet btn-small">🏡 {pick("Houses, plots, rent →", "ఇళ్లు, స్థలాలు, అద్దె →")}</Link>
      </div>
      <p className="notice" role="note">{pick("Never pay in advance to someone you haven't met. Meet in a public place, check the item, then pay.",
        "కలవని వ్యక్తికి ముందుగా డబ్బు పంపకండి. బహిరంగ ప్రదేశంలో కలిసి, వస్తువు చూసి, తర్వాతే చెల్లించండి.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("Nothing here yet.", "ఇక్కడ ఇంకా ఏమీ లేవు.")}</p>}
      <ul className="job-list">
        {q.data?.map((p) => {
          const k = KINDS.find((x) => x.k === p.kind)!;
          return (
            <li key={p.id} className={`panel board-post${p.resolved_at ? " is-resolved" : ""}${hl(p) ? " !border-turmeric-400 ring-2 ring-turmeric-200" : ""}`}>
              <div className="btn-row" style={{ marginBottom: 6 }}>
                <span className={`tag tag-${p.kind}`}>{k.icon} {pick(k.en, k.te)}</span>
                <TownChip town={p.town} />
                {hl(p) && <PaidLabel />}
                {p.resolved_at && <span className="tag">✅ {pick(p.kind === "lost" ? "Found" : p.kind === "found" ? "Returned" : "Closed",
                  p.kind === "lost" ? "దొరికింది" : p.kind === "found" ? "అప్పగించారు" : "ముగిసింది")}</span>}
                {p.price_rupees !== null && <span className="tag">{inr(p.price_rupees)}{p.price_unit && PER[p.price_unit] && pick(...PER[p.price_unit])}</span>}
              </div>
              <h2 style={{ fontSize: "1.125rem", margin: "0 0 4px" }}>{p.title}</h2>
              {p.area && <p className="small muted" style={{ margin: "0 0 6px" }}>📍 {p.area}</p>}
              <p style={{ whiteSpace: "pre-wrap" }}>{p.description}</p>
              {!p.resolved_at && <div className="btn-row" style={{ alignItems: "center" }}>
                <a className="btn" href={telHref(p.contact_phone)} onClick={() => hl(p) && trackTap("board", p.id)}>📞 {p.contact_name}</a>
                <a className="btn btn-whatsapp" href={`https://wa.me/91${p.contact_phone}`} onClick={() => hl(p) && trackTap("board", p.id)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <span className="small muted">{pick("Until", "వరకు")} {formatDate(p.expires_on, locale)}</span>
              </div>}
              <div className="post-actions"><ShareButton text={`${k.icon} ${p.title}${p.area ? ` · ${p.area}` : ""}`} path={`/board?kind=${p.kind}`} /><ReportButton kind="board" id={p.id} author={p.author} name={p.contact_name} /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PostBoard() {
  const { pick, lang } = useLang();
  const title = pick("Post on the board", "బోర్డులో పెట్టండి");
  useTitle(title);
  const [params]=useSearchParams();
  const guide=ooruSlug()==="bengaluru"?params.get("guide"):null;
  const need=dailyNeeds.find(n=>n.id===guide);
  const local=!!need||guide==="notice";
  const [f, setF] = useState({ kind: (need?"buy":local?"notice":"lost") as Kind,
    title: need?"Wanted: "+need.request+" in Kodigehalli":"", description: "", area: local?"Kodigehalli":"", price: "",
    contact_name: "", contact_phone: "", days_open: "30", agree: false, website: "", town_slug: local?"kodigehalli-kr-puram":"" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => request<{ reference: string; manage_key: string }>("/board", { body: {
      kind: f.kind, title: f.title, description: f.description, area: f.area || null, contact_name: f.contact_name,
      contact_phone: f.contact_phone, days_open: Number(f.days_open), agree: f.agree, website: f.website || null, lang, town_slug: f.town_slug || null,
      price_rupees: f.price && ["sell", "buy", "rent"].includes(f.kind) ? Number(f.price) : null } }),
  });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.75rem" }}>{pick("Thank you! An editor will check your post.", "ధన్యవాదాలు! ఎడిటర్ మీ పోస్టును పరిశీలిస్తారు.")}</h1>
        <p>{pick("Save these two codes. You need them to mark your post as found/sold or to remove it.",
          "ఈ రెండు కోడ్‌లు దాచుకోండి. పోస్టును 'దొరికింది/అమ్ముడైంది' అని గుర్తించడానికి లేదా తీసేయడానికి ఇవి కావాలి.")}</p>
        <p className="ref">{m.data.reference}</p>
        <p className="ref" style={{ fontSize: "1rem", wordBreak: "break-all" }}>{m.data.manage_key}</p>
        <Link className="btn" to="/board">{pick("Back to the board", "బోర్డుకు తిరిగి")}</Link>
        <HighlightOffer kind="board" reference={m.data.reference} />
      </div>
    </div>
  );
  const priced = ["sell", "buy", "rent"].includes(f.kind);
  return (
    <div className="wrap">
      <Crumbs><Link to="/board">{pick("Community board", "కమ్యూనిటీ బోర్డు")}</Link> / {title}</Crumbs>
      <h1>{title}</h1>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{pick("What kind of post?", "ఏ రకమైన పోస్ట్?")}</legend>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {KINDS.filter((k) => !k.farm && k.k !== "rent").map((k) => <button key={k.k} type="button" aria-pressed={f.kind === k.k} onClick={() => setF({ ...f, kind: k.k })}>{k.icon} {pick(k.en, k.te)}</button>)}
          </div>
          <p className="small muted" style={{ margin: "6px 0 0" }}>{pick("A house, plot, land or room to sell or rent out?", "ఇల్లు, స్థలం, భూమి, గది అమ్మాలా, అద్దెకు ఇవ్వాలా?")}{" "}
            <Link to="/property/post">{pick("Post it on the Property page, with photos", "ఫోటోలతో ఆస్తుల పేజీలో పెట్టండి")}</Link></p>
        </fieldset>
        <div className="field"><label htmlFor="b-title">{pick("Short title", "చిన్న శీర్షిక")}</label>
          <input id="b-title" className="input" value={f.title} onChange={set("title")} required minLength={4} maxLength={140}
            placeholder={pick("e.g. Lost black purse near bus stand", "ఉదా: బస్టాండ్ దగ్గర నల్ల పర్సు పోయింది")} /></div>
        <div className="field"><label htmlFor="b-desc">{pick("Details", "వివరాలు")}</label>
          <textarea id="b-desc" value={f.description} onChange={set("description")} required minLength={10} maxLength={1500} /></div>
        <TownSelect id="b-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} />
        <div className="field"><label htmlFor="b-area">{pick("Area or landmark", "ప్రాంతం లేదా గుర్తు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="b-area" className="input" value={f.area} onChange={set("area")} maxLength={120} /></div>
        {priced && <div className="field"><label htmlFor="b-price">{pick("Price (₹)", "ధర (₹)")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="b-price" className="input" type="number" inputMode="numeric" min={0} value={f.price} onChange={set("price")} /></div>}
        <div className="field"><label htmlFor="b-name">{pick("Your name", "మీ పేరు")}</label>
          <input id="b-name" className="input" value={f.contact_name} onChange={set("contact_name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
        <div className="field"><label htmlFor="b-phone">{pick("Mobile number", "మొబైల్ నంబర్")}</label>
          <input id="b-phone" className="input" type="tel" inputMode="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        <div className="field"><label htmlFor="b-days">{pick("Show for how many days?", "ఎన్ని రోజులు చూపించాలి?")}</label>
          <select id="b-days" value={f.days_open} onChange={set("days_open")}>{[7, 15, 30, 60].map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} style={{ width: 22, height: 22 }} required />
          <span>{pick("Show my name and mobile number on the post so people can contact me.", "నన్ను సంప్రదించడానికి నా పేరు, మొబైల్ నంబర్ పోస్టులో చూపించండి.")}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        <p className="small muted" style={{ margin: 0 }}>{pick("No links, no adult content, no animals or medicines for sale. Editors remove anything unsafe.",
          "లింకులు, అసభ్య విషయాలు, జంతువులు/మందుల అమ్మకాలు వద్దు. సురక్షితం కానివి ఎడిటర్లు తీసేస్తారు.")}</p>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button></div>
      </form>
    </div>
  );
}

export function ManageBoard() {
  const { pick } = useLang();
  const title = pick("Manage my post", "నా పోస్ట్");
  useTitle(title);
  const [reference, setRef] = useState("");
  const [key, setKey] = useState("");
  const m = useMutation({ mutationFn: (action: "resolve" | "remove") => request("/board/manage", { body: { reference, key, action } }) });
  return (
    <div className="wrap" style={{ maxWidth: 560 }}>
      <Crumbs><Link to="/board">{pick("Community board", "కమ్యూనిటీ బోర్డు")}</Link> / {title}</Crumbs>
      <h1>{title}</h1>
      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <div className="field"><label htmlFor="m-ref">{pick("Reference (BRD-…)", "రిఫరెన్స్ (BRD-…)")}</label>
          <input id="m-ref" className="input" value={reference} onChange={(e) => setRef(e.target.value)} required /></div>
        <div className="field"><label htmlFor="m-key">{pick("Private code", "ప్రైవేట్ కోడ్")}</label>
          <input id="m-key" className="input" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" /></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        {m.isSuccess && <p className="success" role="status">{pick("Done.", "పూర్తయింది.")}</p>}
        <div className="btn-row">
          <button type="button" className="btn" disabled={m.isPending || !reference || !key} onClick={() => m.mutate("resolve")}>{pick("Mark found / sold", "దొరికింది / అమ్ముడైంది")}</button>
          <button type="button" className="btn btn-quiet" disabled={m.isPending || !reference || !key} onClick={() => m.mutate("remove")}>{pick("Remove post", "పోస్ట్ తీసేయండి")}</button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- blood donors ---------------- */

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export function Blood() {
  const { pick } = useLang();
  const title = pick("Blood donors", "రక్తదాతలు");
  useTitle(title);
  const summary = useQuery({ queryKey: ["blood-summary"], queryFn: () => request<{ groups: { group: string; donors: number }[]; total: number }>("/blood/summary") });
  const [tab, setTab] = useState<"need" | "give" | "leave">(window.location.hash === "#donate" ? "give" : "need");
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <Crumbs>{title}</Crumbs>
      <h1>🩸 {title}</h1>
      <p className="lead">{pick("Need blood for a patient? Tell us and our volunteers will call donors of a matching group. Want to help? Join the donor list.",
        "రోగికి రక్తం కావాలా? మాకు చెప్పండి — వాలంటీర్లు సరిపోయే గ్రూప్ దాతలకు ఫోన్ చేస్తారు. సహాయం చేయాలనుకుంటున్నారా? దాతల జాబితాలో చేరండి.")}</p>
      <p className="panel panel-mist small">🔒 {pick("Donors' names and numbers are never shown on this website. They are stored encrypted and only our volunteers can see them, to call donors when someone needs blood.",
        "దాతల పేర్లు, నంబర్లు ఈ వెబ్‌సైట్‌లో ఎప్పుడూ కనిపించవు. అవి ఎన్‌క్రిప్ట్ చేసి భద్రపరుస్తాం; ఎవరికైనా రక్తం అవసరమైనప్పుడు ఫోన్ చేయడానికి మా వాలంటీర్లు మాత్రమే చూడగలరు.")}</p>
      {summary.data && summary.data.total > 0 && (
        <ul className="blood-groups" aria-label={pick("Donors by blood group", "బ్లడ్ గ్రూప్ వారీగా దాతలు")}>
          {summary.data.groups.map((g) => <li key={g.group}><strong>{g.group}</strong><span>{g.donors}</span></li>)}
        </ul>
      )}
      <div className="seg" role="tablist" style={{ margin: "16px 0" }}>
        <button role="tab" aria-selected={tab === "need"} aria-pressed={tab === "need"} onClick={() => setTab("need")}>{pick("I need blood", "రక్తం కావాలి")}</button>
        <button role="tab" aria-selected={tab === "give"} aria-pressed={tab === "give"} onClick={() => setTab("give")}>{pick("Become a donor", "దాతగా చేరండి")}</button>
        <button role="tab" aria-selected={tab === "leave"} aria-pressed={tab === "leave"} onClick={() => setTab("leave")}>{pick("Leave the list", "జాబితా నుంచి తొలగించండి")}</button>
      </div>
      {tab === "need" && <NeedBlood />}
      {tab === "give" && <GiveBlood />}
      {tab === "leave" && <LeaveDonors />}
      <p className="small muted" style={{ marginTop: 24 }}>{pick("In an emergency, also call 108 and the nearest blood bank. This list is run by volunteers and can't promise a donor.",
        "అత్యవసర పరిస్థితిలో 108 కి, దగ్గరి బ్లడ్ బ్యాంక్‌కు కూడా ఫోన్ చేయండి. ఈ జాబితాను వాలంటీర్లు నడుపుతారు; దాత దొరుకుతారని హామీ ఇవ్వలేం.")} <Link to="/emergency">{pick("Emergency numbers", "అత్యవసర నంబర్లు")}</Link></p>
    </div>
  );
}

function GroupSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const { pick } = useLang();
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">{pick("Choose", "ఎంచుకోండి")}</option>
      {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
    </select>
  );
}

function NeedBlood() {
  const { pick } = useLang();
  const [f, setF] = useState({ blood_group: "", units: "1", hospital: "", needed_by: todayIST(), contact_name: "", contact_phone: "", website: "" });
  const m = useMutation({ mutationFn: () => request<{ reference: string }>("/blood/requests", { body: { ...f, units: Number(f.units), website: f.website || null } }) });
  if (m.isSuccess) return <p className="success" role="status">{pick("Received. A volunteer will call you soon. Reference:", "అందింది. వాలంటీర్ త్వరలో ఫోన్ చేస్తారు. రిఫరెన్స్:")} <strong>{m.data.reference}</strong></p>;
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="field"><label htmlFor="n-g">{pick("Patient's blood group", "రోగి బ్లడ్ గ్రూప్")}</label><GroupSelect id="n-g" value={f.blood_group} onChange={(v) => setF({ ...f, blood_group: v })} /></div>
      <div className="field"><label htmlFor="n-u">{pick("Units needed", "ఎన్ని యూనిట్లు")}</label>
        <input id="n-u" className="input" type="number" min={1} max={10} value={f.units} onChange={(e) => setF({ ...f, units: e.target.value })} /></div>
      <div className="field"><label htmlFor="n-h">{pick("Hospital", "ఆసుపత్రి")}</label>
        <input id="n-h" className="input" value={f.hospital} onChange={(e) => setF({ ...f, hospital: e.target.value })} required minLength={3} /></div>
      <div className="field"><label htmlFor="n-d">{pick("Needed by", "ఎప్పటిలోగా")}</label>
        <input id="n-d" className="input" type="date" min={todayIST()} value={f.needed_by} onChange={(e) => setF({ ...f, needed_by: e.target.value })} required /></div>
      <div className="field"><label htmlFor="n-n">{pick("Your name", "మీ పేరు")}</label>
        <input id="n-n" className="input" value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} required minLength={2} /></div>
      <div className="field"><label htmlFor="n-p">{pick("Your mobile", "మీ మొబైల్")}</label>
        <input id="n-p" className="input" type="tel" value={f.contact_phone} onChange={(e) => setF({ ...f, contact_phone: e.target.value })} required /></div>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div><button className="btn" disabled={m.isPending}>{pick("Ask for blood", "రక్తం కోసం అభ్యర్థించండి")}</button></div>
    </form>
  );
}

function GiveBlood() {
  const { pick } = useLang();
  const [f, setF] = useState({ name: "", phone: "", blood_group: "", area: "", last_donated_on: "", age_ok: false, consent: false, website: "" });
  const m = useMutation({ mutationFn: () => request("/blood/donors", { body: { ...f, area: f.area || null, last_donated_on: f.last_donated_on || null, website: f.website || null } }) });
  if (m.isSuccess) return <p className="success" role="status">{pick("Thank you for joining! We'll only call when someone needs your blood group. You can leave any time.", "చేరినందుకు ధన్యవాదాలు! మీ గ్రూప్ రక్తం అవసరమైనప్పుడే ఫోన్ చేస్తాం. ఎప్పుడైనా తొలగించుకోవచ్చు.")}</p>;
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="field"><label htmlFor="d-n">{pick("Name", "పేరు")}</label>
        <input id="d-n" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} autoComplete="name" /></div>
      <div className="field"><label htmlFor="d-p">{pick("Mobile", "మొబైల్")}</label>
        <input id="d-p" className="input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required autoComplete="tel" /></div>
      <div className="field"><label htmlFor="d-g">{pick("Blood group", "బ్లడ్ గ్రూప్")}</label><GroupSelect id="d-g" value={f.blood_group} onChange={(v) => setF({ ...f, blood_group: v })} /></div>
      <div className="field"><label htmlFor="d-a">{pick("Area / village", "ప్రాంతం / గ్రామం")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
        <input id="d-a" className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></div>
      <div className="field"><label htmlFor="d-l">{pick("Last donated on", "చివరిసారి ఇచ్చిన తేదీ")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
        <input id="d-l" className="input" type="date" max={todayIST()} value={f.last_donated_on} onChange={(e) => setF({ ...f, last_donated_on: e.target.value })} /></div>
      <label className="check" style={{ display: "flex", gap: 10 }}><input type="checkbox" checked={f.age_ok} onChange={(e) => setF({ ...f, age_ok: e.target.checked })} style={{ width: 22, height: 22 }} required />
        <span>{pick("I am 18–65 years old, weigh over 45 kg and am in good health.", "నా వయసు 18–65, బరువు 45 కిలోలకు పైగా, ఆరోగ్యంగా ఉన్నాను.")}</span></label>
      <label className="check" style={{ display: "flex", gap: 10 }}><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} style={{ width: 22, height: 22 }} required />
        <span>{pick("Volunteers may call me when a patient needs my blood group. My details are kept private.", "రోగికి నా గ్రూప్ రక్తం అవసరమైనప్పుడు వాలంటీర్లు నాకు ఫోన్ చేయవచ్చు. నా వివరాలు గోప్యంగా ఉంటాయి.")}</span></label>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div><button className="btn" disabled={m.isPending}>{pick("Join the donor list", "దాతల జాబితాలో చేరండి")}</button></div>
    </form>
  );
}

function LeaveDonors() {
  const { pick } = useLang();
  const [phone, setPhone] = useState("");
  const m = useMutation({ mutationFn: () => request("/blood/donors/leave", { body: { phone } }) });
  if (m.isSuccess) return <p className="success" role="status">{pick("If that number was on the list, it has been removed completely.", "ఆ నంబర్ జాబితాలో ఉంటే, పూర్తిగా తొలగించాం.")}</p>;
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="field"><label htmlFor="l-p">{pick("The mobile number you joined with", "చేరినప్పుడు ఇచ్చిన మొబైల్ నంబర్")}</label>
        <input id="l-p" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></div>
      <div><button className="btn" disabled={m.isPending}>{pick("Remove me", "నన్ను తొలగించండి")}</button></div>
    </form>
  );
}

/* ---------------- schemes ---------------- */

interface Scheme {
  slug: string; level: "central" | "state"; topic: string; name_en: string; name_te: string | null; benefit_en: string; benefit_te: string | null;
  who_en: string; who_te: string | null; how_en: string; how_te: string | null; documents: string[]; official_url: string; checked_on: string;
}
const TOPICS = forApp<[string, string, string]>([["farmers", "Farmers", "రైతులు"], ["women", "Women", "మహిళలు"], ["students", "Students", "విద్యార్థులు"],
  ["health", "Health", "ఆరోగ్యం"], ["pensions", "Pensions", "పింఛన్లు"], ["housing", "Housing", "ఇళ్లు"], ["jobs", "Work", "ఉపాధి"]]);

export function Schemes() {
  const { pick } = useLang();
  const title = pick("Government schemes", "ప్రభుత్వ పథకాలు");
  useTitle(title);
  const [topic, setTopic] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["schemes"], queryFn: () => request<Scheme[]>("/schemes") });
  const rows = (q.data ?? []).filter((s) => !topic || s.topic === topic);
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <Crumbs>{title}</Crumbs>
      <h1>{title}</h1>
      <p className="lead">{pick("What each scheme gives, who can get it and how to apply, in plain words, with the official website.",
        "ప్రతి పథకం ఏమిస్తుంది, ఎవరు అర్హులు, ఎలా దరఖాస్తు చేయాలి — సులభమైన మాటల్లో, అధికారిక వెబ్‌సైట్‌తో.")}</p>
      <p className="notice" role="note">{pick("Amounts and rules change. Always confirm at your village/ward secretariat. Never pay anyone to 'get' a scheme: applying is free.",
        "మొత్తాలు, నియమాలు మారుతుంటాయి. ఎప్పుడూ గ్రామ/వార్డు సచివాలయంలో నిర్ధారించుకోండి. పథకం 'ఇప్పిస్తామని' ఎవరికీ డబ్బు ఇవ్వకండి — దరఖాస్తు ఉచితం.")}</p>
      <div className="seg" style={{ flexWrap: "wrap", marginBottom: 16 }}>
        <button type="button" aria-pressed={!topic} onClick={() => setTopic(null)}>{pick("All", "అన్నీ")}</button>
        {TOPICS.map(([k, en, te]) => <button key={k} type="button" aria-pressed={topic === k} onClick={() => setTopic(k)}>{pick(en, te)}</button>)}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      <ul className="scheme-list">
        {rows.map((s) => (
          <li key={s.slug} className="panel">
            <span className="tag">{s.level === "central" ? pick("Central government", "కేంద్ర ప్రభుత్వం") : pick("Andhra Pradesh", "ఆంధ్రప్రదేశ్")}</span>
            <h2 style={{ fontSize: "1.1875rem", margin: "8px 0 6px" }}><Link to={`/schemes/${s.slug}`}>{pick(s.name_en, s.name_te)}</Link></h2>
            <p style={{ margin: 0 }}>{pick(s.benefit_en, s.benefit_te)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SchemePage() {
  const { slug = "" } = useParams();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["scheme", slug], queryFn: () => request<Scheme>(`/schemes/${encodeURIComponent(slug)}`) });
  const s = q.data;
  useTitle(s ? pick(s.name_en, s.name_te) : pick("Government schemes", "ప్రభుత్వ పథకాలు"));
  if (q.isError) return <div className="wrap"><p className="error-box">{q.error.message}</p></div>;
  if (!s) return <div className="wrap skeleton" style={{ height: 300, marginTop: 32 }} />;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <Crumbs><Link to="/schemes">{pick("Government schemes", "ప్రభుత్వ పథకాలు")}</Link> / {pick(s.name_en, s.name_te)}</Crumbs>
      <h1>{pick(s.name_en, s.name_te)}</h1>
      <section className="panel"><h2>{pick("What you get", "ఏమి లభిస్తుంది")}</h2><p>{pick(s.benefit_en, s.benefit_te)}</p></section>
      <section className="panel"><h2>{pick("Who can get it", "ఎవరు అర్హులు")}</h2><p>{pick(s.who_en, s.who_te)}</p></section>
      <section className="panel"><h2>{pick("How to apply", "ఎలా దరఖాస్తు చేయాలి")}</h2><p>{pick(s.how_en, s.how_te)}</p>
        {s.documents.length > 0 && <><h3 style={{ fontSize: "1rem" }}>{pick("Documents to keep ready", "సిద్ధంగా ఉంచుకోవాల్సిన పత్రాలు")}</h3>
          <ul>{s.documents.map((d) => <li key={d}>{d}</li>)}</ul></>}
      </section>
      <div className="btn-row">
        <a className="btn" href={s.official_url} target="_blank" rel="noopener noreferrer">{pick("Official website", "అధికారిక వెబ్‌సైట్")} ↗</a>
        <ShareButton small={false} text={`${pick(s.name_en, s.name_te)}: ${pick(s.benefit_en, s.benefit_te)}`} />
      </div>
      <p className="small muted" style={{ marginTop: 16 }}>{pick("Checked on", "పరిశీలించిన తేదీ")} {formatDate(s.checked_on, locale)}. {pick("Confirm at your village/ward secretariat before applying.", "దరఖాస్తు చేసే ముందు గ్రామ/వార్డు సచివాలయంలో నిర్ధారించుకోండి.")}</p>
    </div>
  );
}

/* ---------------- exams ---------------- */

interface Exam { id: number; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null; starts_at: string; source: string | null }

export function Exams() {
  const { pick, locale } = useLang();
  const title = pick("Exams and results", "పరీక్షలు, ఫలితాలు");
  useTitle(title);
  const q = useQuery({ queryKey: ["exams"], queryFn: () => request<Exam[]>("/exams") });
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <Crumbs>{title}</Crumbs>
      <div className="section-head"><h1 style={{ margin: 0 }}>📝 {title}</h1><Link className="btn" to="/alerts">{pick("Get alerts on my phone", "నా ఫోన్‌కు అలర్ట్‌లు")}</Link></div>
      <p>{pick("Exam dates, hall tickets and results for SSC, Intermediate, DSC, police, group exams and more. Always download from the official website.",
        "ఎస్‌ఎస్‌సీ, ఇంటర్, డీఎస్సీ, పోలీస్, గ్రూప్ పరీక్షల తేదీలు, హాల్ టికెట్లు, ఫలితాలు. ఎప్పుడూ అధికారిక వెబ్‌సైట్ నుంచే డౌన్‌లోడ్ చేయండి.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("No exam news right now. Turn on alerts to hear first.", "ప్రస్తుతం పరీక్షల వార్తలు లేవు. ముందుగా తెలుసుకోవడానికి అలర్ట్‌లు ఆన్ చేయండి.")}</p>}
      <ul className="job-list">
        {q.data?.map((x) => {
          const link = x.source && /^https?:\/\//.test(x.source) ? x.source : null;
          return (
            <li key={x.id} className="panel">
              <p className="small muted" style={{ margin: 0 }}>{formatDate(x.starts_at, locale)}</p>
              <h2 style={{ fontSize: "1.125rem", margin: "4px 0" }}>{pick(x.title_en, x.title_te)}</h2>
              {(x.body_en || x.body_te) && <p style={{ whiteSpace: "pre-wrap" }}>{pick(x.body_en ?? "", x.body_te)}</p>}
              {link && <a className="btn btn-secondary" href={link} target="_blank" rel="noopener noreferrer">{pick("Official website", "అధికారిక వెబ్‌సైట్")} ↗</a>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------- towns ---------------- */

interface Town { slug: string; name_en: string; name_te: string | null; kind: string; mandal: string | null; summary_en: string | null; summary_te: string | null; road_km: number | null }

export function Towns() {
  const { pick } = useLang();
  const title = pick("Nearby towns and villages", "చుట్టుపక్కల ఊళ్లు");
  useTitle(title);
  const q = useQuery({ queryKey: ["towns"], queryFn: () => request<Town[]>("/towns") });
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <Crumbs>{title}</Crumbs>
      <h1>{title}</h1>
      <p>{pick("Shops, services and news from the mandals and villages around {town}. More towns are added as local editors join.",
        "{townTe} చుట్టుపక్కల మండలాలు, గ్రామాల దుకాణాలు, సేవలు. స్థానిక ఎడిటర్లు చేరేకొద్దీ మరిన్ని ఊళ్లు చేరుస్తాం.")}</p>
      <ul className="tiles">
        {q.data?.map((tw) => (
          <li key={tw.slug}><Link className="tile" to={`/towns/${tw.slug}`}><span className="tile-icon" aria-hidden="true">🏘️</span>
            <span>{pick(tw.name_en, tw.name_te)}{tw.road_km && <small className="muted"> · {tw.road_km} km</small>}</span></Link></li>
        ))}
      </ul>
      <p className="small muted">{pick("Want your village on the site? ", "మీ ఊరు సైట్‌లో కావాలా? ")}<Link to="/contact?type=other">{pick("Become a local editor", "స్థానిక ఎడిటర్‌గా చేరండి")}</Link></p>
    </div>
  );
}

export function TownPage() {
  const { slug = "" } = useParams();
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["town", slug], queryFn: () => request<TownData>(`/towns/${encodeURIComponent(slug)}`) });
  const tw = q.data?.town;
  useTitle(tw ? pick(tw.name_en, tw.name_te) : pick("Nearby towns", "చుట్టుపక్కల ఊళ్లు"));
  if (q.isError) return <div className="wrap"><p className="error-box">{q.error.message}</p></div>;
  if (!tw) return <div className="wrap skeleton" style={{ height: 240, marginTop: 32 }} />;
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <Crumbs><Link to="/towns">{pick("Nearby towns", "చుట్టుపక్కల ఊళ్లు")}</Link> / {pick(tw.name_en, tw.name_te)}</Crumbs>
      <h1>{pick(tw.name_en, tw.name_te)}</h1>
      <p className="muted">{tw.mandal && <>{pick("Mandal", "మండలం")}: {tw.mandal}</>}{tw.road_km && <> · {tw.road_km} km {pick("from {town}", "{townTe} నుండి")}</>}</p>
      {(tw.summary_en || tw.summary_te) && <p className="lead">{pick(tw.summary_en ?? "", tw.summary_te)}</p>}
      <TownFeed d={q.data!} name={pick(tw.name_en, tw.name_te)} />
      <h2>{pick("Listings", "జాబితా")}</h2>
      {q.data!.places.length === 0 ? <p className="panel panel-mist">{pick("No listings here yet.", "ఇక్కడ ఇంకా జాబితాలు లేవు.")} <Link to="/list-your-shop">{pick("List your shop", "మీ దుకాణం చేర్చండి")}</Link></p> : (
        <ul className="link-list">{q.data!.places.map((p) => <li key={p.slug}><Link to={p.path}>{pick(p.name_en, p.name_te)}</Link> <span className="small muted">· {pick(p.category_en, p.category_te)}</span></li>)}</ul>
      )}
    </div>
  );
}

interface TownData {
  town: Town; places: { slug: string; name_en: string; name_te: string | null; path: string; category_en: string; category_te: string | null }[];
  notices: Notice[]; events: { title_en: string; title_te: string | null; venue: string | null; starts_at: string; all_day: boolean }[];
  news: { id: number; title: string; place: string | null; published_at: string | null }[];
  board: { id: number; kind: string; title: string; area: string | null; contact_name: string; contact_phone: string }[];
}

/** A nearby town's own notices, events, news and board posts, kept by its local editor. */
function TownFeed({ d, name }: { d: TownData; name: string }) {
  const { pick, locale } = useLang();
  const empty = !d.notices.length && !d.events.length && !d.news.length && !d.board.length;
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <section className="my-6 grid gap-4" aria-label={pick(`What's happening in ${name}`, `${name}లో విశేషాలు`)}>
      {empty && <p className="panel panel-mist" style={{ margin: 0 }}>{pick(`No notices or news from ${name} yet. Know something? Send local news or post on the board, and choose ${name}.`,
        `${name} నుండి ఇంకా ప్రకటనలు, వార్తలు లేవు. మీకు తెలిస్తే వార్త పంపండి లేదా బోర్డులో పెట్టండి, ఊరుగా ${name} ఎంచుకోండి.`)}
        {" "}<Link to="/local-news/post">{pick("Send news", "వార్త పంపండి")}</Link> · <Link to="/board/post">{pick("Post on the board", "బోర్డులో పెట్టండి")}</Link></p>}
      {d.notices.length > 0 && <div className="panel"><h2 className="mt-0 text-xl">📢 {pick("Notices", "ప్రకటనలు")}</h2><ul className="notice-list">{d.notices.map((n) => <NoticeItem key={n.id} n={n} compact />)}</ul></div>}
      {d.events.length > 0 && <div className="panel"><h2 className="mt-0 text-xl">🎉 {pick("Coming up", "రాబోయే కార్యక్రమాలు")}</h2>
        <ul className="m-0 grid list-none gap-2 p-0">{d.events.map((e, i) => <li key={i}><strong>{pick(e.title_en, e.title_te)}</strong> <span className="text-sm text-ink-2">· {when(e.starts_at)}{e.venue && ` · ${e.venue}`}</span></li>)}</ul></div>}
      {d.news.length > 0 && <div className="panel"><h2 className="mt-0 text-xl">📰 {pick("Local news", "స్థానిక వార్తలు")}</h2>
        <ul className="m-0 grid list-none gap-2 p-0">{d.news.map((n) => <li key={n.id}><Link to={`/local-news/${n.id}`} className="font-semibold">{n.title}</Link>{n.place && <span className="text-sm text-ink-2"> · {n.place}</span>}</li>)}</ul></div>}
      {d.board.length > 0 && <div className="panel"><h2 className="mt-0 text-xl">📌 {pick("Community board", "కమ్యూనిటీ బోర్డు")}</h2>
        <ul className="m-0 grid list-none gap-2 p-0">{d.board.map((b) => <li key={b.id} className="flex flex-wrap items-center justify-between gap-2"><span><strong>{b.title}</strong>{b.area && <span className="text-sm text-ink-2"> · {b.area}</span>}</span>
          <a className="btn btn-small" href={telHref(b.contact_phone)}>📞 {b.contact_name}</a></li>)}</ul></div>}
    </section>
  );
}

/* ---------------- shop owner page ---------------- */

interface OwnerData { slug: string; name_en: string; status: string; photos?: OwnerPhoto[]; max_photos?: number; current: { phone: string | null; whatsapp: string | null; summary: string | null; description: string | null; hours: { label: string; value: string }[]; upi_id: string | null }; opening_hours?: Rule[]; pending: Record<string, unknown>; pending_at: string | null }

const SENT: Record<string, [string, string]> = { phone: ["phone", "ఫోన్"], whatsapp: ["WhatsApp", "వాట్సాప్"], summary: ["summary", "పరిచయం"], description: ["about your shop", "దుకాణం గురించి"], hours: ["opening hours", "తెరిచే సమయాలు"], upi_id: ["UPI ID", "UPI ID"] };

export function OwnerPortal() {
  const { pick } = useLang();
  useTitle(pick("Update your shop", "మీ దుకాణం వివరాలు మార్చండి"));
  const [key, setKey] = useState("");
  useEffect(() => {
    // The key is in the address after "#", so it never reaches server logs. Keep it for this tab only.
    const h = window.location.hash.slice(1);
    if (h) { sessionStorage.setItem("ptk-owner", h); history.replaceState(history.state, "", window.location.pathname+window.location.search); }
    setKey(h || sessionStorage.getItem("ptk-owner") || rememberedShop() || "");
  }, []);
  const opts = { headers: { "X-Owner-Key": key, "X-Location": ooruSlug() } };
  const q = useQuery({ queryKey: ["owner", key], enabled: !!key, retry: false,
    queryFn: async () => { const r = await fetch("/api/owner/me", opts); if (!r.ok) throw new Error((await r.json()).detail); return r.json() as Promise<OwnerData> } });
  const [f, setF] = useState<{ phone: string; whatsapp: string; summary: string; description: string; upi_id: string; note: string } | null>(null);
  useEffect(() => {
    // What was sent and still waits counts as filled in: sending one more thing keeps it.
    if (q.data && !f) { const c = { ...q.data.current, ...q.data.pending } as OwnerData["current"]; setF({ phone: c.phone ?? "", whatsapp: c.whatsapp ?? "", summary: c.summary ?? "", description: c.description ?? "",
      upi_id: c.upi_id ?? "", note: "" }); }
  }, [q.data, f]);
  const save = useMutation({ mutationFn: async () => {
    const wrong = blocks && !isEmpty(blocks) ? slip(blocks, say) : null;
    if (wrong) throw new Error(wrong);
    const times = !blocks ? {} : isEmpty(blocks) ? (q.data!.current.hours.length ? { hours: [] } : {}) : { opening_hours: toSpec(blocks) };
    await agreeFirst();
    const r = await fetch("/api/owner/me", { method: "POST", headers: { ...opts.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ phone: f!.phone || null, whatsapp: f!.whatsapp || null, summary: f!.summary || null, description: f!.description || null, ...times, upi_id: f!.upi_id || null, note: f!.note || null }) });
    const d = await r.json(); if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : d.detail?.map((x: { msg: string }) => x.msg).join(" ")); return d;
  }, onSuccess: () => q.refetch() });
  const say = useSay();
  const sentHours = q.data?.pending as { hours?: { label: string; value: string }[]; opening_hours?: Rule[] } | undefined;
  const rules = sentHours?.hours ? sentHours.opening_hours ?? [] : q.data?.opening_hours ?? [];
  const typed = rules.length ? [] : sentHours?.hours ?? q.data?.current.hours ?? []; // hours in someone's own words, from before the buttons
  const [picked, setPicked] = useState<Block[] | null>(null);
  const blocks = picked ?? (typed.length ? null : toBlocks(rules));
  const late = blocks?.some((b) => (b.opens && b.closes && b.closes < b.opens) || (b.opens2 && b.closes2 && b.closes2 < b.opens2));
  if (!key || q.isError) return <div className="wrap" style={{ maxWidth: 560, paddingTop: 32 }}><h1>{pick("Update your shop", "మీ దుకాణం వివరాలు మార్చండి")}</h1>
    <p className="panel panel-mist">{q.isError ? q.error.message : pick("Open the private link the {town} editors sent you.", "{townTe} ఎడిటర్లు పంపిన ప్రైవేట్ లింక్‌ను తెరవండి.")}</p></div>;
  if (!q.data || !f) return <div className="wrap skeleton" style={{ height: 300, marginTop: 32 }} />;
  const draft = q.data.status === "draft"; // not on the site yet: only what gets it there, the rest opens afterwards
  const inp = (k: keyof typeof f, label: string, type = "text") => (
    <div className="field"><label htmlFor={`o-${k}`}>{label}</label><input id={`o-${k}`} className="input" type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>);
  return (
    <div className="wrap" style={{ maxWidth: 640 }}>
      <h1>{q.data.name_en}</h1>
      {draft ? <OwnerSteps current={q.data.current} pending={q.data.pending} photos={q.data.photos ?? []} />
        : <><OwnerDashboard ownerKey={key} current={q.data.current} pending={!!q.data.pending_at}/><EnquiryAsk ownerKey={key} />
          <p className="muted">{pick("Change your shop's details below. The {town} editors check every change before it goes live, usually within a day.",
            "క్రింద మీ దుకాణ వివరాలు మార్చండి. ప్రతి మార్పును {townTe} ఎడిటర్లు పరిశీలించి, సాధారణంగా ఒక రోజులో ప్రచురిస్తారు.")}</p></>}
      <OwnerStock ownerKey={key} />
      <OwnerGoldRates ownerKey={key} />
      {q.data.pending_at && <p className="notice">⏳ {pick("Your last changes are waiting for an editor:", "మీ చివరి మార్పులు ఎడిటర్ పరిశీలనలో ఉన్నాయి:")} {Object.keys(q.data.pending).filter((k) => k !== "note" && k !== "opening_hours").map((k) => pick(...(SENT[k] ?? [k, k]))).join(", ")}</p>}
      <form className="form" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {inp("phone", pick("Phone", "ఫోన్"), "tel")}
        {!draft && <>{inp("whatsapp", pick("WhatsApp", "వాట్సాప్"), "tel")}
        {inp("summary", pick("One-line summary", "ఒక వాక్యంలో పరిచయం"))}
        <div className="field"><label htmlFor="o-desc">{pick("About your shop", "మీ దుకాణం గురించి")}</label><textarea id="o-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={4000} />
          <small className="muted">{f.description.length} / 4000</small>
        </div>
        <details className="panel panel-mist">
          <summary className="cursor-pointer py-3 font-semibold">{say("Preview shop description", "దుకాణం వివరాల ప్రివ్యూ", "ಅಂಗಡಿ ವಿವರಗಳ ಮುನ್ನೋಟ")}</summary>
          <div className="break-words">
            <h2>{q.data.name_en}</h2>
            {f.summary.trim() && <p><strong>{f.summary}</strong></p>}
            {f.description.trim() && <p className="whitespace-pre-wrap">{f.description}</p>}
            {!f.summary.trim() && !f.description.trim() && <p>{say("Add a summary or description above.", "పైన పరిచయం లేదా వివరాలు రాయండి.", "ಮೇಲೆ ಪರಿಚಯ ಅಥವಾ ವಿವರಗಳನ್ನು ಬರೆಯಿರಿ.")}</p>}
          </div>
          <small>{say("Only you see this preview. An editor reviews submitted changes.", "ఈ ప్రివ్యూ మీకు మాత్రమే కనిపిస్తుంది. పంపిన మార్పులను ఎడిటర్ పరిశీలిస్తారు.", "ಈ ಮುನ್ನೋಟ ನಿಮಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಕಳುಹಿಸಿದ ಬದಲಾವಣೆಗಳನ್ನು ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.")}</small>
        </details></>}
        <div id="o-hours" tabIndex={-1} role="group" aria-label={say("Opening hours", "తెరిచే సమయాలు", "ತೆರೆಯುವ ಸಮಯ")}>
          {blocks ? <HoursBlocks id="o" blocks={blocks} onChange={setPicked} required={false} />
            : <><strong>{say("Opening hours", "తెరిచే సమయాలు", "ತೆರೆಯುವ ಸಮಯ")}</strong><HoursList rows={typed} />
              <button type="button" className="btn btn-quiet btn-small" onClick={() => setPicked([block(EVERY)])}>{say("Change the hours", "సమయాలు మార్చండి", "ಸಮಯ ಬದಲಿಸಿ")}</button></>}
          {late && <p className="notice" role="status">{say("A closing time is before its opening time, so this means after midnight. If not, check am and pm.",
            "మూసే సమయం తెరిచే సమయం కంటే ముందు ఉంది, అంటే అర్ధరాత్రి తర్వాత అని అర్థం. కాకపోతే am, pm సరిచూడండి.", "ಮುಚ್ಚುವ ಸಮಯ ತೆರೆಯುವ ಸಮಯಕ್ಕಿಂತ ಮೊದಲಿದೆ, ಅಂದರೆ ಮಧ್ಯರಾತ್ರಿಯ ನಂತರ ಎಂದರ್ಥ. ಇಲ್ಲದಿದ್ದರೆ am, pm ಪರಿಶೀಲಿಸಿ.")}</p>}
        </div>
        {!draft && <>{inp("upi_id", pick("UPI ID for payments (e.g. ramstores@okaxis)", "చెల్లింపుల కోసం UPI ID (ఉదా: ramstores@okaxis)"))}
        <p className="help">{pick("Customers will see a 'Pay by UPI' button and QR code. Double-check the ID: payments go straight to it.", "కస్టమర్లకు 'UPI తో చెల్లించండి' బటన్, QR కోడ్ కనిపిస్తాయి. ID సరిగ్గా ఉందో చూసుకోండి: డబ్బు నేరుగా దానికే వెళ్తుంది.")}</p>
        {inp("note", pick("Message to the editors (optional)", "ఎడిటర్లకు సందేశం (ఐచ్ఛికం)"))}</>}
        {save.isError && <p className="error-box" role="alert">{save.error.message}</p>}
        {save.isSuccess && <p className="success" role="status">{pick("Sent! An editor will check and publish it.", "పంపాం! ఎడిటర్ పరిశీలించి ప్రచురిస్తారు.")}</p>}
        <div><button className="btn" disabled={save.isPending}>{draft ? pick("Send", "పంపండి") : pick("Send changes", "మార్పులు పంపండి")}</button></div>
      </form>
      {/* A server still on the version before this page (during an update) sends no photos: the rest has to open. */}
      {q.data.photos && <OwnerPhotos ownerKey={key} photos={q.data.photos} max={q.data.max_photos ?? 5} onChange={() => q.refetch()} />}
      {!draft && <><OwnerEnquiries ownerKey={key} />
        <OwnerHallCalendar ownerKey={key} />
        <OwnerOffers ownerKey={key} />
        <OwnerShare ownerKey={key} />
        <OwnerPlan ownerKey={key} /></>}
      <p className="small muted" style={{ marginTop: 16 }}>🔒 {pick("Keep this link private: anyone with it can suggest changes to your shop. Lost it or shared it by mistake? Ask the editors for a new one; the old one then stops working.",
        "ఈ లింక్‌ను గోప్యంగా ఉంచండి. పోయినా, పొరపాటున పంపినా ఎడిటర్లను కొత్తది అడగండి; పాతది పనిచేయదు.")}</p>
    </div>
  );
}
