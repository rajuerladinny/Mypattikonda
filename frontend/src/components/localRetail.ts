import { localPlaces } from "./localPlaces";
import { isEducation, localEducation } from "./localEducation";

// Public map references checked 2026-12-13. Bands are approximate upper distances
// from the Sowmya Sankalp pin. No entrance coordinates, hours or contacts.
// "lat"/"lon", where present, are OpenStreetMap feature positions (© OpenStreetMap contributors,
// ODbL) for a feature with exactly the same name inside the expected band; used only to
// re-measure distances from the apartment a resident picks. Never copied from Google.
// "src":"overture" marks positions from Overture Maps Places (release 2026-11-18, CDLA-Permissive-2.0),
// used only where the name matched exactly inside the expected distance band.
// "src":"estimate" marks a position worked out from the address (OpenStreetMap street or locality,
// or a listed landmark) and the distance band, kept only when accurate to about 210 m.
export const localRetail = [
  {"name":"Kaveri Provision Store","category":"kirana","area":"Kodigehalli Main Road","band":100,"type":"dairy","id":"ChIJHzz7gF8RrjsRWqB2fPIMgJo"},
  {"name":"Ashu’s Cakes and Bakes","category":"bakeries","area":"Midtown Raaga","band":100,"type":"cakes","id":"ChIJ9YYggnQRrjsR8Xwkkm9SY7s","lat":13.00493,"lon":77.73052,"src":"estimate"},
  {"name":"Cake Lane","category":"bakeries","area":"GTR Avenue · Sowmya Sankalp","band":100,"type":"cakes","id":"ChIJN4u_HCARrjsRt8fFvnWI8G8"},
  {"name":"Balaji Milk Parlour","category":"kirana","area":"Kodigehalli Main Road","band":100,"type":"dairy","id":"ChIJu96-FaoRrjsRjSu5T9JKxIM"},
  {"name":"Manjushree Bakery & Condiments","category":"bakeries","area":"Kodigehalli Main Road","band":100,"type":"bakery","id":"ChIJJ-wmtMURrjsRGBVHpk_Y1UA"},
  {"name":"The Elegant Unisex Salon","category":"salons","area":"GTR Avenue · Green Avenue Layout","band":100,"type":"salon","id":"ChIJ7wqD5GoRrjsRIL4LIWC-S1Y"},
  {"name":"Steamy Delights Momo Corner","category":"restaurants","area":"Kodigehalli Main Road","band":100,"type":"snacks","id":"ChIJ99zfGQARrjsR8qQHH26jpDw"},
  {"name":"Mr. Reddy’s Foodplaza","category":"restaurants","area":"GTR Complex · Q-Mart","band":100,"type":"court","id":"ChIJb_UrcywRrjsR3LdCgz1anEI"},
  {"name":"Kaveri Vaibhav Pure Veg","category":"restaurants","area":"Kodigehalli · Kadugodi","band":100,"type":"restaurant","id":"ChIJmYy90ZkRrjsRyOw_qwy6yfM"},
  {"name":"AS Bike Service Centre","category":"auto-repair","area":"Chinnappa Layout · Midtown Raaga","band":100,"type":"bike","id":"ChIJ8-G-FgARrjsRd4xZsZyEYoI","lat":13.00493,"lon":77.73052,"src":"estimate"},
  {"name":"Yumm Healthy Bites","category":"bakeries","area":"Candeur Sunshine","band":250,"type":"wholesale","id":"ChIJq0VWQAARrjsRShmkTnXLV6U"},
  {"name":"Smartee’s Pure Bites","category":"bakeries","area":"Sri Balaji White Woods","band":250,"type":"bakery","id":"ChIJffxybjoRrjsRMONxgYKquZM"},
  {"name":"Cakeism Homemade","category":"bakeries","area":"Sri Balaji White Woods","band":250,"type":"home","id":"ChIJT3vIxnYRrjsRTu_mjcODDIw"},
  {"name":"Aspire Mini Mart","category":"kirana","area":"Kurudusonnehalli Main Road","band":250,"type":"grocery","id":"ChIJg49pAqsRrjsRSQSwYu5c6VQ"},
  {"name":"Vinayaka Store","category":"kirana","area":"3rd Cross Road · Kodigehalli","band":250,"type":"grocery","id":"ChIJWwT5jBgRrjsR2238xlEKX8w"},
  {"name":"Life Plus Pharma","category":"pharmacies","area":"Sadaramangala Road · Manjunatha Layout","band":250,"type":"pharmacy","id":"ChIJg3P-nRkRrjsRKGhsLgip3I0"},
  {"name":"Stylize Unisex Salon","category":"salons","area":"Opposite Sri Balaji White Woods","band":250,"type":"salon","id":"ChIJxd67n74RrjsR8NUhZMyavho","lat":13.00533,"lon":77.72961,"src":"overture"},
  {"name":"Studio 8 Unisex Salon","category":"salons","area":"Sri Swastik Plaza","band":250,"type":"salon","id":"ChIJYdqXXK4RrjsRu2lPNlQAylw"},
  {"name":"Rahman Bhai Biryani House","category":"restaurants","area":"Anjanadri Layout","band":250,"type":"cloud","id":"ChIJuz02l8cRrjsRF091TGfMiIA"},
  {"name":"Hyderabad Foods","category":"restaurants","area":"Sri Balaji White Woods entrance","band":250,"type":"restaurant","id":"ChIJ0a6pawARrjsRCrUSVxJU-Sw"},
  {"name":"Domino’s Pizza","category":"restaurants","area":"Vriddhi · Kodigehalli","band":250,"type":"pizza","id":"ChIJX8cGDwARrjsRYW1YrpEwz9I"},
  {"name":"Destiny Food Court","category":"restaurants","area":"Kodigehalli","band":250,"type":"court","id":"ChIJq4m3OwARrjsRL4qpQRfdKhs"},
  {"name":"Spoon of Spices Restaurant","category":"restaurants","area":"Kodigehalli","band":250,"type":"restaurant","id":"ChIJf1m5MQcRrjsRzOF7uwrsnqU"},
  {"name":"Singam Irani Cafe","category":"cafes-juice","area":"Opposite Sri Balaji White Woods","band":250,"type":"tea","id":"ChIJ7ZtoEwARrjsRIaEyWGjTF4E"},
  {"name":"Super Chai Club","category":"cafes-juice","area":"Sri Swastik Plaza","band":250,"type":"cafe","id":"ChIJnzSoPmoRrjsRkFUuroE8xR4"},
  {"name":"DS Motors","category":"auto-repair","area":"3rd Cross · Kodigehalli","band":250,"type":"mechanic","id":"ChIJjVXiKQARrjsRdttmUk5Xpw4"},
  {"name":"Fresh Zone Farms","category":"kirana","area":"Sri Balaji White Woods","band":500,"type":"general","id":"ChIJozhbBwARrjsRt-KqoAQvNSo"},
  {"name":"Sri Sadguru Provision Store","category":"kirana","area":"Kaveri Layout","band":500,"type":"grocery","id":"ChIJbxklbbERrjsRlzR4V0HLBWY"},
  {"name":"ValueBasket","category":"kirana","area":"Shakti Layout","band":500,"type":"supermarket","id":"ChIJafkNiLMRrjsR592ouON3ufs"},
  {"name":"R M Green Choice","category":"kirana","area":"Kodigehalli Main Road","band":500,"type":"grocery","id":"ChIJU2IAi6kRrjsRcnxIvDmmPKs"},
  {"name":"Kavery Bakery","category":"bakeries","area":"Bhadrappa Layout","band":500,"type":"bakery","id":"ChIJQUr0kMYRrjsR56X61fVzdLs"},
  {"name":"Daily Fresh Fruits & Vegetables","category":"fruit-veg-flowers","area":"Kurudusonnehalli Main Road","band":500,"type":"produce","id":"ChIJ9XPGPwARrjsR8UbOJ6hDDoc"},
  {"name":"Nandini Milk Parlour","category":"kirana","area":"Balaji Layout","band":500,"type":"dairy","id":"ChIJFzvoIwARrjsRTxIdGhQ5s9o"},
  {"name":"Giridhari General Store","category":"kirana","area":"Kodigehalli Main Road","band":500,"type":"grocery","id":"ChIJQzhpjc4RrjsR3XwXidcdgFo"},
  {"name":"Ginni’s Bake Studio","category":"bakeries","area":"Sadaramangala Main Road","band":500,"type":"home","id":"ChIJdX9WopcRrjsRpIkKa0EtbIY"},
  {"name":"Arun Bakery","category":"bakeries","area":"Kaveri Layout","band":500,"type":"bakery","id":"ChIJS5Eg4MURrjsROmUmPRqWAt8"},
  {"name":"Just Cakes","category":"bakeries","area":"Anugraha Layout","band":500,"type":"cakes","id":"ChIJ62Y_dOwRrjsR0OdJQSBYTsQ"},
  {"name":"Sri Balaji Supermarket","category":"kirana","area":"Kodigehalli · Kadugodi","band":500,"type":"grocery","id":"ChIJ20fyRgARrjsRC0roSnl9YBQ"},
  {"name":"Coorg Bakery and Sweets","category":"bakeries","area":"Kaveri Layout","band":500,"type":"bakery","id":"ChIJl0-cncYRrjsRU7wJqPwDcig"},
  {"name":"Nandini Milk Parlour","category":"kirana","area":"Green Meadows · Kaveri Layout","band":500,"type":"dairy","id":"ChIJcczdVRkRrjsRW21azWXPbYk"},
  {"name":"Om Shakthi Provision Store","category":"fruit-veg-flowers","area":"Opposite Cauvery Bakery · Kodigehalli","band":500,"type":"produce","id":"ChIJ-YgNEuIRrjsRkGuagilXjBM"},
  {"name":"Maruthi General Store","category":"kirana","area":"Kodigehalli","band":500,"type":"general","id":"ChIJU478l8YRrjsRcUjDRbLf7-0"},
  {"name":"AS Fresh Choice","category":"fruit-veg-flowers","area":"Opposite Jai Park Square","band":500,"type":"produce","id":"ChIJZ_a0cQARrjsRIZV4EDvovxM"},
  {"name":"Rathan Medicals","category":"pharmacies","area":"Kaveri Layout","band":500,"type":"pharmacy","id":"ChIJDdtaVQARrjsR86RtYzY6LG8"},
  {"name":"Jeevika Medicals","category":"pharmacies","area":"Kodigehalli Main Road","band":500,"type":"pharmacy","id":"ChIJA2djMsURrjsR1BYmvZqDwpI"},
  {"name":"Pharma.Wellness Pharmacy","category":"pharmacies","area":"F Zone · Kodigehalli","band":500,"type":"pharmacy","id":"ChIJ123ZkBkRrjsRZGGG7r_hl8o"},
  {"name":"Mercury Medicals & General Store","category":"pharmacies","area":"Kodigehalli · Kadugodi","band":500,"type":"pharmacy","id":"ChIJWefrkcYRrjsROkn3igEdo88"},
  {"name":"Radhika Beauty Care Zone","category":"salons","area":"1st Cross · Kodigehalli Main Road","band":500,"type":"salon","id":"ChIJ278CR4cRrjsRcjf2knFehm4"},
  {"name":"Bethel Salon","category":"salons","area":"2nd Cross · Kaveri Layout","band":500,"type":"salon","id":"ChIJ4TdxBCoRrjsRz-_CbdBgDRk"},
  {"name":"Royal Hair Salon","category":"salons","area":"Bhadrappa Layout","band":500,"type":"salon","id":"ChIJ4VWZkMYRrjsRxFeU4bYmmLg"},
  {"name":"Hotel Murugan","category":"restaurants","area":"Near Skylark Arcadia","band":500,"type":"restaurant","id":"ChIJk6zJfwARrjsR-nxx2Halvq0"},
  {"name":"A to Z Bike Point","category":"auto-repair","area":"Kurudusonnehalli Main Road","band":500,"type":"bike","id":"ChIJC_YkWQARrjsR4FRujlQcrTg"},
  {"name":"Care EV","category":"auto-repair","area":"Shakti Layout · 3rd Cross","band":500,"type":"ev","id":"ChIJ-zxsNSMRrjsRSr35b2ze41c"},
  {"name":"Zaara Two Wheeler Service","category":"auto-repair","area":"Near Kavery Bakery","band":500,"type":"bike","id":"ChIJybe4np0RrjsRymclyN2EZVM"},
  {"name":"Ottoo Gennie","category":"auto-repair","area":"Near Green Meadows · Kaveri Layout","band":500,"type":"bike","id":"ChIJRUBkTLoRrjsRe4DBNyFWDC4","lat":13.00211,"lon":77.72569,"src":"overture"},
  {"name":"SLV Provision Store","category":"fruit-veg-flowers","area":"Lemon Leaf Street","band":1000,"type":"produce","id":"ChIJw5J0QfgRrjsRksjreyYGnY8"},
  {"name":"K2 Cakes","category":"bakeries","area":"Sai City Layout","band":1000,"type":"cakes","id":"ChIJF3OjXa0RrjsR-DjPUzIW6-8"},
  {"name":"Cakes by Sony","category":"bakeries","area":"Adithya Green Gardens","band":1000,"type":"bakery","id":"ChIJw-N2GuoRrjsRvyFBsVlw9AU"},
  {"name":"Abhi Super Stores","category":"kirana","area":"Kurudusonnehalli Main Road","band":1000,"type":"supermarket","id":"ChIJn3blac4RrjsR_sArppcd6Yk"},
  {"name":"Anushka’s Plumpish Bakehouse","category":"bakeries","area":"United Suncity · Sadaramangala","band":1000,"type":"home","id":"ChIJFdadtsIPrjsRAuwDqVuOoPU"},
  {"name":"Ambica Provision Store","category":"kirana","area":"Sonnenahalli Colony","band":1000,"type":"grocery","id":"ChIJZdlOAQARrjsRQtxqJ3WM_oE"},
  {"name":"SMS Vegetable Shop","category":"fruit-veg-flowers","area":"Kodigehalli Circle","band":1000,"type":"produce","id":"ChIJg5sMD8QRrjsRgiXrBOg35Yw"},
  {"name":"Sreekirishna Bakery and Sweets","category":"bakeries","area":"Kodigehalli · Kadugodi","band":1000,"type":"bakery","id":"ChIJ4zD4bMcRrjsRXqcRKk6wxes"},
  {"name":"Vishruth Daily Needs","category":"kirana","area":"Sonnenahalli Colony","band":1000,"type":"general","id":"ChIJm2vsJgARrjsRWllr1aqW3Mk"},
  {"name":"Sri Vinayaka Provision Store","category":"kirana","area":"Sonnenahalli Colony","band":1000,"type":"grocery","id":"ChIJvbpY0kURrjsRqivpb8CUCAc"},
  {"name":"Sneha’s Home Bake & Rasoi","category":"bakeries","area":"Belathur Main Road","band":1000,"type":"home","id":"ChIJqa6EDYERrjsRgW-X2FI04K4"},
  {"name":"Reddy Provisions","category":"kirana","area":"Wind Flower Layout","band":1000,"type":"general","id":"ChIJeaOMyK8RrjsRCgwCUfPnY4Q"},
  {"name":"Pandit Veg Provision Store","category":"kirana","area":"Sadaramangala · 5th Cross Road","band":1000,"type":"grocery","id":"ChIJgQ83lBcRrjsREimz2xSmkxM"},
  {"name":"Pradhan Mantri Bhartiya Jan Aushadhi Kendra","category":"pharmacies","area":"Om Shakthi Temple Road","band":1000,"type":"pharmacy","id":"ChIJh6xoPDcRrjsR_mtJxR_wl3A"},
  {"name":"Paul Salon For Men and Women","category":"salons","area":"1st Main Road · Kodigehalli","band":1000,"type":"salon","id":"ChIJwZrl3FsRrjsRIzeKC9fxXAY"},
  {"name":"Sea Salon","category":"salons","area":"Sadaramangala Main Road","band":1000,"type":"salon","id":"ChIJoYicGusRrjsRz3aF0-zarV8"},
  {"name":"Namma Ooru Bhojanam","category":"restaurants","area":"KMS Complex · Kodigehalli Main Road","band":1000,"type":"restaurant","id":"ChIJ5TjCyU4RrjsRQHv1f1p-cIU","lat":12.99968,"lon":77.73647,"src":"estimate"},
  {"name":"Smokin' Wok","category":"restaurants","area":"Opposite Sri Balaji Rosewoods","band":1000,"type":"restaurant","id":"ChIJjbXzZqoRrjsRGNOL7zG2-sM"},
  {"name":"Chai Vista","category":"cafes-juice","area":"KMS Complex · Kodigehalli Main Road","band":1000,"type":"cafe","id":"ChIJf8C3dM0RrjsRbqF6JLtD1LU","lat":12.99968,"lon":77.73647,"src":"estimate"},
  {"name":"KPN Fresh","category":"kirana","area":"Ayappa Nagar · Alfa Gardens","band":1500,"type":"supermarket","id":"ChIJ50B-3zcRrjsRMpTO_V2gGZQ"},
  {"name":"Ecohypermarket","category":"kirana","area":"Icon Apartment · Kodigehalli","band":1500,"type":"supermarket","id":"ChIJ1bfhobkRrjsRHEGGJav8eWU"},
  {"name":"Lassi Venue","area":"Sonnenahalli","band":1500,"id":"ChIJzQBtSwARrjsRKA2IYA5Dj3I","type":"juice","category":"cafes-juice"},
  {"name":"Tender Coconut Shop","area":"Alfa Gardens · Ayyappa Nagar","band":1500,"id":"ChIJXZqVIAARrjsRPcTQmaZMnaI","type":"juice","category":"cafes-juice"},
  {"name":"Fresh Juice House","area":"Bethel Nagar · Kodigehalli Main Road","band":2000,"id":"ChIJDUG4XwARrjsRHg-Nu-T7E6c","type":"juice","category":"cafes-juice"},
  // Map references around Sowmya Sankalp, 14 Dec 2026. Allow 50 m for
  // rounded map distances, then use the next 250 m upper bound.
  {"name":"Vydehi Hospital","id":"ChIJIy4WaPYRrjsRBZfcU6n_l3o","category":"hospitals","type":"hospital","area":"Nallurhalli","band":3250,"lat":12.97578,"lon":77.72944,"src":"overture"},
  {"name":"The Deens Academy","id":"ChIJBeEWBP8RrjsRHkXtAdPEzrU","category":"schools","type":"school","area":"ECC Road","band":3500,"lat":12.97593,"lon":77.74197,"src":"overture"},
  {"name":"Whitefield Global School","id":"ChIJd822Ww8OrjsRRgCSkK_YKpw","category":"schools","type":"school","area":"Hope Farm Circle","band":4000,"lat":12.98189,"lon":77.75692},
  {"name":"Garudacharpalya Metro Station","id":"ChIJdXS8lmARrjsRMZjlQ12n39M","category":"transport-stops","type":"metro","area":"Mahadevapura","band":3250},
  {"name":"Hope Farm Channasandra Metro Station","id":"ChIJy4p33VQPrjsRkCx1suPxNFI","category":"transport-stops","type":"metro","area":"Hope Farm","band":3250},
  {"name":"Just Bake Hoodi Circle","id":"ChIJ--ic90ARrjsRXf429pe_r9s","category":"bakeries","type":"bakery","area":"Hoodi","band":2000,"lat":12.99177,"lon":77.71352,"src":"overture"},
  {"name":"Magnolia Bakery","id":"ChIJLeY_yUoRrjsRCNPEwXe06gg","category":"bakeries","type":"bakery","area":"Phoenix Marketcity","band":4000},
  {"name":"Barbeque Nation Whitefield","id":"ChIJB5Jt4-QRrjsRA8qETMLQX0Q","category":"restaurants","type":"restaurant","area":"Pattandur Agrahara","band":2250,"lat":12.98756,"lon":77.74016,"src":"overture"},
  {"name":"Nandhana Palace Kadugodi","id":"ChIJbbx9CuoPrjsRbg6IIlHOqwE","category":"restaurants","type":"restaurant","area":"Belathur","band":3000},
  {"name":"The Rameshwaram Cafe","id":"ChIJ2YeJ2coTrjsR89LHsFEKTU4","category":"restaurants","type":"restaurant","area":"Brookefield","band":4250,"lat":12.97080,"lon":77.71260},
  {"name":"Absolute Barbecues Whitefield","id":"ChIJYyvApCASrjsRxZUjSiAynaU","category":"restaurants","type":"restaurant","area":"Whitefield","band":3250},
  {"name":"Starbucks - Mahadevapura","id":"ChIJW6QnkTsRrjsRVVzQh-ibjwA","category":"cafes-juice","type":"cafe","area":"Mahadevapura","band":4000},
  {"name":"Blue Tokai Coffee Roasters, Divyashree","id":"ChIJFSN05AoTrjsR0PTHn-vlsXo","category":"cafes-juice","type":"cafe","area":"Brookefield","band":4000},
  {"name":"Keys Prima by Lemon Tree Hotels","id":"ChIJq4THKZgRrjsRTDCAPoICGTE","category":"hotels-lodges","type":"hotel","area":"Whitefield","band":3750},
  {"name":"Lakme Salon","id":"ChIJrRMigZ4RrjsRxoQi_F97GXE","category":"salons","type":"salon","area":"Brigade Metropolis","band":3750},
  {"name":"Naturals Salon Hoodi","id":"ChIJq5EQHJcRrjsR1Acvn_mw2vY","category":"salons","type":"salon","area":"Hoodi","band":2500},
  {"name":"Enrich Salon K R Pura","id":"ChIJbw53KZoRrjsRktXTGGr5kwo","category":"salons","type":"salon","area":"Chikkabasavanapura","band":3500},
  {"name":"More Supermarket","id":"ChIJx2UbdkUzGhkR4zmPQFnP1d8","category":"kirana","type":"supermarket","area":"AECS Layout · Brookefield","band":5000},
  {"name":"Hamleys Mahadevapura","id":"ChIJ7TW3YQsRrjsRukdo8j_gRcc","category":"stationery-gifts","type":"gift","area":"Mahadevapura","band":3750},
  {"name":"Cult Neo Gym Hoodi","id":"ChIJC2WI2IoRrjsR9UWCmBvJ1sw","category":"gyms-yoga","type":"gym","area":"Hoodi","band":3250},
  {"name":"Gold's Gym Whitefield","id":"ChIJDQBKef4NrjsR-Qqszs9EBtg","category":"gyms-yoga","type":"gym","area":"Sathya Sai Layout","band":4250},
  {"name":"Burnout Fitness Studio","id":"ChIJT6PBQgAPrjsRwkSMsBPdXJs","category":"gyms-yoga","type":"gym","area":"Kadugodi","band":2500,"lat":13.00019,"lon":77.75334,"src":"estimate"},
  {"name":"Cult Gym Ayyappa Nagar","id":"ChIJx0ki8BURrjsRsMkoQvceaco","category":"gyms-yoga","type":"gym","area":"Ayyappa Nagar","band":1750},
  {"name":"Sri Anjaneya Swamy Temple","id":"ChIJW2Q00Y0RrjsRyXCF_EFofss","category":"places-of-worship","type":"temple","area":"Seetharampalya","band":3000},
  {"name":"Our Lady Of Lourdes Church","id":"ChIJAzP2pwAOrjsR_Gr7SFxYhfY","category":"places-of-worship","type":"church","area":"Whitefield","band":4250,"lat":12.97454,"lon":77.74998},
  {"name":"Kadugodi Tree Park","id":"ChIJ3yNOL9UPrjsRN88lnqgE8Tw","category":"parks","type":"park","area":"Kadugodi","band":2750},
  {"name":"Seetharampalya Lake","id":"ChIJ4T2yo48RrjsRcbofq7NvOXc","category":"parks","type":"park","area":"Seetharampalya","band":3250,"lat":12.97672,"lon":77.72572,"src":"overture"},
  {"name":"ICICI Bank Branch - Whitefield Borewell Road","id":"ChIJYZVliLsNrjsRTOcBsRaEOUA","category":"banks-atms","type":"bank","area":"Whitefield","band":4500},
  {"name":"MedPlus Hoodi Circle","id":"ChIJ4RlFI7QRrjsRYRR2kfRdyjo","category":"pharmacies","type":"pharmacy","area":"Hoodi","band":2250,"lat":12.99215,"lon":77.71639,"src":"overture"},
  {"name":"Apollo Pharmacy Basavanagar","id":"ChIJewvtH1cRrjsRsBxO7dOib-k","category":"pharmacies","type":"pharmacy","area":"Basavanna Nagar","band":2750},
  {"name":"MedPlus Kundalahalli","id":"ChIJFfGoRvcTrjsRYWRuDrULowg","category":"pharmacies","type":"pharmacy","area":"AECS Layout","band":4750},
  {"name":"Maruti Suzuki Service, Kalyani Motors","id":"ChIJCSeg4iMSrjsROnwOBhyVQGE","category":"auto-repair","type":"mechanic","area":"Brookefield","band":4500},
  {"name":"Royal Enfield Service Center, Jagadamba","id":"ChIJs4yXjIMPrjsRwapScZz4NJw","category":"auto-repair","type":"bike","area":"Sadaramangala Main Road","band":1250},
  {"name":"Heads Up For Tails Pet Store & Spa","id":"ChIJmdW_gg8RrjsR36uo0HzJH-s","category":"pet-care","type":"grooming","area":"Garudachar Palya","band":3500},
  {"name":"Sd’s Pawspace","id":"ChIJ3RiROQARrjsR6Q7xJa2G4vA","category":"pet-care","type":"boarding","area":"Medahalli","band":2250},
  {"name":"EuroKids Preschool Whitefield","id":"ChIJ00rmxfgNrjsRVi84NnEii8Q","category":"tuition-preschools","type":"preschool","area":"ECC Road","band":4000},
  {"name":"KLAY Envision Technology Centre","id":"ChIJyflIDx4RrjsRcvdwbzvTsIw","category":"tuition-preschools","type":"preschool","area":"EPIP Zone","band":3250},
  {"name":"Vegetable Market","id":"ChIJHRpmCJ4RrjsREDT9h9MCLRY","category":"fruit-veg-flowers","type":"produce","area":"Garudachar Palya","band":3750},
  {"name":"HOPCOMS","id":"ChIJsawsfPwNrjsRTB-XRw0FTss","category":"fruit-veg-flowers","type":"produce","area":"Sathya Sai Layout","band":4750},
  {"name":"Greens & exotic aura","id":"ChIJ64ElWX4RrjsRg09IpBJIRDA","category":"fruit-veg-flowers","type":"produce","area":"Basavanagar","band":2500},
  {"name":"Phoenix Marketcity","id":"2557691","category":"malls-entertainment","type":"mall","area":"Mahadevapura","band":4000},
  {"name":"VR Bengaluru","id":"10117267","category":"malls-entertainment","type":"mall","area":"Mahadevapura","band":4000,"lat":12.99650,"lon":77.69546},
  ...localEducation,
  ...localPlaces,
] as const;

const services = new Set(["salons","auto-repair","pharmacies","hospitals","banks-atms","gyms-yoga","pet-care"]);
const landmarks = new Set(["apartments","places-of-worship","transport-stops","parks"]);
export function matchesLocalCategory(filter:string, category:string) {
  if(filter==="all") return true;
  if(filter==="education") return isEducation(category);
  if(filter==="landmarks") return landmarks.has(category);
  if(filter==="movies") return category==="malls-entertainment";
  if(filter==="shops") return !isEducation(category) && !services.has(category) && !landmarks.has(category) && category!=="malls-entertainment";
  if(filter==="services") return services.has(category);
  return filter===category;
}
export const hasLocalResults=(filter:string)=>localRetail.some(s=>matchesLocalCategory(filter,s.category));

// Only request kinds actually represented in the OpenStreetMap sample.
export function mapShopKind(category:string) {
  switch(category) {
    case "salons": return "salon";
    case "bakeries": return "bakery";
    case "fruit-veg-flowers": return "produce";
    case "kirana": case "shops": return category;
    default: return "";
  }
}
// Shared by the map and offline-capable neighbourhood search.
export function localAliases(name:string){
  if(name==="PNC Cognitio School") return ["PNC Incognito School","PNC Cognito School","PNC school"];
  if(name.startsWith("Kangaroo Kids International Preschool")) return ["Kangaroo preschool","Kangaroo school","Kangaroo Kids preschool"];
  switch(name){
    case "United Suncity": return ["United Sun City Apartment"];
    case "United Sai Arcade": return ["United Sai Arcade Apartment","Beside Kangaroo School","Next to Kangaroo Preschool"];
    case "Kavery Bakery": return ["Kaveri Bakery"];
    case "ValueBasket": return ["The Daily Shop"];
    default: return [];
  }
}
export const shopKey=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,"");

// Public landmarks for optional walking directions. Never save a resident's origin.
export const walkingOrigins = [
  ["Oceanus Classic","ChIJwejeZMERrjsR7zsxhHqsbDI"],
  ["Chaitra Greenwoods","ChIJmex3QAARrjsRy1BAagWR9Pw"],
  ["Green Avenue Layout","ChIJAwlXBgARrjsRXP6USaDeWLM"],
  ["Midtown Raaga","ChIJJcfSTMQRrjsR9VB2e4uXhr0"],
  ["Sri Balaji White Woods","ChIJlx0qjWMRrjsRtwc3CVEZJpo"],
  ["Candeur Sunshine","ChIJt4dHs-ERrjsRHCyDmCfYFoo"],
] as const;

// Numeric directory references are not Google place IDs.
export function localMapUrl(item:{name:string;area:string;id:string}){
  const osm=/^osm-(node|way|relation)-(\d+)$/.exec(item.id);
  if(osm) return `https://www.openstreetmap.org/${osm[1]}/${osm[2]}`; // OpenStreetMap references open on OpenStreetMap
  const query=new URLSearchParams({api:"1",query:item.name+" "+item.area+" Bengaluru"});
  if(item.id.startsWith("ChIJ")) query.set("query_place_id",item.id);
  return "https://www.google.com/maps/search/?"+query;
}

export function walkingRoute(origin:string, name:string, id:string) {
  const place=walkingOrigins.find(([,key])=>key===origin);
  const query=new URLSearchParams({
    api:"1", travelmode:"walking",
    origin:place ? place[0]+" Kodigehalli Bengaluru" : "13.004874,77.730565",
    destination:name+" Bengaluru",
  });
  if(id.startsWith("ChIJ")) query.set("destination_place_id",id);
  if(place) query.set("origin_place_id",place[1]);
  return "https://www.google.com/maps/dir/?"+query;
}
