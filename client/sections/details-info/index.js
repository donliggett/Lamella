// Details sheet: who made it, when, what's in the file, where to read more.
export default {
  mount(el, ctx) {
    const { h, item, props, sectionHeader } = ctx;
    if (!item) { el.remove(); return; }
    const date = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : null);
    const join = (a) => (a && a.length ? a.join(', ') : null);
    const size = item.size ? (item.size >= 1e9 ? `${(item.size / 1e9).toFixed(1)} GB` : `${Math.round(item.size / 1e6)} MB`) : null;

    const credits = [
      ['Director', join(item.directors)],
      ['Writers', join(item.writers)],
      ['Genres', join(item.genres)],
      ['Studio', join(item.studios?.slice(0, 3))],
      [item.kind === 'series' ? 'Premiered' : 'Released', date(item.premiere)],
      ['Status', item.status]
    ];
    const media = props.showMedia === false ? [] : [
      ['Video', item.video],
      ['Audio', join(item.audio)],
      ['Subtitles', join(item.subtitles)],
      ['File', [item.container?.toUpperCase(), size].filter(Boolean).join(' · ') || null]
    ];
    const rows = [...credits, ...media].filter(([, v]) => v);
    if (!rows.length && !(props.showOverview && item.overview)) { el.remove(); return; }

    const sheet = h('dl.lm-sheet', null, rows.map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    const links = item.links?.length
      ? h('div.lm-sheet__links', null, item.links.map((l) => h('a.lm-link', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, `${l.name} ↗`)))
      : null;

    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-info', { class: props.showOverview && item.overview ? 'lm-info--two' : null },
        props.showOverview && item.overview ? h('p.lm-info__overview', null, item.overview) : null,
        h('div.lm-info__sheet', null, sheet, links)));
  }
};
