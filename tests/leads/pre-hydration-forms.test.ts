import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BriefForm } from "@/components/brief-form";
import { StartLeadForm } from "@/components/start-lead-form";
import { LEAD_CONSENT_LABEL } from "@/lib/lead-sequence/consent-label";

function expectSafeColdForm(markup: string, submitLabel: string) {
  expect(markup).toContain('action="/api/leads"');
  expect(markup).toContain('method="post"');
  expect(markup).toMatch(
    new RegExp(`<button[^>]*disabled=""[^>]*>${submitLabel}</button>`),
  );
}

describe("pre-hydration enquiry forms", () => {
  it("cannot issue a native GET from the /start form", () => {
    expectSafeColdForm(
      renderToStaticMarkup(createElement(StartLeadForm)),
      "Send project enquiry",
    );
  });

  it("keeps /start without a consent checkbox and with its original privacy note", () => {
    const markup = renderToStaticMarkup(createElement(StartLeadForm));
    expect(markup).not.toContain('type="checkbox"');
    expect(markup).toContain("This does not subscribe you to marketing.");
    expect(markup).not.toContain("Follow-up emails only go out");
  });

  it("a campaign alone adds no checkbox", () => {
    const CampaignForm: (props: { campaign: string }) => ReturnType<typeof StartLeadForm> = StartLeadForm;
    expect(renderToStaticMarkup(createElement(CampaignForm, { campaign: "system-guide" }))).not.toContain('type="checkbox"');
  });

  it("adds an unticked consent checkbox and the follow-up note on a lead-magnet form", () => {
    const LeadMagnetForm: (props: { campaign: string; leadMagnet: "system-guide" }) => ReturnType<typeof StartLeadForm> = StartLeadForm;
    const markup = renderToStaticMarkup(createElement(LeadMagnetForm, { campaign: "system-guide", leadMagnet: "system-guide" }));
    expect(markup).not.toContain("This does not subscribe you to marketing.");
    expect(markup).toContain(
      "Noel uses these details to reply to your enquiry. Follow-up emails only go out if you tick the box above, and every one has an unsubscribe link.",
    );
    expectSafeColdForm(markup, "Send project enquiry");
    expect(markup).toMatch(/<input id="start-marketing-consent" type="checkbox" name="marketingConsent"\/>/);
    expect(markup).not.toMatch(/checked/);
    expect(markup).toContain(`<label for="start-marketing-consent">${LEAD_CONSENT_LABEL}</label>`);
  });

  it("cannot issue a native GET from the homepage brief", () => {
    const markup = renderToStaticMarkup(createElement(BriefForm));
    expectSafeColdForm(markup, "Loading form…");
    expect(markup).toContain("The form is loading. Please wait before sending.");
    expect(markup).toContain("We’ll email a copy of your brief to the address above.");
    expect(markup).not.toMatch(/password|sensitive material|live customer records/i);
  });
});
