import { useMemo } from "react";
import { useFarPlaces } from "./areaData";
import { localRetail } from "./localRetail";
import { ANCHOR, fromOrigin, hasPosition, useConfirmedRows, usePositions, withPositions } from "./myApartment";
import { useStart } from "./PilotStart";

const normalize=(name:string)=>name.trim().toLowerCase().replace(/\s+/g," ");
export type JobArea={origin:string; distances:Map<string,number>; loaded:boolean};
export function useJobArea():JobArea {
  const [home]=useStart(),positions=usePositions(),confirmed=useConfirmedRows(),loaded=useFarPlaces(true);
  // Job locations are free text. Never use a partial match or pick between branches.
  return useMemo(()=>{
    const rows=withPositions([...localRetail,...confirmed],positions);
    const distances=new Map<string,number>(),seen=new Set<string>();
    if(hasPosition(home)){
      for(const r of fromOrigin(rows,home)){
        const key=normalize(r.name);
        if(seen.has(key)) distances.delete(key);
        else if(!r.fromAnchor && r.band>=0)distances.set(key,r.band);
        seen.add(key);
      }
      if(home.id===ANCHOR.id){
        distances.set("sowmya sankalp",0);
        distances.set("sowmya sankalp apartment",0);
      }
    }
    return {origin:home.name,distances,loaded:!!loaded};
  },[home,positions,confirmed,loaded]);
}
export function distanceOf(area:JobArea|undefined,location:string|null){
  return area?.loaded&&location ? area.distances.get(normalize(location)) : undefined;
}

export function JobLandmarks({kn}:{kn:boolean}){
  const area=useJobArea();
  const names=Array.from(area.distances.keys()).sort();
  return <>
    <datalist id="job-landmarks">{area.loaded&&names.map(name=><option key={name} value={name}/>)}</datalist>
    <small>{kn?"ಹತ್ತಿರದ ಹುಡುಕಾಟಕ್ಕೆ ನಿಖರ ಕೆಲಸದ ಸ್ಥಳ ಆಯ್ಕೆ ಮಾಡಿ. ಮನೆ ಸಂಖ್ಯೆ ಬೇಡ.":"Select the exact workplace for nearby searches, or enter an area. Avoid private flat numbers."}</small>
  </>;
}
