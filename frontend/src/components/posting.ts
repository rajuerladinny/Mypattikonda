/* Two things every place where people post needs: agreeing to the posting rules before the first post, and hiding one
   person's posts. Both are kept on this phone only. */

const RULES = "mana-posting-rules"; // "1": this version of the rules. Raise it when they change, and everyone is asked again.
const VERSION = "1";
const HIDDEN = "mana-hidden-people";

/** What other people will read or see. Every POST goes through request() in api.ts, which looks here, so a new form can't forget. */
const SHARED = [
  /^\/board$/, /^\/jobs$/, /^\/property$/, /^\/wishes$/, /^\/local-news$/, /^\/missing$/, /^\/notices\/report$/, /^\/issues$/,
  /^\/questions$/, /^\/questions\/\d+\/answers$/, /^\/nineties\/memories$/, /^\/contest\/entries$/, /^\/photo-contributions$/,
  /^\/events\/submit$/, /^\/instagram\/suggest$/, /^\/places\/add$/, /^\/places\/[^/]+\/enquiry$/, /^\/blood\/requests$/, /^\/neighbour-needs$/,
  /^\/home-services\/workers$/, /^\/home-services\/bookings\/[^/]+\/review$/, /^\/owner\/(me|photos|offers)$/, /^\/sports-organiser\/matches$/,
  /^\/society\/space\/posts$/, /^\/society\/space\/posts\/\d+\/enquiries$/, /^\/society\/space\/enquiries\/\d+$/,
];
export const seenByOthers = (path: string) => SHARED.some((x) => x.test(path));

let agreedNow = false; // for a phone that keeps nothing (private mode)
export function hasAgreed(): boolean {
  try { return agreedNow || localStorage.getItem(RULES) === VERSION; } catch { return agreedNow; }
}
export function agree() {
  agreedNow = true;
  try { localStorage.setItem(RULES, VERSION); } catch { /* private mode: lasts for this visit */ }
}

export interface Asked { yes: () => void; no: (why: string) => void }
let waiting: Promise<void> | null = null;

/** Resolves once the rules are agreed to. The first time it opens the rules (PostingRules.tsx); "Not now" rejects and nothing is sent. */
export function agreeFirst(): Promise<void> {
  if (hasAgreed()) return Promise.resolve();
  waiting ??= new Promise<void>((yes, no) => {
    window.dispatchEvent(new CustomEvent<Asked>("mana:posting-rules", { detail: { yes: () => { agree(); yes(); }, no: (why) => no(new Error(why)) } }));
  }).finally(() => { waiting = null; });
  return waiting;
}

// ---------- people hidden on this phone ----------

/** `tag` comes from the server (security.author_tag): it says which posts belong together, never who wrote them. */
export interface HiddenOne { tag: string; name: string }

export function hiddenPeople(): HiddenOne[] {
  try {
    const list = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]") as HiddenOne[];
    return Array.isArray(list) ? list.filter((x) => typeof x?.tag === "string") : [];
  } catch { return []; }
}
function keep(list: HiddenOne[], last?: HiddenOne) {
  try { localStorage.setItem(HIDDEN, JSON.stringify(list.slice(-200))); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent("mana:hidden-people", { detail: last }));
}
export function hidePerson(one: HiddenOne) { keep([...hiddenPeople().filter((x) => x.tag !== one.tag), one], one); }
export function showPerson(tag: string) { keep(hiddenPeople().filter((x) => x.tag !== tag)); }

/** The same answer without posts by people hidden on this phone, however deep the lists are. A post opened by itself stays. */
export function withoutHidden<T>(answer: T): T {
  const people = hiddenPeople();
  if (!people.length) return answer;
  const tags = new Set(people.map((x) => x.tag));
  const clean = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.filter((i) => !(i && typeof i === "object" && tags.has((i as { author?: string }).author ?? ""))).map(clean);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clean(v)]));
    return x;
  };
  return clean(answer) as T;
}
