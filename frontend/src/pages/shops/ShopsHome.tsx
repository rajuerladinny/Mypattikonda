import { useCallback, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request, type PlaceCard as Card } from "../../api";
import { addLink } from "../../components/AddPlace";
import { about } from "../../components/distText";
import { localMapUrl } from "../../components/localRetail";
import { AREA_PREFIX, HERE_ID, forServer, metresBetween, type Placed } from "../../components/myApartment";
import { PaidNote } from "../../components/Paid";
import { PlaceCard } from "../../components/PlaceCard";
import { SHOP_KINDS, kindPath } from "../../components/shopKinds";
import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { ooruBase, useOoru } from "../../ooru";

/* What the Shops page opens with, in every town: the kinds of shops there are, the nearest of the main ones, and where
   the map knows only a few, all of them and the towns nearby that have more (backend shop_page.py). */

type Shop = { id: string; name: string; category: string; area: string | null; lat: number; lon: number; pos: string; dist: number };
type Kind = { category: string; count: number; places: Shop[] };
type ShopsPage = { kinds: Kind[]; few: Shop[] | null; total: number; towns: { slug: string; name_en: string; name_te: string; km: number; shops: number }[] };

/** Measured from the town's centre, or from an area or this phone. */
function useShopsPage(start: Placed | null) {
  const at = start && forServer(start);
  const again = useCallback((rows: Shop[]) => start?.id !== HERE_ID ? rows // the server only knows roughly where the phone is
    : rows.map((r) => ({ ...r, dist: Math.round(metresBetween(start, r)) })).sort((a, b) => a.dist - b.dist), [start]);
  return useQuery({
    queryKey: at ? ["shops-page", at.lat, at.lon] : ["shops-page"], staleTime: 10 * 60_000,
    queryFn: () => request<ShopsPage>("/nearby/shops", { params: at ?? {} }),
    select: useCallback((d: ShopsPage) => ({ ...d, few: d.few && again(d.few), kinds: d.kinds.map((k) => ({ ...k, places: again(k.places) })) }), [again]),
  });
}

function Rows({ shops, withKind }: { shops: Shop[]; withKind?: boolean }) {
  const say = useT3(), { lang } = useLang();
  return <ul>{shops.map((s) => {
    const kind = withKind && SHOP_KINDS[s.category] ? say(SHOP_KINDS[s.category].name) : "";
    return <li key={s.id}><a href={localMapUrl({ ...s, area: s.area ?? "", pos: s.pos })} target="_blank" rel="noreferrer" data-place={s.id}>
      <span><b lang="en">{s.name.replace(/\s*,\s*/g, ", ")}</b><small>{[kind, s.area].filter(Boolean).join(" · ")}</small></span>
      <em>{about(s.dist, lang)}</em></a></li>;
  })}</ul>;
}

export function ShopsHome({ start, change, picker, listed, own, children }: {
  start: Placed; change?: ReactNode; picker?: ReactNode; listed: Card[]; own?: ReactNode; children?: ReactNode;
}) {
  const say = useT3(), { lang } = useLang();
  const { town } = useOoru();
  const centre = start.id === AREA_PREFIX + town.slug;
  const q = useShopsPage(centre ? null : start);
  const d = q.data;
  const local = lang === "en" ? start.name : start.name_local ?? start.name_kn ?? start.name;
  const name = lang === "en" ? town.name_en : town.name_te;
  const add = town.slug === "bengaluru" ? addLink("shop") : "/add-place";
  const near = start.id === HERE_ID ? say(["Closest to you", "మీకు దగ్గరలో", "ನಿಮಗೆ ಹತ್ತಿರ"])
    : centre ? say(["Closest to the centre", "ఊరి మధ్యకు దగ్గరలో", "ಊರಿನ ಮಧ್ಯಕ್ಕೆ ಹತ್ತಿರ"])
    : say([`Closest to ${local}`, `${local} దగ్గరలో`, `${local} ಹತ್ತಿರ`]);
  const groups = d?.kinds.filter((k) => k.places.length > 0).slice(0, 3) ?? [];
  return <>
    {!d && !q.isError && <div className="skeleton mt-6 min-h-96" aria-busy="true" />}
    {q.isError && <p role="alert" className="mt-6">{q.error.message}</p>}
    {d && d.kinds.length > 0 && <section className="page-part" aria-labelledby="need-h">
      <h2 id="need-h">{say(["What do you need?", "ఏం కావాలి?", "ಏನು ಬೇಕು?"])}</h2>
      <ul className="shop-kinds" data-testid="shop-kinds">{d.kinds.map((k) => SHOP_KINDS[k.category] && <li key={k.category}><Link to={kindPath(k.category)}>
        <i style={{ background: SHOP_KINDS[k.category].tint }} aria-hidden="true">{SHOP_KINDS[k.category].icon}</i>
        <span><b>{say(SHOP_KINDS[k.category].name)}</b> <small>{k.count.toLocaleString("en-IN")}</small></span></Link></li>)}</ul>
    </section>}

    {listed.length > 0 && <section className="page-part" aria-labelledby="listed-h">
      <h2 id="listed-h" className="!mb-3">{say(["Shops with their own page", "సొంత పేజీ ఉన్న షాపులు", "ಸ್ವಂತ ಪುಟ ಇರುವ ಅಂಗಡಿಗಳು"])}</h2>
      <PaidNote show={listed.some((p) => p.featured)} />
      <ul className="cards-grid grid-3">{listed.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
      {children}
    </section>}

    {own ?? (d && <>
      {d.few ? d.few.length > 0 && <section className="page-part" aria-labelledby="near-h" data-testid="shops-near">
        <h2 id="near-h">{centre ? say([`Shops we know in ${name}`, `${name}లో మాకు తెలిసిన షాపులు`, `${name}: ನಮಗೆ ತಿಳಿದ ಅಂಗಡಿಗಳು`]) : near}</h2>
        <p className="muted">{centre && say(["Distance from the town centre", "ఊరి మధ్య నుంచి దూరం", "ಊರಿನ ಮಧ್ಯದಿಂದ ದೂರ"])}</p>
        <div className="shop-box"><Rows shops={d.few} withKind /></div>
      </section> : <section className="page-part" aria-labelledby="near-h" data-testid="shops-near">
        <h2 id="near-h">{near}</h2>
        <p className="muted">{centre && say(["Tap Near me to measure from where you are.", "మీ దగ్గరి నుంచి చూడటానికి ‘నా దగ్గర’ నొక్కండి.", "ನೀವಿರುವ ಕಡೆಯಿಂದ ನೋಡಲು ‘ನನ್ನ ಹತ್ತಿರ’ ಒತ್ತಿ."])} {change}</p>
        {picker}
        <div className="shop-boxes">{groups.map((k) => <div className="shop-box" key={k.category}>
          <h3><span aria-hidden="true">{SHOP_KINDS[k.category].icon}</span> <span>{say(SHOP_KINDS[k.category].name)}</span>
            <Link to={kindPath(k.category)}>{say([`See all ${k.count.toLocaleString("en-IN")}`, `మొత్తం ${k.count.toLocaleString("en-IN")}`, `ಎಲ್ಲ ${k.count.toLocaleString("en-IN")}`])}<span className="sr-only"> {say(SHOP_KINDS[k.category].name)}</span> →</Link></h3>
          <Rows shops={k.places} /></div>)}</div>
        <Link className="shop-all" to="/shops?list=all">{say(["All shops in one list", "అన్ని షాపులు ఒకే జాబితాలో", "ಎಲ್ಲ ಅಂಗಡಿಗಳು ಒಂದೇ ಪಟ್ಟಿಯಲ್ಲಿ"])} →</Link>
      </section>}
      {d.few ? <Link className="tell-card" to={add} data-testid="shop-missing"><span aria-hidden="true">➕</span>
        <span><b>{say(["Which shop is missing?", "ఏ షాపు లేదు?", "ಯಾವ ಅಂಗಡಿ ಇಲ್ಲ?"])}</b>
          <small>{centre && d.few.length > 0 && say([`We know only ${d.few.length} so far. `, `ఇప్పటివరకు మాకు ${d.few.length} మాత్రమే తెలుసు. `, `ಈವರೆಗೆ ನಮಗೆ ${d.few.length} ಮಾತ್ರ ಗೊತ್ತು. `])}
            {say(["Add one in a minute: name, kind and place.", "ఒక్క నిమిషంలో చేర్చండి: పేరు, రకం, చోటు.", "ಒಂದು ನಿಮಿಷದಲ್ಲಿ ಸೇರಿಸಿ: ಹೆಸರು, ಬಗೆ, ಸ್ಥಳ."])}</small></span>
        <b aria-hidden="true">→</b></Link> : null}
      <p className="shop-credit" data-testid="shops-credit">{say(["Tap a name to see it on the map. Straight-line distance. Not visited by Mana Ooru yet, so check before you go.",
        "పేరు నొక్కితే మ్యాప్‌లో కనిపిస్తుంది. నేరు దూరం. మన ఊరు ఇంకా ఈ షాపులను చూడలేదు, వెళ్లే ముందు కనుక్కోండి.",
        "ಹೆಸರು ಒತ್ತಿದರೆ ನಕ್ಷೆಯಲ್ಲಿ ಕಾಣುತ್ತದೆ. ನೇರ ದೂರ. ನಮ್ಮ ಊರು ಇನ್ನೂ ಭೇಟಿ ನೀಡಿಲ್ಲ, ಹೋಗುವ ಮುನ್ನ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."])}
        {" "}<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0)
        {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        {!d.few && <> · <Link to={add}>{say(["Shop missing? Add it", "షాపు లేదా? చేర్చండి", "ಅಂಗಡಿ ಇಲ್ಲವೇ? ಸೇರಿಸಿ"])}</Link></>}</p>
    </>)}

    {d && d.towns.length > 0 && <section className="page-part" aria-labelledby="towns-h" data-testid="shops-towns">
      <h2 id="towns-h">{say(["More shops in nearby towns", "దగ్గరి ఊళ్లలో మరిన్ని షాపులు", "ಹತ್ತಿರದ ಊರುಗಳಲ್ಲಿ ಇನ್ನಷ್ಟು ಅಂಗಡಿಗಳು"])}</h2>
      <p className="muted">{say([`By road from ${name}`, `${name} నుంచి రోడ్డు దూరం`, `${name} ಇಂದ ರಸ್ತೆ ದೂರ`])}</p>
      <ul className="road-cards">{d.towns.map((x) => <li key={x.slug}><a href={`${ooruBase(x.slug)}/shops`}>
        <b>{lang === "en" ? x.name_en : x.name_te}</b><strong>{x.km}<small> {say(["km", "కి.మీ.", "ಕಿ.ಮೀ."])}</small></strong>
        <span>{say([`${x.shops} shops`, `${x.shops} షాపులు`, `${x.shops} ಅಂಗಡಿಗಳು`])} →</span></a></li>)}</ul>
    </section>}
  </>;
}
