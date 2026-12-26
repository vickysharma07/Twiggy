-- Additive, idempotent migration: OTP auth, verified contacts, favorites, order-email bookkeeping.
-- Existing users, carts, orders and tokens are preserved.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at timestamp;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_phone_unique') THEN
    ALTER TABLE users ADD CONSTRAINT users_phone_unique UNIQUE (phone);
  END IF;
END $$;
-- Synthetic test accounts (created via /api/eval/token) count as verified so the MCP evals keep working.
UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE email LIKE '%@eval.twiggy.local';

ALTER TABLE tokens ADD COLUMN IF NOT EXISTS expires_at timestamp;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_claimed_at timestamp;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_sent_at timestamp;

CREATE TABLE IF NOT EXISTS otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL,
  channel text NOT NULL,
  destination text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  code_hash text,
  payload jsonb,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamp NOT NULL,
  last_sent_at timestamp NOT NULL DEFAULT now(),
  consumed_at timestamp,
  ip text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_challenges_dest_idx ON otp_challenges (purpose, destination) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  reset_at timestamp NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  ref_id text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, ref_id)
);
