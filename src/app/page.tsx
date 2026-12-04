import { JsonLd } from "@/components/json-ld";
import { StudioHome } from "@/components/studio-home";
import { BUSINESS_ID, businessNode, graph, personNode, websiteNode } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

const studioService = {
  "@type": "Service",
  "@id": `${SITE_URL}/#service`,
  url: `${SITE_URL}/`,
  name: "Business websites, custom software and AI automation",
  serviceType: ["Website design and development", "Custom software development", "Shopify development", "AI automation"],
  areaServed: { "@type": "City", name: "Sydney" },
  provider: { "@id": BUSINESS_ID },
};

export default function Home() {
  return (
    <>
      <JsonLd data={graph(websiteNode(), businessNode(), personNode(), studioService)} />
      <StudioHome />
    </>
  );
}
