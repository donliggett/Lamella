// Grid: wrapping grid of poster cards.
export default {
  mount(el, ctx) {
    const { h, items, props, index, sectionHeader, posterCard } = ctx;
    if (!items.length) { el.remove(); return; }
    el.append(
      sectionHeader({ index, title: props.title, aside: `${items.length}` }),
      h('div.lm-grid', { class: `lm-grid--${props.density || 'airy'}` }, items.map((i) => posterCard(i))));
  }
};
