import { CaseStudyPage, caseStudyMetadata } from "@/components/case-study";
import { getCaseStudy } from "@/lib/case-studies";

const study = getCaseStudy("upscale-build");

export const metadata = caseStudyMetadata(study);

export default function UpscaleBuildCaseStudyPage() {
  return <CaseStudyPage study={study} />;
}
