import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export interface InstaPost { id: number; url: string; embed_url: string; kind: "p" | "reel"; handle: string | null; note: string | null; published_at: string | null }

const POST_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(?:[A-Za-z0-9_.]{1,30}\/)?(?:p|reels?|tv)\/[A-Za-z0-9_-]{5,40}\/?(?:[?#].*)?$/;
const HANDLE_RE = /^@?[A-Za-z0-9_.]{1,30}$/;

/** One post: our note and the creator's @name. Instagram's own embed loads only when the visitor asks,
 *  so Instagram sees nobody who didn't tap; if the creator turned embedding off, the link still works. */
export function InstaCard({ post }: { post: InstaPost }) {
  const { pick } = useLang();
  const [show, setShow] = useState(false);
  const who = post.handle ? `@${post.handle}` : pick("Instagram post", "ఇన్‌స్టాగ్రామ్ పోస్ట్");
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-clay bg-white p-4 shadow-card">
      <header className="flex items-center gap-2">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-turmeric-400 via-tomato-600 to-leaf-600 text-lg text-white">📸</span>
        <div className="min-w-0">
          <p className="m-0 truncate font-semibold">{who}</p>
          <p className="m-0 text-sm text-ink-2">{post.kind === "reel" ? pick("Reel on Instagram", "ఇన్‌స్టాగ్రామ్ రీల్") : pick("Post on Instagram", "ఇన్‌స్టాగ్రామ్ పోస్ట్")}</p>
        </div>
      </header>
      {post.note && <p className="m-0">{post.note}</p>}
      {show ? (
        <iframe src={post.embed_url} title={`${who} – Instagram`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className={`w-full rounded-xl border border-clay bg-cream ${post.kind === "reel" ? "h-[620px]" : "h-[540px]"}`} />
      ) : (
        <button type="button" className="btn btn-quiet" onClick={() => setShow(true)}>▶ {pick("Show post here", "ఇక్కడే చూపించండి")}</button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a href={post.url} target="_blank" rel="noopener noreferrer" className="font-semibold">{pick("Open on Instagram", "ఇన్‌స్టాగ్రామ్‌లో తెరవండి")} ↗</a>
        {!show && <span className="text-xs text-ink-2">{pick("Shows Instagram's own player", "ఇన్‌స్టాగ్రామ్ ప్లేయర్‌లో చూపిస్తుంది")}</span>}
      </div>
    </article>
  );
}

export function usePosts(limit = 24) {
  return useQuery({ queryKey: ["instagram", limit], staleTime: 5 * 60_000,
    queryFn: () => request<{ items: InstaPost[] }>(`/instagram?limit=${limit}`) });
}

function SuggestForm() {
  const { pick } = useLang();
  const [url, setUrl] = useState("");
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");
  const [contact, setContact] = useState("");
  const [hp, setHp] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: () => request("/instagram/suggest", { body: { url: url.trim(), handle: handle.trim() || null,
    note: note.trim() || null, contact: contact.trim() || null, website: hp || null } }) });
  const badUrl = !POST_RE.test(url.trim());
  const badHandle = !!handle.trim() && !HANDLE_RE.test(handle.trim());
  const submit = (e: FormEvent) => { e.preventDefault(); setTouched(true); if (!badUrl && !badHandle) m.mutate(); };
  if (m.isSuccess) {
    return (
      <div className="success" role="status">
        <p className="m-0 font-semibold">{pick("Thank you! An editor will look at it soon.", "ధన్యవాదాలు! ఎడిటర్ త్వరలో చూస్తారు.")} 🙏</p>
        <button type="button" className="btn btn-quiet btn-small mt-2" onClick={() => { m.reset(); setUrl(""); setHandle(""); setNote(""); setTouched(false); }}>
          {pick("Send another", "ఇంకొకటి పంపండి")}</button>
      </div>
    );
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="ig-url">{pick("Link to the post or reel", "పోస్ట్ లేదా రీల్ లింక్")}</label>
        <p className="help" id="ig-url-help">{pick("On Instagram tap ⋯ or the share arrow, then \"Copy link\", and paste it here.", "ఇన్‌స్టాగ్రామ్‌లో ⋯ లేదా షేర్ బాణం నొక్కి \"Copy link\" చేసి ఇక్కడ పేస్ట్ చేయండి.")}</p>
        <input id="ig-url" className="input" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300}
          placeholder="https://www.instagram.com/p/…" aria-describedby="ig-url-help" aria-invalid={touched && badUrl} required />
        {touched && badUrl && <p className="field-error">{pick("Paste the link of one Instagram post or reel.", "ఒక ఇన్‌స్టాగ్రామ్ పోస్ట్ లేదా రీల్ లింక్ పేస్ట్ చేయండి.")}</p>}
      </div>
      <div className="field">
        <label htmlFor="ig-handle">{pick("Who posted it? (optional)", "ఎవరు పెట్టారు? (ఐచ్ఛికం)")}</label>
        <input id="ig-handle" className="input" value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={31} placeholder="@name" aria-invalid={touched && badHandle} />
        {touched && badHandle && <p className="field-error">{pick("An Instagram name has only letters, numbers, dots and underscores.", "ఇన్‌స్టాగ్రామ్ పేరులో అక్షరాలు, అంకెలు, చుక్కలు, అండర్‌స్కోర్లు మాత్రమే ఉంటాయి.")}</p>}
      </div>
      <div className="field">
        <label htmlFor="ig-note">{pick("What's it about? (optional)", "దేని గురించి? (ఐచ్ఛికం)")}</label>
        <input id="ig-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </div>
      <div className="field">
        <label htmlFor="ig-contact">{pick("Your phone (optional)", "మీ ఫోన్ (ఐచ్ఛికం)")}</label>
        <input id="ig-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} autoComplete="tel" inputMode="tel" />
        <p className="help">{pick("Only editors see it. It's never published.", "ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం.")}</p>
      </div>
      <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label></div>
      {m.isError && <p className="error-box" role="alert">{pick("Couldn't send it:", "పంపలేకపోయాం:")} {m.error.message}</p>}
      <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? pick("Sending…", "పంపుతోంది…") : pick("Send the post", "పోస్ట్ పంపండి")}</button></div>
    </form>
  );
}

export function Instagram() {
  const { pick } = useLang();
  useTitle(pick("{town} on Instagram", "ఇన్‌స్టాగ్రామ్‌లో {townTe}"));
  const q = usePosts();
  const items = q.data?.items ?? [];
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / Instagram</nav>
      <h1>📸 {pick("{town} on Instagram", "ఇన్‌స్టాగ్రామ్‌లో {townTe}")}</h1>
      <p className="muted" style={{ maxWidth: 680 }}>{pick("Photos and reels about {town} from people in town, picked by our editors. Each post stays on Instagram with its creator; tap to see it.",
        "ఊరి వాళ్లు పెట్టిన {townTe} ఫోటోలు, రీల్స్ — మా ఎడిటర్లు ఎంచుకున్నవి. ప్రతి పోస్ట్ దాన్ని పెట్టిన వారిదే, ఇన్‌స్టాగ్రామ్‌లోనే ఉంటుంది; చూడటానికి నొక్కండి.")}</p>
      {q.isLoading && <p className="muted">{pick("Loading…", "లోడ్ అవుతోంది…")}</p>}
      {q.isSuccess && items.length === 0 && <p className="muted">{pick("No posts yet. Send us the first one below!", "ఇంకా పోస్టులు లేవు. మొదటిది కింద పంపండి!")}</p>}
      {items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => <InstaCard key={p.id} post={p} />)}</div>
      )}
      <section className="mt-10 max-w-2xl rounded-3xl border border-clay bg-cream p-5" aria-labelledby="ig-send">
        <h2 id="ig-send">{pick("Seen a good post about {town}?", "{townTe} గురించి మంచి పోస్ట్ చూశారా?")}</h2>
        <p className="muted">{pick("Send us the link. A festival, the market, a new shop, a sunset over the hills — an editor checks it before it shows here. You can also tag #ManaOoru on Instagram.",
          "లింక్ మాకు పంపండి. పండుగ, మార్కెట్, కొత్త దుకాణం, కొండల మీద సూర్యాస్తమయం — ఇక్కడ చూపించే ముందు ఎడిటర్ చూస్తారు. ఇన్‌స్టాగ్రామ్‌లో #ManaOoru ట్యాగ్ కూడా పెట్టవచ్చు.")}</p>
        <SuggestForm />
      </section>
    </div>
  );
}
