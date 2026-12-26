import type { Day } from "../types";

/* Hours and prices: the places' own websites, the Government of India tourism site (Incredible India) and Karnataka
   Tourism, checked on 26 December 2026. Map positions: Wikipedia and Overture Maps. */
const INDIA = "https://www.incredibleindia.gov.in/en/karnataka/";
const PALACE = "https://mysorepalace.karnataka.gov.in/tickets.html";
const BANNERGHATTA = "https://karnatakatourism.org/en/attractions/bannerghatta-national-park/";
const MUSEUM = "https://www.vismuseum.gov.in/tickets/";
const ZOO = "https://mysuruzoo.info/visit";

export const days: Day[] = [
  {
    title:["Gardens, palace & science","తోటలు, ప్యాలెస్, సైన్స్","ಉದ್ಯಾನ, ಅರಮನೆ ಮತ್ತು ವಿಜ್ಞಾನ"],
    short:["City","నగరం","ನಗರ"],
    tip:["Lalbagh is best in the cool of the morning. Vidhana Soudha is seen from the road; Cubbon Park is across from it.",
      "ఉదయం చల్లగా ఉన్నప్పుడే లాల్‌బాగ్ బాగుంటుంది. విధాన సౌధను రోడ్డు నుంచి చూడాలి; ఎదురుగానే కబ్బన్ పార్క్.",
      "ಬೆಳಗಿನ ತಂಪಿನಲ್ಲಿ ಲಾಲ್‌ಬಾಗ್ ಚೆನ್ನ. ವಿಧಾನ ಸೌಧವನ್ನು ರಸ್ತೆಯಿಂದ ನೋಡಬೇಕು; ಎದುರಿಗೇ ಕಬ್ಬನ್ ಪಾರ್ಕ್."],
    stops:[
      {point:[12.95,77.59],name:["Lalbagh","లాల్‌బాగ్","ಲಾಲ್‌ಬಾಗ್"],period:0,stay:90,icon:"🌳",
        hours:[[360,1140]],hoursFrom:INDIA+"bengaluru/lalbagh",query:"Lalbagh Botanical Garden Bengaluru",
        note:["A glass house, a lake and a very old rock with a watchtower on top.","గాజు గృహం, చెరువు, పైన కావలి గోపురం ఉన్న అతి పురాతన శిల.","ಗಾಜಿನ ಮನೆ, ಕೆರೆ, ಮೇಲೆ ಕಾವಲು ಗೋಪುರವಿರುವ ಅತಿ ಪುರಾತನ ಬಂಡೆ."]},
      {point:[12.94289,77.56821],name:["Bull Temple","బసవన్న ఆలయం","ದೊಡ್ಡ ಬಸವನ ಗುಡಿ"],period:0,stay:30,icon:"🐂",query:"Dodda Basavana Gudi Bull Temple Bengaluru"},
      {point:[12.94819,77.563],name:["Gavi Gangadhareshwara Temple","గవి గంగాధరేశ్వర ఆలయం","ಗವಿ ಗಂಗಾಧರೇಶ್ವರ ದೇವಸ್ಥಾನ"],period:0,stay:30,icon:"🛕",optional:true,
        note:["A temple cut into a natural cave.","సహజ గుహలో ఉన్న ఆలయం.","ನೈಸರ್ಗಿಕ ಗುಹೆಯಲ್ಲಿರುವ ದೇವಸ್ಥಾನ."]},
      {point:[12.95949,77.57357],name:["Tipu Sultan's Summer Palace","టిప్పు సుల్తాన్ వేసవి ప్యాలెస్","ಟಿಪ್ಪು ಸುಲ್ತಾನರ ಬೇಸಿಗೆ ಅರಮನೆ"],period:0,stay:45,icon:"🏛️",
        hours:[[600,1080]],sunday:[[510,1020]],hoursFrom:INDIA+"bengaluru/tipu-sultan-palace"},
      {point:[12.9751,77.5964],name:["Visvesvaraya Science Museum","విశ్వేశ్వరయ్య సైన్స్ మ్యూజియం","ವಿಶ್ವೇಶ್ವರಯ್ಯ ವಿಜ್ಞಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:1,stay:150,icon:"🔬",
        hours:[[570,1080]],hoursFrom:MUSEUM,source:MUSEUM,ticket:{adult:100,child:100},query:"Visvesvaraya Industrial and Technological Museum Bengaluru",
        note:["Everyone above 5 years needs a ticket.","5 ఏళ్లు దాటిన అందరికీ టికెట్ కావాలి.","5 ವರ್ಷ ಮೇಲ್ಪಟ್ಟ ಎಲ್ಲರಿಗೂ ಟಿಕೆಟ್ ಬೇಕು."]},
      {point:[12.9796,77.5906],name:["Vidhana Soudha","విధాన సౌధ","ವಿಧಾನ ಸೌಧ"],period:1,stay:20,icon:"🏛️"},
      {point:[12.975,77.59333],name:["Cubbon Park","కబ్బన్ పార్క్","ಕಬ್ಬನ್ ಪಾರ್ಕ್"],period:2,stay:60,icon:"🌿"},
      {point:[12.98147,77.61921],name:["Ulsoor Lake","ఉల్సూర్ సరస్సు","ಹಲಸೂರು ಕೆರೆ"],period:2,stay:45,icon:"🌅",
        hours:[[360,1200]],hoursFrom:INDIA+"bengaluru/ulsoor-lake",optional:true},
    ],
  },
  {
    title:["Bannerghatta & ISKCON","బన్నేరుఘట్ట, ఇస్కాన్","ಬನ್ನೇರುಘಟ್ಟ ಮತ್ತು ಇಸ್ಕಾನ್"],
    short:["Animals","జంతువులు","ಪ್ರಾಣಿಗಳು"],
    tip:["Bannerghatta is shut on Tuesdays. Safari seats are separate and can run out: book on the park's own website.",
      "బన్నేరుఘట్ట మంగళవారం మూసివేత. సఫారీ టికెట్ వేరు, సీట్లు అయిపోవచ్చు: పార్క్ సొంత వెబ్‌సైట్‌లో బుక్ చేయండి.",
      "ಬನ್ನೇರುಘಟ್ಟ ಮಂಗಳವಾರ ಮುಚ್ಚಿರುತ್ತದೆ. ಸಫಾರಿ ಟಿಕೆಟ್ ಬೇರೆ, ಸೀಟುಗಳು ಮುಗಿಯಬಹುದು: ಉದ್ಯಾನದ ಸ್ವಂತ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಕಾಯ್ದಿರಿಸಿ."],
    stops:[
      {point:[12.80083,77.57556],name:["Bannerghatta Zoo","బన్నేరుఘట్ట జూ","ಬನ್ನೇರುಘಟ್ಟ ಮೃಗಾಲಯ"],period:0,stay:270,icon:"🐅",
        hours:[[570,1020]],hoursFrom:BANNERGHATTA,source:BANNERGHATTA,ticket:{adult:120,child:60},closedOn:2,query:"Bannerghatta Biological Park Bengaluru",
        note:["The price is for the zoo only. Safari: 10 am – 4:30 pm.","ఈ ధర జూకు మాత్రమే. సఫారీ: ఉ. 10 – సా. 4:30.","ಈ ದರ ಮೃಗಾಲಯಕ್ಕೆ ಮಾತ್ರ. ಸಫಾರಿ: ಬೆ. 10 – ಸಂ. 4:30."]},
      {point:[12.91462,77.59355],name:["Ragigudda Anjaneya Temple","రాగిగుడ్డ ఆంజనేయ ఆలయం","ರಾಗಿಗುಡ್ಡ ಆಂಜನೇಯ ದೇವಸ್ಥಾನ"],period:1,stay:45,icon:"🛕",
        hours:[[420,1080]],hoursFrom:INDIA+"bengaluru/ragiguda-anjaneya-temple",optional:true},
      {point:[13.00941,77.55114],name:["ISKCON Temple","ఇస్కాన్ ఆలయం","ಇಸ್ಕಾನ್ ದೇವಸ್ಥಾನ"],period:2,stay:90,icon:"🛕",
        hours:[[435,795],[975,1200]],weekend:[[435,1200]],hoursFrom:"https://www.iskconbangalore.org/contact-us/",query:"ISKCON Temple Rajajinagar Bengaluru",
        note:["In Rajajinagar. No photos inside, and only small bags.","రాజాజీనగర్‌లో. లోపల ఫోటోలు వద్దు, చిన్న బ్యాగులే అనుమతి.","ರಾಜಾಜಿನಗರದಲ್ಲಿ. ಒಳಗೆ ಫೋಟೋ ಇಲ್ಲ, ಚಿಕ್ಕ ಚೀಲ ಮಾತ್ರ."]},
      {point:[12.98217,77.60836],name:["Commercial Street","కమర్షియల్ స్ట్రీట్","ಕಮರ್ಷಿಯಲ್ ಸ್ಟ್ರೀಟ್"],period:2,stay:75,icon:"🛍️",optional:true},
    ],
  },
  {
    title:["Nandi Hills","నంది కొండలు","ನಂದಿ ಬೆಟ್ಟ"],
    short:["Nandi","నంది","ನಂದಿ"],
    tip:["For the sunrise, set the start time to 6 am: that is when the gate opens. Carry something warm.",
      "సూర్యోదయం కోసం బయలుదేరే సమయం ఉదయం 6 పెట్టండి: గేటు అప్పుడే తెరుస్తారు. వెచ్చని దుస్తులు తీసుకెళ్లండి.",
      "ಸೂರ್ಯೋದಯಕ್ಕೆ ಆರಂಭದ ಸಮಯ ಬೆಳಿಗ್ಗೆ 6 ಇಡಿ: ಗೇಟ್ ಆಗಲೇ ತೆರೆಯುತ್ತದೆ. ಬೆಚ್ಚಗಿನ ಬಟ್ಟೆ ಒಯ್ಯಿರಿ."],
    stops:[
      {point:[13.36947,77.6811],name:["Nandi Hills","నంది కొండలు","ನಂದಿ ಬೆಟ್ಟ"],period:0,stay:150,icon:"⛰️",
        hours:[[360,1140]],hoursFrom:INDIA+"bengaluru/nandi-hills",query:"Nandi Hills Chikkaballapur"},
      {point:[13.38668,77.69888],name:["Bhoga Nandeeshwara Temple","భోగ నందీశ్వర ఆలయం","ಭೋಗ ನಂದೀಶ್ವರ ದೇವಸ್ಥಾನ"],period:0,stay:60,icon:"🛕",
        note:["Carved stone halls and a stepped tank at the foot of the hills.","కొండ కింద చెక్కిన రాతి మంటపాలు, మెట్ల కోనేరు.","ಬೆಟ್ಟದ ಕೆಳಗೆ ಕೆತ್ತನೆಯ ಕಲ್ಲಿನ ಮಂಟಪಗಳು ಮತ್ತು ಕಲ್ಯಾಣಿ."],query:"Bhoga Nandeeshwara Temple Nandi village"},
      {point:[13.24944,77.70931],name:["Devanahalli Fort","దేవనహళ్లి కోట","ದೇವನಹಳ್ಳಿ ಕೋಟೆ"],period:1,stay:60,icon:"🏰",
        note:["On the way back. Tipu Sultan was born near here.","తిరుగు దారిలో. టిప్పు సుల్తాన్ ఇక్కడికి దగ్గరే పుట్టారు.","ಹಿಂದಿರುಗುವ ದಾರಿಯಲ್ಲಿ. ಟಿಪ್ಪು ಸುಲ್ತಾನ್ ಹುಟ್ಟಿದ್ದು ಇಲ್ಲೇ ಹತ್ತಿರ."],source:INDIA+"bengaluru/devanahalli-fort"},
    ],
  },
  {
    title:["Mysuru & Srirangapatna","మైసూరు, శ్రీరంగపట్నం","ಮೈಸೂರು ಮತ್ತು ಶ್ರೀರಂಗಪಟ್ಟಣ"],
    short:["Mysuru","మైసూరు","ಮೈಸೂರು"],
    tip:["A long day: leave early, or stay a night. Lights on the palace: Sundays and public holidays, 7 – 8 pm. The zoo is shut on Tuesdays.",
      "దూర ప్రయాణం: తెల్లవారుజామున బయలుదేరండి, లేదా ఒక రాత్రి ఉండండి. ప్యాలెస్ దీపాలు: ఆదివారం, సెలవు రోజుల్లో రా. 7 – 8. జూ మంగళవారం మూసివేత.",
      "ದೂರದ ಪ್ರಯಾಣ: ಬೇಗ ಹೊರಡಿ, ಅಥವಾ ಒಂದು ರಾತ್ರಿ ಉಳಿಯಿರಿ. ಅರಮನೆಯ ದೀಪಾಲಂಕಾರ: ಭಾನುವಾರ ಮತ್ತು ರಜಾದಿನ ರಾ. 7 – 8. ಮೃಗಾಲಯ ಮಂಗಳವಾರ ಮುಚ್ಚಿರುತ್ತದೆ."],
    stops:[
      {point:[12.42493,76.67984],name:["Ranganathaswamy Temple","రంగనాథస్వామి ఆలయం","ರಂಗನಾಥಸ್ವಾಮಿ ದೇವಸ್ಥಾನ"],period:0,stay:45,icon:"🛕",query:"Ranganathaswamy Temple Srirangapatna",
        note:["In Srirangapatna, an island town in the Kaveri.","కావేరి నదిలోని ద్వీప పట్టణం శ్రీరంగపట్నంలో.","ಕಾವೇರಿ ನದಿಯ ದ್ವೀಪ ಪಟ್ಟಣ ಶ್ರೀರಂಗಪಟ್ಟಣದಲ್ಲಿ."]},
      {point:[12.42004,76.69687],name:["Daria Daulat Bagh","దరియా దౌలత్ బాగ్","ದರಿಯಾ ದೌಲತ್ ಬಾಗ್"],period:0,stay:45,icon:"🎨",optional:true,query:"Daria Daulat Bagh Srirangapatna",
        note:["Tipu Sultan's painted summer palace, in a garden.","తోటలో టిప్పు సుల్తాన్ చిత్రాల వేసవి ప్యాలెస్.","ಉದ್ಯಾನದಲ್ಲಿ ಟಿಪ್ಪು ಸುಲ್ತಾನರ ಚಿತ್ರಗಳ ಬೇಸಿಗೆ ಅರಮನೆ."]},
      {point:[12.30389,76.65444],name:["Mysore Palace","మైసూరు ప్యాలెస్","ಮೈಸೂರು ಅರಮನೆ"],period:0,stay:120,icon:"🏰",
        hours:[[600,1050]],hoursFrom:PALACE,source:PALACE,ticket:{adult:100,child:50},query:"Mysore Palace Mysuru"},
      {point:[12.32114,76.65828],name:["St. Philomena's Cathedral","సెయింట్ ఫిలోమినా చర్చి","ಸಂತ ಫಿಲೋಮಿನಾ ಚರ್ಚ್"],period:1,stay:30,icon:"⛪",optional:true,query:"St Philomena's Cathedral Mysuru"},
      {point:[12.3024,76.66385],name:["Mysuru Zoo","మైసూరు జూ","ಮೈಸೂರು ಮೃಗಾಲಯ"],period:1,stay:150,icon:"🦒",
        hours:[[510,1050]],hoursFrom:ZOO,source:ZOO,ticket:{adult:120,child:60},closedOn:2,query:"Sri Chamarajendra Zoological Gardens Mysuru"},
      {point:[12.27254,76.67075],name:["Chamundi Hill","చాముండి కొండ","ಚಾಮುಂಡಿ ಬೆಟ್ಟ"],period:2,stay:75,icon:"🛕",
        hours:[[450,840],[930,1080],[1170,1260]],hoursFrom:INDIA+"mysuru/chamundi-hill-temple",query:"Chamundeshwari Temple Chamundi Hills Mysuru",
        note:["Stop at the big stone Nandi on the way.","దారిలో పెద్ద రాతి నంది దగ్గర ఆగండి.","ದಾರಿಯಲ್ಲಿ ದೊಡ್ಡ ಕಲ್ಲಿನ ನಂದಿಯ ಬಳಿ ನಿಲ್ಲಿಸಿ."]},
      {point:[12.4217,76.57274],name:["Brindavan Gardens","బృందావన్ గార్డెన్స్","ಬೃಂದಾವನ ಉದ್ಯಾನ"],period:2,stay:90,icon:"⛲",optional:true,query:"Brindavan Gardens KRS Dam"},
    ],
  },
];
