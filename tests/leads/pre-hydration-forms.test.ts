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

  it("shows no consent checkbox on /start", () => {
    expect(renderToStaticMarkup(createElement(StartLeadForm))).not.toContain('type="checkbox"');
  });

  it("adds an unticked consent checkbox with the stored wording on a campaign page", () => {
    const CampaignForm: (props: { campaign: string }) => ReturnType<typeof StartLeadForm> = StartLeadForm;
    const markup = renderToStaticMarkup(createElement(CampaignForm, { campaign: "system-guide" }));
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
