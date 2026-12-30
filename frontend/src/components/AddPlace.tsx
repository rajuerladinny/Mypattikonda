import { forApp } from "../inApp";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { editorToken, request } from "../api";
import { contestDevice } from "./contest";
import { waLink } from "./DigestText";
import { useLang } from "../i18n";
import { refreshPositions } from "./myApartment";
import { shareLink } from "./shareLink";

/* "Can't find your apartment? Add it." and "Shop missing? Add it." A resident (or a shop's owner) types its name
   and, standing at or near it, shares the phone's position once. It joins the places waiting for a check with their
   answer as the first "yes"; when neighbours agree it joins the lists by itself (an editor's addition counts at
   once). Only the place's position is kept, rounded to about 11 m; never who added it. Positions are never taken
   from Google Maps. */

/** Shop kinds residents can add (backend routers/positions.SHOP_TYPES), with English and Kannada names. */
export const SHOP_KINDS = forApp<[string, string, string]>([
  ["kirana", "Grocery", "ದಿನಸಿ"], ["bakeries", "Bakery", "ಬೇಕರಿ"], ["fruit-veg-flowers", "Fruit & veg", "ಹಣ್ಣು ತರಕಾರಿ"],
  ["pharmacies", "Pharmacy", "ಔಷಧಾಲಯ"], ["restaurants", "Restaurant", "ಉಪಾಹಾರ ಗೃಹ"], ["cafes-juice", "Juice & café", "ಜ್ಯೂಸ್ ಕೆಫೆ"],
  ["salons", "Salon", "ಸಲೂನ್"], ["auto-repair", "Mechanic", "ಮೆಕ್ಯಾನಿಕ್"], ["stationery-gifts", "Stationery & gifts", "ಸ್ಟೇಷನರಿ ಮತ್ತು ಉಡುಗೊರೆ"],
  ["gyms-yoga", "Gym & yoga", "ಜಿಮ್ ಮತ್ತು ಯೋಗ"], ["home-hardware", "Hardware", "ಹಾರ್ಡ್‌ವೇರ್"],
  ["repairs-services", "Tailor, laundry or repair", "ಟೈಲರ್, ಲಾಂಡ್ರಿ ಅಥವಾ ದುರಸ್ತಿ"],
]);
export const isShopKind = (c: string) => SHOP_KINDS.some(([k]) => k === c);
/** Link to the add form, carrying what the resident searched for. */
export const addLink = (kind: "apartment" | "shop", name = "", category = "") => {
  const q = new URLSearchParams();
  if (name.trim()) q.set(kind, name.trim());
  if (kind === "shop" && isShopKind(category)) q.set("category", category);
  return `/help-check${q.size ? `?${q}` : ""}#add-${kind}`;
};

type Added = { result: "waiting" | "confirmed" | "listed"; id: string; name: string; yes?: number; needed?: number; existing?: boolean };
type State = "idle" | "locating" | "sending" | { done: Added } | { error: string };

export const AddApartment = ({ area = "kodigehalli" }: { area?: string }) => <AddPlace kind="apartment" area={area} />;
export const AddShop = ({ area = "kodigehalli" }: { area?: string }) => <AddPlace kind="shop" area={area} />;

function AddPlace({ kind, area }: { kind: "apartment" | "shop"; area: string }) {
  const { lang } = useLang();
  const t = (en: string, kn: string) => (lang === "kn" ? kn : en);
  const qc = useQueryClient();
  const shop = kind === "shop";
  const tid = `add-${kind}`; // test ids and the section's anchor
  const [name, setName] = useState(() => new URLSearchParams(window.location.search).get(kind)?.slice(0, 80) ?? "");
  const [category, setCategory] = useState(() => {
    const c = new URLSearchParams(window.location.search).get("category") ?? "";
    return isShopKind(c) ? c : "";
  });
  const [state, setState] = useState<State>("idle");
  const box = useRef<HTMLElement>(null);
  useEffect(() => { // arriving from "Can't find your apartment? Add it" in the picker
    if (window.location.hash === `#${tid}`) box.current?.scrollIntoView({ block: "start" });
  }, [tid]);

  const busy = state === "locating" || state === "sending";
  const send = () => {
    const n = name.trim();
    if (n.length < 3) { setState({ error: shop ? t("Type the shop's name first.", "ಮೊದಲು ಅಂಗಡಿಯ ಹೆಸರು ಬರೆಯಿರಿ.") : t("Type the apartment's name first.", "ಮೊದಲು ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೆಸರು ಬರೆಯಿರಿ.") }); return; }
    if (shop && !category) { setState({ error: t("Pick what kind of shop it is.", "ಇದು ಯಾವ ರೀತಿಯ ಅಂಗಡಿ ಎಂದು ಆರಿಸಿ.") }); return; }
    if (!("geolocation" in navigator)) { setState({ error: t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಲು ಆಗುವುದಿಲ್ಲ.") }); return; }
    setState("locating");
    navigator.geolocation.getCurrentPosition(async (p) => {
      setState("sending");
      try {
        const r = await request<Added>(shop ? "/area-shops" : "/area-apartments", {
          body: { device: contestDevice(), area, name: n, lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, ...(shop ? { category } : {}) },
          auth: !!editorToken.get(),
        });
        setState({ done: r });
        if (r.result === "confirmed") void refreshPositions();
        void qc.invalidateQueries({ queryKey: ["area-checks", area] });
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : t("Couldn't add it. Try again.", "ಸೇರಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") });
      }
    }, () => setState({ error: t("Allow location for this site, then tap again.", "ಈ ಸೈಟ್‌ಗೆ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಒತ್ತಿ.") }),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  const done = typeof state === "object" && "done" in state ? state.done : null;
  const more = done && done.result === "waiting" ? Math.max(0, (done.needed ?? 3) - (done.yes ?? 1)) : 0;
  const share = done && done.result === "waiting"
    ? waLink(shop
      ? t(`Do you know ${done.name} near Kodigehalli? It's waiting on Mana Ooru for ${more} more neighbour${more === 1 ? "" : "s"} to confirm it's there. One tap: ${shareLink("/help-check#apartments", lang)}`,
        `ಕೊಡಿಗೇಹಳ್ಳಿ ಹತ್ತಿರದ ${done.name} ಗೊತ್ತೇ? ಅದು ಅಲ್ಲಿದೆ ಎಂದು ದೃಢಪಡಿಸಲು ನಮ್ಮ ಊರಿನಲ್ಲಿ ಇನ್ನೂ ${more} ನೆರೆಹೊರೆಯವರಿಗಾಗಿ ಕಾಯುತ್ತಿದೆ. ಒಂದು ಟ್ಯಾಪ್: ${shareLink("/help-check#apartments", lang)}`)
      : t(`Is ${done.name} an apartment near Kodigehalli? It's waiting on Mana Ooru for ${more} more neighbour${more === 1 ? "" : "s"} to confirm. One tap: ${shareLink("/help-check#apartments", lang)}`,
        `${done.name} ಕೊಡಿಗೇಹಳ್ಳಿ ಹತ್ತಿರದ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೌದೇ? ನಮ್ಮ ಊರಿನಲ್ಲಿ ಇನ್ನೂ ${more} ನೆರೆಹೊರೆಯವರ ದೃಢೀಕರಣಕ್ಕೆ ಕಾಯುತ್ತಿದೆ. ಒಂದು ಟ್ಯಾಪ್: ${shareLink("/help-check#apartments", lang)}`))
    : null;

  return (
    <section ref={box} className="panel add-apt" id={tid} aria-labelledby={`${tid}-title`} data-testid={tid}>
      <h2 id={`${tid}-title`}>{shop ? t("Shop missing? Add it", "ಅಂಗಡಿ ಕಾಣೆಯಾಗಿದೆಯೇ? ಸೇರಿಸಿ") : t("Can't find your apartment? Add it", "ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸಿಗಲಿಲ್ಲವೇ? ಸೇರಿಸಿ")}</h2>
      <p className="small muted">{shop
        ? t("Own a shop, or standing at one the lists miss? Type its name, pick its kind and tap Add. Your phone's location is used once to place it; we keep only the shop's position, not who added it.",
          "ನಿಮ್ಮ ಅಂಗಡಿಯೇ, ಅಥವಾ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲದ ಅಂಗಡಿಯ ಬಳಿ ನಿಂತಿದ್ದೀರಾ? ಹೆಸರು ಬರೆದು, ರೀತಿ ಆರಿಸಿ, ಸೇರಿಸಿ ಒತ್ತಿ. ಇಡಲು ನಿಮ್ಮ ಫೋನ್ ಸ್ಥಳವನ್ನು ಒಮ್ಮೆ ಬಳಸಲಾಗುತ್ತದೆ; ನಾವು ಅಂಗಡಿಯ ಸ್ಥಾನವನ್ನು ಮಾತ್ರ ಇಡುತ್ತೇವೆ, ಯಾರು ಸೇರಿಸಿದರು ಎಂಬುದನ್ನಲ್ಲ.")
        : t("Stand at or near its gate, type its name, and tap Add. Your phone's location is used once to place it on the list; we keep only the apartment's position, not who added it.",
          "ಅದರ ಗೇಟಿನ ಬಳಿ ನಿಂತು, ಹೆಸರು ಬರೆದು, ಸೇರಿಸಿ ಒತ್ತಿ. ಪಟ್ಟಿಯಲ್ಲಿ ಇಡಲು ನಿಮ್ಮ ಫೋನ್ ಸ್ಥಳವನ್ನು ಒಮ್ಮೆ ಬಳಸಲಾಗುತ್ತದೆ; ನಾವು ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸ್ಥಾನವನ್ನು ಮಾತ್ರ ಇಡುತ್ತೇವೆ, ಯಾರು ಸೇರಿಸಿದರು ಎಂಬುದನ್ನಲ್ಲ.")}</p>
      {!done && <form className="add-apt-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
        {shop && <p className="add-apt-label" id="add-shop-kind">{t("Kind of shop", "ಅಂಗಡಿಯ ರೀತಿ")}</p>}
        {shop && <div className="add-apt-kinds" role="radiogroup" aria-labelledby="add-shop-kind">
          {SHOP_KINDS.map(([k, en, kn]) => <button type="button" key={k} role="radio" aria-checked={category === k}
            className="add-apt-kind" onClick={() => setCategory(k)}>{t(en, kn)}</button>)}
        </div>}
        <label htmlFor={`${tid}-name`}>{shop ? t("Shop name", "ಅಂಗಡಿಯ ಹೆಸರು") : t("Apartment name", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೆಸರು")}</label>
        <div className="add-apt-row">
          <input id={`${tid}-name`} data-testid={`${tid}-name`} value={name} maxLength={80} autoComplete="off"
            placeholder={shop ? t("e.g. Sri Lakshmi Provisions", "ಉದಾ. ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಪ್ರಾವಿಷನ್ಸ್") : t("e.g. Green Meadows", "ಉದಾ. ಗ್ರೀನ್ ಮೆಡೋಸ್")} onChange={(e) => setName(e.target.value)} />
          <button className="btn" type="submit" disabled={busy} data-testid={`${tid}-send`}>
            {state === "locating" ? t("Finding you…", "ಹುಡುಕಲಾಗುತ್ತಿದೆ…") : state === "sending" ? t("Adding…", "ಸೇರಿಸಲಾಗುತ್ತಿದೆ…") : t("I'm here, add it", "ನಾನು ಇಲ್ಲಿದ್ದೇನೆ, ಸೇರಿಸಿ")}
          </button>
        </div>
      </form>}
      {typeof state === "object" && "error" in state && <p className="small" role="alert">{state.error}</p>}
      {done && <div className="add-apt-done" role="status" data-testid={`${tid}-result`}>
        {done.result === "listed" && <p>{shop ? t(`${done.name} is already in the list.`, `${done.name} ಈಗಾಗಲೇ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`)
          : t(`${done.name} is already in the list. Pick it in "My apartment".`, `${done.name} ಈಗಾಗಲೇ ಪಟ್ಟಿಯಲ್ಲಿದೆ. "ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್"ನಲ್ಲಿ ಆರಿಸಿ.`)}</p>}
        {done.result === "confirmed" && <p>{t(`${done.name} is now in the list.`, `${done.name} ಈಗ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`)}</p>}
        {done.result === "waiting" && <>
          <p><strong>{done.existing ? t(`Thanks! Your "yes" for ${done.name} is counted.`, `ಧನ್ಯವಾದ! ${done.name}ಗೆ ನಿಮ್ಮ "ಹೌದು" ಎಣಿಕೆಯಾಗಿದೆ.`)
            : t(`Added ${done.name}.`, `${done.name} ಸೇರಿಸಲಾಗಿದೆ.`)}</strong>{" "}
            {t(`It joins the list when ${more} more neighbour${more === 1 ? "" : "s"} confirm it.`, `ಇನ್ನೂ ${more} ನೆರೆಹೊರೆಯವರು ದೃಢಪಡಿಸಿದಾಗ ಪಟ್ಟಿಗೆ ಸೇರುತ್ತದೆ.`)}</p>
          <div className="add-apt-meter" aria-hidden="true">
            {Array.from({ length: done.needed ?? 3 }, (_, i) => <span key={i} className={i < (done.yes ?? 1) ? "on" : undefined} />)}
          </div>
          {share && <a className="btn" href={share} target="_blank" rel="noopener noreferrer" data-testid={`${tid}-share`}>
            {t("Ask neighbours on WhatsApp", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ನೆರೆಹೊರೆಯವರನ್ನು ಕೇಳಿ")}</a>}
        </>}
        <button type="button" className="btn btn-quiet" onClick={() => { setName(""); setState("idle"); }}>{t("Add another", "ಇನ್ನೊಂದು ಸೇರಿಸಿ")}</button>
      </div>}
    </section>
  );
}
