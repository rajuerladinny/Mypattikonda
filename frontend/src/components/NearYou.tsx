import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useLocalities } from "./cityNearby";
import { HERE_ID, hasChosenStart, hasPosition, metresBetween, saveHere, useMyApartment, type Locality, type Origin } from "./myApartment";

/* Bengaluru's home page, under the city's name: where this phone is, or the area chosen on it, and a link to what is around.
   Before anything is chosen it offers to look; the phone asks for permission only after a tap. */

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
  const kn = lang === "kn";
  if (!here) return (kn && home.name_kn) || home.name;
  const a = nearestArea(home, locs.data ?? []);
  return a ? (kn && (a.name_local ?? a.name_kn)) || a.name : kn ? "ನಿಮ್ಮ ಸ್ಥಳ" : "your location";
}

const box = "mb-3 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-turmeric-200 px-4 py-2 text-left font-bold text-leaf-900 no-underline";

export function NearYou() {
  const kn = useLang().lang === "kn";
  const t = (en: string, k: string) => (kn ? k : en);
  const [home] = useMyApartment();
  const name = useStartName(home);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  // Someone who shared their location moves around: look again on each visit, but only where it is already allowed.
  useEffect(() => {
    if (home.id !== HERE_ID || !navigator.geolocation || !navigator.permissions?.query) return;
    let gone = false;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((s) => {
      if (gone || s.state !== "granted") return;
      navigator.geolocation.getCurrentPosition((p) => { if (!gone) saveHere(p.coords.latitude, p.coords.longitude); }, () => { /* keep the last one */ },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 });
    }).catch(() => { /* older browser */ });
    return () => { gone = true; };
  }, [home.id]);

  const locate = () => {
    if (!navigator.geolocation) { setProblem(t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲಾಗದು.")); return; }
    setBusy(true); setProblem("");
    navigator.geolocation.getCurrentPosition((p) => {
      setBusy(false);
      if (!saveHere(p.coords.latitude, p.coords.longitude)) setProblem(t("You seem to be outside Bengaluru.", "ನೀವು ಬೆಂಗಳೂರಿನ ಹೊರಗೆ ಇರುವಂತಿದೆ."));
    }, () => { setBusy(false); setProblem(t("Couldn't get your location.", "ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ.")); },
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 });
  };

  if (hasChosenStart()) return <Link className={box} to="/neighbourhood" data-testid="near-you">
    <span aria-hidden="true">📍</span><span>{t(`Near ${name}`, `${name} ಹತ್ತಿರ`)}</span><span aria-hidden="true">→</span></Link>;
  return <div data-testid="near-you">
    <button type="button" className={`${box} cursor-pointer border-0 text-base`} style={{ fontFamily: "inherit" }} onClick={locate} disabled={busy}>
      <span aria-hidden="true">📍</span>{busy ? t("Finding you…", "ಹುಡುಕಲಾಗುತ್ತಿದೆ…") : t("Find places near you", "ನಿಮ್ಮ ಹತ್ತಿರದ ಸ್ಥಳಗಳನ್ನು ಹುಡುಕಿ")}</button>
    {problem && <p className="mb-3 mt-0" role="status">{problem} <Link className="font-bold text-turmeric-200" to="/near">{t("Choose your area", "ನಿಮ್ಮ ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ")}</Link></p>}
  </div>;
}
