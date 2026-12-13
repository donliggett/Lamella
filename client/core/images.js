// Image atoms + theme treatments (§7.1). A treatment only changes how pixels are drawn,
// never the atom's box, so themes can swap it freely.
import { api } from './api.js';
import { h } from './dom.js';

let treatments = {};

/** Called once by the host with the active theme's treatments map. */
export function setTreatments(map) {
  treatments = map || {};
}

/** URL for an item image, preferring tags so the browser can cache aggressively. */
export function imageUrl(item, type = 'Primary', maxWidth = 480) {
  const tags = item.imageTags || {};
  let id = item.id;
  let tag = tags[type];
  if (type === 'Backdrop' && !tag && item.backdropItemId) {
    id = item.backdropItemId;
    tag = undefined;
  } else if (!tag && type !== 'Backdrop') {
    return null;
  }
  const params = { maxWidth, quality: 90 };
  if (tag) params.tag = tag;
  return api.url(`Items/${id}/Images/${type}`, params);
}

/**
 * An image atom. `kind` is the atom role (poster | backdrop | still | logo) and selects the
 * theme's treatment; `type` is the Jellyfin image type to request.
 */
export function imageAtom(item, { kind = 'poster', type = 'Primary', maxWidth = 480, alt = '' } = {}) {
  const url = imageUrl(item, type, maxWidth);
  const t = treatments[kind] || { type: 'none' };
  const el = h('div.lm-img', {
    class: `lm-img--${kind}`,
    dataset: { treatment: t.type || 'none' },
    style: t.cell ? { '--lm-cell': `${t.cell}px` } : null
  });
  if (t.fade != null) el.style.setProperty('--lm-fade', String(t.fade));
  if (url) {
    const img = h('img', { src: url, alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', () => img.remove(), { once: true });
    el.append(img);
  } else {
    el.classList.add('lm-img--empty');
    el.append(h('span.lm-img__label', null, item.name || ''));
  }
  return el;
}
