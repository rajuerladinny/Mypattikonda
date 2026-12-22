import { api, type PushConfig } from "./api";

/* Turning phone alerts on and off, shared by the Alerts page and the area updates page. */

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** This phone's subscription, if alerts were turned on before. */
export async function currentPush(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (reg && (await reg.pushManager.getSubscription())) || null;
}

/** Asks permission if needed and gives this phone's alert address, without signing it up for anything yet. */
export async function phonePush(cfg: PushConfig): Promise<PushSubscription | "denied" | "default"> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm;
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js");
  const sub = await subscribe(cfg);
  remember(sub.endpoint);
  return sub;
}

async function subscribe(cfg: PushConfig): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription())
    ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.public_key) as BufferSource });
}

const LAST = "mana-push";
function remember(endpoint: string | null) {
  try { if (endpoint) localStorage.setItem(LAST, endpoint); else localStorage.removeItem(LAST); } catch { /* private mode */ }
}

/** Browsers now and then drop or change a phone's alert address, and alerts would stop without a word. If that
 *  happened since the last visit, get a new address and move every alert this phone asked for to it. */
export async function repairPush(): Promise<void> {
  try {
    if (!pushSupported() || Notification.permission !== "granted") return;
    const last = localStorage.getItem(LAST), now = await currentPush();
    if (!last) return remember(now?.endpoint ?? null); // alerts turned on before this was kept
    if (now?.endpoint === last) return;
    const sub = now ?? await subscribe(await api.pushConfig());
    await api.pushRenew(last, sub.toJSON());
    remember(sub.endpoint);
  } catch { /* tried again on the next visit */ }
}

/** Runs when notifications are allowed or blocked in the phone's settings while the page is open. */
export function onPermissionChange(run: () => void): () => void {
  let status: PermissionStatus | undefined, off = false;
  navigator.permissions?.query({ name: "notifications" }).then((s) => { if (!off) { status = s; s.addEventListener("change", run); } }).catch(() => undefined);
  return () => { off = true; status?.removeEventListener("change", run); };
}

/** As above, then saves the town alerts' topics and area. Returns the permission when it isn't granted. */
export async function savePush(cfg: PushConfig, topics: string[], lang: string, area?: string): Promise<PushSubscription | "denied" | "default"> {
  const sub = await phonePush(cfg);
  if (typeof sub !== "string") await api.pushSubscribe(sub.toJSON(), topics, lang, area);
  return sub;
}

/** Ends every alert on this phone. The browser side ends even if the site can't be reached. */
export async function stopPush(): Promise<void> {
  const sub = await currentPush();
  if (!sub) return;
  await api.pushUnsubscribe(sub.endpoint).catch(() => undefined);
  await sub.unsubscribe();
  remember(null);
}
