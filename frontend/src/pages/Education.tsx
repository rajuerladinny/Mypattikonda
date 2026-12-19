import { useOoru } from "../ooru";
import { NearbyRetail } from "../components/NearbyRetail";
import { isEducation } from "../components/localEducation";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlaceCard } from "../components/PlaceCard";
import { useLang } from "../i18n";
import { useTitle } from "../util";

export function Education() {
  const { t, pick, lang } = useLang();
  const bengaluru=useOoru().town.slug==="bengaluru";
  useTitle(t("edu.title"));
  const cats = useQuery({ queryKey: ["categories", "education"], queryFn: () => api.categories("education") });
  const places = useQuery({ queryKey: ["places", { group: "education" }], queryFn: () => api.places({ group: "education", limit: 100 }) });
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {t("cat.education")}</nav>
      <h1>{t("edu.title")}</h1>
      {bengaluru&&<Link className="btn" to="/neighbourhood?tab=home&show=compare">{lang==="kn"?"ಶಾಲೆ ಮತ್ತು ಕಾಲೇಜು ಹೋಲಿಸಿ":"Compare schools and colleges"} →</Link>}
      {cats.data?.map((c) => {
        const items = places.data?.items.filter((p) => p.category.slug === c.slug) ?? [];
        const local=bengaluru && isEducation(c.slug);
        return (
          <section key={c.slug} className="section" aria-labelledby={`c-${c.slug}`}>
            <h2 id={`c-${c.slug}`} lang={lang === "te" && c.name_te ? "te" : undefined}>{pick(c.name_en, c.name_te)}</h2>
            {items.length > 0 && (
              <ul className="cards-grid grid-3">{items.map((p) => <li key={p.slug}><PlaceCard place={p} /></li>)}</ul>
            )}
            {local && <NearbyRetail category={c.slug} radius={5} verified={items}/>}
            {!items.length && !local && <p className="muted">{t("edu.empty")} <Link to="/contact?type=new_listing">{t("shops.suggest")}</Link></p>}
          </section>
        );
      })}
    </div>
  );
}
