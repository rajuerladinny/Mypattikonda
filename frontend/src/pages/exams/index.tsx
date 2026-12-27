import "./exams.css";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { shareCanvas } from "../../canvasUtil";
import { Crumbs } from "../../components/Crumbs";
import { useLang } from "../../i18n";
import { siteUrl, useOoru } from "../../ooru";
import { formatDate, todayIST, useTitle } from "../../util";
import { useSay } from "../PhotoContest";
import { daysBetween } from "../sankranti/days";
import { drawExams } from "./picture";

/* Board exam timetables of the town's own state. A student picks the class and the papers; the choice and the name stay
   on the phone. Dates come only from the boards' own timetables (data/exams.json); without one we say so. */

type T3 = [string, string, string];
interface Paper { id: string; day: string; from: string; to: string; name: T3 }
interface Board { id: string; short: T3; name: T3; site: string; issued: string | null; tentative: boolean; papers: Paper[] }
interface News { id: number; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null; starts_at: string; source: string | null }

const KEY = "mo-exams";
const saved = (): { board?: string; papers?: Record<string, string[]>; name?: string } => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };

export default function Exams() {
  const { town } = useOoru();
  const { locale } = useLang();
  const say = useSay();
  const t = (x: T3) => say(...x) || x[0];
  const title = say("Exam timetables 2027", "పరీక్షల టైమ్‌టేబుల్ 2027", "ಪರೀಕ್ಷಾ ವೇಳಾಪಟ್ಟಿ 2027");
  useTitle(title);
  const q = useQuery({ queryKey: ["exam-timetables", town.slug], queryFn: () => request<Board[]>("/exam-timetables") });
  const [mine, setMine] = useState(saved);
  const [msg, setMsg] = useState("");
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* private window */ } }, [mine]);
  const boards = q.data ?? [];
  const board = boards.find((b) => b.id === mine.board) ?? boards[0];
  const chosen = (board && mine.papers?.[board.id]) ?? [];
  const papers = board ? board.papers.filter((p) => !chosen.length || chosen.includes(p.id)) : [];
  const today = todayIST();
  const next = papers.find((p) => p.day >= today);
  const day = (d: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${d}T12:00:00+05:30`));
  const clock = (c: string) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(`2027-01-01T${c}:00+05:30`));
  const time = (p: Paper) => `${clock(p.from)} – ${clock(p.to)}`;
  const flip = (id: string) => setMine((m) => ({ ...m, papers: { ...m.papers, [board.id]: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] } }));
  const share = async () => {
    const c = await drawExams({ title: t(board.name), name: mine.name?.trim() ?? "", rows: papers.map((p) => ({ day: day(p.day), subject: t(p.name), time: time(p) })),
      note: say("Check with your hall ticket before each exam.", "ప్రతి పరీక్షకు ముందు మీ హాల్ టికెట్‌తో సరిచూసుకోండి.", "ಪ್ರತಿ ಪರೀಕ್ಷೆಗೆ ಮೊದಲು ನಿಮ್ಮ ಪ್ರವೇಶ ಪತ್ರದೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ."), site: new URL(siteUrl("")).host });
    const url = await shareCanvas(c, "exams.png", siteUrl("/exams"));
    if (!url) return setMsg("");
    const a = document.createElement("a");
    a.href = url; a.download = "exams.png"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setMsg(say("Picture saved to your downloads. Send it from there.", "చిత్రం డౌన్‌లోడ్స్‌లో ఉంది. అక్కడి నుంచి పంపండి.", "ಚಿತ್ರ ಡೌನ್‌ಲೋಡ್ಸ್‌ನಲ್ಲಿದೆ. ಅಲ್ಲಿಂದ ಕಳುಹಿಸಿ."));
  };
  const left = next ? daysBetween(today, next.day) : 0;
  return (
    <div className="wrap exams">
      <Crumbs>{title}</Crumbs>
      <h1>📝 {title}</h1>
      {boards.length > 0 && <div className="ex-classes" role="group" aria-label={say("Class", "తరగతి", "ತರಗತಿ")}>{boards.map((b) => (
        <button key={b.id} type="button" aria-pressed={b.id === board.id} onClick={() => setMine((m) => ({ ...m, board: b.id }))}>{t(b.short)}</button>))}</div>}
      {board && board.papers.length === 0 && <div className="ex-none"><strong>{say("We haven't added this timetable yet.", "ఈ టైమ్‌టేబుల్ ఇంకా చేర్చలేదు.", "ಈ ವೇಳಾಪಟ್ಟಿಯನ್ನು ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ.")}</strong>
        <p>{say("See it on the board's own website.", "బోర్డు అధికారిక వెబ్‌సైట్‌లో చూడండి.", "ಮಂಡಳಿಯ ಅಧಿಕೃತ ಜಾಲತಾಣದಲ್ಲಿ ನೋಡಿ.")}</p></div>}
      {next && <div className="ex-next">
        <p>{say("Next exam", "తర్వాతి పరీక్ష", "ಮುಂದಿನ ಪರೀಕ್ಷೆ")}</p>
        <strong>{papers.filter((p) => p.day === next.day && p.from === next.from).map((p) => t(p.name)).join(" · ")}</strong>
        <span>{day(next.day)} · {time(next)}</span>
        <b>{left === 0 ? say("Today", "ఈరోజే", "ಇಂದು") : left === 1 ? say("Tomorrow", "రేపే", "ನಾಳೆ") : say(`${left} days left`, `ఇంకా ${left} రోజులు`, `ಇನ್ನು ${left} ದಿನಗಳು`)}</b>
      </div>}
      {board && board.papers.length > 0 && <>
        <details className="ex-pick"><summary>✏️ {say("Choose my papers", "నా పరీక్షలు ఎంచుకోండి", "ನನ್ನ ಪರೀಕ್ಷೆಗಳನ್ನು ಆರಿಸಿ")}{chosen.length > 0 && ` (${chosen.length})`}</summary>
          <div>{board.papers.map((p) => <label key={p.id}><input type="checkbox" checked={chosen.includes(p.id)} onChange={() => flip(p.id)} /> {t(p.name)}</label>)}</div>
          <p className="small muted">🔒 {say("Your choice stays on this phone.", "మీ ఎంపిక ఈ ఫోన్‌లోనే ఉంటుంది.", "ನಿಮ್ಮ ಆಯ್ಕೆ ಈ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ.")}</p></details>
        <h2>{t(board.name)}</h2>
        {board.tentative && <p className="ex-tentative">⚠️ {say("The board calls this timetable tentative: dates may change.", "ఇది తాత్కాలిక టైమ్‌టేబుల్ అని బోర్డు తెలిపింది: తేదీలు మారవచ్చు.", "ಇದು ತಾತ್ಕಾಲಿಕ ವೇಳಾಪಟ್ಟಿ ಎಂದು ಮಂಡಳಿ ತಿಳಿಸಿದೆ: ದಿನಾಂಕ ಬದಲಾಗಬಹುದು.")}</p>}
        <ol className="ex-list">{papers.map((p) => <li key={p.id} className={p.day < today ? "done" : p.day === next?.day ? "next" : ""}>
          <time dateTime={p.day}>{day(p.day)}</time><div><strong>{t(p.name)}</strong><span>{time(p)}</span></div></li>)}</ol>
        <div className="ex-share no-print">
          <label htmlFor="ex-name">{say("Student's name on the picture (optional)", "చిత్రంపై విద్యార్థి పేరు (ఐచ్ఛికం)", "ಚಿತ್ರದ ಮೇಲೆ ವಿದ್ಯಾರ್ಥಿಯ ಹೆಸರು (ಐಚ್ಛಿಕ)")}</label>
          <input id="ex-name" value={mine.name ?? ""} maxLength={40} autoComplete="off" onChange={(e) => setMine((m) => ({ ...m, name: e.target.value }))} />
          <div className="btn-row"><button type="button" className="btn" onClick={share}>{say("Share the timetable", "టైమ్‌టేబుల్ పంపండి", "ವೇಳಾಪಟ್ಟಿ ಕಳುಹಿಸಿ")}</button>
            <button type="button" className="btn btn-quiet" onClick={() => window.print()}>🖨️ {say("Print", "ప్రింట్", "ಮುದ್ರಿಸಿ")}</button></div>
          {msg && <p role="status">✓ {msg}</p>}
        </div>
      </>}
      {board && <div className="ex-official">
        <p>{board.issued && <>{say("From the board's timetable of", "బోర్డు టైమ్‌టేబుల్ తేదీ:", "ಮಂಡಳಿಯ ವೇಳಾಪಟ್ಟಿಯ ದಿನಾಂಕ:")} {formatDate(board.issued, locale)}. </>}
          {say("Always check with your hall ticket.", "మీ హాల్ టికెట్‌తో తప్పక సరిచూసుకోండి.", "ನಿಮ್ಮ ಪ್ರವೇಶ ಪತ್ರದೊಂದಿಗೆ ತಪ್ಪದೇ ಪರಿಶೀಲಿಸಿ.")}</p>
        <a className="btn btn-secondary" href={board.site} target="_blank" rel="noopener noreferrer">{say("Hall tickets, results: official site", "హాల్ టికెట్లు, ఫలితాలు: అధికారిక వెబ్‌సైట్", "ಪ್ರವೇಶ ಪತ್ರ, ಫಲಿತಾಂಶ: ಅಧಿಕೃತ ಜಾಲತಾಣ")} ↗</a></div>}
      {board && board.papers.length > 0 && board.papers[board.papers.length - 1].day > today && <p><Link className="btn btn-quiet no-print" to={`/alerts?topic=${board.id}`}>🔔 {say("Remind me the evening before", "ముందు రోజు సాయంత్రం గుర్తు చేయండి", "ಹಿಂದಿನ ದಿನ ಸಂಜೆ ನೆನಪಿಸಿ")}</Link></p>}
      {q.isError && <p className="ex-none">{say("Couldn't load the timetables. Check your connection.", "టైమ్‌టేబుల్స్ లోడ్ కాలేదు. ఇంటర్నెట్ చూడండి.", "ವೇಳಾಪಟ್ಟಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ.")}</p>}
      <ExamNews none={q.isSuccess && !boards.length} />
    </div>
  );
}

/** Other exam news that editors publish: DSC, police, group exams. */
function ExamNews({ none }: { none: boolean }) {
  const { pick, locale } = useLang();
  const say = useSay();
  const q = useQuery({ queryKey: ["exams"], queryFn: () => request<News[]>("/exams") });
  if (!q.data?.length) return none ? <p>{say("No exam news right now.", "ప్రస్తుతం పరీక్షల వార్తలు లేవు.", "ಈಗ ಪರೀಕ್ಷೆಗಳ ಸುದ್ದಿ ಇಲ್ಲ.")}</p> : null;
  return (
    <section className="no-print"><h2>{say("Other exams and results", "ఇతర పరీక్షలు, ఫలితాలు", "ಇತರ ಪರೀಕ್ಷೆಗಳು, ಫಲಿತಾಂಶಗಳು")}</h2>
      <ul className="job-list">{q.data.map((x) => (
        <li key={x.id} className="panel">
          <p className="small muted" style={{ margin: 0 }}>{formatDate(x.starts_at, locale)}</p>
          <h3 style={{ margin: "4px 0" }}>{pick(x.title_en, x.title_te)}</h3>
          {(x.body_en || x.body_te) && <p style={{ whiteSpace: "pre-wrap" }}>{pick(x.body_en ?? "", x.body_te)}</p>}
          {x.source && /^https?:\/\//.test(x.source) && <a className="btn btn-secondary" href={x.source} target="_blank" rel="noopener noreferrer">{say("Official website", "అధికారిక వెబ్‌సైట్", "ಅಧಿಕೃತ ಜಾಲತಾಣ")} ↗</a>}
        </li>))}</ul></section>
  );
}
