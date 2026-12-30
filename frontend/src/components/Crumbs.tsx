import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";

/** Home / this page. */
export function Crumbs({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t("nav.home")}</Link> / {children}</nav>;
}
