/* The sums behind the temple trip planner. Nothing here pretends to be a measured road time. */

export type Opening = { days: number[]; opens: string; closes: string };
export type Plan = { temple: string; date: string; days: number; by: "car" | "bus"; at: string };
export const TEMPLES = ["tirumala", "srisailam", "mantralayam", "yaganti", "mahanandi", "ahobilam", "lepakshi", "kanipakam", "srikalahasti", "arunachalam"] as const;
const ROAD = 1.3; // roads run longer than the straight line
const FAST = 60, SLOW = 40; // km an hour, stops not counted
const DAY = 86_400_000;

export const indiaToday = (now = Date.now()) => new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z")) && addDays(d, 0) === d;
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Monday is 0, as in the opening rules. */
const weekday = (d: string) => (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7;

/** Road km (checked, or worked out from the straight line) and a range of driving minutes, to the nearest quarter hour. */
export function drive(km: number, checked: number | null) {
  const road = checked ?? Math.max(5, Math.round((km * ROAD) / 5) * 5);
  const quarter = (h: number) => Math.max(15, Math.round(h * 4) * 15);
  return { road, checked: checked != null, least: quarter(road / FAST), most: quarter(road / SLOW) };
}

/** Is the temple open for the whole range of likely arrival times? "past" means it could be after the last closing. */
export function arrival(rules: Opening[], date: string, from: number, to: number): "open" | "early" | "gap" | "past" | "unknown" {
  if (!rules.length) return "unknown";
  if (from >= 1440) return "past";
  const today = rules.filter((r) => r.days.includes(weekday(date))).map((r) => [minutes(r.opens), minutes(r.closes)]).sort((a, b) => a[0] - b[0]);
  if (!today.length) return "past";
  if (to >= today[today.length - 1][1]) return "past";
  if (today.some(([o, c]) => from >= o && to < c)) return "open";
  return to < today[0][0] || (from < today[0][0] && to < today[0][1]) ? "early" : "gap";
}

/** A festival's days that fall in the trip, ignoring one that is already over in India. */
export const during = <T extends { first: string; last: string }>(windows: T[], date: string, days: number, today: string) =>
  windows.filter((x) => x.last >= today && x.first <= addDays(date, days - 1) && x.last >= date);

export function readPlan(q: URLSearchParams, today: string): Plan {
  const temple = q.get("t") ?? "", date = q.get("d") ?? "", days = Number(q.get("n")), at = q.get("at") ?? "";
  return { temple: (TEMPLES as readonly string[]).includes(temple) ? temple : "mantralayam", date: realDate(date) ? date : addDays(today, 1),
    days: [1, 2, 3].includes(days) ? days : 1, by: q.get("by") === "bus" ? "bus" : "car", at: /^([01]\d|2[0-3]):[0-5]\d$/.test(at) ? at : "05:00" };
}
export const planQuery = (p: Plan) => new URLSearchParams({ t: p.temple, d: p.date, n: String(p.days), by: p.by, at: p.at }).toString();
