import { useEffect } from "react";

/* Apart from resultPins.tsx, which brings the whole map library: lists report their rows without it. */

export type ResultRow = { id: string; name: string; type: string; area?: string | null; lat?: number; lon?: number; pos?: string | null; band?: number };

/** Rendered by a list with the rows it shows after every filter. Clears them when the list goes away. */
export function ReportRows({ rows, onRows }: { rows: readonly ResultRow[]; onRows: (rows: readonly ResultRow[]) => void }) {
  const key = rows.map((r) => `${r.id}@${r.lat},${r.lon}`).join("|");
  useEffect(() => { onRows(rows); }, [key, onRows]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onRows([]), [onRows]);
  return null;
}
