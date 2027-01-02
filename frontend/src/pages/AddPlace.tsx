import { appCut, appWords, forApp } from "../inApp";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { contestDevice } from "../components/contest";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import { useVillages } from "../components/villages";
import { shareLink } from "../components/shareLink";

type Options = { categories: { slug: string; name_en: string; name_te: string | null }[]; needed: number };
type Result = { result: "waiting" | "published" | "exists"; slug: string | null };

/** A resident adds a shop or service the site doesn't have. It goes on the Help check page; when two more
    phones say it's there, it is published by itself. */
export function AddPlace() {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const { town } = useOoru();
  useTitle(say("Add a shop or service", "దుకాణం లేదా సేవను చేర్చండి", "ಅಂಗಡಿ ಅಥವಾ ಸೇವೆ ಸೇರಿಸಿ"));
  const [sp] = useSearchParams();
  // From a village's page ("/add-place?in=maddikera"): the place is added to that village.
  const village = (useVillages().data ?? []).find((v) => v.slug === sp.get("in") && v.kind !== "area");
  const spot = village ?? town;
  const opts = useQuery({ queryKey: ["add-place-options"], queryFn: () => request<Options>("/places/add/options") });
  const [f, setF] = useState({ name: sp.get("name") ?? "", category: town.slug==="bengaluru" && forApp(["kirana","bakeries","fruit-veg-flowers","pharmacies","salons","auto-repair","restaurants","cafes-juice"]).includes(sp.get("category")??"") ? sp.get("category")! : "", landmark: town.slug==="bengaluru"?(sp.get("landmark")??"").slice(0,200):"", phone: "", website: "" });
  const [where, setWhere] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => request<Result>("/places/add", { body: { ...f, device: contestDevice(), landmark: f.landmark || null, phone: f.phone || null, website: f.website || null, town: village?.slug ?? null, ...(where ?? {}) } }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setWhere({ latitude: Math.round(p.coords.latitude * 1e5) / 1e5, longitude: Math.round(p.coords.longitude * 1e5) / 1e5 }); setLocating(false); },
      () => setLocating(false), { enableHighAccuracy: true, timeout: 15000 });
  };
  const needed = opts.data?.needed ?? 3;

  if (m.data) {
    const r = m.data;
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          {r.result === "exists" ? (<>
            <h1 style={{ fontSize: "1.5rem" }}>{say("It's already on the site", "ఇది ఇప్పటికే సైట్‌లో ఉంది", "ಇದು ಈಗಾಗಲೇ ಸೈಟ್‌ನಲ್ಲಿದೆ")}</h1>
            <Link className="btn" to={`/places/${r.slug}`}>{say("Open it", "తెరవండి", "ತೆರೆಯಿರಿ")}</Link>
          </>) : r.result === "published" ? (<>
            <h1 style={{ fontSize: "1.5rem" }}>{say("Thanks! Others had said the same, so it's on the site now.", "ధన్యవాదాలు! ఇతరులూ ఇదే చెప్పారు, ఇప్పుడు సైట్‌లో ఉంది.", "ಧನ್ಯವಾದ! ಇತರರೂ ಇದನ್ನೇ ಹೇಳಿದ್ದರು, ಈಗ ಸೈಟ್‌ನಲ್ಲಿದೆ.")}</h1>
            {r.slug && <Link className="btn" to={`/places/${r.slug}`}>{say("Open it", "తెరవండి", "ತೆರೆಯಿರಿ")}</Link>}
          </>) : (<>
            <h1 style={{ fontSize: "1.5rem" }}>{say("Thanks! It's waiting for two more people.", "ధన్యవాదాలు! ఇంకో ఇద్దరి కోసం ఎదురుచూస్తోంది.", "ಧನ್ಯವಾದ! ಇನ್ನಿಬ್ಬರಿಗಾಗಿ ಕಾಯುತ್ತಿದೆ.")}</h1>
            <p>{say(`It's on the Help check page. When ${needed - 1} more people from ${town.name_en} say it's there, it goes on the site by itself. Share the page with a friend who knows it.`,
              `ఇది "సరిచూడండి" పేజీలో ఉంది. ${town.name_te || town.name_en} నుండి ఇంకా ${needed - 1} మంది ఉందని చెబితే, అదే సైట్‌లోకి వస్తుంది. తెలిసిన స్నేహితుడికి పంపండి.`,
              `ಇದು "ಪರಿಶೀಲಿಸಿ" ಪುಟದಲ್ಲಿದೆ. ${town.name_te || town.name_en} ಇಂದ ಇನ್ನೂ ${needed - 1} ಜನ ಇದೆ ಎಂದರೆ, ತಾನಾಗಿಯೇ ಸೈಟ್‌ಗೆ ಬರುತ್ತದೆ. ಗೊತ್ತಿರುವ ಸ್ನೇಹಿತರಿಗೆ ಕಳುಹಿಸಿ.`)}</p>
            <div className="btn-row">
              <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(say(`Is "${f.name}" there? Tap ✅ on Mana Ooru: `, `"${f.name}" ఉందా? మన ఊరులో ✅ నొక్కండి: `, `"${f.name}" ಇದೆಯೇ? ಮನ ಊರಿನಲ್ಲಿ ✅ ಒತ್ತಿ: `) + shareLink("/help-check", lang))}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
              <Link className="btn btn-secondary" to="/help-check">{say("Help check other places", "ఇతర స్థలాలను సరిచూడండి", "ಇತರ ಸ್ಥಳಗಳನ್ನು ಪರಿಶೀಲಿಸಿ")}</Link>
            </div>
          </>)}
        </div>
      </div>
    );
  }

  return (
    <div className="wrap" style={{ maxWidth: 640 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/help-check">{say("Help check", "సరిచూడండి", "ಪರಿಶೀಲಿಸಿ")}</Link> / {say("Add", "చేర్చండి", "ಸೇರಿಸಿ")}</nav>
      <h1>{say("Add a shop or service", "దుకాణం లేదా సేవను చేర్చండి", "ಅಂಗಡಿ ಅಥವಾ ಸೇವೆ ಸೇರಿಸಿ")}</h1>
      <p className="muted">{say(`Know a shop, caterer, tailor or tent house in ${spot.name_en} that isn't on the site? Add it. When ${needed - 1} more people say it's there, it is published, no waiting for an editor.`,
        `సైట్‌లో లేని దుకాణం, క్యాటరర్, టైలర్, టెంట్ హౌస్ ${spot.name_te || spot.name_en}లో తెలుసా? చేర్చండి. ఇంకా ${needed - 1} మంది ఉందని చెబితే, ఎడిటర్ కోసం ఆగకుండా సైట్‌లోకి వస్తుంది.`,
        `ಸೈಟ್‌ನಲ್ಲಿಲ್ಲದ ಅಂಗಡಿ, ಅಡುಗೆಯವರು, ದರ್ಜಿ, ಟೆಂಟ್ ಹೌಸ್ ${spot.name_te || spot.name_en}ನಲ್ಲಿ ಗೊತ್ತೇ? ಸೇರಿಸಿ. ಇನ್ನೂ ${needed - 1} ಜನ ಇದೆ ಎಂದರೆ, ಸಂಪಾದಕರಿಗೆ ಕಾಯದೆ ಸೈಟ್‌ಗೆ ಬರುತ್ತದೆ.`)}</p>
      <form className="form" onSubmit={submit}>
        <div className="field"><label htmlFor="ap-name">{say("Name", "పేరు", "ಹೆಸರು")}</label>
          <input id="ap-name" className="input" required minLength={3} maxLength={120} value={f.name} onChange={set("name")} /></div>
        <div className="field"><label htmlFor="ap-cat">{say("What is it?", "ఇది ఏమిటి?", "ಇದು ಏನು?")}</label>
          <select id="ap-cat" className="input" required value={f.category} onChange={set("category")}>
            <option value="">{say("Choose…", "ఎంచుకోండి…", "ಆಯ್ಕೆಮಾಡಿ…")}</option>
            {opts.data?.categories.map((c) => <option key={c.slug} value={c.slug}>{pick(c.name_en, c.name_te)}</option>)}
          </select>
          <p className="help">{say(appWords("Hospitals, offices, banks and police are added by editors: use Report a problem for those.", "Offices, banks and police are added by editors: use Report a problem for those."), appCut("ఆసుపత్రులు, కార్యాలయాలు, బ్యాంకులు, పోలీసులను ఎడిటర్లు చేరుస్తారు: వాటికి \"సమస్య తెలపండి\" వాడండి.", "ఆసుపత్రులు, "), appCut("ಆಸ್ಪತ್ರೆ, ಕಚೇರಿ, ಬ್ಯಾಂಕ್, ಪೊಲೀಸ್ ಅನ್ನು ಸಂಪಾದಕರು ಸೇರಿಸುತ್ತಾರೆ: ಅವಕ್ಕೆ \"ಸಮಸ್ಯೆ ತಿಳಿಸಿ\" ಬಳಸಿ.", "ಆಸ್ಪತ್ರೆ, "))}</p></div>
        <div className="field"><label htmlFor="ap-mark">{say("Near which landmark?", "ఏ గుర్తు దగ్గర?", "ಯಾವ ಗುರುತಿನ ಬಳಿ?")} <span className="muted">{say("optional", "ఐచ్ఛికం", "ಐಚ್ಛಿಕ")}</span></label>
          <input id="ap-mark" className="input" maxLength={200} value={f.landmark} onChange={set("landmark")} placeholder={say("e.g. opposite the bus stand", "ఉదా. బస్ స్టాండ్ ఎదురుగా", "ಉದಾ. ಬಸ್ ನಿಲ್ದಾಣದ ಎದುರು")} /></div>
        <div className="field"><label htmlFor="ap-phone">{say("Shop's phone number", "దుకాణం ఫోన్ నంబర్", "ಅಂಗಡಿಯ ಫೋನ್ ಸಂಖ್ಯೆ")} <span className="muted">{say("optional", "ఐచ్ఛికం", "ಐಚ್ಛಿಕ")}</span></label>
          <input id="ap-phone" className="input" type="tel" inputMode="tel" maxLength={20} value={f.phone} onChange={set("phone")} />
          <p className="help">{say("Only the shop's own number, not a person's private number. It is shown once the place is published.", "దుకాణం నంబర్ మాత్రమే, ఎవరి వ్యక్తిగత నంబర్ కాదు. ప్రచురించాక చూపిస్తాం.", "ಅಂಗಡಿಯ ಸಂಖ್ಯೆ ಮಾತ್ರ, ಯಾರ ಖಾಸಗಿ ಸಂಖ್ಯೆಯಲ್ಲ. ಪ್ರಕಟವಾದ ನಂತರ ತೋರಿಸುತ್ತೇವೆ.")}</p></div>
        <div className="field">
          <button type="button" className="btn btn-quiet" onClick={locate} disabled={locating}>📍 {where ? say("Location added ✓", "స్థానం చేర్చాం ✓", "ಸ್ಥಳ ಸೇರಿಸಲಾಗಿದೆ ✓") : locating ? "…" : say("I'm at the shop: add its location", "నేను దుకాణం దగ్గర ఉన్నాను: స్థానం చేర్చండి", "ನಾನು ಅಂಗಡಿಯ ಬಳಿ ಇದ್ದೇನೆ: ಸ್ಥಳ ಸೇರಿಸಿ")}</button></div>
        <div aria-hidden="true" style={{ position: "absolute", left: -9999 }}><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
        {m.isError && <p className="field-error" role="alert">{(m.error as Error).message}</p>}
        <div><button className="btn" disabled={m.isPending}>{say("Add it", "చేర్చండి", "ಸೇರಿಸಿ")}</button></div>
      </form>
    </div>
  );
}
