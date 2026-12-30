import { KodigehalliNearby } from "../components/KodigehalliNearby";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, request } from "../api";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, telHref, useTitle } from "../util";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";
import { useOoru } from "../ooru";

/* Banks in and near Pattikonda with IFSC and MICR codes, from RBI's IFSC list, checked by editors. */

export interface Branch {
  ifsc: string; bank: string; bank_te: string | null; branch: string; area: string; address: string | null; phone: string | null;
  micr: string | null; swift: string | null; neft: boolean; rtgs: boolean; imps: boolean; upi: boolean; has_atm: boolean | null;
  note: string | null; source: string | null; checked_on: string | null;
}

/** A colour and short mark per bank, so the list is easy to scan. */
const LOOK: [RegExp, string, string][] = [
  [/state bank/i, "SBI", "bg-[#1a5fb4] text-white"], [/union/i, "UBI", "bg-[#c8102e] text-white"], [/hdfc/i, "HDFC", "bg-[#004c8f] text-white"],
  [/canara/i, "CB", "bg-[#0093d0] text-white"], [/co-?operative/i, "CO-OP", "bg-leaf-700 text-white"], [/grameena/i, "APGB", "bg-turmeric-500 text-ink"],
];
/** Badge letters for banks without their own colours: initials, e.g. "Bank of Baroda" -> "BOB", "City Union Bank" -> "CUB". */
const initials = (bank: string) => bank.replace(/\(.*?\)/g, "").split(/[\s-]+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join("").slice(0, 4) || bank.slice(0, 3).toUpperCase();
const look = (bank: string) => LOOK.find(([re]) => re.test(bank)) ?? [/./, initials(bank), "bg-ink text-white"];

function CopyCode({ label, code }: { label: string; code: string }) {
  const { pick } = useLang();
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-sand px-3 py-2">
      <span className="flex flex-col">
        <span className="text-xs font-bold uppercase tracking-wider text-ink-2">{label}</span>
        <span className="font-mono text-lg font-bold tracking-wider text-ink" translate="no">{code}</span>
      </span>
      <button type="button" className="btn btn-small btn-secondary" aria-label={`${pick("Copy", "కాపీ")} ${label} ${code}`}
        onClick={async () => { try { await navigator.clipboard.writeText(code); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* old browser */ } }}>
        {done ? `✓ ${pick("Copied", "కాపీ అయింది")}` : pick("Copy", "కాపీ")}
      </button>
    </div>
  );
}

export function BranchCard({ b, full = false }: { b: Branch; full?: boolean }) {
  const { pick, lang, locale } = useLang();
  const [, mark, cls] = look(b.bank);
  const name = pick(b.bank, b.bank_te);
  const modes = (["neft", "rtgs", "imps", "upi"] as const).filter((m) => b[m]).map((m) => m.toUpperCase());
  return (
    <article className="panel flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-2xl text-xs font-extrabold ${cls}`}>{mark}</span>
        <div className="min-w-0">
          {full ? <h1 className="m-0 text-2xl" lang={lang === "te" && b.bank_te ? "te" : undefined}>{name}</h1>
            : <h2 className="m-0 text-lg"><Link to={`/banks/${b.ifsc}`} className="text-ink no-underline hover:underline" lang={lang === "te" && b.bank_te ? "te" : undefined}>{name}</Link></h2>}
          <p className="m-0 text-ink-2">{pick(`${b.branch} branch`, `${b.branch} శాఖ`)}</p>
        </div>
      </div>
      <CopyCode label="IFSC" code={b.ifsc} />
      {b.micr && <CopyCode label="MICR" code={b.micr} />}
      {full && b.swift && <CopyCode label="SWIFT" code={b.swift} />}
      {b.address && <p className="m-0 text-[0.9375rem]">📍 {b.address}</p>}
      <div className="flex flex-wrap gap-1.5">
        {modes.map((m) => <span key={m} className="tag">{m}</span>)}
        {b.has_atm === true && <span className="tag tag-ok">🏧 {pick("ATM here", "ఏటీఎం ఉంది")}</span>}
      </div>
      {b.note && <p className="notice m-0 text-sm">{b.note}</p>}
      <div className="btn-row mt-auto">
        {b.phone && <a className="btn btn-small" href={telHref(b.phone.replace(/\s/g, ""))}>📞 {b.phone}</a>}
        <ShareButton text={`🏦 ${b.bank}, ${b.branch}: IFSC ${b.ifsc}${b.micr ? `, MICR ${b.micr}` : ""}`} path={`/banks/${b.ifsc}`} />
      </div>
      {full && b.checked_on && <p className="small muted m-0">{pick("Checked", "తనిఖీ")}: {formatDate(b.checked_on, locale)}{b.source && ` · ${b.source}`}</p>}
    </article>
  );
}

const PAGE = 60; // a city has over a thousand branches
interface BankList { in_town: number; banks_in_town: number; branches: Branch[] }

function HowTo() {
  const { pick } = useLang();
  return (
    <details className="panel panel-mist">
      <summary className="cursor-pointer font-semibold">ℹ️ {pick("What are IFSC and MICR codes?", "IFSC, MICR కోడ్‌లు అంటే ఏమిటి?")}</summary>
      <ul className="mb-0 mt-3 grid gap-1.5 pl-5">
        <li>{pick("IFSC (11 characters) identifies the branch for NEFT, RTGS and IMPS transfers. It is printed on your passbook and cheque book.", "IFSC (11 అక్షరాలు) NEFT, RTGS, IMPS బదిలీలకు శాఖను గుర్తిస్తుంది. మీ పాస్‌బుక్, చెక్‌బుక్‌పై ఉంటుంది.")}</li>
        <li>{pick("MICR (9 digits) is printed at the bottom of cheques.", "MICR (9 అంకెలు) చెక్కుల కింది భాగంలో ఉంటుంది.")}</li>
        <li>{pick("Sending money? Use the IFSC of the branch where the receiver's account is, and check the name before you pay.", "డబ్బు పంపుతున్నారా? తీసుకునేవారి ఖాతా ఉన్న శాఖ IFSC వాడండి, చెల్లించే ముందు పేరు సరిచూసుకోండి.")}</li>
        <li>{pick("Banks never ask for your OTP, PIN or CVV on the phone. Fraud? Call 1930.", "బ్యాంకులు ఫోన్‌లో OTP, PIN, CVV అడగవు. మోసం జరిగితే 1930కి ఫోన్ చేయండి.")}</li>
      </ul>
    </details>
  );
}

export function Banks() {
  const { pick } = useLang();
  const title = pick("Banks in {town} and IFSC codes", "{townTe} బ్యాంకులు, IFSC కోడ్‌లు");
  useTitle(title);
  const q = useQuery({ queryKey: ["banks"], queryFn: () => request<BankList>("/banks") });
  const [find, setFind] = useState("");
  const all = q.data?.branches ?? [];
  const f = find.trim().toLowerCase();
  // Every word must be found somewhere on the card: "sbi kukatpally", "hdfc 500032".
  const words = f.split(/\s+/);
  const shown = f ? all.filter((b) => { const text = [b.bank, b.bank_te, b.branch, b.address, b.ifsc, b.micr, b.area].join(" ").toLowerCase(); return words.every((w) => text.includes(w)); }) : all;
  const [more, setMore] = useState(PAGE);
  const { town: ooru } = useOoru();
  const here = ooru.name_en;
  const bengaluru = ooru.slug === "bengaluru";
  const town = shown.filter((b) => b.area === here), near = shown.filter((b) => b.area !== here);
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Banks", "బ్యాంకులు")}</nav>
      <h1>🏦 {title}</h1>
      {q.data && !(bengaluru && q.data.in_town === 0) && (
        <p className="text-lg">{pick(`There are ${q.data.in_town} bank branches in {town}, of ${q.data.banks_in_town} banks.`,
          `{townTe} ${q.data.in_town > 200 ? "నగరంలో" : "పట్టణంలో"} ${q.data.banks_in_town} బ్యాంకులకు చెందిన ${q.data.in_town} శాఖలు ఉన్నాయి.`)}
          <span className="text-ink-2"> {pick("Tap Copy to copy a code.", "కోడ్ కాపీ చేయడానికి కాపీ నొక్కండి.")}</span></p>
      )}
      <div className="field" style={{ maxWidth: 420, marginBottom: 16 }}>
        <label htmlFor="bk-find">{pick("Find a bank or code", "బ్యాంక్ లేదా కోడ్ వెతకండి")}</label>
        <input id="bk-find" className="input" type="search" value={find} onChange={(e) => { setFind(e.target.value); setMore(PAGE); }} placeholder={here === "Pattikonda" ? pick("e.g. SBI, HDFC, Aspari", "ఉదా: SBI, HDFC, ఆస్పరి") : pick("e.g. SBI, HDFC, PIN or IFSC code", "ఉదా: SBI, HDFC, పిన్ లేదా IFSC కోడ్")} />
      </div>
      {q.isLoading && <div className="skeleton" style={{ height: 280 }} aria-hidden="true" />}
      {town.length > 0 && <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">{town.slice(0, more).map((b) => <li key={b.ifsc}><BranchCard b={b} /></li>)}</ul>}
      {town.length > more && <p className="mt-4"><button type="button" className="btn btn-secondary" onClick={() => setMore(more + PAGE)}>
        {pick(`Show more (${town.length - more} left)`, `మరిన్ని చూపండి (ఇంకా ${town.length - more})`)}</button></p>}
      {near.length > 0 && <>
        <h2 className="mt-10">{pick("Nearby", "చుట్టుపక్కల")}</h2>
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">{near.map((b) => <li key={b.ifsc}><BranchCard b={b} /></li>)}</ul>
      </>}
      <KodigehalliNearby category="banks-atms" en="Banks and ATMs near Kodigehalli" kn="ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಬ್ಯಾಂಕುಗಳು, ಎಟಿಎಂಗಳು"
        note={["IFSC codes for these branches are not added yet.", "ಈ ಶಾಖೆಗಳ IFSC ಕೋಡ್‌ಗಳನ್ನು ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ."]} />
      {q.data && shown.length === 0 && !(bengaluru && !find) && <p className="panel panel-mist">{pick("No bank matches that.", "సరిపోయే బ్యాంక్ లేదు.")}</p>}
      <div className="mt-8 grid gap-4">
        <HowTo />
        <p className="small muted m-0">{pick("Codes are from the Reserve Bank of India's list of bank branch IFSC codes. Branches merge and codes change: if a code is wrong or a branch is missing, ",
          "కోడ్‌లు రిజర్వ్ బ్యాంక్ IFSC జాబితా నుండి తీసుకున్నవి. శాఖలు విలీనమై కోడ్‌లు మారవచ్చు: కోడ్ తప్పుగా ఉన్నా, శాఖ లేకపోయినా, ")}
          <Link to="/contact?type=correction">{pick("tell us", "మాకు చెప్పండి")}</Link>. <Link to="/services">{pick("ATMs and other services", "ఏటీఎంలు, ఇతర సేవలు")}</Link></p>
      </div>
    </div>
  );
}

export function BankPage() {
  const { ifsc = "" } = useParams();
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["bank", ifsc], queryFn: () => request<Branch>(`/banks/${encodeURIComponent(ifsc)}`), retry: unlessMissing });
  const b = q.data;
  useTitle(b ? `${b.bank}, ${b.branch} IFSC ${b.ifsc}` : pick("Banks", "బ్యాంకులు"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!b) return <div className="wrap skeleton" style={{ height: 320, marginTop: 32 }} />;
  return (
    <div className="wrap" style={{ maxWidth: 640 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / <Link to="/banks">{pick("Banks", "బ్యాంకులు")}</Link> / {b.ifsc}</nav>
      <BranchCard b={b} full />
      <div className="mt-4"><HowTo /></div>
      <p style={{ marginTop: 16 }}><Link to="/banks">← {pick("All banks in {town}", "{townTe}లోని అన్ని బ్యాంకులు")}</Link></p>
    </div>
  );
}
