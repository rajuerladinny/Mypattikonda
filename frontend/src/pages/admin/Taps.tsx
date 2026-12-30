import { useQuery } from "@tanstack/react-query";
import { request } from "../../api";
import type { LinkName } from "../../components/shareCount";
import { useOoru } from "../../ooru";
import { ta } from "./adminLang";
import { auth } from "./Admin";

/* How often our links to the family trips and the Sankranti page are tapped, beside how often their page was opened. */

interface Report { days: number; since: string | null; links: { link: LinkName; taps: number; views: number }[] }

const NAME: Record<LinkName, string> = {
  "visit-route": "Sight directions", "listing-route": "Listing directions", "listing-share": "Listing shares",
  "trip-route": "Trip directions", "trip-share": "Trip shares", "listing-call": "Call taps",
  "listing-save": "Place saves", "listing-correction": "Correction form opens", "rentals-empty": "Empty rental results",
  "market-open": "Market page opens",
  "market-missing": "Missing crop prices",
  "market-nearby": "Nearby market shown",
  "market-pdf": "Price PDF downloads started",
  "market-calc": "Load calculator uses",
  "market-alert": "Price alerts created",
  "home-sim": "Home page: WhatsApp SIM rule",
  "home-ugadi": "Home page: Ugadi", "holidays-ugadi": "Holidays page: Ugadi", "events-ugadi": "Events page: Ugadi",
  "home-shivaratri": "Home page: Shivaratri", "holidays-shivaratri": "Holidays page: Shivaratri", "events-shivaratri": "Events page: Shivaratri",
  "home-sankranti": "Home page: Sankranti", "home-trips": "Home page: family trips",
  "holidays-sankranti": "Holidays page: Sankranti", "holidays-trips": "Holidays page: family trips",
  "events-sankranti": "Events page: Sankranti", "buses-trips": "Buses page: family trips", "trains-trips": "Trains page: family trips",
  "temples-trips": "Temples page: own trip", "place-add-trip": "Places to visit: Add to my trip",
};

export function Taps({ days }: { days: number }) {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["admin-taps", town.slug, days], queryFn: () => request<Report>("/admin/taps", { ...auth, params: { days } }) });
  const d = q.data;
  if (!d) return null;
  const n = (x: number) => x.toLocaleString("en-IN");
  return (
    <section className="panel" data-testid="taps" aria-labelledby="taps-h" style={{ marginBottom: 16 }}>
      <h3 id="taps-h" style={{ marginTop: 0 }}>👆 {ta("Taps on our links")}</h3>
      {!d.since ? <p className="muted" style={{ margin: 0 }}>{ta("No taps counted yet.")}</p> : <>
        <p className="small muted">{ta("Counted from")} {d.since}. {ta("Taps, not people: one person can tap twice. Nothing about who tapped is kept.")}</p>
        <div className="table-scroll"><table className="admin-table" style={{ minWidth: 0 }}>
          <thead><tr><th>{ta("Link")}</th><th style={{ textAlign: "right" }}>{ta("Taps")}</th><th style={{ textAlign: "right" }}>{ta("Page opened")}</th><th>{ta("Per 100 views")}</th></tr></thead>
          <tbody>{d.links.map((x) => <tr key={x.link}><td>{ta(NAME[x.link])}</td><td style={{ textAlign: "right" }}><strong>{n(x.taps)}</strong></td>
            <td style={{ textAlign: "right" }}>{n(x.views)}</td>
            <td style={{ textAlign: "right" }}>{x.views ? (100 * x.taps / x.views).toFixed(1) : "—"}</td></tr>)}</tbody>
        </table></div>
      </>}
    </section>
  );
}
