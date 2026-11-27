-- Intentionally empty after migration. A production operator must insert the
-- single approved identity row out of band before the accounting runner can
-- connect this database to live Xero books.
CREATE TABLE billing_runtime_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  environment text NOT NULL CHECK (environment IN ('demo', 'production')),
  stripe_account_id text NOT NULL CHECK (stripe_account_id ~ '^acct_[A-Za-z0-9]+$'),
  xero_organisation_id uuid NOT NULL,
  xero_clearing_account_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
