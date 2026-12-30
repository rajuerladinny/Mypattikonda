import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request, type Photo } from "../api";
import { useLang } from "../i18n";

type Fact = { key: string; label_en: string; label_te: string | null; value: string; value_te: string | null; source: string };
export type Glance = { intro_en: string | null; intro_te: string | null; tagline_en: string | null; tagline_te: string | null; facts: Fact[];
  cover: { title_en: string; title_te: string | null; photo: Photo } | null;
  lists: { section: string; label_en: string; label_te: string; count: number }[];
  roads: { slug: string; name_en: string; name_te: string; km: number }[] };

export function useGlance() {
  return useQuery({ queryKey: ["town-facts"], queryFn: () => request<Glance>("/town-facts"), staleTime: 60 * 60_000 }).data;
}

/** The town in a few facts on its home page, for someone who searched only its name (backend: app/town_facts.py).
    The About page shows more of the same (TownStory). */
export function TownGlance({ data, night = false }: { data: Glance; night?: boolean }) {
  const { pick, t } = useLang();
  return (
    <div data-testid="town-glance">
      <p className={`mb-3 text-sm ${night ? "text-white/85" : "text-ink-2"}`}>{pick(data.intro_en!, data.intro_te)}</p>
      <h3 className="sr-only">{t("town.factsLabel")}</h3>
      <dl className="m-0 grid grid-flow-dense grid-cols-2 gap-2 sm:grid-cols-3">
        {data.facts.filter((f) => f.key !== "state").map((f) => (
          <div key={f.key} className={`rounded-2xl ${night ? "bg-white/10" : "bg-leaf-50"} p-3 ${f.value.length > 30 ? "col-span-2" : ""}`}>
            <dt className={`text-xs font-semibold ${night ? "text-white/75" : "text-ink-2"}`}>{pick(f.label_en, f.label_te)}</dt>
            <dd className={`m-0 font-display text-base font-extrabold ${night ? "text-white" : "text-leaf-700"} [overflow-wrap:anywhere]`} translate="no">{pick(f.value, f.value_te)}</dd>
          </div>))}
      </dl>
      {data.roads.length > 0 && (
        <>
          <h3 className={`mb-2 mt-4 text-sm ${night ? "text-turmeric-200" : ""}`}>{pick("Road distances from {town}", "{townTe} నుండి రోడ్డు దూరాలు")}</h3>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {data.roads.map((r) => (
              <li key={r.slug}><Link to={`/distance/${r.slug}`} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold no-underline ${night ? "border-white/25 text-white hover:border-white/60" : "border-clay bg-white text-ink hover:border-leaf-200"}`}>
                {pick(r.name_en, r.name_te)} <span className={night ? "text-turmeric-200" : "text-leaf-700"}>{r.km} {pick("km", "కి.మీ.")}</span></Link></li>))}
          </ul>
        </>)}
    </div>
  );
}
