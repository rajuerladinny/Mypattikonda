import { ApiError } from "../api";
import { useLang } from "../i18n";

/** The server says there is no such page. Anything else (busy, no line) is a page that couldn't load just now. */
export const isMissing = (e: unknown): boolean => e instanceof ApiError && e.status === 404;

/** Ask twice more when a page's answer didn't come, but not when the page doesn't exist. */
export const unlessMissing = (failures: number, e: Error): boolean => !isMissing(e) && failures < 2;

/** A page whose answer didn't come: never "not found", which search engines would take for a page that is gone. */
export function LoadFailed({ again }: { again: () => void }) {
  const { t } = useLang();
  return <div className="wrap" style={{ paddingTop: 32 }}>
    <p className="error-box" role="alert" data-testid="load-failed">{t("err.load")}</p>
    <button type="button" className="btn" onClick={again}>{t("err.again")}</button>
  </div>;
}
