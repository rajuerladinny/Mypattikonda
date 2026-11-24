import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { ApiError, api } from "../api";
import { PlaceView } from "../components/PlaceView";
import { NotFound } from "./NotFound";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function PlacePage({ slug: fixedSlug }: { slug?: string }) {
  const params = useParams();
  const slug = fixedSlug ?? params.slug!;
  const { t, pick } = useLang();
  const q = useQuery({ queryKey: ["place", slug], queryFn: () => api.place(slug), retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2 });
  useTitle(q.data ? pick(q.data.name_en, q.data.name_te) : "");
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (q.error) return <div className="wrap"><p className="error-box">{t("err.load")}</p></div>;
  if (!q.data) return <div className="wrap" aria-busy="true"><div className="skeleton" style={{ height: 320, marginTop: 48 }} /></div>;
  return <PlaceView place={q.data} />;
}
