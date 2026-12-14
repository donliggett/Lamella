// Collections: box sets as ruled tiles (or posters).
export default {
  mount(el, ctx) {
    const { h, items, props, index, variant, sectionHeader, posterCard, detailsHref } = ctx;
    if (!items.length) { el.remove(); return; }
    const body = variant === 'posters'
      ? h('div.lm-row', null, h('div.lm-row__track', null, items.map((i) => posterCard(i))))
      : h('div.lm-tiles', null, items.map((c) => h('a.lm-tile', { href: detailsHref(c.id, c.type), dataset: { id: c.id, type: c.type } },
        h('span.lm-tile__name', null, c.name),
        h('span.lm-tile__meta', null, c.year ? String(c.year) : 'Collection'))));
    el.append(sectionHeader({ index, title: props.title }), body);
  }
};
