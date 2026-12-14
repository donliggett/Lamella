// Episodes: season tabs over an episode list. Episodes load per season from Lamella/Items.
export default {
  mount(el, ctx) {
    const { h, items: seasons, item, props, variant, sectionHeader, api, play, detailsHref, imageAtom, icon } = ctx;
    if (!item) { el.remove(); return; }

    // Which season to open: the season page itself, the episode's season, or the season Play starts in.
    const start = item.kind === 'season' ? item.card.id : item.seasonId || item.playSeasonId || seasons[0]?.id;
    const current = item.kind === 'episode' ? item.card.id : null;
    let active = seasons.some((s) => s.id === start) ? start : seasons[0]?.id;

    const tabs = seasons.length > 1
      ? h('div.lm-tabs', { role: 'tablist', 'aria-label': 'Seasons' }, seasons.map((s) =>
        h('button.lm-tab', { type: 'button', role: 'tab', dataset: { id: s.id }, onclick: () => load(s.id) }, s.name)))
      : null;
    const list = h('div.lm-episodes', { class: variant === 'cards' ? 'lm-episodes--cards' : null });
    el.append(sectionHeader({ title: props.title }), tabs, list);

    let token = 0;
    async function load(seasonId) {
      active = seasonId;
      tabs?.querySelectorAll('.lm-tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.id === seasonId)));
      const mine = ++token;
      list.replaceChildren(h('div.lm-status', null, 'Loading…'));
      const parent = seasonId || item.seriesId || item.card.id;
      let res;
      try {
        res = await api.get('Lamella/Items', { parentId: parent, types: 'Episode', sort: 'Index', order: 'asc', limit: 200 });
      } catch {
        if (mine === token) list.replaceChildren(h('div.lm-status', null, 'Episodes could not be loaded.'));
        return;
      }
      if (mine !== token) return;
      if (!res.items.length) { list.replaceChildren(h('div.lm-status', null, 'No episodes.')); return; }
      list.replaceChildren(...res.items.map((ep) => row(ep)));
      list.querySelector('.is-current')?.scrollIntoView({ block: 'nearest' });
    }

    function row(ep) {
      const num = ep.subtitle?.match(/E(\d+)/)?.[1];
      const left = ep.progress > 0 && ep.runtimeMinutes ? `${Math.max(1, Math.round(ep.runtimeMinutes * (1 - ep.progress)))}m left` : ep.runtimeMinutes ? `${ep.runtimeMinutes}m` : '';
      return h('article.lm-episode', { class: [ep.id === current ? 'is-current' : null, ep.played ? 'is-played' : null].filter(Boolean).join(' '), dataset: { id: ep.id, type: ep.type } },
        h('a.lm-episode__media', { href: detailsHref(ep.id, 'Episode'), 'aria-label': ep.name },
          imageAtom(ep, { kind: 'still', type: ep.imageTags?.Primary ? 'Primary' : 'Thumb', maxWidth: 480 }),
          ep.progress > 0 ? h('div.lm-progress', null, h('div.lm-progress__fill', { style: { width: `${(ep.progress * 100).toFixed(1)}%` } })) : null),
        h('div.lm-episode__body', null,
          h('div.lm-episode__head', null,
            num ? h('span.lm-episode__num', null, num.replace(/^0/, '')) : null,
            h('a.lm-episode__title', { href: detailsHref(ep.id, 'Episode') }, ep.name),
            h('span.lm-episode__meta', null, [ep.played ? 'Watched' : null, left].filter(Boolean).join(' · '))),
          props.showOverview !== false && ep.overview ? h('p.lm-episode__overview', null, ep.overview) : null),
        h('button.lm-icon-btn.lm-episode__play', { type: 'button', 'aria-label': `Play ${ep.name}`, onclick: () => play(ep.id) }, icon('play')));
    }

    load(active);
  }
};
