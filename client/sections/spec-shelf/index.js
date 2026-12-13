// Spec shelf: posters with a spec line. The badges enhancer appends format details to each card.
export default {
  mount(el, ctx) {
    const { h, items, props, index, variant, sectionHeader, posterCard } = ctx;
    if (!items.length) { el.remove(); return; }
    const cards = items.map((i) => posterCard(i, { spec: true }));
    el.append(
      sectionHeader({ index, title: props.title }),
      variant === 'grid'
        ? h('div.lm-grid', { class: `lm-grid--${props.density || 'dense'}` }, cards)
        : h('div.lm-row', null, h('div.lm-row__track', { class: `lm-row__track--${props.density || 'dense'}` }, cards)));
  }
};
