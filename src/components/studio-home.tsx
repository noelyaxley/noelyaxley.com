import Image from "next/image";
import { BriefForm } from "@/components/brief-form";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { HeroReel, StudioStoryMedia } from "@/components/studio-story-media";
import { PROJECTS } from "@/lib/site";

const PROCESS = [
  {
    step: "01",
    title: "Brief",
    body: "Name the useful result, who it helps and what proves it works.",
  },
  {
    step: "02",
    title: "Written milestone",
    body: "See the scope, exclusions, fixed quote and acceptance test before deciding.",
  },
  {
    step: "03",
    title: "Start / 50%",
    body: "Accept the quote. The commencement payment reserves the milestone.",
  },
  {
    step: "04",
    title: "Build + demonstrate",
    body: "I design, build and test the agreed result against the written criteria.",
  },
  {
    step: "05",
    title: "Accept / final 50%",
    body: "Explicit acceptance comes before the final payment and handover.",
  },
];

const WORKING_OPTIONS = [
  {
    marker: "Start here",
    title: "Fixed milestone",
    body: "One objective, fixed quote and written acceptance test. 50% starts the work; 50% follows explicit acceptance.",
    note: "Best for a first engagement or a clearly bounded result.",
  },
  {
    marker: "Optional continuation",
    title: "Prepaid weekly development",
    body: "For the next useful pieces, we agree the weekly amount and delivery allocation in writing.",
    note: "No open-ended public subscription. The amount and pace are agreed in writing first.",
  },
  {
    marker: "Separate plan",
    title: "Care",
    body: "Routine checks, triage and small fixes can sit in a written monthly allowance.",
    note: "Care is optional and does not imply 24/7 support.",
  },
];

export function StudioHome() {
  const [leadProject, ...otherProjects] = PROJECTS;

  return (
    <div id="top" className="site-frame">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Navigation />

      <main id="main-content" tabIndex={-1}>
        <section className="cinema-hero" aria-labelledby="hero-title">
          <HeroReel />
          <div className="cinema-hero-scrim" aria-hidden="true" />
          <div className="shell cinema-hero-copy">
            <h1 id="hero-title">
              Websites, client portals and software built around your business.
            </h1>
            <p className="hero-lead">
              If your team retypes bookings, chases documents by email or loses
              customers at checkout, I build a simpler way to get that job done. I
              also help founders make an existing product work better.
            </p>
            <p className="hero-price-note">
              Fixed price, written scope, 50% to start and 50% on acceptance.
            </p>
            <div className="hero-actions">
              <a className="button" href="#brief">
                Start a project brief
              </a>
              <a className="text-link" href="#work">
                See selected work <span aria-hidden="true">↓</span>
              </a>
            </div>
          </div>
        </section>

        <div className="status-rail" aria-label="How an engagement is controlled">
          <div className="shell status-rail-grid">
            <span className="mono-label">One job / one owner / one acceptance test</span>
            <span>Brief</span>
            <i aria-hidden="true">→</i>
            <span>Build</span>
            <i aria-hidden="true">→</i>
            <span className="highlight">Accept</span>
          </div>
        </div>

        <section id="work" className="section shell" aria-labelledby="work-title">
          <div className="section-heading heading-split">
            <div>
              <p className="mono-label">Selected work</p>
              <h2 id="work-title">Websites and software I’ve built.</h2>
            </div>
            <p>
              Explore delivered work across project reporting, a B2B marketplace,
              booking coordination and a custom Shopify product.
            </p>
          </div>

          <article className="lead-project">
            <div className="lead-project-media">
              <StudioStoryMedia />
            </div>
            <div className="lead-project-copy">
              <p className="project-index">{leadProject.index}</p>
              <p className="mono-label">{leadProject.label}</p>
              <h3>{leadProject.name}</h3>
              <p className="project-description">{leadProject.description}</p>
              <p className="proof-note">{leadProject.proof}</p>
              <a
                className="project-link"
                href={leadProject.url}
                target="_blank"
                rel="noreferrer"
              >
                Visit UpScale.Build <span aria-hidden="true">↗</span>
              </a>
            </div>
            <figure id="upscale-build-testimonial" className="lead-testimonial">
              <blockquote>
                “We used UpScale.Build to share documents and track project activity in one place. I was impressed by how well the platform Noel built for his own team kept ours aligned throughout delivery.”
              </blockquote>
              <figcaption>
                <span className="testimonial-portrait">
                  <Image src="/proof/granville-ceo.webp" alt="" width={72} height={72} />
                </span>
                <span><strong>Steve Rodriguez</strong>CEO, Granville Diggers Club</span>
              </figcaption>
            </figure>
          </article>

          <div className="project-ledger">
            {otherProjects.map((project) => {
              const testimonial = project.testimonial;
              const [testimonialName, testimonialRole] = testimonial?.attribution.split(", ", 2) ?? [];

              return (
                <article className="project-row" key={project.name}>
                  <div className="project-row-number">{project.index}</div>
                  <div className="project-row-title">
                    <h3>{project.name}</h3>
                    <p className="mono-label">{project.label}</p>
                  </div>
                  <div className="project-row-copy">
                    <p>{project.description}</p>
                    {testimonial ? (
                      <figure className="project-testimonial">
                        <blockquote>“{testimonial.quote}”</blockquote>
                        <figcaption>
                          <a
                            className="testimonial-portrait-link"
                            href={testimonial.photoSource}
                            aria-label={testimonial.photoCaption}
                          >
                            <span className="testimonial-portrait testimonial-portrait--imaginelle">
                              <Image
                                src={testimonial.photo}
                                width={1000}
                                height={665}
                                sizes="286px"
                                alt="Imaginelle founders Gabby and Will standing between warehouse shelves"
                              />
                            </span>
                          </a>
                          <a className="testimonial-attribution-link" href={testimonial.photoSource}>
                            <strong>{testimonialName}</strong>
                            {testimonialRole}
                          </a>
                        </figcaption>
                      </figure>
                    ) : (
                      <small>{project.proof}</small>
                    )}
                  </div>
                  {project.url ? (
                    <div className="project-row-actions">
                      {project.caseStudyUrl ? <a className="project-row-link" href={project.caseStudyUrl}>Case study <span aria-hidden="true">→</span></a> : null}
                      <a className="project-row-link" href={project.url} target="_blank" rel="noreferrer" aria-label={`Visit ${project.name}`}>
                        Visit <span aria-hidden="true">↗</span>
                      </a>
                    </div>
                  ) : (
                    <span className="project-row-link" aria-label={`${project.name} public viewing is unavailable`}>
                      Viewing unavailable
                    </span>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <section id="process" className="section process-section" aria-labelledby="process-title">
          <div className="shell">
            <div className="section-heading process-heading">
              <div>
                <p className="mono-label">My process</p>
                <h2 id="process-title">How we take your first milestone from brief to handover.</h2>
              </div>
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

            <div className="journey-card">
              <div className="journey-heading">
                <p className="mono-label cobalt-text">Illustrative two-lane journey</p>
                <p>Example only / not a delivered client result</p>
              </div>
              <div className="journey-lane">
                <strong>Client</strong>
                <span>Send request</span>
                <i aria-hidden="true">→</i>
                <span className="highlight">Review one place</span>
                <i aria-hidden="true">→</i>
                <span>Approve</span>
              </div>
              <div className="journey-lane">
                <strong>Noel</strong>
                <span>Receive once</span>
                <i aria-hidden="true">→</i>
                <span className="highlight">Decide + build</span>
                <i aria-hidden="true">→</i>
                <span>Record acceptance</span>
              </div>
              <p className="journey-outcome">
                Outcome <strong>One journey / one owner / one acceptance test</strong>
              </p>
            </div>
          </div>
        </section>

        <section id="ways-to-work" className="section shell" aria-labelledby="ways-title">
          <div className="section-heading heading-split visual-heading pricing-heading">
            <div>
              <p className="mono-label">Commercial options</p>
              <h2 id="ways-title">Start with a fixed price. Choose what comes next.</h2>
            </div>
            <figure className="section-visual pricing-visual">
              <Image
                src="/editorial/pricing-notebook.webp"
                alt="A person working between a laptop keyboard and an open notebook"
                width={1800}
                height={1307}
                sizes="(max-width: 760px) 100vw, (max-width: 1080px) 48vw, 30vw"
              />
            </figure>
          </div>

          <div className="option-grid">
            {WORKING_OPTIONS.map((option, index) => (
              <article className={index === 0 ? "option-card primary-option" : "option-card"} key={option.title}>
                <p className="option-marker">{option.marker}</p>
                <h3>{option.title}</h3>
                <p>{option.body}</p>
                <small>{option.note}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="section boundary-section" aria-labelledby="boundaries-title">
          <div className="shell boundary-grid">
            <div>
              <p className="mono-label">Ownership and running costs</p>
              <h2 id="boundaries-title">What you own and what it costs to run.</h2>
            </div>
            <div className="boundary-list">
              <div>
                <span>01</span>
                <h3>Accounts and access</h3>
                <p>
                  The agreement records who owns the domain, source repository,
                  hosting, data and third-party accounts.
                </p>
              </div>
              <div>
                <span>02</span>
                <h3>External services</h3>
                <p>
                  Provider fees, usage limits and ongoing bills are shown separately
                  from my delivery fee before they are introduced.
                </p>
              </div>
              <div>
                <span>03</span>
                <h3>Data and AI</h3>
                <p>
                  We agree what data a provider may receive and where human approval
                  is required. Early demonstrations use synthetic or redacted inputs.
                </p>
              </div>
              <div>
                <span>04</span>
                <h3>Handover and support</h3>
                <p>
                  Access, release notes, dependencies and known issues are handed over.
                  Ongoing care is a separate choice, not a lock-in.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section shell fit-section" aria-labelledby="fit-title">
          <div className="fit-intro">
            <p className="mono-label">A useful fit check</p>
            <h2 id="fit-title">The work needs a decision, not just a list of features.</h2>
          </div>
          <div className="fit-columns">
            <div className="fit-column fit-yes">
              <p className="fit-label">Likely a fit</p>
              <ul>
                <li>You can name the person and action that should become easier.</li>
                <li>You have a first workflow to improve, such as reporting, a client portal, sign-up or approval.</li>
                <li>You want one person to design and build the first working result.</li>
                <li>You can give access, review decisions and accept against clear criteria.</li>
              </ul>
            </div>
            <div className="fit-column">
              <p className="fit-label">Probably not this model</p>
              <ul>
                <li>You need a large permanent delivery team or round-the-clock operations.</li>
                <li>The scope cannot be tested or owned by an authorised decision-maker.</li>
                <li>You want to upload sensitive records before the project is scoped.</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="questions" className="section questions-section" aria-labelledby="questions-title">
          <div className="shell questions-grid">
            <div>
              <p className="mono-label">Common questions</p>
              <h2 id="questions-title">Before you send a brief.</h2>
              <p>If the first useful result can be stated and tested, it can usually be scoped.</p>
            </div>
            <div className="faq-list">
              <details>
                <summary>Do I need a complete specification?</summary>
                <p>
                  No. Start with who needs to do what and why the current way is not
                  working. I’ll identify the missing decisions before quoting.
                </p>
              </details>
              <details>
                <summary>What happens after I send the brief?</summary>
                <p>
                  Noel reviews it, asks for missing detail and either proposes a fixed
                  milestone, recommends a smaller existing-tool solution or says it is
                  not a fit. No response time is promised on this first slice.
                </p>
              </details>
              <details>
                <summary>Can we keep building after the milestone?</summary>
                <p>
                  Yes, if it makes sense. A prepaid weekly allocation can continue the
                  work, or a separate care plan can cover written maintenance tasks.
                  Neither is compulsory.
                </p>
              </details>
              <details>
                <summary>Can this connect with the tools we already use?</summary>
                <p>
                  Often, but it needs to be scoped. We first map the customer or team
                  journey, then identify the CRM, scheduling, accounting, payment or
                  other systems that must share information. Access, provider costs and
                  limits are agreed before they are introduced.
                </p>
              </details>
              <details>
                <summary>Can I pay on this website?</summary>
                <p>
                  Not publicly. Payment only follows an accepted written agreement and
                  a private invitation with the agreed amount and terms. This public
                  page only helps you prepare an enquiry.
                </p>
              </details>
            </div>
          </div>
        </section>

        <section id="brief" className="brief-section" aria-labelledby="brief-heading">
          <div className="shell">
            <div className="brief-layout">
              <div className="brief-photo">
                <Image
                  src="/editorial/brief-desk.webp"
                  alt="Sunlight falling across a desk with a laptop, notebook and small work objects"
                  width={1600}
                  height={2269}
                  sizes="(max-width: 760px) 100vw, 36vw"
                />
              </div>
              <BriefForm />
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
