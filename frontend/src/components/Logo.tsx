import { useOoru } from "../ooru";

/** The town's own emblem (Pattikonda's tomato and hill, Adoni's cotton boll, Bengaluru's tree…),
 *  drawn by the server from app/logos.py, so it matches the browser tab, app icon and share picture.
 *  Admins can choose another picture or colour in the Mana Ooru towns tab. */
export function Logo({ size = 40, slug }: { size?: number; slug?: string }) {
  const { town } = useOoru();
  const s = slug ?? town.slug;
  const v = !slug || slug === town.slug ? town.logo_v : undefined;
  return <img src={logoUrl(s, v)} width={size} height={size} alt="" aria-hidden="true" className="logo" decoding="async" />;
}

export const logoUrl = (slug: string, v?: string) => `/api/brand/${slug}/logo.svg${v ? `?v=${v}` : ""}`;
