-- Creator lots are promotional discount receipts, never cash top-ups. The amount on
-- a media charge stays the full quote; its restricted funding is recorded separately.
CREATE UNIQUE INDEX IF NOT EXISTS creator_grant_issue_unique
  ON app_receipts ((metadata->>'creator_issue')) WHERE type = 'discount' AND metadata ? 'creator_issue';
CREATE INDEX IF NOT EXISTS creator_grant_owner ON app_receipts (user_id,id)
  WHERE type = 'discount' AND metadata ? 'creator_issue';
-- Refund producers can supply a job ID, a stringified receipt ID or both.
CREATE INDEX IF NOT EXISTS creator_charge_receipt_reference ON app_receipts ((id::text))
  WHERE type = 'charge' AND metadata ? 'creator_applied_cents';
CREATE TABLE IF NOT EXISTS creator_wallet_allocations (
  charge_id bigint NOT NULL REFERENCES app_receipts(id),
  lot_id bigint NOT NULL REFERENCES app_receipts(id),
  spent_cents integer NOT NULL CHECK (spent_cents > 0),
  returned_cents integer NOT NULL DEFAULT 0 CHECK (returned_cents BETWEEN 0 AND spent_cents),
  PRIMARY KEY (charge_id,lot_id)
);

CREATE TABLE IF NOT EXISTS creator_wallet_refunds (
  refund_id bigint PRIMARY KEY REFERENCES app_receipts(id),
  charge_id bigint NOT NULL REFERENCES app_receipts(id),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  creator_cents integer NOT NULL CHECK (creator_cents BETWEEN 0 AND amount_cents)
);
CREATE INDEX IF NOT EXISTS creator_wallet_refunds_charge ON creator_wallet_refunds(charge_id);

CREATE OR REPLACE FUNCTION grant_creator_wallet_credit(owner_id text, issue_id text, cents integer, expiry timestamptz)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE previous app_receipts%ROWTYPE;
BEGIN
  IF owner_id IS NULL OR owner_id = '' OR issue_id IS NULL OR issue_id = '' OR cents IS NULL OR cents <= 0 OR expiry IS NULL THEN
    RAISE EXCEPTION 'Invalid creator grant';
  END IF;
  INSERT INTO app_receipts (user_id,type,amount_cents,currency,description,billing_product_key,metadata)
  VALUES (owner_id,'discount',cents,'USD','Creator program credit','creator_reward',jsonb_build_object(
    'creator_issue',issue_id,'creator_expires_at',expiry,'creator_remaining_cents',cents)) ON CONFLICT DO NOTHING;
  IF FOUND THEN
    IF expiry <= statement_timestamp() THEN RAISE EXCEPTION 'Creator grant already expired'; END IF;
  ELSE
    SELECT * INTO STRICT previous FROM app_receipts WHERE type='discount' AND metadata->>'creator_issue'=issue_id;
    IF previous.user_id<>owner_id OR previous.amount_cents<>cents THEN RAISE EXCEPTION 'Conflicting creator grant'; END IF;
  END IF;
END $$;

-- Keep these pairs in sync with frontend/config/creator-credit-models.json.
CREATE OR REPLACE FUNCTION creator_wallet_generation_eligible(engine_id text, output_resolution text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE((engine_id, output_resolution) IN (
    ('seedance-2-0-mini', '480p'),
    ('seedance-2-0-mini', '720p'),
    ('seedance-2-0-fast', '480p'),
    ('seedance-2-0-fast', '720p')
  ), false)
$$;

CREATE OR REPLACE FUNCTION allocate_creator_wallet_funding() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original app_receipts%ROWTYPE;
  lot record;
  needed integer;
  part integer;
  restored integer := 0;
  previously_refunded bigint;
  previously_unrestricted bigint;
BEGIN
  IF NEW.type='charge' THEN
    needed := COALESCE((NEW.metadata->>'creator_applied_cents')::integer,0);
    IF NEW.metadata->'creator_only' = 'true'::jsonb AND needed IS DISTINCT FROM NEW.amount_cents THEN
      RAISE EXCEPTION 'Invalid restricted creator funding';
    END IF;
    IF needed=0 THEN RETURN NULL; END IF;
    IF needed<0 OR needed>NEW.amount_cents OR NEW.currency IS DISTINCT FROM 'USD' OR NEW.surface IS DISTINCT FROM 'video'
       OR NOT creator_wallet_generation_eligible(NEW.metadata->>'creator_engine', NEW.metadata->>'creator_resolution')
       OR NEW.billing_product_key IS NOT NULL OR NEW.job_id IS NULL OR NEW.stripe_payment_intent_id IS NOT NULL OR NEW.stripe_charge_id IS NOT NULL THEN
       RAISE EXCEPTION 'Invalid restricted creator funding';
    END IF;
    FOR lot IN SELECT id,(metadata->>'creator_remaining_cents')::int AS available FROM app_receipts
      WHERE user_id=NEW.user_id AND type='discount' AND metadata ? 'creator_issue'
        AND (metadata->>'creator_remaining_cents')::int>0 AND (metadata->>'creator_expires_at')::timestamptz>statement_timestamp()
      ORDER BY (metadata->>'creator_expires_at')::timestamptz,id FOR UPDATE LOOP
      part := LEAST(needed,lot.available);
      INSERT INTO creator_wallet_allocations (charge_id,lot_id,spent_cents) VALUES(NEW.id,lot.id,part);
      UPDATE app_receipts SET metadata=jsonb_set(metadata,'{creator_remaining_cents}',to_jsonb(lot.available-part)) WHERE id=lot.id;
      needed := needed-part;
      EXIT WHEN needed=0;
    END LOOP;
    IF needed<>0 THEN RAISE EXCEPTION 'Insufficient creator credit'; END IF;
  ELSE
    -- Run only after a refund really inserted (including ON CONFLICT DO NOTHING).
    -- Use the original allocation even after expiry; restored credit keeps the lot's deadline.
    IF NEW.stripe_payment_intent_id IS NOT NULL OR NEW.stripe_charge_id IS NOT NULL OR
       COALESCE(NEW.metadata->>'original_stripe_payment_intent_id','')<>'' OR COALESCE(NEW.metadata->>'original_stripe_charge_id','')<>'' THEN RETURN NULL; END IF;
    SELECT * INTO original FROM app_receipts WHERE type='charge' AND metadata ? 'creator_applied_cents'
      AND (job_id=NEW.job_id OR id::text=NEW.metadata->>'original_receipt_id') LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF original.user_id IS DISTINCT FROM NEW.user_id
       OR (NEW.job_id IS NOT NULL AND NEW.job_id IS DISTINCT FROM original.job_id)
       OR (NEW.metadata->>'original_receipt_id' IS NOT NULL AND NEW.metadata->>'original_receipt_id' <> original.id::text) THEN
      RAISE EXCEPTION 'Conflicting creator refund reference';
    END IF;
    SELECT COALESCE(SUM(amount_cents),0), COALESCE(SUM(amount_cents-creator_cents),0)
      INTO previously_refunded,previously_unrestricted FROM creator_wallet_refunds WHERE charge_id=original.id;
    IF previously_refunded+NEW.amount_cents>original.amount_cents OR upper(COALESCE(NEW.currency,'USD'))<>'USD'
       THEN RAISE EXCEPTION 'Invalid creator refund'; END IF;
    -- Preserve the unrestricted share first on a partial refund. Never restore more than the original split.
    needed := GREATEST(0, NEW.amount_cents -
      (original.amount_cents-(original.metadata->>'creator_applied_cents')::int-previously_unrestricted));
    FOR lot IN SELECT a.lot_id,a.spent_cents-a.returned_cents AS refundable FROM creator_wallet_allocations a
      JOIN app_receipts g ON g.id=a.lot_id WHERE a.charge_id=original.id AND a.spent_cents>a.returned_cents
      ORDER BY (g.metadata->>'creator_expires_at')::timestamptz,g.id FOR UPDATE OF a,g LOOP
      EXIT WHEN needed=0;
      part := LEAST(needed,lot.refundable);
      UPDATE creator_wallet_allocations SET returned_cents=returned_cents+part WHERE charge_id=original.id AND lot_id=lot.lot_id;
      UPDATE app_receipts SET metadata=jsonb_set(metadata,'{creator_remaining_cents}',to_jsonb((metadata->>'creator_remaining_cents')::int+part)) WHERE id=lot.lot_id;
      needed := needed-part;
      restored := restored+part;
    END LOOP;
    IF needed<>0 THEN RAISE EXCEPTION 'Creator credit already refunded'; END IF;
    INSERT INTO creator_wallet_refunds(refund_id,charge_id,amount_cents,creator_cents) VALUES(NEW.id,original.id,NEW.amount_cents,restored);
    IF restored>0 THEN
      UPDATE app_receipts SET metadata=COALESCE(metadata,'{}'::jsonb)||jsonb_build_object('creator_applied_cents',restored) WHERE id=NEW.id;
    END IF;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS allocate_creator_wallet_funding ON app_receipts;
CREATE TRIGGER allocate_creator_wallet_funding AFTER INSERT ON app_receipts FOR EACH ROW
  WHEN ((NEW.type='charge' AND NEW.metadata ?| ARRAY['creator_applied_cents','creator_only']) OR NEW.type='refund')
  EXECUTE FUNCTION allocate_creator_wallet_funding();
