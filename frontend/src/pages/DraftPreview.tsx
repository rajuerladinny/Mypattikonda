import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { PlaceView } from "../components/PlaceView";
import { NotFound } from "./NotFound";
import { rupees, useTitle } from "../util";

export function DraftPreview() {
  const { token } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["draft", token], queryFn: () => api.draft(token!), retry: false });
  const approve = useMutation({ mutationFn: () => api.approveDraft(token!), onSuccess: (d) => qc.setQueryData(["draft", token], d) });
  useTitle("Your draft page");
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound what="draft" />;
  if (!q.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const d = q.data;
  const published = d.status === "published";
  const steps = [
    { done: true, label: "Details received" },
    { done: d.contact_verified, label: "Business contact verified by an editor" },
    { done: d.images_verified || d.place.photos.length === 0, label: "Photo permissions checked" },
    { done: d.owner_approved, label: "You approved this draft" },
    { done: published, label: `Payment confirmed and page published (${rupees(d.price_paise)} for ${d.term_months} months)` },
  ];
  return (
    <>
      <div className="wrap" style={{ marginTop: 24 }}>
        <div className="panel panel-mist">
          <h1 style={{ fontSize: "1.5rem" }}>{published ? "Your page is live" : "Your private draft"}</h1>
          <p>Keep this link to check progress. {published && <>Your public link: <Link to={`/shops/${d.place.slug}`}>/shops/{d.place.slug}</Link></>}</p>
          <ol style={{ paddingLeft: 20 }}>
            {steps.map((s) => <li key={s.label}>{s.done ? "✓ " : "○ "}{s.label}</li>)}
          </ol>
          {!d.owner_approved && (
            <button className="btn" onClick={() => approve.mutate()} disabled={approve.isPending}>
              The details below are correct — approve draft
            </button>
          )}
          {!published && d.owner_approved && <p style={{ margin: 0 }}>Thanks. An editor will contact you about payment.</p>}
          <p className="small muted" style={{ marginTop: 16, marginBottom: 0 }}>Need a change? Reply to the editor or <Link to={`/contact?type=correction`}>send a correction</Link>.</p>
        </div>
      </div>
      <PlaceView place={d.place} preview />
    </>
  );
}
