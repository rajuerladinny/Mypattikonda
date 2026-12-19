import { useEffect, useState } from "react";

type Words = [string, string, string];
type Props = { member: string; product: string; names: Record<string, Words>; T: (w: Words) => string };
type Entry = { date: string; item: string; grams: number; paid: number; fees: number; rate: number | null };
const rupees = (p: number) => "₹" + (p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const delta = (r: Entry) =>
  r.rate === null ? null : Math.round((r.grams * r.rate) / 1000) - r.paid - r.fees;
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
const id = (r: Entry) => r.date + "/" + r.item;
const valid = (r: Entry, names: Props["names"]) =>
  !!r &&
  Object.hasOwn(names, r.item) &&
  /^\d{4}-\d\d-\d\d$/.test(r.date) &&
  Number.isInteger(r.grams) &&
  r.grams > 0 &&
  r.grams <= 25000 &&
  [r.paid, r.fees, r.rate ?? 0].every((x) => Number.isSafeInteger(x) && x >= 0 && x <= 100000000) &&
  (r.rate === null || r.rate > 0);

async function ledgerKey(member:string){
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode("mana-savings-v1/"+member));
  return "mana-savings-"+Array.from(new Uint8Array(hash)).join("-");
}

export async function monthSavings(member:string){
  const key=await ledgerKey(member);
  const rows:Entry[]=JSON.parse(localStorage.getItem(key)??"[]");
  const compared=rows.filter(row=>row.date.startsWith(today().slice(0,7))&&row.rate!==null);
  if(!compared.length)return null;
  const total=compared.reduce((sum,r)=>sum+(delta(r)??0),0);
  return Number.isSafeInteger(total)?{amount:rupees(Math.abs(total)),extra:total<0}:null;
}

export function Savings({ member, ...props }: Props) {
  const [scope, setScope] = useState("");
  useEffect(() => {
    let active = true;
    async function prepare() {
      try {
        const key=await ledgerKey(member);
        if(active)setScope(key);
      } catch {
        if (active) setScope("error");
      }
    }
    void prepare();
    return () => {
      active = false;
    };
  }, [member]);
  if (!scope) return null;
  if (scope === "error")
    return <p>{props.T(["Device storage unavailable", "నిల్వ అందుబాటులో లేదు", "ಸಂಗ್ರಹಣೆ ಲಭ್ಯವಿಲ್ಲ"])}</p>;
  return (
    <details open={new URLSearchParams(location.search).get("show")==="savings"||undefined} className="mt-4 border-t pt-3">
      <summary className="cursor-pointer font-bold">
        {props.T(["My savings", "నా పొదుపు", "ನನ್ನ ಉಳಿತಾಯ"])}
      </summary>
      <Ledger {...props} scope={scope} />
    </details>
  );
}

function Ledger({ scope, product, names, T }: Omit<Props, "member"> & { scope: string }) {
  const [rows, setRows] = useState<Entry[] | null>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(scope) ?? "[]");
      if (Array.isArray(data) && data.every((r) => valid(r, names))) return data;
    } catch {
      /* Never overwrite unreadable history. */
    }
    return null;
  });
  const [month, setMonth] = useState(today().slice(0, 7));
  const [draft, setDraft] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const unavailable = T([
    "Cannot access history. Check browser storage.",
    "నిల్వను తనిఖీ చేయండి.",
    "ಸಂಗ್ರಹಣೆ ಪರಿಶೀಲಿಸಿ.",
  ]);
  if (!rows) return <p role="alert">{unavailable}</p>;
  const list = rows.filter((r) => r.date.startsWith(month));
  const compared = list.filter((r) => r.rate !== null);
  const net = compared.reduce((s, r) => s + (delta(r) ?? 0), 0);
  const difference = (p: number | null) =>
    p === null
      ? T(["No comparison", "పోలిక లేదు", "ಹೋಲಿಕೆ ಇಲ್ಲ"])
      : rupees(Math.abs(p)) +
        " " +
        (p >= 0 ? T(["saved", "పొదుపు", "ಉಳಿತಾಯ"]) : T(["extra", "అదనంగా", "ಹೆಚ್ಚುವರಿ"]));
  function save(next: Entry[]) {
    try {
      if (JSON.stringify(JSON.parse(localStorage.getItem(scope) ?? "[]")) !== JSON.stringify(rows)) {
        setError(T(["History changed. Reload first.", "మళ్లీ తెరవండి.", "ಮತ್ತೆ ತೆರೆಯಿರಿ."]));
        return false;
      }
      if (next.length) localStorage.setItem(scope, JSON.stringify(next));
      else localStorage.removeItem(scope);
      setRows(next);
      setDraft(null);
      setError("");
      return true;
    } catch {
      setError(unavailable);
      return false;
    }
  }
  const remove = T(["Delete", "తొలగించు", "ಅಳಿಸಿ"]);
  return (
    <>
      <p className="small my-2">
        {T([
          "Saved in this browser only. Anyone with this device may see it. Clearing site data erases it.",
          "ఈ బ్రౌజర్‌లో మాత్రమే. పరికరంలో ఇతరులు చూడవచ్చు. డేటా తొలగిస్తే పోతుంది.",
          "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ. ಸಾಧನದಲ್ಲಿ ಇತರರು ನೋಡಬಹುದು. ಡೇಟಾ ಅಳಿಸಿದರೆ ಕಳೆದುಹೋಗುತ್ತದೆ.",
        ])}
      </p>
      <select
        className="input"
        aria-label={T(["Month", "నెల", "ತಿಂಗಳು"])}
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      >
        {[...new Set([today().slice(0, 7), month, ...rows.map((r) => r.date.slice(0, 7))])]
          .sort()
          .reverse()
          .map((m) => (
            <option key={m}>{m}</option>
          ))}
      </select>
      <div className="my-3 rounded-xl bg-emerald-900 p-4 text-white" aria-live="polite">
        <strong className="text-xl">{difference(compared.length ? net : null)}</strong>
        <div>
          {rupees(list.reduce((s, r) => s + r.paid + r.fees, 0))} {T(["spent", "ఖర్చు", "ವೆಚ್ಚ"])} ·{" "}
          {compared.length}/{list.length} {T(["compared", "పోల్చినవి", "ಹೋಲಿಸಲಾಗಿದೆ"])}
        </div>
      </div>
      {!draft ? (
        <button
          className="btn"
          onClick={() => setDraft({ date: today(), item: product, grams: 0, paid: 0, fees: 0, rate: null })}
        >
          {T(["Record purchase", "కొనుగోలు నమోదు", "ಖರೀದಿ ದಾಖಲಿಸಿ"])} · {T(names[product])}
        </button>
      ) : (
        <form
          className="grid gap-2"
          key={id(draft)}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const amount = (key: string) => Math.round(Number(data.get(key)) * 100);
            const entry = {
              item: draft.item,
              date: String(data.get("date")),
              grams: Math.round(Number(data.get("kg")) * 1000),
              paid: amount("paid"),
              fees: amount("fees"),
              rate: data.get("rate") ? amount("rate") : null,
            };
            const rest = rows.filter((r) => !draft.grams || id(r) !== id(draft));
            if (!valid(entry, names) || entry.date > today()) {
              setError(T(["Check the values", "విలువలు తనిఖీ చేయండి", "ಮೌಲ್ಯಗಳನ್ನು ಪರಿಶೀಲಿಸಿ"]));
              return;
            }
            if (rest.some((r) => id(r) === id(entry))) {
              setError(
                T(["Already recorded. Edit the daily total below.", "రోజు మొత్తం సవరించండి.", "ದಿನದ ಮೊತ್ತ ತಿದ್ದಿ."]),
              );
              return;
            }
            if (save([entry, ...rest].sort((a, b) => b.date.localeCompare(a.date))))
              setMonth(entry.date.slice(0, 7));
          }}
        >
          <strong>
            {T(names[draft.item])} ·{" "}
            {T(["After returns, enter the daily total", "రిటర్నుల తర్వాత రోజు మొత్తం", "ಹಿಂತಿರುಗಿಸಿದ ನಂತರ ದಿನದ ಮೊತ್ತ"])}
          </strong>
          <label>
            {T(["Purchase date", "తేదీ", "ದಿನಾಂಕ"])}
            <input
              className="input"
              type="date"
              name="date"
              required
              max={today()}
              defaultValue={draft.date}
            />
          </label>
          <label>
            {T(["Received (kg)", "పరిమాణం (kg)", "ಪ್ರಮಾಣ (kg)"])}
            <input
              className="input"
              type="number"
              inputMode="decimal"
              name="kg"
              required
              min=".001"
              max="25"
              step=".001"
              defaultValue={draft.grams ? draft.grams / 1000 : ""}
            />
          </label>
          <label>
            {T(["Paid before fees (₹)", "రుసుము కాకుండా (₹)", "ಶುಲ್ಕ ಹೊರತು (₹)"])}
            <input
              className="input"
              type="number"
              inputMode="decimal"
              name="paid"
              required
              min="0"
              step=".01"
              defaultValue={draft.grams ? draft.paid / 100 : ""}
            />
          </label>
          <label>
            {T(["Delivery and fees (₹)", "అదనపు ఖర్చు (₹)", "ಹೆಚ್ಚುವರಿ ಶುಲ್ಕ (₹)"])}
            <input
              className="input"
              type="number"
              inputMode="decimal"
              name="fees"
              required
              min="0"
              step=".01"
              defaultValue={draft.fees / 100}
            />
          </label>
          <label>
            {T([
              "Usual price that day (₹/kg, optional)",
              "ఆ రోజు సాధారణ ధర (₹/kg, ఐచ్ఛికం)",
              "ಆ ದಿನದ ಸಾಮಾನ್ಯ ಬೆಲೆ (₹/kg, ಐಚ್ಛಿಕ)",
            ])}
            <input
              className="input"
              type="number"
              inputMode="decimal"
              name="rate"
              min=".01"
              step=".01"
              defaultValue={draft.rate ? draft.rate / 100 : ""}
            />
          </label>
          <button className="btn">{T(["Save purchase", "సేవ్", "ಉಳಿಸಿ"])}</button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setDraft(null);
              setError("");
            }}
          >
            {T(["Cancel", "రద్దు", "ರದ್ದು"])}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {list.map((r) => (
        <article className="mt-3 border-t pt-3" key={id(r)}>
          <strong>
            {T(names[r.item])} · {difference(delta(r))}
          </strong>
          <p className="small">
            {r.date} · {r.grams / 1000} kg · {rupees(r.paid)} + {rupees(r.fees)}{" "}
            {T(["fees", "రుసుము", "ಶುಲ್ಕ"])}
          </p>
          {r.rate !== null && (
            <p className="small">
              {T(["Usual price", "సాధారణ ధర", "ಸಾಮಾನ್ಯ ಬೆಲೆ"])} · {rupees(r.rate)}/kg
            </p>
          )}
          {!draft && (
            <div className="flex gap-4 py-2">
              <button className="underline" onClick={() => setDraft(r)}>
                {T(["Edit", "సవరించు", "ತಿದ್ದು"])}
              </button>
              <button
                className="underline"
                onClick={() => {
                  if (confirm(remove + " · " + T(names[r.item]) + " · " + r.date + "?"))
                    save(rows.filter((x) => x !== r));
                }}
              >
                {remove}
              </button>
            </div>
          )}
        </article>
      ))}
      {!!rows.length && !draft && (
        <button
          className="mt-4 underline"
          onClick={() => {
            if (confirm(T(["Delete all months?", "అన్ని నెలలు తొలగించాలా?", "ಎಲ್ಲಾ ತಿಂಗಳು ಅಳಿಸಬೇಕೇ?"]))) save([]);
          }}
        >
          {T(["Clear all history", "చరిత్ర తొలగించు", "ಇತಿಹಾಸ ಅಳಿಸಿ"])}
        </button>
      )}
    </>
  );
}
