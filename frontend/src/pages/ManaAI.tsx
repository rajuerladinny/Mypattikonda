import { IN_APP, appCut } from "../inApp";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AreaBar, useAreas, useMyArea, areaName } from "../components/AreaBar";
import { LoadingPanel } from "../components/LoadingPanel";
import { SearchBox } from "../components/SearchBox";
import { useLang } from "../i18n";
import { indiaDay, intent, retrieve, type Intent } from "../mana";
import { useOoru } from "../ooru";
import { formatDate, formatShow, inr, placePath, useTitle } from "../util";
import "./mana.css";

export default function ManaAI() {
  useTitle("Mana AI");
  const { lang, locale, pick } = useLang();
  const t = (en:string, te:string, kn:string) => lang === "kn" ? kn : lang === "te" ? te : en;
  const { town, ready } = useOoru();
  const [area] = useMyArea();
  const selected = useAreas().find(a => a.slug === area);
  const market = town.mandi_market || town.name_en;
  const city = town.kind === "city";
  const [turn, setTurn] = useState<{ query: Intent; text: string; id: number }>();
  const ask = (s: string) => setTurn(last => ({
    query: intent(s.slice(0,160), last?.query), text: s.slice(0,160), id: (last?.id ?? 0) + 1,
  }));
  const i = turn?.query;
  const [clock, setClock] = useState(Date.now);
  const needArea = city && i?.kind === "places" && !selected;
  const enabled = ready && !!i && i.kind !== "unknown" && !needArea && town.status !== "draft";
  const result = useQuery({
    queryKey: ["mana",town.slug,market,selected?.slug,lang,i,turn?.id, i?.kind === "crop" ? indiaDay() : null],
    queryFn: () => i ? retrieve(i,market,selected?.slug ?? "") : null,
    enabled, retry:false, gcTime:0, networkMode:"always",
    refetchInterval: i?.kind === "crop" ? 300000 : 60000,
  });
  const record = enabled && !result.isError ? result.data : null;
  const expiry = record?.kind === "darshan" ? Date.parse(record.next.opens_at) : undefined;
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setClock(Date.now());
    const timer = window.setInterval(tick, 30000);
    const due = expiry && expiry > Date.now() ? window.setTimeout(tick, Math.min(2147483647, expiry - Date.now() + 10)) : undefined;
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      clearTimeout(due);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [enabled,expiry]);
  const answer = expiry && expiry <= Math.max(clock,Date.now()) ? null : record;
  const allExamples = [
    t("Pharmacies","మందుల దుకాణాలు","ಔಷಧ ಅಂಗಡಿಗಳು"),
    t("Tomato price","టమాట ధర","ಟೊಮೇಟೊ ಬೆಲೆ"),
    t("TTD bookings","తిరుమల బుకింగ్","ತಿರುಮಲ ಬುಕಿಂಗ್"),
  ];
  const examples = IN_APP ? allExamples.slice(1) : allExamples;
  const placeNames = {
    pharmacy: allExamples[0],
    supermarket: t("Supermarkets","సూపర్ మార్కెట్లు","ಸೂಪರ್ ಮಾರ್ಕೆಟ್‌ಗಳು"),
    bakery: t("Bakeries","బేకరీలు","ಬೇಕರಿಗಳು"),
    hospital: t("Hospitals","ఆసుపత్రులు","ಆಸ್ಪತ್ರೆಗಳು"),
  };
  const today = t("Today","ఈరోజు","ಇಂದು");
  const yesterday = t("Yesterday","నిన్న","ನಿನ್ನೆ");
  const latest = t("Latest","తాజా ధర","ಇತ್ತೀಚಿನ ಬೆಲೆ");
  const labels = {
    date: t("I can check today’s or yesterday’s crop report, or the latest published record.","ఈరోజు, నిన్నటి పంట ధరలు లేదా తాజా సమాచారం చూడవచ్చు.","ಇಂದಿನ, ನಿನ್ನೆಯ ಬೆಳೆ ಬೆಲೆ ಅಥವಾ ಇತ್ತೀಚಿನ ವರದಿ ನೋಡಬಹುದು."),
    quantity: t("Reports show unit prices only. I can’t quote a total for that quantity.","నివేదికలో యూనిట్ ధర మాత్రమే ఉంది. మొత్తం ధర చెప్పలేను.","ವರದಿಯಲ್ಲಿ ಘಟಕದ ಬೆಲೆ ಮಾತ್ರ ಇದೆ. ಒಟ್ಟು ಬೆಲೆ ಹೇಳಲು ಸಾಧ್ಯವಿಲ್ಲ."),
    area: t("I couldn’t match all those details. Check the location below before continuing.","అన్ని వివరాలు సరిపోలలేదు. కింద ఉన్న ప్రాంతాన్ని నిర్ధారించండి.","ಎಲ್ಲ ವಿವರಗಳು ಹೊಂದಲಿಲ್ಲ. ಮುಂದುವರಿಯುವ ಮೊದಲು ಸ್ಥಳ ಪರಿಶೀಲಿಸಿ."),
    mixed: t("Please choose one topic so I can check the right records.","ఒక్క అంశాన్ని ఎంచుకోండి.","ಒಂದು ವಿಷಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ."),
  };
  const compare = t("Compare","మునుపటి ధర","ಹಿಂದಿನ ಬೆಲೆ");
  const open = t("Open now","ఇప్పుడు తెరిచి ఉన్నవి","ಈಗ ತೆರೆದಿವೆ");
  const retry = i?.kind === "unknown" ? i.retry : undefined;
  const nut = t("Groundnut","వేరుశనగ","ಶೇಂಗಾ");
  const retryName = retry?.kind === "places" ? placeNames[retry.topic] : retry?.kind === "darshan" ? allExamples[2] :
    retry?.topic === "groundnut" ? nut : allExamples[1];
  const more = [placeNames.bakery, ...(IN_APP ? [] : [placeNames.hospital]), placeNames.supermarket, nut];
  return <div className="wrap mana-wrap">
    <section className="mana" aria-labelledby="mana-title">
      <header>
        <small>{pick(town.name_en,town.name_te)} · {t("Pilot","ప్రయోగాత్మకం","ಪ್ರಾಯೋಗಿಕ")}</small>
        <h1 id="mana-title">Mana AI</h1>
        <p>{t("Local answers from published records","ప్రచురించిన సమాచారం ఆధారంగా సమాధానాలు","ಪ್ರಕಟಿತ ಮಾಹಿತಿಯಿಂದ ಸ್ಥಳೀಯ ಉತ್ತರಗಳು")}</p>
      </header>
      <div className="mana-body">
        <SearchBox initial={turn?.text ?? ""} onAsk={ask} prompt={t("Ask a question","ప్రశ్న అడగండి","ಪ್ರಶ್ನೆ ಕೇಳಿ")} action={t("Ask","అడగండి","ಕೇಳಿ")} />
        <div className="mana-choices">{examples.map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
        <details className="mana-more">
          <summary>{t("More topics","మరిన్ని అంశాలు","ಇನ್ನಷ್ಟು ವಿಷಯಗಳು")}</summary>
          <div className="mana-choices">{more.map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
        </details>
        {city && (i?.kind === "places" || retry?.kind === "places") && <AreaBar />}
        {turn && i && <div className="mana-answer" aria-live="polite">
          {!ready || town.status === "draft" ? <p>{t("Local answers are unavailable for this town.","ఈ ఊరి సమాచారం అందుబాటులో లేదు.","ಈ ಊರಿನ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ.")}</p> :
            needArea ? <p>{t("Choose your area above to narrow the search.","పైన మీ ప్రాంతాన్ని ఎంచుకోండి.","ಮೇಲೆ ನಿಮ್ಮ ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ.")}</p> :
            i.kind === "unknown" && i.reason ? <>
              <p>{labels[i.reason]}</p>
              {retry && <button onClick={() => ask(retryName)}>{retryName} · {retry.kind === "crop" ? market : retry.kind === "darshan" ? "TTD" : selected ? areaName(selected,lang) : town.name_en} →</button>}
            </> :
            i.kind === "unknown" ? <p>{t("Try one topic at a time. Choose a suggestion or open More topics.",appCut("ఒక్కో అంశం అడగండి. మందుల దుకాణాలు, సూపర్ మార్కెట్లు, టమాట, వేరుశనగ ధరలు లేదా తిరుమల బుకింగ్.", " మందుల దుకాణాలు,"),appCut("ಒಂದು ವಿಷಯ ಕೇಳಿ. ಔಷಧ ಅಂಗಡಿ, ಸೂಪರ್ ಮಾರ್ಕೆಟ್, ಟೊಮೇಟೊ, ಶೇಂಗಾ ಬೆಲೆ ಅಥವಾ ತಿರುಮಲ ಬುಕಿಂಗ್.", " ಔಷಧ ಅಂಗಡಿ,"))}</p> :
            enabled && result.isPending ? <LoadingPanel /> :
            result.isError ? <p>{t("Records unavailable. Try again.","సమాచారం అందలేదు. మళ్లీ ప్రయత్నించండి.","ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p> :
            !answer && i.kind === "crop" && i.day !== "latest" ? <>
              <p>{t("No report for this date","ఈ తేదీకి నివేదిక లేదు","ಈ ದಿನಾಂಕದ ವರದಿ ಇಲ್ಲ")} · {formatDate(indiaDay(i.day === "today" ? 0 : -1),locale)}</p>
              <button onClick={() => ask(latest)}>{latest}</button>
            </> :
            !answer && <p>{t("No matching published record found.","సరిపోలే సమాచారం దొరకలేదు.","ಹೊಂದುವ ದಾಖಲೆ ಸಿಗಲಿಲ್ಲ.")}</p>}
          {answer?.kind === "crop" && i.kind === "crop" && <>
            <h2>{i.topic === "tomato" ? t("Tomato","టమాట","ಟೊಮೇಟೊ") : t("Groundnut","వేరుశనగ","ಶೇಂಗಾ")} · {market}</h2>
            <small>{i.day === "today" ? today : i.day === "yesterday" ? yesterday : t("Latest report","తాజా నివేదిక","ಇತ್ತೀಚಿನ ವರದಿ")}</small>
            {answer.dated && <span className="mana-history">{t("Historical price","గత ధర","ಹಿಂದಿನ ದರ")}</span>}
            {[answer.latest, answer.previous].map(r => r && <div className="mana-price" key={r.price_date}>
              <strong>{inr(r.min_rupees)} – {inr(r.max_rupees)} / {answer.unit === "kg" ? t("kg","కిలో","ಕೆಜಿ") : t("quintal","క్వింటాల్","ಕ್ವಿಂಟಲ್")}</strong>
              <small>{formatDate(r.price_date,locale)}{r.source && " · " + r.source}</small>
            </div>)}
            <div className="mana-actions">
            {i.day !== "today" && <button onClick={() => ask(today)}>{today}</button>}
            {i.day !== "yesterday" && <button onClick={() => ask(yesterday)}>{yesterday}</button>}
            {i.compare ? !answer.previous && <p>{t("No earlier report available.","గత నివేదిక లేదు.","ಹಿಂದಿನ ವರದಿ ಲಭ್ಯವಿಲ್ಲ.")}</p> :
              <button onClick={() => ask(compare)}>{compare}</button>}
            </div>
          </>}
          {answer?.kind === "places" && i.kind === "places" && <>
            <h2>{selected ? areaName(selected,lang) : pick(town.name_en,town.name_te)} · {placeNames[i.topic]}</h2>
            {answer.rows.map(p => <Link key={p.slug} to={placePath(p)}>{pick(p.name_en,p.name_te)} →
              <small>{p.open_status?.is_open === true ? open : p.open_status?.is_open === false ? t("Closed","మూసి ఉంది","ಮುಚ್ಚಿದೆ") : t("Hours unknown. Check with the shop.","వేళలు తెలియవు. దుకాణాన్ని సంప్రదించండి.","ಸಮಯ ತಿಳಿದಿಲ್ಲ. ಅಂಗಡಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.")}</small>
            </Link>)}

          </>}
          {i.kind === "darshan" && <>
            {answer?.kind === "darshan" && <>
              <h2>{pick(answer.next.title_en,answer.next.title_te)}</h2>
              <strong>{t("Booking opens","బుకింగ్ ప్రారంభం","ಬುಕಿಂಗ್ ಆರಂಭ")} · {formatShow(answer.next.opens_at,locale)} IST</strong>
              <small>{answer.next.source}</small>
            </>}
            <p>{t("Check availability with TTD. Live queue times are unavailable here.","లభ్యతను టీటీడీ వద్ద చూడండి. క్యూలో వేచి ఉండే సమయం ఇక్కడ లేదు.","ಲಭ್ಯತೆಯನ್ನು ಟಿಟಿಡಿಯಲ್ಲಿ ನೋಡಿ. ಇಲ್ಲಿ ನೇರ ಸರದಿ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ.")}</p>
            <a href="https://ttdevasthanams.ap.gov.in/" target="_blank" rel="noopener noreferrer">{t("Official TTD booking","టీటీడీ అధికారిక బుకింగ్","ಅಧಿಕೃತ ಟಿಟಿಡಿ ಬುಕಿಂಗ್")} ↗</a>
            <Link to="/tirumala">{t("Darshan guide","దర్శన సమాచారం","ದರ್ಶನ ಮಾಹಿತಿ")} →</Link>
          </>}
          {i.kind === "crop" && <Link to={"/market-prices/"+i.topic}>{t("Market reports","మార్కెట్ ధరలు","ಮಾರುಕಟ್ಟೆ ದರಗಳು")} →</Link>}
          {enabled && i.kind === "places" && !result.isPending && !result.isError && (i.open ?
            <button onClick={() => ask(placeNames[i.topic])}>{t("Show all","అన్నీ","ಎಲ್ಲವೂ")}</button> :
            <button onClick={() => ask(open)}>{open}</button>)}
          {i.kind === "places" && <Link to={selected ? "/shops?area="+encodeURIComponent(selected.slug) : "/shops"}>{t("Browse shops","దుకాణాలు","ಅಂಗಡಿಗಳು")} →</Link>}
        </div>}
        <div className="mana-end">
          <Link to="/search">{t("Directory search","డైరెక్టరీలో వెతకండి","ಡೈರೆಕ್ಟರಿ ಹುಡುಕಾಟ")} →</Link>
          {turn && <button onClick={() => setTurn(undefined)}>{t("Clear","తొలగించు","ಅಳಿಸಿ")}</button>}
        </div>
      </div>
    </section>
  </div>;
}
