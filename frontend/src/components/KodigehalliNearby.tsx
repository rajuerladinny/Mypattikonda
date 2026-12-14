import { NearbyRetail } from "./NearbyRetail";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

/* Bengaluru only: a "near Kodigehalli" block from the local reference lists, for pages whose own listings are still
   empty there (Emergency, Banks, Temples, Buses). Each place shows its distance band and a map link; hours and
   other details are not claimed. */
export function KodigehalliNearby({ category, en, kn, note }: { category: string; en: string; kn: string; note?: [string, string] }) {
  const { lang } = useLang();
  const { town } = useOoru();
  if (town.slug !== "bengaluru") return null;
  const k = lang === "kn";
  return (
    <section className="section" aria-label={k ? kn : en} data-testid={`kodigehalli-${category}`}>
      <h2>{k ? kn : en}</h2>
      {note && <p className="muted small">{k ? note[1] : note[0]}</p>}
      <NearbyRetail category={category} radius={5} verified={[]} />
    </section>
  );
}
