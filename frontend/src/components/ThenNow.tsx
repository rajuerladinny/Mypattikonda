import { useState } from "react";
import type { Photo } from "../api";
import { useLang } from "../i18n";
import { Picture } from "./Picture";

/** Old and present-day photo of the same spot. Drag the handle (or use the arrow keys) to compare. */
export function ThenNow({ then, now }: { then: Photo; now: Photo }) {
  const { t } = useLang();
  const [pos, setPos] = useState(50);
  const sizes = "(min-width: 820px) 760px, 100vw";
  return (
    <figure className="then-now" style={{ margin: 0 }}>
      <div className="then-now-frame" style={{ aspectRatio: `${then.width} / ${then.height}` }}>
        <div className="then-now-layer"><Picture photo={now} sizes={sizes} /></div>
        <div className="then-now-layer" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}><Picture photo={then} sizes={sizes} /></div>
        <div className="then-now-line" style={{ left: `${pos}%` }} aria-hidden="true"><span>⇆</span></div>
        <span className="then-now-tag" style={{ left: 8 }} aria-hidden="true">{t("tn.then")}{then.taken_label && ` · ${then.taken_label}`}</span>
        <span className="then-now-tag" style={{ right: 8 }} aria-hidden="true">{t("tn.now")}{now.taken_label && ` · ${now.taken_label}`}</span>
        <input
          type="range" min={0} max={100} step={1} value={pos} onChange={(e) => setPos(Number(e.target.value))}
          aria-label={t("tn.slider")} aria-valuetext={t("tn.value", { n: pos })} className="then-now-range"
        />
      </div>
      <figcaption>
        {then.caption && <p style={{ margin: "8px 0 4px" }}>{then.caption}</p>}
        <p className="credit">{t("tn.then")}: {then.credit}{then.source_url && <> · <a href={then.source_url} target="_blank" rel="noopener noreferrer">source</a></>} · {t("tn.now")}: {now.credit}</p>
      </figcaption>
    </figure>
  );
}
