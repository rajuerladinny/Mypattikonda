import { useEffect, useRef, useState } from "react";
import data from "./metroFares.json";

const key = "mana-ooru:bengaluru:metro:v1";
const stations = new Map(data.stations.map(s => [s.id, s]));
type Route = { origin: string; destination: string };
type Shortcuts = { favourites: Route[]; recent: Route[]; remember: boolean };
const empty: Shortcuts = { favourites: [], recent: [], remember: false };
const same = (a: Route, b: Route) => a.origin === b.origin && a.destination === b.destination;

function clean(input: unknown, limit: number): Route[] {
  const routes: Route[] = [];
  if (Array.isArray(input)) for (const item of input) {
    if (!item || !stations.has(item.origin) || !stations.has(item.destination) ||
        item.origin === item.destination || routes.some(r => same(r, item))) continue;
    routes.push({origin:item.origin, destination:item.destination});
    if (routes.length === limit) break;
  }
  return routes;
}

function read(): Shortcuts {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    const remember = saved?.remember === true;
    return {favourites:clean(saved?.favourites, 10), recent:remember ? clean(saved.recent, 5) : [], remember};
  } catch { return empty; }
}

export function useMetroShortcuts() {
  const [saved, setSaved] = useState(read);
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) {
        window.clearTimeout(timer.current);
        setSaved(read());
      }
    };
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.clearTimeout(timer.current);
    };
  }, []);
  function write(next: Shortcuts) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaved(next);
      setFailed(false);
    } catch { setFailed(true); }
  }
  function history(remember: boolean) {
    window.clearTimeout(timer.current);
    write({...read(), remember, recent:[]});
  }
  function record(route: Route) {
    window.clearTimeout(timer.current);
    if (!saved.remember || !clean([route], 1).length) return;
    // Allow a rider to finish changing both station selectors.
    timer.current = window.setTimeout(() => {
      const latest = read();
      if (latest.remember) write({...latest, recent:clean([route, ...latest.recent], 5)});
    }, 1200);
  }
  function toggle(route: Route) {
    const latest = read();
    const list = latest.favourites;
    if (list.some(r => same(r, route))) write({...latest, favourites:list.filter(r => !same(r, route))});
    else if (list.length < 10) write({...latest, favourites:clean([route, ...list], 10)});
  }
  return {saved, failed, history, record, toggle};
}

type Props = {
  model: ReturnType<typeof useMetroShortcuts>;
  current: Route | null;
  choose: (route: Route) => void;
  kn: boolean;
};

export function MetroShortcuts({model, current, choose, kn}: Props) {
  const {saved, failed, history, toggle} = model;
  const [open, setOpen] = useState(false);
  const {favourites, recent, remember} = saved;
  const tr = (en: string, local: string) => kn ? local : en;
  const name = (id: string) => stations.get(id)?.[kn ? "kn" : "en"];
  const active = current && favourites.some(r => same(r, current));
  const full = !active && favourites.length >= 10;
  const list = (routes: Route[], fav: boolean) => <div data-testid={fav ? "metro-favourites" : "metro-recent"}>
    {routes.map(route => {
      const title = name(route.origin) + " → " + name(route.destination);
      return <div key={route.origin + ":" + route.destination} className="flex items-center border-t border-clay">
        <button aria-current={current && same(current, route) ? "true" : undefined}
          className="min-h-11 flex-1 cursor-pointer rounded-lg border-0 bg-transparent px-2 py-2 text-left text-sm font-semibold text-emerald-900 hover:bg-emerald-50 aria-current:bg-emerald-50"
          onClick={() => choose(route)}>{title}</button>
        {fav && <button className="size-11 cursor-pointer rounded-full border-0 bg-transparent text-xl text-stone-600 hover:bg-orange-50" aria-label={tr("Remove ", "ತೆಗೆದುಹಾಕಿ ") + title}
          onClick={() => toggle(route)}>×</button>}
      </div>;
    })}
  </div>;
  return <div className="mb-4 rounded-2xl border border-clay bg-white p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <button className="btn btn-small disabled:opacity-60" disabled={!current || full}
        aria-pressed={!!active} onClick={() => current && toggle(current)}>
        <span aria-hidden className="mr-1 text-lg">{active ? "★" : "☆"}</span>
        {active ? tr("Favourited","ಮೆಚ್ಚಿನ ಮಾರ್ಗ") : tr("Save route","ಮಾರ್ಗ ಉಳಿಸಿ")}
      </button>
      <button className="btn btn-quiet btn-small" aria-expanded={open} aria-controls="metro-saved"
        onClick={() => setOpen(!open)}>{tr("My routes","ನನ್ನ ಮಾರ್ಗಗಳು")} ({favourites.length}) {open ? "▴" : "▾"}</button>
    </div>
    {full && <p>{tr("Remove a favourite to save another.","ಹೊಸ ಮಾರ್ಗ ಉಳಿಸಲು ಒಂದು ಮೆಚ್ಚಿನ ಮಾರ್ಗ ತೆಗೆದುಹಾಕಿ.")}</p>}
    {failed && <p role="alert">{tr("Could not update routes on this device.","ಈ ಸಾಧನದಲ್ಲಿ ಮಾರ್ಗಗಳನ್ನು ಬದಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.")}</p>}
    <div id="metro-saved" hidden={!open} className="pb-2">
      <p className="mb-3 mt-3 muted">{tr("Saved in this browser only. Choosing a route keeps your passenger and return settings.",
        "ನಿಲ್ದಾಣದ ಜೋಡಿಗಳು ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ. ಪ್ರಯಾಣಿಕರ ಸಂಖ್ಯೆ ಮತ್ತು ಹಿಂದಿರುಗುವ ಆಯ್ಕೆ ಬದಲಾಗುವುದಿಲ್ಲ.")}</p>
      <strong>{tr("Favourites","ಮೆಚ್ಚಿನ ಮಾರ್ಗಗಳು")}</strong>
      {favourites.length === 0 && <p className="mt-1">{tr("Save a route to find it here.","ಮಾರ್ಗ ಉಳಿಸಿದರೆ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.")}</p>}
      {list(favourites, true)}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-clay py-2">
        <label className="flex min-h-10 items-center gap-2 font-semibold">
          <input id="metro-history" className="accent-emerald-800" type="checkbox" checked={remember} onChange={e => history(e.target.checked)} />
          {tr("Remember last 5 journeys","ಕೊನೆಯ 5 ಪ್ರಯಾಣಗಳನ್ನು ನೆನಪಿಡಿ")}
        </label>
        {recent.length > 0 && <button className="min-h-10 cursor-pointer border-0 bg-transparent text-emerald-900 underline" onClick={() => history(true)}>
          {tr("Clear history","ಇತಿಹಾಸ ಅಳಿಸಿ")}</button>}
      </div>
      {remember && <p className="mb-2 muted">{tr("Turning this off clears recent journeys.","ಈ ಆಯ್ಕೆ ತೆಗೆದರೆ ಇತ್ತೀಚಿನ ಪ್ರಯಾಣಗಳು ಅಳಿಯುತ್ತವೆ.")}</p>}
      {list(recent, false)}
    </div>
  </div>;
}
