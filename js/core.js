/* Weatherclerk, https://weatherclerk.org, MIT License */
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

/* ---------- the station's words for the sky, and the picture that goes with them ---------- */
/* Weather-Display writes "Night_time/Snow_fall/Scattered_clouds_", in many wordings. The first line here that fits gives the text
   that the language files know. Keep in step with sky_table() and sky_words() in lib.php; tests/units.js compares them. */
var SKY = [[/^(stopped|recent|past)\b.*snow/, 'Stopped snowing'], [/^(stopped|recent|past)\b/, 'Stopped raining'], [/hail/, 'Hail'], [/thunder ?storm|lightning|t-?storm|thunder.+/, 'Thunderstorm'], [/freezing (rain|drizzle)/, 'Freezing rain'], [/sleet|ice pellets|\b(rain|drizzle)\b.*snow|snow.*\b(rain|drizzle)\b/, 'Sleet'], [/light.*snow|flurr/, 'Light snow'], [/moderate.*snow/, 'Moderate snow'], [/heavy.*snow|blizzard/, 'Heavy snow'], [/snow/, 'Snowfall'], [/light.*drizzle/, 'Light drizzle'], [/moderate.*drizzle/, 'Moderate drizzle'], [/heavy.*drizzle/, 'Heavy drizzle'], [/drizzle/, 'Drizzle'], [/very heavy.*(rain|shower)/, 'Very heavy rain'], [/heavy.*(rain|shower)/, 'Heavy rain'], [/moderate.*(rain|shower)/, 'Moderate rain'], [/light.*(rain|shower)/, 'Light rain'], [/\brain/, 'Raining'], [/shower/, 'Showers'], [/fog/, 'Fog'], [/mist/, 'Mist'], [/haz[ey]|smok[ey]/, 'Haze'], [/^few clouds/, 'A few clouds'], [/broken|^mainly cloudy/, 'Mostly cloudy'], [/^clear sky|^fine$/, 'Clear skies'], [/^wind/, 'Windy']];
/* The temperature of a wet thermometer (Stull, 2011). It decides whether snow melts on its way down: dry air keeps it frozen even at 3 °C. */
function wetBulb(t, hum) { var h = hum > 0 ? hum : 90; return t * Math.atan(0.151977 * Math.sqrt(h + 8.313659)) + Math.atan(t + h) - Math.atan(h - 1.676331) + 0.00391838 * Math.pow(h, 1.5) * Math.atan(0.023101 * h) - 4.686035; }
/* sent: the station's words; t in °C, hum in %, rate in mm a minute. The words often lag behind ("Stopped raining" while the gauge still counts),
   so measured rain comes first, except after snow and below 0.5 °C: then the gauge only melts what lies in it. */
function skyWords(sent, t, hum, rate) {
  var p = String(sent).toLowerCase().replace(/_/g, ' ').replace(/ -/g, '').split(/[\/\\]/), k = rate * 60, wet = !(k > 0) || !(t >= 0.5) ? '' : k < 2.5 ? 'Light rain' : k < 10 ? 'Moderate rain' : 'Heavy rain', o = [], i, j, c;
  for (i = 0; i < p.length; i++) {
    c = p[i].replace(/^\s+|\s+$/g, ''); if (!c) continue;
    for (j = 0; j < SKY.length && !SKY[j][0].test(c); j++) {}
    c = j < SKY.length ? SKY[j][1] : c.charAt(0).toUpperCase() + c.slice(1);
    if (/snow$|^Snowfall/.test(c) && wetBulb(t, hum) >= 0.5) c = 'Sleet';
    if (wet && /^(Stopped raining|Dry)$/.test(c)) continue;
    if (FALLS.test(c) || c === 'Stopped snowing') wet = '';
    if (o.indexOf(c) < 0) o.push(c);
  }
  if (wet) o.push(wet);
  return o;
}
var FALLS = /rain$|^Raining|rizzle$|^Showers|^Hail|^Thunder|^Sleet|snow$|^Snowfall/;
/* Icon codes: S sun, M moon, C small cloud, K big cloud (SK: the sun between big clouds); r rain, R heavy rain, s snow, x sleet, t thunder, f fog, w wind.
   The station's picture number often says something else than its words (sun and "Overcast", rain and "Snow fall"): then the words count. */
var WD = ['S', 'M', 'SC', 'SC', 'MC', 'SC', 'f', 'Sf', 'KR', 'SC', 'f', 'Mf', 'KR', 'K', 'Kr', 'MCr', 'Ks', 'Kt', 'K', 'SC', 'Kr', 'Kr', 'SCr', 'Kx', 'Kx', 'Ks', 'Ks', 'Ks', 'S', 'SCt', 'SCt', 'Kt', 'Kw', 'w', 'SC', 'Krw'];
function skyCode(icon, words) {
  var c = WD[icon] || 'K', w = words.join('|'), f = /Sleet/.test(w) ? 'x' : /Snowfall|(Light|Moderate|Heavy) snow/.test(w) ? 's' : /eavy rain/.test(w) ? 'R' : /(Light|Moderate|Freezing) rain|Raining|rizzle|Showers|Hail/.test(w) ? 'r' : '';
  if (/cloudy|overcast/i.test(w) && !/partly|clear patches|few|scattered/i.test(w)) c = c === 'w' ? 'Kw' : c.replace(/^[SM]C?/, 'K');
  else if (/^[SM]$/.test(c) && /cloud/i.test(w)) c += 'C';
  if (f) c = (/^[SM]$/.test(c) ? c + 'C' : c).replace(/[Rrsx]/g, '') + f;
  else if (/Stopped|Dry/.test(w)) c = c.replace(/[Rrsx]/g, '');
  return c;
}
/* The cold half of the year, when a dry overcast is a bright, even sheet: November to March, south of the equator May to September. Never in the tropics. */
function winter(time, lat) { var m = new Date(time).getUTCMonth(); return lat > 23.5 ? m > 9 || m < 3 : lat < -23.5 && m > 3 && m < 9; }
/* The measured sunlight (W/m²) as a share of what a clear sky gives with the sun at this height (Haurwitz, 1945).
   NaN when the sun is too low: then hills, haze and the angle of the sensor count for more than the clouds. */
function sunShare(solar, alt) { var z = Math.sin(alt * Math.PI / 180); return alt >= 5 && solar >= 0 ? solar / (1098 * z * Math.exp(-0.057 / z)) : NaN; }
/* "Cloudy" can be a closed grey sky or clouds with the sun shining through, and the sunlight tells which: below about 35% the sky stays closed (K),
   then the sun is seen between big clouds (SK), and from about 70% on with small ones (SC). Rain, snow, thunder and fog stay as they are.
   before: the code shown until now. It is kept a little past the limits, so the picture does not jump to and fro. */
function sunCode(code, share, before) {
  if (!/^Kw?$/.test(code) || !(share >= 0)) return code;
  var was = /^SC/.test(before) ? 2 : /^SK/.test(before) ? 1 : /^K/.test(before) ? 0 : -1;
  return code.replace('K', share >= 0.7 + (was === 2 ? -0.04 : was === 1 ? 0.04 : 0) ? 'SC' : share >= 0.35 + (was > 0 ? -0.04 : was === 0 ? 0.04 : 0) ? 'SK' : 'K');
}

return {
  winter: winter, skyWords: skyWords, skyCode: skyCode, sunShare: sunShare, sunCode: sunCode,
  UNITS: UNITS, SETS: SETS,
  setup: function (c) { if (c.units) use = c.units; if (c.zone) zone = c.zone; if (c.clock) twelve = +c.clock === 12; },
  units: function () { return use; }, value: value, change: change, label: label, decimals: decimals, fixed: fixed, show: show, read: read, beaufort: beaufort,
  local: local, utc: utc, time: time, minutes: minutes, p2: p2, step: step, places: places
};
})();
if (typeof module === 'object') module.exports = Core;
