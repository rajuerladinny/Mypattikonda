import { TripPlanner } from "../TripPlanner";
import type { Trip } from "../types";
import { days } from "./stops";
import { photos } from "./photoList";
import garden from "./day-1.webp";
import tiger from "./day-2.webp";
import temple from "./day-3.webp";
import palace from "./day-4.webp";

// The Lalbagh glass house under a warm sky, with Nandi Hills behind and trees on both sides.
const art = <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
  <defs>
    <linearGradient id="blr-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient>
    <linearGradient id="blr-lawn" x2="0" y2="1"><stop stopColor="#2f7d4a"/><stop offset="1" stopColor="#0c3324"/></linearGradient>
  </defs>
  <circle cx="190" cy="104" r="88" fill="url(#blr-sun)"/>
  <path d="M112 62q8-4 17 1 10-6 18-3m92-20q8-3 13 1 7-5 13-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
  <path fill="#bd6145" d="M40 160q30-52 66-46 30-34 62-10 30-30 70-4 40-8 82 60Z"/>
  <path fill="#fff3dc" d="M106 166v-34h20q4-24 26-27 6-31 38-31t38 31q22 3 26 27h20v34Z"/>
  <path fill="#143f40" d="M114 166v-26h16v26Zm136 0v-26h16v26ZM136 166v-34q4-18 18-20v54Zm90 0v-54q14 2 18 20v34ZM162 166v-60q4-24 28-24t28 24v60Z"/>
  <path d="M190 82v84M176 86v80M204 86v80M162 112h56M162 128h56M162 146h56M145 118v48M235 118v48M136 142h18M226 142h18" stroke="#ffd497" strokeWidth="2" opacity=".8"/>
  <path d="M190 74v-12M190 62l12 4-12 4Z" stroke="#fff3dc" strokeWidth="2" fill="#efaf71"/>
  <g fill="#0b2529"><path d="M78 168v-34h5v34ZM290 168v-40h5v40Z"/><circle cx="80" cy="122" r="22"/><circle cx="64" cy="134" r="14"/><circle cx="97" cy="134" r="14"/><circle cx="292" cy="114" r="24"/><circle cx="275" cy="128" r="15"/><circle cx="309" cy="128" r="15"/></g>
  <path d="M0 210q36-40 92-46h228v46Z" fill="url(#blr-lawn)"/>
  <path d="M182 164h16l26 46h-68Z" fill="#ffe8a4" opacity=".55"/>
  <path d="M112 184q8-8 16 0t16 0m92 0q8-8 16 0t16 0M92 200q8-8 16 0t16 0m128 0q8-8 16 0t16 0" fill="none" stroke="#efaf71" strokeWidth="3" strokeLinecap="round"/>
</svg>;

const trip: Trip = {
  slug:"bengaluru", store:"blr", region:", Karnataka", centre:[12.97751,77.57231], farDay:3, art, days, photos, // centre: Kempegowda Bus Station
  name:["Bengaluru","బెంగళూరు","ಬೆಂಗಳೂರು"],
  title:["Four days in Bengaluru and Mysuru","బెంగళూరు, మైసూరులో నాలుగు రోజులు","ಬೆಂಗಳೂರು ಮತ್ತು ಮೈಸೂರಿನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
  covers:[
    {...photos.Lalbagh,src:garden,stop:"Lalbagh"},
    {...photos["Bannerghatta Zoo"],src:tiger,stop:"Bannerghatta Zoo"},
    {...photos["Bhoga Nandeeshwara Temple"],src:temple,stop:"Bhoga Nandeeshwara Temple"},
    {...photos["Mysore Palace"],src:palace,stop:"Mysore Palace"},
  ],
  sources:["Opening hours and ticket prices are from the places' own websites, the Government of India tourism site and Karnataka Tourism, checked on 26 December 2026. They can change: check before you go.",
    "తెరిచే వేళలు, టికెట్ ధరలు ఆయా ప్రదేశాల సొంత వెబ్‌సైట్లు, భారత ప్రభుత్వ పర్యాటక సైట్, కర్ణాటక టూరిజం నుంచి, 26 డిసెంబర్ 2026న చూశాం. మారవచ్చు: వెళ్లే ముందు నిర్ధారించుకోండి.",
    "ತೆರೆದಿರುವ ಸಮಯ ಮತ್ತು ಟಿಕೆಟ್ ದರ ಆಯಾ ಸ್ಥಳಗಳ ಸ್ವಂತ ವೆಬ್‌ಸೈಟ್, ಭಾರತ ಸರ್ಕಾರದ ಪ್ರವಾಸೋದ್ಯಮ ಸೈಟ್ ಮತ್ತು ಕರ್ನಾಟಕ ಪ್ರವಾಸೋದ್ಯಮದಿಂದ, 26 ಡಿಸೆಂಬರ್ 2026ರಂದು ನೋಡಿದ್ದು. ಬದಲಾಗಬಹುದು: ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."],
  ticketNote:["Tickets: the science museum, Bannerghatta zoo, Mysore Palace and Mysuru zoo, if they are in your plan. The safari is extra. Lalbagh, Tipu's palace, Nandi Hills and other places may charge too: we found no official price for them.",
    "టికెట్లు: మీ ప్లాన్‌లో ఉంటే సైన్స్ మ్యూజియం, బన్నేరుఘట్ట జూ, మైసూరు ప్యాలెస్, మైసూరు జూ. సఫారీ అదనం. లాల్‌బాగ్, టిప్పు ప్యాలెస్, నంది కొండలు, ఇతర చోట్ల కూడా రుసుము ఉండవచ్చు: వాటి అధికారిక ధర దొరకలేదు.",
    "ಟಿಕೆಟ್: ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿದ್ದರೆ ವಿಜ್ಞಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ, ಬನ್ನೇರುಘಟ್ಟ ಮೃಗಾಲಯ, ಮೈಸೂರು ಅರಮನೆ ಮತ್ತು ಮೈಸೂರು ಮೃಗಾಲಯ. ಸಫಾರಿ ಹೆಚ್ಚುವರಿ. ಲಾಲ್‌ಬಾಗ್, ಟಿಪ್ಪು ಅರಮನೆ, ನಂದಿ ಬೆಟ್ಟ ಮತ್ತು ಬೇರೆ ಕಡೆಯೂ ಶುಲ್ಕ ಇರಬಹುದು: ಅವುಗಳ ಅಧಿಕೃತ ದರ ಸಿಗಲಿಲ್ಲ."],
};

export default function Bengaluru() {
  return <TripPlanner trip={trip}/>;
}
