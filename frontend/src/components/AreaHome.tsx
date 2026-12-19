import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { useLang } from "../i18n";
import type { Offer } from "../pages/Business";
import { StartLine, useStart } from "./PilotStart";
import { ANCHOR, hasPosition, metresBetween } from "./myApartment";
import { SearchBox } from "./SearchBox";
import { LakeGuide } from "./LakeGuide";
import "./area-home.css";

const home = "/neighbourhood?tab=home";
const market = "/society/space?market=1";
const shortcuts = [
  [
    home + "&show=pulse",
    "Neighbourhood Pulse",
    "ವಾರದ ನೋಟ",
    "Weekly updates",
    "ಸ್ಥಳೀಯ ಸುದ್ದಿ",
    "M2 12h5l3-8 4 16 3-8h5",
  ],
  [
    market + "&show=buy",
    "Buy together",
    "ಒಟ್ಟಿಗೆ ಖರೀದಿಸಿ",
    "Member buying pools",
    "ಸದಸ್ಯರ ಖರೀದಿ",
    "M2 4h3l3 12h11l3-9H6M10 20h.1M18 20h.1M14 4v7m-3-3h6",
  ],
  [
    market + "&show=savings",
    "My savings",
    "ನನ್ನ ಉಳಿತಾಯ",
    "Member purchase log",
    "ಖರೀದಿ ವಿವರ",
    "M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7m1 5h-6v5h6z",
  ],
  [
    home + "&show=check",
    "Demand radar",
    "ಸ್ಥಳೀಯ ಬೇಡಿಕೆ",
    "Ask for a service",
    "ಸೇವೆ ಕೇಳಿ",
    "M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9",
  ],
  [
    home + "&show=rent",
    "Before you rent",
    "ಬಾಡಿಗೆಗೆ ಮುನ್ನ",
    "Compare homes",
    "ಮನೆ ಹೋಲಿಸಿ",
    "M2 11 12 3l10 8M5 9v12h14V9M9 21v-7h6v7",
  ],
  [
    home + "&show=opportunities",
    "Opportunity map",
    "ಅವಕಾಶಗಳ ನಕ್ಷೆ",
    "Find service gaps",
    "ಸೇವೆಗಳ ಕೊರತೆ",
    "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15",
  ],
] as const;
function Glyph({ path }: { path: string }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
const arrow = <Glyph path="M4 12h16m-7-7 7 7-7 7" />;
const day = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
function SavingsPeek({ kn }: { kn: boolean }) {
  const [result, show] = useState("");
  const [loading, pending] = useState(false);
  let member = "";
  try {
    member = localStorage.getItem("mana-ooru-member-key") ?? "";
  } catch {
    return null;
  }
  if (!member) return null;
  async function reveal() {
    if (result) {
      show("");
      return;
    }
    pending(true);
    try {
      await request("/society/space/pool", { headers: { "X-Member-Key": member } });
      const summary = await (await import("./Savings")).monthSavings(member);
      if (member !== localStorage.getItem("mana-ooru-member-key")) return;
      show(
        summary
          ? summary.amount + " " + (summary.extra ? (kn ? "ಹೆಚ್ಚುವರಿ" : "extra") : kn ? "ಉಳಿತಾಯ" : "saved")
          : kn
            ? "ಹೋಲಿಕೆ ಇಲ್ಲ"
            : "No comparisons yet",
      );
    } catch {
      show(kn ? "ಸದಸ್ಯರ ಲಿಂಕ್ ಪರಿಶೀಲಿಸಿ" : "Check your member link");
    } finally {
      pending(false);
    }
  }
  return (
    <button disabled={loading} className="ah-peek" onClick={reveal}>
      {loading
        ? "…"
        : result
          ? result + " · " + (kn ? "ಮರೆಮಾಡಿ" : "Hide")
          : kn
            ? "ಈ ತಿಂಗಳ ಉಳಿತಾಯ ನೋಡಿ"
            : "Show this month’s savings"}
    </button>
  );
}
function Summary({ kn }: { kn: boolean }) {
  const [start] = useStart();
  const origin = hasPosition(start) ? start : ANCHOR;
  const pulse = useQuery({
    queryKey: ["neighbour-needs", "bengaluru", 3, "pulse"],
    queryFn: () =>
      request<{ needs: { count: number }[]; updates: { id: string }[] }>("/neighbour-needs/pulse", {
        params: { radius: 3 },
      }),
    retry: false,
    refetchInterval: 60000,
  });
  const offers = useQuery({
    queryKey: ["resident-offers"],
    queryFn: () => request<Offer[]>("/offers"),
    retry: false,
    refetchInterval: 60000,
  });
  const today = day();
  const nearby = offers.data?.filter((o) => {
    const { latitude: lat, longitude: lon } = o.place;
    return (
      o.starts_on <= today &&
      today <= o.ends_on &&
      typeof lat === "number" &&
      typeof lon === "number" &&
      metresBetween(origin, { lat, lon }) <= 3000
    );
  });
  const checks = pulse.data?.updates.length;
  const total = pulse.data?.needs.reduce((s, n) => (n.count >= 3 ? s + n.count : s), 0);
  return (
    <>
      <section className="ah-brief">
        <Link to={home + "&show=pulse"}>
          <span>
            {kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ · ಈ ವಾರ" : "Kodigehalli this week"}
            <small>{kn ? "ಸೌಮ್ಯ ಸಂಕಲ್ಪದಿಂದ 3 ಕಿಮೀ" : "3 km around Sowmya Sankalp"}</small>
          </span>
          {arrow}
        </Link>
        {pulse.isPending ? (
          <div className="skeleton h-12" aria-busy="true" />
        ) : !pulse.isError && (!!checks || !!total) ? (
          <div className="ah-counts">
            {!!checks && (
              <span>
                <b>{checks}</b>
                {kn ? "ಸ್ಥಳ ನವೀಕರಣಗಳು" : "Verified changes"}
              </span>
            )}
            {!!total && (
              <span>
                <b>{total}</b>
                {kn ? "ಸಾರ್ವಜನಿಕ ವಿನಂತಿಗಳು" : "Published requests"}
              </span>
            )}
          </div>
        ) : (
          <Link className="ah-quiet" to={home + "&show=check"}>
            {kn ? "ಹತ್ತಿರ ಯಾವ ಸೇವೆ ಬೇಕು?" : "What would you like closer to home?"}
          </Link>
        )}
        <SavingsPeek kn={kn} />
      </section>
      <LakeGuide
        after={
          <nav className="ah-services" aria-label={kn ? "ಸ್ಥಳೀಯ ಸೇವೆಗಳು" : "Local services"}>
            <Link to={home + "&show=deals"}>
              {kn ? "ಹತ್ತಿರದ ಆಫರ್‌ಗಳು" : "Nearby offers"}
              {!offers.isError && !!nearby?.length && <b>{nearby.length}</b>}
              {arrow}
            </Link>
            <Link to="/home-services">
              {kn ? "ಮನೆ ಸೇವೆಗಳು" : "Home services"}
              {arrow}
            </Link>
          </nav>
        }
      />
    </>
  );
}
export default function AreaHome() {
  const kn = useLang().lang === "kn";
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(
      new Date(),
    ),
  );
  const greeting =
    hour < 12
      ? kn
        ? "ಶುಭೋದಯ"
        : "Good morning"
      : hour < 17
        ? kn
          ? "ಶುಭ ಮಧ್ಯಾಹ್ನ"
          : "Good afternoon"
        : kn
          ? "ಶುಭ ಸಂಜೆ"
          : "Good evening";
  return (
    <div className="wrap ah" lang={kn ? "kn" : "en"}>
      <section className="ah-hero" aria-labelledby="hero-h">
        <svg className="ah-sky" viewBox="0 0 420 200" aria-hidden="true">
          <circle cx="287" cy="75" r="52" fill="#ffce79" />
          <path
            fill="#639c88"
            d="M30 145V99h41v46h12V68h32v75h32V92h16v-9h22v63h41V72h30v75h18v-37h43v35h26V89h38v53h39v45H30z"
          />
          <path
            fill="#205744"
            d="M0 160Q17 115 62 134Q90 79 145 134Q205 92 237 136Q265 112 311 133Q329 86 371 118Q391 74 420 103V170H0Z"
          />
          <path fill="#76bca8" d="M0 150Q100 136 208 150T420 144V200H0Z" />
          <path
            stroke="#ffe6a6"
            strokeWidth="3"
            strokeLinecap="round"
            d="M267 162h46m-60 8h42m-14 9h46m-69 10h39"
          />
          <path fill="#103f37" d="M0 150q80 11 161 50H0ZM420 163q-61 11-88 37h88Z" />
          <path
            fill="none"
            stroke="#164336"
            strokeWidth="3"
            strokeLinecap="round"
            d="M153 45q8-3 14 5 4-9 14-10m6 22q6-2 10 4 4-7 11-8"
          />
        </svg>

        <div className="ah-copy">
          <div className="ah-eyebrow">{greeting} · {kn?"ಕೆಆರ್ ಪುರಂ":"KR Puram"}</div>
          <h1 id="hero-h">{kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ" : "Kodigehalli"}</h1>
          <StartLine kn={kn} radius={5} />
          <div className="ah-buttons">
            <Link to={home}>
              {kn ? "ನನ್ನ ಸುತ್ತಮುತ್ತ" : "My neighbourhood"}
              {arrow}
            </Link>
            <Link to="/map?pilot=kodigehalli" aria-label={kn ? "ಕೊಡಿಗೇಹಳ್ಳಿ ನಕ್ಷೆ" : "Kodigehalli map"}>
              <Glyph path={shortcuts[5][5]} />
              {kn ? "ನಕ್ಷೆ" : "Map"}
            </Link>
          </div>
          <div className="ah-search" data-tour="search">
            <SearchBox variant="hero" />
          </div>
        </div>
      </section>
      <section className="ah-hub" aria-labelledby="ah-title">
        <div className="ah-title">
          <h2 id="ah-title">{kn ? "ನನ್ನ ಸುತ್ತಮುತ್ತ" : "Neighbourhood hub"}</h2>
          <Link to="/neighbourhood">
            {kn ? "ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್" : "My apartment"} {arrow}
          </Link>
        </div>
        <div className="ah-cards">
          {shortcuts.map(([url, en, k, hint, kHint, path]) => (
            <Link to={url} key={url}>
              <i>
                <Glyph path={path} />
              </i>
              <span>
                <strong>{kn ? k : en}</strong>
                <small>{kn ? kHint : hint}</small>
              </span>
            </Link>
          ))}
        </div>
      </section>
      <Summary kn={kn} />
    </div>
  );
}
