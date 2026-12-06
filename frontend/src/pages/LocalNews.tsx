import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ReportButton, ShareButton } from "../components/Share";
import { TownChip, TownSelect, type TownRef } from "../components/TownSelect";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { timeAgo, useTitle } from "../util";
import { NotFound } from "./NotFound";

/* Local news (మన ఊరి వార్తలు) sent in by residents: school results, sports, health camps, farming,
   town happenings. An editor checks every story before it appears. The sender's phone is never shown. */

type Cat = "town" | "school" | "sports" | "health" | "farming" | "other";
interface Photo { src: string; width: number | null; height: number | null; variants: { width: number; height: number; url: string }[] }
export interface Story {
  id: number; town?: TownRef | null; category: Cat; title: string; body: string; place: string | null; reporter_name: string | null;
  lang: string; published_at: string | null; photo: Photo | null;
}

export const NEWS_CATS: { k: Cat; icon: string; en: string; te: string }[] = [
  { k: "town", icon: "🏘️", en: "Town", te: "ఊరు" },
  { k: "school", icon: "🎓", en: "Schools", te: "పాఠశాలలు" },
  { k: "sports", icon: "🏏", en: "Sports", te: "క్రీడలు" },
  { k: "health", icon: "🩺", en: "Health", te: "ఆరోగ్యం" },
  { k: "farming", icon: "🌾", en: "Farming", te: "వ్యవసాయం" },
  { k: "other", icon: "📰", en: "Other", te: "ఇతరాలు" },
];
const catOf = (k: Cat) => NEWS_CATS.find((c) => c.k === k) ?? NEWS_CATS[5];
const photoUrl = (p: Photo | null, want = 960) => (p ? (p.variants.find((v) => v.width >= want) ?? p.variants[p.variants.length - 1])?.url ?? p.src : null);

function StoryCard({ s }: { s: Story }) {
  const { pick, locale } = useLang();
  const c = catOf(s.category);
  return (
    <li>
      <Link to={`/local-news/${s.id}`} className="panel news-card">
        {s.photo && <img src={photoUrl(s.photo, 480)!} alt="" loading="lazy" width={s.photo.width ?? undefined} height={s.photo.height ?? undefined} />}
        <span className="news-card-body">
          {s.town && <span><TownChip town={s.town} /></span>}
          <span className="small muted">{c.icon} {pick(c.en, c.te)}{s.place && ` · ${s.place}`}{s.published_at && ` · ${timeAgo(s.published_at, locale)}`}</span>
          <strong lang={s.lang}>{s.title}</strong>
          <span className="small news-card-text" lang={s.lang}>{s.body.slice(0, 160)}{s.body.length > 160 ? "…" : ""}</span>
        </span>
      </Link>
    </li>
  );
}

export function LocalNews() {
  const { pick } = useLang();
  const title = pick("Local news", "మన ఊరి వార్తలు");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const cat = sp.get("c") as Cat | null;
  const q = useQuery({ queryKey: ["local-news", cat], queryFn: () => request<Story[]>("/local-news", { params: { category: cat ?? undefined } }) });
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>📰 {title}</h1>
        <Link className="btn" to="/local-news/post">✍️ {pick("Send news", "వార్త పంపండి")}</Link>
      </div>
      <p className="muted">{pick("News from {town}, sent in by residents and checked by our editors before it appears.",
        "{townTe} ప్రజలు పంపిన వార్తలు. ఎడిటర్లు పరిశీలించిన తర్వాతే కనిపిస్తాయి.")}</p>
      <div className="seg" role="group" style={{ flexWrap: "wrap", marginBottom: 16 }}>
        <button type="button" aria-pressed={!cat} onClick={() => setSp({})}>{pick("All", "అన్నీ")}</button>
        {NEWS_CATS.map((c) => <button key={c.k} type="button" aria-pressed={cat === c.k} onClick={() => setSp({ c: c.k })}>{c.icon} {pick(c.en, c.te)}</button>)}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.data && q.data.length > 0 && <ul className="cards-grid grid-2 news-cards">{q.data.map((s) => <StoryCard key={s.id} s={s} />)}</ul>}
      {q.data && q.data.length === 0 && (
        <div className="panel panel-mist">
          <p style={{ marginTop: 0 }}>{pick("No stories here yet. Did something happen in {town}? A school prize, a health camp, a match, a new road? Tell everyone.",
            "ఇంకా వార్తలు లేవు. {townTe}లో ఏదైనా జరిగిందా? పాఠశాల బహుమతి, ఆరోగ్య శిబిరం, మ్యాచ్, కొత్త రోడ్డు? అందరికీ చెప్పండి.")}</p>
          <Link className="btn" to="/local-news/post">{pick("Send the first story", "మొదటి వార్త పంపండి")}</Link>
        </div>
      )}
    </div>
  );
}

export function StoryPage() {
  const { id = "" } = useParams();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["local-news-item", id], queryFn: () => request<Story>(`/local-news/${encodeURIComponent(id)}`), retry: false });
  const s = q.data;
  useTitle(s ? s.title : pick("Local news", "మన ఊరి వార్తలు"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (!s) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  const c = catOf(s.category);
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/local-news">{pick("Local news", "మన ఊరి వార్తలు")}</Link> / {pick(c.en, c.te)}</nav>
      <article className="story">
        <p className="small muted" style={{ marginBottom: 4 }}>{c.icon} {pick(c.en, c.te)}{s.place && ` · ${s.place}`}{s.published_at && ` · ${timeAgo(s.published_at, locale)}`}</p>
        <h1 lang={s.lang}>{s.title}</h1>
        {s.photo && <img className="story-photo" src={photoUrl(s.photo)!} alt="" width={s.photo.width ?? undefined} height={s.photo.height ?? undefined} />}
        {s.body.split(/\n{2,}/).map((para, i) => <p key={i} lang={s.lang}>{para}</p>)}
        <p className="small muted">{s.reporter_name ? pick(`Sent by ${s.reporter_name}`, `పంపినవారు: ${s.reporter_name}`) : pick("Sent by a resident", "ఒక పౌరుడు పంపారు")} · {pick("checked by {town} editors", "{townTe} ఎడిటర్లు పరిశీలించారు")}</p>
      </article>
      <div className="btn-row" style={{ alignItems: "center" }}>
        <ShareButton small={false} text={`📰 ${s.title}`} />
        <ReportButton kind="news" id={s.id} />
      </div>
      <p style={{ marginTop: 24 }}><Link className="btn btn-quiet" to="/local-news/post">{pick("Send your own news", "మీ వార్త పంపండి")}</Link></p>
    </div>
  );
}

export function PostStory() {
  const { pick, lang } = useLang();
  const title = pick("Send local news", "వార్త పంపండి");
  useTitle(title);
  const [cat, setCat] = useState<Cat>("town");
  const [f, setF] = useState({ title: "", body: "", place: "", reporter_name: "", contact_phone: "", website: "", town: "" });
  const [confirm, setConfirm] = useState(false);
  const { file: photo, choose: setPhoto, busy: photoBusy } = useShrunkPhoto();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.set("category", cat);
      Object.entries(f).forEach(([k, v]) => { if (v) form.set(k, v); });
      form.set("lang", lang);
      form.set("confirm", confirm ? "true" : "false");
      if (photo) form.set("photo", photo);
      return request<{ reference: string; manage_key: string }>("/local-news", { form });
    },
  });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.75rem" }}>{pick("Thank you! An editor will check your story soon.", "ధన్యవాదాలు! ఎడిటర్ త్వరలో మీ వార్తను పరిశీలిస్తారు.")}</h1>
        <p>{pick("Keep these two codes if you may want to remove the story later.", "తర్వాత వార్తను తీసేయాలనుకుంటే ఈ రెండు కోడ్‌లు దాచుకోండి.")}</p>
        <p className="ref">{m.data.reference}</p><p className="ref" style={{ fontSize: "1rem", wordBreak: "break-all" }}>{m.data.manage_key}</p>
        <Link className="btn" to="/local-news">{pick("See local news", "స్థానిక వార్తలు చూడండి")}</Link>
      </div>
    </div>
  );
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/local-news">{pick("Local news", "మన ఊరి వార్తలు")}</Link> / {title}</nav>
      <h1>✍️ {title}</h1>
      <p className="muted">{pick("Write what happened, where and when, in Telugu or English. Only true news about {town} and nearby villages. No politics or personal attacks.",
        "ఏమి జరిగింది, ఎక్కడ, ఎప్పుడు — తెలుగులో లేదా ఇంగ్లీషులో రాయండి. {townTe}, చుట్టుపక్కల గ్రామాల నిజమైన వార్తలు మాత్రమే. రాజకీయాలు, వ్యక్తిగత విమర్శలు వద్దు.")}</p>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{pick("Topic", "విషయం")}</legend>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {NEWS_CATS.map((c) => <button key={c.k} type="button" aria-pressed={cat === c.k} onClick={() => setCat(c.k)}>{c.icon} {pick(c.en, c.te)}</button>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="n-title">{pick("Headline", "శీర్షిక")}</label>
          <input id="n-title" className="input" value={f.title} onChange={set("title")} required minLength={8} maxLength={160}
            placeholder={pick("e.g. ZPHS students win district science fair", "ఉదా: జిల్లా సైన్స్ ఫెయిర్‌లో జడ్పీ హైస్కూల్ విద్యార్థుల విజయం")} /></div>
        <div className="field"><label htmlFor="n-body">{pick("The story", "వార్త")}</label>
          <textarea id="n-body" value={f.body} onChange={set("body")} required minLength={30} maxLength={2500} rows={7} />
          <span className="small muted">{f.body.length}/2500</span></div>
        <TownSelect id="n-town" value={f.town} onChange={(v) => setF({ ...f, town: v })} />
        <div className="field"><label htmlFor="n-place">{pick("Where", "ఎక్కడ")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-place" className="input" value={f.place} onChange={set("place")} maxLength={120} /></div>
        <div className="field"><label htmlFor="n-photo">{pick("Photo", "ఫోటో")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-photo" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
        <div className="field"><label htmlFor="n-name">{pick("Your name, to show with the story", "వార్తతో చూపించే మీ పేరు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-name" className="input" value={f.reporter_name} onChange={set("reporter_name")} maxLength={80} /></div>
        <div className="field"><label htmlFor="n-phone">{pick("Your mobile (only for our editors to check, never shown)", "మీ మొబైల్ (ఎడిటర్లు నిర్ధారించడానికి మాత్రమే, ఎప్పుడూ చూపించం)")}</label>
          <input id="n-phone" className="input" type="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} style={{ width: 22, height: 22 }} required />
          <span>{pick("This is true, and I took the photo or have permission to share it.", "ఇది నిజం. ఫోటో నేనే తీశాను / పంచుకోవడానికి అనుమతి ఉంది.")}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending || photoBusy}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button></div>
      </form>
      <RemoveStory />
    </div>
  );
}

function RemoveStory() {
  const { pick } = useLang();
  const [reference, setRef] = useState("");
  const [key, setKey] = useState("");
  const m = useMutation({ mutationFn: () => request("/local-news/remove", { body: { reference, key } }) });
  return (
    <details className="panel" style={{ marginTop: 32, maxWidth: 560 }}>
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>{pick("Remove a story you sent", "మీరు పంపిన వార్తను తీసేయండి")}</summary>
      <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }} style={{ marginTop: 12 }}>
        <div className="field"><label htmlFor="rn-ref">{pick("Reference (NWS-…)", "రిఫరెన్స్ (NWS-…)")}</label><input id="rn-ref" className="input" value={reference} onChange={(e) => setRef(e.target.value)} required /></div>
        <div className="field"><label htmlFor="rn-key">{pick("Private code", "ప్రైవేట్ కోడ్")}</label><input id="rn-key" className="input" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" /></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        {m.isSuccess && <p className="success" role="status">{pick("Removed.", "తీసేశాం.")}</p>}
        <div><button className="btn btn-quiet" disabled={m.isPending}>{pick("Remove", "తీసేయండి")}</button></div>
      </form>
    </details>
  );
}
