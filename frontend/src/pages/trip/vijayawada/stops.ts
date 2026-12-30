import type { Day } from "../types";

/* Hours: the Kanaka Durga temple's own website and the Government of India tourism site (Incredible India), read on
   26 December 2026. Other facts: the NTR district website. Map positions: Wikipedia and Overture Maps. Bhavani Island's
   point is the river-front park on the city side, as the last part is by boat. */
const INDIA = "https://www.incredibleindia.gov.in/en/andhra-pradesh/";
const DISTRICT = "https://ntr.ap.gov.in/";

export const days: Day[] = [
  {
    title:["Durga temple & the Krishna","దుర్గ గుడి, కృష్ణా తీరం","ದುರ್ಗಾ ದೇವಸ್ಥಾನ, ಕೃಷ್ಣಾ ತೀರ"],
    short:["City","నగరం","ನಗರ"],
    tip:["Start with darshan of Durgamma. Keep the evening for the barrage and its lights.",
      "ముందుగా దుర్గమ్మ దర్శనం. సాయంత్రం బ్యారేజీ, దీపాల కోసం ఉంచండి.",
      "ಮೊದಲು ದುರ್ಗಮ್ಮನ ದರ್ಶನ. ಸಂಜೆ ಬ್ಯಾರೇಜ್ ಮತ್ತು ದೀಪಗಳಿಗೆ ಇಡಿ."],
    stops:[
      {point:[16.51393,80.60577],name:["Kanaka Durga Temple","కనకదుర్గ ఆలయం","ಕನಕದುರ್ಗಾ ದೇವಸ್ಥಾನ"],period:0,stay:120,icon:"🛕",
        hours:[[300,705],[750,1065],[1110,1320]],hoursFrom:"https://kanakadurgamma.org/",query:"Kanaka Durga Temple Indrakeeladri Vijayawada",
        note:["On Indrakeeladri hill. Times can change on festival days.","ఇంద్రకీలాద్రి కొండపై. పండుగ రోజుల్లో వేళలు మారవచ్చు.","ಇಂದ್ರಕೀಲಾದ್ರಿ ಬೆಟ್ಟದ ಮೇಲೆ. ಹಬ್ಬದ ದಿನಗಳಲ್ಲಿ ಸಮಯ ಬದಲಾಗಬಹುದು."]},
      {point:[16.51357,80.60661],name:["Akkanna Madanna Caves","అక్కన్న మాదన్న గుహలు","ಅಕ್ಕಣ್ಣ ಮಾದಣ್ಣ ಗುಹೆಗಳು"],period:0,stay:30,icon:"🪨",optional:true},
      {point:[16.517,80.61691],name:["Gandhi Hill","గాంధీ కొండ","ಗಾಂಧಿ ಬೆಟ್ಟ"],period:0,stay:60,icon:"🕊️",optional:true,source:DISTRICT+"eco-tourism/",query:"Gandhi Hill Vijayawada",
        note:["A Gandhi memorial with a view over the city.","నగర దృశ్యం కనిపించే గాంధీ స్మారకం.","ನಗರದ ನೋಟವಿರುವ ಗಾಂಧಿ ಸ್ಮಾರಕ."]},
      {point:[16.50758,80.62767],name:["Bapu Museum","బాపు మ్యూజియం","ಬಾಪು ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:0,stay:60,icon:"🏛️",source:DISTRICT+"eco-tourism/",query:"Bapu Museum Vijayawada",
        note:["Old sculptures and paintings in a building over 100 years old.","వందేళ్లు దాటిన భవనంలో పురాతన శిల్పాలు, చిత్రాలు.","ನೂರು ವರ್ಷ ದಾಟಿದ ಕಟ್ಟಡದಲ್ಲಿ ಹಳೆಯ ಶಿಲ್ಪ ಮತ್ತು ಚಿತ್ರಗಳು."]},
      {point:[16.52229,80.59467],name:["Bhavani Island","భవానీ ద్వీపం","ಭವಾನಿ ದ್ವೀಪ"],period:1,stay:150,icon:"⛵",source:DISTRICT+"eco-tourism/",query:"Bhavani Island boating point Vijayawada",
        note:["A green island in the river, reached by boat.","నదిలో పచ్చని ద్వీపం. పడవలో వెళ్లాలి.","ನದಿಯಲ್ಲಿರುವ ಹಸಿರು ದ್ವೀಪ. ದೋಣಿಯಲ್ಲಿ ಹೋಗಬೇಕು."]},
      {point:[16.50661,80.6313],name:["Ambedkar Statue","అంబేద్కర్ విగ్రహం","ಅಂಬೇಡ್ಕರ್ ಪ್ರತಿಮೆ"],period:2,stay:60,icon:"🗽",query:"Statue of Social Justice Ambedkar Smriti Vanam Vijayawada"},
      {point:[16.50611,80.605],name:["Prakasam Barrage","ప్రకాశం బ్యారేజీ","ಪ್ರಕಾಶಂ ಬ್ಯಾರೇಜ್"],period:2,stay:60,icon:"🌉",query:"Prakasam Barrage Vijayawada"},
    ],
  },
  {
    title:["Undavalli & Amaravati","ఉండవల్లి, అమరావతి","ಉಂಡವಲ್ಲಿ ಮತ್ತು ಅಮರಾವತಿ"],
    short:["Amaravati","అమరావతి","ಅಮರಾವತಿ"],
    tip:["Avoid a Friday: the museum and the Mahachaitya are shut. The Amaravati temple opens again at 4 pm.",
      "శుక్రవారం వద్దు: మ్యూజియం, మహాచైత్యం మూసి ఉంటాయి. అమరావతి ఆలయం మళ్లీ సాయంత్రం 4కు తెరుస్తారు.",
      "ಶುಕ್ರವಾರ ಬೇಡ: ವಸ್ತುಸಂಗ್ರಹಾಲಯ ಮತ್ತು ಮಹಾಚೈತ್ಯ ಮುಚ್ಚಿರುತ್ತವೆ. ಅಮರಾವತಿ ದೇವಸ್ಥಾನ ಮತ್ತೆ ಸಂಜೆ 4ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ."],
    stops:[
      {point:[16.49687,80.58178],name:["Undavalli Caves","ఉండవల్లి గుహలు","ಉಂಡವಲ್ಲಿ ಗುಹೆಗಳು"],period:0,stay:60,icon:"🪨",
        hours:[[540,1080]],hoursFrom:INDIA+"amaravati/undavalli-caves"},
      {point:[16.43704,80.5701],name:["Mangalagiri Temple","మంగళగిరి ఆలయం","ಮಂಗಳಗಿರಿ ದೇವಸ್ಥಾನ"],period:0,stay:60,icon:"🛕",query:"Lakshmi Narasimha Swamy Temple Mangalagiri"},
      {point:[16.5745,80.3581],name:["Amaravati Museum","అమరావతి మ్యూజియం","ಅಮರಾವತಿ ವಸ್ತುಸಂಗ್ರಹಾಲಯ"],period:1,stay:60,icon:"🏛️",
        hours:[[540,1020]],hoursFrom:INDIA+"amaravati/amaravati-archaeological-museum",closedOn:5,query:"Archaeological Museum Amaravati Palnadu"},
      {point:[16.5753,80.358],name:["Amaravati Mahachaitya","అమరావతి మహాచైత్యం","ಅಮರಾವತಿ ಮಹಾಚೈತ್ಯ"],period:1,stay:45,icon:"☸️",
        hours:[[480,1080]],hoursFrom:INDIA+"amaravati/amaravati-mahachaitya",closedOn:5,query:"Amaravati Mahachaitya stupa Palnadu"},
      {point:[16.5789,80.3531],name:["Dhyana Buddha","ధ్యాన బుద్ధ","ಧ್ಯಾನ ಬುದ್ಧ"],period:1,stay:45,icon:"🧘",query:"Dhyana Buddha statue Amaravati"},
      {point:[16.58113,80.35902],name:["Amaralingeswara Temple","అమరలింగేశ్వర ఆలయం","ಅಮರಲಿಂಗೇಶ್ವರ ದೇವಸ್ಥಾನ"],period:2,stay:60,icon:"🛕",
        hours:[[360,720],[960,1200]],hoursFrom:INDIA+"amaravati/amaralingeswara-temple",query:"Amaralingeswara Swamy Temple Amaravati"},
    ],
  },
  {
    title:["Kondapalli fort & toys","కొండపల్లి కోట, బొమ్మలు","ಕೊಂಡಪಲ್ಲಿ ಕೋಟೆ ಮತ್ತು ಗೊಂಬೆಗಳು"],
    short:["Kondapalli","కొండపల్లి","ಕೊಂಡಪಲ್ಲಿ"],
    tip:["The fort opens at 10:30 am. Carry water and a cap.",
      "కోట ఉదయం 10:30కు తెరుస్తారు. నీళ్లు, టోపీ తీసుకెళ్లండి.",
      "ಕೋಟೆ ಬೆಳಿಗ್ಗೆ 10:30ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ. ನೀರು ಮತ್ತು ಟೋಪಿ ಒಯ್ಯಿರಿ."],
    stops:[
      {point:[16.62454,80.52971],name:["Kondapalli Fort","కొండపల్లి కోట","ಕೊಂಡಪಲ್ಲಿ ಕೋಟೆ"],period:0,stay:120,icon:"🏰",
        hours:[[630,1020]],hoursFrom:INDIA+"guntur/kondapalli-fort",query:"Kondapalli Fort"},
      {point:[16.6217,80.53859],name:["Kondapalli Toy Colony","కొండపల్లి బొమ్మల కాలనీ","ಕೊಂಡಪಲ್ಲಿ ಗೊಂಬೆ ಕಾಲೋನಿ"],period:1,stay:60,icon:"🪆",source:DISTRICT+"cultural-tourism/",query:"Kondapalli toys Kondapalli",
        note:["Families here have made light wooden toys for about 400 years.","ఇక్కడి కుటుంబాలు సుమారు 400 ఏళ్లుగా చెక్క బొమ్మలు చేస్తున్నాయి.","ಇಲ್ಲಿನ ಕುಟುಂಬಗಳು ಸುಮಾರು 400 ವರ್ಷಗಳಿಂದ ಮರದ ಗೊಂಬೆ ಮಾಡುತ್ತಿವೆ."]},
      {point:[16.50611,80.64694],name:["Mogalrajapuram Caves","మొగల్రాజపురం గుహలు","ಮೊಗಲ್ರಾಜಪುರಂ ಗುಹೆಗಳು"],period:1,stay:30,icon:"🪨",source:DISTRICT+"eco-tourism/",optional:true,
        note:["Rock-cut shrines from the 5th century.","5వ శతాబ్దపు రాతి గుహాలయాలు.","5ನೇ ಶತಮಾನದ ಬಂಡೆ ಗುಹಾಲಯಗಳು."]},
      {point:[16.52074,80.65956],name:["Gunadala Matha Shrine","గుణదల మాత ఆలయం","ಗುಣದಲ ಮಾತಾ ದೇವಾಲಯ"],period:2,stay:75,icon:"⛪",source:DISTRICT+"religioustourism/",query:"Gunadala Matha Shrine Vijayawada",
        note:["A hill church reached by steps. The big festival is 9 – 11 February.","మెట్లెక్కి వెళ్లే కొండపై చర్చి. పెద్ద పండుగ ఫిబ్రవరి 9 – 11.","ಮೆಟ್ಟಿಲು ಹತ್ತಿ ಹೋಗುವ ಬೆಟ್ಟದ ಚರ್ಚ್. ದೊಡ್ಡ ಹಬ್ಬ ಫೆಬ್ರವರಿ 9 – 11."]},
    ],
  },
];
