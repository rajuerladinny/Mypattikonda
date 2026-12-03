import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { AreaBar, useMyArea } from "../components/AreaBar";
import { ReportButton, ShareButton } from "../components/Share";
import { TownChip, TownSelect, type TownRef } from "../components/TownSelect";
import { HighlightOffer, trackTap } from "../components/Promo";
import { useLang } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";

/* Houses, rooms, PGs and shops to rent: "to rent" board posts with the rent details people ask first
   (rent, deposit, bedrooms, who a PG is for, owner or broker). In a city, filtered by the chosen area.
   Every post is checked by an editor; the poster's name and number are shown only because they asked. */

type Sub = "house" | "room" | "pg" | "shop" | "other";
type T3 = [string, string, string]; // English, Telugu, Kannada

const SUBS: { k: Sub; icon: string; label: T3 }[] = [
  { k: "house", icon: "🏠", label: ["House / flat", "ఇల్లు / ఫ్లాట్", "ಮನೆ / ಫ್ಲ್ಯಾಟ್"] },
  { k: "room", icon: "🛏️", label: ["Room", "గది", "ಕೊಠಡಿ"] },
  { k: "pg", icon: "🏢", label: ["PG / hostel", "పీజీ / హాస్టల్", "ಪಿಜಿ / ಹಾಸ್ಟೆಲ್"] },
  { k: "shop", icon: "🏪", label: ["Shop / office", "దుకాణం / ఆఫీసు", "ಅಂಗಡಿ / ಕಚೇರಿ"] },
  { k: "other", icon: "📦", label: ["Other", "ఇతర", "ಇತರೆ"] },
];
const FOR: Record<string, T3> = {
  family: ["Family", "కుటుంబం", "ಕುಟುಂಬ"], men: ["Men", "పురుషులు", "ಪುರುಷರು"], women: ["Women", "మహిళలు", "ಮಹಿಳೆಯರು"], any: ["Anyone", "ఎవరైనా", "ಯಾರಾದರೂ"],
};

interface Rental {
  id: number; subtype: Sub | null; title: string; description: string; area: string | null; price_rupees: number | null;
  deposit_rupees: number | null; bedrooms: number | null; for_whom: string | null; by_owner: boolean | null;
  contact_name: string; contact_phone: string; expires_on: string; resolved_at: string | null; town?: TownRef | null; boosted_until?: string | null;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function useT3() {
  const { lang, pick } = useLang();
  return (x: T3) => (lang === "kn" ? x[2] : pick(x[0], x[1]));
}

export function Rentals() {
  const tr = useT3();
  const { locale } = useLang();
  const title = tr(["Houses, rooms and PGs to rent", "అద్దెకు ఇళ్లు, గదులు", "ಬಾಡಿಗೆಗೆ ಮನೆ, ಕೊಠಡಿ, ಪಿಜಿ"]);
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const sub = (sp.get("type") as Sub | null) ?? null;
  const [area] = useMyArea();
  const q = useQuery({ queryKey: ["rentals", sub, area], queryFn: () => request<Rental[]>("/board", { params: { kind: "rent", subtype: sub ?? undefined, area: area || undefined } }) });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{tr(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / {title}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>{title}</h1>
        <div className="btn-row"><Link className="btn" to="/rentals/post">{tr(["Post a place to rent", "అద్దెకు ఇవ్వండి", "ಬಾಡಿಗೆಗೆ ನೀಡಿ"])}</Link>
          <Link className="btn btn-quiet" to="/board/manage">{tr(["Manage my post", "నా పోస్ట్", "ನನ್ನ ಪೋಸ್ಟ್"])}</Link></div></div>
      <AreaBar />
      <div className="seg" role="group" aria-label={tr(["Type", "రకం", "ಬಗೆ"])} style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <button type="button" aria-pressed={!sub} onClick={() => setSp({})}>{tr(["All", "అన్నీ", "ಎಲ್ಲಾ"])}</button>
        {SUBS.map((s) => <button key={s.k} type="button" aria-pressed={sub === s.k} onClick={() => setSp({ type: s.k })}>{s.icon} {tr(s.label)}</button>)}
      </div>
      <p className="notice" role="note">{tr(["Never pay a token advance or deposit before you have seen the place and met the owner. Ask to see the owner's ID and an electricity bill in their name.",
        "ఇల్లు చూడకముందు, యజమానిని కలవకముందు టోకెన్ అడ్వాన్స్ లేదా డిపాజిట్ పంపకండి. యజమాని ఐడీ, వారి పేరుతో కరెంట్ బిల్లు చూపమని అడగండి.",
        "ಸ್ಥಳ ನೋಡುವ ಮೊದಲು ಮತ್ತು ಮಾಲೀಕರನ್ನು ಭೇಟಿಯಾಗುವ ಮೊದಲು ಟೋಕನ್ ಮುಂಗಡ ಅಥವಾ ಠೇವಣಿ ಪಾವತಿಸಬೇಡಿ. ಮಾಲೀಕರ ಗುರುತಿನ ಚೀಟಿ ಮತ್ತು ಅವರ ಹೆಸರಿನ ವಿದ್ಯುತ್ ಬಿಲ್ ತೋರಿಸಲು ಕೇಳಿ."])}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 200 }} aria-hidden="true" />}
      {q.data?.length === 0 && <p className="panel panel-mist">{tr(["Nothing to rent here yet. Have a place? Post it: it's free.",
        "ఇక్కడ ఇంకా ఏమీ లేవు. మీ దగ్గర ఖాళీ ఉందా? ఉచితంగా పెట్టండి.", "ಇಲ್ಲಿ ಇನ್ನೂ ಏನೂ ಇಲ್ಲ. ನಿಮ್ಮಲ್ಲಿ ಖಾಲಿ ಜಾಗ ಇದೆಯೇ? ಉಚಿತವಾಗಿ ಹಾಕಿ."])}</p>}
      <ul className="job-list">
        {q.data?.map((p) => {
          const s = SUBS.find((x) => x.k === p.subtype);
          const star = !!p.boosted_until && p.boosted_until >= today;
          return (
            <li key={p.id} className={`panel board-post${p.resolved_at ? " is-resolved" : ""}${star ? " !border-turmeric-400 ring-2 ring-turmeric-200" : ""}`}>
              <div className="btn-row" style={{ marginBottom: 6 }}>
                {s && <span className="tag tag-rent">{s.icon} {tr(s.label)}</span>}
                <TownChip town={p.town} />
                {p.bedrooms && <span className="tag">{p.bedrooms} BHK</span>}
                {p.for_whom && FOR[p.for_whom] && <span className="tag">{tr(FOR[p.for_whom])}</span>}
                {p.by_owner !== null && <span className="tag">{p.by_owner ? tr(["Owner", "యజమాని", "ಮಾಲೀಕರು"]) : tr(["Broker", "బ్రోకర్", "ದಲ್ಲಾಳಿ"])}</span>}
                {star && <span className="tag !bg-turmeric-400 !text-ink">★ {tr(["Highlighted", "హైలైట్", "ಹೈಲೈಟ್"])}</span>}
                {p.resolved_at && <span className="tag">✅ {tr(["Rented out", "అద్దెకు ఇచ్చేశారు", "ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ"])}</span>}
              </div>
              <h2 style={{ fontSize: "1.125rem", margin: "0 0 4px" }}>{p.title}</h2>
              {(p.price_rupees !== null || p.deposit_rupees !== null) && <p style={{ margin: "0 0 6px" }}>
                {p.price_rupees !== null && <strong>{inr(p.price_rupees)}{tr([" a month", " నెలకు", " ತಿಂಗಳಿಗೆ"])}</strong>}
                {p.deposit_rupees !== null && <span className="muted"> · {tr(["Deposit", "డిపాజిట్", "ಠೇವಣಿ"])} {inr(p.deposit_rupees)}</span>}</p>}
              {p.area && <p className="small muted" style={{ margin: "0 0 6px" }}>📍 {p.area}</p>}
              <p style={{ whiteSpace: "pre-wrap" }}>{p.description}</p>
              {!p.resolved_at && <div className="btn-row" style={{ alignItems: "center" }}>
                <a className="btn" href={telHref(p.contact_phone)} onClick={() => star && trackTap("board", p.id)}>📞 {p.contact_name}</a>
                <a className="btn btn-whatsapp" href={`https://wa.me/91${p.contact_phone}`} onClick={() => star && trackTap("board", p.id)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <span className="small muted">{tr(["Until", "వరకు", "ವರೆಗೆ"])} {formatDate(p.expires_on, locale)}</span>
              </div>}
              <div className="post-actions"><ShareButton text={`${s?.icon ?? "🏠"} ${p.title}${p.price_rupees !== null ? ` · ${inr(p.price_rupees)}` : ""}`} path="/rentals" /><ReportButton kind="board" id={p.id} /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PostRental() {
  const tr = useT3();
  const { lang } = useLang();
  const title = tr(["Post a place to rent", "అద్దెకు ఇవ్వండి", "ಬಾಡಿಗೆಗೆ ನೀಡಿ"]);
  useTitle(title);
  const [myArea] = useMyArea();
  const [f, setF] = useState({ subtype: "house" as Sub, title: "", description: "", area: "", rent: "", deposit: "", bedrooms: "", for_whom: "",
    by_owner: "yes", contact_name: "", contact_phone: "", days_open: "30", agree: false, website: "", town_slug: myArea });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => request<{ reference: string; manage_key: string }>("/board", { body: {
      kind: "rent", subtype: f.subtype, title: f.title, description: f.description, area: f.area || null, town_slug: f.town_slug || null,
      price_rupees: f.rent ? Number(f.rent) : null, deposit_rupees: f.deposit ? Number(f.deposit) : null,
      bedrooms: f.subtype === "house" && f.bedrooms ? Number(f.bedrooms) : null, for_whom: ["room", "pg"].includes(f.subtype) && f.for_whom ? f.for_whom : null,
      by_owner: f.by_owner === "yes", contact_name: f.contact_name, contact_phone: f.contact_phone, days_open: Number(f.days_open),
      agree: f.agree, website: f.website || null, lang } }),
  });
  if (m.isSuccess) return (
    <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
      <div className="success" role="status">
        <h1 style={{ fontSize: "1.75rem" }}>{tr(["Thank you! An editor will check your post.", "ధన్యవాదాలు! ఎడిటర్ మీ పోస్టును పరిశీలిస్తారు.", "ಧನ್ಯವಾದಗಳು! ಸಂಪಾದಕರು ನಿಮ್ಮ ಪೋಸ್ಟ್ ಪರಿಶೀಲಿಸುತ್ತಾರೆ."])}</h1>
        <p>{tr(["Save these two codes. You need them to mark the place as rented out or to remove the post.",
          "ఈ రెండు కోడ్‌లు దాచుకోండి. 'అద్దెకు ఇచ్చేశాం' అని గుర్తించడానికి లేదా పోస్టు తీసేయడానికి ఇవి కావాలి.",
          "ಈ ಎರಡು ಕೋಡ್‌ಗಳನ್ನು ಉಳಿಸಿಕೊಳ್ಳಿ. 'ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ' ಎಂದು ಗುರುತಿಸಲು ಅಥವಾ ಪೋಸ್ಟ್ ತೆಗೆಯಲು ಇವು ಬೇಕು."])}</p>
        <p className="ref">{m.data.reference}</p>
        <p className="ref" style={{ fontSize: "1rem", wordBreak: "break-all" }}>{m.data.manage_key}</p>
        <Link className="btn" to="/rentals">{tr(["Back to rentals", "అద్దెల పేజీకి", "ಬಾಡಿಗೆ ಪುಟಕ್ಕೆ"])}</Link>
        <HighlightOffer kind="board" reference={m.data.reference} rental />
      </div>
    </div>
  );
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/rentals">{tr(["Houses, rooms and PGs to rent", "అద్దెకు ఇళ్లు, గదులు", "ಬಾಡಿಗೆಗೆ ಮನೆ, ಕೊಠಡಿ, ಪಿಜಿ"])}</Link> / {title}</nav>
      <h1>{title}</h1>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{tr(["What are you renting out?", "ఏమి అద్దెకు ఇస్తున్నారు?", "ಏನನ್ನು ಬಾಡಿಗೆಗೆ ನೀಡುತ್ತಿದ್ದೀರಿ?"])}</legend>
          <div className="seg" style={{ flexWrap: "wrap" }}>
            {SUBS.map((s) => <button key={s.k} type="button" aria-pressed={f.subtype === s.k} onClick={() => setF({ ...f, subtype: s.k })}>{s.icon} {tr(s.label)}</button>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="r-title">{tr(["Short title", "చిన్న శీర్షిక", "ಚಿಕ್ಕ ಶೀರ್ಷಿಕೆ"])}</label>
          <input id="r-title" className="input" value={f.title} onChange={set("title")} required minLength={4} maxLength={140}
            placeholder={tr(["e.g. 2BHK first floor near the bus stop", "ఉదా: బస్టాండ్ దగ్గర 2BHK మొదటి అంతస్తు", "ಉದಾ: ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ 2BHK ಮೊದಲ ಮಹಡಿ"])} /></div>
        <div className="field"><label htmlFor="r-desc">{tr(["Details: water, parking, floor, food (for a PG), when it's free", "వివరాలు: నీళ్లు, పార్కింగ్, అంతస్తు, భోజనం (పీజీ), ఎప్పటి నుంచి ఖాళీ",
          "ವಿವರಗಳು: ನೀರು, ಪಾರ್ಕಿಂಗ್, ಮಹಡಿ, ಊಟ (ಪಿಜಿ), ಯಾವಾಗಿನಿಂದ ಖಾಲಿ"])}</label>
          <textarea id="r-desc" value={f.description} onChange={set("description")} required minLength={10} maxLength={1500} /></div>
        <TownSelect id="r-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} />
        <div className="field"><label htmlFor="r-area">{tr(["Street or landmark", "వీధి లేదా గుర్తు", "ರಸ್ತೆ ಅಥವಾ ಗುರುತು"])}</label>
          <input id="r-area" className="input" value={f.area} onChange={set("area")} maxLength={120} /></div>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="r-rent">{tr(["Rent a month (₹)", "నెల అద్దె (₹)", "ತಿಂಗಳ ಬಾಡಿಗೆ (₹)"])}</label>
            <input id="r-rent" className="input" type="number" inputMode="numeric" min={0} required value={f.rent} onChange={set("rent")} /></div>
          <div className="field"><label htmlFor="r-dep">{tr(["Deposit / advance (₹)", "డిపాజిట్ / అడ్వాన్స్ (₹)", "ಠೇವಣಿ / ಮುಂಗಡ (₹)"])}</label>
            <input id="r-dep" className="input" type="number" inputMode="numeric" min={0} value={f.deposit} onChange={set("deposit")} /></div>
          {f.subtype === "house" && <div className="field"><label htmlFor="r-bhk">{tr(["Bedrooms", "పడక గదులు", "ಮಲಗುವ ಕೋಣೆಗಳು"])}</label>
            <select id="r-bhk" value={f.bedrooms} onChange={set("bedrooms")}><option value="">—</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} BHK</option>)}</select></div>}
          {(f.subtype === "room" || f.subtype === "pg") && <div className="field"><label htmlFor="r-for">{tr(["For", "ఎవరికి", "ಯಾರಿಗೆ"])}</label>
            <select id="r-for" value={f.for_whom} onChange={set("for_whom")}><option value="">—</option>{Object.entries(FOR).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}</select></div>}
          <div className="field"><label htmlFor="r-owner">{tr(["You are", "మీరు", "ನೀವು"])}</label>
            <select id="r-owner" value={f.by_owner} onChange={set("by_owner")}><option value="yes">{tr(["The owner", "యజమాని", "ಮಾಲೀಕರು"])}</option>
              <option value="no">{tr(["A broker / agent", "బ్రోకర్ / ఏజెంట్", "ದಲ್ಲಾಳಿ / ಏಜೆಂಟ್"])}</option></select></div>
          <div className="field"><label htmlFor="r-days">{tr(["Show for how many days?", "ఎన్ని రోజులు చూపించాలి?", "ಎಷ್ಟು ದಿನ ತೋರಿಸಬೇಕು?"])}</label>
            <select id="r-days" value={f.days_open} onChange={set("days_open")}>{[7, 15, 30, 60].map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
          <div className="field"><label htmlFor="r-name">{tr(["Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು"])}</label>
            <input id="r-name" className="input" value={f.contact_name} onChange={set("contact_name")} required minLength={2} maxLength={80} autoComplete="name" /></div>
          <div className="field"><label htmlFor="r-phone">{tr(["Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ"])}</label>
            <input id="r-phone" className="input" type="tel" inputMode="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
        </div>
        <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} style={{ width: 22, height: 22 }} required />
          <span>{tr(["Show my name and mobile number on the post so people can contact me.", "నన్ను సంప్రదించడానికి నా పేరు, మొబైల్ నంబర్ పోస్టులో చూపించండి.",
            "ಜನರು ಸಂಪರ್ಕಿಸಲು ನನ್ನ ಹೆಸರು ಮತ್ತು ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ಪೋಸ್ಟ್‌ನಲ್ಲಿ ತೋರಿಸಿ."])}</span>
        </label>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
        <p className="small muted" style={{ margin: 0 }}>{tr(["Only real, available places. Brokers must say so. No links. Editors remove anything misleading.",
          "నిజంగా ఖాళీగా ఉన్నవి మాత్రమే. బ్రోకర్లు ఆ విషయం చెప్పాలి. లింకులు వద్దు. తప్పుదోవ పట్టించేవి ఎడిటర్లు తీసేస్తారు.",
          "ನಿಜವಾಗಿ ಖಾಲಿ ಇರುವುದನ್ನು ಮಾತ್ರ ಹಾಕಿ. ದಲ್ಲಾಳಿಗಳು ಅದನ್ನು ತಿಳಿಸಬೇಕು. ಲಿಂಕ್‌ಗಳು ಬೇಡ. ತಪ್ಪುದಾರಿಗೆಳೆಯುವುದನ್ನು ಸಂಪಾದಕರು ತೆಗೆಯುತ್ತಾರೆ."])}</p>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{tr(["Send for checking", "పరిశీలనకు పంపండి", "ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಿ"])}</button></div>
      </form>
    </div>
  );
}
