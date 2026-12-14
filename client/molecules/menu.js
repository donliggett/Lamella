// Small popover menu, anchored to a button. Items: { label, onSelect, checked?, disabled? } or null (skipped).
import { h } from '../core/dom.js';

let open = null;

export function openMenu(anchor, items, { label = 'Menu' } = {}) {
  closeMenu();
  const list = h('div.lm-menu', { role: 'menu', 'aria-label': label },
    items.filter(Boolean).map((it) => h('button.lm-menu__item', {
      type: 'button', role: 'menuitemradio', 'aria-checked': it.checked == null ? null : String(!!it.checked), disabled: it.disabled,
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); closeMenu(); it.onSelect?.(); }
    }, it.label)));
  document.body.append(list);
  const r = anchor.getBoundingClientRect();
  const w = list.offsetWidth;
  const hgt = list.offsetHeight;
  const below = r.bottom + hgt + 8 < innerHeight;
  list.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.right - w))}px`;
  list.style.top = `${below ? r.bottom + 6 : r.top - hgt - 6}px`;
  list.querySelector('button:not([disabled])')?.focus();
  const onDoc = (e) => { if (!list.contains(e.target) && e.target !== anchor) closeMenu(); };
  const onKey = (e) => { if (e.key === 'Escape') { closeMenu(); anchor.focus(); } };
  setTimeout(() => document.addEventListener('pointerdown', onDoc, true), 0);
  document.addEventListener('keydown', onKey, true);
  open = { list, off: () => { document.removeEventListener('pointerdown', onDoc, true); document.removeEventListener('keydown', onKey, true); } };
}

export function closeMenu() {
  if (!open) return;
  open.off();
  open.list.remove();
  open = null;
}
