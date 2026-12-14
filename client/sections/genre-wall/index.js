// Genre wall: ruled grid of genres. With Browse on the page they filter it; otherwise they open the native genre list.
export default {
  mount(el, ctx) {
    const { h, items, props, page, bus, sectionHeader, api } = ctx;
    if (!items.length) { el.remove(); return; }
    const cols = Math.min(8, Math.max(2, Number(props.columns) || 6));
    const href = (g) => `#/list?genreId=${g.id}${page.libraryId ? `&parentId=${page.libraryId}` : ''}&serverId=${api.serverId()}`;
    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-genres', { style: { '--lm-cols': String(cols) } },
        items.map((g) => h('a.lm-genre', {
          href: href(g),
          onclick: (e) => { if (bus.has('browse')) { e.preventDefault(); bus.emit('filter', { genre: g.name }); } }
        },
        h('span.lm-genre__count', null, g.count != null ? String(g.count) : ''),
        h('span.lm-genre__name', null, g.name),
        // Music genres get an instant mix.
        page.collectionType === 'music' ? h('button.lm-genre__mix', {
          type: 'button', 'aria-label': `Play a ${g.name} mix`, title: 'Play mix',
          onclick: (e) => { e.preventDefault(); e.stopPropagation(); ctx.player.mix(g.id); }
        }, ctx.icon('mix')) : null))));
  }
};
