import Link from "next/link";

import { JsonLd } from "@/components/json-ld";
import { PageFrame, PageHero } from "@/components/page-frame";
import { StartLeadForm } from "@/components/start-lead-form";
import { absoluteUrl, breadcrumbNode, businessNode, graph, pageMetadata, PERSON_ID } from "@/lib/seo";
import {
  SYSTEM_GUIDE_CAMPAIGN,
  SYSTEM_GUIDE_FEE,
  SYSTEM_GUIDE_LEAD_MAGNET,
  SYSTEM_GUIDE_NEXT_STEP,
  SYSTEM_GUIDE_PATH,
  SYSTEM_GUIDE_STEPS,
  SYSTEM_GUIDE_SYSTEM,
} from "@/lib/system-guide";

const path = SYSTEM_GUIDE_PATH;
const title = "From an idea to a working project | AI Creative";
const description =
  "How an idea becomes working software, shown on Turnz: the problem, the slice that proves it, what a person still decides, and the system behind it.";
const h1 = "From an idea to a working project: the system you are paying for.";

export const metadata = pageMetadata({ path, title, description, type: "article" });

export default function IdeaToWorkingProjectPage() {
  return (
    <PageFrame promptTitle="Have a problem to test?">
      <JsonLd
        data={graph(
          {
            "@type": "WebPage",
            "@id": `${absoluteUrl(path)}#page`,
            url: absoluteUrl(path),
            name: h1,
            description,
            about: { "@id": PERSON_ID },
          },
          businessNode(),
          breadcrumbNode([
            { name: "Work", path: "/work" },
            { name: "From an idea to a working project", path },
          ]),
        )}
      />

      <PageHero
        eyebrow="Implementation / Shown on Turnz"
        title={h1}
        lead={
          <p>
            This is the path one shipped product took, in order: the business problem, the slice that
            proves it, what a person still decides, and the system behind it.
          </p>
        }
      >
        <p className="page-note">{SYSTEM_GUIDE_FEE.terms}</p>
      </PageHero>

      <section className="section shell" aria-labelledby="path-title">
        <div className="section-heading">
          <p className="mono-label">The path</p>
          <h2 id="path-title">Turnz, from booking calendar to finished clean.</h2>
        </div>
        <ol className="check-list">
          {SYSTEM_GUIDE_STEPS.map((step) => (
            <li key={step.id} id={step.id}>
              <p className="mono-label">{step.label}</p>
              <h3>{step.title}</h3>
              {step.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </li>
          ))}
        </ol>
        <p>
          <Link className="text-link" href="/work/turnz">
            Read the Turnz case study <span aria-hidden="true">→</span>
          </Link>
        </p>
      </section>

      <section className="section process-section" aria-labelledby="system-title">
        <div className="shell">
          <div className="section-heading">
            <p className="mono-label">04 / The system</p>
            <h2 id="system-title">Intake, build loop, review.</h2>
          </div>
          <div className="option-grid">
            {SYSTEM_GUIDE_SYSTEM.map((part) => (
              <article className="option-card" key={part.title}>
                <h3>{part.title}</h3>
                <p>{part.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section shell" aria-labelledby="fee-title">
        <div className="section-heading">
          <p className="mono-label">The fee</p>
          <h2 id="fee-title">{SYSTEM_GUIDE_FEE.title}</h2>
        </div>
        <p>{SYSTEM_GUIDE_FEE.body}</p>
        <p>{SYSTEM_GUIDE_FEE.terms}</p>
        <div className="page-actions">
          <Link className="text-link" href="/services/custom-business-software-sydney">
            Custom business software <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/services/ai-workflow-automation-sydney">
            AI workflow automation <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="section shell" id="brief" aria-labelledby="brief-title">
        <div className="section-heading">
          <p className="mono-label">Next step</p>
          <h2 id="brief-title">Send the problem you want to test.</h2>
          <p>{SYSTEM_GUIDE_NEXT_STEP}</p>
        </div>
        <StartLeadForm campaign={SYSTEM_GUIDE_CAMPAIGN} leadMagnet={SYSTEM_GUIDE_LEAD_MAGNET} />
      </section>
    </PageFrame>
  );
}
