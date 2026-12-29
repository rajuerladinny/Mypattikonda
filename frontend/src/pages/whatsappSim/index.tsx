import { useState } from "react";
import text from "../../../../data/sim_rule.json";
import { ShareButton } from "../../components/Share";
import { useLang } from "../../i18n";
import { useTitle } from "../../util";
import "./whatsappSim.css";

/* What the SIM rule for WhatsApp and similar apps means for a reader. The words are in data/sim_rule.json, which the
   server uses too (app/sim_rule.py); they follow the ministry's notice, and say so where the notice is silent. */

function Art() {
  return (
    <svg viewBox="0 0 120 120" className="sim-art" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="none" stroke="#5FA584" strokeDasharray="3 5" />
      <rect x="34" y="14" width="52" height="92" rx="9" fill="#fff" />
      <rect x="39" y="22" width="42" height="72" rx="3" fill="#DDF0E5" />
      <g className="sim-card"><path d="M48 38h17l8 9v28a3 3 0 0 1-3 3H48a3 3 0 0 1-3-3V41a3 3 0 0 1 3-3z" fill="#FFD166" /><rect x="51" y="54" width="16" height="15" rx="2" fill="#0B3B2A" /></g>
      <circle cx="88" cy="88" r="15" fill="#1F8A5B" stroke="#fff" strokeWidth="3" />
      <path d="M81 88l5 5 9-10" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export default function WhatsappSim() {
  const { lang } = useLang();
  const i = lang === "te" ? 1 : lang === "kn" ? 2 : 0;
  const [open, setOpen] = useState(0);
  useTitle(text.title[i]);
  return (
    <div className="wrap sim">
      <header className="sim-hero">
        <Art />
        <h1>{text.title[i]}</h1>
        <p>{text.lead[i]}</p>
        <p className="sim-calm"><span aria-hidden="true">✅</span> {text.calm[i]}</p>
        <ShareButton small={false} path="/whatsapp-sim" text={`${text.title[i]} ${text.calm[i]}`} />
      </header>
      <div className="sim-cols">
        <section>
          <h2>{text.ask[i]}</h2>
          <ul className="sim-cases">
            {text.cases.map((c, n) => (
              <li key={c.icon} className={open === n ? "on" : ""}>
                <button type="button" aria-expanded={open === n} aria-controls={`sim-${n}`} onClick={() => setOpen(open === n ? -1 : n)}>
                  <span aria-hidden="true">{c.icon}</span><span>{c.name[i]}</span><b aria-hidden="true">{open === n ? "−" : "+"}</b>
                </button>
                <div id={`sim-${n}`} hidden={open !== n}><strong>{c.do[i]}</strong><p>{c.more[i]}</p></div>
              </li>
            ))}
          </ul>
        </section>
        <div>
          <section>
            <h2>{text.steps_title[i]}</h2>
            <ol className="sim-steps">{text.steps.map((s) => <li key={s[0][0]}><strong>{s[i][0]}</strong>{s[i][1]}</li>)}</ol>
            <p className="sim-new"><strong><span aria-hidden="true">🆕</span> {text.new[i]}</strong>{text.new_text[i]}</p>
          </section>
          <section className="sim-fake">
            <h2><span aria-hidden="true">☎️</span> {text.fake[i]}</h2>
            <ul>{text.dont.map((d) => <li key={d[0]}><span aria-hidden="true">✕</span> {d[i]}</li>)}<li><span aria-hidden="true">✓</span> {text.check[i]}</li></ul>
            <a className="sim-call" href="tel:1930">📞 {text.lost[i]}</a>
          </section>
        </div>
      </div>
      <p className="small muted"><a href={text.source} target="_blank" rel="noopener noreferrer">{text.from[i]}</a>. {text.from_note[i]}</p>
    </div>
  );
}
