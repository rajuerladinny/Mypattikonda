import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { request } from "../../api";
import { useOoru, withOoru } from "../../ooru";
import { auth, ErrorLine } from "./Admin";
import { ta, taPick } from "./adminLang";

/* Bringing shop owners in: a WhatsApp message and a printed card for each place of the town's map list, both opening
   that place's "Is this your shop?" page. Only the editor sends anything, to people the editor knows. */

interface Spot { id: string; name: string; area: string | null; en: string; te: string; lat: number; lon: number; url: string }
interface Invites {
  total: number; areas: { name: string; count: number }[]; kinds: { slug: string; en: string; te: string; count: number }[]; items: Spot[];
}
const PER_SHEET = 8, MOST = 80; // cards in one print: ten sheets

/** The link says how the owner came, so a later count can tell messages from cards. */
const from = (s: Spot, how: "whatsapp" | "card") => `${s.url}?from=${how}`;

export function inviteText(s: Spot, town: { name_en: string; name_te: string }): string {
  const at = s.area ? ` (${s.area})` : "";
  return `నమస్కారం! ${s.name}${at} ఇప్పుడు "మన ఊరు" ${town.name_te} సైట్‌లో ఉంది. ఇది మీదైతే మీ ఫోన్ నంబర్, తెరిచే సమయాలు, ఫోటోలు ఉచితంగా చేర్చవచ్చు.\n\n`
    + `Hello! ${s.name}${at} is listed on Mana Ooru, the ${town.name_en} town guide. If it is yours, you can add your phone number, timings and photos, free.\n\n`
    + from(s, "whatsapp");
}

function Card({ spot, town }: { spot: Spot; town: { name_en: string; name_te: string } }) {
  const path = "/your-shop/" + spot.id + "?from=card";
  return <div className="invite-card">
    <header><span lang="te">మన ఊరు · {town.name_te}</span><span lang="te">ఉచితం · Free</span></header>
    <strong>{spot.name}</strong>
    <div className="invite-body">
      <div lang="te">ఇది మీదేనా? మా సైట్‌లో ఉంది. మీ వివరాలు చేర్చండి:
        <ol><li>ఈ QR కోడ్ స్కాన్ చేయండి</li><li>మీ పేరు, మొబైల్ నంబర్ పంపండి</li><li>మేము ఫోన్ చేశాక ఫోన్ నంబర్, సమయాలు, ఫోటోలు చేర్చండి</li></ol></div>
      <img src={withOoru(`/api/qr.svg?path=${encodeURIComponent(path)}`)} alt={"QR: " + spot.name} />
    </div>
    <footer>Is this yours? Scan to add your phone, timings and photos. {new URL(spot.url).host}</footer>
  </div>;
}

export function InviteOwners() {
  const { town } = useOoru();
  const [area, setArea] = useState("");
  const [kind, setKind] = useState("");
  const [picked, setPicked] = useState<Spot[]>([]); // kept while the filters change: one print for several streets
  const [failed, setFailed] = useState(false);
  const sheets = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["admin-invites", area, kind], placeholderData: (old: Invites | undefined) => old,
    queryFn: () => request<Invites>("/admin/owner-invites", { ...auth, params: { area: area || undefined, category: kind || undefined } }) });
  const d = q.data, old = q.isPlaceholderData; // the last list stays on screen, but cannot be picked from, while the new one loads
  const has = (s: Spot) => picked.some((p) => p.id === s.id);
  const toggle = (s: Spot) => setPicked((now) => (now.some((p) => p.id === s.id) ? now.filter((p) => p.id !== s.id) : [...now, s]));

  useEffect(() => { // only the cards are printed, not the editor's screen
    document.body.classList.toggle("printing-invites", picked.length > 0);
    return () => document.body.classList.remove("printing-invites");
  }, [picked.length]);

  const print = async () => { // a card without its code is useless: wait for every one
    setFailed(false);
    try { await Promise.all([...sheets.current!.querySelectorAll("img")].map((i) => i.decode())); } catch { setFailed(true); return; }
    window.print();
  };
  const pages = Array.from({ length: Math.ceil(picked.length / PER_SHEET) }, (_, i) => picked.slice(i * PER_SHEET, (i + 1) * PER_SHEET));

  return <div data-testid="invite-owners">
    <h2>{ta("Invite owners")}</h2>
    <p style={{ maxWidth: 760 }}>{ta("Choose a street or area and a kind of shop. Send the owner a WhatsApp message, or print cards to hand over. Each opens that shop's own page, where the owner asks to add the phone number, timings and photos.")}</p>
    <p className="notice">{ta("The site sends nothing by itself: WhatsApp opens with the message, and you choose who gets it. Call each owner who asks before you approve.")}</p>
    <ErrorLine error={q.error} />
    <div className="btn-row" style={{ alignItems: "flex-end" }}>
      <div className="field"><label htmlFor="inv-area">{ta("Street or area")}</label>
        <select id="inv-area" value={area} onChange={(e) => { setArea(e.target.value); setKind(""); }}>
          <option value="">{ta("Whole town")}</option>
          {d?.areas.map((a) => <option key={a.name} value={a.name}>{a.name} ({a.count})</option>)}
        </select></div>
      <div className="field"><label htmlFor="inv-kind">{ta("Kind of place")}</label>
        <select id="inv-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{ta("All kinds")}</option>
          {d?.kinds.map((k) => <option key={k.slug} value={k.slug}>{taPick(k.en, k.te)} ({k.count})</option>)}
        </select></div>
    </div>
    {d && d.items.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
    {d && d.items.length > 0 && <>
      <p className="small muted">{ta("Nearest first. Showing")} {d.items.length} {ta("of")} {d.total}.</p>
      <div className="btn-row" style={{ marginBottom: 12, alignItems: "center" }}>
        <button type="button" className="btn btn-quiet btn-small" disabled={old} onClick={() => setPicked(d.items.slice(0, PER_SHEET))}>{ta("Select the first 8")}</button>
        {picked.length > 0 && <button type="button" className="btn btn-quiet btn-small" onClick={() => setPicked([])}>{ta("Clear")}</button>}
        <button type="button" className="btn btn-small" disabled={!picked.length} onClick={print}>🖨️ {ta("Print cards")}</button>
        <span role="status">{picked.length} {ta("selected")}</span>
      </div>
      {failed && <p className="notice" role="alert">{ta("A QR code did not load. Check the connection and try again.")}</p>}
      {picked.length > 0 && <>
        <p className="small muted">{ta("8 cards on each A4 sheet. Choose A4 and 100% size, print one sheet first and scan a card with your phone.")}</p>
        <div data-testid="invite-preview" style={{ marginBottom: 16 }}><Card spot={picked[0]} town={town} /></div>
      </>}
      <ul className="invite-list" aria-busy={old} style={{ opacity: old ? 0.5 : 1, listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
        {d.items.map((s) => <li key={s.id} className="panel" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: 12 }}>
          <label className="check" style={{ flex: "1 1 220px", margin: 0 }}>
            <input type="checkbox" checked={has(s)} disabled={old || (!has(s) && picked.length >= MOST)} onChange={() => toggle(s)} aria-label={ta("Card for") + " " + s.name} />
            <span><strong>{s.name}</strong><br /><span className="small muted">{taPick(s.en, s.te)}{s.area && ` · ${s.area}`}</span></span></label>
          <a className="btn btn-whatsapp btn-small" href={"https://wa.me/?text=" + encodeURIComponent(inviteText(s, town))} target="_blank" rel="noopener noreferrer"
            aria-label={ta("WhatsApp message") + ": " + s.name}>{ta("WhatsApp message")}</a>
          <a className="small" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=18/${s.lat}/${s.lon}`}>{ta("Map")}</a>
        </li>)}
      </ul>
    </>}
    {createPortal(<div className="invite-print" ref={sheets} aria-hidden="true">{pages.map((page, i) => <section key={i} className="invite-sheet">
      {page.map((s) => <Card key={s.id} spot={s} town={town} />)}</section>)}</div>, document.body)}
  </div>;
}
