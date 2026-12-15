import { walletFundedReceiptSql } from '@/lib/wallet-funding';
import { creditReversalSql } from '@/server/wallet-receipt-classification';
import { receiptPurchaseProjection, receiptRouteJoin } from './video-purchase';
import { query } from '@/lib/db';
import { buildMcpClientEvidenceSql } from '@/server/admin-mcp-outcomes-queries';
import { STRIPE_TOPUP_PAYMENT_JOIN } from './payment-evidence';

export async function transactionSelectForCurrentSchema(receiptDetail = false, historyPage = false) {
  const [schema] = await query<{
    available: boolean;
    has_origin: boolean;
    has_platform: boolean;
    has_jobs: boolean;
    has_settings: boolean;
    has_attempts: boolean;
    has_oauth_client: boolean;
    clientFamily: boolean;
    funnel: boolean;
  }>(
    `SELECT to_regclass('public.mcp_generation_quotes') IS NOT NULL AS available,
       EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.mcp_generation_quotes')
         AND attname='auth_origin' AND NOT attisdropped) AS has_origin,
       EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.mcp_generation_quotes')
         AND attname='confirmation_platform' AND NOT attisdropped) AS has_platform,
       EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.mcp_generation_quotes')
         AND attname='oauth_client_id' AND NOT attisdropped) AS has_oauth_client,
       EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.mcp_audit_events')
         AND attname='client_family' AND NOT attisdropped) AS "clientFamily",
       (SELECT count(*)=2 FROM pg_attribute WHERE attrelid=to_regclass('public.app_jobs')
         AND attname IN ('settings_snapshot','user_id') AND NOT attisdropped) AS has_settings,
       to_regclass('public.mcp_funnel_events') IS NOT NULL AS funnel
       ${receiptDetail ? `, (SELECT count(*)=9 FROM pg_attribute WHERE attrelid=to_regclass('public.app_jobs')
           AND NOT attisdropped AND attname IN ('id','user_id','surface','engine_id','final_price_cents','currency','provider','provider_job_id','cost_breakdown_usd')) AS has_jobs,
          to_regclass('public.provider_attempts') IS NOT NULL AS has_attempts` : ''}`,
  );
  const origin = schema?.has_origin ? "COALESCE(quote.auth_origin, 'oauth')" : "'oauth'::text";
  const platform = schema?.has_platform ? 'quote.confirmation_platform' : 'NULL::text';
  // The compact label is safe only when every matching OAuth quote identifies the same app.
  const hasOAuthOrigin = schema?.has_oauth_client && schema.has_origin;
  const oauthClient = hasOAuthOrigin ? `CASE WHEN r.type IN ('charge','refund')
    AND COUNT(*) FILTER (WHERE quote.auth_origin = 'oauth') = COUNT(quote.oauth_client_id) FILTER (WHERE quote.auth_origin = 'oauth')
    AND COUNT(DISTINCT quote.oauth_client_id) FILTER (WHERE quote.auth_origin = 'oauth') = 1
    THEN MIN(quote.oauth_client_id) FILTER (WHERE quote.auth_origin = 'oauth')
  END` : 'NULL::text';
  const hasClientEvidence = hasOAuthOrigin && (schema.clientFamily || schema.funnel);
  return `SELECT
       r.id AS receipt_id,
       ${receiptDetail ? (schema?.has_jobs ? receiptPurchaseProjection(schema.has_attempts) : 'NULL::jsonb') + ' AS job_purchase,' : ''}
       r.user_id,
       r.type,
       r.amount_cents,
       r.currency,
       ${walletFundedReceiptSql('r')} AS wallet_funded,
       r.type = 'charge' AND (${creditReversalSql('r')}) AS credit_reversal,
       ${historyPage ? `to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at,` : ''}
       stripe_payment.amount_cents AS stripe_payment_cents,
       stripe_payment.currency AS stripe_payment_currency,
       r.description,
       CASE WHEN r.type = 'refund' THEN r.metadata ->> 'reason' END AS refund_reason_code,
       CASE WHEN r.type = 'refund' THEN r.metadata ->> 'note' END AS refund_note,
       to_jsonb(r) ->> 'billing_product_key' AS billing_product_key,
       r.job_id,
       r.created_at,
       j.status AS job_status,
       j.payment_status AS job_payment_status,
       j.engine_label AS job_engine_label,
       j.video_url AS job_video_url,
       j.thumb_url AS job_thumb_url,
       ${schema?.has_settings || schema?.has_jobs ? 'CASE WHEN j.user_id::text=r.user_id::text THEN j.message END' : 'NULL::text'} AS job_message,
       ${schema?.has_settings ? `CASE WHEN j.status='failed' AND j.user_id::text=r.user_id::text
         THEN j.settings_snapshot#>>'{providerFailure,failureCode}' END` : 'NULL::text'} AS job_failure_code,
       j.progress AS job_progress,
       j.created_at AS job_created_at,
       j.duration_sec AS job_duration_sec,
       COALESCE(provenance.mcp, FALSE) AS is_mcp_generation,
       COALESCE(provenance.studio, FALSE) AS is_studio_generation,
       COALESCE(provenance.mobile_create, FALSE) AS is_create_generation,
       provenance.platform AS confirmation_platform,
       provenance.oauth_client_id AS mcp_oauth_client_id,
       ${hasClientEvidence ? 'identity.client' : 'NULL::text'} AS mcp_client_family,
       EXISTS (
         SELECT 1
         FROM app_receipts r2
         WHERE r2.type = 'refund'
           AND (
             (r.job_id IS NOT NULL AND r2.job_id = r.job_id)
             OR ((r2.metadata ->> 'original_receipt_id') = r.id::text)
           )
       ) AS has_refund,
       (
         SELECT id
         FROM app_receipts r3
         WHERE r3.job_id = r.job_id
           AND r3.type = 'charge'
         ORDER BY r3.created_at DESC, r3.id DESC
         LIMIT 1
       ) AS latest_charge_id
     FROM ${historyPage ? 'matching_receipts' : 'app_receipts'} r
     ${STRIPE_TOPUP_PAYMENT_JOIN}
     LEFT JOIN app_jobs j ON j.job_id = r.job_id
     ${receiptDetail && schema?.has_jobs && schema.has_attempts ? receiptRouteJoin : ''}
     ${schema?.available ? `LEFT JOIN LATERAL (
       SELECT bool_or(${origin} = 'oauth') AS mcp, bool_or(${origin} = 'studio-session') AS studio,
         bool_or(${origin} = 'mobile-session') AS mobile_create,
         CASE WHEN COUNT(*) = 1 AND r.type IN ('charge','refund')
           THEN MIN(CASE WHEN ${origin} IN ('studio-session','mobile-session') THEN ${platform} END)
         END AS platform,
         ${oauthClient} AS oauth_client_id
       FROM mcp_generation_quotes quote WHERE quote.job_id = r.job_id AND quote.user_id = r.user_id::text
     ) provenance ON TRUE` : `LEFT JOIN (SELECT FALSE AS mcp, FALSE AS studio, FALSE AS mobile_create, NULL::text AS platform, NULL::text AS oauth_client_id)
       provenance ON TRUE`}
     ${hasClientEvidence ? `LEFT JOIN LATERAL (
       SELECT evidence.client
       FROM (${buildMcpClientEvidenceSql(schema)}) evidence
       WHERE evidence.user_id = r.user_id::text
         AND evidence.oauth_client_id = provenance.oauth_client_id
         AND evidence.observed_at <= j.created_at
       ORDER BY evidence.priority, evidence.observed_at DESC, evidence.client
       LIMIT 1
     ) identity ON TRUE` : ''}
`;
}
