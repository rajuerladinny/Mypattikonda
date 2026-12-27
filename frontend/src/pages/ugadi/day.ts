/* Ugadi 2027, the first day of the year Plavanga. The server has the same date in app/ugadi.py (a test compares them). */
export const UGADI = "2027-04-07";
/** Linked from the home, holidays and events pages from mid-March until the day itself. */
export const ugadiSeason = (today: string) => today >= "2027-03-15" && today <= UGADI;
