import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssistantGuides } from '../frontend/components/marketing/AssistantGuides';
import publication from '../frontend/config/mcp-publication.json';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { getMcpPublicationState } from '../frontend/lib/mcp-publication';
import { buildLlmsText } from '../frontend/lib/seo/llms-text';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const state = getMcpPublicationState(publication);
const llms = buildLlmsText(publication);
const render = (props: React.ComponentProps<typeof AssistantGuides>) =>
  renderToStaticMarkup(React.createElement(AssistantGuides, props));

for (const locale of locales) {
  test(locale + ' assistant pages and llms.txt point to the same localized, public questions', () => {
    const guides = academyLessons(locale).filter(lesson => lesson.group === 'connect');
    const paths = (ids: string[]) => guides.filter(item => ids.includes(item.id))
      .map(item => localizePathFromEnglish(locale, academyPath(item)));
    const targets = (html: string) => {
      const fragment = JSDOM.fragment(html);
      assert.equal(fragment.querySelector('img,video,iframe,script,button'), null);
      return Array.from(fragment.querySelectorAll('a'), link => {
        const path = link.getAttribute('href')!;
        assert.ok(llms.includes('[' + link.textContent + '](https://maxvideoai.com' + path + ')'));
        assert.equal(llms.split('](https://maxvideoai.com' + path + ')').length, 2);
        return path;
      });
    };
    const props = { locale, publication: state };
    assert.deepEqual(targets(render({ ...props, source: 'mcp' })), paths(guides.map(lesson => lesson.id)));
    for (const [client, ids] of Object.entries({
      chatgpt: ['36', '37', '40'], claude: ['38', '40'], codex: ['39', '40'], n8n: [], openclaw: [],
    })) {
      assert.deepEqual(targets(render({ ...props, source: 'integration', client })), paths(ids));
    }
    for (const [chapter, ids] of Object.entries({
      setup: ['36', '39'], 'other-clients': ['38'], reference: ['37'], recover: ['40'], endpoint: [], approve: [],
    })) {
      assert.deepEqual(targets(render({ ...props, source: 'manual', chapter })), paths(ids));
    }
  });
}

test('disabling a required publication flag removes all guide referrals without hiding the general manual', () => {
  for (const key of ['publicMarketing', 'publicIndexing', 'transport', 'oauth', 'discovery', 'paidGeneration', 'referenceUploads']) {
    const inputs = { ...publication, [key]: false };
    const text = buildLlmsText(inputs);
    assert.doesNotMatch(text, /## Using MaxVideoAI with assistants|\/academy\/(chatgpt|claude|codex|mcp-quote)/);
    assert.match(text, /\/academy\/download\/fr\.md/);
    const props = { locale: 'fr' as const, publication: getMcpPublicationState(inputs) };
    assert.equal(render({ ...props, source: 'mcp' }), '');
    assert.equal(render({ ...props, source: 'integration', client: 'codex' }), '');
    assert.equal(render({ ...props, source: 'manual', chapter: 'recover' }), '');
  }
});
