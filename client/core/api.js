// Thin wrapper over jellyfin-web's ApiClient: URLs, auth header, JSON. The only module that calls ApiClient.
import { apiClient as client, native } from './jf.js';

export const api = {
  url(path, params) {
    return client().getUrl(path, params);
  },

  headers(json = false) {
    // Same identity as jellyfin-web, so the server sees one session per browser, not a second "Lamella" one.
    const c = client();
    const id = [
      `Client="${c.appName?.() || 'Jellyfin Web'}"`,
      `Device="${c.deviceName?.() || 'Browser'}"`,
      `DeviceId="${c.deviceId?.() || ''}"`,
      `Version="${c.appVersion?.() || ''}"`,
      `Token="${c.accessToken()}"`
    ].join(', ');
    const h = { Accept: 'application/json', Authorization: `MediaBrowser ${id}` };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  },

  async request(method, path, params, body) {
    const res = await fetch(api.url(path, params), {
      method,
      headers: api.headers(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
    if (res.status === 204) return null;
    const type = res.headers.get('content-type') || '';
    return type.includes('json') ? res.json() : res.text();
  },

  get: (path, params) => api.request('GET', path, params),
  put: (path, params, body) => api.request('PUT', path, params, body),
  del: (path, params) => api.request('DELETE', path, params),
  post: (path, params, body) => api.request('POST', path, params, body),

  userId: () => client().getCurrentUserId(),
  token: () => client().accessToken(),
  appName: () => client().appName?.(),
  serverId: () => client().serverId(),
  deviceId: () => client().deviceId()
};

/** Short-lived GET de-duplication: concurrent callers share one request. */
const inflight = new Map();
export function getOnce(path, params) {
  const key = path + '?' + new URLSearchParams(params || {}).toString();
  if (!inflight.has(key)) {
    const p = api.get(path, params).finally(() => setTimeout(() => inflight.delete(key), 1000));
    inflight.set(key, p);
  }
  return inflight.get(key);
}

/** Settings the host fills in from the manifest. */
export const flags = { details: false };

/** Item types that have a Lamella details page. */
export const detailTypes = new Set(['Movie', 'Series', 'Season', 'Episode', 'BoxSet', 'Video']);

/** Details link: Lamella's page when it takes over details, else the native one. */
export function detailsHref(id, type) {
  if (flags.details && (!type || detailTypes.has(type))) return `#/lamella/details?id=${encodeURIComponent(id)}`;
  return nativeDetailsHref(id);
}

/** The native details page (never taken over). */
export const nativeDetailsHref = native.details;

/** Navigate to an item's details page. */
export function openDetails(id, type) {
  location.hash = detailsHref(id, type);
}

/** Favorite / played toggles (Jellyfin's own endpoints). */
export const setFavorite = (id, on) => (on ? api.post : api.del)(`UserFavoriteItems/${id}`, { userId: api.userId() });
export const setPlayed = (id, on) => (on ? api.post : api.del)(`UserPlayedItems/${id}`, { userId: api.userId() });

/**
 * Start playback in this browser. Jellyfin-web has no public playback API, so ask the server to
 * send a PlayNow command to our own session (the same path remote control uses). Falls back to details.
 */
export async function play(id, { resume = true } = {}) {
  try {
    const sessions = await api.get('Sessions', { deviceId: api.deviceId() });
    const own = Array.isArray(sessions) ? sessions.find((s) => s.SupportsRemoteControl) || sessions[0] : null;
    if (!own) throw new Error('no session');
    let ticks = 0;
    if (resume) {
      const item = await api.get(`Items/${id}`, { userId: api.userId() }).catch(() => null);
      ticks = item?.UserData?.PlaybackPositionTicks || 0;
    }
    await api.post(`Sessions/${own.Id}/Playing`, { playCommand: 'PlayNow', itemIds: id, startPositionTicks: ticks });
  } catch {
    openDetails(id);
  }
}
