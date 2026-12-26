/* The festival's dates, given by the site's owner. The server has the same ones in app/sankranti.py (a test compares them). */
export const BHOGI = "2027-01-14";
export const SANKRANTI = "2027-01-15";
export const KANUMA = "2027-01-16";
export const CONTEST_OPENS = "2027-01-11";
export const LAST_DAY = "2027-01-17";

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
