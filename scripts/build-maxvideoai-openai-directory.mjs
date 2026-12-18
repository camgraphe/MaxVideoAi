#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './lib/plugin-zip.mjs';
import { inspectPluginText } from './lib/plugin-content-guards.mjs';

const publicFiles = [
  'LICENSE', 'assets/logo-mark.svg', 'scripts/import-reference-files.mjs',
  'skills/plan/SKILL.md', 'skills/plan/agents/openai.yaml', 'skills/plan/references/budget-planning.md',
  'skills/generate/SKILL.md', 'skills/generate/agents/openai.yaml',
  'skills/generate/references/generation-safety.md', 'skills/generate/references/reference-inputs.md',
  'skills/generate/references/extended-workflows.md',
];
const sha256 = (contents) => createHash('sha256').update(contents).digest('hex');
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function replaceExactly(text, before, after) {
  if (text.split(before).length !== 2) throw new Error('Directory skill projection is stale; review the changed source workflow.');
  return text.replace(before, after);
}

// Both skills must also work in isolation. Keep these shared instructions in
// one place here and include them in each directory skill, never in the generic ZIP.
const editScope = [
  'For a targeted change, identify the shot from context. Only if ambiguous ask',
  '“Quel plan veux-tu modifier ?” or “Which shot should I change?” in the user’s language.',
  'Frame the edit as “Change uniquement… et garde…” or “Change only… and keep…”.',
  'Keep the original source for variants. Distinguish an edit from a continuation.',
  'Say what should stay fixed without guaranteeing a perfect match.',
  'If asked for wording alone, give the revised direction and stop.',
].join('\n');

const recoverInputs = [
  'On PARAMETER_INVALID, inspect the rejected field and refresh the relevant live',
  'contract. Correct only that field. Never repeat an invalid call unchanged.',
  'On REFERENCE_REQUIRED, treat nextAction.requestedSettings as a partial reminder,',
  'not validated input. Recover the full brief, including audio: false for silence,',
  'duration, framing, resolution and model. Reuse an authorized asset if present.',
  'Revalidate after import. Ask before changing any incompatible choice.',
].join('\n');

const comparisonInputs = [
  'For an initial compare_generation_prices call, use settings.durationSec for',
  'requested output seconds. Keep baselineSettings null. Omit durationSec for',
  'source timing. Only use baselineSettings with baselineModelId to reprice an',
  'earlier setup. Never call a comparison with a missing required asset.',
].join('\n');

function chatGptSkill(text, skill) {
  const opening = '## If tools are not visible';
  const following = skill === 'plan' ? '## Classify the decision' : '## UX rules';
  const start = text.indexOf(opening);
  const end = text.indexOf(following);
  if (start < 0 || end <= start || !text.slice(start, end).includes('Codex OAuth')) {
    throw new Error('Review the directory connection workflow before building.');
  }
  return replaceExactly(text, text.slice(start, end), [
    '## If tools are not visible', '',
    'Check available and deferred MaxVideoAI tools and their input schemas.',
    'Use the tool’s own arguments. Never guess a field from a similar tool.',
    'An empty resource list does not mean tools are absent. Check connection status.',
    'Only for a reported sign-in problem, use ChatGPT’s reconnect flow.',
    'Rediscover tools and resume the brief with the same model, settings, references',
    'and job IDs. Recover submitted work first. Reconnecting never approves a charge.',
    'If still blocked, help creatively and identify which live facts are unverified.', '',
    '## Changes and corrections', '', editScope, '', recoverInputs, '', comparisonInputs, '', '',
  ].join('\n'));
}

function main() {
  const args = process.argv.slice(2);
  const values = new Map();
  for (let i = 0; i < args.length; i += 2) {
    if (!['--source', '--out', '--asset-manifest'].includes(args[i]) || !args[i + 1] || values.has(args[i])) {
      throw new Error('Expected --out <new-empty-folder>, optional --source <path> and --asset-manifest <path>.');
    }
    values.set(args[i], args[i + 1]);
  }
  if (!values.has('--out')) throw new Error('An explicit --out <new-empty-folder> is required.');
  const requestedOut = resolve(values.get('--out'));
  if (existsSync(requestedOut) && readdirSync(requestedOut).length > 0) {
    throw new Error('Directory output is not empty; existing archives are never replaced.');
  }
  const source = resolve(values.get('--source') ?? 'plugins/maxvideoai');
  const config = JSON.parse(readFileSync(join(source, 'openai-directory.json'), 'utf8'));
  const channel = JSON.parse(readFileSync(new URL('../frontend/config/mcp-openai-directory.json', import.meta.url), 'utf8'));
  const resource = new URL(channel.resourceUrl);
  if (resource.protocol !== 'https:' || resource.username || resource.password || resource.port
    || resource.search || resource.hash || resource.pathname !== '/mcp'
    || !resource.hostname.endsWith('.maxvideoai.com') || resource.hostname === 'api.maxvideoai.com') {
    throw new Error('The OpenAI directory endpoint must identify its separate MaxVideoAI HTTPS /mcp resource.');
  }
  // A distinct transport URL permits a fresh host-side OAuth registration after
  // moving from test to public Auth. The token audience remains the same resource.
  const connectionUrl = config.connectionUrl ?? resource.toString();
  if (connectionUrl !== resource.toString()
    && connectionUrl !== `${resource.toString()}?client=openai-directory`) {
    throw new Error('Invalid directory connection URL; only the same resource and public registration variant are allowed.');
  }
  if (connectionUrl !== resource.toString() && config.oauthDiscovery?.resource !== resource.toString()) {
    throw new Error('A separate connection URL requires the unchanged explicit OAuth resource.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(config.version) || config.review?.commerce !== false
    || config.review.test_cases.positive.length !== 5 || config.review.test_cases.negative.length !== 3
    || config.interface.shortDescription.length > 30) {
    throw new Error('Invalid OpenAI directory candidate metadata.');
  }
  if (!config.publication || Array.isArray(config.publication)
    || Object.keys(config.publication).some((key) => !['release_notes', 'translations'].includes(key))
    || typeof config.publication.release_notes !== 'string' || !config.publication.release_notes.trim()) {
    throw new Error('Invalid publication metadata: use release_notes and optional translations.');
  }
  if (config.oauthClient !== undefined && (
    !config.oauthClient || Array.isArray(config.oauthClient)
    || Object.keys(config.oauthClient).sort().join(',') !== 'clientId,mode,tokenEndpointAuthMethod'
    || config.oauthClient.mode !== 'provided'
    || typeof config.oauthClient.clientId !== 'string'
    || !/^[A-Za-z0-9._-]{1,256}$/.test(config.oauthClient.clientId)
    || !['none', 'client_secret_basic', 'client_secret_post'].includes(config.oauthClient.tokenEndpointAuthMethod)
  )) throw new Error('Invalid public OAuth client configuration; credentials never belong in the package.');
  if (config.oauthDiscovery !== undefined) {
    const discovery = config.oauthDiscovery;
    const keys = ['authorizationServerBase', 'authorizationUrl', 'tokenUrl', 'resource', 'defaultScopes'];
    if (!discovery || Array.isArray(discovery)
      || Object.keys(discovery).sort().join(',') !== keys.sort().join(',')) {
      throw new Error('Invalid public OAuth discovery configuration.');
    }
    const endpoints = keys.filter((key) => key !== 'defaultScopes').map((key) => {
      const value = discovery[key];
      if (typeof value !== 'string') throw new Error('Invalid public OAuth endpoint.');
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) {
        throw new Error('Invalid public OAuth endpoint; use credential-free HTTPS URLs.');
      }
      return [key, url];
    });
    const urls = Object.fromEntries(endpoints);
    if (urls.resource.toString() !== resource.toString()
      || urls.authorizationUrl.origin !== urls.authorizationServerBase.origin
      || urls.tokenUrl.origin !== urls.authorizationServerBase.origin
      || !Array.isArray(discovery.defaultScopes)
      || discovery.defaultScopes.length !== 4
      || [...discovery.defaultScopes].sort().join(',') !== 'email,offline_access,openid,profile') {
      throw new Error('Invalid public OAuth discovery: preserve resource, issuer and approved scopes.');
    }
  }
  if (config.packageName !== undefined && (typeof config.packageName !== 'string'
    || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.packageName) || config.packageName.length > 64)) {
    throw new Error('Invalid directory package name.');
  }
  // Reuse the release builder's full-source secret, asset, version, symlink and
  // output ownership checks. Nothing is uploaded or deployed by either builder.
  const genericSource = JSON.parse(execFileSync(process.execPath, [
    fileURLToPath(new URL('./build-maxvideoai-plugin-release.mjs', import.meta.url)), ...args,
  ], { encoding: 'utf8', maxBuffer: 1024 * 1024 }));
  if (config.version === genericSource.version) throw new Error('A directory candidate must not reuse the generic source package version.');
  const out = realpathSync(resolve(values.get('--out')));
  const validated = join(out, 'maxvideoai-plugin');
  const bundle = join(out, 'openai-directory');
  mkdirSync(bundle);
  for (const name of publicFiles) {
    const destination = join(bundle, name);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(validated, name), destination);
  }
  for (const skill of ['plan', 'generate']) {
    const path = join(bundle, `skills/${skill}/agents/openai.yaml`);
    const projected = replaceExactly(readFileSync(path, 'utf8'),
      'url: "https://api.maxvideoai.com/mcp"', `url: "${connectionUrl}"`);
    writeFileSync(path, projected);
  }
  const base = JSON.parse(readFileSync(join(validated, '.codex-plugin/plugin.json'), 'utf8'));
  const { name, author, homepage, repository, license, keywords } = base;
  const manifest = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: config.packageName ?? name, version: config.version, description: config.interface.longDescription, author, homepage, repository, license, keywords,
    extensions: { 'com.openai': {
      interface: { ...base.interface, ...config.interface },
      review: config.review, publication: config.publication,
    } },
  };
  writeFileSync(join(bundle, 'plugin.json'), json(manifest));
  const mcpManifest = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { maxvideoai: { type: 'streamable-http', url: connectionUrl, extensions: { 'com.openai': { auth: { type: 'oauth', ...(config.oauthClient ? { client: config.oauthClient } : {}), ...config.oauthDiscovery } } } } },
  };
  writeFileSync(join(bundle, 'mcp.json'), json(mcpManifest));
  const planPath = join(bundle, 'skills/plan/SKILL.md');
  let plan = chatGptSkill(readFileSync(planPath, 'utf8'), 'plan');
  plan = replaceExactly(plan, 'a video or image budget or pricing estimate,',
    'a video or image budget or pricing estimate even for a named model,');
  plan = replaceExactly(plan, '## Classify the decision', [
    '## Develop the brief', '',
    'Use natural French or English as requested, or the user’s other language.',
    'Preserve the language of spoken lines separately.',
    'Only add dialogue when the brief allows speech. Keep silent openings visual.',
    'For a full plan, give timed shots adding up to the requested length and a reusable prompt.',
    'Test every shot against the brief. If a cutaway fits any story, replace it',
    'with a consequence of the previous action. Keep requested props. For a dream',
    'scene, a small gesture can reveal how the setting behaves.',
    'For a photo film, explain which images to pick and link them with a movement.',
    'Suggest one motion for a still without requiring an upload. For audio draft',
    'the words or sound cues. Stop when that answers the question.', '',
    'For a creator-style ad, tie the opening action to a specific use of the product.',
    'If the product is missing, ask what it does.',
    'For faceless footage show hands or the product. Preserve a requested voiceover.',
    'Never invent a customer experience, testimonial or performance claim.',
    'Use only facts actually supplied or read. A link does not authorize an import.',
    'After a written storyboard, offer a visual board using the same shots.',
    'Wait for a request and follow image quote and approval rules.', '',
    'For a long video, check live duration limits. Keep one take when supported',
    'and requested. Otherwise propose a cut on an action. Preserve screen direction',
    'and check voice continuity. Count each standalone continuation once.',
    'Compare the same finished length and attempt assumptions. Check the',
    'total in seconds, including partial minutes and both endpoints of a range.',
    'Separate narration, music and editing. Split unsupported lengths into shots.', '',
    '## Estimate before upload', '',
    'For an estimate only, even after a model choice, no upload, no wallet check',
    'and no quote. Treat “Combien environ ?” or “Roughly how much?” as planning.',
    'For a video budget, check get_model_details and use',
    'calculate_project_budget with supported referenceRoles and live settings.',
    'Use one attempt per clip unless requested otherwise. Show assumptions, total',
    'and currency. If pricing depends on missing media, give the plan and explain',
    'what is missing. Never invent assets, substitute text-to-video or guess a price.',
    '## Classify the decision',
  ].join('\n'));
  plan = replaceExactly(plan, 'After choice, inspect its exact details and',
    'Only for a requested exact quote or render, check the selected mode and');
  plan = replaceExactly(plan, 'When a local image, video, or audio file is needed as a typed input for the',
    'When the user requests an import or actual media is needed for the');
  writeFileSync(planPath, plan);
  const generatePath = join(bundle, 'skills/generate/SKILL.md');
  let generate = chatGptSkill(readFileSync(generatePath, 'utf8'), 'generate');
  generate = replaceExactly(generate,
    'Chain from plan after a model is chosen, or use directly when the request is already concrete. NOT for: open-ended project planning, model comparison, or a budget or pricing estimate before a request is selected (use plan).',
    'NOT for: ideas, comparisons or estimates, even for a named model (use plan). A model choice alone does not request a quote or render.');
  generate = replaceExactly(generate, '## Validate the concrete request', [
    '## Before collecting render inputs', '',
    'For estimates only use plan. For an exact quote or new paid image,',
    'video or audio render, check get_account_status once before requesting uploads,',
    'permissions or a quote. Skip for an independent import, recovery or a previously',
    'approved quote. At zero credits or ZERO_CREDIT_BALANCE, stop the wallet-funded',
    'path and continue planning. Never switch to a trial automatically. Only a live',
    'available preset can qualify and still needs its own quote and approval.', '',
    'For a requested import check review_reference_rights unless already accepted.',
    'Wait for the connected person to accept on the card or account page. If they',
    'decline, stop the transfer. Never accept for them. Reuse authorized assets.',
    'For an edit, follow durationPolicy and omit durationSec for source_video.',
    'Omit framing when inherited. For linked clips, confirm each quote individually.',
    'A completed take does not approve the next one or assemble the finished film.',
    'For first_frame, middle_frame or last_frame omit slot. Keep image roles and order.',
    'For audio read the chosen variant’s settingsGuide from list_audio_capabilities.',
    'For voice_only put narration in settings.script and omit durationSec.',
    'Omit a separate prompt only when optional.', '',
    '## Validate the concrete request',
  ].join('\n'));
  generate = replaceExactly(generate, [
    'browser destination as the manual fallback. In Codex or Claude Code, create one',
    'link per local file and run the packaged local helper. It reads local bytes and',
    'returns asset IDs without sending a raw local path to the MCP server, publishing',
    'a public URL, or using Computer Use. After the browser fallback, call',
    '`list_media`; after the in-chat importer or helper, use returned IDs directly.',
  ].join('\n'), [
    'browser destination as the manual fallback. After browser upload, call',
    '`list_media`. After the in-chat importer, use returned IDs directly.',
  ].join('\n'));
  const directFunding = [
    '## Account and funding', '',
    'Use `get_account_status` for the connected account, credit balance, trial state,',
    'spending limits, and safe destinations. Never guess them.', '',
    'If the exact quote reports insufficient credits, call `create_topup_link` with',
    'that quote and direct the user to the exact returned MaxVideoAI destination.',
    'Payment stays on MaxVideoAI. The old quote becomes invalid. After the user says',
    'funding is complete, call `get_account_status`, then `prepare_generation` again,',
    'show the fresh exact quote, and wait for explicit approval before confirmation.', '',
  ].join('\n');
  generate = replaceExactly(generate, directFunding, [
    '## Existing account entitlements', '',
    'Use get_account_status for the connected account, existing balance, trial',
    'state, actual spending limits and returned account destinations. Never guess them.', '',
    'If MaxVideoAI reports that the balance is 0 credits, say so plainly. Pause the',
    'wallet-funded render, keep the existing brief and settings and continue planning',
    'in this chat. Deliver a copyable prompt with the chosen framing and timing,',
    'a shot list or an audio script. Show a returned costEstimate in its currency',
    'as an estimate only. Never ask to confirm an estimate or claim a quote or',
    'render exists. For other insufficient entitlements, explain the limit and pause rendering.',
    'This integration cannot sell credits, open checkout, provide purchase links or',
    'initiate a funding handoff. Never switch to another tool or website to bypass',
    'this boundary. Any later attempt still needs a fresh exact quote and explicit approval.', '',
  ].join('\n') + '\n');
  generate = replaceExactly(generate,
    'Invalid live field: refresh `get_model_details`; never guess a replacement.',
    'For invalid video or image settings check `get_model_details`. For audio use `list_audio_capabilities`.');
  generate = replaceExactly(generate, 'paid confirmation, recovery, retry, trial decision, or top-up handoff.',
    'paid confirmation, recovery, retry, or trial decision.');
  generate += [
    '', '## Saved edits and exports', '',
    'Discover the actual exposed tools and execution gates before choosing a path.',
    'Use the exact owned sources and preserve every returned quote, revision and',
    'recovery identity. Every generation or rendered export follows its current exact quote',
    'and explicit confirmation contract, including an included zero-price export.',
    'Export SRT/VTT directly with export_subtitle_text when requested; this neither',
    'retranscribes nor requires a rendered-export quote.',
    'A web-only destination is not an execution or automatic media transfer.',
    'After an uncertain timeline edit, read get_studio_timeline before retrying.',
    'If already applied, stop. Check the latest revision and locks for conflicts.',
    'Repeat only the exact request with its original idempotency',
    'key; changed content requires a new key. Do not fabricate media IDs, source',
    'timings, dimensions or completed results.',
    'Keep the conversation and creative decisions with the host. Never start',
    'Studio assistance or charge Sol/Luna to carry out the host conversation.',
    '',
  ].join('\n');
  writeFileSync(generatePath, generate);
  const referencesPath = join(bundle, 'skills/generate/references/reference-inputs.md');
  let references = replaceExactly(readFileSync(referencesPath, 'utf8'), [
    'If a tool returns `REFERENCE_RIGHTS_REQUIRED`, show its account link to the user.',
    'They accept the rules once on MaxVideoAI. After they return, retry the interrupted',
    'step with the same references. Keep the usual explicit approval for paid generation.',
  ].join('\n'), [
    'On `REFERENCE_RIGHTS_REQUIRED`, check `review_reference_rights` if available.',
    'If already accepted, continue. Otherwise show the card or returned account link.',
    'If the user declines, stop. After verified acceptance, resume only the interrupted',
    'step with the same references. Paid generation requires separate approval.',
  ].join('\n'));
  references = replaceExactly(references, [
    'multi-file importer. The browser page is the manual fallback. Codex and Claude',
    'Code may create one destination per local file and run the packaged helper so',
    'the local path never reaches the MCP server. Never publish private references',
    'at a public URL, invent an upload URL, or depend on Computer Use. Re-list only',
    'after the browser fallback; the in-chat importer and helper return usable IDs.',
  ].join('\n'), [
    'multi-file importer. Never publish private references, invent an upload URL,',
    'or depend on Computer Use. Re-list only after the manual browser fallback.',
    'The in-chat importer returns usable IDs.',
  ].join('\n'));
  writeFileSync(referencesPath, references);
  const safetyPath = join(bundle, 'skills/generate/references/generation-safety.md');
  let safety = readFileSync(safetyPath, 'utf8');
  safety = replaceExactly(safety, 'job, needs more account funding, or asks about an unsuccessful result.',
    'job, has insufficient existing entitlements, or asks about an unsuccessful result.');
  const directSafetyFunding = [
    'If an exact quote reports insufficient credits, use `create_topup_link` with',
    'that quote and direct the user to its exact returned destination. Payment takes',
    'place only on the MaxVideoAI website. The old quote is invalid after the funding',
    'handoff. After the user says funding is complete, call `get_account_status`, then',
    '`prepare_generation` again, show the fresh exact quote, and wait for explicit',
    'approval before confirmation. If a trial condition appears in live results,',
    'explain it as returned and ask before changing the request. Do not guess account',
    'eligibility, invent an account URL, or claim the browser step completed.', '',
  ].join('\n');
  safety = replaceExactly(safety, directSafetyFunding, [
    'If existing entitlements are insufficient, explain the live limitation and stop.',
    'Do not sell credits, send checkout or purchase links, or use another tool to',
    'initiate a funding handoff. If a trial condition appears in live results,',
    'explain it as returned and ask before changing the request. Do not guess',
    'eligibility, invent a destination or claim that an account step completed.', '',
  ].join('\n'));
  writeFileSync(safetyPath, safety);
  const files = [...publicFiles, 'plugin.json', 'mcp.json'].sort();
  for (const file of files) {
    if (file === 'mcp.json' && config.oauthClient) {
      // A registered OAuth client ID is public protocol metadata. Exempt only
      // this validated field from the private UUID guard, never other content.
      const inspected = structuredClone(mcpManifest);
      inspected.mcpServers.maxvideoai.extensions['com.openai'].auth.client.clientId = 'public-oauth-client-id';
      inspectPluginText(file, Buffer.from(json(inspected)), true);
    } else inspectPluginText(file, readFileSync(join(bundle, file)), true);
  }
  const checksums = Object.fromEntries(files.map((file) => [file, sha256(readFileSync(join(bundle, file)))]));
  writeFileSync(join(bundle, 'checksums.json'), json({ algorithm: 'sha256', files: checksums }));
  const archiveName = `maxvideoai-openai-directory-${config.version}.zip`;
  const archive = createZip([...files, 'checksums.json'].sort().map((file) => ({ name: file, contents: readFileSync(join(bundle, file)) })));
  writeFileSync(join(out, archiveName), archive);
  const digest = sha256(archive);
  writeFileSync(join(out, `${archiveName}.sha256`), `${digest}  ${archiveName}\n`);
  const readiness = {
    archive: archiveName, sha256: digest, version: config.version,
    readyToSubmit: false, productionActivated: false,
    requiredRuntimeProfile: 'openai-directory',
    resourceUrl: resource.toString(),
    connectionUrl,
    requiredRuntimeSwitch: 'MCP_OPENAI_DIRECTORY_ENABLED=true',
    targetCapabilitySwitches: {
      MCP_OPENAI_DIRECTORY_PAID_GENERATION_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_REFERENCE_UPLOADS_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_MONTAGE_PREPARATION_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_AUDIO_GENERATION_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_STUDIO_MONTAGE_CREATION_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_STUDIO_TIMELINE_EDITING_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_STUDIO_EXPORTS_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_CREATOR_TOOLS_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_CHARACTER_STUDIO_ENABLED: 'true',
      MCP_OPENAI_DIRECTORY_CHARACTER_BUILDER_ENABLED: 'true',
    },
    projectEligibility: { residency: 'global', verified: false, reviewedAt: '2026-11-11', source: 'https://developers.openai.com/plugins/deploy/app-review#metadata-stored-during-tool-scanning' },
    domainVerified: false,
    oauthClientConfigured: false,
    oauthClientDeclared: Boolean(config.oauthClient),
    blockers: [
      'Verify the declared OAuth client and exact portal callback; configure its secret only in the portal, then qualify PKCE/resource/refresh/revocation. A declaration is not evidence of a completed connection.',
      'Deploy and verify the reviewed server profile on the final HTTPS endpoint before uploading this package.',
      'Verify publisher identity, current project eligibility/residency requirements, organization roles and the actual domain challenge.',
      'Run the five positive and three negative scenarios in each claimed real host with a seeded review account.',
      'Provide a real accessible walkthrough URL in portal Review details, or author a public demo_recording_url and rebuild; never embed private signed URLs or reviewer credentials in the archive.',
      'Apply the standard terms for the actual provider routes, address explicit restrictions, and finalize privacy and reviewer access. Bespoke signed provider contracts are not assumed.',
    ],
    genericSourcePackage: { ...genericSource, publicationStatus: 'not-attested-by-local-builder' },
  };
  writeFileSync(join(out, 'openai-directory-readiness.json'), json(readiness));
  process.stdout.write(json(readiness));
}

try { main(); } catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
