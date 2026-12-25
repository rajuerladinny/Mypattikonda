import { withoutHealth } from "./inApp";
import type { QueryClient } from "@tanstack/react-query";
import { withoutHidden } from "./components/posting";
import { ooruSlug } from "./ooru";

/** Answers the server wrote into this page (backend page_data.py), so the first screen needs no questions of its own
 *  and buttons for empty pages never show. They carry the time they were made: a saved copy of the page shows them at
 *  once and asks again, as with any older answer. */
interface PageData { town: string; at: number; data: [readonly unknown[], unknown][] }

export function fillFromPage(client: QueryClient): void {
  try {
    const page = JSON.parse(document.getElementById("page-data")?.textContent ?? "null") as PageData | null;
    if (!page || page.town !== ooruSlug()) return;
    const updatedAt = Math.min(page.at, Date.now()); // a phone's clock can be behind
    for (const [name, answer] of page.data) {
      const shown = withoutHealth(answer);
      if (shown !== undefined) client.setQueryData(name, withoutHidden(shown), { updatedAt });
    }
  } catch { /* the app asks for everything, as before */ }
}
