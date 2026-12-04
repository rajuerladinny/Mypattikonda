import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { DigestText, waLink } from "../components/DigestText";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { formatDate, useTitle } from "../util";

/* "This week in <town>": the editors' weekly round-up of notices, events, holidays and prices, written to
   be forwarded on WhatsApp. Earlier weeks stay readable. */

interface Digest { week_start: string; text_en: string; text_te: string | null; published_at: string | null }
type T3 = [string, string, string];

export function ThisWeek() {
  const { lang, locale, t } = useLang();
  const T = (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
  const { town } = useOoru();
  const name = lang === "en" ? town.name_en : town.name_te || town.name_en;
  useTitle(T([`This week in ${name}`, `ఈ వారం ${name}`, `ಈ ವಾರ ${name}`]));
  const [params, setParams] = useSearchParams();
  const week = params.get("week") ?? "";
  const q = useQuery({ queryKey: ["this-week", week], retry: false,
    queryFn: () => request<{ digest: Digest | null; weeks: string[] }>("/this-week", week ? { params: { week } } : undefined) });
  const d = q.data?.digest;
  const [other, setOther] = useState(false);
  const local = !!d?.text_te && lang !== "en";
  const showLocal = other ? !local : local;
  const text = d ? (showLocal && d.text_te ? d.text_te : d.text_en) : "";
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* old browser */ } };
  const weekLabel = (w: string) => `${formatDate(w, locale)}`;
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.thisWeek")}</nav>
      <h1>{T([`This week in ${name}`, `ఈ వారం ${name}`, `ಈ ವಾರ ${name}`])}</h1>
      <p className="muted">{T(["The week's notices, events, holidays and market prices in one message, checked by our editors. Forward it to your family and groups.",
        "ఈ వారం ప్రకటనలు, కార్యక్రమాలు, సెలవులు, మార్కెట్ ధరలు ఒకే సందేశంలో, మా ఎడిటర్లు సరిచూసినవి. మీ కుటుంబానికి, గ్రూపులకు పంపండి.",
        "ಈ ವಾರದ ಪ್ರಕಟಣೆಗಳು, ಕಾರ್ಯಕ್ರಮಗಳು, ರಜೆಗಳು, ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು ಒಂದೇ ಸಂದೇಶದಲ್ಲಿ, ನಮ್ಮ ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದವು. ನಿಮ್ಮ ಕುಟುಂಬ, ಗುಂಪುಗಳಿಗೆ ಕಳುಹಿಸಿ."])}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 300 }} aria-hidden="true" />}
      {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
      {q.data && !d && <p className="panel panel-mist">{T(["The first weekly round-up isn't out yet. Meanwhile, see", "మొదటి వారపు సమాచారం ఇంకా రాలేదు. అప్పటివరకు చూడండి", "ಮೊದಲ ವಾರದ ಮಾಹಿತಿ ಇನ್ನೂ ಬಂದಿಲ್ಲ. ಅಲ್ಲಿಯವರೆಗೆ ನೋಡಿ"])} <Link to="/today">{t("nav.today")}</Link>.</p>}
      {d && (
        <article className="panel" style={{ marginTop: 16 }}>
          <p className="small muted" style={{ marginTop: 0 }}>{T(["Week of", "వారం", "ವಾರ"])} {weekLabel(d.week_start)}</p>
          <DigestText text={text} lang={showLocal ? (lang === "en" ? undefined : lang) : "en"} />
          <div className="btn-row" style={{ marginTop: 16 }}>
            <a className="btn btn-whatsapp" href={waLink(text)} target="_blank" rel="noopener noreferrer">{T(["Send on WhatsApp", "వాట్సాప్‌లో పంపండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಿ"])}</a>
            <button type="button" className="btn btn-quiet" onClick={copy}>{copied ? T(["Copied ✓", "కాపీ అయింది ✓", "ನಕಲಿಸಲಾಗಿದೆ ✓"]) : T(["Copy text", "టెక్స్ట్ కాపీ", "ಪಠ್ಯ ನಕಲಿಸಿ"])}</button>
            {d.text_te && <button type="button" className="btn btn-quiet" onClick={() => setOther(!other)}>{showLocal ? "English" : (town.second_lang === "kn" ? "ಕನ್ನಡ" : "తెలుగు")}</button>}
          </div>
        </article>
      )}
      {(q.data?.weeks.length ?? 0) > 1 && (
        <section style={{ marginTop: 24 }}>
          <h2>{T(["Earlier weeks", "గత వారాలు", "ಹಿಂದಿನ ವಾರಗಳು"])}</h2>
          <ul className="chips">{q.data!.weeks.map((w) => (
            <li key={w}><button type="button" className={`chip${(week || q.data!.weeks[0]) === w ? " chip-on" : ""}`} onClick={() => setParams(w === q.data!.weeks[0] ? {} : { week: w })}>{weekLabel(w)}</button></li>))}</ul>
        </section>
      )}
      <p className="small" style={{ marginTop: 24 }}><Link to="/alerts">{T(["Get alerts on your phone", "ఫోన్‌లో అలర్ట్‌లు పొందండి", "ಫೋನ್‌ನಲ್ಲಿ ಅಲರ್ಟ್‌ಗಳನ್ನು ಪಡೆಯಿರಿ"])}</Link> · <Link to="/today">{t("nav.today")}</Link></p>
    </div>
  );
}
