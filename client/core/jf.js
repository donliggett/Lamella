// jellyfin-web hooks. Every dependency on jellyfin-web's DOM, routes, events and globals lives in this
// file (docs/ARCHITECTURE.md §3), so a jellyfin-web change is a one-file fix. ApiClient's methods are
// called only from core/api.js, which gets the client from here.

/** jellyfin-web's API client. */
export const apiClient = () => window.ApiClient;

/** Resolves once jellyfin-web has a signed-in user. */
export function whenSignedIn() {
  return new Promise((resolve) => {
    const ready = () => {
      const c = apiClient();
      return c && c.accessToken?.() && c.getCurrentUserId?.();
    };
    if (ready()) return resolve();
    const timer = setInterval(() => {
      if (ready()) {
        clearInterval(timer);
        resolve();
      }
    }, 300);
  });
}

// ---- pages and chrome -------------------------------------------------------------------------

/**
 * Rules for jellyfin-web's own elements, switched by Lamella's classes on <html>:
 * lm-gate hides the native home or details page while it is redirected (no flash);
 * lm-player-on hides the now-playing bar while Lamella's music player shows.
 */
export const CHROME_CSS = [
  'html.lm-gate #indexPage,html.lm-gate #itemDetailPage{visibility:hidden!important}',
  'html.lm-player-on .nowPlayingBar{display:none!important}',
  'html.lm-player-on .mainAnimatedPages{padding-bottom:72px}'
].join('\n');

/** Calls fn(pageElement) every time jellyfin-web shows a page. */
export function onViewShow(fn) {
  document.addEventListener('viewshow', (e) => fn(e.target), true);
}

/** The page jellyfin-web is showing now. */
export function currentPage() {
  return document.querySelector('.mainAnimatedPage:not(.hide)') || document.querySelector('.page:not(.hide)');
}

/** jellyfin-web's fallback page: where Lamella routes mount. */
export const isFallbackPage = (page) => page?.id === 'fallbackPage';

/** Where to put a header button: before the search link (modern layout) or into .headerRight (legacy). */
export function headerSlot() {
  const search = document.querySelector('.MuiAppBar-root a[href^="#/search"]');
  if (search) return { parent: search.parentElement, before: search };
  const right = document.querySelector('.skinHeader .headerRight');
  return right ? { parent: right, before: right.firstChild } : null;
}

/** Sets the title in jellyfin-web's header. */
export function setHeaderTitle(title) {
  try { window.LibraryMenu?.setTitle?.(title); } catch { /* header API is optional */ }
}

// ---- cards and media --------------------------------------------------------------------------

/** Native cards. Lamella's own cards carry the same data-id / data-type. */
export const NATIVE_CARD = '.card[data-id]';

/** Where a native card's image sits (badges attach there). */
export const NATIVE_CARD_MEDIA = '.cardImageContainer, .cardScalable';

/** jellyfin-web's video element. */
export const isVideoPlayer = (el) => el instanceof HTMLVideoElement && el.classList.contains('htmlvideoplayer');

/** jellyfin-web's audio element. */
export const isAudioPlayer = (el) => el instanceof HTMLAudioElement && el.classList.contains('mediaPlayerAudio');

// ---- routes -----------------------------------------------------------------------------------

/** Parses a jellyfin-web hash into a native page Lamella may take over, or null. */
export function parseNative(hash) {
  const [rawPath, query = ''] = (hash || '').replace(/^#\/?/, '').split('?');
  const path = rawPath.replace(/\/$/, '');
  const q = new URLSearchParams(query);
  const classic = q.get('classic') === '1';

  if (path === 'details' && q.get('id')) {
    return { kind: 'details', id: q.get('id').replace(/-/g, ''), classic };
  }

  if (path === 'home' || path === '') {
    const tab = q.get('tab');
    return tab && tab !== '0' ? null : { kind: 'home', classic };
  }

  // Library landing pages only. Filtered lists (genre, studio, …) also carry parentId and must stay native.
  const landing = { movies: 1, tv: 1, music: 1, homevideos: 1 };
  if (landing[path] && q.get('topParentId')) {
    return { kind: 'library', id: q.get('topParentId').replace(/-/g, ''), classic };
  }
  const listKeys = new Set(['parentId', 'serverId', 'collectionType', 'classic']);
  if (path === 'list' && q.get('parentId') && [...q.keys()].every((k) => listKeys.has(k))) {
    return { kind: 'library', id: q.get('parentId').replace(/-/g, ''), classic };
  }
  return null;
}

const serverId = () => encodeURIComponent(apiClient().serverId());

/** Links to native pages. classic=1 keeps Lamella from taking them over. */
export const native = {
  home: () => '#/home?classic=1',
  details: (id) => `#/details?id=${encodeURIComponent(id)}&serverId=${serverId()}&classic=1`,
  library(id, collectionType) {
    const page = { movies: 'movies', tvshows: 'tv', music: 'music', homevideos: 'homevideos' }[collectionType] || 'list';
    return page === 'list'
      ? `#/list?parentId=${id}&classic=1`
      : `#/${page}?topParentId=${id}&collectionType=${collectionType}&classic=1`;
  },
  /** A genre's native list, optionally within one library. Never taken over. */
  genre: (genreId, parentId) => `#/list?genreId=${genreId}${parentId ? `&parentId=${parentId}` : ''}&serverId=${serverId()}`
};
