import {
  BRAND_NAME,
  CONTACT_EMAIL,
  INSTAGRAM_URL,
  LINKEDIN_URL,
  PAGE_LINKS,
  PHONE_DISPLAY,
  PHONE_HREF,
} from "@/lib/site";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-grid">
        <div>
          <p className="mono-label footer-kicker">{BRAND_NAME} / Sydney</p>
          <p className="footer-statement">
            Build the right thing.<br />
            Leave it ready to run.
          </p>
        </div>
        <div className="footer-links" aria-label="Contact and social links">
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
          <a href={LINKEDIN_URL} target="_blank" rel="noreferrer">
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
          <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
            Instagram <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="footer-note">
          <p>
            Project terms, ownership, third-party costs and support boundaries are
            agreed in writing before work starts.
          </p>
          <p>&copy; {new Date().getFullYear()} {BRAND_NAME}</p>
        </div>
      </div>
      <nav className="shell footer-pages" aria-label="Work, services and about">
        {PAGE_LINKS.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
      </nav>
    </footer>
  );
}
