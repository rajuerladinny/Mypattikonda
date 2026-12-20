import { NearbyTirumala, nearbyTitle, title as pilgrimageTitle } from "../components/Pilgrimage";
import { DwaraGuide } from "../components/DwaraGuide";
import { EkadasiIndia } from "../components/EkadasiIndia";
import { useDwaraWindow } from "../components/DwaraWindow";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import { Headlines } from "../components/Headlines";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { formatDate, formatShow, useTitle } from "../util";

/* Tirumala darshan: the ways to get darshan and how each is booked, when TTD opens bookings (entered by
   editors from TTD's own announcements), a phone alert the evening before, and TTD news headlines.
   Booking itself always happens on TTD's official site; this page never sells or books anything. */

type T3 = [string, string, string];
interface Release { id: number; kind: string; title_en: string; title_te: string | null; for_month: string | null; opens_at: string; note: string | null; source: string }
interface Fee { id: number; category: string; name_en: string; name_te: string | null; amount: number; unit_en: string | null; unit_te: string | null;
  note: string | null; source_url: string; verified_at: string | null; check: "never" | "old" | "page_changed" | "not_on_page" | null }
interface Data { releases: Release[]; guide_checked: string | null; official: string; fees: Fee[] }

const ICON: Record<string, string> = { special_entry: "🎟️", srivani: "🙏", seniors: "👴", seva_dip: "🪔", seva: "🪔", angapradakshinam: "🛐", rooms: "🏨", other: "📢" };

const WAYS: { icon: string; title: T3; body: T3; how: T3 }[] = [
  { icon: "🆓", title: ["Free darshan (Sarva Darshan)", "ఉచిత దర్శనం (సర్వ దర్శనం)", "ಉಚಿತ ದರ್ಶನ (ಸರ್ವ ದರ್ಶನ)"],
    body: ["Free time-slot tokens (SSD) are given at TTD counters in Tirupati, such as Srinivasam, Vishnu Nivasam and Bhudevi Complex. Each person shows their Aadhaar. Only a limited number are given each day, so they can run out on busy days. Without a token you can still join the free queue at Tirumala, but the wait can be very long.",
      "ఉచిత టైమ్‌స్లాట్ టోకెన్లు (ఎస్ఎస్‌డీ) తిరుపతిలోని శ్రీనివాసం, విష్ణు నివాసం, భూదేవి కాంప్లెక్స్ వంటి టీటీడీ కౌంటర్లలో ఇస్తారు. ఒక్కొక్కరు ఆధార్ చూపించాలి. రోజుకు పరిమిత సంఖ్యలోనే ఇస్తారు, రద్దీ రోజుల్లో అయిపోవచ్చు. టోకెన్ లేకుండా తిరుమలలో ఉచిత క్యూలో చేరవచ్చు, కానీ చాలా సేపు వేచి ఉండాల్సి రావచ్చు.",
      "ಉಚಿತ ಟೈಮ್‌ಸ್ಲಾಟ್ ಟೋಕನ್‌ಗಳನ್ನು (ಎಸ್‌ಎಸ್‌ಡಿ) ತಿರುಪತಿಯ ಶ್ರೀನಿವಾಸಂ, ವಿಷ್ಣು ನಿವಾಸಂ, ಭೂದೇವಿ ಕಾಂಪ್ಲೆಕ್ಸ್‌ನಂತಹ ಟಿಟಿಡಿ ಕೌಂಟರ್‌ಗಳಲ್ಲಿ ಕೊಡುತ್ತಾರೆ. ಪ್ರತಿಯೊಬ್ಬರೂ ಆಧಾರ್ ತೋರಿಸಬೇಕು. ದಿನಕ್ಕೆ ಸೀಮಿತ ಸಂಖ್ಯೆಯಲ್ಲಿ ಮಾತ್ರ ಕೊಡುತ್ತಾರೆ, ಜನದಟ್ಟಣೆಯ ದಿನಗಳಲ್ಲಿ ಮುಗಿಯಬಹುದು. ಟೋಕನ್ ಇಲ್ಲದೆಯೂ ತಿರುಮಲದಲ್ಲಿ ಉಚಿತ ಸಾಲಿನಲ್ಲಿ ಸೇರಬಹುದು, ಆದರೆ ತುಂಬಾ ಹೊತ್ತು ಕಾಯಬೇಕಾಗಬಹುದು."],
    how: ["In person, at the counters in Tirupati", "తిరుపతి కౌంటర్లలో నేరుగా", "ತಿರುಪತಿ ಕೌಂಟರ್‌ಗಳಲ್ಲಿ ನೇರವಾಗಿ"] },
  { icon: "🎟️", title: ["₹300 Special Entry Darshan", "₹300 ప్రత్యేక ప్రవేశ దర్శనం", "₹300 ವಿಶೇಷ ಪ್ರವೇಶ ದರ್ಶನ"],
    body: ["Booked online only. TTD opens each month's tickets a few months ahead, on a date and time it announces, and they often sell out within minutes, so be ready when booking opens. Enter a photo ID (Aadhaar) for every person, and carry the same ID.",
      "ఆన్‌లైన్‌లో మాత్రమే బుక్ చేయాలి. ప్రతి నెల టికెట్లను టీటీడీ కొన్ని నెలల ముందే, ప్రకటించిన తేదీ, సమయానికి విడుదల చేస్తుంది. నిమిషాల్లోనే అయిపోతుంటాయి, అందుకే బుకింగ్ తెరిచేసరికి సిద్ధంగా ఉండండి. ప్రతి వ్యక్తికి ఫోటో ఐడీ (ఆధార్) ఇవ్వాలి, అదే ఐడీ వెంట తీసుకెళ్లాలి.",
      "ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಮಾತ್ರ ಬುಕ್ ಮಾಡಬೇಕು. ಪ್ರತಿ ತಿಂಗಳ ಟಿಕೆಟ್‌ಗಳನ್ನು ಟಿಟಿಡಿ ಕೆಲವು ತಿಂಗಳು ಮುಂಚೆಯೇ, ಪ್ರಕಟಿಸಿದ ದಿನಾಂಕ ಮತ್ತು ಸಮಯಕ್ಕೆ ಬಿಡುಗಡೆ ಮಾಡುತ್ತದೆ. ನಿಮಿಷಗಳಲ್ಲೇ ಮುಗಿಯುತ್ತವೆ, ಆದ್ದರಿಂದ ಬುಕಿಂಗ್ ತೆರೆಯುವಾಗ ಸಿದ್ಧರಾಗಿರಿ. ಪ್ರತಿ ವ್ಯಕ್ತಿಗೆ ಫೋಟೋ ಐಡಿ (ಆಧಾರ್) ನೀಡಿ, ಅದೇ ಐಡಿ ಜೊತೆಗೆ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ."],
    how: ["Online, on TTD's official site or app", "ఆన్‌లైన్, టీటీడీ అధికారిక సైట్ లేదా యాప్‌లో", "ಆನ್‌ಲೈನ್, ಟಿಟಿಡಿ ಅಧಿಕೃತ ಸೈಟ್ ಅಥವಾ ಆಪ್‌ನಲ್ಲಿ"] },
  { icon: "👴", title: ["Senior citizens and the differently-abled", "వృద్ధులు, దివ్యాంగులు", "ಹಿರಿಯ ನಾಗರಿಕರು, ವಿಶೇಷ ಚೇತನರು"],
    body: ["TTD keeps a separate quota for people over 65 and for the differently-abled, booked online. Carry the age proof or certificate TTD asks for.",
      "65 ఏళ్లు పైబడినవారికి, దివ్యాంగులకు టీటీడీ ప్రత్యేక కోటా ఉంచుతుంది, ఆన్‌లైన్‌లో బుక్ చేయాలి. టీటీడీ అడిగే వయసు ధ్రువీకరణ లేదా సర్టిఫికెట్ వెంట తీసుకెళ్లండి.",
      "65 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರಿಗೆ ಮತ್ತು ವಿಶೇಷ ಚೇತನರಿಗೆ ಟಿಟಿಡಿ ಪ್ರತ್ಯೇಕ ಕೋಟಾ ಇಡುತ್ತದೆ, ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಬುಕ್ ಮಾಡಬೇಕು. ಟಿಟಿಡಿ ಕೇಳುವ ವಯಸ್ಸಿನ ಪುರಾವೆ ಅಥವಾ ಪ್ರಮಾಣಪತ್ರ ಜೊತೆಗಿರಲಿ."],
    how: ["Online, on dates TTD announces", "ఆన్‌లైన్, టీటీడీ ప్రకటించే తేదీల్లో", "ಆನ್‌ಲೈನ್, ಟಿಟಿಡಿ ಪ್ರಕಟಿಸುವ ದಿನಾಂಕಗಳಲ್ಲಿ"] },
  { icon: "🙏", title: ["SRIVANI Trust darshan", "శ్రీవాణి ట్రస్ట్ దర్శనం", "ಶ್ರೀವಾಣಿ ಟ್ರಸ್ಟ್ ದರ್ಶನ"],
    body: ["Donors to TTD's SRIVANI Trust (₹10,000) can book a break-darshan ticket as well. The quota is small and opens on a date TTD announces.",
      "టీటీడీ శ్రీవాణి ట్రస్ట్‌కు (₹10,000) విరాళం ఇచ్చినవారు బ్రేక్ దర్శనం టికెట్ కూడా బుక్ చేయవచ్చు. కోటా తక్కువ, టీటీడీ ప్రకటించిన తేదీన తెరుస్తారు.",
      "ಟಿಟಿಡಿ ಶ್ರೀವಾಣಿ ಟ್ರಸ್ಟ್‌ಗೆ (₹10,000) ದೇಣಿಗೆ ನೀಡಿದವರು ಬ್ರೇಕ್ ದರ್ಶನ ಟಿಕೆಟ್ ಕೂಡ ಬುಕ್ ಮಾಡಬಹುದು. ಕೋಟಾ ಕಡಿಮೆ, ಟಿಟಿಡಿ ಪ್ರಕಟಿಸಿದ ದಿನಾಂಕದಂದು ತೆರೆಯುತ್ತದೆ."],
    how: ["Online, on TTD's official site", "ఆన్‌లైన్, టీటీడీ అధికారిక సైట్‌లో", "ಆನ್‌ಲೈನ್, ಟಿಟಿಡಿ ಅಧಿಕೃತ ಸೈಟ್‌ನಲ್ಲಿ"] },
  { icon: "🪔", title: ["Sevas (Suprabhatam, Thomala, Archana…)", "ఆర్జిత సేవలు (సుప్రభాతం, తోమాల, అర్చన…)", "ಆರ್ಜಿತ ಸೇವೆಗಳು (ಸುಪ್ರಭಾತ, ತೋಮಾಲ, ಅರ್ಚನೆ…)"],
    body: ["The most sought-after sevas are given by an online lucky dip: register in the window TTD announces, then pay if you are picked. Other sevas are booked directly online.",
      "ఎక్కువ డిమాండ్ ఉన్న సేవలను ఆన్‌లైన్ లక్కీ డిప్ ద్వారా ఇస్తారు: టీటీడీ ప్రకటించిన సమయంలో నమోదు చేసుకోండి, ఎంపికైతే డబ్బు చెల్లించండి. ఇతర సేవలు నేరుగా ఆన్‌లైన్‌లో బుక్ చేయవచ్చు.",
      "ಹೆಚ್ಚು ಬೇಡಿಕೆಯ ಸೇವೆಗಳನ್ನು ಆನ್‌ಲೈನ್ ಲಕ್ಕಿ ಡಿಪ್ ಮೂಲಕ ಕೊಡುತ್ತಾರೆ: ಟಿಟಿಡಿ ಪ್ರಕಟಿಸಿದ ಸಮಯದಲ್ಲಿ ನೋಂದಾಯಿಸಿ, ಆಯ್ಕೆಯಾದರೆ ಹಣ ಪಾವತಿಸಿ. ಇತರ ಸೇವೆಗಳನ್ನು ನೇರವಾಗಿ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಬುಕ್ ಮಾಡಬಹುದು."],
    how: ["Online: lucky dip, or direct booking", "ఆన్‌లైన్: లక్కీ డిప్ లేదా నేరుగా బుకింగ్", "ಆನ್‌ಲೈನ್: ಲಕ್ಕಿ ಡಿಪ್ ಅಥವಾ ನೇರ ಬುಕಿಂಗ್"] },
  { icon: "🏨", title: ["Rooms in Tirumala and Tirupati", "తిరుమల, తిరుపతిలో గదులు", "ತಿರುಮಲ, ತಿರುಪತಿಯಲ್ಲಿ ಕೊಠಡಿಗಳು"],
    body: ["TTD rooms can be booked online on the same site, or asked for at the room allotment counters in Tirumala when you arrive.",
      "టీటీడీ గదులను అదే సైట్‌లో ఆన్‌లైన్‌లో బుక్ చేయవచ్చు, లేదా తిరుమల చేరాక గదుల కేటాయింపు కౌంటర్లలో అడగవచ్చు.",
      "ಟಿಟಿಡಿ ಕೊಠಡಿಗಳನ್ನು ಅದೇ ಸೈಟ್‌ನಲ್ಲಿ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಬುಕ್ ಮಾಡಬಹುದು, ಅಥವಾ ತಿರುಮಲ ತಲುಪಿದ ನಂತರ ಕೊಠಡಿ ಹಂಚಿಕೆ ಕೌಂಟರ್‌ಗಳಲ್ಲಿ ಕೇಳಬಹುದು."],
    how: ["Online, or at the counters in Tirumala", "ఆన్‌లైన్, లేదా తిరుమల కౌంటర్లలో", "ಆನ್‌ಲೈನ್, ಅಥವಾ ತಿರುಮಲ ಕೌಂಟರ್‌ಗಳಲ್ಲಿ"] },
];

const TIPS: T3[] = [
  ["Book only on TTD's official site (ttdevasthanams.ap.gov.in) or its official app. TTD has warned about fake websites that take money.",
    "టీటీడీ అధికారిక సైట్ (ttdevasthanams.ap.gov.in) లేదా అధికారిక యాప్‌లో మాత్రమే బుక్ చేయండి. డబ్బు తీసుకునే నకిలీ వెబ్‌సైట్ల గురించి టీటీడీ హెచ్చరించింది.",
    "ಟಿಟಿಡಿ ಅಧಿಕೃತ ಸೈಟ್ (ttdevasthanams.ap.gov.in) ಅಥವಾ ಅಧಿಕೃತ ಆಪ್‌ನಲ್ಲಿ ಮಾತ್ರ ಬುಕ್ ಮಾಡಿ. ಹಣ ಪಡೆಯುವ ನಕಲಿ ವೆಬ್‌ಸೈಟ್‌ಗಳ ಬಗ್ಗೆ ಟಿಟಿಡಿ ಎಚ್ಚರಿಸಿದೆ."],
  ["Traditional dress for ₹300 darshan and sevas: men in dhoti or kurta-pyjama; women in a saree, or churidar with a dupatta.",
    "₹300 దర్శనం, సేవలకు సంప్రదాయ దుస్తులు: పురుషులు పంచె లేదా కుర్తా-పైజామా; మహిళలు చీర, లేదా చుడీదార్‌తో చున్నీ.",
    "₹300 ದರ್ಶನ ಮತ್ತು ಸೇವೆಗಳಿಗೆ ಸಾಂಪ್ರದಾಯಿಕ ಉಡುಪು: ಪುರುಷರು ಪಂಚೆ ಅಥವಾ ಕುರ್ತಾ-ಪೈಜಾಮ; ಮಹಿಳೆಯರು ಸೀರೆ, ಅಥವಾ ಚೂಡಿದಾರ್ ಜೊತೆ ದುಪಟ್ಟಾ."],
  ["Phones, cameras and bags are not allowed inside the temple. Leave them at the deposit counters.",
    "ఫోన్లు, కెమెరాలు, బ్యాగులు ఆలయంలోకి అనుమతించరు. డిపాజిట్ కౌంటర్లలో ఉంచండి.",
    "ಫೋನ್, ಕ್ಯಾಮೆರಾ, ಬ್ಯಾಗ್‌ಗಳನ್ನು ದೇವಾಲಯದ ಒಳಗೆ ಬಿಡುವುದಿಲ್ಲ. ಠೇವಣಿ ಕೌಂಟರ್‌ಗಳಲ್ಲಿ ಇಡಿ."],
  ["TTD call centre: 155257, day and night (as listed on tirumala.org).",
    "టీటీడీ కాల్ సెంటర్: 155257, రాత్రింబవళ్లు (tirumala.org లో ఇచ్చినట్లు).",
    "ಟಿಟಿಡಿ ಕರೆ ಕೇಂದ್ರ: 155257, ಹಗಲು-ರಾತ್ರಿ (tirumala.org ನಲ್ಲಿ ನೀಡಿರುವಂತೆ)."],
];

export function Tirumala() {
  const festival = useDwaraWindow();
  const { lang, locale, t } = useLang();
  const i = lang === "en" ? 0 : lang === "te" ? 1 : 2;
  const T = (x: T3) => x[i];
  useTitle(T(["Tirumala darshan: how to book, and TTD news", "తిరుమల దర్శనం: ఎలా బుక్ చేయాలి, టీటీడీ వార్తలు", "ತಿರುಮಲ ದರ್ಶನ: ಹೇಗೆ ಬುಕ್ ಮಾಡುವುದು, ಟಿಟಿಡಿ ಸುದ್ದಿ"]));
  const q = useQuery({ queryKey: ["tirumala"], queryFn: () => request<Data>("/tirumala"), refetchInterval: 5 * 60_000 });
  const news = useQuery({ queryKey: ["news", "tirumala"], queryFn: () => api.news("tirumala", undefined, 30), staleTime: 10 * 60_000, enabled: !festival });
  const official = q.data?.official ?? "https://ttdevasthanams.ap.gov.in";
  const items = [...(news.data?.items ?? [])].sort((a, b) => Number(b.language === lang) - Number(a.language === lang)).slice(0, 15);
  const month = (d: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const until = (iso: string) => {
    const h = (new Date(iso).getTime() - Date.now()) / 3600_000;
    if (h <= 0) return T(["open now", "ఇప్పుడు తెరిచి ఉంది", "ಈಗ ತೆರೆದಿದೆ"]);
    if (h < 24) return T([`in ${Math.ceil(h)} hours`, `${Math.ceil(h)} గంటల్లో`, `${Math.ceil(h)} ಗಂಟೆಗಳಲ್ಲಿ`]);
    const d = Math.round(h / 24);
    return T([`in ${d} days`, `${d} రోజుల్లో`, `${d} ದಿನಗಳಲ್ಲಿ`]);
  };
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / <Link to="/pilgrimage">{T(pilgrimageTitle)}</Link> / {T(["Tirumala", "తిరుమల", "ತಿರುಮಲ"])}</nav>
      <h1>🛕 {T(["Tirumala darshan", "తిరుమల దర్శనం", "ತಿರುಮಲ ದರ್ಶನ"])}</h1>
      <Link className="inline-block py-2 font-bold" to="#nearby">{T(nearbyTitle)} ↓</Link>
      {festival && <DwaraGuide />}
      {festival && <EkadasiIndia />}
      <p className="muted">{T(["How to get darshan and book TTD tickets, when bookings open, and the latest TTD news. We don't sell tickets: every booking is on TTD's own site.",
        "దర్శనం ఎలా పొందాలి, టీటీడీ టికెట్లు ఎలా బుక్ చేయాలి, బుకింగ్ ఎప్పుడు తెరుస్తారు, తాజా టీటీడీ వార్తలు. మేము టికెట్లు అమ్మం: బుకింగ్ అంతా టీటీడీ సైట్‌లోనే.",
        "ದರ್ಶನ ಹೇಗೆ ಪಡೆಯುವುದು, ಟಿಟಿಡಿ ಟಿಕೆಟ್ ಹೇಗೆ ಬುಕ್ ಮಾಡುವುದು, ಬುಕಿಂಗ್ ಯಾವಾಗ ತೆರೆಯುತ್ತದೆ, ಇತ್ತೀಚಿನ ಟಿಟಿಡಿ ಸುದ್ದಿ. ನಾವು ಟಿಕೆಟ್ ಮಾರುವುದಿಲ್ಲ: ಎಲ್ಲಾ ಬುಕಿಂಗ್ ಟಿಟಿಡಿ ಸೈಟ್‌ನಲ್ಲೇ."])}</p>
      <div className="btn-row" style={{ marginBottom: 20 }}>
        <a className="btn" href={official} target="_blank" rel="noopener noreferrer">{T(["Open TTD's official booking site", "టీటీడీ అధికారిక బుకింగ్ సైట్ తెరవండి", "ಟಿಟಿಡಿ ಅಧಿಕೃತ ಬುಕಿಂಗ್ ಸೈಟ್ ತೆರೆಯಿರಿ"])} ↗</a>
        <a className="btn btn-quiet" href="tel:155257">📞 155257</a>
      </div>

      <section aria-labelledby="rel-h" className="panel" style={{ marginBottom: 24 }}>
        <h2 id="rel-h" style={{ marginTop: 0 }}>📅 {T(["When TTD opens bookings", "టీటీడీ బుకింగ్ ఎప్పుడు తెరుస్తుంది", "ಟಿಟಿಡಿ ಬುಕಿಂಗ್ ಯಾವಾಗ ತೆರೆಯುತ್ತದೆ"])}</h2>
        {q.isLoading && <div className="skeleton" style={{ height: 80 }} aria-hidden="true" />}
        {q.data && q.data.releases.length === 0 && <p className="muted">{T(["No dates listed right now. Our editors add them from TTD's announcements as soon as they are out.",
          "ప్రస్తుతం తేదీలు లేవు. టీటీడీ ప్రకటించగానే మా ఎడిటర్లు చేరుస్తారు.", "ಈಗ ಯಾವುದೇ ದಿನಾಂಕಗಳಿಲ್ಲ. ಟಿಟಿಡಿ ಪ್ರಕಟಿಸಿದ ತಕ್ಷಣ ನಮ್ಮ ಸಂಪಾದಕರು ಸೇರಿಸುತ್ತಾರೆ."])}</p>}
        <ul className="m-0 list-none p-0">{q.data?.releases.map((r) => (
          <li key={r.id} className="border-b border-clay py-3 last:border-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <strong>{ICON[r.kind] ?? "📢"} {lang !== "en" && r.title_te ? r.title_te : r.title_en}</strong>
              {r.for_month && <span className="tag">{month(r.for_month)}</span>}
            </div>
            <div>{T(["Opens", "తెరిచేది", "ತೆರೆಯುವುದು"])} <strong>{formatShow(r.opens_at, locale)}</strong> · <span className="small">{until(r.opens_at)}</span></div>
            {r.note && <div className="small">{r.note}</div>}
            <div className="small muted">{T(["Source", "మూలం", "ಮೂಲ"])}: {r.source}</div>
          </li>))}</ul>
        <p className="small" style={{ marginBottom: 0 }}>🔔 <Link to="/alerts?topic=tirumala">{T(["Get a phone alert the evening before booking opens", "బుకింగ్ తెరిచే ముందు రోజు సాయంత్రం ఫోన్‌కు అలర్ట్ పొందండి", "ಬುಕಿಂಗ್ ತೆರೆಯುವ ಹಿಂದಿನ ಸಂಜೆ ಫೋನ್‌ಗೆ ಅಲರ್ಟ್ ಪಡೆಯಿರಿ"])}</Link></p>
      </section>

      {!festival && (q.data?.fees.length ?? 0) > 0 && (
        <section aria-labelledby="fees-h" style={{ marginBottom: 24 }}>
          <h2 id="fees-h">💰 {T(["TTD fees", "టీటీడీ రుసుములు", "ಟಿಟಿಡಿ ಶುಲ್ಕಗಳು"])}</h2>
          <ul className="panel m-0 list-none" style={{ padding: "4px 20px" }}>{q.data!.fees.map((f) => (
            <li key={f.id} className="border-b border-clay py-3 last:border-0">
              <div className="flex items-baseline justify-between gap-3">
                <span>{lang !== "en" && f.name_te ? f.name_te : f.name_en}</span>
                <span style={{ whiteSpace: "nowrap", textAlign: "right" }}><strong style={{ fontSize: "1.15rem" }}>₹{f.amount.toLocaleString("en-IN")}</strong>
                  {(f.unit_en || f.unit_te) && <span className="small muted"> {lang !== "en" && f.unit_te ? f.unit_te : f.unit_en}</span>}</span>
              </div>
              {f.note && <div className="small muted">{f.note}</div>}
              {f.verified_at && <div className="small muted">{T(["Checked on TTD's site", "టీటీడీ సైట్‌లో సరిచూసింది", "ಟಿಟಿಡಿ ಸೈಟ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿದ್ದು"])}: <a href={f.source_url} target="_blank" rel="noopener noreferrer">{formatDate(f.verified_at, locale)} ↗</a></div>}
              {f.check && <div className="small" role="note" style={{ color: "#9a3412" }}>⚠️ {f.check === "page_changed"
                ? T(["TTD's page has changed since; confirm the fee there", "ఆ తర్వాత టీటీడీ పేజీ మారింది; అక్కడ రుసుము సరిచూసుకోండి", "ನಂತರ ಟಿಟಿಡಿ ಪುಟ ಬದಲಾಗಿದೆ; ಅಲ್ಲಿ ಶುಲ್ಕ ಪರಿಶೀಲಿಸಿ"])
                : T(["Not checked recently; confirm on TTD's site", "ఇటీవల సరిచూడలేదు; టీటీడీ సైట్‌లో సరిచూసుకోండి", "ಇತ್ತೀಚೆಗೆ ಪರಿಶೀಲಿಸಿಲ್ಲ; ಟಿಟಿಡಿ ಸೈಟ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ"])}</div>}
            </li>))}</ul>
          <p className="small muted">{T(["Each fee links to the official TTD page it was read from. Our site re-reads those pages every day, and marks a fee when the prices on the page change, until an editor checks it again. Always pay only on TTD's own site.",
            "ప్రతి రుసుము అది చదివిన అధికారిక టీటీడీ పేజీకి లింక్ చేసి ఉంది. మా సైట్ ఆ పేజీలను ప్రతిరోజూ మళ్లీ చదువుతుంది; పేజీలో ధరలు మారితే, ఎడిటర్ మళ్లీ సరిచూసేవరకు ఆ రుసుముకు గుర్తు పెడుతుంది. డబ్బు టీటీడీ సైట్‌లోనే చెల్లించండి.",
            "ಪ್ರತಿ ಶುಲ್ಕ ಅದನ್ನು ಓದಿದ ಅಧಿಕೃತ ಟಿಟಿಡಿ ಪುಟಕ್ಕೆ ಲಿಂಕ್ ಆಗಿದೆ. ನಮ್ಮ ಸೈಟ್ ಆ ಪುಟಗಳನ್ನು ಪ್ರತಿದಿನ ಮತ್ತೆ ಓದುತ್ತದೆ; ಪುಟದಲ್ಲಿ ಬೆಲೆ ಬದಲಾದರೆ, ಸಂಪಾದಕರು ಮತ್ತೆ ಪರಿಶೀಲಿಸುವವರೆಗೆ ಆ ಶುಲ್ಕಕ್ಕೆ ಗುರುತು ಹಾಕುತ್ತದೆ. ಹಣವನ್ನು ಟಿಟಿಡಿ ಸೈಟ್‌ನಲ್ಲೇ ಪಾವತಿಸಿ."])}</p>
        </section>
      )}

      {!festival && (
      <section aria-labelledby="ways-h">
        <h2 id="ways-h">{T(["Ways to get darshan", "దర్శనం పొందే మార్గాలు", "ದರ್ಶನ ಪಡೆಯುವ ಮಾರ್ಗಗಳು"])}</h2>
        <div className="grid gap-3 sm:grid-cols-2">{WAYS.map((w) => (
          <article key={w.icon + w.title[0]} className="panel" style={{ margin: 0 }}>
            <h3 style={{ marginTop: 0 }}>{w.icon} {T(w.title)}</h3>
            <p className="small">{T(w.body)}</p>
            <p className="small" style={{ marginBottom: 0 }}><strong>{T(["How", "ఎలా", "ಹೇಗೆ"])}:</strong> {T(w.how)}</p>
          </article>))}</div>
      </section>)}

      <section aria-labelledby="tips-h">
        <h2 id="tips-h">{T(["Before you go", "వెళ్లే ముందు", "ಹೋಗುವ ಮೊದಲು"])}</h2>
        <ul>{TIPS.map((x) => <li key={x[0]}>{T(x)}</li>)}</ul>
        <p className="small muted">{T(["Rules, quotas and prices change often. Always check TTD's official site before you travel.", "నియమాలు, కోటాలు, ధరలు తరచూ మారుతుంటాయి. ప్రయాణానికి ముందు టీటీడీ అధికారిక సైట్‌లో సరిచూసుకోండి.", "ನಿಯಮಗಳು, ಕೋಟಾ, ಬೆಲೆಗಳು ಆಗಾಗ ಬದಲಾಗುತ್ತವೆ. ಪ್ರಯಾಣದ ಮೊದಲು ಟಿಟಿಡಿ ಅಧಿಕೃತ ಸೈಟ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ."])}{" "}
          {q.data?.guide_checked
            ? T([`Our editors last checked this guide on ${formatDate(q.data.guide_checked, locale)}.`, `మా ఎడిటర్లు ఈ సమాచారాన్ని చివరిగా ${formatDate(q.data.guide_checked, locale)}న సరిచూశారు.`, `ನಮ್ಮ ಸಂಪಾದಕರು ಈ ಮಾಹಿತಿಯನ್ನು ಕೊನೆಯದಾಗಿ ${formatDate(q.data.guide_checked, locale)} ರಂದು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ.`])
            : ""}{" "}<Link to="/contact?type=correction">{T(["Report a mistake", "తప్పు తెలపండి", "ತಪ್ಪು ತಿಳಿಸಿ"])}</Link></p>
      </section>

      {!festival && <section aria-labelledby="news-h">
        <h2 id="news-h">📰 {T(["TTD news", "టీటీడీ వార్తలు", "ಟಿಟಿಡಿ ಸುದ್ದಿ"])}</h2>
        {news.isLoading && <div className="skeleton" style={{ height: 160 }} aria-hidden="true" />}
        {news.data && items.length === 0 && <p className="muted">{T(["No headlines yet. They appear here as TTD and news sites publish them.", "ఇంకా వార్తలు లేవు. టీటీడీ, వార్తా సైట్లు ప్రచురించగానే ఇక్కడ కనిపిస్తాయి.", "ಇನ್ನೂ ಸುದ್ದಿ ಇಲ್ಲ. ಟಿಟಿಡಿ ಮತ್ತು ಸುದ್ದಿ ಸೈಟ್‌ಗಳು ಪ್ರಕಟಿಸಿದಂತೆ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ."])}</p>}
        {items.length > 0 && <Headlines items={items} />}
      </section>}
      <NearbyTirumala />
      <div className="post-actions" style={{ marginTop: 16 }}><ShareButton text={T(["🛕 Tirumala darshan: how to book TTD tickets, and when bookings open", "🛕 తిరుమల దర్శనం: టీటీడీ టికెట్లు ఎలా బుక్ చేయాలి, బుకింగ్ ఎప్పుడు", "🛕 ತಿರುಮಲ ದರ್ಶನ: ಟಿಟಿಡಿ ಟಿಕೆಟ್ ಹೇಗೆ ಬುಕ್ ಮಾಡುವುದು, ಬುಕಿಂಗ್ ಯಾವಾಗ"])} path="/tirumala" /></div>
    </div>
  );
}
