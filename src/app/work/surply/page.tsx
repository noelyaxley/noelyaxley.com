import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Footer } from "@/components/footer";
import { Wordmark } from "@/components/wordmark";
import styles from "./surply.module.css";

const canonicalUrl = "https://noelyaxley.com/work/surply";

export const metadata: Metadata = {
  title: "Surply case study | Noel Yaxley",
  description:
    "How Noel designed and built Surply, a B2B marketplace that helps Australian manufacturers turn excess materials into a documented opportunity for another production team.",
  alternates: { canonical: canonicalUrl },
  openGraph: {
    title: "Surply case study | Noel Yaxley",
    description: "A documentation-led marketplace for surplus materials, designed and built for Imaginelle.",
    url: canonicalUrl,
    siteName: "Noel Yaxley",
    type: "article",
    images: [{ url: "/case-studies/surply/marketplace-home.png", width: 1440, height: 4131, alt: "Surply marketplace home screen" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Surply case study | Noel Yaxley",
    description: "A documentation-led marketplace for surplus materials, designed and built for Imaginelle.",
    images: ["/case-studies/surply/marketplace-home.png"],
  },
};

const PRODUCT_SCREENS = [
  {
    src: "/case-studies/surply/marketplace-home.png",
    height: 760,
    alt: "Surply product screen explaining how the marketplace helps businesses buy smarter and sell surplus stock",
    eyebrow: "01 / Marketplace overview",
    title: "A clear route for surplus stock.",
    body: "The marketplace explains the problem it solves, the types of stock it covers and the information a buyer can expect before making an enquiry.",
  },
  {
    src: "/case-studies/surply/materials-index.png",
    height: 2077,
    alt: "Surply materials index showing filters and demonstration material listings with document and batch-status labels",
    eyebrow: "02 / Material catalogue",
    title: "Browse stock with the useful details in view.",
    body: "The catalogue lets buyers narrow the list by material type and see the key details early, including quantity, price basis, batch reference and document status.",
  },
  {
    src: "/case-studies/surply/listing-detail.png",
    height: 570,
    alt: "Surply demonstration material record showing identity, batch, quantity, storage and document-status fields",
    eyebrow: "03 / Material record",
    title: "Give each lot its own usable record.",
    body: "The listing brings identity, batch and date information, pack condition, storage details and document status into one place before a buyer gets in touch.",
  },
] as const;

export default function SurplyCaseStudyPage() {
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#case-study">Skip to case study</a>
      <header className={styles.header}>
        <div className={styles.shell}>
          <Wordmark className={styles.wordmark} href="/" />
          <nav className={styles.nav} aria-label="Case study navigation">
            <Link href="/#work">Selected work</Link>
            <Link href="/start">Start a project</Link>
          </nav>
        </div>
      </header>

      <main id="case-study" tabIndex={-1}>
        <section className={`${styles.shell} ${styles.hero}`} aria-labelledby="surply-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Case study / B2B marketplace / Imaginelle</p>
            <h1 id="surply-title">A marketplace for manufacturers’ excess stock.</h1>
            <p className={styles.lead}>
              Surply is a marketplace for surplus materials. It helps Australian manufacturers describe the stock they no longer need, then gives another business the record it needs to assess the lot before making contact.
            </p>
            <div className={styles.heroActions}>
              <a className={styles.primaryAction} href="https://surply.com.au/" target="_blank" rel="noreferrer">Visit Surply <span aria-hidden="true">↗</span></a>
              <Link className={styles.secondaryAction} href="/start">Discuss a similar project <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <aside className={styles.projectCard} aria-label="Surply project details">
            <dl>
              <div><dt>Problem</dt><dd>Excess materials need a practical way to reach another manufacturer.</dd></div>
              <div><dt>Built</dt><dd>A documentation-led marketplace and the workflows around each material record.</dd></div>
              <div><dt>Role</dt><dd>Product direction, UX, interface design and full-stack build.</dd></div>
            </dl>
          </aside>
        </section>

        <section className={styles.challenge} aria-labelledby="challenge-title">
          <div className={styles.shell}>
            <div className={styles.sectionHeading}><p className={styles.eyebrow}>The job to be done</p><h2 id="challenge-title">Make surplus stock assessable, not merely visible.</h2></div>
            <div className={styles.challengeCopy}>
              <p>When a manufacturer over-orders, changes a formulation or finishes a production run, usable material can be left behind. A simple listing is not enough for the next business to decide whether the lot is relevant to its own process.</p>
              <p>The product had to keep the material record close to the enquiry: what it is, how much is available, its condition and storage, the batch or lot reference, and which supporting documents are available. The aim was a calmer starting point for a real B2B conversation, not a promise that every lot suits every use.</p>
            </div>
          </div>
        </section>

        <section className={`${styles.shell} ${styles.quoteSection}`} aria-labelledby="client-title">
          <div className={styles.quoteCopy}>
            <p className={styles.eyebrow}>From the client</p>
            <blockquote id="client-title">“We had excess stock and needed a way to sell it. Noel quickly built a marketplace we now use to trade surplus materials with other manufacturers.”</blockquote>
            <div className={styles.attribution}>
              <span className={styles.foundersPortrait}>
                <Image src="/proof/imaginelle-founders.webp" alt="" width={1000} height={665} sizes="286px" />
              </span>
              <p><strong>Will and Gabby Magin</strong>Co-founders of Imaginelle</p>
            </div>
          </div>
        </section>

        <section className={`${styles.shell} ${styles.productSection}`} aria-labelledby="product-title">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>The product</p><h2 id="product-title">A marketplace shaped around the decisions either side of a trade.</h2></div>
          <p className={styles.productIntro}>Noel designed and built the public marketplace and the supporting seller and buyer journey, with the information around a material lot treated as a first-class part of the product.</p>
          <div className={styles.screenStack}>
            {PRODUCT_SCREENS.map((screen) => (
              <figure className={styles.screen} key={screen.src}>
                <div className={styles.screenImage}><Image src={screen.src} alt={screen.alt} width={1440} height={screen.height} sizes="(max-width: 760px) 100vw, 68vw" /></div>
                <figcaption><p className={styles.screenEyebrow}>{screen.eyebrow}</p><h3>{screen.title}</h3><p>{screen.body}</p></figcaption>
              </figure>
            ))}
          </div>
          <p className={styles.screenNote}>Product screenshots show demonstration listings.</p>
        </section>

        <section className={styles.outcome} aria-labelledby="outcome-title">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>What Noel delivered</p>
            <div className={styles.outcomeGrid}>
              <h2 id="outcome-title">A clear place to list, assess and enquire about surplus stock.</h2>
              <div><p>Noel delivered the marketplace proposition, catalogue, material record, documentation states and enquiry path as one product experience. Sellers can present surplus stock with the facts a buyer needs to assess it.</p><p>If your business has a customer, team or supplier journey that is harder than it needs to be, the first step is the same: define the real decision and build the clearest useful path through it.</p><Link className={styles.outcomeAction} href="/start">Discuss a similar project <span aria-hidden="true">→</span></Link></div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
