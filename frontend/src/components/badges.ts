/* Badges kept on this phone only: worked out from what the games already store in the browser
   (Padham days and streaks, quiz scores), the sections this phone has opened, and, for the photo
   contest, a question to the server with the phone's own random id. Nothing new is sent anywhere. */

const SEEN = "mana-ooru-seen";

/** Remember which sections this phone has opened (first part of the address only). */
export function markSeen(pathname: string) {
  const head = pathname.split("/")[1] ?? "";
  if (!head || head === "admin") return;
  try {
    const all = new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? "[]"));
    if (!all.has(head)) { all.add(head); localStorage.setItem(SEEN, JSON.stringify([...all])); }
  } catch { /* private mode */ }
}

const read = <T,>(key: string, empty: T): T => {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? empty; } catch { return empty; }
};

type PadhamDay = { seconds: number; hints: number };
export interface Progress {
  solved: number; streak: number; best: number; noHints: number; fastest: number | null;
  quizzes: number; quizPerfect: number; quizBest: number; quizAverage: number | null;
  seen: number; voted: number; shown: number; wins: number;
}

export type Contest = { voted_weeks: number; shown: number; wins: unknown[] } | null;

export function progress(slug: string, contest: Contest): Progress {
  // Both word games count: the local-language one and the English one (key ending ":en").
  const both = [slug, `${slug}:en`].map((s) => read<{ days: Record<string, PadhamDay>; streak: number; best: number }>(`mana-ooru-padham:${s}`, { days: {}, streak: 0, best: 0 }));
  const p = { streak: Math.max(...both.map((x) => x.streak ?? 0)), best: Math.max(...both.map((x) => x.best ?? 0)) };
  const days = both.flatMap((x) => Object.values(x.days ?? {}));
  const quiz = Object.values(read<Record<string, number>>(`mana-ooru-quiz-history:${slug}`, {}));
  return {
    solved: days.length, streak: p.streak ?? 0, best: p.best ?? 0,
    noHints: days.filter((d) => d.hints === 0).length,
    fastest: days.length ? Math.min(...days.map((d) => d.seconds)) : null,
    quizzes: quiz.length, quizPerfect: quiz.filter((s) => s === 5).length, quizBest: quiz.length ? Math.max(...quiz) : 0,
    quizAverage: quiz.length ? Math.round((quiz.reduce((a, b) => a + b, 0) / quiz.length) * 10) / 10 : null,
    seen: read<string[]>(SEEN, []).length,
    voted: contest?.voted_weeks ?? 0, shown: contest?.shown ?? 0, wins: contest?.wins.length ?? 0,
  };
}

export type Group = "padham" | "quiz" | "contest" | "explore";
export interface Badge { id: string; group: Group; emoji: string; en: string; te: string; kn: string;
  how: [string, string, string]; points: number; have: (p: Progress) => number; need: number }

export const BADGES: Badge[] = [
  { id: "first-word", group: "padham", emoji: "🧩", en: "First word", te: "మొదటి పదం", kn: "ಮೊದಲ ಪದ", how: ["Solve one Padham", "ఒక పదం పూర్తి చేయండి", "ಒಂದು ಪದ ಬಿಡಿಸಿ"], points: 10, have: (p) => p.solved, need: 1 },
  { id: "streak-3", group: "padham", emoji: "🔥", en: "On fire", te: "మంట పుట్టించారు", kn: "ಬೆಂಕಿ", how: ["3 days in a row", "వరుసగా 3 రోజులు", "ಸತತ 3 ದಿನ"], points: 15, have: (p) => p.best, need: 3 },
  { id: "streak-7", group: "padham", emoji: "📆", en: "Week warrior", te: "వారం వీరులు", kn: "ವಾರದ ವೀರ", how: ["7 days in a row", "వరుసగా 7 రోజులు", "ಸತತ 7 ದಿನ"], points: 25, have: (p) => p.best, need: 7 },
  { id: "streak-30", group: "padham", emoji: "👑", en: "Monthly legend", te: "నెల రారాజు", kn: "ತಿಂಗಳ ದಂತಕಥೆ", how: ["30 days in a row", "వరుసగా 30 రోజులు", "ಸತತ 30 ದಿನ"], points: 60, have: (p) => p.best, need: 30 },
  { id: "sharp", group: "padham", emoji: "🌟", en: "Sharp eyes", te: "చురుకైన కళ్లు", kn: "ಚುರುಕು ಕಣ್ಣು", how: ["5 words with no hints", "సూచన లేకుండా 5 పదాలు", "ಸುಳಿವಿಲ್ಲದೆ 5 ಪದ"], points: 20, have: (p) => p.noHints, need: 5 },
  { id: "lightning", group: "padham", emoji: "⚡", en: "Lightning", te: "మెరుపు", kn: "ಮಿಂಚು", how: ["Solve a word in under 30 seconds", "30 సెకన్లలోపు పదం", "30 ಸೆಕೆಂಡಿನೊಳಗೆ ಪದ"], points: 15, have: (p) => (p.fastest != null && p.fastest < 30 ? 1 : 0), need: 1 },
  { id: "quiz-1", group: "quiz", emoji: "🧠", en: "Quiz starter", te: "క్విజ్ మొదలు", kn: "ಕ್ವಿಜ್ ಆರಂಭ", how: ["Play a town quiz", "ఒక ఊరి క్విజ్ ఆడండి", "ಒಂದು ಊರಿನ ಕ್ವಿಜ್ ಆಡಿ"], points: 10, have: (p) => p.quizzes, need: 1 },
  { id: "quiz-100", group: "quiz", emoji: "💯", en: "Know-it-all", te: "అన్నీ తెలిసినవారు", kn: "ಎಲ್ಲಾ ಗೊತ್ತು", how: ["Score 5 out of 5", "5కి 5 సాధించండి", "5ಕ್ಕೆ 5 ಪಡೆಯಿರಿ"], points: 30, have: (p) => p.quizPerfect, need: 1 },
  { id: "quiz-4", group: "quiz", emoji: "📅", en: "Quiz regular", te: "క్విజ్ రెగ్యులర్", kn: "ಕ್ವಿಜ್ ರೆಗ್ಯುಲರ್", how: ["Play 4 weekly quizzes", "4 వారాల క్విజ్‌లు", "4 ವಾರದ ಕ್ವಿಜ್"], points: 25, have: (p) => p.quizzes, need: 4 },
  { id: "voter", group: "contest", emoji: "🗳️", en: "Voter", te: "ఓటరు", kn: "ಮತದಾರ", how: ["Vote in the photo contest", "ఫోటో పోటీలో ఓటు", "ಫೋಟೋ ಸ್ಪರ್ಧೆಯಲ್ಲಿ ಮತ"], points: 10, have: (p) => p.voted, need: 1 },
  { id: "photographer", group: "contest", emoji: "📸", en: "Photographer", te: "ఫోటోగ్రాఫర్", kn: "ಛಾಯಾಗ್ರಾಹಕ", how: ["Get a photo into the contest", "పోటీలో మీ ఫోటో", "ಸ್ಪರ್ಧೆಯಲ್ಲಿ ನಿಮ್ಮ ಫೋಟೋ"], points: 20, have: (p) => p.shown, need: 1 },
  { id: "champion", group: "contest", emoji: "🏆", en: "Champion", te: "విజేత", kn: "ವಿಜೇತ", how: ["Win a weekly photo contest", "వారపు ఫోటో పోటీ గెలవండి", "ವಾರದ ಫೋಟೋ ಸ್ಪರ್ಧೆ ಗೆಲ್ಲಿ"], points: 60, have: (p) => p.wins, need: 1 },
  { id: "explorer", group: "explore", emoji: "🧭", en: "Explorer", te: "అన్వేషకులు", kn: "ಅನ್ವೇಷಕ", how: ["Open 10 different sections", "10 విభాగాలు తెరవండి", "10 ವಿಭಾಗ ತೆರೆಯಿರಿ"], points: 15, have: (p) => p.seen, need: 10 },
  { id: "guide", group: "explore", emoji: "🗺️", en: "Town guide", te: "ఊరి గైడ్", kn: "ಊರಿನ ಗೈಡ್", how: ["Open 25 different sections", "25 విభాగాలు తెరవండి", "25 ವಿಭಾಗ ತೆರೆಯಿರಿ"], points: 30, have: (p) => p.seen, need: 25 },
];

export const LEVELS = [
  { at: 0, emoji: "🌱", en: "New in town", te: "ఊరికి కొత్త", kn: "ಊರಿಗೆ ಹೊಸಬರು" },
  { at: 40, emoji: "🙂", en: "Regular", te: "రోజూ వచ్చేవారు", kn: "ದಿನವೂ ಬರುವವರು" },
  { at: 100, emoji: "🦸", en: "Local hero", te: "ఊరి హీరో", kn: "ಊರಿನ ಹೀರೋ" },
  { at: 200, emoji: "👑", en: "Town legend", te: "ఊరి లెజెండ్", kn: "ಊರಿನ ದಂತಕಥೆ" },
];

export function clearMine(slug: string) {
  for (const k of [SEEN, `mana-ooru-padham:${slug}`, `mana-ooru-padham:${slug}:en`, `mana-ooru-quiz:${slug}`, `mana-ooru-quiz-history:${slug}`]) {
    try { localStorage.removeItem(k); } catch { /* private mode */ }
  }
}
