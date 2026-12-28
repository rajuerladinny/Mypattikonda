import { Img } from "../components/lowData";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { FONT, drawCircleImage, ensureFonts, loadImage, shareCanvas, wrapText } from "../canvasUtil";
import { ReportButton, ShareButton } from "../components/Share";
import { useShrunkPhoto } from "../components/photoShrink";
import { useLang } from "../i18n";
import { formatDate, todayIST, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";
import { siteUrl } from "../ooru";
import { trackShare } from "../components/shareCount";

/* Wishes (శుభాకాంక్షలు) and condolences (శ్రద్ధాంజలి) from Pattikonda families, each with a
   shareable poster. Posts are checked by an editor; the poster's phone number is never shown. */

type Kind = "birthday" | "wedding" | "anniversary" | "achievement" | "wish" | "condolence";
interface Photo { src: string; width: number | null; height: number | null; variants: { width: number; height: number; url: string }[] }
export interface Wish { author?: string | null;
  id: number; kind: Kind; person_name: string; message: string; from_text: string | null; event_date: string | null;
  age: number | null; place: string | null; details: string | null; photo: Photo | null; lang: string; featured: boolean;
  published_at: string | null; expires_on: string;
}

const KINDS: { k: Kind; icon: string; en: string; te: string; head_en: string; head_te: string }[] = [
  { k: "birthday", icon: "🎂", en: "Birthday", te: "పుట్టినరోజు", head_en: "Happy Birthday", head_te: "పుట్టినరోజు శుభాకాంక్షలు" },
  { k: "wedding", icon: "💐", en: "Wedding", te: "వివాహం", head_en: "Happy Married Life", head_te: "వివాహ శుభాకాంక్షలు" },
  { k: "anniversary", icon: "💞", en: "Anniversary", te: "వార్షికోత్సవం", head_en: "Happy Anniversary", head_te: "వివాహ వార్షికోత్సవ శుభాకాంక్షలు" },
  { k: "achievement", icon: "🏆", en: "Congratulations", te: "అభినందనలు", head_en: "Congratulations", head_te: "హార్దిక అభినందనలు" },
  { k: "wish", icon: "🌸", en: "Other wishes", te: "ఇతర శుభాకాంక్షలు", head_en: "Best Wishes", head_te: "శుభాకాంక్షలు" },
  { k: "condolence", icon: "🙏", en: "Condolence", te: "శ్రద్ధాంజలి", head_en: "Rest in Peace", head_te: "శ్రద్ధాంజలి" },
];
const kindOf = (k: Kind) => KINDS.find((x) => x.k === k) ?? KINDS[4];
const photoUrl = (p: Photo | null, want = 960) => (p ? (p.variants.find((v) => v.width >= want) ?? p.variants[p.variants.length - 1])?.url ?? p.src : null);

/** The poster: a square-ish image for WhatsApp status and groups. Condolences use calm colours. */
export async function drawWishPoster(w: Wish, te: boolean, site: string): Promise<HTMLCanvasElement> {
  const W = 1080, H = 1350, P = 70;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const sad = w.kind === "condolence";
  const k = kindOf(w.kind);
  const bg = g.createLinearGradient(0, 0, W, H);
  if (sad) { bg.addColorStop(0, "#f5f5f4"); bg.addColorStop(1, "#d6d3d1"); }
  else { bg.addColorStop(0, "#fff1f2"); bg.addColorStop(0.5, "#ffe4e6"); bg.addColorStop(1, "#fde68a"); }
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  if (!sad) { // confetti
    const colors = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7"];
    for (let i = 0; i < 70; i++) {
      g.fillStyle = colors[i % colors.length]; g.globalAlpha = 0.5;
      const x = (i * 197) % W, y = (i * 113) % 420;
      g.beginPath(); g.arc(x, y, 6 + (i % 3) * 3, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
  g.textAlign = "center";
  g.fillStyle = sad ? "#44403c" : "#be123c";
  g.font = FONT(800, sad ? 76 : 70);
  g.fillText(`${k.icon} ${te ? k.head_te : k.head_en}`, W / 2, 150);
  // photo
  let y = 210;
  const img = w.photo ? await loadImage(photoUrl(w.photo, 960)!) : null;
  if (img) {
    const r = 230;
    g.fillStyle = sad ? "#fafaf9" : "#fff";
    g.beginPath(); g.arc(W / 2, y + r + 14, r + 14, 0, Math.PI * 2); g.fill();
    if (sad) { g.strokeStyle = "#a8a29e"; g.lineWidth = 6; g.stroke(); }
    else { g.strokeStyle = "#fb7185"; g.lineWidth = 8; g.stroke(); }
    drawCircleImage(g, img, W / 2, y + r + 14, r);
    y += 2 * r + 80;
  } else {
    y += 40;
  }
  g.fillStyle = "#1c1917";
  g.font = FONT(800, 64);
  y = wrapText(g, w.person_name, W / 2, y + 30, W - 2 * P, 74, 2);
  if (sad && (w.age || w.event_date)) {
    g.font = FONT(500, 34); g.fillStyle = "#57534e";
    const parts = [w.age ? (te ? `వయసు ${w.age}` : `Age ${w.age}`) : "", w.event_date ? new Date(`${w.event_date}T12:00:00+05:30`).toLocaleDateString(te ? "te-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" }) : ""].filter(Boolean);
    g.fillText(parts.join("  ·  "), W / 2, y + 6); y += 56;
  }
  g.font = FONT(500, 38); g.fillStyle = "#292524";
  y = wrapText(g, w.message, W / 2, y + 20, W - 2 * P - 40, 52, sad ? 4 : 5);
  if (w.from_text) {
    g.font = FONT(700, 34); g.fillStyle = sad ? "#57534e" : "#9f1239";
    wrapText(g, `— ${w.from_text}`, W / 2, y + 24, W - 2 * P, 44, 2);
  }
  g.fillStyle = sad ? "#44403c" : "#9f1239";
  g.fillRect(0, H - 100, W, 100);
  g.fillStyle = "#fff"; g.font = FONT(700, 34);
  g.fillText(`${site.replace(/^https?:\/\//, "")}/wishes`, W / 2, H - 40);
  g.textAlign = "left";
  return c;
}

function WishCard({ w, full = false }: { w: Wish; full?: boolean }) {
  const { pick, locale } = useLang();
  const k = kindOf(w.kind);
  const sad = w.kind === "condolence";
  const head = pick(`${k.head_en}, ${w.person_name}`, `${w.person_name}${sad ? " గారికి" : "కి"} ${k.head_te}`);
  return (
    <article className={`wish-card ${sad ? "is-sad" : "is-happy"}${w.featured ? " is-featured" : ""}`}>
      {w.featured && <span className="wish-featured">★ {pick("Featured", "ప్రత్యేకం")}</span>}
      {w.photo && <Img className="wish-photo" src={photoUrl(w.photo, 480)!} alt={w.person_name} loading="lazy" />}
      <div className="wish-body">
        <p className="wish-kind">{k.icon} {pick(k.en, k.te)}</p>
        <h2 className="wish-title">{full ? head : <Link to={`/wishes/${w.id}`}>{head}</Link>}</h2>
        {sad && (w.age || w.event_date || w.place) && <p className="small muted">{[w.age ? pick(`Age ${w.age}`, `వయసు ${w.age}`) : "", w.event_date ? formatDate(w.event_date, locale) : "", w.place ?? ""].filter(Boolean).join(" · ")}</p>}
        <p className="wish-msg">{w.message}</p>
        {w.from_text && <p className="wish-from">— {w.from_text}</p>}
        {full && w.details && <p className="small" style={{ whiteSpace: "pre-wrap" }}>{w.details}</p>}
      </div>
    </article>
  );
}

export function Wishes() {
  const { pick } = useLang();
  const title = pick("Wishes and condolences", "శుభాకాంక్షలు, శ్రద్ధాంజలి");
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("kind") ?? "";
  const q = useQuery({ queryKey: ["wishes", tab], queryFn: () => request<Wish[]>("/wishes", { params: { kind: tab || undefined } }) });
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>{title}</h1>
        <Link className="btn" to="/wishes/post">{pick("Post a wish or condolence", "శుభాకాంక్ష / శ్రద్ధాంజలి పెట్టండి")}</Link></div>
      <p>{pick("Birthday, wedding and anniversary wishes, congratulations, and condolences from {town} families. Every post is checked by our editors.",
        "{townTe} కుటుంబాల పుట్టినరోజు, వివాహ, వార్షికోత్సవ శుభాకాంక్షలు, అభినందనలు, శ్రద్ధాంజలి. ప్రతి పోస్టును ఎడిటర్లు పరిశీలిస్తారు.")}</p>
      <div className="seg" role="group" style={{ marginBottom: 16 }}>
        <button type="button" aria-pressed={!tab} onClick={() => setSp({})}>{pick("All", "అన్నీ")}</button>
        <button type="button" aria-pressed={tab === "wishes"} onClick={() => setSp({ kind: "wishes" })}>🎉 {pick("Wishes", "శుభాకాంక్షలు")}</button>
        <button type="button" aria-pressed={tab === "condolence"} onClick={() => setSp({ kind: "condolence" })}>🙏 {pick("Condolences", "శ్రద్ధాంజలి")}</button>
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{pick("Nothing here yet. Be the first to post a wish!", "ఇంకా ఏమీ లేవు. మొదటి శుభాకాంక్ష మీరే పెట్టండి!")}</p>}
      <ul className="wish-grid">{q.data?.map((w) => <li key={w.id}><WishCard w={w} /></li>)}</ul>
    </div>
  );
}

export function WishPage() {
  const { id = "" } = useParams();
  const { pick, lang } = useLang();
  const q = useQuery({ queryKey: ["wish", id], queryFn: () => request<Wish>(`/wishes/${encodeURIComponent(id)}`), retry: unlessMissing });
  const w = q.data;
  const k = w ? kindOf(w.kind) : null;
  useTitle(w && k ? `${pick(k.head_en, k.head_te)} · ${w.person_name}` : pick("Wishes", "శుభాకాంక్షలు"));
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);
  useEffect(() => {
    if (!w) return;
    let off = false;
    (async () => {
      await ensureFonts();
      const c = await drawWishPoster(w, (w.lang || lang) === "te", siteUrl("").replace(/\/$/, ""));
      if (off) return;
      canvas.current = c;
      try { setPoster(c.toDataURL("image/png")); } catch { setPoster(null); } // a photo without CORS can block this
    })();
    return () => { off = true; };
  }, [w, lang]);
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!w || !k) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  const shareText = pick(`${k.icon} ${k.head_en}, ${w.person_name}!`, `${k.icon} ${w.person_name}${w.kind === "condolence" ? " గారికి" : "కి"} ${k.head_te}`);
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/wishes">{pick("Wishes", "శుభాకాంక్షలు")}</Link> / {w.person_name}</nav>
      <WishCard w={w} full />
      <div className="btn-row" style={{ marginTop: 16, alignItems: "center" }}>
        <ShareButton small={false} text={shareText} card="wish" />
        {poster && <button type="button" className="btn btn-secondary" onClick={async () => {
          if (!canvas.current) return;
          trackShare("wish");
          const url = await shareCanvas(canvas.current, `wish-${w.id}.png`, shareText);
          if (url) setDownload(url);
        }}>🖼️ {pick("Share as a poster", "పోస్టర్‌గా పంపండి")}</button>}
      </div>
      {(download || poster) && (
        <details className="panel" style={{ marginTop: 16 }} open={!!download}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>{pick("See the poster", "పోస్టర్ చూడండి")}</summary>
          <img src={download ?? poster!} alt={pick("Poster", "పోస్టర్")} style={{ width: "100%", maxWidth: 420, borderRadius: 12, marginTop: 12 }} />
          <p><a className="btn btn-small" href={download ?? poster!} download={`wish-${w.id}.png`}>{pick("Download poster", "పోస్టర్ డౌన్‌లోడ్")}</a></p>
        </details>
      )}
      <div className="post-actions"><ReportButton kind="wish" id={w.id} author={w.author} name={w.from_text} /></div>
      <p style={{ marginTop: 24 }}><Link className="btn btn-quiet" to="/wishes/post">{pick("Post your own wish", "మీ శుభాకాంక్ష పెట్టండి")}</Link></p>
    </div>
  );
}

export function PostWish() {
  const { pick, lang } = useLang();
  const title = pick("Post a wish or condolence", "శుభాకాంక్ష / శ్రద్ధాంజలి పెట్టండి");
  useTitle(title);
  const pay = useQuery({ queryKey: ["site-payments"], queryFn: () => request<{ upi_id: string | null; payee: string | null; price_rupees: number }>("/site/payments") });
  const [kind, setKind] = useState<Kind>("birthday");
  const [f, setF] = useState({ person_name: "", message: "", from_text: "", event_date: "", age: "", place: "", details: "", contact_phone: "", payment_ref: "", website: "" });
  const [consent, setConsent] = useState(false);
  const { file: photo, choose: setPhoto, busy: photoBusy } = useShrunkPhoto();
  const [wantFeatured, setWantFeatured] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const sad = kind === "condolence";
  const m = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.set("kind", kind);
      Object.entries(f).forEach(([k, v]) => { if (v && !(k === "age" && !sad) && !(k === "payment_ref" && !wantFeatured)) form.set(k, v); });
      form.set("lang", lang);
      form.set("consent", consent ? "true" : "false");
      if (photo) form.set("photo", photo);
      return request<{ reference: string; manage_key: string }>("/wishes", { form });
    },
  });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.75rem" }}>{pick("Thank you! An editor will check your post soon.", "ధన్యవాదాలు! ఎడిటర్ త్వరలో మీ పోస్టును పరిశీలిస్తారు.")}</h1>
        <p>{pick("Keep these two codes if you may want to remove the post later.", "తర్వాత పోస్టును తీసేయాలనుకుంటే ఈ రెండు కోడ్‌లు దాచుకోండి.")}</p>
        <p className="ref">{m.data.reference}</p><p className="ref" style={{ fontSize: "1rem", wordBreak: "break-all" }}>{m.data.manage_key}</p>
        <Link className="btn" to="/wishes">{pick("See all wishes", "అన్ని శుభాకాంక్షలు")}</Link>
      </div>
    </div>
  );
  const upi = pay.data?.upi_id;
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/wishes">{pick("Wishes", "శుభాకాంక్షలు")}</Link> / {title}</nav>
      <h1>{title}</h1>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{pick("What is it for?", "దేని కోసం?")}</legend>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {KINDS.map((k) => <button key={k.k} type="button" aria-pressed={kind === k.k} onClick={() => setKind(k.k)}>{k.icon} {pick(k.en, k.te)}</button>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="w-name">{sad ? pick("Name of the person who passed away", "కాలం చేసిన వారి పేరు") : pick("Name of the person", "వ్యక్తి పేరు")}</label>
          <input id="w-name" className="input" value={f.person_name} onChange={set("person_name")} required minLength={2} maxLength={120} /></div>
        {sad && <div className="field"><label htmlFor="w-age">{pick("Age", "వయసు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="w-age" className="input" type="number" min={0} max={120} value={f.age} onChange={set("age")} style={{ maxWidth: 160 }} /></div>}
        <div className="field"><label htmlFor="w-date">{sad ? pick("Date of passing", "మరణించిన తేదీ") : kind === "birthday" ? pick("Birthday", "పుట్టినరోజు") : pick("Date", "తేదీ")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="w-date" className="input" type="date" max={sad ? todayIST() : undefined} value={f.event_date} onChange={set("event_date")} style={{ maxWidth: 220 }} /></div>
        <div className="field"><label htmlFor="w-msg">{pick("Message", "సందేశం")}</label>
          <textarea id="w-msg" value={f.message} onChange={set("message")} required minLength={5} maxLength={600} rows={4}
            placeholder={sad ? pick("e.g. We will always remember his kindness. Om Shanti.", "ఉదా: వారి మంచితనాన్ని ఎప్పటికీ గుర్తుంచుకుంటాం. ఓం శాంతి.") : pick("e.g. Many happy returns of the day!", "ఉదా: నిండు నూరేళ్లు చల్లగా ఉండాలి!")} /></div>
        <div className="field"><label htmlFor="w-from">{pick("From (who is sending this)", "ఎవరి నుండి")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="w-from" className="input" value={f.from_text} onChange={set("from_text")} maxLength={200} placeholder={pick("e.g. With love from family and friends", "ఉదా: కుటుంబ సభ్యులు, స్నేహితులు")} /></div>
        {sad && <>
          <div className="field"><label htmlFor="w-place">{pick("Place", "ఊరు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
            <input id="w-place" className="input" value={f.place} onChange={set("place")} maxLength={120} /></div>
          <div className="field"><label htmlFor="w-details">{pick("Ritual dates and other details (e.g. dasa dinam)", "కర్మకాండల తేదీలు, ఇతర వివరాలు (ఉదా: దశదిన కర్మ)")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
            <textarea id="w-details" value={f.details} onChange={set("details")} maxLength={600} rows={3} /></div>
        </>}
        <div className="field"><label htmlFor="w-photo">{pick("Photo", "ఫోటో")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="w-photo" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
        <div className="field"><label htmlFor="w-phone">{pick("Your mobile (only for our editors, never shown)", "మీ మొబైల్ (ఎడిటర్ల కోసం మాత్రమే, ఎప్పుడూ చూపించం)")}</label>
          <input id="w-phone" className="input" type="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        {upi && (
          <div className="panel panel-mist">
            <label className="check" style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input type="checkbox" checked={wantFeatured} onChange={(e) => setWantFeatured(e.target.checked)} style={{ width: 22, height: 22 }} />
              <span><strong>★ {pick(`Highlight it at the top for ₹${pay.data!.price_rupees}`, `₹${pay.data!.price_rupees}కి పైన ప్రత్యేకంగా చూపించండి`)}</strong></span>
            </label>
            {wantFeatured && <>
              <p className="small">{pick("Pay by any UPI app to", "ఏదైనా UPI యాప్‌తో ఈ ID కి చెల్లించండి")}: <strong>{upi}</strong>{pay.data!.payee && ` (${pay.data!.payee})`}.
                {" "}<a href={`upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(pay.data!.payee ?? "Mana Ooru")}&am=${pay.data!.price_rupees}&cu=INR&tn=${encodeURIComponent("Wish highlight")}`}>{pick("Open UPI app", "UPI యాప్ తెరవండి")}</a></p>
              <div className="field"><label htmlFor="w-pay">{pick("UPI reference number (from your payment)", "UPI రిఫరెన్స్ నంబర్ (మీ చెల్లింపు నుండి)")}</label>
                <input id="w-pay" className="input" value={f.payment_ref} onChange={set("payment_ref")} maxLength={60} /></div>
              <p className="small muted" style={{ margin: 0 }}>{pick("Our editors check the payment and highlight your post. If the post can't be published, we refund it.", "ఎడిటర్లు చెల్లింపు చూసి పోస్టును ప్రత్యేకంగా చూపిస్తారు. పోస్టు ప్రచురించలేకపోతే డబ్బు తిరిగి ఇస్తాం.")}</p>
            </>}
          </div>
        )}
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 22, height: 22 }} required />
          <span>{sad ? pick("I am family or have the family's permission to post this and the photo.", "నేను కుటుంబ సభ్యుడిని / కుటుంబం అనుమతితో ఇది, ఫోటో పెడుతున్నాను.")
            : pick("The person (or their family) is happy for this and the photo to be shown on the website.", "ఈ వ్యక్తి (లేదా వారి కుటుంబం) ఇది, ఫోటో వెబ్‌సైట్‌లో చూపించడానికి అంగీకరించారు.")}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending || photoBusy}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button></div>
      </form>
      <RemoveWish />
    </div>
  );
}

function RemoveWish() {
  const { pick } = useLang();
  const [reference, setRef] = useState("");
  const [key, setKey] = useState("");
  const m = useMutation({ mutationFn: () => request("/wishes/remove", { body: { reference, key } }) });
  return (
    <details className="panel" style={{ marginTop: 32, maxWidth: 560 }}>
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>{pick("Remove a post you made", "మీరు పెట్టిన పోస్టును తీసేయండి")}</summary>
      <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }} style={{ marginTop: 12 }}>
        <div className="field"><label htmlFor="rw-ref">{pick("Reference (WSH-…)", "రిఫరెన్స్ (WSH-…)")}</label><input id="rw-ref" className="input" value={reference} onChange={(e) => setRef(e.target.value)} required /></div>
        <div className="field"><label htmlFor="rw-key">{pick("Private code", "ప్రైవేట్ కోడ్")}</label><input id="rw-key" className="input" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" /></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        {m.isSuccess && <p className="success" role="status">{pick("Removed.", "తీసేశాం.")}</p>}
        <div><button className="btn btn-quiet" disabled={m.isPending}>{pick("Remove", "తీసేయండి")}</button></div>
      </form>
    </details>
  );
}
