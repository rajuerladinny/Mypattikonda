/* Public overview for an apartment complex: amenities an editor checked, checked places nearby (straight-line
 * distance from its pin), approved rentals and sales that name it, and whether its association runs a
 * residents' space. Members' posts, flat numbers and phone numbers never appear here. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request, type PlaceDetail } from "../api";
import { useLang } from "../i18n";

type L = [en: string, te: string, kn: string];
export const AMENITY_LABELS: Record<string, L> = {
  "lift": ["Lift", "లిఫ్ట్", "ಲಿಫ್ಟ್"],
  "power-backup": ["Power backup", "పవర్ బ్యాకప్", "ವಿದ್ಯುತ್ ಬ್ಯಾಕಪ್"],
  "security": ["Security guard", "సెక్యూరిటీ", "ಭದ್ರತಾ ಸಿಬ್ಬಂದಿ"],
  "cctv": ["CCTV", "CCTV", "CCTV"],
  "parking": ["Covered parking", "పార్కింగ్", "ಪಾರ್ಕಿಂಗ್"],
  "visitor-parking": ["Visitor parking", "అతిథుల పార్కింగ్", "ಅತಿಥಿ ಪಾರ್ಕಿಂಗ್"],
  "water-24h": ["Water all day", "రోజంతా నీరు", "ದಿನವಿಡೀ ನೀರು"],
  "borewell": ["Borewell", "బోర్‌వెల్", "ಬೋರ್‌ವೆಲ್"],
  "rainwater": ["Rainwater harvesting", "వర్షపు నీటి సంరక్షణ", "ಮಳೆನೀರು ಸಂಗ್ರಹ"],
  "gym": ["Gym", "జిమ్", "ಜಿಮ್"],
  "pool": ["Swimming pool", "ఈత కొలను", "ಈಜುಕೊಳ"],
  "clubhouse": ["Clubhouse", "క్లబ్‌హౌస్", "ಕ್ಲಬ್‌ಹೌಸ್"],
  "play-area": ["Children's play area", "పిల్లల ఆట స్థలం", "ಮಕ್ಕಳ ಆಟದ ಜಾಗ"],
  "garden": ["Garden", "తోట", "ಉದ್ಯಾನ"],
  "ev-charging": ["EV charging", "EV ఛార్జింగ్", "EV ಚಾರ್ಜಿಂಗ್"],
  "intercom": ["Intercom", "ఇంటర్‌కామ్", "ಇಂಟರ್‌ಕಾಮ್"],
};
const GROUP_LABELS: Record<string, L> = {
  "groceries": ["Groceries", "కిరాణా", "ದಿನಸಿ"],
  "fresh-produce": ["Vegetables and fruit", "కూరగాయలు, పండ్లు", "ತರಕಾರಿ, ಹಣ್ಣು"],
  "education": ["Schools", "పాఠశాలలు", "ಶಾಲೆಗಳು"],
  "healthcare": ["Hospitals and pharmacies", "ఆసుపత్రులు, మందుల షాపులు", "ಆಸ್ಪತ್ರೆ, ಔಷಧ ಅಂಗಡಿ"],
  "transport": ["Bus stops and Metro", "బస్ స్టాప్‌లు, మెట్రో", "ಬಸ್ ನಿಲ್ದಾಣ, ಮೆಟ್ರೋ"],
  "food-stays": ["Restaurants and bakeries", "హోటళ్లు, బేకరీలు", "ಹೋಟೆಲ್, ಬೇಕರಿ"],
};

interface Around {
  radius_km: number;
  groups: { key: string; items: { slug: string; name_en: string; name_te: string | null; distance_km: number }[] }[];
  rentals: { id: number; reference: string; deal: string; title: string; bedrooms: number | null; price_rupees: number; updated: string | null }[];
  residents_space: boolean;
}

export function ApartmentOverview({ place, preview }: { place: PlaceDetail; preview: boolean }) {
  const { lang, pick, locale } = useLang();
  const say = ([en, te, kn]: L) => (lang === "kn" ? kn : pick(en, te));
  const q = useQuery({ queryKey: ["place-around", place.slug], enabled: !preview,
    queryFn: () => request<Around>(`/places/${encodeURIComponent(place.slug)}/around`) });
  const a = q.data;
  const amenities = (place.amenities ?? []).filter((k) => AMENITY_LABELS[k]);
  const km = (n: number) => `${n.toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
  return (
    <section className="apt-overview" style={{ marginTop: 32 }} aria-labelledby="apt-h">
      <h2 id="apt-h">{say(["About this apartment", "ఈ అపార్ట్‌మెంట్ గురించి", "ಈ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಬಗ್ಗೆ"])}</h2>
      <h3 className="small" style={{ marginBottom: 6 }}>{say(["Amenities", "సౌకర్యాలు", "ಸೌಲಭ್ಯಗಳು"])}</h3>
      {amenities.length > 0
        ? <ul className="apt-chips" aria-label={say(["Amenities", "సౌకర్యాలు", "ಸೌಲಭ್ಯಗಳು"])}>{amenities.map((k) => <li key={k} className="tag">{say(AMENITY_LABELS[k])}</li>)}</ul>
        : <p className="small muted">{say(["Not checked yet. Residents or the association can tell us through \"Something changed\".", "ఇంకా తనిఖీ చేయలేదు. నివాసులు లేదా సంఘం \"ఏదో మారింది\" ద్వారా చెప్పవచ్చు.", "ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ. ನಿವಾಸಿಗಳು ಅಥವಾ ಸಂಘ \"ಏನೋ ಬದಲಾಗಿದೆ\" ಮೂಲಕ ತಿಳಿಸಬಹುದು."])}</p>}

      {a && <>
        <h3 className="small" style={{ marginBottom: 6 }}>{say(["Nearby", "దగ్గరలో", "ಹತ್ತಿರದಲ್ಲಿ"])} <span className="muted">({say(["checked places within", "తనిఖీ చేసిన స్థలాలు,", "ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳು,"])} {km(a.radius_km)}, {say(["straight-line distance", "సరళ రేఖ దూరం", "ನೇರ ರೇಖೆಯ ದೂರ"])})</span></h3>
        {a.groups.length === 0
          ? <p className="small muted">{place.latitude == null ? say(["This listing has no map pin yet.", "ఈ లిస్టింగ్‌కు ఇంకా మ్యాప్ పిన్ లేదు.", "ಈ ಪಟ್ಟಿಗೆ ಇನ್ನೂ ಮ್ಯಾಪ್ ಪಿನ್ ಇಲ್ಲ."]) : say(["No checked places nearby yet.", "దగ్గరలో ఇంకా తనిఖీ చేసిన స్థలాలు లేవు.", "ಹತ್ತಿರದಲ್ಲಿ ಇನ್ನೂ ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳಗಳಿಲ್ಲ."])}</p>
          : <div className="apt-near">{a.groups.map((g) => (
            <div key={g.key}>
              <strong className="small">{say(GROUP_LABELS[g.key] ?? [g.key, g.key, g.key])}</strong>
              <ul className="plain-list small">{g.items.map((i) => (
                <li key={i.slug}><Link to={`/places/${i.slug}`}>{pick(i.name_en, i.name_te)}</Link> <span className="muted">· {km(i.distance_km)}</span></li>))}</ul>
            </div>))}</div>}

        {a.rentals.length > 0 && <>
          <h3 className="small" style={{ marginBottom: 6 }}>{say(["Homes for rent or sale here", "ఇక్కడ అద్దెకు / అమ్మకానికి ఇళ్లు", "ಇಲ್ಲಿ ಬಾಡಿಗೆ / ಮಾರಾಟಕ್ಕೆ ಮನೆಗಳು"])}</h3>
          <ul className="plain-list small">{a.rentals.map((r) => (
            <li key={r.id}><Link to={r.deal === "rent" ? "/rentals" : "/property"}>{r.title}</Link>
              <span className="muted"> · ₹{r.price_rupees.toLocaleString("en-IN")}{r.deal === "rent" ? say(["/month", "/నెల", "/ತಿಂಗಳು"]) : ""}{r.updated && <> · {say(["updated", "నవీకరణ", "ನವೀಕರಣ"])} {r.updated}</>}</span></li>))}</ul>
        </>}

        <p className="small" style={{ marginBottom: 0 }}>
          {a.residents_space
            ? <>{say(["The residents' association runs a members-only space on Mana Ooru.", "నివాసుల సంఘం మన ఊరులో సభ్యులకు మాత్రమే స్థలం నడుపుతోంది.", "ನಿವಾಸಿಗಳ ಸಂಘ ಮನ ಊರಿನಲ್ಲಿ ಸದಸ್ಯರಿಗೆ ಮಾತ್ರ ಜಾಗ ನಡೆಸುತ್ತಿದೆ."])} <Link to="/society/space">{say(["Ask to join", "చేరమని అడగండి", "ಸೇರಲು ಕೇಳಿ"])}</Link></>
            : <>{say(["Part of the residents' association?", "నివాసుల సంఘంలో ఉన్నారా?", "ನಿವಾಸಿಗಳ ಸಂಘದಲ್ಲಿದ್ದೀರಾ?"])} <Link to="/society">{say(["Open a private notice board for your residents", "మీ నివాసుల కోసం ప్రైవేట్ నోటీస్ బోర్డ్ తెరవండి", "ನಿಮ್ಮ ನಿವಾಸಿಗಳಿಗಾಗಿ ಖಾಸಗಿ ನೋಟಿಸ್ ಬೋರ್ಡ್ ತೆರೆಯಿರಿ"])}</Link></>}
        </p>
      </>}
    </section>
  );
}
