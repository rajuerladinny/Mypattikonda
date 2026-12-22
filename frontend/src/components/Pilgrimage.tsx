import { ActionIcon } from "./ActionIcon";
import { useLang } from "../i18n";

export type Label = [string, string, string];
export function useLabel() {
  const { lang } = useLang();
  return (label: Label) => label[lang === "te" ? 1 : lang === "kn" ? 2 : 0];
}

export const title: Label = ["Pilgrimage & Festival Updates", "పుణ్యక్షేత్రాలు, ఉత్సవ సమాచారం", "ತೀರ್ಥಕ್ಷೇತ್ರಗಳು ಮತ್ತು ಉತ್ಸವ ಮಾಹಿತಿ"];
export const nearbyTitle: Label = ["Near Tirumala temple", "తిరుమల ఆలయం సమీపంలో", "ತಿರುಮಲ ದೇವಸ್ಥಾನದ ಬಳಿ"];

type Stop = { name: Label; location: Label; source: string };
const magazine = "https://ebooks.tirumala.org/download?id=24855#page=16";
const stops: Stop[] = [
  { name: ["Sri Bedi Anjaneya Swamy", "శ్రీ బేడి ఆంజనేయ స్వామి", "ಶ್ರೀ ಬೇಡಿ ಆಂಜನೇಯ ಸ್ವಾಮಿ"],
    location: ["Opposite the main temple", "ప్రధాన ఆలయానికి ఎదురుగా", "ಮುಖ್ಯ ದೇವಸ್ಥಾನದ ಎದುರು"],
    source: "https://www.tirumala.org/Anjaneya_TempleLegend.aspx" },
  { name: ["Swami Pushkarini", "స్వామి పుష్కరిణి", "ಸ್ವಾಮಿ ಪುಷ್ಕರಿಣಿ"],
    location: ["Sacred tank beside the temple", "ఆలయం పక్కన పవిత్ర పుష్కరిణి", "ದೇವಸ್ಥಾನದ ಪಕ್ಕದ ಪವಿತ್ರ ಕೊಳ"], source: magazine },
  { name: ["Sri Bhu Varaha Swamy", "శ్రీ భూవరాహ స్వామి", "ಶ್ರೀ ಭೂವರಾಹ ಸ್ವಾಮಿ"],
    location: ["Northwest corner of Swami Pushkarini", "స్వామి పుష్కరిణి వాయవ్య మూలలో", "ಸ್ವಾಮಿ ಪುಷ್ಕರಿಣಿಯ ವಾಯವ್ಯ ಮೂಲೆಯಲ್ಲಿ"],
    source: "https://tirumala.org/TTDTempleHistory.aspx" },
  { name: ["Akasa Ganga", "ఆకాశ గంగ", "ಆಕಾಶ ಗಂಗೆ"],
    location: ["Waterfall about 3 km north", "ఉత్తరాన సుమారు 3 కి.మీ. దూరంలో జలపాతం", "ಉತ್ತರಕ್ಕೆ ಸುಮಾರು 3 ಕಿ.ಮೀ. ದೂರದ ಜಲಪಾತ"], source: magazine },
  { name: ["Papavinasanam", "పాపవినాశనం", "ಪಾಪವಿನಾಶನಂ"],
    location: ["About 5 km north", "ఉత్తరాన సుమారు 5 కి.మీ.", "ಉತ್ತರಕ್ಕೆ ಸುಮಾರು 5 ಕಿ.ಮೀ."], source: magazine },
];

export function MapLink({ query }: { query: string }) {
  const tr = useLabel();
  return <a className="inline-flex min-h-11 items-center gap-1 font-bold" href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query)}
    target="_blank" rel="noopener noreferrer"><ActionIcon name="map" />{tr(["Open map", "మ్యాప్ చూడండి", "ನಕ್ಷೆ ನೋಡಿ"])}<span className="sr-only"> {query}</span></a>;
}

export function NearbyTirumala() {
  const tr = useLabel();
  return <section id="nearby" aria-labelledby="nearby-title" className="my-6 scroll-mt-28 rounded-3xl bg-amber-50 p-5 text-amber-950 sm:p-7">
    <h2 id="nearby-title">{tr(nearbyTitle)}</h2>
    <p className="text-sm">{tr(["TTD gives approximate distances from the main temple. Road distances may vary. Check local access before leaving.",
      "టీటీడీ పేర్కొన్న దూరాలు ప్రధాన ఆలయం నుంచి సుమారుగా ఉంటాయి. రోడ్డు మార్గంలో మారవచ్చు. బయలుదేరే ముందు ప్రవేశం ఉందో తెలుసుకోండి.",
      "ಟಿಟಿಡಿ ನೀಡಿರುವ ದೂರಗಳು ಮುಖ್ಯ ದೇವಸ್ಥಾನದಿಂದ ಅಂದಾಜು ದೂರಗಳು. ರಸ್ತೆ ದೂರ ಬದಲಾಗಬಹುದು. ಹೊರಡುವ ಮುನ್ನ ಪ್ರವೇಶವಿದೆಯೇ ನೋಡಿ."])}</p>
    <ul className="list-none divide-y divide-amber-200 p-0">
      {stops.map(stop => <li key={stop.name[0]} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
        <div><strong>{tr(stop.name)}</strong><div className="text-sm">{tr(stop.location)}</div></div>
        <div className="flex items-center gap-5 text-sm">
          <a href={stop.source} className="inline-flex items-center gap-1 py-3">TTD <ActionIcon name="external" /><span className="sr-only"> {tr(stop.name)}</span></a>
          <MapLink query={stop.name[0] + ", Tirumala, Andhra Pradesh"} />
        </div>
      </li>)}
    </ul>
  </section>;
}
