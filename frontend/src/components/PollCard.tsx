import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { formatDate } from "../util";
import { kindIcon, kindName, type Kind } from "./civic";
import { useWords } from "./stockText";

/* One town poll. A poll on local issues links each choice to its issue; a choice whose report was withdrawn has issue: null. */

export interface PollChoice { en: string; te?: string | null; issue?: { id: number; kind: Kind; fixed: boolean } | null }
export interface Poll { id: number; question_en: string; question_te: string | null; options: PollChoice[]; closes_on: string; closed: boolean; voted: number | null; counts: number[] | null; total: number | null }
export const aboutIssues = (p: Poll) => p.options.some((o) => o.issue !== undefined);

export function PollCard({ p }: { p: Poll }) {
  const { pick, locale } = useLang();
  const { w } = useWords();
  const qc = useQueryClient();
  const vote = useMutation({ mutationFn: (option: number) => request<Poll>(`/polls/${p.id}/vote`, { body: { option } }),
    onSuccess: (n) => qc.setQueryData<Poll[]>(["polls"], (old) => old?.map((x) => (x.id === n.id ? n : x))),
    onError: () => void qc.invalidateQueries({ queryKey: ["polls"] }) });
  const label = (o: PollChoice) => (o.issue ? `${kindIcon(o.issue.kind)} ${kindName(o.issue.kind, w)}: ${o.en}` : pick(o.en, o.te));
  const see = (o: PollChoice) => o.issue && <Link className="small inline-block py-2" style={{ color: "inherit" }} to={`/issues/${o.issue.id}`}>{o.issue.fixed ? w("Marked fixed: see it", "సరైందని గుర్తించారు: చూడండి", "ಸರಿಯಾಗಿದೆ: ನೋಡಿ") : w("See this issue", "ఈ సమస్య చూడండి", "ಈ ಸಮಸ್ಯೆ ನೋಡಿ")}</Link>;
  return <div className="panel" data-testid="poll">
    <h2 style={{ marginTop: 0 }} className=" text-xl">{pick(p.question_en, p.question_te)}</h2>
    {p.counts ? (
      <ul className="m-0 grid list-none gap-2 p-0">
        {p.options.map((o, i) => {
          const pct = p.total ? Math.round((p.counts![i] / p.total) * 100) : 0;
          return (
            <li key={i}><div className="relative overflow-hidden rounded-2xl border border-clay bg-cream px-4 py-3">
              <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${p.voted === i ? "bg-leaf-100" : "bg-sand"}`} style={{ width: `${pct}%` }} />
              <span className="relative flex justify-between gap-2"><span>{p.voted === i && "✔ "}{label(o)}</span><strong>{pct}%</strong></span>
            </div>{see(o)}</li>);
        })}
      </ul>
    ) : (
      <div className="grid gap-2">
        {p.options.map((o, i) => <div key={i} className="grid"><button type="button" className="btn btn-secondary !justify-start text-left" disabled={vote.isPending || o.issue === null || o.issue?.fixed} onClick={() => vote.mutate(i)}>{label(o)}</button>{see(o)}</div>)}
      </div>
    )}
    <p className="small muted mb-0 mt-3">{p.closed ? w("Closed", "ముగిసింది", "ಮುಗಿದಿದೆ") : w(`Open until ${formatDate(p.closes_on, locale)}`, `${formatDate(p.closes_on, locale)} వరకు`, `${formatDate(p.closes_on, locale)} ವರೆಗೆ`)}
      {p.total != null && ` · ${w(`${p.total} ${p.total === 1 ? "vote" : "votes"}`, `${p.total} ఓట్లు`, `${p.total} ಮತಗಳು`)}`}</p>
    {aboutIssues(p) && <p className="small muted mb-0">{w("This shows what residents want first. It is not a decision by any office.", "ప్రజలు ముందు ఏది కోరుతున్నారో ఇది చూపుతుంది. ఇది ఏ కార్యాలయ నిర్ణయమూ కాదు.", "ನಿವಾಸಿಗಳು ಮೊದಲು ಏನು ಬಯಸುತ್ತಾರೆ ಎಂದು ಇದು ತೋರಿಸುತ್ತದೆ. ಇದು ಯಾವುದೇ ಕಚೇರಿಯ ನಿರ್ಧಾರವಲ್ಲ.")}</p>}
    {vote.isError && <p className="error-box" role="alert">{vote.error.message}</p>}
  </div>;
}
