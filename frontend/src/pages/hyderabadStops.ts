export type Text = [string,string,string];
type Stop = {
  name: Text;
  period: number;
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
      {name:["Golconda Fort","గోల్కొండ కోట","ಗೋಲ್ಕೊಂಡ ಕೋಟೆ"],period:0},
      {name:["Durgam Cheruvu","దుర్గం చెరువు","ದುರ್ಗಂ ಚೆರುವು"],period:0,optional:true},
      {name:["Jagannath Temple","జగన్నాథ ఆలయం","ಜಗನ್ನಾಥ ದೇವಸ್ಥಾನ"],period:1,query:"Jagannath Temple Banjara Hills Hyderabad",optional:true},
      {name:["Birla Mandir","బిర్లా మందిర్","ಬಿರ್ಲಾ ಮಂದಿರ"],period:2},
      {name:["NTR Gardens","ఎన్టీఆర్ గార్డెన్స్","ಎನ್‌ಟಿಆರ್ ಗಾರ್ಡನ್ಸ್"],period:2,optional:true},
      {name:["Lake Front Park","లేక్ ఫ్రంట్ పార్క్","ಲೇಕ್ ಫ್ರಂಟ್ ಪಾರ್ಕ್"],period:2,query:"Lake Front Park Necklace Road Hyderabad"},
      {name:["Lumbini Park · Boating","లుంబినీ పార్క్ · బోటింగ్","ಲುಂಬಿನಿ ಪಾರ್ಕ್ · ಬೋಟಿಂಗ್"],period:2,query:"Lumbini Park Hyderabad",optional:true},
      {name:["Ambedkar Statue","అంబేడ్కర్ విగ్రహం","ಅಂಬೇಡ್ಕರ್ ಪ್ರತಿಮೆ"],period:2,query:"125 ft Ambedkar Statue Hyderabad",optional:true},
      {name:["Telangana Secretariat","తెలంగాణ సచివాలయం","ತೆಲಂಗಾಣ ಸಚಿವಾಲಯ"],period:2,optional:true},
      {name:["Martyrs Memorial","అమరవీరుల స్మారకం","ಹುತಾತ್ಮರ ಸ್ಮಾರಕ"],period:2,query:"Telangana Martyrs Memorial Hyderabad",optional:true},
      {name:["Hussain Sagar · Tank Bund","హుస్సేన్ సాగర్ · ట్యాంక్ బండ్","ಹುಸೇನ್ ಸಾಗರ್ · ಟ್ಯಾಂಕ್ ಬಂಡ್"],period:3,query:"Tank Bund Hussain Sagar Hyderabad"},
      {name:["Necklace Road","నెక్లెస్ రోడ్","ನೆಕ್ಲೆಸ್ ರಸ್ತೆ"],period:3,optional:true},
    ],
  },
  {
    title:["Sanghi & the movies","సంఘీ మరియు ఫిల్మ్ సిటీ","ಸಂಘಿ ಮತ್ತು ಫಿಲ್ಮ್ ಸಿಟಿ"],
    short:["Cinema","సినిమా","ಸಿನಿಮಾ"],
    tip:["Check the Ramoji entry slot before fixing your Sanghi visit. Confirm any seasonal carnival separately.",
      "సంఘీ సమయం నిర్ణయించే ముందు రామోజీ ప్రవేశ సమయం, కార్నివల్ వివరాలు చూడండి.","ಸಂಘಿ ಭೇಟಿ ನಿಗದಿಪಡಿಸುವ ಮೊದಲು ರಾಮೋಜಿ ಪ್ರವೇಶ ಸಮಯ ಮತ್ತು ಕಾರ್ನಿವಲ್ ವಿವರ ನೋಡಿ."],
    stops:[
      {name:["Sanghi Temple","సంఘీ ఆలయం","ಸಂಘಿ ದೇವಸ್ಥಾನ"],period:0,query:"Sanghi Temple Sanghi Nagar Telangana"},
      {name:["Ramoji Film City","రామోజీ ఫిల్మ్ సిటీ","ರಾಮೋಜಿ ಫಿಲ್ಮ್ ಸಿಟಿ"],period:0,source:"https://www.ramojifilmcity.com/"},
    ],
  },
  {
    title:["Temple trail","ఆలయ యాత్ర","ದೇವಾಲಯ ಯಾತ್ರೆ"],
    short:["Temples","ఆలయాలు","ದೇಗುಲ"],
    tip:["Leave room for darshan queues. If time runs short, skip Surendrapuri and head to Swarnagiri.",
      "దర్శనానికి సమయం ఉంచండి. ఆలస్యమైతే సురేంద్రపురి వదిలి స్వర్ణగిరికి వెళ్లండి.","ದರ್ಶನಕ್ಕೆ ಸಮಯ ಇಡಿ. ತಡವಾದರೆ ಸುರೇಂದ್ರಪುರಿ ಬಿಟ್ಟು ಸ್ವರ್ಣಗಿರಿಗೆ ಹೋಗಿ."],
    stops:[
      {name:["Yadadri Temple","యాదాద్రి ఆలయం","ಯಾದಾದ್ರಿ ದೇವಸ್ಥಾನ"],period:0,query:"Sri Lakshmi Narasimha Swamy Temple Yadagirigutta Telangana"},
      {name:["Surendrapuri","సురేంద్రపురి","ಸುರೇಂದ್ರಪುರಿ"],period:1,query:"Surendrapuri Yadagirigutta Telangana",optional:true},
      {name:["Swarnagiri Temple","స్వర్ణగిరి ఆలయం","ಸ್ವರ್ಣಗಿರಿ ದೇವಸ್ಥಾನ"],period:2,query:"Swarnagiri Venkateswara Swamy Temple Bhongir Telangana"},
    ],
  },
  {
    title:["Old City & bazaars","పాతబస్తీ, బజార్లు","ಹಳೆ ನಗರ ಮತ್ತು ಪೇಟೆಗಳು"],
    short:["Markets","బజార్లు","ಪೇಟೆ"],
    tip:["Walk the Charminar area, then shop in Koti. Allow time to collect luggage and reach your return stop.",
      "చార్మినార్ దగ్గర నడిచి, కోఠిలో షాపింగ్ చేయండి. తిరుగు ప్రయాణానికి సమయం ఉంచండి.","ಚಾರ್ಮಿನಾರ್ ಬಳಿ ನಡೆದು, ಕೋಟಿಯಲ್ಲಿ ಖರೀದಿ ಮಾಡಿ. ಹಿಂದಿರುಗಲು ಸಮಯ ಇಡಿ."],
    stops:[
      {name:["Charminar","చార్మినార్","ಚಾರ್ಮಿನಾರ್"],period:0},
      {name:["Mecca Masjid","మక్కా మసీదు","ಮಕ್ಕಾ ಮಸೀದಿ"],period:0},
      {name:["Chowmahalla Palace","చౌమహల్లా ప్యాలెస్","ಚೌಮಹಲ್ಲಾ ಅರಮನೆ"],period:0,source:"https://www.chowmahalla.in/visit/",fridayClosed:true},
      {name:["Laad Bazaar","లాడ్ బజార్","ಲಾಡ್ ಬಜಾರ್"],period:1},
      {name:["Koti · Sultan Bazaar","కోఠి · సుల్తాన్ బజార్","ಕೋಟಿ · ಸುಲ್ತಾನ್ ಬಜಾರ್"],period:1,query:"Sultan Bazaar Koti Hyderabad"},
      {name:["Karachi Bakery","కరాచీ బేకరీ","ಕರಾಚಿ ಬೇಕರಿ"],period:2,query:"Karachi Bakery Mozamjahi Market Hyderabad",optional:true},
    ],
  },
];
