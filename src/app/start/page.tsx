import type { Metadata } from "next";
import Image from "next/image";
import { StartLeadForm } from "@/components/start-lead-form";
import { Wordmark } from "@/components/wordmark";
import styles from "./start.module.css";

const canonicalUrl = "https://noelyaxley.com/start";

export const metadata: Metadata = {
  title: "Start a website or software project | Noel Yaxley",
  description:
    "Tell Noel what needs to become easier and get a practical next step for a website, client portal, software product, Shopify store or workflow.",
  alternates: { canonical: canonicalUrl },
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
  openGraph: {
    title: "Start a website or software project | Noel Yaxley",
    description:
      "One clear enquiry. A practical next step for your website, software or workflow.",
    url: canonicalUrl,
    siteName: "Noel Yaxley Studio",
    images: [
      {
        url: "/proof/upscale-web.png",
        width: 1600,
        height: 900,
        alt: "UpScale.Build project workspace using fictional demonstration data",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Start a website or software project | Noel Yaxley",
    description:
      "One clear enquiry. A practical next step for your website, software or workflow.",
    images: ["/proof/upscale-web.png"],
  },
};

export default function StartPage() {
  return (
    <main className={styles.page}>
      <a className={styles.skipLink} href="#enquiry-form">
        Skip to enquiry form
      </a>

      <header className={styles.header}>
        <div className={styles.shell}>
          <Wordmark className={styles.wordmark} />
        </div>
      </header>

      <section className={`${styles.shell} ${styles.hero}`} aria-labelledby="start-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Websites, software and practical automation</p>
          <h1 id="start-title">Start with a clear plan for your website, portal or software.</h1>
          <p className={styles.heroLead}>
            Describe the job that needs to become easier. Noel will review it, clarify
            the scope and send a fixed-price quote if it is a fit.
          </p>
          <p className={styles.nextSteps}>
            I’ll read it, ask about anything material that is missing and, if it is a fit,
            send you a scoped first milestone and fixed quote before any work starts.
          </p>
        </div>

        <div id="enquiry-form" className={styles.formColumn}>
          <StartLeadForm />
        </div>
      </section>

      <section className={`${styles.shell} ${styles.proof}`} aria-label="Delivered work">
        <figure className={styles.proofStory}>
          <div className={styles.proofImage}>
            <Image
              src="/proof/upscale-ipad.png"
              alt="UpScale.Build iPad dashboard using fictional demonstration data"
              width={2732}
              height={2048}
              sizes="(max-width: 760px) 100vw, 58vw"
              priority
            />
            <p>
              UpScale.Build, designed and built across web, iPhone and iPad. The
              interface shown uses fictional project data.
            </p>
          </div>
          <div className={styles.quote}>
            <blockquote>
              “We used UpScale.Build to share documents and track project activity in one place. I was impressed by how well the platform Noel built for his own team kept ours aligned throughout delivery.”
            </blockquote>
            <figcaption>
              <Image src="/proof/granville-ceo.webp" alt="" width={64} height={64} />
              <span>
                <strong>Steve Rodriguez</strong>
                CEO, Granville Diggers Club
              </span>
            </figcaption>
          </div>
        </figure>
      </section>

      <section className={`${styles.shell} ${styles.relatedWork}`} aria-labelledby="surply-case-study-title">
        <div>
          <p className={styles.relatedEyebrow}>A relevant example</p>
          <h2 id="surply-case-study-title">Surply turned an excess-stock problem into a documented B2B marketplace.</h2>
          <p>See how Noel shaped the product around the information another manufacturer needs before it can assess a material lot.</p>
        </div>
        <a href="/work/surply" className={styles.relatedLink}>Read the Surply case study <span aria-hidden="true">→</span></a>
      </section>

      <footer className={`${styles.shell} ${styles.footer}`}>
        <span>Noel Yaxley Studio</span>
        <span>Sydney, Australia</span>
      </footer>
    </main>
  );
}
