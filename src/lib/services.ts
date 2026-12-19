/**
 * Service pages under /services/[slug]. Copy stays inside what the homepage already says about scope, price and
 * process: no client results, prices or delivery times beyond the written scope and fixed first-milestone price.
 */

export type ServiceRelatedWork = {
  name: string;
  /** Anchor on /work, or a case study path. */
  href: string;
  body: string;
  /** Replaces the default "Read the case study" link text. */
  linkLabel?: string;
};

export type Service = {
  slug: string;
  title: string;
  description: string;
  serviceType: string;
  /** Short name used in breadcrumbs and JSON-LD. */
  name: string;
  eyebrow: string;
  h1: string;
  lead: string;
  marker: string;
  cardTitle: string;
  cardBody: string;
  cardLink: string;
  jobsTitle: string;
  jobsIntro: string;
  jobs: { title: string; body: string }[];
  approachTitle: string;
  approach: { title: string; body: string }[];
  related: ServiceRelatedWork[];
  questions: { question: string; answer: string }[];
};

export const SERVICES: Service[] = [
  {
    slug: "ai-workflow-automation-sydney",
    title: "AI workflow automation Sydney | AI Creative by Noel Yaxley",
    description:
      "AI workflow automation for Sydney businesses: read the PDF, sort the inbox or draft the reply, with a person checking results. Fixed-price first milestone.",
    serviceType: "AI workflow automation",
    name: "AI workflow automation",
    eyebrow: "Service / AI workflow automation / Sydney",
    h1: "AI workflow automation for Sydney businesses, with a person checking what matters.",
    lead:
      "If your team retypes the same details, chases documents or answers the same email all day, I build a simpler way to get that job done. Where AI helps, it can read the PDF, sort the inbox or draft the reply. We agree what a person checks before anything goes out.",
    marker: "Automation",
    cardTitle: "AI workflow automation",
    cardBody:
      "Read the PDF, sort the inbox or draft the reply, with a person checking the results that matter.",
    cardLink: "AI automation in Sydney",
    jobsTitle: "Jobs worth automating first.",
    jobsIntro:
      "Good candidates repeat every week, follow a pattern a person can describe, and have a clear owner. These are examples of the kind of job I scope, not results from a past client.",
    jobs: [
      {
        title: "Documents that arrive as PDFs or attachments",
        body: "Pull the useful details out of an invoice, form or report into a record a person reviews before it is saved.",
      },
      {
        title: "A shared inbox that needs sorting",
        body: "Label and route enquiries, then draft a reply for someone to approve rather than sending on its own.",
      },
      {
        title: "Details typed twice",
        body: "Move enquiry, booking or job details between the tools you already use, such as a CRM, calendar or accounting system, once access is agreed.",
      },
      {
        title: "Follow-ups that slip",
        body: "Turn an event, like a booking or a missing document, into a task with an owner and a due date.",
      },
    ],
    approachTitle: "How I keep automation safe to rely on.",
    approach: [
      {
        title: "AI only where it earns its place",
        body: "Often a project doesn’t need AI. If ordinary software or a tool you already own does the job, I’ll say so.",
      },
      {
        title: "A person checks what matters",
        body: "Before I build, we agree which results a person must check, how a mistake is corrected and what data the AI provider receives.",
      },
      {
        title: "Safe inputs while we test",
        body: "Early demonstrations use synthetic or redacted inputs. Sensitive records are not uploaded before the project is scoped.",
      },
      {
        title: "Running costs shown separately",
        body: "AI provider fees, usage limits and ongoing bills are shown separately from my delivery fee before they are introduced.",
      },
    ],
    related: [
      {
        name: "Turnz",
        href: "/work/turnz",
        body: "Hosts connect an iCal feed from Airbnb, Vrbo or Booking.com, and bookings become turnover jobs for a cleaner.",
      },
      {
        name: "UpScale.Build",
        href: "/work/upscale-build",
        body: "Cost position, claims, variations and site records kept in one place instead of spread across spreadsheets.",
      },
      {
        name: "From an idea to a working project",
        href: "/work/idea-to-working-project",
        linkLabel: "See how Turnz went from idea to working software",
        body: "The business problem, the slice that proves it and what a person still decides.",
      },
    ],
    questions: [
      {
        question: "Does my project need AI?",
        answer:
          "Often it doesn’t. If ordinary software or a tool you already own does the job, I’ll say so.",
      },
      {
        question: "What if the AI gets something wrong?",
        answer:
          "Before I build, we agree which results a person must check, how a mistake is corrected and what data the AI provider receives.",
      },
      {
        question: "Can this connect with the tools we already use?",
        answer:
          "Often, but it needs to be scoped. We first map the customer or team journey, then identify the CRM, scheduling, accounting, payment or other systems that must share information. Access, provider costs and limits are agreed before they are introduced.",
      },
    ],
  },
  {
    slug: "custom-business-software-sydney",
    title: "Custom business software Sydney | AI Creative by Noel Yaxley",
    description:
      "Custom business software and web apps for Sydney teams: portals, reporting and approval workflows, designed and built by Noel Yaxley. Fixed price to start.",
    serviceType: "Custom software development",
    name: "Custom business software",
    eyebrow: "Service / Custom business software / Sydney",
    h1: "Custom business software for Sydney teams, built around one job first.",
    lead:
      "When a spreadsheet, a shared inbox and three logins are holding a process together, a small piece of software can give it one home. I design and build web apps, client portals and internal tools, starting with the one workflow that matters most. I also help founders improve an existing product.",
    marker: "Software",
    cardTitle: "Custom business software",
    cardBody:
      "Client portals, reporting and approval workflows that give a messy process one home.",
    cardLink: "Business software in Sydney",
    jobsTitle: "Where custom software usually starts.",
    jobsIntro:
      "A first milestone is one workflow with a clear owner and a test you can run. These are typical starting points.",
    jobs: [
      {
        title: "Reporting",
        body: "Bring figures that live in several files into one current view, with the record behind each number a click away.",
      },
      {
        title: "A client portal",
        body: "Give clients one place to send requests, review documents and approve, instead of long email threads.",
      },
      {
        title: "Sign-up or onboarding",
        body: "Collect the right details once, check them, and pass them to the people and systems that need them.",
      },
      {
        title: "Approvals",
        body: "Record who asked, who decided and when, so the decision is easy to find later.",
      },
    ],
    approachTitle: "What you can expect from the build.",
    approach: [
      {
        title: "One person designs and builds",
        body: "I design, build and test the agreed result against the written criteria, so decisions don’t get lost between a designer, a developer and an account manager.",
      },
      {
        title: "A written milestone before you commit",
        body: "You see the scope, exclusions, fixed quote and acceptance test before deciding.",
      },
      {
        title: "You know what you own",
        body: "The agreement records who owns the domain, source repository, hosting, data and third-party accounts.",
      },
      {
        title: "A proper handover",
        body: "Access, release notes, dependencies and known issues are handed over. Ongoing care is a separate choice, not a lock-in.",
      },
    ],
    related: [
      {
        name: "UpScale.Build",
        href: "/work/upscale-build",
        body: "Project controls software for property developers, with web, iPhone and iPad interfaces.",
      },
      {
        name: "Surply",
        href: "/work/surply",
        body: "A B2B marketplace for surplus materials, built for Imaginelle. Read the case study.",
      },
      {
        name: "Turnz",
        href: "/work/turnz",
        body: "A two-sided host and cleaner platform for short-term rental turnovers in Sydney.",
      },
      {
        name: "From an idea to a working project",
        href: "/work/idea-to-working-project",
        linkLabel: "See how Turnz went from idea to working software",
        body: "The business problem, the slice that proves it and the system behind it.",
      },
    ],
    questions: [
      {
        question: "Do I need a complete specification?",
        answer:
          "No. Start with who needs to do what and why the current way is not working. I’ll identify the missing decisions before quoting.",
      },
      {
        question: "Can we keep building after the milestone?",
        answer:
          "Yes, if it makes sense. A prepaid weekly allocation can continue the work, or a separate care plan can cover written maintenance tasks. Neither is compulsory.",
      },
      {
        question: "Is this the right model for a large build?",
        answer:
          "Probably not if you need a large permanent delivery team or round-the-clock operations. It suits work where one person can design and build the first working result and you can review decisions and accept against clear criteria.",
      },
    ],
  },
  {
    slug: "high-converting-websites-sydney",
    title: "Web design for Sydney service businesses | AI Creative",
    description:
      "Websites for Sydney service businesses, built around the enquiry: clear offer, useful forms and Shopify stores. Written scope and a fixed price to start.",
    serviceType: "Website design and development",
    name: "Websites for service businesses",
    eyebrow: "Service / Websites / Sydney",
    h1: "Websites for Sydney service businesses, built around the enquiry.",
    lead:
      "A service business website has one main job: help the right person understand what you do and take the next step. I design and build websites, enquiry flows and custom Shopify stores, so the page, the form and what happens after it work as one journey.",
    marker: "Websites",
    cardTitle: "Websites for service businesses",
    cardBody:
      "Clear pages, useful enquiry forms and custom Shopify stores, built as one journey.",
    cardLink: "Web design in Sydney",
    jobsTitle: "What a website project can cover.",
    jobsIntro:
      "The scope depends on what the site has to do for your business. These are the parts I most often design and build.",
    jobs: [
      {
        title: "A clear offer",
        body: "Pages that explain what you do, who it suits and what happens next, in plain language.",
      },
      {
        title: "Enquiry and intake forms",
        body: "Ask for the details you need to reply properly, and send them where your team will act on them.",
      },
      {
        title: "Separate paths for different people",
        body: "When two kinds of visitor need different things, such as customers and suppliers, each gets its own route.",
      },
      {
        title: "Custom Shopify stores",
        body: "Storefronts that go past a standard theme when the product needs it, such as a product builder.",
      },
    ],
    approachTitle: "How the website gets built.",
    approach: [
      {
        title: "Start from the next step",
        body: "We name the action a visitor should take and what proves the site helps, then design the pages around it.",
      },
      {
        title: "Connected where it helps",
        body: "Forms can pass details to the CRM, scheduling or payment tools you already use, once access and costs are agreed.",
      },
      {
        title: "Fixed price, written scope",
        body: "50% to start and 50% on acceptance, against an acceptance test we agree in writing.",
      },
      {
        title: "Yours to keep",
        body: "The agreement records who owns the domain, source repository, hosting and accounts. Care is optional, not a lock-in.",
      },
    ],
    related: [
      {
        name: "AgeLab",
        href: "/work/agelab",
        body: "A custom Shopify storefront with a formula builder. In development: nothing is on sale yet.",
      },
      {
        name: "Nanify",
        href: "/work#nanify",
        body: "A private nanny-placement website with separate household and nanny paths.",
      },
      {
        name: "Surply",
        href: "/work/surply",
        body: "A public marketplace journey: browse, assess documentation and enquire. Read the case study.",
      },
    ],
    questions: [
      {
        question: "What happens after I send the brief?",
        answer:
          "Noel reviews it, asks for missing detail and either proposes a fixed milestone, recommends a smaller existing-tool solution or says it is not a fit. No response time is promised on this first slice.",
      },
      {
        question: "Who pays for hosting and other services?",
        answer:
          "Provider fees, usage limits and ongoing bills are shown separately from my delivery fee before they are introduced. The agreement records who owns each account.",
      },
      {
        question: "Can I pay on this website?",
        answer:
          "Not publicly. Payment only follows an accepted written agreement and a private invitation with the agreed amount and terms.",
      },
    ],
  },
];

/**
 * Sector pages. Kept out of `SERVICES` so the homepage keeps its three general service cards; they are still built,
 * listed in the sitemap and linked from the footer, the other service pages and the case studies.
 * The examples are Noel's own products. Neither is presented as an AI feature: their public sites describe records kept
 * together and calendars that create jobs, so the copy says where AI would and would not be added.
 */
export const INDUSTRY_SERVICES: Service[] = [
  {
    slug: "ai-automation-construction-property-sydney",
    title: "AI automation for construction & property | AI Creative",
    description:
      "Software and AI automation for Sydney construction and property teams: claims, variations, site records and bookings, from a client-side project manager.",
    serviceType: "AI automation for construction and property",
    name: "AI automation for construction and property",
    eyebrow: "Service / Construction and property / Sydney",
    h1: "AI automation for Sydney construction and property teams, from someone who runs projects.",
    lead:
      "I lead a client-side project management practice and built UpScale.Build and Turnz, so I know where claims, variations, site records and bookings go missing between spreadsheets and inboxes. I build the software and automation that gives that work one place, with AI only where reading or sorting documents is the slow part, and a person checking what matters.",
    marker: "Construction and property",
    cardTitle: "AI automation for construction and property",
    cardBody:
      "Claims, variations, site records and bookings given one place, with a person approving what matters.",
    cardLink: "Construction and property automation",
    jobsTitle: "Jobs worth automating first on a project.",
    jobsIntro:
      "Good candidates repeat on every project, follow a pattern a person can describe and have a clear owner. These are examples of the kind of job I scope, not results from a past client.",
    jobs: [
      {
        title: "Progress claims that arrive as PDFs",
        body: "Pull the claimed amounts into a record a person checks against the budget and what has been committed, before anything is certified.",
      },
      {
        title: "Variations raised by email",
        body: "Log each request with its cost and programme effect, send it to the person who approves it, and keep the decision with the record.",
      },
      {
        title: "Site records spread across phones",
        body: "Bring the day’s labour, delays and photos into one site diary the project team can search later.",
      },
      {
        title: "Bookings that should become jobs",
        body: "Turn a calendar event, such as a property checkout or an inspection, into a job with an owner, a time window and a checklist.",
      },
    ],
    approachTitle: "How I keep it safe to rely on.",
    approach: [
      {
        title: "Built on how projects run",
        body: "I lead UpScale PM, a client-side project management practice, and it runs its own delivery work on UpScale.Build. I scope from the checks a project manager makes, not from a feature list.",
      },
      {
        title: "AI only where it earns its place",
        body: "Both examples on this page are mostly ordinary software: records kept together and calendars that create jobs. AI is added where reading or sorting unstructured documents is the slow part.",
      },
      {
        title: "A person makes the call",
        body: "Turnz creates turnover jobs from bookings but does not send a cleaner on its own: its automatic dispatch is paused, so a person offers each job. Anything I build for you follows the same rule: software prepares, a person approves.",
      },
      {
        title: "Running costs shown separately",
        body: "AI provider fees, usage limits and ongoing bills are shown separately from my delivery fee before they are introduced.",
      },
    ],
    related: [
      {
        name: "UpScale.Build",
        href: "/work/upscale-build",
        body: "Project controls for property developers: budgets, progress claims, variations and site records in one place, on the web and iOS. UpScale PM uses it on its own projects.",
      },
      {
        name: "Turnz",
        href: "/work/turnz",
        body: "Airbnb, Vrbo and Booking.com calendars become turnover jobs with a cleaning window, checklist and photo record. A person offers each job.",
      },
    ],
    questions: [
      {
        question: "Is this AI, or ordinary software?",
        answer:
          "Often ordinary software. Most of what UpScale.Build and Turnz do is keep records together and turn one event into the next job. AI helps where someone reads or sorts documents all day, such as claim PDFs or a shared inbox, and a person checks the result.",
      },
      {
        question: "Will this replace our project management software?",
        answer:
          "Not necessarily. If a tool you already pay for does the job, I’ll say so. Often the useful first milestone is a smaller piece that fills the gap between the tools you already use.",
      },
      {
        question: "Do we have to use UpScale.Build?",
        answer:
          "No. UpScale.Build is my own product for property developers and client-side project managers. A custom build starts from your workflow, not from it.",
      },
      {
        question: "Can it connect with the tools we already use?",
        answer:
          "Often, but it needs to be scoped. We first map the project workflow, then identify the accounting, document, scheduling or other systems that must share information. Access, provider costs and limits are agreed before they are introduced.",
      },
    ],
  },
];

/** Every service page that is built. `SERVICES` alone drives the homepage cards. */
export const ALL_SERVICES: Service[] = [...SERVICES, ...INDUSTRY_SERVICES];

export function getService(slug: string) {
  return ALL_SERVICES.find((service) => service.slug === slug);
}
