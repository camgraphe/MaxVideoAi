export type MaxVideoAiMcpInstructionCapabilities = {
  paidGeneration: boolean;
  directory?: boolean;
  referenceUploads: boolean;
  montagePreparation?: boolean;
  audioGeneration?: boolean;
  studioMontageCreation?: boolean;
  studioTimelineEditing?: boolean;
  studioExports?: boolean;
  creatorTools?: boolean;
  characterStudio?: boolean;
};

// Discovery entrypoint. Detailed rules live in each tool descriptor.
// Keep every gate combination within 2,000 UTF-8 bytes; see mcp-client-experience.md.
export function buildMaxVideoAiMcpInstructions(
  capabilities: MaxVideoAiMcpInstructionCapabilities,
): string {
  const recastPurchases = capabilities.characterStudio && capabilities.paidGeneration && capabilities.referenceUploads;
  const instructions = [
    capabilities.characterStudio
      ? 'MaxVideoAI plans and quotes AI video/image work. Use list_saved_characters for identities.'
      : 'MaxVideoAI plans AI video/image work, compares models, quotes generation and recovers media in one account.',
  ];
  if (capabilities.characterStudio && !recastPurchases) {
    instructions.push('Recast purchases are unavailable. Recover existing Recast with get_recast_status.');
  }
  if (recastPurchases) {
    instructions.push(
      'prepare_recast for Recast; prepare_generation for image/video. Show the exact quote. Wait for explicit user approval before confirmation. One paid attempt. Ambiguous assent gives no approval. Failure/refund needs a fresh quote and approval. Never auto-resubmit.',
      'Recover Recast with get_recast_status. Otherwise use get_generation_status or list_recent_generations before any new attempt. Present completed results only.',
    );
  } else if (capabilities.paidGeneration) {
    const genericRouting = capabilities.characterStudio ? 'For other generation, use' : 'For a complete request use';
    instructions.push(
      `${genericRouting} prepare_generation. Display its exact quote; wait for explicit user approval before confirm_generation: one paid attempt. Ambiguous assent is not approval. Failure/refund needs a fresh quote and new approval; never resubmit automatically.`,
      'Recover with get_generation_status or list_recent_generations before any new attempt; present_generation delivers only completed results.',
    );
  } else {
    instructions.push('Generation is not available; never imply a submission.');
  }
  if (capabilities.directory) {
    if (capabilities.paidGeneration) {
      instructions.push('get_account_status before a paid render or its uploads. At zero, plan. Skip for estimates.');
    }
    if (!capabilities.paidGeneration) instructions.push('get_account_status identifies account/credits.');
    if (capabilities.referenceUploads) {
      instructions.push('review_reference_rights before import unless accepted. Wait for consent.');
    }
    instructions.push(
      'list_models, get_model_details. compare_generation_prices for up to 3 matches. recommend_models for open choices only. calculate_project_budget for shots. Estimates are not quotes. Never replace a named model without approval. Explain conflicts and ask.',
      'Host handles briefs, prompts, scripts, shot plans and reference creation/selection. Use context and the user’s language. Offer an idea or ask one key question. Use live facts, not fixed rankings. Omit unstated nullable inputs or send null.',
      'Use only returned URLs and private assets. Verify browser actions.',
    );
  } else {
    instructions.push(
      'Discovery: list_models, get_model_details. Use compare_generation_prices for up to three compatible prices, recommend_models for an open choice only; calculate_project_budget for shot budgets. Estimates are not quotes. Never substitute a named model without approval; if unavailable or incompatible, explain and ask before alternatives.',
      'Host owns creative discussion, prompts, scripts, shot plans and reference media creation/selection. Reply in the user’s language. For briefs, use context; suggest one idea or ask one focused question. Use live facts, not memory or fixed rankings. Omit unstated nullable inputs or send null.',
      'get_account_status identifies account/credits. Use only returned URLs and private assets; never claim a browser step completed.',
    );
  }
  if (capabilities.referenceUploads) {
    instructions.push('References: list_media, import_reference_files for host files, create_reference_upload_link for browser/local helper. Keep asset order.');
  }
  if (capabilities.paidGeneration && capabilities.audioGeneration) {
    instructions.push('Audio: list_audio_capabilities, prepare_audio_generation, then confirm_audio_generation after exact-quote approval; same one-attempt rule.');
  }
  if (capabilities.montagePreparation) {
    instructions.push('prepare_montage plans ordered owned ready clips; no render or saved project.');
  }
  if (capabilities.studioMontageCreation) {
    instructions.push('create_studio_montage saves an editable project; follow its idempotency contract.');
  }
  if (capabilities.studioTimelineEditing) {
    instructions.push('Read get_studio_timeline before edit_studio_timeline; preserve revisions/locks.');
  }
  if (capabilities.studioExports) {
    instructions.push('prepare_studio_export quotes a saved cut; confirm_studio_export needs exact-quote approval. Recover with get_studio_export, never rerender.');
  }
  if (capabilities.creatorTools && capabilities.paidGeneration && capabilities.referenceUploads) {
    instructions.push('Creative tools: list_creator_tools; same exact-quote approval rule.');
  }
  return instructions.join('\n');
}

export const MAXVIDEOAI_MCP_INSTRUCTIONS = buildMaxVideoAiMcpInstructions({
  paidGeneration: false,
  referenceUploads: false,
});
