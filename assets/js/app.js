/* ============================================================
   app.js
   Wiring: state, rendering, and every interaction.
   ============================================================ */
(function () {
  'use strict';

  var $ = U.$, $$ = U.$$, esc = U.esc;

  /* ---------- State ---------- */

  var state = {
    tables: [],
    records: [],
    files: [],
    result: null,
    forecast: null,
    stock: null,
    events: [],
    settings: {
      feePct: 0, servicePct: 0, adminFlat: 0,
      includeCancelled: false, includeReturned: false, includeUnpaid: false,
      from: null, to: null
    },
    sort: { key: 'date', dir: 'desc' },
    page: 1,
    perPage: 50,
    qOrders: '',
    qProducts: '',
    tab: 'orders',
    isDemo: false,
    chartsDrawn: {}
  };

  var PER_PAGE = 50;

  /* ---------- Log ---------- */

  var logs = [];

  function log(level, message) {
    var d = new Date();
    logs.push({
      t: U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds()),
      level: level,
      message: message
    });
    if (logs.length > 300) logs.shift();
    renderLog();
  }

  var LEVEL_WORD = { info: 'INFO', ok: 'OK', warn: 'WARN', err: 'ERR' };

  function renderLog() {
    var box = $('#log');
    if (!box) return;
    box.innerHTML = logs.map(function (l) {
      return '<div class="lv-' + l.level + '"><span class="t">' + l.t + '</span>' +
             '<span><b>' + LEVEL_WORD[l.level] + '</b> ' + esc(l.message) + '</span></div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  /* ---------- Theme ---------- */

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    var prefs = U.loadPrefs();
    prefs.theme = mode;
    U.savePrefs(prefs);
    if (state.result) {
      state.chartsDrawn = {};
      drawChartsFor(state.tab);
    }
  }

  function currentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /* ---------- Files ---------- */

  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;

    var ok = files.filter(function (f) { return /\.(xlsx|xls|csv)$/i.test(f.name); });
    var bad = files.length - ok.length;
    if (bad) U.toast(bad + ' berkas dilewati karena formatnya tidak didukung.', 'warn');
    if (!ok.length) return;

    if (state.isDemo) { resetData(true); }

    showSkeleton(true);

    Promise.all(ok.map(function (f) {
      return Parser.readWorkbook(f)
        .then(function (book) {
          var table = Parser.toTable(book);
          table.mapping = Parser.detectMapping(table.headers);
          state.tables.push(table);
          state.files.push({ name: f.name, size: f.size, rows: table.rows.length });
          log('ok', 'Berkas "' + f.name + '" terbaca. ' + table.rows.length + ' baris data, header di baris ' + (table.headerRow + 1) + '.');

          var missing = Parser.FIELDS.filter(function (fl) {
            return fl.required && table.mapping[fl.key] === undefined;
          });
          if (missing.length) {
            log('warn', 'Kolom wajib belum terdeteksi di "' + f.name + '": ' +
                missing.map(function (m) { return m.label; }).join(', ') + '. Atur manual di tab Kolom dan log.');
          }
        })
        .catch(function (err) {
          log('err', 'Gagal membaca "' + f.name + '". ' + err.message);
          U.toast('Gagal membaca ' + f.name + '. ' + err.message, 'err');
        });
    })).then(function () {
      showSkeleton(false);
      if (!state.tables.length) return;
      rebuild();
      var total = state.records.length;
      U.toast(ok.length + ' berkas diproses, ' + U.num(total) + ' baris siap dianalisis.', 'ok');
    });
  }

  function loadDemo() {
    resetData(true);
    showSkeleton(true);
    // Let the skeleton paint before the synchronous generation blocks the thread.
    setTimeout(function () {
      var table = Demo.generate(120);
      table.mapping = Parser.detectMapping(table.headers);
      state.tables.push(table);
      state.files.push({ name: table.file, size: 0, rows: table.rows.length, demo: true });
      state.isDemo = true;
      log('info', 'Data demo dimuat. Seluruh angka pada data ini dibuat-buat untuk keperluan percobaan.');
      log('ok', 'Data demo: ' + table.rows.length + ' baris selama 120 hari.');

      // Sample fee values so the demo shows what the fee columns are for.
      // These are illustrative, not Shopee's actual rates.
      if (!U.toNumber($('#feePct').value) && !U.toNumber($('#adminFlat').value)) {
        $('#feePct').value = 8;
        $('#feePctRange').value = 8;
        $('#adminFlat').value = 1250;
        log('info', 'Contoh fee 8 persen dan admin Rp1.250 per pesanan ikut diterapkan supaya kolom biaya terlihat. Ganti sesuai kesepakatan tokomu.');
      }
      showSkeleton(false);
      rebuild();
      U.toast('Data demo dimuat. Angkanya fiktif, hanya untuk mencoba aplikasi.', 'ok', 5000);
    }, 60);
  }

  function resetData(silent) {
    state.tables = [];
    state.records = [];
    state.files = [];
    state.result = null;
    state.forecast = null;
    state.stock = null;
    state.isDemo = false;
    state.page = 1;
    state.chartsDrawn = {};
    Charts.destroyAll();
    $('#fileInput').value = '';
    renderFileList();
    $('#dashboard').hidden = true;
    $('#emptyState').hidden = false;
    $('#btnReset').hidden = true;
    $('#topbarMeta').hidden = true;
    if (!silent) {
      logs.length = 0;
      renderLog();
      U.toast('Semua data dibersihkan.', 'ok');
    }
  }

  function showSkeleton(on) {
    $('#skeleton').hidden = !on;
    if (on) {
      $('#emptyState').hidden = true;
      $('#dashboard').hidden = true;
    }
  }

  /* ---------- Rebuild ---------- */

  function rebuild() {
    if (!state.tables.length) { resetData(true); return; }

    var all = [];
    state.tables.forEach(function (t) {
      all = all.concat(Parser.buildRecords(t, t.mapping));
    });

    var deduped = Parser.dedupe(all);
    state.records = deduped.records;
    if (deduped.dropped) {
      log('warn', deduped.dropped + ' baris duplikat dari berkas yang tumpang tindih tidak dihitung ulang.');
    }

    readSettings();
    state.result = Analytics.compute(state.records, state.settings);
    state.forecast = Analytics.forecast(state.result.daily, 30);
    state.stock = Analytics.stockAdvice(state.result.rows, state.result.products, 30);
    state.events = Analytics.upcomingEvents(new Date(), 90, state.result.rows);
    state.page = 1;
    state.chartsDrawn = {};

    log('info', 'Perhitungan diperbarui. ' + U.num(state.result.rows.length) + ' baris dihitung, ' +
        U.num(state.result.excluded.length) + ' dikecualikan.');

    render();
  }

  function recalc() {
    if (!state.records.length) return;
    readSettings();
    state.result = Analytics.compute(state.records, state.settings);
    state.forecast = Analytics.forecast(state.result.daily, 30);
    state.stock = Analytics.stockAdvice(state.result.rows, state.result.products, 30);
    state.events = Analytics.upcomingEvents(new Date(), 90, state.result.rows);
    state.page = 1;
    state.chartsDrawn = {};
    render();
  }

  var recalcSoon = U.debounce(recalc, 200);

  function readSettings() {
    var s = state.settings;
    s.feePct = clampNum($('#feePct').value, 0, 100);
    s.servicePct = clampNum($('#servicePct').value, 0, 100);
    s.adminFlat = Math.max(0, U.toNumber($('#adminFlat').value));
    s.includeCancelled = $('#optCancelled').checked;
    s.includeReturned = $('#optReturned').checked;
    s.includeUnpaid = $('#optUnpaid').checked;
    s.from = $('#dateFrom').value ? U.parseDate($('#dateFrom').value) : null;
    s.to = $('#dateTo').value ? U.parseDate($('#dateTo').value) : null;

    var prefs = U.loadPrefs();
    prefs.fee = { feePct: s.feePct, servicePct: s.servicePct, adminFlat: s.adminFlat };
    prefs.rules = { c: s.includeCancelled, r: s.includeReturned, u: s.includeUnpaid };
    U.savePrefs(prefs);

    renderFeeReadout();
  }

  function clampNum(v, lo, hi) {
    var n = U.toNumber(v);
    return Math.min(hi, Math.max(lo, n));
  }

  /* ---------- Render ---------- */

  function render() {
    if (!state.result) return;
    $('#emptyState').hidden = true;
    $('#skeleton').hidden = true;
    $('#dashboard').hidden = false;
    $('#btnReset').hidden = false;

    renderFileList();
    renderMeta();
    renderKPI();
    renderOrders();
    renderProducts();
    renderTrendText();
    renderStock();
    renderEvents();
    renderBuyers();
    renderExcluded();
    renderMapping();
    drawChartsFor(state.tab);
  }

  function renderMeta() {
    var meta = $('#topbarMeta');
    var r = state.result;
    meta.hidden = false;
    $('#metaRows').textContent = U.num(r.rows.length) + ' baris dihitung';
    $('#metaRange').textContent = r.range
      ? U.fmtDate(r.range.from) + ' sampai ' + U.fmtDate(r.range.to)
      : 'tanpa tanggal';
  }

  function renderFileList() {
    var ul = $('#fileList');
    ul.innerHTML = state.files.map(function (f) {
      return '<li><svg class="ico" aria-hidden="true"><use href="#i-sheet"/></svg>' +
             '<span class="fname">' + esc(f.name) + '</span>' +
             '<span class="frows">' + U.num(f.rows) + ' baris</span></li>';
    }).join('');
  }

  function renderFeeReadout() {
    var s = state.settings;
    var out = $('#feeReadout');
    var total = s.feePct + s.servicePct;

    if (!total && !s.adminFlat) {
      out.textContent = 'Belum ada potongan yang diterapkan. Omzet bersih sama dengan omzet kotor.';
      return;
    }

    var parts = [];
    if (total) parts.push('<b>' + U.pct(total, 2) + '</b> dari omzet');
    if (s.adminFlat) parts.push('<b>' + U.rp(s.adminFlat) + '</b> per pesanan');
    var txt = 'Potongan: ' + parts.join(' ditambah ') + '.';

    if (state.result && state.result.kpi.gross > 0) {
      txt += ' Efektif <b>' + U.pct(state.result.kpi.effectiveFeePct, 2) + '</b> dari omzet kotor.';
    }
    out.innerHTML = txt;
  }

  /* ---------- KPI ---------- */

  function renderKPI() {
    var k = state.result.kpi;
    var cells = [
      { lbl: 'Pesanan valid', val: k.orders, kind: 'int', sub: U.num(k.lines) + ' baris produk' },
      { lbl: 'Total qty', val: k.qty, kind: 'int', sub: k.buyers + ' pembeli berbeda' },
      { lbl: 'Omzet kotor', val: k.gross, kind: 'money', sub: U.rp(k.gross) },
      { lbl: 'Total fee', val: k.fee, kind: 'money', tone: 'is-warn', sub: U.pct(k.effectiveFeePct, 2) + ' dari omzet kotor' },
      { lbl: 'Omzet bersih', val: k.net, kind: 'money', tone: 'is-pos', sub: U.rp(k.net) },
      { lbl: 'Dibatalkan', val: k.cancelled, kind: 'int', tone: k.cancelled ? 'is-neg' : '', sub: U.pct(k.cancelRate, 1) + ' dari seluruh pesanan' }
    ];

    var host = $('#kpi');
    host.innerHTML = cells.map(function (c) {
      return '<div class="kpi-cell">' +
        '<div class="kpi-lbl">' + esc(c.lbl) + '</div>' +
        '<div class="kpi-val ' + (c.tone || '') + '" data-kind="' + c.kind + '" title="' +
          esc(c.kind === 'money' ? U.rp(c.val) : U.num(c.val)) + '">0</div>' +
        '<div class="kpi-sub">' + esc(c.sub) + '</div>' +
      '</div>';
    }).join('');

    $$('.kpi-val', host).forEach(function (el, i) {
      var c = cells[i];
      var render = c.kind === 'money'
        ? function (v) { return U.rpShort(v); }
        : function (v) { return U.num(v); };
      U.countUp(el, c.val, render);
    });
  }

  /* ---------- Orders table ---------- */

  function filteredOrders() {
    var q = U.norm(state.qOrders);
    var rows = state.result.rows;
    if (q) {
      rows = rows.filter(function (r) {
        return U.norm(r.buyer).indexOf(q) > -1 ||
               U.norm(r.product).indexOf(q) > -1 ||
               U.norm(r.sku).indexOf(q) > -1;
      });
    }
    var key = state.sort.key, dir = state.sort.dir === 'asc' ? 1 : -1;
    return rows.slice().sort(function (a, b) {
      var x = a[key], y = b[key];
      if (key === 'date') { x = a.date.getTime(); y = b.date.getTime(); }
      if (typeof x === 'string') return dir * x.localeCompare(y, 'id');
      return dir * ((x || 0) - (y || 0));
    });
  }

  function renderOrders() {
    var rows = filteredOrders();
    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / PER_PAGE));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * PER_PAGE;
    var slice = rows.slice(start, start + PER_PAGE);

    var k = state.result.kpi;
    $('#ordersNote').textContent = state.qOrders
      ? U.num(total) + ' baris cocok dengan pencarian, dari ' + U.num(state.result.rows.length) + ' baris valid.'
      : U.num(k.lines) + ' baris produk dari ' + U.num(k.orders) + ' pesanan valid. Fee sudah termasuk alokasi biaya admin per pesanan.';

    var tb = $('#tblOrders tbody');
    if (!slice.length) {
      tb.innerHTML = '<tr class="empty-row"><td colspan="11">Tidak ada baris yang cocok.</td></tr>';
    } else {
      tb.innerHTML = slice.map(function (r, i) {
        return '<tr>' +
          '<td class="c-idx">' + (start + i + 1) + '</td>' +
          '<td>' + esc(U.fmtDate(r.date)) + '</td>' +
          '<td>' + esc(r.buyer) + '</td>' +
          '<td class="cell-name">' + esc(U.truncate(r.product, 52)) + '</td>' +
          '<td>' + esc(r.sku) + '</td>' +
          '<td>' + statusChip(r) + '</td>' +
          '<td class="num">' + U.rp(r.price) + '</td>' +
          '<td class="num">' + U.num(r.qty) + '</td>' +
          '<td class="num">' + U.rp(r.gross) + '</td>' +
          '<td class="num cell-fee">' + U.rp(r.fee) + '</td>' +
          '<td class="num cell-pos">' + U.rp(r.net) + '</td>' +
        '</tr>';
      }).join('');
    }

    renderPager(total, pages);
    syncSortIndicators();
  }

  function statusChip(r) {
    var cls = 'chip-ok';
    if (r.statusKind === 'cancelled') cls = 'chip-bad';
    else if (r.statusKind === 'returned') cls = 'chip-warn';
    else if (r.statusKind === 'unpaid') cls = 'chip-info';
    return '<span class="chip ' + cls + '">' + esc(U.truncate(r.statusLabel, 20)) + '</span>';
  }

  function renderPager(total, pages) {
    var host = $('#pagerOrders');
    if (pages <= 1) {
      host.innerHTML = '<span>Menampilkan seluruh ' + U.num(total) + ' baris.</span>';
      return;
    }
    var from = (state.page - 1) * PER_PAGE + 1;
    var to = Math.min(total, state.page * PER_PAGE);

    var nums = [];
    var win = 2;
    for (var p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - state.page) <= win) nums.push(p);
      else if (nums[nums.length - 1] !== '...') nums.push('...');
    }

    host.innerHTML =
      '<span>Baris ' + U.num(from) + ' sampai ' + U.num(to) + ' dari ' + U.num(total) + '</span>' +
      '<span class="spacer"></span>' +
      '<button type="button" data-go="prev"' + (state.page === 1 ? ' disabled' : '') + '>Sebelumnya</button>' +
      nums.map(function (n) {
        if (n === '...') return '<span>…</span>';
        return '<button type="button" data-go="' + n + '"' + (n === state.page ? ' class="is-on"' : '') + '>' + n + '</button>';
      }).join('') +
      '<button type="button" data-go="next"' + (state.page === pages ? ' disabled' : '') + '>Berikutnya</button>';
  }

  function syncSortIndicators() {
    $$('#tblOrders th.sortable').forEach(function (th) {
      th.classList.remove('asc', 'desc');
      th.removeAttribute('aria-sort');
      if (th.dataset.key === state.sort.key) {
        th.classList.add(state.sort.dir);
        th.setAttribute('aria-sort', state.sort.dir === 'asc' ? 'ascending' : 'descending');
      }
    });
  }

  /* ---------- Products ---------- */

  function renderProducts() {
    var q = U.norm(state.qProducts);
    var list = state.result.products;
    if (q) {
      list = list.filter(function (p) {
        return U.norm(p.product).indexOf(q) > -1 || U.norm(p.sku).indexOf(q) > -1;
      });
    }

    var maxShare = list.reduce(function (a, p) { return Math.max(a, p.share); }, 0) || 1;
    var tb = $('#tblProducts tbody');

    if (!list.length) {
      tb.innerHTML = '<tr class="empty-row"><td colspan="10">Tidak ada produk yang cocok.</td></tr>';
      return;
    }

    tb.innerHTML = list.slice(0, 200).map(function (p, i) {
      var trend;
      if (!p.hasTrendBase) {
        trend = '<span class="delta delta-flat" title="Belum ada penjualan di pekan sebelumnya sebagai pembanding">baru</span>';
      } else if (p.trend > 2) {
        trend = '<span class="delta delta-up">naik ' + U.pct(p.trend, 0) + '</span>';
      } else if (p.trend < -2) {
        trend = '<span class="delta delta-down">turun ' + U.pct(Math.abs(p.trend), 0) + '</span>';
      } else {
        trend = '<span class="delta delta-flat">stabil</span>';
      }

      return '<tr>' +
        '<td class="c-idx">' + (i + 1) + '</td>' +
        '<td class="cell-name cell-strong">' + esc(U.truncate(p.product, 48)) + '</td>' +
        '<td>' + esc(p.sku) + '</td>' +
        '<td class="num">' + U.num(p.qty) + '</td>' +
        '<td class="num">' + U.num(p.orderCount) + '</td>' +
        '<td class="num">' + U.rp(p.avgPrice) + '</td>' +
        '<td class="num">' + U.rp(p.gross) + '</td>' +
        '<td class="num cell-pos">' + U.rp(p.net) + '</td>' +
        '<td class="num"><span class="bar-cell">' + U.pct(p.share, 1) +
          '<span class="bar"><i style="width:' + (p.share / maxShare * 100).toFixed(1) + '%"></i></span></span></td>' +
        '<td class="num">' + trend + '</td>' +
      '</tr>';
    }).join('');
  }

  /* ---------- Trend ---------- */

  var CONF_TEXT = {
    high: 'Pola historisnya cukup konsisten, jadi proyeksi ini layak dipakai sebagai acuan kasar.',
    medium: 'Pola historisnya campur aduk, jadi anggap proyeksi ini sebagai perkiraan longgar.',
    low: 'Datanya masih sedikit atau naik turun tajam, jadi proyeksi ini rawan meleset.',
    none: 'Data belum cukup untuk membuat proyeksi.'
  };

  function renderTrendText() {
    var f = state.forecast;
    var note = $('#forecastNote');
    if (!f || !f.points.length) {
      note.textContent = 'Data harian belum cukup untuk membuat proyeksi. Butuh minimal beberapa hari penjualan.';
      return;
    }
    var arah = f.slope > 0 ? 'naik' : (f.slope < 0 ? 'turun' : 'datar');
    note.innerHTML =
      'Estimasi omzet bersih 30 hari ke depan <b>' + esc(U.rp(f.total)) + '</b>, ' +
      'rata-rata <b>' + esc(U.rp(f.dailyAvg)) + '</b> per hari. ' +
      'Tren dasar ' + arah + ' ' + esc(U.rp(Math.abs(f.slope))) + ' per hari, dihitung dari ' + f.basisDays + ' hari data. ' +
      esc(CONF_TEXT[f.confidence]) +
      ' <b>Angka ini estimasi statistik, bukan jaminan penjualan.</b>';
  }

  var ADVICE_CHIP = {
    restock: { cls: 'chip-ok', word: 'Tambah stok' },
    steady: { cls: 'chip-mute', word: 'Stabil' },
    slow: { cls: 'chip-warn', word: 'Tahan stok' },
    sleep: { cls: 'chip-mute', word: 'Tidak bergerak' }
  };

  function renderStock() {
    var tb = $('#tblForecast tbody');
    var list = state.stock || [];
    if (!list.length) {
      tb.innerHTML = '<tr class="empty-row"><td colspan="4">Belum ada produk dengan penjualan dalam 30 hari terakhir.</td></tr>';
      return;
    }
    tb.innerHTML = list.slice(0, 40).map(function (a) {
      var chip = ADVICE_CHIP[a.status] || ADVICE_CHIP.steady;
      return '<tr>' +
        '<td class="cell-name"><span class="cell-strong">' + esc(U.truncate(a.product, 38)) + '</span>' +
          '<span class="cell-sub">' + esc(a.note) + '</span></td>' +
        '<td class="num">' + U.num(a.velocity, 1) + '</td>' +
        '<td class="num"><span class="cell-strong">' + U.num(Math.ceil(a.projectedQty)) + '</span> ' +
          '<span class="chip ' + chip.cls + '">' + chip.word + '</span></td>' +
        '<td class="num">' + U.rp(a.projectedRevenue) + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderEvents() {
    var host = $('#events');
    var list = state.events || [];
    if (!list.length) {
      host.innerHTML = '<li><span class="ev-name">Tidak ada momen besar dalam 90 hari ke depan.</span></li>';
      return;
    }
    host.innerHTML = list.map(function (ev) {
      var when = ev.inDays === 0 ? 'hari ini'
        : ev.inDays === 1 ? 'besok'
        : ev.inDays + ' hari lagi';
      var tip = ev.top
        ? 'Di tanggal serupa sebelumnya, ' + ev.top.product + ' paling laku dengan ' + U.num(ev.top.qty) + ' unit.'
        : (ev.tip || 'Belum ada riwayat penjualan di tanggal serupa.');
      if (ev.approx && ev.tip) tip = ev.tip + ' ' + (ev.top ? tip : '');
      return '<li>' +
        '<span class="ev-name">' + esc(ev.name) + (ev.approx ? ' <span class="chip chip-mute">perkiraan</span>' : '') + '</span>' +
        '<span class="ev-when' + (ev.inDays <= 14 ? ' ev-soon' : '') + '">' + esc(U.fmtDayLong(ev.date)) + ', ' + when + '</span>' +
        '<span class="ev-tip">' + esc(tip) + '</span>' +
      '</li>';
    }).join('');
  }

  /* ---------- Buyers ---------- */

  function renderBuyers() {
    var list = state.result.buyers;
    var repeat = list.filter(function (b) { return b.orderCount > 1; }).length;
    var rate = list.length ? repeat / list.length * 100 : 0;

    $('#buyersNote').innerHTML =
      U.num(list.length) + ' pembeli berbeda, <b>' + U.num(repeat) + '</b> di antaranya belanja lebih dari sekali (' +
      esc(U.pct(rate, 1)) + '). Rata-rata nilai pesanan ' + esc(U.rp(state.result.kpi.aov)) + '.';

    var tb = $('#tblBuyers tbody');
    if (!list.length) {
      tb.innerHTML = '<tr class="empty-row"><td colspan="8">Belum ada data pembeli.</td></tr>';
      return;
    }
    tb.innerHTML = list.slice(0, 200).map(function (b, i) {
      return '<tr>' +
        '<td class="c-idx">' + (i + 1) + '</td>' +
        '<td class="cell-strong">' + esc(b.buyer) +
          (b.orderCount > 1 ? ' <span class="chip chip-ok">pelanggan ulang</span>' : '') + '</td>' +
        '<td class="num">' + U.num(b.orderCount) + '</td>' +
        '<td class="num">' + U.num(b.qty) + '</td>' +
        '<td class="num">' + U.rp(b.gross) + '</td>' +
        '<td class="num cell-pos">' + U.rp(b.net) + '</td>' +
        '<td class="num">' + U.rp(b.aov) + '</td>' +
        '<td>' + esc(U.fmtDate(b.last)) + '</td>' +
      '</tr>';
    }).join('');
  }

  /* ---------- Excluded ---------- */

  function renderExcluded() {
    var list = state.result.excluded;
    $('#countExcluded').textContent = U.num(list.length);

    var tb = $('#tblExcluded tbody');
    if (!list.length) {
      tb.innerHTML = '<tr class="empty-row"><td colspan="8">Tidak ada baris yang dikecualikan. Seluruh data masuk hitungan.</td></tr>';
      return;
    }
    tb.innerHTML = list.slice(0, 500).map(function (e, i) {
      var r = e.rec;
      return '<tr>' +
        '<td class="c-idx">' + (i + 1) + '</td>' +
        '<td>' + esc(r.date ? U.fmtDate(r.date) : 'tidak terbaca') + '</td>' +
        '<td>' + esc(r.buyer) + '</td>' +
        '<td class="cell-name">' + esc(U.truncate(r.product, 48)) + '</td>' +
        '<td><span class="chip chip-mute">' + esc(U.truncate(r.statusRaw || 'kosong', 22)) + '</span></td>' +
        '<td class="num">' + U.num(r.qty) + '</td>' +
        '<td class="num">' + U.rp(r.gross) + '</td>' +
        '<td>' + esc(e.reason) + '</td>' +
      '</tr>';
    }).join('');
  }

  /* ---------- Mapping ---------- */

  function renderMapping() {
    var host = $('#mapping');
    if (!state.tables.length) { host.innerHTML = ''; return; }

    host.innerHTML = state.tables.map(function (t, ti) {
      var cells = Parser.FIELDS.map(function (f) {
        var opts = ['<option value="">Tidak dipakai</option>'].concat(
          t.headers.map(function (h, i) {
            var sel = t.mapping[f.key] === i ? ' selected' : '';
            return '<option value="' + i + '"' + sel + '>' + esc(U.truncate(h, 42)) + '</option>';
          })
        ).join('');

        var assigned = t.mapping[f.key] !== undefined && t.mapping[f.key] !== null;
        var stateCls = assigned ? 'ok' : (f.required ? 'missing' : '');
        var stateTxt = assigned ? 'terdeteksi' : (f.required ? 'wajib diisi' : 'tidak ada');

        return '<div class="mapcell">' +
          '<label class="lbl" for="map-' + ti + '-' + f.key + '">' + esc(f.label) + (f.required ? ' *' : '') + '</label>' +
          '<select id="map-' + ti + '-' + f.key + '" data-table="' + ti + '" data-field="' + f.key + '">' + opts + '</select>' +
          '<span class="mapstate ' + stateCls + '">' + stateTxt + '</span>' +
        '</div>';
      }).join('');

      var head = state.tables.length > 1
        ? '<h3 class="chart-h" style="grid-column:1/-1">' + esc(t.file) + '</h3>'
        : '';
      return head + cells;
    }).join('');
  }

  /* ---------- Charts ---------- */

  function drawChartsFor(tab) {
    if (!state.result) return;
    if (state.chartsDrawn[tab]) return;

    if (tab === 'products') {
      Charts.topProducts(state.result.products);
      Charts.share(state.result.products);
    } else if (tab === 'trend') {
      Charts.trend(state.result.daily, state.forecast);
      Charts.weekday(state.result.weekday);
      Charts.monthly(state.result.monthly);
    } else if (tab === 'buyers') {
      Charts.topBuyers(state.result.buyers);
      Charts.repeat(state.result.buyers);
    } else {
      return;
    }
    state.chartsDrawn[tab] = true;
  }

  /* ---------- Tabs ---------- */

  function moveIndicator() {
    var active = $('.tab.is-on');
    var ind = $('#tabInd');
    if (!active || !ind) return;
    // The indicator is 100px wide by design; scaleX carries the real width.
    ind.style.transform = 'translateX(' + active.offsetLeft + 'px) scaleX(' +
      (active.offsetWidth / 100) + ')';
  }

  function selectTab(name) {
    state.tab = name;
    $$('.tab').forEach(function (t) {
      var on = t.dataset.tab === name;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.pane').forEach(function (p) {
      p.classList.toggle('is-on', p.dataset.pane === name);
    });
    moveIndicator();
    drawChartsFor(name);
  }

  /* ---------- Guide dialog ---------- */

  function openGuide() {
    var dlg = $('#guide');
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function closeGuide() {
    var dlg = $('#guide');
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }

  /* ---------- Wiring ---------- */

  function init() {
    var prefs = U.loadPrefs();

    // Theme
    applyThemeSilently(prefs.theme || 'auto');
    $('#btnTheme').addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });

    // Restore saved fee and rules
    if (prefs.fee) {
      $('#feePct').value = prefs.fee.feePct || 0;
      $('#feePctRange').value = Math.min(25, prefs.fee.feePct || 0);
      $('#servicePct').value = prefs.fee.servicePct || 0;
      $('#adminFlat').value = prefs.fee.adminFlat || 0;
    }
    if (prefs.rules) {
      $('#optCancelled').checked = !!prefs.rules.c;
      $('#optReturned').checked = !!prefs.rules.r;
      $('#optUnpaid').checked = !!prefs.rules.u;
    }
    readSettings();

    // Dropzone
    var dz = $('#dropzone');
    var fi = $('#fileInput');
    dz.addEventListener('click', function () { fi.click(); });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); }
    });
    fi.addEventListener('change', function () { handleFiles(fi.files); });

    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('is-over'); });
    });
    dz.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    });
    // The page itself must not navigate away when a file lands beside the zone.
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });

    // Fee inputs
    var fee = $('#feePct'), range = $('#feePctRange');
    fee.addEventListener('input', function () {
      range.value = Math.min(25, Math.max(0, U.toNumber(fee.value)));
      recalcSoon();
    });
    range.addEventListener('input', function () {
      fee.value = range.value;
      recalcSoon();
    });
    $('#servicePct').addEventListener('input', recalcSoon);
    $('#adminFlat').addEventListener('input', recalcSoon);

    // Rules
    ['#optCancelled', '#optReturned', '#optUnpaid'].forEach(function (sel) {
      $(sel).addEventListener('change', recalc);
    });
    $('#dateFrom').addEventListener('change', recalc);
    $('#dateTo').addEventListener('change', recalc);
    $('#btnDateReset').addEventListener('click', function () {
      $('#dateFrom').value = '';
      $('#dateTo').value = '';
      recalc();
    });

    // Data actions
    $('#btnDemo').addEventListener('click', loadDemo);
    $('#btnDemo2').addEventListener('click', loadDemo);
    $('#btnReset').addEventListener('click', function () { resetData(false); });

    $('#btnExport').addEventListener('click', function () {
      if (!state.result) return;
      try {
        var name = Exporter.download(state);
        log('ok', 'Laporan diunduh sebagai "' + name + '".');
        U.toast('Laporan tersimpan sebagai ' + name, 'ok');
      } catch (err) {
        log('err', 'Gagal membuat laporan. ' + err.message);
        U.toast('Gagal membuat laporan. ' + err.message, 'err');
      }
    });

    // Search
    $('#qOrders').addEventListener('input', U.debounce(function (e) {
      state.qOrders = e.target.value;
      state.page = 1;
      if (state.result) renderOrders();
    }, 180));

    $('#qProducts').addEventListener('input', U.debounce(function (e) {
      state.qProducts = e.target.value;
      if (state.result) renderProducts();
    }, 180));

    // Sorting
    $('#tblOrders').addEventListener('click', function (e) {
      var th = e.target.closest('th.sortable');
      if (!th || !state.result) return;
      var key = th.dataset.key;
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sort.key = key;
        state.sort.dir = (key === 'buyer' || key === 'product' || key === 'sku' || key === 'status') ? 'asc' : 'desc';
      }
      state.page = 1;
      renderOrders();
    });

    // Pagination
    $('#pagerOrders').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-go]');
      if (!btn || btn.disabled) return;
      var go = btn.dataset.go;
      if (go === 'prev') state.page--;
      else if (go === 'next') state.page++;
      else state.page = parseInt(go, 10);
      renderOrders();
      $('#tblOrders').closest('.tablewrap').scrollTop = 0;
    });

    // Tabs
    $('#tabs').addEventListener('click', function (e) {
      var tab = e.target.closest('.tab');
      if (tab) selectTab(tab.dataset.tab);
    });
    $('#tabs').addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var tabs = $$('.tab');
      var i = tabs.indexOf(document.activeElement);
      if (i === -1) return;
      e.preventDefault();
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      selectTab(next.dataset.tab);
    });

    // Column remapping
    $('#mapping').addEventListener('change', function (e) {
      var sel = e.target.closest('select');
      if (!sel) return;
      var t = state.tables[parseInt(sel.dataset.table, 10)];
      if (!t) return;
      var v = sel.value;
      if (v === '') delete t.mapping[sel.dataset.field];
      else t.mapping[sel.dataset.field] = parseInt(v, 10);
      log('info', 'Kolom "' + sel.dataset.field + '" diatur ulang secara manual.');
      rebuild();
      selectTab('log');
    });

    // Guide
    var btnGuide = $('#btnGuide');
    if (btnGuide) btnGuide.addEventListener('click', openGuide);
    var btnGuide2 = $('#btnGuide2');
    if (btnGuide2) btnGuide2.addEventListener('click', openGuide);
    var guideClose = $('#guideClose');
    if (guideClose) guideClose.addEventListener('click', closeGuide);
    var dlg = $('#guide');
    if (dlg) {
      // Clicking the backdrop closes it, clicking the card does not.
      dlg.addEventListener('click', function (e) { if (e.target === dlg) closeGuide(); });
    }

    // Top bar elevation once the page leaves the top
    var topbar = $('#topbar');
    var onScroll = function () { topbar.classList.toggle('is-stuck', window.scrollY > 4); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    window.addEventListener('resize', U.debounce(moveIndicator, 120));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      if (document.documentElement.getAttribute('data-theme') === 'auto' && state.result) {
        state.chartsDrawn = {};
        drawChartsFor(state.tab);
      }
    });

    moveIndicator();
    log('info', 'Aplikasi siap. Menunggu berkas.');
  }

  function applyThemeSilently(mode) {
    document.documentElement.setAttribute('data-theme', mode);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
