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
            <li><Link to="/news">{t("nav.news")}</Link></li>
            <li><Link to="/learn">{t("nav.learn")}</Link></li>
            <li><Link to="/market-prices">{t("footer.prices")}</Link></li>
            <li><Link to="/education">{t("footer.education")}</Link></li>
            <li><Link to="/cinemas">{t("footer.movies")}</Link></li>
            <li><Link to="/buses">{t("footer.buses")}</Link></li>
            <li><Link to="/share-photos">{t("footer.oldPhotos")}</Link></li>
            <li><Link to="/list-your-shop">{t("footer.listShop")}</Link></li>
            <li><Link to="/contact?type=correction">{t("footer.report")}</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
