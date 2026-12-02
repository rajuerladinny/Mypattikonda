import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

/** Which town a notice, event, news story or board post belongs to. Empty = Pattikonda itself. */
export interface TownRef { slug: string; name_en: string; name_te: string | null }

export const useTowns = () => useQuery({ queryKey: ["towns"], queryFn: () => request<TownRef[]>("/towns"), staleTime: 10 * 60_000 });

export function TownSelect({ id, value, onChange, label, emptyLabel }: { id: string; value: string; onChange: (slug: string) => void; label?: string; emptyLabel?: string }) {
  const { pick } = useLang();
  const city = useOoru().town.kind === "city";
  const towns = useTowns().data ?? [];
  if (towns.length === 0) return null; // no nearby towns or areas opened yet
  return (
    <div className="field">
      <label htmlFor={id}>{label ?? (city ? pick("Area", "ప్రాంతం") : pick("Town or village", "ఊరు"))}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{emptyLabel ?? pick("{town}", "{townTe}")}</option>
        {towns.map((t) => <option key={t.slug} value={t.slug}>{pick(t.name_en, t.name_te)}</option>)}
      </select>
    </div>
  );
}

/** Small label shown on items from a nearby town. */
export function TownChip({ town }: { town?: TownRef | null }) {
  const { pick } = useLang();
  if (!town) return null;
  return <span className="tag !bg-leaf-50 !text-leaf-800">📍 {pick(town.name_en, town.name_te)}</span>;
}
