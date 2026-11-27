import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { XeroAccountingAdapter } from "../../src/server/xero/adapter.js";
import { XeroHttpClient } from "../../src/server/xero/client.js";
import { drainXeroAccountingJobs } from "../../src/server/xero/drain.js";

const RUN_INTEGRATION = process.env.RUN_XERO_POSTGRES_INTEGRATION === "1";
const REPO_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

const AGREEMENT_ID = "11111111-1111-4111-8111-111111111111";
const OBLIGATION_ID = "22222222-2222-4222-8222-222222222222";
const SUBSCRIPTION_ID = "33333333-3333-4333-8333-333333333333";
const CONTACT_ID = "44444444-4444-4444-8444-444444444444";
const CLEARING_ID = "55555555-5555-4555-8555-555555555555";
const XERO_INVOICE_ID = "66666666-6666-4666-8666-666666666666";
const XERO_PAYMENT_ID = "77777777-7777-4777-8777-777777777777";

test(
  "real PostgreSQL outbox drains an invoice and dependent gross payment with retry readback",
  { skip: !RUN_INTEGRATION, timeout: 60_000 },
  async () => {
    const billingRoot = process.env.BILLING_SOURCE_ROOT ?? REPO_ROOT;
    const storePath = join(billingRoot, "src/lib/billing/store.ts");
    const migrationPath = join(
      billingRoot,
      "db/migrations/0001_billing.sql",
    );
    assert.equal(
      existsSync(storePath),
      true,
      `Billing store not found at ${storePath}`,
    );
    assert.equal(
      existsSync(migrationPath),
      true,
      `Billing migration not found at ${migrationPath}`,
    );

    const containerName = `xero-ledger-test-${process.pid}-${randomUUID().slice(0, 8)}`;
    let sql;
    let xeroStore;
    try {
      docker([
        "run",
        "--detach",
        "--rm",
        "--pull=never",
        "--name",
        containerName,
        "--env",
        "POSTGRES_PASSWORD=xero_test",
        "--env",
        "POSTGRES_DB=xero_test",
        "--publish",
        "127.0.0.1::5432",
        "postgres:17",
      ]);
      await waitForPostgres(containerName);
      const portOutput = docker([
        "port",
        containerName,
        "5432/tcp",
      ]).trim();
      const port = portOutput.match(/:(\d+)$/)?.[1];
      assert.ok(port, `Could not parse PostgreSQL port from ${portOutput}`);
      const databaseUrl = `postgres://postgres:xero_test@127.0.0.1:${port}/xero_test`;

      docker(
        [
          "exec",
          "--interactive",
          containerName,
          "psql",
          "--username=postgres",
          "--dbname=xero_test",
          "--set=ON_ERROR_STOP=1",
        ],
        readFileSync(migrationPath, "utf8"),
      );
      docker([
        "exec", containerName, "psql", "--username=postgres", "--dbname=xero_test",
        "--set=ON_ERROR_STOP=1", "--command=INSERT INTO billing_migrations (name) VALUES ('0001_billing.sql')",
      ]);
      const migrationRun = spawnSync(
        join(billingRoot, "node_modules/.bin/tsx"),
        ["scripts/billing/migrate.ts"],
        { cwd: billingRoot, env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8" },
      );
      assert.equal(migrationRun.status, 0, migrationRun.stderr || migrationRun.stdout);
      assert.match(migrationRun.stdout, /0001_billing\.sql already applied/);
      assert.match(migrationRun.stdout, /Applied 0002_billing_runtime_identity\.sql/);

      const requireFromBilling = createRequire(join(billingRoot, "package.json"));
      const postgres = requireFromBilling("postgres");
      sql = postgres(databaseUrl, {
        max: 2,
        idle_timeout: 2,
        connect_timeout: 5,
      });
      const billingModule = await import(
        `${pathToFileURL(storePath).href}?integration=${Date.now()}`
      );
      const migrations = await sql`SELECT name FROM billing_migrations ORDER BY name`;
      assert.deepEqual(migrations.map(({ name }) => name), ["0001_billing.sql", "0002_billing_runtime_identity.sql"]);
      const billingStore = new billingModule.BillingStore(sql);
      const productionIdentity = {
        stripeAccountId: "acct_productionfixture",
        xeroOrganisationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        xeroClearingAccountId: CLEARING_ID,
      };
      await assert.rejects(
        billingModule.createXeroAccountingJobStore({ databaseUrl, environment: "production", expectedIdentity: productionIdentity }),
        /identity marker does not match/,
      );
      await sql`
        INSERT INTO billing_runtime_identity (environment, stripe_account_id, xero_organisation_id, xero_clearing_account_id)
        VALUES ('demo', ${productionIdentity.stripeAccountId}, ${productionIdentity.xeroOrganisationId}, ${productionIdentity.xeroClearingAccountId})
      `;
      await assert.rejects(
        billingModule.createXeroAccountingJobStore({ databaseUrl, environment: "production", expectedIdentity: productionIdentity }),
        /identity marker does not match/,
      );
      await sql`UPDATE billing_runtime_identity SET environment='production'`;
      const productionStore = await billingModule.createXeroAccountingJobStore({ databaseUrl, environment: "production", expectedIdentity: productionIdentity });
      await productionStore.close?.();
      xeroStore = await billingModule.createXeroAccountingJobStore({ databaseUrl, environment: "demo" });

      await seedWeeklySubscription(sql);
      await billingStore.upsertSubscriptionPeriod({
        stripeSubscriptionId: "sub_test_weekly",
        stripeInvoiceId: "in_test_week_1",
        stripePaymentIntentId: "pi_test_week_1",
        periodStart: new Date("2026-11-30T00:00:00Z"),
        periodEnd: new Date("2026-12-07T00:00:00Z"),
        amountMinor: 132_000,
        currency: "AUD",
        state: "PAID",
        paidAt: new Date("2026-11-30T00:01:00Z"),
      });

      const provider = createMockXeroProvider();
      const adapter = new XeroAccountingAdapter(
        new XeroHttpClient({
          tokenProvider: { getAccessToken: async () => "mock-token" },
          fetchImpl: provider.fetch,
        }),
      );

      const firstInvoiceAttempt = await drainXeroAccountingJobs(
        xeroStore,
        adapter,
        drainOptions("invoice-first"),
      );
      assert.deepEqual(firstInvoiceAttempt, summary({ retry: 1 }));
      let rows = await readJobs(sql);
      assert.equal(rows.ensure.state, "RETRY");
      assert.equal(rows.ensure.attempts, 1);
      assert.equal(rows.payment.state, "PENDING");
      assert.equal(rows.payment.attempts, 0);
      assert.equal(provider.invoicePutCount, 1);

      await makeRetryDue(sql, "ENSURE_INVOICE");
      const invoiceReadback = await drainXeroAccountingJobs(
        xeroStore,
        adapter,
        drainOptions("invoice-readback"),
      );
      assert.deepEqual(invoiceReadback, summary({ succeeded: 1 }));
      rows = await readJobs(sql);
      assert.equal(rows.ensure.state, "SUCCEEDED");
      assert.equal(rows.ensure.attempts, 2);
      assert.equal(rows.ensure.result.xeroInvoiceId, XERO_INVOICE_ID);
      assert.equal(rows.ensure.result.reused, true);
      assert.equal(provider.invoicePutCount, 1);

      // Simulate an APPLY_PAYMENT job queued before xeroContactId was added to
      // the payload contract. Claiming it must hydrate the immutable agreement
      // accounting snapshot before the adapter can preflight the invoice.
      await sql`
        UPDATE accounting_sync_jobs SET payload=payload - 'xeroContactId'
        WHERE action='APPLY_PAYMENT'
      `;

      const firstPaymentAttempt = await drainXeroAccountingJobs(
        xeroStore,
        adapter,
        drainOptions("payment-first"),
      );
      assert.deepEqual(firstPaymentAttempt, summary({ retry: 1 }));
      rows = await readJobs(sql);
      assert.equal(rows.payment.state, "RETRY");
      assert.equal(rows.payment.attempts, 1);
      assert.equal(rows.payment.payload.xeroInvoiceId, XERO_INVOICE_ID);
      assert.equal(rows.payment.payload.xeroContactId, CONTACT_ID);
      assert.equal(provider.paymentPutCount, 1);
      assert.equal(provider.invoicePreflightGetCount, 1);
      assert.equal(provider.lastPaymentAmount, 1320);
      assert.equal(provider.lastPaymentAccountId, CLEARING_ID);
      assert.equal(provider.lastPaymentIncludedIsReconciled, false);

      await makeRetryDue(sql, "APPLY_PAYMENT");
      const paymentReadback = await drainXeroAccountingJobs(
        xeroStore,
        adapter,
        drainOptions("payment-readback"),
      );
      assert.deepEqual(paymentReadback, summary({ succeeded: 1 }));

      rows = await readJobs(sql);
      assert.equal(rows.payment.state, "SUCCEEDED");
      assert.equal(rows.payment.attempts, 2);
      assert.equal(rows.payment.result.xeroPaymentId, XERO_PAYMENT_ID);
      assert.equal(rows.payment.result.reused, true);
      assert.equal(provider.paymentPutCount, 1);
      assert.equal(provider.invoicePreflightGetCount, 1);
      assert.equal(rows.ensure.last_error_code, null);
      assert.equal(rows.payment.last_error_code, null);

      const [period] = await sql`
        SELECT xero_invoice_id, xero_payment_id
        FROM subscription_periods
        WHERE stripe_invoice_id='in_test_week_1'
      `;
      assert.equal(period.xero_invoice_id, XERO_INVOICE_ID);
      assert.equal(period.xero_payment_id, XERO_PAYMENT_ID);
    } finally {
      await xeroStore?.close?.().catch(() => undefined);
      await sql?.end?.().catch(() => undefined);
      spawnSync("docker", ["rm", "--force", containerName], {
        encoding: "utf8",
      });
    }
  },
);

async function seedWeeklySubscription(sql) {
  await sql`
    INSERT INTO agreements (
      id, agreement_number, version, kind, status, seller_config_version,
      seller_snapshot, client_legal_name, client_email, signed_document_hash,
      signed_document_reference, accepted_at, accepted_by, currency, tax_basis,
      total_minor, weekly_amount_minor, xero_line_amount_minor,
      service_week_anchor_at, accounting_snapshot, terms_url, privacy_url,
      support_email
    ) VALUES (
      ${AGREEMENT_ID}, 'INT-001', 1, 'WEEKLY', 'ACTIVE', 'test-v1',
      ${{ legalName: "Integration Seller" }}, 'Integration Client',
      'integration@example.invalid', ${"a".repeat(64)}, 'integration-signed',
      '2026-11-27T00:00:00Z', 'integration-test', 'AUD', 'GST_INCLUSIVE',
      132000, 132000, 132000, '2026-11-30T00:00:00Z',
      ${{
        xeroContactId: CONTACT_ID,
        clearingAccountId: CLEARING_ID,
        salesAccountCode: "200",
        taxType: "OUTPUT2",
        lineAmountTypes: "INCLUSIVE",
        dueDays: 7,
      }},
      'https://example.invalid/terms', 'https://example.invalid/privacy',
      'support@example.invalid'
    )
  `;
  await sql`
    INSERT INTO payment_obligations (
      id, agreement_id, code, kind, description, amount_minor, state, due_at
    ) VALUES (
      ${OBLIGATION_ID}, ${AGREEMENT_ID}, 'WEEKLY_SUBSCRIPTION',
      'WEEKLY_SUBSCRIPTION', 'Approved weekly delivery', 132000, 'PAID',
      '2026-11-30T00:00:00Z'
    )
  `;
  await sql`
    INSERT INTO subscriptions (
      id, agreement_id, obligation_id, stripe_subscription_id, status,
      billing_cycle_anchor
    ) VALUES (
      ${SUBSCRIPTION_ID}, ${AGREEMENT_ID}, ${OBLIGATION_ID},
      'sub_test_weekly', 'active', '2026-11-30T00:00:00Z'
    )
  `;
}

function createMockXeroProvider() {
  let invoice;
  let payment;
  const state = {
    invoicePutCount: 0,
    invoicePreflightGetCount: 0,
    paymentPutCount: 0,
    lastPaymentAmount: undefined,
    lastPaymentAccountId: undefined,
    lastPaymentIncludedIsReconciled: undefined,
    fetch: async (input, init = {}) => {
      const url = new URL(String(input));
      assert.equal(url.origin, "https://api.xero.com");
      assert.equal(init.headers.authorization, "Bearer mock-token");

      if (url.pathname.endsWith(`/Invoices/${XERO_INVOICE_ID}`) && init.method === "GET") {
        state.invoicePreflightGetCount += 1;
        assert.equal(url.search, "");
        return Response.json({ Invoices: invoice ? [invoice] : [] });
      }
      if (url.pathname.endsWith("/Invoices") && init.method === "GET") {
        assert.match(url.searchParams.get("where") ?? "", /^Reference==/);
        return Response.json({ Invoices: invoice ? [invoice] : [] });
      }
      if (url.pathname.endsWith("/Invoices") && init.method === "PUT") {
        state.invoicePutCount += 1;
        const body = JSON.parse(String(init.body));
        const created = body.Invoices[0];
        assert.equal(created.Status, "AUTHORISED");
        assert.equal(created.CurrencyCode, "AUD");
        assert.equal(init.headers["idempotency-key"].startsWith("nx-invoice-"), true);
        invoice = {
          InvoiceID: XERO_INVOICE_ID,
          InvoiceNumber: "INV-TEST-1",
          Reference: created.Reference,
          Type: "ACCREC",
          Status: "AUTHORISED",
          Total: 1320,
          AmountDue: 1320,
          CurrencyCode: "AUD",
          Contact: { ContactID: CONTACT_ID },
        };
        return new Response(null, { status: 503 });
      }
      if (url.pathname.endsWith("/Payments") && init.method === "GET") {
        return Response.json({ Payments: payment ? [payment] : [] });
      }
      if (url.pathname.endsWith("/Payments") && init.method === "PUT") {
        state.paymentPutCount += 1;
        const body = JSON.parse(String(init.body));
        const created = body.Payments[0];
        state.lastPaymentAmount = created.Amount;
        state.lastPaymentAccountId = created.Account.AccountID;
        state.lastPaymentIncludedIsReconciled =
          Object.hasOwn(created, "IsReconciled");
        assert.equal(init.headers["idempotency-key"].startsWith("nx-payment-"), true);
        payment = {
          PaymentID: XERO_PAYMENT_ID,
          Reference: created.Reference,
          Status: "AUTHORISED",
          Amount: created.Amount,
          Invoice: { InvoiceID: created.Invoice.InvoiceID },
          Account: { AccountID: created.Account.AccountID },
        };
        return new Response(null, { status: 503 });
      }
      throw new Error(`Unexpected mocked Xero request: ${init.method} ${url}`);
    },
  };
  return state;
}

function drainOptions(leaseOwner) {
  return {
    leaseOwner,
    leaseMs: 30_000,
    maxAttempts: 4,
    maxJobs: 1,
    now: () => new Date("2026-11-27T00:00:00Z"),
  };
}

function summary(overrides) {
  return {
    claimed: 1,
    succeeded: 0,
    retry: 0,
    reconciliationRequired: 0,
    deadLetter: 0,
    ...overrides,
  };
}

async function makeRetryDue(sql, action) {
  await sql`
    UPDATE accounting_sync_jobs
    SET next_attempt_at=now() - interval '1 second'
    WHERE action=${action} AND state='RETRY'
  `;
}

async function readJobs(sql) {
  const jobs = await sql`
    SELECT action, state, attempts, payload, result, last_error_code
    FROM accounting_sync_jobs
    ORDER BY action
  `;
  return {
    ensure: jobs.find((job) => job.action === "ENSURE_INVOICE"),
    payment: jobs.find((job) => job.action === "APPLY_PAYMENT"),
  };
}

async function waitForPostgres(containerName) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const ready = spawnSync(
      "docker",
      [
        "exec",
        containerName,
        "psql",
        "--username=postgres",
        "--dbname=xero_test",
        "--tuples-only",
        "--command=SELECT 1",
      ],
      { encoding: "utf8" },
    );
    if (ready.status === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("PostgreSQL 17 container did not become ready in 30 seconds");
}

function docker(args, input) {
  const result = spawnSync("docker", args, {
    encoding: "utf8",
    input,
    maxBuffer: 10 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(
      `docker ${args.join(" ")} failed: ${result.stderr || result.stdout}`,
    );
  }
  return result.stdout;
}
