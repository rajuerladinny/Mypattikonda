import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useLang, type Key } from "../i18n";
import { useTitle } from "../util";

/* A temple, church, mosque or clinic sends its own timings: a short form an editor's WhatsApp link opens. An editor
   calls the number given before anything shows on the site. */

interface TimingPlace { id: string; kind: "worship" | "clinic"; name_en: string; name_te: string | null; locality: string | null }
interface Block { days: number[]; opens: string; closes: string; opens2: string; closes2: string }

const SPECIALTIES = ["general", "paediatrics", "gynaecology", "orthopaedics", "dental", "eye", "ent", "skin", "cardiology", "surgery", "psychiatry", "ayush"];
const DAYS: [string, string, string][] = [["Mon", "సోమ", "ಸೋಮ"], ["Tue", "మంగళ", "ಮಂಗಳ"], ["Wed", "బుధ", "ಬುಧ"], ["Thu", "గురు", "ಗುರು"],
  ["Fri", "శుక్ర", "ಶುಕ್ರ"], ["Sat", "శని", "ಶನಿ"], ["Sun", "ఆది", "ಭಾನು"]];
const EVERY = [0, 1, 2, 3, 4, 5, 6];
const block = (days: number[]): Block => ({ days, opens: "", closes: "", opens2: "", closes2: "" });

function useSay() {
  const { lang, pick } = useLang();
  return (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
}

export function SendTimings() {
  const { id } = useParams();
  const say = useSay();
  const title = say("Send your timings", "మీ సమయాలు పంపండి", "ನಿಮ್ಮ ಸಮಯ ಕಳುಹಿಸಿ");
  useTitle(title);
  return <div className="wrap" style={{ maxWidth: 640 }} data-testid="send-timings">
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{say("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {id ? <Link to="/send-timings">{title}</Link> : title}</nav>
    {id ? <OnePlace key={id} id={id} /> : <Choose title={title} />}
  </div>;
}

/** Opened without a place: find it by name. */
function Choose({ title }: { title: string }) {
  const say = useSay();
  const { pick } = useLang();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") === "clinic" ? "clinic" : "worship";
  const [term, setTerm] = useState("");
  const q = useQuery({ queryKey: ["send-timings"], queryFn: () => request<TimingPlace[]>("/send-timings") });
  const want = term.trim().toLowerCase();
  const found = (q.data ?? []).filter((p) => p.kind === kind && (!want || `${p.name_en} ${p.name_te ?? ""} ${p.locality ?? ""}`.toLowerCase().includes(want)));
  return <>
    <h1>{title}</h1>
    <p>{say("Choose your place. It is free, and we call you before anything shows.", "మీ స్థలాన్ని ఎంచుకోండి. ఇది ఉచితం. సైట్‌లో చూపించే ముందు మేము ఫోన్ చేస్తాం.",
      "ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಆರಿಸಿ. ಇದು ಉಚಿತ. ತೋರಿಸುವ ಮೊದಲು ನಾವು ಕರೆ ಮಾಡುತ್ತೇವೆ.")}</p>
    <div className="seg" role="group" aria-label={say("Which kind?", "ఏ రకం?", "ಯಾವ ಬಗೆ?")} style={{ marginBottom: 12 }}>
      <button type="button" aria-pressed={kind === "worship"} onClick={() => setParams({}, { replace: true })}>{say("Temple, church, mosque", "గుడి, చర్చి, మసీదు", "ದೇವಾಲಯ, ಚರ್ಚ್, ಮಸೀದಿ")}</button>
      <button type="button" aria-pressed={kind === "clinic"} onClick={() => setParams({ kind: "clinic" }, { replace: true })}>{say("Clinic, hospital", "క్లినిక్, ఆసుపత్రి", "ಕ್ಲಿನಿಕ್, ಆಸ್ಪತ್ರೆ")}</button>
    </div>
    <div className="field"><label htmlFor="st-find">{say("Name", "పేరు", "ಹೆಸರು")}</label>
      <input id="st-find" type="search" className="input" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
    {q.isPending && <div className="skeleton" style={{ height: 200 }} />}
    {q.isError && <p className="error-box" role="alert">{q.error.message}</p>}
    {q.data && <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>{found.slice(0, 40).map((p) =>
      <li key={p.id}><Link className="panel" style={{ display: "block", padding: 12, textDecoration: "none" }} to={"/send-timings/" + encodeURIComponent(p.id)}>
        <strong>{pick(p.name_en, p.name_te)}</strong>{p.locality && <span className="small muted"> · {p.locality}</span>}</Link></li>)}</ul>}
    {q.data && <p className="small">{found.length > 40 && say("Type the name to see the rest.", "మిగతావి చూడడానికి పేరు టైప్ చేయండి.", "ಉಳಿದವನ್ನು ನೋಡಲು ಹೆಸರು ಬರೆಯಿರಿ.")}{" "}
      {say("Not in the list?", "జాబితాలో లేదా?", "ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲವೇ?")} <Link to="/contact?type=new_listing">{say("Tell us about it", "మాకు చెప్పండి", "ನಮಗೆ ತಿಳಿಸಿ")}</Link></p>}
  </>;
}

function OnePlace({ id }: { id: string }) {
  const say = useSay();
  const { t, pick } = useLang();
  const at = `/send-timings/${encodeURIComponent(id)}`;
  const q = useQuery({ queryKey: ["send-timings", id], retry: false, queryFn: () => request<TimingPlace>(at) });
  const [blocks, setBlocks] = useState<Block[]>([block(EVERY)]);
  const [f, setF] = useState({ doctor: "", qualification: "", specialty: "general", public_phone: "", note: "", role: "", phone: "", website: "" });
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState<string | null>(null);
  if (q.isPending) return <div className="skeleton" style={{ height: 320 }} />;
  if (q.isError) return <><h1>{say("Send your timings", "మీ సమయాలు పంపండి", "ನಿಮ್ಮ ಸಮಯ ಕಳುಹಿಸಿ")}</h1><p className="panel panel-mist">{q.error.message}</p></>;
  const p = q.data, clinic = p.kind === "clinic";
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const change = (i: number, next: Partial<Block>) => setBlocks((now) => now.map((b, n) => (n === i ? { ...b, ...next } : b)));

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (blocks.some((b) => !b.days.length)) return setErr(say("Choose at least one day.", "కనీసం ఒక రోజు ఎంచుకోండి.", "ಕನಿಷ್ಠ ಒಂದು ದಿನ ಆರಿಸಿ."));
    if (blocks.some((b) => !!b.opens2 !== !!b.closes2)) return setErr(say("Write both the opening and the closing time of the second row, or leave both empty.",
      "రెండో వరుసలో తెరిచే, మూసే సమయాలు రెండూ రాయండి, లేదా రెండూ ఖాళీగా వదిలేయండి.", "ಎರಡನೇ ಸಾಲಿನಲ್ಲಿ ತೆರೆಯುವ ಮತ್ತು ಮುಚ್ಚುವ ಸಮಯ ಎರಡನ್ನೂ ಬರೆಯಿರಿ, ಅಥವಾ ಎರಡನ್ನೂ ಖಾಲಿ ಬಿಡಿ."));
    const spans = blocks.flatMap((b) => [{ days: b.days, opens: b.opens, closes: b.closes }, ...(b.opens2 ? [{ days: b.days, opens: b.opens2, closes: b.closes2 }] : [])]);
    if (spans.some((x) => x.closes <= x.opens)) return setErr(say("A closing time is before its opening time. Check am and pm.",
      "మూసే సమయం తెరిచే సమయం కంటే ముందు ఉంది. am, pm సరిచూడండి.", "ಮುಚ್ಚುವ ಸಮಯ ತೆರೆಯುವ ಸಮಯಕ್ಕಿಂತ ಮೊದಲಿದೆ. am, pm ಪರಿಶೀಲಿಸಿ."));
    setState("busy");
    try {
      const { doctor, qualification, public_phone, note, ...rest } = f;
      await request(at, { body: { ...rest, hours: spans, note: note || null, agreed, doctor: doctor || null, qualification: qualification || null, public_phone: public_phone || null } });
      setState("done");
    } catch (x) { setErr((x as Error).message); setState(""); }
  };

  const name = pick(p.name_en, p.name_te);
  if (state === "done") return <>
    <h1>{name}</h1>
    <p className="success" role="status">{say("Thank you. We will call you to check, then show the timings on the site.", "ధన్యవాదాలు. మేము ఫోన్ చేసి నిర్ధారించుకున్నాక సమయాలు సైట్‌లో చూపిస్తాం.",
      "ಧನ್ಯವಾದಗಳು. ನಾವು ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಿದ ನಂತರ ಸಮಯವನ್ನು ಸೈಟ್‌ನಲ್ಲಿ ತೋರಿಸುತ್ತೇವೆ.")}</p>
    {clinic && <p><button type="button" className="btn btn-quiet" onClick={() => { setBlocks([block(EVERY)]); setF({ ...f, doctor: "", qualification: "", specialty: "general", note: "" }); setAgreed(false); setState(""); }}>
      {say("Add another doctor", "మరో డాక్టర్‌ను చేర్చండి", "ಇನ್ನೊಬ್ಬ ವೈದ್ಯರನ್ನು ಸೇರಿಸಿ")}</button></p>}
  </>;

  const time = (i: number, k: "opens" | "closes" | "opens2" | "closes2", label: string, required: boolean) => <div className="field" style={{ flex: "1 1 130px", margin: 0 }}>
    <label htmlFor={`st-${k}-${i}`}>{label}</label>
    <input id={`st-${k}-${i}`} type="time" className="input" required={required} value={blocks[i][k]} onChange={(e) => change(i, { [k]: e.target.value })} /></div>;

  return <form className="form" onSubmit={send}>
    <h1 style={{ marginBottom: 4 }}>{name}</h1>
    {p.locality && <p className="muted" style={{ marginTop: 0 }}>{p.locality}</p>}
    <p>{clinic ? say("Send the doctor's OPD timings, so people know when to come. It is free. Send one form for each doctor.", "ఎప్పుడు రావాలో ప్రజలకు తెలిసేలా డాక్టర్ ఓపీడీ సమయాలు పంపండి. ఇది ఉచితం. ఒక్కో డాక్టర్‌కు ఒక్కో ఫారం పంపండి.",
        "ಯಾವಾಗ ಬರಬೇಕೆಂದು ಜನರಿಗೆ ತಿಳಿಯಲು ವೈದ್ಯರ ಒಪಿಡಿ ಸಮಯ ಕಳುಹಿಸಿ. ಇದು ಉಚಿತ. ಪ್ರತಿ ವೈದ್ಯರಿಗೆ ಒಂದು ಫಾರ್ಮ್ ಕಳುಹಿಸಿ.")
      : say("Tell people when it is open. It is free.", "ఎప్పుడు తెరిచి ఉంటుందో ప్రజలకు చెప్పండి. ఇది ఉచితం.", "ಯಾವಾಗ ತೆರೆದಿರುತ್ತದೆ ಎಂದು ಜನರಿಗೆ ತಿಳಿಸಿ. ಇದು ಉಚಿತ.")}</p>
    {clinic && <>
      <div className="field"><label htmlFor="st-doctor">{say("Doctor's name", "డాక్టర్ పేరు", "ವೈದ್ಯರ ಹೆಸರು")}</label>
        <input id="st-doctor" className="input" required minLength={3} maxLength={120} value={f.doctor} onChange={set("doctor")} /></div>
      <div className="field"><label htmlFor="st-sp">{say("Kind of doctor", "ఏ డాక్టర్", "ಯಾವ ವೈದ್ಯರು")}</label>
        <select id="st-sp" className="input" value={f.specialty} onChange={set("specialty")}>{SPECIALTIES.map((s) => <option key={s} value={s}>{t(`sp.${s}` as Key)}</option>)}</select></div>
      <div className="field"><label htmlFor="st-q">{say("Qualification (optional), e.g. MBBS, MD", "అర్హత (ఐచ్ఛికం), ఉదా. MBBS, MD", "ಅರ್ಹತೆ (ಐಚ್ಛಿಕ), ಉದಾ. MBBS, MD")}</label>
        <input id="st-q" className="input" maxLength={160} value={f.qualification} onChange={set("qualification")} /></div>
    </>}
    {blocks.map((b, i) => <fieldset key={i} className="panel" style={{ margin: "0 0 12px", padding: 16, border: "1px solid var(--line)" }}>
      <legend style={{ fontWeight: 700, padding: "0 6px" }}>{i === 0 ? say("Timings", "సమయాలు", "ಸಮಯ") : say("Other days", "వేరే రోజులు", "ಬೇರೆ ದಿನಗಳು")}</legend>
      <div className="chips" role="group" aria-label={say("Days", "రోజులు", "ದಿನಗಳು")} style={{ marginBottom: 12 }}>{DAYS.map((d, n) => {
        const on = b.days.includes(n);
        return <button key={n} type="button" className={`chip${on ? " chip-on" : ""}`} aria-pressed={on}
          onClick={() => change(i, { days: on ? b.days.filter((x) => x !== n) : [...b.days, n].sort() })}>{say(...d)}</button>;
      })}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {time(i, "opens", say("Opens", "తెరిచే సమయం", "ತೆರೆಯುವ ಸಮಯ"), true)}{time(i, "closes", say("Closes", "మూసే సమయం", "ಮುಚ್ಚುವ ಸಮಯ"), true)}</div>
      <p className="small muted" style={{ margin: "12px 0 4px" }}>{say("Opens again later the same day? (optional)", "అదే రోజు మళ్లీ తెరుస్తారా? (ఐచ్ఛికం)", "ಅದೇ ದಿನ ಮತ್ತೆ ತೆರೆಯುತ್ತದೆಯೇ? (ಐಚ್ಛಿಕ)")}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {time(i, "opens2", say("Opens again", "మళ్లీ తెరిచే సమయం", "ಮತ್ತೆ ತೆರೆಯುವ ಸಮಯ"), false)}{time(i, "closes2", say("Closes again", "మళ్లీ మూసే సమయం", "ಮತ್ತೆ ಮುಚ್ಚುವ ಸಮಯ"), false)}</div>
      {i > 0 && <p style={{ margin: "12px 0 0" }}><button type="button" className="linkish small" onClick={() => setBlocks((now) => now.filter((_, n) => n !== i))}>{say("Remove these days", "ఈ రోజులు తీసేయండి", "ಈ ದಿನಗಳನ್ನು ತೆಗೆದುಹಾಕಿ")}</button></p>}
    </fieldset>)}
    {blocks.length < 4 && <p style={{ marginTop: 0 }}><button type="button" className="btn btn-quiet btn-small" onClick={() => {
      // the days not ticked above; when all are, the person unticks the ones that differ
      setBlocks((now) => [...now, block(EVERY.filter((d) => !now.some((b) => b.days.includes(d))))]);
    }}>+ {say("Different times on some days", "కొన్ని రోజుల్లో వేరే సమయాలు", "ಕೆಲವು ದಿನ ಬೇರೆ ಸಮಯ")}</button></p>}
    <div className="field"><label htmlFor="st-note">{clinic ? say("Anything patients should know (optional)", "రోగులకు తెలియాల్సింది (ఐచ్ఛికం)", "ರೋಗಿಗಳಿಗೆ ತಿಳಿಯಬೇಕಾದದ್ದು (ಐಚ್ಛಿಕ)")
      : say("Anything visitors should know (optional), e.g. festival days", "వచ్చేవారికి తెలియాల్సింది (ఐచ్ఛికం), ఉదా. పండుగ రోజులు", "ಬರುವವರಿಗೆ ತಿಳಿಯಬೇಕಾದದ್ದು (ಐಚ್ಛಿಕ), ಉದಾ. ಹಬ್ಬದ ದಿನಗಳು")}</label>
      <textarea id="st-note" className="input" rows={2} maxLength={300} value={f.note} onChange={set("note")} /></div>
    {clinic && <div className="field"><label htmlFor="st-public">{say("Clinic phone to show on the site (optional)", "సైట్‌లో చూపించాల్సిన క్లినిక్ ఫోన్ (ఐచ్ఛికం)", "ಸೈಟ್‌ನಲ್ಲಿ ತೋರಿಸಬೇಕಾದ ಕ್ಲಿನಿಕ್ ಫೋನ್ (ಐಚ್ಛಿಕ)")}</label>
      <input id="st-public" className="input" type="tel" maxLength={20} pattern="[0-9+\- ]*" value={f.public_phone} onChange={set("public_phone")} /></div>}
    <div className="field"><label htmlFor="st-role">{say("You are", "మీరు", "ನೀವು")}</label>
      <select id="st-role" className="input" required value={f.role} onChange={set("role")}>
        <option value="">{say("Choose", "ఎంచుకోండి", "ಆರಿಸಿ")}</option>
        {clinic ? <option value="doctor">{say("The doctor", "డాక్టర్", "ವೈದ್ಯರು")}</option> : <>
          <option value="priest">{say("Priest, pastor or imam", "పూజారి, పాస్టర్ లేదా ఇమామ్", "ಅರ್ಚಕರು, ಪಾದ್ರಿ ಅಥವಾ ಇಮಾಮ್")}</option>
          <option value="committee">{say("On the committee", "కమిటీ సభ్యులు", "ಸಮಿತಿ ಸದಸ್ಯರು")}</option></>}
        <option value="staff">{say("Staff", "సిబ్బంది", "ಸಿಬ್ಬಂದಿ")}</option>
      </select></div>
    <div className="field"><label htmlFor="st-phone">{say("Your mobile number", "మీ మొబైల్ నంబర్", "ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}</label>
      <p className="help">{say("Only so we can call you to check. It is never shown, and we delete it after the check.", "మేము ఫోన్ చేసి నిర్ధారించుకోవడానికి మాత్రమే. ఎవరికీ చూపించం, నిర్ధారించాక తొలగిస్తాం.",
        "ನಾವು ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಲು ಮಾತ್ರ. ಯಾರಿಗೂ ತೋರಿಸುವುದಿಲ್ಲ, ಪರಿಶೀಲಿಸಿದ ನಂತರ ಅಳಿಸುತ್ತೇವೆ.")}</p>
      <input id="st-phone" className="input" type="tel" inputMode="tel" required maxLength={20} value={f.phone} onChange={set("phone")} /></div>
    <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp" value={f.website} onChange={set("website")} />
    {clinic && <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" required checked={agreed} onChange={() => setAgreed(!agreed)} />
      <span>{say("The doctor agrees to show this name and these timings on the site.", "ఈ పేరు, సమయాలు సైట్‌లో చూపించడానికి డాక్టర్ అంగీకరించారు.", "ಈ ಹೆಸರು ಮತ್ತು ಸಮಯವನ್ನು ಸೈಟ್‌ನಲ್ಲಿ ತೋರಿಸಲು ವೈದ್ಯರು ಒಪ್ಪಿದ್ದಾರೆ.")}</span></label>}
    {err && <p className="error-box" role="alert">{err}</p>}
    <button className="btn" disabled={state === "busy"}>{say("Send", "పంపండి", "ಕಳುಹಿಸಿ")}</button>
  </form>;
}
