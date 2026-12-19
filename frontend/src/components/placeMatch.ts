// Short words and numbers must match exactly. Allow a single edit or adjacent swap
// in a longer Latin word, so similar branch numbers never become interchangeable.
function close(a:string,b:string){
  if(a===b)return true;
  if(a.length<5 || !/^[a-z]+$/.test(a+b) || Math.abs(a.length-b.length)>1)return false;
  let i=0;
  while(i<a.length && a[i]===b[i])i++;
  if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

const words=(s:string)=>s.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[];
const filler=new Set(["near","nearby","beside","next","to","the","at","in","opposite","around","by"]);
type Place={name:string;area:string;category:string};

export function placeMatcher(term:string){
  const parts=words(term).map(w=>w==="skool"||w==="scool"?"school":w);
  const school=parts.some(w=>w==="schools"||w==="school");
  const keys=parts.filter(w=>!filler.has(w)&&w!=="schools"&&w!=="school");
  const needle=keys.join("");
  return (row:Place,aliases:string[]=[])=>{
    if(school && row.category!=="schools" && row.category!=="tuition-preschools")return false;
    if(!needle)return school;
    const fields=[row.name,...aliases,row.area];
    if(!keys.some(k=>/^[0-9]+$/.test(k)) && fields.some(field=>words(field).join("").includes(needle)))return true;
    if(keys.every(w=>w.length<5)&&keys.length===1)return false;
    // Match all terms in one field. A bakery in Kaveri Layout is not necessarily Kaveri Bakery.
    return fields.some(field=>{
      const tokens=words(field);
      return keys.every(k=>tokens.some(w=>close(k,w)));
    });
  };
}
