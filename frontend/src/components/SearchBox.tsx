import { useEffect, useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n";

export function SearchBox({ initial = "", autoFocus = false }: { initial?: string; autoFocus?: boolean }) {
  const { t } = useLang();
  const [q, setQ] = useState(initial);
  const id = useId();
  const navigate = useNavigate();
  useEffect(() => {
    setQ(initial);
  }, [initial]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
  };

  return (
    <form role="search" className="search" onSubmit={submit}>
      <label htmlFor={id}>{t("search.label")}</label>
      <div className="search-row">
        <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search.placeholder")}
          autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} aria-describedby={`${id}-hint`} />
        <button className="btn" type="submit">{t("search.button")}</button>
      </div>
      <p className="hint" id={`${id}-hint`}>{t("search.hint")}</p>
    </form>
  );
}
