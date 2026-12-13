// Public map references checked 2026-12-13. Bands are approximate upper distances
// from the Sowmya Sankalp pin. No entrance coordinates, hours or contacts.
export const localRetail = [
  {"name":"Kaveri Provision Store","category":"kirana","area":"Kodigehalli Main Road","band":100,"type":"dairy","id":"ChIJHzz7gF8RrjsRWqB2fPIMgJo"},
  {"name":"Ashu’s Cakes and Bakes","category":"bakeries","area":"Midtown Raaga","band":100,"type":"cakes","id":"ChIJ9YYggnQRrjsR8Xwkkm9SY7s"},
  {"name":"Cake Lane","category":"bakeries","area":"GTR Avenue · Sowmya Sankalp","band":100,"type":"cakes","id":"ChIJN4u_HCARrjsRt8fFvnWI8G8"},
  {"name":"Balaji Milk Parlour","category":"kirana","area":"Kodigehalli Main Road","band":100,"type":"dairy","id":"ChIJu96-FaoRrjsRjSu5T9JKxIM"},
  {"name":"Yumm Healthy Bites","category":"bakeries","area":"Candeur Sunshine","band":250,"type":"wholesale","id":"ChIJq0VWQAARrjsRShmkTnXLV6U"},
  {"name":"Smartee’s Pure Bites","category":"bakeries","area":"Sri Balaji White Woods","band":250,"type":"bakery","id":"ChIJffxybjoRrjsRMONxgYKquZM"},
  {"name":"Cakeism Homemade","category":"bakeries","area":"Sri Balaji White Woods","band":250,"type":"home","id":"ChIJT3vIxnYRrjsRTu_mjcODDIw"},
  {"name":"Aspire Mini Mart","category":"kirana","area":"Kurudusonnehalli Main Road","band":250,"type":"grocery","id":"ChIJg49pAqsRrjsRSQSwYu5c6VQ"},
  {"name":"Fresh Zone Farms","category":"kirana","area":"Sri Balaji White Woods","band":500,"type":"general","id":"ChIJozhbBwARrjsRt-KqoAQvNSo"},
  {"name":"Sri Sadguru Provision Store","category":"kirana","area":"Kaveri Layout","band":500,"type":"grocery","id":"ChIJbxklbbERrjsRlzR4V0HLBWY"},
  {"name":"ValueBasket","category":"kirana","area":"Shakti Layout","band":500,"type":"supermarket","id":"ChIJafkNiLMRrjsR592ouON3ufs"},
  {"name":"R M Green Choice","category":"kirana","area":"Kodigehalli Main Road","band":500,"type":"grocery","id":"ChIJU2IAi6kRrjsRcnxIvDmmPKs"},
  {"name":"Kavery Bakery","category":"bakeries","area":"Bhadrappa Layout","band":500,"type":"bakery","id":"ChIJQUr0kMYRrjsR56X61fVzdLs"},
  {"name":"Daily Fresh Fruits & Vegetables","category":"fruit-veg-flowers","area":"Kurudusonnehalli Main Road","band":500,"type":"produce","id":"ChIJ9XPGPwARrjsR8UbOJ6hDDoc"},
  {"name":"Nandini Milk Parlour","category":"kirana","area":"Balaji Layout","band":500,"type":"dairy","id":"ChIJFzvoIwARrjsRTxIdGhQ5s9o"},
  {"name":"Giridhari General Store","category":"kirana","area":"Kodigehalli Main Road","band":500,"type":"grocery","id":"ChIJQzhpjc4RrjsR3XwXidcdgFo"},
  {"name":"Ginni’s Bake Studio","category":"bakeries","area":"Sadaramangala Main Road","band":500,"type":"home","id":"ChIJdX9WopcRrjsRpIkKa0EtbIY"},
  {"name":"SLV Provision Store","category":"fruit-veg-flowers","area":"Lemon Leaf Street","band":1000,"type":"produce","id":"ChIJw5J0QfgRrjsRksjreyYGnY8"},
  {"name":"K2 Cakes","category":"bakeries","area":"Sai City Layout","band":1000,"type":"cakes","id":"ChIJF3OjXa0RrjsR-DjPUzIW6-8"},
  {"name":"KPN Fresh","category":"kirana","area":"Ayappa Nagar · Alfa Gardens","band":1500,"type":"supermarket","id":"ChIJ50B-3zcRrjsRMpTO_V2gGZQ"},
  {"name":"Ecohypermarket","category":"kirana","area":"Icon Apartment · Kodigehalli","band":1500,"type":"supermarket","id":"ChIJ1bfhobkRrjsRHEGGJav8eWU"},
] as const;

export function mapShopKind(category:string) {
  switch(category) {
    case "bakeries": return "bakery";
    case "fruit-veg-flowers": return "produce";
    case "kirana": case "shops": return category;
    default: return "";
  }
}
export const shopKey=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,"");
