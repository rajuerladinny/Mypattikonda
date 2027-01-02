import { LoadingPanel } from "../components/LoadingPanel";
import { ResidentShops } from "../components/ResidentShops";
import { useOoru } from "../ooru";
import { NearbyRetail } from "../components/NearbyRetail";
import { hasLocalResults } from "../components/localRetail";
import { DirectoryFallback } from "../components/DirectoryFallback";
import { SHOP_CATS } from "../components/cityText";
import { TownKinds, TownList, TownPlaces } from "../components/TownPlaces";
import { TownPageTop } from "../components/TownPageTop";
import { useCityStart } from "../components/cityStart";
import { AREA_PREFIX, HERE_ID, type Placed } from "../components/myApartment";
import { SHOP_KINDS } from "../components/shopKinds";
import { useT3 } from "../components/useT3";
import { ShopsHome } from "./shops/ShopsHome";
import "./shops/shops.css";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { PaidNote } from "../components/Paid";
import { SampleShopLink } from "../components/SampleShopLink";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { AreaBar, useAreas, useMyArea } from "../components/AreaBar";

/** Query and filters live in the URL so results can be shared, survive orientation
 *  changes and are restored when returning from a listing. */
export function Shops() {
  const { t, pick, lang } = useLang();
  const say = useT3();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const selected = params.getAll("category");
  const verified = params.get("verified") === "1";
  const openNow = params.get("open") === "1";
  const [draftQ, setDraftQ] = useState(q);
  useEffect(() => setDraftQ(q), [q]);
  // The plain page opens with the kinds of shops and the nearest ones; a search, a kind or a filter shows a list.
  const plain = !q && !selected.length && !verified && !openNow && params.get("list") !== "all";
  useEffect(() => { if (!plain) window.scrollTo(0, 0); }, [plain]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();

  const cats = useQuery({ queryKey: ["categories", "shops"], queryFn: () => api.categories("shops") });
  const [area, setArea] = useMyArea();
  const retailCategory=selected.length===0 ? "shops" : selected.length===1 ? selected[0] : "";
  const { town } = useOoru();
  const showLocal=town.slug==="bengaluru" && area==="kodigehalli-kr-puram"
    && !verified && !openNow && hasLocalResults(retailCategory) && (retailCategory==="shops" || cats.data?.some(c=>c.slug===retailCategory));
  // Everywhere else the town's own map list follows the shops added here. It has no hours and nobody checked it, so
  // it steps aside for "Open now" and "Editor-verified only".
  const onMap = !!town.city_list && !verified && !openNow && !showLocal;
  // Where distances start: the area chosen for this page (Bengaluru), or what this phone chose, or the town's centre.
  const from = useCityStart(true);
  const areas = useAreas(), picked = areas.find((a) => a.slug === area);
  const inArea = useMemo<Placed | null>(() => picked?.latitude && picked.longitude ? { id: AREA_PREFIX + "of-" + picked.slug, name: picked.name_en,
    name_local: picked.name_te ?? undefined, band: 0, lat: picked.latitude, lon: picked.longitude } : null, [picked]);
  const start = inArea ?? from.chosen;
  const nearMe = !inArea && from.chosen?.id === HERE_ID;
  const kindOf = (slug: string) => { const c = cats.data?.find((x) => x.slug === slug); return SHOP_KINDS[slug] ? say(SHOP_KINDS[slug].name) : c ? pick(c.name_en, c.name_te) : ""; };
  const one = selected.length === 1 ? kindOf(selected[0]) : "";
  const title = say([`${one || "Shops"} in ${town.name_en}`, one ? `${town.name_te}: ${one}` : `${town.name_te} షాపులు`, `${town.name_te}: ${one || "ಅಂಗಡಿಗಳು"}`]);
  useTitle(title);
  const places = useInfiniteQuery({
    queryKey: ["places", "shop-pages", town.slug, { group: "shops", q, selected, openNow, verified, area }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.places({ offset: pageParam, group: "shops", q, category: selected, limit: 60, verified: verified ? "true" : undefined, open_now: openNow ? "true" : undefined, area: area || undefined }),
    getNextPageParam: (last, _pages, offset) => {
      const next = offset + last.items.length;
      return last.items.length && next < last.total ? next : undefined;
    },
    // The made-up demo shops are only behind "See how a shop page looks", so nobody takes them for real ones.
    select: ({ pages }) => {
      const all = Array.from(new Map(pages.flatMap(page => page.items).map(item => [item.slug, item] as const)).values());
      const items = all.filter((p) => !p.is_fictional);
      return { total: pages[0].total - (all.length - items.length), items };
    },
  });

  const update = (next: { q?: string; category?: string[]; verified?: boolean; open?: boolean; all?: boolean }) => {
    const sp = new URLSearchParams();
    if (params.has("area")) sp.set("area", params.get("area")!);
    const nq = next.q ?? q;
    if (nq) sp.set("q", nq);
    (next.category ?? selected).forEach((c) => sp.append("category", c));
    if (next.verified ?? verified) sp.set("verified", "1");
    if (next.open ?? openNow) sp.set("open", "1");
    if (next.all) sp.set("list", "all");
    setParams(sp, { replace: true });
  };
  const toggle = (slug: string) =>
    update({ category: selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug] });

  const localLists = showLocal && <>
    {(retailCategory==="kirana" || retailCategory==="shops") && <ResidentShops term={q} verified={places.data?.items??[]}/>}
    <NearbyRetail category={retailCategory} key={q+retailCategory} term={q} radius={3} verified={places.data?.items??[]}/>
  </>;
  const filterCount = selected.length + Number(verified) + Number(openNow);
  return (
    <>
    <TownPageTop title={title} line={say(["Find one near you", "మీ దగ్గరలో వెతకండి", "ನಿಮ್ಮ ಹತ್ತಿರ ಹುಡುಕಿ"])} art={SHOP}>
      <div className="shop-find">
        <form role="search" onSubmit={(e) => { e.preventDefault(); update({ q: draftQ.trim() }); }}>
          <input id="shop-q" type="search" value={draftQ} onChange={(e) => setDraftQ(e.target.value)} aria-label={t("shops.searchLabel")}
            placeholder={say(["Shop, kind or place", "షాపు, రకం లేదా చోటు", "ಅಂಗಡಿ, ಬಗೆ ಅಥವಾ ಸ್ಥಳ"])} />
          <button type="submit">{t("search.button")}</button>
        </form>
        <div className="shop-acts">
          <button type="button" aria-pressed={nearMe} disabled={from.busy} data-testid="near-me" onClick={() => { if (area) setArea(""); from.locate(); }}>
            📍 {from.busy ? say(["Finding you…", "చూస్తున్నాం…", "ಹುಡುಕುತ್ತಿದೆ…"]) : say(["Near me", "నా దగ్గర", "ನನ್ನ ಹತ್ತಿರ"])}</button>
          <button type="button" aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen((o) => !o)}>
            ⚙️ {t("shops.filters")}{filterCount > 0 && ` (${filterCount})`}</button>
        </div>
        {!from.picking && from.problem}
        <div id={filtersId} className="shop-filters" hidden={!filtersOpen}>
          <label className="check">
            <input type="checkbox" checked={openNow} onChange={() => update({ open: !openNow })} />
            <span><strong>{t("shops.openNow")}</strong></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={verified} onChange={() => update({ verified: !verified })} />
            <span>{lang === "kn" ? "ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದವು ಮಾತ್ರ" : pick("Editor-verified only", "ఎడిటర్ ధృవీకరించినవి మాత్రమే")}</span>
          </label>
          <fieldset>
            <legend>{t("shops.type")}</legend>
            <div>{cats.data?.map((c) => (
              <label key={c.slug} className="check">
                <input type="checkbox" checked={selected.includes(c.slug)} onChange={() => toggle(c.slug)} />
                <span>{pick(c.name_en, c.name_te)}</span>
              </label>
            ))}</div>
          </fieldset>
        </div>
      </div>
    </TownPageTop>
    <div className="wrap page-body">
      <div className={town.slug === "bengaluru" && !areas.length ? "mt-5 min-h-[180px]" : "mt-5"}><AreaBar share="/shops" /></div>{/* its place until the areas are here */}

      {(openNow || verified || selected.length > 0 || q) && (
        <div className="mb-3 flex flex-wrap gap-2">
          {openNow && <button type="button" className="btn btn-secondary min-h-11" onClick={() => update({ open: false })}>{t("shops.openNow")} ×</button>}
          {verified && <button type="button" className="btn btn-secondary min-h-11" onClick={() => update({ verified: false })}>
            {lang === "kn" ? "ಪರಿಶೀಲಿಸಲಾಗಿದೆ" : pick("Verified", "ధృవీకరించినవి")} ×</button>}
          {Array.from(new Set(selected)).map((slug) => {
            const cat = cats.data?.find(c => c.slug === slug);
            return <button type="button" key={slug} className="btn btn-secondary min-h-11 max-w-full break-words" onClick={() => toggle(slug)}>
              {cat ? pick(cat.name_en, cat.name_te) : slug} ×</button>;
          })}
          <button type="button" className="btn btn-quiet min-h-11" onClick={() => {
            setDraftQ("");
            update({ q: "", category: [], verified: false, open: false });
          }}>{t("shops.clear")}</button>
        </div>
      )}
      {plain && start ? <ShopsHome start={start} listed={places.data?.items.slice(0, 6) ?? []}
        change={inArea || from.picking ? null : from.change} picker={!inArea && from.picking && <>{from.picker}{from.cancel}</>}
        own={showLocal ? localLists : undefined}>
        {(places.data?.total ?? 0) > 6 && <Link className="shop-all" to="/shops?list=all">{say(["See all of them", "అన్నీ చూడండి", "ಎಲ್ಲವನ್ನೂ ನೋಡಿ"])} →</Link>}
      </ShopsHome> : (
        <div className="mt-4">
          {onMap && <TownKinds from={start} kinds={SHOP_CATS} selected={selected} onPick={(c) => update({ category: c ? [c] : [], all: !c })} />}
          <div className="result-bar" aria-live="polite">
            <p style={{ margin: 0 }} className="muted">
              {places.data && !(onMap && places.data.total === 0) ? (places.data.total === 1 ? t("shops.count1") : t("shops.count", { n: places.data.total })) : null}
              {places.data && !(onMap && places.data.total === 0) && q && <> {t("shops.matching", { q })}</>}
            </p>
          </div>
          <PaidNote show={!!places.data?.items.some((p) => p.featured)} />
          {places.data && places.data.items.length > 0 && (
            <ul className="cards-grid grid-3" style={{ opacity: places.isPlaceholderData ? 0.6 : 1 }}>
              {places.data.items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}
            </ul>
          )}
          {places.hasNextPage && (
            <div className="my-4 flex flex-wrap items-center justify-center gap-3">
              <span role="status">{places.data?.items.length} / {places.data?.total}</span>
              <button className="btn btn-secondary min-h-11" type="button" disabled={places.isFetching}
                onClick={() => void places.fetchNextPage()}>
                {places.isFetchingNextPage ? "…" : lang === "kn" ? "ಇನ್ನಷ್ಟು ಅಂಗಡಿಗಳು" : pick("Show more shops", "మరిన్ని దుకాణాలు")}
              </button>
            </div>
          )}
          {showLocal && localLists}
          {onMap && places.data && <TownPlaces from={inArea} more={places.data.items.length > 0}>{(start) =>
            <TownList start={start} category={selected.join(",") || SHOP_CATS.map(([c]) => c).join(",")} term={q} own={places.data.items} noTypes />}</TownPlaces>}
          {places.isLoading && <LoadingPanel />}
          {places.isError && <p role="alert">{places.error.message}</p>}
          {places.data?.total === 0 && !onMap && (
            <div className="panel panel-mist">
              <p>{showLocal ? (lang==="kn"?"ಇನ್ನೂ ಅಧಿಕೃತ ಪಟ್ಟಿಗಳಿಲ್ಲ.":"No additional directory listings yet.") : t("shops.empty")}</p>
              <DirectoryFallback category={selected.length === 1 ? cats.data?.find((c) => c.slug === selected[0])?.name_en ?? "Shops" : "Shops"} />
              {area && <button className="btn btn-small mr-3" onClick={() => setArea("")}>
                {lang === "kn" ? "ಎಲ್ಲ ಪ್ರದೇಶಗಳಲ್ಲಿ ಹುಡುಕಿ" : pick("Search all areas", "అన్ని ప్రాంతాలలో వెతకండి")}</button>}
              <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link>
            </div>
          )}
        </div>
      )}
      <AdSlot placement="shops" />
      <section className="page-dark shop-own" aria-labelledby="own-h">
        <h2 id="own-h">{say(["Do you own a shop?", "మీకు షాపు ఉందా?", "ನಿಮ್ಮದೊಂದು ಅಂಗಡಿ ಇದೆಯೇ?"])}</h2>
        <p>{say(["Your own page with photos, hours, call and WhatsApp.", "ఫోటోలు, సమయాలు, కాల్, వాట్సాప్‌తో మీ షాపుకు ఒక పేజీ.", "ಫೋಟೋ, ಸಮಯ, ಕರೆ ಮತ್ತು ವಾಟ್ಸಾಪ್ ಇರುವ ನಿಮ್ಮದೇ ಪುಟ."])}</p>
        <Link className="shop-list-it" to="/list-your-shop">{say(["List your shop", "మీ షాపును చేర్చండి", "ನಿಮ್ಮ ಅಂಗಡಿ ಸೇರಿಸಿ"])}</Link>
        <SampleShopLink className="shop-demo">{say(["See how a shop page looks", "షాపు పేజీ ఎలా ఉంటుందో చూడండి", "ಅಂಗಡಿಯ ಪುಟ ಹೇಗಿರುತ್ತದೆ ನೋಡಿ"])} →</SampleShopLink>
      </section>
    </div>
    </>
  );
}

const SHOP = <svg viewBox="0 0 104 76" aria-hidden="true"><g fill="none" stroke="#ffd166" strokeWidth="2.5" strokeLinejoin="round">
  <path d="M12 32v38h80V32" fill="#0e5a3f" />
  <path d="M14 6h76l10 20a8 8 0 0 1-16 0 8 8 0 0 1-16 0 8 8 0 0 1-16 0 8 8 0 0 1-16 0 8 8 0 0 1-16 0 8 8 0 0 1-16 0z" fill="#04261c" />
  <path d="M22 44h26v16H22zM60 70V44h20v26" /></g></svg>;
