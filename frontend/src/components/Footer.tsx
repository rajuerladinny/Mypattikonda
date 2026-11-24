import { Link } from "react-router-dom";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div>
          <p className="footer-brand"><Logo size={28} /> <strong>Pattikonda</strong> <span lang="te" className="te">పత్తికొండ</span></p>
          <p className="small muted" style={{ margin: 0 }}>A community guide to shops, schools, cinemas and buses.</p>
        </div>
        <nav aria-label="Footer">
          <ul>
            <li><Link to="/education">Education</Link></li>
            <li><Link to="/cinemas">Movies</Link></li>
            <li><Link to="/buses">Buses</Link></li>
            <li><Link to="/list-your-shop">List your shop</Link></li>
            <li><Link to="/contact?type=correction">Report a change</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
