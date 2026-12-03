/* "Save for: all towns / only Adoni" on settings each town may override (prices, the UPI account).
   A town without its own uses the shared one; "Use the shared … again" removes the town's own. */

import { useOoru } from "../../ooru";
import { ta as t } from "./adminLang";

export function TownScope({ id, scope, setScope, townOwn, onReset }: {
  id: string; scope: "all" | "town"; setScope: (s: "all" | "town") => void; townOwn: boolean; onReset: () => void;
}) {
  const { town } = useOoru();
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend>{t("Save for")}</legend>
      <label className="check"><input type="radio" name={id} checked={scope === "all"} onChange={() => setScope("all")} /> {t("All towns (shared)")}</label>
      <label className="check"><input type="radio" name={id} checked={scope === "town"} onChange={() => setScope("town")} /> {t("Only")} {town.name_en}</label>
      <p className="small muted" style={{ margin: "4px 0 0" }}>
        {townOwn ? <>{town.name_en} {t("has its own; the shared one is not used here.")}{" "}
          <button type="button" className="linklike" onClick={onReset}>{t("Use the shared one again")}</button></>
          : <>{town.name_en} {t("uses the shared one.")}</>}
      </p>
    </fieldset>
  );
}
