// Launch Radar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, filters, a per-protocol detail view with the model's own
// inputs, and the live-token set-aside. No network: every byte shown is in data.js.
// The farm plan shown here is the exact string array board.json carries for the row.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tier: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The page recomputes a row from the snapshot figures and the category peer multiple
  // the model published, so the detail view proves the board's number, not just shows it.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growthMult * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    ['q', 'category', 'chain', 'tier'].forEach(function (k) { if (params.get(k)) state[k] = params.get(k); });
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tier !== 'all') params.set('tier', state.tier);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.tier === 'watchlist' && !r.watchlist) return false;
      if (state.tier === 'early' && r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'cost') { av = a.est_cost_usd; bv = b.est_cost_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'dot' }), el('b', { text: 'Launch Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocols, frozen' }),
        el('span', { text: 'model ' + DATA.model_version })
      )
    );
  }

  function lede() {
    var totalImplied = DATA.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    return el('section', { class: 'lede' },
      el('h1', { text: 'Every pre-token protocol worth farming, ranked by what its launch would be worth' }),
      el('p', { text: 'The board ranks protocols whose DefiLlama record carries no token yet, priced by what comparable live protocols trade at per dollar of TVL. Wrapped, staked and bridged products of tokens that already trade are excluded, not ranked. Each row carries the steps to farm it, with costs.' }),
      el('div', { class: 'chips' },
        el('span', { class: 'chip hot' }, 'Watchlist covered ', el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('span', { class: 'chip' }, 'Protocols ranked ', el('b', { text: String(DATA.board_size) })),
        el('span', { class: 'chip' }, 'Early finds below $' + Math.round(DATA.floor_usd / 1e6) + 'M ', el('b', { text: String(DATA.early_size) })),
        el('span', { class: 'chip' }, 'Derivatives excluded ', el('b', { text: String(DATA.excluded_derivatives) })),
        el('span', { class: 'chip' }, 'Combined implied value ', el('b', { text: fmtUsd(totalImplied) }))
      )
    );
  }

  function selectField(id, label, values, current, onChange) {
    var select = el('select', { id: id, 'aria-label': label },
      el('option', { value: 'all', text: label === 'Category' ? 'All categories' : label === 'Chain' ? 'All chains' : 'Watchlist + early' }),
      values.map(function (v) {
        var o = el('option', { value: v.value, text: v.text });
        if (v.value === current) o.setAttribute('selected', 'selected');
        return o;
      })
    );
    select.addEventListener('change', function () { onChange(select.value); writeHash(); render(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), select);
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token board', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Already trading', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      selectField('category', 'Category', categories.map(function (c) { return { value: c, text: c }; }), state.category, function (v) { state.category = v; }),
      selectField('chain', 'Chain', chains.map(function (c) { return { value: c, text: c }; }), state.chain, function (v) { state.chain = v; }),
      selectField('tier', 'Tier', [{ value: 'watchlist', text: 'Watchlist only' }, { value: 'early', text: 'Early only' }], state.tier, function (v) { state.tier = v; }),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'View' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' of ' + DATA.board_size + ' rows' : DATA.live.length + ' live protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25BC' : ' \u25B2' }) : null)
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or widen the category, chain or tier to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; writeHash(); render(); } })
      ));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd; })) || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' \u00B7 ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'chain n/a') })
        )),
        el('td', null, el('span', { class: 'tag ' + (r.watchlist ? 'watch' : 'early'), text: r.watchlist ? 'watchlist' : 'early' })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: r.peer_multiple.toFixed(2) + 'x' }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'effort' }, el('b', { text: '$' + r.est_cost_usd }), ' \u00B7 ' + r.effort))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Pre-token protocols ranked by implied value. Select any row for its model inputs and farm plan.' }),
        el('thead', null, el('tr', null,
          sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), el('th', { scope: 'col', text: 'Tier' }),
          sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'), sortHeader('age', 'Age'),
          el('th', { scope: 'col', text: 'Peer x' }), sortHeader('implied', 'Implied value'), sortHeader('cost', 'Farm cost')
        )),
        tbody
      )
    ));
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'tag live', text: r.symbol || 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' \u00B7 ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'chain n/a') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) })
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Already trading: these protocols have a token, so the market cap is a fact, not a model. They are never ranked on the pre-token board; their mcap/TVL pricing is what prices the board.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }))),
        tbody
      )
    ));
  }

  function methodPanel() {
    var m = DATA.model;
    var peers = DATA.peer_table.filter(function (t) { return t.peers > 0; }).slice(0, 14);
    return el('section', { class: 'panel method' },
      el('h2', { text: 'How this radar decides' }),
      el('p', null, el('b', { text: 'Who is ranked. ' }), 'A protocol is ranked only when the snapshot records no token for it (no market cap, no CoinGecko id, no ticker) and it is not a wrapped, staked or bridged product of a token that already trades: bridge, liquid staking and restaking categories are out, as are names carrying the words wrapped, staked or staking, version markers such as V2, and exchange prefixes. That rule removed ' + DATA.excluded_derivatives + ' pre-token records. The house watchlist (TVL at or above $' + Math.round(DATA.floor_usd / 1e6) + 'M) is covered in full; below the floor, every protocol passing the same rule is ranked, with no top-N cut.'),
      el('div', { class: 'formula', text: 'implied = round( tvl x peerMultiple x (1 + clamp(7d change, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )' }),
      el('p', null, el('b', { text: 'The peer multiple. ' }), 'For each category, the median market-cap-to-TVL of its live protocols in this snapshot, each ratio winsorized to [' + m.ratio_floor + ', ' + m.ratio_cap + '] and shrunk toward the global median of ' + DATA.global_median.toFixed(2) + 'x with weight ' + m.shrink_weight + ', then clamped to [' + m.multiple_floor + ', ' + m.multiple_cap + ']. A category with no live peer uses the global median. Shrinkage stops a single live protocol from pricing a whole category.'),
      el('div', { class: 'peers' }, peers.map(function (t) { return el('span', null, t.category + ' ', el('b', { text: t.multiple.toFixed(2) + 'x' }), ' (' + t.peers + ' peers)'); })),
      el('p', null, el('b', { text: 'What the snapshot cannot say. ' }), 'It carries no fees, revenue or supply schedule, so implied value prices TVL against live peers only; it is an estimate of what a launch would be worth if the record stayed as it is, not a prediction that a token will launch or when. Age is days since DefiLlama first tracked the protocol; an unrecorded age counts as ' + m.unknown_age_days + ' days.')
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); render(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var peer = DATA.peer_table.filter(function (t) { return t.category === (row.category || 'Other'); })[0];
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'rankline', text: 'RANK ' + row.rank + ' OF ' + DATA.board_size + ' \u00B7 ' + (row.watchlist ? 'WATCHLIST' : 'EARLY FIND') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' \u00B7 ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'chain n/a') + ' \u00B7 tracked since ' + (row.listed_at || 'n/a') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'What a launch would be worth' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL (snapshot)' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Peer multiple, ' + (row.category || 'Other') }), el('b', { text: row.peer_multiple.toFixed(2) + 'x' })),
        el('div', null, el('span', { text: '7-day TVL change' }), el('b', { text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: row.growth_multiplier.toFixed(3) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: row.maturity_multiplier.toFixed(3) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'note', text: 'Peer evidence: ' + (peer ? peer.peers + ' live ' + (row.category || 'Other') + ' protocols, winsorized median ' + (peer.raw_median === null ? 'n/a' : peer.raw_median.toFixed(2) + 'x') + ', shrunk toward the global median ' + DATA.global_median.toFixed(2) + 'x.' : 'no live peer in this category, global median used.') + ' This page recomputes the row as ' + fmtUsd(impliedOf(row)) + (impliedOf(row) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('div', { class: 'farmmeta' },
        el('span', { class: 'chip' }, 'Effort ', el('b', { text: row.effort })),
        el('span', { class: 'chip' }, 'Capital ', el('b', { text: '$' + row.capital_usd })),
        el('span', { class: 'chip' }, 'All-in est. ', el('b', { text: '$' + row.est_cost_usd })),
        el('span', { class: 'chip' }, 'Hold ', el('b', { text: row.hold_days + ' days' }))
      ),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      })),
      el('p', { class: 'note', text: 'Why it may count: sustained, ordinary use of the protocol\u2019s own product from one wallet, spread over weeks, is the activity launch and points programs can observe. Nothing here guarantees an allocation.' })
    ));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }

  function render() {
    var selected = state.selected;
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(methodPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    state.selected = selected;
    if (state.selected && state.tab === 'pre-token') openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
