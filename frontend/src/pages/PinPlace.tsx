/* Owner pin link (/pin#<key>): an editor sends a shop owner this one-time link on WhatsApp. Opened at the shop,
   one tap sends the phone's own GPS position, so distances to the shop on Mana Ooru are measured from the right
   spot. The key stays after "#" (never in server logs) and goes in the X-Pin-Key header. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";

type State = "idle" | "busy" | { done: string } | { error: string };

export function PinPlace() {
  const kn = useLang().lang === "kn";
  const t = (en: string, k: string) => (kn ? k : en);
  const key = window.location.hash.slice(1);
  const headers = { "X-Pin-Key": key };
  const q = useQuery({ queryKey: ["pin-link", key], enabled: !!key, retry: false,
    queryFn: () => request<{ name: string; locality: string }>("/pin-link", { headers }) });
  const [state, setState] = useState<State>("idle");

  const save = () => {
    if (!("geolocation" in navigator)) { setState({ error: t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲು ಆಗುವುದಿಲ್ಲ.") }); return; }
    setState("busy");
    navigator.geolocation.getCurrentPosition(async (p) => {
      try {
        await request("/pin-link", { headers, body: { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy } });
        setState({ done: t("Saved. Thank you! People nearby now see the right distance to your shop.",
          "ಉಳಿಸಲಾಗಿದೆ. ಧನ್ಯವಾದಗಳು! ಹತ್ತಿರದ ಜನರಿಗೆ ಈಗ ನಿಮ್ಮ ಅಂಗಡಿಯ ಸರಿಯಾದ ದೂರ ಕಾಣುತ್ತದೆ.") });
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : t("Couldn't save. Try again.", "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") });
      }
    }, () => setState({ error: t("Allow location for this site, then tap again.", "ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಒತ್ತಿ.") }),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  return <section className="container narrow pin-place" data-testid="pin-place">
    <meta name="robots" content="noindex" />
    <h1>{t("Put your shop on the map", "ನಿಮ್ಮ ಅಂಗಡಿಯನ್ನು ನಕ್ಷೆಯಲ್ಲಿ ಸೇರಿಸಿ")}</h1>
    {!key || q.isError ? <p className="error-box" role="alert">{q.error instanceof Error ? q.error.message
      : t("This link is incomplete. Open the full link from the message.", "ಈ ಲಿಂಕ್ ಅಪೂರ್ಣವಾಗಿದೆ. ಸಂದೇಶದಲ್ಲಿರುವ ಪೂರ್ಣ ಲಿಂಕ್ ತೆರೆಯಿರಿ.")}</p>
    : q.isLoading ? <p className="muted">…</p>
    : typeof state === "object" && "done" in state ? <p className="pin-done" role="status">{state.done}</p>
    : <>
      <p><strong>{q.data!.name}</strong>{q.data!.locality && <span className="muted"> · {q.data!.locality}</span>}</p>
      <p>{t("Stand at your shop's entrance (outside works best) and tap the button. Only the phone's location is sent, once.",
        "ನಿಮ್ಮ ಅಂಗಡಿಯ ಬಾಗಿಲ ಬಳಿ ನಿಂತು (ಹೊರಗೆ ಇದ್ದರೆ ಉತ್ತಮ) ಬಟನ್ ಒತ್ತಿ. ಫೋನ್‌ನ ಸ್ಥಳವನ್ನು ಮಾತ್ರ ಒಮ್ಮೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.")}</p>
      <button type="button" className="btn" disabled={state === "busy"} onClick={save} data-testid="pin-save">
        {state === "busy" ? t("Finding your location…", "ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…") : t("I'm at my shop now", "ನಾನು ಈಗ ನನ್ನ ಅಂಗಡಿಯಲ್ಲಿದ್ದೇನೆ")}
      </button>
      {typeof state === "object" && "error" in state && <p className="error-box" role="alert">{state.error}</p>}
    </>}
  </section>;
}
