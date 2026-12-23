import { agreeFirst } from "./posting";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { Photo } from "../api";
import { useLang } from "../i18n";
import { ooruSlug } from "../ooru";
import { useShrunkPhoto } from "./photoShrink";

export type OwnerPhoto = Photo & { live: boolean; mine: boolean };

/** Photos on the owner's private page: each one waits for an editor before customers see it. */
export function OwnerPhotos({ ownerKey, photos, max, onChange }: { ownerKey: string; photos: OwnerPhoto[]; max: number; onChange: () => void }) {
  const { lang, pick } = useLang();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const headers = { "X-Owner-Key": ownerKey, "X-Location": ooruSlug() };
  const { file, choose, busy } = useShrunkPhoto();
  const [may, setMay] = useState(false);
  const [round, setRound] = useState(0); // empties the file box after sending
  const act = useMutation({
    mutationFn: async (remove: number | null) => {
      const body = new FormData();
      if (remove === null) { body.append("file", file!); body.append("may_share", String(may)); }
      if (remove === null) await agreeFirst();
      const r = await fetch("/api/owner/photos" + (remove === null ? "" : `/${remove}`), remove === null ? { method: "POST", headers, body } : { method: "DELETE", headers });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(typeof d.detail === "string" ? d.detail : say("Couldn't save. Please try again.", "సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")); }
      return remove;
    },
    onSuccess: (removed) => { if (removed === null) { choose(null); setMay(false); setRound(round + 1); } onChange(); },
  });
  return <section className="panel" style={{ margin: "24px 0" }} aria-labelledby="op-h" data-testid="owner-photos">
    <h2 id="op-h" style={{ marginTop: 0 }}>{say("Photos", "ఫోటోలు", "ಫೋಟೋಗಳು")} <span className="small muted">{photos.length}/{max}</span></h2>
    {photos.length > 0 && <ul className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>{photos.map((p) => <li key={p.id}>
      <img src={p.variants[0]?.url ?? p.src} alt={p.alt} loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 10 }} />
      <span className="small">{p.live ? say("On the site", "సైట్‌లో ఉంది", "ಸೈಟ್‌ನಲ್ಲಿದೆ") : say("Being checked", "పరిశీలనలో ఉంది", "ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ")}</span>{" "}
      {p.mine && <button type="button" className="linkish small" disabled={act.isPending}
        onClick={() => confirm(say("Remove this photo?", "ఈ ఫోటో తీసేయాలా?", "ಈ ಫೋಟೋ ತೆಗೆಯಬೇಕೇ?")) && act.mutate(p.id)}>{say("Remove", "తీసేయండి", "ತೆಗೆಯಿರಿ")}</button>}
    </li>)}</ul>}
    {photos.length < max && <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); act.mutate(null); }}>
      <div className="field"><label htmlFor="op-file">{say("Add a photo of your shop, board or goods", "మీ దుకాణం, బోర్డు లేదా వస్తువుల ఫోటో చేర్చండి", "ನಿಮ್ಮ ಅಂಗಡಿ, ಫಲಕ ಅಥವಾ ವಸ್ತುಗಳ ಫೋಟೋ ಸೇರಿಸಿ")}</label>
        <input key={round} id="op-file" className="input" type="file" accept="image/*" onChange={(e) => choose(e.target.files?.[0] ?? null)} /></div>
      {file && <>
        <label className="small" style={{ display: "flex", gap: 8, alignItems: "start" }}><input type="checkbox" checked={may} onChange={(e) => setMay(e.target.checked)} />
          <span>{say("I took this photo, or I may share it. No customers' faces without asking them.", "ఈ ఫోటో నేను తీశాను, లేదా పంచుకునే అనుమతి ఉంది. అడగకుండా కస్టమర్ల ముఖాలు వద్దు.", "ಈ ಫೋಟೋ ನಾನು ತೆಗೆದಿದ್ದೇನೆ ಅಥವಾ ಹಂಚಿಕೊಳ್ಳಲು ಅನುಮತಿ ಇದೆ. ಕೇಳದೆ ಗ್ರಾಹಕರ ಮುಖ ಬೇಡ.")}</span></label>
        <div><button className="btn" disabled={!may || busy || act.isPending}>{act.isPending || busy ? say("Sending…", "పంపుతున్నాం…", "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…") : say("Send photo", "ఫోటో పంపండి", "ಫೋಟೋ ಕಳುಹಿಸಿ")}</button></div></>}
    </form>}
    {act.isError && <p className="error-box" role="alert">{act.error.message}</p>}
  </section>;
}
