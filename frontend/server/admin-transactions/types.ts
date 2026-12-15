import type { NativeGenerationPlatform } from '@/server/agent-api/native-generation-platform';
import type { McpClientFamily } from '@/server/mcp/client-family';

import type { ReceiptVideoEvidence } from './video-purchase';

export type VideoPurchase = {
  quote: { cents: number; currency: string } | null;
  provider: string | null;
  estimate: { usd: number; basis: 'completed_list' | 'routing_quote' } | null;
};

export type RawTransactionRow = {
  job_purchase?: ReceiptVideoEvidence | null;
  receipt_id: number;
  wallet_funded?: boolean;
  credit_reversal?: boolean;
  user_id: string | null;
  type: string;
  amount_cents: number | string | null;
  currency: string | null;
  stripe_payment_cents?: number | string | null;
  stripe_payment_currency?: string | null;
  description: string | null;
  refund_reason_code: string | null;
  refund_note: string | null;
  billing_product_key: string | null;
  job_id: string | null;
  created_at: string;
  job_status: string | null;
  job_payment_status: string | null;
  job_engine_label: string | null;
  job_video_url: string | null;
  job_thumb_url: string | null;
  job_message: string | null;
  job_failure_code?: string | null;
  job_progress: number | null;
  job_created_at: string | null;
  job_duration_sec: number | null;
  is_mcp_generation: boolean;
  mcp_oauth_client_id: string | null;
  mcp_client_family: string | null;
  is_studio_generation: boolean;
  is_create_generation: boolean;
  confirmation_platform: string | null;
  has_refund: boolean;
  latest_charge_id: number | null;
};

export type AdminTransactionRecord = {
  walletFunded?: boolean;
  creditReversal?: boolean;
  videoPurchase?: VideoPurchase | null;
  receiptId: number;
  userId: string | null;
  userEmail: string | null;
  type: 'topup' | 'charge' | 'refund' | 'discount' | 'tax';
  amountCents: number;
  currency: string;
  stripePayment?: { amountCents: number; currency: string };
  description: string | null;
  refundReason: string | null;
  billingProductKey: string | null;
  jobId: string | null;
  jobStatus: string | null;
  jobPaymentStatus: string | null;
  jobEngineLabel: string | null;
  jobVideoUrl: string | null;
  jobDurationSec: number | null;
  isMcpGeneration: boolean;
  mcpClientFamily: McpClientFamily | null;
  isStudioGeneration: boolean;
  isCreateGeneration: boolean;
  confirmationPlatform: NativeGenerationPlatform | null;
  jobCreatedAt: string | null;
  jobProgress: number | null;
  jobMessage: string | null;
  createdAt: string;
  hasRefund: boolean;
  latestChargeId: number | null;
  isLatestCharge: boolean;
  canRefund: boolean;
};

export type TransactionAnomalies = {
  largeRefunds: Array<{
    receiptId: number;
    userId: string | null;
    amountCents: number;
    currency: string;
    jobId: string | null;
    createdAt: string;
    description: string | null;
  }>;
  frequentRefundUsers: Array<{
    userId: string | null;
    refundCount: number;
    totalCents: number;
    lastRefundAt: string | null;
  }>;
  invalidCharges: Array<{
    receiptId: number;
    userId: string | null;
    amountCents: number;
    jobId: string | null;
    createdAt: string;
    description: string | null;
  }>;
};

export type ManualWalletRefundParams = {
  jobId: string;
  adminUserId: string;
  adminEmail?: string | null;
  note?: string | null;
};

export type ManualWalletRefundByReceiptParams = {
  receiptId: number;
  adminUserId: string;
  adminEmail?: string | null;
  note?: string | null;
};

export type ManualRefundResult = { refundReceiptId: number; createdAt: string };

export type ManualWalletTopUpParams = {
  userId: string;
  amountCents: number;
  currency?: string | null;
  description?: string | null;
  adminUserId: string;
  adminEmail?: string | null;
  note?: string | null;
};

export type ManualWalletTopUpResult = {
  receiptId: number;
  createdAt: string;
  amountCents: number;
  currency: string;
};
