import type { T3 } from "./useT3";

/** What people look for on the Shops page: icon, colour behind it, and its name (English, Telugu, Kannada). */
export const SHOP_KINDS: Record<string, { icon: string; tint: string; name: T3 }> = {
  kirana: { icon: "🛒", tint: "#fff1d6", name: ["Groceries", "కిరాణా", "ದಿನಸಿ"] },
  restaurants: { icon: "🍛", tint: "#ffe6dc", name: ["Restaurants", "హోటళ్లు", "ಹೋಟೆಲ್‌ಗಳು"] },
  pharmacies: { icon: "💊", tint: "#e0f3f4", name: ["Medical shops", "మందుల షాపులు", "ಔಷಧ ಅಂಗಡಿಗಳು"] },
  bakeries: { icon: "🍰", tint: "#fde4ee", name: ["Bakeries", "బేకరీలు", "ಬೇಕರಿಗಳು"] },
  "home-hardware": { icon: "🔨", tint: "#e7eef8", name: ["Hardware, furniture", "హార్డ్‌వేర్, ఫర్నిచర్", "ಹಾರ್ಡ್‌ವೇರ್, ಫರ್ನಿಚರ್"] },
  "stationery-gifts": { icon: "🎁", tint: "#eee6fb", name: ["Stationery, gifts", "స్టేషనరీ, గిఫ్ట్‌లు", "ಸ್ಟೇಷನರಿ, ಉಡುಗೊರೆ"] },
  "cafes-juice": { icon: "☕", tint: "#efe6dc", name: ["Tea, coffee, juice", "టీ, కాఫీ, జ్యూస్", "ಚಹಾ, ಕಾಫಿ, ಜ್ಯೂಸ್"] },
  "fruit-veg-flowers": { icon: "🥬", tint: "#e3f5e0", name: ["Fruit and vegetables", "పండ్లు, కూరగాయలు", "ಹಣ್ಣು, ತರಕಾರಿ"] },
  "hotels-lodges": { icon: "🛏️", tint: "#fff1d6", name: ["Hotels to stay", "లాడ్జీలు (బస)", "ವಸತಿ ಗೃಹಗಳು"] },
  "petrol-bunks": { icon: "⛽", tint: "#ffe9e0", name: ["Petrol bunks", "పెట్రోల్ బంకులు", "ಪೆಟ್ರೋಲ್ ಬಂಕ್‌ಗಳು"] },
};

/** The list of one kind: petrol bunks are on the Services page, the rest on this one. */
export const kindPath = (category: string) => (category === "petrol-bunks" ? "/services?kind=petrol-bunks" : `/shops?category=${category}`);
