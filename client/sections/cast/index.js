// Cast: a row of people (photo, name, role). Person pages stay native.
export default {
  mount(el, ctx) {
    const { h, items, props, sectionHeader, imageAtom, nativeDetailsHref } = ctx;
    if (!items.length) { el.remove(); return; }
    const round = props.shape === 'round';
    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-row', null, h('div.lm-row__track.lm-cast', { class: round ? 'lm-cast--round' : null },
        items.map((p) => h('a.lm-person', { href: /^[0-9a-f]{32}$/.test(p.id) ? nativeDetailsHref(p.id) : null },
          h('div.lm-person__media', null, imageAtom(p, { kind: 'portrait', maxWidth: 240 })),
          h('span.lm-person__name', null, p.name),
          p.subtitle ? h('span.lm-person__role', null, p.subtitle) : null)))));
  }
};
