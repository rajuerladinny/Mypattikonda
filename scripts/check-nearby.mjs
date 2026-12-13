// Run against the committed asset and a fresh Rust build. No network or dependencies.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const path = process.argv[2] || "frontend/src/wasm/nearby.wasm";
const shops = JSON.parse(readFileSync("frontend/src/components/kodigehalli-shops.json","utf8"));
const {instance:{exports:engine}} = await WebAssembly.instantiate(readFileSync(path),{});
const radians = Math.PI/180;
function distance(a,b){
  const x=a.latitude*radians,y=b.latitude*radians;
  const h=Math.sin((y-x)/2)**2+Math.cos(x)*Math.cos(y)*Math.sin((a.longitude-b.longitude)*radians/2)**2;
  return 12742*Math.asin(Math.sqrt(h));
}
const ids=new Map();
const id=value=>{
  const key=value.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,"");
  if(!ids.has(key))ids.set(key,ids.size+1);
  return key?ids.get(key):0;
};
let cases=0;
for(const anchor of [{latitude:13.004874,longitude:77.730565},...shops.filter((_,i)=>i%50===0)]){
  for(const radius of [1,3,5]){
    engine.begin(anchor.latitude,anchor.longitude,radius);
    const expected=[];
    const sorted=shops.map((s,i)=>{
      engine.candidate(i,id(s.name),id(s.kind),s.latitude,s.longitude,0,0);
      return {...s,i,km:distance(anchor,s)};
    }).filter(s=>s.km<=radius).sort((a,b)=>a.km-b.km);
    for(const shop of sorted){
      if(!expected.some(p=>id(shop.name)&&id(p.name)===id(shop.name)&&p.kind===shop.kind&&distance(p,shop)<0.025)){
        expected.push(shop);
      }
    }
    assert.equal(engine.rank(),expected.length);
    expected.forEach((s,i)=>{
      assert.equal(engine.index_at(i),s.i);
      assert.ok(Math.abs(engine.distance_at(i)-s.km)<1e-8);
    });
    cases++;
  }
}
console.log(path,shops.length,"shops,",cases,"reference comparisons passed");
