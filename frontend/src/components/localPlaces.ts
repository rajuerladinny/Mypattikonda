import { rowsOf } from "./areaData";

// Places, health and resident-reported entries: see data/places/kodigehalli.json (list "places").
export const localPlaces = rowsOf("places");

export const placeGroups={
  "apartments":["Apartments","ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು","అపార్ట్‌మెంట్లు","apartment society layout flats"],
  "home-hardware":["Home & hardware","ಮನೆ ಮತ್ತು ಹಾರ್ಡ್‌ವೇರ್","ఇల్లు, హార్డ్‌వేర్","hardware tiles curtains curtain rods mosquito mesh furniture interiors lights lighting decoration"],
  "stationery-gifts":["Gifts & stationery","ಉಡುಗೊರೆ ಮತ್ತು ಲೇಖನ ಸಾಮಗ್ರಿ","బహుమతులు","gift stationery fancy"],
  "hotels-lodges":["Hotels & stays","ಹೋಟೆಲ್‌ಗಳು","హోటళ్లు","hotel lodge stay rooms"],
  "places-of-worship":["Places of worship","ಪ್ರಾರ್ಥನಾ ಸ್ಥಳಗಳು","ప్రార్థనా స్థలాలు","worship"],
  "malls-entertainment":["Malls","ಮಾಲ್‌ಗಳು","మాల్స్","mall shopping plaza"],
  "hospitals":["Clinics & hospitals","ಆಸ್ಪತ್ರೆಗಳು","ఆసుపత్రులు","health medical"],
  "banks-atms":["Banks & ATMs","ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂ","బ్యాంకులు","bank ATM"],
  "gyms-yoga":["Fitness & yoga","ಜಿಮ್ ಮತ್ತು ಯೋಗ","జిమ్ యోగా","fitness"],
  "pet-care":["Pet care","ಸಾಕುಪ್ರಾಣಿ ಆರೈಕೆ","పెంపుడు జంతువులు","pets grooming boarding"],
  "transport-stops":["Bus, metro & rail","ಸಾರಿಗೆ ನಿಲ್ದಾಣಗಳು","రవాణా","transport station stops"],
  "parks":["Parks","ಉದ್ಯಾನಗಳು","పార్కులు","park garden lake"],
};

export const placeLabels={
  apartment:["Apartment","ಅಪಾರ್ಟ್‌ಮೆಂಟ್"],
  layout:["Layout","ಬಡಾವಣೆ"],
  gift:["Gift shop","ಉಡುಗೊರೆ"],
  stationery:["Stationery","ಲೇಖನ ಸಾಮಗ್ರಿ"],
  lighting:["Lights & decoration","ದೀಪ ಮತ್ತು ಅಲಂಕಾರ"],
  hardware:["Hardware","ಹಾರ್ಡ್‌ವೇರ್"],
  electrical:["Electricals","ಎಲೆಕ್ಟ್ರಿಕಲ್ಸ್"],
  furniture:["Furniture & interiors","ಪೀಠೋಪಕರಣ ಮತ್ತು ಒಳಾಂಗಣ"],
  hotel:["Hotel","ಹೋಟೆಲ್"],
  stay:["Serviced stay","ವಸತಿ"],
  temple:["Temple","ದೇವಾಲಯ"],
  mosque:["Mosque","ಮಸೀದಿ"],
  church:["Church","ಚರ್ಚ್"],
  mall:["Shopping centre","ಮಾಲ್"],
  clinic:["Clinic","ಚಿಕಿತ್ಸಾಲಯ"],
  hospital:["Hospital","ಆಸ್ಪತ್ರೆ"],
  dental:["Dentist","ದಂತ ವೈದ್ಯರು"],
  physio:["Physiotherapy","ಫಿಸಿಯೋಥೆರಪಿ"],
  lab:["Diagnostic lab","ರೋಗನಿರ್ಣಯ ಕೇಂದ್ರ"],
  bank:["Bank","ಬ್ಯಾಂಕ್"],
  atm:["ATM","ಎಟಿಎಂ"],
  gym:["Gym","ಜಿಮ್"],
  yoga:["Yoga","ಯೋಗ"],
  boarding:["Pet boarding","ಸಾಕುಪ್ರಾಣಿ ವಸತಿ"],
  grooming:["Pet grooming","ಸಾಕುಪ್ರಾಣಿ ಆರೈಕೆ"],
  bus:["Bus stop","ಬಸ್ ನಿಲ್ದಾಣ"],
  metro:["Metro","ಮೆಟ್ರೋ"],
  rail:["Railway station","ರೈಲು ನಿಲ್ದಾಣ"],
  park:["Park","ಉದ್ಯಾನ"],
};

export const placePaths={
  "apartments":"M5 21V3h14v18M3 21h18M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-5h4v5",
  "stationery-gifts":"M3 9h18v4H3zM5 13v8h14v-8M12 21V9q-9-1-6-5 4-3 6 5 2-8 6-5 3 4-6 5",
  "hotels-lodges":"M3 5v16m18 0v-9q0-3-3-3h-6v7M3 16h18M9 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  "places-of-worship":"M3 10l9-6 9 6M5 10v11h14V10M10 21v-7h4v7",
  "malls-entertainment":"M4 8h16l1 13H3zM9 10V6a3 3 0 0 1 6 0v4",
  "hospitals":"M4 4h16v16H4zM12 8v8m-4-4h8",
  "banks-atms":"M2 9l10-6 10 6H2M5 12v6m7-6v6m7-6v6M3 21h18",
  "gyms-yoga":"M2 10v4m3-7v10m14-10v10m3-7v4M5 12h14",
  "pet-care":"M7 13q5-7 10 0t-5 7Q2 20 7 13M4 8v1m5-5v2m6-2v2m5 2v1",
  "transport-stops":"M5 18V6q0-3 7-3t7 3v12H5M5 12h14M8 15h1m6 0h1M7 18v3m10-3v3",
  "parks":"M12 21v-6m-7 6h14M12 3q-4 0-5 5-8 8 5 8t5-8q-1-5-5-5",
};
