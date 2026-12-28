import { appCut, appWords, forApp } from "../inApp";
import { Img } from "../components/lowData";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ReportButton, ShareButton } from "../components/Share";
import { TownChip, TownSelect, type TownRef } from "../components/TownSelect";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { timeAgo, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";

/* Local news (మన ఊరి వార్తలు) sent in by residents: school results, sports, health camps, farming,
   town happenings. An editor checks every story before it appears. The sender's phone is never shown. */

type Cat = "town" | "school" | "sports" | "health" | "farming" | "heritage" | "other";
interface Photo { src: string; width: number | null; height: number | null; variants: { width: number; height: number; url: string }[] }
export interface Story {
  id: number; town?: TownRef | null; category: Cat; title: string; body: string; place: string | null; author?: string; reporter_name: string | null;
  lang: string; published_at: string | null; photo: Photo | null;
}

export const NEWS_CATS = forApp<{ k: Cat; icon: string; en: string; te: string }>([
  { k: "town", icon: "🏘️", en: "Town", te: "ఊరు" },
  { k: "school", icon: "🎓", en: "Schools", te: "పాఠశాలలు" },
  { k: "sports", icon: "🏏", en: "Sports", te: "క్రీడలు" },
  { k: "health", icon: "🩺", en: "Health", te: "ఆరోగ్యం" },
  { k: "farming", icon: "🌾", en: "Farming", te: "వ్యవసాయం" },
  { k: "heritage", icon: "🪔", en: "Town stories", te: "ఊరి కథలు" },
  { k: "other", icon: "📰", en: "Other", te: "ఇతరాలు" },
]);
const catOf = (k: Cat) => NEWS_CATS.find((c) => c.k === k) ?? NEWS_CATS[NEWS_CATS.length - 1];
const photoUrl = (p: Photo | null, want = 960) => (p ? (p.variants.find((v) => v.width >= want) ?? p.variants[p.variants.length - 1])?.url ?? p.src : null);

function StoryCard({ s }: { s: Story }) {
  const { pick, locale } = useLang();
  const c = catOf(s.category);
  return (
    <li>
      <Link to={`/local-news/${s.id}`} className="panel news-card">
        {s.photo && <Img src={photoUrl(s.photo, 480)!} alt="" loading="lazy" width={s.photo.width ?? undefined} height={s.photo.height ?? undefined} />}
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
          <p style={{ marginTop: 0 }}>{pick(appWords("No stories here yet. Did something happen in {town}? A school prize, a health camp, a match, a new road? Tell everyone.", "No stories here yet. Did something happen in {town}? A school prize, a match, a new road? Tell everyone."),
            appCut("ఇంకా వార్తలు లేవు. {townTe}లో ఏదైనా జరిగిందా? పాఠశాల బహుమతి, ఆరోగ్య శిబిరం, మ్యాచ్, కొత్త రోడ్డు? అందరికీ చెప్పండి.", " ఆరోగ్య శిబిరం,"))}</p>
          <Link className="btn" to="/local-news/post">{pick("Send the first story", "మొదటి వార్త పంపండి")}</Link>
        </div>
      )}
    </div>
  );
}

export function StoryPage() {
  const { id = "" } = useParams();
  const { pick, locale } = useLang();
  const q = useQuery({ queryKey: ["local-news-item", id], queryFn: () => request<Story>(`/local-news/${encodeURIComponent(id)}`), retry: unlessMissing });
  const s = q.data;
  useTitle(s ? s.title : pick("Local news", "మన ఊరి వార్తలు"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!s) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  const c = catOf(s.category);
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/local-news">{pick("Local news", "మన ఊరి వార్తలు")}</Link> / {pick(c.en, c.te)}</nav>
      <article className="story">
        <p className="small muted" style={{ marginBottom: 4 }}>{c.icon} {pick(c.en, c.te)}{s.place && ` · ${s.place}`}{s.published_at && ` · ${timeAgo(s.published_at, locale)}`}</p>
        <h1 lang={s.lang}>{s.title}</h1>
        {s.photo && <Img className="story-photo" src={photoUrl(s.photo)!} alt="" width={s.photo.width ?? undefined} height={s.photo.height ?? undefined} />}
        {s.body.split(/\n{2,}/).map((para, i) => <p key={i} lang={s.lang}>{para}</p>)}
        <p className="small muted">{s.reporter_name ? pick(`Sent by ${s.reporter_name}`, `పంపినవారు: ${s.reporter_name}`) : pick("Sent by a resident", "ఒక పౌరుడు పంపారు")} · {pick("checked by {town} editors", "{townTe} ఎడిటర్లు పరిశీలించారు")}</p>
      </article>
      <div className="btn-row" style={{ alignItems: "center" }}>
        <ShareButton small={false} text={`📰 ${s.title}`} />
        <ReportButton kind="news" id={s.id} author={s.author} name={s.reporter_name} />
      </div>
      <p style={{ marginTop: 24 }}><Link className="btn btn-quiet" to="/local-news/post">{pick("Send your own news", "మీ వార్త పంపండి")}</Link></p>
    </div>
  );
}

export function PostStory() {
  const { pick, lang } = useLang();
  const [sp] = useSearchParams();
  const [cat, setCat] = useState<Cat>(() => (NEWS_CATS.some((c) => c.k === sp.get("c")) ? sp.get("c") as Cat : "town"));
  const heritage = cat === "heritage";
  const title = heritage ? pick("Tell your town's story", "మీ ఊరి కథ చెప్పండి") : pick("Send local news", "వార్త పంపండి");
  useTitle(title);
  const maxBody = heritage ? 5000 : 2500;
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
        {heritage ? <Link className="btn" to="/stories">{pick("See town stories", "ఊరి కథలు చూడండి")}</Link>
          : <Link className="btn" to="/local-news">{pick("See local news", "స్థానిక వార్తలు చూడండి")}</Link>}
      </div>
    </div>
  );
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/local-news">{pick("Local news", "మన ఊరి వార్తలు")}</Link> / {title}</nav>
      <h1>✍️ {title}</h1>
      {heritage ? <StoryPrompts /> : <p className="muted">{pick("Write what happened, where and when, in Telugu or English. Only true news about {town} and nearby villages. No politics or personal attacks.",
        "ఏమి జరిగింది, ఎక్కడ, ఎప్పుడు — తెలుగులో లేదా ఇంగ్లీషులో రాయండి. {townTe}, చుట్టుపక్కల గ్రామాల నిజమైన వార్తలు మాత్రమే. రాజకీయాలు, వ్యక్తిగత విమర్శలు వద్దు.")}</p>}
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{pick("Topic", "విషయం")}</legend>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {NEWS_CATS.map((c) => <button key={c.k} type="button" aria-pressed={cat === c.k} onClick={() => setCat(c.k)}>{c.icon} {pick(c.en, c.te)}</button>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="n-title">{heritage ? pick("Title of the story", "కథ పేరు") : pick("Headline", "శీర్షిక")}</label>
          <input id="n-title" className="input" value={f.title} onChange={set("title")} required minLength={8} maxLength={160}
            placeholder={heritage ? pick("e.g. How our village celebrates the Jatara", "ఉదా: మా ఊరి జాతర ఎలా జరుపుకుంటాం")
              : pick("e.g. ZPHS students win district science fair", "ఉదా: జిల్లా సైన్స్ ఫెయిర్‌లో జడ్పీ హైస్కూల్ విద్యార్థుల విజయం")} /></div>
        <div className="field"><label htmlFor="n-body">{heritage ? pick("The story, as you know it or as an elder told it", "మీకు తెలిసినట్లు లేదా పెద్దలు చెప్పినట్లు కథ") : pick("The story", "వార్త")}</label>
          <textarea id="n-body" value={f.body} onChange={set("body")} required minLength={30} maxLength={maxBody} rows={heritage ? 12 : 7} />
          <span className="small muted">{f.body.length}/{maxBody}</span></div>
        <TownSelect id="n-town" value={f.town} onChange={(v) => setF({ ...f, town: v })} />
        <div className="field"><label htmlFor="n-place">{pick("Where", "ఎక్కడ")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-place" className="input" value={f.place} onChange={set("place")} maxLength={120} /></div>
        <div className="field"><label htmlFor="n-photo">{pick("Photo", "ఫోటో")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-photo" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
        <div className="field"><label htmlFor="n-name">{heritage ? pick("Name to show: yours, or the elder who told it (with their permission)", "చూపించే పేరు: మీది, లేదా కథ చెప్పిన పెద్దలది (వారి అనుమతితో)")
          : pick("Your name, to show with the story", "వార్తతో చూపించే మీ పేరు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="n-name" className="input" value={f.reporter_name} onChange={set("reporter_name")} maxLength={80} /></div>
        <div className="field"><label htmlFor="n-phone">{pick("Your mobile (only for our editors to check, never shown)", "మీ మొబైల్ (ఎడిటర్లు నిర్ధారించడానికి మాత్రమే, ఎప్పుడూ చూపించం)")}</label>
          <input id="n-phone" className="input" type="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} style={{ width: 22, height: 22 }} required />
          <span>{heritage ? pick("This is how I know it or was told it, and I took the photo or have permission to share it.", "ఇది నాకు తెలిసినది / నాకు చెప్పినది. ఫోటో నేనే తీశాను / పంచుకోవడానికి అనుమతి ఉంది.")
            : pick("This is true, and I took the photo or have permission to share it.", "ఇది నిజం. ఫోటో నేనే తీశాను / పంచుకోవడానికి అనుమతి ఉంది.")}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending || photoBusy}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button></div>
      </form>
      <RemoveStory />
    </div>
  );
}

/** Questions that help someone write down a festival, a custom or an elder's memory. */
function StoryPrompts() {
  const { pick } = useLang();
  const qs: [string, string][] = [
    ["Which festival, temple, custom or place is it about?", "ఏ పండుగ, గుడి, ఆచారం లేదా ప్రదేశం గురించి?"],
    ["When does it happen, and for how many days?", "ఎప్పుడు జరుగుతుంది, ఎన్ని రోజులు?"],
    ["What happens on each day: procession, rathotsavam, bulls, music, food?", "ప్రతి రోజు ఏమి జరుగుతుంది: ఊరేగింపు, రథోత్సవం, ఎద్దులు, సంగీతం, వంటలు?"],
    ["How old is it, and how did it start, as elders tell it?", "ఎంత పాతది, ఎలా మొదలైంది, పెద్దలు చెప్పినట్లు?"],
    ["What do you remember from your childhood?", "మీ చిన్నప్పటి జ్ఞాపకాలు ఏమిటి?"],
  ];
  return (
    <div className="panel panel-mist" style={{ marginBottom: 16 }}>
      <p style={{ marginTop: 0 }}>{pick("Stories of {town}'s festivals, temples and old days live with its people. Write one down in Telugu or English, and an editor will put it on the Stories page with your name.",
        "{townTe} పండుగలు, గుడులు, పాత రోజుల కథలు ఊరి ప్రజల దగ్గరే ఉన్నాయి. తెలుగులో లేదా ఇంగ్లీషులో రాయండి; ఎడిటర్ పరిశీలించి మీ పేరుతో కథల పేజీలో ఉంచుతారు.")}</p>
      <p className="small" style={{ fontWeight: 700, marginBottom: 4 }}>{pick("Some questions to help:", "సహాయానికి కొన్ని ప్రశ్నలు:")}</p>
      <ul className="small" style={{ margin: 0 }}>{qs.map(([en, te]) => <li key={en}>{pick(en, te)}</li>)}</ul>
      <p className="small muted" style={{ marginBottom: 0 }}>{pick("Old photos are welcome. Please write only what you know or were told, and say which.", "పాత ఫోటోలు పంపండి. మీకు తెలిసినది లేదా ఇతరులు చెప్పినది మాత్రమే రాయండి, ఏది ఏదో తెలపండి.")}</p>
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
