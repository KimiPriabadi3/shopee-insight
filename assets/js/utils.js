/* ============================================================
   utils.js
   Formatting, DOM helpers, and small shared primitives.
   Plain globals on purpose: the app must run from file:// too.
   ============================================================ */
(function (global) {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Numbers and currency ---------- */

  var nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  var nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nfDec2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function num(v, dec) {
    if (!isFinite(v)) v = 0;
    if (dec === 2) return nfDec2.format(v);
    if (dec === 1) return nfDec.format(v);
    return nfInt.format(Math.round(v));
  }

  /** Full rupiah, for tables and tooltips where the exact figure matters. */
  function rp(v) {
    if (!isFinite(v)) v = 0;
    var neg = v < 0;
    return (neg ? '-' : '') + 'Rp' + nfInt.format(Math.abs(Math.round(v)));
  }

  /** Shortened rupiah, for KPI figures that must not overflow their cell. */
  function rpShort(v) {
    if (!isFinite(v)) v = 0;
    var neg = v < 0, a = Math.abs(v);
    var out;
    if (a >= 1e12) out = nfDec.format(a / 1e12) + ' T';
    else if (a >= 1e9) out = nfDec.format(a / 1e9) + ' M';
    else if (a >= 1e6) out = nfDec.format(a / 1e6) + ' jt';
    else if (a >= 1e4) out = nfInt.format(Math.round(a / 1e3)) + ' rb';
    else out = nfInt.format(Math.round(a));
    return (neg ? '-' : '') + 'Rp' + out;
  }

  function pct(v, dec) {
    if (!isFinite(v)) v = 0;
    return num(v, dec === undefined ? 1 : dec) + '%';
  }

  /* ---------- Dates ---------- */

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /** yyyy-mm-dd in local time. Used as the day key everywhere. */
  function dayKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function fmtDate(d) {
    if (!d) return '';
    return pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function fmtDateTime(d) {
    if (!d) return '';
    return fmtDate(d) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtDayLong(d) {
    return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()];
  }

  function fmtMonth(key) {
    var p = key.split('-');
    return MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0];
  }

  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function startOfDay(d) {
    var x = new Date(d.getTime());
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function daysBetween(a, b) {
    return Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
  }

  /**
   * Parse whatever the export threw at us: a real Date (SheetJS cellDates),
   * an Excel serial number, or one of the common Indonesian string layouts.
   */
  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;

    if (typeof v === 'number' && isFinite(v)) {
      // Excel serial: days since 1899-12-30, fractional part is time of day.
      if (v > 20000 && v < 80000) {
        var ms = Math.round((v - 25569) * 86400000);
        var d = new Date(ms);
        // Excel serials are timezone-free; pull back to local midnight.
        return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
      }
      return null;
    }

    var s = String(v).trim();
    if (!s) return null;

    // 2025-01-15 14:23:07 or 2025/01/15
    var m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }

    // 15-01-2025 or 15/01/2025, day first as Shopee exports it
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }

    var t = Date.parse(s);
    return isNaN(t) ? null : new Date(t);
  }

  /* ---------- Text ---------- */

  /** Fold a header or status into a comparable key. */
  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[ ​]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /** Numbers in exports arrive as "Rp 12.500", "12,500.00", or "12.500,00". */
  function toNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v == null) return 0;
    var s = String(v).replace(/[^\d,.\-]/g, '').trim();
    if (!s) return 0;

    var lastDot = s.lastIndexOf('.');
    var lastComma = s.lastIndexOf(',');

    if (lastDot > -1 && lastComma > -1) {
      // The rightmost separator is the decimal one.
      if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastComma > -1) {
      // "12,50" is decimal; "12,500" is a thousands group.
      s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
    } else if (lastDot > -1) {
      if (!/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
    }

    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function truncate(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  /* ---------- Preferences ---------- */

  var KEY = 'shopee-insight:prefs';

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch (e) { return {}; }
  }

  function savePrefs(obj) {
    try { localStorage.setItem(KEY, JSON.stringify(obj)); }
    catch (e) { /* private mode, blocked storage: preferences just do not persist */ }
  }

  /* ---------- Motion ---------- */

  function reducedMotion() {
    return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Count a figure up once, when a dataset arrives. State change, not decoration.
   */
  function countUp(el, to, render) {
    if (reducedMotion()) { el.textContent = render(to); return; }
    var from = 0, dur = 600, start = null;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = render(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- Toast ---------- */

  var ICON = { ok: 'i-check', warn: 'i-alert', err: 'i-alert', info: 'i-alert' };

  function toast(message, kind, ms) {
    var stack = $('#toasts');
    if (!stack) return;
    kind = kind || 'ok';

    var el = document.createElement('div');
    el.className = 'toast t-' + kind;
    el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    el.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#' + (ICON[kind] || ICON.ok) + '"/></svg><span></span>';
    el.lastChild.textContent = message;
    stack.appendChild(el);

    var life = ms || (kind === 'err' ? 6000 : 3600);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { el.remove(); }, 220);
    }, life);
  }

  global.U = {
    $: $, $$: $$,
    num: num, rp: rp, rpShort: rpShort, pct: pct, toNumber: toNumber,
    parseDate: parseDate, dayKey: dayKey, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    fmtDayLong: fmtDayLong, fmtMonth: fmtMonth, addDays: addDays, startOfDay: startOfDay,
    daysBetween: daysBetween, pad: pad, MONTHS: MONTHS, DAYS: DAYS,
    norm: norm, esc: esc, truncate: truncate, debounce: debounce,
    loadPrefs: loadPrefs, savePrefs: savePrefs,
    reducedMotion: reducedMotion, countUp: countUp, toast: toast
  };
})(window);
