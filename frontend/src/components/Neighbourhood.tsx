import { useState } from "react";
import { Link } from "react-router-dom";
import { areaName, useAreas, useMyArea } from "./AreaBar";
import { useLang } from "../i18n";

import { services, shops } from "./cityGuide";

function matches(rows: string[][], question: string) {
  const words = question.toLowerCase().normalize().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return rows.filter(([, en, kn, keywords]) => {
    const tokens = (en + " " + kn + " " + keywords).toLowerCase().split(" ");
    return words.some(w => w !== "repair" && w !== "ಮನೆ" && tokens.includes(w));
  });
}

export function Neighbourhood({question}: {question:string}) {
  const { lang } = useLang();
  const [slug] = useMyArea();
  const area = useAreas().find(a => a.slug === slug);
  const [business, setBusiness] = useState(false);
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);
  const tr = (en:string, kn:string) => lang === "kn" ? kn : en;
  const search = !!question.trim();
  const workers = matches(services, question);
  const stores = matches(shops, question);
  const retail = search ? stores.length > 0 && workers.length === 0 : business;
  const rows = search ? (retail ? stores : workers) : (retail ? shops : services);
  if (search && !rows.length) return null;
  const link = (key?:string) => {
    const params = new URLSearchParams();
    if (key) params.set(retail ? "category" : "skill", key);
    if (checked) params.set("verified", "1");
    if (retail && open) params.set("open", "1");
    return (retail ? "/shops" : "/home-services") + (params.size ? "?" + params : "");
  };
  const location = area ? areaName(area,lang) : tr("Bengaluru","ಬೆಂಗಳೂರು");
  return <section id="local-directory" className="mt-4 rounded-2xl border border-clay bg-leaf-50 p-4 sm:p-5" aria-labelledby="local-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id="local-title" className="m-0 text-xl">{tr("Explore " + location, location + " ಸುತ್ತಮುತ್ತ")}</h3>
      {!search && <div className="flex gap-1 rounded-full border border-clay bg-white p-1">
        {[false,true].map(value => <button key={String(value)} aria-pressed={retail === value}
          className={"cursor-pointer rounded-full border-0 px-3 py-2 text-sm font-semibold " +
            (retail === value ? "bg-leaf-900 text-white" : "bg-transparent text-leaf-900")}
          onClick={() => setBusiness(value)}>{value ? tr("Shops","ಅಂಗಡಿಗಳು") : tr("Services","ಸೇವೆಗಳು")}</button>)}
      </div>}
    </div>
    {!search && ["","whitefield","kr-puram","kodigehalli-kr-puram"].includes(slug) &&
      <Link className="mt-3 block text-sm font-semibold" to="/map?pilot=kodigehalli">
        {tr("Kodigehalli lake map · 3–5 km", "ಕೊಡಿಗೇಹಳ್ಳಿ ಕೆರೆ ನಕ್ಷೆ · 3–5 ಕಿಮೀ")} →</Link>}
    <div className="my-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
      <label className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={checked} className="accent-emerald-800"
        onChange={e => setChecked(e.target.checked)} />
        {retail ? tr("Editor-verified only","ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದವು ಮಾತ್ರ") : tr("ID-checked workers only","ಗುರುತಿನ ಚೀಟಿ ಪರಿಶೀಲಿಸಿದವರು ಮಾತ್ರ")}</label>
      {retail && <label className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={open}
        className="accent-emerald-800" onChange={e => setOpen(e.target.checked)} />{tr("Open now","ಈಗ ತೆರೆದಿವೆ")}</label>}
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {rows.map(([key,en,kn]) => <Link key={key} to={link(key)}
        className="flex min-h-12 items-center justify-between gap-1 rounded-xl border border-clay bg-white px-3 py-2 text-sm font-semibold text-leaf-900 no-underline hover:border-leaf-700">
        {tr(en,kn)} <span aria-hidden>→</span></Link>)}
    </div>
    <div className="mt-4 flex flex-wrap justify-between gap-3 text-sm">
      <Link to={link()}>{retail ? tr("Browse shops","ಅಂಗಡಿಗಳನ್ನು ನೋಡಿ") : tr("Browse workers","ಸೇವಾದಾರರನ್ನು ನೋಡಿ")} →</Link>
      <Link to={retail ? "/list-your-shop" : "/home-services/join"}>{retail ? tr("List your shop","ಅಂಗಡಿ ಸೇರಿಸಿ") : tr("Join as a worker","ಸೇವಾದಾರರಾಗಿ ಸೇರಿ")}</Link>
    </div>
  </section>;
}
