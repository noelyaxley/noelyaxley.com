import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  claimBriefReceiptDelivery,
  finalizeBriefReceiptDelivery,
  parkExpiredBriefReceiptLeases,
} from "@/lib/leads/receipt-delivery-store";
import { storeLead } from "@/lib/leads/store";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
    throw new Error("Brief receipt integration tests require a loopback-only PostgreSQL database");
  }
}

const describeDatabase = databaseUrl ? describe : describe.skip;
const testSchema = `brief_receipt_test_${randomUUID().replaceAll("-", "")}`;
let adminSql: Sql;
let sql: Sql;

function homepageLead() {
  return {
    submissionId: randomUUID(),
    origin: "homepage" as const,
    name: "Ada Lovelace",
    email: "ada@example.com",
    projectNeed: "PROJECT BRIEF\nBuild a clearer client portal.",
    utmSource: undefined,
    utmMedium: undefined,
    utmCampaign: undefined,
  };
}

describeDatabase("brief receipt PostgreSQL integration", () => {
  beforeAll(async () => {
    adminSql = postgres(databaseUrl!, { max: 1 });
    await adminSql.unsafe(`CREATE SCHEMA "${testSchema}"`);
    sql = postgres(databaseUrl!, {
      max: 1,
      connection: { search_path: testSchema },
    });
    for (const migration of [
      "0001_ad_enquiries.sql",
      "0002_hubspot_delivery.sql",
      "0003_brief_receipts.sql",
    ]) {
      const source = await readFile(resolve(process.cwd(), "db/leads", migration), "utf8");
      await sql.unsafe(source);
    }
  });

  beforeEach(async () => {
    await sql.unsafe(
      "TRUNCATE brief_receipt_outbox, ad_enquiries RESTART IDENTITY CASCADE",
    );
  });

  afterAll(async () => {
    await sql?.end();
    await adminSql?.unsafe(`DROP SCHEMA "${testSchema}" CASCADE`);
    await adminSql?.end();
  });

  it("queues only a new homepage brief and deduplicates the submission atomically", async () => {
    const homepage = homepageLead();
    await expect(storeLead(homepage, sql)).resolves.toBe("created");
    await expect(storeLead(homepage, sql)).resolves.toBe("duplicate");
    await expect(storeLead({
      ...homepageLead(),
      origin: "start",
    }, sql)).resolves.toBe("created");

    const rows = await sql<{
      to_email: string;
      reply_to_email: string;
      text_body: string;
    }[]>`
      SELECT to_email, reply_to_email, text_body
      FROM brief_receipt_outbox
      ORDER BY id
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      to_email: "ada@example.com",
      reply_to_email: "noel@upscalepm.com.au",
    });
    expect(rows[0]?.text_body).toContain(homepage.projectNeed);
  });

  it("claims and finalizes a delivered receipt with terminal scheduling fields cleared", async () => {
    const homepage = homepageLead();
    await storeLead(homepage, sql);
    const now = new Date();
    const leaseId = randomUUID();
    const fromEmail = "AI Creative by Noel Yaxley <briefs@noelyaxley.com>";
    const receipt = await claimBriefReceiptDelivery(sql, leaseId, now, fromEmail);
    expect(receipt).toMatchObject({
      submissionId: homepage.submissionId,
      toEmail: homepage.email,
      fromEmail,
    });

    await finalizeBriefReceiptDelivery(sql, receipt!.id, leaseId, now, {
      state: "delivered",
      status: 200,
      resultCode: "accepted",
      providerMessageId: "email_123",
      deliveredAt: now,
    });

    const [row] = await sql<{
      delivery_state: string;
      next_attempt_at: Date | null;
      provider_message_id: string | null;
    }[]>`
      SELECT delivery_state, next_attempt_at, provider_message_id
      FROM brief_receipt_outbox
      WHERE submission_id = ${homepage.submissionId}::uuid
    `;
    expect(row).toMatchObject({
      delivery_state: "delivered",
      next_attempt_at: null,
      provider_message_id: "email_123",
    });
  });

  it("recovers a fresh expired lease but reconciles a delayed stale retry", async () => {
    const homepage = homepageLead();
    await storeLead(homepage, sql);
    const firstAttempt = new Date();
    const receipt = await claimBriefReceiptDelivery(
      sql,
      randomUUID(),
      firstAttempt,
      "AI Creative by Noel Yaxley <briefs@noelyaxley.com>",
    );
    expect(receipt?.submissionId).toBe(homepage.submissionId);

    const recovered = await parkExpiredBriefReceiptLeases(
      sql,
      new Date(firstAttempt.getTime() + 3 * 60_000),
    );
    expect(recovered).toEqual({ expiredLeases: 1, retry: 1, reconciliation: 0 });

    await sql`
      UPDATE brief_receipt_outbox
      SET
        first_attempt_at = ${new Date(firstAttempt.getTime() - 24 * 60 * 60_000)},
        next_attempt_at = ${new Date(firstAttempt.getTime() + 4 * 60_000)}
      WHERE submission_id = ${homepage.submissionId}::uuid
    `;
    const parked = await parkExpiredBriefReceiptLeases(
      sql,
      new Date(firstAttempt.getTime() + 5 * 60_000),
    );
    expect(parked).toEqual({ expiredLeases: 0, retry: 0, reconciliation: 1 });

    const [row] = await sql<{
      delivery_state: string;
      next_attempt_at: Date | null;
      result_code: string;
    }[]>`
      SELECT delivery_state, next_attempt_at, result_code
      FROM brief_receipt_outbox
      WHERE submission_id = ${homepage.submissionId}::uuid
    `;
    expect(row).toMatchObject({
      delivery_state: "reconciliation",
      next_attempt_at: null,
      result_code: "idempotency_window_expired",
    });
  });
});
