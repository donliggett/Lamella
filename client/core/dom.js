// Minimal DOM helpers. Text is always set as text (never innerHTML) so item data can't inject markup.

/**
 * h('div.lm-card', { onclick, dataset: { id } }, child, 'text', [more])
 * Tag may carry classes: 'button.lm-btn.lm-btn--primary'.
 */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Inline SVG from a trusted string (icons shipped with Lamella only). */
export function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export const icons = {
  play: '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M0 0L12 7L0 14Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 10 12" aria-hidden="true" fill="currentColor"><rect width="3" height="12"/><rect x="7" width="3" height="12"/></svg>',
  stop: '<svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><rect width="12" height="12" rx="1"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8a5 5 0 0 1 0 8"/></svg>',
  drag: '<svg viewBox="0 0 10 16" aria-hidden="true" fill="currentColor"><circle cx="2" cy="2" r="1.5"/><circle cx="8" cy="2" r="1.5"/><circle cx="2" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="2" cy="14" r="1.5"/><circle cx="8" cy="14" r="1.5"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.8M6.2 6.2C3.6 8 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1.1"/></svg>',
  prev: '<svg viewBox="0 0 14 14" aria-hidden="true" fill="currentColor"><rect width="2" height="14"/><path d="M14 0L3 7l11 7z"/></svg>',
  next: '<svg viewBox="0 0 14 14" aria-hidden="true" fill="currentColor"><rect x="12" width="2" height="14"/><path d="M0 0l11 7L0 14z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h4c4 0 6 12 10 12h4M3 18h4c1.6 0 2.8-1.9 4-4.3M14 9.3C15 7.6 16 6 17 6h4M18 3l3 3-3 3M18 15l3 3-3 3"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
  queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h7M17 14v6l4-3z"/></svg>',
  lyrics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
  mix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4a8 8 0 0 1 8 8"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg>',
  collapse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  mark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 113.33 113.33" aria-hidden="true"><path fill="currentColor" d="M0,0h18.67c0,3.46,0,7.04,0,10.73C12.44,11,6.22,11.78,0,13.33,0,8.89,0,4.44,0,0Z"/><path fill="currentColor" d="M0,25c22-9.08,44-2.3,66,1.87v13.9C44,35.34,22,26.52,0,38.33,0,33.89,0,29.44,0,25Z"/><path style="fill:var(--lm-accent, currentColor)" d="M0,50c37.78-22.35,75.56,22.35,113.33,0v13.33C75.56,85.69,37.78,40.98,0,63.33,0,58.89,0,54.44,0,50Z"/><path fill="currentColor" d="M0,75c22-11.82,44-2.99,66,2.44v12.77C44,86.04,22,79.26,0,88.33,0,83.89,0,79.44,0,75Z"/><path fill="currentColor" d="M0,100c6.22-1.55,12.44-2.33,18.67-2.6,0,5.2,0,10.51,0,15.94-6.22,0-12.44,0-18.67,0C0,108.89,0,104.44,0,100Z"/></svg>'
};

export const icon = (name) => svg(icons[name]);

/** Run fn when el first comes near the viewport. */
export function whenVisible(el, fn, rootMargin = '300px') {
  if (!('IntersectionObserver' in window)) return fn();
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      fn();
    }
  }, { rootMargin });
  io.observe(el);
}

export const pad2 = (n) => String(n).padStart(2, '0');
