import { TripPlanner } from "../TripPlanner";
import type { Trip } from "../types";
import { days } from "./stops";
import { photos } from "./photoList";
import statue from "./day-1.webp";
import buddha from "./day-2.webp";
import fort from "./day-3.webp";

// Prakasam Barrage across the Krishna, with the Durga temple on Indrakeeladri behind it.
const art = <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
  <defs>
    <linearGradient id="vja-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient>
    <linearGradient id="vja-river" x2="0" y2="1"><stop stopColor="#1f7f8c"/><stop offset="1" stopColor="#07313c"/></linearGradient>
  </defs>
  <circle cx="190" cy="104" r="88" fill="url(#vja-sun)"/>
  <path d="M112 62q8-4 17 1 10-6 18-3m-50 24q8-3 13 1 7-5 13-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
  <path fill="#bd6145" d="M50 156q40-50 78-32 30-22 60 4 40-20 132 28Z"/>
  <path fill="#753d39" d="M168 156q20-44 52-50 14-4 28 0 40 6 72 50Z"/>
  <path fill="#fff3dc" d="M208 108v-20h52v20Zm8-20 5-12h26l5 12Zm8-12 4-11h12l4 11Z"/>
  <path fill="#efaf71" d="M230 65q4-10 8 0ZM234 58v-8M212 88v-7h6v7Zm38 0v-7h6v7Z" stroke="#efaf71" strokeWidth="2"/>
  <path fill="#143f40" d="M229 108v-13q5-7 10 0v13Z"/>
  <path d="M0 210q30-48 84-58h236v58Z" fill="url(#vja-river)"/>
  <path fill="#fff3dc" d="M78 140h242v9H72Z"/>
  <path d="M84 134h236" stroke="#fff3dc" strokeWidth="3" strokeDasharray="2 10"/>
  <path fill="#0b2529" d="M88 149h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Zm26 0h7v25h-7Z"/>
  <path fill="#ffd497" opacity=".75" d="M96 150h17v13H96Zm26 0h17v13h-17Zm26 0h17v13h-17Zm26 0h17v13h-17Zm26 0h17v13h-17Zm26 0h17v13h-17Zm26 0h17v13h-17Zm26 0h17v13h-17Z"/>
  <path d="M60 186q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0M44 200q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0" fill="none" stroke="#9fdcd6" strokeWidth="2" strokeLinecap="round" opacity=".65"/>
</svg>;

const trip: Trip = {
  slug:"vijayawada", store:"vja", region:", Andhra Pradesh", centre:[16.50883,80.6162], farDay:1, art, days, photos, // centre: Pandit Nehru Bus Station
  name:["Vijayawada","విజయవాడ","ವಿಜಯವಾಡ"],
  title:["Three days in Vijayawada and Amaravati","విజయవాడ, అమరావతిలో మూడు రోజులు","ವಿಜಯವಾಡ ಮತ್ತು ಅಮರಾವತಿಯಲ್ಲಿ ಮೂರು ದಿನಗಳು"],
  covers:[
    {...photos["Ambedkar Statue"],src:statue,stop:"Ambedkar Statue"},
    {...photos["Dhyana Buddha"],src:buddha,stop:"Dhyana Buddha"},
    {...photos["Kondapalli Fort"],src:fort,stop:"Kondapalli Fort"},
  ],
  sources:["Opening hours are from the Kanaka Durga temple's own website and the Government of India tourism site, read on 26 December 2026. We found no official ticket prices: the museums, caves, fort and boats may charge. Check before you go.",
    "తెరిచే వేళలు కనకదుర్గ ఆలయ సొంత వెబ్‌సైట్, భారత ప్రభుత్వ పర్యాటక సైట్ నుంచి, 26 డిసెంబర్ 2026న చూశాం. అధికారిక టికెట్ ధరలు దొరకలేదు: మ్యూజియాలు, గుహలు, కోట, పడవలకు రుసుము ఉండవచ్చు. వెళ్లే ముందు నిర్ధారించుకోండి.",
    "ತೆರೆದಿರುವ ಸಮಯ ಕನಕದುರ್ಗಾ ದೇವಸ್ಥಾನದ ಸ್ವಂತ ವೆಬ್‌ಸೈಟ್ ಮತ್ತು ಭಾರತ ಸರ್ಕಾರದ ಪ್ರವಾಸೋದ್ಯಮ ಸೈಟ್‌ನಿಂದ, 26 ಡಿಸೆಂಬರ್ 2026ರಂದು ನೋಡಿದ್ದು. ಅಧಿಕೃತ ಟಿಕೆಟ್ ದರ ಸಿಗಲಿಲ್ಲ: ವಸ್ತುಸಂಗ್ರಹಾಲಯ, ಗುಹೆ, ಕೋಟೆ, ದೋಣಿಗೆ ಶುಲ್ಕ ಇರಬಹುದು. ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."],
  ticketNote:["No official ticket prices found.","అధికారిక టికెట్ ధరలు దొరకలేదు.","ಅಧಿಕೃತ ಟಿಕೆಟ್ ದರ ಸಿಗಲಿಲ್ಲ."],
};

export default function Vijayawada() {
  return <TripPlanner trip={trip}/>;
}
