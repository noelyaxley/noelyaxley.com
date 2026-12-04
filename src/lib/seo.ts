import type { Metadata } from "next";
import {
  BRAND_NAME,
  CONTACT_EMAIL,
  LINKEDIN_URL,
  PHONE_E164,
  SITE_URL,
} from "@/lib/site";

const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "AI Creative by Noel Yaxley — software and automation",
};

export function absoluteUrl(path: string) {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}

/** Metadata for a public page: self-referencing canonical plus matching Open Graph and Twitter cards. */
export function pageMetadata({
  path,
  title,
  description,
  type = "website",
}: {
  path: string;
  title: string;
  description: string;
  type?: "website" | "article" | "profile";
}): Metadata {
  const url = absoluteUrl(path);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: BRAND_NAME,
      locale: "en_AU",
      images: [OG_IMAGE],
      type,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_IMAGE.url],
    },
  };
}

export const PERSON_ID = `${SITE_URL}/#noel`;
export const BUSINESS_ID = `${SITE_URL}/#business`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * Profiles that resolve and describe this Noel Yaxley (checked 2026-12-04).
 * LinkedIn blocks automated checks; it is kept by Noel's decision (5 Dec 2026), in the www form upscalepm.com.au uses.
 */
export const PERSON_SAME_AS = [
  LINKEDIN_URL,
  "https://upscalepm.com.au/about/noel-yaxley",
  "https://upscale.build/about",
  "https://yaxleystudio.com.au/team",
  "https://www.sydneybuildexpo.com/speakers/noel-yaxley",
];

const SYDNEY_ADDRESS = {
  "@type": "PostalAddress",
  addressLocality: "Sydney",
  addressRegion: "NSW",
  addressCountry: "AU",
};

const SYDNEY = {
  "@type": "City",
  name: "Sydney",
  containedInPlace: { "@type": "State", name: "New South Wales" },
};

const KNOWS_ABOUT = [
  "Website design and development",
  "Custom business software",
  "AI workflow automation",
  "Shopify development",
  "Client-side project management",
  "Architecture",
];

/** The person behind the brand. `withCredential` only where the credential is stated on the page. */
export function personNode({ withCredential = false }: { withCredential?: boolean } = {}) {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: "Noel Yaxley",
    url: absoluteUrl("/about"),
    description: withCredential
      ? "Registered architect (NSW) in Sydney who designs and builds websites, business software and AI automation as AI Creative by Noel Yaxley."
      : "Designs and builds websites, business software and AI automation in Sydney as AI Creative by Noel Yaxley.",
    worksFor: { "@id": BUSINESS_ID },
    workLocation: {
      "@type": "Place",
      name: "Sydney, NSW, Australia",
      address: SYDNEY_ADDRESS,
    },
    knowsAbout: KNOWS_ABOUT,
    ...(withCredential
      ? {
          hasCredential: {
            "@type": "EducationalOccupationalCredential",
            credentialCategory: "Registered architect (NSW)",
            recognizedBy: {
              "@type": "Organization",
              name: "NSW Architects Registration Board",
              url: "https://www.architects.nsw.gov.au/",
            },
          },
        }
      : {}),
    sameAs: PERSON_SAME_AS,
  };
}

export function businessNode() {
  return {
    "@type": "ProfessionalService",
    "@id": BUSINESS_ID,
    name: BRAND_NAME,
    alternateName: "AI Creative",
    url: absoluteUrl("/"),
    logo: absoluteUrl("/brand/ai-creative.svg"),
    image: absoluteUrl("/og-image.png"),
    email: CONTACT_EMAIL,
    telephone: PHONE_E164,
    address: SYDNEY_ADDRESS,
    areaServed: SYDNEY,
    founder: { "@id": PERSON_ID },
  };
}

export function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: BRAND_NAME,
    inLanguage: "en-AU",
    publisher: { "@id": BUSINESS_ID },
  };
}

export function breadcrumbNode(trail: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function serviceNode({
  path,
  name,
  serviceType,
  description,
}: {
  path: string;
  name: string;
  serviceType: string;
  description: string;
}) {
  return {
    "@type": "Service",
    "@id": `${absoluteUrl(path)}#service`,
    url: absoluteUrl(path),
    name,
    serviceType,
    description,
    areaServed: SYDNEY,
    provider: { "@id": BUSINESS_ID },
  };
}

export function graph(...nodes: object[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}
