import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageFrame, PageHero } from "@/components/page-frame";
import { StudioPortrait } from "@/components/studio-story-media";
import { SERVICE_LINKS } from "@/lib/site";
import {
  absoluteUrl,
  breadcrumbNode,
  businessNode,
  graph,
  pageMetadata,
  PERSON_ID,
  personNode,
  websiteNode,
} from "@/lib/seo";

const path = "/about";
const title = "About Noel Yaxley | Websites, software and AI in Sydney";
const description =
  "Noel Yaxley is an architect and client-side project manager in Sydney who designs and builds websites, business software and AI automation as AI Creative.";

export const metadata = pageMetadata({ path, title, description, type: "profile" });

/* Facts below are stated on upscalepm.com.au/about/noel-yaxley, upscale.build/about and the Sydney Build speaker page. */
const BACKGROUND = [
  {
    term: "Architecture",
    detail:
      "Architect. Worked in Sydney architecture studios before moving into client-side project management.",
  },
  {
    term: "Qualifications",
    detail: "Master of Architecture. Master of Project Management.",
  },
  {
    term: "Project management",
    detail:
      "Founder and director of UpScale PM, a client-side project management practice for NSW registered clubs. Project manager and superintendent for Stage One of the Granville Diggers Club redevelopment.",
  },
  {
    term: "Software",
    detail:
      "Founder of UpScale.Build, project controls software that UpScale PM uses as its working record on its own projects.",
  },
  {
    term: "Speaking",
    detail:
      "Sydney Build 2026 workshop, “More Than Pokies: Redesigning the Club for the Next Generation”.",
  },
];

export default function AboutPage() {
  return (
    <PageFrame>
      <JsonLd
        data={graph(
          {
            "@type": "ProfilePage",
            "@id": `${absoluteUrl(path)}#page`,
            url: absoluteUrl(path),
            name: title,
            description,
            isPartOf: { "@id": `${absoluteUrl("/")}#website` },
            mainEntity: { "@id": PERSON_ID },
          },
          personNode({ withBackground: true }),
          businessNode(),
          websiteNode(),
          breadcrumbNode([{ name: "About Noel Yaxley", path }]),
        )}
      />

      <PageHero
        eyebrow="About / Noel Yaxley / Sydney"
        title="I’m Noel Yaxley. I design and build websites, software and AI automation in Sydney."
        lead={
          <>
            <p>
              AI Creative by Noel Yaxley is my practice for business websites, custom software
              and AI automation. I’m also an architect and run a client-side project
              management practice, so I’m used to turning a brief into something people
              can use, within a budget someone has agreed to.
            </p>
            <p>
              That shapes how I take on software work: one written milestone, a fixed price, an
              acceptance test we agree before I start, and a clear record of who owns what.
            </p>
          </>
        }
      >
        <div className="page-actions">
          <Link className="button" href="/#brief">
            Start a project brief
          </Link>
          <Link className="text-link" href="/work">
            See the work <span aria-hidden="true">→</span>
          </Link>
        </div>
      </PageHero>

      <section className="section shell" aria-labelledby="background-title">
        <div className="page-columns about-columns">
          <div>
            <StudioPortrait />
          </div>
          <div>
            <div className="section-heading">
              <p className="mono-label">Background</p>
              <h2 id="background-title">Architecture, project delivery and software.</h2>
            </div>
            <dl className="work-facts about-facts">
              {BACKGROUND.map((item) => (
                <div key={item.term}>
                  <dt>{item.term}</dt>
                  <dd>{item.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="about-links">
              More on my project management work at{" "}
              <a href="https://upscalepm.com.au/about/noel-yaxley">UpScale PM</a> and on{" "}
              <a href="https://upscale.build/about">UpScale.Build</a>.
            </p>
          </div>
        </div>
      </section>

      <section className="section process-section" aria-labelledby="services-title">
        <div className="shell">
          <div className="section-heading">
            <p className="mono-label">What I build</p>
            <h2 id="services-title">Where to start.</h2>
          </div>
          <ul className="link-list">
            {SERVICE_LINKS.map((link) => (
              <li key={link.href}>
                <Link className="text-link" href={link.href}>
                  {link.label} <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </PageFrame>
  );
}
