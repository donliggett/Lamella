// Lamella page view: fetches a whole page (layout + data) once and mounts each section's component.
import { api, play, openDetails } from './api.js';
import { h, icon, whenVisible } from './dom.js';
import { imageAtom, imageUrl } from './images.js';
import { routes } from './host.js';
import { posterCard, landscapeCard, specList, metaLine, actions, sectionHeader, detailsHref } from '../molecules/card.js';

/** Helpers every section receives, so custom components need no imports. */
const kit = { h, icon, imageAtom, imageUrl, posterCard, landscapeCard, specList, metaLine, actions, sectionHeader, detailsHref, api, play, openDetails, whenVisible };

export function mountPage(host, route, { registry, manifest, setTitle }) {
  const root = h('div.lm-root.lm-page');
  host.append(root);
  let cleanups = [];
  let disposed = false;
  let current = null;

  render();

  async function render() {
    cleanup();
    root.replaceChildren(h('div.lm-status', null, 'Loading…'));
    let page;
    try {
      page = await api.get('Lamella/Page', { scope: route.scope, ...(route.draft ? { draft: 'true' } : {}) });
    } catch (err) {
      if (disposed) return;
      root.replaceChildren(h('div.lm-status', null, 'This page could not be loaded.'), h('a.lm-btn', { href: '#/home' }, 'Go home'));
      console.warn('[Lamella] page failed', err);
      return;
    }
    if (disposed) return;
    current = page;
    setTitle(page.title);

    const visible = page.sections.filter((s) => !s.hidden);
    const body = h('div.lm-sections');
    root.replaceChildren(topBar(page), body);

    visible.forEach((section, i) => {
      const frame = h('section.lm-section', { class: `lm-section--${section.component}`, dataset: { sectionId: section.id } });
      body.append(frame);
      mountSection(frame, section, i + 1, page);
    });

    if (!visible.length) {
      body.append(h('div.lm-status', null, 'All sections are hidden. Use Arrange to show them again.'));
    }
  }

  async function mountSection(frame, section, index, page) {
    try {
      const mod = await registry.load(section.component);
      if (disposed) return;
      const ctx = { ...kit, section, items: section.items, props: section.props || {}, variant: section.variant, index, page };
      const dispose = mod.default.mount(frame, ctx);
      if (typeof dispose === 'function') cleanups.push(dispose);
    } catch (err) {
      frame.remove(); // fail quietly: a broken component removes its own section
      console.warn(`[Lamella] section ${section.component} failed`, err);
    }
  }

  function topBar(page) {
    const lib = manifest.libraries.find((l) => l.id === page.libraryId);
    const layoutLabel = page.layoutScope.replace(':', '/');
    return h('div.lm-topbar', null,
      h('div.lm-topbar__title', null,
        h('h1', null, page.title),
        h('span.lm-topbar__meta', null, `Layout ${layoutLabel}${route.draft ? ' · draft preview' : ''}`)),
      h('div.lm-topbar__actions', null,
        h('a.lm-link', { href: page.libraryId ? routes.nativeLibrary(page.libraryId, lib?.collectionType || page.collectionType) : routes.nativeHome() }, 'Classic view ↗'),
        h('button.lm-btn', { type: 'button', onclick: arrange }, 'Arrange')));
  }

  async function arrange() {
    if (!current) return;
    const { openArrange } = await import('./arrange.js');
    openArrange(root, current, { onSaved: render });
  }

  function cleanup() {
    for (const fn of cleanups) {
      try { fn(); } catch { /* ignore */ }
    }
    cleanups = [];
  }

  return {
    unmount() {
      disposed = true;
      cleanup();
      root.remove();
      host.classList.remove('lm-host');
    }
  };
}
