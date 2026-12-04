import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";
import { SERVICES } from "@/lib/services";

/** Public, indexable pages. /start (noindex), /pay and /billing are deliberately left out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/work",
    "/work/surply",
    ...SERVICES.map((service) => `/services/${service.slug}`),
    "/about",
  ].map((path) => ({ url: absoluteUrl(path) }));
}
