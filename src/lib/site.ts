export const CONTACT_EMAIL = "noel@upscalepm.com.au";
export const LINKEDIN_URL = "https://linkedin.com/in/noelyaxley";
export const INSTAGRAM_URL = "https://www.instagram.com/nyaxley";

export type Project = {
  index: string;
  name: string;
  label: string;
  description: string;
  proof: string;
  url?: string;
  caseStudyUrl?: string;
  image?: string;
  imageAlt?: string;
  testimonial?: {
    quote: string;
    attribution: string;
    photo: string;
    photoCaption: string;
    photoSource: string;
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
    image: "/proof/upscale-web.png",
    imageAlt:
      "UpScale.Build web project overview for the fictional Civic Square Demonstration project",
  },
  {
    index: "02",
    name: "Surply",
    label: "B2B marketplace / built for Imaginelle",
    description:
      "A documentation-first surplus-material marketplace experience where organisations can assess lots and supporting information before they enquire.",
    proof: "Public journey: browse, assess documentation and enquire.",
    url: "https://surply.com.au/",
    caseStudyUrl: "/work/surply",
    testimonial: {
      quote: "We had excess stock and needed a way to sell it. Noel quickly built a marketplace we now use to trade surplus materials with other manufacturers.",
      attribution: "Will and Gabby Magin, co-founders of Imaginelle",
      photo: "/proof/imaginelle-founders.webp",
      photoCaption: "Gabby and Will at the Imaginelle warehouse.",
      photoSource: "https://imaginelle.com.au/about-imaginelle",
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
    image: "/screenshots/turnz.png",
    imageAlt: "Turnz public website for hosts and cleaners",
  },
  {
    index: "04",
    name: "Nanify",
    label: "Private, two-sided intake",
    description:
      "A private-nanny placement experience with separate household and nanny paths, designed around personal introductions rather than public profiles.",
    proof: "Public household and nanny intake.",
    url: "https://nanify.com.au/",
  },
  {
    index: "05",
    name: "AgeLab",
    label: "Custom Shopify / configurable product",
    description:
      "A custom storefront and formula-builder journey that lets shoppers choose ingredients, amounts and product format.",
    proof: "Custom storefront and product-configuration interface. Public viewing is currently unavailable.",
  },
];

export const NAVIGATION = [
  { label: "Work", href: "#work" },
  { label: "Process", href: "#process" },
  { label: "Ways to work", href: "#ways-to-work" },
  { label: "Questions", href: "#questions" },
];
