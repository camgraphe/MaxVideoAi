import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';

const root = process.cwd();
function build(out: string, source?: string) {
  return spawnSync(process.execPath, [
    resolve(root, 'scripts/build-maxvideoai-openai-directory.mjs'), '--out', out,
    ...(source ? ['--source', source] : []),
  ], { cwd: root, encoding: 'utf8' });
}
function entries(path: string) {
  const archive = readFileSync(path);
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (archive.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(archive.readUInt16LE(offset + 8), 0);
    const size = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const extraLength = archive.readUInt16LE(offset + 28);
    const name = archive.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const start = offset + 30 + nameLength + extraLength;
    files.set(name, archive.subarray(start, start + size));
    offset = start + size;
  }
  return files;
}
test('directory builder produces a deterministic portable draft with review cases and self-contained skills, matching the generic source projection without replacing existing archives', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-openai-package-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const first = join(temporary, 'a');
  const second = join(temporary, 'b');
  const result = build(first);
  const archive = join(first, 'maxvideoai-openai-directory-0.3.32.zip');
  assert.ok(existsSync(archive), `directory archive was not built: ${result.stderr}`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(build(second).status, 0);
  assert.deepEqual(readFileSync(archive), readFileSync(join(second, 'maxvideoai-openai-directory-0.3.32.zip')));
  const files = entries(archive);
  assert.deepEqual([...files.keys()].sort(), [
    'LICENSE', 'assets/logo-mark.svg', 'checksums.json', 'mcp.json', 'plugin.json',
    'scripts/import-reference-files.mjs', 'skills/generate/SKILL.md',
    'skills/generate/agents/openai.yaml', 'skills/generate/references/extended-workflows.md', 'skills/generate/references/generation-safety.md',
    'skills/generate/references/reference-inputs.md', 'skills/plan/SKILL.md',
    'skills/plan/agents/openai.yaml', 'skills/plan/references/budget-planning.md',
  ]);
  const manifest = JSON.parse(files.get('plugin.json')!.toString());
  assert.equal(manifest.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(manifest.version, '0.3.32');
  assert.equal(manifest.name, 'maxvideoai-openai');
  const openai = manifest.extensions['com.openai'];
  assert.ok(openai.interface.shortDescription.length <= 30);
  assert.equal(manifest.description, openai.interface.longDescription, 'the portable description must match the directory creative listing');
  assert.equal(openai.interface.supportURL, 'https://maxvideoai.com/contact');
  assert.deepEqual(openai.interface.defaultPrompt, [
    'I want to make a film from my photos. Which ones should I pick?',
    'Help me make a UGC ad for my product. How should it start?',
    'How much would a three-minute video cost? Compare two approaches.',
  ]);
  assert.match(files.get('skills/generate/SKILL.md')!.toString(), /balance is 0 credits.*keep the existing brief.*continue planning/is);

  const plan = files.get('skills/plan/SKILL.md')!.toString();
  const generate = files.get('skills/generate/SKILL.md')!.toString();
  assert.match(plan, /reusable prompt.*calculate_project_budget.*referenceRoles/s);
  assert.match(plan, /French or English.*spoken lines separately/s);
  assert.match(plan, /same line fits any product, rewrite it.*different premise.*silent or faceless/s);
  assert.match(plan, /gesture.*eye contact.*portrait.*setting.*one shot.*sequence of photos/s);
  assert.match(plan, /every shot.*cutaway.*keep requested props.*gesture.*setting/is);
  assert.match(plan, /one take.*cut on an action.*voice continuity/s);
  assert.match(plan, /imageOnlyBudgetRole.*calculate_project_budget.*once per still/s);
  assert.doesNotMatch(plan, /open simple request, normally offer three/);
  assert.match(generate, /durationPolicy.*omit.*durationSec for source_video.*confirm each quote individually/s);
  assert.match(plan, /without.*upload/i);
  assert.match(plan, /photo film.*which images.*movement/s);
  assert.match(plan, /creator-style ad.*opening action.*Never invent.*testimonial/s);
  assert.match(plan, /only add dialogue when.*speech.*silent.*visual/i);
  assert.match(plan, /faceless.*hands.*voiceover/i);
  assert.match(generate, /one recommendation.*one reason.*alternatives.*tradeoff/s);
  assert.doesNotMatch(generate, /Normally show three|After displaying the quote, briefly invite/);
  assert.match(generate, /quote only.*stop.*approval/s);
  assert.match(plan, /written storyboard.*visual board.*approval rules/s);
  assert.match(files.get('skills/generate/references/reference-inputs.md')!.toString(),
    /imageOnlyBudgetRole.*exclusive to budget estimates.*actual owned assets.*same original.*extensionOutput/s);
  assert.match(plan, /long video.*same finished length.*total in seconds.*partial minutes.*both endpoints/s);
  assert.match(files.get('skills/plan/references/budget-planning.md')!.toString(),
    /3 min 30.*210 seconds.*both ends.*maxDurationSec.*one clip.*intendedOutputDurationSec/s);
  assert.doesNotMatch(openai.interface.defaultPrompt.join(' '), /coffee|subway|whale|vertical/i);
  assert.match(generate, /get_account_status.*before.*upload.*review_reference_rights/is);
  assert.match(generate, /costEstimate.*never.*confirm/is);
  assert.match(generate, /first_frame.*last_frame.*omit.*slot/is);
  assert.match(generate, /voice_only.*settings.script/s);
  const fr = openai.publication.translations['fr-FR'].description;
  const es = openai.publication.translations['es-ES'].description;
  assert.match(manifest.description, /photo.*model.*account.*approv/i);
  assert.match(fr, /photo.*modèle.*compte.*accord/i);
  assert.match(es, /foto.*modelo.*cuenta.*aprob/i);
  for (const copy of [manifest.description, fr, es]) {
    assert.doesNotMatch(copy, /pric(?:e|ing)|prix|precio|cost|coût|cr[eé]dit|free trial|gratuit|gratis|abonnement|subscription|suscripci[oó]n|promo/iu);
  }
  assert.match(openai.publication.release_notes, /estimates.*approv/i);
  assert.ok(openai.interface.defaultPrompt.every((prompt:string) => prompt.length <= 128));
  assert.equal(openai.interface.category, 'Creativity');
  assert.match(openai.review.test_cases.positive[1].tools_triggered, /get_account_status/);
  assert.equal(openai.review.test_cases.positive.length, 5);
  assert.equal(openai.review.test_cases.negative.length, 3);
  assert.equal(openai.review.commerce, false);
  assert.equal('demo_recording_url' in openai.review, false, 'do not fabricate review evidence');
  assert.deepEqual(JSON.parse(files.get('mcp.json')!.toString()), {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { maxvideoai: {
      type: 'streamable-http', url: 'https://openai-mcp.maxvideoai.com/mcp?client=openai-directory',
      extensions: { 'com.openai': { auth: {
        type: 'oauth',
        client: { mode: 'provided', clientId: '70943edb-dbf5-45f1-be3b-fa228311e515', tokenEndpointAuthMethod: 'none' },
        authorizationServerBase: 'https://vujvontfztdzszylnsyc.supabase.co/auth/v1',
        authorizationUrl: 'https://vujvontfztdzszylnsyc.supabase.co/auth/v1/oauth/authorize',
        tokenUrl: 'https://vujvontfztdzszylnsyc.supabase.co/auth/v1/oauth/token',
        resource: 'https://openai-mcp.maxvideoai.com/mcp',
        defaultScopes: ['openid', 'email', 'profile', 'offline_access'],
      } } },
    } },
  });
  for (const [name, contents] of files) {
    if (name.endsWith('.md')) assert.doesNotMatch(contents.toString(), /create_topup_link|mcp_topup=|\/billing\b/);
    assert.doesNotMatch(contents.toString(), /https:\/\/api\.maxvideoai\.com\/mcp\b/, `${name} must not reconnect the candidate to the direct MCP channel`);
    if (name.endsWith('openai.yaml')) {
      const skill = parse(contents.toString());
      assert.equal(skill.policy.allow_implicit_invocation, true);
      assert.deepEqual(skill.dependencies.tools.map((tool: { type: string; value: string; transport: string; url: string }) => ({
        type: tool.type, value: tool.value, transport: tool.transport, url: tool.url,
      })), [{ type: 'mcp', value: 'maxvideoai', transport: 'streamable_http', url: 'https://openai-mcp.maxvideoai.com/mcp?client=openai-directory' }]);
    }
  }
  const checksums = JSON.parse(files.get('checksums.json')!.toString());
  for (const [name, contents] of files) {
    if (name !== 'checksums.json') assert.equal(checksums.files[name], createHash('sha256').update(contents).digest('hex'));
  }
  const readiness = JSON.parse(readFileSync(join(first, 'openai-directory-readiness.json'), 'utf8'));
  assert.equal(readiness.readyToSubmit, false);
  assert.equal(readiness.productionActivated, false);
  assert.equal(readiness.requiredRuntimeProfile, 'openai-directory');
  assert.equal(readiness.resourceUrl, 'https://openai-mcp.maxvideoai.com/mcp');
  assert.equal(readiness.requiredRuntimeSwitch, 'MCP_OPENAI_DIRECTORY_ENABLED=true');
  assert.equal(readiness.domainVerified, false);
  assert.equal(readiness.oauthClientConfigured,false);
  assert.equal(readiness.oauthClientDeclared, true);
  assert.equal(readiness.targetCapabilitySwitches.MCP_OPENAI_DIRECTORY_CREATOR_TOOLS_ENABLED,'true');
  assert.equal(readiness.targetCapabilitySwitches.MCP_OPENAI_DIRECTORY_CHARACTER_STUDIO_ENABLED,'true');
  const extended = files.get('skills/generate/references/extended-workflows.md')!.toString();
  assert.equal(extended, readFileSync(resolve(root, 'plugins/maxvideoai/skills/generate/references/extended-workflows.md'), 'utf8'));
  assert.match(files.get('skills/generate/SKILL.md')!.toString(), /references\/extended-workflows\.md/);
  assert.match(extended, /prepare_recast.*confirm_recast.*get_recast_status/s);
  assert.match(extended, /prepare_character_builder.*confirm_character_builder.*get_character_builder_status/s);
  assert.equal(readiness.targetCapabilitySwitches.MCP_OPENAI_DIRECTORY_CHARACTER_BUILDER_ENABLED, 'true');
  assert.doesNotMatch(files.get('skills/generate/SKILL.md')!.toString(), /burn-in is included/);
  assert.match(extended, /list_creator_tools.*prepare_creator_tool.*confirm_creator_tool/s);
  assert.equal(readiness.genericSourcePackage.version, '0.3.10');
  assert.equal(readiness.genericSourcePackage.publicationStatus, 'not-attested-by-local-builder');
  assert.equal('releasedPackage' in readiness, false);
  assert.equal(readiness.projectEligibility.residency, 'global');
  assert.equal(readiness.projectEligibility.verified, false);
  const generic = spawnSync(process.execPath, [resolve(root, 'scripts/build-maxvideoai-plugin-release.mjs'), '--out', join(temporary, 'generic')], { cwd: root, encoding: 'utf8' });
  assert.equal(generic.status, 0, generic.stderr);
  assert.deepEqual(readFileSync(join(first, 'maxvideoai-plugin-0.3.10.zip')), readFileSync(join(temporary, 'generic', 'maxvideoai-plugin-0.3.10.zip')));
  const original = readFileSync(archive);
  assert.notEqual(build(first).status, 0, 'never replace an existing archive, even in a builder-owned folder');
  assert.deepEqual(readFileSync(archive), original);
  assert.match(extended, /list_audio_capabilities.*prepare_audio_generation/s);
  assert.match(extended, /create_studio_montage.*get_studio_timeline.*edit_studio_timeline.*prepare_studio_export/s);
});

test('ChatGPT keeps estimates separate from execution and resumes the same request after a refusal', (t) => {
  const out = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-directory-intent-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const built = build(out);
  assert.equal(built.status, 0, built.stderr);
  const read = (file: string) => readFileSync(join(out, 'openai-directory', 'skills', file), 'utf8');
  const plan = read('plan/SKILL.md');
  const generate = read('generate/SKILL.md');
  const references = read('generate/references/reference-inputs.md');
  const description = (skill: string) => parse(skill.split('---')[1]).description as string;
  assert.match(description(plan), /estimate.*even (?:for|with) a named model/i);
  assert.match(description(generate), /NOT for:.*estimates.*named model.*plan/i);
  assert.doesNotMatch(generate, /after a model is chosen/);
  assert.match(plan, /estimate only.*no upload.*no quote/is);
  assert.match(plan, /Combien environ.*Roughly how much/s);
  for (const skill of [plan, generate]) {
    assert.match(skill, /settings\.durationSec.*baselineSettings.*null.*baselineModelId/s);
    assert.match(skill, /REFERENCE_REQUIRED.*requestedSettings.*partial.*audio: false/s);
    assert.match(skill, /wording alone.*stop/s);
    assert.match(skill, /Quel plan veux-tu modifier \?.*Which shot should I change\?/s);
    assert.match(skill, /Change uniquement.*et garde.*Change only.*and keep/s);
    assert.match(skill, /PARAMETER_INVALID.*never repeat.*unchanged/is);
    assert.match(skill, /reconnect.*[rR]ediscover/s);
  }
  assert.match(generate, /ZERO_CREDIT_BALANCE.*stop.*planning/is);
  assert.match(generate, /settingsGuide.*voice_only.*settings\.script.*omit durationSec/s);
  assert.match(generate, /get_studio_timeline.*before retrying.*already applied.*stop/is);
  assert.match(references, /REFERENCE_RIGHTS_REQUIRED.*review_reference_rights.*declines.*stop.*acceptance/s);
  assert.doesNotMatch([plan, generate, references].join('\n'), /Codex|Claude Code|local helper|Give a useful first answer/);
  // Keep the combined reading cost below the prior candidate despite the extra recovery cases.
  assert.ok(Buffer.byteLength(plan) + Buffer.byteLength(generate) <= 13648 + 13219);
});

test('directory builder preserves an unowned output folder instead of deleting it', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-openai-output-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  writeFileSync(join(temporary, 'keep.txt'), 'preserve user work');
  const result = build(temporary);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not owned|ownership|unexpected|not empty/i);
  assert.equal(readFileSync(join(temporary, 'keep.txt'), 'utf8'), 'preserve user work');
});

test('directory metadata cannot export a private filesystem path', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-openai-private-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const source = join(temporary, 'source');
  cpSync(resolve(root, 'plugins/maxvideoai'), source, { recursive: true });
  const path = join(source, 'openai-directory.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  config.interface.longDescription += ' Evidence at /Users/reviewer/private/session.txt';
  writeFileSync(path, JSON.stringify(config));
  const out = join(temporary, 'out');
  const result = build(out, source);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /local absolute path/i);
  assert.equal(existsSync(join(out, 'maxvideoai-openai-directory-0.3.32.zip')), false);
});

test('registered client metadata rejects secrets and does not exempt unrelated private UUIDs', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-openai-oauth-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  for (const kind of ['secret', 'private-id']) {
    const source = join(temporary, kind);
    cpSync(resolve(root, 'plugins/maxvideoai'), source, { recursive: true });
    const path = join(source, 'openai-directory.json');
    const config = JSON.parse(readFileSync(path, 'utf8'));
    if (kind === 'secret') config.oauthClient.clientSecret = 'never-export-this-value';
    else config.interface.longDescription += ` Internal account ${config.oauthClient.clientId}`;
    writeFileSync(path, JSON.stringify(config));
    const out = join(temporary, `out-${kind}`);
    const result = build(out, source);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, kind === 'secret' ? /Invalid public OAuth client/ : /internal UUID/);
    assert.equal(existsSync(join(out, 'maxvideoai-openai-directory-0.3.32.zip')), false);
  }
});

// Regression from the portal's strict compatibility-overlay validation.
test('directory builder rejects unsupported publication fields before writing an archive', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-publication-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const source = join(temporary, 'source');
  cpSync(resolve(root, 'plugins/maxvideoai'), source, { recursive: true });
  const path = join(source, 'openai-directory.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  config.publication.releaseNotes = 'Incorrect camelCase spelling rejected by OpenAI';
  writeFileSync(path, JSON.stringify(config));
  const out = join(temporary, 'out');
  const result = build(out, source);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid publication metadata.*release_notes/);
  assert.equal(existsSync(out), false);
});

// A portal connection can retain the old issuer after an environment migration.
test('directory builder preserves explicit public OAuth discovery and rejects credential or scope drift', (t) => {
  const temporary = mkdtempSync(join(realpathSync(tmpdir()), 'maxvideoai-oauth-discovery-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const source = join(temporary, 'source');
  cpSync(resolve(root, 'plugins/maxvideoai'), source, { recursive: true });
  const path = join(source, 'openai-directory.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  const discovery = {
    authorizationServerBase: 'https://auth.example.com/auth/v1',
    authorizationUrl: 'https://auth.example.com/auth/v1/oauth/authorize',
    tokenUrl: 'https://auth.example.com/auth/v1/oauth/token',
    resource: 'https://openai-mcp.maxvideoai.com/mcp',
    defaultScopes: ['openid', 'email', 'profile', 'offline_access'],
  };
  config.oauthDiscovery = discovery;
  writeFileSync(path, JSON.stringify(config));
  const out = join(temporary, 'valid');
  const result = build(out, source);
  assert.equal(result.status, 0, result.stderr);
  const archive = entries(join(out, `maxvideoai-openai-directory-${config.version}.zip`));
  const auth = JSON.parse(archive.get('mcp.json')!.toString()).mcpServers.maxvideoai.extensions['com.openai'].auth;
  assert.deepEqual(auth, { type: 'oauth', client: config.oauthClient, ...discovery });
  config.connectionUrl = 'https://openai-mcp.maxvideoai.com/mcp?client=openai-directory';
  writeFileSync(path, JSON.stringify(config));
  const variantOut = join(temporary, 'variant');
  const variantResult = build(variantOut, source);
  assert.equal(variantResult.status, 0, variantResult.stderr);
  const variantFiles = entries(join(variantOut, `maxvideoai-openai-directory-${config.version}.zip`));
  const variantServer = JSON.parse(variantFiles.get('mcp.json')!.toString()).mcpServers.maxvideoai;
  assert.equal(variantServer.url, config.connectionUrl);
  assert.equal(variantServer.extensions['com.openai'].auth.resource, discovery.resource);
  assert.match(variantFiles.get('skills/plan/agents/openai.yaml')!.toString(), /mcp\?client=openai-directory/);
  for (const invalid of ['https://other.example.com/mcp', 'https://openai-mcp.maxvideoai.com/mcp?secret=credential']) {
    config.connectionUrl = invalid;
    writeFileSync(path, JSON.stringify(config));
    const rejected = build(join(temporary, 'bad-url'), source);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /Invalid directory connection URL/);
  }
  delete config.connectionUrl;

  for (const [name, patch] of Object.entries({
    secret: { clientSecret: 'never-export-this-value' },
    credentials: { tokenUrl: 'https://user:password@auth.example.com/oauth/token' },
    insecure: { authorizationUrl: 'http://auth.example.com/oauth/authorize' },
    resource: { resource: 'https://api.maxvideoai.com/mcp' },
    issuer: { tokenUrl: 'https://other.example.com/oauth/token' },
    scopes: { defaultScopes: ['openid', 'email', 'profile', 'offline_access', 'admin'] },
  })) {
    config.oauthDiscovery = { ...discovery, ...patch };
    writeFileSync(path, JSON.stringify(config));
    const rejected = build(join(temporary, name), source);
    assert.notEqual(rejected.status, 0, name);
    assert.match(rejected.stderr, /Invalid public OAuth/, name);
    assert.equal(existsSync(join(temporary, name)), false);
  }
});
