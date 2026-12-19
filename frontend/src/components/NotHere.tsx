import { useState } from "react";
import { editorToken, request } from "../api";
import { contestDevice } from "./contest";
import { refreshPositions } from "./myApartment";

/* "Not here?" on a list card: a resident says the place has closed for good, or isn't at the spot shown.
   Three phones on two connections hide it (an editor's report hides it at once); an editor can restore it.
   The phone remembers what it reported so it can take the report back. */

const KEY = "mana-ooru-not-here";
type Got = { hidden: boolean; reports: number; needed: number; by?: string };

function mine(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>; } catch { return {}; }
}
function remember(id: string, reason: string | null) {
  const all = mine();
  if (reason) all[id] = reason; else delete all[id];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode: fine */ }
}

export function NotHere({ id, name, kn }: { id: string; name: string; kn: boolean }) {
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState<string | null>(() => mine()[id] ?? null);
  const [got, setGot] = useState<Got | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const send = async (reason: "closed" | "moved") => {
    setBusy(true); setError(false);
    try {
      const r = await request<Got>(`/area-gone/${encodeURIComponent(id)}`,
        { body: { device: contestDevice(), reason, area: "kodigehalli" }, auth: !!editorToken.get() });
      remember(id, reason); setReported(reason); setGot(r); setOpen(false);
      if (r.hidden) void refreshPositions();
    } catch { setError(true); } finally { setBusy(false); }
  };
  const undo = async () => {
    setBusy(true); setError(false);
    try {
      const r = await request<Got>(`/area-gone/${encodeURIComponent(id)}`,
        { method: "DELETE", params: { device: contestDevice(), area: "kodigehalli" } });
      remember(id, null); setReported(null); setGot(r);
    } catch { setError(true); } finally { setBusy(false); }
  };

  if (reported) {
    const n = got?.reports, need = got?.needed ?? 3;
    return <div className="not-here is-done" data-testid="not-here" role="status">
      <span>{got?.hidden
        ? (kn ? "ಧನ್ಯವಾದ. ಈ ಸ್ಥಳವನ್ನು ಪಟ್ಟಿಯಿಂದ ಮರೆಮಾಡಲಾಗಿದೆ." : "Thanks. This place is now hidden from the lists.")
        : kn ? `ಧನ್ಯವಾದ. ${need} ನೆರೆಹೊರೆಯವರು ಹೇಳಿದಾಗ ಮರೆಯಾಗುತ್ತದೆ${n ? ` (${n}/${need})` : ""}.`
          : `Thanks. It's hidden once ${need} neighbours say the same${n ? ` (${n}/${need} so far)` : ""}.`}</span>
      {!got?.hidden && <button type="button" className="not-here-link" onClick={undo} disabled={busy}>{kn ? "ಹಿಂಪಡೆಯಿರಿ" : "Undo"}</button>}
      {error && <span className="not-here-err">{kn ? "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ." : "Couldn't send. Try again."}</span>}
    </div>;
  }
  if (!open) return <div className="not-here" data-testid="not-here">
    <button type="button" className="not-here-link" aria-expanded={false} onClick={() => setOpen(true)}
      aria-label={(kn ? "ಇಲ್ಲಿಲ್ಲ ಅಥವಾ ಮುಚ್ಚಿದೆ: " : "Not here or closed: ") + name}>
      {kn ? "ಇಲ್ಲಿಲ್ಲ / ಮುಚ್ಚಿದೆಯೇ?" : "Not here / closed?"}</button>
  </div>;
  return <div className="not-here is-open" data-testid="not-here" role="group" aria-label={(kn ? "ವರದಿ: " : "Report: ") + name}>
    <span>{kn ? "ಏನಾಗಿದೆ?" : "What's wrong?"}</span>
    <button type="button" className="chip" disabled={busy} onClick={() => send("closed")}>{kn ? "ಶಾಶ್ವತವಾಗಿ ಮುಚ್ಚಿದೆ" : "Closed for good"}</button>
    <button type="button" className="chip" disabled={busy} onClick={() => send("moved")}>{kn ? "ಈ ಸ್ಥಳದಲ್ಲಿ ಇಲ್ಲ" : "Not at this spot"}</button>
    <button type="button" className="not-here-link" onClick={() => setOpen(false)}>{kn ? "ರದ್ದು" : "Cancel"}</button>
    {error && <span className="not-here-err">{kn ? "ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ." : "Couldn't send. Try again."}</span>}
  </div>;
}
