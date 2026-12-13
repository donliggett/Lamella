// Entry points: a header button to Lamella home, a "Lamella view" link on native library pages,
// and — only for library types the admin opted in — opening Lamella pages instead of native ones.
import { h, icon } from '../../core/dom.js';
import { routes } from '../../core/host.js';

export default {
  init(ctx) {
    const libs = new Map(ctx.manifest.libraries.map((l) => [l.id, l]));
    const redirectTypes = new Set(ctx.manifest.libraryLinks || []);

    const showLinks = ctx.manifest.entryPoints !== false;

    ctx.onView((page) => {
      if (showLinks) addHeaderButton();
      const lib = nativeLibrary();
      if (!lib) return;

      if (redirectTypes.has(lib.collectionType) && !lib.classic) {
        location.replace(routes.lamellaLibrary(lib.id));
        return;
      }

      if (showLinks && !page.querySelector(':scope > .lm-entry')) {
        page.append(h('a.lm-entry', { href: routes.lamellaLibrary(lib.id) }, icon('mark'), 'Lamella view'));
      }
    });

    function nativeLibrary() {
      if (ctx.isLamellaRoute()) return null;
      const q = new URLSearchParams(location.hash.split('?')[1] || '');
      const id = (q.get('topParentId') || q.get('parentId') || '').replace(/-/g, '');
      const lib = libs.get(id);
      return lib ? { ...lib, classic: q.get('classic') === '1' } : null;
    }

    function addHeaderButton() {
      if (document.querySelector('.lm-header-btn')) return;
      const slot = ctx.headerSlot();
      if (!slot) return;
      slot.parent.insertBefore(h('a.lm-header-btn', { href: routes.lamellaHome(), title: 'Lamella', 'aria-label': 'Lamella home' }, icon('mark')), slot.before);
    }
  }
};
