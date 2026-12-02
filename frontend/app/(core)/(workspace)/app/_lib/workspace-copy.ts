export const DEFAULT_WORKSPACE_COPY = {
  errors: {
    loadEngines: 'Failed to load engines.',
    noEngines: 'No engines available.',
  },
  gallery: {
    empty: 'Launch a generation to populate your gallery. Variants for each run will appear here.',
  },
  messages: {
    generatingInProgress: 'Generating in progress ({count})…',
    seedanceCopyrightBlocked:
      'Seedance stopped this render after it started because its output checks detected possible copyright-restricted content. Change recognizable characters, brands, logos, franchise references, or source media before trying again.',
    seedanceCopyrightBlockedRefunded:
      'Seedance stopped this render after it started because its output checks detected possible copyright-restricted content. Your credits were returned to your wallet. Change recognizable characters, brands, logos, franchise references, or source media before trying again.',
  },
  wallet: {
    insufficient: 'Insufficient wallet balance. Please add funds to continue generating.',
    insufficientWithAmount: 'Insufficient wallet balance. Add at least {amount} to continue generating.',
    creatorInsufficient: 'Your Creator credits do not cover this generation. Choose a lower-cost setting or open the standard generator to use your wallet.',
    creatorSettingsUnavailable: 'Choose a model and resolution included in Creator mode. Other settings are available in the standard generator.',
    creatorBalanceUnavailable: 'We could not check your Creator balance. Try again.',
  },
  topUp: {
    title: 'Add credits',
    balanceLowTitle: 'Wallet balance too low',
    suggestedTopUp: 'Suggested top-up: {amount}',
    presetsLabel: 'Add credits',
    otherAmountLabel: 'Other amount',
    minLabel: 'Min {amount}',
    creditsReceived: 'Credits received',
    paymentAmount: 'Amount before tax',
    quoteLoading: 'Calculating…',
    quoteUnavailable: 'Shown by Stripe before payment',
    taxNote: 'Tax may be added. Stripe shows the final total before payment.',
    captchaPrompt: 'Security check required before Checkout.',
    captchaComplete: 'Security check complete. Continue to payment.',
    captchaError: 'Security check unavailable. Try again.',
    rateLimited: 'Too many payment attempts. Try again in {time}.',
    startError: 'Unable to start payment. Try again.',
    close: 'Close',
    maybeLater: 'Maybe later',
    submit: 'Review payment',
    submitting: 'Starting top-up…',
  },
  authGate: {
    title: 'Create an account to render',
    body: "Explore the workspace with starter renders. Create an account and we'll return you here to continue.",
    primary: 'Create account',
    secondary: 'Sign in',
    close: 'Maybe later',
    uploadLocked: 'Sign in to upload',
  },
  assetLibrary: {
    title: 'Select asset',
    searchPlaceholder: 'Search assets…',
    import: 'Import',
    importing: 'Importing…',
    importFailed: 'Import failed. Please try again.',
    refresh: 'Refresh',
    close: 'Close',
    fieldFallback: 'Asset',
    sourcesTitle: 'Media',
    toolsTitle: 'Create or transform',
    toolsDescription: 'Open another workspace to prepare a better source before importing it here.',
    emptySearch: 'No assets match this search.',
    empty: 'No saved images yet. Upload a reference image to see it here.',
    emptyUploads: 'No uploaded images yet. Upload a reference image to see it here.',
    emptyGenerated: 'No generated images saved yet. Save a generated image to see it here.',
    emptyCharacter: 'No character assets saved yet. Generate one in Character Builder first.',
    emptyAngle: 'No angle assets saved yet. Generate one in the Angle tool first.',
    emptyUpscale: 'No upscale assets saved yet. Save an upscale result first.',
    tabs: {
      all: 'All',
      upload: 'Uploaded',
      generated: 'Generated',
      character: 'Character',
      angle: 'Angle',
      upscale: 'Upscale',
    },
    shortcuts: {
      createImage: 'Create image',
      changeAngle: 'Change angle',
      characterBuilder: 'Character builder',
      upscale: 'Upscale',
    },
  },
} as const;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function mergeCopy<T extends Record<string, unknown>>(defaults: T, overrides?: Partial<T> | null): T {
  if (!isPlainRecord(overrides)) return defaults;
  const next: Record<string, unknown> = { ...defaults };
  Object.entries(overrides).forEach(([key, overrideValue]) => {
    const defaultValue = next[key];
    if (isPlainRecord(defaultValue) && isPlainRecord(overrideValue)) {
      next[key] = mergeCopy(defaultValue, overrideValue);
      return;
    }
    if (overrideValue !== undefined) {
      next[key] = overrideValue;
    }
  });
  return next as T;
}

export type WorkspaceCopy = typeof DEFAULT_WORKSPACE_COPY;

export function formatWorkspaceTemplate(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((result, [key, value]) => {
    return result.replaceAll(`{${key}}`, String(value));
  }, template);
}

export function buildWorkspaceInProgressMessage(pendingGroupCount: number, copy: WorkspaceCopy): string | null {
  if (pendingGroupCount <= 0) return null;
  return formatWorkspaceTemplate(copy.messages.generatingInProgress, { count: pendingGroupCount });
}
