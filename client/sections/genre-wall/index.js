// Genre wall: ruled grid of genres linking to the native genre list.
export default {
  mount(el, ctx) {
    const { h, items, props, index, page, sectionHeader, api } = ctx;
    if (!items.length) { el.remove(); return; }
    const cols = Math.min(8, Math.max(2, Number(props.columns) || 6));
    const href = (g) => `#/list?genreId=${g.id}${page.libraryId ? `&parentId=${page.libraryId}` : ''}&serverId=${api.serverId()}`;
    el.append(
      sectionHeader({ index, title: props.title }),
      h('div.lm-genres', { style: { '--lm-cols': String(cols) } },
        items.map((g) => h('a.lm-genre', { href: href(g) },
          h('span.lm-genre__count', null, g.count != null ? String(g.count) : ''),
          h('span.lm-genre__name', null, g.name)))));
  }
};
