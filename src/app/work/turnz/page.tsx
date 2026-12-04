import { CaseStudyPage, caseStudyMetadata } from "@/components/case-study";
import { getCaseStudy } from "@/lib/case-studies";

const study = getCaseStudy("turnz");

export const metadata = caseStudyMetadata(study);

export default function TurnzCaseStudyPage() {
  return <CaseStudyPage study={study} />;
}
