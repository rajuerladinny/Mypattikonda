import { Link, useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import "./area-nav.css";

const paths = {
  home: "M3 10l9-7 9 7v10H15v-7H9v7H3z",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  area: "M3 21V9h6v12M9 21V3h8v18M17 12h4v9M1 21h22M12 7h2m-2 4h2m-2 4h2M6 13v1",
  market: "M4 9h16l1 12H3zM8 10V7a4 4 0 0 1 8 0v3",
  more: "M4 5h5v5H4zM15 5h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z",
};
export function AreaNav() {
  const { pathname, search } = useLocation();
  const kn = useLang().lang === "kn";
  if (ooruSlug() !== "bengaluru" || pathname.startsWith("/admin")) return null;
  const params = new URLSearchParams(search);
  const selected =
    pathname === "/"
      ? "home"
      : pathname === "/map"
        ? "pin"
        : pathname === "/neighbourhood"
          ? params.get("tab") === "home"
            ? "area"
            : "pin"
          : pathname === "/society/space" && params.has("market")
            ? "market"
            : "";
  const items = [
    ["home", "Home", "ಮುಖಪುಟ", "/"],
    ["pin", "Nearby", "ಹತ್ತಿರ", "/neighbourhood"],
    ["area", "My Area", "ನನ್ನ ಪ್ರದೇಶ", "/neighbourhood?tab=home"],
    ["market", "Market", "ಮಾರುಕಟ್ಟೆ", "/society/space?market=1"],
    ["more", "More", "ಇನ್ನಷ್ಟು", ""],
  ] as const;
  return (
    <div className="area-dock">
      <nav aria-label={kn ? "ತ್ವರಿತ ನ್ಯಾವಿಗೇಷನ್" : "Quick navigation"}>
        {items.map(([key, en, k, url]) => {
          const label = (
            <>
              <span>
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={paths[key]} />
                </svg>
              </span>
              {kn ? k : en}
            </>
          );
          return url ? (
            <Link
              key={key}
              className={"dock-" + key}
              aria-current={selected === key ? "page" : undefined}
              to={url}
              onClick={() => {
                if (pathname + search === url) window.scrollTo(0, 0);
              }}
            >
              {label}
            </Link>
          ) : (
            <button key={key} onClick={() => window.dispatchEvent(new Event("mana:find-town"))}>
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
