// Ranked: numbered top-N row; the numeral sits behind each poster.
export default {
  mount(el, ctx) {
    const { h, items, props, sectionHeader, posterCard } = ctx;
    if (!items.length) { el.remove(); return; }
    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-row', null, h('ol.lm-row__track.lm-ranked', null,
        items.slice(0, 20).map((item, i) => h('li.lm-ranked__item', null,
          h('span.lm-ranked__num', { 'aria-hidden': 'true' }, String(i + 1)),
          posterCard(item))))));
  }
};
