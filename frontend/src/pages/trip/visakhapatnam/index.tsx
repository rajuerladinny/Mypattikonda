import { TripPlanner } from "../TripPlanner";
import type { Trip } from "../types";
import { days } from "./stops";
import { photos } from "./photoList";
import submarine from "./day-1.webp";
import hilltop from "./day-2.webp";
import coast from "./day-3.webp";
import caves from "./day-4.webp";

// Lighthouse, submarine and hills at sunrise over the bay.
const art = <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
  <defs>
    <linearGradient id="viz-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient>
    <linearGradient id="viz-sea" x2="0" y2="1"><stop stopColor="#1f7f8c"/><stop offset="1" stopColor="#07313c"/></linearGradient>
  </defs>
  <circle cx="190" cy="104" r="88" fill="url(#viz-sun)"/>
  <path d="M112 62q8-4 17 1 10-6 18-3m62-24q8-3 13 1 7-5 13-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
  <path fill="#bd6145" d="M60 150q34-44 62-26 26-40 58-6 24-22 48 4 34-30 92 28Z"/>
  <path fill="#753d39" d="M150 150q40-34 74-12 40-40 96 12Z"/>
  <path d="M250 150l7-70h16l7 70Z" fill="#fff3dc"/>
  <path d="M254.500 105h21l1.600 16h-24.200ZM251.500 135h27l1.500 15h-30Z" fill="#c4483a"/>
  <path d="M255 80h20v-4h-20Zm3-4v-14h14v14Zm-2-14h18l-9-11Z" fill="#143f40"/>
  <path d="M261 64h8v10h-8Z" fill="#ffd497"/>
  <path d="M258 69L150 50v30ZM272 69l48-9v20Z" fill="#ffe8a4" opacity=".4"/>
  <path d="M0 210q36-52 92-62h228v62Z" fill="url(#viz-sea)"/>
  <path fill="#0b2529" d="M96 171q4-15 26-15h26v-15h5v-9h3v9h10v15h34q26 0 38 13-12 10-38 10h-78q-20 0-26-8Z"/>
  <path d="M116 165h90" stroke="#efaf71" strokeWidth="2" strokeDasharray="3 7"/>
  <path d="M60 184q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0M48 199q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0" fill="none" stroke="#9fdcd6" strokeWidth="2" strokeLinecap="round" opacity=".65"/>
</svg>;

const trip: Trip = {
  slug:"visakhapatnam", store:"viz", region:", Visakhapatnam, Andhra Pradesh", centre:[17.72385,83.30697], farDay:3, art, days, photos, // centre: Dwaraka Bus Station
  name:["Visakhapatnam","విశాఖపట్నం","ವಿಶಾಖಪಟ್ಟಣ"],
  title:["Four days in Visakhapatnam and Araku","విశాఖపట్నం, అరకులో నాలుగు రోజులు","ವಿಶಾಖಪಟ್ಟಣ ಮತ್ತು ಅರಕುನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
  covers:[
    {...photos["INS Kursura Submarine"],src:submarine,stop:"INS Kursura Submarine"},
    {...photos.Kailasagiri,src:hilltop,stop:"Kailasagiri"},
    {...photos["Rushikonda Beach"],src:coast,stop:"Rushikonda Beach"},
    {...photos["Borra Caves"],src:caves,stop:"Borra Caves"},
  ],
  sources:["Opening hours and ticket prices are from the Government of India tourism site and the Visakhapatnam district website, read on 26 December 2026. They can change: check before you go.",
    "తెరిచే వేళలు, టికెట్ ధరలు భారత ప్రభుత్వ పర్యాటక సైట్, విశాఖపట్నం జిల్లా వెబ్‌సైట్ నుంచి, 26 డిసెంబర్ 2026న చూశాం. మారవచ్చు: వెళ్లే ముందు నిర్ధారించుకోండి.",
    "ತೆರೆದಿರುವ ಸಮಯ ಮತ್ತು ಟಿಕೆಟ್ ದರ ಭಾರತ ಸರ್ಕಾರದ ಪ್ರವಾಸೋದ್ಯಮ ಸೈಟ್ ಮತ್ತು ವಿಶಾಖಪಟ್ಟಣ ಜಿಲ್ಲಾ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ, 26 ಡಿಸೆಂಬರ್ 2026ರಂದು ನೋಡಿದ್ದು. ಬದಲಾಗಬಹುದು: ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."],
  ticketNote:["Tickets: the submarine, the aircraft museum and Kambalakonda, if they are in your plan. The zoo, Borra Caves, the ropeway and other places may charge too: we found no official price for them.",
    "టికెట్లు: మీ ప్లాన్‌లో ఉంటే జలాంతర్గామి, విమాన మ్యూజియం, కంబలకొండ. జూ, బొర్రా గుహలు, రోప్‌వే, ఇతర చోట్ల కూడా రుసుము ఉండవచ్చు: వాటి అధికారిక ధర దొరకలేదు.",
    "ಟಿಕೆಟ್: ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿದ್ದರೆ ಜಲಾಂತರ್ಗಾಮಿ, ವಿಮಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ ಮತ್ತು ಕಂಬಲಕೊಂಡ. ಮೃಗಾಲಯ, ಬೊರ್ರಾ ಗುಹೆ, ರೋಪ್‌ವೇ ಮತ್ತು ಬೇರೆ ಕಡೆಯೂ ಶುಲ್ಕ ಇರಬಹುದು: ಅವುಗಳ ಅಧಿಕೃತ ದರ ಸಿಗಲಿಲ್ಲ."],
};

export default function Visakhapatnam() {
  return <TripPlanner trip={trip}/>;
}
