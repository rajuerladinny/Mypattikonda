import type { OpenStatus } from "../api";
import { dayName, formatTime, useLang } from "../i18n";

/** "Open now · closes 8:30 pm" / "Closed · opens tomorrow 9:30 am". The dot is decorative;
 *  the words carry the state, so it never relies on colour alone. */
export function OpenBadge({ status, compact = false }: { status: OpenStatus | null | undefined; compact?: boolean }) {
  const { t, lang } = useLang();
  if (!status) return null;
  let detail = "";
  if (status.is_open && status.closes) {
    detail = t("open.closes", { t: formatTime(status.closes, lang) });
  } else if (status.next_open) {
    const time = formatTime(status.next_open.time, lang);
    const n = status.next_open;
    detail = n.in_days === 0 ? t("open.opensToday", { t: time })
      : n.in_days === 1 ? t("open.opensTomorrow", { t: time })
        : t("open.opensDay", { d: dayName(n.weekday, lang), t: time });
  }
  return (
    <span className={`open-badge ${status.is_open ? "is-open" : "is-closed"}${compact ? " compact" : ""}`}>
      <span className="dot" aria-hidden="true" />
      <strong>{status.is_open ? t("open.now") : t("open.closed")}</strong>
      {detail && <span> · {detail}</span>}
    </span>
  );
}
