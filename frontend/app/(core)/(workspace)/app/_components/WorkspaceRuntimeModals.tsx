'use client';
import { useRef } from 'react';
import { useLibraryReadOwner } from '@/hooks/useLibraryReadOwner';
import { useLibraryImportQueue } from '@/hooks/useLibraryImportQueue';

import type { ChangeEvent, FormEvent } from 'react';
import dynamic from 'next/dynamic';
import type { AssetLibraryModalProps } from '@/components/library/AssetLibraryModal';
import type { EngineCaps, EngineInputField, Mode } from '@/types/engines';
import { getMediaInputEligibility, getKlingElementMediaEligibility } from '@/lib/media-input-eligibility';
import type { VideoGroup } from '@/types/video-groups';
import type { TopUpModalState } from '../_hooks/useWorkspacePricingGate';
import type {
  AssetLibraryKind,
  AssetLibrarySource,
  AssetPickerTarget,
  UserAsset,
} from '../_lib/workspace-assets';
import type { WorkspaceAuthGateModalProps } from './WorkspaceAuthGateModal';
import type { WorkspaceTopUpModalProps } from './WorkspaceTopUpModal';
import type { KlingDraftReviewModalProps } from './KlingDraftReviewModal.client';

const KlingDraftReviewModal = dynamic<KlingDraftReviewModalProps>(
  () => import('./KlingDraftReviewModal.client').then((mod) => mod.KlingDraftReviewModal),
  { ssr: false }
);

const AssetLibraryModal = dynamic<AssetLibraryModalProps>(
  () => import('@/components/library/AssetLibraryModal').then((mod) => mod.AssetLibraryModal),
  { ssr: false }
);

const GroupViewerModal = dynamic(
  () => import('@/components/groups/GroupViewerModal').then((mod) => mod.GroupViewerModal),
  { ssr: false }
);

const WorkspaceTopUpModal = dynamic<WorkspaceTopUpModalProps>(
  () => import('./WorkspaceTopUpModal').then((mod) => mod.WorkspaceTopUpModal),
  { ssr: false }
);

const WorkspaceAuthGateModal = dynamic<WorkspaceAuthGateModalProps>(
  () => import('./WorkspaceAuthGateModal').then((mod) => mod.WorkspaceAuthGateModal),
  { ssr: false }
);

export function WorkspaceRuntimeModals({
  engine,
  mode,
  workflowIntent,
  klingDraftReview,
  viewerGroup,
  onCloseViewer,
  onRefreshJob,
  topUpModal,
  topUpCopy,
  locale,
  currency,
  chargeCurrency,
  topUpAmount,
  paymentAmountLabel,
  quoteLoading,
  quoteError,
  isTopUpLoading,
  topUpError,
  checkoutCaptchaError,
  checkoutCaptchaRequired,
  checkoutCaptchaResetGeneration,
  checkoutCaptchaToken,
  onCheckoutCaptchaError,
  onCheckoutCaptchaToken,
  onCloseTopUp,
  onTopUpSubmit,
  onSelectPresetAmount,
  onCustomAmountChange,
  authModalOpen,
  authGateCopy,
  loginRedirectTarget,
  onCloseAuthModal,
  assetPickerTarget,
  assetLibraryKind,
  assetLibrarySource,
  visibleAssetLibrary,
  isAssetLibraryLoading,
  isAssetLibraryLoadingMore,
  assetLibraryHasMore,
  assetLibraryError,
  assetDeletePendingId,
  fieldFallbackLabel,
  onAssetLibrarySourceChange,
  onCloseAssetLibrary,
  onRefreshAssets,
  onLoadMoreAssets,
  onSelectFieldAsset,
  onSelectFieldAssets,
  onImportFieldFile,
  onSelectKlingAsset,
  onImportKlingFile,
  onDeleteAsset,
}: {
  engine?: EngineCaps;
  mode?: Mode;
  workflowIntent?: Mode | null;
  klingDraftReview?: KlingDraftReviewModalProps | null;
  viewerGroup: VideoGroup | null;
  onCloseViewer: () => void;
  onRefreshJob: (jobId: string) => Promise<void>;
  topUpModal: TopUpModalState;
  topUpCopy: WorkspaceTopUpModalProps['copy'];
  locale?: string;
  currency: string;
  chargeCurrency: string;
  topUpAmount: number;
  paymentAmountLabel: string | null;
  quoteLoading: boolean;
  quoteError: boolean;
  isTopUpLoading: boolean;
  topUpError: string | null;
  checkoutCaptchaError: boolean;
  checkoutCaptchaRequired: boolean;
  checkoutCaptchaResetGeneration: number;
  checkoutCaptchaToken: string | null;
  onCheckoutCaptchaError: () => void;
  onCheckoutCaptchaToken: (token: string | null) => void;
  onCloseTopUp: () => void;
  onTopUpSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSelectPresetAmount: (value: number) => void;
  onCustomAmountChange: (event: ChangeEvent<HTMLInputElement>) => void;
  authModalOpen: boolean;
  authGateCopy: WorkspaceAuthGateModalProps['copy'];
  loginRedirectTarget: string;
  onCloseAuthModal: () => void;
  assetPickerTarget: AssetPickerTarget | null;
  assetLibraryKind: AssetLibraryKind;
  assetLibrarySource: AssetLibrarySource;
  visibleAssetLibrary: UserAsset[];
  isAssetLibraryLoading: boolean;
  isAssetLibraryLoadingMore: boolean;
  assetLibraryHasMore: boolean;
  assetLibraryError: string | null;
  assetDeletePendingId: string | null;
  fieldFallbackLabel: string;
  onAssetLibrarySourceChange: (source: AssetLibrarySource) => void;
  onCloseAssetLibrary: () => void;
  onRefreshAssets: (options: { source: AssetLibrarySource; kind: AssetLibraryKind }) => void | Promise<void>;
  onLoadMoreAssets: () => void | Promise<void>;
  onSelectFieldAssets?: (field: EngineInputField, assets: UserAsset[], acceptance?: {isCurrent:()=>boolean}) => Promise<true|string>;
  onSelectFieldAsset: (field: EngineInputField, asset: UserAsset, slotIndex?: number) => void | string | Promise<void | string>;
  onImportFieldFile?: (field: EngineInputField, file: File, slotIndex?: number) => Promise<void | string>;
  onSelectKlingAsset: (target: Extract<AssetPickerTarget, { kind: 'kling' }>, asset: UserAsset) => void | string;
  onImportKlingFile?: (target: Extract<AssetPickerTarget, { kind: 'kling' }>, file: File) => Promise<void | string>;
  onDeleteAsset: (asset: UserAsset) => void | Promise<void>;
}) {
  const owner = useLibraryReadOwner(true);
  const queueContext = useRef('video-reference');
  if (assetPickerTarget) queueContext.current = JSON.stringify([engine?.id, workflowIntent === undefined ? mode : workflowIntent, assetPickerTarget.kind === 'field' ? [assetPickerTarget.field.id,assetPickerTarget.slotIndex] : assetPickerTarget]);
  const imports = useLibraryImportQueue(owner ?? undefined, queueContext.current);
  return (
    <>
      {klingDraftReview ? (
        <KlingDraftReviewModal key={`${klingDraftReview.account.userId}:${klingDraftReview.jobId}`} {...klingDraftReview} />
      ) : viewerGroup ? (
        <GroupViewerModal
          group={viewerGroup}
          onClose={onCloseViewer}
          onRefreshJob={onRefreshJob}
        />
      ) : null}
      {topUpModal ? (
        <WorkspaceTopUpModal
          locale={locale}
          modal={topUpModal}
          copy={topUpCopy}
          currency={currency}
          chargeCurrency={chargeCurrency}
          topUpAmount={topUpAmount}
          paymentAmountLabel={paymentAmountLabel}
          quoteLoading={quoteLoading}
          quoteError={quoteError}
          isTopUpLoading={isTopUpLoading}
          topUpError={topUpError}
          checkoutCaptchaError={checkoutCaptchaError}
          checkoutCaptchaRequired={checkoutCaptchaRequired}
          checkoutCaptchaResetGeneration={checkoutCaptchaResetGeneration}
          checkoutCaptchaToken={checkoutCaptchaToken}
          onCheckoutCaptchaError={onCheckoutCaptchaError}
          onCheckoutCaptchaToken={onCheckoutCaptchaToken}
          onClose={onCloseTopUp}
          onSubmit={onTopUpSubmit}
          onSelectPresetAmount={onSelectPresetAmount}
          onCustomAmountChange={onCustomAmountChange}
        />
      ) : null}
      {authModalOpen ? (
        <WorkspaceAuthGateModal
          copy={authGateCopy}
          loginRedirectTarget={loginRedirectTarget}
          onClose={onCloseAuthModal}
        />
      ) : null}
      {assetPickerTarget ? (
        <AssetLibraryModal
          ownerId={owner}
          importQueue={assetPickerTarget.kind === "field" && assetPickerTarget.slotIndex == null && (assetPickerTarget.field.maxCount ?? 1) > 1 ? imports.queue : undefined}
          onImportFile={assetPickerTarget.kind === 'field'
            ? onImportFieldFile ? file => onImportFieldFile(assetPickerTarget.field, file, assetPickerTarget.slotIndex) : undefined
            : onImportKlingFile ? file => onImportKlingFile(assetPickerTarget, file) : undefined}
          getEligibility={assetPickerTarget.kind === 'field'
            ? (asset, context) => getMediaInputEligibility({ asset, field: assetPickerTarget.field, engine, mode, context })
            : asset => getKlingElementMediaEligibility(asset, assetPickerTarget.slot)}
          target={assetPickerTarget.kind === 'field' ? {
            scope: `${engine?.id}:${workflowIntent === undefined ? mode : workflowIntent}:${assetPickerTarget.field.id}:${assetPickerTarget.field.type}:${assetPickerTarget.slotIndex ?? "append"}`,
            capacity: assetPickerTarget.field.maxCount,
            slotIndex: assetPickerTarget.slotIndex,
            role: assetPickerTarget.field.type === 'image' && (assetPickerTarget.field.maxCount ?? 1) === 1
              ? ['end_image_url', 'end_image', 'last_frame_url'].includes(assetPickerTarget.field.id) ? 'end'
                : ['image_url', 'start_image_url', 'start_image', 'first_frame_url', 'input_image'].includes(assetPickerTarget.field.id) ? 'start' : undefined
              : undefined,
          } : { scope: `${engine?.id}:${workflowIntent === undefined ? mode : workflowIntent}:${assetPickerTarget.elementId}:${assetPickerTarget.slot}:${assetPickerTarget.slotIndex ?? "append"}`, slotIndex: assetPickerTarget.slotIndex }}
          fieldLabel={
            assetPickerTarget.kind === 'field'
              ? assetPickerTarget.field.label ?? fieldFallbackLabel
              : assetPickerTarget.slot === 'frontal'
                ? 'Kling frontal image'
                : assetPickerTarget.slot === 'video'
                  ? 'Kling video reference'
                  : `Kling reference ${typeof assetPickerTarget.slotIndex === 'number' ? assetPickerTarget.slotIndex + 1 : ''}`.trim()
          }
          assetType={assetLibraryKind}
          assets={visibleAssetLibrary}
          isLoading={isAssetLibraryLoading}
          isLoadingMore={isAssetLibraryLoadingMore}
          hasMore={assetLibraryHasMore}
          error={assetLibraryError}
          source={assetLibrarySource}
          onSourceChange={onAssetLibrarySourceChange}
          onClose={onCloseAssetLibrary}
          onRefresh={(sourceOverride) =>
            onRefreshAssets({ source: sourceOverride ?? assetLibrarySource, kind: assetLibraryKind })
          }
          onLoadMore={onLoadMoreAssets}
          onSelectMany={assetPickerTarget.kind === 'field' && assetPickerTarget.slotIndex == null && (assetPickerTarget.field.maxCount ?? 1) > 1 && onSelectFieldAssets ? (assets, acceptance) => onSelectFieldAssets(assetPickerTarget.field, assets, acceptance) : undefined}
          onSelect={(asset) => {
            if (assetPickerTarget.kind === 'field') {
              return onSelectFieldAsset(assetPickerTarget.field, asset, assetPickerTarget.slotIndex);
            }
            return onSelectKlingAsset(assetPickerTarget, asset);
          }}
          onDelete={onDeleteAsset}
          deletingAssetId={assetDeletePendingId}
        />
      ) : null}
    </>
  );
}
