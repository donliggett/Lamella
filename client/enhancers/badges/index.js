// Badges: one batched request per screenful of cards. Works on native cards and Lamella cards
// because both carry data-id / data-type (spec §4.1 shared contract).
import { h } from '../../core/dom.js';
import { NATIVE_CARD, NATIVE_CARD_MEDIA } from '../../core/jf.js';

const CARD = `${NATIVE_CARD}, .lm-card[data-id]`;
const TYPES = new Set(['Movie', 'Episode', 'Series', 'Video', 'MusicVideo']);

export default {
  init(ctx) {
    const flags = ctx.settings;
    const cache = new Map();
    const pending = new Set();
    let timer = null;

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        want(e.target);
      }
    }, { rootMargin: '200px' });

    function observe(root) {
      root.querySelectorAll?.(CARD).forEach((card) => {
        if (card.dataset.lmBadged || !TYPES.has(card.dataset.type)) return;
        card.dataset.lmBadged = '1';
        io.observe(card);
      });
    }

    function want(card) {
      const id = card.dataset.id;
      if (cache.has(id)) return render(card, cache.get(id));
      pending.add(id);
      clearTimeout(timer);
      timer = setTimeout(flush, 80);
    }

    async function flush() {
      const ids = [...pending].slice(0, 100);
      ids.forEach((id) => pending.delete(id));
      if (!ids.length) return;
      try {
        const list = await ctx.api.get('Lamella/Badges', { ids: ids.join(',') });
        for (const b of list) cache.set(b.id, b);
      } catch { /* badges are decoration */ }
      for (const id of ids) {
        if (!cache.has(id)) cache.set(id, null);
        document.querySelectorAll(`[data-lm-badged][data-id="${CSS.escape(id)}"]`).forEach((c) => render(c, cache.get(id)));
      }
      if (pending.size) flush();
    }

    function render(card, b) {
      if (!b || card.querySelector(':scope .lm-badges')) return;
      const marks = [];
      if (flags.resolution && b.resolution) marks.push(b.resolution.toUpperCase());
      if (flags.hdr && b.hdr) marks.push(b.hdr);
      if (flags.audio && b.audio) marks.push(b.audio.toUpperCase());
      const rating = flags.rating && b.rating ? b.rating.toFixed(1) : null;
      if (!marks.length && !rating) return;

      const el = h('div.lm-badges', { 'aria-hidden': 'true' },
        marks.map((m) => h('span.lm-badge', null, m)),
        rating ? h('span.lm-badge.lm-badge--rating', null, rating) : null);
      const host = card.querySelector(`.lm-card__media, ${NATIVE_CARD_MEDIA}`) || card;
      host.append(el);

      // Lamella spec lines gain the format part ("2023 · 8.3" → "2023 · 8.3 · 4K HDR10").
      const spec = card.querySelector('.lm-card__spec');
      if (spec && marks.length && !spec.dataset.lmSpec) {
        spec.dataset.lmSpec = '1';
        spec.textContent = [spec.textContent, marks.slice(0, 2).join(' ')].filter(Boolean).join(' · ');
      }
    }

    observe(document);
    new MutationObserver((muts) => {
      for (const m of muts) m.addedNodes.forEach((n) => { if (n.nodeType === 1) observe(n.matches?.(CARD) ? n.parentNode : n); });
    }).observe(document.body, { childList: true, subtree: true });
  }
};
