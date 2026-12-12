const fs = require('node:fs');
const path = require('node:path');

const frontend = path.resolve(__dirname, '..');
const composerDemo = 'components/marketing/home/HomePriceAppSurface.client.tsx';
const models = /^app\/(?:(?:\(localized\)\/\[locale\]\/\(marketing\))\/)?models\/\[slug\]\//;
const workspace = /^app\/(?:\(core\)|\(public-watch\))\//;

// Shared components, dynamic imports and re-exports can be used by more
// than one reader. Trace from every route and resolve both @/ roots.
function sources() {
  const glob = require('fast-glob');
  const ts = require('typescript');
  const project = new Set(glob.sync(['{app,components,lib,src}/**/*.{js,ts,jsx,tsx}'], { cwd: frontend }));
  const files = new Map();
  function load(file) {
    if (files.has(file)) return files.get(file);
    const raw = fs.readFileSync(path.join(frontend, file), 'utf8');
    const imports = new Set();
    for (const { fileName } of ts.preProcessFile(raw, true, true).importedFiles) {
      const bases = fileName.startsWith('@/')
        ? ['src/' + fileName.slice(2), fileName.slice(2)]
        : fileName.startsWith('.') ? [path.posix.join(path.posix.dirname(file), fileName)] : [];
      for (const base of bases) {
        for (const ext of ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']) {
          if (project.has(base + ext)) imports.add(base + ext);
        }
      }
    }
    const result = { imports, content: { raw, extension: path.extname(file).slice(1) } };
    files.set(file, result);
    return result;
  }

  const shared = new Set(), app = new Set([composerDemo]), model = new Set();
  for (const file of project) {
    if (!file.startsWith('app/') || /^app\/(?:_components|api)\//.test(file)) continue;
    if (workspace.test(file)) app.add(file);
    else if (models.test(file)) model.add(file);
    else shared.add(file);
  }
  for (const group of [shared, app, model]) {
    for (const file of group) {
      if (!project.has(file)) continue;
      for (const imported of load(file).imports) {
        if (imported !== composerDemo) group.add(imported);
      }
    }
  }
  // Also keep unused or unrecognized references in the base bundle.
  const groups = { shared: [], app: [], model: [] };
  for (const file of project) {
    const target = shared.has(file) || app.has(file) === model.has(file) ? 'shared' : app.has(file) ? 'app' : 'model';
    groups[target].push(load(file).content);
  }
  return groups;
}

async function utilityOwners() {
  const tailwindcss = require('tailwindcss');
  const config = require('tailwindcss/loadConfig')(path.join(frontend, 'tailwind.config.ts'));
  const owners = new Map();
  for (const [group, content] of Object.entries(sources())) {
    const { root } = await require('postcss')([tailwindcss({ ...config, content })])
      .process('@tailwind utilities;', { from: path.join(frontend, 'app/globals.css') });
    root.walkRules(({ selector }) => {
      const previous = owners.get(selector);
      owners.set(selector, previous && previous !== group ? 'shared' : group);
    });
  }
  return owners;
}

// Tailwind coalesces adjacent @media blocks. Their metadata identifies only
// the first class. Partition the nested rules, keeping their wrappers.
// Unknown selectors and @apply in authored components stay in globals.css.
function partitionUtilities(sheet, owners, group) {
  function keep(node, generated, conditional = false) {
    if (generated && node.type === 'atrule' && (node.name === 'media' || node.name === 'supports')) {
      node.each(child => keep(child, true, true));
      if (!node.nodes.length) node.remove();
      return;
    }
    const utility = generated && node.type === 'rule' && node.raws.tailwind?.classCandidate;
    const owner = utility ? owners.get(node.selector) ?? 'shared' : 'shared';
    // A route stylesheet loads after globals. Repeat shared breakpoint
    // utilities in source order so e.g. sm:gap-2 still overrides a local
    // gap-x-1. Keep non-utility rules and the base layer unique.
    const sharedOverride = utility && conditional && owner === 'shared';
    if (owner !== group && !sharedOverride) node.remove();
  }
  sheet.each(node => {
    const meta = node.raws.tailwind;
    const generated = meta?.layer === 'utilities' || (meta?.layer === 'variants' && meta.parentLayer === 'utilities');
    keep(node, generated);
  });
}

module.exports = { utilityOwners, partitionUtilities };
