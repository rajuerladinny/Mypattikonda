import { TripPlanner } from "../TripPlanner";
import type { Trip } from "../types";
import { days } from "./stops";
import { photos } from "./photoList";
import fort from "./day-1.webp";
import cinema from "./day-2.webp";
import temple from "./day-3.webp";
import markets from "./day-4.webp";

const art = <svg className="hyd-art" viewBox="0 0 320 210" aria-hidden="true">
  <defs>
    <linearGradient id="hyd-sun" x2="0" y2="1"><stop stopColor="#ffe8a4"/><stop offset="1" stopColor="#ff9d64"/></linearGradient>
    <g id="hyd-tower" fill="currentColor">
      <path d="M-10 0h20L7-65h3v-5H7v-14h3v-5H7v-14h3v-5H6q8-8-6-20-14 12-6 20h-4v5h3v14h-3v5h3v14h-3v5h3Z"/>
      <path d="M0-125v-10" stroke="currentColor" strokeWidth="2"/>
      <path d="M-4-94h8m-8 18h8m-8 21h8" stroke="#ffc587" strokeWidth="4" strokeDasharray="2 2"/>
    </g>
  </defs>
  <circle cx="195" cy="107" r="93" fill="url(#hyd-sun)"/>
  <path d="M48 116q8-4 17 1 10-6 18-3m-9-23q8-3 13 1 7-5 13-3m164-63q6-2 11 2 6-5 12-3" fill="none" stroke="#ffe5b8" strokeWidth="2" strokeLinecap="round"/>
  <path fill="#bd6145" d="M74 200v-34h23v-12h19v-20q-6-14 17-25 23 11 17 25v20h80v-16h26v-8q-4-14 12-21 17 7 12 21v15h40v65H74Z"/>
  <g color="#753d39"><use href="#hyd-tower" transform="translate(169 179) scale(.88)"/><use href="#hyd-tower" transform="translate(227 179) scale(.88)"/></g>
  <g color="#143f40">
    <path fill="currentColor" fillRule="evenodd" d="M144 194V98h109v96Zm31 0v-31q0-19 23-34 23 15 23 34v31Z"/>
    <path d="M146 100h104m-103 22h103" stroke="#efaf71" strokeWidth="3"/>
    {Array.from({length:9},(_,n)=><path key={n} fill="#ffd497" d={`M${153+n*10.5} 116v-7q3-7 6 0v7Z`}/>)}
    <circle cx="198" cy="96" r="9" fill="#143f40"/><circle cx="198" cy="96" r="5" fill="#ffda9e"/>
    <use href="#hyd-tower" transform="translate(146 188) scale(1.12)"/><use href="#hyd-tower" transform="translate(251 188) scale(1.12)"/>
  </g>
  <path fill="#082f33" d="M0 210q28-18 65-19v-16h14v-14q-3-9 9-16 12 7 9 16v14h24v12h150v-24h15v-14h11v25h23v36Z"/>
  <path stroke="#eeb476" strokeWidth="3" strokeDasharray="4 8" d="M89 181h38m149 0h36"/>
</svg>;

const trip: Trip = {
  slug:"hyderabad", store:"hyd", region:", Hyderabad, Telangana", centre:[17.39,78.475], farDay:2, art, days, photos, // centre: near Abids
  name:["Hyderabad","హైదరాబాద్","ಹೈದರಾಬಾದ್"],
  title:["Four days in Hyderabad","హైదరాబాద్‌లో నాలుగు రోజులు","ಹೈದರಾಬಾದ್‌ನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
  covers:[
    {src:fort,stop:"Golconda Fort",file:"Golconda_Fort_Hyderabad.jpg",by:"Adityarajdatla",licence:"CC BY-SA 3.0",url:"https://creativecommons.org/licenses/by-sa/3.0/"},
    {src:cinema,stop:"Ramoji Film City",file:"Ramoji_Film_City.jpg",by:"Shillika",licence:"CC BY-SA 3.0",url:"https://creativecommons.org/licenses/by-sa/3.0/"},
    {src:temple,stop:"Yadadri Temple",file:"Yadagirigutta_temple_main_Gopuram.jpg",by:"Adityamadhav83/Wikimedia Commons",licence:"CC BY-SA 4.0",url:"https://creativecommons.org/licenses/by-sa/4.0/"},
    {src:markets,stop:"Charminar",file:"Charminar,_Hyderabad,_Telangana,_India.jpg",by:"Craftofolio.media",licence:"CC BY-SA 4.0",url:"https://creativecommons.org/licenses/by-sa/4.0/"},
  ],
  sources:["Opening hours are from the Hyderabad district website and ticket prices from each place's own site, read on 26 December 2026. Check before you go.",
    "తెరిచే వేళలు హైదరాబాద్ జిల్లా వెబ్‌సైట్ నుంచి, టికెట్ ధరలు ఆయా ప్రదేశాల సొంత సైట్ల నుంచి, 26 డిసెంబర్ 2026న చూశాం. వెళ్లే ముందు నిర్ధారించుకోండి.",
    "ತೆರೆದಿರುವ ಸಮಯ ಹೈದರಾಬಾದ್ ಜಿಲ್ಲಾ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ, ಟಿಕೆಟ್ ದರ ಆಯಾ ಸ್ಥಳದ ಸ್ವಂತ ಸೈಟ್‌ನಿಂದ, 26 ಡಿಸೆಂಬರ್ 2026ರಂದು ನೋಡಿದ್ದು. ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."],
  ticketNote:["Tickets: Ramoji Film City (lowest price) and Chowmahalla Palace, if they are in your plan. Each place sets its own child age. Other places may charge too.",
    "టికెట్లు: మీ ప్లాన్‌లో ఉంటే రామోజీ ఫిల్మ్ సిటీ (కనీస ధర), చౌమహల్లా ప్యాలెస్. పిల్లల వయసు ఒక్కో చోట వేరు. ఇతర చోట్ల కూడా రుసుము ఉండవచ్చు.",
    "ಟಿಕೆಟ್: ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿದ್ದರೆ ರಾಮೋಜಿ ಫಿಲ್ಮ್ ಸಿಟಿ (ಕನಿಷ್ಠ ದರ) ಮತ್ತು ಚೌಮಹಲ್ಲಾ ಅರಮನೆ. ಮಕ್ಕಳ ವಯಸ್ಸು ಒಂದೊಂದು ಕಡೆ ಬೇರೆ. ಬೇರೆ ಕಡೆಯೂ ಶುಲ್ಕ ಇರಬಹುದು."],
};

export default function Hyderabad() {
  return <TripPlanner trip={trip}/>;
}
