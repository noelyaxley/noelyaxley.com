CREATE TABLE IF NOT EXISTS ad_enquiries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  submission_id uuid NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  project_need text NOT NULL CHECK (char_length(project_need) BETWEEN 10 AND 2000),
  utm_source varchar(100),
  utm_medium varchar(100),
  utm_campaign varchar(100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ad_enquiries_created_at_idx
  ON ad_enquiries (created_at DESC);

COMMENT ON TABLE ad_enquiries IS
  'Project enquiries submitted through the standalone /start paid landing page.';
