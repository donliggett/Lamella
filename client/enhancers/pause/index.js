// Pause screen: after video stays paused for a moment, show what's playing and where you are.
// Any click, key or the video resuming dismisses it.
import { h, icon } from '../../core/dom.js';
import { imageAtom } from '../../core/images.js';
import { specList } from '../../molecules/card.js';

const fmt = (ticks) => {
  const s = Math.max(0, Math.floor(ticks / 1e7));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`;
};

export default {
  init(ctx) {
    const delay = Math.max(0, ctx.settings.delayMs ?? 2500);
    let timer = null;
    let overlay = null;

    document.addEventListener('pause', (e) => {
      const video = e.target;
      if (!(video instanceof HTMLVideoElement) || !video.classList.contains('htmlvideoplayer')) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (video.paused && !video.ended) show(video); }, delay);
    }, true);

    document.addEventListener('play', (e) => {
      if (e.target instanceof HTMLVideoElement) hide();
    }, true);

    ctx.onView(() => hide());

    async function show(video) {
      let session;
      try {
        const sessions = await ctx.api.get('Sessions', { deviceId: ctx.api.deviceId() });
        session = (sessions || []).find((s) => s.NowPlayingItem);
      } catch { return; }
      const now = session?.NowPlayingItem;
      if (!now || !video.paused) return;

      let p = null;
      try { p = await ctx.api.get(`Lamella/Preview/${now.Id}`); } catch { /* show what we have */ }
      if (!video.paused) return;

      const pos = (session.PlayState?.PositionTicks) ?? Math.floor(video.currentTime * 1e7);
      const total = now.RunTimeTicks || Math.floor((video.duration || 0) * 1e7);
      const pct = total ? Math.round((pos / total) * 100) : null;
      const ends = total ? new Date(Date.now() + (total - pos) / 1e4).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
      const card = p?.card;
      const subtitle = now.SeriesName
        ? [now.SeriesName, now.ParentIndexNumber != null && now.IndexNumber != null ? `S${String(now.ParentIndexNumber).padStart(2, '0')} · E${String(now.IndexNumber).padStart(2, '0')}` : null].filter(Boolean).join(' · ')
        : null;

      hide();
      overlay = h('div.lm-pause', { role: 'dialog', 'aria-label': 'Paused', tabindex: '-1' },
        card ? imageAtom(card, { kind: 'backdrop', type: 'Backdrop', maxWidth: 1920 }) : null,
        h('div.lm-pause__scrim'),
        h('div.lm-pause__inner', null,
          h('div.lm-pause__top', null,
            h('span.lm-eyebrow', null, icon('pause'), 'Paused'),
            subtitle ? h('span', null, subtitle) : h('span'),
            ends ? h('span', null, `Ends ${ends}`) : h('span')),
          h('div.lm-pause__main', null,
            h('div.lm-pause__time', null,
              h('span.lm-pause__clock', null, fmt(pos)),
              h('span.lm-pause__of', null, [total ? `/ ${fmt(total)}` : null, pct != null ? `${pct}%` : null, total ? `${fmt(total - pos)} left` : null].filter(Boolean).join(' — '))),
            h('div.lm-pause__info', null,
              h('h2.lm-pause__title', null, now.Name),
              p?.overview ? h('p.lm-pause__overview', null, p.overview) : null,
              specList([['Video', p?.videoSpec], ['Audio', p?.audioSpec], ['With', p?.people?.slice(0, 3).join(', ')]]))),
          h('div.lm-pause__bar', null,
            h('div.lm-progress', null, h('div.lm-progress__fill', { style: { width: `${pct ?? 0}%` } })),
            h('span.lm-pause__hint', null, 'Click or press any key to resume'))));

      const resume = (e) => {
        e.preventDefault();
        e.stopPropagation();
        hide();
        video.play().catch(() => {});
      };
      overlay.addEventListener('click', resume);
      overlay.addEventListener('keydown', resume);
      document.body.append(overlay);
      requestAnimationFrame(() => {
        overlay?.classList.add('is-open');
        overlay?.focus();
      });
    }

    function hide() {
      clearTimeout(timer);
      overlay?.remove();
      overlay = null;
    }
  }
};
