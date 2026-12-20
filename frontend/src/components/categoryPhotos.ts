// Self-hosted AI samples for the directory. Each banner has 480px and 960px WebP versions.
export type CategoryPhoto = { file: string; alt: string; altKn: string };

export const CATEGORY_PHOTOS: Record<string, CategoryPhoto> = {
  "kirana": { file: "kirana-sample", alt: "Grocery shelves and containers of grains and pulses", altKn: "ದಿನಸಿ ಅಂಗಡಿಯ ಕಪಾಟುಗಳು ಮತ್ತು ಧಾನ್ಯಗಳ ಡಬ್ಬಿಗಳು" },
  "restaurants": { file: "restaurants-sample", alt: "Masala dosa with sambar and chutney", altKn: "ಸಾಂಬಾರ್ ಮತ್ತು ಚಟ್ನಿಯೊಂದಿಗೆ ಮಸಾಲೆ ದೋಸೆ" },
  "cafes-juice": { file: "cafes-juice-sample", alt: "Filter coffee and fresh fruit juices", altKn: "ಫಿಲ್ಟರ್ ಕಾಫಿ ಮತ್ತು ತಾಜಾ ಹಣ್ಣಿನ ರಸಗಳು" },
  "bakeries": { file: "bakery-counter", alt: "Fresh buns, Black Forest cake slices and golden vegetable puffs", altKn: "ತಾಜಾ ಬನ್‌ಗಳು, ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್ ಕೇಕ್ ತುಂಡುಗಳು ಮತ್ತು ವೆಜ್ ಪಫ್ಸ್" },
  "hospitals": { file: "hospitals-sample", alt: "Hospital reception and waiting area", altKn: "ಆಸ್ಪತ್ರೆಯ ಸ್ವಾಗತ ವಿಭಾಗ ಮತ್ತು ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿ" },
  "tuition-preschools": { file: "tuition-preschools-sample", alt: "Preschool classroom with colourful furniture and toys", altKn: "ಬಣ್ಣಬಣ್ಣದ ಪೀಠೋಪಕರಣಗಳು ಮತ್ತು ಆಟಿಕೆಗಳಿರುವ ಪೂರ್ವಪ್ರಾಥಮಿಕ ತರಗತಿ" },
  "schools": { file: "schools-sample", alt: "School desks facing a chalkboard", altKn: "ಕಪ್ಪು ಹಲಗೆಯ ಎದುರು ಶಾಲೆಯ ಮೇಜುಗಳು" },
  "home-hardware": { file: "hardware-shop", alt: "Hand tools on display in a hardware shop", altKn: "ಹಾರ್ಡ್‌ವೇರ್ ಅಂಗಡಿಯಲ್ಲಿ ಜೋಡಿಸಿರುವ ಕೈ ಉಪಕರಣಗಳು" },
  "salons": { file: "salon-studio", alt: "Salon styling chairs and mirrors", altKn: "ಸಲೂನ್ ಕುರ್ಚಿಗಳು ಮತ್ತು ಕನ್ನಡಿಗಳು" },
  "repairs-services": { file: "tailoring-laundry", alt: "Sewing machine, thread and freshly pressed shirts", altKn: "ಹೊಲಿಗೆ ಯಂತ್ರ, ದಾರ ಮತ್ತು ಇಸ್ತ್ರಿ ಮಾಡಿದ ಅಂಗಿಗಳು" },
  "fruit-veg-flowers": { file: "fruit-veg-flowers-sample", alt: "Fresh fruit, vegetables and flowers at a market", altKn: "ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ತಾಜಾ ಹಣ್ಣುಗಳು, ತರಕಾರಿಗಳು ಮತ್ತು ಹೂವುಗಳು" },
  "gyms-yoga": { file: "gyms-yoga-sample", alt: "Dumbbells and yoga mats in a fitness studio", altKn: "ವ್ಯಾಯಾಮ ಶಾಲೆಯಲ್ಲಿ ಡಂಬೆಲ್‌ಗಳು ಮತ್ತು ಯೋಗ ಮ್ಯಾಟ್‌ಗಳು" },
  "pet-care": { file: "pet-care-sample", alt: "A dog and a cat sitting together", altKn: "ಒಟ್ಟಿಗೆ ಕುಳಿತಿರುವ ನಾಯಿ ಮತ್ತು ಬೆಕ್ಕು" },
  "parks": { file: "parks-sample", alt: "A shaded park path beside a lake", altKn: "ಕೆರೆ ಪಕ್ಕದ ಉದ್ಯಾನದಲ್ಲಿ ನೆರಳಿನ ಕಾಲುದಾರಿ" },
  "hotels-lodges": { file: "hotels-lodges-sample", alt: "Hotel room with a neatly made bed", altKn: "ಅಚ್ಚುಕಟ್ಟಾದ ಹಾಸಿಗೆಯಿರುವ ಹೋಟೆಲ್ ಕೊಠಡಿ" },
  "colleges": { file: "colleges-sample", alt: "College campus with trees and a lawn", altKn: "ಮರಗಳು ಮತ್ತು ಹುಲ್ಲುಹಾಸಿನೊಂದಿಗೆ ಕಾಲೇಜು ಆವರಣ" },
  "apartments": { file: "apartments-sample", alt: "Apartment buildings overlooking a garden", altKn: "ಉದ್ಯಾನದ ಸುತ್ತಲಿನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಕಟ್ಟಡಗಳು" },
  "pharmacies": { file: "pharmacies-sample", alt: "Pharmacy counter and shelves of medicines", altKn: "ಔಷಧ ಅಂಗಡಿಯ ಕೌಂಟರ್ ಮತ್ತು ಔಷಧಗಳ ಕಪಾಟುಗಳು" },
  "stationery-gifts": { file: "stationery-gifts-sample", alt: "Coloured pencils, notebooks and wrapped gifts", altKn: "ಬಣ್ಣದ ಪೆನ್ಸಿಲ್‌ಗಳು, ನೋಟ್‌ಬುಕ್‌ಗಳು ಮತ್ತು ಉಡುಗೊರೆಗಳು" },
  "places-of-worship": { file: "places-of-worship-sample", alt: "Lit brass lamps and marigold garlands", altKn: "ಬೆಳಗಿದ ಹಿತ್ತಾಳೆ ದೀಪಗಳು ಮತ್ತು ಚೆಂಡು ಹೂವಿನ ಹಾರಗಳು" },
  "malls-entertainment": { file: "malls-entertainment-sample", alt: "Shopping mall with escalators and storefronts", altKn: "ಎಸ್ಕಲೇಟರ್‌ಗಳು ಮತ್ತು ಅಂಗಡಿಗಳಿರುವ ಶಾಪಿಂಗ್ ಮಾಲ್" },
  "banks-atms": { file: "banks-atms-sample", alt: "ATMs in a bank lobby", altKn: "ಬ್ಯಾಂಕಿನಲ್ಲಿರುವ ಎಟಿಎಂ ಯಂತ್ರಗಳು" },
  "transport-stops": { file: "transport-stops-sample", alt: "A city bus and an auto rickshaw near a bus stop", altKn: "ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ ನಗರ ಬಸ್ ಮತ್ತು ಆಟೋ ರಿಕ್ಷಾ" },
  "auto-repair": { file: "auto-repair-sample", alt: "Car with an open bonnet in a repair workshop", altKn: "ದುರಸ್ತಿ ಕೇಂದ್ರದಲ್ಲಿ ಬಾನೆಟ್ ತೆರೆದಿರುವ ಕಾರು" },
};
