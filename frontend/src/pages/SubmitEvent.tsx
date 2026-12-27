import "./submitEvent.css";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, type Key } from "../i18n";
import { todayIST, useTitle } from "../util";
import { useSay } from "./PhotoContest";
import { SHIVARATRI, shivaratriSeason } from "./shivaratri/day";
import { UGADI, ugadiSeason } from "./ugadi/day";
import { BHOGI, KANUMA, SANKRANTI, daysBetween } from "./sankranti/days";

const KINDS = [["festival", "🪔"], ["community", "🤝"], ["school", "🏫"], ["sports", "🏏"], ["market", "🧺"], ["other", "📅"]] as const;
const TIMES = ["06:00", "10:00", "16:00", "19:00"];
const plus = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86_400_000).toISOString().slice(0, 10);

/** Send an event from a phone: mostly taps, with the result shown as it will look. An editor checks it first. */
export function SubmitEvent() {
  const { t, locale } = useLang();
  const say = useSay();
  useTitle(t("evs.title"));
  const today = todayIST();
  const [f, setF] = useState({ kind: "festival", title: "", day: "", time: "", venue: "", description: "", contact: "", website: "" });
  const [other, setOther] = useState({ day: false, time: false });
  const put = (v: Partial<typeof f>) => setF((x) => ({ ...x, ...v }));
  const m = useMutation({ mutationFn: api.submitEvent });
  const date = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", ...o }).format(new Date(iso));
  const dayName = (d: string) => date(`${d}T12:00:00+05:30`, { weekday: "short", day: "numeric", month: "short" });
  const clock = (c: string) => date(`2027-01-01T${c}:00+05:30`, { hour: "numeric", minute: "2-digit" });
  const festival = ugadiSeason(today) ? [[UGADI, say("Ugadi", "ఉగాది", "ಯುಗಾದಿ")]].filter(([d]) => d > plus(today, 1))
    : shivaratriSeason(today) ? [[SHIVARATRI, say("Shivaratri", "శివరాత్రి", "ಶಿವರಾತ್ರಿ")]].filter(([d]) => d > plus(today, 1))
    : daysBetween(today, SANKRANTI) <= 30 ? [[BHOGI, say("Bhogi", "భోగి", "ಭೋಗಿ")], [SANKRANTI, say("Sankranti", "సంక్రాంతి", "ಸಂಕ್ರಾಂತಿ")], [KANUMA, say("Kanuma", "కనుమ", "ಕನುಮ")]].filter(([d]) => d > plus(today, 1)) : [];
  const days = [[today, say("Today", "ఈరోజు", "ಇಂದು")], [plus(today, 1), say("Tomorrow", "రేపు", "ನಾಳೆ")], ...festival];
  const missing = !f.day ? say("Choose the day.", "రోజు ఎంచుకోండి.", "ದಿನ ಆರಿಸಿ.") : !f.time ? say("Choose the time.", "సమయం ఎంచుకోండి.", "ಸಮಯ ಆರಿಸಿ.") : "";
  const [tried, setTried] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing) return;
    m.mutate({ kind: f.kind, title: f.title, starts_at: `${f.day}T${f.time}:00+05:30`, venue: f.venue,
      description: f.description || null, contact: f.contact, website: f.website || null });
  };
  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status"><h1 style={{ fontSize: "1.75rem" }}>{t("evs.thanks")}</h1>
          <p>{t("contact.ref")}</p><p className="ref">{m.data.reference}</p><Link className="btn" to="/events">{t("evt.title")}</Link></div>
      </div>
    );
  }
  const icon = KINDS.find(([k]) => k === f.kind)![1];
  return (
    <div className="wrap ev-form">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/events">{t("evt.title")}</Link> / {t("evs.title")}</nav>
      <h1>{t("evs.title")}</h1>
      <p>{say("Free, and takes a minute. We check it, then the whole town sees it.", "ఉచితం, ఒక నిమిషం చాలు. మేం పరిశీలించాక ఊరంతా చూస్తుంది.", "ಉಚಿತ, ಒಂದು ನಿಮಿಷ ಸಾಕು. ನಾವು ಪರಿಶೀಲಿಸಿದ ನಂತರ ಊರೆಲ್ಲಾ ನೋಡುತ್ತದೆ.")}</p>
      <form onSubmit={submit}>
        <fieldset><legend><b>1</b> {say("What is it?", "ఏ కార్యక్రమం?", "ಯಾವ ಕಾರ್ಯಕ್ರಮ?")}</legend>
          <div className="ev-kinds">{KINDS.map(([k, i]) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => put({ kind: k })}><span aria-hidden="true">{i}</span>{t(`evt.k.${k}` as Key)}</button>)}</div>
          <label htmlFor="es-title">{t("evs.what")}</label>
          <input id="es-title" className="input" value={f.title} onChange={(e) => put({ title: e.target.value })} required minLength={5} maxLength={200} />
        </fieldset>
        <fieldset><legend><b>2</b> {say("When?", "ఎప్పుడు?", "ಯಾವಾಗ?")}</legend>
          <div className="ev-picks" role="group" aria-label={say("Day", "రోజు", "ದಿನ")}>
            {days.map(([d, name]) => <button key={d} type="button" aria-pressed={!other.day && f.day === d} onClick={() => { put({ day: d }); setOther({ ...other, day: false }); }}><strong>{name}</strong><small>{dayName(d)}</small></button>)}
            <button type="button" aria-pressed={other.day} onClick={() => { put({ day: "" }); setOther({ ...other, day: true }); }}><strong>{say("Another day", "వేరే రోజు", "ಬೇರೆ ದಿನ")}</strong><small aria-hidden="true">📅</small></button>
          </div>
          {other.day && <input className="input" type="date" aria-label={say("Day", "రోజు", "ದಿನ")} min={today} value={f.day} onChange={(e) => put({ day: e.target.value })} />}
          <div className="ev-picks ev-times" role="group" aria-label={say("Start time", "ప్రారంభ సమయం", "ಆರಂಭ ಸಮಯ")}>
            {TIMES.map((c) => <button key={c} type="button" aria-pressed={!other.time && f.time === c} onClick={() => { put({ time: c }); setOther({ ...other, time: false }); }}>{clock(c)}</button>)}
            <button type="button" aria-pressed={other.time} onClick={() => { put({ time: "" }); setOther({ ...other, time: true }); }}>{say("Another time", "వేరే సమయం", "ಬೇರೆ ಸಮಯ")}</button>
          </div>
          {other.time && <input className="input" type="time" aria-label={say("Start time", "ప్రారంభ సమయం", "ಆರಂಭ ಸಮಯ")} value={f.time} onChange={(e) => put({ time: e.target.value })} />}
        </fieldset>
        <fieldset><legend><b>3</b> {say("Where, and your number", "ఎక్కడ, మీ నంబర్", "ಎಲ್ಲಿ, ನಿಮ್ಮ ಸಂಖ್ಯೆ")}</legend>
          <label htmlFor="es-where">{t("evs.where")}</label>
          <input id="es-where" className="input" value={f.venue} onChange={(e) => put({ venue: e.target.value })} required minLength={3} maxLength={200} />
          <label htmlFor="es-contact">{t("evs.contact")}</label>
          <input id="es-contact" className="input" value={f.contact} onChange={(e) => put({ contact: e.target.value })} required minLength={6} autoComplete="tel" aria-describedby="es-ch" />
          <p className="help" id="es-ch">🔒 {t("evs.contactHelp")}</p>
          <details><summary>{say("Add more details", "మరిన్ని వివరాలు", "ಇನ್ನಷ್ಟು ವಿವರ")} <span className="muted">{t("optional")}</span></summary>
            <textarea aria-label={t("evs.details")} value={f.description} maxLength={2000} onChange={(e) => put({ description: e.target.value })} /></details>
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={(e) => put({ website: e.target.value })} /></label></div>
        </fieldset>
        {f.title && <div className="ev-preview" data-testid="event-preview"><small>{say("How it will look", "ఇలా కనిపిస్తుంది", "ಹೀಗೆ ಕಾಣುತ್ತದೆ")}</small>
          <span aria-hidden="true">{icon}</span><div><strong>{f.title}</strong>
            <p>{[f.day && dayName(f.day), f.time && clock(f.time), f.venue].filter(Boolean).join(" · ")}</p></div></div>}
        {tried && missing && <p className="error-box" role="alert">{missing}</p>}
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <button className="btn ev-send" disabled={m.isPending}>{t("evs.send")}</button>
      </form>
    </div>
  );
}
