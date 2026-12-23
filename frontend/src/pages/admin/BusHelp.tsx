import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { request } from "../../api";
import { useOoru, withOoru } from "../../ooru";
import { formatDate } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta, taPick } from "./adminLang";

/* Residents' help with bus times: the times they sent that still wait for more phones to agree, and a printed notice
   for the bus stand whose code opens the "Know a bus time?" form. */

interface Tip { destination: string; name_en: string; name_te: string | null; time: string; phones: number; last: string }
interface Tips { needed: number; days: number; items: Tip[] }

export function WaitingBusTimes() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["admin-bus-tips", town.slug], queryFn: () => request<Tips>("/admin/bus-tips", auth) });
  const act = useAct([["admin-bus-tips"], ["admin-routes"], ["admin-today"], ["bus-board"], ["bus-route"]]);
  const [done, setDone] = useState<string | null>(null);
  const d = q.data;
  const decide = (x: Tip, add: boolean) => act.mutate(async () => {
    await request("/admin/bus-tips", { ...auth, body: { destination: x.destination, time: x.time, add } });
    setDone(`${taPick(x.name_en, x.name_te)} ${x.time}: ${add ? ta("added to the timetable") : ta("removed")}`);
  });
  if (!d) return <ErrorLine error={q.error} />;
  return <section className="panel" data-testid="bus-tips" style={{ marginBottom: 16 }}>
    <h3 style={{ marginTop: 0 }}>{ta("Bus times from residents, waiting")} ({d.items.length})</h3>
    <p className="small muted">{ta("A time goes on the timetable by itself when this many different phones send it:")} {d.needed}. {ta("If you have checked one yourself, add it now. Reports older than this many days are dropped:")} {d.days}.</p>
    {done && <p className="success" role="status">{done}</p>}
    <ErrorLine error={act.error} />
    {d.items.length === 0 ? <p style={{ marginBottom: 0 }}>{ta("Nothing is waiting.")}</p>
      : <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>{d.items.map((x) => {
        const name = taPick(x.name_en, x.name_te);
        return <li key={x.destination + x.time}>
          <strong>{x.time}</strong> {taPick(town.name_en, town.name_te)} → {name}
          <div className="small muted">{x.phones} / {d.needed} {ta("phones")} · {formatDate(x.last, taPick("en-IN", "te-IN"))}</div>
          <div className="btn-row" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-small" disabled={act.isPending} aria-label={`${ta("Add to the timetable")}: ${x.name_en} ${x.time}`}
              onClick={() => decide(x, true)}>{ta("Add to the timetable")}</button>
            <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} aria-label={`${ta("Wrong, remove")}: ${x.name_en} ${x.time}`}
              onClick={() => confirm(`${name} ${x.time}: ${ta("remove this report?")}`) && decide(x, false)}>{ta("Wrong, remove")}</button>
          </div>
        </li>;
      })}</ul>}
  </section>;
}

function Notice() {
  const { town } = useOoru();
  return <div className="bus-notice">
    <header><span lang="te">మన ఊరు · {town.name_te}</span><span>{location.host}</span></header>
    <div className="bus-notice-body">
      <div>
        <strong lang="te">బస్సు సమయం తెలుసా? చెప్పండి!</strong>
        <ol lang="te"><li>ఈ QR కోడ్ స్కాన్ చేయండి</li><li>బస్సు ఎక్కడికి, ఎన్ని గంటలకు వెళ్తుందో పంపండి</li></ol>
        <p lang="te">పేరు, ఫోన్ నంబర్ అక్కర్లేదు. మీరు చెప్పిన సమయం అందరికీ ఉపయోగపడుతుంది.</p>
        <p className="bus-notice-en"><b>Know a bus time? Tell us.</b> Scan, choose where the bus goes and send its time. No name or phone number needed.</p>
      </div>
      <img src={withOoru(`/api/qr.svg?path=${encodeURIComponent("/buses?tell=1")}`)} alt={"QR: " + ta("Know a bus time?")} />
    </div>
  </div>;
}

export function BusStandNotice() {
  const sheet = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { // only the notices are printed, not the editor's screen
    document.body.classList.add("printing-invites");
    return () => document.body.classList.remove("printing-invites");
  }, []);
  const print = async () => { // a notice without its code is useless
    setFailed(false);
    try { await Promise.all([...sheet.current!.querySelectorAll("img")].map((i) => i.decode())); } catch { setFailed(true); return; }
    window.print();
  };
  return <section className="panel" data-testid="bus-notice" style={{ marginBottom: 16 }}>
    <p style={{ marginTop: 0 }}>{ta("Two notices on one A4 sheet. Print at 100% size, cut in half, and scan one with your phone first. Ask at the bus stand before you put it up.")}</p>
    <div className="bus-notice-preview"><Notice /></div>
    {failed && <p className="notice" role="alert">{ta("A QR code did not load. Check the connection and try again.")}</p>}
    <p style={{ marginBottom: 0 }}><button type="button" className="btn" onClick={print}>🖨️ {ta("Print the notice")}</button></p>
    {createPortal(<div className="invite-print" ref={sheet} aria-hidden="true"><div className="bus-notice-sheet"><Notice /><Notice /></div></div>, document.body)}
  </section>;
}
