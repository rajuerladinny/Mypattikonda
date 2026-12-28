import { ta } from "./adminLang";

/* What each town still needs: a line for every town at the top, and the grouped list on the town's own card.
   The server decides what is ready (app/town_checklist.py and routers/ooru._readiness). */

export interface Check { key: string; ok: boolean; label_en: string; have: number | string; tab: string | null; group: string; must: boolean; note?: string | null }
type Row = { slug: string; name_en: string; status: string; address: string; readiness: Check[] };

const GROUPS: [string, string, string][] = [["basics", "🏷️", "Basics"], ["places", "📍", "Places"], ["language", "🗣️", "Language"],
  ["pages", "🔎", "Pages for Google"], ["travel", "🧭", "Travel"], ["local", "☎️", "Local details"]];

export const mustLeft = (r: Check[]) => r.filter((c) => c.must && !c.ok);
const extraLeft = (r: Check[]) => r.filter((c) => !c.must && !c.ok);

const Bar = ({ done, all, green }: { done: number; all: number; green: boolean }) =>
  <span className="block h-2 overflow-hidden rounded-full bg-clay" aria-hidden="true"><span className={`block h-full rounded-full ${green ? "bg-leaf-700" : "bg-turmeric-400"}`} style={{ width: `${(100 * done) / all}%` }} /></span>;

export function TownsAtAGlance({ towns }: { towns: Row[] }) {
  const rows = [...towns].sort((a, b) => mustLeft(b.readiness).length - mustLeft(a.readiness).length || extraLeft(b.readiness).length - extraLeft(a.readiness).length);
  return <section className="mt-6" aria-labelledby="glance-h" data-testid="towns-glance">
    <h3 id="glance-h" className="m-0">{ta("What each town still needs")}</h3>
    <ul className="m-0 mt-3 grid list-none gap-2 p-0">
      {rows.map((t) => {
        const must = mustLeft(t.readiness), extra = extraLeft(t.readiness), done = t.readiness.length - must.length - extra.length;
        return <li key={t.slug}><a href={`#town-${t.slug}`} className="block rounded-2xl border border-clay bg-white px-4 py-3 text-ink no-underline">
          <span className="mb-1 flex justify-between gap-3"><b>{t.name_en}{t.status === "draft" && <span className="muted font-normal"> · {ta("Draft")}</span>}</b>
            <span className="small whitespace-nowrap">{done} / {t.readiness.length} {ta("ready")}</span></span>
          <Bar done={done} all={t.readiness.length} green={!must.length} />
          <span className="small mt-1 block">{must.length ? <><b>{ta("Must have")}:</b> {must.map((c) => ta(c.label_en)).join(" · ")}</> : <>✅ {ta("All must-haves are ready")}</>}</span>
        </a></li>;
      })}
    </ul>
  </section>;
}

export function TownChecklist({ town }: { town: Row }) {
  const must = mustLeft(town.readiness).length;
  return <div className="mt-4" data-testid="town-checklist">
    <p className="m-0 font-semibold">{ta("Ready for launch")}: {town.readiness.filter((c) => c.ok).length}/{town.readiness.length}
      {must > 0 && <span className="tag !bg-turmeric-50 !text-ink ml-2">{must} {ta("must-haves left")}</span>}</p>
    <div className="mt-2 grid gap-3 sm:grid-cols-2">
      {GROUPS.map(([g, icon, label]) => {
        const lines = town.readiness.filter((c) => c.group === g);
        return lines.length > 0 && <section key={g} className="rounded-2xl bg-sand p-3" aria-label={ta(label)}>
          <h4 className="m-0 text-base">{icon} {ta(label)}</h4>
          <ul className="m-0 mt-1 grid list-none gap-2 p-0 text-sm">
            {lines.map((c) => <li key={c.key} className="flex gap-2"><span aria-label={c.ok ? ta("Ready") : ta("Not yet")} role="img">{c.ok ? "✅" : c.must ? "🟠" : "⬜"}</span>
              <span>{ta(c.label_en)} <span className="muted">({ta(String(c.have))}{c.note && <>, {ta(c.note)}</>})</span>
                {!c.ok && <>{" "}{c.must && <b>{ta("Must have")}. </b>}{c.tab
                  ? <a href={`${town.address}admin?tab=${encodeURIComponent(c.tab)}`}>{ta("Fill in")} →</a> : <i>{ta("Needs a code change")}</i>}</>}</span></li>)}
          </ul>
        </section>;
      })}
    </div>
    <p className="small muted mb-0 mt-2">🟠 {ta("needed before you tell people about the town")} · ⬜ {ta("good to have")}</p>
  </div>;
}
