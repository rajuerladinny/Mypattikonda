import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useWords } from "./stockText";

type Area = { slug: string; name: string; name_local: string | null };

/** [a mark to put on the page, whether the reader is close to it]: what is low on a page is asked for only then. */
export function useNearScreen() {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "400px" });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near]);
  return [box, near] as const;
}

/** The city's best-known areas low on its home page, and the way to all of them. Asked for only when the reader gets near. */
export function AreaLinks() {
  const { w } = useWords();
  const { lang } = useLang();
  const { town } = useOoru();
  const [box, near] = useNearScreen();
  const q = useQuery({ queryKey: ["near-top"], queryFn: () => request<{ areas: Area[] }>("/near-top"), enabled: near, staleTime: 30 * 60_000 });
  const areas = q.data?.areas ?? [];
  if (!areas.length) return <div ref={box} className="min-h-px" />;
  const chip = "inline-flex min-h-11 items-center rounded-full border border-clay bg-white px-4 font-semibold text-ink no-underline shadow-sm transition hover:border-leaf-200 hover:bg-leaf-50";
  return (
    <section className="wrap pt-10" aria-labelledby="areas-h" data-testid="area-links">
      <h2 id="areas-h" className="mb-3">{w(`Areas of ${town.name_en}`, `${town.name_te}: ప్రాంతాలు`, `${town.name_te}: ಪ್ರದೇಶಗಳು`)}</h2>
      <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
        {areas.map((a) => <li key={a.slug}><Link className={chip} to={`/near/${a.slug}`}>{lang === "en" ? a.name : a.name_local ?? a.name}</Link></li>)}
        <li><Link className={`${chip} text-leaf-700`} to="/near">{w("All areas, A to Z", "అన్ని ప్రాంతాలు", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು")} →</Link></li>
      </ul>
    </section>
  );
}
