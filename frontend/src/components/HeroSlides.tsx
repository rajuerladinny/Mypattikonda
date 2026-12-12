import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Slide } from "../api";
import { useLang } from "../i18n";
import { Picture } from "./Picture";

const INTERVAL = 7000;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Photo background for the Home hero. Changes every 7 seconds, with pause, previous and next
 *  buttons (WCAG 2.2.2), and stays still for visitors who prefer reduced motion. */
/** A slide; `fit: "whole"` shows the entire picture (no trimming) over a blurred copy of itself,
 *  for wide pictures such as two old photos side by side. */
export type HeroSlide = Pick<Slide, "photo" | "place_path" | "title_en" | "title_te" | "caption"> & { fit?: "whole" };

export function HeroSlides({ slides }: { slides: HeroSlide[] }) {
  const { t, pick } = useLang();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(reducedMotion);
  const [hover, setHover] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (count < 2 || paused || hover) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL);
    return () => window.clearInterval(id);
  }, [count, paused, hover]);

  if (count === 0) return null;
  const slide = slides[Math.min(index, count - 1)];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <>
      <div className="hero-photos" aria-hidden="true">
        {slides.map((s, i) => (
          <div key={s.place_path + s.photo.id} className={`hero-photo${i === index ? " active" : ""}${s.fit === "whole" ? " whole" : ""}`}>
            {s.fit === "whole" && <div className="hero-photo-blur" style={{ backgroundImage: `url(${s.photo.src})` }} />}
            <Picture photo={s.photo} alt="" sizes="(min-width: 1200px) 1200px, 100vw" />
          </div>
        ))}
      </div>
      <div className="hero-caption wrap" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
        <Link className="hero-caption-text" to={slide.place_path} aria-live={paused ? "polite" : "off"}>
          <span aria-hidden="true">📍</span>{" "}
          <strong>{pick(slide.title_en, slide.title_te)}</strong>
          {slide.caption && slide.caption !== slide.title_en && <span className="hero-caption-sub"> · {slide.caption}</span>}
          <span className="hero-credit"> · {t("place.photo")}: {slide.photo.credit}</span>
        </Link>
        {count > 1 && (
          <div className="hero-controls">
            <button type="button" className="hero-ctl" onClick={() => go(-1)} aria-label={t("hero.prev")}><span aria-hidden="true">‹</span></button>
            <button type="button" className="hero-ctl" onClick={() => setPaused((p) => !p)} aria-label={paused ? t("hero.play") : t("hero.pause")}>
              {paused
                ? <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="currentColor" /></svg>
                : <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><rect x="2.5" y="1.5" width="3" height="11" rx="1" fill="currentColor" /><rect x="8.5" y="1.5" width="3" height="11" rx="1" fill="currentColor" /></svg>}
            </button>
            <button type="button" className="hero-ctl" onClick={() => go(1)} aria-label={t("hero.next")}><span aria-hidden="true">›</span></button>
            <span className="hero-dots" aria-hidden="true">{slides.map((s, i) => <i key={s.place_path + s.photo.id} className={i === index ? "on" : ""} />)}</span>
          </div>
        )}
      </div>
    </>
  );
}
