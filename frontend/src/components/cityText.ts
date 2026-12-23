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
  church: "చర్చి", clinic: "క్లినిక్", mosque: "మసీదు", dargah: "దర్గా", stand: "బస్టాండ్", bus: "బస్ స్టాప్", grocery: "కిరాణా", bakery: "బేకరీ", park: "పార్కు",
  furniture: "ఫర్నిచర్", mobile: "మొబైల్ షాపు", mall: "మాల్", petrol: "పెట్రోల్ బంక్", cng: "CNG బంక్", post: "పోస్టాఫీసు", police: "పోలీస్ స్టేషన్", cinema: "సినిమా థియేటర్", physio: "ఫిజియోథెరపీ", gift: "గిఫ్ట్ షాపు",
  stationery: "స్టేషనరీ", laundry: "లాండ్రీ", electrical: "ఎలక్ట్రికల్", grooming: "పెంపుడు జంతువుల సంరక్షణ",
  juice: "జ్యూస్", rail: "రైలు / మెట్రో స్టేషన్", tailor: "దర్జీ", produce: "పండ్లు, కూరగాయలు", lighting: "లైట్లు",
  general: "జనరల్ స్టోర్", apartment: "అపార్ట్‌మెంట్", electrician: "ఎలక్ట్రీషియన్", keys: "తాళాలు", plumber: "ప్లంబర్",
  supermarket: "సూపర్ మార్కెట్", dairy: "పాలు", bike: "బైక్ రిపేర్", snacks: "తినుబండారాలు", tea: "టీ",
};

/** The kinds of shops on a town's Shops page: category, English, Telugu (backend area_places.TOWN_SECTIONS). */
export const SHOP_CATS: [string, string, string][] = [
  ["kirana", "Groceries", "కిరాణా"], ["restaurants", "Restaurants", "హోటళ్లు"], ["hotels-lodges", "Hotels to stay", "లాడ్జీలు (బస)"],
  ["bakeries", "Bakeries", "బేకరీలు"], ["cafes-juice", "Tea, coffee, juice", "టీ, కాఫీ, జ్యూస్"],
  ["fruit-veg-flowers", "Fruit, vegetables, flowers", "పండ్లు, కూరగాయలు, పూలు"], ["home-hardware", "Hardware, furniture", "హార్డ్‌వేర్, ఫర్నిచర్"],
  ["stationery-gifts", "Stationery, gifts", "స్టేషనరీ, గిఫ్ట్‌లు"],
];

/** The same for the town's Services page. */
export const SERVICE_CATS: [string, string, string][] = [
  ["banks-atms", "Banks and ATMs", "బ్యాంకులు, ఏటీఎంలు"], ["petrol-bunks", "Petrol bunks", "పెట్రోల్ బంకులు"],
  ["post-offices", "Post offices", "పోస్టాఫీసులు"], ["police", "Police stations", "పోలీస్ స్టేషన్లు"], ["salons", "Salons", "సెలూన్లు"], ["auto-repair", "Mechanics", "మెకానిక్‌లు"],
  ["repairs-services", "Repairs, tailors, laundry", "రిపేర్లు, దర్జీ, లాండ్రీ"], ["gyms-yoga", "Gyms and yoga", "జిమ్, యోగా"],
  ["pet-care", "Pets", "పెంపుడు జంతువులు"],
];

/** Well-known areas offered before anything is typed, per city (only those with a page or in the list show). */
export const POPULAR_BY_CITY: Record<string, string[]> = {
  bengaluru: ["Whitefield", "KR Puram", "Hoodi", "Marathahalli", "Indiranagar", "Koramangala",
    "HSR Layout", "Electronic City", "Hebbal", "Yelahanka", "Jayanagar", "Malleshwaram"],
  hyderabad: ["Madhapur", "Gachibowli", "Kukatpally", "Ameerpet", "Banjara Hills", "Jubilee Hills",
    "Secunderabad", "Kondapur", "Miyapur", "Dilsukh Nagar", "Uppal", "Begumpet"],
  vijayawada: ["Patamata", "Labbipet", "Gunadala", "Auto Nagar", "Bhavanipuram", "Ajit Singh Nagar",
    "Kanuru", "Gollapudi", "Machavaram", "Poranki", "Krishna Lanka", "Ramavarappadu"],
  visakhapatnam: ["MVP Colony", "Dwaraka Nagar", "Gajuwaka", "Madhuravada", "Maddilapalem", "Rushikonda",
    "Pendurthi", "Siripuram", "Marripalem", "Gopalapatnam", "Arilova", "Simhachalam"],
  kurnool: ["Rajvihar", "B Camp", "C Camp", "Old Bus Stand Area", "Prakash Nagar", "Budhwar Pet", "Kotha Peta", "Kallur"],
  anantapur: ["Sai Nagar", "Kamalanagar", "Ashok Nagar", "Aravinda Nagar", "Ram Nagar", "Adimurthy Nagar", "Srinagar Colony", "Old Town"],
  adoni: ["Havanapet", "HBG Nagar", "SKD Colony", "Old Town", "Ambedkar Nagar"],
  guntakal: ["P&T Colony", "Hanumesh Nagar", "Tilak Nagar", "Patha Guntakal", "Kasapuram"],
  gooty: ["Railway Colony", "Sai Nagar", "Kothapeta", "Jangala Colony"],
};

/** One area per city for the search box's hint: [English, Telugu]. */
const EXAMPLE_AREA: Record<string, [string, string]> = {
  hyderabad: ["Madhapur", "మాదాపూర్"], vijayawada: ["Patamata", "పటమట"], visakhapatnam: ["Gajuwaka", "గాజువాక"],
  kurnool: ["Kallur", "కల్లూరు"], anantapur: ["Sai Nagar", "సాయి నగర్"], adoni: ["Old Town", "ఓల్డ్ టౌన్"],
  guntakal: ["Kasapuram", "కసాపురం"], gooty: ["Railway Colony", "రైల్వే కాలనీ"], pattikonda: ["Hosur", "హోసూరు"],
};
export const exampleArea = (slug: string): [string, string] => EXAMPLE_AREA[slug] ?? EXAMPLE_AREA.hyderabad;

/** "In <city>" in Telugu: హైదరాబాద్‌లోని (a joiner after a final ్ ), విజయవాడలోని. */
export const teIn = (name: string) => name + (name.endsWith("\u0c4d") ? "\u200c" : "") + "లోని";

/** Whether a map place can have an owner who takes it over: not a bank, a temple or a government school or hospital
    (the server checks the same, app/map_claims.py). */
export function hasOwner(category: string, name: string): boolean {
  return !NOT_CLAIMED.has(category) && !PUBLIC_NAME.test(name);
}
const NOT_CLAIMED = new Set(["banks-atms", "places-of-worship", "parks", "transport-stops", "apartments", "police", "post-offices"]);
const PUBLIC_NAME = /\b(gov(t|ernment)?|z\.?p\.?h\.?s?|zpp|mpp|mpps|mpups|mandal parishad|zilla parishad|municipal|kgbv|kendriya vidyalaya|navodaya|phc|chc|uphc|primary health|area hospital|anganwadi)\b/i;
