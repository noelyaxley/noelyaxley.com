import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";
import { CASE_STUDIES } from "@/lib/case-studies";
import { ALL_SERVICES } from "@/lib/services";

/** Public, indexable pages. /start (noindex), /pay and /billing are deliberately left out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/work",
    "/work/surply",
    "/work/idea-to-working-project",
    ...CASE_STUDIES.map((study) => `/work/${study.slug}`),
    ...ALL_SERVICES.map((service) => `/services/${service.slug}`),
    "/about",
  ].map((path) => ({ url: absoluteUrl(path) }));
}
