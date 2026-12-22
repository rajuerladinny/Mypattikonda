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
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription())
    ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.public_key) as BufferSource });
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
}
