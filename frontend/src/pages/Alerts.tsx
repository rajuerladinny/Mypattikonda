import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { useOoru } from "../ooru";
import { AreaBar, useAreas, useMyArea } from "../components/AreaBar";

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
  // /alerts?topic=tirumala (from the Tirumala page) ticks that alert as well
  const [params] = useSearchParams();
  const wanted = params.get("topic");
  const withWanted = (list: string[]) => (wanted && !list.includes(wanted) ? [...list, wanted] : list);
  const [topics, setTopics] = useState<string[]>(() => withWanted(["notices", "prices", "events"]));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [area, setArea] = useMyArea();
  const inCity = useAreas().length > 0;

  useEffect(() => {
    (async () => {
      if (!supported()) return setState(isIOS() ? "iphone" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (!sub) return setState("off");
      setEndpoint(sub.endpoint);
      try {
        const st = await api.pushStatus(sub.endpoint);
        if (st.subscribed) {
          setTopics(withWanted(st.topics));
          if (st.area) setArea(st.area);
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
      await api.pushSubscribe(sub.toJSON(), next, lang, area);
      setEndpoint(sub.endpoint);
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
      setEndpoint(null);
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
          {inCity && <><AreaBar /><p className="small muted" style={{ marginTop: -8 }}>{t("alerts.areaNote")}</p></>}
          <div className="btn-row">
            <button className="btn" disabled={busy}>{state === "on" ? t("alerts.save") : t("alerts.on")}</button>
            {state === "on" && <button type="button" className="btn btn-quiet" disabled={busy} onClick={turnOff}>{t("alerts.off")}</button>}
          </div>
          {msg && <p className={msg.ok ? "success" : "error-box"} role="status" style={{ marginBottom: 0 }}>{msg.text}</p>}
        </form>
      )}
      {state === "on" && endpoint && <PriceAlerts endpoint={endpoint} />}
      {state === "off" && <p className="small muted" id="price-alerts" style={{ marginTop: 16 }}>{t("palert.needAlerts")}</p>}
      <p className="small muted" style={{ marginTop: 16 }}>{t("alerts.privacy")}</p>
    </div>
  );
}

/** "Tell me when tomato at Pattikonda goes above ₹20/kg." Up to 5 per phone. */
function PriceAlerts({ endpoint }: { endpoint: string }) {
  const { t, pick } = useLang();
  const qc = useQueryClient();
  const markets = useQuery({ queryKey: ["markets"], queryFn: api.markets });
  const { town } = useOoru();
  const [market, setMarket] = useState(town.mandi_market ?? town.name_en);
  const crops = useQuery({ queryKey: ["commodities", market], queryFn: () => api.commodities(market) });
  const list = useQuery({ queryKey: ["price-alerts", endpoint], queryFn: () => api.priceAlerts(endpoint) });
  const [crop, setCrop] = useState("tomato");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [amount, setAmount] = useState("");
  const unit = crops.data?.find((c) => c.slug === crop)?.unit ?? "kg";
  const refresh = () => qc.invalidateQueries({ queryKey: ["price-alerts", endpoint] });
  const add = useMutation({
    mutationFn: () => api.addPriceAlert({ endpoint, commodity: crop, market, direction, amount: Number(amount) }),
    onSuccess: () => { setAmount(""); refresh(); },
  });
  const del = useMutation({ mutationFn: (id: number) => api.deletePriceAlert(id, endpoint), onSuccess: refresh });
  const cropOptions = crops.data?.length ? crops.data : [{ slug: "tomato", name_en: "Tomato", name_te: "టమాటా", unit: "kg" as const, latest: "" }];

  return (
    <section className="panel" id="price-alerts" aria-labelledby="pa-h" style={{ marginTop: 24 }}>
      <h2 id="pa-h" style={{ marginTop: 0 }}>{t("palert.title")}</h2>
      <p className="muted">{t("palert.intro")}</p>
      {list.data && list.data.length > 0 && (
        <ul className="palert-list">
          {list.data.map((a) => (
            <li key={a.id}>
              <span>🔔 {t(a.direction === "above" ? "palert.rowAbove" : "palert.rowBelow", {
                c: pick(a.crop_en, a.crop_te), m: pick(a.market, a.market_te), p: pick(a.threshold_en, a.threshold_te) })}</span>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => del.mutate(a.id)} disabled={del.isPending}>{t("palert.remove")}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="palert-form" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div className="field"><label htmlFor="pa-crop">{t("palert.crop")}</label>
          <select id="pa-crop" value={crop} onChange={(e) => setCrop(e.target.value)}>
            {cropOptions.map((c) => <option key={c.slug} value={c.slug}>{pick(c.name_en, c.name_te)}</option>)}
          </select></div>
        {markets.data && markets.data.length > 1 && (
          <div className="field"><label htmlFor="pa-market">{t("palert.market")}</label>
            <select id="pa-market" value={market} onChange={(e) => { setMarket(e.target.value); setCrop("tomato"); }}>
              {markets.data.map((m) => <option key={m.name} value={m.name}>{pick(m.name_en, m.name_te)}</option>)}
            </select></div>
        )}
        <div className="field"><label htmlFor="pa-dir">{t("palert.when")}</label>
          <select id="pa-dir" value={direction} onChange={(e) => setDirection(e.target.value as "above" | "below")}>
            <option value="above">{t("palert.above")}</option>
            <option value="below">{t("palert.below")}</option>
          </select></div>
        <div className="field"><label htmlFor="pa-amt">{unit === "kg" ? t("palert.amountKg") : t("palert.amountQuintal")}</label>
          <input id="pa-amt" className="input" type="number" inputMode="decimal" min={1} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div><button className="btn" disabled={add.isPending}>{t("palert.add")}</button></div>
      </form>
      {add.isError && <p className="error-box" role="alert">{add.error.message}</p>}
    </section>
  );
}
