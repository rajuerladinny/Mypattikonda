import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, useTitle } from "../util";

/* Last dates people must not miss: exam applications, admissions, scheme applications, document drives.
   Each one is entered by an editor from the official page and checked there; the page links to it, and
   phones that chose "Last dates" get a reminder 3 days and 1 day before. */

import { dTitle, KINDS, left, pickT, urgency, type Deadline, type T3 } from "../components/Deadline";

const icon = (k: string) => KINDS.find((x) => x.k === k)?.icon ?? "📌";

export function Deadlines() {
  const { lang, locale } = useLang();
  const T = (x: T3) => pickT(lang, x);
  const title = T(["Last dates", "చివరి తేదీలు", "ಕೊನೆಯ ದಿನಾಂಕಗಳು"]);
  useTitle(title);
  const [sp, setSp] = useSearchParams();
  const kind = sp.get("kind");
  const q = useQuery({ queryKey: ["deadlines", kind], queryFn: () => request<Deadline[]>("/deadlines", { params: { kind: kind ?? undefined } }) });
  const open = (q.data ?? []).filter((d) => d.days_left >= 0);
  const closed = (q.data ?? []).filter((d) => d.days_left < 0);

  const card = (d: Deadline) => {
    const body = lang === "en" ? d.body_en : d.body_te || d.body_en;
    return (
      <li key={d.id} className={`panel ${d.days_left < 0 ? "opacity-70" : ""}`} style={{ display: "grid", gap: 8 }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${urgency(d.days_left)}`}>{left(d.days_left, lang)}</span>
          <span className="small muted">{icon(d.kind)} {T(KINDS.find((x) => x.k === d.kind)?.name ?? KINDS[5].name)}</span>
        </div>
        <h2 style={{ fontSize: "1.125rem", margin: 0 }}>{dTitle(d, lang)}</h2>
        <p className="m-0"><strong>{T(["Last date", "చివరి తేదీ", "ಕೊನೆಯ ದಿನಾಂಕ"])}: {formatDate(d.last_day, locale)}</strong>
          {d.opens_on && <span className="small muted"> · {T(["opened", "ప్రారంభం", "ಆರಂಭ"])} {formatDate(d.opens_on, locale)}</span>}</p>
        {body && <p className="m-0" style={{ whiteSpace: "pre-wrap" }}>{body}</p>}
        <div className="btn-row">
          <a className="btn btn-secondary btn-small" href={d.source_url} target="_blank" rel="noopener noreferrer">{T(["Official website", "అధికారిక వెబ్‌సైట్", "ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್"])} ↗</a>
          {d.days_left >= 0 && <a className="btn btn-quiet btn-small" href={`/api/deadlines/${d.id}.ics`} download>📅 {T(["Add to calendar", "క్యాలెండర్‌లో చేర్చండి", "ಕ್ಯಾಲೆಂಡರ್‌ಗೆ ಸೇರಿಸಿ"])}</a>}
          {d.days_left >= 0 && <ShareButton text={`${dTitle(d, lang)} — ${T(["last date", "చివరి తేదీ", "ಕೊನೆಯ ದಿನಾಂಕ"])} ${formatDate(d.last_day, locale)}`} path="/deadlines" />}
        </div>
        {d.checked_on && <p className="small muted m-0">✓ {T(["Checked on the official page", "అధికారిక పేజీలో సరిచూశాం", "ಅಧಿಕೃತ ಪುಟದಲ್ಲಿ ಪರಿಶೀಲಿಸಲಾಗಿದೆ"])} {formatDate(d.checked_on, locale)}</p>}
      </li>
    );
  };

  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{T(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / {title}</nav>
      <div className="section-head"><h1 style={{ margin: 0 }}>⏳ {title}</h1>
        <Link className="btn" to="/alerts?topic=deadlines">🔔 {T(["Remind me on my phone", "నా ఫోన్‌లో గుర్తు చేయండి", "ನನ್ನ ಫೋನ್‌ನಲ್ಲಿ ನೆನಪಿಸಿ"])}</Link></div>
      <p>{T(["Exam applications, admissions, scheme applications and card updates, with the last date for each. Every date is checked on the official website, and we remind your phone 3 days and 1 day before. Always apply only on the official website.",
        "పరీక్ష దరఖాస్తులు, అడ్మిషన్లు, పథకాల దరఖాస్తులు, కార్డుల అప్‌డేట్లు — ఒక్కోదాని చివరి తేదీతో. ప్రతి తేదీని అధికారిక వెబ్‌సైట్‌లో సరిచూస్తాం, 3 రోజులు, 1 రోజు ముందు మీ ఫోన్‌కు గుర్తు చేస్తాం. ఎప్పుడూ అధికారిక వెబ్‌సైట్‌లోనే దరఖాస్తు చేయండి.",
        "ಪರೀಕ್ಷೆ ಅರ್ಜಿಗಳು, ಪ್ರವೇಶ, ಯೋಜನೆಗಳ ಅರ್ಜಿಗಳು, ಕಾರ್ಡ್ ಅಪ್‌ಡೇಟ್‌ಗಳು — ಪ್ರತಿಯೊಂದರ ಕೊನೆಯ ದಿನಾಂಕದೊಂದಿಗೆ. ಪ್ರತಿ ದಿನಾಂಕವನ್ನು ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸುತ್ತೇವೆ, 3 ದಿನ ಮತ್ತು 1 ದಿನ ಮುಂಚೆ ನಿಮ್ಮ ಫೋನ್‌ಗೆ ನೆನಪಿಸುತ್ತೇವೆ. ಯಾವಾಗಲೂ ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ."])}</p>
      <div className="seg" role="group" aria-label={T(["Filter", "వడపోత", "ಫಿಲ್ಟರ್"])} style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <button type="button" aria-pressed={!kind} onClick={() => setSp({}, { replace: true })}>{T(["All", "అన్నీ", "ಎಲ್ಲಾ"])}</button>
        {KINDS.map((x) => (
          <button key={x.k} type="button" aria-pressed={kind === x.k} onClick={() => setSp({ kind: x.k }, { replace: true })}>{x.icon} {T(x.name)}</button>))}
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {q.data && open.length === 0 && <p className="panel panel-mist">{T(["No open last dates right now. Turn on reminders to hear when one is added.",
        "ప్రస్తుతం తెరిచి ఉన్న చివరి తేదీలు లేవు. కొత్తది చేరినప్పుడు తెలుసుకోవడానికి రిమైండర్లు ఆన్ చేయండి.",
        "ಸದ್ಯಕ್ಕೆ ತೆರೆದಿರುವ ಕೊನೆಯ ದಿನಾಂಕಗಳಿಲ್ಲ. ಹೊಸದು ಸೇರಿದಾಗ ತಿಳಿಯಲು ನೆನಪೋಲೆಗಳನ್ನು ಆನ್ ಮಾಡಿ."])}</p>}
      <ul className="job-list">{open.map(card)}</ul>
      {closed.length > 0 && <>
        <h2 className="mt-6 text-lg">{T(["Closed this week", "ఈ వారం ముగిసినవి", "ಈ ವಾರ ಮುಕ್ತಾಯವಾದವು"])}</h2>
        <p className="small muted">{T(["Sometimes the date is extended: check the official website.", "కొన్నిసార్లు తేదీ పొడిగిస్తారు: అధికారిక వెబ్‌సైట్ చూడండి.", "ಕೆಲವೊಮ್ಮೆ ದಿನಾಂಕ ವಿಸ್ತರಿಸುತ್ತಾರೆ: ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್ ನೋಡಿ."])}</p>
        <ul className="job-list">{closed.map(card)}</ul>
      </>}
      <p className="small muted" style={{ marginTop: 24 }}>{T(["See also", "ఇవి కూడా", "ಇವುಗಳನ್ನೂ ನೋಡಿ"])}: <Link to="/exams">{T(["Exams and results", "పరీక్షలు, ఫలితాలు", "ಪರೀಕ್ಷೆ, ಫಲಿತಾಂಶ"])}</Link> · <Link to="/schemes">{T(["Government schemes", "ప్రభుత్వ పథకాలు", "ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು"])}</Link></p>
    </div>
  );
}
