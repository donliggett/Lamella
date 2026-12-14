// Studios: logo (or name) tiles. With Browse on the page they filter it; otherwise they open the library filtered.
export default {
  mount(el, ctx) {
    const { h, items, props, page, bus, routes, imageUrl, sectionHeader } = ctx;
    if (!items.length) { el.remove(); return; }
    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-studios', null, items.map((s) => {
        const logo = s.imageTags?.Thumb ? imageUrl(s, 'Thumb', 360) : s.imageTags?.Primary ? imageUrl(s, 'Primary', 360) : null;
        return h('a.lm-studio', {
          href: `${routes.lamellaLibrary(page.libraryId)}&studio=${encodeURIComponent(s.name)}`,
          onclick: (e) => { if (bus.has('browse')) { e.preventDefault(); bus.emit('filter', { studio: s.name }); } }
        },
        logo ? h('img.lm-studio__logo', { src: logo, alt: s.name, loading: 'lazy' }) : h('span.lm-studio__name', null, s.name),
        h('span.lm-studio__count', null, s.count != null ? String(s.count) : ''));
      })));
  }
};
