/* Token Launch Radar: renders window.RADAR (written beside this page by main.ts) as a terminal-style
   board with KPIs, two SVG-free bar charts drawn as styled rows, a searchable/filterable/sortable
   table, and a detail drawer whose farm plan is a working checklist. No network, no framework. */
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) return;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) {
    if (n === null || n === undefined) return '—';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  };
  var esc = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  var pctHtml = function (v) {
    if (v === null || v === undefined) return '<span class="flat">n/a</span>';
    var cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  };

  /* Header and KPI cards. */
  $('meta').innerHTML =
    'snapshot <b>' + esc(R.as_of) + '</b> · DefiLlama<br>model <b>' + esc(R.model_version) +
    '</b> · floor <b>' + fmt(R.floor_usd) + '</b>';
  $('model-version').textContent = '(' + R.model_version + ')';
  var kpis = [
    [String(R.universe_size), 'protocols scanned in the snapshot'],
    [R.watchlist_size + '<em>/' + R.watchlist_size + '</em>', 'watchlist protocols covered'],
    [String(R.early_size), 'early finds below the floor'],
    [fmt(R.implied_total_usd), 'total implied FDV on the board'],
    [String(R.grade_s_count), 'grade-S rows (score 65+)'],
  ];
  $('kpis').innerHTML = kpis.map(function (k) {
    return '<div class="kpi"><div class="v">' + k[0] + '</div><div class="k">' + k[1] + '</div></div>';
  }).join('');

  /* Bar charts: pure DOM bars, so the page needs no chart library and no canvas. */
  function bars(el, items, cls) {
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    el.innerHTML = items.map(function (i) {
      var w = Math.max(1.5, (i.value / max) * 100);
      return '<div class="bar-row"><span class="nm" title="' + esc(i.label) + '">' + esc(i.label) +
        '</span><div class="bar-track"><div class="bar-fill ' + (cls || '') + '" style="width:' + w.toFixed(1) +
        '%"></div></div><span class="vl">' + fmt(i.value) + '</span></div>';
    }).join('');
  }
  bars($('chart-top'), R.rows.slice(0, 10).map(function (r) {
    return { label: '#' + r.rank + ' ' + r.name, value: r.implied_value_usd };
  }), '');
  bars($('chart-cat'), R.categories.slice(0, 10).map(function (c) {
    return { label: c.name + ' (' + c.rows + ')', value: c.implied_usd };
  }), 'cat');

  /* The already-trading strip: market caps, no ranks, no model values. */
  $('live').innerHTML = R.live.map(function (p) {
    return '<div class="lv"><span>' + esc(p.name) + ' <span class="dim">' + esc(p.category || '') +
      '</span></span><span>' + fmt(p.mcap_usd) + '</span></div>';
  }).join('');

  /* Board state and rendering. */
  var state = { q: '', cat: '', seg: 'all', sort: 'value' };
  var catSel = $('cat');
  var cats = [];
  R.rows.forEach(function (r) { if (cats.indexOf(r.category || 'Uncategorised') < 0) cats.push(r.category || 'Uncategorised'); });
  cats.sort();
  catSel.innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('');

  function visible() {
    var q = state.q.trim().toLowerCase();
    var out = R.rows.filter(function (r) {
      if (state.seg !== 'all' && r.segment !== state.seg) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (q) {
        var hay = (r.name + ' ' + (r.category || '') + ' ' + r.chains.join(' ') + ' ' + r.slug).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var by = {
      value: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      score: function (a, b) { return b.score - a.score; },
      momentum: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (a.age_days === null ? 1e9 : a.age_days) - (b.age_days === null ? 1e9 : b.age_days); },
    }[state.sort];
    return out.sort(by);
  }

  function render() {
    var rows = visible();
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' rows shown · click a row for its valuation breakdown and farm plan';
    $('rows').innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
        '<td class="name">' + esc(r.name) + ' <span class="sub">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '')) + '</td>' +
        '<td class="num">' + fmt(r.tvl_usd) + '</td>' +
        '<td class="num">' + pctHtml(r.change_7d) + '</td>' +
        '<td class="num"><b>' + fmt(r.implied_value_usd) + '</b></td>' +
        '<td><span class="chip ' + r.grade + '">' + r.grade + '</span> <span class="sub">' + r.score + '</span></td>' +
        '<td><span class="tagset ' + (r.segment === 'watchlist' ? 'w' : 'e') + '">' +
        (r.segment === 'watchlist' ? 'watchlist' : 'early') + '</span></td></tr>';
    }).join('');
    Array.prototype.forEach.call($('rows').querySelectorAll('tr'), function (tr) {
      tr.addEventListener('click', function () { openDrawer(tr.getAttribute('data-slug')); });
    });
  }

  /* Detail drawer: metrics, the six factors as bars, the one-line why, and the farm checklist. */
  var checked = {};
  function factorRow(label, mult, maxMult, note) {
    var w = Math.max(2, Math.min(100, (mult / maxMult) * 100));
    return '<div class="factor"><span>' + label + '</span><div class="bar-track"><div class="bar-fill" style="width:' +
      w.toFixed(1) + '%"></div></div><span class="fv">×' + mult.toFixed(2) + (note ? ' ' + note : '') + '</span></div>';
  }
  function openDrawer(slug) {
    var r = null;
    R.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    var m = r.model;
    var steps = r.farm_steps.map(function (s, i) {
      var key = slug + ':' + i;
      var done = checked[key] ? ' class="done"' : '';
      var box = checked[key] ? ' checked' : '';
      return '<li' + done + '><input type="checkbox" data-key="' + esc(key) + '"' + box +
        '><span><b>Step ' + (i + 1) + '.</b> ' + esc(s) + '</span></li>';
    }).join('');
    $('drawer-body').innerHTML =
      '<h2>' + esc(r.name) + ' <span class="chip ' + r.grade + '">' + r.grade + ' ' + r.score + '</span></h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorised') + ' · ' +
      (r.segment === 'watchlist' ? 'watchlist (at/above the floor)' : 'early find (below the floor)') +
      ' · records no token in the snapshot</p>' +
      '<div class="metrics">' +
      '<div class="metric"><div class="k">Implied FDV</div><div class="v">' + fmt(r.implied_value_usd) + '</div></div>' +
      '<div class="metric"><div class="k">TVL</div><div class="v">' + fmt(r.tvl_usd) + '</div></div>' +
      '<div class="metric"><div class="k">7d TVL change</div><div class="v">' + (r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</div></div>' +
      '<div class="metric"><div class="k">Chains</div><div class="v" style="font-size:13px">' + esc(r.chains.join(', ') || '—') + '</div></div>' +
      '<div class="metric"><div class="k">Token-free age</div><div class="v">' + (r.age_days === null ? 'unrecorded' : r.age_days + ' days') + '</div></div>' +
      '<div class="metric"><div class="k">TVL anchor</div><div class="v">' + fmt(m.anchor_usd) + '</div></div>' +
      '</div>' +
      '<div class="factors">' +
      factorRow('Category', m.category_mult, 1.5, '') +
      factorRow('Momentum', m.momentum_mult, 1.4, '') +
      factorRow('Maturity', m.maturity_mult, 1.2, '') +
      factorRow('Early bonus', m.early_mult, 1.25, '') +
      factorRow('Scarcity', m.scarcity_mult, 1.15, '') +
      '</div>' +
      '<p class="why">' + esc(r.why) + '</p>' +
      '<h3>Farm plan — ' + r.farm_steps.length + ' steps</h3>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="note">Tick steps off as you do them (kept in this page only). Where a step names no pool, vault or points rule, that detail is set live by the protocol\'s official frontend; the snapshot carries none of it.</p>';
    $('drawer').hidden = false;
    $('scrim').hidden = false;
    Array.prototype.forEach.call($('drawer-body').querySelectorAll('input[type="checkbox"]'), function (box) {
      box.addEventListener('change', function () {
        checked[box.getAttribute('data-key')] = box.checked;
        box.parentElement.className = box.checked ? 'done' : '';
      });
    });
  }
  function closeDrawer() { $('drawer').hidden = true; $('scrim').hidden = true; }
  $('drawer-close').addEventListener('click', closeDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  /* Controls. */
  $('q').addEventListener('input', function () { state.q = this.value; render(); });
  catSel.addEventListener('change', function () { state.cat = this.value; render(); });
  $('sort').addEventListener('change', function () { state.sort = this.value; render(); });
  ['all', 'watchlist', 'early'].forEach(function (seg) {
    $('seg-' + seg).addEventListener('click', function () {
      state.seg = seg;
      ['all', 'watchlist', 'early'].forEach(function (s) { $('seg-' + s).className = s === seg ? 'on' : ''; });
      render();
    });
  });

  /* Deep links, used by the entry's screenshots and handy for readers:
     ?open=<slug> opens a detail, ?segment=early|watchlist filters, ?category=<name> filters. */
  var params = new URLSearchParams(window.location.search);
  if (params.get('category')) { state.cat = params.get('category'); catSel.value = state.cat; }
  if (params.get('segment') === 'early' || params.get('segment') === 'watchlist') {
    state.seg = params.get('segment');
    ['all', 'watchlist', 'early'].forEach(function (s) { $('seg-' + s).className = s === state.seg ? 'on' : ''; });
  }
  if (params.get('sort')) { state.sort = params.get('sort'); $('sort').value = state.sort; }
  render();
  if (params.get('open')) openDrawer(params.get('open'));
})();
