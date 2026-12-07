-- Auth-only read for the published plugin. Only the application service role may call it.
BEGIN;

CREATE OR REPLACE FUNCTION public.openai_plugin_consent_window(
  p_from timestamptz, p_until timestamptz, p_exclude_user_ids uuid[]
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
DECLARE
  client CONSTANT uuid := '70943edb-dbf5-45f1-be3b-fa228311e515';
  excluded CONSTANT uuid[] := coalesce(p_exclude_user_ids, ARRAY[]::uuid[]);
  result jsonb;
BEGIN
  IF p_from IS NULL OR p_until IS NULL OR p_until <= p_from
     OR p_until - p_from > interval '31 days' OR p_until > now() + interval '1 minute' THEN
    RAISE EXCEPTION 'Invalid reporting window';
  END IF;
  WITH cohort AS MATERIALIZED (
    SELECT c.user_id, c.granted_at, u.created_at AS registered
      FROM auth.oauth_consents c JOIN auth.users u ON u.id = c.user_id
     WHERE c.client_id = client AND c.granted_at >= p_from AND c.granted_at < p_until
       AND c.user_id <> ALL(excluded)
  ), bounded AS (
    SELECT * FROM cohort ORDER BY granted_at, user_id LIMIT 10000
  )
  SELECT jsonb_build_object(
    'linked', (SELECT count(DISTINCT user_id) FROM auth.oauth_consents WHERE client_id = client AND user_id <> ALL(excluded)
                 AND granted_at < p_until AND (revoked_at IS NULL OR revoked_at >= p_until)),
    'revoked', (SELECT count(DISTINCT user_id) FROM auth.oauth_consents WHERE client_id = client AND user_id <> ALL(excluded)
                 AND revoked_at >= p_from AND revoked_at < p_until),
    'grants', (SELECT count(*) FROM cohort),
    'newAccounts', (SELECT count(*) FROM cohort WHERE registered >= p_from AND registered <= granted_at),
    'withinTenMinutes', (SELECT count(*) FROM cohort WHERE registered >= p_from
                            AND registered BETWEEN granted_at - interval '10 minutes' AND granted_at),
    'members', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'key', encode(sha256(convert_to(b.user_id::text, 'UTF8')), 'hex'), 'since', b.granted_at,
        'session_seen', EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id=b.user_id AND s.oauth_client_id=client
                        AND s.created_at >= b.granted_at AND s.created_at < p_until)
      )), '[]') FROM bounded b)
  ) INTO result;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.openai_plugin_consent_window(timestamptz,timestamptz,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.openai_plugin_consent_window(timestamptz,timestamptz,uuid[]) TO service_role;

-- Keep the existing RPC usable during the application rollout.
CREATE OR REPLACE FUNCTION public.openai_plugin_consent_window(p_from timestamptz, p_until timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $function$
  SELECT public.openai_plugin_consent_window(p_from,p_until,ARRAY[]::uuid[]);
$function$;
REVOKE ALL ON FUNCTION public.openai_plugin_consent_window(timestamptz,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.openai_plugin_consent_window(timestamptz,timestamptz) TO service_role;

COMMIT;
