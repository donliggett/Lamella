// Entry points: a header button to Lamella home, and a "Lamella view" button on native library pages
// (those Lamella doesn't take over, or reached through "Classic view"). Taking over is done by the host.
import { h, icon } from '../../core/dom.js';
import { routes, nativeTarget } from '../../core/host.js';

export default {
  init(ctx) {
    const libs = new Set(ctx.manifest.libraries.map((l) => l.id));

    ctx.onView((page) => {
      addHeaderButton();
      const t = nativeTarget(location.hash);
      if (t?.kind !== 'library' || !libs.has(t.id)) return;
      if (!page.querySelector(':scope > .lm-entry')) {
        page.append(h('a.lm-entry', { href: routes.lamellaLibrary(t.id) }, icon('mark'), 'Lamella view'));
      }
    });

    function addHeaderButton() {
      if (document.querySelector('.lm-header-btn')) return;
      const slot = ctx.headerSlot();
      if (!slot) return;
      slot.parent.insertBefore(h('a.lm-header-btn', { href: routes.lamellaHome(), title: 'Lamella', 'aria-label': 'Lamella home' }, icon('mark')), slot.before);
    }
  }
};
