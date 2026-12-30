import "./town-page.css";
import type { ReactNode } from "react";

/** The dark top of a town's page with its title, a line under it and a drawing; what comes first sits on its lower edge. */
export function TownPageTop({ title, line, art, children }: { title: string; line?: string; art: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="page-hero"><div className="wrap"><h1>{title}</h1>{line && <p>{line}</p>}{art}</div></div>
      <div className="wrap page-first">{children}</div>
    </>
  );
}
