import assert from 'node:assert/strict';
import test from 'node:test';
import { bundleClientFlow, createClientFlowDom } from './helpers/client-flow-dom';

test('Studio films take turns even while both sections remain in view', async () => {
  const source = await bundleClientFlow(`
    import { flushSync } from 'react-dom';
    import { createRoot } from 'react-dom/client';
    import { StudioFilmGroup } from './app/(localized)/[locale]/(marketing)/studio/_components/StudioShowcase.client';
    const root = createRoot(document.querySelector('#root'));
    flushSync(() => root.render(<>
      <video id="outside"/>
      <StudioFilmGroup>
        <section><video id="preview" muted data-studio-preview=""/></section>
        <section><video id="comparison"/></section>
        <section><dialog open><video id="song"/></dialog></section>
      </StudioFilmGroup>
    </>));
  `, {});
  const dom = createClientFlowDom('/studio');
  const w = dom.window;
  try {
    w.eval(source);
    const playing = new Set<string>();
    for (const video of w.document.querySelectorAll('video')) {
      Object.defineProperty(video, 'paused', {get: () => !playing.has(video.id)});
      video.pause = () => { playing.delete(video.id); };
    }
    function play(id: string) {
      playing.add(id);
      w.document.getElementById(id)!.dispatchEvent(new w.Event('play', {bubbles: false}));
    }
    play('outside');
    play('preview');
    play('comparison');
    assert.deepEqual([...playing], ['outside', 'comparison']);
    play('song');
    assert.deepEqual([...playing], ['outside', 'song']);
    play('preview');
    assert.deepEqual([...playing], ['outside', 'song']);
    play('comparison');
    assert.deepEqual([...playing], ['outside', 'comparison']);
  } finally {
    w.close();
  }
});
