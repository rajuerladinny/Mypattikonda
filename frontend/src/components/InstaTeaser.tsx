import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

interface Item { id: number; handle: string | null; note: string | null }

/** Home sidebar: the newest Instagram post about the town, linking to the Instagram page. */
export function InstaTeaser() {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["instagram", 3], staleTime: 5 * 60_000, queryFn: () => request<{ items: Item[] }>("/instagram?limit=3") });
  const top = q.data?.items[0];
  if (!top) return null;
  const who = top.handle ? `@${top.handle}` : pick("New post", "కొత్త పోస్ట్");
  return (
    <Link to="/instagram" className="pd-teaser">
      <span aria-hidden="true" className="pd-teaser-icon">📸</span>
      <span className="min-w-0"><strong>{pick("{town} on Instagram", "ఇన్‌స్టాగ్రామ్‌లో {townTe}")}</strong>
        <span className="pd-teaser-sub block truncate">{who}{top.note ? ` · ${top.note}` : ""}</span></span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
