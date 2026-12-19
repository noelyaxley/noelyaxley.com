import assert from "node:assert/strict";
import { test } from "vitest";

import {
  CONSENT_VERSION,
  captureProperties,
  createHubSpotLeadClient,
  createNewsletterClient,
  mergeLeadSites,
  shouldSubscribeToNewsletter,
  isAuthorisedCron,
  renderSequenceEmail,
  runLeadSequence,
  unsubscribeProperties,
  unsubscribeToken,
  unsubscribeUrl,
  verifyUnsubscribeToken,
  type DueContact,
  type HubSpotLeadClient,
  type SequenceEmail,
} from "@/lib/lead-sequence/lead-sequence";

const SECRET = "s".repeat(40);
const NOW = new Date("2026-12-18T00:00:00Z");
const DAY = 86_400_000;
const SEQUENCE: SequenceEmail[] = [
  { id: "a", dayOffset: 3, subject: "A", body: "Hi {{firstName}},\n\nFirst.\n\nRead: https://example.com/a", link: "https://example.com/a" },
  { id: "b", dayOffset: 7, subject: "B", body: "Hi {{firstName}},\n\nSecond.", link: "https://example.com/b" },
];

test("capture with consent starts the sequence and records the exact wording", () => {
  const props = captureProperties({ site: "upscalepm", magnet: "director-questions", brand: "UpScale PM", consent: true, sequence: SEQUENCE, now: NOW });
  assert.equal(props.lead_site, "upscalepm");
  assert.equal(props.lead_sites, "upscalepm");
  assert.equal(props.lm_upscalepm_magnet, "director-questions");
  assert.equal(props.lm_upscalepm_captured_at, String(NOW.getTime()));
  assert.equal(props.lm_upscalepm_consent, "granted");
  assert.equal(props.lm_upscalepm_consent_at, String(NOW.getTime()));
  assert.match(props.lm_upscalepm_consent_wording, new RegExp(CONSENT_VERSION));
  assert.equal(props.hs_legal_basis, "Freely given consent from contact");
  assert.equal(props.lm_seq_upscalepm_status, "active");
  assert.equal(props.lm_seq_upscalepm_step, "0");
  assert.equal(Number(props.lm_seq_upscalepm_next_at), NOW.getTime() + 3 * DAY);
});

test("capture without consent never starts a sequence or sets consent", () => {
  const props = captureProperties({ site: "upscalepm", magnet: "x", brand: "B", consent: false, sequence: SEQUENCE, now: NOW });
  assert.equal(props.lm_upscalepm_consent, undefined);
  assert.equal(props.hs_legal_basis, undefined);
  assert.equal(props.lm_seq_upscalepm_status, "no_consent");
  assert.equal(props.lm_seq_upscalepm_next_at, undefined);
});

test("a ticked box re-enrols someone who unsubscribed; an unticked one never does", () => {
  const ticked = captureProperties({ site: "upscalepm", magnet: "x", brand: "B", consent: true, sequence: SEQUENCE, existing: { status: "unsubscribed" }, now: NOW });
  assert.equal(ticked.lm_seq_upscalepm_status, "active");
  assert.equal(ticked.lm_seq_upscalepm_step, "0");
  assert.equal(ticked.lm_upscalepm_consent, "granted");
  const unticked = captureProperties({ site: "upscalepm", magnet: "x", brand: "B", consent: false, sequence: SEQUENCE, existing: { status: "unsubscribed" }, now: NOW });
  assert.equal(unticked.lm_seq_upscalepm_status, undefined);
  assert.equal(unticked.lm_upscalepm_consent, undefined);
  assert.equal(shouldSubscribeToNewsletter({ consent: true, existing: { status: "unsubscribed" } }), true);
  assert.equal(shouldSubscribeToNewsletter({ consent: true, existing: { status: "active" } }), true);
  assert.equal(shouldSubscribeToNewsletter({ consent: false }), false);
});

test("consent is per brand: a capture on one brand never touches another brand's properties", () => {
  const props = captureProperties({ site: "morphpm", magnet: "lab-five-checks", brand: "MorphPM", consent: true, sequence: SEQUENCE, existing: { status: null, sites: "upscalepm" }, now: NOW });
  assert.equal(props.lead_sites, "morphpm;upscalepm");
  assert.ok(Object.keys(props).every((key) => !key.includes("upscalepm")), "no UpScale PM property is written");
  assert.equal(mergeLeadSites("morphpm;upscalepm", "morphpm"), "morphpm;upscalepm");
  assert.equal(mergeLeadSites(null, "surply"), "surply");
});

test("a later capture without consent does not stop an active sequence", () => {
  const props = captureProperties({ site: "upscalepm", magnet: "x", brand: "B", consent: false, sequence: SEQUENCE, existing: { status: "active" }, now: NOW });
  assert.equal(props.lm_seq_upscalepm_status, undefined);
});

test("unsubscribe tokens are site- and contact-bound", () => {
  const token = unsubscribeToken("123", "upscalepm", SECRET);
  assert.ok(verifyUnsubscribeToken("123", "upscalepm", token, SECRET));
  assert.ok(!verifyUnsubscribeToken("124", "upscalepm", token, SECRET));
  assert.ok(!verifyUnsubscribeToken("123", "morphpm", token, SECRET));
  assert.ok(!verifyUnsubscribeToken("123", "upscalepm", token, "x".repeat(40)));
  assert.throws(() => unsubscribeToken("1", "upscalepm", "short"));
  assert.match(unsubscribeUrl("https://upscalepm.com.au", "123", "upscalepm", SECRET), /^https:\/\/upscalepm\.com\.au\/api\/lead-sequence\/unsubscribe\?c=123&t=/);
  assert.deepEqual(unsubscribeProperties("upscalepm", NOW), {
    lm_seq_upscalepm_status: "unsubscribed",
    lm_upscalepm_consent: "withdrawn",
    lm_upscalepm_consent_at: String(NOW.getTime()),
  });
});

test("rendered email escapes the name, links URLs and carries the unsubscribe footer", () => {
  const out = renderSequenceEmail(SEQUENCE[0], { firstName: "<Sam>", brand: "UpScale PM", reason: "you downloaded a checklist", contactLine: "UpScale Project Management, noel@upscalepm.com.au", unsubscribe: "https://u.example/x" });
  assert.match(out.text, /^Hi Sam,/);
  assert.match(out.text, /Unsubscribe: https:\/\/u\.example\/x$/);
  assert.match(out.html, /<a href="https:\/\/example\.com\/a">/);
  assert.doesNotMatch(out.html, /<Sam>/);
  assert.match(renderSequenceEmail(SEQUENCE[0], { firstName: "", brand: "B", reason: "r", contactLine: "c", unsubscribe: "u" }).text, /^Hello,/);
});

function fakeHubSpot(due: DueContact[]) {
  const updates: Array<[string, Record<string, string>]> = [];
  const client: HubSpotLeadClient = {
    async findByEmail() { return null; },
    async getEmail() { return null; },
    async upsertByEmail() { return "1"; },
    async searchDue() { return due; },
    async update(id, props) { updates.push([id, props]); },
  };
  return { client, updates };
}

const render = (email: SequenceEmail) => ({ subject: email.subject, text: email.body, html: email.body });

test("disabled runner sends nothing and writes nothing", async () => {
  const { client, updates } = fakeHubSpot([{ id: "1", email: "a@example.com", firstName: "A", step: 0, capturedAt: NOW.getTime() - 4 * DAY, magnet: "m", properties: {} }]);
  let sends = 0;
  const result = await runLeadSequence({ site: "upscalepm", sequence: SEQUENCE, hubspot: client, enabled: false, send: async () => { sends += 1; }, render, now: NOW, log: () => {} });
  assert.deepEqual(result, { enabled: false, due: 1, sent: 0, completed: 0, failed: 0 });
  assert.equal(sends, 0);
  assert.equal(updates.length, 0);
});

test("enabled runner claims the step before sending, schedules the next and completes at the end", async () => {
  const captured = NOW.getTime() - 4 * DAY;
  const { client, updates } = fakeHubSpot([
    { id: "1", email: "a@example.com", firstName: "A", step: 0, capturedAt: captured, magnet: "m", properties: {} },
    { id: "2", email: "b@example.com", firstName: "B", step: 1, capturedAt: captured, magnet: "m", properties: {} },
    { id: "3", email: "c@example.com", firstName: "C", step: 2, capturedAt: captured, magnet: "m", properties: {} },
  ]);
  const order: string[] = [];
  const result = await runLeadSequence({
    site: "upscalepm", sequence: SEQUENCE, hubspot: client, enabled: true, now: NOW, log: () => {}, render,
    send: async (m) => { order.push(`send:${m.contactId}`); },
  });
  assert.deepEqual(result, { enabled: true, due: 3, sent: 2, completed: 2, failed: 0 });
  assert.deepEqual(updates[0], ["1", { lm_seq_upscalepm_step: "1", lm_seq_upscalepm_next_at: String(captured + 7 * DAY) }]);
  assert.deepEqual(updates[1], ["2", { lm_seq_upscalepm_step: "2", lm_seq_upscalepm_status: "complete" }]);
  assert.deepEqual(updates[2], ["3", { lm_seq_upscalepm_status: "complete" }]);
  assert.deepEqual(order, ["send:1", "send:2"]);
});

test("a failed send is counted and never retried", async () => {
  const { client, updates } = fakeHubSpot([{ id: "1", email: "a@example.com", firstName: "A", step: 0, capturedAt: NOW.getTime() - 4 * DAY, magnet: "m", properties: {} }]);
  const result = await runLeadSequence({ site: "upscalepm", sequence: SEQUENCE, hubspot: client, enabled: true, now: NOW, log: () => {}, render, send: async () => { throw new Error("boom"); } });
  assert.equal(result.failed, 1);
  assert.equal(updates.length, 1, "step was advanced before the send");
});

test("HubSpot client searches only active, due contacts for the site", async () => {
  let body: Record<string, unknown> = {};
  const client = createHubSpotLeadClient("token", async (_url, init) => {
    body = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ results: [{ id: "9", properties: { email: "x@example.com", firstname: "X", lm_seq_morphpm_step: "1", lm_morphpm_captured_at: "2026-12-10T00:00:00Z", lm_morphpm_magnet: "lab-five-checks" } }] }), { status: 200 });
  });
  const due = await client.searchDue("morphpm", NOW, 25);
  assert.equal(due.length, 1);
  assert.deepEqual({ ...due[0], properties: undefined }, { id: "9", email: "x@example.com", firstName: "X", step: 1, capturedAt: Date.parse("2026-12-10T00:00:00Z"), magnet: "lab-five-checks", properties: undefined });
  assert.ok((body.properties as string[]).includes("lm_morphpm_captured_at"));
  assert.deepEqual((body.filterGroups as Array<{ filters: unknown[] }>)[0].filters, [
    { propertyName: "lm_seq_morphpm_status", operator: "EQ", value: "active" },
    { propertyName: "lm_seq_morphpm_next_at", operator: "LTE", value: String(NOW.getTime()) },
  ]);
});

test("cron auth needs the exact bearer secret", () => {
  assert.ok(isAuthorisedCron("Bearer abcdefghijklmnop", "abcdefghijklmnop"));
  assert.ok(!isAuthorisedCron("Bearer wrong", "abcdefghijklmnop"));
  assert.ok(!isAuthorisedCron(null, "abcdefghijklmnop"));
  assert.ok(!isAuthorisedCron("Bearer x", undefined));
});

test("per-contact sequence choice and skip hook", async () => {
  const contact = (id: string, magnet: string): DueContact => ({ id, email: `${id}@example.com`, firstName: null, step: 0, capturedAt: NOW.getTime() - 4 * DAY, magnet, properties: { booked: id === "3" ? "yes" : null } });
  const { client, updates } = fakeHubSpot([contact("1", "pm"), contact("2", "unknown"), contact("3", "pm")]);
  const sent: string[] = [];
  const result = await runLeadSequence({
    site: "upscale_build", hubspot: client, enabled: true, now: NOW, log: () => {}, render,
    sequence: (c) => (c.magnet === "pm" ? SEQUENCE : null),
    skip: async (c) => c.properties.booked === "yes",
    send: async (m) => { sent.push(m.contactId); },
  });
  assert.deepEqual(sent, ["1"]);
  assert.equal(result.completed, 2);
  assert.deepEqual(updates.filter(([id]) => id !== "1").map(([, p]) => p), [{ lm_seq_upscale_build_status: "complete" }, { lm_seq_upscale_build_status: "complete" }]);
});

test("newsletter client is off without beehiiv settings", () => {
  assert.equal(createNewsletterClient({}), null);
  assert.equal(createNewsletterClient({ BEEHIIV_API_KEY: "k" }), null);
  assert.equal(createNewsletterClient({ BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "not-a-pub" }), null);
});

test("newsletter sign-up reactivates on a fresh tick, never sends beehiiv's welcome, and tags the brand", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const client = createNewsletterClient(
    { BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "pub_123", BEEHIIV_NEWSLETTER_LIST_IDS: "nl_a, nl_b" },
    async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ data: { id: "sub_1", status: "validating" } }), { status: 201 });
    },
  );
  assert.ok(client);
  assert.equal(await client.subscribe({ email: "a@example.com", site: "morphpm", magnet: "lab-five-checks", brand: "MorphPM", referringSite: "https://morphpm.com.au" }), "subscribed");
  assert.equal(calls[0].url, "https://api.beehiiv.com/v2/publications/pub_123/subscriptions");
  assert.equal((calls[0].init?.headers as Record<string, string>).authorization, "Bearer k");
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.reactivate_existing, true);
  assert.equal(body.send_welcome_email, false);
  assert.equal(body.utm_source, "morphpm");
  assert.equal(body.utm_campaign, "lab-five-checks");
  assert.deepEqual(body.custom_fields, [{ name: "brand", value: "MorphPM" }]);
  assert.deepEqual(body.newsletter_list_ids, ["nl_a", "nl_b"]);
});

test("newsletter sign-up reports an unsubscribed person as inactive and surfaces failures", async () => {
  const inactive = createNewsletterClient({ BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "pub_1" }, async () =>
    new Response(JSON.stringify({ data: { id: "sub_1", status: "inactive" } }), { status: 200 }));
  assert.equal(await inactive!.subscribe({ email: "a@example.com", site: "surply", magnet: "m", brand: "Surply" }), "inactive");
  const failing = createNewsletterClient({ BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "pub_1" }, async () => new Response("{}", { status: 429 }));
  await assert.rejects(failing!.subscribe({ email: "a@example.com", site: "surply", magnet: "m", brand: "Surply" }), /beehiiv sign-up failed \(429\)/);
});

test("newsletter unsubscribe looks the person up by email, then unsubscribes that subscription", async () => {
  const calls: Array<{ url: string; method?: string; body?: string }> = [];
  const client = createNewsletterClient({ BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "pub_1" }, async (url, init) => {
    calls.push({ url, method: init?.method, body: init?.body ? String(init.body) : undefined });
    return url.includes("/by_email/")
      ? new Response(JSON.stringify({ data: { id: "sub_9", status: "active" } }), { status: 200 })
      : new Response(JSON.stringify({ data: { id: "sub_9", status: "inactive" } }), { status: 200 });
  });
  assert.equal(await client!.unsubscribe("a+b@example.com"), "unsubscribed");
  assert.equal(calls[0].url, "https://api.beehiiv.com/v2/publications/pub_1/subscriptions/by_email/a%2Bb%40example.com");
  assert.deepEqual([calls[1].method, calls[1].url, calls[1].body], ["PUT", "https://api.beehiiv.com/v2/publications/pub_1/subscriptions/sub_9", JSON.stringify({ unsubscribe: true })]);
  const missing = createNewsletterClient({ BEEHIIV_API_KEY: "k", BEEHIIV_PUBLICATION_ID: "pub_1" }, async () => new Response("{}", { status: 404 }));
  assert.equal(await missing!.unsubscribe("x@example.com"), "not_found");
});
