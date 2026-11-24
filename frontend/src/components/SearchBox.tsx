import { useEffect, useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

export function SearchBox({ initial = "", autoFocus = false }: { initial?: string; autoFocus?: boolean }) {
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
      <label htmlFor={id}>Find a shop, place or bus route</label>
      <div className="search-row">
        <input
          id={id}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. near Ambedkar Circle, పత్తికొండ, Kurnool bus"
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={autoFocus}
          aria-describedby={`${id}-hint`}
        />
        <button className="btn" type="submit">Search</button>
      </div>
      <p className="hint" id={`${id}-hint`}>Search in English or Telugu, by name or nearby landmark.</p>
    </form>
  );
}
