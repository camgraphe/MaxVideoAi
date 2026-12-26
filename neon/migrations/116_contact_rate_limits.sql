-- Only contact POSTs. The key is a window-specific HMAC, never a raw address.
CREATE TABLE IF NOT EXISTS public.contact_rate_limits (
  bucket_key text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  attempts smallint NOT NULL CHECK (attempts BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS contact_rate_limits_expiry_idx
  ON public.contact_rate_limits (expires_at);
