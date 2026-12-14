// Lamella player API: one small contract over Jellyfin's own player.
//
// jellyfin-web has no public player API, so:
//   - commands go to this browser's own session through the server (the remote-control path);
//   - what's playing, the queue and the modes come from that session's state on the server;
//   - position and paused come straight from jellyfin-web's audio element, which is exact.
// Nothing in jellyfin-web is patched. Sections get this as ctx.player; other scripts as window.Lamella.player.
import { api } from './api.js';

const TICKS = 10000; // per millisecond
const listeners = new Set();
const meta = new Map(); // item id → compact track info, so the queue can show titles

const state = {
  active: false, // music is loaded in this browser
  item: null, // current track (compact)
  queue: [], // track ids in play order
  index: -1,
  positionMs: 0,
  durationMs: 0,
  paused: true,
  volume: 100,
  muted: false,
  repeat: 'RepeatNone', // RepeatNone | RepeatAll | RepeatOne
  shuffle: false,
  favorite: false,
  sleep: null // { mode: 'time', until } | { mode: 'track' }
};

let sessionId = null;
let audio = null; // jellyfin-web's audio element (audio.mediaPlayerAudio)
let offsetMs = 0; // where the current stream starts (transcoded streams restart at the seek point)

// A change you make shows at once and is held until the server reports the same value (or a few seconds
// pass): the server's view of this browser lags behind, and would otherwise snap controls back.
const holds = new Map(); // field → { value, until }
function hold(field, value, ms = 6000) {
  holds.set(field, { value, until: Date.now() + ms });
  state[field] = value;
  emit();
}
function fromServer(field, value) {
  const h = holds.get(field);
  if (h) {
    if (Date.now() < h.until && value !== h.value) return; // still waiting for the server to catch up
    holds.delete(field);
  }
  state[field] = value;
}
let seekUntil = 0; // after a seek, ignore element times far from the target until it lands
let seekTarget = 0;
let pollTimer = null;
let sleepTimer = null;
let refreshing = null;
let started = false;

// Jellyfin's player only reports its queue to the server when a track starts (and not for the first track
// of a new queue). So Lamella keeps what it knows itself: the list it started, plus play-next/add-to-queue
// changes since the last report. The server's snapshot takes over whenever it arrives.
let known = []; // track ids of the queue Lamella started
let serverQueue = []; // last queue the server reported
let pending = []; // { at: index | null (end), ids } since that report
let lastReported = ''; // the server's latest queue report, as sent
let staleReport = null; // the report that was current when Lamella started a new queue (old queue)

// ---- the contract ------------------------------------------------------------------------

export const player = {
  /** Current state (read-only snapshot). */
  get state() { return { ...state, queue: [...state.queue] }; },

  /** Subscribe to changes; returns an unsubscribe function. */
  on(fn) {
    start();
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /** Track info for an id from the queue (null until loaded). */
  track: (id) => meta.get(id) || null,

  /** Play items now (tracks, albums, artists, playlists, genres). Containers are expanded to their tracks. */
  async play(ids, { startIndex = 0, shuffle = false } = {}) {
    let tracks = await expand(ids);
    if (shuffle) tracks = shuffled(tracks);
    return startQueue(tracks, startIndex);
  },
  /** Instant mix from a track, album, artist, playlist or genre. */
  async mix(id) {
    const res = await api.get(`Items/${id}/InstantMix`, { userId: api.userId(), limit: '100' });
    return startQueue((res?.Items || []).map((i) => clean(i.Id)), 0);
  },
  async playNext(ids) {
    const tracks = await expand(ids);
    if (!state.active) return startQueue(tracks, 0);
    pending.push({ at: state.index + 1, ids: tracks });
    await playCommand('PlayNext', tracks);
    rebuildQueue();
  },
  async addToQueue(ids) {
    const tracks = await expand(ids);
    if (!state.active) return startQueue(tracks, 0);
    pending.push({ at: null, ids: tracks });
    await playCommand('PlayLast', tracks);
    rebuildQueue();
  },

  toggle() {
    hold('paused', !state.paused, 3000);
    return playstate('PlayPause');
  },
  pause() {
    hold('paused', true, 3000);
    return playstate('Pause');
  },
  resume() {
    hold('paused', false, 3000);
    return playstate('Unpause');
  },
  next: () => playstate('NextTrack'),
  previous: () => playstate('PreviousTrack'),
  stop: () => playstate('Stop'),
  seek(ms) {
    const target = Math.max(0, Math.min(ms, state.durationMs || ms));
    seekTarget = target;
    seekUntil = Date.now() + 3000;
    state.positionMs = target;
    emit('time');
    return playstate('Seek', { seekPositionTicks: String(Math.round(target * TICKS)) });
  },

  /** Jump to a queue position by replaying the queue from there. */
  jump: (index) => state.queue[index] && startQueue(state.queue, index),

  setVolume(v) {
    const vol = Math.round(Math.min(100, Math.max(0, v)));
    hold('volume', vol);
    return command('SetVolume', { Volume: String(vol) });
  },
  toggleMute() {
    hold('muted', !state.muted);
    return command('ToggleMute');
  },
  setRepeat(mode) {
    hold('repeat', mode);
    return command('SetRepeatMode', { RepeatMode: mode });
  },
  setShuffle(on) {
    hold('shuffle', !!on);
    return command('SetShuffleQueue', { ShuffleMode: on ? 'Shuffle' : 'Sorted' });
  },

  async setFavorite(on) {
    if (!state.item) return;
    state.favorite = on;
    emit();
    try {
      await (on ? api.post : api.del)(`UserFavoriteItems/${state.item.id}`, { userId: api.userId() });
    } catch {
      state.favorite = !on;
      emit();
    }
  },

  /** Sleep timer: minutes, 'track' (end of this track) or null (off). */
  sleep(value) {
    clearTimeout(sleepTimer);
    if (value === 'track') state.sleep = { mode: 'track' };
    else if (value > 0) {
      state.sleep = { mode: 'time', until: Date.now() + value * 60000 };
      sleepTimer = setTimeout(() => { state.sleep = null; player.pause(); emit(); }, value * 60000);
    } else state.sleep = null;
    emit();
  },

  /** Lyrics for the current track: { synced: bool, lines: [{ ms, text }] } or null. */
  async lyrics(id = state.item?.id) {
    if (!id) return null;
    try {
      const res = await api.get(`Audio/${id}/Lyrics`);
      const lines = (res?.Lyrics || []).map((l) => ({ ms: l.Start != null ? l.Start / TICKS : null, text: l.Text || '' }));
      if (!lines.length) return null;
      return { synced: lines.every((l) => l.ms != null), lines };
    } catch {
      return null;
    }
  }
};

// ---- commands ----------------------------------------------------------------------------

/** This browser's jellyfin-web session (the one that plays and accepts remote commands). */
function pickSession(sessions) {
  if (!Array.isArray(sessions)) return null;
  const app = window.ApiClient?.appName?.();
  return sessions.find((s) => s.SupportsRemoteControl && (!app || s.Client === app))
    || sessions.find((s) => s.SupportsRemoteControl)
    || null;
}

async function session() {
  if (sessionId) return sessionId;
  sessionId = pickSession(await api.get('Sessions', { deviceId: api.deviceId() }))?.Id || null;
  return sessionId;
}

async function send(path, params, body) {
  const id = await session();
  if (!id) throw new Error('no session');
  try {
    await api.post(path.replace('{session}', id), params, body);
  } catch (err) {
    sessionId = null; // sessions change after a sign-in or reconnect; retry once
    const again = await session();
    if (!again) throw err;
    await api.post(path.replace('{session}', again), params, body);
  }
  soon();
}

const clean = (id) => String(id).replace(/-/g, '');

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function startQueue(tracks, startIndex) {
  if (!tracks.length) return;
  known = tracks.slice(0, 300);
  pending = [];
  serverQueue = [];
  staleReport = lastReported; // the server keeps reporting the old queue until the next track starts
  await playCommand('PlayNow', known, Math.min(startIndex, known.length - 1));
  rebuildQueue();
}

/** Turns albums, artists, playlists and genres into their tracks, in listening order. */
async function expand(ids) {
  const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(clean);
  const out = [];
  for (const id of list) {
    let item;
    try { item = await api.get(`Items/${id}`, { userId: api.userId() }); } catch { continue; }
    const type = item?.Type;
    let res = null;
    const order = { sortBy: 'Album,ParentIndexNumber,IndexNumber,SortName', recursive: 'true', includeItemTypes: 'Audio', userId: api.userId(), limit: '300' };
    if (type === 'Audio') { out.push(id); continue; }
    if (type === 'MusicAlbum') res = await api.get('Items', { ...order, parentId: id, sortBy: 'ParentIndexNumber,IndexNumber,SortName' });
    else if (type === 'MusicArtist') res = await api.get('Items', { ...order, artistIds: id });
    else if (type === 'MusicGenre') res = await api.get('Items', { ...order, genreIds: id });
    else if (type === 'Playlist') res = await api.get(`Playlists/${id}/Items`, { userId: api.userId(), limit: '300' });
    else res = await api.get('Items', { ...order, parentId: id });
    for (const t of res?.Items || []) if (t.Type === 'Audio' || t.MediaType === 'Audio') out.push(clean(t.Id));
  }
  return out;
}

/** The queue as best known: the server's last report (or Lamella's own list), plus changes since. */
function rebuildQueue() {
  const current = state.item?.id;
  let base = serverQueue.length && serverQueue.includes(current) ? serverQueue : known.includes(current) ? known : current ? [current] : [];
  base = [...base];
  for (const p of pending) {
    if (p.at == null) base.push(...p.ids);
    else base.splice(Math.min(base.length, Math.max(0, base.indexOf(current) + 1 + countBefore(p))), 0, ...p.ids);
  }
  state.queue = base;
  state.index = base.indexOf(current);
  loadMeta(state.queue);
  emit('queue');
}

// Play-next items stack in order: each later one goes after the earlier ones.
function countBefore(p) {
  let n = 0;
  for (const q of pending) { if (q === p) break; if (q.at != null) n += q.ids.length; }
  return n;
}

const playCommand = (cmd, ids, startIndex) => {
  const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (!list.length) return Promise.resolve();
  return send('Sessions/{session}/Playing', { playCommand: cmd, itemIds: list.join(','), ...(startIndex != null ? { startIndex: String(startIndex) } : {}) });
};
const playstate = (cmd, params) => send(`Sessions/{session}/Playing/${cmd}`, params);
const command = (name, args) => send('Sessions/{session}/Command', null, { Name: name, Arguments: args || {} });

// ---- state -------------------------------------------------------------------------------

function start() {
  if (started) return;
  started = true;
  // Media events don't bubble, but they reach a capturing listener on the document.
  for (const type of ['play', 'pause', 'playing', 'ended', 'emptied', 'loadstart', 'volumechange', 'seeked']) {
    document.addEventListener(type, onMedia, true);
  }
  document.addEventListener('timeupdate', onTime, true);
  refresh();
}

function isOurs(el) {
  return el instanceof HTMLAudioElement && el.classList.contains('mediaPlayerAudio');
}

function onMedia(e) {
  if (!isOurs(e.target)) {
    // Video started: music is no longer what plays here.
    if (e.type === 'play' && e.target instanceof HTMLVideoElement && state.active) refresh();
    return;
  }
  audio = e.target;
  if (e.type === 'loadstart' || e.type === 'emptied') offsetMs = streamOffset(audio);
  if (e.type === 'volumechange') {
    // jellyfin-web sets element volume to (level/100)³.
    fromLocal('volume', Math.round(Math.cbrt(audio.volume) * 100));
    fromLocal('muted', audio.muted);
  } else {
    fromLocal('paused', audio.paused);
  }
  emit();
  if (e.type !== 'volumechange') soon();
}

/** The element is the truth for this browser: it settles any hold on that field. */
function fromLocal(field, value) {
  const h = holds.get(field);
  if (h && value !== h.value && Date.now() < h.until) return;
  holds.delete(field);
  state[field] = value;
}

/** Transcoded streams start where they were requested; the offset is in the stream URL. */
function streamOffset(el) {
  try {
    const u = new URL(el.currentSrc || el.src);
    const t = u.searchParams.get('StartTimeTicks') || u.searchParams.get('startTimeTicks');
    return t ? Number(t) / TICKS : 0;
  } catch {
    return 0;
  }
}

function onTime(e) {
  if (!isOurs(e.target)) return;
  audio = e.target;
  const pos = audio.currentTime * 1000 + offsetMs;
  if (Date.now() < seekUntil && Math.abs(pos - seekTarget) > 2500) return; // seek still landing
  seekUntil = 0;
  state.positionMs = pos;
  fromLocal('paused', audio.paused);
  if (state.sleep?.mode === 'track' && state.durationMs && state.durationMs - state.positionMs < 600) {
    state.sleep = null;
    player.pause();
  }
  emit('time');
}

/** Refresh shortly (commands take a moment to reach the player). */
function soon() {
  clearTimeout(soon.t);
  soon.t = setTimeout(refresh, 700);
}

function schedule() {
  clearTimeout(pollTimer);
  // While music plays, the queue and modes are re-read every few seconds; idle tabs only wait for media events.
  if (state.active && !document.hidden) pollTimer = setTimeout(refresh, 3000);
}

async function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const sessions = await api.get('Sessions', { deviceId: api.deviceId() });
      const s = pickSession(sessions);
      if (s?.Id) sessionId = s.Id;
      apply(s);
    } catch {
      /* keep the last state */
    } finally {
      refreshing = null;
      schedule();
    }
  })();
  return refreshing;
}

function apply(s) {
  const now = s?.NowPlayingItem;
  const isMusic = now && now.MediaType === 'Audio';
  const wasId = state.item?.id;

  if (!isMusic) {
    const changed = state.active;
    known = []; serverQueue = []; pending = []; holds.clear(); staleReport = null;
    Object.assign(state, { active: false, item: null, queue: [], index: -1, positionMs: 0, durationMs: 0, paused: true });
    if (changed) emit();
    return;
  }

  const ps = s.PlayState || {};
  state.active = true;
  state.item = compact(now);
  meta.set(state.item.id, state.item);
  state.durationMs = (now.RunTimeTicks || 0) / TICKS;
  fromServer('repeat', ps.RepeatMode || 'RepeatNone');
  fromServer('shuffle', ps.PlaybackOrder === 'Shuffle');
  if (audio && audio.isConnected) {
    // This browser's own element is exact and immediate; the server's copy lags.
    offsetMs = streamOffset(audio);
    fromLocal('volume', Math.round(Math.cbrt(audio.volume) * 100));
    fromLocal('muted', audio.muted);
    fromLocal('paused', audio.paused);
    if (Date.now() >= seekUntil) state.positionMs = audio.currentTime * 1000 + offsetMs;
  } else {
    fromServer('volume', ps.VolumeLevel ?? state.volume);
    fromServer('muted', !!ps.IsMuted);
    fromServer('paused', !!ps.IsPaused);
    state.positionMs = (ps.PositionTicks || 0) / TICKS;
  }

  const reported = (s.NowPlayingQueue || []).map((q) => clean(q.Id));
  const key = reported.join(',');
  lastReported = key;
  if (staleReport != null && key === staleReport) {
    // still the old queue's report: ignore it
  } else if (reported.length && key !== serverQueue.join(',')) {
    staleReport = null;
    serverQueue = reported;
    pending = []; // the new report already contains them
  }

  if (state.item.id !== wasId) loadFavorite(state.item.id);
  rebuildQueue();
  emit();
}

function compact(it) {
  const id = it.Id.replace(/-/g, '');
  const albumId = it.AlbumId ? it.AlbumId.replace(/-/g, '') : null;
  return {
    id,
    name: it.Name,
    album: it.Album || null,
    albumId,
    artist: (it.Artists && it.Artists.join(', ')) || it.AlbumArtist || '',
    artistId: it.ArtistItems?.[0]?.Id?.replace(/-/g, '') || it.AlbumArtists?.[0]?.Id?.replace(/-/g, '') || null,
    genreId: it.GenreItems?.[0]?.Id?.replace(/-/g, '') || null,
    genre: it.GenreItems?.[0]?.Name || it.Genres?.[0] || null,
    year: it.ProductionYear || null,
    durationMs: (it.RunTimeTicks || 0) / TICKS,
    image: it.ImageTags?.Primary
      ? { id, tag: it.ImageTags.Primary }
      : albumId && it.AlbumPrimaryImageTag ? { id: albumId, tag: it.AlbumPrimaryImageTag } : null
  };
}

async function loadMeta(ids) {
  const missing = ids.filter((id) => !meta.has(id)).slice(0, 200);
  if (!missing.length) return;
  for (const id of missing) meta.set(id, null); // reserve: one request per id
  try {
    const res = await api.get('Items', { userId: api.userId(), ids: missing.join(','), fields: 'Genres' });
    for (const it of res?.Items || []) meta.set(it.Id.replace(/-/g, ''), compact(it));
    emit('queue');
  } catch {
    for (const id of missing) meta.delete(id);
  }
}

async function loadFavorite(id) {
  try {
    const it = await api.get(`Items/${id}`, { userId: api.userId() });
    if (state.item?.id === id) {
      state.favorite = !!it?.UserData?.IsFavorite;
      emit();
    }
  } catch { /* ignore */ }
}

function emit(kind = 'state') {
  for (const fn of listeners) {
    try { fn(state, kind); } catch (err) { console.warn('[Lamella] player listener failed', err); }
  }
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && started) refresh(); });

/** Image URL for a compact track (its own image, else the album's). */
export function trackImage(t, size = 300) {
  if (!t?.image) return null;
  return api.url(`Items/${t.image.id}/Images/Primary`, { tag: t.image.tag, maxWidth: size, quality: 90 });
}

export const fmtTime = (ms) => {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
