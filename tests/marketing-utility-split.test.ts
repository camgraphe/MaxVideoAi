import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import tailwindConfig from '../frontend/tailwind.config';

interface StyleNode {
  type: string;
  name?: string;
  params?: string;
  selector?: string;
  prop?: string;
  value?: string;
  important?: boolean;
  nodes?: StyleNode[];
}

// Compare the actual selectors, nesting and declarations, ignoring indentation.
function declarations(root: StyleNode, parent = ''): string[] {
  return (root.nodes ?? []).flatMap(node => {
    if (node.type === 'decl') return [JSON.stringify([parent, node.prop, node.value, Boolean(node.important)])];
    const label = node.type === 'atrule' ? '@' + node.name + ' ' + node.params : node.selector;
    return declarations(node, parent + '/' + label);
  });
}

const frontend = join(process.cwd(), 'frontend');
const load = createRequire(join(frontend, 'package.json'));
const postcss = load('postcss');
const tailwind = load('tailwindcss');
const split = load('./config/marketing-styles.cjs');
const source = (file: string) => readFileSync(join(frontend, file), 'utf8');
const globals = 'app/globals.css';
const extras = 'src/styles/workspace-utilities.css';
const detail = 'src/styles/model-utilities.css';
const home = 'src/styles/marketing-home.css';
const cinema = 'src/styles/marketing-cinema.css';
const marketing = 'app/(localized)/[locale]/(marketing)/';
const demo = 'components/marketing/home/HomePriceAppSurface.client.tsx';

function saveModes() {
  const values = ['NODE_ENV', 'MAXVIDEOAI_HOME_HERO', 'MAXVIDEOAI_HOME_SECTIONS'].map(key => [key, process.env[key]] as const);
  return () => {
    for (const [key, value] of values) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

function compile(path: string) {
  const config = { ...tailwindConfig, content: tailwindConfig.content.map(file => join(frontend, file)) };
  return postcss([tailwind(config)]).process(source(path).replace(/^@(?:config|import).*$/gm, ''), {
    from: join(frontend, path),
  });
}

test('split styles keep every utility, including responsive component rules and the workspace price surface', async () => {
  const restore = saveModes();
  try {
    Object.assign(process.env, { NODE_ENV: 'production', MAXVIDEOAI_HOME_HERO: 'v3', MAXVIDEOAI_HOME_SECTIONS: 'v3' });
    const full = (await compile(globals)).root;
    const shared = full.clone();
    const workspace = (await compile(extras)).root;
    const models = (await compile(detail)).root;
    const plugin = split();
    await plugin.Once(shared);
    await plugin.Once(workspace);
    await plugin.Once(models);
    assert.ok(models.nodes.length > 0);
    assert.ok(workspace.nodes.length > 0);
    assert.ok(shared.nodes.length > 0);
    const base = new Set(declarations(shared));
    const unique = (root: StyleNode) => declarations(root).filter(value => {
      if (!base.has(value)) return true;
      // The only overlap allowed is the responsive override of a local style.
      assert.match(JSON.parse(value)[0], /^\/@(?:media|supports) /);
      return false;
    });
    const combined = [...declarations(shared), ...unique(workspace), ...unique(models)].sort();
    const expected = declarations(full).sort();
    assert.equal(combined.length, expected.length);
    expected.forEach((value, i) => assert.equal(combined[i], value));
    assert.match(shared.toString(), /@media[^{}]+\{\s*\.container-page\s*\{/);
    assert.doesNotMatch(workspace.toString(), /\.container-page\s*\{/);
    // A media query can contain utilities from both sets. Checking the union
    // alone misses an entire desktop breakpoint delivered in the wrong bundle.
    for (const selector of ['.lg\\:hidden', '.lg\\:grid-cols-4', '.md\\:grid-cols-5', '.sm\\:grid-cols-3']) {
      assert.ok(shared.toString().includes(selector + ' {'), selector);
      assert.ok(workspace.toString().includes(selector + ' {'), selector);
      assert.ok(models.toString().includes(selector + ' {'), selector);
    }
    for (const [small, large] of [['.gap-x-1', '.sm\\:gap-2'], ['.text-\\[0\\.82rem\\]', '.sm\\:text-sm']]) {
      const css = models.toString();
      const baseIndex = css.indexOf(small + ' {');
      assert.ok(baseIndex >= 0 && css.indexOf(large + ' {') > baseIndex, large + ' should win on desktop');
    }
    assert.match(source('app/(localized)/[locale]/(marketing)/models/[slug]/page.tsx'), /import '@\/styles\/model-utilities\.css'/);
    assert.match(source('app/_components/AppRuntime.tsx'), /import '@\/styles\/workspace-utilities\.css'/);
    assert.match(source(demo), /import '@\/styles\/workspace-utilities\.css'/);
    assert.match(source('app/_components/AppRuntime.tsx'), /import 'yet-another-react-lightbox\/styles\.css'/);
    for (const name of [home, cinema]) {
      const classic = postcss.parse(source(name), { from: join(frontend, name) });
      await plugin.Once(classic);
      assert.equal(classic.nodes.length, 0);
    }
    const common = 'src/styles/marketing-public.css';
    const retained = postcss.parse(source(common), { from: join(frontend, common) });
    const before = retained.toString();
    await plugin.Once(retained);
    assert.equal(retained.toString(), before);
    assert.match(source('next.config.js'), /fullCinema \? \{ MAXVIDEOAI_HOME_HERO: 'v3', MAXVIDEOAI_HOME_SECTIONS: 'v3' \}/);
  } finally {
    restore();
  }
});

test('mixed and classic builds keep legacy styles and development has no utility split', async () => {
  const restore = saveModes();
  try {
    for (const [mode, hero, sections] of [
      ['production', 'v3', ''], ['production', '', 'v3'], ['production', '', ''], ['development', 'v3', 'v3'],
    ]) {
      Object.assign(process.env, { NODE_ENV: mode, MAXVIDEOAI_HOME_HERO: hero, MAXVIDEOAI_HOME_SECTIONS: sections });
      for (const name of mode === 'production' ? [home, cinema] : [globals, home, cinema, extras, detail]) {
        const input = postcss.parse(source(name), { from: join(frontend, name) });
        const before = input.toString();
        await split().Once(input);
        if (name === extras || name === detail) assert.equal(input.nodes.length, 0);
        else assert.equal(input.toString(), before);
      }
    }
  } finally {
    restore();
  }
});


test('the classic hero keeps its own scope when only the lower sections use the cinematic layout', () => {
  const view = source(marketing + '(home)/_components/cinema/CinemaHome.tsx');
  assert.match(view, /<div className="mv-home">\s*\{!originalHero && <CinemaHero/);
  assert.match(view, /<div className="home-monochrome home-cinema">\{originalHero\}<\/div>\s*\{sections\}/);
  assert.match(source(home), /\.home-cinema \.cinema-model-marks\s*\{/);
  // Direct visits can receive the shared stylesheet after the route chunk.
  assert.doesNotMatch(source('src/styles/marketing-redesign.css'), /\.home-hero-section\b/);
  assert.match(source(cinema), /\.marketing-site \.home-hero-section\s*\{/);
  assert.match(source(cinema), /\.cinema-opening h1\s*\{font-size:54px/);
});

test('the public layout keeps common styles while each route owns its opening', () => {
  const layout = source(marketing + 'layout.tsx');
  assert.match(layout, /import '@\/styles\/marketing-public\.css'/);
  for (const [file, name] of [
    ['(home)/_components/cinema/CinemaHome.tsx', 'chatgpt-plugin.css'],
    ['integrations/_components/IntegrationPageView.tsx', 'chatgpt-plugin.css'],
    ['(home)/page.tsx', 'marketing-home.css'],
    ['(home)/page.tsx', 'marketing-cinema.css'],
    ['models/_components/ModelsCatalogHero.tsx', 'marketing-catalog.css'],
    ['workflows/page.tsx', 'marketing-workflows.css'],
    ['ai-video-engines/page.tsx', 'comparison-opening.css'],
  ]) {
    assert.ok(source(marketing + file).includes('/' + name + "'"), file + ' should import ' + name);
    assert.ok(!layout.includes(name), name + ' should be scoped to its route');
  }
});
