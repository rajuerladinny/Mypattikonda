import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";

/* Our own offer (websites and apps for local businesses): its contact, and the home page card. */

export interface StudioInfo { name: string; email: string | null; whatsapp: string | null; wa: string | null; ready: boolean }
export const useStudio = () => useQuery({ queryKey: ["studio"], queryFn: () => request<StudioInfo>("/studio"), staleTime: 10 * 60_000 });

/** The small "From Mana Ooru" card on the home page, shown once a contact is filled in. */
export function StudioTeaser() {
  const { lang, pick } = useLang();
  const q = useStudio();
  if (!q.data?.ready) return null;
  return (
    <Link to="/get-a-website" className="studio-teaser">
      <span className="studio-teaser-label">{lang === "kn" ? "ನಮ್ಮ ಊರು ಕಡೆಯಿಂದ" : pick("From Mana Ooru", "మన ఊరు నుంచి")}</span>
      <strong>💻 {lang === "kn" ? "ನಿಮ್ಮ ಅಂಗಡಿಗೆ ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಆಪ್ ಬೇಕೆ?" : pick("Want a website or app for your shop?", "మీ షాపుకు వెబ్‌సైట్ లేదా యాప్ కావాలా?")}</strong>
      <span className="small">{lang === "kn" ? "ಈ ಸೈಟ್ ಮಾಡಿದವರೇ ಮಾಡಿಕೊಡುತ್ತಾರೆ →" : pick("Made by the people who built this site →", "ఈ సైట్ తయారు చేసిన వాళ్లమే చేసిస్తాం →")}</span>
    </Link>);
}
