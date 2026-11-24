import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";

type State = "loading" | "unsupported" | "iphone" | "denied" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function swRegistration(): Promise<ServiceWorkerRegistration> {
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export function Alerts() {
  const { t, lang } = useLang();
  useTitle(t("alerts.title"));
  const cfg = useQuery({ queryKey: ["push-config"], queryFn: api.pushConfig, staleTime: Infinity });
  const [state, setState] = useState<State>("loading");
  const [topics, setTopics] = useState<string[]>(["notices", "prices", "events"]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!supported()) return setState(isIOS() ? "iphone" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (!sub) return setState("off");
      try {
        const st = await api.pushStatus(sub.endpoint);
        if (st.subscribed) {
          setTopics(st.topics);
          setState("on");
        } else setState("off");
      } catch {
        setState("on");
      }
    })();
  }, []);

  async function save(next: string[]) {
    if (!cfg.data) return;
    if (next.length === 0) return setMsg({ ok: false, text: t("alerts.pickOne") });
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = await swRegistration();
      const sub = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.data.public_key) as BufferSource }));
      await api.pushSubscribe(sub.toJSON(), next, lang);
      setState("on");
      setMsg({ ok: true, text: state === "on" ? t("alerts.saved") : t("alerts.isOn") });
    } catch {
      setMsg({ ok: false, text: t("alerts.failed") });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) {
        await api.pushUnsubscribe(sub.endpoint).catch(() => undefined);
        await sub.unsubscribe();
      }
      setState("off");
      setMsg({ ok: true, text: t("alerts.isOff") });
    } finally {
      setBusy(false);
    }
  }

  const toggle = (slug: string) => setTopics((cur) => (cur.includes(slug) ? cur.filter((x) => x !== slug) : [...cur, slug]));

  return (
    <div className="wrap" style={{ maxWidth: 680 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("alerts.title")}</nav>
      <h1>{t("alerts.title")}</h1>
      <p className="lead">{t("alerts.intro")}</p>

      {state === "loading" && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
      {state === "unsupported" && <p className="panel panel-mist">{t("alerts.unsupported")}</p>}
      {state === "iphone" && <p className="panel panel-mist">{t("alerts.iphone")}</p>}
      {state === "denied" && <p className="panel panel-mist">{t("alerts.denied")}</p>}

      {(state === "on" || state === "off") && cfg.data && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); save(topics); }}>
          <p style={{ marginTop: 0 }}><strong>{state === "on" ? t("alerts.isOn") : t("alerts.isOff")}</strong></p>
          <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
            <legend className="small muted" style={{ marginBottom: 8 }}>{t("alerts.choose")}</legend>
            {cfg.data.topics.map((tp) => (
              <label key={tp.slug} className="check" style={{ display: "flex", gap: 10, padding: "8px 0", alignItems: "center" }}>
                <input type="checkbox" checked={topics.includes(tp.slug)} onChange={() => toggle(tp.slug)} style={{ width: 22, height: 22 }} />
                <span>{lang === "te" ? tp.name_te : tp.name_en}</span>
              </label>
            ))}
          </fieldset>
          <div className="btn-row">
            <button className="btn" disabled={busy}>{state === "on" ? t("alerts.save") : t("alerts.on")}</button>
            {state === "on" && <button type="button" className="btn btn-quiet" disabled={busy} onClick={turnOff}>{t("alerts.off")}</button>}
          </div>
          {msg && <p className={msg.ok ? "success" : "error-box"} role="status" style={{ marginBottom: 0 }}>{msg.text}</p>}
        </form>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>{t("alerts.privacy")}</p>
    </div>
  );
}
