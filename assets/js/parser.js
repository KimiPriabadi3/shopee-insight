/* ============================================================
   parser.js
   Reads a marketplace order export and normalises it into records.
   Column names differ between export variants, so detection runs on
   an alias dictionary and every result stays overridable by the user.
   ============================================================ */
(function (global) {
  'use strict';

  var norm = U.norm, toNumber = U.toNumber, parseDate = U.parseDate;

  /* ---------- Field dictionary ---------- */

  var FIELDS = [
    { key: 'orderNo', label: 'Nomor pesanan', required: false },
    { key: 'date',    label: 'Tanggal checkout', required: true },
    { key: 'buyer',   label: 'Pembeli', required: false },
    { key: 'status',  label: 'Status pesanan', required: false },
    { key: 'product', label: 'Nama produk', required: false },
    { key: 'sku',     label: 'SKU', required: false },
    { key: 'price',   label: 'Harga satuan', required: true },
    { key: 'qty',     label: 'Jumlah', required: true },
    { key: 'total',   label: 'Total harga produk', required: false }
  ];

  // Exact normalised header names, checked first.
  var EXACT = {
    orderNo: ['no pesanan', 'nomor pesanan', 'no order', 'order id', 'order sn', 'kode pesanan',
              'no invoice', 'nomor invoice', 'nomor invoice pesanan'],
    date:    ['waktu pesanan dibuat', 'tgl checkout', 'tanggal checkout', 'tanggal pesanan',
              'waktu pembayaran dilakukan', 'order creation time', 'tanggal pembayaran',
              'waktu order dibuat', 'tanggal order', 'create time', 'tanggal transaksi'],
    buyer:   ['username pembeli', 'nama pembeli', 'pembeli', 'buyer username', 'nama penerima',
              'penerima', 'nama pelanggan', 'pelanggan', 'customer', 'username'],
    status:  ['status pesanan', 'status', 'order status', 'status terkini', 'status order'],
    product: ['nama produk', 'product name', 'nama barang', 'produk', 'nama item'],
    sku:     ['nomor referensi sku', 'nama sku', 'sku induk', 'sku', 'referensi sku', 'seller sku',
              'kode sku', 'kode variasi', 'nomor sku'],
    price:   ['harga setelah diskon', 'harga diskon', 'harga satuan', 'harga awal', 'harga jual',
              'harga produk', 'deal price', 'original price', 'harga'],
    qty:     ['jumlah', 'qty', 'quantity', 'kuantitas', 'jumlah produk di pesan', 'jumlah barang'],
    total:   ['total harga produk', 'subtotal produk', 'total penjualan produk', 'total harga',
              'total pembayaran', 'subtotal', 'total']
  };

  // Fallback substrings, checked only for fields still unassigned.
  var LOOSE = {
    orderNo: ['pesanan id', 'invoice'],
    date:    ['waktu', 'tanggal', 'tgl', 'date'],
    buyer:   ['pembeli', 'penerima', 'buyer', 'customer'],
    status:  ['status'],
    product: ['produk', 'product', 'barang'],
    sku:     ['sku', 'variasi'],
    price:   ['harga'],
    qty:     ['jumlah', 'qty', 'kuantitas'],
    total:   ['total', 'subtotal']
  };

  /* ---------- Status classification ---------- */

  var STATUS = [
    { kind: 'cancelled', label: 'Dibatalkan', match: ['batal', 'cancel'] },
    { kind: 'returned',  label: 'Pengembalian', match: ['pengembalian', 'dikembalikan', 'refund', 'return'] },
    { kind: 'unpaid',    label: 'Belum dibayar', match: ['belum dibayar', 'belum bayar', 'unpaid', 'menunggu pembayaran', 'wait payment'] }
  ];

  function classify(raw) {
    var s = norm(raw);
    if (!s) return { kind: 'valid', label: 'Tanpa status' };
    for (var i = 0; i < STATUS.length; i++) {
      for (var j = 0; j < STATUS[i].match.length; j++) {
        if (s.indexOf(STATUS[i].match[j]) > -1) {
          return { kind: STATUS[i].kind, label: STATUS[i].label };
        }
      }
    }
    return { kind: 'valid', label: String(raw).trim() };
  }

  /* ---------- Header detection ---------- */

  /** Score a row by how many known aliases it hits, to find the real header row. */
  function headerScore(row) {
    var hits = 0;
    for (var i = 0; i < row.length; i++) {
      var n = norm(row[i]);
      if (!n) continue;
      for (var key in EXACT) {
        if (EXACT[key].indexOf(n) > -1) { hits++; break; }
      }
    }
    return hits;
  }

  function findHeaderRow(matrix) {
    var best = -1, bestScore = 0;
    var limit = Math.min(matrix.length, 15);
    for (var r = 0; r < limit; r++) {
      var score = headerScore(matrix[r] || []);
      if (score > bestScore) { bestScore = score; best = r; }
    }
    if (best === -1) {
      // No aliases matched. Fall back to the first row with several filled cells.
      for (var k = 0; k < limit; k++) {
        var filled = (matrix[k] || []).filter(function (c) { return String(c == null ? '' : c).trim() !== ''; });
        if (filled.length >= 3) return { row: k, score: 0 };
      }
      return { row: 0, score: 0 };
    }
    return { row: best, score: bestScore };
  }

  /**
   * Map header names to fields. Exact matches win, loose matches fill the gaps,
   * and a column is never claimed by two fields.
   */
  function detectMapping(headers) {
    var mapping = {}, taken = {};
    var normed = headers.map(norm);
    var key, i;

    for (key in EXACT) {
      for (i = 0; i < normed.length; i++) {
        if (taken[i] || !normed[i]) continue;
        if (EXACT[key].indexOf(normed[i]) > -1) { mapping[key] = i; taken[i] = true; break; }
      }
    }

    for (key in LOOSE) {
      if (mapping[key] !== undefined) continue;
      for (i = 0; i < normed.length; i++) {
        if (taken[i] || !normed[i]) continue;
        var hit = LOOSE[key].some(function (frag) { return normed[i].indexOf(frag) > -1; });
        if (hit) { mapping[key] = i; taken[i] = true; break; }
      }
    }

    return mapping;
  }

  /* ---------- File reading ---------- */

  function readWorkbook(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Berkas tidak bisa dibaca.')); };
      reader.onload = function (e) {
        try {
          var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true });
          var sheetName = wb.SheetNames[0];
          if (!sheetName) throw new Error('Tidak ada lembar kerja di dalam berkas.');
          var matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
            header: 1, raw: true, defval: null, blankrows: false
          });
          resolve({ name: file.name, sheet: sheetName, matrix: matrix });
        } catch (err) {
          reject(new Error('Format berkas tidak dikenali: ' + err.message));
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Turn one workbook into a table: headers plus data rows as arrays.
   * Keeping rows as arrays lets the user remap columns later without re-reading.
   */
  function toTable(book) {
    var found = findHeaderRow(book.matrix);
    var headers = (book.matrix[found.row] || []).map(function (h, i) {
      var s = String(h == null ? '' : h).trim();
      return s || ('Kolom ' + (i + 1));
    });
    var rows = book.matrix.slice(found.row + 1).filter(function (r) {
      return r && r.some(function (c) { return c !== null && String(c).trim() !== ''; });
    });
    return {
      file: book.name,
      sheet: book.sheet,
      headerRow: found.row,
      headerScore: found.score,
      headers: headers,
      rows: rows
    };
  }

  /* ---------- Record building ---------- */

  /**
   * Build normalised records from a table plus a column mapping.
   * `price` falls back to total / qty when the export only carries a line total.
   */
  function buildRecords(table, mapping) {
    var out = [];
    var get = function (row, key) {
      var idx = mapping[key];
      return idx === undefined || idx === null ? null : row[idx];
    };

    for (var i = 0; i < table.rows.length; i++) {
      var row = table.rows[i];

      var qty = Math.round(toNumber(get(row, 'qty')));
      if (!qty) qty = 1;

      var total = toNumber(get(row, 'total'));
      var price = toNumber(get(row, 'price'));
      if (!price && total) price = total / qty;
      if (!total) total = price * qty;

      var date = parseDate(get(row, 'date'));
      var statusRaw = get(row, 'status');
      var st = classify(statusRaw);

      var product = String(get(row, 'product') || '').trim();
      var sku = String(get(row, 'sku') || '').trim();

      out.push({
        source: table.file,
        line: i + 1,
        orderNo: String(get(row, 'orderNo') || '').trim(),
        date: date,
        buyer: String(get(row, 'buyer') || '').trim() || 'Tanpa nama',
        statusRaw: statusRaw == null ? '' : String(statusRaw).trim(),
        statusKind: st.kind,
        statusLabel: st.label,
        product: product || sku || 'Tanpa nama produk',
        sku: sku || '-',
        price: price,
        qty: qty,
        gross: total
      });
    }
    return out;
  }

  /**
   * The same order line appearing in two overlapping exports should count once.
   * An order can legitimately repeat an identical line inside one file, so the
   * key carries how many times it has already occurred within its own file:
   * repeats inside a file survive, repeats across files do not.
   */
  function dedupe(records) {
    var perFile = {}, seen = {}, out = [], dropped = 0;

    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      var base = [
        r.orderNo, r.sku, r.product, r.qty, Math.round(r.gross),
        r.date ? U.dayKey(r.date) : ''
      ].join('|');

      var fileKey = r.source + '::' + base;
      perFile[fileKey] = (perFile[fileKey] || 0) + 1;
      var key = base + '#' + perFile[fileKey];

      if (r.orderNo && seen[key]) { dropped++; continue; }
      seen[key] = true;
      out.push(r);
    }
    return { records: out, dropped: dropped };
  }

  global.Parser = {
    FIELDS: FIELDS,
    readWorkbook: readWorkbook,
    toTable: toTable,
    detectMapping: detectMapping,
    buildRecords: buildRecords,
    dedupe: dedupe,
    classify: classify
  };
})(window);
