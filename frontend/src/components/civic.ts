import type { Photo } from "../api";
import { ooruSlug } from "../ooru";
import type { Words } from "./stockText";
import type { TownRef } from "./TownSelect";

/* Local issues: words shared by the list, one issue's page, the form and "My reports". */

export const KINDS = ["streetlight", "garbage", "road", "drain", "water", "footpath", "tree", "other"] as const;
export type Kind = (typeof KINDS)[number];
export interface Office { key: string; url: string; name_en: string; name_te: string; name_kn: string }
export interface Update { by: "resident" | "editor" | "office"; kind: "published" | "corrected" | "complaint" | "note" | "fixed" | "reopened";
  office: string | null; body: string | null; source: string | null; source_url: string | null; at: string }
export interface Said { same: number; fixed: number; fixed_at: string | null; still_there: boolean }
export interface Issue { id: number; kind: Kind; place: string; details: string; lang: string; area: TownRef | null;
  status: "review" | "published" | "fixed" | "returned"; spot: { latitude: number; longitude: number } | null; photo: Photo | null;
  published_at: string | null; active_at: string; fixed_at: string | null; quiet: boolean; neighbours: Said; updates: Update[]; help: HelpDay | null }
export interface HelpDay { on_date: string; start: string; meet: string; note: string | null; off: boolean; coming: number }
export interface MyIssue extends Issue { reference: string; editor_note: string | null; sent_at: string; complaint_number: string | null; has_contact: boolean; alert: boolean; offices: Office[] }
export interface Key { reference: string; key: string }

const KIND: Record<Kind, [string, string, string, string]> = {
  streetlight: ["💡", "Streetlight not working", "వీధి దీపం వెలగడం లేదు", "ಬೀದಿ ದೀಪ ಉರಿಯುತ್ತಿಲ್ಲ"],
  garbage: ["🗑️", "Garbage not cleared", "చెత్త తీయడం లేదు", "ಕಸ ತೆಗೆದಿಲ್ಲ"],
  road: ["🕳️", "Broken road or pothole", "పాడైన రోడ్డు, గుంత", "ಹಾಳಾದ ರಸ್ತೆ, ಗುಂಡಿ"],
  drain: ["🌊", "Blocked or open drain", "మూసుకుపోయిన లేదా తెరిచిన కాలువ", "ಕಟ್ಟಿಕೊಂಡ ಅಥವಾ ತೆರೆದ ಚರಂಡಿ"],
  water: ["🚰", "Water pipe leaking", "నీటి పైపు లీక్", "ನೀರಿನ ಪೈಪ್ ಸೋರಿಕೆ"],
  footpath: ["🚶", "Footpath broken or blocked", "పాడైన లేదా మూసిన ఫుట్‌పాత్", "ಹಾಳಾದ ಅಥವಾ ಮುಚ್ಚಿದ ಪಾದಚಾರಿ ಮಾರ್ಗ"],
  tree: ["🌳", "Fallen or dangerous tree", "పడిపోయిన లేదా ప్రమాదకర చెట్టు", "ಬಿದ್ದ ಅಥವಾ ಅಪಾಯಕಾರಿ ಮರ"],
  other: ["📍", "Something else", "ఇంకేదైనా", "ಬೇರೆ ಏನಾದರೂ"],
};
export const kindIcon = (k: Kind) => KIND[k][0];
export const kindName = (k: Kind, w: Words) => w(KIND[k][1], KIND[k][2], KIND[k][3]);
export const officeName = (o: Office, w: Words) => w(o.name_en, o.name_te, o.name_kn);

/** One line of the history, in words. Who said it is always shown beside it. */
export function updateText(u: Update, offices: Office[], w: Words) {
  if (u.kind === "complaint") {
    const o = offices.find((x) => x.key === u.office);
    const name = o ? officeName(o, w) : w("an office", "ఒక కార్యాలయం", "ಒಂದು ಕಚೇರಿ");
    return w(`Says they also complained to: ${name}`, `ఇక్కడ కూడా ఫిర్యాదు చేశామని చెప్పారు: ${name}`, `ಇಲ್ಲಿಯೂ ದೂರು ನೀಡಿದ್ದೇವೆ ಎಂದಿದ್ದಾರೆ: ${name}`);
  }
  if (u.kind === "published") return w("Checked and shown here", "సరిచూసి ఇక్కడ చూపించారు", "ಪರಿಶೀಲಿಸಿ ಇಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ");
  if (u.kind === "corrected") return w("Corrected the report; an editor checked it again", "వివరాలు సరిచేశారు; ఎడిటర్ మళ్లీ సరిచూశారు", "ವರದಿ ತಿದ್ದಿದ್ದಾರೆ; ಸಂಪಾದಕರು ಮತ್ತೆ ಪರಿಶೀಲಿಸಿದ್ದಾರೆ");
  if (u.kind === "fixed") return w("Says it's fixed", "సరైందని చెప్పారు", "ಸರಿಯಾಗಿದೆ ಎಂದಿದ್ದಾರೆ");
  if (u.kind === "reopened") return w("Says it's still broken", "ఇంకా పాడైపోయే ఉందని చెప్పారు", "ಇನ್ನೂ ಸರಿಯಾಗಿಲ್ಲ ಎಂದಿದ್ದಾರೆ");
  return "";
}
export const byName = (by: Update["by"], w: Words) => by === "office" ? w("Office", "కార్యాలయం", "ಕಚೇರಿ")
  : by === "editor" ? w("Mana Ooru editor", "మన ఊరు ఎడిటర్", "ನಮ್ಮ ಊರು ಸಂಪಾದಕರು") : w("The resident who reported it", "తెలిపిన నివాసి", "ತಿಳಿಸಿದ ನಿವಾಸಿ");

// ---- the reports sent from this phone: reference and private code, kept only here ----
const STORE = () => "mana-ooru-my-issues:" + ooruSlug();
export function myKeys(): Key[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORE()) ?? "[]");
    return Array.isArray(rows) ? rows.filter((r): r is Key => typeof r?.reference === "string" && typeof r?.key === "string") : [];
  } catch { return []; }
}
function save(rows: Key[]) { try { localStorage.setItem(STORE(), JSON.stringify(rows.slice(0, 30))); } catch { /* private mode: the page shows the code to copy */ } }
export const keepKey = (k: Key) => save([k, ...myKeys().filter((x) => x.reference !== k.reference)]);
export const dropKey = (reference: string) => save(myKeys().filter((x) => x.reference !== reference));

// ---- help days this phone said yes to (issue id → day), kept only here ----
const COMING = () => "mana-ooru-help:" + ooruSlug();
function days(): Record<string, string> { try { return JSON.parse(localStorage.getItem(COMING()) ?? "{}") ?? {}; } catch { return {}; } }
export const amComing = (id: number, day: string) => days()[id] === day;
export function setComing(id: number, day: string | null) {
  const rest = days(); delete rest[id]; if (day) rest[id] = day;
  try { localStorage.setItem(COMING(), JSON.stringify(Object.fromEntries(Object.entries(rest).slice(-20)))); } catch { /* private mode */ }
}
/** Jobs that are safe for neighbours. The server checks the same list. */
export const HELP_KINDS: Kind[] = ["garbage", "footpath", "other"];
