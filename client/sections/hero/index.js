// Hero: rotating feature. Pauses while hovered/focused or when the tab is hidden.
export default {
  mount(el, ctx) {
    const { h, items, props, variant } = ctx;
    if (!items.length) { el.remove(); return; }

    el.classList.add(`lm-hero--${variant || 'normal'}`);
    const slides = items.map((item, i) => slide(ctx, item, i));
    const dots = h('div.lm-hero__dots', { role: 'tablist', 'aria-label': 'Featured' },
      items.map((item, i) => h('button.lm-hero__dot', { type: 'button', role: 'tab', 'aria-label': item.name, onclick: () => show(i, true) })));
    const stage = h('div.lm-hero__stage', null, slides);
    el.append(stage, h('div.lm-hero__index', null,
      h('span.lm-hero__count', null), dots));

    let at = 0;
    let timer = null;
    let paused = false;
    const seconds = Math.max(3, Number(props.interval) || 8);

    function show(i, user) {
      at = (i + items.length) % items.length;
      slides.forEach((s, n) => s.classList.toggle('is-active', n === at));
      dots.querySelectorAll('button').forEach((d, n) => d.setAttribute('aria-selected', String(n === at)));
      el.querySelector('.lm-hero__count').textContent = `${String(at + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
      if (user) restart();
    }

    function restart() {
      clearInterval(timer);
      if (items.length > 1) timer = setInterval(() => { if (!paused && !document.hidden) show(at + 1); }, seconds * 1000);
    }

    const pause = () => { paused = true; };
    const resume = () => { paused = false; };
    el.addEventListener('pointerenter', pause);
    el.addEventListener('pointerleave', resume);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', resume);

    show(0);
    restart();
    return () => clearInterval(timer);
  }
};

function slide(ctx, item, i) {
  const { h, imageAtom, metaLine, actions, props } = ctx;
  const logo = item.imageTags?.Logo
    ? h('img.lm-hero__logo', { src: ctx.imageUrl(item, 'Logo', 600), alt: item.name })
    : null;
  return h('article.lm-hero__slide', { 'aria-roledescription': 'slide', 'aria-label': item.name, dataset: { id: item.id, type: item.type } },
    imageAtom(item, { kind: 'backdrop', type: 'Backdrop', maxWidth: 1920 }),
    h('div.lm-hero__scrim'),
    h('div.lm-hero__body', null,
      h('span.lm-eyebrow', null, item.seriesName || (i === 0 ? 'Featured' : 'Also new')),
      logo || h('h2.lm-hero__title', null, item.name),
      logo ? h('span.lm-visually-hidden', null, item.name) : null,
      metaLine(item),
      props.showOverview !== false && item.overview ? h('p.lm-hero__overview', null, item.overview) : null,
      actions(item)));
}
