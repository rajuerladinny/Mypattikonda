import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useMyArea } from "../components/AreaBar";
import { shrinkPhoto } from "../components/photoShrink";
import { HighlightOffer } from "../components/Promo";
import { TownSelect } from "../components/TownSelect";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";
import {
  FACING, FOR, KINDS, UNITS, kindOf, priceWords, useT3, ListingCard, type Deal, type Kind, type Listing,
} from "../components/propertyKit";

/* Posting a property (free for owners, live at once after the automatic checks), the poster's own page to
   keep it up, mark it sold or remove it, and the dealer page for brokers and builders on the plan. */

const MAX_PHOTOS = 5;
const DEFAULT_UNIT: Partial<Record<Kind, string>> = { plot: "sqyd", land: "acre", house: "sqft", commercial: "sqft" };

interface Dealer { name: string; firm: string | null; phone: string; is_builder: boolean; plan_until: string; on_plan: boolean; max_listings: number; active: number; listings: Listing[] }
interface Posted { id: number; reference: string; manage_key: string }

function ListingForm({ dealer, dealerKey, onPosted }: { dealer?: Dealer; dealerKey?: string; onPosted: (r: Posted, deal: Deal) => void }) {
  const tr = useT3();
  const { lang } = useLang();
  const [sp] = useSearchParams();
  const [myArea] = useMyArea();
  const startDeal: Deal = sp.get("deal") === "rent" ? "rent" : "sale";
  const startKind = (KINDS.find((k) => k.k === sp.get("kind") && k.deals.includes(startDeal))?.k ?? (startDeal === "rent" ? "house" : "plot")) as Kind;
  const [f, setF] = useState({
    deal: startDeal, kind: startKind, title: "", description: "", town_slug: myArea, locality: "", price: "", negotiable: false, deposit: "",
    size: "", unit: DEFAULT_UNIT[startKind] ?? "", bedrooms: "", for_whom: "", facing: "", approval: "", poster_type: "owner",
    contact_name: "", contact_phone: "", agree: false, website: "",
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const pickKind = (k: Kind) => setF({ ...f, kind: k, unit: f.size ? f.unit : DEFAULT_UNIT[k] ?? "" });
  const pickDeal = (d: Deal) => {
    const k = kindOf(f.kind).deals.includes(d) ? f.kind : d === "rent" ? "house" : "plot";
    setF({ ...f, deal: d, kind: k, unit: f.size ? f.unit : DEFAULT_UNIT[k] ?? "" });
  };
  const addPhotos = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const room = MAX_PHOTOS - photos.length;
    const small = await Promise.all(Array.from(list).slice(0, room).map((x) => shrinkPhoto(x)));
    setPhotos((p) => [...p, ...small].slice(0, MAX_PHOTOS));
    setBusy(false);
  };
  const needsSize = f.kind === "plot" || f.kind === "land";
  const m = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append("data", JSON.stringify({
        deal: f.deal, kind: f.kind, title: f.title, description: f.description, town_slug: f.town_slug || null, locality: f.locality || null,
        price_rupees: Number(f.price || 0), negotiable: f.negotiable, deposit_rupees: f.deal === "rent" && f.deposit ? Number(f.deposit) : null,
        size_value: f.size ? Number(f.size) : null, size_unit: f.size ? f.unit || null : null,
        bedrooms: f.kind === "house" && f.bedrooms ? Number(f.bedrooms) : null, for_whom: ["room", "pg"].includes(f.kind) && f.for_whom ? f.for_whom : null,
        facing: f.facing || null, approval_note: f.deal === "sale" && f.approval ? f.approval : null, poster_type: f.poster_type,
        contact_name: dealer ? dealer.name : f.contact_name, contact_phone: dealer ? dealer.phone : f.contact_phone,
        lang, agree: dealer ? true : f.agree, website: f.website || null,
      }));
      photos.forEach((p) => form.append("photos", p, p.name));
      return request<Posted>("/property", { form, headers: dealerKey ? { "X-Dealer-Key": dealerKey } : undefined });
    },
    onSuccess: (r) => onPosted(r, f.deal),
  });
  const price = Number(f.price || 0);
  const kinds = KINDS.filter((k) => k.deals.includes(f.deal));
  return (
    <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend style={{ fontWeight: 600, marginBottom: 8 }}>{tr(["Do you want to", "మీరు ఏం చేయాలి?", "ನೀವು ಏನು ಮಾಡಬೇಕು?"])}</legend>
        <div className="prop-tabs">
          <button type="button" aria-pressed={f.deal === "sale"} onClick={() => pickDeal("sale")}>🏷️ {tr(["Sell", "అమ్మాలి", "ಮಾರಾಟ"])}</button>
          <button type="button" aria-pressed={f.deal === "rent"} onClick={() => pickDeal("rent")}>🔑 {tr(["Rent out", "అద్దెకు ఇవ్వాలి", "ಬಾಡಿಗೆಗೆ ನೀಡಿ"])}</button>
        </div>
      </fieldset>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend style={{ fontWeight: 600, marginBottom: 8 }}>{tr(["What is it?", "ఏమిటి?", "ಏನು?"])}</legend>
        <div className="chips-scroll" style={{ flexWrap: "wrap" }}>
          {kinds.map((k) => <button key={k.k} type="button" className="chip" aria-pressed={f.kind === k.k} onClick={() => pickKind(k.k)}>{k.icon} {tr(k.label)}</button>)}
        </div>
      </fieldset>
      <div className="field"><label htmlFor="p-title">{tr(["Short title", "చిన్న శీర్షిక", "ಚಿಕ್ಕ ಶೀರ್ಷಿಕೆ"])}</label>
        <input id="p-title" className="input" value={f.title} onChange={set("title")} required minLength={6} maxLength={140}
          placeholder={f.kind === "plot" ? tr(["e.g. 200 sq yd east-facing plot near the bypass", "ఉదా: బైపాస్ దగ్గర 200 గజాల తూర్పు ముఖ స్థలం", "ಉದಾ: ಬೈಪಾಸ್ ಬಳಿ 200 ಗಜ ಪೂರ್ವ ಮುಖ ನಿವೇಶನ"])
            : f.kind === "land" ? tr(["e.g. 3 acres red soil with a borewell", "ఉదా: బోరుతో 3 ఎకరాల ఎర్ర నేల", "ಉದಾ: ಬೋರ್‌ವೆಲ್ ಇರುವ 3 ಎಕರೆ ಕೆಂಪು ಮಣ್ಣು"])
              : tr(["e.g. 2BHK first floor near the bus stand", "ఉదా: బస్టాండ్ దగ్గర 2BHK మొదటి అంతస్తు", "ಉದಾ: ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ 2BHK"])} /></div>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="p-price">{f.deal === "rent" ? tr(["Rent a month (₹)", "నెల అద్దె (₹)", "ತಿಂಗಳ ಬಾಡಿಗೆ (₹)"]) : tr(["Price (₹)", "ధర (₹)", "ಬೆಲೆ (₹)"])}</label>
          <input id="p-price" className="input" type="number" inputMode="numeric" min={0} required value={f.price} onChange={set("price")} />
          {price > 0 && f.deal === "sale" && <span className="small muted">= {priceWords(price, lang)}</span>}
          <label className="check small" style={{ marginTop: 6 }}><input type="checkbox" checked={f.negotiable} onChange={(e) => setF({ ...f, negotiable: e.target.checked })} /> {tr(["Negotiable", "బేరం ఉంది", "ಮಾತುಕತೆ ಸಾಧ್ಯ"])}</label></div>
        {f.deal === "rent" && <div className="field"><label htmlFor="p-dep">{tr(["Deposit / advance (₹)", "డిపాజిట్ / అడ్వాన్స్ (₹)", "ಠೇವಣಿ / ಮುಂಗಡ (₹)"])}</label>
          <input id="p-dep" className="input" type="number" inputMode="numeric" min={0} value={f.deposit} onChange={set("deposit")} /></div>}
        <div className="field"><label htmlFor="p-size">{tr(["Size", "కొలత", "ಅಳತೆ"])}{needsSize ? "" : tr([" (if you know it)", " (తెలిస్తే)", " (ಗೊತ್ತಿದ್ದರೆ)"])}</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input id="p-size" className="input" type="number" inputMode="decimal" min={0} step="any" required={needsSize} value={f.size} onChange={set("size")} style={{ flex: 1 }} />
            <select aria-label={tr(["Unit", "కొలమానం", "ಘಟಕ"])} value={f.unit} onChange={set("unit")} required={!!f.size}>
              <option value="">—</option>{Object.entries(UNITS).map(([k, u]) => <option key={k} value={k}>{tr(u.long)}</option>)}</select>
          </div></div>
        {f.kind === "house" && <div className="field"><label htmlFor="p-bhk">{tr(["Bedrooms", "పడక గదులు", "ಮಲಗುವ ಕೋಣೆಗಳು"])}</label>
          <select id="p-bhk" value={f.bedrooms} onChange={set("bedrooms")}><option value="">—</option>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} BHK</option>)}</select></div>}
        {(f.kind === "room" || f.kind === "pg") && <div className="field"><label htmlFor="p-for">{tr(["For", "ఎవరికి", "ಯಾರಿಗೆ"])}</label>
          <select id="p-for" value={f.for_whom} onChange={set("for_whom")}><option value="">—</option>{Object.entries(FOR).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}</select></div>}
        {f.kind !== "room" && f.kind !== "pg" && <div className="field"><label htmlFor="p-face">{tr(["Facing", "ముఖం", "ಮುಖ"])}</label>
          <select id="p-face" value={f.facing} onChange={set("facing")}><option value="">—</option>{Object.entries(FACING).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}</select></div>}
        {f.deal === "sale" && <div className="field"><label htmlFor="p-appr">{tr(["Approval, if any", "అనుమతి ఉంటే", "ಅನುಮೋದನೆ ಇದ್ದರೆ"])}</label>
          <input id="p-appr" className="input" value={f.approval} onChange={set("approval")} maxLength={80}
            placeholder={tr(["e.g. DTCP LP No. 12/2024, or Panchayat approved", "ఉదా: DTCP LP నం. 12/2024, లేదా పంచాయతీ అనుమతి", "ಉದಾ: DTCP LP ಸಂ. 12/2024"])} /></div>}
      </div>
      <TownSelect id="p-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} />
      <div className="field"><label htmlFor="p-loc">{tr(["Street, colony or landmark", "వీధి, కాలనీ లేదా గుర్తు", "ರಸ್ತೆ, ಕಾಲೋನಿ ಅಥವಾ ಗುರುತು"])}</label>
        <input id="p-loc" className="input" value={f.locality} onChange={set("locality")} maxLength={120} /></div>
      <div className="field"><label htmlFor="p-desc">{tr(["Details: road, water, borewell, documents, when it's free", "వివరాలు: రోడ్డు, నీళ్లు, బోరు, పత్రాలు, ఎప్పటి నుంచి ఖాళీ",
        "ವಿವರಗಳು: ರಸ್ತೆ, ನೀರು, ಬೋರ್‌ವೆಲ್, ದಾಖಲೆಗಳು"])}</label>
        <textarea id="p-desc" value={f.description} onChange={set("description")} required minLength={10} maxLength={2000} /></div>

      <div className="field">
        <span style={{ fontWeight: 600 }}>{tr([`Photos (up to ${MAX_PHOTOS})`, `ఫోటోలు (${MAX_PHOTOS} వరకు)`, `ಫೋಟೋಗಳು (${MAX_PHOTOS} ವರೆಗೆ)`])}</span>
        <span className="small muted">{tr(["Listings with photos get many more calls. They're made smaller on your phone first.", "ఫోటోలు ఉన్న ప్రకటనలకు చాలా ఎక్కువ కాల్స్ వస్తాయి.", "ಫೋಟೋ ಇರುವ ಜಾಹೀರಾತುಗಳಿಗೆ ಹೆಚ್ಚು ಕರೆಗಳು ಬರುತ್ತವೆ."])}</span>
        <div className="prop-photos">
          {photos.map((p, i) => (
            <div key={`${p.name}-${i}`} className="prop-photo-thumb">
              <img src={URL.createObjectURL(p)} alt="" onLoad={(e) => URL.revokeObjectURL((e.target as HTMLImageElement).src)} />
              <button type="button" aria-label={tr(["Remove photo", "ఫోటో తీసేయండి", "ಫೋಟೋ ತೆಗೆಯಿರಿ"])} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>✕</button>
            </div>))}
          {photos.length < MAX_PHOTOS && <label className="prop-photo-add">
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
            <span aria-hidden="true">📷</span>{busy ? tr(["Preparing…", "సిద్ధం చేస్తోంది…", "ಸಿದ್ಧಪಡಿಸುತ್ತಿದೆ…"]) : tr(["Add photos", "ఫోటోలు జోడించండి", "ಫೋಟೋ ಸೇರಿಸಿ"])}</label>}
        </div>
      </div>

      {dealer ? <p className="panel panel-mist" style={{ margin: 0 }}>{tr(["Posting as", "ఈ పేరుతో", "ಈ ಹೆಸರಿನಲ್ಲಿ"])} <strong>{dealer.firm || dealer.name}</strong> · {dealer.phone}</p> : (
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="p-who">{tr(["You are", "మీరు", "ನೀವು"])}</label>
            <select id="p-who" value={f.poster_type} onChange={set("poster_type")}>
              <option value="owner">{tr(["The owner", "యజమాని", "ಮಾಲೀಕರು"])}</option>
              <option value="broker">{tr(["A broker / agent", "బ్రోకర్ / ఏజెంట్", "ದಲ್ಲಾಳಿ / ಏಜೆಂಟ್"])}</option>
              <option value="builder">{tr(["A builder / layout developer", "బిల్డర్ / లేఅవుట్ డెవలపర్", "ಬಿಲ್ಡರ್ / ಲೇಔಟ್ ಡೆವಲಪರ್"])}</option></select></div>
          <div className="field"><label htmlFor="p-name">{tr(["Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು"])}</label>
            <input id="p-name" className="input" value={f.contact_name} onChange={set("contact_name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
          <div className="field"><label htmlFor="p-phone">{tr(["Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ"])}</label>
            <input id="p-phone" className="input" type="tel" inputMode="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        </div>)}
      {!dealer && <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} style={{ width: 22, height: 22 }} required />
        <span>{tr(["Show my name and mobile number on the listing so people can contact me.", "నన్ను సంప్రదించడానికి నా పేరు, మొబైల్ నంబర్ ప్రకటనలో చూపించండి.",
          "ಜನರು ಸಂಪರ್ಕಿಸಲು ನನ್ನ ಹೆಸರು ಮತ್ತು ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ತೋರಿಸಿ."])}</span></label>}
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      <p className="small muted" style={{ margin: 0 }}>{tr(["Free for owners: up to 2 listings per mobile number. It goes on the site straight away and stays 30 days. Only real, available property; brokers and builders must say so. Listings reported as false by several people are hidden.",
        "యజమానులకు ఉచితం: ఒక మొబైల్ నంబర్‌కు 2 ప్రకటనలు. వెంటనే సైట్‌లో కనిపిస్తుంది, 30 రోజులు ఉంటుంది. నిజంగా అందుబాటులో ఉన్నవి మాత్రమే; బ్రోకర్లు, బిల్డర్లు ఆ విషయం చెప్పాలి. చాలామంది తప్పు అని చెప్పిన ప్రకటనలు దాచబడతాయి.",
        "ಮಾಲೀಕರಿಗೆ ಉಚಿತ: ಒಂದು ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ 2 ಜಾಹೀರಾತುಗಳು. ತಕ್ಷಣ ಸೈಟ್‌ನಲ್ಲಿ, 30 ದಿನ ಇರುತ್ತದೆ."])}</p>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div><button className="btn" disabled={m.isPending || busy}>{m.isPending ? tr(["Posting…", "పెడుతోంది…", "ಹಾಕುತ್ತಿದೆ…"]) : tr(["Post now", "ఇప్పుడే పెట్టండి", "ಈಗ ಹಾಕಿ"])}</button></div>
    </form>
  );
}

const manageLink = (r: Pick<Posted, "reference" | "manage_key">) => `${window.location.origin}${window.location.pathname.replace(/\/property\/post.*|\/rentals\/post.*/, "")}/property/manage#${r.reference}.${r.manage_key}`;

export function PostProperty() {
  const tr = useT3();
  useTitle(tr(["Post a property", "ఆస్తి ప్రకటన పెట్టండి", "ಆಸ್ತಿ ಜಾಹೀರಾತು ಹಾಕಿ"]));
  const [done, setDone] = useState<{ r: Posted; deal: Deal } | null>(null);
  if (done) {
    const link = manageLink(done.r);
    return (
      <div className="wrap" style={{ maxWidth: 680, paddingTop: 40 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>✅ {tr(["Your listing is on the site", "మీ ప్రకటన సైట్‌లో ఉంది", "ನಿಮ್ಮ ಜಾಹೀರಾತು ಸೈಟ್‌ನಲ್ಲಿದೆ"])}</h1>
          <p>{tr(["Keep this private link. With it you can see how many people looked and called, keep the listing up after 30 days, mark it sold or rented, or remove it.",
            "ఈ ప్రైవేట్ లింక్ దాచుకోండి. దీనితో ఎంతమంది చూశారు, కాల్ చేశారు చూడవచ్చు, 30 రోజుల తర్వాత కొనసాగించవచ్చు, అమ్ముడైంది/అద్దెకు ఇచ్చాం అని గుర్తించవచ్చు, తీసేయవచ్చు.",
            "ಈ ಖಾಸಗಿ ಲಿಂಕ್ ಉಳಿಸಿಕೊಳ್ಳಿ. ಇದರಿಂದ ಎಷ್ಟು ಜನ ನೋಡಿದರು, ಕರೆ ಮಾಡಿದರು ನೋಡಬಹುದು."])}</p>
          <p className="ref">{done.r.reference}</p>
          <div className="btn-row">
            <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`My Mana Ooru listing (private link, don't share): ${link}`)}`} target="_blank" rel="noopener noreferrer">
              {tr(["Send the link to my WhatsApp", "లింక్ నా వాట్సాప్‌కు పంపండి", "ಲಿಂಕ್ ನನ್ನ ವಾಟ್ಸಾಪ್‌ಗೆ ಕಳುಹಿಸಿ"])}</a>
            <Link className="btn btn-quiet" to={`/property/${done.r.id}`}>{tr(["See my listing", "నా ప్రకటన చూడండి", "ನನ್ನ ಜಾಹೀರಾತು ನೋಡಿ"])}</Link>
          </div>
          <p className="small" style={{ wordBreak: "break-all" }}>{link}</p>
          <HighlightOffer kind="property" reference={done.r.reference} deal={done.deal} />
        </div>
      </div>);
  }
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/property">{tr(["Property", "ఆస్తులు", "ಆಸ್ತಿ"])}</Link> / {tr(["Post free", "ఉచితంగా పెట్టండి", "ಉಚಿತವಾಗಿ ಹಾಕಿ"])}</nav>
      <h1>➕ {tr(["Post a house, plot, land or shop", "ఇల్లు, స్థలం, భూమి లేదా దుకాణం పెట్టండి", "ಮನೆ, ನಿವೇಶನ, ಭೂಮಿ ಅಥವಾ ಅಂಗಡಿ ಹಾಕಿ"])}</h1>
      <ListingForm onPosted={(r, deal) => { setDone({ r, deal }); window.scrollTo({ top: 0 }); }} />
    </div>);
}

function Stats({ p }: { p: Listing }) {
  const tr = useT3();
  const { locale } = useLang();
  const live = p.status === "published" && !p.resolved_at && p.expires_on >= new Date().toISOString().slice(0, 10);
  return (
    <p className="prop-stats">
      <span>👀 {p.views ?? 0} {tr(["views", "చూసినవారు", "ವೀಕ್ಷಣೆ"])}</span>
      <span>📞 {p.calls ?? 0} {tr(["calls and WhatsApps", "కాల్స్, వాట్సాప్‌లు", "ಕರೆಗಳು"])}</span>
      <span>{p.status === "draft" ? `⏸️ ${tr(["Hidden for an editor to check", "ఎడిటర్ పరిశీలన కోసం దాచబడింది", "ಸಂಪಾದಕರ ಪರಿಶೀಲನೆಗೆ ಮರೆಮಾಡಲಾಗಿದೆ"])}`
        : p.resolved_at ? `✅ ${p.deal === "rent" ? tr(["Rented out", "అద్దెకు ఇచ్చేశారు", "ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ"]) : tr(["Sold", "అమ్ముడైంది", "ಮಾರಾಟವಾಗಿದೆ"])}`
          : live ? `🟢 ${tr(["On the site until", "సైట్‌లో ఉంటుంది:", "ಸೈಟ್‌ನಲ್ಲಿ:"])} ${formatDate(p.expires_on, locale)}` : `⌛ ${tr(["Closed", "ముగిసింది", "ಮುಗಿದಿದೆ"])}`}</span>
    </p>);
}

export function ManageProperty() {
  const tr = useT3();
  useTitle(tr(["My property listing", "నా ఆస్తి ప్రకటన", "ನನ್ನ ಆಸ್ತಿ ಜಾಹೀರಾತು"]));
  const [ref, setRef] = useState("");
  const [key, setKey] = useState("");
  const [p, setP] = useState<Listing | null>(null);
  const m = useMutation({
    mutationFn: (action: "view" | "renew" | "done" | "remove") => request<Listing>("/property/manage", { body: { reference: ref, key, action } }),
    onSuccess: (r, action) => setP(action === "remove" ? null : r),
  });
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (!h.includes(".")) return;
    const [r, ...k] = h.split(".");
    setRef(r);
    setKey(k.join("."));
    history.replaceState(null, "", window.location.pathname);
  }, []);
  useEffect(() => { if (ref && key && !p && !m.isPending && !m.isError && !m.isSuccess) m.mutate("view"); }, [ref, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/property">{tr(["Property", "ఆస్తులు", "ಆಸ್ತಿ"])}</Link> / {tr(["My listing", "నా ప్రకటన", "ನನ್ನ ಜಾಹೀರಾತು"])}</nav>
      <h1>{tr(["My listing", "నా ప్రకటన", "ನನ್ನ ಜಾಹೀರಾತು"])}</h1>
      {!p && <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate("view"); }}>
        <p className="muted" style={{ margin: 0 }}>{tr(["Open the private link you got when you posted, or type the reference and code.",
          "పెట్టినప్పుడు వచ్చిన ప్రైవేట్ లింక్ తెరవండి, లేదా రిఫరెన్స్, కోడ్ టైప్ చేయండి.", "ಹಾಕಿದಾಗ ಸಿಕ್ಕ ಖಾಸಗಿ ಲಿಂಕ್ ತೆರೆಯಿರಿ."])}</p>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="m-ref">{tr(["Reference (PRP-… or BRD-…)", "రిఫరెన్స్", "ಉಲ್ಲೇಖ"])}</label>
            <input id="m-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} required maxLength={20} /></div>
          <div className="field"><label htmlFor="m-key">{tr(["Private code", "ప్రైవేట్ కోడ్", "ಖಾಸಗಿ ಕೋಡ್"])}</label>
            <input id="m-key" className="input" value={key} onChange={(e) => setKey(e.target.value)} required maxLength={100} /></div>
        </div>
        <div><button className="btn" disabled={m.isPending}>{tr(["Open", "తెరవండి", "ತೆರೆಯಿರಿ"])}</button></div>
      </form>}
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      {m.isSuccess && !p && <p className="success">{tr(["Removed. Thank you for keeping the list up to date.", "తీసేశాం. జాబితాను సరిగా ఉంచినందుకు ధన్యవాదాలు.", "ತೆಗೆದುಹಾಕಲಾಗಿದೆ. ಧನ್ಯವಾದ."])}</p>}
      {p && <>
        <Stats p={p} />
        <div style={{ maxWidth: 380 }}><ListingCard p={p} compact /></div>
        <div className="btn-row" style={{ marginTop: 16 }}>
          <button type="button" className="btn" disabled={m.isPending} onClick={() => m.mutate("renew")}>🔁 {tr(["Still available: keep it 30 more days", "ఇంకా ఉంది: మరో 30 రోజులు", "ಇನ್ನೂ ಇದೆ: ಇನ್ನೂ 30 ದಿನ"])}</button>
          {!p.resolved_at && <button type="button" className="btn btn-quiet" disabled={m.isPending} onClick={() => m.mutate("done")}>
            ✅ {p.deal === "rent" ? tr(["Rented out", "అద్దెకు ఇచ్చేశాం", "ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ"]) : tr(["Sold", "అమ్ముడైంది", "ಮಾರಾಟವಾಗಿದೆ"])}</button>}
          <button type="button" className="btn btn-quiet" disabled={m.isPending} onClick={() => { if (confirm(tr(["Remove this listing and its photos?", "ఈ ప్రకటన, ఫోటోలు తీసేయాలా?", "ಈ ಜಾಹೀರಾತು ತೆಗೆಯಬೇಕೆ?"]))) m.mutate("remove"); }}>
            🗑️ {tr(["Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ"])}</button>
        </div>
        {!p.highlighted && !p.resolved_at && p.reference && <HighlightOffer kind="property" reference={p.reference} deal={p.deal} />}
      </>}
    </div>
  );
}

export function DealerPortal() {
  const tr = useT3();
  const { locale } = useLang();
  useTitle(tr(["Dealer page", "డీలర్ పేజీ", "ಡೀಲರ್ ಪುಟ"]));
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [posting, setPosting] = useState(false);
  useEffect(() => {
    const h = window.location.hash.slice(1);
    try {
      if (h) { sessionStorage.setItem("mana-dealer", h); history.replaceState(null, "", window.location.pathname); }
      setKey(h || sessionStorage.getItem("mana-dealer") || "");
    } catch { setKey(h); }
  }, []);
  const q = useQuery({ queryKey: ["dealer", key], enabled: !!key, retry: false,
    queryFn: () => request<Dealer>("/property/dealer/me", { headers: { "X-Dealer-Key": key } }) });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "renew" | "done" | "remove" }) =>
      request(`/property/dealer/listings/${id}/${action}`, { method: "POST", headers: { "X-Dealer-Key": key } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dealer", key] }),
  });
  const d = q.data;
  if (!key) return <div className="wrap" style={{ paddingTop: 32 }}><p className="panel panel-mist">{tr(["Open the private dealer link the editors sent you.", "ఎడిటర్లు పంపిన ప్రైవేట్ డీలర్ లింక్ తెరవండి.", "ಸಂಪಾದಕರು ಕಳುಹಿಸಿದ ಡೀಲರ್ ಲಿಂಕ್ ತೆರೆಯಿರಿ."])}</p></div>;
  if (q.isError) return <div className="wrap" style={{ paddingTop: 32 }}><p className="error-box" role="alert">{q.error.message}</p></div>;
  if (!d) return <div className="wrap"><div className="skeleton" style={{ height: 300, marginTop: 24 }} aria-hidden="true" /></div>;
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <h1 style={{ marginBottom: 4 }}>🤝 {d.firm || d.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{d.on_plan
        ? tr([`Dealer plan until ${formatDate(d.plan_until, locale)}`, `డీలర్ ప్లాన్ ${formatDate(d.plan_until, locale)} వరకు`, `ಡೀಲರ್ ಯೋಜನೆ ${formatDate(d.plan_until, locale)} ವರೆಗೆ`])
        : tr([`Your plan ended on ${formatDate(d.plan_until, locale)}. Renew it to post again.`, `మీ ప్లాన్ ${formatDate(d.plan_until, locale)}న ముగిసింది.`, `ನಿಮ್ಮ ಯೋಜನೆ ${formatDate(d.plan_until, locale)}ರಂದು ಮುಗಿದಿದೆ.`])}
        {" · "}{d.active} / {d.max_listings} {tr(["listings up", "ప్రకటనలు ఉన్నాయి", "ಜಾಹೀರಾತುಗಳು"])}</p>
      {d.on_plan && d.active < d.max_listings && !posting && <button type="button" className="btn" onClick={() => setPosting(true)}>➕ {tr(["Post a new listing", "కొత్త ప్రకటన పెట్టండి", "ಹೊಸ ಜಾಹೀರಾತು ಹಾಕಿ"])}</button>}
      {posting && <section className="panel" style={{ marginTop: 16 }}>
        <ListingForm dealer={d} dealerKey={key} onPosted={() => { setPosting(false); void qc.invalidateQueries({ queryKey: ["dealer", key] }); }} />
      </section>}
      <h2>{tr(["Your listings", "మీ ప్రకటనలు", "ನಿಮ್ಮ ಜಾಹೀರಾತುಗಳು"])}</h2>
      {d.listings.length === 0 && <p className="muted">{tr(["None yet.", "ఇంకా ఏమీ లేవు.", "ಇನ್ನೂ ಇಲ್ಲ."])}</p>}
      <div className="prop-grid">
        {d.listings.map((p) => (
          <div key={p.id}>
            <ListingCard p={p} compact />
            <Stats p={p} />
            <div className="btn-row">
              <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: p.id, action: "renew" })}>🔁 {tr(["Keep 30 days", "30 రోజులు", "30 ದಿನ"])}</button>
              {!p.resolved_at && <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => act.mutate({ id: p.id, action: "done" })}>
                ✅ {p.deal === "rent" ? tr(["Rented", "అద్దెకు ఇచ్చాం", "ಬಾಡಿಗೆಗೆ"]) : tr(["Sold", "అమ్ముడైంది", "ಮಾರಾಟ"])}</button>}
              <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => { if (confirm(tr(["Remove this listing?", "ఈ ప్రకటన తీసేయాలా?", "ಈ ಜಾಹೀರಾತು ತೆಗೆಯಬೇಕೆ?"]))) act.mutate({ id: p.id, action: "remove" }); }}>🗑️</button>
            </div>
          </div>))}
      </div>
      {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}
    </div>
  );
}

/** The old "post a rental" address. */
export const PostRental = () => <Navigate to="/property/post?deal=rent" replace />;
