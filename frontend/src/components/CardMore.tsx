import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { NotHere } from "./NotHere";

/* The "⋯" corner button on a list card: Edit info and Not here / closed? live in a small menu, so the card keeps
   one clean row (distance + Map). Choosing "Not here" opens the two choices along the bottom of the card. */

export function CardMore({ id, name, kn, fixTo, canReport, extra }: { id: string; name: string; kn: boolean; fixTo: string; canReport: boolean; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  return <>
    <div className="shop-more" ref={box}>
      <button type="button" className="shop-more-btn" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={(kn ? "ಇನ್ನಷ್ಟು ಆಯ್ಕೆಗಳು: " : "More options for ") + name}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.9"/><circle cx="10" cy="10" r="1.9"/><circle cx="16" cy="10" r="1.9"/></svg>
      </button>
      {open && <div className="shop-more-menu">
        {extra}
        <Link className="shop-fix" to={fixTo} aria-label={(kn ? "ತಿದ್ದುಪಡಿ " : "Correct ") + name}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg>
          {kn ? "ತಿದ್ದುಪಡಿ" : "Edit info"}</Link>
        {canReport && <button type="button" onClick={() => { setOpen(false); setReporting(true); }}
          aria-label={(kn ? "ಇಲ್ಲಿಲ್ಲ ಅಥವಾ ಮುಚ್ಚಿದೆ: " : "Not here or closed: ") + name}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 18V3m0 1h9l-2 3.5 2 3.5H5"/></svg>
          {kn ? "ಇಲ್ಲಿಲ್ಲ / ಮುಚ್ಚಿದೆಯೇ?" : "Not here / closed?"}</button>}
      </div>}
    </div>
    {canReport && <NotHere id={id} name={name} kn={kn} open={reporting} onClose={() => setReporting(false)}/>}
  </>;
}
