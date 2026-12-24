/* Weatherclerk: units, local time and dates. Plain ES5, no page needed, so tests/core.js can run it in Node.
   Inside, everything is °C, m/s, hPa, mm (rain), cm (snow) and km; only show() and value() turn it into what the visitor sees. */
var Core = (function () {
'use strict';
// name: label, how many make one of ours, decimals, what is added. Keep in step with units() in lib.php
var UNITS = {
  temperature: { C: ['°C', 1, 1, 0], F: ['°F', 1.8, 1, 32] },
  wind: { 'm/s': ['m/s', 1, 1, 0], 'km/h': ['km/h', 3.6, 1, 0], mph: ['mph', 2.2369363, 1, 0], kn: ['kn', 1.9438445, 1, 0], Bft: ['Bft', 0, 0, 0] },
  pressure: { hPa: ['hPa', 1, 1, 0], mbar: ['mbar', 1, 1, 0], inHg: ['inHg', 0.02952998, 2, 0], mmHg: ['mmHg', 0.75006158, 1, 0] },
  rain: { mm: ['mm', 1, 1, 0], 'in': ['in', 0.03937008, 2, 0] },
  snow: { cm: ['cm', 1, 0, 0], 'in': ['in', 0.3937008, 1, 0] },
  distance: { km: ['km', 1, 0, 0], mi: ['mi', 0.62137119, 0, 0] }
};
var SETS = {
  metric: { temperature: 'C', wind: 'km/h', pressure: 'hPa', rain: 'mm', snow: 'cm', distance: 'km' },
  uk: { temperature: 'C', wind: 'mph', pressure: 'hPa', rain: 'mm', snow: 'cm', distance: 'mi' },
  us: { temperature: 'F', wind: 'mph', pressure: 'inHg', rain: 'in', snow: 'in', distance: 'mi' }
};
var BFTK = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64]; // Beaufort numbers begin at these knots
var use = SETS.metric, zone = [[0, 0]], twelve = false;
function unit(kind) { return UNITS[kind][use[kind]]; }
function beaufort(ms) { var b = 0; while (b < 12 && ms * 1.9438445 >= BFTK[b] - 0.001) b++; return b; }
function value(kind, x) { var q = unit(kind); return q[0] === 'Bft' ? (isNaN(x) ? NaN : beaufort(x)) : x * q[1] + q[3]; }
function change(kind, x) { return x * (unit(kind)[1] || 1); } // a difference: 1 °C is 1.8 °F, without the 32
function label(kind) { return unit(kind)[0]; }
function decimals(kind) { return unit(kind)[2]; }
function fixed(x, d) { return isNaN(x) ? '–' : (+x).toFixed(d).replace(/^-(0(?:\.0+)?)$/, '$1').replace('-', '−'); }
function show(kind, x, d) { return isNaN(x) ? '–' : fixed(value(kind, x), d === undefined ? decimals(kind) : d) + (kind === 'temperature' ? '' : ' ') + label(kind); }

/* A number with a unit as Weather-Display writes it in its monthly reports -> our unit. null: no such unit. about: the name of the line, which tells inches of rain from inches of mercury */
function read(x, name, about) {
  var k = name.toLowerCase().replace(/[°&;.\s\uFFFD]|deg/g, ''), press = /barom|pressure/i.test(about || '');
  if (k === 'c' || k === 'f') return { kind: 'temperature', x: k === 'f' ? (x - 32) / 1.8 : x };
  if (k === 'hpa' || k === 'mb' || k === 'mbar') return { kind: 'pressure', x: x };
  if (k === 'kpa') return { kind: 'pressure', x: x * 10 };
  if (k === 'mmhg') return { kind: 'pressure', x: x * 1.3332237 };
  if (k === 'inhg' || (press && (k === 'in' || k === 'inches'))) return { kind: 'pressure', x: x * 33.863886 };
  if (k === 'mm') return { kind: 'rain', x: x };
  if (k === 'in' || k === 'inches') return { kind: 'rain', x: x * 25.4 };
  if (k === 'm/s') return { kind: 'wind', x: x };
  if (k === 'km/h' || k === 'kmh' || k === 'kph') return { kind: 'wind', x: x / 3.6 };
  if (k === 'mph') return { kind: 'wind', x: x * 0.44704 };
  if (k === 'kts' || k === 'kt' || k === 'knots') return { kind: 'wind', x: x * 0.5144444 };
  if (k === 'km' || k === 'kms') return { kind: 'distance', x: x };
  if (k === 'miles' || k === 'mi') return { kind: 'distance', x: x * 1.609344 };
  return null;
}

/* ---------- time ---------- */
function ahead(ms) { var i = zone.length - 1; while (i > 0 && zone[i][0] > ms) i--; return zone[i][1] * 6e4; }
/* Local time at the station for a UTC time: a Date whose getUTC... functions give the local values */
function local(ms) { return new Date(ms + ahead(ms)); }
function utc(y, m, d, h, mi) { var g = Date.UTC(y, m - 1, d, h, mi), a = g - ahead(g), b = g - ahead(a); return b === a ? a : g - ahead(b) === b ? b : Math.max(a, b); }
function p2(n) { return (n < 10 ? '0' : '') + n; }
function time(h, m) { return twelve ? (h % 12 || 12) + ':' + p2(m) + '\u00a0' + (h % 24 < 12 ? 'am' : 'pm') : p2(h) + ':' + p2(m); }
/* '8:05 PM', '20:05' or '8:05_pm' -> minutes since midnight, NaN when there is no time in it */
function minutes(s) {
  var m = /(\d{1,2}):(\d{2})(?::\d{2})?[\s_]*([ap])?/i.exec(s || ''), h; if (!m) return NaN;
  h = +m[1]; if (m[3]) h = h % 12 + (/p/i.test(m[3]) ? 12 : 0);
  return h < 24 && +m[2] < 60 ? h * 60 + +m[2] : NaN;
}
/* A round step for about four lines on a graph, and the decimals its numbers need */
function step(span) { var s = Math.pow(10, Math.floor(Math.log(span / 4) / Math.LN10)), f = span / 4 / s; return s * (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1); }
function places(st) { return Math.max(0, -Math.floor(Math.log(st) / Math.LN10 + 1e-9)); }

return {
  UNITS: UNITS, SETS: SETS,
  setup: function (c) { if (c.units) use = c.units; if (c.zone) zone = c.zone; if (c.clock) twelve = +c.clock === 12; },
  units: function () { return use; }, value: value, change: change, label: label, decimals: decimals, fixed: fixed, show: show, read: read, beaufort: beaufort,
  local: local, utc: utc, time: time, minutes: minutes, p2: p2, step: step, places: places
};
})();
if (typeof module === 'object') module.exports = Core;
