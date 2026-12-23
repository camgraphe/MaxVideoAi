import { seedanceWorkflowEnabled } from '@/server/seedance-workflow-request';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import mcpPublication from '@/config/mcp-publication.json';
import { FEATURES } from '@/content/feature-flags';
import {
  createPrepareMontageService,
  type MontageEditPlan,
  type PrepareMontageInput,
} from '@/server/agent-api/montage-plan';
import type { CreateStudioMontageInput } from '@/lib/studio/montage-contract';
import {
  createStudioMontageProject,
  type CreateStudioMontageResult,
} from '@/server/studio/montage-command';
import {
  createAgentAccountStatusService,
  type AgentAccountStatusWalletDeps,
} from '@/server/agent-api/account-status';
import {
  createAgentModelCatalogDeps,
  listAgentModels,
  listPublicAgentGenerationEngines,
  listPublicAgentGenerationEnginesInExecutor,
} from '@/server/agent-api/model-catalog';
import { getAgentModelDetails } from '@/server/agent-api/model-details';
import {
  listAgentMedia,
  type AgentMediaPage,
  type ListAgentMediaInput,
} from '@/server/agent-api/media-library';
import {
  createDefaultReferenceUploadLinkService,
  type ReferenceUploadLink,
} from '@/server/agent-api/create-reference-upload-link';
import type {
  ImportReferenceFilesInput,
  ImportReferenceFilesResult,
} from '@/server/agent-api/reference-file-import';
import { createDefaultReferenceFileImportService } from '@/server/agent-api/reference-file-import';
import { recommendAgentModels } from '@/server/agent-api/model-recommendations';
import {
  calculateAgentProjectBudget,
  createAgentProjectBudgetDependencies,
  type AgentProjectBudgetInput,
  type AgentProjectBudgetResult,
} from '@/server/agent-api/project-budget';
import {
  createConfirmGenerationService,
  type ConfirmGenerationInput,
} from '@/server/agent-api/confirm-generation';
import { submitReservedPaidGeneration } from '@/server/agent-api/paid-generation-execution';
import {
  createPrepareGenerationService,
  type PreparedGeneration,
  type PrepareGenerationInput,
  type TrialRiskRequestContext,
} from '@/server/agent-api/prepare-generation';
import { readOwnedVoiceSettings } from '@/server/agent-api/audio-voice-reuse';
import { listAudioCapabilities, listMcpAudioCapabilities } from '@/server/agent-api/audio-capabilities';
import {
  createPrepareAudioGenerationService,
  type PreparedAudioGeneration,
  type PrepareAudioGenerationInput,
} from '@/server/agent-api/prepare-audio-generation';
import {
  createConfirmAudioGenerationService,
  type AudioGenerationConfirmation,
  type ConfirmAudioGenerationInput,
} from '@/server/agent-api/confirm-audio-generation';
import {
  getAgentGenerationStatus,
  listAgentRecentGenerations,
  type AgentGenerationRecovery,
  type AgentGenerationDownload,
  type AgentGenerationRecoveryPage,
  type GetAgentGenerationStatusInput,
  type ListAgentRecentGenerationsInput,
} from '@/server/agent-api/generation-status';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import {
  createMcpTopupHandoffService,
  type McpTopupHandoffDependencies,
  type McpTopupHandoffResult,
} from '@/server/agent-api/topup-handoff';
import type {
  AgentAccountStatus,
  AgentModel,
  AgentModelDetails,
  AgentModelFilter,
  AgentModelRecommendationInput,
  AgentModelRecommendationResult,
} from '@/server/agent-api/types';
import type { McpConfig } from '@/server/mcp/config';
import { buildMaxVideoAiMcpInstructions } from '@/server/mcp/instructions';
import { registerGenerationResultApp } from '@/server/mcp/generation-result-app';
import { registerReferenceRightsApp } from '@/server/mcp/reference-rights-app';
import { registerReferenceUploadApp } from '@/server/mcp/reference-upload-app';
import type { McpRuntimeCapabilities } from '@/server/mcp/operational-access';
import {
  resolveMcpPrelaunchModelAccess,
  resolveMcpStagingCanaryGenerationEnvironment,
} from '@/server/mcp/provider-canary-access';
import { resolveAgentGenerationRequestExecutability } from '@/server/agent-runtime/model-executability';
import { registerGetAccountStatusTool } from '@/server/mcp/tools/get-account-status';
import { registerConfirmGenerationTool } from '@/server/mcp/tools/confirm-generation';
import { registerCreateTopupLinkTool } from '@/server/mcp/tools/create-topup-link';
import { registerCreateReferenceUploadLinkTool } from '@/server/mcp/tools/create-reference-upload-link';
import { registerImportReferenceFilesTool } from '@/server/mcp/tools/import-reference-files';
import { registerGetGenerationStatusTool } from '@/server/mcp/tools/get-generation-status';
import { registerGetGenerationDownloadTool } from '@/server/mcp/tools/get-generation-download';
import { registerListModelsTool } from '@/server/mcp/tools/list-models';
import { registerGetModelDetailsTool } from '@/server/mcp/tools/get-model-details';
import { registerListMediaTool } from '@/server/mcp/tools/list-media';
import { registerListRecentGenerationsTool } from '@/server/mcp/tools/list-recent-generations';
import { registerPrepareMontageTool } from '@/server/mcp/tools/prepare-montage';
import { registerCreateStudioMontageTool } from '@/server/mcp/tools/create-studio-montage';
import { registerPrepareGenerationTool } from '@/server/mcp/tools/prepare-generation';
import { registerPresentGenerationTool } from '@/server/mcp/tools/present-generation';
import { registerRecommendModelsTool } from '@/server/mcp/tools/recommend-models';
import { registerCalculateProjectBudgetTool } from '@/server/mcp/tools/calculate-project-budget';
import {registerCompareGenerationPricesTool} from '@/server/mcp/tools/compare-generation-prices';
import {compareGenerationPrices,type GenerationPriceComparisonInput,type GenerationPriceComparison} from '@/server/agent-api/generation-price-comparison';
import {priceCanonicalGeneration} from '@/server/agent-api/generation-pricing';
import {getUserMembershipStatus} from '@/server/membership/user-membership-status';
import { registerListAudioCapabilitiesTool } from '@/server/mcp/tools/list-audio-capabilities';
import { registerPrepareAudioGenerationTool } from '@/server/mcp/tools/prepare-audio-generation';
import { registerConfirmAudioGenerationTool } from '@/server/mcp/tools/confirm-audio-generation';
import {createAgentStudioTimelineService,type GetStudioTimelineInput} from '@/server/agent-api/studio-timeline';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import type {ConversationTimelineCommand} from '@/lib/studio/conversation-timeline-editing';
import type {ConversationEditResult} from '@/server/studio/conversation-edit-command';
import {registerStudioTimelineTools} from '@/server/mcp/tools/studio-timeline';
import {createAgentStudioExportService,type PrepareAgentStudioExportInput,type ConfirmAgentStudioExportInput,type GetAgentStudioExportInput,type AgentStudioExportConfirmation,type AgentStudioExportObservation} from '@/server/agent-api/studio-export';
import type {StudioPreparedExport} from '@/lib/studio/conversation-export-contract';
import {registerStudioExportTools} from '@/server/mcp/tools/studio-export';
import { createAgentCreatorToolsService, type CreatorMcpServices } from '@/server/agent-api/creator-tools';
import { registerCreatorTools } from '@/server/mcp/tools/creator-tools';
import { createAgentCharacterStudioService, type AgentCharacterStudioService } from '@/server/agent-api/character-studio';
import { registerCharacterStudioTools } from '@/server/mcp/tools/character-studio';
import { createAgentCharacterBuilderService, type AgentCharacterBuilderService } from '@/server/agent-api/character-builder';
import { registerCharacterBuilderTools } from '@/server/mcp/tools/character-builder';
import { createMcpAudioExecutionDependencies } from '@/server/agent-api/audio-execution';

export type MaxVideoAiMcpServices = {
  creatorTools?: CreatorMcpServices;
  characterStudio?(principal: AgentPrincipal): AgentCharacterStudioService;
  characterBuilder?(principal: AgentPrincipal): AgentCharacterBuilderService;
  compareGenerationPrices?(input:GenerationPriceComparisonInput,principal:AgentPrincipal):Promise<GenerationPriceComparison>;
  getAccountStatus(principal: AgentPrincipal): Promise<AgentAccountStatus>;
  listModels(filter: AgentModelFilter, principal: AgentPrincipal): Promise<AgentModel[]>;
  getModelDetails(engineId: string, principal: AgentPrincipal): Promise<AgentModelDetails>;
  recommendModels(
    input: AgentModelRecommendationInput,
    principal: AgentPrincipal
  ): Promise<AgentModelRecommendationResult>;
  calculateProjectBudget?(
    input: AgentProjectBudgetInput,
    principal: AgentPrincipal,
  ): Promise<AgentProjectBudgetResult>;
  prepareGeneration?(
    input: PrepareGenerationInput,
    principal: AgentPrincipal,
  ): Promise<PreparedGeneration>;
  confirmGeneration?(
    input: ConfirmGenerationInput,
    principal: AgentPrincipal,
  ): Promise<AgentGenerationRecovery>;
  getGenerationStatus?(
    input: GetAgentGenerationStatusInput,
    principal: AgentPrincipal,
  ): Promise<AgentGenerationRecovery>;
  createGenerationDownload?(
    recovery: AgentGenerationRecovery,
    principal: AgentPrincipal,
  ): Promise<AgentGenerationDownload | null>;
  listRecentGenerations?(
    input: ListAgentRecentGenerationsInput,
    principal: AgentPrincipal,
  ): Promise<AgentGenerationRecoveryPage>;
  createTopupLink?(
    input: { quoteId: string },
    principal: AgentPrincipal,
  ): Promise<McpTopupHandoffResult>;
  listMedia?(
    input: ListAgentMediaInput,
    principal: AgentPrincipal,
  ): Promise<AgentMediaPage>;
  createReferenceUploadLink?(
    input: import('@/server/agent-api/create-reference-upload-link').CreateReferenceUploadLinkInput,
    principal: AgentPrincipal,
  ): Promise<ReferenceUploadLink>;
  importReferenceFiles?(
    input: ImportReferenceFilesInput,
    principal: AgentPrincipal,
  ): Promise<ImportReferenceFilesResult>;
  prepareMontage?(
    input: PrepareMontageInput,
    principal: AgentPrincipal,
  ): Promise<MontageEditPlan>;
  readOwnedVoiceSettings?: typeof readOwnedVoiceSettings;
  listAudioCapabilities?(principal: AgentPrincipal): Promise<ReturnType<typeof listAudioCapabilities>>;
  prepareAudioGeneration?(
    input: PrepareAudioGenerationInput,
    principal: AgentPrincipal,
  ): Promise<PreparedAudioGeneration>;
  confirmAudioGeneration?(
    input: ConfirmAudioGenerationInput,
    principal: AgentPrincipal,
  ): Promise<AudioGenerationConfirmation>;
  createStudioMontage?(
    input: CreateStudioMontageInput,
    principal: AgentPrincipal,
  ): Promise<CreateStudioMontageResult>;
  readStudioTimeline?(input: GetStudioTimelineInput,principal: AgentPrincipal): Promise<StudioConversationTimeline>;
  editStudioTimeline?(input: ConversationTimelineCommand,principal: AgentPrincipal): Promise<ConversationEditResult>;
  prepareStudioExport?(input: PrepareAgentStudioExportInput,principal: AgentPrincipal): Promise<StudioPreparedExport>;
  confirmStudioExport?(input: ConfirmAgentStudioExportInput,principal: AgentPrincipal): Promise<AgentStudioExportConfirmation>;
  getStudioExport?(input: GetAgentStudioExportInput,principal: AgentPrincipal): Promise<AgentStudioExportObservation>;
};

export type { FrameCapabilities } from './frame-recovery';

export type MaxVideoAiMcpServerOptions = {
  accountUrl?: string;
  creatorTools?: boolean;
  characterStudio?: boolean;
  distributionProfile?: McpDistributionProfile;
  characterBuilder?: boolean;
  paidGeneration?: boolean;
  referenceUploads?: boolean;
  montagePreparation?: boolean;
  audioGeneration?: boolean;
  studioMontageCreation?: boolean;
  studioTimelineEditing?: boolean;
  studioExports?: boolean;
};

export function createDefaultMaxVideoAiMcpServices(
  config: McpConfig,
  trialRiskContext: TrialRiskRequestContext,
  capabilities: McpRuntimeCapabilities & { creatorTools?: boolean; distributionProfile?: McpDistributionProfile },
  accountStatusDeps?: AgentAccountStatusWalletDeps,
  topupHandoffDeps?: Partial<Omit<McpTopupHandoffDependencies, 'billingBaseUrl'>>,
  runtimeEnv: NodeJS.ProcessEnv = process.env,
): MaxVideoAiMcpServices {
  const requireExistingCredits = capabilities.distributionProfile === 'openai-directory';
  const generationEnvironmentFor = (principal: AgentPrincipal) =>
    resolveMcpStagingCanaryGenerationEnvironment(principal, config.accountUrl, runtimeEnv);
  const catalogDepsFor = (principal: AgentPrincipal) =>
    createAgentModelCatalogDeps(generationEnvironmentFor(principal));
  const prelaunchAccessFor = (principal: AgentPrincipal) => {
    const access = resolveMcpPrelaunchModelAccess(principal, config.accountUrl, runtimeEnv);
    return access ? { allowedPrelaunchModelIds: access.allowedModelIds } : undefined;
  };
  const studioTimeline = createAgentStudioTimelineService({featureEnabled: true});
  const studioExports = createAgentStudioExportService({enabled:true,requestOrigin:new URL(config.accountUrl).origin});
  return {
    creatorTools: createAgentCreatorToolsService({ accountUrl: config.accountUrl, requestOrigin:new URL(config.accountUrl).origin, enabled: capabilities.paidGeneration && capabilities.referenceUploads
      && (capabilities.creatorTools ?? (runtimeEnv.CREATOR_TOOLS_ENABLED === '1' && runtimeEnv.MCP_CREATOR_TOOLS_ENABLED === '1')) }),
    characterStudio: capabilities.characterStudio ? (principal) => createAgentCharacterStudioService(principal, {
      executionEnabled: capabilities.paidGeneration && capabilities.referenceUploads,
      accountUrl: config.accountUrl,
    }) : undefined,
    characterBuilder: capabilities.characterStudio ? (principal) => createAgentCharacterBuilderService(principal, {
      executionEnabled: capabilities.characterBuilder === true && capabilities.paidGeneration && capabilities.referenceUploads, accountUrl: config.accountUrl,
    }) : undefined,
    getAccountStatus: createAgentAccountStatusService(config.accountUrl, accountStatusDeps),
    listModels: (filter, principal) => listAgentModels(filter, catalogDepsFor(principal)),
    getModelDetails: (engineId, principal) => getAgentModelDetails(
      engineId,
      { ...catalogDepsFor(principal), seedanceWorkflowAvailability: () => {
        const web = seedanceWorkflowEnabled(config.resourceUrl);
        return { mcp: capabilities.paidGeneration && web, web };
      } },
      prelaunchAccessFor(principal),
    ),
    recommendModels: (input, principal) => recommendAgentModels(input, catalogDepsFor(principal)),
    compareGenerationPrices:(input,principal)=>compareGenerationPrices(input,principal,{
      listPublicEngines:()=>listPublicAgentGenerationEngines(catalogDepsFor(principal),prelaunchAccessFor(principal)),
      resolveMembershipPricing:async userId=>(await getUserMembershipStatus(userId)).pricing,
      priceGeneration:(request,tier,context)=>priceCanonicalGeneration(request,tier,undefined,context),
      resolveRequestExecutability:(request,candidate,references)=>resolveAgentGenerationRequestExecutability(request,candidate.engine,references,generationEnvironmentFor(principal)),
    }),
    calculateProjectBudget: (input, principal) => calculateAgentProjectBudget(
      input,
      principal,
      createAgentProjectBudgetDependencies(catalogDepsFor(principal), prelaunchAccessFor(principal)),
    ),
    prepareGeneration: (input, principal) => createPrepareGenerationService(
      config.accountUrl,
      trialRiskContext,
      {
        paidGenerationEnabled: () => capabilities.paidGeneration,
        requireExistingCredits,
        listPublicEngines: () => listPublicAgentGenerationEngines(
          catalogDepsFor(principal),
          prelaunchAccessFor(principal),
        ),
        resolveRequestExecutability: (request, candidate, resolvedReferences) =>
          resolveAgentGenerationRequestExecutability(
            request,
            candidate.engine,
            resolvedReferences,
            generationEnvironmentFor(principal),
          ),
      },
    )(input, principal),
    confirmGeneration: (input, principal) => createConfirmGenerationService(
      config.accountUrl,
      trialRiskContext,
      {
        paidGenerationEnabled: () => capabilities.paidGeneration,
        listPublicEngines: ({ executor }) => listPublicAgentGenerationEnginesInExecutor(
          executor,
          generationEnvironmentFor(principal),
          prelaunchAccessFor(principal),
        ),
        resolveRequestExecutability: (request, candidate, resolvedReferences) =>
          resolveAgentGenerationRequestExecutability(
            request,
            candidate.engine,
            resolvedReferences,
            generationEnvironmentFor(principal),
          ),
        submitPaidGeneration: (execution) => submitReservedPaidGeneration(
          execution,
          undefined,
          { providerEnv: generationEnvironmentFor(principal).providerEnv },
        ),
      },
    )(input, principal),
    getGenerationStatus: (input, principal) => getAgentGenerationStatus(input, principal, {
      paidGenerationEnabled: () => capabilities.paidGeneration,
      accountUrl: config.accountUrl,
    }),
    listRecentGenerations: (input, principal) => listAgentRecentGenerations(input, principal, {
      accountUrl: config.accountUrl,
    }),
    createTopupLink: createMcpTopupHandoffService({
      billingBaseUrl: new URL(config.accountUrl).origin,
      ...topupHandoffDeps,
    }),
    listMedia: (input, principal) => listAgentMedia(input, principal),
    createReferenceUploadLink: createDefaultReferenceUploadLinkService(config.accountUrl),
    importReferenceFiles: createDefaultReferenceFileImportService(config.accountUrl),
    prepareMontage: createPrepareMontageService(),
    readOwnedVoiceSettings,
    listAudioCapabilities: async () => listMcpAudioCapabilities(runtimeEnv),
    prepareAudioGeneration: (input, principal) => createPrepareAudioGenerationService(
      config.accountUrl,
      {
        paidGenerationEnabled: () => capabilities.paidGeneration,
        requireExistingCredits,
        listCapabilities: () => listMcpAudioCapabilities(runtimeEnv),
      },
    )(input, principal),
    confirmAudioGeneration: (input, principal) => createConfirmAudioGenerationService(
      config.accountUrl,
      { paidGenerationEnabled: () => capabilities.paidGeneration, listCapabilities: () => listMcpAudioCapabilities(runtimeEnv),
        ...createMcpAudioExecutionDependencies(runtimeEnv) },
    )(input, principal),
    createStudioMontage: (input, principal) => createStudioMontageProject(
      { userId: principal.userId },
      input,
      { featureEnabled: true },
    ),
    readStudioTimeline: studioTimeline.read,
    editStudioTimeline: studioTimeline.edit,
    prepareStudioExport: studioExports.prepare,
    confirmStudioExport: studioExports.confirm,
    getStudioExport: studioExports.read,
  };
}

// Preserve large subtitle edits while bounding array items and object members before schema validation.
export const MCP_MAX_TOOL_INPUT_ELEMENTS = 32_768;

export function createMaxVideoAiMcpServer(
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  options: MaxVideoAiMcpServerOptions = {},
): McpServer {
  const distributionProfile = options.distributionProfile ?? 'direct';
  const referenceUploads = options.referenceUploads ?? FEATURES.mcp.referenceUploads;
  const paidGeneration = options.paidGeneration ?? mcpPublication.paidGeneration;
  const montagePreparation = options.montagePreparation ?? mcpPublication.montagePreparation;
  const audioGeneration = paidGeneration && (options.audioGeneration ?? mcpPublication.audioGeneration);
  const studioMontageCreation = options.studioMontageCreation ?? mcpPublication.studioMontageCreation;
  const studioTimelineEditing = options.studioTimelineEditing ?? mcpPublication.studioMontageCreation;
  const studioExports = options.studioExports ?? mcpPublication.studioMontageCreation;
  const creatorTools = paidGeneration && referenceUploads && options.creatorTools === true;
  const characterStudio = options.characterStudio === true;
  const server = new McpServer(
    {
      name: 'maxvideoai',
      version: '0.1.0',
      websiteUrl: 'https://maxvideoai.com/mcp',
    },
    {
      instructions: buildMaxVideoAiMcpInstructions({
        directory: distributionProfile === 'openai-directory',
        paidGeneration,
        referenceUploads,
        montagePreparation,
        audioGeneration,
        studioMontageCreation,
        studioTimelineEditing,
        studioExports,
        creatorTools,
        characterStudio,
      }),
      capabilities: { tools: {} },
      maxToolInputElements: MCP_MAX_TOOL_INPUT_ELEMENTS,
    }
  );

  if (distributionProfile === 'openai-directory' && (paidGeneration || referenceUploads)) {
    registerReferenceRightsApp(server, principal, options.accountUrl ?? 'https://maxvideoai.com/account/connections');
  }
  registerGetAccountStatusTool(server, principal, services, distributionProfile);
  registerListModelsTool(server, principal, services, distributionProfile);
  registerGetModelDetailsTool(server, principal, services, distributionProfile);
  registerRecommendModelsTool(server, principal, services, distributionProfile);
  registerCalculateProjectBudgetTool(server, principal, services, distributionProfile);
  const frameCapabilities = distributionProfile === 'openai-directory' ? { paidGeneration, referenceUploads } : undefined;
  registerCompareGenerationPricesTool(server, principal, services, distributionProfile, frameCapabilities);
  if (referenceUploads) {
    registerReferenceUploadApp(server, distributionProfile);
    registerListMediaTool(server, principal, services, distributionProfile);
    registerCreateReferenceUploadLinkTool(server, principal, services, distributionProfile);
    registerImportReferenceFilesTool(server, principal, services, distributionProfile);
  }
  if (montagePreparation) {
    registerPrepareMontageTool(server, principal, services, distributionProfile);
  }
  if (studioMontageCreation) {
    registerCreateStudioMontageTool(server, principal, services, distributionProfile);
  }
  if (studioTimelineEditing) registerStudioTimelineTools(server,principal,services,distributionProfile);
  if (studioExports) registerStudioExportTools(server,principal,services,distributionProfile);
  if (creatorTools && !services.creatorTools) throw new Error('Creator tool services are required when their gate is enabled.');
  // An execution shutdown must not strand an already purchased OAuth operation.
  if (services.creatorTools) registerCreatorTools(server, principal, services.creatorTools, { distributionProfile, studioTimelineEditing, executionEnabled: creatorTools });
  if (characterStudio) {
    if (!services.characterStudio) throw new Error('Character Studio services are required when their gate is enabled.');
    const serviceFor = services.characterStudio;
    if (services.characterBuilder) {
      const builderFor = services.characterBuilder;
      registerCharacterBuilderTools(server, () => builderFor(principal), { distributionProfile, executionEnabled: options.characterBuilder === true && paidGeneration && referenceUploads });
    }
    registerCharacterStudioTools(server, () => serviceFor(principal), {
      referenceUploads,
      distributionProfile,
      executionEnabled: paidGeneration && referenceUploads,
    });
  }
  if (audioGeneration) {
    registerListAudioCapabilitiesTool(server, principal, services, distributionProfile);
    registerPrepareAudioGenerationTool(server, principal, services, distributionProfile);
    registerConfirmAudioGenerationTool(server, principal, services, distributionProfile);
  }
  if (paidGeneration) {
    registerGenerationResultApp(server, distributionProfile);
    registerPrepareGenerationTool(server, principal, services, distributionProfile, frameCapabilities);
    registerConfirmGenerationTool(server, principal, services, distributionProfile);
    registerGetGenerationStatusTool(server, principal, services, distributionProfile);
    registerListRecentGenerationsTool(server, principal, services, distributionProfile);
    registerGetGenerationDownloadTool(server, principal, services, distributionProfile);
    registerPresentGenerationTool(server, principal, services, distributionProfile);
    if (distributionProfile === 'direct') registerCreateTopupLinkTool(server, principal, services);
  }
  return server;
}
