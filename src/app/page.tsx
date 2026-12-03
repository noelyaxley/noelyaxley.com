import { StudioHome } from "@/components/studio-home";
import { BRAND_NAME, LINKEDIN_URL, PHONE_E164 } from "@/lib/site";

const studioService = {
  "@context": "https://schema.org",
  "@type": "Service",
  "@id": "https://noelyaxley.com/#service",
  url: "https://noelyaxley.com/",
  name: "Business websites, custom software and AI automation",
  serviceType: ["Website design and development", "Custom software development", "Shopify development", "AI automation"],
  brand: { "@type": "Brand", name: BRAND_NAME },
  provider: {
    "@type": "Person",
    "@id": "https://noelyaxley.com/#noel",
    name: "Noel Yaxley",
    url: "https://noelyaxley.com/",
    telephone: PHONE_E164,
    sameAs: [LINKEDIN_URL],
    workLocation: { "@type": "Place", name: "Sydney, Australia" },
  },
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(studioService).replace(/</g, "\\u003c") }}
      />
      <StudioHome />
    </>
  );
}
