import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import type { Slide } from "../api";
import { Picture } from "./Picture";

/** Manual landmark carousel: swipe, labelled buttons or arrow keys. Never auto-advances,
 *  so visitors have time to read Telugu and English captions. */
export function Slider({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const startX = useRef<number | null>(null);
  const count = slides.length;
  const slide = slides[Math.min(index, count - 1)];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  const onKeyDown = (e: KeyboardEvent) => {
    if (count < 2) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
  };
  const onPointerDown = (e: PointerEvent) => { startX.current = e.clientX; };
  const onPointerUp = (e: PointerEvent) => {
    if (startX.current === null || count < 2) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
  };

  return (
    <section
      className="slider"
      aria-roledescription="carousel"
      aria-label="Pattikonda landmarks"
      onKeyDown={onKeyDown}
    >
      <div
        className="slide fade"
        key={slide.id}
        role="group"
        aria-roledescription="slide"
        aria-label={`${index + 1} of ${count}: ${slide.title_en}`}
      >
        <div
          className="slide-media"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          style={{ touchAction: "pan-y" }}
        >
          <Picture photo={slide.photo} priority={index === 0} sizes="(min-width: 1200px) 800px, (min-width: 1024px) 66vw, 100vw" />
        </div>
        <div className="slide-panel">
          {slide.locality && <p className="eyebrow">{slide.locality}</p>}
          {index === 0 ? <h1>{slide.title_en}</h1> : <h2 className="h1-size">{slide.title_en}</h2>}
          {slide.title_te && <p className="te" lang="te">{slide.title_te}</p>}
          {slide.caption && <p style={{ margin: 0 }}>{slide.caption}</p>}
          <p className="credit">Photo: {slide.photo.credit}</p>
          <Link className="btn" to={slide.place_path}>{slide.action_label}</Link>
        </div>
      </div>
      {count > 1 && (
        <div className="slider-controls">
          <button type="button" className="btn btn-quiet icon-btn" onClick={() => go(-1)} aria-label="Previous landmark">
            <span aria-hidden="true">←</span>
          </button>
          <button type="button" className="btn btn-quiet icon-btn" onClick={() => go(1)} aria-label="Next landmark">
            <span aria-hidden="true">→</span>
          </button>
          <p className="count" aria-live="polite">{index + 1} / {count}</p>
        </div>
      )}
    </section>
  );
}
