/* Positions of the Kodigehalli reference list (data/places/kodigehalli.json + saved positions): how many places
 * per category have an exact position, only an estimate, or none, and a walking list of the nearest ones still
 * missing. An editor at the place taps "I'm here", or picks a photo of the shop board: the photo's own GPS is read
 * on this phone and only the position is sent. Nothing is taken from Google Maps. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { contestDevice } from "../../components/contest";
import { ANCHOR, metresBetween, refreshPositions } from "../../components/myApartment";
import { readPhotoGps, type PhotoGps } from "../../components/photoGps";
import { auth, ErrorLine } from "./Admin";
import { ta, taPick } from "./adminLang";

type Counts = { exact: number; estimate: number; none: number };
interface Walk { id: string; name: string; category: string; band: number; pos: string | null }
interface Coverage { area: string; total: Counts; categories: Record<string, Counts>; walk: Walk[] }

const label = (slug: string) => slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const dist = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
const PHOTO_ACCURACY = 25; // metres, when the photo doesn't record its own GPS error

export function PositionsAdmin() {
  const q = useQuery({ queryKey: ["admin-area-coverage"], queryFn: () => request<Coverage>("/admin/area-places/coverage", { ...auth, params: { area: "kodigehalli" } }) });
  const [category, setCategory] = useState("");
  const [shown, setShown] = useState(25);
  if (q.isLoading) return <p className="muted">{ta("Loading…")}</p>;
  if (!q.data) return <ErrorLine error={q.error as Error | null} />;
  const { total, categories, walk } = q.data;
  const all = total.exact + total.estimate + total.none;
  const list = walk.filter((w) => !category || w.category === category);
  return <div className="positions-admin">
    <h3>{taPick("Place positions", "ప్రదేశాల స్థానాలు", "ಸ್ಥಳಗಳ ಸ್ಥಾನಗಳು")}</h3>
    <p className="small muted">{ta("Exact means within 50 m, good enough to measure walking distance from an apartment. Estimates are worked out from the address (about 200 m off). Distances from estimated places show \"≈\" to residents.")}</p>
    <div className="positions-total" data-testid="positions-total">
      <span><strong>{total.exact}</strong> {ta("exact")}</span>
      <span><strong>{total.estimate}</strong> {ta("estimated")}</span>
      <span><strong>{total.none}</strong> {ta("no position")}</span>
      <span className="muted">{Math.round((100 * total.exact) / Math.max(all, 1))}% {ta("of")} {all}</span>
    </div>
    <div className="table-wrap"><table className="positions-table">
      <thead><tr><th>{ta("Category")}</th><th>{ta("Exact")}</th><th>{ta("Estimated")}</th><th>{ta("None")}</th></tr></thead>
      <tbody>{Object.entries(categories).sort((a, b) => b[1].none + b[1].estimate - (a[1].none + a[1].estimate)).map(([slug, c]) =>
        <tr key={slug}><th scope="row"><button type="button" className="link-btn" aria-pressed={category === slug}
          onClick={() => { setCategory(category === slug ? "" : slug); setShown(25); }}>{label(slug)}</button></th>
          <td>{c.exact}</td><td>{c.estimate}</td><td>{c.none}</td></tr>)}</tbody>
    </table></div>
    <h3>{taPick("Walking list", "నడక జాబితా", "ನಡಿಗೆ ಪಟ್ಟಿ")}{category && <> · {label(category)}</>}</h3>
    <p className="small muted">{ta("Nearest to Sowmya Sankalp first. At the place, tap I'm here, or pick a photo of its name board taken there.")}</p>
    <ol className="positions-walk" data-testid="positions-walk">
      {list.slice(0, shown).map((w) => <WalkRow key={w.id} w={w} onSaved={() => void q.refetch()} />)}
    </ol>
    {list.length > shown && <button type="button" className="btn btn-small btn-quiet" onClick={() => setShown(shown + 50)}>
      {ta("Show more")} ({list.length - shown})</button>}
  </div>;
}

type State = { busy: true } | { photo: PhotoGps; far: number } | { done: string } | { error: string } | { link: string; until: string } | null;

// The WhatsApp message for a shop owner, in Kannada and English. The link works once, for 14 days.
const ownerMessage = (name: string, url: string) =>
  `ನಮಸ್ಕಾರ! ನಮ್ಮ ಊರು ನಕ್ಷೆಯಲ್ಲಿ ${name} ಸರಿಯಾದ ಸ್ಥಳದಲ್ಲಿ ಕಾಣಲು, ಅಂಗಡಿಯ ಬಳಿ ನಿಂತು ಈ ಲಿಂಕ್ ತೆರೆಯಿರಿ ಮತ್ತು ಒಂದು ಬಟನ್ ಒತ್ತಿ:\n` +
  `Hello! To put ${name} at the right spot on the Mana Ooru map, open this link at your shop and tap the button:\n${url}`;

function WalkRow({ w, onSaved }: { w: Walk; onSaved: () => void }) {
  const [state, setState] = useState<State>(null);
  const send = async (lat: number, lon: number, accuracy: number, via: "gps" | "photo") => {
    setState({ busy: true });
    try {
      await request(`/local-positions/${encodeURIComponent(w.id)}`, { ...auth, body: { device: contestDevice(), lat, lon, accuracy, via } });
      await refreshPositions();
      setState({ done: ta("Saved.") });
      onSaved();
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : ta("Couldn't save. Try again.") });
    }
  };
  const here = () => {
    if (!("geolocation" in navigator)) { setState({ error: ta("This phone can't share its location.") }); return; }
    setState({ busy: true });
    navigator.geolocation.getCurrentPosition((p) => void send(p.coords.latitude, p.coords.longitude, p.coords.accuracy, "gps"),
      () => setState({ error: ta("Allow location for this site, then tap again.") }), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
  const ownerLink = async () => {
    setState({ busy: true });
    try {
      const r = await request<{ url: string; expires_on: string }>("/admin/pin-links", { ...auth, body: { ref_id: w.id } });
      setState({ link: r.url, until: r.expires_on });
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : ta("Couldn't make a link. Try again.") });
    }
  };
  const photo = async (file: File | undefined) => {
    if (!file) return;
    const gps = readPhotoGps(await file.arrayBuffer());
    if (!gps) { setState({ error: ta("This photo has no location. Use the camera's original photo (JPEG, location on), or tap I'm here at the place.") }); return; }
    setState({ photo: gps, far: metresBetween(ANCHOR, gps) });
  };
  return <li data-testid="walk-row">
    <div><strong>{w.name}</strong> <span className="small muted">· {label(w.category)} · {ta("within")} {dist(w.band)}
      {w.pos === "estimate" && <> · {ta("estimate")}</>}</span></div>
    <div className="positions-tools">
      <button type="button" className="btn btn-small" onClick={here}>{ta("I'm here")}</button>
      <button type="button" className="btn btn-small btn-quiet" onClick={() => void ownerLink()}>{ta("Owner link")}</button>
      <label className="btn btn-small btn-quiet">{ta("From photo")}
        <input type="file" accept="image/jpeg" hidden data-testid="walk-photo" onChange={(e) => void photo(e.target.files?.[0])} /></label>
    </div>
    {state && "busy" in state && <p className="small muted" role="status">{ta("Saving…")}</p>}
    {state && "done" in state && <p className="small" role="status">{state.done}</p>}
    {state && "error" in state && <p className="small error-box" role="alert">{state.error}</p>}
    {state && "link" in state && <div className="positions-confirm" data-testid="owner-link">
      <p className="small">{ta("One-time link for the owner, valid until")} {state.until}. {ta("It is shown only now; making a new one cancels this one.")}</p>
      <a className="btn btn-small" target="_blank" rel="noreferrer" href={"https://wa.me/?text=" + encodeURIComponent(ownerMessage(w.name, state.link))}>{ta("Send on WhatsApp")}</a>
      <button type="button" className="btn btn-small btn-quiet" onClick={() => void navigator.clipboard?.writeText(state.link)}>{ta("Copy link")}</button>
    </div>}
    {state && "photo" in state && <div className="positions-confirm" role="group" aria-label={ta("Photo position")}>
      <p className="small">{ta("Photo taken")} {state.photo.taken ?? ta("(no date)")} · {dist(state.far)} {ta("from Sowmya Sankalp")}
        {" · "}{state.photo.accuracy != null ? `± ${Math.round(state.photo.accuracy)} m` : ta("accuracy not recorded")}
        {" · "}<a href={`https://www.openstreetmap.org/?mlat=${state.photo.lat.toFixed(5)}&mlon=${state.photo.lon.toFixed(5)}#map=19/${state.photo.lat.toFixed(5)}/${state.photo.lon.toFixed(5)}`} target="_blank" rel="noreferrer">{ta("Check on map")}</a></p>
      {state.far > w.band + 500 && <p className="small error-box">{ta("The list says this place is within")} {dist(w.band)}. {ta("Make sure the photo was taken at this place.")}</p>}
      <button type="button" className="btn btn-small" onClick={() => void send(state.photo.lat, state.photo.lon, state.photo.accuracy ?? PHOTO_ACCURACY, "photo")}>{ta("Save this position")}</button>
      <button type="button" className="btn btn-small btn-quiet" onClick={() => setState(null)}>{ta("Cancel")}</button>
    </div>}
  </li>;
}
