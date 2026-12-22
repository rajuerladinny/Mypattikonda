import { useLang } from "../i18n";

export type StockItem = {
  id: number; name: string; qty: number; unit: "g" | "kg" | "ml" | "l" | "pc"; paise: number; was_paise: number | null; offer_until: string | null;
  per: "kg" | "l" | "pc"; per_paise: number; state: "in" | "low" | "out" | "ask"; confirmed_at: string;
};
export type Words = (en: string, te: string, kn: string) => string;

export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const packText = (i: { qty: number; unit: string }) => `${i.qty} ${i.unit}`;
export const perText = (i: StockItem, w: Words) => `${rupees(i.per_paise)} / ${i.per === "pc" ? w("piece", "ముక్క", "ತುಂಡು") : i.per === "l" ? w("litre", "లీటరు", "ಲೀಟರ್") : w("kg", "కిలో", "ಕೆಜಿ")}`;
export function waLink(number: string, text: string) {
  const digits = number.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? "91" + digits : digits}?text=${encodeURIComponent(text)}`;
}

/** Words in the reader's language, and times in India. */
export function useWords() {
  const { lang, locale } = useLang();
  const w: Words = (en, te, kn) => (lang === "te" ? te : lang === "kn" ? kn : en);
  return { w,
    when: (iso: string) => new Date(iso).toLocaleString(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
    day: (d: string) => new Date(d + "T12:00:00+05:30").toLocaleDateString(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) };
}
