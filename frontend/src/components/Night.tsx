import type { ReactNode } from "react";
import { useOoru } from "../ooru";
import { LIGHTS } from "./lightsTowns";
import "./night.css";

/** The dark page of a city of lights, around a page that is drawn the usual way in every other town. */
export function Night({ children }: { children: ReactNode }) {
  const { town } = useOoru();
  return LIGHTS.has(town.slug) ? <div className="night">{children}</div> : <>{children}</>;
}
