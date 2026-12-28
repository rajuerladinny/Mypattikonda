import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PublicPost } from "../components/PublicPost";
import { trackTap } from "../components/Promo";
import { request } from "../api";
import { FONT, ensureFonts, fitText, shareCanvas, wrapText } from "../canvasUtil";
import { weatherLook } from "../components/Weather";
import { useLang } from "../i18n";
import { useTitle } from "../util";
import { ooruSlug, siteUrl, useOoru } from "../ooru";
import { trackShare } from "../components/shareCount";
import { shareLink } from "../components/shareLink";

/* "Good morning Pattikonda" (శుభోదయం పత్తికొండ): today's prices, weather, notices, events,
   buses and wishes in one image, made to be forwarded on WhatsApp every morning. */

interface Today {
  date: string; weekday: number;
  weather: { temp_c: number | null; symbol: string | null; min_c: number | null; max_c: number | null; rain_mm: number | null; rain_prob: number | null; rain_alert: boolean } | null;
  prices: { name_en: string; name_te: string; en: string; te: string; trend: "up" | "down" | null }[];
  notices: { kind: string; title_en: string; title_te: string | null; area: string | null; starts_at: string; ends_at: string | null }[];
  events: { title_en: string; title_te: string | null; venue: string | null; starts_at: string; all_day: boolean }[];
  buses: { destination: string; destination_te: string | null; count: number; first: string; times: string[] }[];
  exams: { title_en: string; title_te: string | null }[];
  wishes: { wishes: number; condolences: number };
  timings?: { sunrise: string; sunset: string; rahu: { start: string; end: string } } | null;
  holiday?: { name_en: string; name_te: string | null; in_days: number } | null;
  last_dates?: { title_en: string; title_te: string | null; days_left: number }[];
  mandi_market?: [string, string];
  sponsor: { id: number; name: string; name_te: string | null; tagline: string | null; tagline_te: string | null; link: string | null } | null;
}

const NOTICE_ICON: Record<string, string> = { power: "⚡", water: "💧", road: "🚧", health: "🩺", general: "📢" };
const hhmm = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export function drawTodayCard(d: Today, te: boolean, site: string, town: { name_en: string; name_te: string }): HTMLCanvasElement {
  const W = 1080, P = 64;
  let H = 1600; // drawn tall, then trimmed to the content (square at least, 4:5 at most)
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const t = (en: string, tel: string | null | undefined) => (te && tel ? tel : en);
  // background
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#fff7ec"); bg.addColorStop(1, "#ffe9d6");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // header band
  const hb = g.createLinearGradient(0, 0, W, 0);
  hb.addColorStop(0, "#c2410c"); hb.addColorStop(1, "#ea580c");
  g.fillStyle = hb; g.fillRect(0, 0, W, 230);
  g.fillStyle = "#fff";
  g.font = FONT(800, 66);
  g.fillText(te ? `☀️ శుభోదయం ${town.name_te}` : `☀️ Good morning, ${town.name_en}`, P, 110);
  g.font = FONT(500, 36);
  const day = new Date(`${d.date}T12:00:00+05:30`).toLocaleDateString(te ? "te-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  g.globalAlpha = 0.92; g.fillText(day, P, 172); g.globalAlpha = 1;

  let y = 290;
  const section = (title: string) => {
    g.fillStyle = "#9a3412"; g.font = FONT(800, 30);
    g.fillText(title.toUpperCase(), P, y); y += 50;
    g.fillStyle = "#1f2937";
  };
  // weather
  if (d.weather) {
    const look = weatherLook(d.weather.symbol);
    g.font = FONT(700, 44); g.fillStyle = "#1f2937";
    const range = d.weather.min_c != null && d.weather.max_c != null ? `${Math.round(d.weather.min_c)}°–${Math.round(d.weather.max_c)}°C` : d.weather.temp_c != null ? `${Math.round(d.weather.temp_c)}°C` : "";
    const rain = d.weather.rain_alert ? t(" · Rain expected today ☔", " · ఈరోజు వర్షం అవకాశం ☔") : d.weather.rain_prob ? t(` · rain chance ${d.weather.rain_prob}%`, ` · వర్షం ${d.weather.rain_prob}%`) : "";
    fitText(g, `${look.icon}  ${range}${rain}`, P, y, W - 2 * P); y += 74;
  }
  // holiday today, and Rahu kalam
  if (d.holiday && d.holiday.in_days === 0) {
    g.font = FONT(800, 40); g.fillStyle = "#9d174d";
    fitText(g, `🎉 ${t(d.holiday.name_en, d.holiday.name_te)}`, P, y, W - 2 * P); y += 64;
  }
  if (d.timings) {
    g.font = FONT(600, 34); g.fillStyle = "#1f2937";
    fitText(g, `🕉️ ${t("Rahu kalam", "రాహుకాలం")} ${d.timings.rahu.start}–${d.timings.rahu.end}  ·  🌅 ${d.timings.sunrise}  ·  🌇 ${d.timings.sunset}`, P, y, W - 2 * P);
    y += 64;
  }
  // prices
  if (d.prices.length) {
    section(t(`Market prices · ${d.mandi_market?.[0] ?? town.name_en}`, `మార్కెట్ ధరలు · ${d.mandi_market?.[1] ?? town.name_te}`));
    g.font = FONT(600, 38);
    d.prices.slice(0, 4).forEach((p) => {
      g.fillStyle = "#1f2937"; g.textAlign = "left";
      g.fillText(t(p.name_en, p.name_te), P + 8, y);
      g.textAlign = "right"; g.font = FONT(800, 38);
      g.fillText(t(p.en, p.te) + (p.trend === "up" ? "  ▲" : p.trend === "down" ? "  ▼" : ""), W - P - 8, y);
      g.textAlign = "left"; g.font = FONT(600, 38);
      y += 54;
    });
    y += 14;
  }
  // notices and exams
  const notes = [...d.notices.map((n) => `${NOTICE_ICON[n.kind] ?? "📢"} ${t(n.title_en, n.title_te)}${n.area ? ` · ${n.area}` : ""}`),
    ...d.exams.map((x) => `📝 ${t(x.title_en, x.title_te)}`),
    ...(d.last_dates ?? []).map((x) => `⏳ ${x.days_left === 0 ? t("Last date today", "ఈరోజే చివరి తేదీ") : x.days_left === 1 ? t("Last date tomorrow", "రేపే చివరి తేదీ") : t(`Last date in ${x.days_left} days`, `${x.days_left} రోజుల్లో చివరి తేదీ`)}: ${t(x.title_en, x.title_te)}`)];
  if (notes.length) {
    section(t("Notices", "ప్రకటనలు"));
    g.font = FONT(500, 34);
    notes.slice(0, 3).forEach((n) => { y = wrapText(g, n, P + 8, y, W - 2 * P - 16, 46, 2) + 6; });
    y += 10;
  }
  // events
  if (d.events.length && y < 1000) {
    section(t("Today", "ఈరోజు"));
    g.font = FONT(500, 34);
    d.events.slice(0, 2).forEach((e) => {
      y = wrapText(g, `🎉 ${e.all_day ? "" : hhmm(e.starts_at) + " · "}${t(e.title_en, e.title_te)}${e.venue ? ` · ${e.venue}` : ""}`, P + 8, y, W - 2 * P - 16, 46, 2) + 6;
    });
    y += 10;
  }
  // buses
  if (d.buses.length && y < 1060) {
    section(t(`Buses from ${town.name_en}`, `${town.name_te} నుండి బస్సులు`));
    g.font = FONT(500, 34);
    d.buses.slice(0, 2).forEach((b) => {
      fitText(g, `🚌 ${t(b.destination, b.destination_te)}: ${b.times.slice(0, 5).join(", ")}${b.count > 5 ? " …" : ""}`, P + 8, y, W - 2 * P - 16);
      y += 50;
    });
    y += 10;
  }
  // wishes
  const w = d.wishes.wishes, cd = d.wishes.condolences;
  if ((w || cd) && y < 1140) {
    g.font = FONT(600, 34); g.fillStyle = "#9d174d";
    const wl = w === 1 ? t("🎂 1 new wish", "🎂 1 కొత్త శుభాకాంక్ష") : t(`🎂 ${w} new wishes`, `🎂 ${w} కొత్త శుభాకాంక్షలు`);
    const cl = cd === 1 ? t("🙏 1 condolence", "🙏 1 శ్రద్ధాంజలి") : t(`🙏 ${cd} condolences`, `🙏 ${cd} శ్రద్ధాంజలి`);
    fitText(g, [w ? wl : "", cd ? cl : ""].filter(Boolean).join("   ·   "), P + 8, y, W - 2 * P);
    y += 54;
  }
  g.font = FONT(600, 34); g.fillStyle = "#9a3412";
  g.fillText(t("Have a good day! 🙏", "మీకు శుభదినం! 🙏"), P + 8, y + 20); y += 70;
  // sponsor line (paid): small, clearly labelled
  if (d.sponsor) {
    g.fillStyle = "#fff7e6"; g.strokeStyle = "#f2b632"; g.lineWidth = 3;
    g.beginPath(); g.roundRect(P, y - 10, W - 2 * P, 96, 20); g.fill(); g.stroke();
    g.fillStyle = "#8a5a00"; g.font = FONT(600, 24);
    g.fillText(t("SPONSORED BY", "సమర్పణ"), P + 24, y + 24);
    g.fillStyle = "#241c15"; g.font = FONT(800, 32);
    fitText(g, t(d.sponsor.name, d.sponsor.name_te) + (d.sponsor.tagline ? `  ·  ${t(d.sponsor.tagline, d.sponsor.tagline_te)}` : ""), P + 24, y + 64, W - 2 * P - 48);
    y += 116;
  }
  // trim to the content, then the footer
  H = Math.min(1350, Math.max(1080, y + 150));
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const o = out.getContext("2d")!;
  o.drawImage(c, 0, 0, W, H - 130, 0, 0, W, H - 130);
  return footer(o, W, H, P, site, t);
}

function footer(g: CanvasRenderingContext2D, W: number, H: number, P: number, site: string, t: (en: string, te: string) => string) {
  // footer
  g.fillStyle = "#7c2d12"; g.fillRect(0, H - 130, W, 130);
  g.fillStyle = "#fff"; g.font = FONT(800, 40);
  g.fillText(site.replace(/^https?:\/\//, ""), P, H - 70);
  g.font = FONT(400, 28); g.globalAlpha = 0.9;
  g.fillText(t("Full details, alerts and bus times on the site", "పూర్తి వివరాలు, అలర్ట్‌లు, బస్సు సమయాలు సైట్‌లో"), P, H - 30);
  g.globalAlpha = 1;
  return g.canvas;
}

function dailyCaption(d:Today, name:string, local:boolean) {
  const title = (row:{title_en:string;title_te:string|null})=>local && row.title_te || row.title_en;
  return [
    name+" · "+d.date,
    ...d.notices.slice(0,2).map(n=>"📢 "+title(n)+(n.area?" · "+n.area:"")),
    ...d.events.slice(0,2).map(e=>"📅 "+(e.all_day?"":hhmm(e.starts_at)+" · ")+title(e)),
    ...(d.last_dates ?? []).filter(x=>x.days_left===0).slice(0,1).map(x=>(local?"చివరి తేదీ · ":"Last day · ")+title(x)),
    ...d.buses.slice(0,1).filter(b=>b.times.length).map(b=>"🚌 "+(local && b.destination_te || b.destination)+" · "+b.times.slice(0,3).join(", ")),
    shareLink("/today",local?"te":"en")
  ].join("\n");
}

export function TodayCardPage() {
  const { pick, lang } = useLang();
  const title = pick("Good morning, {town}", "శుభోదయం {townTe}");
  const { town } = useOoru();
  useTitle(title);
  const q = useQuery({ queryKey: ["today-card"], queryFn: () => request<Today>("/today"), refetchInterval: 15 * 60_000 });
  const [img, setImg] = useState<string | null>(null);
  const [cardLang, setCardLang] = useState<"en" | "te">(lang === "te" && town.second_lang !== "kn" ? "te" : "en");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!q.data) return;
    let cancelled = false;
    (async () => {
      await ensureFonts();
      if (cancelled) return;
      const c = drawTodayCard(q.data!, cardLang === "te", siteUrl("").replace(/\/$/, ""), town);
      canvasRef.current = c;
      setImg(c.toDataURL("image/png"));
    })();
    return () => { cancelled = true; };
  }, [q.data, cardLang, town]);
  const [download, setDownload] = useState<string | null>(null);
  const share = async () => {
    if (!canvasRef.current || !q.data) return;
    trackShare("morning");
    const url = await shareCanvas(canvasRef.current, `${ooruSlug()}-${q.data.date}.png`, `${title}: ${shareLink("/today", lang)}`);
    if (url) setDownload(url);
  };
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <h1>☀️ {title}</h1>
      <p className="lead">{pick("Today in {town} in one picture: prices, weather, power cuts, events and buses. Forward it to your family and groups.",
        "ఒకే చిత్రంలో నేటి {townTe}: ధరలు, వాతావరణం, కరెంట్ కోతలు, కార్యక్రమాలు, బస్సులు. మీ కుటుంబం, గ్రూపులకు పంపండి.")}</p>
      <div className="seg" role="group" aria-label={pick("Card language", "కార్డు భాష")} style={{ marginBottom: 12 }}>
        {town.second_lang !== "kn" && town.second_lang !== "hi" && <button type="button" aria-pressed={cardLang === "te"} onClick={() => setCardLang("te")}>తెలుగు</button>}
        <button type="button" aria-pressed={cardLang === "en"} onClick={() => setCardLang("en")}>English</button>
      </div>
      {!img && <div className="skeleton" style={{ aspectRatio: "4 / 5", maxWidth: 480 }} aria-hidden="true" />}
      {img && <img className="today-card-img" src={img} alt={pick("Today's card for {town}", "నేటి {townTe} కార్డు")} />}
      <div className="btn-row" style={{ marginTop: 16 }}>
        <button type="button" className="btn btn-whatsapp" onClick={share} disabled={!img}>{pick("Share the picture", "చిత్రాన్ని పంపండి")}</button>
        {img && <a className="btn btn-secondary" href={download ?? img} download={`${ooruSlug()}-${q.data?.date}.png`}>{pick("Download", "డౌన్‌లోడ్")}</a>}
        <Link className="btn btn-quiet" to="/alerts">🔔 {pick("Get alerts", "అలర్ట్‌లు")}</Link>
      </div>
      {q.data && <PublicPost card="morning" caption={dailyCaption(q.data,cardLang==="te"?town.name_te:town.name_en,cardLang==="te")}/>}
      {q.data?.sponsor && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-turmeric-200 bg-turmeric-50 px-4 py-3">
          <span className="text-xs font-bold uppercase tracking-wide text-turmeric-800">{pick("Sponsored by", "సమర్పణ")}</span>
          {q.data.sponsor.link ? <Link to={q.data.sponsor.link} className="font-bold" onClick={() => trackTap("sponsor", q.data!.sponsor!.id)}>{pick(q.data.sponsor.name, q.data.sponsor.name_te)}</Link>
            : <strong>{pick(q.data.sponsor.name, q.data.sponsor.name_te)}</strong>}
          {q.data.sponsor.tagline && <span className="text-ink-2">· {pick(q.data.sponsor.tagline, q.data.sponsor.tagline_te)}</span>}
          <Link to="/advertise" className="ml-auto text-sm">{pick("Sponsor this card", "ఈ కార్డును స్పాన్సర్ చేయండి")} →</Link>
        </p>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>{pick("The card updates through the day. Prices are wholesale rates from the market and can change.",
        "కార్డు రోజంతా నవీకరించబడుతుంది. ధరలు మార్కెట్ టోకు ధరలు, మారవచ్చు.")}</p>
    </div>
  );
}
