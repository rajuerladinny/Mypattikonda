import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useLocalities } from "./cityNearby";
import { nearBox, nearWord } from "./nearWord";
import { HERE_ID, hasChosenStart, hasPosition, inCity, isAway, metresBetween, saveHere, useFreshHere, useMyApartment, type Locality, type Origin } from "./myApartment";

/* Under the town's name on its home page: where this phone is, or the area chosen on it. A tap goes to what is around:
   Bengaluru's Nearby page, or the "Around you" list further down the same page in every other town.
   Before anything is chosen it offers to look; the phone asks for permission only after a tap, and once it is
   given no other tap is needed (useFreshHere). */

const NEAR_M = 1500; // further than this from any named area, say "your location"

/** The named area nearest to a position, worked out on the phone. */
export function nearestArea(p: { lat: number; lon: number }, all: readonly Locality[]): Locality | null {
  let best: Locality | null = null, d = NEAR_M;
  for (const l of all) { const m = metresBetween(p, l); if (m <= d) { best = l; d = m; } }
  return best;
}

/** What to call the starting point: the phone's position gets the name of the nearest area. */
export function useStartName(home: Origin): string {
  const { lang } = useLang();
  const here = home.id === HERE_ID && hasPosition(home);
  const locs = useLocalities(here);
  const kn = lang === "kn", local = lang !== "en";
  if (!here) return (kn && home.name_kn) || (local && home.name_local) || home.name;
  const a = nearestArea(home, locs.data ?? []);
  return a ? (local && (a.name_local ?? a.name_kn)) || a.name : kn ? "ನಿಮ್ಮ ಸ್ಥಳ" : lang === "te" ? "మీ లొకేషన్" : "your location";
}

/** Goes to the places close by. That part of the page comes later on a slow phone: the tap waits for it, unless the reader scrolls on. */
const toAround = () => {
  const from = window.scrollY;
  const go = () => {
    const box = document.getElementById("around-you");
    box?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return !!box;
  };
  if (go()) return;
  const wait = new MutationObserver(() => { if (Math.abs(window.scrollY - from) > 40 || go()) wait.disconnect(); });
  wait.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => wait.disconnect(), 15_000);
};
const box = nearBox;

/** `tapped`: the button was already tapped while this code was on its way (NearDoor). */
export function NearYou({ tapped = false }: { tapped?: boolean }) {
  const { lang } = useLang();
  const town = useOoru().town;
  const t = (en: string, kn: string, te: string) => (lang === "kn" ? kn : lang === "te" ? te : en);
  const [home] = useMyApartment();
  const name = useStartName(home);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const pilot = town.slug === "bengaluru";

  useFreshHere(home);

  const locate = () => {
    if (!navigator.geolocation) { setProblem(t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲಾಗದು.", "ఈ ఫోన్ లొకేషన్ ఇవ్వలేదు.")); return; }
    setBusy(true); setProblem("");
    navigator.geolocation.getCurrentPosition((p) => {
      setBusy(false);
      if (!saveHere(p.coords.latitude, p.coords.longitude)) setProblem(t(`You seem to be outside ${town.name_en}.`, "ನೀವು ಬೆಂಗಳೂರಿನ ಹೊರಗೆ ಇರುವಂತಿದೆ.", `మీరు ${town.name_te} బయట ఉన్నట్టున్నారు.`));
    }, () => { setBusy(false); setProblem(t("Couldn't get your location.", "ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ.", "లొకేషన్ రాలేదు.")); },
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
  };

  useEffect(() => { if (tapped) locate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, for that one tap

  const choose = t("Choose your area", "ನಿಮ್ಮ ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ", "మీ ప్రాంతం ఎంచుకోండి");
  if (hasChosenStart() && (pilot || (isAway(home) && hasPosition(home) && inCity(home)))) {
    const label = <><span aria-hidden="true">📍</span><span>{t(`Near ${name}`, `${name} ಹತ್ತಿರ`, `${name} దగ్గర`)}</span><span aria-hidden="true">{pilot ? "→" : "↓"}</span></>;
    return pilot ? <Link className={box} to="/neighbourhood" data-testid="near-you">{label}</Link>
      : <button type="button" className={`${box} cursor-pointer border-0 text-base`} style={{ fontFamily: "inherit" }} onClick={toAround} data-testid="near-you">{label}</button>;
  }
  return <div data-testid="near-you">
    <button type="button" className={`${box} cursor-pointer border-0 text-base`} style={{ fontFamily: "inherit" }} onClick={locate} disabled={busy}>
      <span aria-hidden="true">📍</span>{nearWord(busy ? "finding" : "find", lang)}</button>
    {problem && <p className="mb-3 mt-0" role="status">{problem} {pilot ? <Link className="font-bold text-turmeric-200" to="/near">{choose}</Link>
      : <a className="font-bold text-turmeric-200" href="#around-you" onClick={(e) => { e.preventDefault(); toAround(); }}>{choose}</a>}</p>}
  </div>;
}
