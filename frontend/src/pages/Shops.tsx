import { LoadingPanel } from "../components/LoadingPanel";
import { ResidentShops } from "../components/ResidentShops";
import { useOoru } from "../ooru";
import { NearbyRetail } from "../components/NearbyRetail";
import { hasLocalResults } from "../components/localRetail";
import { DirectoryFallback } from "../components/DirectoryFallback";
import { SHOP_CATS } from "../components/cityText";
import { TownKinds, TownList, TownPlaces, useOnMap } from "../components/TownPlaces";
import { ShopSlider } from "../components/ShopSlider";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { AdSlot } from "../components/AdSlot";
import { PaidNote } from "../components/Paid";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { AreaBar, useMyArea } from "../components/AreaBar";

/** The "Browse" dropdown: kinds of places people look for most. Schools and colleges live on the
 *  Education page; the rest are categories of Shop Listings. Each kind has a fictional demo page. */
const BROWSE: { key: string; en: string; te: string; icon: string; to: string; demo: string }[] = [
  { key: "", en: "All shops", te: "అన్ని దుకాణాలు", icon: "🛍️", to: "/shops", demo: "/shops/demo/" },
  { key: "mobile-shops", en: "Mobile shops", te: "మొబైల్ షాపులు", icon: "📱", to: "/shops?category=mobile-shops", demo: "/shops/demo-mobile-shop" },
  { key: "kirana", en: "Kirana and general stores", te: "కిరాణా, జనరల్ స్టోర్లు", icon: "🛒", to: "/shops?category=kirana", demo: "/shops/demo-kirana" },
  { key: "restaurants", en: "Restaurants and tiffin centres", te: "హోటళ్లు, టిఫిన్ సెంటర్లు", icon: "🍛", to: "/shops?category=restaurants", demo: "/shops/demo-restaurant" },
  { key: "hotels-lodges", en: "Hotels and lodges (stay)", te: "లాడ్జీలు (బస)", icon: "🛏️", to: "/shops?category=hotels-lodges", demo: "/shops/demo-lodge" },
  { key: "function-halls", en: "Function halls", te: "ఫంక్షన్ హాళ్లు", icon: "💒", to: "/shops?category=function-halls", demo: "/shops/demo-function-hall" },
  { key: "schools", en: "Schools", te: "పాఠశాలలు", icon: "🏫", to: "/education#c-schools", demo: "/education/demo-school" },
  { key: "colleges", en: "Colleges", te: "కళాశాలలు", icon: "🎓", to: "/education#c-colleges", demo: "/education/demo-college" },
];

/** Query and filters live in the URL so results can be shared, survive orientation
 *  changes and are restored when returning from a listing. */
export function Shops() {
  const { t, pick, lang } = useLang();
  useTitle(t("nav.shops"));
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const selected = params.getAll("category");
  const verified = params.get("verified") === "1";
  const openNow = params.get("open") === "1";
  const [draftQ, setDraftQ] = useState(q);
  useEffect(() => setDraftQ(q), [q]);
  const navigate = useNavigate();
  const browse = BROWSE.find((b) => selected.length === 1 && b.key === selected[0]) ?? (selected.length === 0 ? BROWSE[0] : null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();

  const cats = useQuery({ queryKey: ["categories", "shops"], queryFn: () => api.categories("shops") });
  const [area, setArea] = useMyArea();
  const retailCategory=selected.length===0 ? "shops" : selected.length===1 ? selected[0] : "";
  const { town } = useOoru();
  // Everywhere else the town's own map list follows the shops added here. It has no hours and nobody checked it, so
  // it steps aside for "Open now" and "Editor-verified only".
  const onMap = useOnMap() && !verified && !openNow;
  const showLocal=town.slug==="bengaluru" && area==="kodigehalli-kr-puram"
    && !verified && !openNow && hasLocalResults(retailCategory) && (retailCategory==="shops" || cats.data?.some(c=>c.slug===retailCategory));
  const places = useInfiniteQuery({
    queryKey: ["places", "shop-pages", town.slug, { group: "shops", q, selected, openNow, verified, area }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.places({ offset: pageParam, group: "shops", q, category: selected, limit: 60, verified: verified ? "true" : undefined, open_now: openNow ? "true" : undefined, area: area || undefined }),
    getNextPageParam: (last, _pages, offset) => {
      const next = offset + last.items.length;
      return last.items.length && next < last.total ? next : undefined;
    },
    select: ({ pages }) => ({
      total: pages[0].total,
      items: Array.from(new Map(pages.flatMap(page => page.items).map(item => [item.slug, item] as const)).values()),
    }),
  });

  const update = (next: { q?: string; category?: string[]; verified?: boolean; open?: boolean }) => {
    const sp = new URLSearchParams();
    if (params.has("area")) sp.set("area", params.get("area")!);
    const nq = next.q ?? q;
    if (nq) sp.set("q", nq);
    (next.category ?? selected).forEach((c) => sp.append("category", c));
    if (next.verified ?? verified) sp.set("verified", "1");
    if (next.open ?? openNow) sp.set("open", "1");
    setParams(sp, { replace: true });
  };
  const toggle = (slug: string) =>
    update({ category: selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug] });

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("nav.shops")}</nav>
      <h1>{t("shops.title")}</h1>
      <div className="browse-bar">
        <label htmlFor="browse-kind">{pick("Browse", "చూడండి")}</label>
        <select id="browse-kind" value={browse?.key ?? "mixed"} onChange={(e) => {
          const b = BROWSE.find((x) => x.key === e.target.value);
          if (b) navigate(b.to);
        }}>
          {!browse && <option value="mixed">{pick("Your filters", "మీ ఎంపికలు")}</option>}
          {BROWSE.map((b) => <option key={b.key} value={b.key}>{b.icon} {pick(b.en, b.te)}</option>)}
        </select>
        {browse && <Link className="small" to={browse.demo}>{pick("See a demo page", "డెమో పేజీ చూడండి")} →</Link>}
      </div>
      <AreaBar share="/shops" />
      {!onMap && <ShopSlider />}
      <form
        role="search"
        className="search"
        style={{ marginTop: 0, marginBottom: 24 }}
        onSubmit={(e) => { e.preventDefault(); update({ q: draftQ.trim() }); }}
      >
        <label htmlFor="shop-q">{t("shops.searchLabel")}</label>
        <div className="search-row">
          <input id="shop-q" type="search" value={draftQ} onChange={(e) => setDraftQ(e.target.value)} placeholder={t("shops.searchPlaceholder")} />
          <button className="btn" type="submit">{t("search.button")}</button>
        </div>
      </form>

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
      <div className="listing-layout">
        <div>
          <button
            type="button"
            className="btn btn-quiet filters-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen((o) => !o)}
          >
            <span>{t("shops.filters")}{selected.length + Number(verified) + (openNow ? 1 : 0) > 0 && ` (${selected.length + Number(verified) + (openNow ? 1 : 0)})`}</span>
            <span aria-hidden="true">{filtersOpen ? "▴" : "▾"}</span>
          </button>
          <div id={filtersId} className="filters" hidden={!filtersOpen} style={{ marginTop: 8 }}>
            <label className="check" style={{ marginBottom: 8 }}>
              <input type="checkbox" checked={openNow} onChange={() => update({ open: !openNow })} />
              <span><strong>{t("shops.openNow")}</strong></span>
            </label>
            <label className="check mb-2">
              <input type="checkbox" checked={verified} onChange={() => update({ verified: !verified })} />
              <span>{lang === "kn" ? "ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದವು ಮಾತ್ರ" : pick("Editor-verified only", "ఎడిటర్ ధృవీకరించినవి మాత్రమే")}</span>
            </label>
            <fieldset>
              <legend>{t("shops.type")}</legend>
              {cats.data?.map((c) => (
                <label key={c.slug} className="check">
                  <input type="checkbox" checked={selected.includes(c.slug)} onChange={() => toggle(c.slug)} />
                  <span>{pick(c.name_en, c.name_te)} <span className="muted small">({c.place_count})</span></span>
                </label>
              ))}
            </fieldset>

          </div>
        </div>

        <div>
          {onMap && <TownKinds kinds={SHOP_CATS} selected={selected} onPick={(c) => update({ category: c ? [c] : [] })} />}
          <div className="result-bar" aria-live="polite">
            <p style={{ margin: 0 }} className="muted">
              {places.data && !(onMap && places.data.total === 0) ? (places.data.total === 1 ? t("shops.count1") : t("shops.count", { n: places.data.total })) : null}
              {places.data && !(onMap && places.data.total === 0) && q && <> {t("shops.matching", { q })}</>}
            </p>
            {!(onMap && places.data?.total === 0) && <Link to="/shops/demo/">{t("home.demoShop")}</Link>}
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
          {showLocal && <>
            {(retailCategory==="kirana" || retailCategory==="shops") && <ResidentShops term={q} verified={places.data?.items??[]}/>}
            <NearbyRetail category={retailCategory} key={q+retailCategory} term={q} radius={3} verified={places.data?.items??[]}/>
          </>}
          {onMap && places.data && <TownPlaces more={places.data.items.length > 0}>{(start) =>
            <TownList start={start} category={selected.join(",") || SHOP_CATS.map(([c]) => c).join(",")} term={q} own={places.data.items} noTypes />}</TownPlaces>}
          {places.isLoading && <LoadingPanel />}
          {places.isError && <p role="alert">{places.error.message}</p>}
          {places.data?.total === 0 && !onMap && (
            <div className="panel panel-mist">
              <p>{showLocal ? (lang==="kn"?"ಇನ್ನೂ ಅಧಿಕೃತ ಪಟ್ಟಿಗಳಿಲ್ಲ.":"No additional directory listings yet.") : t("shops.empty")}</p>
              <DirectoryFallback category={browse?.key ? browse.en : "Shops"} />
              {area && <button className="btn btn-small mr-3" onClick={() => setArea("")}>
                {lang === "kn" ? "ಎಲ್ಲ ಪ್ರದೇಶಗಳಲ್ಲಿ ಹುಡುಕಿ" : pick("Search all areas", "అన్ని ప్రాంతాలలో వెతకండి")}</button>}
              <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link>
            </div>
          )}
          {onMap && <ShopSlider />}
          <AdSlot placement="shops" />
          <div className="merchant-cta" style={{ marginTop: 32 }}>
            <p><strong>{t("home.listShop")}</strong> — {t("shops.cta")}</p>
            <div className="btn-row">
              <Link className="btn" to="/list-your-shop">{t("home.listShop")}</Link>
              <Link className="btn btn-secondary" to="/shops/demo/">{t("home.demoShop")}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
