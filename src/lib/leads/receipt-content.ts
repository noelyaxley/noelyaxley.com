export const BRIEF_RECEIPT_SUBJECT = "Your project brief copy";

function safeInlineText(value: string) {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
}

function safeMultilineText(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
}

export function buildBriefReceiptText(input: {
  name: string;
  projectNeed: string;
  submissionId: string;
}) {
  const name = safeInlineText(input.name) || "there";
  const projectNeed = safeMultilineText(input.projectNeed);

  return [
    `Hi ${name},`,
    "",
    "Thanks for sending your brief. I’ve included a copy below.",
    "",
    projectNeed,
    "",
    `Submission reference: ${safeInlineText(input.submissionId)}`,
    "",
    "You can reply to this email if you need to add anything.",
    "",
    "Noel Yaxley",
    "AI Creative",
  ].join("\n");
}
