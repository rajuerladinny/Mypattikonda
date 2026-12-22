import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { useWords } from "./stockText";

/* The shop owner's private page: the plan they have, asking for one (or to stop it), and what they would pay.
   Nothing is charged here: an editor calls the owner first. */

type Want = "plus" | "premium" | "stop";
type PlanData = { plan: { plan: "plus" | "premium"; ends_on: string; offers_per_month: number; offers_left: number } | null; paid_until: string | null;
  ask: { want: Want; months: number; asked_at: string } | null; prices: { plus: number; premium: number }; trial: number[]; answer: number | null };

const MONTHS = [1, 3, 6, 12];
const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function OwnerPlan({ ownerKey }: { ownerKey: string }) {
  const { w, day } = useWords();
  const qc = useQueryClient();
  const headers = { "X-Owner-Key": ownerKey };
  const q = useQuery({ queryKey: ["owner-plan", ownerKey], enabled: !!ownerKey, retry: false, queryFn: () => request<PlanData>("/owner/plan", { headers }) });
  const [pick, setPick] = useState<"plus" | "premium">("plus");
  const [months, setMonths] = useState(1);
  const [answer, setAnswer] = useState<number>(); // the choice shows at once, before the reply is back
  const send = useMutation({ mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown }) => request<PlanData>(path, { method, headers, body }),
    onSuccess: (d) => qc.setQueryData(["owner-plan", ownerKey], d) });
  const d = q.data;
  if (!d) return null;
  const name = (p: Want) => (p === "premium" ? w("Premium", "ప్రీమియం", "ಪ್ರೀಮಿಯಂ") : w("Plus", "ప్లస్", "ಪ್ಲಸ್"));
  const nMonths = (n: number) => w(n === 1 ? "1 month" : `${n} months`, n === 1 ? "1 నెల" : `${n} నెలలు`, `${n} ತಿಂಗಳು`);
  const what = {
    plus: [w("Shown first in Shop Listings, marked “Sponsored”", "షాప్ లిస్టింగ్స్‌లో ముందుగా, “ప్రాయోజితం” గుర్తుతో", "ಅಂಗಡಿ ಪಟ್ಟಿಯಲ್ಲಿ ಮೊದಲು, “ಪ್ರಾಯೋಜಿತ” ಗುರುತಿನೊಂದಿಗೆ"), w("2 offers a month", "నెలకు 2 ఆఫర్లు", "ತಿಂಗಳಿಗೆ 2 ಆಫರ್‌ಗಳು")],
    premium: [w("Shown first in Shop Listings, marked “Sponsored”", "షాప్ లిస్టింగ్స్‌లో ముందుగా, “ప్రాయోజితం” గుర్తుతో", "ಅಂಗಡಿ ಪಟ್ಟಿಯಲ್ಲಿ ಮೊದಲು, “ಪ್ರಾಯೋಜಿತ” ಗುರುತಿನೊಂದಿಗೆ"), w("4 offers a month", "నెలకు 4 ఆఫర్లు", "ತಿಂಗಳಿಗೆ 4 ಆಫರ್‌ಗಳು"),
      w("Sponsor the morning card one day a month", "నెలకు ఒక రోజు ఉదయం కార్డు స్పాన్సర్", "ತಿಂಗಳಿಗೆ ಒಂದು ದಿನ ಬೆಳಗಿನ ಕಾರ್ಡ್ ಪ್ರಾಯೋಜಕತ್ವ")],
  };
  const tier: Record<number, string> = {
    0: w("Your listing, corrections and this private page", "మీ లిస్టింగ్, సవరణలు, ఈ ప్రైవేట్ పేజీ", "ನಿಮ್ಮ ಪಟ್ಟಿ, ತಿದ್ದುಪಡಿಗಳು ಮತ್ತು ಈ ಖಾಸಗಿ ಪುಟ"),
    199: w("More tools to manage your page", "మీ పేజీ నిర్వహణకు మరిన్ని సాధనాలు", "ನಿಮ್ಮ ಪುಟ ನಿರ್ವಹಿಸಲು ಹೆಚ್ಚಿನ ಸಾಧನಗಳು"),
    499: w("A bigger page: more items, photos and offers", "పెద్ద పేజీ: ఎక్కువ వస్తువులు, ఫోటోలు, ఆఫర్లు", "ದೊಡ್ಡ ಪುಟ: ಹೆಚ್ಚು ವಸ್ತುಗಳು, ಫೋಟೋಗಳು, ಆಫರ್‌ಗಳು"),
    999: w("Shown first in your neighbourhood, marked “Sponsored”", "మీ ప్రాంతంలో ముందుగా, “ప్రాయోజితం” గుర్తుతో", "ನಿಮ್ಮ ಪ್ರದೇಶದಲ್ಲಿ ಮೊದಲು, “ಪ್ರಾಯೋಜಿತ” ಗುರುತಿನೊಂದಿಗೆ"),
  };
  const ask = (want: Want) => send.mutate({ path: "/owner/plan/ask", method: "PUT", body: { want, months: want === "stop" ? 1 : months } });
  return (
    <section className="panel mt-8" aria-labelledby="op-h" data-testid="owner-plan">
      <h2 id="op-h">📦 {w("Your plan", "మీ ప్లాన్", "ನಿಮ್ಮ ಯೋಜನೆ")}</h2>
      <p>{d.plan ? <><strong>{name(d.plan.plan)}</strong>. {w(`Paid until ${day(d.paid_until ?? d.plan.ends_on)}. It ends by itself; nothing renews without you.`,
        `${day(d.paid_until ?? d.plan.ends_on)} వరకు చెల్లించారు. తర్వాత దానంతటదే ముగుస్తుంది; మీకు చెప్పకుండా కొనసాగదు.`, `${day(d.paid_until ?? d.plan.ends_on)} ರವರೆಗೆ ಪಾವತಿಸಲಾಗಿದೆ. ನಂತರ ತಾನಾಗಿ ಮುಗಿಯುತ್ತದೆ; ನೀವು ಹೇಳದೆ ಮುಂದುವರಿಯುವುದಿಲ್ಲ.`)}</>
        : <><strong>{w("Free", "ఉచితం", "ಉಚಿತ")}</strong>. {w("Your listing stays free for as long as you like.", "మీ లిస్టింగ్ ఎప్పటికీ ఉచితంగానే ఉంటుంది.", "ನಿಮ್ಮ ಪಟ್ಟಿ ನೀವು ಬಯಸುವವರೆಗೆ ಉಚಿತವಾಗಿರುತ್ತದೆ.")}</>}</p>
      {d.ask ? <div className="notice" role="status">
        <p className="mt-0">⏳ {d.ask.want === "stop" ? w("You asked to stop your plan. An editor will call you. It keeps running until then.", "ప్లాన్ ఆపమని అడిగారు. ఎడిటర్ ఫోన్ చేస్తారు. అప్పటి వరకు కొనసాగుతుంది.", "ಯೋಜನೆ ನಿಲ್ಲಿಸಲು ಕೇಳಿದ್ದೀರಿ. ಸಂಪಾದಕರು ಕರೆ ಮಾಡುತ್ತಾರೆ. ಅಲ್ಲಿಯವರೆಗೆ ಮುಂದುವರಿಯುತ್ತದೆ.")
          : w(`You asked for ${name(d.ask.want)}, ${nMonths(d.ask.months)}. An editor will call you. Pay nothing before that.`, `${name(d.ask.want)}, ${nMonths(d.ask.months)} అడిగారు. ఎడిటర్ ఫోన్ చేస్తారు. అంతకు ముందు ఏమీ చెల్లించవద్దు.`, `${name(d.ask.want)}, ${nMonths(d.ask.months)} ಕೇಳಿದ್ದೀರಿ. ಸಂಪಾದಕರು ಕರೆ ಮಾಡುತ್ತಾರೆ. ಅದಕ್ಕೂ ಮೊದಲು ಏನೂ ಪಾವತಿಸಬೇಡಿ.`)}</p>
        <button type="button" className="btn btn-quiet btn-small" disabled={send.isPending} onClick={() => send.mutate({ path: "/owner/plan/ask", method: "DELETE" })}>{w("Cancel this request", "ఈ అభ్యర్థన రద్దు చేయండి", "ಈ ವಿನಂತಿ ರದ್ದುಮಾಡಿ")}</button>
      </div> : <>
        <fieldset className="owner-pick"><legend>{d.plan ? w("Add more months, or change plan", "మరిన్ని నెలలు చేర్చండి, లేదా ప్లాన్ మార్చండి", "ಹೆಚ್ಚು ತಿಂಗಳು ಸೇರಿಸಿ, ಅಥವಾ ಯೋಜನೆ ಬದಲಿಸಿ") : w("Paid plans", "చెల్లింపు ప్లాన్లు", "ಪಾವತಿ ಯೋಜನೆಗಳು")}</legend>
          {(["plus", "premium"] as const).map((p) => <label key={p}><input type="radio" name="op-plan" checked={pick === p} onChange={() => setPick(p)} />
            <span><strong>{name(p)} · {rs(d.prices[p])} / {w("month", "నెల", "ತಿಂಗಳು")}</strong><small>{what[p].join(" · ")}</small></span></label>)}
        </fieldset>
        <div className="field mt-3"><label htmlFor="op-m">{w("For how long", "ఎంత కాలం", "ಎಷ್ಟು ಕಾಲ")}</label>
          <select id="op-m" value={months} onChange={(e) => setMonths(Number(e.target.value))}>{MONTHS.map((n) => <option key={n} value={n}>{nMonths(n)} · {rs(n * d.prices[pick])}</option>)}</select></div>
        <div className="btn-row mt-3">
          <button type="button" className="btn" disabled={send.isPending} onClick={() => ask(pick)}>{w("Ask for this plan", "ఈ ప్లాన్ అడగండి", "ಈ ಯೋಜನೆ ಕೇಳಿ")}</button>
          {d.plan && <button type="button" className="btn btn-quiet" disabled={send.isPending} onClick={() => ask("stop")}>{w("Ask to stop my plan", "నా ప్లాన్ ఆపమని అడగండి", "ನನ್ನ ಯೋಜನೆ ನಿಲ್ಲಿಸಲು ಕೇಳಿ")}</button>}
        </div>
        <p className="small muted mt-3">{w("Asking is free and starts nothing. An editor calls you first. No plan gives a “Checked by editors” mark.", "అడగడం ఉచితం; వెంటనే ఏదీ మొదలవదు. ముందు ఎడిటర్ ఫోన్ చేస్తారు. ఏ ప్లాన్‌తోనూ “ఎడిటర్లు పరిశీలించారు” గుర్తు రాదు.", "ಕೇಳುವುದು ಉಚಿತ; ತಕ್ಷಣ ಏನೂ ಆರಂಭವಾಗುವುದಿಲ್ಲ. ಮೊದಲು ಸಂಪಾದಕರು ಕರೆ ಮಾಡುತ್ತಾರೆ. ಯಾವ ಯೋಜನೆಯೂ “ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ” ಗುರುತು ನೀಡುವುದಿಲ್ಲ.")}</p>
      </>}
      <fieldset className="owner-pick mt-6" data-testid="price-trial"><legend>{w("Help us set fair prices", "సరైన ధరలు నిర్ణయించడంలో సాయపడండి", "ನ್ಯಾಯವಾದ ಬೆಲೆ ನಿಗದಿಗೆ ನೆರವಾಗಿ")}</legend>
        <p className="mt-0">{w("These are ideas, not on sale. Which would you really pay for each month?", "ఇవి ఆలోచనలు మాత్రమే, అమ్మకానికి లేవు. నెలకు నిజంగా దేనికి చెల్లిస్తారు?", "ಇವು ಕಲ್ಪನೆಗಳು ಮಾತ್ರ, ಮಾರಾಟಕ್ಕಿಲ್ಲ. ತಿಂಗಳಿಗೆ ನಿಜವಾಗಿ ಯಾವುದಕ್ಕೆ ಪಾವತಿಸುತ್ತೀರಿ?")}</p>
        {d.trial.map((n) => <label key={n}><input type="radio" name="op-trial" checked={(answer ?? d.answer) === n}
          onChange={() => { setAnswer(n); send.mutate({ path: "/owner/price-answer", method: "PUT", body: { rupees: n } }, { onError: () => setAnswer(undefined) }); }} />
          <span><strong>{n ? `${rs(n)} / ${w("month", "నెల", "ತಿಂಗಳು")}` : w("Only the free listing", "ఉచిత లిస్టింగ్ మాత్రమే", "ಉಚಿತ ಪಟ್ಟಿ ಮಾತ್ರ")}</strong><small>{tier[n]}</small></span></label>)}
        <p className="small muted" role="status">{d.answer != null ? w("Saved. You can change it any time.", "సేవ్ అయింది. ఎప్పుడైనా మార్చవచ్చు.", "ಉಳಿಸಲಾಗಿದೆ. ಯಾವಾಗ ಬೇಕಾದರೂ ಬದಲಿಸಬಹುದು.") : ""} {w("This is only a question. Nothing is charged, and editors see totals, not your name.", "ఇది ప్రశ్న మాత్రమే. ఏ ఛార్జీ లేదు; ఎడిటర్లకు మొత్తం లెక్కలే కనిపిస్తాయి, మీ పేరు కాదు.", "ಇದು ಪ್ರಶ್ನೆ ಮಾತ್ರ. ಯಾವ ಶುಲ್ಕವೂ ಇಲ್ಲ; ಸಂಪಾದಕರಿಗೆ ಒಟ್ಟು ಲೆಕ್ಕ ಮಾತ್ರ ಕಾಣುತ್ತದೆ, ನಿಮ್ಮ ಹೆಸರಲ್ಲ.")}</p>
      </fieldset>
      {send.isError && <p className="error-box" role="alert">{send.error.message}</p>}
    </section>
  );
}
