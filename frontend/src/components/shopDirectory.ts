import { forApp } from "../inApp";
import { placeMatcher } from "./placeMatch";
import { loadFarPlaces, onFarPlaces } from "./areaData";
import { placeGroups } from "./localPlaces";
import { localAliases, localRetail, shopKey, walkingOrigins } from "./localRetail";
import { residentTips } from "./ResidentShops";

export const groups={
  kirana:["Groceries","ದಿನಸಿ","కిరాణా","grocery kirana provision store"],
  pharmacies:["Pharmacies","ಔಷಧಾಲಯ","మందుల దుకాణం","pharmacy medicals medicines ಔಷಧ ಮೆಡಿಕಲ್ మందులు"],
  bakeries:["Bakeries","ಬೇಕರಿ","బేకరీ","bakery bread cake ಕೇಕ್ కేక్"],
  "fruit-veg-flowers":["Fruit & veg","ಹಣ್ಣು ತರಕಾರಿ","పండ్లు కూరగాయలు","vegetables fruit produce"],
  salons:["Salons","ಸಲೂನ್","సెలూన్","salon barber haircut beauty"],
  restaurants:["Restaurants","ಉಪಾಹಾರ ಗೃಹ","భోజనం","food tiffin hotel ಊಟ"],
  "cafes-juice":["Juice & cafés","ಜ್ಯೂಸ್ ಕೆಫೆ","జ్యూస్ కాఫీ","juice tea cafe coffee drinks ಚಹಾ టీ"],
  schools:["Schools","ಶಾಲೆಗಳು","పాఠశాలలు","school ಶಾಲೆ పాఠశాల"],
  colleges:["Colleges","ಕಾಲೇಜುಗಳು","కళాశాలలు","college university ಕಾಲೇಜು కళాశాల"],
  "tuition-preschools":["Preschools & tuition","ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್","ప్రీస్కూల్ ట్యూషన్",""],
  "auto-repair":["Mechanics","ಮೆಕ್ಯಾನಿಕ್","మెకానిక్","garage repair bike car mechanic"],
  ...placeGroups,
};
export type Group=keyof typeof groups;
export const groupKeys=forApp(Object.keys(groups) as Group[]);
export type Entry={name:string;area:string;category:Group;type:string;band:number;id:string;tip?:boolean};
export const directory:Entry[]=[
  ...residentTips.map(s=>({name:s.name,area:s.landmark,id:s.placeId,type:"store",category:"kirana" as const,tip:true,band:100})),
  ...(localRetail as unknown as Entry[]),
];
const indexRow=(s:Entry)=>[s.name,s.area,s.type,s.type==="pu"?"PU PUC pre university ಪಿಯು":s.type==="dairy"?"milk ಹಾಲು పాలు":"",...groups[s.category],
  ...localAliases(s.name)];
const index=directory.map(indexRow);
// The far places (see areaData) join the directory and its search index when they arrive.
onFarPlaces(rows=>{
  const add=rows.filter(p=>!p.check && ["retail","education","places"].includes(p.list)) as unknown as Entry[];
  directory.push(...add); index.push(...add.map(indexRow));
});
export async function createGuideSearch(){
  await loadFarPlaces();
  // Separate Rust instance so querying this list cannot replace the town-wide search index.
  const {createSearchEngine}=await import("./smartSearch");
  const engine=await createSearchEngine();
  engine.load(index.map((fields,id)=>[id,...fields.map((v,i)=>(i===0?"T":"K")+v)].join("\u001f")).join("\u001e"));
  return engine;
}
export function findEntries(term:string,engine?:Awaited<ReturnType<typeof createGuideSearch>>){
  const key=shopKey(term);
  if(!key)return [];
  const smart=placeMatcher(term);
  const hits=engine?.query(term,directory.length)??[];
  const ids=new Set<number>();
  for(const h of hits)if(h.score>=hits[0].score-25)ids.add(Number(h.id));
  index.forEach((fields,i)=>{if(fields.some(x=>shopKey(x).includes(key)) || smart(directory[i],localAliases(directory[i].name)))ids.add(i)});
  return [...ids].map(i=>directory[i]);
}

// Conservative upper bounds from the December 2026 landmark review, in metres.
// Always keep map distances relative to Sowmya Sankalp, never infer gate coordinates.
const offsets:Record<string,number>={
  "Oceanus Classic":150,"Chaitra Greenwoods":200,"Green Avenue Layout":300,
  "Midtown Raaga":100,"Sri Balaji White Woods":150,"Candeur Sunshine":150,
};
export const landmarks=[{name:"Sowmya Sankalp",offset:0},...walkingOrigins.map(([name])=>({name,offset:offsets[name]}))];

function escapeHTML(text:string){
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}
export async function downloadGuide(kn:boolean){
  await loadFarPlaces();
  const title=kn?"ಕೊಡಿಗೇಹಳ್ಳಿ · ಸ್ಥಳೀಯ ಮಾಹಿತಿ":"Kodigehalli · Local directory";
  const body=groupKeys.map(key=>{
    const rows=directory.filter(s=>s.category===key);
    return '<section id="'+key+'"><h2>'+groups[key][kn?1:0]+' · '+rows.length+'</h2>'+
      rows.map(s=>'<article><b>'+escapeHTML(s.name)+'</b><br>'+escapeHTML(s.area)+' · '+(s.tip?(kn?"ನಿವಾಸಿಗಳ ಮಾಹಿತಿ":"Resident tip"):"≤ "+s.band+" m")+'</article>').join("")+'</section>';
  }).join("");
  const html=`<!doctype html><html lang="${kn?"kn":"en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>${title}</title><style>body{font:16px/1.5 system-ui;max-width:700px;margin:auto;padding:16px;color:#143d34}h2{padding:8px 12px;background:#e4f5ea;border-radius:12px}article{padding:10px;border-bottom:1px solid #dce6df;break-inside:avoid}a{display:inline-block;padding:8px;color:#14644a}</style>
  <h1>${title}</h1><p>Mana Ooru · ${directory.length} · 14 Dec 2026</p>
  <p>${kn?"ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಅಂದಾಜು ದೂರ. ಸ್ಥಳಗಳು ಪರಿಶೀಲನೆಯಾಗಿಲ್ಲ.":"Approximate ranges from Sowmya Sankalp. Locations and hours are unverified. Use Find in page to search."}</p>
  <nav>${groupKeys.map(k=>'<a href="#'+k+'">'+groups[k][kn?1:0]+'</a>').join("")}</nav>${body}</html>`;
  const a=document.createElement("a");
  const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
  a.download="Kodigehalli-shops.html";
  a.href=url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
