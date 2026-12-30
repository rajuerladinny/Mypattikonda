import type { T3 } from "../../components/useT3";

/* What backend/app/train_page.py sends, and the sums with days and times the page does by itself (so the countdown is right
   without asking the server again). Times are the railway's, in India. */
export interface Goes { to: string; place: string; at: string | null; day: number | null }
export interface Train {
  id: number; number: string; name: string; name_te: string | null; origin: string; destination: string;
  arrives: string | null; departs: string | null; days: number[]; platform: string | null; note: string | null; goes: Goes[];
}
export interface Station {
  code: string; slug: string | null; name_en: string; name_te: string; lat: number | null; lon: number | null; own: boolean;
  km: number | null; walk_km: number | null; from_road: number | null; town_en: string | null; town_te: string | null; today: number; next: string | null;
}
export interface Place { key: string; name_en: string; name_te: string; trains: number }
export interface TrainPage { own_station: boolean; station: Station | null; stations: Station[]; trains: Train[]; places: Place[]; checked: string | null }

export const DAYS: T3[] = [["Mon", "సోమ", "ಸೋಮ"], ["Tue", "మంగళ", "ಮಂಗಳ"], ["Wed", "బుధ", "ಬುಧ"], ["Thu", "గురు", "ಗುರು"], ["Fri", "శుక్ర", "ಶುಕ್ರ"], ["Sat", "శని", "ಶನಿ"], ["Sun", "ఆది", "ಭಾನು"]];

const IST = 330;
const DAY = 1440;
/** Minutes since midnight in India, and the weekday there (Monday = 0). */
export function indiaNow(ms: number) {
  const m = Math.floor(ms / 60_000) + IST;
  return { minute: m % DAY, day: (Math.floor(m / DAY) + 3) % 7 }; // 1 January 1970 was a Thursday
}
export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const runs = (t: Train, day: number) => !t.days.length || t.days.includes(day % 7);
/** How long the train takes from here to a place, in minutes. */
export const takes = (t: Train, g: Goes | undefined) => (g?.at && t.departs ? minutes(g.at) + (g.day ?? 0) * DAY - minutes(t.departs) : null);

export interface Coming { train: Train; wait: number; tomorrow: boolean }
/** The trains that leave from now until the end of tomorrow, soonest first. */
export function coming(trains: Train[], now: { minute: number; day: number }): Coming[] {
  return [0, 1].flatMap((d) => trains.filter((t) => t.departs && runs(t, now.day + d))
    .map((train) => ({ train, wait: minutes(train.departs!) + d * DAY - now.minute, tomorrow: d === 1 })))
    .filter((x) => x.wait >= 0).sort((a, b) => a.wait - b.wait);
}
