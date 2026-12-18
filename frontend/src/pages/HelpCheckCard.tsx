import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { contestDevice } from "../components/contest";
import { useLang } from "../i18n";

/* Kept apart from the Help check page so the home page doesn't load that page's place lists. */

export interface CheckPlace {
  id: number; name_en: string; name_te: string | null; address: string | null; locality: string | null;
  category: { slug: string; name_en: string; name_te: string | null };
  latitude: number | null; longitude: number | null; map_url: string | null; landmark: string | null; added_by_resident: boolean; yes: number; no: number;
}
export interface HelpCheckData { places: CheckPlace[]; waiting: number; confirmed_this_week: number; needed: number; credit: string }

export const helpCheck = () => request<HelpCheckData>("/help-check", { params: { device: contestDevice() } });

export function useSay() {
  const { lang, pick } = useLang();
  return (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
}

/** Home card: shown only while there are places waiting for residents to check. */
export function HelpCheckCard() {
  const say = useSay();
  const q = useQuery({ queryKey: ["help-check"], queryFn: helpCheck, staleTime: 5 * 60_000, retry: false });
  if (!q.data || q.data.waiting === 0 || q.data.places.length === 0) return null;
  return (
    <Link to="/help-check" className="panel help-check-card">
      <span aria-hidden="true" style={{ fontSize: "1.75rem" }}>🧐</span>
      <span>
        <strong>{say("Help check your town", "మీ ఊరిని సరిచూడడంలో సాయం చేయండి", "ನಿಮ್ಮ ಊರನ್ನು ಪರಿಶೀಲಿಸಲು ಸಹಾಯ ಮಾಡಿ")}</strong>
        <span className="small muted" style={{ display: "block" }}>
          {say(`${q.data.waiting} places from the map are waiting. Is "${q.data.places[0].name_en}" really there?`,
            `మ్యాప్ నుండి ${q.data.waiting} స్థలాలు ఎదురుచూస్తున్నాయి. "${q.data.places[0].name_te ?? q.data.places[0].name_en}" నిజంగా ఉందా?`,
            `ನಕ್ಷೆಯಿಂದ ${q.data.waiting} ಸ್ಥಳಗಳು ಕಾಯುತ್ತಿವೆ. "${q.data.places[0].name_te ?? q.data.places[0].name_en}" ನಿಜವಾಗಿಯೂ ಇದೆಯೇ?`)}
        </span>
      </span>
      <span aria-hidden="true" className="ml-auto">›</span>
    </Link>
  );
}

