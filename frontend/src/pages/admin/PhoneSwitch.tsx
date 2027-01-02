/* Messages for the people who run the site, on the phone in their hand: photos waiting, somebody wrote to us. */
import { useEffect, useState } from "react";
import { api, request } from "../../api";
import { useLang } from "../../i18n";
import { currentPush, isIOS, phonePush, pushSupported } from "../../push";
import { auth } from "./Admin";
import { ta } from "./adminLang";

export function PhoneSwitch({ path, title, help, testid }: { path: string; title: string; help: string; testid: string }) {
  const { lang } = useLang();
  const [on, setOn] = useState<boolean | null>(null), [note, setNote] = useState("");
  const ask = (sub: PushSubscription, want?: boolean) => {
    const { endpoint, keys } = sub.toJSON();
    return request<{ on: boolean }>(path, { ...auth, body: { endpoint, p256dh: keys!.p256dh, auth: keys!.auth, lang, on: want } });
  };
  useEffect(() => {
    if (!pushSupported()) return;
    currentPush().then(async (sub) => setOn(sub ? (await ask(sub)).on : false)).catch(() => setOn(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the tab opens
  }, []);
  const flip = async () => {
    setNote("");
    try {
      const sub = on ? await currentPush() : await phonePush(await api.pushConfig());
      if (!sub) return setOn(false);
      if (typeof sub === "string") return setNote(ta("Notifications are blocked for this site in this phone's settings."));
      setOn((await ask(sub, !on)).on);
    } catch (e) { setNote((e as Error).message); }
  };
  return <div className="panel" data-testid={testid} style={{ marginBottom: 16 }}>
    <p style={{ marginTop: 0 }}><strong>🔔 {title}</strong></p>
    <p className="small muted">{help}</p>
    {!pushSupported() ? <p className="small">{isIOS() ? ta("On an iPhone, first add the site to the Home Screen (Share, then Add to Home Screen) and open it from there.") : ta("This browser can't show notifications.")}</p>
      : <button type="button" className={`btn btn-small${on ? " btn-quiet" : ""}`} disabled={on === null} onClick={flip}>{on ? `✓ ${ta("On. Tap to stop")}` : ta("Turn on for this phone")}</button>}
    {note && <p className="small" role="alert">{note}</p>}
  </div>;
}
