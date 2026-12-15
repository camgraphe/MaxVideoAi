import assert from 'node:assert/strict';
import test from 'node:test';
import { adminCommands } from '../frontend/lib/admin/commands';
import { moderationTabTitle, parseModerationSurface } from '../frontend/lib/admin/moderation-filters';
import { ADMIN_NAV_GROUPS, ADMIN_DIRECTORY, ADMIN_TOOLS, ADMIN_EXTERNAL_LINKS,
  findAdminNavMatch, matchesAdminTool } from '../frontend/lib/admin/navigation';

test('daily workspaces stay short while every other admin task is discoverable once', () => {
  const groups = ADMIN_NAV_GROUPS.filter(group => !group.secondary);
  assert.deepEqual(groups.map(group => group.label), ['Pilotage', 'Suivi client', 'Publication']);
  assert.deepEqual(groups.flatMap(group => group.items.filter(item => !item.parent).map(item => item.id)), [
    'hub-health', 'engines', 'mcp', 'users', 'jobs', 'transactions', 'playlists', 'marketing-media', 'moderation', 'editorial',
  ]);
  const paths = ADMIN_NAV_GROUPS.flatMap(group => group.items.map(item => item.href));
  for (const retired of ['/admin/theme', '/admin/membership', '/admin/seo/cockpit']) assert.ok(!paths.includes(retired));
  assert.ok(paths.includes('/admin/pricing'));
  assert.ok(paths.every(path => path.startsWith('/admin')));
  assert.equal(ADMIN_EXTERNAL_LINKS.filter(item => item.href === '/').length, 1);
  assert.deepEqual(ADMIN_DIRECTORY.flatMap(section => section.tools).sort(),
    ADMIN_TOOLS.filter(item => item.id !== 'settings').map(item => item.id).sort());
  assert.equal(new Set(ADMIN_TOOLS.map(item => item.id)).size, ADMIN_TOOLS.length);
});

test('longest admin paths win, including plugin and reference review subpages', () => {
  for (const [path, id] of Object.entries({
    '/admin/routing/summary': 'routing-economics', '/admin/routing': 'video-routing',
    '/admin/users/person': 'users', '/admin/editorial/article': 'editorial', '/admin/mcp': 'mcp',
    '/admin/mcp/openai?range=7d': 'openai', '/admin/legal/reference-reviews': 'reference-reviews',
  })) assert.equal(findAdminNavMatch(path, ADMIN_NAV_GROUPS)?.item.id, id);
  assert.equal(findAdminNavMatch('/admin/userstuff', ADMIN_NAV_GROUPS), null);
});

test('old names, accents and task synonyms still lead to an admin tool', () => {
  for (const [q, id] of Object.entries({ playlists: 'playlists', 'billing products': 'billing-products', checkout: 'checkout-report',
    'plugin chatgpt': 'openai', android: 'mobile', 'ecouter audio': 'moderation', 'modele': 'engines', milo: 'studio-review' })) {
    assert.ok(matchesAdminTool(ADMIN_TOOLS.find(item => item.id === id)!, q), q);
  }
});

test('quick actions distinguish inspecting results, placing examples and editing app starters', () => {
  for (const [q, href] of Object.entries({
    'audio':'/admin/moderation?surface=audio',
    'images':'/admin/moderation?surface=image',
    'audio demarrage':'/admin/playlists?starter=audio',
    'exemples images':'/admin/playlists?starter=image',
    'ajouter un exemple':'/admin/playlists?add=1',
    'plugin':'/admin/mcp/openai',
  })) assert.equal(adminCommands(q)[0]?.href,href,q);
  assert.equal(adminCommands('').some(action => action.href.includes('starter=')),false);
  assert.equal(moderationTabTitle('audio'),'Audio · Modération · Admin MaxVideoAI');
  assert.equal(moderationTabTitle(parseModerationSurface('client@example.com')),'Vidéos · Modération · Admin MaxVideoAI');
});
