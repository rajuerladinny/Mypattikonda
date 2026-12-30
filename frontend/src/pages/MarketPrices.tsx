import "./market/market.css";
import { useEffect, useState } from "react";
import { trackTap } from "../components/shareCount";
import { BasketEditor, PriceSheet, SavedRates } from "./market/MarketTools";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { LoadFailed } from "../components/LoadFailed";
import { PriceCardButton } from "../components/PriceCardImage";
import { ShareButton } from "../components/Share";
import { TownPageTop } from "../components/TownPageTop";
import { useT3, type T3 } from "../components/useT3";
import { useLang } from "../i18n";
import { townPath } from "../ooru";
import { inr, shortDate, todayIST, useTitle } from "../util";
import { PER, PER_SHORT, type MarketPage } from "./market/data";
import { Line } from "./market/Line";
import { Load } from "./market/Load";
import { Picker } from "./market/Picker";

/** Up or down, always with an arrow and a number: green and red say nothing about good or bad. */
function Change({ pct }: { pct: number }) {
  const say = useT3();
  if (!pct) return <em>{say(["= same", "= అంతే", "= ಅಷ್ಟೇ"])}</em>;
  return <em className={pct > 0 ? "up" : "down"}><span aria-hidden="true">{pct > 0 ? "▲" : "▼"}</span><span className="sr-only">{pct > 0 ? say(["up", "పెరిగింది", "ಏರಿಕೆ"]) : say(["down", "తగ్గింది", "ಇಳಿಕೆ"])}</span> {Math.abs(pct)}%</em>;
}

export function MarketPrices() {
  const { t, locale } = useLang();
  const say = useT3();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { crop: pathCrop } = useParams();
  const askedMarket = params.get("market") ?? "", askedCrop = pathCrop ?? params.get("crop") ?? "";
  const q = useQuery({
    queryKey: ["market-page", askedMarket, askedCrop], staleTime: 5 * 60_000,
    queryFn: () => request<MarketPage>("/market-prices/page", { params: { market: askedMarket || undefined, crop: askedCrop || undefined } }),
    placeholderData: (before) => before, // another crop or market: the page stays while the new prices come
  });
  const d = q.data;
  const cropName = d ? say(d.crop.name) : "";
  useTitle(d?.titles ? say(d.titles) : "", !!d?.titles);
  const [long, setLong] = useState(false);
  const days = long && d?.earlier?.length ? 90 : 30;
  const history = d ? days === 90 ? [...d.earlier!, ...d.line] : d.line : [];
  const high = history.reduce<typeof history[number] | null>((a, x) => !a || x.price >= a.price ? x : a, null);
  const low = history.reduce<typeof history[number] | null>((a, x) => !a || x.price <= a.price ? x : a, null);

  // Each crop has its own address (/market-prices/groundnut), which search engines can list; tomato is the main page.
  const cropPath = (c: string) => (c === "tomato" && d?.opens === "tomato" && !d?.basket ? "/market-prices" : `/market-prices/${c}`);
  const address = (crop: string, market: string) => {
    const p = new URLSearchParams();
    if (market) p.set("market", market);
    if (params.get("lang")) p.set("lang", params.get("lang")!);
    return `${crop ? cropPath(crop) : "/market-prices"}${p.size ? `?${p}` : ""}`;
  };
  const go = (to: string) => { navigate(to, { replace: true }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const toMarket = (m: string) => address(d && d.markets.find((x) => x.market === m)?.now ? d.crop.slug : "", m);

  const market = d ? say(d.market.name) : "";
  const day = (iso: string) => (iso === todayIST() ? say(["today", "ఈరోజు", "ಇಂದು"]) : shortDate(iso, locale));
  const time = d?.updated && new Date(d.updated).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const updated = d?.updated && new Date(d.updated).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const title: T3 = askedCrop && d ? [`${cropName} price`, `${cropName} ధర`, `${cropName} ಬೆಲೆ`]
    : d && (d.crop.price === null || d.crop.date !== todayIST()) ? ["Market prices", "మార్కెట్ ధరలు", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು"]
    : d?.basket ? ["Vegetable prices today", "ఈరోజు కూరగాయల ధరలు", "ಇಂದಿನ ತರಕಾರಿ ಬೆಲೆ"] : ["Today's market prices", "ఈరోజు మార్కెట్ ధరలు", "ಇಂದಿನ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ"];
  const place = d && (d.market.rythu ? market : say([`${market} market`, `${market} మార్కెట్`, `${market} ಮಾರುಕಟ್ಟೆ`]));
  const c = d && d.crop.price !== null ? d.crop : null;
  const line = d ? [place, updated ? say([`updated ${day(updated)}, ${time}`, `తాజా: ${day(updated)}, ${time}`, `ಹೊಸದು: ${day(updated)}, ${time}`]) : ""].filter(Boolean).join(" · ") : " ";
  const basket = !askedCrop && d?.basket;
  const cheaper = d?.crops.filter((x) => x.change !== null && x.change < 0).sort((a, b) => a.change! - b.change!).slice(0, 3) ?? [];
  const others = d?.crops.filter((x) => basket || x.slug !== d.crop.slug) ?? [];
  const standIn = d && !askedMarket && !d.market.own;
  const viewed = !q.isPlaceholderData && d ? d.market.market + "/" + d.crop.slug : "";
  useEffect(() => {
    if (!viewed) return;
    trackTap("market-open");
    if (!c) trackTap("market-missing");
    if (standIn) trackTap("market-nearby");
  }, [viewed, !!c, standIn]);
  const basis = c?.basis === "midpoint" ? say(["Middle of the day's range", "తక్కువ, ఎక్కువ ధరల మధ్య", "ಕಡಿಮೆ, ಹೆಚ್ಚಿನ ಬೆಲೆಯ ಮಧ್ಯ"])
    : c?.basis === "average" ? say(["Average of the most common prices", "ఎక్కువగా పలికిన ధరల సగటు", "ಹೆಚ್ಚು ಮಾರಾಟವಾದ ಬೆಲೆಗಳ ಸರಾಸರಿ"])
    : c?.basis === "modal" ? say(["Most common price", "ఎక్కువగా పలికిన ధర", "ಹೆಚ್ಚು ಮಾರಾಟವಾದ ಬೆಲೆ"])
    : say(["Price reported", "నమోదైన ధర", "ವರದಿಯಾದ ಬೆಲೆ"]);

  return <>
    <TownPageTop title={say(title)} line={line} art={<span className="market-art" aria-hidden="true">{basket ? "🧺" : d?.crop.icon ?? "🍅"}</span>}>
      {q.isError && !d && <div className="panel"><LoadFailed again={() => void q.refetch()} /></div>}
      {!d && !q.isError && <div className="skeleton min-h-72" aria-busy="true" />}
      {d && basket && <div className="price-big" data-testid="basket">
        <div className="price-head"><h2>🧺 {say([`A basket of ${basket.crops.length} vegetables`, `${basket.crops.length} కూరగాయల సంచి`, `${basket.crops.length} ತರಕಾರಿಗಳ ಚೀಲ`])}</h2>
          {basket.last_week ? <Change pct={Math.round(((basket.total - basket.last_week) / basket.last_week) * 100)} /> : null}</div>
        <p className="price-num">{inr(basket.total)} <small>{say(["for 1 kg each", "ఒక్కోటి 1 కిలో", "ತಲಾ 1 ಕೆಜಿ"])}</small></p>
        <p className="quote-detail">{c && day(c.date)} · {say(d.market.rythu ? ["Farmers’ market", "రైతు బజారు", "ರೈತ ಮಾರುಕಟ್ಟೆ"] : ["Wholesale", "టోకు", "ಸಗಟು"])}</p>
        <p>{basket.crops.map((x) => say(d.crops.find((y) => y.slug === x)!.name)).join(", ")}</p>
        {basket.last_week ? <p>{say([`Last week ${inr(basket.last_week)}`, `గత వారం ${inr(basket.last_week)}`, `ಕಳೆದ ವಾರ ${inr(basket.last_week)}`])}</p> : null}
      </div>}
      {d && !basket && c && <div className="price-big" data-testid="price-big">
        <div className="price-head"><h2>{c.icon} {cropName}</h2>{c.before && <Change pct={c.before.pct} />}</div>
        <p className="price-num">{inr(c.price)} <small>{say(PER[c.unit])}</small></p>
        <p className="quote-detail">{basis} · {day(c.date)} · {say(d.market.rythu ? ["Farmers’ market", "రైతు బజారు", "ರೈತ ಮಾರುಕಟ್ಟೆ"] : ["Wholesale", "టోకు", "ಸಗಟು"])}</p>
        <p>{c.high > c.low && say([`Lots sold from ${inr(c.low)} to ${inr(c.high)}. `, `${inr(c.low)} నుంచి ${inr(c.high)} వరకు పలికింది. `, `${inr(c.low)} ರಿಂದ ${inr(c.high)} ವರೆಗೆ ಮಾರಾಟವಾಯಿತು. `])}
          {c.before && say([`It was ${inr(c.before.price)} on ${day(c.before.date)}.`, `${day(c.before.date)} న ${inr(c.before.price)}.`, `${day(c.before.date)} ರಂದು ${inr(c.before.price)}.`])}</p>
        {!!d.earlier?.length && <div className="range-days">{[30, 90].map((n) =>
          <button key={n} type="button" aria-pressed={days === n} onClick={() => setLong(n === 90)}>{say([`${n} days`, `${n} రోజులు`, `${n} ದಿನಗಳು`])}</button>)}</div>}
        {history.length > 1 ? <Line key={viewed + days} days={history} locale={locale} label={say([`${cropName}: reported prices over the last ${days} days`, `${cropName}: గత ${days} రోజుల మార్కెట్ ధరలు`, `${cropName}: ಕಳೆದ ${days} ದಿನಗಳ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ`])} />
          : <p className="price-soon">📈 {say(["The chart begins with the next market day's price.", "తదుపరి మార్కెట్ రోజు ధరతో చార్ట్ మొదలవుతుంది.", "ಮುಂದಿನ ಮಾರುಕಟ್ಟೆ ದಿನದ ಬೆಲೆಯೊಂದಿಗೆ ಚಾರ್ಟ್ ಆರಂಭವಾಗುತ್ತದೆ."])}</p>}
      </div>}
      {d && !basket && !c && <div className="price-big" data-testid="price-none">
        <h2>{d.crops.length ? say([`${cropName}: no price in the last ${d.days} days`, `${cropName}: గత ${days} రోజుల్లో ధర రాలేదు`, `${cropName}: ಕಳೆದ ${days} ದಿನಗಳಲ್ಲಿ ಬೆಲೆ ಬಂದಿಲ್ಲ`])
          : say([`${place} has not sent any prices yet`, `${place} నుంచి ఇంకా ధరలు రాలేదు`, `${place}: ಇನ್ನೂ ಬೆಲೆ ಬಂದಿಲ್ಲ`])}</h2>
        <p>{say(["We show a price only when the market reports one. See the others below.", "మార్కెట్ ధర చెప్పినప్పుడే చూపిస్తాం. మిగతావి కింద చూడండి.", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ತಿಳಿಸಿದಾಗ ಮಾತ್ರ ತೋರಿಸುತ್ತೇವೆ. ಉಳಿದವು ಕೆಳಗಿವೆ."])}</p>
      </div>}
    </TownPageTop>

    {d && <div className="wrap page-body" aria-busy={q.isPlaceholderData || undefined}>
      {standIn && <p className="market-note" role="note">{say([
        `${d.town_market.name[0]} market is not sending prices now. These are from ${market}, ${d.market.km} km by road.`,
        `${say(d.town_market.name)} మార్కెట్ నుంచి ఇప్పుడు ధరలు రావడం లేదు. ఇవి ${market} ధరలు, రోడ్డు మార్గంలో ${d.market.km} కి.మీ.`,
        `${say(d.town_market.name)} ಮಾರುಕಟ್ಟೆಯಿಂದ ಈಗ ಬೆಲೆ ಬರುತ್ತಿಲ್ಲ. ಇವು ${market} ಬೆಲೆಗಳು, ರಸ್ತೆಯಲ್ಲಿ ${d.market.km} ಕಿ.ಮೀ.`])}</p>}
      {d.crops.length > 1 && <nav className="crop-chips" aria-label={t("price.crops")}>{d.crops.map((x) => {
        const to = address(x.slug, askedMarket);
        return <a key={x.slug} href={townPath(to)} aria-current={!basket && x.slug === d.crop.slug ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(to); }}>{say(x.name)}</a>;
      })}</nav>}
      {basket && <BasketEditor key={d.market.market + c?.date} d={d} />}
      {!basket && <SavedRates d={d} />}
      {!basket && c && !!d.lots?.length && <details className="page-part lots"><summary>{say(["Variety and grade", "రకం, గ్రేడ్", "ತಳಿ ಮತ್ತು ದರ್ಜೆ"])} · {day(c.date)}</summary>
        {d.lots.map((lot) => <div key={lot.variety + "/" + lot.grade}>
          <b>{lot.variety} · {lot.grade}</b>
          <p>{market} · {inr(lot.price)}{say(PER_SHORT[c.unit])}</p>
          {lot.peers.map((p) => <p key={p.name[0]}>{say(p.name)} · {inr(p.price)}{say(PER_SHORT[c.unit])}</p>)}
        </div>)}</details>}
      {c && !basket && <div className="price-share-row">
        <ShareButton small={false} path={address(d.crop.slug, d.market.market)}
          text={t("price.shareText", { c: cropName, m: market, d: shortDate(c.date, locale), p: `${inr(c.price)}${say(PER_SHORT[c.unit])}`, r: `${inr(c.low)}–${inr(c.high)}` })} /></div>}

      {!basket && d.side.length > 1 && <section className="page-part" aria-labelledby="side-h" data-testid="side">
        <h2 id="side-h">{say([`Compare ${cropName.toLowerCase()} prices`, `${cropName} ధర ఎక్కడ బాగుంది?`, `${cropName} ಬೆಲೆ ಎಲ್ಲಿ ಚೆನ್ನಾಗಿದೆ?`])}</h2>
        <p className="muted">{say(["Markets nearby, highest price first", "దగ్గరి మార్కెట్లు, ఎక్కువ ధర ముందు", "ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳು, ಹೆಚ್ಚಿನ ಬೆಲೆ ಮೊದಲು"])}</p>
        <ul className="side-list">{d.side.map((x) => {
          const to = toMarket(x.market);
          return <li key={x.market}><a href={townPath(to)} onClick={(e) => { e.preventDefault(); go(to); }}>
            <span className="price-head"><b>{say(x.name)}</b><strong>{inr(x.price)}<small>{say(PER_SHORT[d.crop.unit])}</small></strong></span>
            <i aria-hidden="true"><span style={{ width: `${(x.price / d.side[0].price) * 100}%` }} /></i>
            <small>{[x.own ? say(["Your market", "మీ మార్కెట్", "ನಿಮ್ಮ ಮಾರುಕಟ್ಟೆ"]) : x.km ? say([`${x.km} km by road`, `రోడ్డు మార్గంలో ${x.km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ${x.km} ಕಿ.ಮೀ.`]) : "", day(x.date)].filter(Boolean).join(" · ")}</small></a></li>;
        })}</ul>
      </section>}

      {!basket && c && <Load key={c.unit} crop={d.crop} price={c.price} market={market} date={day(c.date)} />}

      {others.length > 0 && <section className="page-part" id="week" aria-labelledby="crops-h" data-testid="all-crops">
        <h2 id="crops-h">{basket ? say(["Each vegetable and crop", "ఒక్కో కూరగాయ, పంట", "ಪ್ರತಿ ತರಕಾರಿ, ಬೆಳೆ"]) : say(["Other crops here", "ఇక్కడి ఇతర పంటలు", "ಇಲ್ಲಿನ ಇತರ ಬೆಳೆಗಳು"])}</h2>
        {others.some((x) => x.change !== null) && <p className="muted">{say(["Change of this week's average against last week", "ఈ వారం సగటు, గత వారంతో పోలిక", "ಈ ವಾರದ ಸರಾಸರಿ, ಕಳೆದ ವಾರಕ್ಕೆ ಹೋಲಿಸಿ"])}</p>}
        <ul className="crop-cards">{others.map((x) => {
          const to = address(x.slug, askedMarket);
          return <li key={x.slug}><a href={townPath(to)} onClick={(e) => { e.preventDefault(); go(to); }}>
            <span aria-hidden="true">{x.icon}</span><b>{say(x.name)}</b><strong>{inr(x.price)}<small>{say(PER_SHORT[x.unit])}</small></strong>
            <small>{day(x.date)}</small>{x.change !== null && <Change pct={x.change} />}</a></li>;
        })}</ul>
      </section>}

      {basket && cheaper.length > 0 && <section className="page-part page-dark" aria-labelledby="cheap-h"><h2 id="cheap-h">{say(["Cheaper than last week", "గత వారం కంటే తక్కువ", "ಕಳೆದ ವಾರಕ್ಕಿಂತ ಅಗ್ಗ"])}</h2>
        <dl className="market-facts">{cheaper.map((x) => <div key={x.slug}><dt>{x.icon} {say(x.name)}</dt><dd>▼ {Math.abs(x.change!)}%</dd></div>)}</dl></section>}
      {!basket && history.length > 1 && high && low && <section className="page-part page-dark" aria-labelledby="know-h"><h2 id="know-h">{say(["Good to know", "తెలుసుకోండి", "ತಿಳಿದಿರಲಿ"])}</h2>
        <dl className="market-facts">
          <div><dt>📈 {say([`Highest in ${days} days`, `${days} రోజుల్లో ఎక్కువ`, `${days} ದಿನಗಳಲ್ಲಿ ಹೆಚ್ಚು`])}</dt><dd>{inr(high.price)} · {day(high.date)}</dd></div>
          <div><dt>📉 {say([`Lowest in ${days} days`, `${days} రోజుల్లో తక్కువ`, `${days} ದಿನಗಳಲ್ಲಿ ಕಡಿಮೆ`])}</dt><dd>{inr(low.price)} · {day(low.date)}</dd></div>
          <div><dt>📅 {say(["Days with a price", "ధర వచ్చిన రోజులు", "ಬೆಲೆ ಬಂದ ದಿನಗಳು"])}</dt><dd>{say([`${history.length} of ${days}`, `${days}లో ${history.length}`, `${days}ರಲ್ಲಿ ${history.length}`])}</dd></div>
        </dl></section>}

      <section className="page-part send-prices" aria-labelledby="send-h"><h2 id="send-h">{say(["Send these prices to family", "ఈ ధరలు ఇంటివాళ్లకు పంపండి", "ಈ ಬೆಲೆಗಳನ್ನು ಮನೆಯವರಿಗೆ ಕಳುಹಿಸಿ"])}</h2>
        <PriceCardButton key={d.market.market} market={d.market.market} />
        {!q.isPlaceholderData && <PriceSheet key={viewed} d={d} />}</section>

      <Link className="tell-card" to={`/alerts?${new URLSearchParams({ market: d.market.market, crop: d.crop.slug, ...(!c ? { first: "1" } : {}) })}#price-alerts`}><span aria-hidden="true">🔔</span>
        <span><b>{say(["Tell me when the price moves", "ధర మారితే నాకు చెప్పండి", "ಬೆಲೆ ಬದಲಾದರೆ ತಿಳಿಸಿ"])}</b>
          <small>{say(["Choose a crop and a price. The alert comes to this phone.", "పంట, ధర ఎంచుకోండి. ఈ ఫోన్‌కు అలర్ట్ వస్తుంది.", "ಬೆಳೆ, ಬೆಲೆ ಆರಿಸಿ. ಈ ಫೋನಿಗೆ ಸೂಚನೆ ಬರುತ್ತದೆ."])}</small></span><b aria-hidden="true">→</b></Link>

      <Picker d={d} href={(m) => townPath(toMarket(m))} go={(m) => go(toMarket(m))} />

      {!basket && d.line.length > 0 && <details className="page-part"><summary>{t("price.table")}</summary>
        <table className="price-table"><thead><tr><th>{t("price.date")}</th><th>{cropName}, {say(PER[d.crop.unit])}</th></tr></thead>
          <tbody>{[...history].reverse().map((x) => <tr key={x.date}><td>{shortDate(x.date, locale)}</td><td>{inr(x.price)}</td></tr>)}</tbody></table></details>}
      <p className="small muted page-part" data-testid="price-source">{d.from_government || !c
        ? say(["Prices are from the government's Agmarknet reports, usually once a market day.", "ధరలు ప్రభుత్వ అగ్‌మార్క్‌నెట్ నివేదికల నుంచి, సాధారణంగా మార్కెట్ రోజుకు ఒకసారి.", "ಬೆಲೆಗಳು ಸರ್ಕಾರದ ಅಗ್‌ಮಾರ್ಕ್‌ನೆಟ್ ವರದಿಗಳಿಂದ, ಸಾಮಾನ್ಯವಾಗಿ ಮಾರುಕಟ್ಟೆ ದಿನಕ್ಕೊಮ್ಮೆ."])
        : say(["Prices are entered by our editors from the market committee's daily rates.", "మార్కెట్ కమిటీ రోజువారీ ధరల నుంచి మా ఎడిటర్లు నమోదు చేసినవి.", "ಮಾರುಕಟ್ಟೆ ಸಮಿತಿಯ ದಿನದ ದರಗಳಿಂದ ನಮ್ಮ ಸಂಪಾದಕರು ದಾಖಲಿಸಿದವು."])}
        {d.from_government && <>{" "}<a href="https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi"
          target="_blank" rel="noopener noreferrer">Agmarknet · data.gov.in</a></>}
        {" "}{d.market.rythu ? say(["This is a farmers' market, where growers sell to households.", "ఇది రైతు బజారు, రైతులు నేరుగా అమ్మే చోటు.", "ಇದು ರೈತರು ನೇರವಾಗಿ ಮಾರುವ ಮಾರುಕಟ್ಟೆ."])
          : say(["These are wholesale prices. Local shop prices may differ.", "ఇవి హోల్‌సేల్ ధరలు; దుకాణాల్లో ఎక్కువ ఉంటాయి.", "ಇವು ಸಗಟು ಬೆಲೆಗಳು; ಅಂಗಡಿಗಳಲ್ಲಿ ಹೆಚ್ಚು."])}
        {" "}{say(["Check at the market before you sell. A market without a price says so: we never fill in a guess.", "అమ్మే ముందు మార్కెట్‌లో కనుక్కోండి. ధర రాని చోట ఆ మాటే చెబుతాం, ఊహించి రాయం.", "ಮಾರುವ ಮೊದಲು ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಕೇಳಿ. ಬೆಲೆ ಬಾರದಿದ್ದರೆ ಹಾಗೆಂದೇ ಹೇಳುತ್ತೇವೆ, ಊಹಿಸಿ ಬರೆಯುವುದಿಲ್ಲ."])}</p>
    </div>}
  </>;
}
