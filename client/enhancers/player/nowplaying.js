// Full-screen now playing: artwork, track, progress, controls, and a side panel with lyrics or the queue.
import { h } from '../../core/dom.js';
import { player, trackImage, fmtTime } from '../../core/player.js';
import { iconBtn, setIcon, sleepMenu, mixMenu, links } from './index.js';

let current = null;

export function openNowPlaying() {
  if (current) return;
  current = build();
  document.body.append(current.el);
  requestAnimationFrame(() => current?.el.classList.add('is-open'));
  current.el.querySelector('.lm-np__close').focus();
}

function close() {
  if (!current) return;
  current.dispose();
  current.el.remove();
  current = null;
}

function build() {
  const bg = h('div.lm-np__bg');
  const art = h('img.lm-np__art', { alt: '' });
  const eyebrow = h('a.lm-eyebrow.lm-np__album');
  const title = h('h1.lm-np__title');
  const artist = h('a.lm-np__artist');
  const seek = h('input.lm-range.lm-np__seek', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Seek' });
  const tNow = h('span');
  const tEnd = h('span');
  const shuffle = iconBtn('shuffle', 'Shuffle', () => player.setShuffle(!player.state.shuffle));
  const repeat = iconBtn('repeat', 'Repeat', () => {
    const order = ['RepeatNone', 'RepeatAll', 'RepeatOne'];
    player.setRepeat(order[(order.indexOf(player.state.repeat) + 1) % order.length]);
  });
  const repeatBadge = h('span.lm-np__badge');
  const playBtn = iconBtn('play', 'Play', () => player.toggle(), 'lm-np__play');
  const fav = iconBtn('heart', 'Favorite', () => player.setFavorite(!player.state.favorite));
  const mix = iconBtn('mix', 'Instant mix', () => mixMenu(mix, player.state.item));
  const sleep = iconBtn('moon', 'Sleep timer', () => sleepMenu(sleep));
  const vol = h('input.lm-range.lm-np__vol', { type: 'range', min: '0', max: '100', step: '1', 'aria-label': 'Volume' });
  let volTimer = null;
  vol.addEventListener('input', () => { clearTimeout(volTimer); volTimer = setTimeout(() => player.setVolume(Number(vol.value)), 120); });

  let dragging = false;
  seek.addEventListener('input', () => { dragging = true; tNow.textContent = fmtTime((seek.value / 1000) * player.state.durationMs); });
  seek.addEventListener('change', () => { dragging = false; player.seek((seek.value / 1000) * player.state.durationMs); });

  const tabLyrics = h('button.lm-tab', { type: 'button', role: 'tab', onclick: () => showTab('lyrics') }, 'Lyrics');
  const tabQueue = h('button.lm-tab', { type: 'button', role: 'tab', onclick: () => showTab('queue') }, 'Queue');
  const panelBody = h('div.lm-np__panelbody');

  const el = h('div.lm-np', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Now playing' },
    bg, h('div.lm-np__scrim'),
    h('div.lm-np__inner', null,
      h('header.lm-np__top', null,
        h('span.lm-eyebrow', null, 'Now playing'),
        h('button.lm-icon-btn.lm-np__close', { type: 'button', 'aria-label': 'Close', title: 'Close', onclick: close }, '✕')),
      h('div.lm-np__main', null,
        h('div.lm-np__artwrap', null, art),
        h('div.lm-np__info', null,
          eyebrow, title, artist,
          h('div.lm-np__progress', null, seek, h('div.lm-np__times', null, tNow, tEnd)),
          h('div.lm-np__controls', null, shuffle, iconBtn('prev', 'Previous', () => player.previous()), playBtn,
            iconBtn('next', 'Next', () => player.next()), h('span.lm-np__repeat', null, repeat, repeatBadge)),
          h('div.lm-np__actions', null, fav, mix, sleep, h('span.lm-np__vollabel', { 'aria-hidden': 'true' }, 'Vol'), vol)),
        h('aside.lm-np__panel', null,
          h('div.lm-tabs', { role: 'tablist' }, tabLyrics, tabQueue),
          panelBody))));

  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === ' ' && e.target === el) { e.preventDefault(); player.toggle(); }
  };
  document.addEventListener('keydown', onKey);

  // ---- lyrics + queue -------------------------------------------------------------
  let tab = 'lyrics';
  let lyrics = null;
  let lyricsFor = null;
  let activeLine = -1;
  let queueKey = '';

  async function loadLyrics(id) {
    lyricsFor = id;
    lyrics = undefined;
    activeLine = -1;
    if (tab === 'lyrics') drawLyrics();
    const res = await player.lyrics(id);
    if (lyricsFor !== id) return;
    lyrics = res;
    if (tab === 'lyrics') drawLyrics();
    // No lyrics: show the queue instead.
    if (!res && tab === 'lyrics' && !drawLyrics.userChose) showTab('queue', false);
  }

  function drawLyrics() {
    if (lyrics === undefined) { panelBody.replaceChildren(h('div.lm-np__empty', null, 'Loading lyrics…')); return; }
    if (!lyrics) { panelBody.replaceChildren(h('div.lm-np__empty', null, 'No lyrics for this track.')); return; }
    panelBody.replaceChildren(h('div.lm-lyrics', { class: lyrics.synced ? 'lm-lyrics--synced' : null },
      lyrics.lines.map((l, i) => h(lyrics.synced ? 'button.lm-lyrics__line' : 'p.lm-lyrics__line', {
        type: lyrics.synced ? 'button' : null, dataset: { i: String(i) },
        onclick: lyrics.synced ? () => player.seek(l.ms) : null
      }, l.text || '·'))));
    activeLine = -1;
    syncLyrics(player.state.positionMs);
  }

  function syncLyrics(ms) {
    if (tab !== 'lyrics' || !lyrics?.synced) return;
    let i = -1;
    for (let n = 0; n < lyrics.lines.length; n++) { if (lyrics.lines[n].ms <= ms + 250) i = n; else break; }
    if (i === activeLine) return;
    activeLine = i;
    const lines = panelBody.querySelectorAll('.lm-lyrics__line');
    lines.forEach((l, n) => l.classList.toggle('is-active', n === i));
    const target = lines[Math.max(0, i)];
    if (target) panelBody.scrollTo({ top: target.offsetTop - panelBody.clientHeight / 2 + target.offsetHeight / 2, behavior: 'smooth' });
  }

  function drawQueue(s) {
    queueKey = s.queue.join(',') + '|' + s.index;
    if (!s.queue.length) { panelBody.replaceChildren(h('div.lm-np__empty', null, 'The queue is empty.')); return; }
    panelBody.replaceChildren(h('ol.lm-queue', null, s.queue.map((id, i) => {
      const t = player.track(id);
      return h('li', null, h('button.lm-queue__row', { type: 'button', class: i === s.index ? 'is-current' : null, 'aria-current': i === s.index ? 'true' : null, onclick: () => player.jump(i) },
        h('span.lm-queue__num', null, i === s.index ? '▶' : String(i + 1)),
        t && trackImage(t, 80) ? h('img.lm-queue__art', { src: trackImage(t, 80), alt: '', loading: 'lazy' }) : h('span.lm-queue__art'),
        h('span.lm-queue__text', null, h('span.lm-queue__title', null, t?.name || '…'), h('span.lm-queue__sub', null, t ? [t.artist, t.album].filter(Boolean).join(' · ') : '')),
        h('span.lm-queue__time', null, t?.durationMs ? fmtTime(t.durationMs) : '')));
    })));
    panelBody.querySelector('.is-current')?.scrollIntoView({ block: 'nearest' });
  }

  function showTab(name, user = true) {
    tab = name;
    if (user && name === 'lyrics') drawLyrics.userChose = true;
    tabLyrics.setAttribute('aria-selected', String(name === 'lyrics'));
    tabQueue.setAttribute('aria-selected', String(name === 'queue'));
    if (name === 'lyrics') drawLyrics(); else drawQueue(player.state);
  }

  // ---- state ----------------------------------------------------------------------
  let lastId = null;
  function update(s, kind) {
    if (!s.active) { close(); return; }
    if (!dragging) {
      seek.value = String(s.durationMs ? Math.round((s.positionMs / s.durationMs) * 1000) : 0);
      tNow.textContent = fmtTime(s.positionMs);
    }
    tEnd.textContent = fmtTime(s.durationMs);
    syncLyrics(s.positionMs);
    if (kind === 'time') return;

    setIcon(playBtn, s.paused ? 'play' : 'pause', s.paused ? 'Play' : 'Pause');
    shuffle.setAttribute('aria-pressed', String(s.shuffle));
    repeat.setAttribute('aria-pressed', String(s.repeat !== 'RepeatNone'));
    repeatBadge.textContent = s.repeat === 'RepeatOne' ? '1' : '';
    fav.setAttribute('aria-pressed', String(s.favorite));
    sleep.setAttribute('aria-pressed', String(!!s.sleep));
    if (document.activeElement !== vol) vol.value = String(s.muted ? 0 : s.volume);

    const t = s.item;
    if (t?.id !== lastId) {
      lastId = t?.id;
      const src = trackImage(t, 900);
      art.hidden = !src;
      if (src) art.src = src;
      bg.style.backgroundImage = src ? `url("${trackImage(t, 300)}")` : 'none';
      title.textContent = t?.name || '';
      artist.textContent = t?.artist || '';
      const ah = links.artist(t);
      if (ah) artist.setAttribute('href', ah); else artist.removeAttribute('href');
      eyebrow.textContent = [t?.album, t?.year].filter(Boolean).join(' · ');
      const al = links.album(t);
      if (al) eyebrow.setAttribute('href', al); else eyebrow.removeAttribute('href');
      for (const a of [artist, eyebrow]) a.onclick = () => close();
      loadLyrics(t?.id);
    }
    if (tab === 'queue' && (kind === 'queue' || queueKey !== s.queue.join(',') + '|' + s.index)) drawQueue(s);
  }

  const off = player.on(update);
  showTab('lyrics', false);
  update(player.state, 'state');

  return {
    el,
    dispose() {
      off();
      document.removeEventListener('keydown', onKey);
    }
  };
}
