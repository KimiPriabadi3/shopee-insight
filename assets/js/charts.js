/* ============================================================
   charts.js
   Chart.js wiring. Every colour is read from the CSS tokens, so the
   charts follow the theme instead of carrying their own palette.
   ============================================================ */
(function (global) {
  'use strict';

  var store = {};

  function token(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function palette() {
    return {
      text: token('--text'),
      text2: token('--text-2'),
      text3: token('--text-3'),
      line: token('--line'),
      surface: token('--surface'),
      accent: token('--accent'),
      pos: token('--pos'),
      neg: token('--neg'),
      warn: token('--warn'),
      info: token('--info'),
      ramp: [token('--c1'), token('--c2'), token('--c3'), token('--c4'), token('--c5')]
    };
  }

  function baseOptions(p) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: U.reducedMotion() ? false : { duration: 420, easing: 'easeOutCubic' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: p.surface,
          titleColor: p.text,
          bodyColor: p.text2,
          borderColor: p.line,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          boxWidth: 8,
          boxHeight: 8,
          boxPadding: 4,
          titleFont: { family: 'Plus Jakarta Sans', weight: '700', size: 12 },
          bodyFont: { family: 'Plus Jakarta Sans', weight: '600', size: 12 }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: p.line },
          ticks: { color: p.text3, font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, maxRotation: 0, autoSkipPadding: 16 }
        },
        y: {
          beginAtZero: true,
          grid: { color: p.line, drawTicks: false },
          border: { display: false },
          ticks: {
            color: p.text3,
            font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' },
            padding: 8,
            maxTicksLimit: 6,
            callback: function (v) { return U.rpShort(v).replace('Rp', ''); }
          }
        }
      }
    };
  }

  function destroy(id) {
    if (store[id]) { store[id].destroy(); delete store[id]; }
  }

  function make(id, config) {
    destroy(id);
    var el = document.getElementById(id);
    if (!el) return null;
    store[id] = new Chart(el.getContext('2d'), config);
    return store[id];
  }

  /* ---------- Individual charts ---------- */

  function trend(daily, fc) {
    var p = palette();
    var labels = daily.map(function (d) { return U.fmtDate(d.date).slice(0, 6); })
      .concat(fc.points.map(function (d) { return U.fmtDate(d.date).slice(0, 6); }));

    var actual = daily.map(function (d) { return d.net; })
      .concat(fc.points.map(function () { return null; }));

    // Repeat the last real value so the projected line starts where reality ended.
    var projected = daily.map(function (d, i) { return i === daily.length - 1 ? d.net : null; })
      .concat(fc.points.map(function (d) { return d.value; }));

    var opts = baseOptions(p);
    opts.plugins.tooltip.callbacks = {
      label: function (ctx) {
        if (ctx.parsed.y === null) return null;
        return ctx.dataset.label + ': ' + U.rp(ctx.parsed.y);
      }
    };

    return make('cTrend', {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Omzet bersih',
            data: actual,
            borderColor: p.accent,
            backgroundColor: 'transparent',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: p.accent,
            pointHoverBorderColor: p.surface,
            pointHoverBorderWidth: 2,
            tension: 0.3
          },
          {
            label: 'Proyeksi',
            data: projected,
            borderColor: p.info,
            backgroundColor: 'transparent',
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: p.info,
            pointHoverBorderColor: p.surface,
            pointHoverBorderWidth: 2,
            tension: 0.3
          }
        ]
      },
      options: opts
    });
  }

  function weekday(rowsByDay) {
    var p = palette();
    var opts = baseOptions(p);
    opts.plugins.tooltip.callbacks = {
      label: function (ctx) { return 'Rata-rata ' + U.rp(ctx.parsed.y); }
    };
    return make('cWeekday', {
      type: 'bar',
      data: {
        labels: rowsByDay.map(function (d) { return d.label.slice(0, 3); }),
        datasets: [{
          label: 'Rata-rata omzet bersih',
          data: rowsByDay.map(function (d) { return d.avg; }),
          backgroundColor: p.accent,
          borderRadius: 5,
          maxBarThickness: 34
        }]
      },
      options: opts
    });
  }

  function monthly(months) {
    var p = palette();
    var opts = baseOptions(p);
    opts.plugins.tooltip.callbacks = {
      label: function (ctx) { return ctx.dataset.label + ': ' + U.rp(ctx.parsed.y); }
    };
    opts.scales.x.stacked = true;
    opts.scales.y.stacked = true;
    // Two stacked series need naming; the other charts carry one series each.
    opts.plugins.legend = {
      display: true,
      position: 'bottom',
      labels: {
        color: p.text2,
        font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' },
        boxWidth: 8, boxHeight: 8, usePointStyle: true, pointStyle: 'circle', padding: 14
      }
    };
    return make('cMonthly', {
      type: 'bar',
      data: {
        labels: months.map(function (m) { return U.fmtMonth(m.key); }),
        datasets: [
          {
            label: 'Omzet bersih',
            data: months.map(function (m) { return m.net; }),
            backgroundColor: p.accent,
            borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 5, bottomRight: 5 },
            maxBarThickness: 44
          },
          {
            label: 'Fee platform',
            data: months.map(function (m) { return m.fee; }),
            backgroundColor: p.ramp[3],
            borderRadius: { topLeft: 5, topRight: 5, bottomLeft: 0, bottomRight: 0 },
            maxBarThickness: 44
          }
        ]
      },
      options: opts
    });
  }

  function horizontalBars(id, labels, values, color) {
    var p = palette();
    var opts = baseOptions(p);
    opts.indexAxis = 'y';
    opts.interaction = { mode: 'nearest', intersect: true };
    opts.scales = {
      x: {
        beginAtZero: true,
        grid: { color: p.line, drawTicks: false },
        border: { display: false },
        ticks: {
          color: p.text3, font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' },
          callback: function (v) { return U.rpShort(v).replace('Rp', ''); }
        }
      },
      y: {
        grid: { display: false },
        border: { color: p.line },
        ticks: { color: p.text2, font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, crossAlign: 'far' }
      }
    };
    opts.plugins.tooltip.callbacks = { label: function (ctx) { return U.rp(ctx.parsed.x); } };

    return make(id, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: color || p.accent,
          borderRadius: 4,
          maxBarThickness: 16
        }]
      },
      options: opts
    });
  }

  function doughnut(id, labels, values, colors, unit) {
    var p = palette();
    return make(id, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors,
          borderColor: p.surface,
          borderWidth: 2,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        animation: U.reducedMotion() ? false : { duration: 420 },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: p.text2,
              font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' },
              boxWidth: 8, boxHeight: 8, usePointStyle: true, pointStyle: 'circle', padding: 12
            }
          },
          tooltip: {
            backgroundColor: p.surface, titleColor: p.text, bodyColor: p.text2,
            borderColor: p.line, borderWidth: 1, padding: 10, cornerRadius: 8,
            titleFont: { family: 'Plus Jakarta Sans', weight: '700', size: 12 },
            bodyFont: { family: 'Plus Jakarta Sans', weight: '600', size: 12 },
            callbacks: {
              label: function (ctx) {
                var total = ctx.dataset.data.reduce(function (a, b) { return a + b; }, 0);
                var share = total ? ctx.parsed / total * 100 : 0;
                var v = unit === 'count' ? U.num(ctx.parsed) + ' pembeli' : U.rp(ctx.parsed);
                return ' ' + v + ' (' + U.pct(share, 1) + ')';
              }
            }
          }
        }
      }
    });
  }

  function topProducts(products) {
    var p = palette();
    var top = products.slice(0, 10);
    return horizontalBars(
      'cTopProducts',
      top.map(function (x) { return U.truncate(x.product, 32); }),
      top.map(function (x) { return x.net; }),
      p.accent
    );
  }

  function share(products) {
    var p = palette();
    var top = products.slice(0, 5);
    var rest = products.slice(5).reduce(function (a, x) { return a + Math.max(0, x.net); }, 0);
    var labels = top.map(function (x) { return U.truncate(x.product, 34); });
    var values = top.map(function (x) { return Math.max(0, x.net); });
    var colors = p.ramp.slice(0, top.length);
    if (rest > 0) {
      labels.push('Produk lainnya');
      values.push(rest);
      colors.push(p.text3);
    }
    return doughnut('cShare', labels, values, colors, 'money');
  }

  function topBuyers(buyers) {
    var p = palette();
    var top = buyers.slice(0, 10);
    return horizontalBars(
      'cTopBuyers',
      top.map(function (x) { return U.truncate(x.buyer, 28); }),
      top.map(function (x) { return x.net; }),
      p.ramp[1]
    );
  }

  function repeat(buyers) {
    var p = palette();
    var once = buyers.filter(function (b) { return b.orderCount <= 1; }).length;
    var many = buyers.length - once;
    return doughnut('cRepeat', ['Sekali beli', 'Pembeli ulang'], [once, many], [p.ramp[3], p.accent], 'count');
  }

  function destroyAll() {
    Object.keys(store).forEach(destroy);
  }

  global.Charts = {
    trend: trend, weekday: weekday, monthly: monthly,
    topProducts: topProducts, share: share, topBuyers: topBuyers, repeat: repeat,
    destroyAll: destroyAll
  };
})(window);
