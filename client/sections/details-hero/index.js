// Details hero: backdrop, title (or logo), facts, overview and the item's actions.
const KIND = { movie: 'Film', series: 'Series', season: 'Season', episode: 'Episode', boxset: 'Collection', video: 'Video' };

export default {
  mount(el, ctx) {
    const { h, item, props, variant, imageAtom, imageUrl, icon, detailsHref } = ctx;
    if (!item) { el.remove(); return; }
    const card = item.card;
    el.classList.add(`lm-dhero--${variant || 'backdrop'}`);

    const logo = card.imageTags?.Logo ? h('img.lm-dhero__logo', { src: imageUrl(card, 'Logo', 800), alt: card.name }) : null;
    const eyebrow = item.seriesName
      ? h('a.lm-eyebrow.lm-eyebrow--link', { href: detailsHref(item.seriesId, 'Series') }, item.seriesName, card.subtitle ? ` · ${card.subtitle}` : '')
      : h('span.lm-eyebrow', null, [KIND[item.kind], ...(item.genres || []).slice(0, 3)].filter(Boolean).join(' · '));

    const backdropKind = card.imageTags?.Backdrop || card.backdropItemId ? 'Backdrop' : 'Primary';
    el.append(
      h('div.lm-dhero__media', null, imageAtom(card, { kind: 'backdrop', type: backdropKind, maxWidth: 1920 })),
      h('div.lm-dhero__scrim'),
      h('div.lm-dhero__body', null,
        props.showPoster || variant === 'split'
          ? h('div.lm-dhero__poster', null, imageAtom(card, { kind: 'poster', maxWidth: 480 }))
          : null,
        h('div.lm-dhero__text', null,
          eyebrow,
          logo || h('h1.lm-dhero__title', null, card.name),
          logo ? h('span.lm-visually-hidden', null, card.name) : null,
          item.tagline ? h('p.lm-dhero__tagline', null, item.tagline) : null,
          facts(ctx, item),
          card.progress > 0 && card.progress < 1 ? progress(h, card.progress) : null,
          props.showOverview !== false && item.overview ? overview(h, item.overview) : null,
          buttons(ctx, item))));
  }
};

function facts(ctx, item) {
  const c = item.card;
  const parts = [];
  if (item.kind === 'series' && c.year) parts.push(item.ended ? `${c.year}–${new Date(item.ended).getFullYear()}` : `${c.year}–`);
  else if (c.year) parts.push(String(c.year));
  if (c.runtimeMinutes) parts.push(c.runtimeMinutes >= 60 ? `${Math.floor(c.runtimeMinutes / 60)}h ${c.runtimeMinutes % 60}m` : `${c.runtimeMinutes}m`);
  if (item.childCount && item.kind === 'series') parts.push(`${item.childCount} season${item.childCount === 1 ? '' : 's'}`);
  if (item.childCount && item.kind === 'season') parts.push(`${item.childCount} episode${item.childCount === 1 ? '' : 's'}`);
  if (c.officialRating) parts.push(c.officialRating);
  return ctx.h('div.lm-dhero__facts', null,
    parts.map((p) => ctx.h('span', null, p)),
    c.rating ? ctx.h('span.lm-dhero__score', null, `★ ${c.rating.toFixed(1)}`) : null,
    item.criticRating ? ctx.h('span.lm-dhero__score', null, `${Math.round(item.criticRating)}%`) : null);
}

function progress(h, p) {
  return h('div.lm-progress.lm-dhero__progress', { role: 'progressbar', 'aria-valuenow': String(Math.round(p * 100)), 'aria-valuemin': '0', 'aria-valuemax': '100' },
    h('div.lm-progress__fill', { style: { width: `${(p * 100).toFixed(1)}%` } }));
}

function overview(h, text) {
  const p = h('p.lm-dhero__overview', null, text);
  if (text.length < 260) return p;
  const more = h('button.lm-more', { type: 'button', onclick: () => { p.classList.toggle('is-open'); more.textContent = p.classList.contains('is-open') ? 'Less' : 'More'; } }, 'More');
  return h('div.lm-dhero__ov', null, p, more);
}

function buttons(ctx, item) {
  const { h, icon, play, setFavorite, setPlayed, item: it } = ctx;
  const id = item.card.id;
  let fav = item.favorite;
  let seen = item.played;

  const favBtn = h('button.lm-btn.lm-btn--toggle', { type: 'button', 'aria-pressed': String(fav), onclick: async () => {
    fav = !fav; favBtn.setAttribute('aria-pressed', String(fav)); favBtn.lastChild.textContent = fav ? 'Favorite' : 'Favorite';
    try { await setFavorite(id, fav); } catch { fav = !fav; favBtn.setAttribute('aria-pressed', String(fav)); }
  } }, h('span.lm-btn__glyph', { 'aria-hidden': 'true' }, '♥'), 'Favorite');

  const seenBtn = h('button.lm-btn.lm-btn--toggle', { type: 'button', 'aria-pressed': String(seen), onclick: async () => {
    seen = !seen; seenBtn.setAttribute('aria-pressed', String(seen));
    try { await setPlayed(id, seen); } catch { seen = !seen; seenBtn.setAttribute('aria-pressed', String(seen)); }
  } }, h('span.lm-btn__glyph', { 'aria-hidden': 'true' }, '✓'), 'Watched');

  return h('div.lm-actions.lm-dhero__actions', null,
    item.playId ? h('button.lm-btn.lm-btn--primary', { type: 'button', onclick: () => play(item.playId) }, icon('play'), item.playLabel || 'Play') : null,
    item.playId && item.resume ? h('button.lm-btn', { type: 'button', onclick: () => play(item.playId, { resume: false }) }, 'From start') : null,
    item.trailer ? h('button.lm-btn', { type: 'button', onclick: () => trailer(ctx, item.trailer) }, 'Trailer') : null,
    favBtn, seenBtn);
}

/** Local trailers play in the player; YouTube trailers open in an overlay. */
function trailer(ctx, t) {
  const { h, play } = ctx;
  if (t.kind === 'local') { play(t.id, { resume: false }); return; }
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const overlay = h('div.lm-overlay', { onclick: (e) => { if (e.target === overlay) close(); } },
    h('div.lm-overlay__frame', null,
      h('iframe', { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.id)}?autoplay=1&rel=0`, allow: 'autoplay; encrypted-media; fullscreen', allowfullscreen: true, title: 'Trailer' }),
      h('button.lm-icon-btn.lm-overlay__close', { type: 'button', 'aria-label': 'Close', onclick: close }, '✕')));
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
}
