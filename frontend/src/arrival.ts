/** Where a link to us was, by name only. The address of the other page is never sent. AI answers come before Google,
 *  because Gemini is on google.com too. */
const KINDS: [RegExp, string][] = [
  [/(^|\.)(chatgpt\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai)$/, "ai"],
  [/^(www\.)?google\.[a-z.]{2,6}$|^com\.google\.android\.googlequicksearchbox$/, "google"],
  [/(^|\.)bing\.com$/, "bing"], [/(^|\.)duckduckgo\.com$/, "duckduckgo"], [/(^|\.)search\.yahoo\.com$/, "yahoo"],
  [/(^|\.)whatsapp\.com$|^com\.whatsapp(\.w4b)?$/, "whatsapp"], [/(^|\.)facebook\.com$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)youtube\.com$/, "youtube"],
];

export function kindOf(referrer: string): string | undefined {
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return KINDS.find(([pattern]) => pattern.test(host))?.[1];
  } catch { return undefined; }
}

let asked = false;
/** The answer once, with the first page of this visit; not again for a reload or the back button. */
export function arrivedFrom(): string | undefined {
  if (asked) return undefined;
  asked = true;
  const how = (performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  return how === "reload" || how === "back_forward" ? undefined : kindOf(document.referrer);
}
