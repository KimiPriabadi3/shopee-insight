/* ============================================================
   demo.js
   Synthetic dataset so the app can be explored without a real export.
   It is generated with Shopee-style headers and pushed through the same
   parser as a real file, so the demo exercises the real code path.
   Every figure here is invented. It is labelled as demo in the interface.
   ============================================================ */
(function (global) {
  'use strict';

  // Deterministic generator: the demo looks the same on every machine.
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  var CATALOG = [
    { name: 'Kaos Polos Cotton Combed 30s Hitam', sku: 'KP-30S-HTM', price: 68000,  weight: 16 },
    { name: 'Kaos Polos Cotton Combed 30s Putih', sku: 'KP-30S-PTH', price: 68000,  weight: 14 },
    { name: 'Kemeja Flanel Lengan Panjang Kotak', sku: 'KMJ-FLN-01', price: 145000, weight: 9 },
    { name: 'Celana Chino Slim Fit Navy',         sku: 'CLN-CHN-NV', price: 189000, weight: 8 },
    { name: 'Tote Bag Kanvas 12oz Custom',        sku: 'TB-KNV-12',  price: 55000,  weight: 12 },
    { name: 'Topi Baseball Distro Unisex',        sku: 'TP-BSB-01',  price: 62000,  weight: 7 },
    { name: 'Kaos Kaki Ankle 3 Pasang',           sku: 'KK-ANK-3P',  price: 35000,  weight: 11 },
    { name: 'Hoodie Fleece Oversize Mocca',       sku: 'HD-FLC-MC',  price: 215000, weight: 6 },
    { name: 'Sabuk Kulit Sintetis Pin Buckle',    sku: 'SB-KLT-01',  price: 79000,  weight: 5 },
    { name: 'Masker Kain 3 Ply Isi 5',            sku: 'MK-3PLY-5',  price: 28000,  weight: 4 },
    { name: 'Sarung Bantal Sofa 40x40 Linen',     sku: 'SBT-40-LN',  price: 42000,  weight: 6 },
    { name: 'Gantungan Kunci Akrilik Custom',     sku: 'GK-AKR-01',  price: 18000,  weight: 8 }
  ];

  // A handful of regulars who come back, plus a long tail of one-time buyers,
  // so the repeat-customer figures behave like a real small shop.
  var REGULARS = [
    'rizkyaditya_', 'nanda.putri88', 'toko_berkah_jaya', 'dewi.anggraini', 'bagusprasetyo',
    'siti.rahmawati', 'yudha_pratama', 'melaniasari', 'fajar.nugroho', 'intanpermata_id',
    'hendra.wijaya7', 'ayu_lestari', 'reza.maulana', 'nurul.hidayah', 'gilang_ramadhan',
    'tiara.oktaviani', 'andi.saputra', 'lia_kusuma', 'bayu.setiawan', 'rani.safitri'
  ];

  var NAME_A = ['adit', 'bagas', 'candra', 'dian', 'eka', 'fitri', 'galih', 'hana', 'indra', 'joko',
    'kiki', 'lutfi', 'maya', 'nadia', 'okta', 'panji', 'qori', 'rama', 'sinta', 'tari',
    'umar', 'vina', 'wahyu', 'yoga', 'zaki', 'arum', 'bimo', 'citra', 'danu', 'elsa'];
  var NAME_B = ['pratama', 'wijaya', 'santoso', 'lestari', 'hidayat', 'kurnia', 'permata', 'saputra',
    'anggraini', 'nugroho', 'firmansyah', 'maulana', 'safitri', 'rahayu', 'ramadhan'];
  var JOINER = ['.', '_', ''];

  function buildPool(rand, size) {
    var set = {}, pool = [];
    var guard = 0;
    while (pool.length < size && guard++ < size * 12) {
      var a = NAME_A[Math.floor(rand() * NAME_A.length)];
      var b = NAME_B[Math.floor(rand() * NAME_B.length)];
      var j = JOINER[Math.floor(rand() * JOINER.length)];
      var tail = rand() < 0.35 ? String(Math.floor(rand() * 90) + 10) : '';
      var name = a + j + b + tail;
      if (set[name]) continue;
      set[name] = true;
      pool.push(name);
    }
    return pool;
  }

  var STATUSES = ['Selesai', 'Selesai', 'Selesai', 'Selesai', 'Selesai', 'Sedang Dikirim', 'Perlu Dikirim'];

  var HEADERS = [
    'No. Pesanan', 'Status Pesanan', 'Waktu Pesanan Dibuat', 'Username (Pembeli)',
    'Nama Produk', 'Nomor Referensi SKU', 'Harga Setelah Diskon', 'Jumlah', 'Total Harga Produk'
  ];

  function pickWeighted(rand, items) {
    var total = items.reduce(function (a, x) { return a + x.weight; }, 0);
    var r = rand() * total;
    for (var i = 0; i < items.length; i++) {
      r -= items[i].weight;
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function generate(days) {
    days = days || 120;
    var rand = rng(20260908);
    var pool = buildPool(rand, 620);
    var rows = [];
    var today = U.startOfDay(new Date());
    var start = U.addDays(today, -(days - 1));
    var orderSeq = 100000;

    for (var i = 0; i < days; i++) {
      var date = U.addDays(start, i);
      var dow = date.getDay();
      var dom = date.getDate();

      // Base demand grows slowly, weekends run hotter, campaign dates spike.
      var base = 4 + i * 0.035;
      var weekendLift = (dow === 0 || dow === 6) ? 1.35 : (dow === 1 ? 0.85 : 1);
      var paydayLift = (dom >= 25 || dom <= 2) ? 1.25 : 1;
      var campaignLift = (dom === date.getMonth() + 1) ? 2.4 : 1;
      var noise = 0.65 + rand() * 0.8;

      var orders = Math.max(0, Math.round(base * weekendLift * paydayLift * campaignLift * noise));

      for (var o = 0; o < orders; o++) {
        orderSeq++;
        var orderNo = '2' + String(date.getFullYear()).slice(2) + U.pad(date.getMonth() + 1) + U.pad(dom) + 'K' + orderSeq;
        var buyer = rand() < 0.28
          ? REGULARS[Math.floor(rand() * REGULARS.length)]
          : pool[Math.floor(rand() * pool.length)];
        var hour = 8 + Math.floor(rand() * 14);
        var minute = Math.floor(rand() * 60);
        var stamp = date.getFullYear() + '-' + U.pad(date.getMonth() + 1) + '-' + U.pad(dom) +
                    ' ' + U.pad(hour) + ':' + U.pad(minute) + ':00';

        // Most orders are a single line, some carry two products.
        var lines = rand() < 0.22 ? 2 : 1;
        var status = STATUSES[Math.floor(rand() * STATUSES.length)];
        if (rand() < 0.055) status = 'Dibatalkan';
        else if (rand() < 0.02) status = 'Pengembalian Barang';

        for (var l = 0; l < lines; l++) {
          var item = pickWeighted(rand, CATALOG);
          var qty = rand() < 0.78 ? 1 : (rand() < 0.7 ? 2 : 3);
          // Occasional campaign discount.
          var price = campaignLift > 1 && rand() < 0.5
            ? Math.round(item.price * 0.85 / 500) * 500
            : item.price;

          rows.push([
            orderNo, status, stamp, buyer,
            item.name, item.sku, price, qty, price * qty
          ]);
        }
      }
    }

    return { file: 'contoh-pesanan-shopee.xlsx', sheet: 'Demo', headers: HEADERS, rows: rows, headerRow: 0, headerScore: HEADERS.length };
  }

  global.Demo = { generate: generate };
})(window);
