import { useQuery } from "@tanstack/react-query";
import type { PlaceCard } from "../api";
import { kmBetween } from "../ooru";
import url from "../wasm/nearby.wasm?url";
import { shopKey } from "./localRetail";

type Engine={
  begin:(lat:number,lon:number,radius:number)=>void;
  verified:(name:number,lat:number,lon:number)=>void;
  candidate:(i:number,name:number,kind:number,lat:number,lon:number,band:number,relevance:number)=>void;
  rank:()=>number;index_at:(i:number)=>number;distance_at:(i:number)=>number;
};
export function useNearbyEngine(){
  return useQuery({queryKey:["nearby-engine"],staleTime:Infinity,gcTime:Infinity,retry:false,
    queryFn:async():Promise<Engine|null>=>{
      try{
        const response=await fetch(url);
        if(!response.ok)return null;
        const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{});
        return instance.exports as unknown as Engine;
      }catch{return null}
    }}).data;
}

type Shop={name:string;kind?:string;latitude?:number;longitude?:number;band?:number};
type Hit<T>={item:T;distance:number};

// Both paths take the same filtered rows and use normalized, collision-free IDs.
// One synchronous batch per list. No names or coordinates leave this browser.
export function rankShops<T extends Shop>(engine:Engine|null|undefined,rows:readonly T[],verified:PlaceCard[],
  term:string,radius:number,lat=0,lon=0,offset=0):Hit<T>[] {
  const query=shopKey(term);
  const ids=new Map<string,number>();
  function id(key:string){
    if(!ids.has(key))ids.set(key,ids.size+1);
    return ids.get(key)!;
  }
  const counts=new Map<string,number>();
  for(const s of rows)if(s.band){
    const key=shopKey(s.name);
    counts.set(key,(counts.get(key)??0)+1);
  }
  const known=verified.map(v=>({name:id(shopKey(v.name_en)),latitude:v.latitude??NaN,longitude:v.longitude??NaN}));
  const input=rows.map((item,i)=>{
    const key=shopKey(item.name);
    return {item,i,name:!key || (counts.get(key)??0)>1?0:id(key),kind:id(item.kind??""),
      latitude:item.latitude??NaN,longitude:item.longitude??NaN,band:item.band?item.band/1000+offset:0,
      relevance:!query||key===query?0:key.startsWith(query)?1:2};
  });
  if(engine){
    try{
      engine.begin(lat,lon,radius);
      for(const v of known)engine.verified(v.name,v.latitude,v.longitude);
      for(const r of input)engine.candidate(r.i,r.name,r.kind,r.latitude,r.longitude,r.band,r.relevance);
      return Array.from({length:engine.rank()},(_,i)=>({item:rows[engine.index_at(i)],distance:engine.distance_at(i)}));
    }catch{/* Fall back if this browser rejected the module. */}
  }
  const anchor={latitude:lat,longitude:lon};
  const sorted=input.map(r=>({...r,distance:r.band||kmBetween(r,anchor)}))
    .filter(r=>r.distance<=radius && !(r.name && known.some(v=>v.name===r.name && (r.band>0 || kmBetween(v,r)<0.15))))
    .sort((a,b)=>a.relevance-b.relevance || a.distance-b.distance || a.i-b.i);
  const kept:typeof sorted=[];
  for(const r of sorted){
    if(!r.band && r.name && kept.some(k=>k.name===r.name && k.kind===r.kind && kmBetween(r,k)<0.025))continue;
    kept.push(r);
  }
  return kept.map(({item,distance})=>({item,distance}));
}
