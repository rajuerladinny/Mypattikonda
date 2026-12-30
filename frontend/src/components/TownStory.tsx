import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, type Photo } from "../api";
import { useLang } from "../i18n";
import { DEFAULT_OORU, districtLine, useOoru } from "../ooru";
import { logoUrl } from "./Logo";
import { Picture } from "./Picture";
import type { Glance } from "./TownGlance";
import { formatDate } from "../util";
import { useWeather, weatherLook } from "./Weather";

const FACT_ICON: Record<string, string> = { pin: "📮", std: "☎️", district: "🗺️", state: "🇮🇳", population: "👥", division: "🏛️", station: "🚆" };
// Not ShopIcon: it brings the Kodigehalli lists, which this page neither needs nor loads.
const LIST_ICON: Record<string, string> = { shops: "🛍️", doctors: "🏥", education: "🏫", temples: "🙏", services: "🏦" };
const MARKET: Photo = { id: -1, kind: "illustration", src: "/assets/pattikonda-market.webp", variants: [], width: 1440, height: 480, alt: "",
  caption: null, credit: "Mana Ooru (illustration)", focal_x: 0.9, focal_y: 0.5 } as unknown as Photo;

const card = "rounded-3xl border border-clay bg-white shadow-card";

/** The top of the About page: the town in a picture, its facts, today's weather and price, what it has and what to see.
    Everything comes from the town's own data; a part without data is left out. */
export function TownStory({ data }: { data: Glance | undefined }) {
  const { pick, lang, t } = useLang();
  const { town } = useOoru();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? pick(kn, kn) : pick(en, te));
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides }).data ?? [];
  const weather = useWeather().data;
  const price = useQuery({ queryKey: ["market-prices", 7], queryFn: () => api.marketPrices(7), enabled: town.slug === DEFAULT_OORU }).data?.latest;
  const fresh = price && Date.now() - new Date(`${price.price_date}T00:00:00+05:30`).getTime() < 3 * 86_400_000 ? price : null; // never an old price under "today"
  const photo = town.slug === DEFAULT_OORU ? MARKET : data?.cover?.photo;
  // A town with one photo has it in the header already: its nearest places to visit are listed by name instead.
  const few = slides.length < 3;
  const near = useQuery({ queryKey: ["places", "visit-near"], queryFn: () => api.places({ group: "visit", limit: 40 }), enabled: few }).data?.items
    .filter((p) => p.town_km != null).sort((a, b) => a.town_km! - b.town_km!).slice(0, 6) ?? [];
  const look = weather?.current.temp_c != null ? weatherLook(weather.current.symbol) : null;
  return (
    <>
      <header className="relative isolate flex min-h-72 flex-col justify-end overflow-hidden rounded-3xl bg-leaf-900 p-6 pt-44 text-white sm:min-h-96 sm:p-10">
        {photo && <div className="absolute inset-0 -z-10 [&_img]:size-full [&_img]:object-cover"><Picture photo={photo} sizes="(min-width: 1200px) 1140px, 100vw" priority alt="" /></div>}
        {!photo && <img src={logoUrl(town.slug)} alt="" className="absolute -right-6 -top-6 -z-10 size-56 rounded-full opacity-40 sm:right-10 sm:top-10 sm:size-72" />}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-leaf-900 from-20% via-leaf-900/70 via-50% to-transparent to-75% sm:from-0% sm:to-leaf-900/10 sm:to-100%" />
        <p className="m-0 mb-3 w-fit rounded-full bg-leaf-900/60 px-3.5 py-1.5 text-sm font-semibold ring-1 ring-white/25">📍 {districtLine(town, lang)}</p>
        <h1 className="m-0 text-[clamp(2.25rem,6vw+0.5rem,4rem)] font-extrabold leading-tight text-white">{t("nav.about")}</h1>
        {lang === "en" && <p className="m-0 font-te text-xl font-semibold text-turmeric-200" lang={town.second_lang ?? "te"}>{town.name_te}</p>}
        {data?.tagline_en && <p className="m-0 mt-2 text-lg font-semibold text-white/90">{pick(data.tagline_en, data.tagline_te)}</p>}
        {photo && <p className="m-0 mt-3 text-xs text-white/75">{photo === MARKET ? pick("Illustration: Mana Ooru", "చిత్రం: మన ఊరు")
          : `${t("place.photo")}: ${pick(data!.cover!.title_en, data!.cover!.title_te)} · ${photo.credit}`}</p>}
      </header>

      {data?.intro_en && (
        <div data-testid="town-glance">
          <p className="my-6 max-w-[760px] text-lg leading-relaxed">{pick(data.intro_en, data.intro_te)}</p>

          <h2 className="mb-3">{t("town.factsLabel")}</h2>
          <dl className="m-0 grid grid-flow-dense grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {/* the district and state are in the picture's top line already */}
            {data.facts.filter((f) => f.key !== "state").map((f) => (
              <div key={f.key} className={`${card} flex items-start gap-3 p-4 ${f.value.length > 30 ? "col-span-2" : ""}`}>
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-leaf-50 text-xl max-[430px]:hidden">{FACT_ICON[f.key] ?? "📌"}</span>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold text-ink-2"><span aria-hidden="true" className="min-[431px]:hidden">{FACT_ICON[f.key] ?? "📌"} </span>{pick(f.label_en, f.label_te)}</dt>
                  <dd className="m-0 font-display text-base min-[431px]:text-lg font-extrabold leading-snug text-leaf-700 [overflow-wrap:anywhere]" translate="no">{pick(f.value, f.value_te)}</dd>
                </div>
              </div>))}
          </dl>
          <details className="mt-2 text-sm text-ink-2"><summary className="min-h-11 cursor-pointer content-center">{say("Where these facts come from", "ఈ వివరాలు ఎక్కడివి", "ಈ ವಿವರಗಳು ಎಲ್ಲಿಂದ")}</summary>
            <ul className="mt-2 [overflow-wrap:anywhere]">{data.facts.map((f) => <li key={f.key}>{pick(f.label_en, f.label_te)}: {f.source}</li>)}</ul></details>

          {(look || fresh) && (
            <Part title={say("Today in {town}", "ఈరోజు {townTe}", "ಇಂದು {townTe}")}>
              <div className="grid gap-3 sm:grid-cols-3">
                {look && weather && <Now to="/weather" icon={look.icon} label={t("wx.title")} value={`${Math.round(weather.current.temp_c!)}°C`}
                  note={weather.days[0]?.rest ? t(look.key) : `${t(look.key)} · ${weather.days[0]?.min_c}–${weather.days[0]?.max_c}°`} />}
                {fresh && <Now to="/market-prices" icon="🍅" label={pick("Tomato price", "టమాటా ధర")} value={`₹${fresh.min_rupees}–${fresh.max_rupees} / ${pick("kg", "కిలో")}`} note={formatDate(fresh.price_date, lang === "te" ? "te-IN" : "en-IN")} />}
                <Now to="/this-week" icon="🗓️" label={say("This week", "ఈ వారం", "ಈ ವಾರ")} value={say("Dates and events", "తేదీలు, కార్యక్రమాలు", "ದಿನಾಂಕಗಳು, ಕಾರ್ಯಕ್ರಮಗಳು")} note="" />
              </div>
            </Part>)}

          {data.lists.length > 0 && (
            <Part title={pick("What {town} has", "{townTe}లో ఉన్నవి")}>
              <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-5">
                {data.lists.map((x) => (
                  <li key={x.section} className="max-sm:[&:last-child:nth-child(odd)]:col-span-2"><Link to={`/${x.section}`} className={`${card} flex h-full flex-col gap-2 p-4 text-ink no-underline transition hover:-translate-y-0.5 hover:border-leaf-200`}>
                    <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-leaf-50 text-xl">{LIST_ICON[x.section]}</span>
                    <span className="font-display text-3xl font-extrabold leading-none text-leaf-700">{x.count.toLocaleString("en-IN")}</span>
                    <span className="text-sm font-semibold leading-snug">{pick(x.label_en, x.label_te)}</span></Link></li>))}
              </ul>
              <p className="mt-2 text-sm text-ink-2">{pick("Counted from our list, made with OpenStreetMap and Overture map data. Not complete.", "ఓపెన్‌స్ట్రీట్‌మ్యాప్, ఓవర్చర్ మ్యాప్ వివరాలతో చేసిన మా జాబితా ప్రకారం. ఇది పూర్తి జాబితా కాదు.")}</p>
            </Part>)}

          {!few && (
            <Part title={say("Worth seeing nearby", "దగ్గరలో చూడదగినవి", "ಹತ್ತಿರದಲ್ಲಿ ನೋಡಬೇಕಾದವು")} more={<Link to="/visit">{say("All places", "అన్ని ప్రదేశాలు", "ಎಲ್ಲಾ ಸ್ಥಳಗಳು")} →</Link>}>
              <ul className="-mx-4 my-0 flex snap-x scroll-px-4 list-none gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" tabIndex={0} aria-label={say("Worth seeing nearby", "దగ్గరలో చూడదగినవి", "ಹತ್ತಿರದಲ್ಲಿ ನೋಡಬೇಕಾದವು")}>
                {slides.slice(0, 6).map((s) => (
                  <li key={s.id} className="w-64 shrink-0 snap-start">
                    <Link to={s.place_path} className={`${card} block h-full overflow-hidden text-ink no-underline`}>
                      <div className="aspect-[4/3] [&_img]:size-full [&_img]:object-cover"><Picture photo={s.photo} sizes="256px" /></div>
                      <strong className="block px-4 pt-3 leading-snug">{pick(s.title_en, s.title_te)}</strong>
                      <span className="block px-4 pb-4 pt-1 text-xs text-ink-2">{t("place.photo")}: {s.photo.credit}</span></Link></li>))}
              </ul>
            </Part>)}

          {few && near.length > 0 && (
            <Part title={say("Worth seeing nearby", "దగ్గరలో చూడదగినవి", "ಹತ್ತಿರದಲ್ಲಿ ನೋಡಬೇಕಾದವು")} more={<Link to="/visit">{say("All places", "అన్ని ప్రదేశాలు", "ಎಲ್ಲಾ ಸ್ಥಳಗಳು")} →</Link>}>
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
                {near.map((p) => (
                  <li key={p.slug}><Link to={`/visit/${p.slug}`} className={`${card} block h-full p-4 text-ink no-underline hover:border-leaf-200`}>
                    <strong className="block leading-snug">{pick(p.name_en, p.name_te)}</strong>
                    {lang === "en" && p.summary && <span className="mt-1 block text-sm text-ink-2">{p.summary}</span>}</Link></li>))}
              </ul>
            </Part>)}

          {data.roads.length > 0 && (
            <Part title={say("Road distances from {town}", "{townTe} నుండి రోడ్డు దూరాలు", "{townTe}: ರಸ್ತೆ ದೂರಗಳು")} more={<Link to="/distance">{say("All distances", "అన్ని దూరాలు", "ಎಲ್ಲ ದೂರಗಳು")} →</Link>}>
              <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
                {data.roads.map((r) => (
                  <li key={r.slug}><Link to={`/distance/${r.slug}`} className={`${card} flex min-h-14 flex-col justify-center gap-x-2 px-4 py-2.5 font-semibold sm:flex-row sm:items-center sm:justify-between text-ink no-underline hover:border-leaf-200`}>
                    {pick(r.name_en, r.name_te)} <span className="shrink-0 font-display font-extrabold text-leaf-700">{r.km} {say("km", "కి.మీ.", "ಕಿ.ಮೀ.")}</span></Link></li>))}
              </ul>
            </Part>)}
        </div>)}
    </>
  );
}

function Part({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) {
  return <section className="mt-10"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="m-0">{title}</h2>{more}</div>{children}</section>;
}

function Now({ to, icon, label, value, note }: { to: string; icon: string; label: string; value: string; note: string }) {
  return (
    <Link to={to} className="flex items-center gap-4 rounded-3xl bg-gradient-to-br from-turmeric-100 via-turmeric-50 to-tomato-50 p-4 text-ink no-underline ring-1 ring-turmeric-200">
      <span aria-hidden="true" className="text-3xl">{icon}</span>
      <span className="min-w-0"><span className="block text-sm font-semibold text-ink-2">{label}</span>
        <strong className="block font-display text-xl leading-tight">{value}</strong>
        {note && <span className="block text-sm text-ink-2">{note}</span>}</span></Link>
  );
}
