// Mosaic: tilted poster wall under a headline. Posters link to their items.
export default {
  mount(el, ctx) {
    const { h, items, props, imageAtom, detailsHref } = ctx;
    if (items.length < 6) { el.remove(); return; }
    const cols = 3;
    const lanes = Array.from({ length: cols }, (_, c) => items.filter((_, i) => i % cols === c));
    el.append(
      h('div.lm-mosaic__wall', { 'aria-hidden': 'true' }, lanes.map((lane) => h('div.lm-mosaic__lane', null,
        lane.map((it) => h('a.lm-mosaic__tile', { href: detailsHref(it.id, it.type), tabindex: '-1' }, imageAtom(it, { kind: 'poster', maxWidth: 300 })))))),
      h('div.lm-mosaic__scrim'),
      h('div.lm-mosaic__body', null,
        props.eyebrow ? h('span.lm-eyebrow', null, props.eyebrow) : null,
        h('h2.lm-mosaic__title', null, props.title || ''),
        props.text ? h('p.lm-mosaic__text', null, props.text) : null));
  }
};
