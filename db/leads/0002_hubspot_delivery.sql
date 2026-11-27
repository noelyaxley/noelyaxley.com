BEGIN;

ALTER TABLE ad_enquiries
  ADD COLUMN IF NOT EXISTS origin varchar(20) NOT NULL DEFAULT 'start',
  ADD COLUMN IF NOT EXISTS hubspot_delivery_state varchar(24),
  ADD COLUMN IF NOT EXISTS hubspot_attempt_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hubspot_next_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS hubspot_lease_id uuid,
  ADD COLUMN IF NOT EXISTS hubspot_lease_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS hubspot_last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS hubspot_delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS hubspot_response_status integer,
  ADD COLUMN IF NOT EXISTS hubspot_result_code varchar(80);

-- Rows already present when CRM delivery is introduced are deliberately not
-- backfilled. New inserts receive the pending default set below.
UPDATE ad_enquiries
SET hubspot_delivery_state = 'excluded'
WHERE hubspot_delivery_state IS NULL;

ALTER TABLE ad_enquiries
  ALTER COLUMN hubspot_delivery_state SET DEFAULT 'pending',
  ALTER COLUMN hubspot_delivery_state SET NOT NULL,
  ALTER COLUMN hubspot_next_attempt_at SET DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ad_enquiries_origin_check'
      AND conrelid = 'ad_enquiries'::regclass
  ) THEN
    ALTER TABLE ad_enquiries
      ADD CONSTRAINT ad_enquiries_origin_check
      CHECK (origin IN ('start', 'homepage'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ad_enquiries_hubspot_delivery_state_check'
      AND conrelid = 'ad_enquiries'::regclass
  ) THEN
    ALTER TABLE ad_enquiries
      ADD CONSTRAINT ad_enquiries_hubspot_delivery_state_check
      CHECK (
        hubspot_delivery_state IN (
          'excluded',
          'pending',
          'processing',
          'retry',
          'delivered',
          'reconciliation',
          'rejected'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ad_enquiries_hubspot_attempt_count_check'
      AND conrelid = 'ad_enquiries'::regclass
  ) THEN
    ALTER TABLE ad_enquiries
      ADD CONSTRAINT ad_enquiries_hubspot_attempt_count_check
      CHECK (hubspot_attempt_count >= 0);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS ad_enquiries_hubspot_pending_idx
  ON ad_enquiries (hubspot_next_attempt_at, id)
  WHERE hubspot_delivery_state IN ('pending', 'retry');

CREATE INDEX IF NOT EXISTS ad_enquiries_hubspot_processing_idx
  ON ad_enquiries (hubspot_lease_expires_at, id)
  WHERE hubspot_delivery_state = 'processing';

COMMENT ON COLUMN ad_enquiries.hubspot_delivery_state IS
  'Durable HubSpot form-delivery state. Existing pre-integration rows are excluded.';

COMMENT ON TABLE ad_enquiries IS
  'Project enquiries submitted through the homepage and /start forms.';

COMMIT;
