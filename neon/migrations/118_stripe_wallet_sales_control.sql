BEGIN;

CREATE TABLE IF NOT EXISTS public.stripe_wallet_sales_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  cutover_at timestamptz,
  es_approved boolean NOT NULL DEFAULT false CHECK (NOT es_approved OR cutover_at IS NOT NULL),
  paused boolean NOT NULL DEFAULT false
);

INSERT INTO public.stripe_wallet_sales_control (singleton)
VALUES (true) ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.stripe_checkout_customers (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL,
  livemode boolean NOT NULL,
  stripe_customer_id text NOT NULL,
  PRIMARY KEY (user_id, stripe_account_id, livemode),
  UNIQUE (stripe_account_id, livemode, stripe_customer_id)
);

COMMIT;
