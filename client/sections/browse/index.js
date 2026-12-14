// Browse: the full library with sort, filters, A–Z and endless scrolling.
// Other sections filter it through the page bus: bus.emit('filter', { genre | studio | decade }).
const SORTS = [['SortName', 'Title'], ['DateCreated', 'Date added'], ['ProductionYear', 'Year'], ['CommunityRating', 'Rating'], ['Runtime', 'Runtime'], ['Random', 'Shuffle']];
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

export default {
  mount(el, ctx) {
    const { h, props, page, route, bus, api, getOnce, posterCard, sectionHeader } = ctx;
    if (!page.libraryId) { el.remove(); return; }

    const size = Math.min(100, Math.max(24, Number(props.pageSize) || 60));
    const state = {
      sort: props.sort || 'SortName', order: null, unplayed: false, favorites: false,
      genre: route.filter?.genre || '', studio: route.filter?.studio || '', decade: route.filter?.decade || '', letter: ''
    };
    let skip = 0; let total = 0; let busy = -1; let token = 0;

    const count = h('span.lm-browse__count');
    const sortSel = h('select.lm-select', { 'aria-label': 'Sort by', onchange: (e) => { state.sort = e.target.value; state.order = null; reload(); } },
      SORTS.map(([v, l]) => h('option', { value: v, selected: v === state.sort }, l)));
    const orderBtn = h('button.lm-icon-btn.lm-icon-btn--sm', { type: 'button', 'aria-label': 'Reverse order', onclick: () => { state.order = currentOrder() === 'asc' ? 'desc' : 'asc'; reload(); } }, '↕');
    const chip = (key, label) => h('button.lm-chip', { type: 'button', 'aria-pressed': 'false', onclick: (e) => { state[key] = !state[key]; e.currentTarget.setAttribute('aria-pressed', String(state[key])); reload(); } }, label);
    const genreSel = h('select.lm-select', { 'aria-label': 'Genre', onchange: (e) => { state.genre = e.target.value; reload(); } }, h('option', { value: '' }, 'All genres'));
    const decadeSel = h('select.lm-select', { 'aria-label': 'Decade', onchange: (e) => { state.decade = e.target.value; reload(); } },
      h('option', { value: '' }, 'Any year'),
      Array.from({ length: 11 }, (_, i) => 2020 - i * 10).map((d) => h('option', { value: String(d) }, `${d}s`)));
    const active = h('div.lm-browse__active');
    const alpha = props.alphabet !== false
      ? h('nav.lm-alpha', { 'aria-label': 'Jump to letter' }, LETTERS.map((l) =>
        h('button.lm-alpha__key', { type: 'button', dataset: { l }, onclick: () => { state.letter = state.letter === l ? '' : l; reload(); } }, l)))
      : null;
    const grid = h('div.lm-grid', { class: props.density === 'dense' ? 'lm-grid--dense' : null });
    const sentinel = h('div.lm-browse__more');

    el.append(
      sectionHeader({ title: props.title, aside: count }),
      h('div.lm-browse__bar', null, sortSel, orderBtn, genreSel, decadeSel, chip('unplayed', 'Unwatched'), chip('favorites', 'Favorites')),
      active, alpha, grid, sentinel);

    // Genre options from Jellyfin (names are what the filter uses).
    getOnce('Genres', { parentId: page.libraryId, userId: api.userId(), sortBy: 'SortName' })
      .then((r) => { genreSel.append(...(r.Items || []).map((g) => h('option', { value: g.Name }, g.Name))); genreSel.value = state.genre; })
      .catch(() => {});

    bus.on('filter', (f) => {
      if (f.genre != null) state.genre = f.genre;
      if (f.studio != null) state.studio = f.studio;
      if (f.decade != null) state.decade = String(f.decade);
      reload();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) more(); }, { rootMargin: '800px' });
    io.observe(sentinel);

    function currentOrder() {
      return state.order || (['SortName'].includes(state.sort) ? 'asc' : 'desc');
    }

    function drawActive() {
      genreSel.value = state.genre;
      decadeSel.value = state.decade;
      alpha?.querySelectorAll('.lm-alpha__key').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.l === state.letter)));
      const pills = [
        state.studio ? ['studio', state.studio] : null
      ].filter(Boolean);
      active.replaceChildren(...pills.map(([k, v]) => h('button.lm-chip', { type: 'button', 'aria-pressed': 'true', onclick: () => { state[k] = ''; reload(); } }, `${v} ✕`)));
    }

    function reload() {
      skip = 0; total = 0; token++;
      grid.replaceChildren();
      drawActive();
      more();
    }

    async function more() {
      const mine = token;
      if (busy === mine || (skip > 0 && skip >= total)) return;
      busy = mine;
      try {
        const res = await api.get('Lamella/Items', {
          parentId: page.libraryId, collectionType: page.collectionType || '', sort: state.sort, order: currentOrder(), skip, limit: size,
          ...(state.genre ? { genre: state.genre } : {}), ...(state.studio ? { studio: state.studio } : {}),
          ...(state.decade ? { decade: state.decade } : {}), ...(state.letter ? { startsWith: state.letter } : {}),
          ...(state.unplayed ? { unplayed: 'true' } : {}), ...(state.favorites ? { favorites: 'true' } : {})
        });
        if (mine !== token) return;
        total = res.total;
        skip += res.items.length;
        grid.append(...res.items.map((i) => posterCard(i)));
        count.textContent = `${total} title${total === 1 ? '' : 's'}`;
        if (!total) grid.replaceChildren(h('div.lm-status', null, 'Nothing matches these filters.'));
        if (res.items.length < size) skip = total;
      } catch (err) {
        console.warn('[Lamella] browse failed', err);
      } finally {
        if (busy === mine) busy = -1;
      }
      // Fill the screen when the first page is short of the sentinel.
      if (mine === token && skip < total && sentinel.getBoundingClientRect().top < innerHeight + 800) more();
    }

    reload();
    return () => io.disconnect();
  }
};
