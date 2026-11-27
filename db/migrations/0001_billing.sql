CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS billing_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing_rate_limits (
  scope text NOT NULL,
  subject text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (scope, subject)
);

CREATE TABLE agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_number text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  kind text NOT NULL CHECK (kind IN ('FIXED_MILESTONE', 'WEEKLY')),
  status text NOT NULL CHECK (status IN ('ACCEPTED', 'READY_FOR_ACCEPTANCE', 'AWAITING_CLIENT', 'COMPLETION_ACCEPTED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
  seller_config_version text NOT NULL,
  seller_snapshot jsonb NOT NULL,
  client_legal_name text NOT NULL,
  client_email text NOT NULL,
  signed_document_hash text NOT NULL CHECK (signed_document_hash ~ '^[a-f0-9]{64}$'),
  signed_document_reference text NOT NULL,
  accepted_at timestamptz NOT NULL,
  accepted_by text NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  tax_basis text NOT NULL CHECK (tax_basis IN ('GST_INCLUSIVE', 'GST_EXCLUSIVE', 'NO_GST')),
  total_minor bigint NOT NULL CHECK (total_minor > 0),
  weekly_amount_minor bigint CHECK (weekly_amount_minor > 0),
  xero_line_amount_minor bigint CHECK (xero_line_amount_minor > 0),
  service_week_anchor_at timestamptz,
  accounting_snapshot jsonb NOT NULL,
  terms_url text NOT NULL,
  privacy_url text NOT NULL,
  support_email text NOT NULL,
  ready_deliverable_version text,
  ready_criteria jsonb,
  ready_evidence_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agreement_number, version),
  CHECK ((kind = 'FIXED_MILESTONE' AND weekly_amount_minor IS NULL AND xero_line_amount_minor IS NULL AND service_week_anchor_at IS NULL) OR
         (kind = 'WEEKLY' AND weekly_amount_minor IS NOT NULL AND xero_line_amount_minor IS NOT NULL AND service_week_anchor_at IS NOT NULL))
);

CREATE TABLE payment_obligations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_id uuid NOT NULL REFERENCES agreements(id),
  code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('MILESTONE_DEPOSIT', 'MILESTONE_COMPLETION', 'WEEKLY_SUBSCRIPTION', 'PARTIAL_WEEK')),
  description text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  state text NOT NULL CHECK (state IN ('LOCKED', 'PAYABLE', 'CHECKOUT_OPEN', 'PROCESSING', 'PAID', 'PAYMENT_FAILED', 'CANCELLED')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  due_at timestamptz,
  xero_invoice_id text,
  xero_invoice_number text,
  stripe_payment_intent_id text UNIQUE,
  stripe_invoice_id text UNIQUE,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agreement_id, code)
);

CREATE TABLE private_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_id uuid NOT NULL REFERENCES agreements(id),
  obligation_id uuid REFERENCES payment_obligations(id),
  purpose text NOT NULL CHECK (purpose IN ('PAYMENT', 'ACCEPTANCE')),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  authenticated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((purpose = 'PAYMENT' AND obligation_id IS NOT NULL) OR (purpose = 'ACCEPTANCE' AND obligation_id IS NULL))
);

CREATE TABLE checkout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_id uuid NOT NULL REFERENCES payment_obligations(id),
  attempt integer NOT NULL CHECK (attempt > 0),
  mode text NOT NULL CHECK (mode IN ('payment', 'subscription')),
  status text NOT NULL CHECK (status IN ('CREATING', 'OPEN', 'COMPLETE', 'EXPIRED', 'FAILED')),
  stripe_session_id text UNIQUE,
  stripe_customer_id text,
  stripe_payment_intent_id text,
  stripe_subscription_id text,
  payment_status text,
  idempotency_key text UNIQUE,
  request_payload jsonb,
  expires_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (obligation_id, attempt)
);
CREATE UNIQUE INDEX checkout_one_active_attempt ON checkout_sessions(obligation_id)
  WHERE status IN ('CREATING', 'OPEN');

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_id uuid NOT NULL UNIQUE REFERENCES agreements(id),
  obligation_id uuid NOT NULL UNIQUE REFERENCES payment_obligations(id),
  stripe_subscription_id text NOT NULL UNIQUE,
  stripe_customer_id text,
  status text NOT NULL,
  billing_cycle_anchor timestamptz NOT NULL,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscription_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  stripe_invoice_id text NOT NULL UNIQUE,
  stripe_payment_intent_id text,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  state text NOT NULL CHECK (state IN ('FINALIZED', 'PAID', 'PAYMENT_FAILED', 'VOID')),
  xero_invoice_id text,
  xero_payment_id text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE acceptance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_id uuid NOT NULL REFERENCES agreements(id),
  deliverable_version text NOT NULL,
  approver_email text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('ACCEPTED', 'CHANGES_REQUIRED')),
  note text,
  criteria_snapshot jsonb NOT NULL,
  evidence_reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agreement_id, deliverable_version, decision)
);

CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  object_id text NOT NULL,
  payload_sha256 text NOT NULL,
  payload jsonb,
  status text NOT NULL CHECK (status IN ('RECEIVED', 'PROCESSING', 'PROCESSED', 'IGNORED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE accounting_sync_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  source_provider text NOT NULL,
  source_object_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('ENSURE_INVOICE', 'APPLY_PAYMENT')),
  payload_version integer NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  depends_on_job_id uuid REFERENCES accounting_sync_jobs(id),
  state text NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'LEASED', 'RETRY', 'SUCCEEDED', 'DEAD_LETTER', 'RECONCILIATION_REQUIRED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_owner text,
  lease_expires_at timestamptz,
  last_error_code text,
  last_error_text text,
  result jsonb,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX accounting_jobs_claimable ON accounting_sync_jobs(state, next_attempt_at, created_at);
CREATE INDEX webhook_events_claimable ON webhook_events(status, next_attempt_at, received_at);
