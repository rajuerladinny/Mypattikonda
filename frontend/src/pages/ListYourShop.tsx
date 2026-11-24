import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useTitle } from "../util";

export function ListYourShop() {
  useTitle("List your shop");
  const navigate = useNavigate();
  const cats = useQuery({ queryKey: ["categories", "shops"], queryFn: () => api.categories("shops") });
  const [f, setF] = useState({
    owner_name: "", owner_phone: "", owner_email: "", shop_name_en: "", shop_name_te: "", category_slug: "",
    landmark: "", address: "", phone: "", whatsapp: "", summary: "", hours: "", offerings: "", website: "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: api.apply,
    onSuccess: (d) => navigate(`/list-your-shop/preview/${d.preview_token}`),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate({
      ...f,
      owner_email: f.owner_email || null,
      shop_name_te: f.shop_name_te || null,
      hours: f.hours.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const [label, ...rest] = l.split(":");
        return { label: label.trim(), value: rest.join(":").trim() || "—" };
      }),
      offerings: f.offerings.split("\n").map((l) => l.trim()).filter(Boolean).map((title) => ({ title, items: [] })),
    });
  };

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to="/shops">Shop Listings</Link> / List your shop</nav>
      <h1>List your shop</h1>
      <div className="split" style={{ alignItems: "start" }}>
        <form className="form" onSubmit={submit}>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 16 }}>
            <legend><h2 style={{ fontSize: "1.25rem" }}>Your shop</h2></legend>
            <Field id="shop_name_en" label="Shop name (English)" value={f.shop_name_en} onChange={set("shop_name_en")} required />
            <Field id="shop_name_te" label="Shop name (Telugu)" value={f.shop_name_te} onChange={set("shop_name_te")} lang="te" optional />
            <div className="field">
              <label htmlFor="category_slug">Shop type</label>
              <select id="category_slug" value={f.category_slug} onChange={set("category_slug")} required>
                <option value="">Choose…</option>
                {cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name_en}</option>)}
              </select>
            </div>
            <Field id="landmark" label="Nearby landmark" help="e.g. Near Ambedkar Circle" value={f.landmark} onChange={set("landmark")} required />
            <Field id="address" label="Address" value={f.address} onChange={set("address")} optional />
            <Field id="phone" label="Shop phone for customers" value={f.phone} onChange={set("phone")} type="tel" optional />
            <Field id="whatsapp" label="Shop WhatsApp number" value={f.whatsapp} onChange={set("whatsapp")} type="tel" optional />
            <Field id="summary" label="One line about your shop" value={f.summary} onChange={set("summary")} optional />
            <div className="field">
              <label htmlFor="hours">Opening hours <span className="muted">(optional)</span></label>
              <p className="help">One line each, e.g. “Mon–Sat: 9:30 am – 8:30 pm”.</p>
              <textarea id="hours" value={f.hours} onChange={set("hours")} style={{ minHeight: 96 }} />
            </div>
            <div className="field">
              <label htmlFor="offerings">What you sell <span className="muted">(optional)</span></label>
              <p className="help">One per line, e.g. “Cotton sarees”, “Handsets”, “Repairs”.</p>
              <textarea id="offerings" value={f.offerings} onChange={set("offerings")} style={{ minHeight: 96 }} />
            </div>
          </fieldset>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 16 }}>
            <legend><h2 style={{ fontSize: "1.25rem" }}>About you (private)</h2></legend>
            <p className="help">Editors use these to verify the listing. They’re never shown on your page.</p>
            <Field id="owner_name" label="Your name" value={f.owner_name} onChange={set("owner_name")} required autoComplete="name" />
            <Field id="owner_phone" label="Your phone" value={f.owner_phone} onChange={set("owner_phone")} type="tel" required autoComplete="tel" />
            <Field id="owner_email" label="Your email" value={f.owner_email} onChange={set("owner_email")} type="email" optional autoComplete="email" />
          </fieldset>
          <div className="hp" aria-hidden="true"><label>Leave empty <input tabIndex={-1} value={f.website} onChange={set("website")} /></label></div>
          {m.isError && <p className="error-box" role="alert">{m.error.message}</p>}
          <div><button className="btn" type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save and preview my page"}</button></div>
        </form>
        <aside className="panel panel-mist">
          <h2 style={{ fontSize: "1.25rem" }}>How it works</h2>
          <ol style={{ paddingLeft: 20 }}>
            <li>Send your details and preview a private draft.</li>
            <li>An editor checks your business contact and photo permissions.</li>
            <li>Approve the draft and pay. We publish it and send you the link and renewal date.</li>
          </ol>
          <p><strong>Pilot offer:</strong> ₹499 for 12 months — setup, up to five approved photos, your own link, category placement and corrections to hours or contact details. Renewal is optional.</p>
          <p className="small muted">Paying doesn’t add a “checked” label; that comes only from an editor’s review.</p>
          <Link to="/shops/demo/">See the demo shop</Link>
        </aside>
      </div>
    </div>
  );
}

function Field(props: {
  id: string; label: string; value: string; onChange: (e: { target: { value: string } }) => void;
  required?: boolean; optional?: boolean; help?: string; type?: string; lang?: string; autoComplete?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label} {props.optional && <span className="muted">(optional)</span>}</label>
      {props.help && <p className="help" id={`${props.id}-help`}>{props.help}</p>}
      <input id={props.id} className="input" type={props.type ?? "text"} value={props.value} onChange={props.onChange}
        required={props.required} lang={props.lang} autoComplete={props.autoComplete}
        aria-describedby={props.help ? `${props.id}-help` : undefined} />
    </div>
  );
}
