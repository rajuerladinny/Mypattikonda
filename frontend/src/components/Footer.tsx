import { Link } from "react-router-dom";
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
            <li><Link to="/contact?type=correction">{t("footer.report")}</Link></li>
            <li><Link to="/contact?type=other">{t("ad.advertise")}</Link></li>
            <li><Link to="/privacy">{t("consent.more")}</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
