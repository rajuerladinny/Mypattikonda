import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useTitle } from "../util";

const KINDS = [
  { value: "new_listing", label: "Suggest a listing" },
  { value: "correction", label: "Correct a location or detail" },
  { value: "photo", label: "Offer a landmark photo" },
  { value: "other", label: "Something else" },
];

export function Contact() {
  useTitle("Contact Us");
  const [params] = useSearchParams();
  const initialKind = KINDS.some((k) => k.value === params.get("type")) ? params.get("type")! : "new_listing";
  const place = params.get("place") ?? undefined;
  const oldPhoto = params.get("old") === "1";
  const history = params.get("topic") === "history";
  const [kind, setKind] = useState(initialKind);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [hp, setHp] = useState("");
  const [touched, setTouched] = useState(false);
  const m = useMutation({ mutationFn: api.submit });
  const tooShort = message.trim().length < 10;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (tooShort) return;
    m.mutate({ kind, place_slug: place, message, reply_contact: reply || undefined, website: hp || undefined });
  };

  if (m.isSuccess) {
    return (
      <div className="wrap" style={{ maxWidth: 640, paddingTop: 48 }}>
        <div className="success" role="status">
          <h1 style={{ fontSize: "1.75rem" }}>Thank you — we’ve saved your message</h1>
          <p>Your reference number:</p>
          <p className="ref">{m.data.reference}</p>
          <p>An editor will review it. Nothing changes on the site until it’s checked and approved.</p>
          <Link className="btn" to="/">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / Contact Us</nav>
      <h1>Contact us</h1>
      <p className="muted" style={{ maxWidth: 640 }}>Suggest a place, correct a location or offer a landmark photo. Editors read every message.</p>
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="field radio-group">
          <legend>What would you like to do?</legend>
          {KINDS.map((k) => (
            <label key={k.value} className="check">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} />
              {k.label}
            </label>
          ))}
        </fieldset>
        {place && <p className="small muted" style={{ margin: 0 }}>About listing: <strong>{place}</strong></p>}
        <div className="field">
          <label htmlFor="msg">Details</label>
          <p className="help" id="msg-help">
            {kind === "photo" && oldPhoto ? "What does the photo show, roughly when was it taken, and who took it or owns it? An editor will contact you to scan it, record your permission and agree the credit." :
              kind === "photo" ? "Describe the photo and where it was taken. An editor will contact you about sending it and recording permission." :
              history ? "What should we add or correct? Please name your source: a book, record, inscription, or the elder who told you." :
              kind === "correction" ? "What has changed? A nearby landmark helps — e.g. “moved to near Ambedkar Circle”." :
                "Name, what it is and a nearby landmark."}
          </p>
          <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)}
            aria-describedby={`msg-help${touched && tooShort ? " msg-err" : ""}`} aria-invalid={touched && tooShort} required />
          {touched && tooShort && <p className="field-error" id="msg-err">Please add a few more details (at least 10 characters).</p>}
        </div>
        <div className="field">
          <label htmlFor="reply">Phone or email for a reply <span className="muted">(optional)</span></label>
          <input id="reply" className="input" value={reply} onChange={(e) => setReply(e.target.value)} autoComplete="tel" />
          <p className="help">Only editors see this. It’s never published.</p>
        </div>
        <div className="hp" aria-hidden="true">
          <label>Leave empty <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label>
        </div>
        {m.isError && <p className="error-box" role="alert">Couldn’t save your message: {m.error.message}. Please try again.</p>}
        <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? "Sending…" : "Send to editors"}</button></div>
      </form>
    </div>
  );
}
