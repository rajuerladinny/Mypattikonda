import type { ReactNode } from "react";

/* Simple drawings for places that have no photo yet, by what the place is. */
const draw = (x: ReactNode) => <svg viewBox="0 0 120 80" aria-hidden="true">{x}</svg>;
const TEMPLE = draw(<><path d="M60 8l5 8H55zM48 18h24l3 11H45zM43 31h34l3 13H40zM37 46h46l4 24H33z" fill="#146145" /><path d="M54 70V56a6 6 0 0112 0v14z" fill="#ffd166" /></>);
const FORT = draw(<><path d="M22 70V34h8v-8h8v8h10v-8h8v8h8v-8h8v8h10v-8h8v8h8v36z" fill="#8a5a2b" /><path d="M52 70V56a8 8 0 0116 0v14z" fill="#ffd166" /></>);
const MUSEUM = draw(<path d="M60 14L24 32h72zM28 36h8v28h-8zM46 36h8v28h-8zM66 36h8v28h-8zM84 36h8v28h-8zM22 66h76v5H22z" fill="#1c6b8f" />);
const PARK = draw(<><circle cx="44" cy="34" r="17" fill="#2f8f5b" /><circle cx="78" cy="40" r="13" fill="#146145" /><path d="M42 48h4v22h-4zM76 50h4v20h-4zM14 70h92v3H14z" fill="#8a5a2b" /></>);
const DOME = draw(<><path d="M60 8v8M36 44a24 26 0 0148 0z" fill="#5a7d8c" stroke="#5a7d8c" strokeWidth="3" /><path d="M32 46h56v24H32z" fill="#8aa9b5" /><path d="M53 70V58a7 7 0 0114 0v12z" fill="#ffd166" /></>);
const WATER = draw(<><circle cx="88" cy="22" r="10" fill="#ffd166" /><path d="M10 46q12-9 25 0t25 0 25 0 25 0v24H10z" fill="#1c6b8f" /><path d="M10 58q12-7 25 0t25 0 25 0 25 0" fill="none" stroke="#cfe8f3" strokeWidth="3" /></>);
const HILL = draw(<><path d="M8 70l32-46 18 25 12-15 42 36z" fill="#2f8f5b" /><path d="M40 24l9 13-9 6-8-7z" fill="#cfe8da" /></>);
const CAVE = draw(<><path d="M12 70q4-52 48-52t48 52z" fill="#8a5a2b" /><path d="M38 70V54a8 9 0 0116 0v16zM66 70V54a8 9 0 0116 0v16z" fill="#3b2412" /></>);

const BY_NAME: [RegExp, ReactNode][] = [[/\btombs?\b/i, DOME], [/\bcaves?\b/i, CAVE], [/\b(beach|lake|sagar)\b/i, WATER], [/museum|aircraft/i, MUSEUM],
  [/\b(parks?|gardens?|zoo|zoological|sanctuary)\b/i, PARK], [/hills?\b|giri\b|dibbalu|konda\b/i, HILL]];

export const drawing = (p: { name_en: string; kind: string }) => p.kind === "temples" ? TEMPLE : BY_NAME.find(([re]) => re.test(p.name_en))?.[1] ?? (p.kind === "forts-heritage" ? FORT : MUSEUM);

export const GOPURAM = <svg viewBox="0 0 96 110" aria-hidden="true"><path d="M48 4l5 9H43zM38 16h20l3 14H35zM33 33h30l3 16H30zM27 52h42l4 20H23zM18 75h60v29H18z" fill="#ffd166" /><path d="M41 104V89a7 7 0 0114 0v15z" fill="#04261c" /></svg>;
