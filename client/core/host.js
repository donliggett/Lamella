// Every jellyfin-web dependency lives in this file (spec §9): page events, the fallback page used
// as a mount point, the header, and the ApiClient wait. A jellyfin-web change should be a one-file fix.
import { api } from './api.js';
import { h, icon } from './dom.js';
import { setTreatments } from './images.js';
import { Registry } from './registry.js';

const ROUTE_PREFIX = '#/lamella/';
const viewListeners = new Set();
const state = { manifest: null, registry: null, userId: null, page: null, root: null };

/** Server root URL, derived from the loader's own URL (…/Lamella/c/<version>/). */
export const assetUrl = (path) => new URL(path, state.root).href;

export async function boot(base) {
  state.root = new URL('../../../', base);
  await waitForClient();
  await loadManifest();

  document.addEventListener('viewshow', (e) => onView(e.target), true);
  window.addEventListener('hashchange', () => {
    // Same-page hash changes (e.g. switching library) don't always fire viewshow.
    if (location.hash.startsWith(ROUTE_PREFIX)) onView(currentPage());
  });

  const page = currentPage();
  if (page) onView(page);
}

/** The context handed to universal components. */
function enhancerContext(id) {
  return {
    id,
    manifest: state.manifest,
    settings: state.manifest.enhancers?.[id] ?? {},
    api,
    onView: (fn) => viewListeners.add(fn),
    isLamellaRoute: () => location.hash.startsWith(ROUTE_PREFIX),
    /** Where to put a header button: before the search link (modern layout) or into .headerRight (legacy). */
    headerSlot() {
      const search = document.querySelector('.MuiAppBar-root a[href^="#/search"]');
      if (search) return { parent: search.parentElement, before: search };
      const right = document.querySelector('.skinHeader .headerRight');
      return right ? { parent: right, before: right.firstChild } : null;
    }
  };
}

async function loadManifest() {
  state.userId = api.userId();
  state.manifest = await api.get('Lamella/Manifest');
  state.registry = new Registry(state.manifest.components, assetUrl);
  await loadTheme(state.manifest.theme);

  for (const c of state.manifest.components.filter((x) => x.kind === 'universal')) {
    // 'entry' always loads: it also handles opt-in library links, and checks entryPoints itself.
    const enabled = c.id === 'entry' || c.origin === 'custom' || state.manifest.enhancers?.[c.id] != null;
    if (!enabled) continue;
    state.registry.load(c.id)
      .then((mod) => mod.default?.init?.(enhancerContext(c.id)))
      .catch((err) => console.warn(`[Lamella] enhancer ${c.id} failed`, err));
  }
}

async function loadTheme(theme) {
  document.documentElement.classList.add('lm', `lm-theme-${theme.id}`);
  if (!document.querySelector('link[data-lamella-theme]')) {
    document.head.append(h('link', { rel: 'stylesheet', href: assetUrl(theme.baseUrl + 'theme.css'), 'data-lamella-theme': theme.id }));
  }
  try {
    const def = await fetch(assetUrl(theme.baseUrl + 'theme.json')).then((r) => (r.ok ? r.json() : null));
    setTreatments(def?.treatments);
  } catch {
    setTreatments({});
  }
}

function onView(page) {
  if (!page) return;
  if (api.userId() !== state.userId) {
    // Signed in as someone else: reload so settings/components match the new user.
    location.reload();
    return;
  }

  if (location.hash.startsWith(ROUTE_PREFIX) && page.id === 'fallbackPage') {
    mountLamella(page);
  } else if (state.mounting && state.mounting.host !== page) {
    state.page?.unmount?.();
    state.page = null;
    state.mounting = null;
  }

  for (const fn of viewListeners) {
    try { fn(page); } catch (err) { console.warn('[Lamella] view listener failed', err); }
  }
}

async function mountLamella(pageEl) {
  const route = parseRoute(location.hash);
  // viewshow and hashchange can both fire for one navigation: mount once per host + route.
  if (state.mounting && state.mounting.host === pageEl && state.mounting.key === route.key) return;
  state.mounting = { host: pageEl, key: route.key };
  state.page?.unmount?.();
  state.page = null;

  pageEl.classList.add('lm-host');
  const { mountPage } = await import('./page.js');
  if (state.mounting?.key !== route.key || state.mounting?.host !== pageEl) return; // superseded meanwhile
  state.page = mountPage(pageEl, route, {
    registry: state.registry,
    manifest: state.manifest,
    setTitle
  });
  state.page.host = pageEl;
  state.page.key = route.key;
}

function parseRoute(hash) {
  const [path, query = ''] = hash.slice(ROUTE_PREFIX.length).split('?');
  const params = new URLSearchParams(query);
  const draft = params.get('draft') === '1';
  if (path === 'library' && params.get('id')) {
    const id = params.get('id').replace(/-/g, '');
    return { scope: `lib:${id}`, libraryId: id, draft, key: `lib:${id}:${draft}` };
  }
  return { scope: 'home', draft, key: `home:${draft}` };
}

function setTitle(title) {
  try { window.LibraryMenu?.setTitle?.(title); } catch { /* header API is optional */ }
  document.title = title;
}

function currentPage() {
  return document.querySelector('.mainAnimatedPage:not(.hide)') || document.querySelector('.page:not(.hide)');
}

function waitForClient() {
  return new Promise((resolve) => {
    const ready = () => window.ApiClient && window.ApiClient.accessToken?.() && window.ApiClient.getCurrentUserId?.();
    if (ready()) return resolve();
    const timer = setInterval(() => {
      if (ready()) {
        clearInterval(timer);
        resolve();
      }
    }, 300);
  });
}

/** Route helpers shared with enhancers and the entry component. */
export const routes = {
  lamellaLibrary: (id) => `${ROUTE_PREFIX}library?id=${id}`,
  lamellaHome: () => `${ROUTE_PREFIX}home`,
  nativeLibrary(id, collectionType) {
    const page = { movies: 'movies', tvshows: 'tv', music: 'music', homevideos: 'homevideos', books: 'list', boxsets: 'list', playlists: 'list' }[collectionType] || 'list';
    return page === 'list'
      ? `#/list?parentId=${id}&classic=1`
      : `#/${page}?topParentId=${id}&collectionType=${collectionType}&classic=1`;
  },
  icon
};
