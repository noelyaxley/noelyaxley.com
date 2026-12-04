export const BRAND_NAME = "AI Creative by Noel Yaxley";
export const SITE_URL = "https://noelyaxley.com";
/** Sent to HubSpot as the homepage form context (`src/lib/leads/hubspot.ts`); kept stable for CRM reporting. */
export const HOME_TITLE = `${BRAND_NAME} — AI automation, websites and software in Sydney.`;
/** The homepage `<title>`, kept within 60 characters for search results. */
export const HOME_META_TITLE = `${BRAND_NAME} | AI Automation & Software Sydney`;
export const HOME_DESCRIPTION =
  "Websites, business software and AI automation in Sydney, designed and built by Noel Yaxley. Get a written scope and fixed price for your first milestone.";
export const START_TITLE = `Start a website or software project | ${BRAND_NAME}`;

export const CONTACT_EMAIL = "noel@noelyaxley.com";
export const PHONE_DISPLAY = "02 9090 4480";
export const PHONE_E164 = "+61290904480";
export const PHONE_HREF = `tel:${PHONE_E164}`;
export const LINKEDIN_URL = "https://www.linkedin.com/in/noelyaxley/";
export const INSTAGRAM_URL = "https://www.instagram.com/nyaxley";

export type ProjectScreen = {
  src: string;
  width: number;
  height: number;
};

export type Project = {
  index: string;
  name: string;
  label: string;
  description: string;
  proof: string;
  url: string;
  linkLabel: string;
  caseStudyUrl?: string;
  screens: {
    windowLabel: string;
    web: ProjectScreen & { alt: string };
    tablet?: ProjectScreen;
    phone: ProjectScreen & { label?: string };
  };
  testimonial?: {
    id: string;
    quote: string;
    name: string;
    role: string;
    photo: string;
    photoAlt: string;
    photoVariant?: "imaginelle";
    source?: string;
    sourceLabel?: string;
  };
};

export const PROJECTS: Project[] = [
  {
    index: "01",
    name: "UpScale.Build",
    label: "Project controls / web, iPhone + iPad",
    description:
      "A project workspace that brings cost position, claims, variations and site records into one recognisable journey across devices.",
    proof: "Web, iPhone and iPad interfaces shown with fictional project data.",
    url: "https://upscale.build/",
    linkLabel: "Visit UpScale.Build",
    caseStudyUrl: "/work/upscale-build",
    screens: {
      windowLabel: "Web / project overview",
      web: {
        src: "/proof/upscale-web.png",
        width: 1600,
        height: 900,
        alt: "UpScale.Build web project overview using fictional demonstration data",
      },
      tablet: { src: "/proof/upscale-ipad.png", width: 2752, height: 2064 },
      phone: { src: "/proof/upscale-iphone.png", width: 1284, height: 2778, label: "iPhone" },
    },
    testimonial: {
      id: "upscale-build-testimonial",
      quote:
        "We used UpScale.Build to share documents and track project activity in one place. I was impressed by how well the platform Noel built for his own team kept ours aligned throughout delivery.",
      name: "Steve Rodriguez",
      role: "CEO, Granville Diggers Club",
      photo: "/proof/granville-ceo.webp",
      photoAlt: "",
    },
  },
  {
    index: "02",
    name: "Surply",
    label: "B2B marketplace / built for Imaginelle",
    description:
      "A documentation-first surplus-material marketplace experience where organisations can assess lots and supporting information before they enquire.",
    proof: "Public journey: browse, assess documentation and enquire.",
    url: "https://surply.com.au/",
    linkLabel: "Visit Surply",
    caseStudyUrl: "/work/surply",
    screens: {
      windowLabel: "surply.com.au",
      web: {
        src: "/proof/surply-web.webp",
        width: 1600,
        height: 1000,
        alt: "Surply home page with routes to browse materials or sell surplus",
      },
      phone: { src: "/proof/surply-mobile.webp", width: 600, height: 1298 },
    },
    testimonial: {
      id: "surply-testimonial",
      quote:
        "We had excess stock and needed a way to sell it. Noel quickly built a marketplace we now use to trade surplus materials with other manufacturers.",
      name: "Will and Gabby Magin",
      role: "co-founders of Imaginelle",
      photo: "/proof/imaginelle-founders.webp",
      photoAlt: "Imaginelle founders Gabby and Will standing between warehouse shelves",
      photoVariant: "imaginelle",
      source: "https://imaginelle.com.au/about-imaginelle",
      sourceLabel: "Gabby and Will at the Imaginelle warehouse.",
    },
  },
  {
    index: "03",
    name: "Turnz",
    label: "Booking calendar to turnover coordination",
    description:
      "A two-sided short-term-rental turnover experience connecting calendar timing, cleaner instructions, status and photo evidence.",
    proof: "Public host and cleaner journey.",
    url: "https://www.turnz.com.au/",
    linkLabel: "Visit Turnz",
    caseStudyUrl: "/work/turnz",
    screens: {
      windowLabel: "turnz.com.au",
      web: {
        src: "/proof/turnz-web.webp",
        width: 1600,
        height: 1000,
        alt: "Turnz home page with separate routes for hosts and cleaners",
      },
      phone: { src: "/proof/turnz-mobile.webp", width: 600, height: 1298 },
    },
  },
  {
    index: "04",
    name: "AgeLab",
    label: "Custom Shopify store / formula builder",
    description:
      "A custom Shopify storefront where shoppers create their own formula, as a capsule or a powder sachet. They choose ingredients, set the amounts and see the running total.",
    proof: "In development. The builder is open to try; nothing is on sale and choices are not saved.",
    url: "https://agelab.com.au/builder",
    linkLabel: "Create your own formula",
    caseStudyUrl: "/work/agelab",
    screens: {
      windowLabel: "agelab.com.au / formula builder",
      web: {
        src: "/proof/agelab-web.webp",
        width: 1600,
        height: 1000,
        alt: "AgeLab formula builder with three ingredients and their amounts in a capsule",
      },
      phone: { src: "/proof/agelab-mobile.webp", width: 600, height: 1298 },
    },
  },
  {
    index: "05",
    name: "Nanify",
    label: "Private, two-sided intake",
    description:
      "A private-nanny placement experience with separate household and nanny paths, designed around personal introductions rather than public profiles.",
    proof: "Public household and nanny intake.",
    url: "https://nanify.com.au/",
    linkLabel: "Visit Nanify",
    screens: {
      windowLabel: "nanify.com.au",
      web: {
        src: "/proof/nanify-web.webp",
        width: 1600,
        height: 1000,
        alt: "Nanify home page inviting households to request an introduction",
      },
      phone: { src: "/proof/nanify-mobile.webp", width: 600, height: 1298 },
    },
  },
];

export const NAVIGATION = [
  { label: "Work", href: "#work" },
  { label: "Process", href: "#process" },
  { label: "Ways to work", href: "#ways-to-work" },
  { label: "Questions", href: "#questions" },
];

/** Crawlable pages linked from the homepage and footer. Service pages are defined in `@/lib/services`. */
export const SERVICE_LINKS = [
  { label: "AI workflow automation", href: "/services/ai-workflow-automation-sydney" },
  { label: "Custom business software", href: "/services/custom-business-software-sydney" },
  { label: "Websites for service businesses", href: "/services/high-converting-websites-sydney" },
  {
    label: "AI for construction and property",
    href: "/services/ai-automation-construction-property-sydney",
  },
];

export const PAGE_LINKS = [
  { label: "Work", href: "/work" },
  ...SERVICE_LINKS,
  { label: "About Noel", href: "/about" },
];
