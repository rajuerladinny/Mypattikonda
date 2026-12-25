import { forApp } from "../inApp";
// Local intent retrieval. The vocabulary is reviewed with the routes, and no queries leave the phone.
export const sources = {
  bus: "https://play.google.com/store/apps/details?id=com.bmtc.bmtcavls.two",
  metro: "https://english.bmrc.co.in/",
  road: "https://btp.gov.in/",
  water: "https://owcv2.bwssb.gov.in/consumer",
  power: "https://bescom.karnataka.gov.in/",
};
export const services = [
  ["plumber", "Plumber", "ಪ್ಲಂಬರ್", "plumbing tap leak pipe ನಳ್ಳಿ ప్లంబర్ प्लंबर"],
  ["electrician", "Electrician", "ಎಲೆಕ್ಟ್ರಿಷಿಯನ್", "wiring socket fan ಎಲೆಕ್ಟ್ರಿಷಿಯನ್ ఎలక్ట్రీషియన్ बिजलीवाला"],
  ["house-cleaning", "House cleaning", "ಮನೆ ಸ್ವಚ್ಛತೆ", "cleaner cleaning ಸ್ವಚ್ಛತೆ सफाई"],
  ["ac-repair", "AC repair", "ಎಸಿ ದುರಸ್ತಿ", "ac cooling ಎಸಿ ఏసీ एसी"],
  ["carpenter", "Carpenter", "ಬಡಗಿ", "woodwork carpentry ಬಡಗಿ వడ్రంగి बढ़ई"],
  ["painter", "Painter", "ಪೇಂಟರ್", "painting paint ಬಣ್ಣ పెయింటర్ पेंटर"],
];
export const shops = [
  ["kirana", "Groceries", "ದಿನಸಿ", "kirana grocery supermarket ದಿನಸಿ ಕಿರಾಣಿ కిరాణా किराना"],
  ["restaurants", "Restaurants", "ಉಪಾಹಾರ ಗೃಹಗಳು", "restaurant tiffin breakfast ಊಟ ತಿಂಡಿ టిఫిన్ नाश्ता"],
  ["mobile-shops", "Mobile shops", "ಮೊಬೈಲ್ ಅಂಗಡಿಗಳು", "mobile phone ಮೊಬೈಲ್ మొబైల్ मोबाइल"],
  ["hotels-lodges", "Hotels & lodges", "ವಸತಿಗೃಹಗಳು", "hotel lodge stay ಲಾಡ್ಜ್ హోటల్ होटल"],
  ["function-halls", "Function halls", "ಕಲ್ಯಾಣ ಮಂಟಪಗಳು", "function wedding marriage ಮದುವೆ కళ్యాణ शादी"],
];

const keywords = (rows: string[][]) => rows.map(row => row.slice(1).join(" ")).join(" ");

export const topics = forApp([
  ["/buses", "BMTC buses", "ಬಿಎಂಟಿಸಿ ಬಸ್", "bus airport vajra vayu commute timetable ಬಸ್ಸು ವಿಮಾನ ನಿಲ್ದಾಣ బస్సు విమానాశ్రయం बस हवाई अड्डा"],
  ["/metro", "Metro fares", "ಮೆಟ್ರೋ ದರಗಳು", "namma metro fares ticket price ದರ ನಮ್ಮ టికెట్ किराया train station route interchange directions change lines transfer ಮಾರ್ಗ ಬದಲಾವಣೆ ನಿಲ್ದಾಣ ರೈಲು మెట్రో రైలు मेट्रो स्टेशन"],
  ["/notices?kind=road", "Traffic", "ಸಂಚಾರ", "road closed diversion jam traffic ರಸ್ತೆ ಟ್ರಾಫಿಕ್ రోడ్డు ట్రాఫిక్ ट्रैफिक सड़क"],
  ["/notices?kind=power", "Power cuts", "ವಿದ್ಯುತ್ ಕಡಿತ", "bescom electricity outage current ಕರೆಂಟ್ ಬೆಸ್ಕಾಂ కరెంటు విద్యుత్ बिजली"],
  ["/notices?kind=water", "Water supply", "ನೀರು ಸರಬರಾಜು", "bwssb tanker ನೀರಿನ ನೀರು నీరు నీటి पानी"],
  ["/home-services", "Home services", "ಮನೆ ಸೇವೆಗಳು", keywords(services) + " ದುರಸ್ತಿ मरम्मत"],
  ["/rentals?kind=pg", "PG accommodation", "ಪಿಜಿ ವಸತಿ", "hostel pg paying guest ಪಿಜಿ హాస్టల్ పీజీ पीजी हॉस्टल"],
  ["/rentals?kind=room", "Rooms", "ಕೊಠಡಿಗಳು", "room roommate flatmate sharing room ಬಾಡಿಗೆ ರೂಮ್ గది అద్దె कमरा किराया"],
  ["/jobs", "Local jobs", "ಉದ್ಯೋಗಗಳು", "job hiring vacancy internship walkin ಕೆಲಸ ಉದ್ಯೋಗ ఉద్యోగం ఉద్యోగాలు नौकरी काम"],
  ["/shops", "Shops", "ಅಂಗಡಿಗಳು", keywords(shops) + " shop store delivery ಅಂಗಡಿ దుకాణం दुकान"],
  ["/doctors", "Doctors", "ವೈದ್ಯರು", "doctor hospital clinic ಆಸ್ಪತ್ರೆ ವೈದ್ಯ డాక్టర్ ఆసుపత్రి डॉक्टर अस्पताल"],
  ["/events", "Events", "ಕಾರ್ಯಕ್ರಮಗಳು", "weekend festival concert ಕಾರ್ಯಕ್ರಮ ಹಬ್ಬ పండుగ कार्यक्रम"],
  ["/society", "Apartment notices", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸೂಚನೆಗಳು", "society association ಸಂಘ సంఘం सोसाइटी"],
  ["/board", "Buy and sell", "ಖರೀದಿ ಮತ್ತು ಮಾರಾಟ", "used furniture resale secondhand lost found ಪೀಠೋಪಕರಣ అమ్మకం बिक्री"],
  ["/education", "Education", "ಶಿಕ್ಷಣ", "school college tuition ಶಾಲೆ ಕಾಲೇಜು పాఠశాల स्कूल"],
  ["/list-your-shop", "List a business", "ಅಂಗಡಿ ಸೇರಿಸಿ", "register listing owner add ಸೇರಿಸು నమోదు जोड़ें"],
  ["/advertise", "Advertising plans", "ಜಾಹೀರಾತು ಯೋಜನೆಗಳು", "advertise promote sponsor promotion featured ಜಾಹೀರಾತು ప్రకటన विज्ञापन"],
  ["/offers", "Shop offers", "ಅಂಗಡಿಗಳ ಕೊಡುಗೆಗಳು", "discount sale deals ರಿಯಾಯಿತಿ ఆఫర్లు छूट"],
  ["/property", "Property", "ಆಸ್ತಿ", "plot house rent flat house ಮನೆ స్థలం मकान"],
  ["/alerts", "Get alerts", "ಸೂಚನೆ ಪಡೆಯಿರಿ", "notifications subscribe updates ಎಚ್ಚರಿಕೆ అలర్ట్ सूचना"],
] as const);

const tokenize = (s: string) => s.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const documents = topics.map(([, en, kn, seeds]) => new Set(tokenize([en, kn, seeds].join(" "))));
const weights = new Map<string, number>();
for (const doc of documents) for (const word of doc) weights.set(word, (weights.get(word) ?? 0) + 1);

export function suggestions(question: string) {
  const tokens = [...new Set(tokenize(question))];
  return topics.map((topic, i) => ({
    topic, score: tokens.reduce((n, word) => n + (documents[i].has(word)
      ? Math.log(1 + topics.length / (weights.get(word) ?? 1)) : 0), 0),
  })).filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(r => r.topic);
}
