/* ============================================================
   exporter.js
   Builds the downloadable recap. The report is the deliverable, so it
   carries the same numbers as the screen plus the settings they came from.
   ============================================================ */
(function (global) {
  'use strict';

  function widths(arr) {
    return arr.map(function (w) { return { wch: w }; });
  }

  function sheet(aoa, cols) {
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    if (cols) ws['!cols'] = widths(cols);
    return ws;
  }

  function build(state) {
    var res = state.result, s = state.settings;
    var wb = XLSX.utils.book_new();
    var k = res.kpi;
    var rangeText = res.range
      ? U.fmtDate(res.range.from) + ' sampai ' + U.fmtDate(res.range.to)
      : 'Tidak ada data bertanggal';

    /* Ringkasan */
    var summary = [
      ['Shopee Insight - Rekap Penjualan'],
      ['Dibuat', U.fmtDateTime(new Date())],
      ['Periode data', rangeText],
      ['Sumber berkas', state.files.map(function (f) { return f.name; }).join(', ')],
      [],
      ['Pengaturan biaya'],
      ['Komisi platform (%)', s.feePct],
      ['Biaya layanan (%)', s.servicePct],
      ['Biaya admin per pesanan (Rp)', s.adminFlat],
      ['Pesanan dibatalkan diikutkan', s.includeCancelled ? 'Ya' : 'Tidak'],
      ['Pengembalian diikutkan', s.includeReturned ? 'Ya' : 'Tidak'],
      ['Belum dibayar diikutkan', s.includeUnpaid ? 'Ya' : 'Tidak'],
      [],
      ['Ringkasan'],
      ['Pesanan valid', k.orders],
      ['Baris produk valid', k.lines],
      ['Pesanan dibatalkan', k.cancelled],
      ['Tingkat pembatalan (%)', Number(k.cancelRate.toFixed(2))],
      ['Total qty terjual', k.qty],
      ['Omzet kotor (Rp)', Math.round(k.gross)],
      ['Total fee (Rp)', Math.round(k.fee)],
      ['Fee efektif (%)', Number(k.effectiveFeePct.toFixed(2))],
      ['Omzet bersih (Rp)', Math.round(k.net)],
      ['Rata-rata nilai pesanan (Rp)', Math.round(k.aov)],
      ['Jumlah pembeli', k.buyers],
      ['Baris dikecualikan', k.excluded],
      [],
      ['Catatan', 'Angka proyeksi pada lembar Proyeksi adalah estimasi statistik, bukan jaminan penjualan.']
    ];
    XLSX.utils.book_append_sheet(wb, sheet(summary, [34, 30, 22, 22, 22]), 'Ringkasan');

    /* Pesanan valid */
    var orders = [['No', 'Tgl checkout', 'Pembeli', 'Produk', 'SKU', 'Status', 'Harga satuan', 'Qty', 'Omzet kotor', 'Fee', 'Omzet bersih']];
    res.rows.forEach(function (r, i) {
      orders.push([
        i + 1, U.fmtDate(r.date), r.buyer, r.product, r.sku, r.statusLabel,
        Math.round(r.price), r.qty, Math.round(r.gross), Math.round(r.fee), Math.round(r.net)
      ]);
    });
    XLSX.utils.book_append_sheet(wb, sheet(orders, [6, 14, 22, 34, 16, 16, 14, 6, 14, 12, 14]), 'Pesanan Valid');

    /* Per produk */
    var prod = [['No', 'Produk', 'SKU', 'Qty', 'Pesanan', 'Harga rata-rata', 'Omzet kotor', 'Fee', 'Omzet bersih', 'Porsi omzet (%)', 'Tren 7 hari (%)']];
    res.products.forEach(function (p, i) {
      prod.push([
        i + 1, p.product, p.sku, p.qty, p.orderCount,
        Math.round(p.avgPrice), Math.round(p.gross), Math.round(p.fee), Math.round(p.net),
        Number(p.share.toFixed(2)), p.hasTrendBase ? Number(p.trend.toFixed(1)) : ''
      ]);
    });
    XLSX.utils.book_append_sheet(wb, sheet(prod, [6, 34, 16, 8, 10, 16, 14, 12, 14, 16, 16]), 'Per Produk');

    /* Per pembeli */
    var buy = [['No', 'Pembeli', 'Pesanan', 'Qty', 'Omzet kotor', 'Omzet bersih', 'Rata-rata per pesanan', 'Terakhir belanja']];
    res.buyers.forEach(function (b, i) {
      buy.push([
        i + 1, b.buyer, b.orderCount, b.qty,
        Math.round(b.gross), Math.round(b.net), Math.round(b.aov), U.fmtDate(b.last)
      ]);
    });
    XLSX.utils.book_append_sheet(wb, sheet(buy, [6, 26, 10, 8, 14, 14, 20, 16]), 'Per Pembeli');

    /* Harian */
    var daily = [['Tanggal', 'Pesanan', 'Qty', 'Omzet kotor', 'Fee', 'Omzet bersih']];
    res.daily.forEach(function (d) {
      daily.push([U.fmtDate(d.date), d.orders, d.qty, Math.round(d.gross), Math.round(d.fee), Math.round(d.net)]);
    });
    XLSX.utils.book_append_sheet(wb, sheet(daily, [14, 10, 8, 14, 12, 14]), 'Harian');

    /* Proyeksi */
    if (state.forecast && state.forecast.points.length) {
      var fc = [
        ['Proyeksi 30 hari ke depan'],
        ['Estimasi statistik dari tren historis. Bukan jaminan penjualan.'],
        ['Tingkat keyakinan', confidenceWord(state.forecast.confidence)],
        ['R kuadrat', Number(state.forecast.r2.toFixed(3))],
        [],
        ['Tanggal', 'Estimasi omzet bersih']
      ];
      state.forecast.points.forEach(function (p) {
        fc.push([U.fmtDate(p.date), Math.round(p.value)]);
      });
      fc.push([]);
      fc.push(['Total estimasi 30 hari', Math.round(state.forecast.total)]);
      XLSX.utils.book_append_sheet(wb, sheet(fc, [30, 22]), 'Proyeksi');
    }

    /* Stock advisor */
    if (state.stock && state.stock.length) {
      var st = [['Produk', 'SKU', 'Qty per hari', 'Proyeksi qty 30 hari', 'Estimasi omzet', 'Saran', 'Catatan']];
      state.stock.forEach(function (a) {
        st.push([
          a.product, a.sku, Number(a.velocity.toFixed(2)), Math.ceil(a.projectedQty),
          Math.round(a.projectedRevenue), adviceWord(a.status), a.note
        ]);
      });
      XLSX.utils.book_append_sheet(wb, sheet(st, [34, 16, 14, 20, 18, 16, 48]), 'Stock Advisor');
    }

    /* Dikecualikan */
    var exc = [['No', 'Tgl checkout', 'Pembeli', 'Produk', 'Status asli', 'Qty', 'Nilai', 'Alasan dikecualikan']];
    res.excluded.forEach(function (e, i) {
      exc.push([
        i + 1, e.rec.date ? U.fmtDate(e.rec.date) : '', e.rec.buyer, e.rec.product,
        e.rec.statusRaw, e.rec.qty, Math.round(e.rec.gross), e.reason
      ]);
    });
    XLSX.utils.book_append_sheet(wb, sheet(exc, [6, 14, 22, 34, 18, 8, 14, 26]), 'Dikecualikan');

    return wb;
  }

  function confidenceWord(c) {
    if (c === 'high') return 'Tinggi';
    if (c === 'medium') return 'Sedang';
    if (c === 'low') return 'Rendah';
    return 'Tidak tersedia';
  }

  function adviceWord(s) {
    if (s === 'restock') return 'Tambah stok';
    if (s === 'slow') return 'Tahan stok';
    if (s === 'steady') return 'Stabil';
    return 'Tidak bergerak';
  }

  function download(state) {
    var wb = build(state);
    var d = new Date();
    var name = 'rekap-shopee-' + d.getFullYear() + U.pad(d.getMonth() + 1) + U.pad(d.getDate()) + '.xlsx';
    XLSX.writeFile(wb, name, { compression: true });
    return name;
  }

  global.Exporter = { build: build, download: download, confidenceWord: confidenceWord, adviceWord: adviceWord };
})(window);
