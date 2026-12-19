// Accept a single grocery and an optional supported distance. Never silently
// drop a shop name, price ceiling, time constraint or second product.
const products:Record<string,string>={
  tomato:"tomato",tomatoes:"tomato","ಟೊಮೇಟೊ":"tomato","ಟೊಮ್ಯಾಟೊ":"tomato","టమాటా":"tomato",
  onion:"onion",onions:"onion","ಈರುಳ್ಳಿ":"onion","ఉల్లిపాయ":"onion",
  potato:"potato",potatoes:"potato","ಆಲೂಗಡ್ಡೆ":"potato","బంగాళాదుంప":"potato",
  carrot:"carrot",carrots:"carrot","ಕ್ಯಾರೆಟ್":"carrot","క్యారెట్":"carrot",
  "sona masoori rice":"rice-sona","ಸೋನ ಮಸೂರಿ ಅಕ್ಕಿ":"rice-sona","సోనా మసూరి బియ్యం":"rice-sona",
  "toor dal":"toor-dal","ತೊಗರಿ ಬೇಳೆ":"toor-dal","కందిపప్పు":"toor-dal",
  sugar:"sugar","ಸಕ್ಕರೆ":"sugar","చక్కెర":"sugar",atta:"atta","wheat atta":"atta","ಗೋಧಿ ಹಿಟ್ಟು":"atta","గోధుమ పిండి":"atta"
};
export function priceQuestion(value:string){
  const text=value.normalize().toLowerCase().trim().replace(/[?!]+$/,"");
  if(!/\b(prices?|cost|cheapest|rates?|compare|lowest)\b|ಬೆಲೆ|ధర/.test(text))return;
  const distance=text.match(/(?:^|\s)([135])\s*(?:km|kilometers?|kilometres?|ಕಿಮೀ|కిమీ)(?=\s|$)/);
  const item=text.replace(distance?.[0]??""," ").split(/\s+/)
    .filter(w=>!["where","can","i","buy","the","today","today's","what","is","are","compare","cheapest","lowest","for","of","price","prices","cost","rate","rates","within","near","me","nearby","in","ಬೆಲೆ","ಇಂದು","ಎಷ್ಟು","ಒಳಗೆ","ధర","ఈరోజు","ఎంత","లోపు"].includes(w)).join(" ").trim();
  if(!Object.hasOwn(products,item))return;
  return {id:products[item],km:distance?Number(distance[1]):undefined};
}
