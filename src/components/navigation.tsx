import { NAVIGATION } from "@/lib/site";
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
        <a className="button button-small" href="#brief">
          Start a brief
        </a>
      </div>
    </header>
  );
}
