// Heading: static text; no data.
export default {
  mount(el, ctx) {
    const { h, props } = ctx;
    if (!props.title && !props.text) { el.remove(); return; }
    el.classList.toggle('lm-heading--center', props.align === 'center');
    el.append(
      props.eyebrow ? h('span.lm-eyebrow', null, props.eyebrow) : null,
      props.title ? h('h2.lm-heading__title', null, props.title) : null,
      props.text ? h('p.lm-heading__text', null, props.text) : null);
  }
};
