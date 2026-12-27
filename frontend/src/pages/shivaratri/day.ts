/* The date, confirmed by the site's owner. The server has the same one in app/shivaratri.py (a test compares them). */
export const SHIVARATRI = "2027-03-06";
/** Linked from the home, holidays and events pages from 1 February until the morning after the night-long vigil. */
export const shivaratriSeason = (today: string) => today >= "2027-02-01" && today <= "2027-03-07";
