import { useEffect, useRef } from "react";
import { trackTap } from "../components/shareCount";
import { Img } from "../components/lowData";
import { PaidLabel } from "../components/Paid";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { AdSlot } from "../components/AdSlot";
import { AreaBar, useAreas, useMyArea } from "../components/AreaBar";
import { ReportButton, ShareButton } from "../components/Share";
import { StoryButton } from "../components/StoryCard";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { formatDate, telHref, useTitle } from "../util";
import {
  FACING, FOR, KINDS, SAFETY, countCall, kindOf, perUnit, priceWords, sizeText, useT3,
  ListingCard, PosterBadge, PriceLine, inr, type Deal, type Kind, type Listing,
} from "../components/propertyKit";

/* Property: houses, plots, land and shops for sale; houses, rooms, PGs and shops to rent.
   /property (everything), /rentals (to rent) and /plots (house sites for sale) are the same page with a
   different starting filter, so each can be found on Google by what people search for. */

interface Prices { highlight_rent?: number; highlight_sale?: number; property_dealer?: number; upi_id?: string | null }

export function PropertyList({ start = "all" }: { start?: "all" | "rent" | "plots" }) {
  const tr = useT3();
  const { pick } = useLang();
  const { town } = useOoru();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const deal = (sp.get("deal") as Deal | null) ?? (start === "rent" ? "rent" : start === "plots" ? "sale" : null);
  const kind = (sp.get("kind") as Kind | null) ?? (start === "plots" && !sp.get("deal") ? "plot" : null);
  const sort = sp.get("sort") ?? "new";
  const [area] = useMyArea();
  const areas = useAreas();
  const name = pick(town.name_en, town.name_te);
  const title = start === "rent" ? tr([`Houses, rooms and PGs to rent in ${town.name_en}`, `${town.name_te}లో అద్దెకు ఇళ్లు, గదులు`, `${town.name_te}ನಲ್ಲಿ ಬಾಡಿಗೆಗೆ ಮನೆ, ಕೊಠಡಿ`])
    : start === "plots" ? tr([`Plots for sale in ${town.name_en}`, `${town.name_te}లో అమ్మకానికి ఇంటి స్థలాలు`, `${town.name_te}ನಲ್ಲಿ ಮಾರಾಟಕ್ಕೆ ನಿವೇಶನಗಳು`])
      : tr([`Property in ${town.name_en}`, `${town.name_te}లో ఇళ్లు, స్థలాలు`, `${town.name_te}ನಲ್ಲಿ ಆಸ್ತಿ`]);
  useTitle(title);
  const q = useQuery({
    queryKey: ["property", deal, kind, sort, area],
    queryFn: () => request<Listing[]>("/property", { params: { deal: deal ?? undefined, kind: kind ?? undefined, sort, area: area || undefined } }),
  });
  const countedEmpty = useRef(false);
  useEffect(() => {
    if (start === "rent" && deal === "rent" && q.isSuccess && !q.data.length && !countedEmpty.current) {
      countedEmpty.current = true;
      trackTap("rentals-empty");
    }
  }, [start, deal, q.isSuccess, q.data]);
  const set = (next: { deal?: Deal | null; kind?: Kind | null; sort?: string }) => {
    const d = next.deal !== undefined ? next.deal : deal;
    const k = next.kind !== undefined ? next.kind : kind;
    const params: Record<string, string> = {};
    if (d) params.deal = d;
    if (k) params.kind = k;
    const s = next.sort ?? sort;
    if (s !== "new") params.sort = s;
    // Leaving the page's own filter goes to the general page, so the address always says what's shown.
    if (start !== "all" && (d !== (start === "rent" ? "rent" : "sale") || (start === "plots" && k !== "plot"))) {
      nav({ pathname: "/property", search: new URLSearchParams(params).toString() });
      return;
    }
    setSp(params, { replace: true });
  };
  const kinds = KINDS.filter((x) => x.deals.length && (!deal || x.deals.includes(deal)));
  const postTo = `/property/post${deal ? `?deal=${deal}${kind && kind !== "other" ? `&kind=${kind}` : ""}` : ""}`;
  return (
    <div className="wrap" style={{ maxWidth: 1100 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{tr(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link>
        {start !== "all" && <> / <Link to="/property">{tr(["Property", "ఆస్తులు", "ಆಸ್ತಿ"])}</Link></>} / {title}</nav>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>🏠 {title}</h1>
        <div className="btn-row"><Link className="btn" to={postTo}>➕ {tr(["Post free", "ఉచితంగా పెట్టండి", "ಉಚಿತವಾಗಿ ಹಾಕಿ"])}</Link>
          <Link className="btn btn-quiet" to="/property/manage">{tr(["My listing", "నా ప్రకటన", "ನನ್ನ ಜಾಹೀರಾತು"])}</Link></div>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>{deal === "rent" ? tr([
        `Homes, rooms, PGs and shops for rent in ${name}.`,
        `${name}లో అద్దెకు ఇళ్లు, గదులు, పీజీలు, దుకాణాలు.`,
        `${name}ನಲ್ಲಿ ಬಾಡಿಗೆಗೆ ಮನೆಗಳು, ಕೊಠಡಿಗಳು, ಪಿಜಿಗಳು ಮತ್ತು ಅಂಗಡಿಗಳು.`,
      ]) : tr([`Houses, plots, land and shops in and around ${town.name_en}, with price, size, photos and the owner's number.`,
        `${name} చుట్టుపక్కల ఇళ్లు, స్థలాలు, భూములు, దుకాణాలు: ధర, కొలత, ఫోటోలు, యజమాని నంబర్‌తో.`,
        `${name} ಸುತ್ತಮುತ್ತ ಮನೆ, ನಿವೇಶನ, ಭೂಮಿ, ಅಂಗಡಿ: ಬೆಲೆ, ಅಳತೆ, ಫೋಟೋ, ಮಾಲೀಕರ ಸಂಖ್ಯೆಯೊಂದಿಗೆ.`])}</p>

      <div className="prop-tabs" role="group" aria-label={tr(["Buy or rent", "కొనడం / అద్దె", "ಖರೀದಿ / ಬಾಡಿಗೆ"])}>
        <button type="button" aria-pressed={!deal} onClick={() => set({ deal: null, kind: null })}>{tr(["All", "అన్నీ", "ಎಲ್ಲಾ"])}</button>
        <button type="button" aria-pressed={deal === "sale"} onClick={() => set({ deal: "sale", kind: kind && kindOf(kind).deals.includes("sale") ? kind : null })}>
          🏷️ {tr(["Buy", "కొనడానికి", "ಖರೀದಿ"])}</button>
        <button type="button" aria-pressed={deal === "rent"} onClick={() => set({ deal: "rent", kind: kind && kindOf(kind).deals.includes("rent") ? kind : null })}>
          🔑 {tr(["Rent", "అద్దెకు", "ಬಾಡಿಗೆ"])}</button>
      </div>
      <div className="chips-scroll" role="group" aria-label={tr(["Type", "రకం", "ಬಗೆ"])}>
        <button type="button" className="chip" aria-pressed={!kind} onClick={() => set({ kind: null })}>{tr(["Everything", "అన్నీ", "ಎಲ್ಲಾ"])}</button>
        {kinds.map((x) => <button key={x.k} type="button" className="chip" aria-pressed={kind === x.k} onClick={() => set({ kind: x.k })}>{x.icon} {tr(x.label)}</button>)}
        <label className="prop-sort"><span className="sr-only">{tr(["Sort", "క్రమం", "ಕ್ರಮ"])}</span>
          <select value={sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="new">{tr(["Newest first", "కొత్తవి ముందు", "ಹೊಸದು ಮೊದಲು"])}</option>
            <option value="low">{tr(["Price: low to high", "ధర: తక్కువ నుంచి", "ಬೆಲೆ: ಕಡಿಮೆಯಿಂದ"])}</option>
            <option value="high">{tr(["Price: high to low", "ధర: ఎక్కువ నుంచి", "ಬೆಲೆ: ಹೆಚ್ಚಿನಿಂದ"])}</option>
          </select></label>
      </div>
      <AreaBar share="/property" />
      <AdSlot placement="property" />

      {q.isLoading && <div className="prop-grid" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 320, borderRadius: 24 }} />)}</div>}
      {deal === "rent" && areas.length > 0 && <p>
        <Link className="btn btn-quiet" to="/alerts?topic=rentals">
          {tr(["Get rental alerts for my area", "నా ప్రాంతంలో అద్దె అలర్ట్‌లు", "ನನ್ನ ಪ್ರದೇಶದ ಬಾಡಿಗೆ ಸೂಚನೆಗಳು"])}
        </Link>
      </p>}
      {q.data?.length === 0 && (
        <div className="panel panel-mist" style={{ textAlign: "center" }}>
          <p style={{ fontSize: "1.125rem", fontWeight: 600, marginTop: 0 }}>{deal === "rent" ? tr(["0 matching rentals", "సరిపోయే అద్దె ప్రకటనలు ఇంకా లేవు.", "ಹೊಂದುವ ಬಾಡಿಗೆ ಜಾಹೀರಾತುಗಳಿಲ್ಲ."]) : tr(["Nothing here yet.", "ఇక్కడ ఇంకా ఏమీ లేవు.", "ಇಲ್ಲಿ ಇನ್ನೂ ಏನೂ ಇಲ್ಲ."])}</p>
          <p>{deal === "rent" ? tr(["Have a room or home to rent? Add photos and post it free.", "గది లేదా ఇల్లు అద్దెకు ఇస్తున్నారా? ఫోటోలతో ఉచితంగా పెట్టండి.", "ಮನೆ ಅಥವಾ ಕೊಠಡಿ ಬಾಡಿಗೆಗೆ ಇದೆಯೇ? ಫೋಟೋಗಳೊಂದಿಗೆ ಉಚಿತವಾಗಿ ಹಾಕಿ."]) : tr(["Selling a plot, or have a house or room to rent? Post it free, with photos. It's on the site straight away.",
            "స్థలం అమ్ముతున్నారా, ఇల్లు లేదా గది అద్దెకు ఇస్తున్నారా? ఫోటోలతో ఉచితంగా పెట్టండి. వెంటనే సైట్‌లో కనిపిస్తుంది.",
            "ನಿವೇಶನ ಮಾರುತ್ತಿದ್ದೀರಾ, ಮನೆ ಅಥವಾ ಕೊಠಡಿ ಬಾಡಿಗೆಗೆ ಇದೆಯೇ? ಫೋಟೋಗಳೊಂದಿಗೆ ಉಚಿತವಾಗಿ ಹಾಕಿ."])}</p>
          <Link className="btn" to={postTo}>➕ {tr(["Post free", "ఉచితంగా పెట్టండి", "ಉಚಿತವಾಗಿ ಹಾಕಿ"])}</Link>
        </div>)}
      {!!q.data?.length && <div className="prop-grid">{q.data.map((p) => <ListingCard key={p.id} p={p} />)}</div>}
      <p className="notice" role="note" style={{ marginTop: 24 }}>⚠️ {tr(SAFETY)}</p>
      <DealerPromo />
    </div>
  );
}

/** For brokers and layout builders: the paid plan and the banner, with prices from the editors' price list. */
function DealerPromo() {
  const tr = useT3();
  const pr = useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices"), staleTime: 600_000 }).data;
  const month = pr?.property_dealer ?? 699;
  return (
    <section className="prop-dealer" aria-labelledby="dealer-h">
      <div>
        <h2 id="dealer-h">🤝 {tr(["Broker or layout builder?", "బ్రోకర్ లేదా లేఅవుట్ బిల్డరా?", "ದಲ್ಲಾಳಿ ಅಥವಾ ಲೇಔಟ್ ಬಿಲ್ಡರ್?"])}</h2>
        <ul>
          <li>{tr([`Dealer plan, ₹${month} a month: up to 15 listings at a time, your firm's name on each, one private link to post and manage them all, and how many people looked and called.`,
            `డీలర్ ప్లాన్, నెలకు ₹${month}: ఒకేసారి 15 ప్రకటనలు, ప్రతిదానిపై మీ సంస్థ పేరు, అన్నింటినీ పెట్టడానికి ఒకే లింక్, ఎంతమంది చూశారు, కాల్ చేశారు.`,
            `ಡೀಲರ್ ಯೋಜನೆ, ತಿಂಗಳಿಗೆ ₹${month}: ಒಮ್ಮೆಗೆ 15 ಜಾಹೀರಾತುಗಳು, ಪ್ರತಿಯೊಂದರಲ್ಲೂ ನಿಮ್ಮ ಸಂಸ್ಥೆಯ ಹೆಸರು.`])}</li>
          <li>{tr(["New layout? A banner with photos at the top of this page and on the home page, with a report of views and taps.",
            "కొత్త లేఅవుట్? ఈ పేజీ పైన, హోమ్ పేజీలో ఫోటోలతో బ్యానర్, ఎంతమంది చూశారో రిపోర్ట్‌తో.",
            "ಹೊಸ ಲೇಔಟ್? ಈ ಪುಟದ ಮೇಲೆ ಮತ್ತು ಮುಖಪುಟದಲ್ಲಿ ಫೋಟೋಗಳೊಂದಿಗೆ ಬ್ಯಾನರ್."])}</li>
        </ul>
      </div>
      <Link className="btn" to="/advertise">{tr(["Talk to us", "మమ్మల్ని సంప్రదించండి", "ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಿ"])} →</Link>
    </section>
  );
}

export function PropertyDetail() {
  const { id } = useParams();
  const tr = useT3();
  const { pick, lang, locale } = useLang();
  const q = useQuery({ queryKey: ["property-one", id], queryFn: () => request<Listing>(`/property/${id}`), retry: false });
  const p = q.data;
  useTitle(p ? p.title : tr(["Property", "ఆస్తి", "ಆಸ್ತಿ"]));
  if (q.isLoading) return <div className="wrap"><div className="skeleton" style={{ height: 420, borderRadius: 24, marginTop: 24 }} aria-hidden="true" /></div>;
  if (!p) return (
    <div className="wrap" style={{ paddingTop: 32 }}>
      <p className="panel panel-mist">{tr(["This listing isn't on the site any more: it may have been sold, rented out or closed.",
        "ఈ ప్రకటన ఇప్పుడు సైట్‌లో లేదు: అమ్ముడై ఉండవచ్చు, అద్దెకు ఇచ్చేసి ఉండవచ్చు.", "ಈ ಜಾಹೀರಾತು ಈಗ ಸೈಟ್‌ನಲ್ಲಿ ಇಲ್ಲ."])}</p>
      <Link className="btn" to="/property">{tr(["See all property", "అన్ని ఆస్తులు చూడండి", "ಎಲ್ಲಾ ಆಸ್ತಿ ನೋಡಿ"])}</Link>
    </div>);
  const k = kindOf(p.kind);
  const size = sizeText(p, tr);
  const unit = perUnit(p, tr);
  const place = [p.locality, p.town ? pick(p.town.name_en, p.town.name_te) : null].filter(Boolean).join(", ");
  const facts: [string, string][] = [
    [tr(["Type", "రకం", "ಬಗೆ"]), `${k.icon} ${tr(k.label)}`],
    ...(size ? [[tr(["Size", "కొలత", "ಅಳತೆ"]), size] as [string, string]] : []),
    ...(unit ? [[tr(["Works out to", "లెక్కన", "ಲೆಕ್ಕದಲ್ಲಿ"]), unit] as [string, string]] : []),
    ...(p.bedrooms ? [[tr(["Bedrooms", "పడక గదులు", "ಮಲಗುವ ಕೋಣೆ"]), `${p.bedrooms} BHK`] as [string, string]] : []),
    ...(p.facing && FACING[p.facing] ? [[tr(["Facing", "ముఖం", "ಮುಖ"]), tr(FACING[p.facing])] as [string, string]] : []),
    ...(p.deposit_rupees ? [[tr(["Deposit / advance", "డిపాజిట్ / అడ్వాన్స్", "ಠೇವಣಿ"]), inr(p.deposit_rupees)] as [string, string]] : []),
    ...(p.for_whom && FOR[p.for_whom] ? [[tr(["For", "ఎవరికి", "ಯಾರಿಗೆ"]), tr(FOR[p.for_whom])] as [string, string]] : []),
    ...(place ? [[tr(["Where", "ఎక్కడ", "ಎಲ್ಲಿ"]), place] as [string, string]] : []),
    ...(p.approval_note ? [[tr(["Approval (as given by the seller)", "అనుమతి (అమ్మేవారు చెప్పినది)", "ಅನುಮೋದನೆ (ಮಾರಾಟಗಾರರು ನೀಡಿದ್ದು)"]), p.approval_note] as [string, string]] : []),
  ];
  const back = p.deal === "rent" ? "/rentals" : p.kind === "plot" ? "/plots" : "/property?deal=sale";
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{tr(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / <Link to={back}>
        {p.deal === "rent" ? tr(["To rent", "అద్దెకు", "ಬಾಡಿಗೆಗೆ"]) : p.kind === "plot" ? tr(["Plots", "స్థలాలు", "ನಿವೇಶನಗಳು"]) : tr(["For sale", "అమ్మకానికి", "ಮಾರಾಟಕ್ಕೆ"])}</Link> / {p.title}</nav>
      {p.photos.length > 0 && (
        <div className="prop-gallery" tabIndex={0} aria-label={tr(["Photos", "ఫోటోలు", "ಫೋಟೋಗಳು"])}>
          {p.photos.map((ph, i) => (
            <Img key={ph.src} src={ph.variants.at(-1)?.url ?? ph.src} srcSet={ph.variants.map((v) => `${v.url} ${v.width}w`).join(", ") || undefined}
              sizes="(min-width: 1000px) 900px, 92vw" width={ph.width ?? undefined} height={ph.height ?? undefined}
              alt={`${p.title} (${i + 1}/${p.photos.length})`} loading={i ? "lazy" : "eager"} decoding="async" />))}
        </div>)}
      <div className="prop-detail">
        <div>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <span className="tag tag-rent">{p.deal === "rent" ? tr(["To rent", "అద్దెకు", "ಬಾಡಿಗೆಗೆ"]) : tr(["For sale", "అమ్మకానికి", "ಮಾರಾಟಕ್ಕೆ"])}</span>
            <PosterBadge p={p} />
            {p.highlighted && <PaidLabel />}
            {p.resolved_at && <span className="tag">✅ {p.deal === "rent" ? tr(["Rented out", "అద్దెకు ఇచ్చేశారు", "ಬಾಡಿಗೆಗೆ ಹೋಗಿದೆ"]) : tr(["Sold", "అమ్ముడైంది", "ಮಾರಾಟವಾಗಿದೆ"])}</span>}
          </div>
          <h1 style={{ marginTop: 0 }}>{p.title}</h1>
          <PriceLine p={p} big />
          {p.deal === "sale" && p.price_rupees >= 1_00_000 && <p className="small muted" style={{ margin: "4px 0 0" }}>{inr(p.price_rupees)}</p>}
          <dl className="prop-facts">{facts.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
          <h2 style={{ fontSize: "1.125rem" }}>{tr(["Details", "వివరాలు", "ವಿವರಗಳು"])}</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{p.description}</p>
          <p className="small muted">{p.published_at && <>{tr(["Posted", "పెట్టిన తేదీ", "ಹಾಕಿದ ದಿನ"])} {formatDate(p.published_at.slice(0, 10), locale)} · </>}
            {tr(["Shown until", "చూపించేది", "ತೋರಿಸುವುದು"])} {formatDate(p.expires_on, locale)}</p>
        </div>
        <aside className="prop-contact" aria-label={tr(["Contact", "సంప్రదించండి", "ಸಂಪರ್ಕಿಸಿ"])}>
          <p className="prop-contact-name">{p.dealer ? (p.dealer.firm || p.dealer.name) : p.contact_name}</p>
          {p.dealer?.firm && <p className="small muted" style={{ marginTop: -6 }}>{p.dealer.name}</p>}
          {!p.resolved_at ? <>
            <a className="btn" href={telHref(p.contact_phone)} onClick={() => countCall(p.id)}>📞 {tr(["Call", "కాల్ చేయండి", "ಕರೆ ಮಾಡಿ"])} {p.contact_phone}</a>
            <a className="btn btn-whatsapp" target="_blank" rel="noopener noreferrer" onClick={() => countCall(p.id)}
              href={`https://wa.me/91${p.contact_phone}?text=${encodeURIComponent(lang === "te" ? `నమస్తే, మన ఊరులో మీ ప్రకటన చూశాను: ${p.title}` : `Hello, I saw your listing on Mana Ooru: ${p.title}`)}`}>
              WhatsApp</a></> : <p className="muted">{tr(["No longer available.", "ఇప్పుడు అందుబాటులో లేదు.", "ಈಗ ಲಭ್ಯವಿಲ್ಲ."])}</p>}
          <p className="notice small" role="note" style={{ margin: 0 }}>⚠️ {tr(SAFETY)}</p>
          <div className="post-actions">
            <ShareButton text={`${k.icon} ${p.title} · ${p.deal === "rent" ? inr(p.price_rupees) : priceWords(p.price_rupees, lang)}`} path={`/property/${p.id}`} />
            <ReportButton kind="property" id={p.id} author={p.author} name={p.contact_name} />
          </div>
          {!p.resolved_at && <StoryButton small file={`property-${p.id}`} make={() => ({
            eyebrow: `${k.icon} ${p.deal === "rent" ? tr(["To rent", "అద్దెకు", "ಬಾಡಿಗೆಗೆ"]) : tr(["For sale", "అమ్మకానికి", "ಮಾರಾಟಕ್ಕೆ"])} · ${tr(k.label)}`,
            title: p.title,
            big: p.deal === "rent" ? `${inr(p.price_rupees)} ${tr(["a month", "నెలకు", "ತಿಂಗಳಿಗೆ"])}` : priceWords(p.price_rupees, lang),
            lines: [size, unit, place].filter((x): x is string => !!x),
            photo: p.photos[0] ? (p.photos[0].variants.at(-1)?.url ?? p.photos[0].src) : null,
            path: `/property/${p.id}`,
            note: tr(["Details and the owner's number on Mana Ooru", "వివరాలు, యజమాని నంబర్ మన ఊరులో", "ವಿವರ ಮತ್ತು ಮಾಲೀಕರ ಸಂಖ್ಯೆ ಮನ ಊರಿನಲ್ಲಿ"]),
          })} />}
        </aside>
      </div>
    </div>
  );
}


/** /rentals and /plots: the same page, starting on rentals or on plots for sale. */
export const Rentals = () => <PropertyList start="rent" />;
export const Plots = () => <PropertyList start="plots" />;
