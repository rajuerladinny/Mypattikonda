import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api, type AdPlacement, type SponsoredAd } from "../api";
import { loadAdSense, useConsent } from "../ads";
import { useLang } from "../i18n";
import { withOoru } from "../ooru";

/** One ad position. Shows a local sponsored ad if one is booked for this placement; otherwise a
 *  Google AdSense unit, but only when an admin has turned AdSense on and the visitor allowed it.
 *  Never used on Emergency, forms or the admin. */
export function AdSlot({ placement }: { placement: AdPlacement }) {
  const ads = useQuery({ queryKey: ["ads", placement], queryFn: () => api.ads(placement), staleTime: 5 * 60_000 });
  const cfg = useQuery({ queryKey: ["site-config"], queryFn: api.siteConfig, staleTime: 30 * 60_000 });
  const consent = useConsent();
  const ad = ads.data?.[0];
  if (ad) return <Sponsored ad={ad} />;
  const adsense = cfg.data?.adsense;
  const slot = adsense?.slots[placement];
  if (adsense?.enabled && adsense.client && slot && consent === "yes") return <GoogleAd client={adsense.client} slot={slot} />;
  return null;
}

function Sponsored({ ad }: { ad: SponsoredAd }) {
  const { t } = useLang();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    // Count one view when at least half the ad has been on screen.
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        const body = JSON.stringify({ ids: [ad.id] });
        fetch(withOoru("/api/ads/views"), { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
      }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [ad.id]);
  return (
    <aside ref={ref} className="ad-slot" aria-label={t("ad.sponsored")}>
      <p className="ad-label">{t("ad.sponsored")}</p>
      <a href={ad.click_url} target="_blank" rel="sponsored noopener" className="ad-link">
        <img src={ad.image.src} srcSet={ad.image.srcset} sizes="(min-width: 1024px) 970px, 100vw"
          width={ad.image.width} height={ad.image.height} alt={ad.alt_text} loading="lazy" decoding="async" />
        <span className="ad-title">{ad.title}</span>
      </a>
      <p className="ad-by">{t("ad.by", { a: ad.advertiser })}</p>
    </aside>
  );
}

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

function GoogleAd({ client, slot }: { client: string; slot: string }) {
  const { t } = useLang();
  const pushed = useRef(false);
  useEffect(() => {
    loadAdSense(client);
    if (pushed.current) return;
    pushed.current = true;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked by an ad blocker */ }
  }, [client]);
  return (
    <aside className="ad-slot ad-google" aria-label={t("ad.sponsored")}>
      <p className="ad-label">{t("ad.sponsored")}</p>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={client} data-ad-slot={slot}
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
