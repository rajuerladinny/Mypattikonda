import { useState } from "react";

type Totals = { count: number; bytes: number };
export type Traffic = Record<string, Totals>;
type Props = {
  days: { day: string; traffic?: Traffic | null }[];
  to: string;
  w: (en: string, te: string, kn: string) => string;
};

const defaults = { fixed: "1500", included: "5", rate: "14", budget: "2000" };
const money = (value: number) => "₹" + Math.round(value).toLocaleString("en-IN");
const size = (bytes: number) => bytes >= 1e9 ? (bytes / 1e9).toFixed(2) + " GB"
  : bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + " MB" : Math.ceil(bytes / 1e3) + " KB";

export function TrafficBudget({ days, to, w }: Props) {
  const [rates, setRates] = useState(defaults);
  const labels: Record<string, string> = {
    images: w("Images", "చిత్రాలు", "ಚಿತ್ರಗಳು"),
    assets: w("Scripts, styles and fonts", "స్క్రిప్టులు, శైలులు, ఫాంట్లు", "ಸ್ಕ್ರಿಪ್ಟ್, ಶೈಲಿ ಮತ್ತು ಫಾಂಟ್‌ಗಳು"),
    market: w("Market API", "మార్కెట్ API", "ಮಾರುಕಟ್ಟೆ API"),
    directory: w("Directory API", "స్థలాల API", "ಸ್ಥಳಗಳ API"),
    search: w("Search API", "శోధన API", "ಹುಡುಕಾಟ API"),
    other_api: w("Other APIs", "ఇతర APIలు", "ಇತರ APIಗಳು"),
    market_pages: w("Market pages", "మార్కెట్ పేజీలు", "ಮಾರುಕಟ್ಟೆ ಪುಟಗಳು"),
    bus_pages: w("Bus pages", "బస్సు పేజీలు", "ಬಸ್ ಪುಟಗಳು"),
    directory_pages: w("Directory pages", "స్థలాల పేజీలు", "ಸ್ಥಳಗಳ ಪುಟಗಳು"),
    pages: w("Other pages", "ఇతర పేజీలు", "ಇತರ ಪುಟಗಳು"),
    other: w("Other files", "ఇతర ఫైళ్లు", "ಇತರ ಫೈಲ್‌ಗಳು"),
  };
  const fields = {
    fixed: w("Fixed monthly ₹", "నెలవారీ స్థిర ఖర్చు ₹", "ತಿಂಗಳ ಸ್ಥಿರ ವೆಚ್ಚ ₹"),
    included: w("Included GB", "ప్లాన్‌లో ఉన్న GB", "ಯೋಜನೆಯ GB"),
    rate: w("₹ per extra GB", "అదనపు GB ధర ₹", "ಹೆಚ್ಚುವರಿ GB ಬೆಲೆ ₹"),
    budget: w("Monthly budget ₹", "నెల బడ్జెట్ ₹", "ತಿಂಗಳ ಬಜೆಟ್ ₹"),
  };
  // Use the selected range, excluding today and days before metering or with missing data.
  const observed = days.filter(d => d.day < to && d.traffic && Object.keys(d.traffic).length);
  const totals: Traffic = {};
  let bytes = 0;
  for (const day of observed) {
    for (const [key, value] of Object.entries(day.traffic!)) {
      const row = totals[key] ??= { count: 0, bytes: 0 };
      row.count += value.count;
      row.bytes += value.bytes;
      bytes += value.bytes;
    }
  }
  const date = new Date(to);
  const monthDays = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const gb = bytes * monthDays / Math.max(1, observed.length) / 1e9;
  const valid = Object.values(rates).every(x => x !== "" && Number.isFinite(+x) && +x >= 0) && +rates.budget > 0;
  const cost = +rates.fixed + Math.max(0, gb - +rates.included) * +rates.rate;
  const ratio = cost / +rates.budget;
  const n = observed.length;
  return <section className="my-5 rounded-2xl border border-stone-200 p-4" data-testid="traffic-budget" aria-labelledby="traffic-title">
    <h3 id="traffic-title">{w("Traffic and monthly cost", "డేటా వినియోగం, నెల ఖర్చు", "ಡೇಟಾ ಬಳಕೆ ಮತ್ತು ತಿಂಗಳ ವೆಚ್ಚ")}</h3>
    {!n ? <p>{w("Waiting for readings from a previous day.", "గత రోజు వివరాల కోసం వేచి ఉన్నాం.", "ಹಿಂದಿನ ದಿನದ ಮಾಹಿತಿಗಾಗಿ ಕಾಯುತ್ತಿದ್ದೇವೆ.")}</p> : <>
      <p className="text-sm text-stone-600">{w(`Based on ${n} measured days in this range. Today and missing days are excluded.`,
        `ఈ వ్యవధిలో ${n} రోజుల లెక్క. నేటి వివరాలు, నమోదు కాని రోజులు మినహాయించాం.`,
        `ಈ ಅವಧಿಯಲ್ಲಿ ${n} ದಿನಗಳ ಲೆಕ್ಕ. ಇಂದು ಮತ್ತು ದಾಖಲಾಗದ ದಿನಗಳನ್ನು ಬಿಟ್ಟಿದ್ದೇವೆ.`)}</p>
      <div className="my-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-50 p-3">
          <div>{w("Projected monthly traffic", "నెలకు అంచనా డేటా", "ತಿಂಗಳ ಅಂದಾಜು ಡೇಟಾ")}</div>
          <strong className="text-2xl text-emerald-900">{gb.toFixed(2)} GB</strong>
        </div>
        <div className="rounded-xl bg-stone-100 p-3">
          <div>{w("Estimated monthly cost", "నెల ఖర్చు అంచనా", "ತಿಂಗಳ ವೆಚ್ಚದ ಅಂದಾಜು")}</div>
          <strong className="text-2xl">{valid ? money(cost) : "—"}</strong>
        </div>
      </div>
      {!valid ? <p role="alert">{w("Check the amounts and enter a positive budget.", "మొత్తాలు సరిచూసి సున్నా కంటే ఎక్కువ బడ్జెట్ ఇవ్వండి.", "ಮೊತ್ತ ಪರಿಶೀಲಿಸಿ ಸೊನ್ನೆಗಿಂತ ಹೆಚ್ಚು ಬಜೆಟ್ ಕೊಡಿ.")}</p>
        : ratio >= 0.9 && <p className="rounded-lg bg-amber-100 p-3 font-bold text-amber-950" role="alert">
          {ratio >= 1 ? w("Budget reached", "బడ్జెట్ చేరింది", "ಬಜೆಟ್ ತಲುಪಿದೆ") : w("Near budget", "బడ్జెట్ దగ్గరలో", "ಬಜೆಟ್ ಹತ್ತಿರ")}
          {" · "}{Math.floor(100 * ratio)}% {w("of", "/", "/")} {money(+rates.budget)}
        </p>}
      <ul className="my-4 list-none space-y-2 p-0">{Object.entries(totals).sort((a, b) => b[1].bytes - a[1].bytes).map(([key, row]) =>
        <li key={key}>
          <div className="flex flex-wrap justify-between gap-x-3 text-sm">
            <strong>{labels[key] ?? labels.other}</strong>
            <span>{row.count.toLocaleString("en-IN")} {w("responses", "సమాధానాలు", "ಪ್ರತಿಕ್ರಿಯೆಗಳು")} · {size(row.bytes)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded bg-stone-100" aria-hidden="true"><div className="h-full rounded bg-emerald-700" style={{ width: (100 * row.bytes / (bytes || 1)) + "%" }} /></div>
        </li>)}</ul>
      <fieldset>
        <legend className="font-bold">{w("Example rates · edit for this view", "ఉదాహరణ ధరలు · ఇక్కడ మార్చండి", "ಉದಾಹರಣೆ ದರಗಳು · ಇಲ್ಲಿ ಬದಲಿಸಿ")}</legend>
        <div className="my-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label className="flex min-w-0 flex-col justify-between text-sm" key={key}>
            {fields[key]}<input className="mt-1 w-full min-w-0 rounded-lg border border-stone-300 p-2" type="number" min={key === "budget" ? 1 : 0} step="any"
              value={rates[key]} onChange={e => setRates({ ...rates, [key]: e.target.value })} />
          </label>)}
        </div>
      </fieldset>
      <p className="text-sm text-stone-600">{w("Estimate from response bodies only. Partial days can lower it. Check Render for other services, builds, taxes and the actual bill. Warnings start at 90% and never stop traffic.",
        "పంపిన డేటాతో అంచనా మాత్రమే. అసంపూర్ణ రోజులతో తక్కువగా కనిపించవచ్చు. ఇతర సేవలు, బిల్డ్‌లు, పన్నులు, అసలు బిల్లు Renderలో చూడండి. 90% నుంచి హెచ్చరిక. సేవ ఆగదు.",
        "ಕಳುಹಿಸಿದ ಡೇಟಾದ ಅಂದಾಜು ಮಾತ್ರ. ಅಪೂರ್ಣ ದಿನಗಳಿಂದ ಕಡಿಮೆ ತೋರಬಹುದು. ಇತರ ಸೇವೆ, ಬಿಲ್ಡ್, ತೆರಿಗೆ ಮತ್ತು ನಿಜವಾದ ಬಿಲ್ Renderನಲ್ಲಿ ನೋಡಿ. 90% ರಿಂದ ಎಚ್ಚರಿಕೆ. ಸೇವೆ ನಿಲ್ಲುವುದಿಲ್ಲ.")}</p>
    </>}
  </section>;
}
