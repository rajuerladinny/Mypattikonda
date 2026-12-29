import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { useLang } from "../../i18n";

type Named = { name: string; name_local: string };
type List = { lines: (Named & { id: string; colour: string; stops: string[] })[]; stations: (Named & { slug: string })[] };

/** Every station by line, each with its own page. For the metro page (Bengaluru). */
export default function StationList() {
  const { lang } = useLang();
  const kn = lang === "kn";
  const q = useQuery({ queryKey: ["metro-stations"], queryFn: () => request<List>("/metro/stations"), staleTime: Infinity });
  if (!q.data?.lines.length) return null;
  const by = new Map(q.data.stations.map((s) => [s.name, s]));
  return <section style={{ marginTop: 20 }} data-testid="metro-stations">
    <h2 style={{ fontSize: "1.25rem" }}>{kn ? "ನಿಮ್ಮ ನಿಲ್ದಾಣದ ಬಳಿ ಏನಿದೆ" : "What is near your station"}</h2>
    {q.data.lines.map((l, i) => <details key={l.id} open={i === 0} className="panel" style={{ borderLeft: `6px solid ${l.colour}`, marginBottom: 8 }}>
      <summary className="min-h-11 cursor-pointer content-center"><strong>{kn ? l.name_local : l.name}</strong> <span className="muted small">· {l.stops.length} {kn ? "ನಿಲ್ದಾಣಗಳು" : "stations"}</span></summary>
      <div className="mt-2 flex flex-wrap gap-2">{l.stops.map((n) => by.get(n)).map((s) => s && <Link key={s.slug} to={`/metro/${s.slug}`}
        className="rounded-full border border-clay bg-white px-3.5 py-2 text-ink no-underline hover:border-leaf-700">{kn ? s.name_local : s.name}</Link>)}</div>
    </details>)}
  </section>;
}
