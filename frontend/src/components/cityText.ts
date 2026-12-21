/* Words for the whole-city lists in each city's own language: Kannada (Bengaluru) and Telugu (Hyderabad).
   Place-type names in Telugu for the cards (the Kannada ones live with the Kodigehalli labels). To be checked by
   native speakers. */

/** English, Kannada, Telugu: the right one for the page's language. */
export type Tr = (en: string, kn: string, te?: string) => string;
export const makeTr = (lang: string): Tr => (en, kn, te) => (lang === "kn" ? kn : lang === "te" ? te ?? en : en);

export const TE_TYPES: Record<string, string> = {
  restaurant: "హోటల్", bank: "బ్యాంక్", hospital: "ఆసుపత్రి", hotel: "హోటల్ / లాడ్జ్", temple: "గుడి", salon: "సెలూన్",
  pharmacy: "మందుల షాపు", lab: "ల్యాబ్", hardware: "హార్డ్‌వేర్", college: "కాలేజీ", cafe: "కాఫీ / టీ", atm: "ఏటీఎం",
  gym: "జిమ్", dental: "దంత వైద్యం", mechanic: "మెకానిక్", school: "బడి", preschool: "ప్రీస్కూల్", tuition: "ట్యూషన్",
  church: "చర్చి", clinic: "క్లినిక్", mosque: "మసీదు", grocery: "కిరాణా", bakery: "బేకరీ", park: "పార్కు",
  furniture: "ఫర్నిచర్", mobile: "మొబైల్ షాపు", mall: "మాల్", physio: "ఫిజియోథెరపీ", gift: "గిఫ్ట్ షాపు",
  stationery: "స్టేషనరీ", laundry: "లాండ్రీ", electrical: "ఎలక్ట్రికల్", grooming: "పెంపుడు జంతువుల సంరక్షణ",
  juice: "జ్యూస్", rail: "రైలు / మెట్రో స్టేషన్", tailor: "దర్జీ", produce: "పండ్లు, కూరగాయలు", lighting: "లైట్లు",
  general: "జనరల్ స్టోర్", apartment: "అపార్ట్‌మెంట్", electrician: "ఎలక్ట్రీషియన్", keys: "తాళాలు", plumber: "ప్లంబర్",
  supermarket: "సూపర్ మార్కెట్", dairy: "పాలు", bike: "బైక్ రిపేర్", snacks: "తినుబండారాలు", tea: "టీ",
};

/** Well-known areas offered before anything is typed, per city (only those with a page or in the list show). */
export const POPULAR_BY_CITY: Record<string, string[]> = {
  bengaluru: ["Whitefield", "KR Puram", "Hoodi", "Marathahalli", "Indiranagar", "Koramangala",
    "HSR Layout", "Electronic City", "Hebbal", "Yelahanka", "Jayanagar", "Malleshwaram"],
  hyderabad: ["Madhapur", "Gachibowli", "Kukatpally", "Ameerpet", "Banjara Hills", "Jubilee Hills",
    "Secunderabad", "Kondapur", "Miyapur", "Dilsukh Nagar", "Uppal", "Begumpet"],
};
