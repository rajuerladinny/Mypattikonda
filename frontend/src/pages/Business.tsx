import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { trackTap } from "../components/Promo";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, todayIST, useTitle } from "../util";

/* Milestone 3: offers from shops, the "Grow your business" price page, the offer form on the shop
   owner's private page, and the offers box on a shop's own page. */

export interface Prices {
  offer_week: number; sponsor_day: number; sponsor_week: number; featured_year: number; wish_highlight: number;
  plan_plus: number; plan_premium: number; highlight_board: number; highlight_job: number;
  highlight_rent?: number; highlight_sale?: number; property_dealer?: number;
  upi_id: string | null; payee: string | null;
}
export interface Offer {
  id: number; title: string; title_te: string | null; details: string | null; starts_on: string; ends_on: string;
  place: { latitude?: number | null; longitude?: number | null; slug: string; name_en: string; name_te: string | null; group: string; category: string; landmark: string | null; phone: string | null; whatsapp: string | null };
}

export const usePrices = () => useQuery({ queryKey: ["site-prices"], queryFn: () => request<Prices>("/site/prices"), staleTime: 10 * 60_000 });

export function shopPath(p: Offer["place"]) {
  if (p.category === "pattikonda-temples") return `/temples/${p.slug}`;
  const prefix: Record<string, string> = { shops: "shops", education: "education", movies: "cinemas", visit: "visit" };
  return `/${prefix[p.group] ?? "places"}/${p.slug}`;
}

const upiLink = (upi: string, payee: string | null, amount: number, note: string) =>
  `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(payee ?? "Mana Ooru")}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;

function OfferCard({ o, showShop = true }: { o: Offer; showShop?: boolean }) {
  const { pick, locale } = useLang();
  const wa = o.place.whatsapp?.replace(/\D/g, "");
  return (
    <li className="relative overflow-hidden rounded-3xl border border-turmeric-200 bg-gradient-to-br from-turmeric-50 via-white to-tomato-50 p-5 shadow-card">
      <span aria-hidden="true" className="absolute -right-5 -top-5 grid size-20 place-items-center rounded-full bg-tomato-600 pr-3 pt-3 text-2xl text-white">%</span>
      {showShop && <Link to={shopPath(o.place)} className="text-sm font-bold uppercase tracking-wide text-tomato-600 no-underline hover:underline">{pick(o.place.name_en, o.place.name_te)}</Link>}
      <h3 className="mt-1 mb-1 pr-12 text-xl leading-snug">{pick(o.title, o.title_te)}</h3>
      {o.details && <p className="mb-2 text-ink-2">{o.details}</p>}
      <p className="mb-3 text-sm text-ink-2">
        🗓️ {pick(`Until ${formatDate(o.ends_on, locale)}`, `${formatDate(o.ends_on, locale)} వరకు`)}
        {showShop && o.place.landmark && <> · 📍 {o.place.landmark}</>}
      </p>
      <div className="btn-row">
        {o.place.phone && <a className="btn btn-small" href={`tel:${o.place.phone.replace(/\s/g, "")}`} onClick={() => trackTap("offer", o.id)}>📞 {pick("Call", "కాల్")}</a>}
        {wa && <a className="btn btn-small btn-whatsapp" onClick={() => trackTap("offer", o.id)} href={`https://wa.me/${wa.length === 10 ? "91" + wa : wa}?text=${encodeURIComponent(`Hi, I saw your offer on Mana Ooru: ${o.title}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        <ShareButton text={`🏷️ ${pick(o.place.name_en, o.place.name_te)}: ${pick(o.title, o.title_te)}`} />
      </div>
    </li>
  );
}

export function Offers() {
  const { pick } = useLang();
  const title = pick("Offers from {town} shops", "{townTe} దుకాణాల ఆఫర్లు");
  useTitle(title);
  const q = useQuery({ queryKey: ["offers"], queryFn: () => request<Offer[]>("/offers") });
  return (
    <div className="wrap" style={{ maxWidth: 960 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Offers", "ఆఫర్లు")}</nav>
      <h1>🏷️ {title}</h1>
      <p className="muted">{pick("Sales, discounts and festival offers from local shops, running now.", "స్థానిక దుకాణాల సేల్స్, డిస్కౌంట్లు, పండుగ ఆఫర్లు — ఇప్పుడు నడుస్తున్నవి.")}</p>
      {q.isLoading && <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />}
      {q.data && q.data.length > 0 && <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">{q.data.map((o) => <OfferCard key={o.id} o={o} />)}</ul>}
      {q.data && q.data.length === 0 && <p className="panel panel-mist">{pick("No offers running right now.", "ప్రస్తుతం ఆఫర్లు లేవు.")}</p>}
      <div className="mt-8 rounded-3xl bg-gradient-to-br from-leaf-700 to-leaf-900 p-6 text-white shadow-card">
        <h2 className="mb-2 text-white">{pick("Have a shop? Put your offer here", "మీకు దుకాణం ఉందా? మీ ఆఫర్ ఇక్కడ పెట్టండి")}</h2>
        <p className="mb-4 text-white/85">{pick("Your offer shows in the live feed on the home page, here, and on your shop page.", "మీ ఆఫర్ హోమ్ పేజీ లైవ్ ఫీడ్‌లో, ఇక్కడ, మీ దుకాణం పేజీలో కనిపిస్తుంది.")}</p>
        <Link to="/advertise" className="btn !border-turmeric-400 !bg-turmeric-400 !text-ink hover:!bg-turmeric-200">{pick("See prices", "ధరలు చూడండి")} →</Link>
      </div>
    </div>
  );
}

/** Current offers of one shop, on its own page. */
export function PlaceOffers({ slug }: { slug: string }) {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["offers", slug], queryFn: () => request<Offer[]>("/offers", { params: { place: slug } }) });
  if (!q.data?.length) return null;
  return (
    <section aria-label={pick("Offers", "ఆఫర్లు")} className="my-4">
      <ul className="m-0 grid list-none gap-3 p-0">{q.data.map((o) => <OfferCard key={o.id} o={o} showShop={false} />)}</ul>
    </section>
  );
}

export function Advertise() {
  const { pick, lang } = useLang();
  const title = pick("Grow your business with {town}", "{townTe}తో మీ వ్యాపారం పెంచుకోండి");
  useTitle(title);
  const kn = lang === "kn";
  const [months, setMonths] = useState(1);
  const p = usePrices().data;
  const rs = (n?: number) => (n == null ? "…" : `₹${n.toLocaleString("en-IN")}`);
  const plans: { icon: string; en: string; te: string; price: string; per_en: string; per_te: string; what_en: string; what_te: string; best?: boolean }[] = [
    { icon: "🏷️", en: "Shop offer", te: "దుకాణ ఆఫర్", price: rs(p?.offer_week), per_en: "per offer, up to a week", per_te: "ఒక ఆఫర్‌కు, వారం వరకు",
      what_en: "Your sale or discount in the live feed on the home page, on the Offers page and on your shop page.", what_te: "మీ సేల్ / డిస్కౌంట్ హోమ్ పేజీ లైవ్ ఫీడ్‌లో, ఆఫర్ల పేజీలో, మీ దుకాణం పేజీలో." },
    { icon: "☀️", en: "Morning card sponsor", te: "ఉదయం కార్డు స్పాన్సర్", price: rs(p?.sponsor_week), per_en: `per week (${rs(p?.sponsor_day)} a day)`, per_te: `వారానికి (రోజుకు ${rs(p?.sponsor_day)})`,
      what_en: "“Sponsored by your shop” on the Good Morning card that people forward to their WhatsApp groups every day.", what_te: "ప్రతి రోజు వాట్సాప్ గ్రూపులకు వెళ్లే శుభోదయం పత్తికొండ కార్డుపై “మీ దుకాణం సమర్పణ”.", best: true },
    { icon: "⭐", en: "Featured shop", te: "ఫీచర్డ్ దుకాణం", price: rs(p?.featured_year), per_en: "per year", per_te: "సంవత్సరానికి",
      what_en: "Your shop shown first in Shop Listings, marked “Sponsored”.", what_te: "షాప్ లిస్టింగ్స్‌లో మీ దుకాణం “ప్రాయోజితం” గుర్తుతో ముందుగా కనిపిస్తుంది." },
    { icon: "🎂", en: "Wish highlight", te: "శుభాకాంక్ష హైలైట్", price: rs(p?.wish_highlight), per_en: "per wish", per_te: "ఒక్కో శుభాకాంక్షకు",
      what_en: "A birthday or wedding wish shown at the top of the Wishes page with a star.", what_te: "పుట్టినరోజు / వివాహ శుభాకాంక్ష శుభాకాంక్షల పేజీలో పైన నక్షత్రంతో." },
  ];
  return (
    <div className="wrap" style={{ maxWidth: 1040 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("Advertise", "ప్రకటనలు")}</nav>
      <h1>📈 {title}</h1>
      <p className="max-w-2xl text-lg text-ink-2">{pick("Choose a listing or promotion for your business in {town}.",
        "{townTe} ప్రజలు ఇక్కడ ధరలు, బస్సులు, వార్తలు చూస్తారు. స్థానిక వ్యాపారాలు కనిపించడానికి సులభమైన, తక్కువ ఖర్చు మార్గాలు.")}</p>
      <ul className="m-0 mt-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((pl) => (
          <li key={pl.en} className={`relative flex flex-col rounded-3xl border bg-white p-5 shadow-card ${pl.best ? "border-turmeric-400 ring-2 ring-turmeric-200" : "border-clay"}`}>
            {pl.best && <span className="absolute -top-3 left-5 rounded-full bg-tomato-600 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-white">{pick("Sponsor", "స్పాన్సర్")}</span>}
            <span aria-hidden="true" className="mb-3 grid size-12 place-items-center rounded-2xl bg-sand text-2xl">{pl.icon}</span>
            <h2 className="mb-1 text-lg">{pick(pl.en, pl.te)}</h2>
            <p className="mb-1 font-display text-3xl font-extrabold text-leaf-700">{pl.price}</p>
            <p className="mb-3 text-sm text-ink-2">{pick(pl.per_en, pl.per_te)}</p>
            <p className="m-0 text-[0.9375rem]">{pick(pl.what_en, pl.what_te)}</p>
          </li>
        ))}
      </ul>
      <section className="mt-10" aria-labelledby="plans-h">
        <h2 id="plans-h">{kn ? "ಅಂಗಡಿಗಳಿಗೆ ಮಾಸಿಕ ಯೋಜನೆಗಳು" : pick("Monthly plans for shops", "దుకాణాలకు నెలవారీ ప్లాన్లు")}</h2>
        <label className="mb-4 flex items-center gap-3">{kn ? "ತಿಂಗಳುಗಳು" : pick("Number of months", "నెలల అంచనా")} <select value={months} onChange={e => setMonths(Number(e.target.value))}>{Array.from({length: 12}, (_, i) => <option key={i} value={i+1}>{i+1}</option>)}</select></label>
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
          {([["plus", p?.plan_plus, ["Shown first in Shop Listings, marked “Sponsored”", "2 offers a month included", "Your own monthly report: page views and calls"],
             ["షాప్ లిస్టింగ్స్‌లో “ప్రాయోజితం” గుర్తుతో ముందుగా", "నెలకు 2 ఆఫర్లు కలిపి", "మీ నెలవారీ నివేదిక: పేజీ వీక్షణలు, కాల్స్"]],
            ["premium", p?.plan_premium, ["Everything in Plus", "4 offers a month included", "Sponsor the morning card one day every month"],
             ["ప్లస్‌లోని అన్నీ", "నెలకు 4 ఆఫర్లు కలిపి", "ప్రతి నెల ఒక రోజు ఉదయం కార్డు స్పాన్సర్"]]] as const).map(([k, price, en, te]) => (
            <li key={k} className={`flex flex-col rounded-3xl border bg-white p-6 shadow-card ${k === "premium" ? "border-leaf-700 ring-2 ring-leaf-100" : "border-clay"}`}>
              <h3 className="m-0 text-xl">{k === "plus" ? pick("Plus", "ప్లస్") : pick("Premium", "ప్రీమియం")}</h3>
              <p className="my-2 font-display text-4xl font-extrabold text-leaf-700">{rs(price)}<span className="text-base font-medium text-ink-2"> / {pick("month", "నెల")}</span></p>
              {price != null && <output className="mb-3">{kn ? "ಅಂದಾಜು ಮೊತ್ತ" : pick("Estimated total", "అంచనా మొత్తం")} · {rs(price * months)}</output>}
              <ul className="m-0 grid gap-1.5 pl-5">{en.map((x, i) => <li key={x}>{kn ? (k === "plus"
                ? ["ಅಂಗಡಿಗಳ ಪಟ್ಟಿಯಲ್ಲಿ ಮೊದಲು, “ಪ್ರಾಯೋಜಿತ” ಗುರುತಿನೊಂದಿಗೆ", "ತಿಂಗಳಿಗೆ 2 ಆಫರ್‌ಗಳು", "ವೀಕ್ಷಣೆ ಮತ್ತು ಕರೆಗಳ ಮಾಸಿಕ ವರದಿ"]
                : ["ಪ್ಲಸ್‌ನ ಎಲ್ಲಾ ಸೌಲಭ್ಯಗಳು", "ತಿಂಗಳಿಗೆ 4 ಆಫರ್‌ಗಳು", "ತಿಂಗಳಿಗೆ ಒಂದು ದಿನ ಬೆಳಗಿನ ಕಾರ್ಡ್ ಪ್ರಾಯೋಜಕತ್ವ"])[i] : pick(x, te[i])}</li>)}</ul>
              <Link className="btn btn-secondary mt-4" to={`/contact?type=other&plan=${k}&months=${months}`}>
                {kn ? "ಬೆಲೆ ವಿಚಾರಿಸಿ" : pick("Request a quote", "ధర అడగండి")} · {k === "plus" ? "Plus" : "Premium"}
              </Link>
            </li>))}
        </ul>
        <p className="mt-4 text-ink-2">★ {pick(`Selling something on the board or hiring? Highlight a board post for ${rs(p?.highlight_board)} (7 days) or a job for ${rs(p?.highlight_job)} (15 days): it stays at the top, marked “Sponsored”.`,
          `బోర్డులో అమ్ముతున్నారా, ఉద్యోగులు కావాలా? బోర్డు పోస్టును ${rs(p?.highlight_board)}కి (7 రోజులు), ఉద్యోగ ప్రకటనను ${rs(p?.highlight_job)}కి (15 రోజులు) హైలైట్ చేయండి: “ప్రాయోజితం” గుర్తుతో పైన ఉంటుంది.`)}</p>
      </section>
      <section className="panel mt-8" aria-labelledby="how-h">
        <h2 id="how-h">{pick("How to book", "ఎలా బుక్ చేయాలి")}</h2>
        <ol className="m-0 grid gap-2 pl-5">
          <li>{pick("Message us through Contact (or WhatsApp) with your shop name and what you'd like.", "మీ దుకాణం పేరు, ఏమి కావాలో కాంటాక్ట్ (లేదా వాట్సాప్) ద్వారా తెలపండి.")}</li>
          <li>{p?.upi_id ? <>{pick("Pay by any UPI app to", "ఏదైనా UPI యాప్‌తో చెల్లించండి:")} <strong>{p.upi_id}</strong>{p.payee && ` (${p.payee})`}.</> : pick("We'll send you the UPI ID to pay.", "చెల్లించడానికి UPI ID పంపుతాం.")}</li>
          <li>{pick("Our editors check the payment and put it live, usually the same day. Already listed? Post offers yourself from your private shop link.",
            "ఎడిటర్లు చెల్లింపు చూసి అదే రోజు ప్రచురిస్తారు. ఇప్పటికే లిస్ట్ అయ్యారా? మీ ప్రైవేట్ దుకాణం లింక్ నుంచి మీరే ఆఫర్లు పెట్టవచ్చు.")}</li>
        </ol>
        <div className="btn-row mt-4">
          <Link className="btn" to="/contact?type=other">{pick("Contact us", "సంప్రదించండి")}</Link>
          <Link className="btn btn-secondary" to="/list-your-shop">{pick("List your shop", "మీ దుకాణం చేర్చండి")}</Link>
          <Link className="btn btn-quiet" to="/offers">{pick("See current offers", "ప్రస్తుత ఆఫర్లు")}</Link>
        </div>
      </section>
    </div>
  );
}

/* ---------- on the shop owner's private page ---------- */

interface OwnerOffer { id: number; title: string; starts_on: string; ends_on: string; status: string; editor_note: string | null }

export function OwnerOffers({ ownerKey }: { ownerKey: string }) {
  const { pick, locale } = useLang();
  const headers = { "X-Owner-Key": ownerKey };
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["owner-offers", ownerKey], queryFn: () => request<{ offers: OwnerOffer[]; prices: Prices;
    plan: { plan: string; offers_per_month: number; offers_left: number } | null }>("/owner/offers", { headers }) });
  const today = todayIST();
  const week = new Date(Date.now() + 6 * 86400_000 + 5.5 * 3600_000).toISOString().slice(0, 10);
  const [f, setF] = useState({ title: "", title_te: "", details: "", starts_on: today, ends_on: week, payment_ref: "" });
  const send = useMutation({
    mutationFn: () => request("/owner/offers", { headers, body: { ...f, title_te: f.title_te || null, details: f.details || null, payment_ref: f.payment_ref || null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["owner-offers"] }); setF({ ...f, title: "", title_te: "", details: "", payment_ref: "" }); },
  });
  const pr = q.data?.prices;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const STATUS: Record<string, [string, string]> = { draft: ["Waiting for editor", "ఎడిటర్ పరిశీలనలో"], published: ["Live", "ప్రచురితం"], archived: ["Ended / not published", "ముగిసింది / ప్రచురించలేదు"] };
  return (
    <section className="panel mt-8" aria-labelledby="oo-h">
      <h2 id="oo-h">🏷️ {pick("Post an offer", "ఆఫర్ పెట్టండి")}</h2>
      <p className="text-ink-2">{pick("A sale, discount or festival offer. It shows in the live feed on the home page, on the Offers page and on your shop page.",
        "సేల్, డిస్కౌంట్ లేదా పండుగ ఆఫర్. ఇది హోమ్ పేజీ లైవ్ ఫీడ్‌లో, ఆఫర్ల పేజీలో, మీ దుకాణం పేజీలో కనిపిస్తుంది.")}</p>
      {q.data?.plan && (
        <p className="success">✅ {pick(`Your ${q.data.plan.plan === "premium" ? "Premium" : "Plus"} plan includes ${q.data.plan.offers_per_month} offers a month: ${q.data.plan.offers_left} left this month, no payment needed.`,
          `మీ ప్లాన్‌లో నెలకు ${q.data.plan.offers_per_month} ఆఫర్లు: ఈ నెల ఇంకా ${q.data.plan.offers_left} మిగిలాయి, చెల్లింపు అవసరం లేదు.`)}</p>
      )}
      {pr && !(q.data?.plan && q.data.plan.offers_left > 0) && (
        <p className="notice">
          {pick(`Price: ₹${pr.offer_week} per offer (up to a week).`, `ధర: ఒక ఆఫర్‌కు ₹${pr.offer_week} (వారం వరకు).`)}{" "}
          {pr.upi_id && <>{pick("Pay by UPI to", "UPI తో చెల్లించండి:")} <strong>{pr.upi_id}</strong> · <a href={upiLink(pr.upi_id, pr.payee, pr.offer_week, "Shop offer")}>{pick("Open UPI app", "UPI యాప్ తెరవండి")}</a>, {pick("then type the reference number below.", "తర్వాత రిఫరెన్స్ నంబర్ క్రింద రాయండి.")}</>}
        </p>
      )}
      <form className="form" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <div className="field"><label htmlFor="of-t">{pick("Offer (English)", "ఆఫర్ (ఇంగ్లీష్)")}</label>
          <input id="of-t" className="input" required minLength={5} maxLength={120} value={f.title} onChange={set("title")} placeholder={pick("e.g. Diwali sale: 20% off all sarees", "ఉదా: Diwali sale: 20% off all sarees")} /></div>
        <div className="field"><label htmlFor="of-te">{pick("Offer in Telugu (optional)", "తెలుగులో ఆఫర్ (ఐచ్ఛికం)")}</label>
          <input id="of-te" className="input" maxLength={160} value={f.title_te} onChange={set("title_te")} placeholder="ఉదా: దీపావళి సేల్: అన్ని చీరలపై 20% తగ్గింపు" /></div>
        <div className="field"><label htmlFor="of-d">{pick("Details (optional)", "వివరాలు (ఐచ్ఛికం)")}</label>
          <small>Coupon code? Add a line such as Coupon: SAVE10</small><textarea id="of-d" rows={3} maxLength={500} value={f.details} onChange={set("details")} /></div>
        <div className="cards-grid grid-2">
          <div className="field"><label htmlFor="of-s">{pick("Starts", "ప్రారంభం")}</label><input id="of-s" className="input" type="date" min={today} value={f.starts_on} onChange={set("starts_on")} required /></div>
          <div className="field"><label htmlFor="of-e">{pick("Ends", "ముగింపు")}</label><input id="of-e" className="input" type="date" min={f.starts_on} value={f.ends_on} onChange={set("ends_on")} required /></div>
        </div>
        <div className="field"><label htmlFor="of-p">{pick("UPI reference number (after paying)", "UPI రిఫరెన్స్ నంబర్ (చెల్లించిన తర్వాత)")}</label>
          <input id="of-p" className="input" maxLength={60} value={f.payment_ref} onChange={set("payment_ref")} /></div>
        {send.isError && <p className="error-box" role="alert">{send.error.message}</p>}
        {send.isSuccess && <p className="success" role="status">{pick("Sent! The editors will check the payment and put it live.", "పంపాం! ఎడిటర్లు చెల్లింపు చూసి ప్రచురిస్తారు.")}</p>}
        <div><button className="btn" disabled={send.isPending}>{pick("Send offer", "ఆఫర్ పంపండి")}</button></div>
      </form>
      {q.data && q.data.offers.length > 0 && (
        <>
          <h3 className="mt-6">{pick("Your offers", "మీ ఆఫర్లు")}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            {q.data.offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clay bg-cream px-4 py-3">
                <span><strong>{o.title}</strong> <span className="text-sm text-ink-2">· {formatDate(o.starts_on, locale)} – {formatDate(o.ends_on, locale)}</span>
                  {o.editor_note && <span className="block text-sm text-ink-2">{o.editor_note}</span>}</span>
                <span className={`tag ${o.status === "published" ? "tag-ok" : o.status === "draft" ? "tag-demo" : ""}`}>{pick(...STATUS[o.status])}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
