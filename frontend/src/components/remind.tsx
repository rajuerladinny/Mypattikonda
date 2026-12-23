import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useLang } from "../i18n";

/* One tap adds one alert (the evening game reminder unless another is named) to this phone's alerts, keeping
   whatever else it already gets. Hidden where push doesn't work or the town doesn't offer that alert. */

type T3 = [en: string, te: string, kn: string];
const GAMES = {
  button: ["Remind me daily", "రోజూ గుర్తు చేయండి", "ಪ್ರತಿದಿನ ನೆನಪಿಸಿ"] as T3,
  on: ["Reminder on: every evening at 6:30", "గుర్తు ఆన్: రోజూ సాయంత్రం 6:30కు", "ನೆನಪು ಆನ್: ಪ್ರತಿದಿನ ಸಂಜೆ 6:30ಕ್ಕೆ"] as T3,
  note: ["One alert at 6:30 pm so your 🔥 streak never breaks. No sign-up.", "సాయంత్రం 6:30కు ఒక్క అలర్ట్, మీ 🔥 వరుస తెగదు. సైన్-అప్ అవసరం లేదు.", "ಸಂಜೆ 6:30ಕ್ಕೆ ಒಂದೇ ಸೂಚನೆ, ನಿಮ್ಮ 🔥 ಸರಣಿ ಮುರಿಯದು. ಸೈನ್-ಅಪ್ ಬೇಡ."] as T3,
};

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export function RemindMe({ className = "", topic = "games", words = GAMES }: { className?: string; topic?: string; words?: typeof GAMES }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const cfg = useQuery({ queryKey: ["push-config"], queryFn: api.pushConfig, staleTime: Infinity, enabled: supported() });
  const [state, setState] = useState<"idle" | "on" | "busy" | "denied" | "failed">("idle");

  useEffect(() => {
    if (!supported()) return;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg && (await reg.pushManager.getSubscription());
        if (!sub) return;
        const st = await api.pushStatus(sub.endpoint);
        if (st.subscribed && st.topics.includes(topic)) setState("on");
      } catch { /* leave the button */ }
    })();
  }, [topic]);

  if (!supported() || !cfg.data?.topics.some((t) => t.slug === topic)) return null;
  if (state === "on") return <p className={`remind-on ${className}`}>🔔 {say(...words.on)}</p>;

  async function turnOn() {
    setState("busy");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "idle");
      if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.data!.public_key) as BufferSource }));
      let topics: string[] = [];
      let area: string | undefined;
      try {
        const st = await api.pushStatus(sub.endpoint);
        if (st.subscribed) { topics = st.topics; area = st.area ?? undefined; }
      } catch { /* new phone */ }
      await api.pushSubscribe(sub.toJSON(), [...new Set([...topics, topic])], lang, area);
      setState("on");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={`remind ${className}`}>
      <button type="button" className={`btn ${topic === "games" ? "remind-btn" : ""}`} disabled={state === "busy"} onClick={turnOn}>
        🔔 {say(...words.button)}
      </button>
      <span className="small muted">
        {state === "denied" ? say("Notifications are blocked for this site in your browser settings.", "బ్రౌజర్ సెట్టింగ్స్‌లో ఈ సైట్ నోటిఫికేషన్లు ఆపబడ్డాయి.", "ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಈ ಸೈಟ್ ಸೂಚನೆಗಳನ್ನು ತಡೆಯಲಾಗಿದೆ.")
          : state === "failed" ? say("Couldn't turn it on. Try again.", "ఆన్ చేయలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "ಆನ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")
          : say(...words.note)}
      </span>
    </div>);
}
