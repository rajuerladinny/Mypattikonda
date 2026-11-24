import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { PlaceView } from "../components/PlaceView";
import { NotFound } from "./NotFound";
import { useLang } from "../i18n";
import { rupees, useTitle } from "../util";

export function DraftPreview() {
  const { token } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["draft", token], queryFn: () => api.draft(token!), retry: false });
  const approve = useMutation({ mutationFn: () => api.approveDraft(token!), onSuccess: (d) => qc.setQueryData(["draft", token], d) });
  const { t } = useLang();
  useTitle(t("dp.title"));
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (!q.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 240, marginTop: 48 }} /></div>;
  const d = q.data;
  const published = d.status === "published";
  const steps = [
    { done: true, label: t("dp.s1") },
    { done: d.contact_verified, label: t("dp.s2") },
    { done: d.images_verified || d.place.photos.length === 0, label: t("dp.s3") },
    { done: d.owner_approved, label: t("dp.s4") },
    { done: published, label: t("dp.s5", { p: rupees(d.price_paise), m: d.term_months }) },
  ];
  return (
    <>
      <div className="wrap" style={{ marginTop: 24 }}>
        <div className="panel panel-mist">
          <h1 style={{ fontSize: "1.5rem" }}>{published ? t("dp.live") : t("dp.title")}</h1>
          <p>{t("dp.keep")} {published && <>{t("dp.publicLink")} <Link to={`/shops/${d.place.slug}`}>/shops/{d.place.slug}</Link></>}</p>
          <ol style={{ paddingLeft: 20 }}>
            {steps.map((s) => <li key={s.label}>{s.done ? "✓ " : "○ "}{s.label}</li>)}
          </ol>
          {!d.owner_approved && (
            <button className="btn" onClick={() => approve.mutate()} disabled={approve.isPending}>
              {t("dp.approve")}
            </button>
          )}
          {!published && d.owner_approved && <p style={{ margin: 0 }}>{t("dp.waiting")}</p>}
          <p className="small muted" style={{ marginTop: 16, marginBottom: 0 }}><Link to={`/contact?type=correction`}>{t("dp.change")}</Link></p>
        </div>
      </div>
      <PlaceView place={d.place} preview />
    </>
  );
}
