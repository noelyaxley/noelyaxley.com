import { NAVIGATION, PHONE_DISPLAY, PHONE_HREF } from "@/lib/site";
import { Wordmark } from "@/components/wordmark";

export function Navigation() {
  return (
    <header className="site-header">
      <div className="shell nav-shell">
        <Wordmark className="wordmark" href="#top" />
        <nav className="primary-nav" aria-label="Main navigation">
          {NAVIGATION.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="nav-actions">
          <a className="nav-call" href={PHONE_HREF} aria-label={`Call ${PHONE_DISPLAY}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
            <span>{PHONE_DISPLAY}</span>
          </a>
          <a className="button button-small" href="#brief">
            Start a brief
          </a>
        </div>
      </div>
    </header>
  );
}
