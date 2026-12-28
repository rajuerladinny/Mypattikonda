import { dropAppMark } from "./inApp";
import { listenForRelease, watchReleases } from "./components/release";
import { repairPush } from "./push";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { LangProvider } from "./i18n";
import "@fontsource-variable/bricolage-grotesque";
import "./fonts/latin.css";
import "./tailwind.css";
import "./lowdata.css";
import { OoruProvider, ooruBase, withOoru } from "./ooru";
import { openRightTown } from "./townOpening";
import { scheduleOfflineSave } from "./components/offlineReady";
import { fillFromPage } from "./pageData";

const queryClient = new QueryClient({
  defaultOptions: {
    // offlineFirst: always try the request, so the service worker can answer from its cache offline.
    queries: { staleTime: 60_000, refetchOnWindowFocus: true, networkMode: "offlineFirst" },
    mutations: { networkMode: "offlineFirst" },
  },
});

fillFromPage(queryClient);
function draw() {
  dropAppMark();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <OoruProvider>
          <LangProvider>
            <BrowserRouter basename={ooruBase()}>
              <App />
            </BrowserRouter>
          </LangProvider>
        </OoruProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
const leaving = openRightTown(); // only the plain address has to wait, and only for a moment
if (leaving) void leaving.then((gone) => { if (!gone) draw(); }); else draw();

// Send JavaScript errors to the server (at most 5 per page load), so problems on visitors' phones get noticed.
if (import.meta.env.PROD) {
  let sent = 0;
  const report = (message: string, stack?: string, file?: string) => {
    if (sent >= 5 || (file && !file.startsWith(location.origin))) return; // ignore browser extensions
    sent += 1;
    const body = JSON.stringify({ message: message.slice(0, 500), path: location.pathname.slice(0, 200), stack: stack?.slice(0, 2000) });
    try { navigator.sendBeacon?.(withOoru("/api/client-errors"), new Blob([body], { type: "application/json" })); } catch { /* ignore */ }
  };
  window.addEventListener("error", (e) => report(String(e.message), e.error?.stack, e.filename));
  window.addEventListener("unhandledrejection", (e) => report(String(e.reason?.message ?? e.reason), e.reason?.stack));
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    listenForRelease();
    navigator.serviceWorker.register("/sw.js").then((reg) => { watchReleases(reg); scheduleOfflineSave(); void repairPush(); }).catch(() => { /* site still works without it */ });
  });
}
