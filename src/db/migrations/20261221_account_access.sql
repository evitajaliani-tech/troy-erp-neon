-- Access is granted by an existing administrator, independently of Neon Auth signup.
-- Existing administrator access remains anchored to ERP_ADMIN_EMAIL.
CREATE TABLE IF NOT EXISTS erp.account_access (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
  display_name text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  permissions text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
