import { areaName, useAreas, useMyArea } from "./AreaBar";
import { useOoru } from "../ooru";
import { useLang } from "../i18n";

// Offer a separate external search. Never pass free-text queries or contact information.
export function DirectoryFallback({category}: {category:string}) {
  const { town } = useOoru();
  const { lang } = useLang();
  const [slug] = useMyArea();
  const area = useAreas().find(a => a.slug === slug);
  if (town.slug !== "bengaluru" || (slug && !area)) return null;
  const query = [category, area?.name_en, "Bengaluru", "India"].filter(Boolean).join(", ");
  const title = area ? areaName(area,lang) : lang === "kn" ? "ಬೆಂಗಳೂರು" : "Bengaluru";
  return <div className="my-4 rounded-2xl border border-clay bg-white p-4">
    <a href={"https://www.google.com/maps/search/?" + new URLSearchParams({api:"1",query})}
      target="_blank" rel="noreferrer" className="font-semibold">
      {lang === "kn" ? `Google Maps ನಲ್ಲಿ ಹುಡುಕಿ · ${title}` : `Search Google Maps in ${title}`} ↗
    </a>
    <p className="mt-2 mb-0 text-sm muted">{lang === "kn"
      ? "ಹೊರಗಿನ ಫಲಿತಾಂಶಗಳನ್ನು ನಮ್ಮ ಊರು ಪರಿಶೀಲಿಸಿಲ್ಲ. ನಮ್ಮ ಫಿಲ್ಟರ್‌ಗಳು ಅಲ್ಲಿ ಅನ್ವಯಿಸುವುದಿಲ್ಲ."
      : "Mana Ooru hasn’t verified these external results. Directory filters don’t apply on Google Maps."}</p>
  </div>;
}
