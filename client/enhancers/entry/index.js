// Entry points: a header button to Lamella home, and a "Lamella view" button on native library and details pages
// (those Lamella doesn't take over, or reached through "Classic view"). Taking over is done by the host.
import { h, icon } from '../../core/dom.js';
import { routes } from '../../core/host.js';
import { parseNative } from '../../core/jf.js';
import { detailTypes } from '../../core/api.js';

export default {
  init(ctx) {
    const libs = new Set(ctx.manifest.libraries.map((l) => l.id));

    ctx.onView((page) => {
      addHeaderButton();
      const t = parseNative(location.hash);
      if (page.querySelector(':scope > .lm-entry')) return;
      const add = (href) => page.append(h('a.lm-entry', { href }, icon('mark'), 'Lamella view'));
      if (t?.kind === 'library' && libs.has(t.id)) add(routes.lamellaLibrary(t.id));
      if (t?.kind === 'details' && ctx.manifest.takeOver?.details) {
        // Only for kinds Lamella has a details page for.
        ctx.api.get(`Items/${t.id}`, { userId: ctx.api.userId() })
          .then((it) => { if (detailTypes.has(it?.Type) && !page.querySelector(':scope > .lm-entry')) add(routes.lamellaDetails(t.id)); })
          .catch(() => {});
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
