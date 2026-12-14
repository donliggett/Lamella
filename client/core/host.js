// Lamella's host: boot, take-over, page mounting and enhancer loading. jellyfin-web's hooks it uses
// (page events, the fallback page, the header, routes) come from core/jf.js.
import { api, flags } from './api.js';
import { whenSignedIn, onViewShow, currentPage, isFallbackPage, headerSlot, setHeaderTitle, parseNative, native } from './jf.js';
import { player } from './player.js';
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
  await whenSignedIn();
  await loadManifest();

  onViewShow(onView);
  window.addEventListener('hashchange', () => {
    if (takeOver()) return;
    // Same-page hash changes (e.g. switching library) don't always fire viewshow.
    if (location.hash.startsWith(ROUTE_PREFIX)) onView(currentPage());
  });

  if (takeOver()) return;
  ungate();
  const page = currentPage();
  if (page) onView(page);
}

// ---- take-over: when enabled, native Home and library pages open their Lamella layout -------

/** Redirects to the Lamella layout if this route is taken over. Returns true when it redirected. */
function takeOver(fromView = false) {
  const rules = state.manifest?.takeOver;
  const t = rules ? parseNative(location.hash) : null;
  if (!t || t.classic) return false;

  if (t.kind === 'details' && rules.details) {
    // jellyfin-web may still be routing to its own details page; a URL replaced mid-route gets
    // covered by that page when it arrives. So hide it, and redirect once it has shown
    // (its viewshow), with a timeout in case it never does.
    const hash = location.hash;
    const go = () => { if (location.hash === hash) location.replace(routes.lamellaDetails(t.id)); };
    document.documentElement.classList.add('lm-gate');
    if (fromView) setTimeout(go, 0);
    else setTimeout(go, 1500);
    return true;
  }
  if (t.kind === 'home' && rules.home) {
    location.replace(routes.lamellaHome());
    return true;
  }
  if (t.kind === 'library' && rules.libraries) {
    const lib = state.manifest.libraries.find((l) => l.id === t.id);
    if (lib && !(rules.classicTypes || []).includes(lib.collectionType)) {
      location.replace(routes.lamellaLibrary(lib.id));
      return true;
    }
  }
  return false;
}

function ungate() {
  document.documentElement.classList.remove('lm-gate');
}

/** The context handed to universal components. */
function enhancerContext(id) {
  return {
    id,
    manifest: state.manifest,
    settings: state.manifest.enhancers?.[id] ?? {},
    api,
    player,
    onView: (fn) => viewListeners.add(fn),
    isLamellaRoute: () => location.hash.startsWith(ROUTE_PREFIX),
    headerSlot
  };
}

async function loadManifest() {
  state.userId = api.userId();
  state.manifest = await api.get('Lamella/Manifest');
  // Public surface for other scripts: the player API (see docs/COMPONENTS.md).
  window.Lamella = Object.freeze({ version: state.manifest.version, player });
  flags.details = state.manifest.takeOver?.details === true;
  try {
    localStorage.setItem('lamella.takeOverHome', state.manifest.takeOver?.home ? '1' : '0');
  } catch { /* storage may be unavailable */ }
  state.registry = new Registry(state.manifest.components, assetUrl);
  await loadTheme(state.manifest.theme, state.manifest.version);

  for (const c of state.manifest.components.filter((x) => x.kind === 'universal')) {
    // 'entry' (header button, "Lamella view") follows the entryPoints setting.
    const enabled = c.id === 'entry' ? state.manifest.entryPoints !== false : c.origin === 'custom' || state.manifest.enhancers?.[c.id] != null;
    if (!enabled) continue;
    state.registry.load(c.id)
      .then((mod) => mod.default?.init?.(enhancerContext(c.id)))
      .catch((err) => console.warn(`[Lamella] enhancer ${c.id} failed`, err));
  }
}

async function loadTheme(theme, version) {
  document.documentElement.classList.add('lm', `lm-theme-${theme.id}`);
  if (!document.querySelector('link[data-lamella-theme]')) {
    // Structure first (core/base.css), then the theme's tokens and overrides (built-in or custom folder).
    const base = `Lamella/c/${version}/core/base.css`;
    document.head.append(
      h('link', { rel: 'stylesheet', href: assetUrl(base), 'data-lamella-base': '' }),
      h('link', { rel: 'stylesheet', href: assetUrl(theme.baseUrl + 'theme.css'), 'data-lamella-theme': theme.id }));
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
  if (takeOver(true)) return;
  // A native page arriving late under a Lamella URL (after a redirect): wait for the fallback page.
  if (location.hash.startsWith(ROUTE_PREFIX) && !isFallbackPage(page)) return;
  ungate();

  if (location.hash.startsWith(ROUTE_PREFIX) && isFallbackPage(page)) {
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
  if (path === 'details' && params.get('id')) {
    const id = params.get('id').replace(/-/g, '');
    return { scope: `item:${id}`, itemId: id, draft, key: `item:${id}:${draft}` };
  }
  if (path === 'library' && params.get('id')) {
    const id = params.get('id').replace(/-/g, '');
    const filter = {};
    for (const k of ['genre', 'studio', 'decade']) if (params.get(k)) filter[k] = params.get(k);
    return { scope: `lib:${id}`, libraryId: id, draft, filter, key: `lib:${id}:${draft}:${params.toString()}` };
  }
  return { scope: 'home', draft, key: `home:${draft}` };
}

function setTitle(title) {
  setHeaderTitle(title);
  document.title = title;
}

/** Route helpers shared with enhancers and the entry component. */
export const routes = {
  lamellaLibrary: (id) => `${ROUTE_PREFIX}library?id=${id}`,
  lamellaHome: () => `${ROUTE_PREFIX}home`,
  lamellaDetails: (id) => `${ROUTE_PREFIX}details?id=${id}`,
  nativeDetails: native.details,
  nativeHome: native.home,
  nativeLibrary: native.library,
  nativeGenre: native.genre,
  icon
};
