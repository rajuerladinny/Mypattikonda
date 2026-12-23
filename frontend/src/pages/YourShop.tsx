import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { editorToken, request } from "../api";
import { ClaimListing } from "../components/ClaimListing";
import { useLang } from "../i18n";
import { useTitle } from "../util";

type MapPlace = { id: string; name: string; category: string; locality: string | null; claimable: boolean; slug: string | null };

/** "Is this your shop?": the owner of a place on the open map list asks to add its phone, hours and photos. */
export function YourShop() {
  const { id = "" } = useParams();
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const title = say("Is this yours?", "ఇది మీదేనా?", "ಇದು ನಿಮ್ಮದೇ?");
  useTitle(title);
  const at = `/map-places/${encodeURIComponent(id)}`;
  const q = useQuery({ queryKey: ["map-place", id], retry: false, queryFn: () => request<MapPlace>(at) });
  const p = q.data;
  const how = useSearchParams()[0].get("from"), found = !!p;
  useEffect(() => { // from an invitation: a total per day, once per visit, and not the editor trying the link
    if (!found || (how !== "card" && how !== "whatsapp") || editorToken.get()) return;
    const seen = "ptk-invited-" + id;
    try { if (sessionStorage.getItem(seen)) return; sessionStorage.setItem(seen, "1"); } catch { /* private mode */ }
    request(at + "/invited", { method: "POST", body: { how } }).catch(() => undefined);
  }, [found, how, id, at]);
  return <div className="wrap" style={{ maxWidth: 640 }} data-testid="your-shop">
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{say("Home", "హోమ్", "ಮುಖಪುಟ")}</Link> / {title}</nav>
    <h1>{p?.name ?? title}</h1>
    {q.isPending && <div className="skeleton" style={{ height: 240 }} />}
    {q.isError && <p className="panel panel-mist">{q.error.message}</p>}
    {p && <>
      {p.locality && <p className="muted" style={{ marginTop: 0 }}>{p.locality}</p>}
      {p.slug && <p className="notice">{say("This place already has a page.", "ఈ స్థలానికి ఇప్పటికే పేజీ ఉంది.", "ಈ ಸ್ಥಳಕ್ಕೆ ಈಗಾಗಲೇ ಪುಟವಿದೆ.")}{" "}
        <Link to={`/places/${p.slug}`}>{say("Open it", "తెరవండి", "ತೆರೆಯಿರಿ")}</Link></p>}
      {!p.claimable ? <p className="panel panel-mist">{say("This is a public place or a bank, so nobody can claim it.", "ఇది ప్రభుత్వ స్థలం లేదా బ్యాంకు, కాబట్టి ఎవరూ క్లెయిమ్ చేయలేరు.", "ಇದು ಸಾರ್ವಜನಿಕ ಸ್ಥಳ ಅಥವಾ ಬ್ಯಾಂಕ್, ಆದ್ದರಿಂದ ಯಾರೂ ಕ್ಲೈಮ್ ಮಾಡಲಾಗದು.")}{" "}
          <Link to="/contact?type=correction">{say("Report a correction", "తప్పు ఉంటే చెప్పండి", "ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ")}</Link></p>
        : !p.slug && <>
        <p>{say("If you run it, you can add its phone number, opening hours and photos. It is free.",
          "ఇది మీరు నడుపుతుంటే ఫోన్ నంబర్, తెరిచే సమయాలు, ఫోటోలు చేర్చవచ్చు. ఇది ఉచితం.",
          "ಇದನ್ನು ನೀವು ನಡೆಸುತ್ತಿದ್ದರೆ ಫೋನ್ ಸಂಖ್ಯೆ, ತೆರೆಯುವ ಸಮಯ ಮತ್ತು ಫೋಟೋ ಸೇರಿಸಬಹುದು. ಇದು ಉಚಿತ.")}</p>
        <ol style={{ paddingLeft: 20 }}>
          <li>{say("Send your name and mobile number below.", "కింద మీ పేరు, మొబైల్ నంబర్ పంపండి.", "ಕೆಳಗೆ ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಕಳುಹಿಸಿ.")}</li>
          <li>{say("We call you to check, then send you a private link.", "మేము ఫోన్ చేసి నిర్ధారించుకుని మీకు ప్రైవేట్ లింక్ పంపుతాం.", "ನಾವು ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಿ ನಿಮಗೆ ಖಾಸಗಿ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತೇವೆ.")}</li>
          <li>{say("You add the details. We look at them before they show on the site.", "మీరు వివరాలు చేర్చండి. సైట్‌లో కనిపించే ముందు మేము పరిశీలిస్తాం.", "ನೀವು ವಿವರ ಸೇರಿಸಿ. ಸೈಟ್‌ನಲ್ಲಿ ಕಾಣುವ ಮೊದಲು ನಾವು ಪರಿಶೀಲಿಸುತ್ತೇವೆ.")}</li>
        </ol>
        <ClaimListing key={id} to={at + "/claim"} start />
      </>}
    </>}
  </div>;
}
