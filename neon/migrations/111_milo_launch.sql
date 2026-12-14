-- Apply once after 96 in a transaction. No activation, backfill, wallet change or grant.
-- Preserve the existing monthly lot and every allocation, including holds across UTC months.
-- Widen the two checks from 63 atomically. An unexpected schema must fail closed.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='studio_assistance_credit_lots'::regclass
    AND conname='studio_assistance_lot_shape_v2' AND convalidated) THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='studio_assistance_credit_lots'::regclass
      AND conname='studio_assistance_credit_lots_check2' AND contype='c' AND convalidated
      AND pg_get_constraintdef(oid) LIKE '%purchase_key%' AND pg_get_constraintdef(oid) LIKE '%period%')
    THEN RAISE EXCEPTION 'Unexpected Milo credit lot schema'; END IF;
    ALTER TABLE studio_assistance_credit_lots
      ADD CONSTRAINT studio_assistance_lot_shape_v2 CHECK (
        (kind IN ('included','launch') AND period IS NOT NULL AND amount_cents IS NULL AND purchase_key IS NULL AND receipt_id IS NULL
          AND (kind='included' OR (total_credits=2500 AND tariff_version IS NOT DISTINCT FROM 'milo-launch-2026-12-14-v1')))
        OR (kind='purchased' AND period IS NULL AND amount_cents IS NOT NULL AND amount_cents IN (200,500,1000)
          AND purchase_key IS NOT NULL AND receipt_id IS NOT NULL AND tariff_version IS NOT NULL AND total_credits=amount_cents*10)
      ),
      DROP CONSTRAINT studio_assistance_credit_lots_check2,
      DROP CONSTRAINT studio_assistance_credit_lots_kind_check;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS studio_assistance_launch_month ON studio_assistance_credit_lots(user_id,period) WHERE kind='launch';
CREATE INDEX IF NOT EXISTS studio_assistance_launch_usage ON studio_assistance_calls(created_at);

-- Turn selections remain compatible with installed mobile clients. Calls always name the actual provider.
CREATE OR REPLACE FUNCTION enforce_milo_launch_route() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE selected text; frozen jsonb; tariff text;
BEGIN
  SELECT model,tariff_snapshot->'runtime',tariff_version INTO selected,frozen,tariff
    FROM studio_assistance_turns WHERE user_id=NEW.user_id AND project_id=NEW.project_id AND request_id=NEW.request_id;
  IF frozen->>'version'='milo-launch-2026-12-14-v1' THEN
    IF NEW.tariff_version IS DISTINCT FROM tariff OR NOT COALESCE((
       (NEW.model=frozen->>'provider' AND (
          (selected='gpt-6-luna' AND NEW.mode='sponsored_luna' AND NEW.model IN ('gpt-6.1-terra','gpt-6-luna') AND frozen->>'reasoning'='high')
          OR (NEW.model='gpt-6.3-astra' AND NEW.mode<>'sponsored_luna' AND NEW.rate_version='openai-astra-standard-global-30m-2026-12-14' AND
            ((selected='gpt-6.1-terra' AND tariff='milo-astra-standard-2026-12-14-v1' AND frozen->>'reasoning'='medium')
             OR (selected='gpt-6.1-sol' AND tariff='milo-astra-max-2026-12-14-v1' AND frozen->>'reasoning'='high')))))
       OR (selected<>'gpt-6-luna' AND NEW.model='gpt-6-luna' AND NEW.mode='sponsored_luna' AND NEW.output_token_bound<=2200)
    ),false) THEN RAISE EXCEPTION 'Invalid frozen Milo launch route'; END IF;
  ELSIF NEW.model='gpt-6.3-astra' OR NEW.tariff_version LIKE 'milo-astra-%' THEN
    RAISE EXCEPTION 'Astra requires a frozen launch selection';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER studio_launch_route BEFORE INSERT ON studio_assistance_calls FOR EACH ROW EXECUTE FUNCTION enforce_milo_launch_route();

-- Same lease, segment and task bounds as 96. Check the selection for ownership and the provider for cost.
CREATE OR REPLACE FUNCTION enforce_studio_task_call_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE selected text; task record; segment_limit integer; has_task boolean:=false; frozen jsonb; owned boolean:=false; expected_output integer;
BEGIN
  IF to_regclass('studio_tasks') IS NOT NULL THEN
    SELECT t.* INTO task FROM studio_tasks t JOIN studio_task_segments s ON s.user_id=t.user_id AND s.project_id=t.project_id AND s.task_request_id=t.request_id
      WHERE s.user_id=NEW.user_id AND s.project_id=NEW.project_id AND s.request_id=NEW.request_id;
    has_task:=FOUND;
  END IF;
  IF has_task THEN
    SELECT max_calls INTO segment_limit FROM studio_task_segments WHERE user_id=NEW.user_id AND project_id=NEW.project_id AND request_id=NEW.request_id;
    IF task.state<>'running' OR task.worker_id IS DISTINCT FROM NEW.lease_id OR task.segment_request_id<>NEW.request_id OR task.lease_expires_at<=clock_timestamp() OR task.deadline_at<=clock_timestamp()
      OR NEW.response_index>=segment_limit
      OR (TG_TABLE_NAME='studio_assistance_calls' AND ((to_jsonb(NEW)->>'output_token_bound')::int>(task.profile_json->>'maxOutputTokens')::int OR (to_jsonb(NEW)->>'input_token_bound')::int>(task.profile_json->>'maxInputTokens')::int)) THEN
      RAISE EXCEPTION 'Task resource bound or worker lease is invalid';
    END IF;
  ELSE
    IF NEW.response_index>3 THEN RAISE EXCEPTION 'Expanded resource bounds require an owned task policy'; END IF;
    IF TG_TABLE_NAME='studio_assistance_calls' AND (to_jsonb(NEW)->>'output_token_bound')::int>2200 THEN
      SELECT model,tariff_snapshot->'runtime' INTO selected,frozen FROM studio_assistance_turns
        WHERE user_id=NEW.user_id AND project_id=NEW.project_id AND request_id=NEW.request_id;
      IF frozen->>'version'='milo-launch-2026-12-14-v1' THEN
        IF frozen->>'provider' IS DISTINCT FROM NEW.model THEN RAISE EXCEPTION 'Launch route mismatch'; END IF;
      ELSIF selected IS DISTINCT FROM NEW.model THEN RAISE EXCEPTION 'Expanded output requires a frozen Milo runtime policy';
      END IF;
      expected_output:=CASE frozen->>'version'
        WHEN 'milo-launch-2026-12-14-v1' THEN CASE WHEN NEW.model='gpt-6-luna' THEN 32000 ELSE 6000 END
        WHEN 'milo-levels-2026-10-29-v1' THEN 6000
        WHEN 'milo-levels-2026-11-08-v2' THEN CASE WHEN NEW.model='gpt-6-luna' THEN 32000 ELSE 6000 END
        ELSE NULL END;
      IF expected_output IS NULL OR frozen->>'maxOutputTokens' IS DISTINCT FROM expected_output::text
        OR (to_jsonb(NEW)->>'output_token_bound')::int>expected_output
        OR frozen->>'reasoning' IS DISTINCT FROM (CASE WHEN NEW.model='gpt-6.3-astra' AND selected='gpt-6.1-terra' THEN 'medium' WHEN NEW.model='gpt-6.1-sol' THEN 'xhigh' ELSE 'high' END) THEN
        RAISE EXCEPTION 'Expanded output requires a frozen Milo runtime policy';
      END IF;
      IF NEW.project_id LIKE 'composer:%' AND to_regclass('prompt_assistance_requests') IS NOT NULL THEN
        SELECT EXISTS(SELECT 1 FROM prompt_assistance_requests r WHERE r.user_id=NEW.user_id AND 'composer:'||r.session_id::text=NEW.project_id
          AND r.request_id=NEW.request_id AND r.model=selected AND r.lease_id=NEW.lease_id AND r.state='preparing'
          AND r.lease_expires_at>clock_timestamp() AND r.call_id IS NULL AND NEW.response_index=0) INTO owned;
      ELSIF to_regclass('studio_image_turns') IS NOT NULL THEN
        SELECT EXISTS(SELECT 1 FROM studio_image_turns r WHERE r.user_id=NEW.user_id AND r.project_id=NEW.project_id AND r.request_id=NEW.request_id
          AND r.lease_id=NEW.lease_id AND r.state='thinking' AND r.lease_expires_at>clock_timestamp()) INTO owned;
      END IF;
      IF NOT owned THEN RAISE EXCEPTION 'Expanded output requires its active owned request lease'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
