import { localPlaces } from "./localPlaces";
import { isEducation, localEducation } from "./localEducation";
import { onFarPlaces, rowsOf } from "./areaData";

// The Kodigehalli local reference list: data/places/kodigehalli.json (see data/places/README.md for sources
// and position provenance). Shops first, then education, then places, as before.
export const localRetail = [...rowsOf("retail"), ...localEducation, ...localPlaces];
// The far places (see areaData) join this copy too when they arrive.
onFarPlaces((rows) => { localRetail.push(...rows.filter((p) => !p.check && ["retail", "education", "places"].includes(p.list))); });

const services = new Set(["repairs-services","salons","auto-repair","pharmacies","hospitals","banks-atms","gyms-yoga","pet-care"]);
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

/* A place has an exact spot when its position came from OpenStreetMap, Overture, the pilot pin or people standing
   there; "estimate" positions (worked out from the address) are not exact. Only our own coordinates are sent. */
type Spot={lat?:number;lon?:number;pos?:string;fromAnchor?:boolean};
export const exactSpot=(s:Spot):[number,number]|null=>
  typeof s.lat==="number"&&typeof s.lon==="number"&&s.pos!=="estimate"&&!s.fromAnchor?[+s.lat.toFixed(6),+s.lon.toFixed(6)]:null;

// The Map button: the exact spot when we have one, otherwise a search for the name.
// Numeric directory references are not Google place IDs.
export function localMapUrl(item:{name:string;area:string;id:string}&Spot){
  const spot=exactSpot(item);
  if(spot) return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:spot.join(",")});
  const osm=/^osm-(node|way|relation)-(\d+)$/.exec(item.id);
  if(osm) return `https://www.openstreetmap.org/${osm[1]}/${osm[2]}`; // OpenStreetMap references open on OpenStreetMap
  const query=new URLSearchParams({api:"1",query:item.name+" "+item.area+" Bengaluru"});
  if(item.id.startsWith("ChIJ")) query.set("query_place_id",item.id);
  return "https://www.google.com/maps/search/?"+query;
}

export function walkingRoute(origin:string, name:string, id:string, spot:[number,number]|null=null) {
  const place=walkingOrigins.find(([,key])=>key===origin);
  const query=new URLSearchParams({
    api:"1", travelmode:"walking",
    origin:place ? place[0]+" Kodigehalli Bengaluru" : "13.004874,77.730565",
    destination:spot ? spot.join(",") : name+" Bengaluru",
  });
  if(!spot&&id.startsWith("ChIJ")) query.set("destination_place_id",id);
  if(place) query.set("origin_place_id",place[1]);
  return "https://www.google.com/maps/dir/?"+query;
}
