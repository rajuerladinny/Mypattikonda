import { forApp } from "../inApp";
import { useWords } from "../components/stockText";
import { useMutation } from "@tanstack/react-query";
import { IndependentNote } from "../components/IndependentNote";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, request } from "../api";
import { useLang, type Key } from "../i18n";
import { useTitle } from "../util";
import { ReportStatus } from "../components/ReportStatus";

const KINDS = ["other", "new_listing", "correction", "photo"].map((value) => ({ value, key: `contact.k.${value}` as Key }));

export function Contact() {
  const { t, pick, lang } = useLang();
  useTitle(t("nav.contact"));
  const [params] = useSearchParams();
  const initialKind = KINDS.some((k) => k.value === params.get("type")) ? params.get("type")! : "other";
  const place = params.get("place") ?? undefined;
  const history = params.get("topic") === "history";
  const [kind, setKind] = useState(initialKind);
  const [message, setMessage] = useState(() => {
    const shop=params.get("shop")?.slice(0,100);
    if(initialKind==="correction" && shop){
      const area=params.get("locality")?.slice(0,100);
      const ref=params.get("mapRef")?.slice(0,60);
      const review=params.get("review");
      const title=[shop,area,ref].filter(Boolean).join(" · ")+"\n";
      if(review==="duplicate" && params.get("otherId")){
        const other=[params.get("otherArea")?.slice(0,100),params.get("otherId")?.slice(0,60)].filter(Boolean).join(" · ");
        return title+(lang==="kn"?"ಸಂಭವನೀಯ ನಕಲು":"Possible duplicate")+" — "+other+"\n"+(lang==="kn"?"ಕಾರಣ":"Reason to check")+" — ";
      }
      if(review==="business") return title+(lang==="kn"?"ಸಮಯ, ಫೋನ್ ಅಥವಾ ವಿಳಾಸ ಮತ್ತು ಮಾಹಿತಿ ಮೂಲ":"Correct hours, phone or address and how you checked")+" — ";
      if(review==="education") return title+(lang==="kn"?"ತರಗತಿ, ವರ್ಷ ಮತ್ತು ಅಧಿಕೃತ ಮೂಲ":"Include grade, year and official source")+" — ";
      return [shop,area,ref].filter(Boolean).join(" · ")+"\n"+(lang==="kn"?"ಸರಿಯಾದ ಮಾಹಿತಿ — ":"Correct location or details — ");
    }
    const plan = params.get("plan");
    const months = params.get("months") ?? "";
    if (initialKind !== "other" || (plan !== "plus" && plan !== "premium") || !/^([1-9]|1[0-2])$/.test(months)) return "";
    const name = plan === "plus" ? "Plus" : "Premium";
    if (lang === "kn") return `ನನ್ನ ಅಂಗಡಿಗೆ ${months} ತಿಂಗಳ ${name} ಯೋಜನೆಯ ಒಟ್ಟು ವೆಚ್ಚ ಮತ್ತು ಲಭ್ಯತೆ ತಿಳಿಸಿ.`;
    return pick(`Please confirm availability and the total price for the ${name} plan for ${months} ${months === "1" ? "month" : "months"}.`,
      `నా దుకాణానికి ${months} నెలల ${name} ప్లాన్ లభ్యత మరియు మొత్తం ధర తెలియజేయండి.`);
  });
  const [reply, setReply] = useState("");
  const [hp, setHp] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: api.submit });
  const tooShort = message.trim().length < 10;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (tooShort) return;
    m.mutate({ kind, place_slug: place, message, reply_contact: reply || undefined, website: hp || undefined });
  };

  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>{t("contact.thanks")}</h1>
          <p>{t("contact.ref")}</p>
          <p className="ref">{m.data.reference}</p>
          <p>{t("contact.next")}</p>
          <p><Link to={`/contact?ref=${m.data.reference}`}>{pick("Check what happened to it later", "తర్వాత ఏమైందో ఇక్కడ చూడండి")} →</Link></p>
          <Link className="btn" to="/">{t("back.home")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.contact")}</nav>
      <h1>{t("contact.title")}</h1>
      <p className="muted" style={{ maxWidth: 640 }}>{t("contact.intro")}</p>
      <IndependentNote className="small muted" />
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="field radio-group">
          <legend>{t("contact.what")}</legend>
          {KINDS.map((k) => (
            <label key={k.value} className="check">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} />
              {t(k.key)}
            </label>
          ))}
        </fieldset>
        {place && <p className="small muted" style={{ margin: 0 }}>{t("contact.about")} <strong>{place}</strong></p>}
        {kind === "photo" && <p className="notice notice-info" style={{ margin: 0 }}><Link to="/share-photos">{t("contact.oldPhotoLink")}</Link></p>}
        <div className="field">
          <label htmlFor="msg">{t("contact.details")}</label>
          <p className="help" id="msg-help">
            {kind === "photo" ? t("contact.help.photo") : history ? t("contact.help.history")
              : kind === "correction" ? t("contact.help.correction")
              : kind === "other" ? pick("Write your message. Add your name and phone below if you'd like a reply.", "మీ సందేశం రాయండి. జవాబు కావాలంటే కింద మీ పేరు, ఫోన్ రాయండి.") : t("contact.help.default")}
          </p>
          <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)}
            aria-describedby={`msg-help${touched && tooShort ? " msg-err" : ""}`} aria-invalid={touched && tooShort} required />
          {touched && tooShort && <p className="field-error" id="msg-err">{t("contact.tooShort")}</p>}
        </div>
        <div className="field">
          <label htmlFor="reply">{t("contact.reply")} <span className="muted">{t("optional")}</span></label>
          <input id="reply" className="input" value={reply} onChange={(e) => setReply(e.target.value)} autoComplete="tel" />
          <p className="help">{t("contact.replyHelp")}</p>
        </div>
        <div className="hp" aria-hidden="true">
          <label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label>
        </div>
        {m.isError && <p className="error-box" role="alert">{t("contact.error")} {m.error.message}</p>}
        <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? t("contact.sending") : t("contact.send")}</button></div>
      </form>
      <ReportStatus key={params.get("ref") ?? ""} initial={params.get("ref") ?? ""} />
    </div>
  );
}

const PROBLEMS = forApp([
  { k: "power", icon: "⚡", en: "Power cut", te: "కరెంట్ కోత" },
  { k: "water", icon: "💧", en: "No water", te: "నీళ్లు రావడం లేదు" },
  { k: "road", icon: "🚧", en: "Road blocked or damaged", te: "రోడ్డు మూసివేత / పాడైంది" },
  { k: "health", icon: "🩺", en: "Health (e.g. fever cases, mosquitoes)", te: "ఆరోగ్యం (జ్వరాలు, దోమలు)" },
  { k: "general", icon: "📣", en: "Something else", te: "ఇంకేదైనా" },
] as const);

/** "Report a problem": a resident tells the town about a power cut, no water, a blocked road… It reaches
 *  the editors as a draft notice; once they've checked it, it shows on Notices and the live feed. */
export function ReportProblem() {
  const { pick } = useLang();
  const { w } = useWords();
  useTitle(pick("Report a problem", "సమస్య తెలియజేయండి"));
  const [kind, setKind] = useState<(typeof PROBLEMS)[number]["k"]>("power");
  const [area, setArea] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [hp, setHp] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: () => request("/notices/report", { body: { kind, area: area.trim(), details: details.trim(), contact: contact.trim() || null, website: hp || null } }) });
  const badArea = area.trim().length < 2;
  const badDetails = details.trim().length < 10;
  const submit = (e: FormEvent) => { e.preventDefault(); setTouched(true); if (!badArea && !badDetails) m.mutate(); };

  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>{pick("Thank you — we've got your report", "ధన్యవాదాలు — మీ సమాచారం అందింది")} 🙏</h1>
          <p>{pick("An editor will check it and, if it's confirmed, show it on the Notices page and the live feed so the whole town knows.",
            "ఎడిటర్ సరిచూసి, నిజమైతే నోటీసుల పేజీలో, లైవ్ ఫీడ్‌లో చూపిస్తారు, ఊరంతటికీ తెలుస్తుంది.")}</p>
          <div className="btn-row"><Link className="btn" to="/">{pick("Back to home", "హోమ్‌కి వెళ్లండి")}</Link><Link className="btn btn-quiet" to="/notices">{pick("See notices", "నోటీసులు చూడండి")}</Link></div>
        </div>
      </div>
    );
  }
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Report a problem", "సమస్య తెలియజేయండి")}</nav>
      <h1>📣 {pick("Report a problem", "సమస్య తెలియజేయండి")}</h1>
      <p className="muted" style={{ maxWidth: 640 }}>{pick("Power cut, no water, a blocked road? Tell us. Editors check every report before it's shown to the town. For emergencies, call 112.",
        "కరెంట్ పోయిందా, నీళ్లు రాలేదా, రోడ్డు మూసేశారా? మాకు చెప్పండి. ఊరికి చూపించే ముందు ప్రతి నివేదిక ఎడిటర్లు సరిచూస్తారు. అత్యవసరమైతే 112కి ఫోన్ చేయండి.")}</p>
      <p><Link className="btn btn-quiet btn-small" to="/issues/report">🛠️ {w("A streetlight, garbage or drain that stays broken? Report it here", "వీధి దీపం, చెత్త, కాలువ పాడైపోయి ఉందా? ఇక్కడ చెప్పండి", "ಬೀದಿ ದೀಪ, ಕಸ, ಚರಂಡಿ ಸರಿಯಾಗಿಲ್ಲವೇ? ಇಲ್ಲಿ ತಿಳಿಸಿ")}</Link></p>
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="field radio-group">
          <legend>{pick("What's the problem?", "సమస్య ఏమిటి?")}</legend>
          {PROBLEMS.map((p) => (
            <label key={p.k} className="check">
              <input type="radio" name="kind" value={p.k} checked={kind === p.k} onChange={() => setKind(p.k)} /> {p.icon} {pick(p.en, p.te)}
            </label>))}
        </fieldset>
        <div className="field">
          <label htmlFor="rp-area">{pick("Where?", "ఎక్కడ?")}</label>
          <p className="help" id="rp-area-help">{pick("Street, ward or a nearby landmark, e.g. \"Ward 4, near the bus stand\".", "వీధి, వార్డు లేదా దగ్గరి గుర్తు, ఉదా: \"వార్డు 4, బస్టాండ్ దగ్గర\".")}</p>
          <input id="rp-area" className="input" value={area} onChange={(e) => setArea(e.target.value)} maxLength={120} aria-describedby="rp-area-help" aria-invalid={touched && badArea} required />
          {touched && badArea && <p className="field-error">{pick("Please say where.", "ఎక్కడో చెప్పండి.")}</p>}
        </div>
        <div className="field">
          <label htmlFor="rp-details">{pick("Details", "వివరాలు")}</label>
          <p className="help" id="rp-details-help">{pick("Since when, how many houses, anything the office said.", "ఎప్పటి నుంచి, ఎన్ని ఇళ్లు, ఆఫీసు వారు ఏమన్నారు.")}</p>
          <textarea id="rp-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} aria-describedby="rp-details-help" aria-invalid={touched && badDetails} required />
          {touched && badDetails && <p className="field-error">{pick("Please add a few more details (at least 10 characters).", "ఇంకొన్ని వివరాలు రాయండి (కనీసం 10 అక్షరాలు).")}</p>}
        </div>
        <div className="field">
          <label htmlFor="rp-contact">{pick("Your phone (optional)", "మీ ఫోన్ (ఐచ్ఛికం)")}</label>
          <input id="rp-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} autoComplete="tel" inputMode="tel" />
          <p className="help">{pick("Only editors see it, to check the report with you. It's never published.", "నివేదిక సరిచూడటానికి ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం.")}</p>
        </div>
        <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label></div>
        {m.isError && <p className="error-box" role="alert">{pick("Couldn't send your report:", "మీ నివేదిక పంపలేకపోయాం:")} {m.error.message}</p>}
        <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? pick("Sending…", "పంపుతోంది…") : pick("Send report", "నివేదిక పంపండి")}</button></div>
      </form>
    </div>
  );
}
