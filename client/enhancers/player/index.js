// Music player UI: a themed mini bar that replaces Jellyfin's now-playing bar while music plays,
// and a full-screen now playing view (opened from the bar). Jellyfin's own player plays the audio;
// everything here goes through the Lamella player API (core/player.js).
import { h, icon } from '../../core/dom.js';
import { player, trackImage, fmtTime } from '../../core/player.js';
import { nativeDetailsHref } from '../../core/api.js';
import { openMenu } from '../../molecules/menu.js';

export default {
  init() {
    const bar = miniBar();
    document.body.append(bar.el);
    player.on((s, kind) => {
      document.documentElement.classList.toggle('lm-player-on', s.active);
      bar.update(s, kind);
    });
  }
};

function miniBar() {
  const art = h('img.lm-mini__art', { alt: '', hidden: true });
  const title = h('span.lm-mini__title');
  const artist = h('span.lm-mini__artist');
  const fill = h('div.lm-mini__fill');
  const progress = h('div.lm-mini__progress', { role: 'slider', 'aria-label': 'Seek', tabindex: '0', 'aria-valuemin': '0' }, fill);
  const playBtn = iconBtn('play', 'Play', () => player.toggle(), 'lm-mini__play');
  const time = h('span.lm-mini__time');
  const fav = iconBtn('heart', 'Favorite', () => player.setFavorite(!player.state.favorite));
  const sleepBtn = iconBtn('moon', 'Sleep timer', () => sleepMenu(sleepBtn));
  const sleepLeft = h('span.lm-mini__sleep');
  const vol = h('input.lm-range.lm-mini__vol', { type: 'range', min: '0', max: '100', step: '1', 'aria-label': 'Volume' });
  let volTimer = null;
  vol.addEventListener('input', () => { clearTimeout(volTimer); volTimer = setTimeout(() => player.setVolume(Number(vol.value)), 120); });

  const el = h('div.lm-mini', { role: 'region', 'aria-label': 'Now playing', hidden: true },
    progress,
    h('div.lm-mini__inner', null,
      h('button.lm-mini__track', { type: 'button', 'aria-label': 'Open now playing', onclick: openNowPlaying }, art,
        h('span.lm-mini__text', null, title, artist)),
      h('div.lm-mini__controls', null,
        iconBtn('prev', 'Previous', () => player.previous()), playBtn, iconBtn('next', 'Next', () => player.next()),
        iconBtn('stop', 'Stop', () => player.stop())),
      h('div.lm-mini__side', null, time, fav, h('span.lm-mini__sleepwrap', null, sleepBtn, sleepLeft), vol,
        iconBtn('expand', 'Open now playing', openNowPlaying))));

  progress.addEventListener('click', (e) => {
    const s = player.state;
    if (!s.durationMs) return;
    const r = progress.getBoundingClientRect();
    player.seek(((e.clientX - r.left) / r.width) * s.durationMs);
  });
  progress.addEventListener('keydown', (e) => {
    const s = player.state;
    if (e.key === 'ArrowRight') player.seek(s.positionMs + 10000);
    if (e.key === 'ArrowLeft') player.seek(s.positionMs - 10000);
  });

  let lastId = null;
  function update(s, kind) {
    el.hidden = !s.active;
    if (!s.active) return;
    const pct = s.durationMs ? Math.min(100, (s.positionMs / s.durationMs) * 100) : 0;
    fill.style.width = `${pct.toFixed(2)}%`;
    progress.setAttribute('aria-valuenow', String(Math.round(pct)));
    time.textContent = `${fmtTime(s.positionMs)} / ${fmtTime(s.durationMs)}`;
    if (kind === 'time') return;

    setIcon(playBtn, s.paused ? 'play' : 'pause', s.paused ? 'Play' : 'Pause');
    fav.setAttribute('aria-pressed', String(s.favorite));
    sleepBtn.setAttribute('aria-pressed', String(!!s.sleep));
    sleepLeft.textContent = s.sleep?.mode === 'time' ? `${Math.max(1, Math.round((s.sleep.until - Date.now()) / 60000))}m` : s.sleep ? 'end' : '';
    if (document.activeElement !== vol) vol.value = String(s.muted ? 0 : s.volume);
    if (s.item?.id !== lastId) {
      lastId = s.item?.id;
      title.textContent = s.item?.name || '';
      artist.textContent = [s.item?.artist, s.item?.album].filter(Boolean).join(' · ');
      const src = trackImage(s.item, 120);
      art.hidden = !src;
      if (src) art.src = src;
    }
  }

  return { el, update };
}

export function iconBtn(name, label, onclick, cls) {
  return h('button.lm-icon-btn.lm-pbtn', { type: 'button', class: cls, 'aria-label': label, title: label, onclick }, icon(name));
}

export function setIcon(btn, name, label) {
  if (btn.dataset.icon === name) return;
  btn.dataset.icon = name;
  btn.replaceChildren(icon(name));
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

export function sleepMenu(anchor) {
  const s = player.state.sleep;
  openMenu(anchor, [
    { label: 'Off', checked: !s, onSelect: () => player.sleep(null) },
    ...[15, 30, 45, 60].map((m) => ({ label: `${m} minutes`, onSelect: () => player.sleep(m) })),
    { label: 'End of this track', checked: s?.mode === 'track', onSelect: () => player.sleep('track') }
  ], { label: 'Sleep timer' });
}

export function mixMenu(anchor, t) {
  if (!t) return;
  openMenu(anchor, [
    { label: 'Mix from this track', onSelect: () => player.mix(t.id) },
    t.albumId ? { label: 'Mix from this album', onSelect: () => player.mix(t.albumId) } : null,
    t.artistId ? { label: `Mix from ${t.artist || 'this artist'}`, onSelect: () => player.mix(t.artistId) } : null,
    t.genreId ? { label: `Mix from ${t.genre || 'this genre'}`, onSelect: () => player.mix(t.genreId) } : null
  ], { label: 'Instant mix' });
}

export const links = {
  album: (t) => (t?.albumId ? nativeDetailsHref(t.albumId) : null),
  artist: (t) => (t?.artistId ? nativeDetailsHref(t.artistId) : null)
};

async function openNowPlaying() {
  const { openNowPlaying: open } = await import('./nowplaying.js');
  open();
}
