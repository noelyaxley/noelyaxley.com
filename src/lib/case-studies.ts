/**
 * Case studies under /work/<slug>, rendered by `@/components/case-study` on the /work/surply layout.
 *
 * Sources, checked 5 December 2026:
 * - product descriptions, features and status: each product's live site (upscale.build, turnz.com.au, agelab.com.au)
 * - stack: each product's own repository (package.json and README only)
 * - Noel's role: `@/lib/work` and the existing /work copy
 * No client metrics, user numbers or revenue are stated because none are public.
 */

export type CaseStudyScreen = {
  src: string;
  width: number;
  height: number;
  alt: string;
  eyebrow: string;
  title: string;
  body: string;
  /** Portrait phone screenshots are shown at phone width rather than across the column. */
  portrait?: boolean;
};

export type CaseStudy = {
  slug: string;
  /** Matches `Project.name` in `@/lib/site`. */
  project: string;
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  lead: string;
  siteUrl: string;
  siteLabel: string;
  facts: { term: string; detail: string }[];
  challenge: { title: string; paragraphs: string[] };
  product: {
    title: string;
    intro: string;
    screens?: CaseStudyScreen[];
    steps?: { title: string; body: string }[];
    note?: string;
  };
  stack: { title: string; intro: string; items: { name: string; detail: string }[] };
  outcome: { title: string; paragraphs: string[] };
  /** Service pages and other case studies linked at the foot of the page. */
  related: { label: string; href: string }[];
};

export const CASE_STUDIES: CaseStudy[] = [
  {
    slug: "upscale-build",
    project: "UpScale.Build",
    title: "UpScale.Build case study: project controls | AI Creative",
    description:
      "How Noel built UpScale.Build, project controls software for property developers: budgets, claims, variations and site records on web and iOS.",
    eyebrow: "Case study / Project controls software / Web and iOS",
    h1: "One record for costs, claims and site activity.",
    lead:
      "UpScale.Build is project controls software for property developers and client-side project managers. Budgets, progress claims, variations and site records sit together, so the team can see what is committed and check what is claimed.",
    siteUrl: "https://upscale.build/",
    siteLabel: "Visit UpScale.Build",
    facts: [
      {
        term: "Problem",
        detail: "Design, cost, programme and site activity kept in separate files and inboxes.",
      },
      {
        term: "Built",
        detail: "A web app and a native iOS app that share one database and one permission model.",
      },
      { term: "Role", detail: "Founder. Product direction and the full-stack build." },
      { term: "Status", detail: "Live in early access." },
    ],
    challenge: {
      title: "Keep the cost position and the record behind it together.",
      paragraphs: [
        "On a development project, design, cost, programme and site activity are handled by different people. When a progress claim or a variation arrives, whoever checks it needs the budget, what has been committed, certified and paid, and the site record that explains the change. When those live in separate spreadsheets and email threads, the check is slow and the history is hard to find later.",
        "Noel’s own project management practice, UpScale PM, uses UpScale.Build as its working record on its own delivery work, including Stage One of the Granville Diggers Club redevelopment.",
      ],
    },
    product: {
      title: "The same project record on the web, iPad and iPhone.",
      intro:
        "Noel built the web workspace and the native iOS app against the same database, so the office and the site work from the same data.",
      screens: [
        {
          src: "/proof/upscale-web.png",
          width: 1600,
          height: 900,
          alt: "UpScale.Build web project overview for a demonstration project at feasibility stage",
          eyebrow: "01 / Web project overview",
          title: "Start at feasibility, then open the delivery modules.",
          body: "A project begins with its budget, client, timeline and location. Feasibility is available first; the delivery modules open when the project is activated.",
        },
        {
          src: "/proof/upscale-ipad.png",
          width: 2752,
          height: 2064,
          alt: "UpScale.Build iPad dashboard listing open risks, a claim awaiting certification and a variation awaiting review, above the cost position",
          eyebrow: "02 / iPad dashboard",
          title: "What needs attention, above the cost position.",
          body: "Open risks, claims awaiting certification and variations awaiting review sit above budget, committed, certified and paid figures.",
        },
        {
          src: "/proof/upscale-iphone.png",
          width: 1284,
          height: 2778,
          alt: "UpScale.Build iPhone project record with budget, dates and a cost position showing committed spend over budget",
          eyebrow: "03 / iPhone project record",
          title: "The cost position, on site.",
          body: "The project record carries the budget, dates and cost position, and flags when committed spend runs over budget.",
          portrait: true,
        },
      ],
      note: "Screens show fictional demonstration data.",
    },
    stack: {
      title: "What it runs on.",
      intro:
        "Both apps work from one Supabase database, and its access rules are the security boundary for every role, from internal project staff to external consultants and contractors.",
      items: [
        { name: "Web app", detail: "Next.js, React and TypeScript, deployed on Vercel." },
        { name: "iOS app", detail: "Native SwiftUI, on the same database and authorisation model as the web app." },
        { name: "Data and access", detail: "Supabase (Postgres) with row-level security." },
        {
          name: "Feasibility",
          detail: "The feasibility engine is implemented in both TypeScript and Swift, and a parity test suite checks the two against each other.",
        },
        { name: "Billing", detail: "Stripe subscriptions." },
        { name: "Testing", detail: "Unit tests and Playwright end-to-end tests." },
      ],
    },
    outcome: {
      title: "A working record, used on live projects.",
      paragraphs: [
        "UpScale.Build is live in early access, with a free trial and free feasibility modelling. UpScale PM uses it on its own delivery work, including Granville Diggers Club Stage One. Its public site also carries guides, calculators and templates for Australian developers: 57 pages in its sitemap when checked on 5 December 2026.",
        "If your projects run on spreadsheets that no longer agree with each other, the first step is the same: name the record people need to trust, then build the clearest path to it.",
      ],
    },
    related: [
      { label: "AI automation for construction and property", href: "/services/ai-automation-construction-property-sydney" },
      { label: "Custom business software", href: "/services/custom-business-software-sydney" },
      { label: "Turnz case study", href: "/work/turnz" },
    ],
  },
  {
    slug: "turnz",
    project: "Turnz",
    title: "Turnz case study: Airbnb turnover platform | AI Creative",
    description:
      "How Noel built Turnz, which turns Airbnb, Vrbo and Booking.com calendars into turnover jobs for Sydney hosts and independent cleaners.",
    eyebrow: "Case study / Two-sided platform / Short-term rental turnovers",
    h1: "Booking calendars turned into cleaning jobs.",
    lead:
      "Turnz coordinates turnover cleaning for Sydney short-term rental hosts and independent cleaners. A host connects a listing’s calendar, and each checkout becomes a turnover job with its cleaning window, checklist and photos in one place.",
    siteUrl: "https://www.turnz.com.au/",
    siteLabel: "Visit Turnz",
    facts: [
      {
        term: "Problem",
        detail: "Access, linen, instructions and booking changes coordinated across messages.",
      },
      {
        term: "Built",
        detail: "Calendar import, job offers, checklists and photo records for hosts and cleaners.",
      },
      { term: "Role", detail: "Noel built the host and cleaner journeys." },
      { term: "Status", detail: "Live in Sydney." },
    ],
    challenge: {
      title: "Start from the booking dates hosts already have.",
      paragraphs: [
        "Coordinating access, linen, cleaning instructions and booking changes across messages takes time, especially for a host with more than one property. The cleaner needs the window between checkout and the next arrival, the access details and the checklist. The host needs to know the job was done.",
        "Hosts already keep their bookings in Airbnb, Vrbo or Booking.com. The product had to read those calendars and create the jobs, without sending anyone on its own: a person still confirms and offers each clean.",
      ],
    },
    product: {
      title: "From a calendar link to a finished turnover.",
      intro:
        "Turnz has separate paths for hosts and for independent cleaners. This is how a booking becomes a job, as described on the Turnz calendar sync page.",
      steps: [
        {
          title: "Connect the calendar",
          body: "The host copies a listing’s iCal link from Airbnb, Vrbo or Booking.com and pastes it into the property in Turnz. Each property has its own link.",
        },
        {
          title: "Bookings become jobs",
          body: "Each new booking with a checkout in the next six months creates a booking record and one scheduled turnover job on the checkout date. A booking already imported is not duplicated.",
        },
        {
          title: "The job carries the details",
          body: "The job takes the property’s checkout time, cleaning start time and next check-in, plus its access details and default checklist.",
        },
        {
          title: "A person offers the clean",
          body: "The host checks the date, price and instructions, then offers the job to the property’s cleaners or one named cleaner. The cleaner accepts or declines, and Turnz emails both sides.",
        },
        {
          title: "Photos close the job",
          body: "Checklist items can require a photo, and a cleaner cannot mark the job complete until every required item has one.",
        },
      ],
    },
    stack: {
      title: "What it runs on.",
      intro:
        "Calendar import, job execution, cleaner acceptance, availability and job conversations each have their own automated test suite.",
      items: [
        { name: "Web app", detail: "Next.js, React and TypeScript." },
        { name: "Data and accounts", detail: "Supabase (Postgres) and Supabase Auth." },
        { name: "Calendar sync", detail: "iCal import from Airbnb, Vrbo and Booking.com feeds." },
        { name: "Notifications", detail: "Transactional email for job offers and acceptances." },
        { name: "Monitoring", detail: "Sentry error monitoring and request rate limiting." },
      ],
    },
    outcome: {
      title: "Live for Sydney hosts, with a person in charge of every job.",
      paragraphs: [
        "Turnz is live for hosts in inner Sydney, with separate host and cleaner sign-up, a public calendar sync guide and pages for four Sydney areas. Turnz has an automatic dispatch setting, but it is paused across the platform, so every job is offered by a person.",
        "If your team turns one system’s events into another team’s jobs by hand, the same pattern applies: read the event, create the job, and keep a person where the decision matters.",
      ],
    },
    related: [
      { label: "AI automation for construction and property", href: "/services/ai-automation-construction-property-sydney" },
      { label: "AI workflow automation", href: "/services/ai-workflow-automation-sydney" },
      { label: "UpScale.Build case study", href: "/work/upscale-build" },
      { label: "How Turnz went from an idea to a working project", href: "/work/idea-to-working-project" },
    ],
  },
  {
    slug: "agelab",
    project: "AgeLab",
    title: "AgeLab case study: Shopify formula builder | AI Creative",
    description:
      "How Noel built AgeLab, a custom Shopify Hydrogen storefront with a formula builder for capsules and powder sachets. In development: nothing is on sale.",
    eyebrow: "Case study / Custom Shopify storefront / In development",
    h1: "A formula builder inside a Shopify storefront.",
    lead:
      "AgeLab is a custom supplement formula builder for Australians, built as a Shopify storefront. It is in development: the builder is open to try as a preview, nothing is on sale and choices are not saved.",
    siteUrl: "https://agelab.com.au/builder",
    siteLabel: "Try the formula builder",
    facts: [
      {
        term: "Problem",
        detail: "Let a shopper set ingredients and amounts within fixed format rules, not pick from a fixed range.",
      },
      {
        term: "Built",
        detail: "A custom Shopify Hydrogen storefront with a capsule builder and a separate powder-sachet draft.",
      },
      { term: "Role", detail: "Noel built the storefront and the formula builder." },
      { term: "Status", detail: "In development. Nothing is on sale." },
    ],
    challenge: {
      title: "Make the format rules visible while the shopper builds.",
      paragraphs: [
        "A custom formula has rules a standard product page does not handle. In AgeLab’s capsule path, a formula uses up to 12 ingredients in one size 000 capsule, each set in 100 mg steps, and the amounts must add up to exactly 1,200 mg per capsule. Every capsule in a production batch of 60, 180 or 360 repeats that formula.",
        "Capsules and powder sachets follow different rules, so the builder keeps them as two separate drafts and converts nothing between them. It also has to be clear about what it is not: both paths are arithmetic-only prototypes, and choices are not saved, submitted or treated as dosage or production instructions.",
      ],
    },
    product: {
      title: "The builder states its own limits.",
      intro:
        "The storefront labels its status on every page, and the builder opens with the format choice, so a shopper knows which rules apply before choosing anything.",
      screens: [
        {
          src: "/proof/agelab-mobile.webp",
          width: 600,
          height: 1298,
          alt: "AgeLab builder on a phone: an in-development banner, a protected-preview label and the choice between a capsule formula and powder sachets",
          eyebrow: "01 / Format choice",
          title: "Choose the format first.",
          body: "The banner reads “In development · Nothing is on sale yet”, and the builder separates the capsule formula from the powder-sachet path before any ingredient is chosen.",
          portrait: true,
        },
      ],
      note: "AgeLab is pre-launch. Ingredient, formula, manufacturing and commerce checks are still being completed.",
    },
    stack: {
      title: "What it runs on.",
      intro:
        "The storefront is built for Shopify’s own hosting. A separate review build runs on Vercel with checkout, accounts and Shopify routes blocked, so nothing can be bought from it.",
      items: [
        { name: "Storefront", detail: "Shopify Hydrogen on React Router and Vite, in TypeScript." },
        { name: "Production target", detail: "Shopify Oxygen." },
        { name: "Commerce data", detail: "Shopify GraphQL queries with generated types." },
        { name: "Interface", detail: "Tailwind CSS, Radix UI and Motion." },
        { name: "Review build", detail: "A non-transactional Vercel build for review." },
      ],
    },
    outcome: {
      title: "Open to try, closed to orders.",
      paragraphs: [
        "AgeLab is in development. The builder is open to try as a preview at agelab.com.au, ordering is closed, and ingredient, formula, manufacturing and commerce checks are still being completed before anything goes on sale.",
        "If your product needs more than a standard theme, such as a configurator or a builder with rules, the first step is to write those rules down, then design the page that makes them obvious.",
      ],
    },
    related: [
      { label: "Websites for service businesses", href: "/services/high-converting-websites-sydney" },
      { label: "Surply case study", href: "/work/surply" },
    ],
  },
];

export function getCaseStudy(slug: string) {
  const study = CASE_STUDIES.find((item) => item.slug === slug);
  if (!study) throw new Error(`Unknown case study ${slug}`);
  return study;
}
