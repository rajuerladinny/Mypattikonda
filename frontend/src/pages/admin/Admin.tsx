import { ListingQuality } from "./ListingQuality";
import { RuntimeHealth } from "./RuntimeHealth";
import { Found } from "./Found";
import { HealthTrends } from "./HealthTrends";
import { forgetHealth, kept } from "./healthCache";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError, editorToken, request, type Photo, type PlaceDetail, type Slide, type BusRoute, type HistoryEntry, type MarketPrice, type NewsItem, type Article } from "../../api";
import { formatDate, inr, rupees, todayIST, useTitle } from "../../util";
import { IncomeAdmin, OffersAdmin } from "./Milestone3";
import { EnquiriesAdmin, FarmersAdmin } from "./Milestone4";
import { BanksAdmin } from "./BanksAdmin";
import { AskAdmin, MissingAdmin, PollsAdmin } from "./AskAdmin";
import { DirectoryAdmin, GuidesAdmin } from "./DirectoryAdmin";
import { ChannelPostAdmin, LocalNewsAdmin, MorningPushAdmin, TournamentsAdmin } from "./Milestone2";
import { HolidaysAdmin } from "./HolidaysAdmin";
import { DigestAdmin } from "./DigestAdmin";
import { SocietiesAdmin } from "./SocietiesAdmin";
import { TirumalaAdmin } from "./TirumalaAdmin";
import { PanchangAdmin } from "./PanchangAdmin";
import { MetroAdmin } from "./MetroAdmin";
import { GamesAdmin } from "./GamesAdmin";
import { StudioAdmin } from "./StudioAdmin";
import { ContestAdmin } from "./ContestAdmin";
import { InstagramAdmin } from "./InstagramAdmin";
import { NinetiesAdmin } from "./NinetiesAdmin";
import { HomeServicesAdmin } from "./HomeServicesAdmin";
import { PilotAdmin } from "./PilotAdmin";
import { CivicAdmin } from "./CivicAdmin";
import { AreaNames } from "./CityCheck";
import { DeleteRequestsAdmin } from "./DeleteRequestsAdmin";
import { FeedbackAdmin } from "./FeedbackAdmin";
import { QuizAdmin } from "./QuizAdmin";
import { DeadlinesAdmin } from "./DeadlinesAdmin";
import { TrainsAdmin } from "./TrainsAdmin";
import { BloodAdmin, BoardAdmin, OwnersAdmin, PasswordAdmin, ReportsAdmin, SchemesAdmin, SiteContactAdmin, TodayAdmin, TownsAdmin, WeeklyAdmin, WhatsAppAdmin, WishesAdmin, WishPaymentsAdmin } from "./Round8";
import { setAdminLang } from "./adminLang";
import { useOoru } from "../../ooru";
import { useLang } from "../../i18n";
import { AccountAdmin, ActivityAdmin, AdsAdmin, PushAdmin, DoctorsAdmin, EventsAdmin, HelpAdmin, RecheckAdmin, TravelForm, TripsAdmin, JobsAdmin, NoticesAdmin, NumbersAdmin, StatsAdmin, UsersAdmin } from "./More";
import { ta, taPick } from "./adminLang";
import { PropertyAdmin } from "./PropertyAdmin";
import { BusBoardAdmin } from "./BusBoardAdmin";
import { BusStandNotice, WaitingBusTimes } from "./BusHelp";
import { TimingsAdmin } from "./TimingsAdmin";
import { InviteOwners } from "./InviteOwners";
import { siteUrl } from "../../ooru";
import { OoruAdmin } from "./OoruAdmin";
import { TownSelect, useTowns } from "../../components/TownSelect";
import { BulkImport, OsmStarter } from "./BulkImport";
import { AMENITY_LABELS } from "../../components/ApartmentOverview";

interface Term { id: number; price_paise: number; currency: string; payment_reference: string; starts_on: string; expires_on: string }
interface AdminPlace {
  id: number; status: string; verified_at: string | null; town_slug?: string | null; delivery_area_slugs?: string[];
  owner: { name: string; phone: string; email: string | null } | null;
  contact_verified_at: string | null; images_verified_at: string | null; owner_approved_at: string | null;
  preview_token: string | null; terms: Term[]; raw_hours: { label: string; value: string }[]; public: PlaceDetail;
}
interface Sub { photo: Photo | null; reference: string; kind: string; place_slug: string | null; message: string; reply_contact: string | null; status: string; created_at: string; public_reply?: string | null; editor_note?: string | null; possibly_listed?: { slug: string; name_en: string; name_te: string | null; status: string }[] }
interface AdminPhoto extends Photo { place_slug: string | null; permission_recorded: boolean; permission_note: string | null; status: string; sort_order: number; is_static?: boolean; now_photo_id?: number | null }
interface AdminSlide extends Slide { status: string; permission_recorded: boolean }
interface AdminCategory { slug: string; group: string; name_en: string; name_te: string | null; status: string; place_count: number }

export const auth = { auth: true } as const;
const TABS = ["Today", "Weekly digest", "Inbox", "Delete requests", "Feedback", "Re-check", "Notices", "Local issues", "Societies", "Missing", "Ask the town", "Offers", "Enquiries", "Wishes", "Local news", "90s memories", "Home services", "Sports", "Board", "Property", "Blood", "Farmers", "Prices", "Alerts", "Listings", "Listing quality", "Shop owners", "Invite owners", "Pilot", "Doctors", "Timings", "Events", "Jobs", "Numbers", "News", "Learn", "Categories", "Photos & slides", "History", "Bus routes", "Trains", "Tirumala", "Banks", "Directory", "Guides", "Polls", "Trips", "Schemes", "Holidays", "Last dates", "Panchangam", "Metro", "Games", "Photo contest", "Instagram", "Towns", "Area names", "Mana Ooru towns", "WhatsApp", "Ads", "Income", "Stats", "Activity", "Users", "Account", "Help"] as const;

// Shown in every town (or every town of the state), so the server lets only an admin publish or change live items.
const SHARED_TABS: readonly string[] = ["Categories", "News", "Schemes", "Guides", "Holidays", "Last dates", "Tirumala"];
const TOWN_TABS: readonly string[] = ["Notices", "Events", "Local news", "Board", "Account"];

export function Admin() {
  const { lang } = useLang();  // the header's language switch also switches the editor
  const { town } = useOoru();
  setAdminLang(lang === "te" || lang === "kn" ? lang : "en", town.second_lang === "kn" ? "kn" : "te"); // editor screens: English, Telugu or (Bengaluru) Kannada
  useTitle(ta("Editor"));
  const [token, setToken] = useState(editorToken.get());
  // ?tab=Numbers opens that tab (the launch checklist links straight to where each item is filled in).
  const [tab, setTab] = useState<(typeof TABS)[number]>(() => {
    const asked = new URLSearchParams(window.location.search).get("tab");
    return (TABS as readonly string[]).includes(asked ?? "") ? (asked as (typeof TABS)[number]) : "Today";
  });
  const me = useQuery({ queryKey: ["admin-me", token], queryFn: () => request<{ name: string; role: string; town: { name_en: string } | null }>("/admin/me", auth), enabled: !!token });
  const isAdmin = me.data?.role === "admin";
  const isTown = me.data?.role === "town";
  // In an outage the site cannot say who this is. Readings this tab kept can only have come from an admin's sign-in.
  const outage = me.isError && !(me.error instanceof ApiError && me.error.status < 500) && !!kept("now");
  // Town editors look after one town's notices, events, news and board posts (the server enforces this too).
  const visible = TABS.filter((t) => (isTown ? TOWN_TABS.includes(t) : (t !== "Users" && t !== "Mana Ooru towns") || isAdmin))
    .filter((t) => t !== "Metro" || town.slug === "bengaluru") // the only town with a metro in the planner
    .filter((t) => t !== "Invite owners" || (town.city_list && town.slug !== "bengaluru")); // Bengaluru has its hand-checked lists
  useEffect(() => { if (isTown && !TOWN_TABS.includes(tab)) setTab("Notices"); }, [isTown, tab]);
  if (!token) return <Login onDone={setToken} />;
  return (
    <div className="wrap">
      <div className="section-head" style={{ marginTop: 24 }}>
        <h1 style={{ margin: 0 }}>{ta("Editor")}{me.data && <span className="small muted" style={{ fontWeight: 400, marginLeft: 12 }}>{me.data.name} · {isTown ? `${ta("Town editor")} · ${me.data.town?.name_en ?? ""}` : me.data.role}</span>}</h1>
        <button className="btn btn-quiet" onClick={() => { editorToken.set(null); forgetHealth(); setToken(null); }}>{ta("Sign out")}</button>
      </div>
      <div className="admin-tabs" role="tablist">
        {visible.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`btn ${tab === t ? "" : "btn-quiet"}`} onClick={() => setTab(t)}>{ta(t)}</button>
        ))}
      </div>
      <div role="tabpanel">
        {me.data?.role === "editor" && SHARED_TABS.includes(tab) && <p className="notice" data-testid="shared-note">{ta("Other towns show this too. You can add drafts; an admin publishes them and changes what is already live.")}</p>}
        {tab === "Today" && <TodayAdmin onGo={(t) => setTab(t as (typeof TABS)[number])} />}
        {tab === "Inbox" && <Inbox />}
        {tab === "Board" && <BoardAdmin />}
        {tab === "Property" && <PropertyAdmin />}
        {tab === "Wishes" && <WishesAdmin />}
        {tab === "Local news" && <LocalNewsAdmin />}
        {tab === "Offers" && <OffersAdmin />}
        {tab === "Enquiries" && <EnquiriesAdmin />}
        {tab === "Farmers" && <FarmersAdmin />}
        {tab === "Banks" && <BanksAdmin />}
        {tab === "Missing" && <MissingAdmin />}
        {tab === "Ask the town" && <AskAdmin />}
        {tab === "Polls" && <PollsAdmin />}
        {tab === "Directory" && <DirectoryAdmin />}
        {tab === "Guides" && <GuidesAdmin />}
        {tab === "Income" && <IncomeAdmin isAdmin={isAdmin} />}
        {tab === "Sports" && <TournamentsAdmin />}
        {tab === "Blood" && <BloodAdmin isAdmin={isAdmin} />}
        {tab === "Shop owners" && <OwnersAdmin />}
        {tab === "Invite owners" && <InviteOwners />}
        {tab === "Schemes" && <SchemesAdmin />}
        {tab === "Holidays" && <HolidaysAdmin />}
        {tab === "Last dates" && <DeadlinesAdmin />}
        {tab === "Panchangam" && <PanchangAdmin isAdmin={isAdmin} />}
        {tab === "Metro" && <MetroAdmin isAdmin={isAdmin} />}
        {tab === "Games" && <><GamesAdmin isAdmin={isAdmin} /><QuizAdmin isAdmin={isAdmin} /></>}
        {tab === "Photo contest" && <ContestAdmin isAdmin={isAdmin} />}
        {tab === "Instagram" && <InstagramAdmin />}
        {tab === "90s memories" && <NinetiesAdmin />}
        {tab === "Home services" && <HomeServicesAdmin />}
        {tab === "Pilot" && <PilotAdmin />}
        {tab === "Local issues" && <CivicAdmin />}
        {tab === "Delete requests" && <DeleteRequestsAdmin />}
        {tab === "Feedback" && <FeedbackAdmin />}
        {tab === "Weekly digest" && <DigestAdmin />}
        {tab === "Trains" && <TrainsAdmin />}
        {tab === "Tirumala" && <TirumalaAdmin />}
        {tab === "Societies" && <SocietiesAdmin />}
        {tab === "Towns" && <TownsAdmin />}
        {tab === "Area names" && <AreaNames />}
        {tab === "Mana Ooru towns" && isAdmin && <OoruAdmin />}
        {tab === "WhatsApp" && <WhatsAppAdmin isAdmin={isAdmin} />}
        {tab === "Listing quality" && <ListingQuality />}
        {tab === "Listings" && <><Listings /><OsmStarter /><BulkImport kind="places" /></>}
        {tab === "Categories" && <Categories />}
        {tab === "Photos & slides" && <PhotosAndSlides />}
        {tab === "Prices" && <PricesAdmin isAdmin={isAdmin} />}
        {tab === "Notices" && <NoticesAdmin townEditor={isTown} />}
        {tab === "Alerts" && <><ChannelPostAdmin /><MorningPushAdmin /><PushAdmin /></>}
        {tab === "Events" && <EventsAdmin townEditor={isTown} />}
        {tab === "Jobs" && <><ReportsAdmin /><JobsAdmin /></>}
        {tab === "Numbers" && <><NumbersAdmin /><BulkImport kind="numbers" /></>}
        {tab === "Ads" && <><StudioAdmin isAdmin={isAdmin} /><AdsAdmin isAdmin={isAdmin} /></>}
        {tab === "Trips" && <TripsAdmin />}
        {tab === "Doctors" && <DoctorsAdmin />}
        {tab === "Timings" && <TimingsAdmin />}
        {tab === "Re-check" && <RecheckAdmin />}
        {tab === "Help" && <HelpAdmin />}
        {tab === "Account" && <><AccountAdmin /><PasswordAdmin /></>}
        {tab === "Stats" && <>{(isAdmin || outage) && <><RuntimeHealth /><HealthTrends /></>}{isAdmin && <Found />}<WeeklyAdmin /><StatsAdmin /></>}
        {tab === "Activity" && <ActivityAdmin isAdmin={isAdmin} />}
        {tab === "Users" && isAdmin && <><UsersAdmin /><SiteContactAdmin /><WishPaymentsAdmin /></>}
        {tab === "News" && <NewsAdmin />}
        {tab === "Learn" && <LearnAdmin />}
        {tab === "History" && <HistoryAdmin />}
        {tab === "Bus routes" && <Routes />}
      </div>
    </div>
  );
}

interface LoginReply { token: string | null; two_step: boolean; ticket: string | null; recovery_left: number | null }

function Login({ onDone }: { onDone: (t: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const finish = (d: LoginReply) => {
    if (d.token) {
      if (d.recovery_left !== null) alert(`Recovery code used. You have ${d.recovery_left} left. Make new ones under Account.`);
      editorToken.set(d.token);
      onDone(d.token);
    } else if (d.two_step && d.ticket) setTicket(d.ticket);
  };
  const m = useMutation({
    mutationFn: () => request<LoginReply>("/admin/login", { body: { email, password } }),
    onSuccess: finish,
  });
  const m2 = useMutation({
    mutationFn: () => request<LoginReply>("/admin/login/two-step", { body: { ticket, code } }),
    onSuccess: finish,
    onError: (e) => { if (/too long/.test(e.message)) { setTicket(null); setCode(""); } },
  });
  if (ticket) return (
    <div className="wrap" style={{ maxWidth: 420, paddingTop: 48 }}>
      <h1>{ta("Two-step sign in")}</h1>
      <p className="muted">{ta("Open your authenticator app and enter the 6-digit code for Pattikonda. Lost your phone? Enter one of your recovery codes instead.")}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); m2.mutate(); }}>
        <div className="field"><label htmlFor="code">{ta("Code")}</label><input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required minLength={6} maxLength={20} autoFocus /></div>
        {m2.isError && <p className="error-box" role="alert">{m2.error.message}</p>}
        <div className="btn-row"><button className="btn" disabled={m2.isPending}>{ta("Verify")}</button><button type="button" className="btn btn-quiet" onClick={() => { setTicket(null); setCode(""); }}>{ta("Back")}</button></div>
      </form>
    </div>
  );
  return (
    <div className="wrap" style={{ maxWidth: 420, paddingTop: 48 }}>
      <h1>{ta("Editor sign in")}</h1>
      <form className="form" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <div className="field"><label htmlFor="em">{ta("Email")}</label><input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></div>
        <div className="field"><label htmlFor="pw">{ta("Password")}</label><input id="pw" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></div>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        <div><button className="btn" disabled={m.isPending}>{ta("Sign in")}</button></div>
      </form>
    </div>
  );
}

export function useAct(keys: string[][]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      keys.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      // Public pages read through TanStack Query too: refresh them after any edit.
      ["listing-quality", "places", "place", "categories", "slides", "screenings", "bus-routes", "admin-activity", "admin-stats"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
  });
}

export function ErrorLine({ error }: { error: Error | null }) {
  return error ? <p className="error-box" role="alert">{error.message}</p> : null;
}

/* ---------------- inbox ---------------- */

/** What the sender sees when they look up their reference ("Phone number corrected on the listing"). */
function ReplyBox({ s, onSave }: { s: Sub; onSave: (reply: string) => void }) {
  const [v, setV] = useState(s.public_reply ?? "");
  return (
    <form className="mt-2" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <input className="input" style={{ minWidth: 180 }} maxLength={300} value={v} onChange={(e) => setV(e.target.value)}
        placeholder={ta("Reply shown to the sender (optional)")} aria-label={ta("Reply shown to the sender (optional)")} />
      {v !== (s.public_reply ?? "") && <button className="btn btn-quiet btn-small">{ta("Save")}</button>}
    </form>
  );
}

function Inbox() {
  const [filter, setFilter] = useState("new");
  const q = useQuery({ queryKey: ["admin-subs", filter], queryFn: () => request<Sub[]>("/admin/submissions", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-subs"]]);
  const setStatus = (ref: string, status: string) => act.mutate(() => request(`/admin/submissions/${ref}`, { ...auth, method: "PATCH", body: { status } }));
  return (
    <>
      <p className="muted">{ta("Submissions never change a listing. Edit and publish the listing separately after checking.")}</p>
      <label className="check" style={{ maxWidth: 280 }}>{ta("Show")}
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="new">{ta("New")}</option><option value="in_review">{ta("In review")}</option><option value="resolved">{ta("Resolved")}</option><option value="rejected">{ta("Rejected")}</option><option value="">{ta("All")}</option>
        </select>
      </label>
      <ErrorLine error={act.error} />
      <div className="table-scroll">
        <table className="admin-table">
          <thead><tr><th>{ta("Ref")}</th><th>{ta("Type")}</th><th>{ta("Listing")}</th><th>{ta("Message")}</th><th>{ta("Reply to")}</th><th>{ta("Received")}</th><th>{ta("Action")}</th></tr></thead>
          <tbody>
            {q.data?.map((s) => (
              <tr key={s.reference}>
                <td><strong>{s.reference}</strong></td><td>{s.kind}</td>
                <td>{s.place_slug ? <Link to={`/shops/${s.place_slug}`}>{s.place_slug}</Link> : "—"}</td>
                <td style={{ whiteSpace: "pre-wrap", maxWidth: 360 }}>
                  {s.photo && <a href={s.photo.src} target="_blank" rel="noreferrer"><img src={s.photo.variants[0]?.url ?? s.photo.src} alt="Contributed photo" width={120} style={{ borderRadius: 8, marginBottom: 8 }} /></a>}
                  {s.message}
                  {!!s.possibly_listed?.length && (
                    <div className="small" role="note" style={{ marginTop: 8, padding: "6px 8px", borderRadius: 8, background: "#fff4e0", color: "#8a5300" }}>
                      ⚠️ {ta("Already listed? This message names:")}{" "}
                      {s.possibly_listed.map((p, i) => <span key={p.slug}>{i > 0 && ", "}<Link to={`/shops/${p.slug}`}>{p.name_en}{p.name_te ? ` (${p.name_te})` : ""}</Link>{p.status !== "published" && ` · ${ta("draft")}`}</span>)}
                    </div>)}
                  {s.photo && <div className="small muted">Photo #{s.photo.id}: confirm permission and publish it in Photos &amp; slides.</div>}
                </td>
                <td>{s.reply_contact ?? "—"}<ReplyBox s={s} onSave={(reply) => act.mutate(() => request(`/admin/submissions/${s.reference}`, { ...auth, method: "PATCH", body: { status: s.status, editor_note: s.editor_note, public_reply: reply } }))} /></td>
                <td>{new Date(s.created_at).toLocaleString("en-IN")}</td>
                <td><div className="btn-row">
                  {s.status !== "in_review" && <button className="btn btn-quiet" onClick={() => setStatus(s.reference, "in_review")}>{ta("Review")}</button>}
                  {s.status !== "resolved" && <button className="btn btn-quiet" onClick={() => setStatus(s.reference, "resolved")}>{ta("Resolve")}</button>}
                  {s.status !== "rejected" && <button className="btn btn-quiet" onClick={() => setStatus(s.reference, "rejected")}>{ta("Reject")}</button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {q.data?.length === 0 && <p>{ta("Nothing here.")}</p>}
    </>
  );
}

/* ---------------- listings ---------------- */

function Listings() {
  const [filter, setFilter] = useState("");
  const q = useQuery({ queryKey: ["admin-places", filter], queryFn: () => request<AdminPlace[]>("/admin/places", { ...auth, params: { status_filter: filter || undefined } }) });
  const requested = new URLSearchParams(window.location.search).get("listing");
  const [open, setOpen] = useState<string | null>(requested);
  return (
    <>
      <div className="btn-row" style={{ alignItems: "center", marginBottom: 16 }}>
        <label className="check">{ta("Status")}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{ta("All")}</option><option value="draft">{ta("Draft")}</option><option value="published">{ta("Published")}</option><option value="archived">{ta("Archived")}</option>
          </select>
        </label>
        <button className="btn" onClick={() => setOpen(open === "__new" ? null : "__new")}>{ta("New listing")}</button>
      </div>
      {open === "__new" && <PlaceForm onDone={() => setOpen(null)} />}
      <div className="table-scroll">
        <table className="admin-table">
          <thead><tr><th>{ta("Listing")}</th><th>{ta("Category")}</th><th>{ta("Status")}</th><th>{ta("Last checked")}</th><th>{ta("Owner / term")}</th><th /></tr></thead>
          <tbody>
            {q.data?.filter(p => !open || open !== requested || p.public.slug === open).map((p) => (
              <ListingRow key={p.id} p={p} open={open === p.public.slug} onToggle={() => setOpen(open === p.public.slug ? null : p.public.slug)} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ListingRow({ p, open, onToggle }: { p: AdminPlace; open: boolean; onToggle: () => void }) {
  const slug = p.public.slug;
  const act = useAct([["admin-places"]]);
  const [payRef, setPayRef] = useState("");
  const [paid, setPaid] = useState<string | null>(null);
  const post = (path: string, body?: unknown) => act.mutate(() => request(`/admin/places/${slug}${path}`, { ...auth, method: "POST", body }));
  const term = p.terms[p.terms.length - 1];
  return (
    <>
      <tr>
        <td><strong>{p.public.name_en}</strong>{p.public.name_te && <div className="te small" lang="te">{p.public.name_te}</div>}<div className="small muted">/{slug}</div></td>
        <td>{p.public.category.name_en}</td>
        <td><span className={`tag ${p.status === "published" ? "tag-ok" : ""}`}>{p.status}</span>{p.public.is_fictional && <span className="tag tag-demo">fictional</span>}</td>
        <td>{p.verified_at ? formatDate(p.verified_at) : "—"}</td>
        <td>{p.owner ? <>{p.owner.name}<div className="small muted">{term ? `Paid until ${formatDate(term.expires_on)}` : "Unpaid"}</div></> : "—"}</td>
        <td><button className="btn btn-quiet" aria-expanded={open} onClick={onToggle}>{open ? "Close" : "Manage"}</button></td>
      </tr>
      {open && (
        <tr><td colSpan={6} style={{ background: "var(--mist)" }}>
          <div style={{ display: "grid", gap: 16, padding: 8 }}>
            <div className="btn-row">
              <a className="btn btn-quiet" href={p.preview_token ? `/list-your-shop/preview/${p.preview_token}` : `/shops/${slug}`} target="_blank" rel="noreferrer">{ta("Preview")}</a>
              {!p.owner && p.status !== "published" && <button className="btn" onClick={() => post("/status/published")}>{ta("Publish")}</button>}
              {p.status === "published" && <button className="btn btn-quiet" onClick={() => post("/status/draft")}>{ta("Unpublish")}</button>}
              {p.status !== "archived" && <button className="btn btn-quiet" onClick={() => post("/status/archived")}>{ta("Archive")}</button>}
              <button className="btn btn-quiet" onClick={() => post("/verify")}>{ta("Mark checked today")}</button>
            </div>
            {p.owner && (
              <div className="panel">
                <h3>{ta("Merchant workflow")}</h3>
                <p className="small">Owner: {p.owner.name} · {p.owner.phone}{p.owner.email && ` · ${p.owner.email}`}</p>
                <ol style={{ paddingLeft: 20 }}>
                  <li>{p.contact_verified_at ? "✓" : "○"} Business contact verified <button className="btn btn-quiet" onClick={() => post("/verify-contact")}>{ta("Verify")}</button></li>
                  <li>{p.images_verified_at ? "✓" : "○"} Image permissions verified ({p.public.photos.length} photos) <button className="btn btn-quiet" onClick={() => post("/verify-images")}>{ta("Verify")}</button></li>
                  <li>{p.owner_approved_at ? "✓" : "○"} Owner approved draft {p.preview_token && <span className="small muted">— send them the preview link</span>}</li>
                </ol>
                <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => {
                  e.preventDefault();
                  act.mutate(async () => {
                    const r = await request<{ created: boolean; public_url: string; renewal_date: string }>(`/admin/places/${slug}/payments`, { ...auth, body: { payment_reference: payRef } });
                    setPaid(`${r.created ? "Payment recorded" : "Already recorded"} — send the owner ${siteUrl(r.public_url)} · renews ${formatDate(r.renewal_date)}`);
                  });
                }}>
                  <div className="field"><label htmlFor={`pay-${slug}`}>{ta("Payment reference (UPI / receipt)")}</label><input id={`pay-${slug}`} className="input" value={payRef} onChange={(e) => setPayRef(e.target.value)} required minLength={3} /></div>
                  <button className="btn">{ta("Confirm payment & publish")}</button>
                </form>
                {paid && <p className="success" role="status">{paid}</p>}
                {p.terms.length > 0 && <ul className="small">{p.terms.map((t) => <li key={t.id}>{rupees(t.price_paise)} · {t.payment_reference} · {formatDate(t.starts_on)} → {formatDate(t.expires_on)}</li>)}</ul>}
              </div>
            )}
            {(p.public.category.group === "visit" || p.public.category.slug === "pattikonda-temples") && <TravelForm slug={slug} travel={p.public.travel} />}
            <PlaceForm existing={p} onDone={onToggle} />
            <ErrorLine error={act.error} />
          </div>
        </td></tr>
      )}
    </>
  );
}

function PlaceForm({ existing, onDone }: { existing?: AdminPlace; onDone: () => void }) {
  const cats = useQuery({ queryKey: ["admin-cats"], queryFn: () => request<AdminCategory[]>("/admin/categories", auth) });
  const pub = existing?.public;
  const [f, setF] = useState({
    slug: pub?.slug ?? "", category_slug: pub?.category.slug ?? "", name_en: pub?.name_en ?? "", name_te: pub?.name_te ?? "",
    alt_names: pub?.alt_names.join(", ") ?? "", landmark: pub?.landmark ?? "", locality: pub?.locality ?? "",
    address: pub?.address ?? "", summary: pub?.summary ?? "", phone: pub?.phone ?? "", whatsapp: pub?.whatsapp ?? "",
    directions_url: pub?.directions_url ?? "", source: pub?.source ?? "",
    opening_hours_spec: pub?.opening_hours_spec ?? "",
    latitude: pub?.latitude != null ? String(pub.latitude) : "", longitude: pub?.longitude != null ? String(pub.longitude) : "",
    town_slug: existing?.town_slug ?? "",
  });
  const [delivers, setDelivers] = useState<string[]>(existing?.delivery_area_slugs ?? []);
  const [amenities, setAmenities] = useState<string[]>(pub?.amenities ?? []);
  const towns = useTowns().data ?? [];
  const act = useAct([["admin-places"]]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      ...(pub ? { description: pub.description, hours: existing?.raw_hours ?? [], offerings: pub.offerings, website: pub.website, is_fictional: pub.is_fictional } : {}),
      ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v])),
      latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null,
      town_slug: f.town_slug || null,
      delivery_area_slugs: delivers.filter((d) => d !== f.town_slug),
      alt_names: f.alt_names.split(",").map((s) => s.trim()).filter(Boolean),
      ...(f.category_slug === "apartments" ? { amenities } : {}),
    };
    act.mutate(() => request(pub ? `/admin/places/${pub.slug}` : "/admin/places", { ...auth, method: pub ? "PUT" : "POST", body }), { onSuccess: onDone });
  };
  const fields: [keyof typeof f, string][] = [
    ["slug", "URL slug"], ["name_en", "Name (English)"], ["name_te", "Name (Telugu)"], ["alt_names", "Alternate spellings (comma separated)"],
    ["landmark", "Nearby landmark"], ["locality", "Locality"], ["address", "Address"], ["summary", "Summary"],
    ["phone", "Public phone"], ["whatsapp", "Public WhatsApp"], ["directions_url", "Directions URL"], ["source", "Source"],
    ["opening_hours_spec", "Opening hours, e.g. Mon-Sat 09:30-13:00, 16:00-20:30; Sun closed"],
    ["latitude", "Latitude (e.g. 15.4012)"], ["longitude", "Longitude (e.g. 77.5198)"],
  ];
  return (
    <form className="panel" onSubmit={submit} style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
      <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>{pub ? "Edit details" : "New listing (saved as draft)"}</h3>
      <div className="field"><label htmlFor="pf-cat">{ta("Category")}</label>
        <select id="pf-cat" value={f.category_slug} onChange={set("category_slug")} required>
          <option value="">Choose…</option>{cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name_en} ({c.status})</option>)}
        </select>
      </div>
      {/* The village (towns) or area (cities, e.g. Whitefield) it is in; empty = the main town. */}
      <TownSelect id="pf-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} />
      {towns.length > 0 && (
        <fieldset className="field" style={{ gridColumn: "1 / -1", border: 0, padding: 0, margin: 0 }}>
          <legend className="small"><strong>🛵 {ta("Also delivers to")}</strong> <span className="muted">{ta("(only what the shop told you; leave empty if it doesn't deliver)")}</span></legend>
          <div className="btn-row">{towns.filter((t) => t.slug !== f.town_slug).map((t) => (
            <label key={t.slug} className="check small"><input type="checkbox" checked={delivers.includes(t.slug)}
              onChange={() => setDelivers((d) => (d.includes(t.slug) ? d.filter((x) => x !== t.slug) : [...d, t.slug]))} /> {t.name_en}</label>))}</div>
        </fieldset>
      )}
      {f.category_slug === "apartments" && (
        <fieldset className="field" style={{ gridColumn: "1 / -1", border: 0, padding: 0, margin: 0 }}>
          <legend className="small"><strong>{ta("Amenities")}</strong> <span className="muted">{ta("(only what you checked or the association confirmed)")}</span></legend>
          <div className="btn-row">{Object.entries(AMENITY_LABELS).map(([k, [en, te, kn]]) => (
            <label key={k} className="check small"><input type="checkbox" checked={amenities.includes(k)}
              onChange={() => setAmenities((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))} /> {taPick(en, te, kn)}</label>))}</div>
        </fieldset>
      )}
      {fields.map(([k, label]) => (
        <div className="field" key={k}><label htmlFor={`pf-${k}`}>{label}</label><input id={`pf-${k}`} className="input" value={f[k]} onChange={set(k)} lang={k === "name_te" ? "te" : undefined} required={k === "slug" || k === "name_en"} /></div>
      ))}
      <div style={{ gridColumn: "1 / -1" }}><ErrorLine error={act.error} /><button className="btn">{ta("Save")}</button></div>
    </form>
  );
}

/* ---------------- categories ---------------- */

function Categories() {
  const q = useQuery({ queryKey: ["admin-cats"], queryFn: () => request<AdminCategory[]>("/admin/categories", auth) });
  const act = useAct([["admin-cats"]]);
  const [f, setF] = useState({ slug: "", group: "shops", name_en: "", name_te: "" });
  return (
    <>
      <form className="panel btn-row" style={{ alignItems: "end", marginBottom: 16 }} onSubmit={(e) => {
        e.preventDefault();
        act.mutate(() => request("/admin/categories", { ...auth, body: { ...f, name_te: f.name_te || null } }));
      }}>
        <div className="field"><label htmlFor="c-slug">{ta("Slug")}</label><input id="c-slug" className="input" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} required /></div>
        <div className="field"><label htmlFor="c-group">{ta("Section")}</label><select id="c-group" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}>{["shops", "education", "movies", "landmarks", "services"].map((g) => <option key={g}>{g}</option>)}</select></div>
        <div className="field"><label htmlFor="c-en">{ta("Name (English)")}</label><input id="c-en" className="input" value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} required /></div>
        <div className="field"><label htmlFor="c-te">{ta("Name (Telugu)")}</label><input id="c-te" className="input" lang="te" value={f.name_te} onChange={(e) => setF({ ...f, name_te: e.target.value })} /></div>
        <button className="btn">{ta("Add category")}</button>
      </form>
      <ErrorLine error={act.error} />
      <table className="admin-table">
        <thead><tr><th>{ta("Category")}</th><th>{ta("Section")}</th><th>{ta("Listings")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((c) => (
          <tr key={c.slug}><td>{c.name_en} <span className="te small" lang="te">{c.name_te}</span></td><td>{c.group}</td><td>{c.place_count}</td><td>{c.status}</td>
            <td><button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/categories/${c.slug}/status/${c.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{c.status === "published" ? "Unpublish" : "Publish"}</button></td></tr>
        ))}</tbody>
      </table>
    </>
  );
}

/* ---------------- photos & slides ---------------- */

function PhotosAndSlides() {
  const photos = useQuery({ queryKey: ["admin-photos"], queryFn: () => request<AdminPhoto[]>("/admin/photos", auth) });
  const slides = useQuery({ queryKey: ["admin-slides"], queryFn: () => request<AdminSlide[]>("/admin/slides", auth) });
  const act = useAct([["admin-photos"], ["admin-slides"]]);
  const move = (ids: number[], i: number, d: number) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return next;
  };

  return (
    <>
      <h2>{ta("Homepage slides")}</h2>
      <p className="muted">{ta("Only published photos with recorded permission can be published as slides. One slide hides the arrows; none puts search at the top of Home.")}</p>
      <ErrorLine error={act.error} />
      <ol style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
        {slides.data?.map((s, i, all) => (
          <li key={s.id} className="panel" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            <img src={s.photo.variants[0]?.url ?? s.photo.src} alt="" width={120} height={90} style={{ objectFit: "cover", borderRadius: 8, objectPosition: `${s.photo.focal_x * 100}% ${s.photo.focal_y * 100}%` }} />
            <div style={{ flex: 1, minWidth: 200 }}><strong>{s.title_en}</strong> <span className="tag">{s.status}</span><div className="small muted">{s.action_label} → {s.place_path}</div></div>
            <div className="btn-row">
              <button className="btn btn-quiet icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => act.mutate(() => request("/admin/slides/reorder", { ...auth, body: { ids: move(all.map((x) => x.id), i, -1) } }))}>↑</button>
              <button className="btn btn-quiet icon-btn" aria-label="Move down" disabled={i === all.length - 1} onClick={() => act.mutate(() => request("/admin/slides/reorder", { ...auth, body: { ids: move(all.map((x) => x.id), i, 1) } }))}>↓</button>
              <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/slides/${s.id}/status/${s.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{s.status === "published" ? "Unpublish" : "Publish"}</button>
              <button className="btn btn-quiet" onClick={() => confirm("Remove this slide?") && act.mutate(() => request(`/admin/slides/${s.id}`, { ...auth, method: "DELETE" }))}>{ta("Remove")}</button>
            </div>
          </li>
        ))}
      </ol>

      <h2 style={{ marginTop: 32 }}>{ta("Upload a photo")}</h2>
      <UploadForm onDone={() => act.mutate(async () => undefined)} />

      <h2 style={{ marginTop: 32 }}>{ta("Photos")}</h2>
      <ul className="cards-grid">
        {photos.data?.map((p) => <PhotoCard key={p.id} p={p} all={photos.data ?? []} onAct={(fn) => act.mutate(fn)} />)}
      </ul>
    </>
  );
}

function PhotoCard({ p, all, onAct }: { p: AdminPhoto; all: AdminPhoto[]; onAct: (fn: () => Promise<unknown>) => void }) {
  const [fx, setFx] = useState(p.focal_x);
  const [fy, setFy] = useState(p.focal_y);
  const [slideTitle, setSlideTitle] = useState("");
  const patch = (body: unknown) => onAct(() => request(`/admin/photos/${p.id}`, { ...auth, method: "PATCH", body }));
  return (
    <li className="card">
      <div className="card-media">
        <img src={p.variants[1]?.url ?? p.src} alt={p.alt} style={{ objectPosition: `${fx * 100}% ${fy * 100}%` }} />
      </div>
      <div className="card-body" style={{ gap: 8 }}>
        <div><strong>{p.place_slug ?? "Archive"}</strong> · {p.kind}{p.taken_label && ` · ${p.taken_label}`} <span className="tag">{p.status}</span>{p.is_static && <span className="tag tag-ok" style={{ marginLeft: 6 }}>{ta("From repository")}</span>}</div>
        <div className="small">Credit: {p.credit}<br />Permission: {p.permission_recorded ? `✓ ${p.permission_note ?? ""}` : "not recorded"}</div>
        {p.is_static ? (
          <p className="small muted" style={{ margin: 0 }}>{ta("Kept in")} <code>frontend/public/assets/photos</code>. Change its caption, credit, permission, crop or slide in <code>photos.json</code> and redeploy.</p>
        ) : (<>
        <Labelled label="Crop focus — horizontal"><input type="range" min={0} max={1} step={0.05} value={fx} onChange={(e) => setFx(+e.target.value)} onMouseUp={() => patch({ focal_x: fx })} onKeyUp={() => patch({ focal_x: fx })} onTouchEnd={() => patch({ focal_x: fx })} /></Labelled>
        <Labelled label="Crop focus — vertical"><input type="range" min={0} max={1} step={0.05} value={fy} onChange={(e) => setFy(+e.target.value)} onMouseUp={() => patch({ focal_y: fy })} onKeyUp={() => patch({ focal_y: fy })} onTouchEnd={() => patch({ focal_y: fy })} /></Labelled>
        <div className="btn-row">
          {!p.permission_recorded && <button className="btn btn-quiet" onClick={() => { const note = prompt("How was permission recorded? (e.g. signed form, WhatsApp message date)"); if (note) patch({ permission_recorded: true, permission_note: note }); }}>{ta("Record permission")}</button>}
          <button className="btn btn-quiet" onClick={() => patch({ status: p.status === "published" ? "draft" : "published" })}>{p.status === "published" ? "Unpublish" : "Publish"}</button>
          <button className="btn btn-quiet" onClick={() => confirm("Delete this photo and its files?") && onAct(() => request(`/admin/photos/${p.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
        </div>
        </>)}
        {p.kind === "archive" && !p.is_static && (
          <div className="field">
            <label htmlFor={`now-${p.id}`}>{ta("Then and now: present-day photo of the same spot")}</label>
            <select id={`now-${p.id}`} value={p.now_photo_id ?? ""} onChange={(e) => patch({ now_photo_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{ta("None (show as a single old photo)")}</option>
              {all.filter((o) => o.id !== p.id && !o.now_photo_id).map((o) => (
                <option key={o.id} value={o.id}>#{o.id} {o.place_slug ?? "Archive"} · {o.alt.slice(0, 50)}{o.status !== "published" ? " (not published)" : ""}</option>
              ))}
            </select>
            <span className="small muted">{ta("Upload the new photo first (as Archive, no listing needed). Both photos need permission and must be published. Take the new one from the same spot and angle.")}</span>
          </div>
        )}
        {p.place_slug && !p.is_static && (
          <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); onAct(() => request("/admin/slides", { ...auth, body: { photo_id: p.id, place_slug: p.place_slug, title_en: slideTitle, caption: p.caption } })); setSlideTitle(""); }}>
            <div className="field" style={{ flex: 1 }}><label htmlFor={`st-${p.id}`}>{ta("Slide title")}</label><input id={`st-${p.id}`} className="input" value={slideTitle} onChange={(e) => setSlideTitle(e.target.value)} required /></div>
            <button className="btn btn-quiet">{ta("Make slide")}</button>
          </form>
        )}
      </div>
    </li>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <label className="small" style={{ display: "grid" }}>{label}{children}</label>;
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (form: FormData) => {
      for (const k of ["place_slug", "taken_label", "source_url", "caption", "permission_note"]) if (!form.get(k)) form.delete(k);
      return request("/admin/photos", { ...auth, form });
    },
    onSuccess: () => { setMsg("Uploaded as a draft. Record permission, then publish."); onDone(); },
  });
  return (
    <form className="panel" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}
      onSubmit={(e) => { e.preventDefault(); setMsg(null); m.mutate(new FormData(e.currentTarget)); }}>
      <div className="field"><label htmlFor="u-file">{ta("Image")}</label><input id="u-file" name="file" type="file" accept="image/*" required /></div>
      <div className="field"><label htmlFor="u-kind">{ta("Kind")}</label><select id="u-kind" name="kind"><option>landmark</option><option>storefront</option><option>product</option><option value="archive">archive (old photo)</option></select></div>
      <div className="field"><label htmlFor="u-place">{ta("Listing slug")} <span className="muted">(optional for archive)</span></label><input id="u-place" className="input" name="place_slug" /></div>
      <div className="field"><label htmlFor="u-taken">{ta("When taken (archive)")}</label><input id="u-taken" className="input" name="taken_label" placeholder="e.g. 1972 or c. 1960s" /></div>
      <div className="field"><label htmlFor="u-src">{ta("Source / where original is held")}</label><input id="u-src" className="input" name="source_url" placeholder="URL, if any" /></div>
      <div className="field"><label htmlFor="u-alt">{ta("Alt text")}</label><input id="u-alt" className="input" name="alt_text" required /></div>
      <div className="field"><label htmlFor="u-cap">{ta("Caption")}</label><input id="u-cap" className="input" name="caption" /></div>
      <div className="field"><label htmlFor="u-credit">{ta("Photographer credit")}</label><input id="u-credit" className="input" name="credit" required /></div>
      <div className="field"><label htmlFor="u-perm">{ta("Permission record")}</label><input id="u-perm" className="input" name="permission_note" placeholder="e.g. signed form, 12 Nov" /></div>
      <label className="check"><input type="checkbox" name="permission_recorded" value="true" /> Permission recorded</label>
      <div style={{ gridColumn: "1 / -1" }}>
        {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
        {msg && <p className="success" role="status">{msg}</p>}
        <button className="btn" disabled={m.isPending}>{m.isPending ? "Uploading…" : "Upload"}</button>
      </div>
    </form>
  );
}

/* ---------------- bus routes ---------------- */

function Routes() {
  const q = useQuery({ queryKey: ["admin-routes"], queryFn: () => request<(BusRoute & { status: string })[]>("/admin/bus-routes", auth) });
  const act = useAct([["admin-routes"], ["bus-board"]]);
  const [edit, setEdit] = useState<(BusRoute & { status?: string }) | "new" | null>(null);
  const [tt, setTt] = useState<string | null>(null);
  const [board, setBoard] = useState(false);
  const [notice, setNotice] = useState(false);
  const { town } = useOoru();
  if (edit) return <RouteForm route={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} />;
  if (tt) return <TimetableEditor slug={tt} onDone={() => setTt(null)} />;
  if (board) return <BusBoardAdmin onDone={() => setBoard(false)} />;
  return (
    <>
      <p className="muted">{ta("Type all the times of a bus stand in one go, or add one route and type its times in Timetable. Residents can report times from the route page; their reports arrive in the Inbox.")}</p>
      <p className="btn-row"><button className="btn" onClick={() => setBoard(true)}>🚌 {ta("Type a whole board")}</button>
        <button className="btn btn-secondary" onClick={() => setEdit("new")}>{ta("Add route")}</button>
        {town.slug !== "bengaluru" && <button className="btn btn-quiet" aria-expanded={notice} onClick={() => setNotice(!notice)}>🖨️ {ta("Notice for the bus stand")}</button>}</p>
      {notice && <BusStandNotice />}
      <WaitingBusTimes />
      <ErrorLine error={act.error} />
      <p className="small muted">{taPick(town.name_en, town.name_te)}</p>
      <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{ta("Route")}</th><th>{ta("Departures")}</th><th>{ta("Last checked")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((r) => (
          <tr key={r.slug}><td><strong>{r.origin} → {r.destination}</strong> {r.destination_te}<div className="small muted">{r.boarding_point}</div></td>
            <td>{r.confirmed_departures.length ? `${r.confirmed_departures.length} · ${r.confirmed_departures.slice(0, 4).join(", ")}${r.confirmed_departures.length > 4 ? "…" : ""}` : <span className="muted">{ta("None yet")}</span>}</td>
            <td>{r.last_checked ?? "—"}</td><td>{r.status}</td>
            <td><div className="btn-row">
              <button className="btn" onClick={() => setTt(r.slug)}>{ta("Timetable")}</button>
              <button className="btn btn-quiet" onClick={() => setEdit(r)}>{ta("Edit")}</button>
              <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/bus-routes/${r.slug}/status/${r.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{r.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
            </div></td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

function RouteForm({ route, onDone }: { route?: BusRoute; onDone: () => void }) {
  const { town } = useOoru();
  const act = useAct([["admin-routes"], ["bus-board"]]);
  const [f, setF] = useState({
    slug: route?.slug ?? `${town.slug}-to-`, destination: route?.destination ?? "", destination_te: route?.destination_te ?? "",
    boarding_point: route?.boarding_point ?? `${town.name_en} bus station`, boarding_notes: route?.boarding_notes ?? "",
    operator: route?.operator ?? "APSRTC", booking_url: route?.booking_url ?? "https://www.apsrtconline.in/",
    travel_minutes: String((route as { travel_minutes?: number | null } | undefined)?.travel_minutes ?? ""),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const inp = (k: keyof typeof f, label: string, disabled = false) => (
    <div className="field"><label htmlFor={`rf-${k}`}>{ta(label)}</label><input id={`rf-${k}`} className="input" value={f[k]} onChange={set(k)} disabled={disabled} /></div>);
  const save = () => act.mutate(async () => {
    const body = { ...f, origin: route?.origin ?? town.name_en, origin_te: route ? route.origin_te : town.name_te, destination_te: f.destination_te || null, boarding_notes: f.boarding_notes || null, booking_url: f.booking_url || null, travel_minutes: Number(f.travel_minutes) || null };
    await request(route ? `/admin/bus-routes/${route.slug}` : "/admin/bus-routes", { ...auth, method: route ? "PUT" : "POST", body });
    onDone();
  });
  return (
    <form className="form" style={{ maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <h2 style={{ margin: 0 }}>{route ? ta("Edit route") : ta("Add route")}</h2>
      {inp("destination", "Destination (English)")}{inp("destination_te", "Destination (Telugu)")}
      {inp("slug", "Address (slug)", !!route)}
      {inp("boarding_point", "Where to board")}{inp("boarding_notes", "Boarding notes (optional)")}
      {inp("operator", "Operator")}{inp("booking_url", "Booking link (optional)")}
      {inp("travel_minutes", "Usual travel time in minutes (optional, shows the arrival time)")}
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

interface Dep { time: string; type_en: string; women_free: boolean | null; via: string | null; service_no: string | null; days: number[]; note: string | null }

function TimetableEditor({ slug, onDone }: { slug: string; onDone: () => void }) {
  const q = useQuery({ queryKey: ["admin-timetable", slug], queryFn: () => request<{ text: string; departures: Dep[] }>(`/admin/bus-routes/${slug}/timetable`, auth) });
  const act = useAct([["admin-routes"], ["admin-timetable", slug], ["bus-board"], ["bus-route", slug]]);
  const [text, setText] = useState<string | null>(null);
  const [preview, setPreview] = useState<Dep[] | null>(null);
  const [saved, setSaved] = useState(false);
  const value = text ?? q.data?.text ?? "";
  const send = (dry: boolean) => act.mutate(async () => {
    const r = await request<{ departures: Dep[]; saved: boolean }>(`/admin/bus-routes/${slug}/timetable`, { ...auth, method: "PUT", body: { text: value, dry_run: dry } });
    setPreview(r.departures);
    setSaved(r.saved);
  });
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <div style={{ maxWidth: 820 }}>
      <h2 style={{ marginTop: 0 }}>{ta("Timetable")} · {slug}</h2>
      <div className="panel panel-mist small">
        <p style={{ marginTop: 0 }}><strong>{ta("One bus per line.")}</strong> {ta("Start with the time; everything else is optional, in any order:")}</p>
        <pre style={{ whiteSpace: "pre-wrap", margin: "0 0 8px" }}>{"05:30 PV via Tuggali #4521 Mon-Sat (platform 2)\n6.15 am Express\n5.30 pm Super Luxury\n21:00 Ultra Deluxe except Sun"}</pre>
        <p style={{ margin: 0 }}>{ta("Types: PV (Palle Velugu), UPV, Express, Ultra Deluxe, Super Luxury, AC (Indra/Garuda/Amaravati), Non-stop. PV, UPV and Express are marked free for women. Days: daily (default), Mon-Sat, Sun, Mon,Wed,Fri, except Sun. #1234 is the service number. Lines starting with // are ignored.")}</p>
      </div>
      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor="tt-text">{ta("Departures")}</label>
        <textarea id="tt-text" rows={14} style={{ fontFamily: "monospace" }} value={value} onChange={(e) => { setText(e.target.value); setPreview(null); setSaved(false); }} />
      </div>
      <ErrorLine error={act.error} />
      {saved && <p className="success" role="status">{ta("Saved. The timetable is live, and today is recorded as the date it was checked.")}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-secondary" onClick={() => send(true)}>{ta("Check")}</button>
        <button type="button" className="btn" onClick={() => send(false)}>{ta("Save timetable")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Back")}</button>
      </div>
      {preview && (
        <div className="table-scroll" style={{ marginTop: 16 }}><table className="admin-table">
          <thead><tr><th>{ta("Time")}</th><th>{ta("Type")}</th><th>{ta("Via")}</th><th>{ta("Days")}</th><th>{ta("Service no.")}</th><th>{ta("Note")}</th></tr></thead>
          <tbody>{preview.map((d, i) => (
            <tr key={i}><td><strong>{d.time}</strong></td><td>{d.type_en}{d.women_free ? " 👩" : ""}</td><td>{d.via ?? "—"}</td>
              <td>{!d.days.length || d.days.length === 7 ? ta("daily") : d.days.length > 2 && d.days.every((x, i) => i === 0 || x === d.days[i - 1] + 1) ? `${DAYS[d.days[0]]}–${DAYS[d.days[d.days.length - 1]]}` : d.days.map((x) => DAYS[x]).join(", ")}</td><td>{d.service_no ?? "—"}</td><td>{d.note ?? "—"}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}

/* ---------------- history ---------------- */

interface AdminHistory extends HistoryEntry { status: string; sort_order: number }

function HistoryAdmin() {
  const q = useQuery({ queryKey: ["admin-history"], queryFn: () => request<AdminHistory[]>("/admin/history", auth) });
  const act = useAct([["admin-history"], ["history"]]);
  const [editing, setEditing] = useState<AdminHistory | "new" | null>(null);
  return (
    <>
      <p className="muted">Every entry needs at least one source to be published. Word each statement only as strongly as its source supports, and label it: <strong>recorded</strong> (official record or gazetteer), <strong>reported</strong> (secondary source), or <strong>tradition</strong> (oral account).</p>
      <button className="btn" onClick={() => setEditing("new")}>{ta("New entry")}</button>
      {editing && <HistoryForm entry={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />}
      <ErrorLine error={act.error} />
      <div className="table-scroll" style={{ marginTop: 16 }}>
        <table className="admin-table">
          <thead><tr><th>{ta("Section")}</th><th>{ta("Period")}</th><th>{ta("Title")}</th><th>{ta("Label")}</th><th>{ta("Sources")}</th><th>{ta("Status")}</th><th /></tr></thead>
          <tbody>{q.data?.map((e) => (
            <tr key={e.id}>
              <td>{e.section}</td><td>{e.period_label ?? "—"}</td><td>{e.title_en}</td>
              <td><span className={`tag conf-${e.confidence}`}>{e.confidence}</span></td><td>{e.sources.length}</td><td>{e.status}</td>
              <td><div className="btn-row">
                <button className="btn btn-quiet" onClick={() => setEditing(e)}>{ta("Edit")}</button>
                <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/history/${e.id}/status/${e.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{e.status === "published" ? "Unpublish" : "Publish"}</button>
                <button className="btn btn-quiet" onClick={() => confirm("Delete this entry?") && act.mutate(() => request(`/admin/history/${e.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function HistoryForm({ entry, onDone }: { entry?: AdminHistory; onDone: () => void }) {
  const act = useAct([["admin-history"], ["history"]]);
  const [f, setF] = useState({
    section: entry?.section ?? "timeline", period_label: entry?.period_label ?? "", title_en: entry?.title_en ?? "",
    title_te: entry?.title_te ?? "", body_en: entry?.body_en ?? "", body_te: entry?.body_te ?? "",
    confidence: entry?.confidence ?? "reported", sort_order: String(entry?.sort_order ?? 100),
    photo_id: entry?.photo ? String(entry.photo.id) : "",
    sources: (entry?.sources ?? []).map((s) => [s.title, s.url ?? "", s.note ?? ""].join(" | ")).join("\n"),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      ...f, period_label: f.period_label || null, title_te: f.title_te || null, body_te: f.body_te || null,
      sort_order: Number(f.sort_order) || 0, photo_id: f.photo_id ? Number(f.photo_id) : null,
      sources: f.sources.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const [title, url, note] = l.split("|").map((x) => x.trim());
        return { title, url: url || null, note: note || null };
      }),
    };
    act.mutate(() => request(entry ? `/admin/history/${entry.id}` : "/admin/history", { ...auth, method: entry ? "PUT" : "POST", body }), { onSuccess: onDone });
  };
  return (
    <form className="panel form" style={{ maxWidth: "none", marginTop: 16 }} onSubmit={submit}>
      <h3 style={{ margin: 0 }}>{entry ? "Edit entry" : "New entry (saved as draft)"}</h3>
      <div className="btn-row">
        <div className="field"><label htmlFor="h-sec">{ta("Section")}</label><select id="h-sec" value={f.section} onChange={set("section")}><option value="timeline">{ta("Timeline")}</option><option value="name">{ta("How the name came")}</option><option value="story">{ta("Stories page")}</option></select></div>
        <div className="field"><label htmlFor="h-conf">{ta("Label")}</label><select id="h-conf" value={f.confidence} onChange={set("confidence")}><option value="recorded">{ta("Recorded")}</option><option value="reported">{ta("Reported")}</option><option value="tradition">{ta("Local tradition")}</option></select></div>
        <div className="field"><label htmlFor="h-per">{ta("Period")}</label><input id="h-per" className="input" value={f.period_label} onChange={set("period_label")} placeholder="e.g. 1858" /></div>
        <div className="field"><label htmlFor="h-ord">{ta("Order")}</label><input id="h-ord" className="input" type="number" value={f.sort_order} onChange={set("sort_order")} /></div>
        <div className="field"><label htmlFor="h-photo">{ta("Archive photo ID")}</label><input id="h-photo" className="input" value={f.photo_id} onChange={set("photo_id")} /></div>
      </div>
      <div className="field"><label htmlFor="h-ten">{ta("Title (English)")}</label><input id="h-ten" className="input" value={f.title_en} onChange={set("title_en")} required /></div>
      <div className="field"><label htmlFor="h-tte">{ta("Title (Telugu)")}</label><input id="h-tte" className="input" lang="te" value={f.title_te} onChange={set("title_te")} /></div>
      <div className="field"><label htmlFor="h-ben">{ta("Text (English)")}</label><textarea id="h-ben" value={f.body_en} onChange={set("body_en")} required /></div>
      <div className="field"><label htmlFor="h-bte">{ta("Text (Telugu)")}</label><textarea id="h-bte" lang="te" value={f.body_te} onChange={set("body_te")} /></div>
      <div className="field"><label htmlFor="h-src">{ta("Sources")}</label><p className="help">{ta("One per line: Title | URL | note")}</p><textarea id="h-src" value={f.sources} onChange={set("sources")} /></div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

/* ---------------- tomato prices ---------------- */

// Same crops as backend/app/mandi.py COMMODITIES.
const CROPS: [string, string, "kg" | "quintal"][] = [
  ["tomato", "Tomato", "kg"], ["onion", "Onion", "kg"], ["potato", "Potato", "kg"], ["brinjal", "Brinjal", "kg"],
  ["green-chilli", "Green chilli", "kg"], ["okra", "Okra (bhendi)", "kg"], ["carrot", "Carrot", "kg"], ["cabbage", "Cabbage", "kg"], ["groundnut", "Groundnut", "quintal"], ["cotton", "Cotton", "quintal"],
  ["redgram", "Red gram (tur)", "quintal"], ["bengalgram", "Bengal gram", "quintal"], ["chillies", "Dry chillies", "quintal"],
  ["jowar", "Jowar", "quintal"], ["maize", "Maize", "quintal"], ["paddy", "Paddy", "quintal"], ["sunflower", "Sunflower", "quintal"],
  ["castor", "Castor seed", "quintal"],
];

function PricesAdmin({ isAdmin }: { isAdmin: boolean }) {
  const { town } = useOoru();
  const own = town.mandi_market ?? "Pattikonda";
  // Editors keep their own town's market (the server enforces it); every town shows every market.
  const markets = isAdmin ? [...new Set([own, "Pattikonda", "Adoni", "Kurnool"])] : [own];
  const [crop, setCrop] = useState("tomato");
  const [market, setMarket] = useState(own);
  const unit = CROPS.find((c) => c[0] === crop)?.[2] ?? "kg";
  const k = unit === "quintal" ? 100 : 1;
  const q = useQuery({ queryKey: ["admin-prices", crop, market], queryFn: () => request<MarketPrice[]>("/admin/market-prices", { ...auth, params: { commodity: crop, market } }) });
  const act = useAct([["admin-prices"], ["market-prices"], ["commodities"], ["market-page"]]);
  const coverage = useQuery({ queryKey: ["admin-prices", "coverage"], queryFn: () => request<{
    area: string; status: string; requested: string; succeeded: string | null; latest: string | null; received: number;
    matched: number; saved: number; rejected: Record<string, number>; aliases: string[]; error?: string;
  }[]>("/admin/market-prices/coverage", auth) });
  const [imported, setImported] = useState<string | null>(null);
  const [f, setF] = useState({ date: todayIST(), min: "", max: "", modal: "", source: "AMC daily rates", note: "" });
  const [saved, setSaved] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v.trim() === "" ? null : Number(v) / k);
  const per = unit === "kg" ? "₹/kg" : "₹/quintal";
  return (
    <>
      <form className="panel" style={{ marginBottom: 16, display: "grid", gap: 8 }} onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set("replace", form.get("replace") ? "true" : "false");
        setImported(null);
        act.mutate(async () => {
          const r = await request<{ added: number; updated: number; kept: number; skipped: number; crops: string[]; from: string; to: string }>("/admin/market-prices/import", { ...auth, form });
          setImported(`Imported ${r.crops.join(", ")} for ${r.from} to ${r.to}: ${r.added} new, ${r.updated} updated, ${r.kept} kept, ${r.skipped} rows skipped.`);
        });
      }}>
        <h3 style={{ margin: 0 }}>{ta("Import from Agmarknet")}</h3>
        <p className="small muted" style={{ margin: 0 }}>{ta("Download the market's daily report as CSV from the Agmarknet portal (or the data.gov.in dataset) and upload it here. Rows for Pattikonda, Adoni and Kurnool markets and known crops are imported; prices in ₹/quintal are converted automatically.")}</p>
        <div className="btn-row" style={{ alignItems: "center" }}>
          <input name="file" type="file" accept=".csv,text/csv" required aria-label="Price report CSV" />
          <label className="check"><input type="checkbox" name="replace" value="true" /> Replace days already entered</label>
          <button className="btn">{ta("Import")}</button>
          <button type="button" className="btn btn-quiet" onClick={() => act.mutate(async () => {
            try {
              const r = await request<{ added: number; updated: number; skipped: number; failed: number }>("/admin/market-prices/fetch", { ...auth, method: "POST" });
              setImported(`data.gov.in · ${r.added} new, ${r.updated} updated, ${r.skipped} skipped, ${r.failed} requests failed.`);
            } finally { void coverage.refetch(); }
          })}>{ta("Fetch now (needs API key)")}</button>
        </div>
        {imported && <p className="success" role="status" style={{ margin: 0 }}>{imported}</p>}
      </form>
      <details className="panel" style={{ marginBottom: 16 }}>
        <summary>Market import coverage</summary>
        {coverage.isError && <p role="alert">Unable to load the last import.</p>}
        {coverage.data?.length === 0 && <p>No imports recorded yet.</p>}
        {coverage.data?.map((r) => <details key={r.area}>
          <summary>{r.area} · {r.status} · {r.matched}/{r.received} matched · {r.saved} saved</summary>
          <p>Requested {new Date(r.requested).toLocaleString()} · Last success {r.succeeded ? new Date(r.succeeded).toLocaleString() : "—"} · Latest report {r.latest ?? "—"}</p>
          {r.error && <p>{r.error}</p>}
          <p>{Object.entries(r.rejected).map(([why, n]) => `${why} (${n})`).join(" · ")}</p>
          <p>{r.aliases.join(", ")}</p>
        </details>)}
      </details>
      <div className="btn-row" style={{ marginBottom: 12 }}>
        <div className="field" style={{ minWidth: 220 }}><label htmlFor="pr-crop">{ta("Crop")}</label>
          <select id="pr-crop" value={crop} onChange={(e) => setCrop(e.target.value)}>{CROPS.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}</select></div>
        <div className="field" style={{ minWidth: 180 }}><label htmlFor="pr-market">{ta("Market")}</label>
          <select id="pr-market" value={market} onChange={(e) => setMarket(e.target.value)}>{markets.map((m) => <option key={m}>{m}</option>)}</select></div>
      </div>
      <p className="muted">Or enter one day by hand, in {per}. Re-entering a date replaces it.</p>
      <form className="panel btn-row" style={{ alignItems: "end", marginBottom: 16 }} onSubmit={(e) => {
        e.preventDefault();
        setSaved(null);
        act.mutate(() => request(`/admin/market-prices/${f.date}`, { ...auth, method: "PUT", body: {
          min_rupees: num(f.min), max_rupees: num(f.max), modal_rupees: num(f.modal), source: f.source || null, note: f.note || null, commodity: crop, market,
        } }), { onSuccess: () => setSaved(`Saved ${f.date}.`) });
      }}>
        <div className="field"><label htmlFor="pr-date">{ta("Date")}</label><input id="pr-date" className="input" type="date" max={todayIST()} value={f.date} onChange={set("date")} required /></div>
        <div className="field"><label htmlFor="pr-min">Min {per}</label><input id="pr-min" className="input" type="number" step="0.5" min="0" inputMode="decimal" value={f.min} onChange={set("min")} required /></div>
        <div className="field"><label htmlFor="pr-modal">Most common {per}</label><input id="pr-modal" className="input" type="number" step="0.5" min="0" inputMode="decimal" value={f.modal} onChange={set("modal")} /></div>
        <div className="field"><label htmlFor="pr-max">Max {per}</label><input id="pr-max" className="input" type="number" step="0.5" min="0" inputMode="decimal" value={f.max} onChange={set("max")} required /></div>
        <div className="field"><label htmlFor="pr-src">{ta("Source")}</label><input id="pr-src" className="input" value={f.source} onChange={set("source")} /></div>
        <div className="field"><label htmlFor="pr-note">{ta("Note")}</label><input id="pr-note" className="input" value={f.note} onChange={set("note")} placeholder="e.g. heavy arrivals" /></div>
        <button className="btn">{ta("Save price")}</button>
      </form>
      <ErrorLine error={act.error} />
      {saved && <p className="success" role="status">{saved}</p>}
      <div className="table-scroll">
        <table className="admin-table">
          <thead><tr><th>{ta("Date")}</th><th>{ta("Min")}</th><th>{ta("Most common")}</th><th>{ta("Max")}</th><th>{ta("Source")}</th><th /></tr></thead>
          <tbody>{q.data?.map((r) => (
            <tr key={r.price_date}>
              <td>{formatDate(r.price_date)}</td><td>{inr(r.min_rupees * k)}</td><td>{r.modal_rupees !== null ? inr(r.modal_rupees * k) : "—"}</td><td>{inr(r.max_rupees * k)}</td><td className="small">{r.source ?? "—"}</td>
              <td><div className="btn-row">
                <button className="btn btn-quiet" onClick={() => setF({ date: r.price_date, min: String(+(r.min_rupees * k).toFixed(2)), max: String(+(r.max_rupees * k).toFixed(2)), modal: r.modal_rupees !== null ? String(+(r.modal_rupees * k).toFixed(2)) : "", source: r.source ?? "", note: r.note ?? "" })}>{ta("Edit")}</button>
                <button className="btn btn-quiet" onClick={() => confirm(`Delete the price for ${r.price_date}?`) && act.mutate(() => request(`/admin/market-prices/${r.price_date}`, { ...auth, method: "DELETE", params: { commodity: crop, market } }))}>{ta("Delete")}</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

/* ---------------- news feeds ---------------- */

interface Feed { id: number; section: string; name: string; url: string; language: string; enabled: boolean; last_fetched_at: string | null; last_error: string | null; item_count: number }
interface AdminNewsItem extends NewsItem { section: string; hidden: boolean; feed_name: string }

function NewsAdmin() {
  const feeds = useQuery({ queryKey: ["admin-feeds"], queryFn: () => request<Feed[]>("/admin/news/feeds", auth) });
  const items = useQuery({ queryKey: ["admin-news"], queryFn: () => request<AdminNewsItem[]>("/admin/news/items", auth) });
  const act = useAct([["admin-feeds"], ["admin-news"], ["news"]]);
  const [f, setF] = useState({ section: "cricket", name: "", url: "", language: "en" });
  const [refreshed, setRefreshed] = useState<string | null>(null);
  return (
    <>
      <p className="muted">{ta("Headlines come from these RSS feeds and link to the original publisher. Only the headline, a short summary and the link are stored. Hide any headline that's inappropriate or misleading. Check each publisher's terms before adding a feed.")}</p>
      <div className="btn-row" style={{ marginBottom: 16 }}>
        <button className="btn" onClick={() => act.mutate(async () => {
          const r = await request<{ added: Record<string, number> }>("/admin/news/refresh", { ...auth, method: "POST" });
          setRefreshed(`Refreshed: ${Object.values(r.added).reduce((a, b) => a + b, 0)} new headlines.`);
        })}>{ta("Refresh now")}</button>
        {refreshed && <span className="small" role="status" style={{ alignSelf: "center" }}>{refreshed}</span>}
      </div>
      <ErrorLine error={act.error} />
      <div className="table-scroll">
        <table className="admin-table">
          <thead><tr><th>{ta("Section")}</th><th>{ta("Feed")}</th><th>{ta("Lang")}</th><th>{ta("Headlines")}</th><th>{ta("Last fetched")}</th><th>{ta("Status")}</th><th /></tr></thead>
          <tbody>{feeds.data?.map((x) => (
            <tr key={x.id}>
              <td>{x.section}</td><td>{x.name}<div className="small muted" style={{ wordBreak: "break-all" }}>{x.url}</div></td><td>{x.language}</td><td>{x.item_count}</td>
              <td className="small">{x.last_fetched_at ? new Date(x.last_fetched_at).toLocaleString("en-IN") : "never"}</td>
              <td className="small">{!x.enabled ? "disabled" : x.last_error ? <span style={{ color: "var(--tomato)" }}>Error: {x.last_error}</span> : "OK"}</td>
              <td><div className="btn-row">
                <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/news/feeds/${x.id}`, { ...auth, method: "PATCH", params: { enabled: String(!x.enabled) } }))}>{x.enabled ? "Disable" : "Enable"}</button>
                <button className="btn btn-quiet" onClick={() => confirm("Remove this feed and its headlines?") && act.mutate(() => request(`/admin/news/feeds/${x.id}`, { ...auth, method: "DELETE" }))}>{ta("Remove")}</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <form className="panel btn-row" style={{ alignItems: "end", marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/news/feeds", { ...auth, body: f })); }}>
        <div className="field"><label htmlFor="nf-sec">{ta("Section")}</label><select id="nf-sec" value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })}><option value="cricket">{ta("Cricket")}</option><option value="cinema">{ta("Telugu cinema")}</option><option value="trending">{ta("Trending")}</option><option value="tirumala">{ta("Tirumala")}</option><option value="tech">{ta("Tech & AI")}</option><option value="jobs">{ta("Job notifications")}</option><option value="agri">{ta("Farming")}</option><option value="health">{ta("Health alerts")}</option></select></div>
        <div className="field"><label htmlFor="nf-name">{ta("Name")}</label><input id="nf-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field" style={{ flex: 1, minWidth: 240 }}><label htmlFor="nf-url">{ta("RSS feed URL")}</label><input id="nf-url" className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} required /></div>
        <div className="field"><label htmlFor="nf-lang">{ta("Language")}</label><select id="nf-lang" value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option value="en">{ta("English")}</option><option value="te">{ta("Telugu")}</option></select></div>
        <button className="btn">{ta("Add feed")}</button>
      </form>
      <h2 style={{ marginTop: 32 }}>{ta("Recent headlines")}</h2>
      <div className="table-scroll">
        <table className="admin-table">
          <thead><tr><th>{ta("Section")}</th><th>{ta("Headline")}</th><th>{ta("Source")}</th><th /></tr></thead>
          <tbody>{items.data?.map((i) => (
            <tr key={i.id} style={i.hidden ? { opacity: 0.5 } : undefined}>
              <td>{i.section}</td><td><a href={i.url} target="_blank" rel="noreferrer">{i.title}</a></td><td className="small">{i.source_name}</td>
              <td><button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/news/items/${i.id}`, { ...auth, method: "PATCH", params: { hidden: String(!i.hidden) } }))}>{i.hidden ? "Show" : "Hide"}</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

/* ---------------- learn articles ---------------- */

interface AdminArticle extends Article { id: number; status: string; sort_order: number }

function LearnAdmin() {
  const q = useQuery({ queryKey: ["admin-articles"], queryFn: () => request<AdminArticle[]>("/admin/articles", auth) });
  const act = useAct([["admin-articles"], ["articles"], ["article"]]);
  const [editing, setEditing] = useState<AdminArticle | "new" | null>(null);
  return (
    <>
      <p className="muted">Original guides written by your team. Body format: blank line between paragraphs, <code>## </code> for a heading, <code>- </code> for a list item.</p>
      <button className="btn" onClick={() => setEditing("new")}>{ta("New guide")}</button>
      {editing && <ArticleForm a={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />}
      <ErrorLine error={act.error} />
      <table className="admin-table" style={{ marginTop: 16 }}>
        <thead><tr><th>{ta("Guide")}</th><th>{ta("Topic")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((a) => (
          <tr key={a.id}>
            <td><strong>{a.title_en}</strong>{a.title_te && <div className="te small" lang="te">{a.title_te}</div>}<div className="small muted">/learn/{a.slug}</div></td>
            <td>{a.topic ?? "—"}</td><td>{a.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => setEditing(a)}>{ta("Edit")}</button>
              <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/articles/${a.slug}/status/${a.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{a.status === "published" ? "Unpublish" : "Publish"}</button>
            </div></td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

function ArticleForm({ a, onDone }: { a?: AdminArticle; onDone: () => void }) {
  const act = useAct([["admin-articles"], ["articles"], ["article"]]);
  const [f, setF] = useState({
    slug: a?.slug ?? "", topic: a?.topic ?? "", title_en: a?.title_en ?? "", title_te: a?.title_te ?? "",
    summary_en: a?.summary_en ?? "", summary_te: a?.summary_te ?? "", body_en: a?.body_en ?? "", body_te: a?.body_te ?? "",
    reading_minutes: String(a?.reading_minutes ?? 3), sort_order: String(a?.sort_order ?? 100),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="panel form" style={{ maxWidth: "none", marginTop: 16 }} onSubmit={(e) => {
      e.preventDefault();
      const body = { ...f, topic: f.topic || null, title_te: f.title_te || null, summary_te: f.summary_te || null, body_te: f.body_te || null,
        reading_minutes: Number(f.reading_minutes) || 3, sort_order: Number(f.sort_order) || 0, sources: a?.sources ?? [] };
      act.mutate(() => request(a ? `/admin/articles/${a.slug}` : "/admin/articles", { ...auth, method: a ? "PUT" : "POST", body }), { onSuccess: onDone });
    }}>
      <h3 style={{ margin: 0 }}>{a ? "Edit guide" : "New guide (saved as draft)"}</h3>
      <div className="btn-row">
        <div className="field"><label htmlFor="ar-slug">{ta("URL slug")}</label><input id="ar-slug" className="input" value={f.slug} onChange={set("slug")} required /></div>
        <div className="field"><label htmlFor="ar-topic">{ta("Topic")}</label><input id="ar-topic" className="input" value={f.topic} onChange={set("topic")} placeholder="AI" /></div>
        <div className="field"><label htmlFor="ar-min">{ta("Minutes")}</label><input id="ar-min" className="input" type="number" value={f.reading_minutes} onChange={set("reading_minutes")} /></div>
        <div className="field"><label htmlFor="ar-ord">{ta("Order")}</label><input id="ar-ord" className="input" type="number" value={f.sort_order} onChange={set("sort_order")} /></div>
      </div>
      <div className="field"><label htmlFor="ar-ten">{ta("Title (English)")}</label><input id="ar-ten" className="input" value={f.title_en} onChange={set("title_en")} required /></div>
      <div className="field"><label htmlFor="ar-tte">{ta("Title (Telugu)")}</label><input id="ar-tte" className="input" lang="te" value={f.title_te} onChange={set("title_te")} /></div>
      <div className="field"><label htmlFor="ar-sen">{ta("Summary (English)")}</label><textarea id="ar-sen" value={f.summary_en} onChange={set("summary_en")} required style={{ minHeight: 72 }} /></div>
      <div className="field"><label htmlFor="ar-ste">{ta("Summary (Telugu)")}</label><textarea id="ar-ste" lang="te" value={f.summary_te} onChange={set("summary_te")} style={{ minHeight: 72 }} /></div>
      <div className="field"><label htmlFor="ar-ben">{ta("Body (English)")}</label><textarea id="ar-ben" value={f.body_en} onChange={set("body_en")} required style={{ minHeight: 240 }} /></div>
      <div className="field"><label htmlFor="ar-bte">{ta("Body (Telugu)")}</label><textarea id="ar-bte" lang="te" value={f.body_te} onChange={set("body_te")} style={{ minHeight: 240 }} /></div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}
