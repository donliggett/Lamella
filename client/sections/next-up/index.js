// Next up: landscape episode cards.
export default {
  mount(el, ctx) {
    const { h, items, props, sectionHeader, landscapeCard } = ctx;
    if (!items.length) { el.remove(); return; }
    el.append(sectionHeader({ title: props.title }),
      h('div.lm-row.lm-row--landscape', null, h('div.lm-row__track', null, items.map((i) => landscapeCard(i)))));
  }
};
