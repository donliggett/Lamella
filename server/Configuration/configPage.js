// Lamella dashboard editor (Dashboard › Plugins › Lamella).
// Loaded by jellyfin-web as the page controller (data-controller="__plugin/LamellaEditorJs").
// Everything here is generated from component manifests; nothing is hand-wired per component.

const PLUGIN_ID = '3c5ad408-9a6f-458f-bd21-006c20de0638';
const TYPES = [
  ['movies', 'Movies'], ['tvshows', 'TV shows'], ['music', 'Music'], ['books', 'Books'],
  ['homevideos', 'Home videos'], ['musicvideos', 'Music videos'], ['mixed', 'Mixed']
];
const DETAILS = [['movie', 'Film'], ['series', 'Series'], ['season', 'Season'], ['episode', 'Episode'], ['boxset', 'Collection'], ['video', 'Video']];
const SORTS = ['SortName', 'DateCreated', 'CommunityRating', 'Random', 'PremiereDate', 'ProductionYear', 'Runtime', 'PlayCount', 'DatePlayed'];

function api(method, path, params, body) {
  const url = ApiClient.getUrl(path, params);
  return fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      Authorization: `MediaBrowser Client="Lamella", Token="${ApiClient.accessToken()}"`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  }).then(async (r) => {
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${await r.text()}`);
    return r.status === 204 ? null : r.json();
  });
}

function el(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const n = document.createElement(name);
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k === 'value') n.value = v;
    else if (k === 'checked') n.checked = !!v;
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

const toast = (msg) => (window.Dashboard?.alert ? Dashboard.alert(msg) : alert(msg));

export default function LamellaEditor(view) {
  const $ = (ref) => view.querySelector(`[data-ref="${ref}"]`);
  const state = { components: [], libraries: [], scope: 'home', ct: null, layout: null, meta: null, open: null, dirty: false, started: false };

  view.querySelectorAll('.lmx-tab').forEach((t) => t.addEventListener('click', () => {
    view.querySelectorAll('.lmx-tab').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    view.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== t.dataset.tab; });
  }));
  view.querySelector('[data-act="save"]').addEventListener('click', () => save(false));
  view.querySelector('[data-act="preview"]').addEventListener('click', preview);
  view.querySelector('[data-act="reset"]').addEventListener('click', reset);
  $('settings').addEventListener('submit', saveSettings);

  view.addEventListener('viewshow', start);
  start();

  async function start() {
    if (state.started) return;
    state.started = true;
    Dashboard.showLoadingMsg();
    try {
      const [comps, themes, folders, cfg] = await Promise.all([
        api('GET', 'Lamella/Components'),
        api('GET', 'Lamella/Themes'),
        ApiClient.getJSON(ApiClient.getUrl('Library/VirtualFolders')),
        ApiClient.getPluginConfiguration(PLUGIN_ID)
      ]);
      state.components = comps.components;
      state.customRoot = comps.customRoot;
      state.themes = themes.themes;
      state.themesRoot = themes.customRoot;
      state.libraries = (folders || []).map((f) => ({ id: (f.ItemId || '').replace(/-/g, ''), name: f.Name, ct: (f.CollectionType || 'mixed').toLowerCase() }));
      state.config = cfg;
      drawScopes();
      drawComponents();
      fillSettings();
      await loadScope('home', null);
    } catch (err) {
      console.error(err);
      toast('Lamella could not load: ' + err.message);
    } finally {
      Dashboard.hideLoadingMsg();
    }
  }

  // ---- scopes ------------------------------------------------------------------

  function drawScopes() {
    const btn = (scope, label, note, ct) => el('button.lmx-scope', {
      type: 'button', 'aria-current': String(scope === state.scope),
      onclick: () => confirmLeave() && loadScope(scope, ct)
    }, label, note ? el('small', null, note) : null);

    $('scopes').replaceChildren(
      el('h4', null, 'Page'), btn('home', 'Home'),
      el('h4', null, 'Library type'), ...TYPES.map(([k, label]) => btn(`type:${k}`, label, null, k)),
      el('h4', null, 'Specific library'),
      ...state.libraries.map((l) => btn(`lib:${l.id}`, l.name, l.ct, l.ct)),
      el('h4', null, 'Details page'), ...DETAILS.map(([k, label]) => btn(`details:${k}`, label)));
  }

  async function loadScope(scope, ct) {
    state.scope = scope;
    state.ct = ct;
    state.open = null;
    const res = await api('GET', 'Lamella/Layouts', { scope, ...(ct ? { collectionType: ct } : {}) });
    state.meta = res;
    state.layout = res.layout;
    state.dirty = false;
    drawScopes();
    drawLayout();
  }

  function fitsKey() {
    if (state.scope === 'home') return 'home';
    if (state.scope.startsWith('type:')) return state.scope.slice(5);
    if (state.scope.startsWith('details:')) return 'details';
    return state.ct || 'mixed';
  }

  // ---- layout editor -----------------------------------------------------------

  const manifestOf = (id) => state.components.find((c) => c.manifest.id === id && c.valid)?.manifest;

  function drawLayout() {
    const m = state.meta;
    $('status').replaceChildren(...[
      el('span', null, m.stored ? 'Own layout' : `Inherits from ${m.inheritsFrom.replace(':', '/')} — saving creates an own layout`),
      m.usersWithChanges ? el('span', null, `${m.usersWithChanges} user${m.usersWithChanges === 1 ? ' has' : 's have'} personal order/hidden sections`) : null,
      state.dirty ? el('strong', null, 'Unsaved changes') : null
    ].filter(Boolean));

    let dragFrom = null;
    $('list').replaceChildren(...state.layout.sections.map((s, i) => {
      const man = manifestOf(s.component);
      const card = el('li.lmx-card', { draggable: 'true', class: `lmx-card${s.enabled === false ? ' is-off' : ''}` },
        el('div.lmx-row', null,
          el('span.lmx-handle', { 'aria-hidden': 'true', title: 'Drag to reorder' }, '⋮⋮'),
          el('span.lmx-n', null, String(i + 1).padStart(2, '0')),
          el('span.lmx-main', null,
            el('span.lmx-name', null, man?.name || `${s.component} (missing)`,
              s.variant || man?.variants?.[0] ? el('span.lmx-chip', null, s.variant || man.variants[0]) : null),
            el('span.lmx-sum', null, summary(s, man))),
          el('button.lmx-btn.lmx-btn--icon', { type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
          el('button.lmx-btn.lmx-btn--icon', { type: 'button', 'aria-label': 'Move down', disabled: i === state.layout.sections.length - 1, onclick: () => move(i, 1) }, '↓'),
          el('label.lmx-check', { title: 'Enabled' }, el('input', { type: 'checkbox', checked: s.enabled !== false, onchange: (e) => { s.enabled = e.target.checked; touch(); } }), 'On'),
          el('button.lmx-btn', { type: 'button', 'aria-expanded': String(state.open === s.id), onclick: () => { state.open = state.open === s.id ? null : s.id; drawLayout(); } }, state.open === s.id ? 'Close' : 'Edit'),
          el('button.lmx-btn.lmx-btn--icon', { type: 'button', 'aria-label': 'Remove section', onclick: () => { state.layout.sections.splice(i, 1); touch(); } }, '✕')),
        state.open === s.id && man ? form(s, man) : null);

      card.addEventListener('dragstart', (e) => { dragFrom = i; card.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; });
      card.addEventListener('dragend', () => card.classList.remove('is-drag'));
      card.addEventListener('dragover', (e) => e.preventDefault());
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        if (dragFrom == null || dragFrom === i) return;
        const [x] = state.layout.sections.splice(dragFrom, 1);
        state.layout.sections.splice(i, 0, x);
        touch();
      });
      return card;
    }));

    drawPalette();
  }

  function summary(s, man) {
    const d = { ...(man?.data?.default || {}), ...(s.data || {}) };
    const parts = [s.props?.title ?? man?.props?.title?.default, d.source, d.sort, d.order, d.limit && `limit ${d.limit}`, d.genre, d.unplayed && 'unplayed', d.favorites && 'favorites'];
    return parts.filter(Boolean).join(' · ');
  }

  function form(s, man) {
    s.props = s.props || {};
    const f = el('div.lmx-form');
    f.append(el('h5', null, 'Settings'));

    if (man.variants?.length > 1) {
      f.append(select('Variant', man.variants, s.variant || man.variants[0], (v) => { s.variant = v; }));
    }

    for (const [key, spec] of Object.entries(man.props || {})) {
      const value = s.props[key] ?? spec.default;
      const label = spec.label || key;
      const set = (v) => { s.props[key] = v; };
      if (spec.type === 'bool') f.append(check(label, !!value, set));
      else if (spec.type === 'enum') f.append(select(label, spec.options || [], value, set));
      else if (spec.type === 'int' || spec.type === 'range') f.append(input(label, 'number', value, (v) => set(v === '' ? undefined : Number(v)), spec));
      else if (spec.type === 'color') f.append(input(label, 'color', value || '#ffffff', set));
      else f.append(input(label, 'text', value ?? '', set));
    }

    const sources = man.data?.sources || [];
    if (sources.length) {
      s.data = s.data || {};
      const d = s.data;
      const def = man.data.default || {};
      f.append(el('h5', null, 'Data'));
      f.append(select('Source', sources, d.source || def.source, (v) => { d.source = v; }));
      f.append(select('Sort', ['', ...SORTS], d.sort ?? def.sort ?? '', (v) => { d.sort = v || undefined; }));
      f.append(select('Order', ['', 'asc', 'desc'], d.order ?? def.order ?? '', (v) => { d.order = v || undefined; }));
      f.append(input('Limit', 'number', d.limit ?? def.limit ?? '', (v) => { d.limit = v === '' ? undefined : Number(v); }, { min: 1, max: 100 }));
      f.append(input('Item types (comma-separated)', 'text', (d.itemTypes || def.itemTypes || []).join(', '), (v) => { d.itemTypes = v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined; }));
      f.append(input('Genre', 'text', d.genre ?? def.genre ?? '', (v) => { d.genre = v || undefined; }));
      f.append(check('Unplayed only', d.unplayed ?? def.unplayed ?? false, (v) => { d.unplayed = v || undefined; }));
      f.append(check('Favorites only', d.favorites ?? def.favorites ?? false, (v) => { d.favorites = v || undefined; }));
    }

    const c = state.components.find((x) => x.manifest.id === man.id);
    f.append(el('span.lmx-foot', null, `Form generated from ${c?.origin === 'custom' ? 'custom' : 'built-in'} component "${man.id}" · instance ${s.id || '(new)'}`));
    return f;
  }

  function select(label, options, value, onchange) {
    return el('label.lmx-field', null, label,
      el('select', { onchange: (e) => { onchange(e.target.value); touch(true); } },
        options.map((o) => el('option', { value: o, ...(String(o) === String(value) ? { selected: true } : {}) }, o === '' ? '(default)' : o))));
  }

  function input(label, type, value, onchange, spec = {}) {
    return el('label.lmx-field', null, label,
      el('input', { type, value: value ?? '', min: spec.min, max: spec.max, onchange: (e) => { onchange(e.target.value); touch(true); } }));
  }

  function check(label, value, onchange) {
    return el('label.lmx-check', null, el('input', { type: 'checkbox', checked: value, onchange: (e) => { onchange(e.target.checked); touch(true); } }), label);
  }

  function move(i, d) {
    const [x] = state.layout.sections.splice(i, 1);
    state.layout.sections.splice(i + d, 0, x);
    touch();
  }

  function touch(quiet) {
    state.dirty = true;
    if (quiet) {
      // Keep the open form (and focus) in place; just refresh the summaries.
      view.querySelectorAll('.lmx-card').forEach((card, i) => {
        const s = state.layout.sections[i];
        const sum = card.querySelector('.lmx-sum');
        if (s && sum) sum.textContent = summary(s, manifestOf(s.component));
      });
      return;
    }
    drawLayout();
  }

  function drawPalette() {
    const key = fitsKey();
    const tiles = state.components
      .filter((c) => c.manifest.kind === 'contained')
      .filter((c) => !c.valid || (c.manifest.fits || []).includes(key))
      .map((c) => c.valid
        ? el('button.lmx-tile', { type: 'button', title: c.manifest.description || '', onclick: () => add(c.manifest) },
          el('span', null, '+ ' + c.manifest.name), el('small', null, c.origin === 'custom' ? 'custom' : c.manifest.id))
        : el('div.lmx-tile.is-bad', { title: c.errors.join('\n') }, el('span', null, c.manifest.name || c.manifest.id), el('small.lmx-err', null, '⚠ invalid manifest')));
    $('palette').replaceChildren(...(tiles.length ? tiles : [el('p.lmx-sub', null, 'No components fit this scope.')]));
  }

  function add(man) {
    const s = { id: '', component: man.id, enabled: true, props: {}, data: null };
    state.layout.sections.push(s);
    state.open = null;
    touch();
  }

  async function save(draft) {
    const body = { scope: state.scope, sections: state.layout.sections };
    await api('PUT', 'Lamella/Layouts', { scope: state.scope, ...(draft ? { draft: 'true' } : {}) }, body);
    if (!draft) {
      await loadScope(state.scope, state.ct);
      $('status').prepend(el('strong', null, 'Saved ✓'));
    }
  }

  async function preview() {
    const target = await previewRoute().catch(() => null);
    if (!target) {
      toast(state.scope.startsWith('details:') ? 'There is no item of this kind to preview with.' : 'There is no library of this type to preview with.');
      return;
    }
    try {
      await save(true);
      window.open(location.pathname + location.search + target, '_blank', 'noopener');
    } catch (err) {
      toast('Preview failed: ' + err.message);
    }
  }

  async function previewRoute() {
    if (state.scope === 'home') return '#/lamella/home?draft=1';
    if (state.scope.startsWith('details:')) {
      // Preview on the first item of that kind the admin can see.
      const kind = { movie: 'Movie', series: 'Series', season: 'Season', episode: 'Episode', boxset: 'BoxSet', video: 'Video' }[state.scope.slice(8)];
      const res = await api('GET', 'Items', { userId: ApiClient.getCurrentUserId(), includeItemTypes: kind, recursive: 'true', limit: '1', sortBy: 'Random' });
      const id = res.Items?.[0]?.Id;
      return id ? `#/lamella/details?id=${id.replace(/-/g, '')}&draft=1` : null;
    }
    if (state.scope.startsWith('lib:')) return `#/lamella/library?id=${state.scope.slice(4)}&draft=1`;
    const lib = state.libraries.find((l) => l.ct === state.scope.slice(5));
    return lib ? `#/lamella/library?id=${lib.id}&draft=1` : null;
  }

  async function reset() {
    if (!confirm('Remove this scope\'s own layout? It will inherit again.')) return;
    await api('DELETE', 'Lamella/Layouts', { scope: state.scope });
    await loadScope(state.scope, state.ct);
  }

  function confirmLeave() {
    return !state.dirty || confirm('Discard unsaved layout changes?');
  }

  // ---- components tab ----------------------------------------------------------

  function drawComponents() {
    $('components').replaceChildren(
      el('li', null, el('p.lmx-sub', null, 'Custom components folder: ', el('code', null, state.customRoot || '(unknown)'))),
      ...state.components.map((c) => el('li.lmx-card', null,
        el('div.lmx-row', null,
          el('span.lmx-main', null,
            el('span.lmx-name', null, c.manifest.name || c.manifest.id, el('span.lmx-chip', null, c.manifest.kind), el('span.lmx-chip', null, c.origin)),
            el('span.lmx-sum', null, c.valid ? (c.manifest.description || '') + ' — fits: ' + ((c.manifest.fits || []).join(', ') || 'everywhere') : c.errors.join(' · ')))))),
      el('li', null, el('p.lmx-sub', null, 'Custom themes folder: ', el('code', null, state.themesRoot || '(unknown)'))),
      ...state.themes.map((t) => el('li.lmx-card', null,
        el('div.lmx-row', null,
          el('span.lmx-main', null,
            el('span.lmx-name', null, t.name, el('span.lmx-chip', null, 'theme'), el('span.lmx-chip', null, t.origin)),
            el('span.lmx-sum', null, t.valid ? (t.description || '') : t.errors.join(' · ')))))));
  }

  // ---- settings tab ------------------------------------------------------------

  function fillSettings() {
    // Theme choices come from the server: built-in themes plus valid custom ones.
    const themes = state.themes.filter((t) => t.valid);
    const current = state.config.Theme || 'mono';
    const options = themes.map((t) => el('option', { value: t.id }, t.origin === 'custom' ? `${t.name} (custom)` : t.name));
    if (!themes.some((t) => t.id === current)) options.push(el('option', { value: current }, `${current} (missing — Mono is used)`));
    $('theme').replaceChildren(...options);

    const f = $('settings');
    for (const input of f.querySelectorAll('[name]')) {
      const v = state.config[input.name];
      if (input.type === 'checkbox') input.checked = !!v;
      else input.value = v ?? '';
    }
    const classic = new Set(state.config.ClassicTypes || []);
    $('classic').replaceChildren(...TYPES.map(([k, label]) =>
      el('label.lmx-check', null, el('input', { type: 'checkbox', 'data-classic': k, checked: classic.has(k) }), label)));
  }

  async function saveSettings(e) {
    e.preventDefault();
    Dashboard.showLoadingMsg();
    try {
      const cfg = await ApiClient.getPluginConfiguration(PLUGIN_ID);
      for (const input of $('settings').querySelectorAll('[name]')) {
        if (input.type === 'checkbox') cfg[input.name] = input.checked;
        else if (input.type === 'number') cfg[input.name] = parseInt(input.value, 10) || 0;
        else cfg[input.name] = input.value;
      }
      cfg.ClassicTypes = [...$('classic').querySelectorAll('[data-classic]')].filter((x) => x.checked).map((x) => x.dataset.classic);
      const result = await ApiClient.updatePluginConfiguration(PLUGIN_ID, cfg);
      state.config = cfg;
      Dashboard.processPluginConfigurationUpdateResult(result);
    } catch (err) {
      toast('Settings were not saved: ' + err.message);
    } finally {
      Dashboard.hideLoadingMsg();
    }
  }
}
