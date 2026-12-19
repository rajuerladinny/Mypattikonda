import { CollectiveBuy } from "../components/CollectiveBuy";
import { AskPrivately, EnquiryInbox, type Enquiry, type EnquiryAction } from "./MarketEnquiries";
import { ListingCard, ListingFields, MarketFilters, emptyFilter, listingData, matchesMarket, type Market } from "./MemberMarket";
import { AssociationSteps } from "../components/LocalOnboarding";
/* Members-only space for apartment associations (Kodigehalli pilot, M8).
 * - Residents without a link: find their association and ask to join (name and phone, no flat number).
 * - Members (link with a key after "#", kept on this phone): read and post; remove their own posts.
 * - The association manages members from its own page (MembersAdmin below) and can post as itself.
 * Nothing here is public: the server keeps these posts out of notices, search and the feed. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { formatShow, useTitle } from "../util";

type T3 = [string, string, string];
const MEMBER_STORE = "mana-ooru-member-key";
const SOCIETY_STORE = "mana-ooru-society-key";
const read = (k: string) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const KINDS: [string, string, T3][] = [
  ["discussion", "💬", ["Discussion", "చర్చ", "ಚರ್ಚೆ"]], ["event", "🎉", ["Event", "కార్యక్రమం", "ಕಾರ್ಯಕ್ರಮ"]],
  ["buy-sell", "🛒", ["Buy and sell", "కొనడం, అమ్మడం", "ಕೊಳ್ಳುವುದು, ಮಾರುವುದು"]],
  ["announcement", "📢", ["Announcement", "ప్రకటన", "ಪ್ರಕಟಣೆ"]], ["maintenance", "🔧", ["Maintenance contact", "నిర్వహణ సంప్రదింపు", "ನಿರ್ವಹಣೆ ಸಂಪರ್ಕ"]],
];
const ASSOCIATION_ONLY = new Set(["announcement", "maintenance"]);

interface Post { market?:Market|null; id: number; kind: string; body: string; created_at: string; by: string | null; mine: boolean; can_remove: boolean }
interface Space { enquiries?:Enquiry[]; society: { name: string; area: { name_en: string } | null }; me: string | null; posts: Post[] }

async function call<R>(headers: Record<string, string>, path: string, init?: RequestInit): Promise<R> {
  const r = await fetch(`/api${path}`, { ...init, headers: { ...headers, "X-Location": ooruSlug(), "Content-Type": "application/json" } });
  if (!r.ok) {
    const detail=(await r.json().catch(()=>({}))).detail;
    throw new Error(typeof detail==="string"?detail:`Please check your details (${r.status}).`);
  }
  return r.status === 204 ? (undefined as R) : r.json();
}

function useT() {
  const { lang } = useLang();
  return (x: T3) => x[lang === "en" ? 0 : lang === "te" ? 1 : 2];
}

export function SocietySpace() {
  const T = useT();
  useTitle(T(["Members space", "సభ్యుల స్థలం", "ಸದಸ್ಯರ ಸ್ಥಳ"]));
  const [who, setWho] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) { save(MEMBER_STORE, h); history.replaceState(null, "", window.location.pathname+window.location.search); }
    const member = h || read(MEMBER_STORE);
    const assoc = read(SOCIETY_STORE);
    setWho(member ? { "X-Member-Key": member } : assoc ? { "X-Society-Key": assoc } : {});
  }, []);
  if (!who) return null;
  const shortcut = new URLSearchParams(location.search).get("show");
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <h1>🏢 {T(["Members space", "సభ్యుల స్థలం", "ಸದಸ್ಯರ ಸ್ಥಳ"])}</h1>
      <p className="small muted">{T(["Only approved residents of your association can see this page. Don't share flat numbers, door codes or other private details.",
        "మీ సంఘం ఆమోదించిన నివాసితులు మాత్రమే ఈ పేజీ చూడగలరు. ఫ్లాట్ నంబర్లు, డోర్ కోడ్‌లు లాంటి ప్రైవేట్ వివరాలు పంచుకోకండి.",
        "ನಿಮ್ಮ ಸಂಘ ಅನುಮೋದಿಸಿದ ನಿವಾಸಿಗಳು ಮಾತ್ರ ಈ ಪುಟ ನೋಡಬಹುದು. ಫ್ಲಾಟ್ ಸಂಖ್ಯೆ, ಬಾಗಿಲು ಕೋಡ್ ಮುಂತಾದ ಖಾಸಗಿ ವಿವರ ಹಂಚಬೇಡಿ."])}</p>
      {ooruSlug()==="bengaluru" && !("X-Member-Key" in who) && (shortcut==="savings" || (shortcut==="buy" && !Object.keys(who).length)) &&
        <p className="panel panel-mist">{shortcut==="savings"
          ? T(["My savings opens with an approved resident link. Purchase history stays in the browser where you recorded it.","నా పొదుపు కోసం ఆమోదించిన సభ్యుల లింక్ అవసరం. చరిత్ర మీ బ్రౌజర్‌లో ఉంటుంది.","ನನ್ನ ಉಳಿತಾಯ ನೋಡಲು ಅನುಮೋದಿತ ನಿವಾಸಿಯ ಲಿಂಕ್ ಬೇಕು. ಖರೀದಿಯ ವಿವರಗಳು ದಾಖಲಿಸಿದ ಬ್ರೌಸರ್‌ನಲ್ಲೇ ಇರುತ್ತವೆ."])
          : T(["Join your apartment community to buy together. Your association must approve your membership first.","కలిసి కొనడానికి సంఘం ఆమోదం అవసరం.","ಒಟ್ಟಿಗೆ ಖರೀದಿಸಲು ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸಂಘದ ಅನುಮೋದನೆ ಬೇಕು."])}</p>}
      {Object.keys(who).length ? <Board who={who} onForget={() => { save(MEMBER_STORE, ""); setWho({}); }} /> : <>{ooruSlug()==="bengaluru" && <AssociationSteps resident/>}<JoinSpace /></>}
    </div>
  );
}

function JoinSpace() {
  const T = useT();
  const spaces = useQuery({ queryKey: ["society-spaces"], queryFn: () => request<{ id: number; name: string; area: { name_en: string } | null }[]>("/societies/spaces") });
  const [f, setF] = useState({ sid: "", name: "", phone: "", note: "", website: "" });
  const m = useMutation({ mutationFn: () => request(`/societies/${f.sid}/join-space`, { body: { name: f.name, phone: f.phone, note: f.note || null, website: f.website || null } }) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (m.isSuccess) return <p className="panel" role="status">✅ {T(["Sent. Your association will check and send you a private link.", "పంపాం. మీ సంఘం సరిచూసి ప్రైవేట్ లింక్ పంపుతుంది.", "ಕಳುಹಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಸಂಘ ಪರಿಶೀಲಿಸಿ ಖಾಸಗಿ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತದೆ."])}</p>;
  if (spaces.data && spaces.data.length === 0) return <p className="panel panel-mist">{T(["No association has opened a members space here yet.", "ఇక్కడ ఇంకా ఏ సంఘమూ సభ్యుల స్థలం తెరవలేదు.", "ಇಲ್ಲಿ ಇನ್ನೂ ಯಾವ ಸಂಘವೂ ಸದಸ್ಯರ ಸ್ಥಳ ತೆರೆದಿಲ್ಲ."])}{" "}
    <Link to="/society">{T(["Is your association on the site?", "మీ సంఘం సైట్‌లో ఉందా?", "ನಿಮ್ಮ ಸಂಘ ಸೈಟ್‌ನಲ್ಲಿದೆಯೇ?"])}</Link></p>;
  return (
    <form className="panel form" style={{ maxWidth: "none" }} onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
      <h2 style={{ marginTop: 0 }}>{T(["Ask to join", "చేరడానికి అడగండి", "ಸೇರಲು ಕೇಳಿ"])}</h2>
      <div className="field"><label htmlFor="ss-soc">{T(["Your association", "మీ సంఘం", "ನಿಮ್ಮ ಸಂಘ"])}</label>
        <select id="ss-soc" required value={f.sid} onChange={set("sid")}><option value="">—</option>
          {spaces.data?.map((s) => <option key={s.id} value={s.id}>{s.name}{s.area ? ` · ${s.area.name_en}` : ""}</option>)}</select></div>
      <div className="field"><label htmlFor="ss-name">{T(["Your name", "మీ పేరు", "ನಿಮ್ಮ ಹೆಸರು"])}</label>
        <input id="ss-name" className="input" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} /></div>
      <div className="field"><label htmlFor="ss-phone">{T(["Mobile number (only your association sees it)", "మొబైల్ నంబర్ (మీ సంఘం మాత్రమే చూస్తుంది)", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (ನಿಮ್ಮ ಸಂಘ ಮಾತ್ರ ನೋಡುತ್ತದೆ)"])}</label>
        <input id="ss-phone" className="input" required type="tel" inputMode="tel" maxLength={20} value={f.phone} onChange={set("phone")} style={{ maxWidth: 240 }} /></div>
      <div className="field"><label htmlFor="ss-note">{T(["Note for the committee (optional, e.g. tower or block)", "కమిటీకి గమనిక (ఐచ్ఛికం, ఉదా. టవర్ లేదా బ్లాక్)", "ಸಮಿತಿಗೆ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ, ಉದಾ. ಟವರ್ ಅಥವಾ ಬ್ಲಾಕ್)"])}</label>
        <input id="ss-note" className="input" maxLength={300} value={f.note} onChange={set("note")} /></div>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
      <button className="btn" disabled={m.isPending}>{T(["Send", "పంపండి", "ಕಳುಹಿಸಿ"])}</button>
      {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
    </form>
  );
}

function Board({ who, onForget }: { who: Record<string, string>; onForget: () => void }) {
  const T = useT();
  const { locale } = useLang();
  const qc = useQueryClient();
  const isAssoc = "X-Society-Key" in who;
  const [topic,setTopic]=useState(()=>new URLSearchParams(location.search).get("market")==="1"?"buy-sell":"");
  const market=topic==="buy-sell";
  const [filters,setFilters]=useState(emptyFilter);
  // Keep private listing IDs only in this mounted members board.
  const [picks,setPicks]=useState<number[]>([]);
  const [onlyPicks,setOnlyPicks]=useState(false);
  const [compose,setCompose]=useState(false);
  const [f,setF]=useState({kind:market?"buy-sell":isAssoc?"announcement":"discussion",body:""});
  const q=useQuery({queryKey:["society-space",who,market],refetchInterval:market?60000:false,retry:false,gcTime:0,refetchOnMount:"always",
    queryFn:()=>call<Space>(who,market?"/society/space?market=true":"/society/space")});
  const refresh=()=>qc.invalidateQueries({queryKey:["society-space"]});
  const enquiry=useMutation({
    mutationFn:(a:EnquiryAction)=>{
      const path="/society/space/";
      if(a.kind==="pickup") return call(who,path+"enquiries/"+a.id+"/pickup",{method:"POST",body:JSON.stringify(a.data)});
      if(a.kind==="ask") return call(who,path+"posts/"+a.id+"/enquiries",{method:"POST",body:JSON.stringify({question:a.question})});
      return call(who,path+"enquiries/"+a.id,a.kind==="withdraw"?{method:"DELETE"}:
        {method:"PATCH",body:JSON.stringify({reply:a.reply})});
    },
    onSettled:refresh,
  });
  const availability=useMutation({
    mutationFn:({id,status}:{id:number;status:string})=>call(who,`/society/space/posts/${id}/availability`,{method:"PATCH",body:JSON.stringify({status})}),
    onSuccess:refresh,
  });
  const post=useMutation({
    mutationFn:async(data:FormData)=>{
      const extra=f.kind==="buy-sell"?await listingData(data,T):{};
      await call(who,"/society/space/posts",{method:"POST",body:JSON.stringify({...f,...extra})});
    },
    onSuccess:()=>{
      setTopic(f.kind==="buy-sell"?"buy-sell":"");
      setFilters(emptyFilter);
      setCompose(false);
      setF({...f,body:""});
      return refresh();
    },
  });
  const remove = useMutation({ mutationFn: (id: number) => call(who, `/society/space/posts/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["society-space"] }) });
  if (q.isError) return <><p className="error-box" role="alert">{q.error.message}</p>
    {!isAssoc && <button type="button" className="btn btn-quiet" onClick={onForget}>{T(["Forget this link", "ఈ లింక్ మర్చిపోండి", "ಈ ಲಿಂಕ್ ಮರೆತುಬಿಡಿ"])}</button>}</>;
  const d = q.data;
  if (!d) return <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />;
  const enquiries=d.enquiries??[];
  const pending=new Set(enquiries.filter(e=>e.sent && !e.reply).map(e=>e.post));
  const controls={T,busy:enquiry.isPending,act:enquiry.mutate};
  const selected=d.posts.filter(p=>p.market&&p.kind==="buy-sell"&&picks.includes(p.id));
  const compare=market&&onlyPicks&&selected.length>0;
  const visible=compare?selected:d.posts.filter(p=>(!topic || p.kind===topic) && (!market || matchesMarket(p,filters)));
  const kinds = KINDS.filter(([k]) => isAssoc || !ASSOCIATION_ONLY.has(k));
  return (
    <>
      <p><strong>{d.society.name}</strong>{d.society.area ? ` · ${d.society.area.name_en}` : ""}{d.me ? ` · ${d.me}` : ` · ${T(["as the association", "సంఘంగా", "ಸಂಘವಾಗಿ"])}`}</p>
      {market && <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>{T(["Apartment marketplace","అపార్ట్‌మెంట్ మార్కెట్","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಮಾರುಕಟ್ಟೆ"])}</h2>
        <button type="button" className="btn" aria-expanded={compose} onClick={()=>{setF({...f,kind:"buy-sell"});setCompose(!compose)}}>
          {compose?T(["Cancel","రద్దు","ರದ್ದು"]):T(["List an item","వస్తువును చేర్చండి","ವಸ್ತು ಸೇರಿಸಿ"])}
        </button>
      </div>}
      {market && !compose && ooruSlug()==="bengaluru" && <CollectiveBuy who={who} admin={isAssoc} T={T}/>}
      {market && !compose && <EnquiryInbox {...controls} rows={enquiries} locale={locale}
        error={enquiry.variables?.kind!=="ask"?enquiry.error?.message:undefined}/>}
      {(!market || compose) && <form className="panel form" style={{ maxWidth: "none" }} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); post.mutate(new FormData(e.currentTarget)); }}>
        <ul className="chips" aria-label={T(["Kind", "రకం", "ವಿಧ"])}>{kinds.map(([kind, icon, label]) => (
          <li key={kind}><button type="button" className={`chip${f.kind === kind ? " chip-on" : ""}`} aria-pressed={f.kind === kind} onClick={() => {setF({ ...f, kind });setCompose(true);if(kind==="buy-sell" || market)setTopic(kind==="buy-sell"?kind:"")}}>{icon} {T(label)}</button></li>))}</ul>
        {f.kind==="buy-sell" && <ListingFields T={T}/>}
      <div className="field"><label htmlFor="sp-body">{T(["Your post", "మీ పోస్ట్", "ನಿಮ್ಮ ಪೋಸ್ಟ್"])}</label>
          <textarea id="sp-body" className="input" rows={3} required minLength={2} maxLength={1488} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
        <button className="btn" disabled={post.isPending}>{T(["Post", "పోస్ట్ చేయండి", "ಪೋಸ್ಟ್ ಮಾಡಿ"])}</button>
        {post.isError && <p className="error-box" role="alert">{post.error.message}</p>}
      </form>}
      <select className="input" aria-label={T(["Filter posts","పోస్టులు","ಪೋಸ್ಟ್‌ಗಳು"])} value={topic} onChange={e=>{setTopic(e.target.value);setOnlyPicks(false);setCompose(false);setFilters(emptyFilter)}}>
        <option value="">{T(["All posts","అన్ని పోస్టులు","ಎಲ್ಲ ಪೋಸ್ಟ್‌ಗಳು"])}</option>
        {KINDS.map(([k,icon,label])=><option key={k} value={k}>{icon} {T(label)} ({d.posts.filter(p=>p.kind===k).length})</option>)}
      </select>
      {market && <>
        <div className="panel panel-mist my-3">
          <strong>{T(["My shortlist","నా ఎంపికలు","ನನ್ನ ಆಯ್ಕೆ"])} · {selected.length}/3</strong>
          <p className="small">{T(["Compare up to three items here. Leaving the members page clears your picks.","మూడు వస్తువులు పోల్చండి. పేజీ వదిలితే ఎంపికలు పోతాయి.","ಮೂರು ವಸ್ತು ಹೋಲಿಸಿ. ಪುಟ ಬಿಟ್ಟಾಗ ಆಯ್ಕೆಗಳು ಅಳಿಯುತ್ತವೆ."])}</p>
          {!!selected.length&&<div className="btn-row">
            <button className="btn" aria-pressed={compare} onClick={()=>setOnlyPicks(!compare)}>{compare?T(["Back to listings","ప్రకటనలు","ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ"]):T(["Compare picks","పోల్చండి","ಹೋಲಿಸಿ"])}</button>
            <button className="btn btn-quiet" onClick={()=>{setPicks([]);setOnlyPicks(false);}}>{T(["Clear picks","తొలగించు","ಅಳಿಸಿ"])}</button>
          </div>}
        </div>
        {!compare&&<MarketFilters value={filters} onChange={setFilters} T={T}/>}
        <p className="small muted" role="status">{visible.length} / {d.posts.length} · {T(["Latest 50 listings","తాజా 50 ప్రకటనలు","ಇತ್ತೀಚಿನ 50 ಪ್ರಕಟಣೆಗಳು"])}</p>
      </>}
      {(availability.isError || remove.isError) && <p className="error-box" role="alert">{availability.error?.message || remove.error?.message}</p>}
      {!visible.length && <p className="muted">{T(["No matching posts yet.","పోస్టులు లేవు.","ಪೋಸ್ಟ್‌ಗಳಿಲ್ಲ."])}</p>}
      <ul className="m-0 list-none p-0">{visible.map((p) => {
        const k = KINDS.find(([x]) => x === p.kind);
        return <li key={p.id} className="border-b border-clay py-3">
          <div className="small muted">{k?.[1]} {k ? T(k[2]) : p.kind} · {p.by ?? T(["Association", "సంఘం", "ಸಂಘ"])} · {formatShow(p.created_at, locale)}</div>
          {market&&p.market&&<button className="btn btn-quiet" aria-pressed={picks.includes(p.id)}
            disabled={selected.length>=3&&!picks.includes(p.id)}
            onClick={()=>{
              const ids=selected.map(item=>item.id);
              setPicks(ids.includes(p.id)?ids.filter(id=>id!==p.id):[...ids,p.id]);
              if(ids.length===1&&ids.includes(p.id))setOnlyPicks(false);
            }}>{picks.includes(p.id)?T(["Remove pick","తీసివేయి","ತೆಗೆದುಹಾಕಿ"]):T(["Shortlist","ఎంచుకోండి","ಆಯ್ಕೆ ಮಾಡಿ"])} · {p.market.title}</button>}
          <ListingCard post={p} who={who} T={T} change={status=>availability.mutate({id:p.id,status})} busy={availability.isPending}/>
          <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{p.body}</p>
          {market && !isAssoc && !p.mine && p.market?.status==="available" &&
            <AskPrivately {...controls} id={p.id} pending={pending.has(p.id)}
              error={enquiry.variables?.kind==="ask" && enquiry.variables.id===p.id?enquiry.error?.message:undefined}/>}
          {p.can_remove && <button type="button" className="btn btn-quiet btn-small" disabled={remove.isPending}
            onClick={() => confirm(T(["Remove this post?", "ఈ పోస్ట్ తీసేయాలా?", "ಈ ಪೋಸ್ಟ್ ತೆಗೆಯಬೇಕೇ?"])) && remove.mutate(p.id)}>{T(["Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ"])}</button>}
        </li>;
      })}</ul>
    </>
  );
}

/** On the association's own page: open the space, approve residents, send their links. */
export function MembersAdmin({ k, T, enabled }: { k: string; T: (x: T3) => string; enabled: boolean }) {
  const qc = useQueryClient();
  const who = { "X-Society-Key": k };
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const q = useQuery({ queryKey: ["society-members", k], enabled, queryFn: () => call<{ members: { id: number; name: string; phone: string; note: string | null; status: string }[] }>(who, "/society/members") });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["society", k] }); qc.invalidateQueries({ queryKey: ["society-members", k] }); };
  const toggle = useMutation({ mutationFn: (on: boolean) => call(who, "/society/space", { method: "POST", body: JSON.stringify({ enabled: on }) }), onSuccess: refresh });
  const approve = useMutation({ mutationFn: async (m: { id: number; name: string }) => {
    const r = await call<{ url: string }>(who, `/society/members/${m.id}/approve`, { method: "POST" });
    setLink({ name: m.name, url: r.url });
  }, onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: number) => call(who, `/society/members/${id}`, { method: "DELETE" }), onSuccess: refresh });
  const err = toggle.error ?? approve.error ?? remove.error;
  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <h2 style={{ marginTop: 0 }}>{T(["Members-only space", "సభ్యులకు మాత్రమే స్థలం", "ಸದಸ್ಯರಿಗೆ ಮಾತ್ರ ಸ್ಥಳ"])}</h2>
      <p className="small">{T(["A private page for your residents: announcements, maintenance contacts, events, buy and sell. You approve each resident. Nothing here is public.",
        "మీ నివాసితుల కోసం ప్రైవేట్ పేజీ: ప్రకటనలు, నిర్వహణ సంప్రదింపులు, కార్యక్రమాలు, కొనడం-అమ్మడం. ప్రతి నివాసిని మీరే ఆమోదిస్తారు. ఇక్కడ ఏదీ బహిరంగం కాదు.",
        "ನಿಮ್ಮ ನಿವಾಸಿಗಳಿಗೆ ಖಾಸಗಿ ಪುಟ: ಪ್ರಕಟಣೆ, ನಿರ್ವಹಣೆ ಸಂಪರ್ಕ, ಕಾರ್ಯಕ್ರಮ, ಕೊಳ್ಳುವುದು-ಮಾರುವುದು. ಪ್ರತಿ ನಿವಾಸಿಯನ್ನು ನೀವೇ ಅನುಮೋದಿಸುತ್ತೀರಿ. ಇಲ್ಲಿ ಯಾವುದೂ ಸಾರ್ವಜನಿಕವಲ್ಲ."])}</p>
      <div className="btn-row">
        <button type="button" className={enabled ? "btn btn-quiet" : "btn"} disabled={toggle.isPending} onClick={() => toggle.mutate(!enabled)}>
          {enabled ? T(["Close the space", "స్థలం మూసేయండి", "ಸ್ಥಳ ಮುಚ್ಚಿ"]) : T(["Open the space", "స్థలం తెరవండి", "ಸ್ಥಳ ತೆರೆಯಿರಿ"])}</button>
        {enabled && <Link className="btn btn-quiet" to="/society/space">{T(["Go to the space", "స్థలానికి వెళ్ళండి", "ಸ್ಥಳಕ್ಕೆ ಹೋಗಿ"])}</Link>}
      </div>
      {err && <p className="error-box" role="alert">{err.message}</p>}
      {enabled && <>
        <p className="small muted">{T(["Residents ask to join at", "నివాసితులు చేరడానికి అడిగే చోటు", "ನಿವಾಸಿಗಳು ಸೇರಲು ಕೇಳುವ ಸ್ಥಳ"])} <Link to="/society/space">/society/space</Link>. {T(["Call them before approving.", "ఆమోదించే ముందు ఫోన్ చేయండి.", "ಅನುಮೋದಿಸುವ ಮೊದಲು ಕರೆ ಮಾಡಿ."])}</p>
        {link && <div className="panel panel-mist" style={{ marginBottom: 12 }}>
          <p className="small" style={{ marginTop: 0 }}>{T(["Private link for", "ప్రైవేట్ లింక్:", "ಖಾಸಗಿ ಲಿಂಕ್:"])} {link.name}. {T(["Send it only to them. It is shown once.", "వారికి మాత్రమే పంపండి. ఒక్కసారే కనిపిస్తుంది.", "ಅವರಿಗೆ ಮಾತ್ರ ಕಳುಹಿಸಿ. ಒಮ್ಮೆ ಮಾತ್ರ ಕಾಣಿಸುತ್ತದೆ."])}</p>
          <input className="input" readOnly value={link.url} onFocus={(e) => e.target.select()} />
        </div>}
        {q.data?.members.length === 0 && <p className="muted">{T(["No one has asked to join yet.", "ఇంకా ఎవరూ చేరడానికి అడగలేదు.", "ಇನ್ನೂ ಯಾರೂ ಸೇರಲು ಕೇಳಿಲ್ಲ."])}</p>}
        <ul className="m-0 list-none p-0">{q.data?.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-clay py-2">
            <span><strong>{m.name}</strong> · <a href={`tel:${m.phone}`}>{m.phone}</a>{m.note ? <span className="small muted"> · {m.note}</span> : null}
              {" "}<span className="tag">{m.status === "approved" ? T(["member", "సభ్యులు", "ಸದಸ್ಯ"]) : T(["waiting", "వేచి ఉంది", "ಕಾಯುತ್ತಿದೆ"])}</span></span>
            <span className="btn-row">
              <button type="button" className="btn btn-small" disabled={approve.isPending} onClick={() => approve.mutate(m)}>
                {m.status === "approved" ? T(["New link", "కొత్త లింక్", "ಹೊಸ ಲಿಂಕ್"]) : T(["Approve", "ఆమోదించండి", "ಅನುಮೋದಿಸಿ"])}</button>
              <button type="button" className="btn btn-quiet btn-small" disabled={remove.isPending}
                onClick={() => confirm(T(["Remove this person?", "ఈ వ్యక్తిని తీసేయాలా?", "ಈ ವ್ಯಕ್ತಿಯನ್ನು ತೆಗೆಯಬೇಕೇ?"])) && remove.mutate(m.id)}>{T(["Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ"])}</button>
            </span>
          </li>))}</ul>
      </>}
    </section>
  );
}
