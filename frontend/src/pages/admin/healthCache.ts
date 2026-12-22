import { request } from "../../api";

/** The last health readings, kept for this browser tab so an outage shows them with their date instead of nothing. */
const PREFIX = "ooru-health:";
type Kept<T> = { at: number; data: T };

export function kept<T>(key: string): Kept<T> | undefined {
  try { return JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "null") ?? undefined; } catch { return undefined; }
}
export async function readAndKeep<T>(key: string, path: string): Promise<T> {
  const data = await request<T>(path, { auth: true });
  try { sessionStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data })); } catch { /* private mode */ }
  return data;
}
export function forgetHealth() {
  try { Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => sessionStorage.removeItem(k)); } catch { /* private mode */ }
}
