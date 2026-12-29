import "./shop-icon.css";
import { placePaths } from "./localPlaces";
import type { ReactNode } from "react";

const art:Record<string,[string,string,ReactNode]>={
  ...Object.fromEntries(Object.entries(placePaths).map(([key,d],i)=>{
    const [bg,ink]=[["#e4efff","#234f9e"],["#ffe9ed","#ac324e"],["#f0e9ff","#57349f"],["#fff0d6","#a7480b"],["#dcf5ef","#086343"]][i%5];
    return [key,[bg,ink,<path transform="scale(1.333)" d={d}/>] as [string,string,ReactNode]];
  })),
  school:["#e4efff","#234f9e",<>
    <path fill="#ffcc69" d="M16 11V3l8 2-8 2"/>
    <path fill="white" d="M4 15h24v12H4z"/><path fill="#9bc4ff" d="M10 27V14l6-5 6 5v13z"/>
    <path d="M7 19v3m18-3v3m-11 5v-6h4v6M3 27h26"/><circle cx="16" cy="16" r="1.5" fill="white"/>
  </>],
  college:["#f0e9ff","#57349f",<>
    <path fill="#bba1ff" d="M7 15v8q9 6 18 0v-8"/>
    <path fill="#fff" d="M2 12l14-7 14 7-14 7z"/><path d="M16 12l12 3v7"/>
    <circle cx="28" cy="23" r="2" fill="#ffd573"/>
  </>],
  grocery:["#fff0d6","#a7480b",<>
    <path fill="#83bf73" d="M8 16Q1 10 6 7q5 0 6 8M17 15Q17 5 24 6q3 5-5 10"/>
    <path fill="#ffbd60" d="M12 16V7a3 3 0 0 1 6 0v9M12 9h3m-3 3h2"/>
    <path fill="#ffd181" d="M4 15h24l-3 12H7z"/><path d="M3 15h26M12 19l1 4m7-4-1 4"/>
  </>],
  dairy:["#e4f1ff","#245595",<>
    <path fill="white" d="M12 7h8v4l3 5v10q0 2-2 2H11q-2 0-2-2V16l3-5z"/>
    <rect x="11" y="4" width="10" height="4" rx="1" fill="#91baff"/>
    <path d="M9 17q4-2 7 0t7 0v7H9z" fill="#91c9f5"/><path d="M13 12h3"/>
  </>],
  pharmacy:["#ffe8e8","#ad3349",<>
    <rect x="4" y="8" width="24" height="19" rx="5" fill="#fff"/>
    <path d="M11 8V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/>
    <path fill="#ec6375" d="M14 12h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>
  </>],
  bakery:["#ffecd6","#904221",<>
    <path fill="#ffbb71" d="M5 21C1 16 7 8 14 6c9-3 19 6 12 13L15 26Q8 30 5 21Z"/>
    <path d="M8 10q5 0 6 5m-9 0q4 0 5 5m3-14q5 0 6 5M6 23q3 2 8-1l12-10"/>
  </>],
  produce:["#e7f5dd","#246444",<>
    <path fill="#fda076" d="M16 12C5 4 0 18 10 27q2 2 6 0 4 2 6 0c10-9 5-23-6-15Z"/>
    <path fill="#86c578" d="M16 10q1-7 9-7-1 7-9 7Z"/><path d="M16 12q0-5-4-8M9 17l1-2"/>
  </>],
  salon:["#efe8ff","#67449f",<>
    <circle cx="9" cy="22" r="4" fill="#dec6ff"/><circle cx="23" cy="22" r="4" fill="#dec6ff"/>
    <path d="M12 19 25 5M20 19 7 5"/><circle cx="16" cy="15" r="2" fill="#fff"/>
  </>],
  mechanic:["#e3effa","#264d7d",<path fill="#a5c8f0" d="M17 13a8 8 0 0 1 9-10l-5 6 3 3 5-5a8 8 0 0 1-10 10L9 28a4 4 0 0 1-5-5z"/>],
  restaurant:["#ffebde","#a44523",<>
    <path fill="#ffac66" d="M4 16h24q-1 10-12 10T4 16Z"/><path d="M11 27h10M9 13c5-5-3-5 1-9m6 9c5-5-3-5 1-9m6 9c5-5-3-5 1-9"/>
  </>],
  cafe:["#fff1cd","#92502b",<>
    <path fill="#ffce76" d="M7 10h17l-3 18H10Z"/><path d="m17 15 3-11h6M6 10h19M9 16h14"/>
    <circle cx="15" cy="21" r="3" fill="#fff"/>
  </>],
  "home-hardware":["#eef3dc","#4f5d19",<>
    <path fill="#fff" d="M7 15l9-8 9 8v11H7z"/><path d="M5 16l11-10 11 10M8 14v12h16V14M13 26v-6h6v6M22 5v4"/>
  </>],
  petrol:["#ffe9d9","#a3400d",<>
    <path fill="#fff" d="M6 27V7q0-3 3-3h7q3 0 3 3v20z"/><path fill="#ffb277" d="M9 8h7v6H9z"/>
    <path d="M4 27h17M19 16h2q2 0 2 2v4q0 2 2 2t2-2v-9l-4-4"/>
  </>],
  post:["#ffe6e3","#a52a24",<>
    <path fill="#fff" d="M4 9h24v15H4z"/><path fill="#ffb3aa" d="M4 9l12 9L28 9z"/><path d="M4 24l9-8m15 8-9-8"/>
  </>],
  police:["#e3ebff","#27418f",<>
    <path fill="#a9bffa" d="M16 4l10 4v8q0 8-10 12Q6 24 6 16V8z"/><path fill="#fff" d="M16 10l1.8 3.7 4 .5-3 2.8.8 4-3.6-2-3.6 2 .8-4-3-2.8 4-.5z"/>
  </>],
  cinema:["#f3e6ff","#6a2f9c",<>
    <path fill="#fff" d="M4 13h24v14H4z"/><path fill="#c99cf0" d="M4 13 3 8l23-5 1 5z"/><path d="m9 7 3 4m3-6 3 4m3-5 3 4"/><path fill="#c99cf0" d="M14 17v6l5-3z"/>
  </>],
  store:["#dff5ef","#136550",<>
    <path fill="#fff" d="M6 13h20v14H6z"/><path fill="#81d6b4" d="M6 6h20l3 7q-2 5-7 1-3 4-6 0-3 4-6 0-4 4-7-1z"/>
    <path d="M10 13l2-7m4 7V6m6 7-2-7M10 27v-7h5v7m4-7h3v3h-3z"/>
  </>],
};
const aliases:Record<string,string>={
  apartment:"apartments",layout:"apartments",
  gift:"stationery-gifts",stationery:"stationery-gifts",
  stay:"hotels-lodges",hotel:"hotels-lodges",
  temple:"places-of-worship",mosque:"places-of-worship",church:"places-of-worship",dargah:"places-of-worship",
  mall:"malls-entertainment",
  clinic:"hospitals",dental:"hospitals",hospital:"hospitals",physio:"hospitals",lab:"hospitals",
  bank:"banks-atms",atm:"banks-atms",
  gym:"gyms-yoga",yoga:"gyms-yoga",
  grooming:"pet-care",boarding:"pet-care",
  bus:"transport-stops",metro:"transport-stops",rail:"transport-stops",stand:"transport-stops",
  park:"parks",
  "petrol-bunks":"petrol",cng:"petrol","post-offices":"post",cinemas:"cinema",
  tailor:"repairs-services",laundry:"repairs-services",mobile:"repairs-services",keys:"repairs-services",electrician:"repairs-services",plumber:"repairs-services",repair:"repairs-services",
  lighting:"home-hardware",hardware:"home-hardware",furniture:"home-hardware",electrical:"home-hardware",
  schools:"school",colleges:"college",pu:"college",preschool:"school",tuition:"school","tuition-preschools":"school",
  kirana:"grocery",pharmacies:"pharmacy",bakeries:"bakery",cakes:"bakery",home:"bakery",wholesale:"bakery",
  "fruit-veg-flowers":"produce",salons:"salon","auto-repair":"mechanic",bike:"mechanic",ev:"mechanic",
  restaurants:"restaurant",snacks:"restaurant",court:"restaurant",cloud:"restaurant",pizza:"restaurant",
  "cafes-juice":"cafe",juice:"cafe",tea:"cafe",
};
/** The category's soft background and ink, for tinting a whole card. */
export function shopTint(kind:string):{bg:string;ink:string}{
  const [bg,ink]=art[aliases[kind]??kind]??art.store;
  return {bg,ink};
}
export function ShopIcon({kind}:{kind:string}){
  const [background,color,shape]=art[aliases[kind]??kind]??art.store;
  return <span className="shop-symbol" aria-hidden="true" style={{background,color}}>
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shape}</svg>
  </span>;
}
export function Pin(){
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>;
}
