import { CaseStudyPage, caseStudyMetadata } from "@/components/case-study";
import { getCaseStudy } from "@/lib/case-studies";

const study = getCaseStudy("agelab");

export const metadata = caseStudyMetadata(study);

export default function AgelabCaseStudyPage() {
  return <CaseStudyPage study={study} />;
}
