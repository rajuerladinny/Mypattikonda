import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { Logo } from "./Logo";

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div>
          <p className="footer-brand"><Logo size={28} /> <strong>Pattikonda</strong> <span lang="te" className="te">పత్తికొండ</span></p>
          <p className="small muted" style={{ margin: 0 }}>{t("footer.tagline")}</p>
          <WhatsAppLinks />
        </div>
        <nav aria-label="Footer">
          <ul>
            <li><Link to="/temples">{t("tmp.title")}</Link></li>
            <li><Link to="/visit">{t("visit.homeTitle")}</Link></li>
            <li><Link to="/stories">{t("stories.title")}</Link></li>
            <li><Link to="/emergency">{t("nav.emergency")}</Link></li>
            <li><Link to="/doctors">{t("doc.short")}</Link></li>
            <li><Link to="/weather">{t("wx.short")}</Link></li>
            <li><Link to="/services">{t("cat.services")}</Link></li>
            <li><Link to="/notices">{t("cat.notices")}</Link></li>
            <li><Link to="/today">{t("nav.today")}</Link></li>
            <li><Link to="/wishes">{t("nav.wishes")}</Link></li>
            <li><Link to="/local-news">{t("nav.localNews")}</Link></li>
            <li><Link to="/sports">{t("nav.sports")}</Link></li>
            <li><Link to="/board">{t("nav.board")}</Link></li>
            <li><Link to="/blood">{t("nav.blood")}</Link></li>
            <li><Link to="/schemes">{t("nav.schemes")}</Link></li>
            <li><Link to="/exams">{t("nav.exams")}</Link></li>
            <li><Link to="/towns">{t("nav.towns")}</Link></li>
            <li><Link to="/alerts">{t("alerts.short")}</Link></li>
            <li><Link to="/events">{t("cat.events")}</Link></li>
            <li><Link to="/jobs">{t("cat.jobs")}</Link></li>
            <li><Link to="/map">{t("cat.map")}</Link></li>
            <li><Link to="/news">{t("nav.news")}</Link></li>
            <li><Link to="/learn">{t("nav.learn")}</Link></li>
            <li><Link to="/market-prices">{t("footer.prices")}</Link></li>
            <li><Link to="/education">{t("footer.education")}</Link></li>
            <li><Link to="/cinemas">{t("footer.movies")}</Link></li>
            <li><Link to="/buses">{t("footer.buses")}</Link></li>
            <li><Link to="/share-photos">{t("footer.oldPhotos")}</Link></li>
            <li><Link to="/list-your-shop">{t("footer.listShop")}</Link></li>
            <li><Link to="/posters">{t("footer.posters")}</Link></li>
            <li><Link to="/contact?type=correction">{t("footer.report")}</Link></li>
            <li><Link to="/contact?type=other">{t("ad.advertise")}</Link></li>
            <li><Link to="/privacy">{t("consent.more")}</Link></li>
            <li><Link to="/terms">{t("footer.terms")}</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

/** WhatsApp channel and bot links, when editors have set them up. */
function WhatsAppLinks() {
  const { t } = useLang();
  const q = useQuery({ queryKey: ["wa-links"], staleTime: 3600_000,
    queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean }>("/whatsapp/links") });
  const d = q.data;
  if (!d || (!d.channel_url && !(d.bot_on && d.bot_number))) return null;
  return (
    <div className="btn-row" style={{ marginTop: 12 }}>
      {d.channel_url && <a className="btn btn-whatsapp btn-small" href={d.channel_url} target="_blank" rel="noopener noreferrer">{t("nav.waChannel")}</a>}
      {d.bot_on && d.bot_number && <a className="btn btn-quiet btn-small" href={`https://wa.me/${d.bot_number}?text=price`} target="_blank" rel="noopener noreferrer">💬 {t("nav.waBot")}</a>}
    </div>
  );
}
