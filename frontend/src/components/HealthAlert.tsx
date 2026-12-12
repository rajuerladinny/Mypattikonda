import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";

/** Same window as the backend ticker line: the alert shows while Nipah news is this recent, then hides by itself. */
const FRESH_MS = 10 * 24 * 3600_000;

/** A Nipah health alert linking to the precautions page. Shown only while the Nipah news feeds have fresh news. */
export function HealthAlert({ className = "" }: { className?: string }) {
  const { pick } = useLang();
  const q = useQuery({ queryKey: ["news", "health", "alert"], queryFn: () => api.news("health", undefined, 1), staleTime: 10 * 60_000 });
  const latest = q.data?.items[0];
  if (!latest || Date.now() - new Date(latest.published_at).getTime() > FRESH_MS) return null;
  return (
    <div className={className}>
      <Link to="/nipah" className="health-alert">
        <span aria-hidden="true" className="health-alert-icon">🩺</span>
        <span className="min-w-0">
          <strong>{pick("Nipah virus alert", "నిపా వైరస్ హెచ్చరిక")}</strong>
          <span>{pick("Stay safe: the precautions to take, the symptoms to watch for and when to go to hospital.",
            "సురక్షితంగా ఉండండి: తీసుకోవాల్సిన జాగ్రత్తలు, గమనించాల్సిన లక్షణాలు, ఎప్పుడు ఆసుపత్రికి వెళ్లాలి.")}</span>
        </span>
        <span aria-hidden="true" className="health-alert-go">→</span>
      </Link>
    </div>
  );
}
