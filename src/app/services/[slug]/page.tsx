import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/json-ld";
import { PageFrame, PageHero } from "@/components/page-frame";
import { PROCESS } from "@/components/studio-home";
import { ALL_SERVICES, getService } from "@/lib/services";
import { breadcrumbNode, businessNode, graph, pageMetadata, serviceNode } from "@/lib/seo";

type ServicePageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

/** Lower-cases a name's first word for use mid-sentence, leaving acronyms such as "AI" alone. */
function inSentence(name: string) {
  return /^[A-Z]{2}/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

export function generateStaticParams() {
  return ALL_SERVICES.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const service = getService((await params).slug);
  if (!service) return {};
  return pageMetadata({
    path: `/services/${service.slug}`,
    title: service.title,
    description: service.description,
  });
}

export default async function ServicePage({ params }: ServicePageProps) {
  const service = getService((await params).slug);
  if (!service) notFound();

  const path = `/services/${service.slug}`;
  const otherServices = ALL_SERVICES.filter((item) => item.slug !== service.slug);

  return (
    <PageFrame>
      <JsonLd
        data={graph(
          serviceNode({
            path,
            name: service.name,
            serviceType: service.serviceType,
            description: service.description,
          }),
          businessNode(),
          breadcrumbNode([{ name: service.name, path }]),
        )}
      />

      <PageHero eyebrow={service.eyebrow} title={service.h1} lead={<p>{service.lead}</p>}>
        <p className="page-note">Fixed price, written scope, 50% to start and 50% on acceptance.</p>
        <div className="page-actions">
          <Link className="button" href="/#brief">
            Start a project brief
          </Link>
          <Link className="text-link" href="/work">
            See the work <span aria-hidden="true">→</span>
          </Link>
        </div>
      </PageHero>

      <section className="section shell" aria-labelledby="jobs-title">
        <div className="page-columns">
          <div className="section-heading">
            <p className="mono-label">Where it helps</p>
            <h2 id="jobs-title">{service.jobsTitle}</h2>
            <p className="page-columns-intro">{service.jobsIntro}</p>
          </div>
          <ul className="check-list">
            {service.jobs.map((job) => (
              <li key={job.title}>
                <h3>{job.title}</h3>
                <p>{job.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section process-section" aria-labelledby="approach-title">
        <div className="shell">
          <div className="section-heading">
            <p className="mono-label">Approach</p>
            <h2 id="approach-title">{service.approachTitle}</h2>
          </div>
          <div className="option-grid option-grid--four">
            {service.approach.map((item) => (
              <article className="option-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section shell" aria-labelledby="milestone-title">
        <div className="section-heading">
          <p className="mono-label">The first milestone</p>
          <h2 id="milestone-title">From brief to handover, with a fixed price.</h2>
        </div>
        <ol className="process-track">
          {PROCESS.map((item) => (
            <li key={item.step}>
              <span className="process-step">{item.step}</span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section related-section" aria-labelledby="related-title">
        <div className="shell">
          <div className="section-heading">
            <p className="mono-label">Related work</p>
            <h2 id="related-title">Things I’ve built that are close to this.</h2>
          </div>
          <div className={service.related.length === 4 ? "option-grid option-grid--four" : "option-grid"}>
            {service.related.map((item) => (
              <article className="option-card" key={item.name}>
                <h3>{item.name}</h3>
                <p>{item.body}</p>
                <Link className="project-link service-card-link" href={item.href}>
                  {item.linkLabel ?? (item.href.startsWith("/work/") ? "Read the case study" : "See it on the work page")}{" "}
                  <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section questions-section" aria-labelledby="questions-title">
        <div className="shell questions-grid">
          <div>
            <p className="mono-label">Common questions</p>
            <h2 id="questions-title">Before you send a brief.</h2>
            <p>
              Also see{" "}
              {otherServices.map((item, index) => (
                <span key={item.slug}>
                  {index === 0 ? null : index === otherServices.length - 1 ? " and " : ", "}
                  <Link href={`/services/${item.slug}`}>{inSentence(item.name)}</Link>
                </span>
              ))}
              .
            </p>
          </div>
          <div className="faq-list">
            {service.questions.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </PageFrame>
  );
}
