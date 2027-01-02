import type { ReactNode } from "react";
import { useLang } from "../i18n";

/** The made-up sample shop is in Pattikonda's list only, so every town opens it there: a plain link, as the router would put
 *  the town's own address in front. There is no Kannada sample; a Kannada reader gets the English one. */
export function SampleShopLink({ className, children }: { className?: string; children: ReactNode }) {
  const { lang } = useLang();
  return <a className={className} href={`/shops/demo/?lang=${lang === "te" ? "te" : "en"}`}>{children}</a>;
}
