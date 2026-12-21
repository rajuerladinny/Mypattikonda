import { useLang } from "../i18n";

export function LoadingPanel({ height = 80 }: { height?: number }) {
  const { t } = useLang();
  return <div role="status" className="loading-panel" style={{ minHeight: height }}>
    <span className="sr-only">{t("loading")}</span>
    <div className="skeleton" aria-hidden="true" />
    <div className="skeleton" aria-hidden="true" />
    <div className="skeleton" aria-hidden="true" />
  </div>;
}
