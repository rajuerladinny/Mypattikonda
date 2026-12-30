import { useWords } from "../components/stockText";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api, request } from "../api";
import { useT3 } from "../components/useT3";
import { trackTap } from "../components/shareCount";
import type { Market, Crop } from "./market/data";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { useOoru } from "../ooru";
import { currentPush, isIOS, onPermissionChange, pushSupported, savePush, stopPush } from "../push";
import { AreaBar, useAreas, useMyArea } from "../components/AreaBar";

type State = "loading" | "unsupported" | "iphone" | "denied" | "off" | "on" | "error";

const KN: Record<string, string> = { rentals: "ನಿಮ್ಮ ಪ್ರದೇಶದ ಹೊಸ ಬಾಡಿಗೆ ಜಾಹೀರಾತುಗಳು, ಸಂಜೆ ಒಮ್ಮೆ", exam_ka_sslc: "SSLC ಪರೀಕ್ಷೆಗಳು: ಪ್ರತಿ ಪರೀಕ್ಷೆಯ ಹಿಂದಿನ ದಿನ ಸಂಜೆ", exam_ka_puc2: "ದ್ವಿತೀಯ ಪಿಯುಸಿ ಪರೀಕ್ಷೆಗಳು: ಪ್ರತಿ ಪರೀಕ್ಷೆಯ ಹಿಂದಿನ ದಿನ ಸಂಜೆ", event_eve: "ನಾಳೆಯ ಕಾರ್ಯಕ್ರಮಗಳು, ಸಂಜೆ 6 ರಿಂದ", week: "ಈ ವಾರ ನಿಮ್ಮ ಊರಲ್ಲಿ: ಭಾನುವಾರ ಸಂಜೆ ಒಂದೇ ಸಂದೇಶ" };

export function Alerts() {
  const { t, lang } = useLang();
  const { w } = useWords();
  useTitle(t("alerts.title"));
  const cfg = useQuery({ queryKey: ["push-config"], queryFn: api.pushConfig, staleTime: Infinity });
  const [state, setState] = useState<State>("loading");
  // /alerts?topic=tirumala (from the Tirumala page) ticks that alert as well
  const [params] = useSearchParams();
  const wanted = params.get("topic");
  const withWanted = (list: string[]) => (wanted && !list.includes(wanted) ? [...list, wanted] : list);
  const [topics, setTopics] = useState<string[]>(() => wanted === "rentals" ? ["rentals"] : withWanted(["notices", "prices", "events"]));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [area, setArea] = useMyArea();
  const inCity = useAreas().length > 0;

  const [again, setAgain] = useState(0);
  useEffect(() => onPermissionChange(() => setAgain((n) => n + 1)), []);
  useEffect(() => {
    (async () => {
      if (!pushSupported()) return setState(isIOS() ? "iphone" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const sub = await currentPush();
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
        setState("error"); // on, but the choices can't be read: showing the usual ones would save them over the real ones
      }
    })();
  }, [again]);

  async function save(next: string[]) {
    if (!cfg.data) return;
    if (next.includes("rentals") && !area) {
      setMsg({ ok: false, text: w("Choose an area for rental alerts.", "అద్దె అలర్ట్‌ల కోసం ప్రాంతాన్ని ఎంచుకోండి.", "ಬಾಡಿಗೆ ಸೂಚನೆಗಳಿಗೆ ಪ್ರದೇಶ ಆಯ್ಕೆ ಮಾಡಿ.") });
      return;
    }
    if (next.length === 0) return setMsg({ ok: false, text: t("alerts.pickOne") });
    setBusy(true);
    setMsg(null);
    try {
      const sub = await savePush(cfg.data, next, lang, area);
      if (typeof sub === "string") return setState(sub === "denied" ? "denied" : "off");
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
      await stopPush();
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
      {state === "denied" && <Blocked />}
      {(state === "error" || (cfg.isError && (state === "on" || state === "off"))) && (
        <div className="panel panel-mist" data-testid="alerts-offline">
          <p style={{ marginTop: 0 }}>{w("Couldn't read your alert choices. They haven't changed. Check your connection.", "మీ అలర్ట్ ఎంపికలు చూడలేకపోయాం. అవి మారలేదు. ఇంటర్నెట్ చూడండి.", "ನಿಮ್ಮ ಎಚ್ಚರಿಕೆ ಆಯ್ಕೆಗಳನ್ನು ಓದಲಾಗಲಿಲ್ಲ. ಅವು ಬದಲಾಗಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ.")}</p>
          <button type="button" className="btn btn-small" onClick={() => { setState("loading"); void cfg.refetch(); setAgain((n) => n + 1); }}>{w("Try again", "మళ్ళీ ప్రయత్నించండి", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}</button>
        </div>
      )}

      {(state === "on" || state === "off") && cfg.data && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); save(topics); }}>
          <p style={{ marginTop: 0 }}><strong>{state === "on" ? t("alerts.isOn") : t("alerts.isOff")}</strong></p>
          <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
            <legend className="small muted" style={{ marginBottom: 8 }}>{t("alerts.choose")}</legend>
            {cfg.data.topics.filter(tp => tp.slug !== "rentals" || inCity || topics.includes(tp.slug)).map((tp) => (
              <label key={tp.slug} className="check" style={{ display: "flex", gap: 10, padding: "8px 0", alignItems: "center" }}>
                <input type="checkbox" checked={topics.includes(tp.slug)} onChange={() => toggle(tp.slug)} style={{ width: 22, height: 22 }} />
                <span>{lang === "kn" && KN[tp.slug] ? KN[tp.slug] : lang === "te" ? tp.name_te : tp.name_en}</span>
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
      {state === "on" && <TestAlert />}
      {state === "on" && endpoint && <PriceAlerts endpoint={endpoint} />}
      {state === "off" && <p className="small muted" id="price-alerts" style={{ marginTop: 16 }}>{t("palert.needAlerts")}</p>}
      <p className="small muted" style={{ marginTop: 16 }}>{t("alerts.privacy")}</p>
    </div>
  );
}

/** Alerts are blocked in the browser: where to allow them again. The page notices by itself when they are allowed. */
function Blocked() {
  const { t } = useLang();
  const { w } = useWords();
  const steps = /Android/.test(navigator.userAgent) ? [
    w("In the browser: tap the icon at the left of the address, then Permissions, then Notifications, and allow them.", "బ్రౌజర్‌లో: అడ్రస్‌కు ఎడమవైపు ఉన్న గుర్తు నొక్కి, Permissions, తర్వాత Notifications ఎంచుకొని అనుమతించండి.", "ಬ್ರೌಸರ್‌ನಲ್ಲಿ: ವಿಳಾಸದ ಎಡಭಾಗದ ಗುರುತನ್ನು ಒತ್ತಿ, Permissions, ನಂತರ Notifications ಆಯ್ಕೆ ಮಾಡಿ ಅನುಮತಿಸಿ."),
    w("In the app: press and hold its icon, tap App info, then Notifications, and allow them.", "యాప్‌లో: యాప్ గుర్తును నొక్కి పట్టుకొని, App info, తర్వాత Notifications ఎంచుకొని అనుమతించండి.", "ಆ್ಯಪ್‌ನಲ್ಲಿ: ಅದರ ಗುರುತನ್ನು ಒತ್ತಿ ಹಿಡಿದು, App info, ನಂತರ Notifications ಆಯ್ಕೆ ಮಾಡಿ ಅನುಮತಿಸಿ."),
  ] : isIOS() ? [
    w("Open the phone's Settings, then Notifications, choose this app and allow notifications.", "ఫోన్ Settings తెరిచి, Notifications లో ఈ యాప్‌ను ఎంచుకొని అనుమతించండి.", "ಫೋನ್‌ನ Settings ತೆರೆದು, Notifications ನಲ್ಲಿ ಈ ಆ್ಯಪ್ ಆಯ್ಕೆ ಮಾಡಿ ಅನುಮತಿಸಿ."),
  ] : [];
  return (
    <div className="panel panel-mist" data-testid="alerts-blocked">
      <p style={{ marginTop: 0 }}>{t("alerts.denied")}</p>
      {steps.length > 0 && <ul>{steps.map((s) => <li key={s}>{s}</li>)}</ul>}
      <p className="small muted" style={{ marginBottom: 0 }}>{w("This page changes by itself once they are allowed.", "అనుమతించగానే ఈ పేజీ దానంతటదే మారుతుంది.", "ಅನುಮತಿಸಿದ ತಕ್ಷಣ ಈ ಪುಟ ತಾನಾಗಿಯೇ ಬದಲಾಗುತ್ತದೆ.")}</p>
    </div>
  );
}

/** Shows one notification from this phone itself, so people can see whether the phone lets them through. */
function TestAlert() {
  const { w } = useWords();
  const [shown, setShown] = useState<boolean | null>(null);
  const show = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(w("Test alert", "పరీక్ష అలర్ట్", "ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ"), { body: w("Alerts can reach this phone.", "ఈ ఫోన్‌కు అలర్ట్‌లు వస్తాయి.", "ಈ ಫೋನ್‌ಗೆ ಎಚ್ಚರಿಕೆಗಳು ಬರುತ್ತವೆ."), icon: "/icons/icon-192.png", tag: "test", data: { url: "/alerts" } });
      setShown(true);
    } catch { setShown(false); }
  };
  return (
    <div style={{ marginTop: 16 }} data-testid="test-alert">
      <button type="button" className="btn btn-quiet btn-small" onClick={show}>{w("Show a test alert", "పరీక్ష అలర్ట్ చూపించు", "ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ ತೋರಿಸಿ")}</button>
      {shown !== null && <p className="small" role="status">{shown
        ? w("Sent. If you don't see it, allow notifications for your browser in the phone's own settings.", "పంపాం. కనిపించకపోతే, ఫోన్ సెట్టింగ్స్‌లో మీ బ్రౌజర్ నోటిఫికేషన్లను అనుమతించండి.", "ಕಳುಹಿಸಲಾಗಿದೆ. ಕಾಣಿಸದಿದ್ದರೆ, ಫೋನ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ನಿಮ್ಮ ಬ್ರೌಸರ್‌ನ ಸೂಚನೆಗಳನ್ನು ಅನುಮತಿಸಿ.")
        : w("This phone didn't allow it.", "ఈ ఫోన్ అనుమతించలేదు.", "ಈ ಫೋನ್ ಅನುಮತಿಸಲಿಲ್ಲ.")}</p>}
    </div>
  );
}

/** "Tell me when tomato at Pattikonda goes above ₹20/kg." Up to 5 per phone. */
function PriceAlerts({ endpoint }: { endpoint: string }) {
  const { t, pick } = useLang();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const say = useT3();
  const { town } = useOoru();
  const options = useQuery({ queryKey: ["price-options"], queryFn: () =>
    request<{ markets: Pick<Market, "name" | "market">[]; crops: Crop[] }>("/market-prices/options") });
  const [choice, setMarket] = useState(params.get("market"));
  const [wanted, setCrop] = useState(params.get("crop"));
  const [once, setOnce] = useState(params.get("first") === "1");
  const markets = options.data?.markets ?? [];
  const cropOptions = options.data?.crops ?? [];
  const market = markets.find((m) => m.market === choice)?.market ?? town.mandi_market ?? town.name_en;
  const crop = cropOptions.find((c) => c.slug === wanted)?.slug ?? "tomato";
  const firstLabel = say(["First available price only", "ధర రాగానే ఒక్కసారి", "ಬೆಲೆ ಬಂದಾಗ ಒಮ್ಮೆ"]);
  const list = useQuery({ queryKey: ["price-alerts", endpoint], queryFn: () => api.priceAlerts(endpoint) });

  const [direction, setDirection] = useState<"above" | "below">("above");
  const [amount, setAmount] = useState("");
  const unit = cropOptions.find((c) => c.slug === crop)?.unit ?? "kg";
  const refresh = () => qc.invalidateQueries({ queryKey: ["price-alerts", endpoint] });
  const add = useMutation({
    mutationFn: () => api.addPriceAlert({ endpoint, commodity: crop, market, direction, once_available: once, amount: once ? undefined : Number(amount) }),
    onSuccess: () => { setAmount(""); trackTap("market-alert"); refresh(); },
  });
  const del = useMutation({ mutationFn: (id: number) => api.deletePriceAlert(id, endpoint), onSuccess: refresh });

  return (
    <section className="panel" id="price-alerts" aria-labelledby="pa-h" style={{ marginTop: 24 }}>
      <h2 id="pa-h" style={{ marginTop: 0 }}>{t("palert.title")}</h2>
      <p className="muted">{t("palert.intro")}</p>
      {list.data && list.data.length > 0 && (
        <ul className="palert-list">
          {list.data.map((a) => (
            <li key={a.id}>
              <span>🔔 {a.once_available ? `${pick(a.crop_en, a.crop_te)} · ${pick(a.market, a.market_te)} · ${firstLabel}` : t(a.direction === "above" ? "palert.rowAbove" : "palert.rowBelow", {
                c: pick(a.crop_en, a.crop_te), m: pick(a.market, a.market_te), p: pick(a.threshold_en, a.threshold_te) })}</span>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => del.mutate(a.id)} disabled={del.isPending}>{t("palert.remove")}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="palert-form" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div className="field"><label htmlFor="pa-crop">{t("palert.crop")}</label>
          <select id="pa-crop" value={crop} onChange={(e) => setCrop(e.target.value)}>
            {cropOptions.map((c) => <option key={c.slug} value={c.slug}>{say(c.name)}</option>)}
          </select></div>
        {markets.length > 1 && (
          <div className="field"><label htmlFor="pa-market">{t("palert.market")}</label>
            <select id="pa-market" value={market} onChange={(e) => { setMarket(e.target.value); }}>
              {markets.map((m) => <option key={m.market} value={m.market}>{say(m.name)}</option>)}
            </select></div>
        )}
        <label className="check"><input type="checkbox" checked={once} onChange={(e) => setOnce(e.target.checked)} /> {firstLabel}</label>
        {!once && <><div className="field"><label htmlFor="pa-dir">{t("palert.when")}</label>
          <select id="pa-dir" value={direction} onChange={(e) => setDirection(e.target.value as "above" | "below")}>
            <option value="above">{t("palert.above")}</option>
            <option value="below">{t("palert.below")}</option>
          </select></div>
        <div className="field"><label htmlFor="pa-amt">{unit === "kg" ? t("palert.amountKg") : t("palert.amountQuintal")}</label>
          <input id="pa-amt" className="input" type="number" inputMode="decimal" min={1} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        </>}
        <div><button className="btn" disabled={add.isPending || !options.data || !markets.some((m) => m.market === market)}>{t("palert.add")}</button></div>
      </form>
      {add.isError && <p className="error-box" role="alert">{add.error.message}</p>}
    </section>
  );
}
