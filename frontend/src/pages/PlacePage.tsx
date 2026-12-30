import { trackTap as countAction } from "../components/shareCount";
import { NOT_IN_APP } from "../inApp";
import { NotInApp } from "../components/NotInApp";
import { useEffect } from "react";
import { useResident, rememberView, togglePlace } from "../resident";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { PlaceView } from "../components/PlaceView";
import { PoliceStation } from "./police/PoliceStation";
import { LoadFailed, unlessMissing } from "../components/LoadFailed";
import { NotFound } from "./NotFound";
import { useLang } from "../i18n";
import { trackTap } from "../components/Promo";
import { useTitle } from "../util";

export function PlacePage({ slug: fixedSlug }: { slug?: string }) {
  const params = useParams();
  const slug = fixedSlug ?? params.slug!;
  const { pick, lang } = useLang();
  const q = useQuery({ queryKey: ["place", slug], queryFn: () => api.place(slug), retry: unlessMissing });
  const saved = useResident().saved.some(x => x.slug === slug);
  useEffect(() => {
    if (q.data && !q.isError && q.data.slug === slug) rememberView(q.data);
  }, [q.data, q.isError, slug]);
  // A visit from the shop's printed QR code or a message its owner shared: one count for their report, then a clean address.
  const id = q.data?.slug === slug ? q.data.id : undefined;
  useEffect(() => {
    const url = new URL(window.location.href);
    const from = url.searchParams.get("from");
    if (!id || (from !== "card" && from !== "message")) return;
    trackTap(from, id);
    url.searchParams.delete("from");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }, [id]);
  useTitle(q.data ? pick(q.data.name_en, q.data.name_te) : "");
  if (q.error instanceof ApiError && q.error.status === 404) return q.error.message === NOT_IN_APP ? <NotInApp /> : <NotFound />;
  if (q.error && !q.data) return <LoadFailed again={() => void q.refetch()} />;
  if (!q.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  const place = q.data;
  const station = place.category.slug === "police" && !place.is_fictional;
  return <>
    <div className="wrap mt-4 flex justify-end">
      <button type="button" className="btn btn-small btn-quiet" aria-pressed={saved} onClick={() => {
        togglePlace(place);
        if (!saved) countAction("listing-save");
      }}>
        <span aria-hidden="true">{saved ? "★" : "☆"}</span>
        {saved ? (lang === "kn" ? "ನನ್ನ ಊರಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ" : pick("Saved in My Ooru", "నా ఊరిలో సేవ్ అయింది"))
          : (lang === "kn" ? "ನನ್ನ ಊರಿಗೆ ಉಳಿಸಿ" : pick("Save to My Ooru", "నా ఊరిలో సేవ్ చేయండి"))}
      </button>
    </div>
    {station ? <PoliceStation place={place} /> : <PlaceView place={place} />}
  </>;
}
