export type Text = [string,string,string];
export type Stop = {
  point: [number,number];
  name: Text;
  period: number;
  stay: number; // our suggestion in minutes; the family can change it
  icon: string;
  hours?: [number,number][]; // minutes after midnight, only from an official page
  hoursFrom?: string;
  ticket?: {adult:number; child:number; onwards?:boolean}; // rupees, from the place's own site (source), 26 December 2026
  note?: Text; // from the district's official page about the place
  query?: string;
  optional?: boolean;
  source?: string;
  fridayClosed?: boolean;
};
type Day = { title: Text; short: Text; tip: Text; stops: Stop[] };
export const days: Day[] = [
  {
    title:["Fort to lakefront","కోట నుంచి సరస్సు వరకు","ಕೋಟೆಯಿಂದ ಸರೋವರದವರೆಗೆ"],
    short:["City","నగరం","ನಗರ"],
    tip:["Start early at the fort. Choose one park for sunset and keep the rest flexible.",
      "కోటకు ఉదయాన్నే వెళ్లండి. సాయంత్రం ఒక పార్క్ ఎంచుకోండి.","ಬೆಳಿಗ್ಗೆ ಬೇಗ ಕೋಟೆಗೆ ಹೋಗಿ. ಸಂಜೆ ಒಂದು ಉದ್ಯಾನ ಆರಿಸಿ."],
    stops:[
      {point:[17.38233,78.4016],name:["Golconda Fort","గోల్కొండ కోట","ಗೋಲ್ಕೊಂಡ ಕೋಟೆ"],period:0,stay:150,icon:"🏰",
        hours:[[540,1020]],hoursFrom:"https://hyderabad.telangana.gov.in/tourist-place/golconda-fort/",
        note:["Clap at Fateh Darwaza: it is heard at the hilltop pavilion, almost 1 km away.", "ఫతే దర్వాజా దగ్గర చప్పట్లు కొట్టండి: దాదాపు 1 కి.మీ. దూరంలోని కొండపై వినిపిస్తుంది.", "ಫತೇ ದರ್ವಾಜಾ ಬಳಿ ಚಪ್ಪಾಳೆ ತಟ್ಟಿ: ಸುಮಾರು 1 ಕಿಮೀ ದೂರದ ಬೆಟ್ಟದ ಮೇಲೆ ಕೇಳಿಸುತ್ತದೆ."]},
      {point:[17.42886,78.3878],name:["Durgam Cheruvu","దుర్గం చెరువు","ದುರ್ಗಂ ಚೆರುವು"],period:0,stay:60,icon:"🌉",optional:true},
      {point:[17.41515,78.42623],name:["Jagannath Temple","జగన్నాథ ఆలయం","ಜಗನ್ನಾಥ ದೇವಸ್ಥಾನ"],period:1,stay:45,icon:"🛕",query:"Jagannath Temple Banjara Hills Hyderabad",optional:true},
      {point:[17.40619,78.46906],name:["Birla Mandir","బిర్లా మందిర్","ಬಿರ್ಲಾ ಮಂದಿರ"],period:2,stay:60,icon:"🛕",
        hours:[[420,720],[900,1260]],hoursFrom:"https://hyderabad.telangana.gov.in/tourist-place/birla-mandir/",
        note:["A hilltop temple to Venkateswara, on Kala Pahad.", "కాలా పహాడ్ కొండపై వేంకటేశ్వర ఆలయం.", "ಕಾಲಾ ಪಹಾಡ್ ಬೆಟ್ಟದ ಮೇಲಿನ ವೆಂಕಟೇಶ್ವರ ದೇವಸ್ಥಾನ."]},
      {point:[17.4116,78.4678],name:["NTR Gardens","ఎన్టీఆర్ గార్డెన్స్","ಎನ್‌ಟಿಆರ್ ಗಾರ್ಡನ್ಸ್"],period:2,stay:75,icon:"🌳",
        hours:[[870,1320]],hoursFrom:"https://hyderabad.telangana.gov.in/tourist-place/ntr-gardens/",
        note:["Flower beds and a play area for children.", "పూల తోటలు, పిల్లల ఆట స్థలం.", "ಹೂದೋಟ ಮತ್ತು ಮಕ್ಕಳ ಆಟದ ಜಾಗ."],optional:true},
      {point:[17.427,78.462],name:["Lake Front Park","లేక్ ఫ్రంట్ పార్క్","ಲೇಕ್ ಫ್ರಂಟ್ ಪಾರ್ಕ್"],period:2,stay:60,icon:"🌳",query:"Lake Front Park Necklace Road Hyderabad"},
      {point:[17.409,78.473],name:["Lumbini Park · Boating","లుంబినీ పార్క్ · బోటింగ్","ಲುಂಬಿನಿ ಪಾರ್ಕ್ · ಬೋಟಿಂಗ್"],period:2,stay:75,icon:"⛵",query:"Lumbini Park Hyderabad",optional:true},
      {point:[17.41331,78.46833],name:["Ambedkar Statue","అంబేడ్కర్ విగ్రహం","ಅಂಬೇಡ್ಕರ್ ಪ್ರತಿಮೆ"],period:2,stay:45,icon:"🗽",query:"125 ft Ambedkar Statue Hyderabad",optional:true},
      {point:[17.41002,78.46998],name:["Telangana Secretariat","తెలంగాణ సచివాలయం","ತೆಲಂಗಾಣ ಸಚಿವಾಲಯ"],period:2,stay:15,icon:"🏛️",optional:true},
      {point:[17.4122,78.47],name:["Martyrs Memorial","అమరవీరుల స్మారకం","ಹುತಾತ್ಮರ ಸ್ಮಾರಕ"],period:2,stay:45,icon:"🕯️",query:"Telangana Martyrs Memorial Hyderabad",optional:true},
      {point:[17.418,78.48],name:["Hussain Sagar · Tank Bund","హుస్సేన్ సాగర్ · ట్యాంక్ బండ్","ಹುಸೇನ್ ಸಾಗರ್ · ಟ್ಯಾಂಕ್ ಬಂಡ್"],period:3,stay:60,icon:"🌊",
        hours:[[480,1320]],hoursFrom:"https://hyderabad.telangana.gov.in/tourist-place/hussain-sagar-lake/",
        note:["Look for the Buddha statue standing in the lake.", "సరస్సు మధ్యలో నిలిచిన బుద్ధ విగ్రహాన్ని చూడండి.", "ಸರೋವರದ ನಡುವೆ ನಿಂತಿರುವ ಬುದ್ಧ ಪ್ರತಿಮೆ ನೋಡಿ."],query:"Tank Bund Hussain Sagar Hyderabad"},
      {point:[17.423,78.462],name:["Necklace Road","నెక్లెస్ రోడ్","ನೆಕ್ಲೆಸ್ ರಸ್ತೆ"],period:3,stay:45,icon:"🌃",optional:true},
    ],
  },
  {
    title:["Sanghi & the movies","సంఘీ మరియు ఫిల్మ్ సిటీ","ಸಂಘಿ ಮತ್ತು ಫಿಲ್ಮ್ ಸಿಟಿ"],
    short:["Cinema","సినిమా","ಸಿನಿಮಾ"],
    tip:["Check the Ramoji entry slot before fixing your Sanghi visit. Confirm any seasonal carnival separately.",
      "సంఘీ సమయం నిర్ణయించే ముందు రామోజీ ప్రవేశ సమయం, కార్నివల్ వివరాలు చూడండి.","ಸಂಘಿ ಭೇಟಿ ನಿಗದಿಪಡಿಸುವ ಮೊದಲು ರಾಮೋಜಿ ಪ್ರವೇಶ ಸಮಯ ಮತ್ತು ಕಾರ್ನಿವಲ್ ವಿವರ ನೋಡಿ."],
    stops:[
      {point:[17.2668,78.6758],name:["Sanghi Temple","సంఘీ ఆలయం","ಸಂಘಿ ದೇವಸ್ಥಾನ"],period:0,stay:60,icon:"🛕",query:"Sanghi Temple Sanghi Nagar Telangana"},
      {point:[17.3118,78.6826],name:["Ramoji Film City","రామోజీ ఫిల్మ్ సిటీ","ರಾಮೋಜಿ ಫಿಲ್ಮ್ ಸಿಟಿ"],period:0,stay:420,icon:"🎬",source:"https://www.ramojifilmcity.com/studio-tour/",ticket:{adult:1350,child:950,onwards:true}},
    ],
  },
  {
    title:["Temple trail","ఆలయ యాత్ర","ದೇವಾಲಯ ಯಾತ್ರೆ"],
    short:["Temples","ఆలయాలు","ದೇಗುಲ"],
    tip:["Leave room for darshan queues. If time runs short, skip Surendrapuri and head to Swarnagiri.",
      "దర్శనానికి సమయం ఉంచండి. ఆలస్యమైతే సురేంద్రపురి వదిలి స్వర్ణగిరికి వెళ్లండి.","ದರ್ಶನಕ್ಕೆ ಸಮಯ ಇಡಿ. ತಡವಾದರೆ ಸುರೇಂದ್ರಪುರಿ ಬಿಟ್ಟು ಸ್ವರ್ಣಗಿರಿಗೆ ಹೋಗಿ."],
    stops:[
      {point:[17.5892,78.9446],name:["Yadadri Temple","యాదాద్రి ఆలయం","ಯಾದಾದ್ರಿ ದೇವಸ್ಥಾನ"],period:0,stay:150,icon:"🛕",query:"Sri Lakshmi Narasimha Swamy Temple Yadagirigutta Telangana"},
      {point:[17.565,78.9444],name:["Surendrapuri","సురేంద్రపురి","ಸುರೇಂದ್ರಪುರಿ"],period:1,stay:120,icon:"🗿",query:"Surendrapuri Yadagirigutta Telangana",optional:true},
      {point:[17.4938,78.851],name:["Swarnagiri Temple","స్వర్ణగిరి ఆలయం","ಸ್ವರ್ಣಗಿರಿ ದೇವಸ್ಥಾನ"],period:2,stay:90,icon:"🛕",query:"Swarnagiri Venkateswara Swamy Temple Bhongir Telangana"},
    ],
  },
  {
    title:["Old City & bazaars","పాతబస్తీ, బజార్లు","ಹಳೆ ನಗರ ಮತ್ತು ಪೇಟೆಗಳು"],
    short:["Markets","బజార్లు","ಪೇಟೆ"],
    tip:["Walk the Charminar area, then shop in Koti. Allow time to collect luggage and reach your return stop.",
      "చార్మినార్ దగ్గర నడిచి, కోఠిలో షాపింగ్ చేయండి. తిరుగు ప్రయాణానికి సమయం ఉంచండి.","ಚಾರ್ಮಿನಾರ್ ಬಳಿ ನಡೆದು, ಕೋಟಿಯಲ್ಲಿ ಖರೀದಿ ಮಾಡಿ. ಹಿಂದಿರುಗಲು ಸಮಯ ಇಡಿ."],
    stops:[
      {point:[17.36163,78.47467],name:["Charminar","చార్మినార్","ಚಾರ್ಮಿನಾರ್"],period:0,stay:60,icon:"🕌",
        note:["149 winding steps lead to the top. The four clocks were added in 1889.", "పైకి 149 మెలికల మెట్లు ఉన్నాయి. నాలుగు గడియారాలు 1889లో పెట్టారు.", "ಮೇಲೆ ಹೋಗಲು 149 ಸುತ್ತು ಮೆಟ್ಟಿಲುಗಳಿವೆ. ನಾಲ್ಕು ಗಡಿಯಾರಗಳನ್ನು 1889ರಲ್ಲಿ ಇಡಲಾಯಿತು."]},
      {point:[17.3606,78.4733],name:["Mecca Masjid","మక్కా మసీదు","ಮಕ್ಕಾ ಮಸೀದಿ"],period:0,stay:30,icon:"🕌"},
      {point:[17.35825,78.4717],name:["Chowmahalla Palace","చౌమహల్లా ప్యాలెస్","ಚೌಮಹಲ್ಲಾ ಅರಮನೆ"],period:0,stay:120,icon:"👑",
        hours:[[600,1020]],hoursFrom:"https://hyderabad.telangana.gov.in/tourist-place/chowmahalla-palace/",
        note:["Four palaces around the southern courtyard, and a clock that still works.", "దక్షిణ ప్రాంగణం చుట్టూ నాలుగు ప్యాలెస్‌లు, ఇప్పటికీ నడిచే గడియారం.", "ದಕ್ಷಿಣ ಅಂಗಳದ ಸುತ್ತ ನಾಲ್ಕು ಅರಮನೆಗಳು, ಇಂದಿಗೂ ನಡೆಯುವ ಗಡಿಯಾರ."],source:"https://www.chowmahalla.in/visit/",ticket:{adult:150,child:50},fridayClosed:true},
      {point:[17.36192,78.47284],name:["Laad Bazaar","లాడ్ బజార్","ಲಾಡ್ ಬಜಾರ್"],period:1,stay:75,icon:"💍"},
      {point:[17.3853,78.4836],name:["Koti · Sultan Bazaar","కోఠి · సుల్తాన్ బజార్","ಕೋಟಿ · ಸುಲ್ತಾನ್ ಬಜಾರ್"],period:1,stay:90,icon:"🛍️",query:"Sultan Bazaar Koti Hyderabad"},
      {point:[17.3845,78.47505],name:["Karachi Bakery","కరాచీ బేకరీ","ಕರಾಚಿ ಬೇಕರಿ"],period:2,stay:30,icon:"🍪",query:"Karachi Bakery Mozamjahi Market Hyderabad",optional:true},
    ],
  },
];
