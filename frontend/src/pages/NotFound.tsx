import { Link } from "react-router-dom";
import { SearchBox } from "../components/SearchBox";
import { useTitle } from "../util";

export function NotFound({ what = "page" }: { what?: string }) {
  useTitle("Not found");
  return (
    <div className="wrap" style={{ paddingTop: 48 }}>
      <h1>We couldn’t find that {what}</h1>
      <p>It may have moved or not be published yet. Try searching, or <Link to="/contact?type=new_listing">suggest it</Link>.</p>
      <SearchBox />
    </div>
  );
}
