import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, type Key } from "../i18n";
import { placePath } from "../util";
import { OpenBadge } from "./OpenBadge";
import { Picture } from "./Picture";

const INTERVAL = 6000;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type PromoSlide = { kind: "promo"; id: string; icon: string; title: Key; text: Key; cta: Key; to: string; tone: string };

const PROMOS: PromoSlide[] = [
  { kind: "promo", id: "list", icon: "🏪", title: "shopSlide.listTitle", text: "shopSlide.listText", cta: "home.listShop", to: "/list-your-shop", tone: "tone-tomato" },
  { kind: "promo", id: "demo", icon: "📱", title: "shopSlide.demoTitle", text: "shopSlide.demoText", cta: "home.demoShop", to: "/shops/demo/", tone: "tone-cobalt" },
  { kind: "promo", id: "find", icon: "📍", title: "shopSlide.findTitle", text: "shopSlide.findText", cta: "cat.map", to: "/map", tone: "tone-leaf" },
];

/** Small slider above the shop list: real shops with photos first (added automatically as editors
 *  publish them), then slides that explain the shop pages. No placeholder photos. */
export function ShopSlider() {
  const { t, pick } = useLang();
  const q = useQuery({ queryKey: ["places", { group: "shops", limit: 40 }], queryFn: () => api.places({ group: "shops", limit: 40 }) });
  const shops = (q.data?.items ?? []).filter((p) => p.cover && !p.is_fictional).slice(0, 6);
  const count = shops.length + PROMOS.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(reducedMotion);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (paused || hover || count < 2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL);
    return () => window.clearInterval(id);
  }, [paused, hover, count]);

  const i = Math.min(index, count - 1);
  const go = (d: number) => setIndex((x) => (x + d + count) % count);
  const shop = i < shops.length ? shops[i] : null;
  const promo = shop ? null : PROMOS[i - shops.length];

  return (
    <section className="shop-slider" aria-roledescription="carousel" aria-label={t("shopSlide.label")}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <div className={`shop-slide fade ${promo ? promo.tone : "tone-photo"}`} key={shop ? shop.slug : promo!.id} role="group"
        aria-roledescription="slide" aria-label={`${i + 1} / ${count}`}>
        {shop ? (
          <>
            <div className="shop-slide-media"><Picture photo={shop.cover!} sizes="(min-width: 900px) 420px, 100vw" /></div>
            <div className="shop-slide-body">
              <p className="shop-slide-eyebrow">{t("shopSlide.featured")} · {pick(shop.category.name_en, shop.category.name_te)}</p>
              <h2>{pick(shop.name_en, shop.name_te)}</h2>
              {shop.landmark && <p className="shop-slide-text">📍 {shop.landmark}</p>}
              <OpenBadge status={shop.open_status ?? null} />
              <Link className="btn" to={placePath(shop)}>{t("shopSlide.view")}</Link>
            </div>
          </>
        ) : (
          <>
            <div className="shop-slide-icon" aria-hidden="true">{promo!.icon}</div>
            <div className="shop-slide-body">
              <h2>{t(promo!.title)}</h2>
              <p className="shop-slide-text">{t(promo!.text)}</p>
              <Link className="btn btn-on-dark" to={promo!.to}>{t(promo!.cta)}</Link>
            </div>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="shop-slider-controls">
          <button type="button" className="btn btn-quiet icon-btn" onClick={() => go(-1)} aria-label={t("shopSlide.prev")}><span aria-hidden="true">‹</span></button>
          <button type="button" className="btn btn-quiet icon-btn" onClick={() => setPaused((p) => !p)} aria-label={paused ? t("hero.play") : t("hero.pause")}>
            <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
          </button>
          <button type="button" className="btn btn-quiet icon-btn" onClick={() => go(1)} aria-label={t("shopSlide.next")}><span aria-hidden="true">›</span></button>
          <span className="slider-dots" aria-hidden="true">{Array.from({ length: count }, (_, n) => <i key={n} className={n === i ? "on" : ""} />)}</span>
        </div>
      )}
    </section>
  );
}
