/* Category banner photos: Commons photos and labelled AI samples, self-hosted as webp under
   public/assets/photos/categories/<file>-480|960.webp. Generic scenes only: no shop names or brand logos, shown with
   a "Sample photo" label so no one takes them for a listed place. Sources and licences: docs/PHOTO_SOURCES.md. */
export type CategoryPhoto = { file: string; alt: string; focus?: string } & (
  | { generated: true; altKn: string }
  | { generated?: false; author: string; licence: string; source: string }
);

export const CATEGORY_PHOTOS: Record<string, CategoryPhoto> = {
  "kirana": { file: "kirana", alt: "Sacks of dried red chillies and pulses in a provision shop", author: "Timothy A. Gonsalves", licence: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Pulses_Red_Chillies_Ooty_Market_Nilgiris_Aug25_A7CR_07122.jpg" },
  "restaurants": { file: "restaurants", alt: "A vegetarian meal served on a banana leaf", author: "Kashmira3091", licence: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Chitpavan_Brahmin_Thali.jpg" },
  "cafes-juice": { file: "cafes-juice", alt: "Tea brewing in a café", author: "Andy Li", licence: "CC0", source: "https://commons.wikimedia.org/wiki/File:Chai_latte_%28before_straining%29_-_ease_2025-08-29.jpg" },
  "bakeries": { file: "bakery-counter", generated: true, alt: "Fresh buns, Black Forest cake slices and golden vegetable puffs", altKn: "ತಾಜಾ ಬನ್‌ಗಳು, ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್ ಕೇಕ್ ತುಂಡುಗಳು ಮತ್ತು ವೆಜ್ ಪಫ್ಸ್" },
  "hospitals": { file: "hospitals", alt: "A doctor checking a patient's blood pressure with a stethoscope", author: "Biswarup Ganguly", licence: "CC BY 3.0", source: "https://commons.wikimedia.org/wiki/File:Blood_Pressure_Check_-_Howrah_-_2015-04-12_7599.JPG" },
  "tuition-preschools": { file: "tuition-preschools", alt: "Young children with slates in a nursery class", author: "Pamathai", licence: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:A_nursery_in_Ambejogai%2C_Maharshtra.jpg" },
  "schools": { file: "schools", alt: "A classroom with benches, school bags and paper bunting", author: "Parvathisri", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:A_class_room.jpg" },
  "home-hardware": { file: "home-hardware", alt: "Knives, sickles and stone grinders at a market stall", author: "Bhaskaranaidu", licence: "Public domain", source: "https://commons.wikimedia.org/wiki/File:Household_articles.JPG" },
  "salons": { file: "salons", alt: "Inside a neighbourhood barber shop", author: "Christopher John SSF from Stroud, NSW, Australia", licence: "CC BY 2.0", source: "https://commons.wikimedia.org/wiki/File:Barbershop_at_Paharganj_%28Friar%27s_Balsam_Flickr%29.jpg" },
  "repairs-services": { file: "tailoring-laundry", generated: true, alt: "Sewing machine, thread and freshly pressed shirts", altKn: "ಹೊಲಿಗೆ ಯಂತ್ರ, ದಾರ ಮತ್ತು ಇಸ್ತ್ರಿ ಮಾಡಿದ ಅಂಗಿಗಳು" },
  "fruit-veg-flowers": { file: "fruit-veg-flowers", alt: "A stall piled with fresh vegetables", author: "Prof. Mohamed Shareef from Mysore", licence: "CC BY-SA 2.0", source: "https://commons.wikimedia.org/wiki/File:Gudalur_fruit_stand%2C_India.jpg" },
  "gyms-yoga": { file: "gyms-yoga", alt: "A group doing yoga in a park", author: "Ramesh lalwani", licence: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:A_group_of_people_performing_Yoga.jpg" },
  "pet-care": { file: "pet-care", alt: "A smiling white Spitz dog", author: "Lakshays", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:A_spitz_dog_born_in_India%2C_raised_in_Canada-_Shows_that_they_are_very_adaptable_to_the_environment-_2013-04-03_11-45.jpg" },
  "parks": { file: "parks", alt: "The bandstand in Cubbon Park, Bengaluru", author: "N. Vivekananthamoorthy", licence: "CC BY 4.0", source: "https://commons.wikimedia.org/wiki/File:Band-Stand-Cubbon-Park-Bengaluru-karnataka-India.jpg" },
  "hotels-lodges": { file: "hotels-lodges", alt: "A neat hotel room with two beds", author: "tshrinivasan", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Hotel_room_at_GRT_Temple_Bay_Resorts%2C_Mahabalipuram.jpeg" },
  "colleges": { file: "colleges", alt: "The main building of the Indian Institute of Science, Bengaluru", author: "Pravega", licence: "CC0", source: "https://commons.wikimedia.org/wiki/File:IISC_Bangalore_01.jpg" },
  "apartments": { file: "apartments", alt: "Apartment towers against the sky", author: "Deepak", licence: "CC BY-SA 2.0 de", source: "https://commons.wikimedia.org/wiki/File:Apartmentingurgaon.JPG" },
  "pharmacies": { file: "pharmacies", alt: "Medicines on pharmacy shelves", author: "Suzchisum", licence: "CC0", source: "https://commons.wikimedia.org/wiki/File:Pharmacy_Products_on_Shelves_in_Chandigarh%2C_India.jpg", focus: "center 40%" },
  "stationery-gifts": { file: "stationery-gifts", alt: "Colour pencils and a sharpener", author: "Andrés Nieto Porras from Palma de Mallorca, España", licence: "CC BY-SA 2.0", source: "https://commons.wikimedia.org/wiki/File:303_365_Experimentos..._%286295747158%29.jpg" },
  "places-of-worship": { file: "places-of-worship", alt: "Marigold garlands hung for offering", author: "Thamizhpparithi Maari", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:A_garland_of_flowers_%28%E0%AE%AE%E0%AE%BE%E0%AE%B2%E0%AF%88%29.jpg" },
  "malls-entertainment": { file: "malls-entertainment", alt: "Inside a shopping mall", author: "Ganesh Mohan T", licence: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:City_centre_mall_Guwahati_02.jpg" },
  "banks-atms": { file: "banks-atms", alt: "Indian rupee coins", author: "Bhaskaranaidu", licence: "Public domain", source: "https://commons.wikimedia.org/wiki/File:11_types_of_coins.JPG" },
  "transport-stops": { file: "transport-stops", alt: "A Namma Metro train on its viaduct", author: "Sherwin1995", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Bangaloreee_metero.jpg" },
  "auto-repair": { file: "auto-repair", alt: "Stacked tyres at a roadside tyre shop", author: "Superbmust", licence: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Tire_shop_by_the_highway%2C_Tamil_Nadu.jpg" },
};
