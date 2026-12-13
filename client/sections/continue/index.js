// Continue watching: landscape cards with progress and time left. Hides itself when empty.
export default {
  mount(el, ctx) {
    const { h, items, props, index, sectionHeader, landscapeCard } = ctx;
    if (!items.length) { el.remove(); return; }
    el.append(
      sectionHeader({ index, title: props.title, aside: String(items.length) }),
      h('div.lm-row.lm-row--landscape', null, h('div.lm-row__track', null, items.map((i) => landscapeCard(i)))));
  }
};
