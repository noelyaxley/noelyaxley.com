import Link from "next/link";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { PHONE_DISPLAY, PHONE_HREF } from "@/lib/site";

/** Header, footer and closing prompt shared by pages other than the homepage. */
export function PageFrame({
  children,
  promptTitle = "Ready to talk about your project?",
}: {
  children: React.ReactNode;
  promptTitle?: string;
}) {
  return (
    <div id="top" className="site-frame">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Navigation onHome={false} />
      <main id="main-content" tabIndex={-1}>
        {children}
        <section className="contact-prompt" aria-label={promptTitle}>
          <div className="shell contact-prompt-inner">
            <h2>{promptTitle}</h2>
            <div className="contact-prompt-actions">
              <Link className="button" href="/#brief">
                Start a brief
              </Link>
              <a className="text-link" href={PHONE_HREF}>
                Call {PHONE_DISPLAY}
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

/** Page opening: eyebrow, the page's single h1, a lead paragraph and optional actions. */
export function PageHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="page-hero" aria-labelledby="page-title">
      <div className="shell">
        <p className="mono-label">{eyebrow}</p>
        <h1 id="page-title">{title}</h1>
        <div className="page-lead">{lead}</div>
        {children}
      </div>
    </section>
  );
}
