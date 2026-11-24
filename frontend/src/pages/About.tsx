import { Link } from "react-router-dom";
import { useTitle } from "../util";

export function About() {
  useTitle("About Us");
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> / About Us</nav>
      <h1>About Pattikonda Local</h1>
      <p style={{ fontSize: "1.125rem" }}>
        A community guide to shops, schools, cinemas and bus routes in Pattikonda
        (<span lang="te">పత్తికొండ</span>), Kurnool district, Andhra Pradesh.
      </p>
      <h2>Who maintains it</h2>
      <p>A small team of local volunteers and editors. Editors review every listing and every suggestion before anything is published.</p>
      <h2>Area covered</h2>
      <p>Pattikonda town and the roads leading into it. Nearby villages are added when residents suggest places and an editor can check them.</p>
      <h2>How listings are checked</h2>
      <ul>
        <li>An editor confirms each listing against a local source — a visit, a phone call to the business, or a public notice.</li>
        <li>Each page shows a <strong>last checked</strong> date. “Checked by editors” appears only after that review.</li>
        <li>Shop owners can pay for a maintained page. Payment never earns a “checked” label on its own.</li>
        <li>Photos appear only with the photographer’s recorded permission and credit.</li>
      </ul>
      <h2>How to contribute</h2>
      <div className="btn-row">
        <Link className="btn" to="/contact?type=new_listing">Suggest a listing</Link>
        <Link className="btn btn-secondary" to="/contact?type=correction">Correct a location</Link>
        <Link className="btn btn-secondary" to="/contact?type=photo">Offer a landmark photo</Link>
      </div>
    </div>
  );
}
