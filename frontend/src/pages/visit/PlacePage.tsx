import "../../components/town-page.css";
import "./visit.css";
import "./place.css";
import { useQuery } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api, request } from "../../api";
import { AdSlot } from "../../components/AdSlot";
import { directionsUrl } from "../../components/directions";
import { LoadFailed, unlessMissing } from "../../components/LoadFailed";
import { Picture } from "../../components/Picture";
import { ReadAloud } from "../../components/ReadAloud";
import { trackTap } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { TempleTop } from "../../components/TempleTop";
import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useTitle } from "../../util";
import { NotFound } from "../NotFound";
import { drawing } from "./art";
import type { VisitRow, VisitTrip } from "./TownVisit";

/* One temple, fort, museum or park: when it opens and the way there, how far it is from each of our towns, what is
   closest to it and the trips that stop there. The same page in every town; the server works out the distances from the
   measured roads (backend visit_near.py), so a new place or town needs nothing written here. */

interface TownRow { slug: string; name_en: string; name_te: string | null; km: number; page?: string; route?: string }
interface Road { page: string; a: string; b: string; a_local: string; b_local: string; km: number }
interface Around { towns: TownRow[]; roads: Road[]; near: (Pick<VisitRow, "slug" | "name_en" | "name_te" | "kind" | "photo"> & { km: number; road_km: number | null })[]; trips: VisitTrip[] }

const bare = (name: string) => name.split(" (")[0];

export function PlacePage() {
  const readRef = useRef<HTMLDivElement>(null);
  const { slug } = useParams();
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const say = useT3();
  const q = useQuery({ queryKey: ["place", slug], queryFn: () => api.place(slug!), retry: unlessMissing });
  const around = useQuery({ queryKey: ["visit-place", slug], queryFn: () => request<Around>(`/visit/places/${encodeURIComponent(slug!)}`), staleTime: 60_000 }).data;
  const p = q.data;
  useTitle(p ? pick(p.name_en, p.name_te) : t("nav.visit"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.isError && !p) return <LoadFailed again={() => void q.refetch()} />;
  if (!p) return <div className="min-h-[90svh] bg-[#04261c]" aria-busy="true" />;

  const tr = p.travel ?? {};
  const own = (en?: string[], te?: string[]) => (lang === "te" && te?.length ? te : en ?? []);
  const name = pick(p.name_en, p.name_te), other = lang === "te" ? p.name_en : p.name_te;
  const short = (x: string) => (tr.deity_en ? bare(x) : x); // the line below the name says who the temple is of
  const main = p.photos[0];
  const summary = p.summary && pick(p.summary, p.summary_te);
  const dir = directionsUrl(p, town, p.travel);
  const share = [name, tr.deity_en && pick(tr.deity_en, tr.deity_te), dir && `${t("visit.directions")}: ${dir}`, thisPageLink(lang)].filter(Boolean).join("\n");
  const byRoad = (km: number) => say([`${km} km by road`, `రోడ్డు మార్గంలో ${km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ${km} ಕಿ.ಮೀ.`]);
  const unit = say(["km", "కి.మీ.", "ಕಿ.ಮೀ."]);
  const towns = around?.towns ?? [], roads = around?.roads ?? [];
  const list = (items: string[]) => <ul className="visit-list">{items.map((x) => <li key={x}>{x}</li>)}</ul>;
  const folds: [string, ReactNode][] = [];
  const add = (title: string, items: string[]) => { if (items.length) folds.push([title, list(items)]); };
  add(t("visit.highlights"), own(tr.highlights_en, tr.highlights_te));
  add(t("tmp.rituals"), own(tr.rituals_en, tr.rituals_te));
  if (tr.festivals?.length) folds.push([t("visit.festivals"), <>
    <ul className="visit-list">{tr.festivals.map((f) => <li key={f.name_en}><strong>{pick(f.name_en, f.name_te)}</strong>{f.when && <span className="muted"> · {f.when}</span>}</li>)}</ul>
    <Link to="/events">{t("visit.events")}</Link></>]);
  add(t("visit.tips"), own(tr.tips_en, tr.tips_te));

  return (
    <div className="place-page">
      <div className={`place-top${main ? "" : " is-drawn"}`}>
        <nav aria-label="Breadcrumb"><Link to="/visit">← {t("nav.visit")}</Link></nav>
        {main ? <Picture photo={main} priority sizes="100vw" /> : <div className="place-art">{drawing({ name_en: p.name_en, kind: p.category.slug })}</div>}
        <div className="wrap">
          <h1 lang={lang === "te" && p.name_te ? "te" : undefined}>{short(name)}</h1>
          {other && other !== name && <p className="place-other" lang={lang === "te" ? "en" : undefined}>{short(other)}</p>}
          {tr.deity_en && <p>{pick(tr.deity_en, tr.deity_te)}</p>}
          {main && <p className="place-credit">{main.caption && <>{main.caption} · </>}{t("place.photo")}: {main.credit}{main.source_url && <> · <a href={main.source_url} target="_blank" rel="noopener noreferrer">{t("place.photoSource")}</a></>}</p>}
        </div>
      </div>

      <div className="wrap page-body">
        <TempleTop place={p} route={dir}>
          <div className="place-two">
            <Link className="add-trip" to={`/trips/my?add=${p.slug}`} onClick={() => trackTap("place-add-trip")}><span aria-hidden="true">🧳</span> {say(["Add to my trip", "నా యాత్రకు చేర్చండి", "ನನ್ನ ಪ್ರವಾಸಕ್ಕೆ ಸೇರಿಸಿ"])}</Link>
            <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">💬</span> {say(["Share", "పంచుకోండి", "ಹಂಚಿಕೊಳ್ಳಿ"])}</a>
          </div>
        </TempleTop>

        {(towns.length > 1 || roads.length > 0) && (
          <section className="page-part" aria-labelledby="pt-h">
            <h2 id="pt-h">{say(["How far from your town", "మీ ఊరి నుండి ఎంత దూరం", "ನಿಮ್ಮ ಊರಿನಿಂದ ಎಷ್ಟು ದೂರ"])}</h2>
            <p className="muted">{say(["By road. Tap your town for the way there.", "రోడ్డు మార్గంలో. దారి కోసం మీ ఊరిని నొక్కండి.", "ರಸ್ತೆಯಲ್ಲಿ. ದಾರಿಗಾಗಿ ನಿಮ್ಮ ಊರನ್ನು ಒತ್ತಿ."])}</p>
            <ul className="place-towns">{towns.map((x) => {
              const inside = <>{x.slug === town.slug && <i>{say(["Your town", "మీ ఊరు", "ನಿಮ್ಮ ಊರು"])}</i>}<b>{pick(x.name_en, x.name_te)}</b><strong>{x.km} <small>{unit}</small></strong></>;
              return <li key={x.slug} className={x.slug === town.slug ? "is-mine" : undefined}>{x.page ? <Link to={`/distance/${x.page}`}>{inside}</Link>
                : x.route ? <a href={x.route} target="_blank" rel="noopener noreferrer">{inside}</a> : <div>{inside}</div>}</li>;
            })}</ul>
            {roads.length > 0 && <ul className="place-roads">{roads.map((r) => <li key={r.page}><Link to={`/distance/${r.page}`}><span>{pick(r.a, r.a_local)} – {pick(r.b, r.b_local)}</span><b>{r.km} {unit}</b></Link></li>)}</ul>}
          </section>
        )}

        {!!around?.near.length && (
          <section className="page-part page-dark visit-far" aria-labelledby="pn-h">
            <h2 id="pn-h">{say(["Where to go next", "తర్వాత ఎక్కడికి వెళ్లవచ్చు", "ಮುಂದೆ ಎಲ್ಲಿಗೆ ಹೋಗಬಹುದು"])}</h2>
            <p>{say(["The closest places from here", "ఇక్కడికి దగ్గరి ప్రదేశాలు", "ಇಲ್ಲಿಗೆ ಹತ್ತಿರದ ಸ್ಥಳಗಳು"])}</p>
            <ul>{around.near.map((x) => { const km = Math.max(1, Math.round(x.km)); return (
              <li key={x.slug}><Link to={`/visit/${x.slug}`}>
                <span className="visit-pic">{x.photo ? <Picture photo={x.photo} sizes="70px" alt="" /> : drawing(x)}</span>
                <span><b>{bare(pick(x.name_en, x.name_te))}</b><small>{x.road_km ? byRoad(x.road_km) : say([`${km} km, straight line`, `నేరుగా ${km} కి.మీ.`, `ನೇರವಾಗಿ ${km} ಕಿ.ಮೀ.`])}</small></span>
                <span aria-hidden="true">→</span></Link></li>); })}</ul>
          </section>
        )}

        {!!around?.trips.length && (
          <section className="page-part" aria-labelledby="ptr-h">
            <h2 id="ptr-h">{say(["Trips that stop here", "ఈ స్థలం ఉన్న యాత్రలు", "ಇಲ್ಲಿ ನಿಲ್ಲುವ ಪ್ರವಾಸಗಳು"])}</h2>
            <ul className="visit-trips">{around.trips.map((x) => <li key={x.slug}><Link to={`/visit/trips/${x.slug}`}>
              <span className="visit-tag">{x.days === 1 ? t("visit.days", { n: 1 }) : t("visit.daysN", { n: x.days })}</span>
              <b>{pick(x.title_en, x.title_te)}</b>
              {!!x.km && <strong>{say([`${x.km} km by road in all`, `రోడ్డు మార్గంలో మొత్తం ${x.km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ಒಟ್ಟು ${x.km} ಕಿ.ಮೀ.`])}</strong>}</Link></li>)}</ul>
          </section>
        )}

        <section className="page-part" aria-labelledby="pg-h">
          <div className="place-know"><h2 id="pg-h">{say(["Good to know", "తెలుసుకోవలసినవి", "ತಿಳಿದಿರಬೇಕಾದದ್ದು"])}</h2><ReadAloud target={readRef} intro={[name]} /></div>
          <div ref={readRef} className="place-about">
            {summary && <p className="place-summary">{summary}</p>}
            {p.description && <p>{p.description}</p>}
            {folds.length > 0 && <div className="place-folds">{folds.map(([title, body], i) => <details key={title} open={i < 2}><summary>{title}</summary>{body}</details>)}</div>}
          </div>
          <div className="place-links">
            {tr.district && <span>{t("visit.state", { d: tr.district, s: tr.state ?? "" })}</span>}
            {tr.official_url && <a href={tr.official_url} target="_blank" rel="noopener noreferrer">{p.category.slug === "temples" ? t("visit.official") : say(["Official website", "అధికారిక వెబ్‌సైట్", "ಅಧಿಕೃತ ಜಾಲತಾಣ"])}</a>}
            <Link to="/buses">{t("visit.buses")}</Link>
          </div>
        </section>

        <AdSlot placement="visit" />
        <section className="section small" aria-labelledby="src-h">
          <h2 id="src-h" style={{ fontSize: "1rem" }}>{t("visit.sources")}</h2>
          <ul>{(tr.sources ?? []).map((s) => <li key={s.title}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</li>)}</ul>
          <p className="muted">{t("visit.notChecked")} <Link to={`/contact?type=correction&place=${p.slug}`}>{t("footer.report")}</Link></p>
        </section>
      </div>
    </div>
  );
}
