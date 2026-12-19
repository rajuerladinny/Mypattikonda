import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { ShopIcon, shopTint } from "./ShopIcon";
import { metresBetween, type Placed } from "./myApartment";
import { CATEGORY_PHOTOS, type CategoryPhoto } from "./categoryPhotos";
import "./category-hero.css";

/* The banner at the top of a Kodigehalli list: a labelled sample image (with credit for Commons photos), facts worked out from the list itself, the three closest places, and, for lists with enough exact
   positions, a drawn mini-map whose dots are the real map positions. Categories without a photo keep the drawn scene. */

export type HeroRow = { id: string; name: string; type: string; band: number; lat?: number; lon?: number; pos?: string; fromAnchor?: boolean };
type Props = {
  category: string; rows: readonly HeroRow[]; radius: number; kn: boolean;
  centre: Placed; centreLabel: string; typeLabel: (type: string) => string; onPick: (id: string) => void;
};

const HEAD: Record<string, [string, string]> = {
  restaurants: ["Hungry? Food within a short walk", "ಹಸಿವೇ? ಹತ್ತಿರದಲ್ಲೇ ಊಟ"],
  "cafes-juice": ["Tea, coffee and juice nearby", "ಹತ್ತಿರದ ಚಹಾ, ಕಾಫಿ, ಜ್ಯೂಸ್"],
  kirana: ["Daily needs, close to home", "ಮನೆಯ ಹತ್ತಿರ ದಿನಸಿ"],
  bakeries: ["Fresh from the oven nearby", "ಹತ್ತಿರದ ಬೇಕರಿಗಳು"],
  pharmacies: ["Medicines nearby", "ಹತ್ತಿರದ ಔಷಧಾಲಯಗಳು"],
  hospitals: ["Doctors and clinics nearby", "ಹತ್ತಿರದ ವೈದ್ಯರು ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳು"],
  schools: ["Schools around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಶಾಲೆಗಳು"],
  colleges: ["Colleges around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಕಾಲೇಜುಗಳು"],
  "tuition-preschools": ["Preschools and tuition nearby", "ಹತ್ತಿರದ ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್"],
  "home-hardware": ["Hardware and home shops nearby", "ಹತ್ತಿರದ ಹಾರ್ಡ್‌ವೇರ್ ಮತ್ತು ಮನೆ ಅಂಗಡಿಗಳು"],
  apartments: ["Apartments around you", "ನಿಮ್ಮ ಸುತ್ತಲಿನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು"],
  salons: ["Salons nearby", "ಹತ್ತಿರದ ಸಲೂನ್‌ಗಳು"],
  "repairs-services": ["Tailors, laundry and repairs nearby", "ಹತ್ತಿರದ ಟೈಲರ್, ಲಾಂಡ್ರಿ ಮತ್ತು ದುರಸ್ತಿ"],
  "auto-repair": ["Mechanics nearby", "ಹತ್ತಿರದ ಮೆಕ್ಯಾನಿಕ್‌ಗಳು"],
  "fruit-veg-flowers": ["Fresh fruit, vegetables and flowers", "ತಾಜಾ ಹಣ್ಣು, ತರಕಾರಿ, ಹೂವು"],
  "stationery-gifts": ["Gifts and stationery nearby", "ಹತ್ತಿರದ ಉಡುಗೊರೆ ಮತ್ತು ಲೇಖನ ಸಾಮಗ್ರಿ"],
  "gyms-yoga": ["Stay fit nearby", "ಹತ್ತಿರದ ಜಿಮ್ ಮತ್ತು ಯೋಗ"],
  "pet-care": ["Pet care nearby", "ಹತ್ತಿರದ ಸಾಕುಪ್ರಾಣಿ ಆರೈಕೆ"],
  "banks-atms": ["Banks and ATMs nearby", "ಹತ್ತಿರದ ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ"],
  "places-of-worship": ["Places of worship nearby", "ಹತ್ತಿರದ ಪ್ರಾರ್ಥನಾ ಸ್ಥಳಗಳು"],
  parks: ["Parks nearby", "ಹತ್ತಿರದ ಉದ್ಯಾನಗಳು"],
  "transport-stops": ["Buses, metro and trains nearby", "ಹತ್ತಿರದ ಬಸ್, ಮೆಟ್ರೋ, ರೈಲು"],
  "hotels-lodges": ["Hotels and stays nearby", "ಹತ್ತಿರದ ಹೋಟೆಲ್‌ಗಳು"],
  "malls-entertainment": ["Malls nearby", "ಹತ್ತಿರದ ಮಾಲ್‌ಗಳು"],
};
// The type used for a category's colours when the category key itself has none.
const TINT_OF: Record<string, string> = { hospitals: "pharmacy", "tuition-preschools": "school", apartments: "apartment", parks: "park" };
const DOT_COLOURS = ["#146145", "#e0703a", "#3b6fd8", "#b0469c", "#c99a12", "#2a9d8f", "#7a5c3e"];
const MAP_MIN = 8; // exact positions needed before the mini-map is offered
const km = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);

export function CategoryHero({ category, rows, radius, kn, centre, centreLabel, typeLabel, onPick }: Props) {
  const [showMap, setShowMap] = useState(false);
  if (!rows.length) return null;
  const tint = shopTint(TINT_OF[category] ?? category);
  const [en, kan] = HEAD[category] ?? ["Places near you", "ನಿಮ್ಮ ಹತ್ತಿರದ ಸ್ಥಳಗಳು"];
  const byBand = [...rows].sort((a, b) => a.band - b.band);
  const nearest = byBand[0].band;
  const within1 = rows.filter((r) => r.band <= 1000).length;
  const placed = rows.filter((r): r is HeroRow & { lat: number; lon: number } =>
    typeof r.lat === "number" && typeof r.lon === "number" && r.pos !== "estimate" && !r.fromAnchor);
  const style = { "--tint": tint.bg, "--ink": tint.ink } as CSSProperties;
  const photo = CATEGORY_PHOTOS[category];
  return (
    <div className={photo ? "cat-hero has-photo" : "cat-hero"} style={style} data-testid="category-hero">
      {photo && <HeroPhoto photo={photo} kn={kn} />}
      <div className="cat-hero-top">
        {!photo && <div className="cat-hero-art" aria-hidden="true">{scene(category)}</div>}
        <div className="cat-hero-text">
          <h3>{kn ? kan : en}</h3>
          <ul className="cat-hero-facts" aria-label={kn ? "ಸಂಕ್ಷಿಪ್ತ" : "At a glance"}>
            <li><b>{rows.length}</b> {kn ? "ಸ್ಥಳಗಳು" : rows.length === 1 ? "place" : "places"}</li>
            <li><b>{km(nearest)}</b> {kn ? "ಅತಿ ಹತ್ತಿರ" : "nearest"}</li>
            {radius > 1 && <li><b>{within1}</b> {kn ? "1 ಕಿಮೀ ಒಳಗೆ" : "within 1 km"}</li>}
          </ul>
        </div>
      </div>
      <div className="cat-hero-picks">
        <strong>{kn ? "ಅತಿ ಹತ್ತಿರದವು" : "Closest picks"}</strong>
        <div className="cat-hero-strip">{byBand.slice(0, 3).map((r) =>
          <button type="button" key={r.id} onClick={() => onPick(r.id)} data-testid="hero-pick">
            <ShopIcon kind={r.type} />
            <span><b>{r.name}</b><small>{typeLabel(r.type)} · {km(r.band)}</small></span>
          </button>)}
        </div>
        {placed.length >= MAP_MIN && <button type="button" className="cat-hero-maptoggle" aria-expanded={showMap}
          onClick={() => setShowMap(!showMap)} data-testid="hero-map-toggle">
          {showMap ? (kn ? "ಮಿನಿ ನಕ್ಷೆ ಮುಚ್ಚಿ" : "Hide mini-map") : (kn ? `ಮಿನಿ ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ (${placed.length})` : `Show on mini-map (${placed.length})`)}
        </button>}
      </div>
      {showMap && <MiniMap rows={placed} radius={radius} centre={centre} centreLabel={centreLabel} kn={kn} typeLabel={typeLabel} onPick={onPick} />}
    </div>
  );
}

function HeroPhoto({ photo, kn }: { photo: CategoryPhoto; kn: boolean }) {
  const src = (w: number) => `/assets/photos/categories/${photo.file}-${w}.webp`;
  return (
    <figure className="cat-hero-photo" data-testid="hero-photo">
      <img src={src(960)} srcSet={`${src(480)} 480w, ${src(960)} 960w`} sizes="(max-width: 720px) 100vw, 720px"
        alt={kn && photo.generated ? photo.altKn : photo.alt} width={960} height={400} loading="eager" decoding="async"
        style={photo.focus ? { objectPosition: photo.focus } : undefined} />
      <figcaption>
        {photo.generated ? (
          <span>{kn ? "AI ರಚಿತ ಮಾದರಿ ಚಿತ್ರ, ಪಟ್ಟಿಯ ಅಂಗಡಿ ಅಲ್ಲ" : "AI-generated sample, not a listed place"}</span>
        ) : <>
          <span>{kn ? "ಮಾದರಿ ಚಿತ್ರ, ಪಟ್ಟಿಯ ಅಂಗಡಿ ಅಲ್ಲ" : "Sample photo, not a listed place"}</span>
          <a href={photo.source} target="_blank" rel="noopener noreferrer" data-testid="hero-photo-credit">
            {photo.author} · {photo.licence} · Wikimedia Commons</a>
        </>}
      </figcaption>
    </figure>
  );
}

function MiniMap({ rows, radius, centre, centreLabel, kn, typeLabel, onPick }: {
  rows: (HeroRow & { lat: number; lon: number })[]; radius: number; centre: Placed; centreLabel: string; kn: boolean;
  typeLabel: (t: string) => string; onPick: (id: string) => void;
}) {
  const S = 340, half = S / 2, scale = (half - 16) / (radius * 1000);
  const cos = Math.cos((centre.lat * Math.PI) / 180);
  const dots = rows.map((r) => ({ r, x: half + (r.lon - centre.lon) * 111320 * cos * scale, y: half - (r.lat - centre.lat) * 111320 * scale }))
    .filter((d) => metresBetween(centre, d.r) <= radius * 1000);
  const types = [...new Set(dots.map((d) => d.r.type))];
  // Several types can share one icon colour (all hardware kinds do), so the map gives each type its own colour.
  const inks = new Set(types.map((t) => shopTint(t).ink));
  const colour = (t: string) => (inks.size === types.length ? shopTint(t).ink : DOT_COLOURS[types.indexOf(t) % DOT_COLOURS.length]);
  const rings = radius === 1 ? [250, 500, 1000] : radius === 3 ? [1000, 2000, 3000] : [1000, 3000, 5000];
  const key = (id: string) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(id); } };
  return (
    <div className="cat-hero-map" data-testid="hero-map">
      <p>{kn ? `ನಕ್ಷೆಯಲ್ಲಿ ಗುರುತಿಸಿದ ${dots.length} ಸ್ಥಳಗಳು. ಚುಕ್ಕೆ ಒತ್ತಿ.` : `${dots.length} places with an exact map position. Tap a dot.`}</p>
      <svg viewBox={`0 0 ${S} ${S}`} role="group" aria-label={kn ? "ಮಿನಿ ನಕ್ಷೆ" : "Mini-map"}>
        <rect width={S} height={S} className="cat-hero-grid" />
        {rings.map((m) => <g key={m}>
          <circle cx={half} cy={half} r={m * scale} className="cat-hero-ring" />
          <text x={half + 4} y={half - m * scale + 12} className="cat-hero-ringtext">{km(m)}</text>
        </g>)}
        {dots.map(({ r, x, y }) => <g key={r.id} role="button" tabIndex={0} aria-label={`${r.name} · ${typeLabel(r.type)}`}
          className="cat-hero-dot" onClick={() => onPick(r.id)} onKeyDown={key(r.id)}>
          <title>{r.name}</title>
          <circle cx={x} cy={y} r={11} fill="transparent" />
          <circle cx={x} cy={y} r={5.5} fill={colour(r.type)} stroke="#fff" strokeWidth={2} />
        </g>)}
        <circle cx={half} cy={half} r={16} className="cat-hero-halo" />
        <circle cx={half} cy={half} r={8} className="cat-hero-centre" />
        <text x={half} y={half + 27} textAnchor="middle" className="cat-hero-centretext">{centreLabel}</text>
      </svg>
      <ul className="cat-hero-legend">{types.map((t) =>
        <li key={t}><i style={{ background: colour(t) }} />{typeLabel(t)}</li>)}
      </ul>
    </div>
  );
}

/* Drawn scenes. Strokes use the category ink (currentColor); fills are soft tones. */
const stroke = { stroke: "currentColor", strokeWidth: 2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
function frame(children: ReactNode) {
  return <svg viewBox="0 0 170 130" fill="none" {...stroke}>{children}</svg>;
}
const steam = <g className="cat-hero-steam"><path d="M0 0c5-5-3-7 2-12" /><path d="M9 0c5-5-3-7 2-12" /><path d="M18 0c5-5-3-7 2-12" /></g>;

function scene(category: string): ReactNode {
  switch (category) {
    case "restaurants": return frame(<>
      <rect x="10" y="40" width="150" height="78" rx="6" fill="#fff8ef" />
      <path d="M2 40 14 12h142l12 28Z" fill="#ff8a4c" />
      <path d="M2 40q14 14 28 0 14 14 28 0 14 14 28 0 14 14 28 0 14 14 28 0 14 14 28 0" fill="#fff" />
      <path d="M30 12 26 40M58 12v28M112 12v28M140 12l4 28" stroke="#fff" strokeWidth="6" />
      <rect x="10" y="98" width="150" height="20" fill="#ffb36b" />
      <path d="M22 72h44q-2 22-22 22T22 72Z" fill="#ff9d5c" />
      <g transform="translate(34 64)">{steam}</g>
      <ellipse cx="108" cy="88" rx="30" ry="8" fill="#fff" /><path d="M84 86l48-10-2 10Z" fill="#f7c66b" />
      <circle cx="94" cy="90" r="4" fill="#7cc36f" stroke="none" /><circle cx="104" cy="91" r="4" fill="#f06d5b" stroke="none" />
      <path d="M142 62h10l-2 26h-6Z" fill="#fff" /><rect x="143.5" y="70" width="7" height="16" fill="#c98b52" stroke="none" />
    </>);
    case "cafes-juice": return frame(<>
      <rect x="18" y="96" width="140" height="22" rx="4" fill="#ffd98a" />
      <path d="M30 56h28l-4 40H34Z" fill="#fff" /><path d="M33 70h22l-2 26H35Z" fill="#c98b52" stroke="none" />
      <g transform="translate(34 48)">{steam}</g>
      <path d="M74 44h34l-6 52H80Z" fill="#fff" /><path d="M77 58h28l-4 38H81Z" fill="#ffb347" stroke="none" />
      <path d="M96 44l8-22h10" /><circle cx="84" cy="70" r="3" fill="#fff" stroke="none" /><circle cx="94" cy="80" r="2.5" fill="#fff" stroke="none" />
      <path d="M122 60h26q2 0 2 2v6q0 14-15 14t-15-14v-6q0-2 2-2Z" fill="#fff" /><path d="M150 66q8 0 8 6t-8 6" />
      <circle cx="40" cy="26" r="10" fill="#ffe7a8" stroke="none" />
    </>);
    case "kirana": return frame(<>
      <rect x="12" y="30" width="146" height="88" rx="6" fill="#fff8e6" />
      <path d="M6 30h158l-8-18H14Z" fill="#7cbf6a" />
      <path d="M22 46h126M22 66h126" />
      {[28, 50, 72, 94, 116, 136].map((x, i) => <rect key={x} x={x} y="34" width="14" height="12" rx="2" fill={["#ffbd60", "#f06d5b", "#7cc36f", "#91baff", "#ffd181", "#c98bff"][i]} />)}
      {[30, 54, 78, 102, 126].map((x, i) => <circle key={x} cx={x + 6} cy="60" r="6" fill={["#ff9d5c", "#ffd181", "#7cc36f", "#f06d5b", "#ffbd60"][i]} />)}
      <path d="M26 118v-26q0-8 12-8t12 8v26Z" fill="#e9c58a" /><path d="M30 92h16" />
      <path d="M58 118v-22q0-7 10-7t10 7v22Z" fill="#f3d9a6" />
      <rect x="96" y="80" width="54" height="38" fill="#fff" /><path d="M96 92h54" />
    </>);
    case "bakeries": return frame(<>
      <rect x="14" y="58" width="142" height="60" rx="8" fill="#fff" />
      <path d="M14 82h142" />
      <path d="M30 58V40q0-12 14-12t14 12v18" fill="#ffe0f0" /><path d="M30 46h28" /><circle cx="44" cy="24" r="4" fill="#f06d5b" />
      <ellipse cx="92" cy="74" rx="14" ry="7" fill="#ffbb71" /><ellipse cx="124" cy="74" rx="14" ry="7" fill="#f7c66b" />
      <path d="M86 72q6-3 12 0M118 72q6-3 12 0" />
      <path d="M26 106q10-14 26 0Z" fill="#e8a25a" /><path d="M64 106q10-14 26 0Z" fill="#ffbb71" /><path d="M102 106q10-14 26 0Z" fill="#e8a25a" />
      <path d="M140 102h12v10h-12z" fill="#ffd181" />
    </>);
    case "pharmacies": case "hospitals": return frame(<>
      <rect x="20" y="34" width="130" height="84" rx="8" fill="#fff" />
      <rect x="64" y="10" width="42" height="34" rx="8" fill="#fff" />
      <path d="M80 16h10v8h8v10h-8v8H80v-8h-8V24h8Z" fill="#ec6375" />
      {[34, 64, 94, 124].map((x) => <rect key={x} x={x} y="54" width="14" height="14" rx="3" fill="#cfe3ff" />)}
      <path d="M70 118V90h30v28" fill="#ffe8e8" />
      <rect x="128" y="88" width="18" height="30" rx="4" fill="#ffd6dc" /><path d="M128 98h18" />
      <path d="M24 108l12-12 8 8-12 12q-4 4-8 0t0-8Z" fill="#fff" /><path d="M30 102l8 8" />
    </>);
    case "schools": case "colleges": case "tuition-preschools": return frame(<>
      <path d="M85 20V4l14 5-14 5" fill="#ffcc69" />
      <path d="M22 60l63-38 63 38" fill="#9bc4ff" />
      <rect x="30" y="58" width="110" height="60" fill="#fff" />
      {[40, 62, 98, 120].map((x) => <rect key={x} x={x} y="70" width="12" height="14" rx="2" fill="#cfe3ff" />)}
      <path d="M74 118V92h22v26" fill="#ffd98a" /><circle cx="85" cy="46" r="7" fill="#fff" />
      <path d="M6 118h158" />
      <rect x="146" y="100" width="18" height="6" fill="#f06d5b" /><rect x="148" y="94" width="14" height="6" fill="#7cc36f" />
    </>);
    case "home-hardware": return frame(<>
      <rect x="8" y="16" width="154" height="102" rx="8" fill="#fbfcf3" />
      <path d="M20 34h40" /><path d="M24 34v10M40 34v14M56 34v10" />
      <path d="M78 26l18 18-6 6-18-18Z" fill="#c9d48a" /><path d="M90 44l-30 30" strokeWidth="4" />
      <path d="M112 30a12 12 0 1 1 18 10v8h-10v-8a12 12 0 0 1-8-10Z" fill="#ffe27a" /><path d="M120 54h10" />
      <path d="M22 118V84h34v34" fill="#9bd0ff" /><path d="M22 92h34" /><path d="M32 84q7-10 14 0" />
      <path d="M70 118V96l12-8h18l12 8v22Z" fill="#e8c38a" />
      <rect x="124" y="82" width="28" height="36" rx="3" fill="#fff" /><path d="M124 94h28M138 82v36" />
    </>);
    case "apartments": return frame(<>
      <rect x="18" y="30" width="44" height="88" fill="#fff" /><rect x="70" y="10" width="46" height="108" fill="#eef4ff" />
      <rect x="124" y="46" width="34" height="72" fill="#fff" />
      {[40, 56, 72, 88].map((y) => <g key={y}><rect x="26" y={y} width="10" height="8" fill="#cfe3ff" /><rect x="44" y={y} width="10" height="8" fill="#cfe3ff" /></g>)}
      {[20, 36, 52, 68, 84].map((y) => <g key={y}><rect x="78" y={y} width="10" height="8" fill="#ffe7a8" /><rect x="98" y={y} width="10" height="8" fill="#cfe3ff" /></g>)}
      <circle cx="10" cy="104" r="10" fill="#8fcf8a" /><path d="M10 104v14" />
      <circle cx="164" cy="100" r="8" fill="#8fcf8a" /><path d="M6 118h158" />
    </>);
    default: return <span className="cat-hero-icon"><ShopIcon kind={TINT_OF[category] ?? category} /></span>;
  }
}
