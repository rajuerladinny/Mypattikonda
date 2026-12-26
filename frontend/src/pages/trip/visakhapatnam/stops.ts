import type { Day } from "../types";

/* Hours and prices: the Government of India tourism site (Incredible India) and the Visakhapatnam district website, read
   on 26 December 2026. Map positions: OpenStreetMap, Overture Maps and Wikipedia. Kambalakonda's is approximate: the
   district website puts its gate across the highway from the zoo. */
const INDIA = "https://www.incredibleindia.gov.in/en/andhra-pradesh/visakhapatnam/";
const DISTRICT = "https://visakhapatnam.ap.gov.in/";

export const days: Day[] = [
  {
    title:["Beach Road & museums","బీచ్ రోడ్, మ్యూజియాలు","ಬೀಚ್ ರಸ್ತೆ ಮತ್ತು ವಸ್ತುಸಂಗ್ರಹಾಲಯಗಳು"],
    short:["Beach","బీచ్","ಬೀಚ್"],
    tip:["The submarine opens at 2 pm, so see the beach and the museum first. Avoid a Monday: both museums are shut.",
      "జలాంతర్గామి మధ్యాహ్నం 2కు తెరుస్తారు. ముందుగా బీచ్, మ్యూజియం చూడండి. సోమవారం వద్దు: రెండు మ్యూజియాలు మూసి ఉంటాయి.",
      "ಜಲಾಂತರ್ಗಾಮಿ ಮಧ್ಯಾಹ್ನ 2ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ. ಮೊದಲು ಬೀಚ್ ಮತ್ತು ವಸ್ತುಸಂಗ್ರಹಾಲಯ ನೋಡಿ. ಸೋಮವಾರ ಬೇಡ: ಎರಡೂ ವಸ್ತುಸಂಗ್ರಹಾಲಯ ಮುಚ್ಚಿರುತ್ತವೆ."],
    stops:[
      {point:[17.65226,83.26395],name:["Yarada Beach","యారాడ బీచ్","ಯಾರಾಡ ಬೀಚ್"],period:0,stay:75,icon:"🏝️",
        note:["Hills on three sides and the sea on the fourth.","మూడు వైపులా కొండలు, నాలుగో వైపు సముద్రం.","ಮೂರು ಕಡೆ ಬೆಟ್ಟ, ನಾಲ್ಕನೇ ಕಡೆ ಸಮುದ್ರ."],optional:true},
      {point:[17.71134,83.3183],name:["RK Beach","ఆర్కే బీచ్","ಆರ್‌ಕೆ ಬೀಚ್"],period:0,stay:45,icon:"🏖️",query:"Ramakrishna Beach Visakhapatnam"},
      {point:[17.71239,83.31884],name:["Kali Temple","కాళీ ఆలయం","ಕಾಳಿ ದೇವಸ್ಥಾನ"],period:0,stay:30,icon:"🛕",
        hours:[[360,720],[960,1200]],hoursFrom:INDIA+"kali-temple",query:"Kali Temple RK Beach Visakhapatnam"},
      {point:[17.72071,83.33383],name:["Visakha Museum","విశాఖ మ్యూజియం","ವಿಶಾಖ ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:0,stay:75,icon:"🏛️",
        hours:[[600,1140]],hoursFrom:INDIA+"visakha-museum",closedOn:1},
      {point:[17.71711,83.32983],name:["INS Kursura Submarine","ఐఎన్‌ఎస్ కుర్సురా జలాంతర్గామి","ಐಎನ್‌ಎಸ್ ಕುರ್ಸುರಾ ಜಲಾಂತರ್ಗಾಮಿ"],period:1,stay:45,icon:"🌊",
        hours:[[840,1260]],hoursFrom:INDIA+"kursura-submarine-museum",source:INDIA+"kursura-submarine-museum",ticket:{adult:40,child:20},closedOn:1,
        note:["Walk through a real submarine, retired from the Navy in 2001.","2001లో నౌకాదళం నుంచి విరమించిన నిజమైన జలాంతర్గామి లోపల నడవండి.","2001ರಲ್ಲಿ ನೌಕಾಪಡೆಯಿಂದ ನಿವೃತ್ತಿಯಾದ ನಿಜವಾದ ಜಲಾಂತರ್ಗಾಮಿಯೊಳಗೆ ನಡೆಯಿರಿ."],query:"INS Kursura Submarine Museum Visakhapatnam"},
      {point:[17.718,83.32981],name:["TU 142 Aircraft Museum","టీయూ 142 విమాన మ్యూజియం","ಟಿಯು 142 ವಿಮಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:1,stay:60,icon:"✈️",
        hours:[[840,1200]],weekend:[[600,1230]],hoursFrom:INDIA+"aircraft-museum",source:INDIA+"aircraft-museum",ticket:{adult:70,child:40},
        note:["Across the road from the submarine. The ticket includes an audio guide.","జలాంతర్గామికి ఎదురుగా. టికెట్‌లో ఆడియో గైడ్ ఉంటుంది.","ಜಲಾಂತರ್ಗಾಮಿಯ ಎದುರು. ಟಿಕೆಟ್‌ನಲ್ಲಿ ಆಡಿಯೋ ಮಾರ್ಗದರ್ಶಿ ಸೇರಿದೆ."]},
      {point:[17.71864,83.33228],name:["Victory at Sea Memorial","విక్టరీ ఎట్ సీ స్మారకం","ವಿಕ್ಟರಿ ಅಟ್ ಸೀ ಸ್ಮಾರಕ"],period:1,stay:15,icon:"⚓",source:INDIA+"victory-at-sea-memorial",optional:true},
      {point:[17.7239,83.34056],name:["VUDA Park","వుడా పార్క్","ವುಡಾ ಪಾರ್ಕ್"],period:2,stay:75,icon:"🌳",
        note:["Gardens by the sea, with boating and a skating rink.","సముద్రం పక్కన తోటలు, బోటింగ్, స్కేటింగ్.","ಸಮುದ್ರದ ಪಕ್ಕದ ಉದ್ಯಾನ, ದೋಣಿ ವಿಹಾರ, ಸ್ಕೇಟಿಂಗ್."]},
    ],
  },
  {
    title:["Temple, zoo & hilltop","ఆలయం, జూ, కొండ","ದೇವಸ್ಥಾನ, ಮೃಗಾಲಯ, ಬೆಟ್ಟ"],
    short:["Hills","కొండలు","ಬೆಟ್ಟ"],
    tip:["Start with darshan at Simhachalam and finish on Kailasagiri for the view. The zoo is shut on Mondays.",
      "ముందుగా సింహాచలం దర్శనం, చివరగా కైలాసగిరి నుంచి దృశ్యం. జూ సోమవారం మూసివేత.",
      "ಮೊದಲು ಸಿಂಹಾಚಲಂ ದರ್ಶನ, ಕೊನೆಗೆ ಕೈಲಾಸಗಿರಿಯ ನೋಟ. ಸೋಮವಾರ ಮೃಗಾಲಯ ಮುಚ್ಚಿರುತ್ತದೆ."],
    stops:[
      {point:[17.7664,83.2505],name:["Simhachalam Temple","సింహాచలం ఆలయం","ಸಿಂಹಾಚಲಂ ದೇವಸ್ಥಾನ"],period:0,stay:120,icon:"🛕",
        hours:[[420,960],[1080,1260]],hoursFrom:INDIA+"varaha-lakshmi-narasimha-temple",query:"Varaha Lakshmi Narasimha Temple Simhachalam",
        note:["Look for the inscriptions left by Krishna Deva Raya in 1516 and 1519.","1516, 1519లో శ్రీకృష్ణదేవరాయలు వేయించిన శాసనాలు చూడండి.","1516 ಮತ್ತು 1519ರಲ್ಲಿ ಕೃಷ್ಣದೇವರಾಯ ಬರೆಸಿದ ಶಾಸನಗಳನ್ನು ನೋಡಿ."]},
      {point:[17.7691,83.35],name:["Vizag Zoo","విశాఖ జూ","ವಿಶಾಖಪಟ್ಟಣ ಮೃಗಾಲಯ"],period:1,stay:150,icon:"🐘",
        hours:[[540,1020]],hoursFrom:INDIA+"indira-gandhi-zoological-gardens",closedOn:1,query:"Indira Gandhi Zoological Park Visakhapatnam"},
      {point:[17.7686,83.3435],name:["Kambalakonda Eco Park","కంబలకొండ ఎకో పార్క్","ಕಂಬಲಕೊಂಡ ಇಕೋ ಪಾರ್ಕ್"],period:1,stay:90,icon:"🦌",
        hours:[[540,990]],hoursFrom:DISTRICT+"eco-tourism/",source:DISTRICT+"eco-tourism/",ticket:{adult:10,child:5},
        note:["Spotted deer, forest paths and boating on a small lake.","చుక్కల జింకలు, అడవి దారులు, చిన్న చెరువులో బోటింగ్.","ಚುಕ್ಕೆ ಜಿಂಕೆ, ಕಾಡಿನ ದಾರಿ, ಚಿಕ್ಕ ಕೆರೆಯಲ್ಲಿ ದೋಣಿ ವಿಹಾರ."],query:"Kambalakonda Eco Tourism Park Visakhapatnam",optional:true},
      {point:[17.74763,83.34982],name:["Tenneti Park","తెన్నేటి పార్క్","ತೆನ್ನೇಟಿ ಪಾರ್ಕ್"],period:2,stay:45,icon:"🌅",optional:true},
      {point:[17.74925,83.34176],name:["Kailasagiri","కైలాసగిరి","ಕೈಲಾಸಗಿರಿ"],period:2,stay:120,icon:"🚡",
        hours:[[600,1200]],hoursFrom:INDIA+"kailasagiri",
        note:["Shiva and Parvati above the sea. Ropeway: 11 am – 1 pm and 2 – 8 pm.","సముద్రంపై శివపార్వతులు. రోప్‌వే: ఉ. 11 – మ. 1, మ. 2 – రా. 8.","ಸಮುದ್ರದ ಮೇಲೆ ಶಿವ ಪಾರ್ವತಿ. ರೋಪ್‌ವೇ: ಬೆ. 11 – ಮ. 1, ಮ. 2 – ರಾ. 8."]},
    ],
  },
  {
    title:["Bheemili coast","భీమిలి తీరం","ಭೀಮಿಲಿ ಕರಾವಳಿ"],
    short:["Coast","తీరం","ಕರಾವಳಿ"],
    tip:["Drive north along the sea, then come back to Rushikonda for the evening. The sea can be rough: ask locally before you go in.",
      "సముద్రం వెంట ఉత్తరానికి వెళ్లి, సాయంత్రం రుషికొండకు రండి. అలలు బలంగా ఉండవచ్చు: నీటిలోకి దిగే ముందు స్థానికులను అడగండి.",
      "ಸಮುದ್ರದ ದಂಡೆಯಲ್ಲಿ ಉತ್ತರಕ್ಕೆ ಹೋಗಿ, ಸಂಜೆ ರುಷಿಕೊಂಡಕ್ಕೆ ಬನ್ನಿ. ಅಲೆಗಳು ಜೋರಾಗಿರಬಹುದು: ನೀರಿಗೆ ಇಳಿಯುವ ಮೊದಲು ಸ್ಥಳೀಯರನ್ನು ಕೇಳಿ."],
    stops:[
      {point:[17.81722,83.39083],name:["Bavikonda","బావికొండ","ಬಾವಿಕೊಂಡ"],period:0,stay:45,icon:"☸️",
        hours:[[540,1020]],hoursFrom:INDIA+"bavikonda-buddhist-complex",query:"Bavikonda Buddhist Complex Visakhapatnam",optional:true},
      {point:[17.82639,83.40944],name:["Thotlakonda","తొట్లకొండ","ತೊಟ್ಲಕೊಂಡ"],period:0,stay:75,icon:"☸️",query:"Thotlakonda Buddhist Complex Visakhapatnam",
        note:["Remains of a Buddhist monastery on a hill above the sea.","సముద్రంపై కొండ మీద బౌద్ధ ఆరామ శిథిలాలు.","ಸಮುದ್ರದ ಮೇಲಿನ ಬೆಟ್ಟದಲ್ಲಿ ಬೌದ್ಧ ವಿಹಾರದ ಅವಶೇಷಗಳು."]},
      {point:[17.87495,83.4316],name:["Red Sand Hills","ఎర్రమట్టి దిబ్బలు","ಕೆಂಪು ಮರಳು ದಿಬ್ಬಗಳು"],period:0,stay:45,icon:"🏜️",query:"Erra Matti Dibbalu Visakhapatnam"},
      {point:[17.88866,83.45382],name:["Bheemili Beach","భీమిలి బీచ్","ಭೀಮಿಲಿ ಬೀಚ್"],period:1,stay:90,icon:"🏖️",query:"Bheemili Beach Bheemunipatnam"},
      {point:[17.7815,83.38503],name:["Rushikonda Beach","రుషికొండ బీచ్","ರುಷಿಕೊಂಡ ಬೀಚ್"],period:2,stay:105,icon:"🏄"},
    ],
  },
  {
    title:["Borra Caves & Araku","బొర్రా గుహలు, అరకు","ಬೊರ್ರಾ ಗುಹೆ ಮತ್ತು ಅರಕು"],
    short:["Araku","అరకు","ಅರಕು"],
    tip:["A long day on hill roads: leave early and carry something warm. Families with small children may like a night in Araku.",
      "ఘాట్ రోడ్డులో పెద్ద ప్రయాణం: ఉదయాన్నే బయలుదేరండి, వెచ్చని దుస్తులు తీసుకోండి. చిన్న పిల్లలుంటే అరకులో ఒక రాత్రి ఉండవచ్చు.",
      "ಬೆಟ್ಟದ ರಸ್ತೆಯಲ್ಲಿ ದೀರ್ಘ ಪ್ರಯಾಣ: ಬೇಗ ಹೊರಡಿ, ಬೆಚ್ಚನೆಯ ಬಟ್ಟೆ ತನ್ನಿ. ಚಿಕ್ಕ ಮಕ್ಕಳಿದ್ದರೆ ಅರಕುನಲ್ಲಿ ಒಂದು ರಾತ್ರಿ ಇರಬಹುದು."],
    stops:[
      {point:[18.28069,83.03969],name:["Borra Caves","బొర్రా గుహలు","ಬೊರ್ರಾ ಗುಹೆಗಳು"],period:0,stay:75,icon:"🦇",
        hours:[[600,1020]],hoursFrom:INDIA+"borra-caves",query:"Borra Caves Andhra Pradesh",
        note:["Limestone caves in the Ananthagiri hills.","అనంతగిరి కొండల్లోని సున్నపురాయి గుహలు.","ಅನಂತಗಿರಿ ಬೆಟ್ಟಗಳ ಸುಣ್ಣದ ಕಲ್ಲಿನ ಗುಹೆಗಳು."]},
      {point:[18.27944,82.99889],name:["Katiki Waterfalls","కటికి జలపాతం","ಕಟಿಕಿ ಜಲಪಾತ"],period:0,stay:90,icon:"💦",query:"Katiki Waterfalls Araku",
        note:["About 50 feet high, in thick forest.","దట్టమైన అడవిలో సుమారు 50 అడుగుల ఎత్తు.","ದಟ್ಟ ಕಾಡಿನಲ್ಲಿ ಸುಮಾರು 50 ಅಡಿ ಎತ್ತರ."],optional:true},
      {point:[18.32304,82.87772],name:["Araku Tribal Museum","అరకు గిరిజన మ్యూజియం","ಅರಕು ಬುಡಕಟ್ಟು ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:1,stay:60,icon:"🛖",query:"Tribal Museum Araku Valley"},
      {point:[18.31943,82.88688],name:["Araku Coffee Museum","అరకు కాఫీ మ్యూజియం","ಅರಕು ಕಾಫಿ ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:1,stay:45,icon:"☕",query:"Coffee Museum Araku Valley"},
      {point:[18.29232,82.79774],name:["Chaparai Water Cascade","చాపరాయి జలపాతం","ಚಾಪರಾಯಿ ಜಲಪಾತ"],period:1,stay:60,icon:"💧",query:"Chaparai Water Cascade Araku",optional:true},
    ],
  },
];
