import vocab from "../../../data/search-keywords.json" with { type: "json" };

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
function keywords(term: string) {
  let query = " " + words(term).join(" ") + " ";
  for (const phrase of vocab.ignore) query = query.replaceAll(" " + phrase + " ", " ");
  for (const [phrase, key] of Object.entries(vocab.phrases)) {
    query = query.replaceAll(" " + phrase + " ", " " + key + " ");
  }
  // "barber shop", "mandula dukanam": the word for shop says nothing once another word names the kind of place.
  const found = words(query), known = Object.values(vocab.categories).flat();
  const rest = found.some(w => known.includes(w)) ? found.filter(w => !vocab.shop.includes(w)) : found;
  return rest.length ? rest : found;
}

function categories(word: string) {
  const entries = Object.entries(vocab.categories);
  const exact = entries.filter(([, keys]) => keys.includes(word));
  if (exact.length) return exact.map(([category]) => category);
  return entries.filter(([, keys]) => keys.some(key =>
    key.length >= 5 && Math.max(word.length, key.length) >= 6 && close(word, key)
  )).map(([category]) => category);
}

const filler=new Set(["near","nearby","beside","next","to","the","at","in","opposite","around","by"]);
type Place={name:string;area:string;category:string};

export function placeMatcher(term:string){
  const parts = keywords(term).filter(w => !filler.has(w));
  const filters = parts.map(categories);
  const keys = parts.filter((_, i) => !filters[i].length);
  const required = filters.filter(matches => matches.length);
  const needle = keys.join("");
  // A leading name followed by a category can be a business name. Only
  // accept a complete locality here, unless the visitor used a preposition.
  const nameFirst = required.length > 0 && !filters[0].length &&
    !words(term).some(w => filler.has(w) || vocab.ignore.includes(w));
  return (row:Place,aliases:string[]=[])=>{
    if (!required.every(matches => matches.includes(row.category))) return false;
    if (!needle) return required.length > 0;
    if (nameFirst && words(row.area).join("") === needle) return true;
    const fields = nameFirst ? [row.name, ...aliases] : [row.name, ...aliases, row.area];
    if(!keys.some(k=>/^[0-9]+$/.test(k)) && fields.some(field=>words(field).join("").includes(needle)))return true;
    if(!required.length && keys.every(w=>w.length<5)&&keys.length===1)return false;
    // Match all remaining terms in one field.
    return fields.some(field=>{
      const tokens=words(field);
      return keys.every(k=>tokens.some(w=>close(k,w)));
    });
  };
}
