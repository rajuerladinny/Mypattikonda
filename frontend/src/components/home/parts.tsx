import { useIsFetching, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useLang } from "../../i18n";
import { appCut, appWords } from "../../inApp";
import { DEFAULT_OORU, useOoru } from "../../ooru";
import type { HeroSlide } from "../HeroSlides";
import { useGlance } from "../TownGlance";
import { TownPicker } from "../TownPicker";

/* Pieces every home page is made of, whatever its design. */

export const AROUND = "around-you"; // where the "Near ..." button in the banner goes (NearYou)

/** The town's name in both languages, with the button to change town beside it. */
export function TownTitle({ picker = true }: { picker?: boolean }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const en = lang === "en";
  return (
    <div className="relative mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <h1 id="hero-h" className="text-[clamp(2.5rem,6vw+0.5rem,4.25rem)] font-extrabold leading-none text-white">
        {en ? town.name_en : town.name_te}{" "}
        <span className="whitespace-nowrap font-te text-[0.5em] font-semibold text-turmeric-200" lang={en ? town.second_lang ?? "te" : "en"}>{en ? town.name_te : town.name_en}</span>
      </h1>
      {picker && <TownPicker onHome />}
    </div>
  );
}

/** Holds back a block below the first screen until the reader is about to reach it, so the first visit stays light. */
export function OnApproach({ children, soon = "town-list-soon", ahead = "300px", className = "wrap skeleton mt-6 min-h-96" }: { children: ReactNode; soon?: string; ahead?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  const [inView, setInView] = useState(false);
  const loading = useIsFetching() > 0;
  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver((seen) => setInView(seen.at(-1)!.isIntersecting), { rootMargin: ahead });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near, ahead]);
  useEffect(() => {
    if (near || !inView) return;
    const show = () => setNear(true);
    if (scrollY > 0) { show(); return; }
    // The page is short while the parts above are still loading, so without a scroll it has to stay in view after they
    // have come, however slow the line is. An answer that never comes doesn't hold it back for good.
    const wait = setTimeout(show, loading ? 15_000 : 1000);
    addEventListener("scroll", show, { once: true, passive: true });
    return () => { clearTimeout(wait); removeEventListener("scroll", show); };
  }, [near, inView, loading]);
  return near ? children : <div ref={box} className={className} data-testid={soon} aria-hidden="true" />;
}

/** A section title with a small coloured label above it. */
export function SectionHead({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="mb-5">
      <p className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-tomato-600">
        <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-turmeric-400" />{eyebrow}
      </p>
      <h2 id={id} className="m-0">{title}</h2>
    </div>
  );
}

/** For pilgrims from Bengaluru and Karnataka passing through on the way to Mantralayam: the strip greets
 *  them in Kannada first, since most of them read it, and opens the travellers' page. */
export function MantralayamStrip() {
  const { pick } = useLang();
  return (
    <div className="wrap mt-4">
      <Link to="/mantralayam-route" className="group flex flex-wrap items-center gap-x-4 gap-y-1 rounded-3xl bg-gradient-to-r from-turmeric-100 via-turmeric-50 to-tomato-50 px-5 py-4 text-ink no-underline shadow-card ring-1 ring-turmeric-200 transition hover:-translate-y-0.5 hover:shadow-lift">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-2xl shadow-sm">🛕</span>
        <span className="flex min-w-0 flex-1 basis-60 flex-col">
          <strong className="font-display text-lg leading-tight">{pick("Going to Mantralayam?", "మంత్రాలయం వెళ్తున్నారా?")} <span lang="kn" className="font-semibold text-tomato-700">· ಮಂತ್ರಾಲಯಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೀರಾ?</span></strong>
          <span className="text-sm text-ink-2">{pick(appWords("Food, fuel, ATMs, hospitals and buses on your way through Pattikonda, in Kannada too.", "Food, fuel, ATMs and buses on your way through Pattikonda, in Kannada too."),
            appCut("పత్తికొండ మీదుగా వెళ్లేవారికి భోజనం, ఇంధనం, ఏటీఎంలు, ఆసుపత్రులు, బస్సులు — కన్నడలో కూడా.", " ఆసుపత్రులు,"))}</span>
        </span>
        <span aria-hidden="true" className="ml-auto text-2xl text-tomato-600 transition group-hover:translate-x-1">›</span>
      </Link>
    </div>
  );
}

export const MARKET_SLIDE: HeroSlide = {
  title_en: "Pattikonda tomato market", title_te: "పత్తికొండ టమాటా మార్కెట్", caption: null, place_path: "/market-prices",
  photo: { id: -1, kind: "illustration", src: "/assets/pattikonda-market.webp", variants: [], width: 1440, height: 480,
    alt: "", caption: null, credit: "Mana Ooru (illustration)", focal_x: 0.9, focal_y: 0.5 },
};

// Old Pattikonda photos shared by a resident (town gate and four-pillar mandapam, side by side);
// they come right after the market painting.
export const OLD_TOWN_SLIDE: HeroSlide = {
  fit: "whole", // the whole picture, so neither photo is cut
  title_en: "Old Pattikonda: the town gate and the four-pillar mandapam", title_te: "పాత పత్తికొండ: ఊరి ద్వారం, నాలుగు స్తంభాల మండపం",
  caption: null, place_path: "/90s",
  photo: { id: -2, kind: "photo", src: "/assets/pattikonda-old-memories.webp", variants: [], width: 1600, height: 880,
    alt: "Two old photos of Pattikonda: the town gate with people walking through it, and the stone four-pillar mandapam under big trees",
    caption: null, credit: "Old photo, shared by Raju", focal_x: 0.5, focal_y: 0 },
};

/** The town's photos: Pattikonda's market painting and old photos first, then those of its stories and its slider. */
export function useGallery(): HeroSlide[] {
  const { town } = useOoru();
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides });
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const destinations = slides.data ?? [];
  const used = new Set(destinations.map((slide) => slide.photo.id));
  const heritage = (history.data?.stories ?? []).flatMap((story) => {
    if (!story.photo || used.has(story.photo.id)) return [];
    used.add(story.photo.id);
    return [{ title_en: story.title_en, title_te: story.title_te, photo: story.photo,
      caption: null, place_path: `/stories#story-${story.id}` }];
  });
  const gallery = [...heritage, ...destinations];
  return town.slug === DEFAULT_OORU && gallery.length ? [MARKET_SLIDE, OLD_TOWN_SLIDE, ...gallery] : gallery;
}

/** What the top of a home page shows: the town's photos or, while the places in them are still drafts, the town's own
 *  picture, as on its About page. That one links to About, never to a draft's page. */
export function useHeroSlides(): HeroSlide[] {
  const gallery = useGallery();
  const cover = useGlance()?.cover;
  // Known only when both have answered: otherwise the picture would show for a moment and then change.
  const waiting = [useQuery({ queryKey: ["slides"], queryFn: api.slides }), useQuery({ queryKey: ["history"], queryFn: api.history })].some((q) => q.isPending);
  if (gallery.length || waiting || !cover) return gallery;
  return [{ title_en: cover.title_en, title_te: cover.title_te, photo: cover.photo, caption: null, place_path: "/about" }];
}
