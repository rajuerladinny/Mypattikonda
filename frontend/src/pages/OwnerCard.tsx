import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import { useOwnerTools } from "../components/OwnerTools";
import { rememberedShop } from "../components/StockAlerts";
import { useWords } from "../components/stockText";
import { townPath, useOoru, withOoru } from "../ooru";
import { useTitle } from "../util";

/* Business cards (ten to an A4 sheet) and a counter sign for a shop owner to print. They show only what is
   published on the shop's page, and a QR code that opens it. */

export function OwnerCard() {
  const { w } = useWords();
  const { town } = useOoru();
  const title = w("Cards and counter sign", "కార్డులు, కౌంటర్ బోర్డు", "ಕಾರ್ಡ್‌ಗಳು ಮತ್ತು ಕೌಂಟರ್ ಫಲಕ");
  useTitle(title);
  const [key] = useState(() => { try { return sessionStorage.getItem("ptk-owner") || rememberedShop() || ""; } catch { return ""; } });
  const [sign, setSign] = useState(false);
  const [phone, setPhone] = useState(true);
  const tools = useOwnerTools(key);
  const live = !!tools.data?.published;
  const me = useQuery({ queryKey: ["owner-slug", key], enabled: live, retry: false, queryFn: () => request<{ slug: string }>("/owner/me", { headers: { "X-Owner-Key": key } }) });
  const q = useQuery({ queryKey: ["place", me.data?.slug], enabled: !!me.data, queryFn: () => api.place(me.data!.slug) });
  const p = q.data;
  const back = <nav className="crumbs" aria-label="Breadcrumb"><Link to="/owner">‹ {w("Your shop's private page", "మీ దుకాణం ప్రైవేట్ పేజీ", "ನಿಮ್ಮ ಅಂಗಡಿಯ ಖಾಸಗಿ ಪುಟ")}</Link></nav>;
  const problem = !key || tools.isError || me.isError || q.isError ? w("Open the private link the editors sent you, then come back here.", "ఎడిటర్లు పంపిన ప్రైవేట్ లింక్ తెరిచి, మళ్లీ ఇక్కడికి రండి.", "ಸಂಪಾದಕರು ಕಳುಹಿಸಿದ ಖಾಸಗಿ ಲಿಂಕ್ ತೆರೆದು, ಮತ್ತೆ ಇಲ್ಲಿಗೆ ಬನ್ನಿ.")
    : tools.data && !live ? w("You can print cards once your page is published.", "మీ పేజీ ప్రచురించిన తర్వాత కార్డులు ప్రింట్ చేయవచ్చు.", "ನಿಮ್ಮ ಪುಟ ಪ್ರಕಟವಾದ ನಂತರ ಕಾರ್ಡ್ ಮುದ್ರಿಸಬಹುದು.") : "";
  if (problem) return <div className="wrap">{back}<h1>{title}</h1><p className="panel panel-mist">{problem}</p></div>;
  if (!p || !tools.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 300, marginTop: 32 }} /></div>;

  const second = tools.data.second_lang;
  const local = p.name_te && p.name_te !== p.name_en ? p.name_te : null;
  const qr = withOoru(`/api/qr.svg?path=${encodeURIComponent(tools.data.path + "?from=card")}`);
  const address = window.location.host + townPath(tools.data.path);
  const scan = second === "kn" ? "ಫೋನ್ ಕ್ಯಾಮೆರಾದಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ" : second === "hi" ? "Scan with your phone camera" : "ఫోన్ కెమెరాతో స్కాన్ చేయండి";
  const number = phone ? p.phone : null;
  const card = <div className="biz-card">
    <div className="biz-text">
      <strong className="biz-name">{p.name_en}</strong>
      {local && <span className="biz-local" lang={second}>{local}</span>}
      {p.summary && <span className="biz-line biz-sum">{p.summary}</span>}
      <span className="biz-end">{p.landmark && <span className="biz-line">{p.landmark}</span>}
        {number && <strong className="biz-phone">{number}</strong>}</span>
    </div>
    <div className="biz-qr"><img src={qr} alt={w("QR code", "QR కోడ్", "QR ಕೋಡ್")} /><span>{town.name_en}</span></div>
  </div>;
  return (
    <div className="wrap posters-page">
      <div className="no-print">
        {back}
        <h1>🪪 {title}</h1>
        <p>{w("The QR code opens your page. Your private page counts how many visits came from it.", "QR కోడ్ మీ పేజీని తెరుస్తుంది. దాని నుంచి ఎన్ని సందర్శనలు వచ్చాయో మీ ప్రైవేట్ పేజీ చూపిస్తుంది.", "QR ಕೋಡ್ ನಿಮ್ಮ ಪುಟವನ್ನು ತೆರೆಯುತ್ತದೆ. ಅದರಿಂದ ಎಷ್ಟು ಭೇಟಿ ಬಂದವು ಎಂದು ನಿಮ್ಮ ಖಾಸಗಿ ಪುಟ ತೋರಿಸುತ್ತದೆ.")}</p>
        <div className="seg" role="group" aria-label={title}>
          <button type="button" aria-pressed={!sign} onClick={() => setSign(false)}>{w("10 business cards", "10 బిజినెస్ కార్డులు", "10 ಬಿಸಿನೆಸ್ ಕಾರ್ಡ್")}</button>
          <button type="button" aria-pressed={sign} onClick={() => setSign(true)}>{w("Counter sign", "కౌంటర్ బోర్డు", "ಕೌಂಟರ್ ಫಲಕ")}</button>
        </div>
        {p.phone && <label className="owner-switch"><input type="checkbox" checked={phone} onChange={(e) => setPhone(e.target.checked)} /><span>{w("Show the phone number", "ఫోన్ నంబర్ చూపించు", "ಫೋನ್ ಸಂಖ್ಯೆ ತೋರಿಸಿ")}</span></label>}
        <div className="btn-row" style={{ margin: "12px 0" }}>
          <button type="button" className="btn" onClick={() => window.print()}>🖨️ {w("Print", "ప్రింట్", "ಮುದ್ರಿಸಿ")}</button>
          <a className="btn btn-quiet" href={qr} download={`${p.slug}-qr.svg`}>{w("Download the QR code", "QR కోడ్ డౌన్‌లోడ్", "QR ಕೋಡ್ ಡೌನ್‌ಲೋಡ್")}</a>
        </div>
        <p className="small muted">{w("Choose A4 and 100% size. Print one sheet first, scan it with a phone, and check every detail before you print more.",
          "A4, 100% సైజు ఎంచుకోండి. ముందు ఒక షీట్ ప్రింట్ చేసి, ఫోన్‌తో స్కాన్ చేసి, వివరాలన్నీ చూసి ఆపై ఎక్కువ ప్రింట్ చేయండి.",
          "A4, 100% ಗಾತ್ರ ಆಯ್ಕೆ ಮಾಡಿ. ಮೊದಲು ಒಂದು ಹಾಳೆ ಮುದ್ರಿಸಿ, ಫೋನ್‌ನಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಎಲ್ಲ ವಿವರ ನೋಡಿ ನಂತರ ಹೆಚ್ಚು ಮುದ್ರಿಸಿ.")}</p>
      </div>
      {sign ? <section className="poster-sheet owner-sign" aria-label={w("Counter sign", "కౌంటర్ బోర్డు", "ಕೌಂಟರ್ ಫಲಕ")}>
        <div className="poster-top">
          {local && <h2 className="poster-te" lang={second}>{local}</h2>}
          <p className={local ? "poster-en" : "poster-te"}>{p.name_en}</p>
        </div>
        <img className="poster-qr" src={qr} alt={w("QR code", "QR కోడ్", "QR ಕೋಡ್")} />
        <p className="poster-scan" lang={second}>📷 {scan}</p>
        <p className="poster-scan-en">Scan with your phone camera</p>
        {number && <p className="poster-url">{number}</p>}
        <p className="poster-foot">{address}</p>
      </section>
        : <section className="biz-sheet" aria-label={w("Business cards", "బిజినెస్ కార్డులు", "ಬಿಸಿನೆಸ್ ಕಾರ್ಡ್‌ಗಳು")}>
          {Array.from({ length: 10 }, (_, i) => <div key={i} aria-hidden={i > 0 || undefined}>{card}</div>)}
        </section>}
    </div>
  );
}
