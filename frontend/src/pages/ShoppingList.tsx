import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { ItemPrice, StockBadge } from "../components/ShopStock";
import { packText, rupees, useWords, waLink, type StockItem } from "../components/stockText";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { useTitle } from "../util";
import "../components/shop-stock.css";

/* A shopping list kept on this phone, matched against what pilot shops list. Packs compare per kg, litre or piece;
   different pack sizes are pointed out, and things sold in different ways (by weight, by piece) are never ranked together. */

type Offer = StockItem & { shop: { slug: string; name_en: string; name_te: string | null; whatsapp: string | null; phone: string | null } };
type Want = { text: string; pick?: number; count: number };
const KEY = () => "mana-ooru-shopping:" + ooruSlug();
const MAX = 20;
const read = (): Want[] => { try { const v = JSON.parse(localStorage.getItem(KEY()) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x?.text === "string" && x.count >= 1) : []; } catch { return []; } };
const fold = (s: string) => s.toLowerCase().normalize("NFKC").trim();
const usable = (o: Offer) => o.state !== "out" && o.state !== "ask";

export function ShoppingList() {
  const { w } = useWords();
  const { pick } = useLang();
  const title = w("Shopping list", "కొనుగోలు జాబితా", "ಖರೀದಿ ಪಟ್ಟಿ");
  useTitle(title);
  const [wants, setWants] = useState(read);
  const save = (next: Want[]) => { setWants(next); try { localStorage.setItem(KEY(), JSON.stringify(next)); } catch { /* private mode: for this visit only */ } };
  const change = (i: number, part: Partial<Want>) => save(wants.map((x, j) => (j === i ? { ...x, ...part } : x)));
  const q = useQuery({ queryKey: ["shop-items"], queryFn: () => request<{ items: Offer[] }>("/shop-items") });
  const all = q.data?.items ?? [];
  const found = (x: Want) => { const words = fold(x.text).split(/\s+/); return all.filter((o) => words.every((word) => fold(o.name).includes(word))); };
  const chosen = wants.flatMap((x) => { const o = all.find((i) => i.id === x.pick); return o ? [{ ...x, o }] : []; });
  const shops = [...new Map(chosen.map((c) => [c.o.shop.slug, c.o.shop])).values()].map((shop) => {
    const rows = chosen.filter((c) => c.o.shop.slug === shop.slug);
    return { shop, rows, total: rows.reduce((n, r) => n + r.o.paise * r.count, 0), unsure: rows.some((r) => !usable(r.o)) };
  });
  return <div className="wrap shopping" style={{ maxWidth: 720 }}>
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{w("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {title}</nav>
    <h1>{title}</h1>
    <p className="muted">{w("Write what you need, then choose from the shops that list their prices here. The list stays on this phone.",
      "మీకు కావలసినవి రాసి, ఇక్కడ ధరలు ఇచ్చిన దుకాణాల నుంచి ఎంచుకోండి. జాబితా ఈ ఫోన్‌లోనే ఉంటుంది.", "ಬೇಕಾದುದನ್ನು ಬರೆಯಿರಿ, ಇಲ್ಲಿ ಬೆಲೆ ನೀಡಿದ ಅಂಗಡಿಗಳಿಂದ ಆರಿಸಿ. ಪಟ್ಟಿ ಈ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ.")}</p>
    <form className="shopping-add" onSubmit={(e) => {
      e.preventDefault();
      const input = e.currentTarget.elements.namedItem("want") as HTMLInputElement, text = input.value.trim();
      if (text && !wants.some((x) => fold(x.text) === fold(text))) save([...wants, { text, count: 1 }]);
      input.value = "";
    }}>
      <input name="want" className="input" required maxLength={60} disabled={wants.length >= MAX} aria-label={w("Add to the list", "జాబితాకు చేర్చండి", "ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ")} placeholder={w("Toor dal, milk…", "కందిపప్పు, పాలు…", "ತೊಗರಿ ಬೇಳೆ, ಹಾಲು…")} />
      <button className="btn" disabled={wants.length >= MAX}>{w("Add", "చేర్చండి", "ಸೇರಿಸಿ")}</button>
    </form>
    {q.isError && <p className="error-box" role="alert">{w("Prices couldn't be loaded. Your list is safe; try again shortly.", "ధరలు రాలేదు. మీ జాబితా భద్రంగా ఉంది; కాసేపటికి ప్రయత్నించండి.", "ಬೆಲೆಗಳು ಬರಲಿಲ್ಲ. ನಿಮ್ಮ ಪಟ್ಟಿ ಸುರಕ್ಷಿತವಾಗಿದೆ; ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
    {q.data && !all.length && <p className="panel panel-mist">{w("No shop here lists its prices yet. You can still keep your list.", "ఇక్కడ ఇంకా ఏ దుకాణం ధరలు ఇవ్వలేదు. మీ జాబితా మాత్రం ఉంచుకోవచ్చు.", "ಇಲ್ಲಿ ಇನ್ನೂ ಯಾವ ಅಂಗಡಿಯೂ ಬೆಲೆ ನೀಡಿಲ್ಲ. ನಿಮ್ಮ ಪಟ್ಟಿಯನ್ನು ಇಟ್ಟುಕೊಳ್ಳಬಹುದು.")}</p>}
    <ul className="shopping-wants">{wants.map((x, i) => {
      const hits = found(x), kinds = [...new Set(hits.map((o) => o.per))];
      const sizes = new Set(hits.map((o) => o.qty * (o.unit === "kg" || o.unit === "l" ? 1000 : 1) + o.per));
      return <li key={x.text} data-want={x.text}>
        <header><h2>{x.text}</h2><button type="button" onClick={() => save(wants.filter((_, j) => j !== i))} aria-label={w("Remove ", "తీసివేయండి: ", "ತೆಗೆಯಿರಿ: ") + x.text}>✕</button></header>
        {q.data && all.length > 0 && !hits.length && <p className="muted">{w("No shop here lists this.", "ఏ దుకాణంలోనూ ఇది లేదు.", "ಯಾವ ಅಂಗಡಿಯಲ್ಲೂ ಇದು ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ.")}</p>}
        {kinds.length > 1 ? <p className="stock-flag" data-testid="unit-flag">⚠ {w("Sold in different ways (by weight, volume or piece), so these prices can't be compared with each other.", "వేర్వేరు కొలతల్లో అమ్ముతున్నారు (బరువు, లీటరు, ముక్క), కాబట్టి ఈ ధరలను పోల్చలేం.", "ಬೇರೆ ಬೇರೆ ಅಳತೆಯಲ್ಲಿ ಮಾರಲಾಗುತ್ತದೆ (ತೂಕ, ಲೀಟರ್, ತುಂಡು), ಆದ್ದರಿಂದ ಈ ಬೆಲೆಗಳನ್ನು ಹೋಲಿಸಲಾಗದು.")}</p>
          : sizes.size > 1 && <p className="stock-flag" data-testid="size-flag">⚠ {w("Different pack sizes. Compare the price per kg, litre or piece, not the pack price.", "ప్యాక్ పరిమాణాలు వేరు. ప్యాక్ ధర కాదు, కిలో / లీటరు / ముక్క ధర పోల్చండి.", "ಪ್ಯಾಕ್ ಗಾತ್ರ ಬೇರೆ. ಪ್ಯಾಕ್ ಬೆಲೆಯಲ್ಲ, ಕೆಜಿ / ಲೀಟರ್ / ತುಂಡಿನ ಬೆಲೆ ಹೋಲಿಸಿ.")}</p>}
        {hits.map((o) => {
          const best = kinds.length === 1 && usable(o) && hits.filter(usable).length > 1 && o.per_paise === Math.min(...hits.filter(usable).map((h) => h.per_paise));
          return <label key={o.id} className="shopping-offer"><input type="radio" name={"want-" + i} checked={x.pick === o.id} onChange={() => change(i, { pick: o.id })} />
            <span><strong>{o.name}</strong><small>{packText(o)} · {pick(o.shop.name_en, o.shop.name_te)}</small></span><ItemPrice item={o} /><StockBadge item={o} />
            {best && <em>{w("Lowest per ", "తక్కువ ధర / ", "ಕಡಿಮೆ ಬೆಲೆ / ")}{o.per === "pc" ? w("piece", "ముక్క", "ತುಂಡು") : o.per === "l" ? w("litre", "లీటరు", "ಲೀಟರ್") : w("kg", "కిలో", "ಕೆಜಿ")}</em>}</label>;
        })}
        {x.pick && chosen.some((c) => c.text === x.text) && <label className="shopping-count">{w("Packs", "ప్యాక్‌లు", "ಪ್ಯಾಕ್‌ಗಳು")} <select value={x.count} onChange={(e) => change(i, { count: +e.target.value })}>{Array.from({ length: 10 }, (_, n) => <option key={n}>{n + 1}</option>)}</select></label>}
      </li>;
    })}</ul>
    {shops.length > 0 && <section aria-labelledby="by-shop"><h2 id="by-shop">{w("By shop", "దుకాణం వారీగా", "ಅಂಗಡಿವಾರು")}</h2>
      {shops.map(({ shop, rows, total, unsure }) => {
        const name = pick(shop.name_en, shop.name_te), lines = rows.map((r) => `${r.count} × ${r.o.name} (${packText(r.o)})`);
        return <div key={shop.slug} className="panel shopping-shop" data-shop={shop.slug}>
          <h3>{name} <span>{rupees(total)}</span></h3>
          <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
          {unsure && <p className="stock-flag">⚠ {w("The shop hasn't confirmed some of these today, or is out of them. Ask before you go.", "వీటిలో కొన్నింటిని దుకాణం ఈ రోజు ఖరారు చేయలేదు, లేదా స్టాక్ లేదు. వెళ్లే ముందు అడగండి.", "ಇವುಗಳಲ್ಲಿ ಕೆಲವನ್ನು ಅಂಗಡಿ ಇಂದು ಖಚಿತಪಡಿಸಿಲ್ಲ, ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ. ಹೋಗುವ ಮೊದಲು ಕೇಳಿ.")}</p>}
          <div className="btn-row">
            {shop.whatsapp && <a className="btn btn-small btn-whatsapp" target="_blank" rel="noopener noreferrer"
              href={waLink(shop.whatsapp, w("Hello, do you have these today, and at what price?", "నమస్కారం, ఇవి ఈ రోజు ఉన్నాయా? ధర ఎంత?", "ನಮಸ್ಕಾರ, ಇವು ಇಂದು ಇವೆಯೇ? ಬೆಲೆ ಎಷ್ಟು?") + "\n" + lines.join("\n"))}>{w("Ask on WhatsApp", "వాట్సాప్‌లో అడగండి", "WhatsApp ನಲ್ಲಿ ಕೇಳಿ")} ↗</a>}
            <Link className="btn btn-small btn-quiet" to={`/places/${shop.slug}`}>{w("Open the shop's page", "దుకాణం పేజీ తెరవండి", "ಅಂಗಡಿ ಪುಟ ತೆರೆಯಿರಿ")}</Link>
          </div></div>;
      })}</section>}
  </div>;
}
