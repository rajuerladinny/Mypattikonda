import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { request } from "./api";

/* Mana Ooru ("our town"): one app serving several towns. Every API call says which town it is for
   (the X-Location header, added by api.request); this context gives components the town's name and
   details. Phase 1 keeps the chosen town on the phone; phase 2 moves it into the address (/adoni/...). */

export const DEFAULT_OORU = "pattikonda";
const STORE = "mana-ooru";

export interface Ooru {
  slug: string;
  name_en: string;
  name_te: string;
  district: string;
  district_te: string | null;
  state: string;
  status?: "draft" | "published";
  is_default?: boolean;
  latitude?: number;
  longitude?: number;
  mandi_market?: string;
}

/** Shown until /api/location answers, so the default town never flashes a blank name. */
const KNOWN: Record<string, Ooru> = {
  pattikonda: { slug: "pattikonda", name_en: "Pattikonda", name_te: "పత్తికొండ", district: "Kurnool", district_te: "కర్నూలు",
    state: "Andhra Pradesh", latitude: 15.4, longitude: 77.52, mandi_market: "Pattikonda" },
};

function readStored(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("ooru");
    const slug = (fromUrl ?? localStorage.getItem(STORE) ?? DEFAULT_OORU).toLowerCase();
    return /^[a-z][a-z0-9-]{1,39}$/.test(slug) ? slug : DEFAULT_OORU;
  } catch {
    return DEFAULT_OORU;
  }
}

let current = readStored();

/** The town slug every API call is made for. */
export function ooruSlug(): string {
  return current;
}

/** For URLs the browser fetches by itself (images, beacons) where no header can be added. */
export function withOoru(url: string): string {
  if (current === DEFAULT_OORU) return url;
  return `${url}${url.includes("?") ? "&" : "?"}ooru=${encodeURIComponent(current)}`;
}

/** Switch town: remembered on this phone, then a fresh start so no other town's data stays on screen. */
export function chooseOoru(slug: string) {
  try {
    if (slug === DEFAULT_OORU) localStorage.removeItem(STORE); else localStorage.setItem(STORE, slug);
  } catch { /* private mode: the choice lasts for this page only */ }
  current = slug;
  window.location.assign("/");
}

interface Ctx { town: Ooru; ready: boolean; towns: Ooru[]; choose: (slug: string) => void }
const OoruContext = createContext<Ctx | null>(null);

export function OoruProvider({ children }: { children: ReactNode }) {
  const slug = current;
  const here = useQuery({
    queryKey: ["ooru", slug],
    staleTime: 30 * 60_000,
    retry: (n, err) => (err as { status?: number }).status !== 404 && n < 2,
    queryFn: () => request<Ooru>("/location"),
  });
  const list = useQuery({
    queryKey: ["ooru-list"],
    staleTime: 30 * 60_000,
    queryFn: () => request<Ooru[]>("/locations"),
  });
  // A remembered town that no longer exists: go back to the default rather than show errors everywhere.
  useEffect(() => {
    if ((here.error as { status?: number } | null)?.status === 404 && slug !== DEFAULT_OORU) chooseOoru(DEFAULT_OORU);
  }, [here.error, slug]);
  const choose = useCallback((s: string) => { if (s !== slug) chooseOoru(s); }, [slug]);
  const value = useMemo<Ctx>(() => ({
    town: here.data ?? KNOWN[slug] ?? { ...KNOWN[DEFAULT_OORU], slug, name_en: "", name_te: "" },
    ready: here.isSuccess,
    towns: list.data ?? [],
    choose,
  }), [here.data, here.isSuccess, list.data, slug, choose]);
  return <OoruContext.Provider value={value}>{children}</OoruContext.Provider>;
}

export function useOoru(): Ctx {
  const ctx = useContext(OoruContext);
  if (!ctx) throw new Error("useOoru outside OoruProvider");
  return ctx;
}
