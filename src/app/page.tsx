import { StudioHome } from "@/components/studio-home";
import { LINKEDIN_URL } from "@/lib/site";

const studioService = {
  "@context": "https://schema.org",
  "@type": "Service",
  "@id": "https://noelyaxley.com/#service",
  url: "https://noelyaxley.com/",
  name: "Business websites and custom software development",
  serviceType: ["Website design and development", "Custom software development", "Shopify development"],
  provider: {
    "@type": "Person",
    "@id": "https://noelyaxley.com/#noel",
    name: "Noel Yaxley",
    url: "https://noelyaxley.com/",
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
