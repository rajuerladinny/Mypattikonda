import type { Text } from "./types";

/* The family trips, in one place: the Trips page, the home page and Places to visit all read this list.
   A new trip also needs its planner (Journey.tsx), its address (App.tsx) and its lines in seo.py. */
export const TRIP_LIST: { slug: string; days: number; name: Text; title: Text; places: Text }[] = [
  { slug: "hyderabad", days: 4, name: ["Hyderabad", "హైదరాబాద్", "ಹೈದರಾಬಾದ್"],
    title: ["Four days in Hyderabad", "హైదరాబాద్‌లో నాలుగు రోజులు", "ಹೈದರಾಬಾದ್‌ನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
    places: ["Golconda Fort · Ramoji Film City · Yadadri · Charminar", "గోల్కొండ కోట · రామోజీ ఫిల్మ్ సిటీ · యాదాద్రి · చార్మినార్", "ಗೋಲ್ಕೊಂಡ ಕೋಟೆ · ರಾಮೋಜಿ ಫಿಲ್ಮ್ ಸಿಟಿ · ಯಾದಾದ್ರಿ · ಚಾರ್ಮಿನಾರ್"] },
  { slug: "visakhapatnam", days: 4, name: ["Visakhapatnam", "విశాఖపట్నం", "ವಿಶಾಖಪಟ್ಟಣ"],
    title: ["Four days in Visakhapatnam and Araku", "విశాఖపట్నం, అరకులో నాలుగు రోజులు", "ವಿಶಾಖಪಟ್ಟಣ ಮತ್ತು ಅರಕುನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
    places: ["RK Beach · Simhachalam · Bheemili · Borra Caves", "ఆర్కే బీచ్ · సింహాచలం · భీమిలి · బొర్రా గుహలు", "ಆರ್‌ಕೆ ಬೀಚ್ · ಸಿಂಹಾಚಲಂ · ಭೀಮಿಲಿ · ಬೊರ್ರಾ ಗುಹೆಗಳು"] },
  { slug: "bengaluru", days: 4, name: ["Bengaluru", "బెంగళూరు", "ಬೆಂಗಳೂರು"],
    title: ["Four days in Bengaluru and Mysuru", "బెంగళూరు, మైసూరులో నాలుగు రోజులు", "ಬೆಂಗಳೂರು ಮತ್ತು ಮೈಸೂರಿನಲ್ಲಿ ನಾಲ್ಕು ದಿನಗಳು"],
    places: ["Lalbagh · Bannerghatta zoo · Nandi Hills · Mysore Palace", "లాల్‌బాగ్ · బన్నేరుఘట్ట జూ · నంది కొండలు · మైసూరు ప్యాలెస్", "ಲಾಲ್‌ಬಾಗ್ · ಬನ್ನೇರುಘಟ್ಟ ಮೃಗಾಲಯ · ನಂದಿ ಬೆಟ್ಟ · ಮೈಸೂರು ಅರಮನೆ"] },
  { slug: "vijayawada", days: 3, name: ["Vijayawada", "విజయవాడ", "ವಿಜಯವಾಡ"],
    title: ["Three days in Vijayawada and Amaravati", "విజయవాడ, అమరావతిలో మూడు రోజులు", "ವಿಜಯವಾಡ ಮತ್ತು ಅಮರಾವತಿಯಲ್ಲಿ ಮೂರು ದಿನಗಳು"],
    places: ["Durga temple · Prakasam Barrage · Amaravati · Kondapalli", "దుర్గ ఆలయం · ప్రకాశం బ్యారేజీ · అమరావతి · కొండపల్లి", "ದುರ್ಗಾ ದೇವಸ್ಥಾನ · ಪ್ರಕಾಶಂ ಬ್ಯಾರೇಜ್ · ಅಮರಾವತಿ · ಕೊಂಡಪಲ್ಲಿ"] },
];
