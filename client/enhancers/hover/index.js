// Hover preview: after a short delay over a card, show a popover with trailer, specs and actions.
// Mouse/pen only — touch and TV layouts keep native behaviour.
import { h, icon } from '../../core/dom.js';
import { imageAtom } from '../../core/images.js';
import { play, api } from '../../core/api.js';
import { NATIVE_CARD } from '../../core/jf.js';
import { detailsHref, specList } from '../../molecules/card.js';

const CARD = `${NATIVE_CARD}, .lm-card[data-id]`;
const TYPES = new Set(['Movie', 'Series', 'Episode', 'Video', 'MusicVideo']);
const PLAYABLE = new Set(['mp4', 'm4v', 'webm', 'mov']);

export default {
  init(ctx) {
    if (document.documentElement.classList.contains('layout-tv')) return;
    const delay = Math.max(100, ctx.settings.delayMs || 450);
    const cache = new Map();
    let pop = null;
    let target = null;
    let timer = null;
    let hideTimer = null;
    let muted = true;

    document.addEventListener('pointerover', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const card = e.target.closest?.(CARD);
      if (!card || card === target || !TYPES.has(card.dataset.type) || card.closest('.lm-arrange')) return;
      clearTimeout(timer);
      clearTimeout(hideTimer);
      target = card;
      timer = setTimeout(() => open(card), delay);
    });

    document.addEventListener('pointerout', (e) => {
      const to = e.relatedTarget;
      if (to && (target?.contains(to) || pop?.contains(to))) return;
      if (e.target.closest?.(CARD) === target || pop?.contains(e.target)) scheduleHide();
    });

    window.addEventListener('scroll', () => { if (pop) close(); }, { passive: true, capture: true });
    ctx.onView(() => close());

    function scheduleHide() {
      clearTimeout(timer);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(close, 180);
    }

    async function open(card) {
      const id = card.dataset.id;
      let data = cache.get(id);
      if (!data) {
        try {
          data = await ctx.api.get(`Lamella/Preview/${id}`);
          cache.set(id, data);
        } catch { return; }
      }
      if (target !== card || !card.isConnected) return;
      close(true);
      pop = render(data);
      document.body.append(pop);
      place(pop, card.getBoundingClientRect());
      requestAnimationFrame(() => pop?.classList.add('is-open'));
    }

    function close(keepTarget) {
      clearTimeout(timer);
      pop?.querySelector('video')?.pause();
      pop?.remove();
      pop = null;
      if (!keepTarget) target = null;
    }

    function render(p) {
      const item = p.card;
      const media = h('div.lm-pop__media', null, imageAtom(item, { kind: 'still', type: 'Backdrop', maxWidth: 720 }));
      const trailer = trailerEl(p.trailer);
      if (trailer) {
        media.append(trailer, h('button.lm-pop__mute.lm-icon-btn', {
          type: 'button',
          'aria-label': 'Toggle trailer sound',
          onclick(e) {
            muted = !muted;
            const v = media.querySelector('video');
            if (v) v.muted = muted;
            e.currentTarget.replaceChildren(icon(muted ? 'mute' : 'sound'));
          }
        }, icon(muted ? 'mute' : 'sound')));
      }

      const el = h('article.lm-pop', { role: 'dialog', 'aria-label': item.name, dataset: { id: item.id, type: item.type } },
        media,
        h('div.lm-pop__body', null,
          h('h3.lm-pop__title', null, item.seriesName ? `${item.seriesName} — ${item.name}` : item.name),
          specList([
            ['Year', item.year],
            ['Runtime', item.runtimeMinutes ? `${item.runtimeMinutes} min` : null],
            ['Rated', item.officialRating],
            ['Score', item.rating ? item.rating.toFixed(1) : null],
            ['Video', p.videoSpec],
            ['Audio', p.audioSpec]
          ]),
          p.overview ? h('p.lm-pop__overview', null, p.overview) : null,
          p.people?.length ? h('p.lm-pop__people', null, p.people.join(', ')) : null,
          h('div.lm-actions', null,
            h('button.lm-btn.lm-btn--primary', { type: 'button', onclick: () => { close(); play(item.id); } }, icon('play'), 'Play'),
            h('a.lm-btn', { href: detailsHref(item.id, item.type), onclick: () => close() }, 'Info'))));

      el.addEventListener('pointerleave', scheduleHide);
      el.addEventListener('pointerenter', () => clearTimeout(hideTimer));
      return el;
    }

    function trailerEl(t) {
      if (!t) return null;
      if (t.kind === 'local' && (t.container || '').toLowerCase().split(',').some((c) => PLAYABLE.has(c.trim()))) {
        const src = ctx.api.url(`Videos/${t.id}/stream`, { static: 'true', api_key: api.token() });
        const v = h('video.lm-pop__video', { src, autoplay: true, playsinline: true, loop: true, preload: 'auto' });
        v.muted = muted;
        v.addEventListener('error', () => v.remove(), { once: true });
        return v;
      }
      if (t.kind === 'youtube') {
        return h('iframe.lm-pop__video', {
          src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.id)}?autoplay=1&mute=1&controls=0&modestbranding=1&playsinline=1`,
          allow: 'autoplay; encrypted-media',
          title: 'Trailer',
          referrerpolicy: 'strict-origin'
        });
      }
      return null;
    }
  }
};

function place(pop, rect) {
  const w = pop.offsetWidth;
  const hgt = pop.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = rect.left + rect.width / 2 - w / 2;
  let top = rect.top - 24;
  left = Math.min(Math.max(12, left), vw - w - 12);
  top = Math.min(Math.max(12, top), vh - hgt - 12);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}
