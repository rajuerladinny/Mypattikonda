import { useState } from "react";
import { request, editorToken } from "../api";
import { contestDevice } from "./contest";
import { refreshPositions } from "./myApartment";

/* "I'm here": someone standing at a shop from the Kodigehalli list saves its position with the phone's own GPS.
   An editor's tap saves at once; residents' taps count when two phones agree (see backend routers/positions.py).
   Nothing is taken from Google Maps. */

type State = "idle" | "ask" | "busy" | { done: string } | { error: string };

export function ImHere({ id, name, kn, located, onSubmitted }: { id: string; name: string; kn: boolean; located: boolean; onSubmitted?:(saved:boolean)=>void }) {
  const [state, setState] = useState<State>("idle");
  const t = (en: string, k: string) => (kn ? k : en);

  const save = () => {
    if (!("geolocation" in navigator)) { setState({ error: t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲು ಆಗುವುದಿಲ್ಲ.") }); return; }
    setState("busy");
    navigator.geolocation.getCurrentPosition(async (p) => {
      try {
        const r = await request<{ saved: boolean; by: string | null }>(`/local-positions/${encodeURIComponent(id)}`, {
          body: { device: contestDevice(), lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy },
          auth: !!editorToken.get(),
        });
        onSubmitted?.(r.saved);
        if (r.saved) await refreshPositions();
        setState({ done: r.saved
          ? t("Saved. Distances to this place now use its position.", "ಉಳಿಸಲಾಗಿದೆ. ಈ ಸ್ಥಳದ ದೂರವನ್ನು ಈಗ ಅದರ ಸ್ಥಾನದಿಂದ ಅಳೆಯಲಾಗುತ್ತದೆ.")
          : t("Thank you. It is saved when one more phone at the shop agrees.", "ಧನ್ಯವಾದಗಳು. ಅಂಗಡಿಯಲ್ಲಿರುವ ಇನ್ನೊಂದು ಫೋನ್ ಒಪ್ಪಿದಾಗ ಉಳಿಸಲಾಗುತ್ತದೆ.") });
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : t("Couldn't save. Try again.", "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") });
      }
    }, () => setState({ error: t("Allow location for this site, then tap again.", "ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಒತ್ತಿ.") }),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  if (state === "idle" && located) return null; // already has a position
  if (state === "idle") return <button type="button" className="shop-here" data-testid="im-here" onClick={() => setState("ask")}
    aria-label={t("I'm at ", "ನಾನು ಇಲ್ಲಿದ್ದೇನೆ: ") + name}>{t("I'm here", "ನಾನು ಇಲ್ಲಿದ್ದೇನೆ")}</button>;
  if (state === "ask") return <div className="shop-here-ask" role="group">
    <span>{t(`Are you standing at ${name} now?`, `ನೀವು ಈಗ ${name} ಬಳಿ ನಿಂತಿದ್ದೀರಾ?`)}</span>
    <button type="button" className="btn btn-small" data-testid="im-here-yes" onClick={save}>{t("Yes, save", "ಹೌದು, ಉಳಿಸಿ")}</button>
    <button type="button" className="btn btn-small btn-quiet" onClick={() => setState("idle")}>{t("Cancel", "ರದ್ದು")}</button>
  </div>;
  if (state === "busy") return <span className="shop-here-msg" aria-live="polite">{t("Finding your location…", "ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…")}</span>;
  return <span className="shop-here-msg" role="status" data-testid="im-here-result">{"done" in state ? state.done : state.error}</span>;
}
