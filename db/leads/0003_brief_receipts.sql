BEGIN;

CREATE TABLE IF NOT EXISTS brief_receipt_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id bigint NOT NULL UNIQUE REFERENCES ad_enquiries(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL UNIQUE,
  to_email text NOT NULL CHECK (char_length(to_email) BETWEEN 3 AND 254),
  reply_to_email text NOT NULL CHECK (char_length(reply_to_email) BETWEEN 3 AND 254),
  from_email text CHECK (char_length(from_email) BETWEEN 3 AND 254),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  text_body text NOT NULL CHECK (char_length(text_body) BETWEEN 1 AND 10000),
  idempotency_key varchar(256) NOT NULL UNIQUE,
  delivery_state varchar(24) NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  first_attempt_at timestamptz,
  next_attempt_at timestamptz DEFAULT now(),
  lease_id uuid,
  lease_expires_at timestamptz,
  last_attempt_at timestamptz,
  delivered_at timestamptz,
  provider_message_id varchar(200),
  response_status integer,
  result_code varchar(80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brief_receipt_outbox_delivery_state_check CHECK (
    delivery_state IN (
      'pending',
      'processing',
      'retry',
      'delivered',
      'reconciliation',
      'rejected'
    )
  )
);

CREATE INDEX IF NOT EXISTS brief_receipt_outbox_pending_idx
  ON brief_receipt_outbox (next_attempt_at, id)
  WHERE delivery_state IN ('pending', 'retry');

CREATE INDEX IF NOT EXISTS brief_receipt_outbox_processing_idx
  ON brief_receipt_outbox (lease_expires_at, id)
  WHERE delivery_state = 'processing';

COMMENT ON TABLE brief_receipt_outbox IS
  'Durable, idempotent plain-text receipt queue for new homepage project briefs only.';

COMMIT;
