// Spotlight: one item, image beside its spec sheet. Fetches the preview for video/audio spec lines.
export default {
  mount(el, ctx) {
    const { h, items, props, variant, imageAtom, specList, actions, api } = ctx;
    const item = items[0];
    if (!item) { el.remove(); return; }

    el.classList.add(`lm-spotlight--${variant || 'split'}`);
    const specs = specList([
      ['Year', item.year],
      ['Runtime', item.runtimeMinutes ? `${item.runtimeMinutes} min` : null],
      ['Rated', item.officialRating],
      ['Score', item.rating ? `${item.rating.toFixed(1)} / 10` : null]
    ]);

    el.append(
      h('div.lm-spotlight__media', { dataset: { id: item.id, type: item.type } },
        imageAtom(item, { kind: 'backdrop', type: 'Backdrop', maxWidth: 1280 }),
        h('span.lm-tag', null, props.label || 'Spotlight')),
      h('div.lm-spotlight__body', null,
        h('span.lm-eyebrow', null, item.genres?.join(' · ') || ''),
        h('h2.lm-spotlight__title', null, item.name),
        specs,
        item.overview ? h('p.lm-spotlight__overview', null, item.overview) : null,
        actions(item)));

    api.get(`Lamella/Preview/${item.id}`).then((p) => {
      if (p?.videoSpec) specs.append(h('dt', null, 'Video'), h('dd', null, p.videoSpec));
      if (p?.audioSpec) specs.append(h('dt', null, 'Audio'), h('dd', null, p.audioSpec));
    }).catch(() => {});
  }
};
