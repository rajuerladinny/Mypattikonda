import type { Notice } from "../api";
import { useLang, type Key } from "../i18n";
import { formatShow } from "../util";
import { ShareButton } from "./Share";
import { TownChip } from "./TownSelect";

const ICON: Record<Notice["kind"], string> = { power: "⚡", water: "💧", road: "🚧", health: "🩺", general: "📢", exam: "📝" };

export function NoticeItem({ n, compact = false }: { n: Notice; compact?: boolean }) {
  const { t, pick, locale } = useLang();
  const body = pick(n.body_en ?? "", n.body_te);
  return (
    <li className={`notice-item kind-${n.kind}`}>
      <span className="notice-icon" aria-hidden="true">{ICON[n.kind]}</span>
      <div>
        <p className="notice-kind">{t(`ntc.k.${n.kind}` as Key)} {n.town && <TownChip town={n.town} />}
          {n.society && <span className="tag" style={{ marginLeft: 6 }}>🏢 {n.society}</span>}</p>
        <strong>{pick(n.title_en, n.title_te)}</strong>
        <p className="small" style={{ margin: "2px 0 0" }}>
          {n.ends_at && new Date(n.starts_at) <= new Date()
            ? t("ntc.until", { t: formatShow(n.ends_at, locale) })
            : t("ntc.from", { t: formatShow(n.starts_at, locale) }) + (n.ends_at ? ` – ${formatShow(n.ends_at, locale)}` : "")}
          {n.area && <> · {n.area}</>}
        </p>
        {!compact && body && <p style={{ margin: "6px 0 0" }}>{body}</p>}
        {!compact && n.source && <p className="small muted" style={{ margin: "4px 0 0" }}>{t("ntc.source")}: {n.source}</p>}
        {!compact && <div className="post-actions"><ShareButton text={`${ICON[n.kind]} ${pick(n.title_en, n.title_te)}${n.area ? ` · ${n.area}` : ""}`} path={n.kind === "exam" ? "/exams" : "/notices"} /></div>}
      </div>
    </li>
  );
}
