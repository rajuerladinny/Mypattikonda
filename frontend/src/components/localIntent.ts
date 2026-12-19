// Nearest-example classifier. Character trigrams let a misspelled word vote for a
// category. Keep unrecognised tokens for a literal name / landmark lookup.
const examples: Record<string,string> = {
  pharmacies:"pharmacy|pharmacies|chemist|medicines|medical store|ಔಷಧಿ|ಔಷಧಾಲಯ|ಮೆಡಿಕಲ್|మందుల దుకాణం|ఫార్మసీ|మెడికల్",
  kirana:"grocery|groceries|supermarket|kirana|ದಿನಸಿ|ಕಿರಾಣಿ|కిరాణా|సూపర్ మార్కెట్",
  schools:"school|schools|ಶಾಲೆ|ಶಾಲೆಗಳು|పాఠశాలలు|స్కూల్",
  colleges:"college|colleges|ಕಾಲೇಜು|కళాశాల|కాలేజీ",
  "tuition-preschools":"preschool|pre school|tuition|dance school|ಪೂರ್ವಶಾಲೆ|ప్లే స్కూల్",
  restaurants:"restaurants|restaurant|food|dinner|lunch|breakfast|biryani|ಊಟ|ತಿಂಡಿ|భోజనం|టిఫిన్|బిర్యానీ",
  bakeries:"bakery|bakeries|cakes|ಬೇಕರಿ|బేకరీ",
  apartments:"apartment|apartments|flats|ಅಪಾರ್ಟ್‌ಮೆಂಟ್|అపార్ట్‌మెంట్",
  hospitals:"hospital|hospitals|doctor|clinic|ಆಸ್ಪತ್ರೆ|ఆసుపత్రి",
  "places-of-worship":"temple|temples|church|mosque|ದೇವಾಲಯ|గుడి",
  "cafes-juice":"cafe|coffee|juice|tea|ಕಾಫಿ|కాఫీ", salons:"salon|salons|barber",
  "banks-atms":"atm|bank|banks", "auto-repair":"mechanic|garage", "fruit-veg-flowers":"vegetables|fruits|flowers",
  "gyms-yoga":"gym|yoga", parks:"park|parks", "pet-care":"vet|pet care",
  "transport-stops":"bus stop|metro", "repairs-services":"tailor|laundry", "home-hardware":"hardware",
  "hotels-lodges":"hotel|lodge", "stationery-gifts":"stationery|gifts", "malls-entertainment":"mall|cinema",
};

const grams = (word:string) => {
  const s = " "+word+" ";
  return new Set(Array.from({length:word.length}, (_,i)=>s.slice(i,i+3)));
};
const samples = Object.entries(examples).flatMap(([category,list]) =>
  list.split("|").map(word=>({category,word,features:grams(word)}))).sort((a,b)=>b.word.length-a.word.length);

export function interpret(question:string) {
  const text = question.toLowerCase().normalize().replace(/\b(skool|scool)\b/g,"school").replace(/(\d)\.(\d)/g,"$1decimal$2").replace(/[?!.,]/g," ").replace(/\s+/g," ").trim();
  const range = text.match(/(\d+)\s*(?:km|kilomet(?:re|er)s?|ಕಿಮೀ|కి\s*మీ|కిమీ)/);
  const radius = range ? Number(range[1]) : undefined;
  const open = /\bopen\b|ತೆರೆದ|ತೆರೆಯ|ఓపెన్|తెరిచ/.test(text);
  const veg = /\b(?:pure veg|veg|vegetarian)\b|ಶಾಕಾಹಾರ|శాకాహార/.test(text);
  const food = /biryani|బిర్యానీ/.test(text) ? "biryani" : /breakfast|ತಿಂಡಿ|టిఫిన్/.test(text) ? "breakfast" : "";
  const unsupported = /decimal|₹|\d+\s*(rs|rupees)|\b(rent|price|under|fees?|delivery|deliver|cbse|icse|cheap|closed|tomorrow|non[ -]?veg|best|rating|24 hours)\b/.test(text)
    || (radius!==undefined && ![1,3,5].includes(radius));
  const cleaned = text.replace(/ಶಾಕಾಹಾರ\S*|శాకాహార\S*/g," ").replace(range?.[0] || "", " ")
    .replace(/\b(which|where|what|is|are|can|i|find|me|near|nearby|here|my|home|within|in|the|show|a|an|any|closest|nearest|around|now|open|pure|veg|vegetarian|please|for|to|places|beside|next)\b/g," ")
    .replace(/(ಈಗ|ಹತ್ತಿರದ?|ತೆರೆದ\S*|ಯಾವ|ಇವೆ|ಒಳಗೆ|దగ్గర|సమీపంలో|ఇప్పుడు|తెరిచ\S*|ఓపెన్|ఉన్నాయి|లోపు|ఏవి)/g," ")
    .replace(/\s+/g," ").trim();
  let category="", token="", best=0.54;
  for (const sample of samples) {
    if ((" "+cleaned+" ").includes(" "+sample.word+" ")) {
      category=sample.category; token=sample.word; break;
    }
    for (const word of cleaned.split(" ")) {
      if(word.length<5 || sample.word.includes(" ")) continue;
      const x=grams(word);
      const score=[...x].filter(g=>sample.features.has(g)).length/Math.sqrt(x.size*sample.features.size);
      if(score>best){best=score;category=sample.category;token=word;}
    }
  }
  const name=(" "+cleaned+" ").replace(" "+token+" "," ").replace(/\b(restaurants?|biryani|breakfast)\b|బిర్యానీ|ಟಿಫಿನ್|ತಿಂಡಿ/g," ").trim();
  return {category:category || (veg || food ? "restaurants" : ""),name,open,radius,veg,food,unsupported};
}

// Only complete filter-only replies can inherit a search. A new name,
// category or unsupported constraint must never silently reuse old results.
export function followUp(value:string, previous:ReturnType<typeof interpret>){
  if(previous.unsupported || !(previous.category || previous.name)) return;
  const text=value.normalize().toLowerCase().replace(/[?.!]+$/,"").trim().replace(/\s+/g," ");
  const range=text.match(/^(?:(?:what about|how about|expand to|within|try|show within) )?([135])\s*(?:km|kilomet(?:re|er)s?|ಕಿಮೀ|కి\s*మీ|కిమీ)(?: ಒಳಗೆ| లోపు)?$/);
  if(range) return {...previous,radius:Number(range[1])};
  if(/^(?:(?:only )?open now(?: only)?|which (?:are|ones are) open(?: now)?|ಈಗ ತೆರೆದಿರುವುದು|ఇప్పుడు ఓపెన్)$/.test(text))
    return {...previous,open:true,radius:undefined};
  if(/^(?:any hours|show all hours|ಎಲ್ಲ ಸಮಯ|అన్ని సమయాలు)$/.test(text))
    return {...previous,open:false,radius:undefined};
}
