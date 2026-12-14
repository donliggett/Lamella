// Molecules shared by sections: cards, spec lists, meta lines, section headers.
import { play, detailsHref } from '../core/api.js';
import { player } from '../core/player.js';
import { openMenu } from './menu.js';
import { h, icon } from '../core/dom.js';
import { imageAtom } from '../core/images.js';

export { detailsHref };

const typeLabel = { Movie: 'Film', Series: 'Series', Episode: 'Episode', MusicAlbum: 'Album', BoxSet: 'Collection' };

/** "2024 · 112 MIN · PG-13" */
export function metaLine(item, { rating = true } = {}) {
  const parts = [];
  if (item.year) parts.push(String(item.year));
  if (item.runtimeMinutes) parts.push(`${item.runtimeMinutes} min`);
  if (item.officialRating) parts.push(item.officialRating);
  if (rating && item.rating) parts.push(item.rating.toFixed(1));
  return h('span.lm-meta', null, parts.join(' · '));
}

/** Label/value list — the Mono "spec sheet". rows: [[label, value], …] (empty values skipped). */
export function specList(rows) {
  const dl = h('dl.lm-spec');
  for (const [k, v] of rows) {
    if (v == null || v === '') continue;
    dl.append(h('dt', null, k), h('dd', null, String(v)));
  }
  return dl;
}

/** Section header: index + title + optional count/link. */
export function sectionHeader({ title, aside }) {
  // Section numbers come from a CSS counter, so they stay consecutive when empty sections remove themselves.
  return h('header.lm-section__head', null,
    h('h2.lm-section__title', null, title || ''),
    aside ? h('span.lm-section__aside', null, aside) : null);
}

/** Poster card (2:3). Carries data-id/data-type so universal components (badges, hover) attach. */
export function posterCard(item, { spec = false, kind = 'poster' } = {}) {
  return h('a.lm-card.lm-card--poster', { href: detailsHref(item.id, item.type), dataset: { id: item.id, type: item.type }, title: item.name },
    h('div.lm-card__media', null, imageAtom(item, { kind, maxWidth: 360, alt: '' }), progressBar(item), musicMenu(item)),
    h('span.lm-card__title', null, item.name),
    spec ? h('span.lm-card__spec', null, specText(item)) : h('span.lm-card__sub', null, item.year ? String(item.year) : typeLabel[item.type] || ''));
}

/** Landscape card (16:9), for resume rows and episodes. */
export function landscapeCard(item) {
  const left = item.progress != null && item.runtimeMinutes
    ? `${Math.max(1, Math.round(item.runtimeMinutes * (1 - item.progress)))} min left`
    : item.subtitle || (item.year ? String(item.year) : '');
  return h('a.lm-card.lm-card--landscape', { href: detailsHref(item.id, item.type), dataset: { id: item.id, type: item.type }, title: item.name },
    h('div.lm-card__media', null,
      imageAtom(item, { kind: 'still', type: item.imageTags?.Thumb ? 'Thumb' : 'Backdrop', maxWidth: 560 }),
      progressBar(item),
      h('button.lm-card__play', { type: 'button', 'aria-label': `Play ${item.name}`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); play(item.id); } }, icon('play'))),
    h('span.lm-card__title', null, item.seriesName || item.name),
    h('span.lm-card__sub', null, [item.seriesName ? item.name : null, left].filter(Boolean).join(' · ')));
}

/** Compact spec text for shelves: "2023 · 8.3". Badges add the technical part. */
export function specText(item) {
  return [item.year, item.rating ? item.rating.toFixed(1) : null].filter(Boolean).join(' · ');
}

const MUSIC = new Set(['Audio', 'MusicAlbum', 'MusicArtist', 'Playlist', 'MusicGenre']);

/** "⋯" on music cards: play, shuffle, play next, add to queue, instant mix. */
function musicMenu(item) {
  if (!MUSIC.has(item.type)) return null;
  const btn = h('button.lm-card__more', { type: 'button', 'aria-label': `More for ${item.name}`, title: 'More' }, icon('more'));
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMenu(btn, [
      { label: 'Play', onSelect: () => player.play(item.id) },
      item.type !== 'Audio' ? { label: 'Shuffle', onSelect: () => player.play(item.id, { shuffle: true }) } : null,
      { label: 'Play next', onSelect: () => player.playNext(item.id) },
      { label: 'Add to queue', onSelect: () => player.addToQueue(item.id) },
      { label: 'Play mix', onSelect: () => player.mix(item.id) }
    ], { label: item.name });
  });
  return btn;
}

function progressBar(item) {
  if (item.progress == null || item.progress <= 0) return null;
  return h('div.lm-progress', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(item.progress * 100)) },
    h('div.lm-progress__fill', { style: { width: `${(item.progress * 100).toFixed(1)}%` } }));
}

/** Primary action buttons used by hero/spotlight/preview. */
export function actions(item, { info = true } = {}) {
  return h('div.lm-actions', null,
    h('button.lm-btn.lm-btn--primary', { type: 'button', onclick: () => play(item.id) }, icon('play'), 'Play'),
    info ? h('a.lm-btn', { href: detailsHref(item.id, item.type) }, 'Info') : null);
}
