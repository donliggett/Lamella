// Row: horizontal strip of poster or landscape cards with scroll buttons.
export default {
  mount(el, ctx) {
    const { h, items, props, index, sectionHeader, posterCard, landscapeCard } = ctx;
    if (!items.length) { el.remove(); return; }

    const make = props.cards === 'landscape' ? landscapeCard : posterCard;
    const track = h('div.lm-row__track', null, items.map((i) => make(i)));
    const step = (dir) => () => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' });

    el.append(
      sectionHeader({ index, title: props.title, aside: h('span.lm-row__nav', null,
        h('button.lm-icon-btn', { type: 'button', 'aria-label': 'Scroll left', onclick: step(-1) }, '←'),
        h('button.lm-icon-btn', { type: 'button', 'aria-label': 'Scroll right', onclick: step(1) }, '→')) }),
      h('div.lm-row', { class: props.cards === 'landscape' ? 'lm-row--landscape' : null }, track));
  }
};
