// Lamella page view: fetches a whole page (layout + data) once and mounts each section's component.
// Home and library pages get a title bar; details pages (item:<id>) get a slim bar over their hero.
import { api, play, openDetails, setFavorite, setPlayed, nativeDetailsHref, getOnce } from './api.js';
import { player } from './player.js';
import { h, icon, whenVisible } from './dom.js';
import { imageAtom, imageUrl } from './images.js';
import { routes } from './host.js';
import { posterCard, landscapeCard, specList, metaLine, actions, sectionHeader, detailsHref } from '../molecules/card.js';

const TYPE_NAMES = {
  movies: 'Movies', tvshows: 'TV shows', music: 'Music', musicvideos: 'Music videos', books: 'Books',
  homevideos: 'Home videos', boxsets: 'Collections', playlists: 'Playlists', mixed: 'Mixed'
};

/** Helpers every section receives, so custom components need no imports. */
const kit = {
  h, icon, imageAtom, imageUrl, posterCard, landscapeCard, specList, metaLine, actions, sectionHeader,
  detailsHref, nativeDetailsHref, api, getOnce, play, openDetails, setFavorite, setPlayed, whenVisible, routes, player
};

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
      // Items without a Lamella details page (people, albums, …) open natively.
      if (route.itemId && /→ 404/.test(String(err))) {
        location.replace(routes.nativeDetails(route.itemId));
        return;
      }
      root.replaceChildren(h('div.lm-status', null, 'This page could not be loaded.'), h('a.lm-btn', { href: routes.nativeHome() }, 'Go home'));
      console.warn('[Lamella] page failed', err);
      return;
    }
    if (disposed) return;
    current = page;
    setTitle(page.title);

    const visible = page.sections.filter((s) => !s.hidden);
    const body = h('div.lm-sections');
    root.classList.toggle('lm-page--item', !!page.item);
    if (page.item) root.dataset.kind = page.item.kind;
    root.replaceChildren(page.item ? itemBar(page) : topBar(page), body);

    // Sections talk through the page root: e.g. a genre wall filters the browse section.
    const bus = {
      emit: (name, detail) => root.dispatchEvent(new CustomEvent(`lm:${name}`, { detail })),
      on: (name, fn) => {
        const handler = (e) => fn(e.detail);
        root.addEventListener(`lm:${name}`, handler);
        cleanups.push(() => root.removeEventListener(`lm:${name}`, handler));
      },
      has: (component) => visible.some((s) => s.component === component)
    };

    visible.forEach((section, i) => {
      const frame = h('section.lm-section', { class: `lm-section--${section.component}`, dataset: { sectionId: section.id } });
      body.append(frame);
      mountSection(frame, section, i + 1, page, bus);
    });

    if (!visible.length) {
      body.append(h('div.lm-status', null, 'All sections are hidden. Use Arrange to show them again.'));
    }
  }

  async function mountSection(frame, section, index, page, bus) {
    try {
      const mod = await registry.load(section.component);
      if (disposed) return;
      const ctx = {
        ...kit, section, items: section.items, props: section.props || {}, variant: section.variant,
        index, page, item: page.item || null, route, bus, refresh: render
      };
      const dispose = mod.default.mount(frame, ctx);
      if (typeof dispose === 'function') cleanups.push(dispose);
    } catch (err) {
      frame.remove(); // fail quietly: a broken component removes its own section
      console.warn(`[Lamella] section ${section.component} failed`, err);
    }
  }

  function topBar(page) {
    const lib = manifest.libraries.find((l) => l.id === page.libraryId);
    // Which layout this page uses — for admins, who edit layouts.
    const meta = manifest.isAdmin
      ? h('span.lm-topbar__meta', null, `Layout: ${layoutName(page.layoutScope)}${route.draft ? ' · draft preview' : ''}`)
      : null;
    return h('div.lm-topbar', null,
      h('div.lm-topbar__title', null,
        h('h1', null, page.title),
        meta),
      h('div.lm-topbar__actions', null,
        h('a.lm-link', { href: page.libraryId ? routes.nativeLibrary(page.libraryId, lib?.collectionType || page.collectionType) : routes.nativeHome() }, 'Classic view'),
        h('button.lm-btn', { type: 'button', onclick: arrange }, 'Arrange')));
  }

  /** Readable name for a layout scope: lib:<id>, type:<collectionType>, home or default:<key>. */
  function layoutName(scope) {
    const [kind, key] = scope.split(':');
    if (kind === 'lib') return 'this library';
    if (kind === 'type') return TYPE_NAMES[key] || key;
    if (kind === 'home') return 'Home';
    return 'default';
  }

  function itemBar(page) {
    const it = page.item;
    const up = it.seriesId && it.kind !== 'series'
      ? h('a.lm-link', { href: detailsHref(it.seriesId, 'Series') }, `← ${it.seriesName || 'Series'}`)
      : h('a.lm-link', { href: '#', onclick: (e) => { e.preventDefault(); history.back(); } }, '← Back');
    return h('div.lm-itembar', null, up, h('span.lm-spacer'),
      route.draft ? h('span.lm-topbar__meta', null, 'Draft preview') : null,
      h('a.lm-link', { href: routes.nativeDetails(it.card.id) }, 'Classic view'),
      h('button.lm-btn.lm-btn--quiet', { type: 'button', onclick: arrange }, 'Arrange'));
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
