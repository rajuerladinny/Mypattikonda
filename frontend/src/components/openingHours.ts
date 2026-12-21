/* OpenStreetMap opening_hours → "Open · till 10 pm" / "Closed · opens 9 am", in Indian time.

   Reads the common forms: "24/7", "09:00-22:00", "Mo-Sa 09:30-19:30; Su off", "Mo-Su 12:00-15:30,19:00-23:00",
   times past midnight ("18:00-01:00", "12:00-24:00"). Later rules replace earlier ones for their days, as in OSM.
   Public holidays (PH) are skipped, since we don't know them. Anything else (week-of-month like Sa[2,4], months,
   "sunrise", broken entries) returns null, so the card shows no badge rather than a wrong one. */

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const WEEK = 7 * 1440;
type Span = [number, number]; // minutes from Monday 00:00, end may pass the week's end

function dayList(sel: string): number[] | null {
  const out = new Set<number>();
  for (const part of sel.split(",")) {
    const p = part.trim();
    if (p === "PH") continue;
    const m = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(p);
    if (!m) return null;
    const a = DAYS.indexOf(m[1]), b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return [...out];
}

function times(s: string): Span[] | null {
  const out: Span[] = [];
  for (const part of s.split(",")) {
    const m = /^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*$/.exec(part);
    if (!m) return null;
    const a = +m[1] * 60 + +m[2], b0 = +m[3] * 60 + +m[4];
    if (+m[1] > 24 || +m[3] > 24 || +m[2] > 59 || +m[4] > 59 || a >= 1440) return null;
    const b = b0 <= a ? b0 + 1440 : b0; // past midnight
    out.push([a, b]);
  }
  return out;
}

/** The week's open spans, or null when the text isn't one we can read for certain. */
export function parseHours(text: string): Span[] | null {
  const t = text.trim().replace(/\bSun\b/g, "Su");
  // Accept an explicit daily 12-hour range. Never infer a missing AM/PM.
  const daily = /^Monday\s*[-–]\s*Sunday:\s*(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)\s*[-–]\s*(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)$/i.exec(t);
  if (daily) {
    const time = (i: number) => {
      const h = Number(daily[i]) % 12 + (daily[i + 2].toUpperCase() === "PM" ? 12 : 0);
      return String(h).padStart(2, "0") + ":" + daily[i + 1];
    };
    return time(1) === time(4) ? null : parseHours(time(1) + "-" + time(4));
  }
  if (t === "24/7") return [[0, WEEK]];
  const perDay: (Span[] | undefined)[] = Array(7).fill(undefined);
  let any = false;
  for (const raw of t.split(";")) {
    const rule = raw.trim();
    if (!rule) continue;
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)(?:\s*,\s*(?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?))*)?\s*(.*)$/.exec(rule);
    if (!m) return null;
    const days = m[1] ? dayList(m[1].replace(/\s/g, "")) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return null;
    if (m[1] && !days.length) continue; // PH only
    const rest = m[2].trim();
    const spans = rest === "off" || rest === "closed" ? [] : times(rest);
    if (!spans) return null;
    for (const d of days) perDay[d] = spans;
    any = true;
  }
  if (!any) return null;
  const week: Span[] = [];
  perDay.forEach((spans, d) => { for (const [a, b] of spans ?? []) week.push([d * 1440 + a, d * 1440 + b]); });
  return week;
}

/** Minutes since Monday 00:00 in India (UTC+5:30), whatever the phone's own time zone. */
export function indiaWeekMinute(now: Date = new Date()): number {
  const ist = new Date(now.getTime() + 330 * 60000);
  return ((ist.getUTCDay() + 6) % 7) * 1440 + ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export type OpenState = { open: boolean; always?: boolean; at?: number; days?: number };

/** Open now and until when, or closed and when it next opens (at: minute of the day; days: how many days ahead). */
export function openState(spans: Span[], now: number): OpenState | null {
  if (!spans.length) return null;
  if (spans.some(([a, b]) => a <= 0 && b >= WEEK)) return { open: true, always: true };
  // Unroll over two weeks so spans past Sunday midnight and lookups across the week's end both work.
  const all = [...spans, ...spans.map(([a, b]): Span => [a + WEEK, b + WEEK]), ...spans.map(([a, b]): Span => [a - WEEK, b - WEEK])]
    .sort((x, y) => x[0] - y[0]);
  const merged: Span[] = [];
  for (const s of all) {
    const last = merged[merged.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s] as Span);
  }
  const cur = merged.find(([a, b]) => a <= now && now < b);
  if (cur) {
    if (cur[1] - now >= WEEK) return { open: true, always: true };
    return { open: true, at: cur[1] % 1440, days: Math.floor(cur[1] / 1440) - Math.floor(now / 1440) };
  }
  const next = merged.find(([a]) => a > now);
  if (!next) return null;
  return { open: false, at: next[0] % 1440, days: Math.floor(next[0] / 1440) - Math.floor(now / 1440) };
}

const clock = (m: number) => {
  const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 || 12;
  return `${h12}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`;
};
const clockKn = (m: number) => {
  const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 || 12;
  const part = h < 4 ? "ರಾತ್ರಿ" : h < 12 ? "ಬೆಳಿಗ್ಗೆ" : h < 16 ? "ಮಧ್ಯಾಹ್ನ" : h < 19 ? "ಸಂಜೆ" : "ರಾತ್ರಿ";
  return `${part} ${h12}${mm ? ":" + String(mm).padStart(2, "0") : ""}`;
};
const DAY_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_KN = ["ಸೋಮ", "ಮಂಗಳ", "ಬುಧ", "ಗುರು", "ಶುಕ್ರ", "ಶನಿ", "ಭಾನು"];

/** The badge text for a card, or null when the hours can't be read. */
export function openLabel(text: string | undefined, kn: boolean, now = indiaWeekMinute()): { open: boolean; text: string } | null {
  if (!text) return null;
  const spans = parseHours(text);
  const st = spans && openState(spans, now);
  if (!st) return null;
  if (st.always) return { open: true, text: kn ? "24 ಗಂಟೆ ತೆರೆದಿದೆ" : "Open 24 hours" };
  if (st.open && st.at === 0 && st.days === 1) return { open: true, text: kn ? "ತೆರೆದಿದೆ · ಮಧ್ಯರಾತ್ರಿವರೆಗೆ" : "Open · till midnight" };
  const when = (st.days ?? 0) <= 0 ? "" : st.days === 1 ? (kn ? "ನಾಳೆ " : "tomorrow ")
    : (kn ? DAY_KN : DAY_EN)[(Math.floor(now / 1440) + st.days!) % 7] + " ";
  const t = kn ? clockKn(st.at!) : clock(st.at!);
  if (st.open) return { open: true, text: kn ? `ತೆರೆದಿದೆ · ${when}${t}ರವರೆಗೆ` : `Open · till ${when}${t}` };
  return { open: false, text: kn ? `ಮುಚ್ಚಿದೆ · ${when}${t}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ` : `Closed · opens ${when}${t}` };
}
