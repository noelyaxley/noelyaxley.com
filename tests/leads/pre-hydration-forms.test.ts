import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BriefForm } from "@/components/brief-form";
import { StartLeadForm } from "@/components/start-lead-form";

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

  it("cannot issue a native GET from the homepage brief", () => {
    const markup = renderToStaticMarkup(createElement(BriefForm));
    expectSafeColdForm(markup, "Loading form…");
    expect(markup).toContain("The form is loading. Please wait before sending.");
    expect(markup).toContain("We’ll email a copy of your brief to the address above.");
    expect(markup).not.toMatch(/password|sensitive material|live customer records/i);
  });
});
