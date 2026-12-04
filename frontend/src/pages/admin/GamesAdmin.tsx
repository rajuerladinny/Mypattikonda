/* Padham, the daily word game. Editors read the word list (everyday words: fruits, animals, home, nature),
   hide any word that is wrong or unsuitable, and add local ones; an admin then switches the game on. After
   that nothing needs doing: the word of the day is picked automatically and never repeats within 45 days. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

type Word = { text: string; emoji: string; meaning_en: string; category: string; added: boolean; hidden: boolean };
type Day = { day: string; number: number; text: string; emoji: string; players: number; median_seconds: number | null };
interface Data { on: boolean; checked_by: string | null; on_since: string | null; lang: "te" | "kn"; words: Word[]; days: Day[]; categories: Record<string, string> }

export function GamesAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-games"], queryFn: () => request<Data>("/admin/games", auth) });
  const act = useAct([["admin-games"], ["padham"], ["sections"]]);
  const [w, setW] = useState({ text: "", emoji: "", meaning_en: "", category: "veg" });
  const d = q.data;
  if (!d) return <p className="muted">…</p>;
  const shown = d.words.filter((x) => !x.hidden).length;
  return (
    <>
      <p className="muted">{ta("Padham is a daily word game: everyone in the town gets the same word, as an emoji clue and shuffled letters. Read the word list below and hide any word that is wrong or unsuitable; add local words if you like. Then an admin switches it on. The word of the day is picked automatically.")}</p>
      <div className="panel" style={{ marginBottom: 16 }}>
        <p style={{ marginTop: 0 }}><strong>{d.on ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Not shown yet")}`}</strong>
          {d.on && <span className="small muted"> · {d.checked_by} ({d.on_since}) · <a href="/play" target="_blank" rel="noreferrer">/play ↗</a></span>}</p>
        {isAdmin && (d.on
          ? <button type="button" className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request("/admin/games", { ...auth, method: "PUT", body: { on: false } }))}>{ta("Hide it")}</button>
          : <button type="button" className="btn btn-small" disabled={act.isPending || shown < 10}
              onClick={() => confirm(ta("Read every word in the list and they are all right? Switch the game on?")) && act.mutate(() => request("/admin/games", { ...auth, method: "PUT", body: { on: true } }))}>
              {ta("Every word checked: switch it on")}</button>)}
        {!isAdmin && !d.on && <p className="small muted" style={{ marginBottom: 0 }}>{ta("Tell an admin when you have read the whole list.")}</p>}
        <ErrorLine error={act.error} />
      </div>
      {d.days.length > 0 && (
        <>
          <h3>{ta("Recent days")}</h3>
          <table className="admin-table"><thead><tr><th>#</th><th>{ta("Date")}</th><th>{ta("Word")}</th><th>{ta("Players")}</th><th>{ta("Typical time")}</th></tr></thead>
            <tbody>{d.days.map((x) => <tr key={x.day}><td>{x.number}</td><td>{x.day}</td><td>{x.emoji} {x.text}</td><td>{x.players}</td><td>{x.median_seconds != null ? `${x.median_seconds}s` : "—"}</td></tr>)}</tbody></table>
        </>)}
      <h3>{ta("Words")} <span className="small muted">({shown})</span></h3>
      <table className="admin-table"><thead><tr><th>{ta("Clue")}</th><th>{ta("Word")}</th><th>{ta("Meaning")}</th><th>{ta("Category")}</th><th></th></tr></thead>
        <tbody>{d.words.map((x) => (
          <tr key={x.text} style={x.hidden ? { opacity: 0.5 } : undefined}>
            <td style={{ fontSize: "1.4rem" }}>{x.emoji}</td><td><strong>{x.text}</strong>{x.added && <span className="small muted"> · {ta("added")}</span>}</td>
            <td>{x.meaning_en}</td><td>{d.categories[x.category] ?? x.category}</td>
            <td><button type="button" className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request("/admin/games/words/hidden", { ...auth, method: "PUT", body: { text: x.text, hidden: !x.hidden } }))}>
              {x.hidden ? ta("Show") : x.added ? ta("Remove") : ta("Hide")}</button></td>
          </tr>))}</tbody></table>
      <h3>{ta("Add a word")}</h3>
      <form className="btn-row" style={{ alignItems: "flex-end", flexWrap: "wrap" }} onSubmit={(e) => {
        e.preventDefault();
        act.mutate(() => request("/admin/games/words", { ...auth, method: "POST", body: w }), { onSuccess: () => setW({ ...w, text: "", emoji: "", meaning_en: "" }) });
      }}>
        <div className="field" style={{ margin: 0 }}><label htmlFor="g-text">{d.lang === "kn" ? ta("Word in Kannada") : ta("Word in Telugu")}</label>
          <input id="g-text" className="input" required value={w.text} onChange={(e) => setW({ ...w, text: e.target.value })} /></div>
        <div className="field" style={{ margin: 0, width: 90 }}><label htmlFor="g-emoji">{ta("Emoji clue")}</label>
          <input id="g-emoji" className="input" required maxLength={16} value={w.emoji} onChange={(e) => setW({ ...w, emoji: e.target.value })} data-no-script="1" /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor="g-mean">{ta("Meaning in English")}</label>
          <input id="g-mean" className="input" required value={w.meaning_en} onChange={(e) => setW({ ...w, meaning_en: e.target.value })} data-no-script="1" /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor="g-cat">{ta("Category")}</label>
          <select id="g-cat" className="input" value={w.category} onChange={(e) => setW({ ...w, category: e.target.value })}>
            {Object.entries(d.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <button className="btn btn-small" disabled={act.isPending}>{ta("Add")}</button>
      </form>
    </>);
}
