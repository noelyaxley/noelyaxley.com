import Link from "next/link";
import Image from "next/image";

import { JsonLd } from "@/components/json-ld";
import { PageFrame, PageHero } from "@/components/page-frame";
import { ProjectStage } from "@/components/studio-story-media";
import { PROJECTS, SERVICE_LINKS } from "@/lib/site";
import { absoluteUrl, breadcrumbNode, businessNode, graph, pageMetadata, PERSON_ID } from "@/lib/seo";
import { UPSCALE_PM, WORK_DETAILS } from "@/lib/work";

const path = "/work";
const title = "Selected work and case studies | AI Creative by Noel Yaxley";
const description =
  "Platforms Noel Yaxley has built: UpScale.Build, Surply, Turnz, AgeLab and Nanify. What each one does, what he built for it and where it stands.";

export const metadata = pageMetadata({ path, title, description });

const entries = WORK_DETAILS.map((detail) => {
  const project = PROJECTS.find((item) => item.name === detail.project);
  if (!project) throw new Error(`Unknown project ${detail.project}`);
  return { ...detail, ...project };
});

export default function WorkPage() {
  return (
    <PageFrame promptTitle="Have something similar in mind?">
      <JsonLd
        data={graph(
          {
            "@type": "CollectionPage",
            "@id": `${absoluteUrl(path)}#page`,
            url: absoluteUrl(path),
            name: title,
            description,
            about: { "@id": PERSON_ID },
            mainEntity: {
              "@type": "ItemList",
              itemListElement: entries.map((entry, index) => ({
                "@type": "ListItem",
                position: index + 1,
                item: {
                  "@type": "CreativeWork",
                  name: entry.name,
                  url: entry.url,
                  description: entry.whatItIs,
                  creator: { "@id": PERSON_ID },
                },
              })),
            },
          },
          businessNode(),
          breadcrumbNode([{ name: "Work", path }]),
        )}
      />

      <PageHero
        eyebrow="Selected work"
        title="Websites, software and platforms I’ve built."
        lead={
          <p>
            Each of these is a live product or one in development. For each, here is what it
            does, what I built and where it stands.
          </p>
        }
      />

      <section className="section shell" aria-label="Projects">
        <div className="work-entries">
          {entries.map((entry) => (
            <article className="lead-project work-entry" id={entry.id} key={entry.id}>
              <div className="lead-project-media">
                <ProjectStage screens={entry.screens} />
              </div>
              <div className="lead-project-copy">
                <div className="project-meta">
                  <p className="project-index">{entry.index}</p>
                  <p className="mono-label">{entry.label}</p>
                </div>
                <h2>{entry.name}</h2>
                <dl className="work-facts">
                  <dt>What it is</dt>
                  <dd>{entry.whatItIs}</dd>
                  <dt>What I built</dt>
                  <dd>{entry.built}</dd>
                  <dt>Status</dt>
                  <dd>{entry.status}</dd>
                </dl>
                <div className="project-links">
                  <a className="project-link" href={entry.url} target="_blank" rel="noreferrer">
                    {entry.linkLabel} <span aria-hidden="true">↗</span>
                  </a>
                  {entry.caseStudyUrl ? (
                    <Link className="project-link" href={entry.caseStudyUrl}>
                      Read the case study <span aria-hidden="true">→</span>
                    </Link>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="testimonial-grid">
          {entries.map((entry) =>
            entry.testimonial ? (
              <figure className="lead-testimonial" key={entry.testimonial.id}>
                <p className="mono-label">{entry.name}</p>
                <blockquote>“{entry.testimonial.quote}”</blockquote>
                <figcaption>
                  <span
                    className={
                      entry.testimonial.photoVariant === "imaginelle"
                        ? "testimonial-portrait testimonial-portrait--imaginelle"
                        : "testimonial-portrait"
                    }
                  >
                    <Image
                      src={entry.testimonial.photo}
                      alt=""
                      width={entry.testimonial.photoVariant === "imaginelle" ? 1000 : 72}
                      height={entry.testimonial.photoVariant === "imaginelle" ? 665 : 72}
                      sizes={entry.testimonial.photoVariant === "imaginelle" ? "286px" : undefined}
                    />
                  </span>
                  <span>
                    <strong>{entry.testimonial.name}</strong>
                    {entry.testimonial.role}
                  </span>
                </figcaption>
              </figure>
            ) : null,
          )}
        </div>
      </section>

      <section className="section process-section" aria-labelledby="practice-title">
        <div className="shell page-columns">
          <div className="section-heading">
            <p className="mono-label">{UPSCALE_PM.label}</p>
            <h2 id="practice-title">{UPSCALE_PM.name}</h2>
          </div>
          <div className="work-practice" id={UPSCALE_PM.id}>
            <p>{UPSCALE_PM.whatItIs}</p>
            <p>{UPSCALE_PM.role}</p>
            <a className="project-link" href={UPSCALE_PM.url} target="_blank" rel="noreferrer">
              {UPSCALE_PM.linkLabel} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      <section className="section shell" aria-labelledby="services-title">
        <div className="section-heading">
          <p className="mono-label">Services</p>
          <h2 id="services-title">Need something like this built?</h2>
        </div>
        <ul className="link-list">
          {SERVICE_LINKS.map((link) => (
            <li key={link.href}>
              <Link className="text-link" href={link.href}>
                {link.label} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
          <li>
            <Link className="text-link" href="/work/idea-to-working-project">
              From an idea to a working project <span aria-hidden="true">→</span>
            </Link>
          </li>
          <li>
            <Link className="text-link" href="/about">
              About Noel <span aria-hidden="true">→</span>
            </Link>
          </li>
        </ul>
      </section>
    </PageFrame>
  );
}
