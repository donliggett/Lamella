// Arrange: lets a user hide and reorder sections. Saved as a diff against the admin layout (spec §5.2).
import { api } from './api.js';
import { h, icon, pad2 } from './dom.js';

const names = {
  hero: 'Hero', spotlight: 'Spotlight', row: 'Row', grid: 'Grid', 'spec-shelf': 'Spec shelf',
  'genre-wall': 'Genre wall', continue: 'Continue watching', collections: 'Collections',
  browse: 'Browse', ranked: 'Ranked', studios: 'Studios', decades: 'Decades', 'next-up': 'Next up',
  mosaic: 'Mosaic', heading: 'Heading', 'details-hero': 'Details hero', 'details-info': 'Details sheet',
  cast: 'Cast', episodes: 'Episodes'
};

export function openArrange(root, page, { onSaved }) {
  const rows = page.sections.map((s) => ({ id: s.id, label: s.props?.title || names[s.component] || s.component, kind: names[s.component] || s.component, hidden: !!s.hidden }));
  const list = h('ol.lm-arrange__list');
  let dragId = null;

  const panel = h('div.lm-arrange', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Arrange sections' },
    h('div.lm-arrange__panel', null,
      h('header.lm-arrange__head', null,
        h('h2', null, 'Arrange'),
        h('p', null, 'Drag to reorder. Hidden sections stay available here.')),
      list,
      h('footer.lm-arrange__foot', null,
        h('button.lm-btn', { type: 'button', onclick: reset }, 'Reset to default'),
        h('span.lm-spacer'),
        h('button.lm-btn', { type: 'button', onclick: close }, 'Cancel'),
        h('button.lm-btn.lm-btn--primary', { type: 'button', onclick: save }, 'Save'))));

  draw();
  root.append(panel);
  panel.querySelector('button.lm-btn--primary').focus();
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function draw() {
    list.replaceChildren(...rows.map((r, i) => {
      const li = h('li.lm-arrange__row', { draggable: 'true', class: r.hidden ? 'is-hidden' : null, dataset: { id: r.id } },
        h('span.lm-arrange__handle', { 'aria-hidden': 'true' }, icon('drag')),
        h('span.lm-arrange__index', null, pad2(i + 1)),
        h('span.lm-arrange__label', null, r.label, h('small', null, r.kind)),
        h('button.lm-icon-btn', { type: 'button', 'aria-label': `Move ${r.label} up`, disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        h('button.lm-icon-btn', { type: 'button', 'aria-label': `Move ${r.label} down`, disabled: i === rows.length - 1, onclick: () => move(i, 1) }, '↓'),
        h('button.lm-icon-btn', { type: 'button', 'aria-pressed': String(!r.hidden), 'aria-label': r.hidden ? `Show ${r.label}` : `Hide ${r.label}`, onclick: () => { r.hidden = !r.hidden; draw(); } }, icon(r.hidden ? 'eyeOff' : 'eye')));
      li.addEventListener('dragstart', (e) => { dragId = r.id; e.dataTransfer.effectAllowed = 'move'; li.classList.add('is-dragging'); });
      li.addEventListener('dragend', () => { dragId = null; li.classList.remove('is-dragging'); });
      li.addEventListener('dragover', (e) => { e.preventDefault(); });
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = rows.findIndex((x) => x.id === dragId);
        if (from < 0 || from === i) return;
        const [item] = rows.splice(from, 1);
        rows.splice(i, 0, item);
        draw();
      });
      return li;
    }));
  }

  function move(i, delta) {
    const [item] = rows.splice(i, 1);
    rows.splice(i + delta, 0, item);
    draw();
  }

  async function save() {
    await api.put('Lamella/Me/Overrides', { scope: page.overrideScope || page.scope }, { order: rows.map((r) => r.id), hidden: rows.filter((r) => r.hidden).map((r) => r.id) });
    close();
    onSaved();
  }

  async function reset() {
    await api.del('Lamella/Me/Overrides', { scope: page.overrideScope || page.scope });
    close();
    onSaved();
  }

  function close() {
    panel.remove();
  }
}
