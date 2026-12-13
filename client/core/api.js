// Thin wrapper over jellyfin-web's ApiClient: URLs, auth header, JSON.

const client = () => window.ApiClient;

export const api = {
  url(path, params) {
    return client().getUrl(path, params);
  },

  headers(json = false) {
    const h = {
      Accept: 'application/json',
      Authorization: `MediaBrowser Client="Lamella", Token="${client().accessToken()}"`
    };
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

/** Navigate to an item's native details page. */
export function openDetails(id) {
  location.hash = `#/details?id=${encodeURIComponent(id)}&serverId=${encodeURIComponent(api.serverId())}`;
}

/**
 * Start playback in this browser. Jellyfin-web has no public playback API, so ask the server to
 * send a PlayNow command to our own session (the same path remote control uses). Falls back to details.
 */
export async function play(id, { resume = true } = {}) {
  try {
    const sessions = await api.get('Sessions', { deviceId: api.deviceId() });
    const own = Array.isArray(sessions) ? sessions.find((s) => s.SupportsRemoteControl) || sessions[0] : null;
    if (!own) throw new Error('no session');
    await api.post(`Sessions/${own.Id}/Playing`, { playCommand: 'PlayNow', itemIds: id, ...(resume ? {} : { startPositionTicks: 0 }) });
  } catch {
    openDetails(id);
  }
}
