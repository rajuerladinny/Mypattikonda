import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { OwnerAlerts, PriceAlert, RequestAlert } from "./StockAlerts";
import { packText, perText, rupees, useWords, waLink, type StockItem } from "./stockText";
import "./shop-stock.css";

/* What a pilot shop has today. The shop keeps it up to date; an item not confirmed for a day says "ask the shop" and
   can't be reserved. "Keep one for me" is only a request until the shop accepts it. */

type Reservation = { reference: string; item: string; count: number; paise: number; status: string; shop_note: string | null; created_at: string; hold_until: string | null };
type Mine = { ref: string; key: string; slug: string; alert?: boolean };

const STORE = () => "mana-ooru-reservations:" + ooruSlug();
const readMine = (): Mine[] => { try { const v = JSON.parse(localStorage.getItem(STORE()) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

export function StockBadge({ item }: { item: StockItem }) {
  const { w, when } = useWords();
  return <span className={"stock-badge is-" + item.state}>
    {item.state === "in" ? w("In stock", "స్టాక్ ఉంది", "ಲಭ್ಯವಿದೆ") : item.state === "low" ? w("A few left", "కొన్నే ఉన్నాయి", "ಕೆಲವೇ ಉಳಿದಿವೆ")
      : item.state === "out" ? w("Out of stock", "స్టాక్ లేదు", "ಲಭ್ಯವಿಲ್ಲ") : w("Ask the shop", "దుకాణాన్ని అడగండి", "ಅಂಗಡಿಯನ್ನು ಕೇಳಿ")}
    <small>{w("checked ", "చూసింది ", "ಪರಿಶೀಲನೆ ")}{when(item.confirmed_at)}</small></span>;
}

export function ItemPrice({ item }: { item: StockItem }) {
  const { w, day } = useWords();
  return <span className="stock-price"><strong>{rupees(item.paise)}</strong>{item.was_paise != null && <s>{rupees(item.was_paise)}</s>}
    <small>{perText(item, w)}{item.offer_until && <> · {w("offer until ", "ఆఫర్ చివరి రోజు ", "ಆಫರ್ ಕೊನೆಯ ದಿನ ")}{day(item.offer_until)}</>}</small></span>;
}

/** On a place's own page. Asks for items only at pilot shops. A resident's own requests stay visible even if the shop is
 *  switched off or the items can't be loaded. */
export function ShopItems({ slug, pilot, name, whatsapp }: { slug: string; pilot: boolean; name: string; whatsapp?: string | null }) {
  const { w } = useWords();
  const [mine, setMine] = useState(readMine);
  const [asking, setAsking] = useState<number>();
  const q = useQuery({ queryKey: ["shop-items", slug], enabled: pilot, queryFn: () => request<{ pilot: boolean; items: StockItem[] }>(`/places/${slug}/items`) });
  const here = mine.filter((m) => m.slug === slug);
  const keep = (next: Mine[]) => { setMine(next); try { localStorage.setItem(STORE(), JSON.stringify(next.slice(-20))); } catch { /* private mode: for this visit only */ } };
  const items = pilot ? q.data?.items ?? [] : [];
  if (!items.length && !here.length) return null;
  return <section className="shop-stock panel" aria-labelledby="shop-stock-title" data-testid="shop-stock">
    <h2 id="shop-stock-title">{w("Prices and stock today", "ఈ రోజు ధరలు, స్టాక్", "ಇಂದಿನ ಬೆಲೆ ಮತ್ತು ಲಭ್ಯತೆ")}</h2>
    {items.length > 0 && <p className="muted">{w("Listed by the shop. The final price is the one at the counter.", "దుకాణం ఇచ్చిన వివరాలు. తుది ధర దుకాణంలోనే.", "ಅಂಗಡಿ ನೀಡಿದ ವಿವರ. ಅಂತಿಮ ಬೆಲೆ ಅಂಗಡಿಯಲ್ಲಿ.")}</p>}
    {here.map((m) => <MyRequest key={m.ref} mine={m} forget={() => keep(mine.filter((x) => x.ref !== m.ref))} told={() => keep(mine.map((x) => (x.ref === m.ref ? { ...x, alert: true } : x)))} />)}
    <ul>{items.map((i) => <li key={i.id}>
      <div><strong>{i.name}</strong><small>{packText(i)}</small></div>
      <ItemPrice item={i} /><StockBadge item={i} />
      {i.state === "in" || i.state === "low"
        ? <button type="button" className="btn btn-small btn-quiet" aria-expanded={asking === i.id} onClick={() => setAsking(asking === i.id ? undefined : i.id)}>{w("Ask to keep one", "పక్కన పెట్టమని అడగండి", "ಎತ್ತಿಡಲು ಕೇಳಿ")}</button>
        : i.state === "ask" && whatsapp && <a className="btn btn-small btn-quiet" target="_blank" rel="noopener noreferrer"
          href={waLink(whatsapp, w(`Hello, do you have ${i.name} (${packText(i)}) today, and what is the price?`, `నమస్కారం, ఈ రోజు ${i.name} (${packText(i)}) ఉందా? ధర ఎంత?`, `ನಮಸ್ಕಾರ, ಇಂದು ${i.name} (${packText(i)}) ಇದೆಯೇ? ಬೆಲೆ ಎಷ್ಟು?`))}>{w("Ask on WhatsApp", "వాట్సాప్‌లో అడగండి", "WhatsApp ನಲ್ಲಿ ಕೇಳಿ")} ↗</a>}
      <PriceAlert item={i} slug={slug} />
      {asking === i.id && <Ask item={i} slug={slug} shop={name} done={(m) => { keep([...mine, m]); setAsking(undefined); }} />}
    </li>)}</ul>
    <Link to="/shopping-list">{w("Make a shopping list and compare pilot shops", "కొనుగోలు జాబితా చేసి దుకాణాలను పోల్చండి", "ಖರೀದಿ ಪಟ್ಟಿ ಮಾಡಿ, ಅಂಗಡಿಗಳನ್ನು ಹೋಲಿಸಿ")} →</Link>
  </section>;
}

function Ask({ item, slug, shop, done }: { item: StockItem; slug: string; shop: string; done: (m: Mine) => void }) {
  const { w } = useWords();
  const qc = useQueryClient();
  const [count, setCount] = useState(1);
  const send = useMutation({
    mutationFn: (form: FormData) => request<{ reference: string; key: string }>(`/places/${slug}/reservations`, {
      body: { item_id: item.id, count, paise: item.paise, name: form.get("name"), phone: form.get("phone"), website: form.get("website") || null } }),
    onSuccess: (r) => done({ ref: r.reference, key: r.key, slug }),
    onError: () => qc.invalidateQueries({ queryKey: ["shop-items", slug] }),
  });
  return <form className="stock-ask" onSubmit={(e) => { e.preventDefault(); send.mutate(new FormData(e.currentTarget)); }}>
    <label>{w("How many", "ఎన్ని", "ಎಷ್ಟು")}<select value={count} onChange={(e) => setCount(+e.target.value)}>{Array.from({ length: 10 }, (_, n) => <option key={n} value={n + 1}>{n + 1} · {rupees(item.paise * (n + 1))}</option>)}</select></label>
    <label>{w("Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು")}<input name="name" required minLength={2} maxLength={60} autoComplete="name" /></label>
    <label>{w("Mobile number", "మొబైల్ నంబర్", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ")}<input name="phone" type="tel" required minLength={10} maxLength={20} autoComplete="tel" /></label>
    <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="stock-trap" />
    <p>{w(`This is a request, not a confirmed reservation. ${shop} has to accept it first. Only the shop sees your number, and it is deleted after 30 days.`,
      `ఇది అభ్యర్థన మాత్రమే, రిజర్వేషన్ కాదు. ముందు ${shop} అంగీకరించాలి. మీ నంబర్ దుకాణానికి మాత్రమే కనిపిస్తుంది, 30 రోజుల తర్వాత తొలగిస్తాం.`,
      `ಇದು ವಿನಂತಿ ಮಾತ್ರ, ಖಚಿತ ಕಾಯ್ದಿರಿಸುವಿಕೆ ಅಲ್ಲ. ಮೊದಲು ${shop} ಒಪ್ಪಬೇಕು. ನಿಮ್ಮ ಸಂಖ್ಯೆ ಅಂಗಡಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ, 30 ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.`)}</p>
    {send.isError && <p className="error-box" role="alert">{send.error.message}</p>}
    <button className="btn btn-small" disabled={send.isPending}>{w("Send request", "అభ్యర్థన పంపండి", "ವಿನಂತಿ ಕಳುಹಿಸಿ")}</button>
  </form>;
}

export function useStatusWords() {
  const { w, when } = useWords();
  return (r: Reservation) => ({
    requested: w("Waiting for the shop. Not confirmed yet.", "దుకాణం జవాబు కోసం చూస్తున్నాం. ఇంకా ఖరారు కాలేదు.", "ಅಂಗಡಿಯ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ. ಇನ್ನೂ ಖಚಿತವಾಗಿಲ್ಲ."),
    accepted: w("Confirmed by the shop. Kept until ", "దుకాణం ఖరారు చేసింది. పక్కన ఉంచే సమయం: ", "ಅಂಗಡಿ ಖಚಿತಪಡಿಸಿದೆ. ಎತ್ತಿಡುವ ಸಮಯ: ") + (r.hold_until ? when(r.hold_until) : ""),
    declined: w("The shop can't keep this one.", "దుకాణం దీన్ని ఉంచలేదు.", "ಅಂಗಡಿ ಇದನ್ನು ಎತ್ತಿಡಲು ಆಗುವುದಿಲ್ಲ."),
    cancelled: w("Cancelled", "రద్దు చేశారు", "ರದ್ದಾಗಿದೆ"), collected: w("Collected", "తీసుకున్నారు", "ಪಡೆದಿದ್ದಾರೆ"),
    lapsed: w("This has run out. Ask the shop again.", "గడువు ముగిసింది. దుకాణాన్ని మళ్లీ అడగండి.", "ಅವಧಿ ಮುಗಿದಿದೆ. ಅಂಗಡಿಯನ್ನು ಮತ್ತೆ ಕೇಳಿ."),
  } as Record<string, string>)[r.status] ?? r.status;
}

function MyRequest({ mine, forget, told }: { mine: Mine; forget: () => void; told: () => void }) {
  const { w } = useWords();
  const say = useStatusWords();
  const qc = useQueryClient();
  const queryKey = ["reservation", mine.ref];
  const q = useQuery({ queryKey, retry: false, queryFn: () => request<Reservation>(`/reservations/${mine.ref}`, { body: { key: mine.key } }),
    refetchInterval: (x) => (x.state.data?.status === "requested" ? 60_000 : false) });
  const cancel = useMutation({ mutationFn: () => request<Reservation>(`/reservations/${mine.ref}/cancel`, { body: { key: mine.key } }),
    onSuccess: (r) => qc.setQueryData(queryKey, r), onError: () => q.refetch() });
  if (!q.data) return q.isError ? <p className="stock-mine">{mine.ref}: {q.error.message} <button type="button" onClick={forget}>{w("Hide", "దాచు", "ಮರೆಮಾಡಿ")}</button></p> : null;
  const r = q.data, open = r.status === "requested" || r.status === "accepted";
  return <div className={"stock-mine is-" + r.status} role="status" data-testid="my-reservation">
    <strong>{r.count} × {r.item} · {rupees(r.paise)}</strong><span>{say(r)}</span>
    {r.shop_note && <span>“{r.shop_note}”</span>}<small>{r.reference}</small>
    {r.status === "requested" && <RequestAlert reference={mine.ref} secret={mine.key} on={!!mine.alert} done={told} />}
    {open ? <button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{w("Cancel", "రద్దు చేయండి", "ರದ್ದುಮಾಡಿ")}</button>
      : <button type="button" onClick={forget}>{w("Hide", "దాచు", "ಮರೆಮಾಡಿ")}</button>}
  </div>;
}

/* ---------- on the shop owner's private page ---------- */

type OwnerItem = StockItem & { review_today: boolean; usual_paise: number; offer_paise: number | null; stock: "in" | "low" | "out" };
type OwnerRow = Reservation & { id: number; name: string; phone: string | null };
type OwnerData = { pilot: boolean; items: OwnerItem[]; reservations: OwnerRow[] };

export function OwnerStock({ ownerKey }: { ownerKey: string }) {
  const { w, when } = useWords();
  const say = useStatusWords();
  const { lang } = useLang();
  const qc = useQueryClient();
  const headers = { "X-Owner-Key": ownerKey };
  const queryKey = ["owner-stock", ownerKey];
  const q = useQuery({ queryKey, retry: false, refetchInterval: 120_000, queryFn: () => request<OwnerData>("/owner/stock", { headers }) });
  const [editing, setEditing] = useState<OwnerItem | "new">();
  const [hold, setHold] = useState(6);
  const act = useMutation({ mutationFn: ({ path, body, method }: { path: string; body?: object; method?: string }) => request<OwnerData>("/owner/stock" + path, { headers, body, method }),
    onSuccess: (d) => { qc.setQueryData(queryKey, d); setEditing(undefined); } });
  if (!q.data?.pilot) return null;
  const { items, reservations } = q.data;
  const due = items.filter(i => i.review_today || i.state==="ask");
  const stale = items.filter((i) => i.state === "ask");
  const waiting = reservations.filter((r) => r.status === "requested"), kept = reservations.filter((r) => r.status === "accepted");
  const change = (i: OwnerItem, stock: OwnerItem["stock"]) => act.mutate({ path: `/items/${i.id}`, method: "PUT",
    body: { name: i.name, qty: i.qty, unit: i.unit, paise: i.usual_paise, offer_paise: i.offer_paise, offer_until: i.offer_paise ? i.offer_until : null, stock } });
  return <section className="panel owner-stock" aria-labelledby="owner-stock-title" data-testid="owner-stock">
    <h2 id="owner-stock-title">{w("Today's prices and stock", "ఈ రోజు ధరలు, స్టాక్", "ಇಂದಿನ ಬೆಲೆ ಮತ್ತು ಲಭ್ಯತೆ")}</h2>
    {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}
    <OwnerAlerts ownerKey={ownerKey} />
    {due.length>0 && <div className="panel panel-mist" data-testid="daily-stock">
      <strong>{w("Are these prices and stock levels still right today?", "ఈ రోజు కూడా ధరలు, స్టాక్ సరిగ్గానే ఉన్నాయా?", "ಇಂದೂ ಬೆಲೆ ಮತ್ತು ದಾಸ್ತಾನು ಸರಿಯಾಗಿವೆಯೇ?")}</strong>
      <p>{w("Confirm each unchanged item. Edit the others below.", "మారనివి నిర్ధారించండి. మిగతావి కింద మార్చండి.", "ಬದಲಾಗದವುಗಳನ್ನು ದೃಢಪಡಿಸಿ. ಉಳಿದವುಗಳನ್ನು ಕೆಳಗೆ ಬದಲಿಸಿ.")}</p>
      {due.map(i=><div key={i.id} className="mb-3">
        <strong>{i.name}</strong> · {packText(i)} · {rupees(i.paise)} · {i.stock==="in"?w("In stock","స్టాక్ ఉంది","ಲಭ್ಯವಿದೆ"):i.stock==="low"?w("A few left","కొన్నే ఉన్నాయి","ಕೆಲವೇ ಉಳಿದಿವೆ"):w("Out of stock","స్టాక్ లేదు","ಲಭ್ಯವಿಲ್ಲ")}
        <div><button type="button" className="btn btn-small" disabled={act.isPending}
          onClick={()=>act.mutate({path:"/confirm",body:{ids:[i.id]}})}>✓ {w("Still correct","సరిగ్గానే ఉంది","ಸರಿಯಾಗಿದೆ")}</button></div>
      </div>)}
    </div>}
    {[...waiting, ...kept].map((r) => <div key={r.id} className={"stock-mine is-" + r.status} data-testid="owner-reservation">
      <strong>{r.count} × {r.item} · {rupees(r.paise)}</strong>
      <span>{r.name}{r.phone && <> · <a href={"tel:+91" + r.phone}>{r.phone}</a></>}</span><span>{say(r)}</span>
      <div className="btn-row">
        {r.status === "requested" ? <>
          <label>{w("Keep for", "ఉంచే సమయం", "ಎತ್ತಿಡುವ ಅವಧಿ")} <select value={hold} onChange={(e) => setHold(+e.target.value)}>{[2, 6, 24, 48].map((h) => <option key={h} value={h}>{h} {w("hours", "గంటలు", "ಗಂಟೆ")}</option>)}</select></label>
          <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => act.mutate({ path: `/reservations/${r.id}/accept`, body: { hold_hours: hold } })}>{w("Accept", "అంగీకరించండి", "ಒಪ್ಪಿಕೊಳ್ಳಿ")}</button></>
          : <button type="button" className="btn btn-small" disabled={act.isPending} onClick={() => act.mutate({ path: `/reservations/${r.id}/collected`, body: {} })}>{w("Collected", "తీసుకున్నారు", "ಪಡೆದಿದ್ದಾರೆ")}</button>}
        <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => act.mutate({ path: `/reservations/${r.id}/decline`, body: {} })}>{w("Can't keep it", "ఉంచలేం", "ಆಗುವುದಿಲ್ಲ")}</button>
      </div></div>)}
    {items.length > 0 && <p className={stale.length ? "notice" : "muted"}>{stale.length
      ? w(`${stale.length} of ${items.length} items need checking. Until then customers see "Ask the shop" and can't reserve them.`,
        `${items.length} లో ${stale.length} వస్తువులను సరిచూడాలి. అప్పటి వరకు కస్టమర్లకు "దుకాణాన్ని అడగండి" అని కనిపిస్తుంది.`,
        `${items.length} ರಲ್ಲಿ ${stale.length} ವಸ್ತುಗಳನ್ನು ಪರಿಶೀಲಿಸಬೇಕು. ಅಲ್ಲಿಯವರೆಗೆ ಗ್ರಾಹಕರಿಗೆ "ಅಂಗಡಿಯನ್ನು ಕೇಳಿ" ಎಂದು ಕಾಣುತ್ತದೆ.`)
      : w("Everything was checked in the last 24 hours.", "గత 24 గంటల్లో అన్నీ సరిచూశారు.", "ಕಳೆದ 24 ಗಂಟೆಗಳಲ್ಲಿ ಎಲ್ಲವನ್ನೂ ಪರಿಶೀಲಿಸಲಾಗಿದೆ.")}</p>}
    <div className="btn-row">
      {items.length > 0 && <button type="button" className="btn" disabled={act.isPending} onClick={() => act.mutate({ path: "/confirm", body: { ids: items.map((i) => i.id) } })}>✓ {w("All still right", "అన్నీ సరిగ్గా ఉన్నాయి", "ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆ")}</button>}
      <button type="button" className="btn btn-quiet" onClick={() => { act.reset(); setEditing("new"); }}>＋ {w("Add an item", "వస్తువు చేర్చండి", "ವಸ್ತು ಸೇರಿಸಿ")}</button>
    </div>
    {editing === "new" && <ItemForm busy={act.isPending} cancel={() => setEditing(undefined)} save={(body) => act.mutate({ path: "/items", body })} />}
    <ul>{items.map((i) => <li key={i.id}>
      <div><strong>{i.name}</strong><small>{packText(i)}</small></div><ItemPrice item={i} />
      <select aria-label={w("Stock: ", "స్టాక్: ", "ಲಭ್ಯತೆ: ") + i.name} value={i.stock} disabled={act.isPending} onChange={(e) => change(i, e.target.value as OwnerItem["stock"])}>
        <option value="in">{w("In stock", "స్టాక్ ఉంది", "ಲಭ್ಯವಿದೆ")}</option><option value="low">{w("A few left", "కొన్నే ఉన్నాయి", "ಕೆಲವೇ ಉಳಿದಿವೆ")}</option><option value="out">{w("Out of stock", "స్టాక్ లేదు", "ಲಭ್ಯವಿಲ್ಲ")}</option></select>
      <small lang={lang}>{i.state === "ask" ? "⚠ " : ""}{w("checked ", "చూసింది ", "ಪರಿಶೀಲನೆ ")}{when(i.confirmed_at)}</small>
      <div className="btn-row"><button type="button" className="btn btn-small btn-quiet" onClick={() => { act.reset(); setEditing(i); }} aria-label={w("Edit ", "మార్చండి: ", "ಬದಲಿಸಿ: ") + i.name}>{w("Edit", "మార్చండి", "ಬದಲಿಸಿ")}</button>
        <button type="button" className="btn btn-small btn-quiet" disabled={act.isPending} onClick={() => act.mutate({ path: `/items/${i.id}`, method: "DELETE" })} aria-label={w("Remove ", "తీసివేయండి: ", "ತೆಗೆಯಿರಿ: ") + i.name}>{w("Remove", "తీసివేయండి", "ತೆಗೆಯಿರಿ")}</button></div>
      {editing !== "new" && editing?.id === i.id && <ItemForm item={i} busy={act.isPending} cancel={() => setEditing(undefined)} save={(body) => act.mutate({ path: `/items/${i.id}`, method: "PUT", body })} />}
    </li>)}</ul>
  </section>;
}

function ItemForm({ item, busy, save, cancel }: { item?: OwnerItem; busy: boolean; save: (body: object) => void; cancel: () => void }) {
  const { w } = useWords();
  const paise = (v: FormDataEntryValue | null) => (v ? Math.round(Number(v) * 100) : null);
  return <form className="stock-ask" onSubmit={(e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), offer = paise(f.get("offer"));
    save({ name: f.get("name"), qty: Number(f.get("qty")), unit: f.get("unit"), paise: paise(f.get("price")), offer_paise: offer, offer_until: offer ? f.get("until") || null : null, stock: item?.stock ?? "in" });
  }}>
    <label className="is-wide">{w("Item", "వస్తువు", "ವಸ್ತು")}<input name="name" required minLength={2} maxLength={80} defaultValue={item?.name} placeholder={w("Toor dal", "కందిపప్పు", "ತೊಗರಿ ಬೇಳೆ")} /></label>
    <label>{w("Pack size", "ప్యాక్ పరిమాణం", "ಪ್ಯಾಕ್ ಗಾತ್ರ")}<input name="qty" type="number" inputMode="numeric" required min={1} max={100000} step={1} defaultValue={item?.qty} /></label>
    <label>{w("Unit", "కొలమానం", "ಅಳತೆ")}<select name="unit" defaultValue={item?.unit ?? "g"}><option value="g">g</option><option value="kg">kg</option><option value="ml">ml</option><option value="l">{w("litre", "లీటరు", "ಲೀಟರ್")}</option><option value="pc">{w("pieces", "ముక్కలు", "ತುಂಡು")}</option></select></label>
    <label>{w("Price (₹)", "ధర (₹)", "ಬೆಲೆ (₹)")}<input name="price" type="number" inputMode="decimal" required min={0.5} max={100000} step={0.01} defaultValue={item ? item.usual_paise / 100 : undefined} /></label>
    <label>{w("Offer price (optional)", "ఆఫర్ ధర (ఐచ్ఛికం)", "ಆಫರ್ ಬೆಲೆ (ಐಚ್ಛಿಕ)")}<input name="offer" type="number" inputMode="decimal" min={0.5} step={0.01} defaultValue={item?.offer_paise ? item.offer_paise / 100 : undefined} /></label>
    <label>{w("Offer's last day", "ఆఫర్ చివరి రోజు", "ಆಫರ್ ಕೊನೆಯ ದಿನ")}<input name="until" type="date" defaultValue={item?.offer_until ?? undefined} /></label>
    <div className="btn-row is-wide"><button className="btn btn-small" disabled={busy}>{w("Save", "సేవ్ చేయండి", "ಉಳಿಸಿ")}</button>
      <button type="button" className="btn btn-small btn-quiet" onClick={cancel}>{w("Close", "మూసేయండి", "ಮುಚ್ಚಿ")}</button></div>
  </form>;
}
