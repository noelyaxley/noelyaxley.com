import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Footer } from "@/components/footer";
import { JsonLd } from "@/components/json-ld";
import { Wordmark } from "@/components/wordmark";
import styles from "@/app/work/surply/surply.module.css";
import extra from "@/components/case-study.module.css";
import type { CaseStudy } from "@/lib/case-studies";
import { PROJECTS } from "@/lib/site";
import { absoluteUrl, breadcrumbNode, businessNode, graph, pageMetadata, PERSON_ID, WEBSITE_ID } from "@/lib/seo";

const workPath = (study: CaseStudy) => `/work/${study.slug}`;

export function caseStudyMetadata(study: CaseStudy): Metadata {
  return pageMetadata({ path: workPath(study), title: study.title, description: study.description, type: "article" });
}

/** A case study on the /work/surply layout: hero with project card, the problem, the product, the stack and where it stands. */
export function CaseStudyPage({ study }: { study: CaseStudy }) {
  const path = workPath(study);
  const testimonial = PROJECTS.find((project) => project.name === study.project)?.testimonial;
  const id = study.slug;

  return (
    <div className={styles.page}>
      <JsonLd
        data={graph(
          {
            "@type": "WebPage",
            "@id": `${absoluteUrl(path)}#page`,
            url: absoluteUrl(path),
            name: study.title,
            description: study.description,
            isPartOf: { "@id": WEBSITE_ID },
            author: { "@id": PERSON_ID },
            about: {
              "@type": "CreativeWork",
              name: study.project,
              url: study.siteUrl,
              creator: { "@id": PERSON_ID },
            },
          },
          businessNode(),
          breadcrumbNode([
            { name: "Work", path: "/work" },
            { name: study.project, path },
          ]),
        )}
      />
      <a className={styles.skipLink} href="#case-study">Skip to case study</a>
      <header className={styles.header}>
        <div className={styles.shell}>
          <Wordmark className={styles.wordmark} href="/" />
          <nav className={styles.nav} aria-label="Case study navigation">
            <Link href="/work">Selected work</Link>
            <Link href="/start">Start a project</Link>
          </nav>
        </div>
      </header>

      <main id="case-study" tabIndex={-1}>
        <section className={`${styles.shell} ${styles.hero}`} aria-labelledby={`${id}-title`}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{study.eyebrow}</p>
            <h1 id={`${id}-title`}>{study.h1}</h1>
            <p className={styles.lead}>{study.lead}</p>
            <div className={styles.heroActions}>
              <a className={styles.primaryAction} href={study.siteUrl} target="_blank" rel="noreferrer">{study.siteLabel} <span aria-hidden="true">↗</span></a>
              <Link className={styles.secondaryAction} href="/start">Discuss a similar project <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <aside className={styles.projectCard} aria-label={`${study.project} project details`}>
            <dl>
              {study.facts.map((fact) => (
                <div key={fact.term}><dt>{fact.term}</dt><dd>{fact.detail}</dd></div>
              ))}
            </dl>
          </aside>
        </section>

        <section className={styles.challenge} aria-labelledby="challenge-title">
          <div className={styles.shell}>
            <div className={styles.sectionHeading}><p className={styles.eyebrow}>The job to be done</p><h2 id="challenge-title">{study.challenge.title}</h2></div>
            <div className={styles.challengeCopy}>
              {study.challenge.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </div>
        </section>

        {testimonial ? (
          <section className={`${styles.shell} ${styles.quoteSection}`} aria-labelledby="client-title">
            <div className={styles.quoteCopy}>
              <p className={styles.eyebrow}>From the client</p>
              <blockquote id="client-title">“{testimonial.quote}”</blockquote>
              <div className={styles.attribution}>
                <span className={extra.clientPortrait}>
                  <Image src={testimonial.photo} alt="" width={128} height={128} sizes="64px" />
                </span>
                <p><strong>{testimonial.name}</strong>{testimonial.role}</p>
              </div>
            </div>
          </section>
        ) : null}

        <section className={`${styles.shell} ${styles.productSection}`} aria-labelledby="product-title">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>The product</p><h2 id="product-title">{study.product.title}</h2></div>
          <p className={styles.productIntro}>{study.product.intro}</p>
          {study.product.screens ? (
            <div className={styles.screenStack}>
              {study.product.screens.map((screen) => (
                <figure className={styles.screen} key={screen.src}>
                  <div className={screen.portrait ? `${styles.screenImage} ${extra.portraitImage}` : styles.screenImage}>
                    <Image src={screen.src} alt={screen.alt} width={screen.width} height={screen.height} sizes={screen.portrait ? "340px" : "(max-width: 760px) 100vw, 68vw"} />
                  </div>
                  <figcaption><p className={styles.screenEyebrow}>{screen.eyebrow}</p><h3>{screen.title}</h3><p>{screen.body}</p></figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          {study.product.steps ? (
            <ol className={extra.steps}>
              {study.product.steps.map((step) => (
                <li key={step.title}><h3>{step.title}</h3><p>{step.body}</p></li>
              ))}
            </ol>
          ) : null}
          {study.product.note ? <p className={styles.screenNote}>{study.product.note}</p> : null}
        </section>

        <section className={styles.challenge} aria-labelledby="stack-title">
          <div className={styles.shell}>
            <div className={styles.sectionHeading}><p className={styles.eyebrow}>The stack</p><h2 id="stack-title">{study.stack.title}</h2></div>
            <p className={extra.stackIntro}>{study.stack.intro}</p>
            <dl className={extra.stackList}>
              {study.stack.items.map((item) => (
                <div key={item.name}><dt>{item.name}</dt><dd>{item.detail}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section className={styles.outcome} aria-labelledby="outcome-title">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Where it stands</p>
            <div className={styles.outcomeGrid}>
              <h2 id="outcome-title">{study.outcome.title}</h2>
              <div>
                {study.outcome.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                <Link className={styles.outcomeAction} href="/start">Discuss a similar project <span aria-hidden="true">→</span></Link>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.shell} ${extra.related}`} aria-labelledby="related-title">
          <h2 id="related-title" className={styles.eyebrow}>Related services and work</h2>
          <ul className={extra.relatedLinks}>
            {study.related.map((link) => (
              <li key={link.href}><Link href={link.href}>{link.label} <span aria-hidden="true">→</span></Link></li>
            ))}
            <li><Link href="/work">All work <span aria-hidden="true">→</span></Link></li>
          </ul>
        </section>
      </main>
      <Footer />
    </div>
  );
}
