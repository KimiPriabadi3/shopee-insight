/* ============================================================
   analytics.js
   Everything derived from the records: fees, totals, per product,
   per buyer, daily series, forecast, and the stock advisor.
   Pure functions, no DOM.
   ============================================================ */
(function (global) {
  'use strict';

  var dayKey = U.dayKey, addDays = U.addDays, startOfDay = U.startOfDay;

  var EXCLUDE_REASON = {
    cancelled: 'Pesanan dibatalkan',
    returned: 'Pengembalian atau refund',
    unpaid: 'Belum dibayar',
    nodate: 'Tanggal tidak terbaca',
    outrange: 'Di luar periode yang dipilih',
    novalue: 'Nilai atau jumlah kosong'
  };

  /* ---------- Main pipeline ---------- */

  function compute(records, s) {
    var feeRate = (Number(s.feePct) || 0) + (Number(s.servicePct) || 0);
    var flat = Number(s.adminFlat) || 0;
    var from = s.from ? startOfDay(s.from) : null;
    var to = s.to ? startOfDay(s.to) : null;

    var included = [], excluded = [];

    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      var reason = null;

      if (!r.date) reason = EXCLUDE_REASON.nodate;
      else if (from && startOfDay(r.date) < from) reason = EXCLUDE_REASON.outrange;
      else if (to && startOfDay(r.date) > to) reason = EXCLUDE_REASON.outrange;
      else if (!r.qty || !isFinite(r.gross)) reason = EXCLUDE_REASON.novalue;
      else if (r.statusKind === 'cancelled' && !s.includeCancelled) reason = EXCLUDE_REASON.cancelled;
      else if (r.statusKind === 'returned' && !s.includeReturned) reason = EXCLUDE_REASON.returned;
      else if (r.statusKind === 'unpaid' && !s.includeUnpaid) reason = EXCLUDE_REASON.unpaid;

      if (reason) {
        excluded.push({ rec: r, reason: reason });
      } else {
        included.push(r);
      }
    }

    // A flat admin fee belongs to the order, so spread it over that order's lines.
    var linesPerOrder = {};
    included.forEach(function (r) {
      var k = orderKey(r);
      linesPerOrder[k] = (linesPerOrder[k] || 0) + 1;
    });

    var rows = included.map(function (r) {
      var pctFee = r.gross * feeRate / 100;
      var flatShare = flat / linesPerOrder[orderKey(r)];
      var fee = pctFee + flatShare;
      return {
        src: r,
        date: r.date,
        buyer: r.buyer,
        product: r.product,
        sku: r.sku,
        statusKind: r.statusKind,
        statusLabel: r.statusLabel,
        price: r.price,
        qty: r.qty,
        gross: r.gross,
        fee: fee,
        net: r.gross - fee,
        orderKey: orderKey(r)
      };
    });

    return {
      rows: rows,
      excluded: excluded,
      kpi: summarise(rows, excluded, feeRate, flat),
      daily: dailySeries(rows),
      products: byProduct(rows),
      buyers: byBuyer(rows),
      weekday: byWeekday(rows),
      monthly: byMonth(rows),
      range: rangeOf(rows)
    };
  }

  function orderKey(r) {
    return r.orderNo || (r.buyer + '|' + (r.date ? dayKey(r.date) : 'x'));
  }

  /* ---------- Totals ---------- */

  function summarise(rows, excluded, feeRate, flat) {
    var gross = 0, fee = 0, net = 0, qty = 0;
    var orders = {}, buyers = {};

    rows.forEach(function (r) {
      gross += r.gross; fee += r.fee; net += r.net; qty += r.qty;
      orders[r.orderKey] = true;
      buyers[r.buyer] = true;
    });

    var cancelled = {}, returned = {}, unpaid = {};
    excluded.forEach(function (e) {
      var k = orderKey(e.rec);
      if (e.reason === EXCLUDE_REASON.cancelled) cancelled[k] = true;
      if (e.reason === EXCLUDE_REASON.returned) returned[k] = true;
      if (e.reason === EXCLUDE_REASON.unpaid) unpaid[k] = true;
    });

    var orderCount = Object.keys(orders).length;
    var cancelCount = Object.keys(cancelled).length;

    return {
      orders: orderCount,
      cancelled: cancelCount,
      returned: Object.keys(returned).length,
      unpaid: Object.keys(unpaid).length,
      cancelRate: orderCount + cancelCount > 0 ? cancelCount / (orderCount + cancelCount) * 100 : 0,
      qty: qty,
      gross: gross,
      fee: fee,
      net: net,
      feeRate: feeRate,
      flat: flat,
      effectiveFeePct: gross > 0 ? fee / gross * 100 : 0,
      aov: orderCount ? gross / orderCount : 0,
      buyers: Object.keys(buyers).length,
      lines: rows.length,
      excluded: excluded.length
    };
  }

  function rangeOf(rows) {
    if (!rows.length) return null;
    var min = rows[0].date, max = rows[0].date;
    rows.forEach(function (r) {
      if (r.date < min) min = r.date;
      if (r.date > max) max = r.date;
    });
    return { from: startOfDay(min), to: startOfDay(max), days: U.daysBetween(min, max) + 1 };
  }

  /* ---------- Series ---------- */

  /** Daily totals with gaps filled, so a quiet day reads as zero and not as absent. */
  function dailySeries(rows) {
    if (!rows.length) return [];
    var map = {};
    rows.forEach(function (r) {
      var k = dayKey(r.date);
      if (!map[k]) map[k] = { key: k, date: startOfDay(r.date), gross: 0, net: 0, fee: 0, qty: 0, orders: {} };
      map[k].gross += r.gross;
      map[k].net += r.net;
      map[k].fee += r.fee;
      map[k].qty += r.qty;
      map[k].orders[r.orderKey] = true;
    });

    var rng = rangeOf(rows);
    var out = [];
    for (var d = new Date(rng.from.getTime()); d <= rng.to; d = addDays(d, 1)) {
      var k = dayKey(d);
      var hit = map[k];
      out.push({
        key: k,
        date: new Date(d.getTime()),
        gross: hit ? hit.gross : 0,
        net: hit ? hit.net : 0,
        fee: hit ? hit.fee : 0,
        qty: hit ? hit.qty : 0,
        orders: hit ? Object.keys(hit.orders).length : 0
      });
    }
    return out;
  }

  function byProduct(rows) {
    var map = {};
    var now = rows.length ? rangeOf(rows).to : null;
    var cut1 = now ? addDays(now, -6) : null;   // last 7 days, inclusive
    var cut2 = now ? addDays(now, -13) : null;  // the 7 days before that

    rows.forEach(function (r) {
      var k = r.sku + '||' + r.product;
      if (!map[k]) {
        map[k] = {
          key: k, product: r.product, sku: r.sku,
          qty: 0, gross: 0, net: 0, fee: 0, orders: {},
          recent: 0, previous: 0, first: r.date, last: r.date, days: {}
        };
      }
      var p = map[k];
      p.qty += r.qty; p.gross += r.gross; p.net += r.net; p.fee += r.fee;
      p.orders[r.orderKey] = true;
      p.days[dayKey(r.date)] = true;
      if (r.date < p.first) p.first = r.date;
      if (r.date > p.last) p.last = r.date;
      if (cut1 && r.date >= cut1) p.recent += r.qty;
      else if (cut2 && r.date >= cut2) p.previous += r.qty;
    });

    var totalNet = rows.reduce(function (a, r) { return a + r.net; }, 0);

    return Object.keys(map).map(function (k) {
      var p = map[k];
      p.orderCount = Object.keys(p.orders).length;
      p.activeDays = Object.keys(p.days).length;
      p.avgPrice = p.qty ? p.gross / p.qty : 0;
      p.share = totalNet > 0 ? p.net / totalNet * 100 : 0;
      p.trend = p.previous > 0 ? (p.recent - p.previous) / p.previous * 100
              : (p.recent > 0 ? 100 : 0);
      p.hasTrendBase = p.previous > 0;
      delete p.orders; delete p.days;
      return p;
    }).sort(function (a, b) { return b.net - a.net; });
  }

  function byBuyer(rows) {
    var map = {};
    rows.forEach(function (r) {
      if (!map[r.buyer]) {
        map[r.buyer] = { buyer: r.buyer, qty: 0, gross: 0, net: 0, orders: {}, last: r.date };
      }
      var b = map[r.buyer];
      b.qty += r.qty; b.gross += r.gross; b.net += r.net;
      b.orders[r.orderKey] = true;
      if (r.date > b.last) b.last = r.date;
    });

    return Object.keys(map).map(function (k) {
      var b = map[k];
      b.orderCount = Object.keys(b.orders).length;
      b.aov = b.orderCount ? b.gross / b.orderCount : 0;
      delete b.orders;
      return b;
    }).sort(function (a, b) { return b.net - a.net; });
  }

  function byWeekday(rows) {
    var sum = [0, 0, 0, 0, 0, 0, 0], days = [{}, {}, {}, {}, {}, {}, {}];
    rows.forEach(function (r) {
      var d = r.date.getDay();
      sum[d] += r.net;
      days[d][dayKey(r.date)] = true;
    });
    return sum.map(function (v, i) {
      var n = Object.keys(days[i]).length;
      return { day: i, label: U.DAYS[i], total: v, avg: n ? v / n : 0, count: n };
    });
  }

  function byMonth(rows) {
    var map = {};
    rows.forEach(function (r) {
      var k = r.date.getFullYear() + '-' + U.pad(r.date.getMonth() + 1);
      if (!map[k]) map[k] = { key: k, gross: 0, net: 0, fee: 0, qty: 0 };
      map[k].gross += r.gross; map[k].net += r.net; map[k].fee += r.fee; map[k].qty += r.qty;
    });
    return Object.keys(map).sort().map(function (k) { return map[k]; });
  }

  /* ---------- Forecast ---------- */

  /**
   * Least-squares trend on daily net revenue, then a weekday index applied on
   * top so a Saturday projection does not inherit a Tuesday's average.
   * Returns projections plus the R squared so the interface can say how much
   * to trust them.
   */
  function forecast(daily, horizon) {
    horizon = horizon || 30;
    if (!daily || daily.length < 4) {
      return { points: [], slope: 0, r2: 0, confidence: 'none', dailyAvg: 0, total: 0 };
    }

    var n = daily.length;
    var sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (var i = 0; i < n; i++) {
      sx += i; sy += daily[i].net; sxy += i * daily[i].net; sxx += i * i;
    }
    var denom = n * sxx - sx * sx;
    var slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
    var intercept = (sy - slope * sx) / n;

    var mean = sy / n, ssTot = 0, ssRes = 0;
    for (i = 0; i < n; i++) {
      var pred = intercept + slope * i;
      ssTot += Math.pow(daily[i].net - mean, 2);
      ssRes += Math.pow(daily[i].net - pred, 2);
    }
    var r2 = ssTot === 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);

    // Weekday index, damped towards 1 so a single strong Friday cannot dominate.
    var wdSum = [0, 0, 0, 0, 0, 0, 0], wdCount = [0, 0, 0, 0, 0, 0, 0];
    daily.forEach(function (d) {
      var w = d.date.getDay();
      wdSum[w] += d.net; wdCount[w]++;
    });
    var wdIndex = wdSum.map(function (v, w) {
      if (!wdCount[w] || mean <= 0) return 1;
      var raw = (v / wdCount[w]) / mean;
      var damped = 1 + (raw - 1) * 0.6;
      return Math.min(1.6, Math.max(0.5, damped));
    });

    var last = daily[n - 1].date;
    var points = [], total = 0;
    for (var h = 1; h <= horizon; h++) {
      var d2 = addDays(last, h);
      var base = intercept + slope * (n - 1 + h);
      var value = Math.max(0, base * wdIndex[d2.getDay()]);
      total += value;
      points.push({ date: d2, key: dayKey(d2), value: value });
    }

    var confidence = n < 14 ? 'low' : (r2 >= 0.45 ? 'high' : (r2 >= 0.2 ? 'medium' : 'low'));

    return {
      points: points, slope: slope, r2: r2, confidence: confidence,
      dailyAvg: total / horizon, total: total, basisDays: n
    };
  }

  /* ---------- Stock advisor ---------- */

  /**
   * Per SKU: how fast it sells, what 30 days would need, and whether the last
   * two weeks say to restock or to hold back.
   */
  function stockAdvice(rows, products, horizon) {
    horizon = horizon || 30;
    if (!rows.length) return [];

    var rng = rangeOf(rows);
    var span = Math.max(1, rng.days);
    var window30 = addDays(rng.to, -29);
    var recentCut = addDays(rng.to, -6);
    var prevCut = addDays(rng.to, -13);

    var recentQty = {}, prevQty = {}, qty30 = {};
    rows.forEach(function (r) {
      var k = r.sku + '||' + r.product;
      if (r.date >= window30) qty30[k] = (qty30[k] || 0) + r.qty;
      if (r.date >= recentCut) recentQty[k] = (recentQty[k] || 0) + r.qty;
      else if (r.date >= prevCut) prevQty[k] = (prevQty[k] || 0) + r.qty;
    });

    var windowDays = Math.min(30, span);

    return products.map(function (p) {
      var q30 = qty30[p.key] || 0;
      var velocity = q30 / windowDays;
      var projected = velocity * horizon;
      var recent = recentQty[p.key] || 0;
      var prev = prevQty[p.key] || 0;

      var status, note;
      if (velocity <= 0) {
        status = 'sleep';
        note = 'Tidak ada penjualan dalam 30 hari terakhir.';
      } else if (prev > 0 && recent >= prev * 1.3) {
        status = 'restock';
        note = 'Permintaan naik ' + U.pct((recent - prev) / prev * 100, 0) + ' dibanding pekan sebelumnya.';
      } else if (prev > 0 && recent <= prev * 0.6) {
        status = 'slow';
        note = 'Permintaan turun ' + U.pct((prev - recent) / prev * 100, 0) + '. Tahan dulu penambahan stok.';
      } else if (velocity >= 1) {
        status = 'restock';
        note = 'Terjual sekitar ' + U.num(velocity, 1) + ' unit per hari secara konsisten.';
      } else {
        status = 'steady';
        note = 'Penjualan stabil di kisaran ' + U.num(velocity, 1) + ' unit per hari.';
      }

      return {
        key: p.key, product: p.product, sku: p.sku,
        velocity: velocity,
        projectedQty: projected,
        projectedRevenue: projected * p.avgPrice,
        status: status,
        note: note
      };
    }).filter(function (a) { return a.velocity > 0; })
      .sort(function (a, b) { return b.projectedRevenue - a.projectedRevenue; });
  }

  /* ---------- Shopping calendar ---------- */

  var ANNUAL = [
    { m: 1,  d: 1,  name: 'Kampanye 1.1', tip: 'Awal tahun, banyak pembeli menghabiskan sisa anggaran belanja.' },
    { m: 2,  d: 2,  name: 'Kampanye 2.2', tip: '' },
    { m: 3,  d: 3,  name: 'Kampanye 3.3', tip: '' },
    { m: 4,  d: 4,  name: 'Kampanye 4.4', tip: '' },
    { m: 5,  d: 5,  name: 'Kampanye 5.5', tip: '' },
    { m: 6,  d: 6,  name: 'Kampanye 6.6', tip: 'Puncak semester pertama, biasanya salah satu yang terbesar.' },
    { m: 7,  d: 7,  name: 'Kampanye 7.7', tip: '' },
    { m: 8,  d: 8,  name: 'Kampanye 8.8', tip: '' },
    { m: 9,  d: 9,  name: 'Kampanye 9.9', tip: '' },
    { m: 10, d: 10, name: 'Kampanye 10.10', tip: '' },
    { m: 11, d: 11, name: 'Harbolnas 11.11', tip: 'Salah satu hari belanja terbesar sepanjang tahun.' },
    { m: 12, d: 12, name: 'Harbolnas 12.12', tip: 'Penutup tahun, biasanya menyaingi 11.11.' },
    { m: 12, d: 25, name: 'Natal', tip: 'Musim hadiah, produk bernuansa kado naik.' }
  ];

  // Approximate, and always labelled as such in the interface.
  var APPROX = [
    { date: '2027-02-08', name: 'Awal Ramadan', tip: 'Perkiraan. Permintaan kebutuhan pokok dan busana naik lebih awal.' },
    { date: '2027-03-09', name: 'Idul Fitri', tip: 'Perkiraan. Puncak belanja tahunan, siapkan stok jauh hari.' },
    { date: '2026-02-17', name: 'Awal Ramadan', tip: 'Perkiraan.' },
    { date: '2026-03-20', name: 'Idul Fitri', tip: 'Perkiraan.' }
  ];

  function upcomingEvents(today, horizonDays, rows) {
    var start = startOfDay(today);
    var end = addDays(start, horizonDays);
    var list = [];

    // Annual campaign dates, this year and next.
    var years = [start.getFullYear(), start.getFullYear() + 1];
    years.forEach(function (y) {
      ANNUAL.forEach(function (ev) {
        var d = new Date(y, ev.m - 1, ev.d);
        if (d >= start && d <= end) {
          list.push({ date: d, name: ev.name, tip: ev.tip, approx: false, annual: true, day: ev.d });
        }
      });
    });

    APPROX.forEach(function (ev) {
      var p = ev.date.split('-');
      var d = new Date(+p[0], +p[1] - 1, +p[2]);
      if (d >= start && d <= end) {
        list.push({ date: d, name: ev.name, tip: ev.tip, approx: true, annual: true, day: d.getDate() });
      }
    });

    // Payday window recurs every month.
    for (var k = 0; k < 4; k++) {
      var pd = new Date(start.getFullYear(), start.getMonth() + k, 25);
      if (pd >= start && pd <= end) {
        list.push({ date: pd, name: 'Pekan gajian', tip: 'Tanggal 25 sampai awal bulan, daya beli biasanya naik.', approx: false, annual: false, day: 25 });
      }
    }

    list.sort(function (a, b) { return a.date - b.date; });

    // Attach the product that historically sold best around a similar date.
    return list.slice(0, 8).map(function (ev) {
      ev.top = topProductNear(rows, ev);
      ev.inDays = U.daysBetween(start, ev.date);
      return ev;
    });
  }

  function topProductNear(rows, ev) {
    if (!rows.length) return null;
    var tally = {}, hits = 0;

    rows.forEach(function (r) {
      var near = ev.annual
        ? (r.date.getMonth() === ev.date.getMonth() && Math.abs(r.date.getDate() - ev.day) <= 3)
        : (Math.abs(r.date.getDate() - ev.day) <= 3);
      if (!near) return;
      hits++;
      var k = r.product;
      tally[k] = (tally[k] || 0) + r.qty;
    });

    if (hits < 3) return null;
    var best = null;
    Object.keys(tally).forEach(function (k) {
      if (!best || tally[k] > best.qty) best = { product: k, qty: tally[k] };
    });
    return best;
  }

  global.Analytics = {
    compute: compute,
    forecast: forecast,
    stockAdvice: stockAdvice,
    upcomingEvents: upcomingEvents,
    EXCLUDE_REASON: EXCLUDE_REASON
  };
})(window);
