/* 90s Memories: "Do you remember?" cards with an "I remember!" count, residents' memories and old photos
   (an editor approves each one), and a short quiz. All words are our own; quiz answers are checked facts. */

import { Img } from "../components/lowData";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useShrunkPhoto } from "../components/photoShrink";
import { ReportButton, ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useTitle } from "../util";

interface Photo { src: string; width: number | null; height: number | null; variants: { width: number; height: number; url: string }[] }
export interface Memory { author?: string | null; id: number; body: string; place: string | null; year_text: string | null; name: string | null; lang: string; published_at: string | null; photo: Photo | null }
interface NinetiesData { counts: Record<string, number>; mine: string[]; memories: Memory[] }

/* img: a freely licensed photo in public/assets/nineties (credits in CREDITS.md there). */
interface Card { key: string; icon: string; en: string; te: string; enText: string; teText: string; img?: { file: string; alt: string; credit: string; source: string } }
interface Group { id: string; icon: string; en: string; te: string; cards: Card[] }

/* Keys must match CARD_KEYS in backend/app/routers/nineties.py. */
const GROUPS: Group[] = [
  { id: "tv", icon: "📺", en: "TV and radio", te: "టీవీ, రేడియో", cards: [
    { key: "antenna", icon: "📡", en: "Turning the antenna", te: "యాంటెన్నా తిప్పడం",
      enText: "One person on the roof turning the antenna, another shouting from below: \"Now it's clear! No, go back!\"",
      teText: "ఒకరు మేడ మీద యాంటెన్నా తిప్పుతుంటే, కింద నుండి ఇంకొకరు \"ఇప్పుడు వచ్చింది! లేదు, వెనక్కి!\" అని అరవడం.",
      img: {file: "antenna.webp", alt: "A TV antenna on a rooftop in Kakinada", credit: "Adityamadhav83 / Wikimedia Commons (CC BY-SA 4.0)", source: "https://commons.wikimedia.org/wiki/File:A_television_antenna_in_Kakinada.JPG"} },
    { key: "doordarshan", icon: "📺", en: "One channel, whole street", te: "ఒకే ఛానెల్, వీధి అంతా",
      enText: "For years Doordarshan was the only channel, and the house with a TV had the whole street sitting on its floor.",
      teText: "చాలా ఏళ్లు దూరదర్శన్ ఒక్కటే ఛానెల్. టీవీ ఉన్న ఇంట్లో నేల మీద వీధి అంతా కూర్చునేది." },
    { key: "radio", icon: "📻", en: "The radio in the morning", te: "పొద్దున్నే రేడియో",
      enText: "The day started with the radio: news, film songs, and someone turning the knob to find the station.",
      teText: "రోజు రేడియోతో మొదలయ్యేది: వార్తలు, సినిమా పాటలు, స్టేషన్ కోసం నాబ్ తిప్పడం.",
      img: {file: "radio.webp", alt: "An old radio-cum-tape recorder", credit: "రవిచంద్ర / Wikimedia Commons (CC BY-SA 3.0)", source: "https://commons.wikimedia.org/wiki/File:National_Panasonic_Radio_cum_Taperecorder.jpg"} },
    { key: "cassette", icon: "📼", en: "Rewinding with a pencil", te: "పెన్సిల్‌తో క్యాసెట్ రివైండ్",
      enText: "When the tape came out, a pencil in the cassette hole and patient turning fixed it. Saving the battery too.",
      teText: "టేప్ బయటకు వస్తే, క్యాసెట్ రంధ్రంలో పెన్సిల్ పెట్టి ఓపికగా తిప్పడం. బ్యాటరీ కూడా ఆదా.",
      img: {file: "cassette.webp", alt: "An audio cassette", credit: "Jacek Halicki / Wikimedia Commons (CC BY-SA 4.0)", source: "https://commons.wikimedia.org/wiki/File:2023_Kaseta_magnetofonowa_i_minikaseta_(2).jpg"} },
    { key: "vcr", icon: "📼", en: "Renting a VCR for the night", te: "రాత్రికి VCR అద్దెకు",
      enText: "Renting a VCR and a few video cassettes for one night, and the family watching two or three films back to back.",
      teText: "ఒక రాత్రికి VCR, కొన్ని వీడియో క్యాసెట్లు అద్దెకు తెచ్చి, కుటుంబమంతా వరుసగా రెండు మూడు సినిమాలు చూడటం." },
    { key: "film-roll", icon: "📷", en: "A film roll of 36 photos", te: "36 ఫోటోల ఫిల్మ్ రోల్",
      enText: "Thinking twice before each click, then waiting days at the photo studio to see how the prints came out.",
      teText: "ప్రతి క్లిక్ ముందు రెండుసార్లు ఆలోచించడం, తర్వాత ప్రింట్లు ఎలా వచ్చాయో చూడటానికి ఫోటో స్టూడియోలో రోజులు ఎదురుచూడటం." },
  ] },
  { id: "home", icon: "🏠", en: "At home", te: "ఇంట్లో", cards: [
    { key: "std-booth", icon: "☎️", en: "The STD booth", te: "STD బూత్",
      enText: "Calling a relative in another town meant a trip to the yellow STD/PCO booth, watching the meter run.",
      teText: "వేరే ఊరి బంధువులకు ఫోన్ అంటే పసుపు రంగు STD/PCO బూత్‌కు వెళ్లి, మీటర్ తిరుగుతుంటే చూడటం.",
      img: {file: "std-booth.webp", alt: "A small yellow STD ISD PCO booth by the road", credit: "Flickr user banana chippy / Wikimedia Commons (CC BY-SA 3.0)", source: "https://commons.wikimedia.org/wiki/File:STD_ISD_PCO_India.jpg"} },
    { key: "coin-phone", icon: "🪙", en: "The one-rupee coin phone", te: "ఒక రూపాయి కాయిన్ ఫోన్",
      enText: "A coin box phone on the shop counter: drop a one-rupee coin, dial, and talk fast before the time ran out.",
      teText: "షాపు కౌంటర్ మీద కాయిన్ బాక్స్ ఫోన్: ఒక రూపాయి నాణెం వేసి, నంబర్ తిప్పి, టైమ్ అయిపోయేలోపు త్వరగా మాట్లాడటం.",
      img: {file: "coin-phone.webp", alt: "A yellow coin phone that says Use One Rupee Coin", credit: "McKay Savage from London, UK / Wikimedia Commons (CC BY 2.0)", source: "https://commons.wikimedia.org/wiki/File:India_-_Sights_%26_Culture_-_Ubiquitous_Public_Phone_(2508063572).jpg"} },
    { key: "dial-phone", icon: "☎️", en: "The dial phone at home", te: "ఇంట్లో డయల్ ఫోన్",
      enText: "The first landline in the street, dialling with one finger, and neighbours giving out your number for their calls.",
      teText: "వీధిలో మొదటి ల్యాండ్‌లైన్, ఒక వేలితో డయల్ తిప్పడం, ఇరుగుపొరుగు వాళ్లు తమ కాల్స్ కోసం మీ నంబర్ ఇవ్వడం." },
    { key: "letters", icon: "✉️", en: "Waiting for letters", te: "ఉత్తరం కోసం ఎదురుచూపు",
      enText: "Postcards and blue inland letters, and the whole house gathering when the postman came.",
      teText: "పోస్ట్ కార్డులు, నీలం ఇన్‌లాండ్ లెటర్లు. పోస్ట్‌మ్యాన్ వస్తే ఇల్లంతా చుట్టూ చేరడం.",
      img: {file: "letters.webp", alt: "A blue inland letter card", credit: "Veera.sj / Wikimedia Commons (CC BY-SA 4.0)", source: "https://commons.wikimedia.org/wiki/File:Inland_Letter_-_India.jpg"} },
    { key: "power-cut", icon: "🪔", en: "Power cut evenings", te: "కరెంట్ పోయిన సాయంత్రాలు",
      enText: "When the power went, out came the lantern, everyone moved to the terrace, and the stories began.",
      teText: "కరెంట్ పోతే లాంతరు వెలిగించి, అందరూ మేడ మీదకు చేరి, కథలు మొదలు.",
      img: {file: "power-cut.webp", alt: "An old kerosene lantern", credit: "Geossegawa / Wikimedia Commons (CC BY 4.0)", source: "https://commons.wikimedia.org/wiki/File:Kerosene_Lamp_and_glass_01.jpg"} },
    { key: "cinema-hall", icon: "🎞️", en: "The cinema hall", te: "సినిమా హాల్",
      enText: "Queueing for tickets on release day, the cheapest seats at the front, and whistles when the hero came on.",
      teText: "విడుదల రోజు టికెట్ కోసం క్యూ, ముందు వరుసలో తక్కువ ధర టికెట్లు, హీరో రాగానే ఈలలు.",
      img: {file: "cinema-hall.webp", alt: "The balcony ticket counter of an old single-screen cinema", credit: "DesiBoy101 / Wikimedia Commons (CC BY 4.0)", source: "https://commons.wikimedia.org/wiki/File:Ticket_counter_for_balcony_at_Alankar_Cinema,_Pune.jpg"} },
  ] },
  { id: "school", icon: "🏫", en: "School days", te: "బడి రోజులు", cards: [
    { key: "slate", icon: "🪨", en: "Slate and slate pencil", te: "పలక, బలపం",
      enText: "Writing on a slate, wiping it with your hand, and sometimes tasting the slate pencil.",
      teText: "పలక మీద రాయడం, చేత్తో తుడవడం, అప్పుడప్పుడూ బలపం రుచి చూడటం.",
      img: {file: "slate.webp", alt: "A writing slate", credit: "Petr Adam Dohnálek / Wikimedia Commons (CC BY-SA 3.0 cz)", source: "https://commons.wikimedia.org/wiki/File:B%C5%99idlicov%C3%A1_psac%C3%AD_tabulka_004.jpg"} },
    { key: "ink-pen", icon: "🖋️", en: "Ink pen and blue fingers", te: "ఇంకు పెన్, నీలం వేళ్లు",
      enText: "Filling the fountain pen from the ink bottle, and blue fingers all day after.",
      teText: "ఇంకు సీసా నుండి పెన్ నింపడం, ఆ తర్వాత రోజంతా నీలం రంగు వేళ్లు.",
      img: {file: "ink-pen.webp", alt: "Fountain pens and ink bottles", credit: "Jose Camões Silva / Wikimedia Commons (CC BY 2.0)", source: "https://commons.wikimedia.org/wiki/File:Pens_and_ink_(5964948286).jpg"} },
    { key: "computer-class", icon: "🖥️", en: "The first computer class", te: "మొదటి కంప్యూటర్ క్లాస్",
      enText: "Taking off your chappals outside the computer room, and a few students sharing one big boxy monitor.",
      teText: "కంప్యూటర్ గది బయట చెప్పులు విప్పడం, ఒక పెద్ద డబ్బా మానిటర్ ముందు కొంతమంది పిల్లలు కలిసి కూర్చోవడం." },
  ] },
  { id: "games", icon: "🏏", en: "Games outside", te: "బయట ఆటలు", cards: [
    { key: "goli", icon: "🔮", en: "Marbles (golilu)", te: "గోలీలు",
      enText: "A pocket full of glass marbles, a small hole in the ground, and winning your friend's best one.",
      teText: "జేబు నిండా గోలీలు, నేల మీద చిన్న గుంట, స్నేహితుడి మంచి గోలీ గెలవడం.",
      img: {file: "goli.webp", alt: "Coloured glass marbles", credit: "Conrad 7 / Wikimedia Commons (CC0)", source: "https://commons.wikimedia.org/wiki/File:Several_marbles.jpg"} },
    { key: "gilli-danda", icon: "🪵", en: "Gilli-danda", te: "బిళ్లంగోడు",
      enText: "A short stick, a long stick, and a lot of running. And a window or two at risk.",
      teText: "చిన్న బిళ్ల, పొడవు కర్ర, చాలా పరుగు. ఒకటో రెండో కిటికీలు ప్రమాదంలో.",
      img: {file: "gilli-danda.webp", alt: "Children playing gilli-danda on open ground", credit: "Srvyadav / Wikimedia Commons (CC BY-SA 4.0)", source: "https://commons.wikimedia.org/wiki/File:Jgp_gilli_danda.jpg"} },
    { key: "street-cricket", icon: "🏏", en: "Street cricket", te: "వీధి క్రికెట్",
      enText: "Stones for stumps, \"one tip one hand\", and the ball lost in the neighbour's compound.",
      teText: "రాళ్లే వికెట్లు, \"ఒన్ టిప్ ఒన్ హ్యాండ్\", పక్కింటి కాంపౌండ్‌లో పడిపోయిన బంతి." },
  ] },
  { id: "treats", icon: "🍧", en: "Treats and outings", te: "తినుబండారాలు, తిరుగుళ్లు", cards: [
    { key: "goli-soda", icon: "🫧", en: "Goli soda", te: "గోలీ సోడా",
      enText: "The pop of pushing the marble down into the bottle, and the fizz up your nose.",
      teText: "సీసాలోకి గోలీ నొక్కితే వచ్చే \"టప్\" శబ్దం, ముక్కులోకి ఎక్కే గ్యాస్." },
    { key: "ice-cart", icon: "🍡", en: "The ice-stick cart", te: "పుల్ల ఐస్ బండి",
      enText: "The bell of the ice-stick cart in the afternoon heat, and running out with a coin in hand.",
      teText: "మధ్యాహ్నం ఎండలో పుల్ల ఐస్ బండి గంట, చేతిలో నాణెంతో బయటకు పరుగు." },
    { key: "cycle-hire", icon: "🚲", en: "Cycle on hire", te: "అద్దె సైకిల్",
      enText: "Hiring a cycle by the hour from the shop, and learning to ride it under the bar.",
      teText: "షాపులో గంటకు సైకిల్ అద్దెకు తీసుకుని, బార్ కింద నుండి తొక్కడం నేర్చుకోవడం." },
  ] },
  { id: "style", icon: "👕", en: "Clothes and style", te: "బట్టలు, స్టైల్", cards: [
    { key: "tailor", icon: "🧵", en: "New clothes from the tailor", te: "టైలర్ దగ్గర కొత్త బట్టలు",
      enText: "Buying cloth before the festival, the tailor's tape round your waist, and going back every day to ask \"Is it ready?\"",
      teText: "పండగ ముందు బట్ట కొనడం, టైలర్ నడుము చుట్టూ టేప్ కొలవడం, \"అయిపోయిందా?\" అని రోజూ వెళ్లి అడగడం." },
  ] },
  { id: "vehicles", icon: "🛵", en: "On the road", te: "రోడ్డు మీద", cards: [
    { key: "scooter", icon: "🛵", en: "Tilting the scooter to start it", te: "స్కూటర్ వంచి స్టార్ట్ చేయడం",
      enText: "When the scooter wouldn't start, tilting it to one side and kicking again. Then the whole family on it, the little one standing in front.",
      teText: "స్కూటర్ స్టార్ట్ కాకపోతే ఒక పక్కకు వంచి మళ్లీ కిక్ కొట్టడం. తర్వాత కుటుంబమంతా దాని మీద, చిన్నోడు ముందు నిలబడి." },
    { key: "moped", icon: "🛵", en: "The moped with pedals", te: "పెడల్స్ ఉన్న మోపెడ్",
      enText: "Pedalling to start it, pedalling again up the slope, and a bag of vegetables hanging from the handle.",
      teText: "స్టార్ట్ చేయడానికి పెడల్ తొక్కడం, ఎత్తు వస్తే మళ్లీ పెడల్, హ్యాండిల్‌కు కూరగాయల సంచి." },
    { key: "ambassador", icon: "🚖", en: "The Ambassador car", te: "అంబాసిడర్ కారు",
      enText: "The rounded Ambassador: the officers' car, the wedding car, and the taxi that took the whole family to the railway station.",
      teText: "గుండ్రటి అంబాసిడర్: ఆఫీసర్ల కారు, పెళ్లి కారు, కుటుంబమంతా రైల్వే స్టేషన్‌కు వెళ్లిన టాక్సీ." },
    { key: "motorbike", icon: "🏍️", en: "The bike you could hear coming", te: "దూరం నుండే వినిపించే బైక్",
      enText: "A heavy motorcycle you could hear from the next street, and children running out to watch it go past.",
      teText: "పక్క వీధి నుండే శబ్దం వినిపించే బరువైన బైక్, అది వెళ్తుంటే చూడటానికి బయటకు పరుగెత్తే పిల్లలు." },
  ] },
];

/* Every answer is a checked public fact. Keep to things with a clear, well-recorded date. */
interface Q { en: string; te: string; options: [string, string][]; answer: number }
const QUIZ: Q[] = [
  { en: "In which year was the first mobile phone call made in India?", te: "భారతదేశంలో మొదటి మొబైల్ ఫోన్ కాల్ ఏ సంవత్సరంలో జరిగింది?",
    options: [["1991", "1991"], ["1995", "1995"], ["1998", "1998"], ["2000", "2000"]], answer: 1 },
  { en: "VSNL started India's public internet service in…", te: "VSNL భారతదేశంలో ప్రజలకు ఇంటర్నెట్ సేవ ప్రారంభించిన సంవత్సరం…",
    options: [["1990", "1990"], ["1993", "1993"], ["1995", "1995"], ["1999", "1999"]], answer: 2 },
  { en: "Who won the 1996 Cricket World Cup?", te: "1996 క్రికెట్ ప్రపంచ కప్ ఎవరు గెలిచారు?",
    options: [["India", "భారత్"], ["Australia", "ఆస్ట్రేలియా"], ["Sri Lanka", "శ్రీలంక"], ["Pakistan", "పాకిస్తాన్"]], answer: 2 },
  { en: "The 1996 World Cup final was played in which city?", te: "1996 ప్రపంచ కప్ ఫైనల్ ఏ నగరంలో జరిగింది?",
    options: [["Kolkata", "కోల్‌కతా"], ["Lahore", "లాహోర్"], ["Colombo", "కొలంబో"], ["Mumbai", "ముంబై"]], answer: 1 },
  { en: "Who was Prime Minister when India's economic reforms began in 1991?", te: "1991లో ఆర్థిక సంస్కరణలు మొదలైనప్పుడు ప్రధానమంత్రి ఎవరు?",
    options: [["Rajiv Gandhi", "రాజీవ్ గాంధీ"], ["P. V. Narasimha Rao", "పి. వి. నరసింహారావు"], ["V. P. Singh", "వి. పి. సింగ్"], ["Atal Bihari Vajpayee", "అటల్ బిహారీ వాజ్‌పేయి"]], answer: 1 },
  { en: "Who was the Finance Minister who presented the 1991 reform budget?", te: "1991 సంస్కరణల బడ్జెట్ ప్రవేశపెట్టిన ఆర్థిక మంత్రి ఎవరు?",
    options: [["Manmohan Singh", "మన్మోహన్ సింగ్"], ["P. Chidambaram", "పి. చిదంబరం"], ["Yashwant Sinha", "యశ్వంత్ సిన్హా"], ["Pranab Mukherjee", "ప్రణబ్ ముఖర్జీ"]], answer: 0 },
  { en: "In which year did N. Chandrababu Naidu first become Chief Minister of Andhra Pradesh?", te: "నారా చంద్రబాబు నాయుడు మొదటిసారి ఆంధ్రప్రదేశ్ ముఖ్యమంత్రి అయింది ఏ సంవత్సరంలో?",
    options: [["1994", "1994"], ["1995", "1995"], ["1999", "1999"], ["2004", "2004"]], answer: 1 },
  { en: "Cyber Towers, the first building of HITEC City in Hyderabad, opened in…", te: "హైదరాబాద్ హైటెక్ సిటీలో మొదటి భవనం సైబర్ టవర్స్ ప్రారంభమైన సంవత్సరం…",
    options: [["1995", "1995"], ["1998", "1998"], ["2001", "2001"], ["2004", "2004"]], answer: 1 },
  { en: "India's nuclear tests at Pokhran (Pokhran-II) took place in…", te: "పోఖ్రాన్‌లో భారత అణు పరీక్షలు (పోఖ్రాన్-II) జరిగిన సంవత్సరం…",
    options: [["1974", "1974"], ["1996", "1996"], ["1998", "1998"], ["1999", "1999"]], answer: 2 },
  { en: "The Kargil war was fought in…", te: "కార్గిల్ యుద్ధం జరిగిన సంవత్సరం…",
    options: [["1997", "1997"], ["1998", "1998"], ["1999", "1999"], ["2001", "2001"]], answer: 2 },
  { en: "Which Indian won an individual Olympic bronze medal in tennis at Atlanta 1996?", te: "1996 అట్లాంటా ఒలింపిక్స్‌లో టెన్నిస్‌లో కాంస్య పతకం గెలిచిన భారతీయుడు ఎవరు?",
    options: [["Mahesh Bhupathi", "మహేష్ భూపతి"], ["Leander Paes", "లియాండర్ పేస్"], ["Vijay Amritraj", "విజయ్ అమృతరాజ్"], ["Ramesh Krishnan", "రమేష్ కృష్ణన్"]], answer: 1 },
  { en: "India celebrated 50 years of Independence in…", te: "భారత స్వాతంత్ర్యానికి 50 ఏళ్లు పూర్తయింది ఏ సంవత్సరంలో?",
    options: [["1992", "1992"], ["1995", "1995"], ["1997", "1997"], ["2000", "2000"]], answer: 2 },
  { en: "Mahesh Babu's first film as the lead hero, Rajakumarudu, released in…", te: "మహేష్ బాబు హీరోగా మొదటి సినిమా \"రాజకుమారుడు\" విడుదలైన సంవత్సరం…",
    options: [["1996", "1996"], ["1999", "1999"], ["2001", "2001"], ["2003", "2003"]], answer: 1 },
];

const photoUrl = (p: Photo, want = 640) => (p.variants.find((v) => v.width >= want) ?? p.variants[p.variants.length - 1])?.url ?? p.src;
const ROUNDS = 8;

export function Nineties() {
  const { pick } = useLang();
  useTitle(pick("Remember the 90s?", "90ల జ్ఞాపకాలు"));
  const q = useQuery({ queryKey: ["nineties"], queryFn: () => request<NinetiesData>("/nineties") });
  const total = useMemo(() => Object.values(q.data?.counts ?? {}).reduce((a, b) => a + b, 0), [q.data]);
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {pick("90s Memories", "90ల జ్ఞాపకాలు")}</nav>
      <section className="n90-hero">
        <span aria-hidden="true" className="n90-hero-tape">📼</span>
        <p className="tech-eyebrow">🙋 {pick("90s Memories", "90ల జ్ఞాపకాలు")}</p>
        <h1>{pick("Remember the 90s in {town}?", "{townTe}లో 90లు గుర్తున్నాయా?")}</h1>
        <p className="tech-lead">{pick("Antenna on the roof, letters from relatives, goli soda and street cricket till the light went. Tap the ones you remember, share an old photo of the town, and try the quiz.",
          "మేడ మీద యాంటెన్నా, బంధువుల ఉత్తరాలు, గోలీ సోడా, చీకటి పడేవరకు వీధి క్రికెట్. మీకు గుర్తున్నవి నొక్కండి, ఊరి పాత ఫోటో పంపండి, క్విజ్ ఆడండి.")}</p>
        <div className="tech-jump">
          <a href="#n90-cards">🙋 {pick("Do you remember?", "గుర్తుందా?")}</a>
          <a href="#n90-memories">📷 {pick("Old photos and memories", "పాత ఫోటోలు, జ్ఞాపకాలు")}</a>
          <a href="#n90-quiz">❓ {pick("90s quiz", "90ల క్విజ్")}</a>
          <ShareButton path="/90s" text={pick("Remember the 90s? Tap what you remember:", "90లు గుర్తున్నాయా? మీకు గుర్తున్నవి నొక్కండి:")} />
        </div>
        {total > 0 && <p className="n90-total">{pick(total === 1 ? `1 person tapped "I remember!" so far` : `${total} taps of "I remember!" so far`, `ఇప్పటివరకు ${total} సార్లు "నాకు గుర్తుంది!"`)}</p>}
      </section>

      <section className="tech-block" aria-labelledby="n90-cards">
        <div className="tech-block-head"><h2 id="n90-cards">🙋 {pick("Do you remember?", "మీకు గుర్తుందా?")}</h2></div>
        {GROUPS.map((g) => (
          <div key={g.id} className="n90-group">
            <h3>{g.icon} {pick(g.en, g.te)}</h3>
            <ul className="n90-cards">{g.cards.map((c) => <CardItem key={c.key} c={c} data={q.data} />)}</ul>
          </div>))}
      </section>

      <Memories data={q.data} />
      <Quiz />

      <p className="small muted" style={{ marginTop: 24, maxWidth: 720 }}>{pick(
        "These are everyday memories, written by us. The quiz answers are from well-recorded public events. Spotted a mistake?",
        "ఇవి మేము రాసిన రోజువారీ జ్ఞాపకాలు. క్విజ్ సమాధానాలు నమోదైన బహిరంగ సంఘటనల నుండి. తప్పు కనిపించిందా?")}
        {" "}<Link to="/contact">{pick("Tell us", "మాకు చెప్పండి")}</Link></p>
    </div>
  );
}

function CardItem({ c, data }: { c: Card; data?: NinetiesData }) {
  const { pick } = useLang();
  const qc = useQueryClient();
  const mine = data?.mine.includes(c.key) ?? false;
  const count = data?.counts[c.key] ?? 0;
  const m = useMutation({
    mutationFn: () => request<{ card: string; count: number }>(`/nineties/remember/${c.key}`, { method: "POST" }),
    onSuccess: (r) => qc.setQueryData<NinetiesData>(["nineties"], (old) => old && ({
      ...old, counts: { ...old.counts, [r.card]: r.count }, mine: old.mine.includes(r.card) ? old.mine : [...old.mine, r.card] })),
  });
  return (
    <li className={`n90-card${mine ? " is-mine" : ""}${c.img ? " has-photo" : ""}`}>
      {c.img && (
        <figure className="n90-card-photo">
          <Img src={`/assets/nineties/${c.img.file}`} alt={c.img.alt} loading="lazy" decoding="async" width={640} height={480} />
          <figcaption><a href={c.img.source} target="_blank" rel="noopener noreferrer">{pick("Photo", "ఫోటో")}: {c.img.credit}</a></figcaption>
        </figure>)}
      <span className="n90-card-icon" aria-hidden="true">{c.icon}</span>
      <div className="n90-card-body">
        <strong>{pick(c.en, c.te)}</strong>
        <p>{pick(c.enText, c.teText)}</p>
        <button type="button" className="n90-remember" aria-pressed={mine} disabled={mine || m.isPending || !data} onClick={() => m.mutate()}>
          🙋 {mine ? pick("You remember!", "మీకు గుర్తుంది!") : pick("I remember!", "నాకు గుర్తుంది!")}
          {count > 0 && <span className="n90-count">{count}</span>}
        </button>
      </div>
    </li>
  );
}

function Memories({ data }: { data?: NinetiesData }) {
  const { pick } = useLang();
  const [open, setOpen] = useState(false);
  const list = data?.memories ?? [];
  return (
    <section className="tech-block" aria-labelledby="n90-memories">
      <div className="tech-block-head">
        <h2 id="n90-memories">📷 {pick("Old photos and memories of {town}", "{townTe} పాత ఫోటోలు, జ్ఞాపకాలు")}</h2>
        {!open && <button type="button" className="btn" onClick={() => setOpen(true)}>✍️ {pick("Share your memory", "మీ జ్ఞాపకం పంచుకోండి")}</button>}
      </div>
      {open && <MemoryForm onClose={() => setOpen(false)} />}
      {list.length === 0 ? (
        <p className="panel panel-mist">{pick("No memories yet. Have an old photo of the bus stand, the market, a school day or a wedding? Be the first to share it.",
          "ఇంకా జ్ఞాపకాలు లేవు. బస్టాండ్, మార్కెట్, బడి రోజు, పెళ్లి పాత ఫోటో ఉందా? మొదట మీరే పంచుకోండి.")}</p>
      ) : (
        <ul className="n90-memories">{list.map((m) => (
          <li key={m.id} className="n90-memory">
            {m.photo && <Img src={photoUrl(m.photo)} alt="" loading="lazy" width={m.photo.width ?? undefined} height={m.photo.height ?? undefined} />}
            <div className="n90-memory-text">
              <p>{m.body}</p>
              <p className="small muted">{[m.place, m.year_text, m.name && `${pick("by", "పంపినవారు")} ${m.name}`].filter(Boolean).join(" · ")}</p>
              <div className="post-actions"><ReportButton kind="memory" id={m.id} author={m.author} name={m.name} /></div>
            </div>
          </li>))}</ul>
      )}
    </section>
  );
}

function MemoryForm({ onClose }: { onClose: () => void }) {
  const { pick, lang } = useLang();
  const [f, setF] = useState({ body: "", place: "", year_text: "", name: "", contact_phone: "", website: "" });
  const [confirm, setConfirm] = useState(false);
  const { file: photo, choose: setPhoto, busy: photoBusy } = useShrunkPhoto();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => {
      const form = new FormData();
      Object.entries(f).forEach(([k, v]) => { if (v) form.set(k, v); });
      form.set("lang", lang === "en" ? "en" : "te");
      form.set("confirm", confirm ? "true" : "false");
      if (photo) form.set("photo", photo);
      return request<{ reference: string }>("/nineties/memories", { form });
    },
  });
  if (m.isSuccess) return (
    <div className="success" role="status" style={{ marginBottom: 16 }}>
      <p><strong>{pick("Thank you! An editor will look at your memory soon.", "ధన్యవాదాలు! ఎడిటర్ త్వరలో మీ జ్ఞాపకాన్ని చూస్తారు.")}</strong></p>
      <p className="small">{pick("Reference", "రిఫరెన్స్")}: {m.data.reference}</p>
      <button type="button" className="btn btn-quiet" onClick={onClose}>{pick("Close", "మూసివేయి")}</button>
    </div>
  );
  return (
    <form className="form panel" style={{ maxWidth: 720, marginBottom: 16 }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <div className="field"><label htmlFor="m-body">{pick("Your memory", "మీ జ్ఞాపకం")}</label>
        <textarea id="m-body" value={f.body} onChange={set("body")} required minLength={20} maxLength={600} rows={5}
          placeholder={pick("e.g. Every evening we waited at the bus stand for the town bus…", "ఉదా: ప్రతి సాయంత్రం బస్టాండ్‌లో ఊరి బస్సు కోసం ఎదురుచూసేవాళ్లం…")} />
        <span className="small muted">{f.body.length}/600</span></div>
      <div className="n90-form-row">
        <div className="field"><label htmlFor="m-place">{pick("Where", "ఎక్కడ")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
          <input id="m-place" className="input" value={f.place} onChange={set("place")} maxLength={120} /></div>
        <div className="field"><label htmlFor="m-year">{pick("When", "ఎప్పుడు")} <span className="muted">{pick("e.g. around 1995", "ఉదా: సుమారు 1995")}</span></label>
          <input id="m-year" className="input" value={f.year_text} onChange={set("year_text")} maxLength={40} /></div>
      </div>
      <div className="field"><label htmlFor="m-photo">{pick("Old photo", "పాత ఫోటో")} <span className="muted">{pick("optional: a phone photo of a printed photo is fine", "ఐచ్ఛికం: ప్రింట్ ఫోటోను ఫోన్‌తో తీసినా సరే")}</span></label>
        <input id="m-photo" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
      <div className="field"><label htmlFor="m-name">{pick("Your name, to show", "చూపించే మీ పేరు")} <span className="muted">{pick("optional", "ఐచ్ఛికం")}</span></label>
        <input id="m-name" className="input" value={f.name} onChange={set("name")} maxLength={80} /></div>
      <div className="field"><label htmlFor="m-phone">{pick("Your mobile (only for our editors, never shown)", "మీ మొబైల్ (ఎడిటర్లకు మాత్రమే, ఎప్పుడూ చూపించం)")}</label>
        <input id="m-phone" className="input" type="tel" value={f.contact_phone} onChange={set("contact_phone")} required autoComplete="tel" /></div>
      <label className="check" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} style={{ width: 22, height: 22 }} required />
        <span>{pick("This is my own memory, and the photo is mine or my family's (or I have permission to share it).",
          "ఇది నా జ్ఞాపకం. ఫోటో నాది లేదా మా కుటుంబానిది (లేదా పంచుకోవడానికి అనుమతి ఉంది).")}</span>
      </label>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
      <div className="btn-row">
        <button className="btn" disabled={m.isPending || photoBusy}>{pick("Send for checking", "పరిశీలనకు పంపండి")}</button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>{pick("Cancel", "రద్దు")}</button>
      </div>
    </form>
  );
}

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

function Quiz() {
  const { pick } = useLang();
  const [set, setSet] = useState(() => shuffle(QUIZ).slice(0, ROUNDS));
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const done = i >= set.length;
  const restart = () => { setSet(shuffle(QUIZ).slice(0, ROUNDS)); setI(0); setChosen(null); setScore(0); };
  const cur = set[i];
  return (
    <section className="tech-block" aria-labelledby="n90-quiz">
      <div className="tech-block-head"><h2 id="n90-quiz">❓ {pick("90s quiz", "90ల క్విజ్")}</h2>
        {!done && <span className="small muted">{i + 1} / {set.length}</span>}</div>
      <div className="n90-quiz panel">
        {done ? (
          <div role="status">
            <p className="n90-score">{score} / {set.length}</p>
            <p>{score >= set.length - 1 ? pick("A true 90s kid! 🏆", "నిజమైన 90ల పిల్లలు! 🏆") : score >= set.length / 2 ? pick("Not bad at all! 👏", "బాగుంది! 👏") : pick("Ask the elders at home and try again! 😄", "ఇంట్లో పెద్దలను అడిగి మళ్లీ ప్రయత్నించండి! 😄")}</p>
            <div className="btn-row">
              <button type="button" className="btn" onClick={restart}>{pick("Play again", "మళ్లీ ఆడండి")}</button>
              <ShareButton path="/90s" text={pick(`I got ${score}/${set.length} in the 90s quiz. Can you beat me?`, `90ల క్విజ్‌లో నాకు ${score}/${set.length}. మీరు ఎంత?`)} />
            </div>
          </div>
        ) : (
          <>
            <p className="n90-question">{pick(cur.en, cur.te)}</p>
            <div className="n90-options">{cur.options.map((o, k) => {
              const state = chosen === null ? "" : k === cur.answer ? " is-right" : k === chosen ? " is-wrong" : "";
              return <button key={k} type="button" className={`n90-option${state}`} disabled={chosen !== null}
                onClick={() => { setChosen(k); if (k === cur.answer) setScore((s) => s + 1); }}>{pick(o[0], o[1])}</button>;
            })}</div>
            {chosen !== null && (
              <div className="n90-next">
                <span role="status">{chosen === cur.answer ? pick("Correct! ✅", "సరైనది! ✅") : `${pick("The answer is", "సమాధానం")}: ${pick(...cur.options[cur.answer])}`}</span>
                <button type="button" className="btn" onClick={() => { setI(i + 1); setChosen(null); }}>{i + 1 < set.length ? pick("Next", "తర్వాత") : pick("See score", "స్కోర్ చూడండి")}</button>
              </div>)}
          </>
        )}
      </div>
    </section>
  );
}
