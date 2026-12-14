// Decades: a strip of large decade numerals with counts.
export default {
  mount(el, ctx) {
    const { h, items, props, page, bus, routes, sectionHeader } = ctx;
    if (!items.length) { el.remove(); return; }
    const max = Math.max(...items.map((d) => d.count || 0), 1);
    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-decades', null, items.map((d) => h('a.lm-decade', {
        href: `${routes.lamellaLibrary(page.libraryId)}&decade=${d.year}`,
        style: { '--lm-share': String((d.count || 0) / max) },
        onclick: (e) => { if (bus.has('browse')) { e.preventDefault(); bus.emit('filter', { decade: d.year }); } }
      },
      h('span.lm-decade__name', null, `${String(d.year).slice(2)}s`),
      h('span.lm-decade__bar', { 'aria-hidden': 'true' }),
      h('span.lm-decade__count', null, `${d.count} · ${d.year}s`)))));
  }
};
