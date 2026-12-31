import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

interface Tick { id: string; icon: string; kind: string; text_en: string; text_te: string; url: string }

export const useTicker = () => useQuery({ queryKey: ["ticker"], staleTime: 5 * 60_000, refetchInterval: 5 * 60_000,
  queryFn: () => request<{ items: Tick[] }>("/ticker") });

/** One scrolling strip under the Home hero with what's worth knowing today: notices, weather, prices,
 *  holidays, Tirumala bookings, new shops, offers, last dates and doctors. Every item opens its page.
 *  Pauses on hover, focus or touch; stands still (and wraps) for people who prefer reduced motion.
 *  Built only from real items, so it's hidden when there's nothing to show. */
export function TownTicker() {
  const { pick } = useLang();
  return <Strip items={useTicker().data?.items ?? []} icon="📣" label={pick("Town today", "ఈరోజు ఊరిలో")} />;
}

/** The same strip with the market's prices alone, under a town's cards for today. Nothing while there is no recent price. */
export function PriceTicker() {
  const { pick } = useLang();
  return <Strip items={(useTicker().data?.items ?? []).filter((x) => x.kind === "price")} icon="📈" label={pick("Prices", "ధరలు")} look="price-ticker" />;
}

function Strip({ items, icon, label, look = "" }: { items: Tick[]; icon: string; label: string; look?: string }) {
  const { pick, lang } = useLang();
  const [held, setHeld] = useState(false);
  if (items.length === 0) return null;
  // Slower when there's more to read: about 4 seconds per item, never under 24 s.
  // Too few lines to fill the strip: show each once, standing still, rather than the same line on repeat.
  const still = items.length < 3;
  const speed = still ? { animation: "none" } : { animationDuration: `${Math.max(24, items.length * 4)}s` };
  const run = (copy: boolean) => (
    <ul className="ticker-run" style={speed} aria-hidden={copy || undefined}>
      {items.map((it) => (
        <li key={it.id + (copy ? "-2" : "")}>
          <Link to={it.url} tabIndex={copy ? -1 : undefined} data-kind={it.kind}
            className="town-tick" onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
            <span aria-hidden="true">{it.icon}</span>
            <span lang={lang === "te" ? "te" : undefined}>{pick(it.text_en, it.text_te)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label={label} data-held={held || undefined} data-still={still || undefined}
      className={`${look} ticker town-ticker !mt-0 !min-h-14 !rounded-2xl !border-clay !p-2 !shadow-lift`}
      onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}>
      <span className="flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-leaf-600 px-3 text-sm font-bold text-white">
        {icon} {label}
      </span>
      <span className="ticker-track">{run(false)}{!still && run(true)}</span>
    </section>
  );
}
