import { Link, Route, Routes } from "react-router";
import { HomepagePage } from "../homepage/HomepagePage";
import { EDITABLE_PAGES } from "./pages";
import { SitePageEditor } from "./SitePageEditor";

/** Admin Pages: the list of editable site pages (Homepage pinned first), and each page's editor. */
export function SitePagesPage() {
  return (
    <Routes>
      <Route index element={<PageList />} />
      <Route path="homepage" element={<HomepagePage />} />
      <Route path=":slug" element={<SitePageEditor />} />
    </Routes>
  );
}

function PageList() {
  return (
    <section className="kc-site-page">
      <h1>Pages</h1>
      <ul className="kc-site-page__list">
        <li>
          <Link to="/pages/homepage" className="kc-site-page__link">
            <strong>Homepage</strong>
            <span>The order and visibility of the sections on the home page.</span>
          </Link>
        </li>
        {EDITABLE_PAGES.map((p) => (
          <li key={p.slug}>
            <Link to={`/pages/${p.slug}`} className="kc-site-page__link">
              <strong>{p.title}</strong>
              <span>{p.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
