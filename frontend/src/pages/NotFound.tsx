import { Link } from "react-router-dom";
import { SearchBox } from "../components/SearchBox";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function NotFound() {
  const { t } = useLang();
  useTitle(t("nf.title"));
  return (
    <div className="wrap" style={{ paddingTop: 48 }}>
      <h1>{t("nf.title")}</h1>
      <p>{t("nf.text")} <Link to="/contact?type=new_listing">{t("search.suggest")}</Link></p>
      <SearchBox />
    </div>
  );
}
