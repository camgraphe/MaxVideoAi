import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildGalleryFixture } from './helpers/gallery-rail-fixture';

for (const feedType of ['image', 'video'] as const) {
  for (const count of [1, 2]) {
    test(`${feedType} background refresh keeps ${count} mobile cards stable without adding pagination placeholders`, async () => {
      const script = await buildGalleryFixture({ feedType, variant: 'mobile', count });
      const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost', runScripts: 'outside-only' });
      const win = dom.window as unknown as Window & {
        IS_REACT_ACT_ENVIRONMENT: boolean;
        galleryFixture: {
          act: (fn: () => void) => void;
          render: () => void;
          revalidate: (value: boolean) => void;
          loadNextPage: () => void;
          unmount: () => void;
        };
      };
      win.IS_REACT_ACT_ENVIRONMENT = true;
      dom.window.HTMLMediaElement.prototype.pause = () => {};
      dom.window.eval(script);
      const fixture = win.galleryFixture;
      const cards = () => [...dom.window.document.querySelectorAll('figure[aria-label="Preview"]')];
      const placeholders = () => dom.window.document.querySelectorAll('.skeleton').length;
      try {
        fixture.act(fixture.render);
        const originalCards = cards();
        assert.equal(originalCards.length, count);
        assert.equal(placeholders(), 0);
        for (let refresh = 0; refresh < 3; refresh += 1) {
          fixture.act(() => fixture.revalidate(true));
          assert.equal(placeholders(), 0, 'refreshing the current page must not add cards and change the mobile rail height');
          assert.deepEqual(cards(), originalCards);
          fixture.act(() => fixture.revalidate(false));
          assert.equal(placeholders(), 0);
          assert.deepEqual(cards(), originalCards);
        }
        fixture.act(fixture.loadNextPage);
        assert.equal(placeholders(), 2, 'requesting an additional page still shows its loading placeholders');
        assert.deepEqual(cards(), originalCards);
        fixture.act(() => fixture.revalidate(false));
        assert.equal(placeholders(), 0, 'a failed or stopped page request must clear its loading state');
      } finally {
        fixture.act(fixture.unmount);
        dom.window.close();
      }
    });
  }
}
