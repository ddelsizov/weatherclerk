/* Weatherclerk: the pages. Plain ES5, no libraries, works from IE10 up.
   Data: clientraw.txt (live), clientrawextra.txt (24 h history and records), api.php (everything else).
   What this station has and how it wants to be shown comes from settings.php through CONFIG (see page_config() in page.php). */
(function () {
'use strict';

/* ---------- helpers ---------- */
var app = document.getElementById('app');
var LANGS = CONFIG.langs, MANY = LANGS.length > 1; // code, short name, own name, flag
var HOME = CONFIG.at, SOUTH = HOME.lat < 0, HAS = CONFIG.has, CARDS = CONFIG.cards;
var lang = CONFIG.lang, D = {}, EN = (window.LANG && LANG.en) || {}, page = 'home', arg = '';
var raw = null, extra = null, tags = null, station = null;   // latest data
var V = {}, seen = {}, lost = {}, bad = 0, run = 0, updates = 0, paused = false, timer = null, chgTimer = null;

function store(k, v) {
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
  return null;
}
/* A text in the visitor's language, otherwise in English. Places and units in it are filled in, as in text() in lib.php */
function t(s) { var x = D[s] || EN[s] || s; return typeof x === 'string' && x.indexOf('{') >= 0 ? names(x) : x; }
function mine(x) { var k; if (x && typeof x === 'object') { if (x[lang] || x.en) return x[lang] || x.en; for (k in x) return x[k]; } return x || ''; } // a setting with one text per language
function names(x) {
  x = x.replace(/\{place\}/g, function () { return mine(CONFIG.place); }).replace(/\{region\}/g, function () { return mine(CONFIG.region) || mine(CONFIG.place); });
  if (D._in) x = x.replace(new RegExp(D._in[0], 'g'), D._in[1]);
  return x.replace(/\{(t|wind|km|june|december|daydiff)(?::(-?[\d.]+))?\}/g, function (a, k, q) {
    if (k === 't') return Core.show('temperature', +q, 0);
    if (k === 'wind') return Core.label('distance') === 'mi' ? 'mph' : 'km/h';
    if (k === 'km') return q ? big(Core.value('distance', +q), -2) + ' ' + Core.label('distance') : Core.label('distance');
    if (k === 'daydiff') return String(Math.round(Math.abs(dayHours(23.44) - dayHours(-23.44))));
    return fx(Math.max(0, 90 - Math.abs(HOME.lat - (k === 'june' ? 23.44 : -23.44))), 0);
  });
}
function dayHours(dec) { // length of the day when the sun is this far north
  var r = Math.PI / 180, c = (Math.sin(-0.833 * r) - Math.sin(HOME.lat * r) * Math.sin(dec * r)) / (Math.cos(HOME.lat * r) * Math.cos(dec * r));
  return c >= 1 ? 0 : c <= -1 ? 24 : Math.acos(c) / r / 7.5;
}
function esc(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function T(s) { return esc(t(s)); }
function map(a, f) { var s = ''; for (var i = 0; i < a.length; i++) s += f(a[i], i); return s; }
// Weather terms with an explanation (the texts are g_... in the language files): id, name in the glossary, labels that open the explanation. Keep in step with terms() in page.php
var TERMS = [
  ['temp', 'Average temperature', ['Average temperature']],
  ['gdd', 'Growing degrees days', ['Growing degrees days']],
  ['corn', 'Corn growing degree days', ['Corn growing degree days']],
  ['frost', 'Frost days', ['Frost days']],
  ['ice', 'Ice days', ['Ice days']],
  ['cold', 'Very cold days', ['Very cold days']],
  ['feels', 'Feels like', ['Feels like']],
  ['heat', 'Heat index', ['Maximum heat index']],
  ['chill', 'Wind chill', ['Lowest wind chill']],
  ['dew', 'Dew Point', ['Dew Point', 'Average dewpoint']],
  ['press', 'Barometer', ['Barometer', 'Average barometer', 'Highest pressure', 'Lowest pressure']],
  ['gust', 'Gust', ['Gust', 'Strongest gust', 'Maximum gust speed']],
  ['bft', 'Beaufort scale', []],
  ['run', 'Wind run', ['Wind run', 'Daily wind run', 'Total windrun', 'Wind run today']],
  ['rate', 'Rain intensity', ['Rain Rate']],
  ['uv', 'UV Index', ['UV Index']],
  ['solar', 'Solar Radiation', ['Solar Radiation']],
  ['sun', 'Sunshine hours', ['Sunshine hours month to date']],
  ['et', 'Evapotranspiration', ['Evapotranspiration']],
  ['mag', 'Magnitude', ['Magnitude']],
  // the sun and the moon: a group of their own in the glossary
  ['golden', 'Golden hour', ['Golden hour'], 1],
  ['blue', 'Blue hour', ['Blue hour'], 1],
  ['twilight', 'Twilight', ['Twilight'], 1],
  ['daylight', 'Daylight', ['Daylight'], 1],
  ['height', 'Height above the horizon', ['Height above the horizon'], 1],
  ['solstice', 'Solstice', ['Summer Solstice', 'Winter Solstice', 'Since the summer solstice', 'Since the winter solstice'], 1],
  ['equinox', 'Equinox', ['Vernal Equinox', 'Autumn Equinox'], 1],
  ['phase', 'Moon phases', ['Moon phases'], 1],
  ['newmoon', 'New Moon', ['New Moon'], 1],
  ['quarter', 'First and last quarter', ['First Quarter Moon', 'Last Quarter Moon'], 1],
  ['fullmoon', 'Full Moon', ['Full Moon'], 1],
  ['super', 'Supermoon', ['Next supermoon'], 1],
  ['apsis', 'Perigee and apogee', ['Nearest', 'Farthest'], 1],
  ['eclsun', 'Solar eclipse', ['Partial solar eclipse', 'Total solar eclipse', 'Annular solar eclipse'], 1],
  ['eclmoon', 'Lunar eclipse', ['Partial lunar eclipse', 'Total lunar eclipse'], 1]], TERM = {};
map(TERMS, function (x) { map(x[2], function (k) { TERM[k] = x[0]; }); });
function term(id, html) { return '<button type="button" class="gl" data-do="gl" data-g="' + id + '" aria-expanded="false">' + html + '</button>'; }
function L(s) { return TERM.hasOwnProperty(s) ? term(TERM[s], T(s)) : T(s); } // a label, with its explanation if there is one
function url(p, a, l) { // ready for use in html; the language only when there is more than one
  var o = []; if (MANY) o.push('lang=' + (l || lang)); if (p !== 'home') o.push('p=' + p); if (a) o.push('m=' + a); return '?' + o.join('&amp;');
}
/* Tells screen readers about loading, errors and stale data. Lives outside #app, so it survives page changes. */
var box = document.createElement('div'); box.className = 'sr'; box.setAttribute('role', 'status'); document.body.appendChild(box);
function say(s) { if (box.textContent !== s) box.textContent = s; }
function $(sel, el) { return (el || document).querySelector(sel); }
function $$(sel, el) { return (el || document).querySelectorAll(sel); }
function num(x) { var m = /[-+]?\d+(?:[.,]\d+)?/.exec(String(x)); return m ? parseFloat(m[0].replace(',', '.')) : NaN; }
var fx = Core.fixed, p2 = Core.p2;
function hm(s) { var m = Core.minutes(s); return isNaN(m) ? '–' : Core.time(Math.floor(m / 60), m % 60); }
function clock(ms) { if (isNaN(ms)) return '–'; var d = Core.local(ms + 3e4); return Core.time(d.getUTCHours(), d.getUTCMinutes()); } // a UTC time, to the nearest minute
/* A value with its unit: q('wind', 3.2) gives "11.5 km/h" with a small unit, bare() only the number */
function q(kind, x, d) { return isNaN(x) ? '–' : bare(kind, x, d) + ' <small>' + Core.label(kind) + '</small>'; }
function bare(kind, x, d) { return fx(Core.value(kind, x), d === undefined ? Core.decimals(kind) : d); }
function big(x, d) { var s = String(d < 0 ? Math.round(x / 100) * 100 : Math.round(x)); return s.replace(/(\d)(?=(\d{3})+$)/g, '$1\u00a0'); }
function many(k, one, more) { return k + ' ' + (D._de && k > 19 && (k % 100 > 19 || k % 100 === 0) ? D._de + ' ' : '') + T(k === 1 ? one : more); } // Romanian puts a word after larger numbers

function get(url, cb, latin) {
  var x = new XMLHttpRequest();
  x.open('GET', url, true);
  x.timeout = 30000;
  if (latin && x.overrideMimeType) x.overrideMimeType('text/plain; charset=ISO-8859-1');
  x.onreadystatechange = function () {
    if (x.readyState !== 4) return;
    var ok = x.status === 200;
    cb(ok ? x.responseText : null);
  };
  x.send(null);
}
function api(q, cb) {
  get(CONFIG.api + '?q=' + q, function (s) {
    var d = null;
    try { d = JSON.parse(s); } catch (e) {}
    cb(d && !d.error ? d : null);
  });
}

function dmy(d) { return dayMonth(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()); }
function dt(ms) { var d = Core.local(ms); return dmy(d) + ' ' + Core.time(d.getUTCHours(), d.getUTCMinutes()); }
function dayName(ymd) { var p = ymd.split('-'); return t(DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]); }

var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
var BFT = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane'];
function dir(deg) { return DIRS[Math.floor(((parseInt(deg, 10) + 11) / 22.5) % 16)]; }
function ms(kts) { return kts * 0.514444; }

/* ---------- styles (all dark enough for white text) ---------- */
var THEMES = [['Black', '#202020', '#d5d5d5', 1], ['Blue', '#123d6b', '#175a9c'], ['Dark', '#24596a', '#7fd0de', 1], ['Fall', '#750000'], ['Green', '#00745b'],
  ['Ice Tea', '#786032'], ['Mocha', '#112637'], ['Orange', '#b05800'], ['Pastel', '#58749f'], ['Purple', '#800080'], ['Red', '#993333'],
  ['Salmon', '#bf4a1c'], ['Silver', '#5f5f5f'], ['Spring', '#4a7a0e'], ['Taupe', '#3a7780'], ['Teal', '#006666']];
(function (only) { var i; if (only.length) for (i = THEMES.length - 1; i >= 0; i--) if (only.indexOf(THEMES[i][0]) < 0) THEMES.splice(i, 1); })(CONFIG.themes);
var theme = CONFIG.theme;
function applyTheme() {
  var i, th = THEMES[0];
  for (i = 0; i < THEMES.length; i++) if (THEMES[i][0] === theme) th = THEMES[i];
  var bg = th[1], ink = th[2] || th[1], css = '.btn,.mag button.on,.foot{background-color:' + bg + '}a,.lnk{color:' + ink + '}', k = th[0] === 'Blue' || th[0] === 'Black' ? 1 : 0.55, rgb = [];
  for (i = 1; i < 6; i += 2) rgb.push(Math.round(parseInt(bg.substr(i, 2), 16) * k)); // the glass of the menus: darker than the theme, so white text stays readable over a white page
  function glass(c) { return '.nav ul ul{background-color:' + c + '}@media (max-width:980px){.nav{background-color:' + c + '}}'; }
  css += glass('rgb(' + rgb + ')') + '@supports ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){' + glass('rgba(' + rgb + ',.82)') + '}';
  var el = document.getElementById('accent');
  if (!el) { el = document.createElement('style'); el.id = 'accent'; document.getElementsByTagName('head')[0].appendChild(el); }
  while (el.firstChild) el.removeChild(el.firstChild);
  el.appendChild(document.createTextNode(css));
  document.body.className = (th[3] ? 'dark ' : '') + 't-' + th[0].toLowerCase().replace(' ', '-');
}

/* ---------- pictures ---------- */
/* Icon codes: S sun, M moon, C small cloud, K big cloud; r rain, R heavy rain, s snow, x sleet, t thunder, f fog, w wind */
var WD = ['S', 'M', 'SC', 'SC', 'MC', 'SC', 'f', 'Sf', 'KR', 'SC', 'f', 'Mf', 'KR', 'K', 'Kr', 'MCr', 'Ks', 'Kt', 'K', 'SC', 'Kr', 'Kr', 'SCr', 'Kx', 'Kx', 'Ks', 'Ks', 'Ks', 'S', 'SCt', 'SCt', 'Kt', 'Kw', 'w', 'SC', 'Krw'];
var WC = ['Kw', 'Kw', 'Kw', 'Kt', 'Kt', 'Kx', 'Kx', 'Kx', 'Kx', 'Kr', 'Kx', 'Kr', 'Kr', 'Ks', 'Ks', 'Ks', 'Ks', 'Kx', 'Kx', 'f', 'f', 'f', 'f', 'w', 'w', 'Ks', 'K', 'MC', 'SC', 'MC', 'SC', 'M', 'S', 'MC', 'SC', 'Kx', 'S', 'SCt', 'SCt', 'SCr', 'KR', 'SCs', 'Ks', 'Ks', 'K', 'MCr', 'MCs', 'MCt'];
var SUN = '<g class="ic-s"><circle cx="0" cy="0" r="13" stroke="none"/><path d="M0-19v-7M0 19v7M-19 0h-7M19 0h7M-13.4-13.4l-5-5M13.4 13.4l5 5M-13.4 13.4l-5 5M13.4-13.4l5-5" stroke-width="4" stroke-linecap="round" fill="none"/></g>';
var MOON = '<path class="ic-m" d="M6-19A20 20 0 1 0 19 8 16 16 0 0 1 6-19z"/>';
var CLOUD = '<path class="ic-c" d="M22 50a12 12 0 0 1-1-24 16 16 0 0 1 30-6 14 14 0 0 1 21 11 10 10 0 0 1 0 19z"/>';
function lines(xs, len) { return map(xs, function (x) { return '<path class="ic-d" stroke-width="3.5" stroke-linecap="round" d="M' + x + ' 57l-' + (len / 3) + ' ' + len + '"/>'; }); }
function flakes(xs) { return map(xs, function (x, i) { var y = 61 + (i % 2) * 9; return '<path class="ic-d" stroke-width="2.4" stroke-linecap="round" d="M' + (x - 4) + ' ' + y + 'h8M' + (x - 2) + ' ' + (y - 3.5) + 'l4 7M' + (x + 2) + ' ' + (y - 3.5) + 'l-4 7"/>'; }); }
/* One small icon per measurement. Its colour comes from the m-... class around it (see style.css). */
var MI = {
  temp: 'M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z', wind: 'M3 9h10a2.5 2.5 0 1 0-2.5-2.5M3 14h14a3 3 0 1 1-3 3M3 19h6',
  hum: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 14.5a3 3 0 0 0 3 2.8', baro: 'M12 21a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM12 13l3.5-3.5M12 5v2.5M4 13h2.5M17.5 13H20',
  rain: 'M7.5 14a4 4 0 0 1 0-8 5 5 0 0 1 9.3 1.5 3.3 3.3 0 0 1 .2 6.5zM8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z', quake: 'M2 12h4l3-7 4 14 3-9 2 2h4', bolt: 'M13 2L5 14h6l-1 8 8-12h-6z'
};
function mi(m) { return '<svg class="mi" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + MI[m] + '"/></svg>'; }
function chip(m) { return m ? '<span class="chip mc">' + mi(m) + '</span>' : ''; }
function icon(code, label) {
  function has(c) { return code.indexOf(c) >= 0; }
  var s = '', cloudy = has('C') || has('K'), orb = has('S') ? SUN : has('M') ? MOON : '';
  if (orb) s += '<g transform="translate(' + (cloudy ? '58 24' : '45 42') + ') scale(' + (cloudy ? 0.8 : 1.35) + ')">' + orb + '</g>';
  if (cloudy) s += '<g transform="translate(' + (has('C') ? '0 8' : '0 2') + ')">' + CLOUD + '</g>';
  if (has('R')) s += lines([28, 39, 50, 61, 72], 16);
  else if (has('r')) s += lines([32, 46, 60], 13);
  if (has('s')) s += flakes([30, 46, 62]);
  if (has('x')) s += lines([32, 62], 13) + flakes([47]);
  if (has('t')) s += '<path class="ic-t" d="M48 50l-12 19h9l-4 16 16-22h-10l6-13z"/>';
  if (has('f') || (has('w') && !cloudy)) s += '<path class="ic-w" stroke-width="4.5" stroke-linecap="round" d="M16 ' + (orb ? 60 : 32) + 'h50M26 ' + (orb ? 70 : 45) + 'h50M18 ' + (orb ? 80 : 58) + 'h42"/>';
  if (has('w') && cloudy) s += '<path class="ic-w" stroke-width="4" stroke-linecap="round" d="M20 80h44"/>';
  return '<svg viewBox="0 0 90 90" role="img" aria-label="' + esc(label) + '">' + s + '</svg>';
}
var SEAS = '<g fill="#c9bc85" opacity=".45"><circle cx="24" cy="23" r="6"/><circle cx="40" cy="36" r="8"/><circle cx="23" cy="43" r="4"/></g>'; // the dark spots, the same on every moon
function moonSvg(pct, waxing) { // south of the equator the other side is lit
  var f = Math.max(0, Math.min(1, pct / 100)), r = 30, rx = r * Math.abs(1 - 2 * f);
  return '<svg viewBox="0 0 64 64" role="img" aria-label="' + T('Moon') + ' ' + pct + '%"><circle cx="32" cy="32" r="30" fill="#4b5a6a"/><g transform="translate(32 32) scale(' + (waxing !== SOUTH ? 1 : -1) +
    ' 1)"><path fill="#f0e6b8" d="M0-30A30 30 0 0 1 0 30A' + rx + ' 30 0 0 ' + (f < 0.5 ? 0 : 1) + ' 0-30z"/></g>' + SEAS + '</svg>';
}
/* The wind on a classic compass rose: a star of eight points, one side of each in the shade. The pointer on the ring is where the wind comes from; there is none when it is calm. */
function rose(deg, calm) {
  var mark = '" transform="rotate(' + (+deg) + ' 60 60)" d="M60 10L51.5 -3h17z"/>';
  function turned(from, step, draw) { var s = '', a; for (a = from; a < 360; a += step) s += '<g transform="rotate(' + a + ' 60 60)">' + draw(a) + '</g>'; return s; }
  function point(len, w) { return function () { return '<path opacity=".75" d="M60 60V' + (60 - len) + 'L' + (60 - w) + ' ' + (60 - w) + 'z"/><path opacity=".3" d="M60 60V' + (60 - len) + 'L' + (60 + w) + ' ' + (60 - w) + 'z"/>'; }; }
  return '<svg class="mc" viewBox="-3 -3 126 126" role="img" aria-label="' + (calm ? T('Calm') : T('Wind from') + ' ' + T(dir(deg))) + '"><g class="rs"><circle cx="60" cy="60" r="57"/><circle cx="60" cy="60" r="52.5"/>' +
    turned(0, 15, function (a) { return '<path d="M60 ' + (a % 45 ? '3v4.5' : '3v7') + '"/>'; }) + '</g><g class="rf">' + turned(45, 90, point(23, 5.5)) + turned(0, 90, point(32, 7.5)) + '</g>' +
    map([['N', 60, 26, 'cn'], ['E', 99.5, 65.5, 'lbl'], ['S', 60, 105, 'cs'], ['W', 20.5, 65.5, 'lbl']], function (p) { return '<text x="' + p[1] + '" y="' + p[2] + '" text-anchor="middle" font-size="15.5" font-weight="700" class="' + p[3] + '">' + T(p[0]) + '</text>'; }) +
    (calm ? '' : '<path class="ring" stroke-width="4" stroke-linejoin="round' + mark + '<path class="dot' + mark) + '</svg>';
}
/* Where the sun is between sunrise and sunset, from east to west as one sees it: south of the equator from right to left. No sun is drawn at night. */
function sunArc(rise, set, now, day) {
  var f = (now - rise) / (set - rise), a = Math.PI * (1 - f), up = f >= 0 && f <= 1, x = 120 + 92 * (SOUTH ? -1 : 1) * Math.cos(a), y = 98 - 84 * Math.sin(a);
  return '<svg class="mc" viewBox="0 0 240 110" role="img" aria-label="' + T('Daylight') + ' ' + day + '"><text class="lbl" x="120" y="58" text-anchor="middle" font-size="14">' + T('Daylight') + '</text><text class="pt" x="120" y="80" text-anchor="middle" font-size="19" font-weight="600">' + day + '</text><path class="base" fill="none" stroke-width="2" stroke-dasharray="3 5" d="M28 98A92 84 0 0 1 212 98"/>' +
    (up ? '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M' + (SOUTH ? '212 98A92 84 0 0 0 ' : '28 98A92 84 0 0 1 ') + x.toFixed(1) + ' ' + y.toFixed(1) + '"/>' : '') + '<path class="base" d="M8 98.5h224"/>' + (up ? '<circle class="dot ring" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="10" stroke-width="3"/>' : '') + '</svg>';
}
function spark(a, least, zero) { // small 24-hour line without a scale, only next to its current value; changes smaller than least do not fill the height; zero: starts from 0 at the bottom
  var lo = zero ? 0 : Math.min.apply(null, a), hi = Math.max.apply(null, a), k = 28 / Math.max(hi - lo, least), up = zero ? 3 : 17 - (hi - lo) * k / 2;
  return '<svg class="mc spark" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true"><path class="ln" d="' + map(a, function (q, i) { return (i ? 'L' : 'M') + (i * 120 / (a.length - 1)).toFixed(1) + ' ' + (34 - up - (q - lo) * k).toFixed(1); }) + '"/></svg>';
}
function uvScale(q) {
  return '<div class="uvs" aria-hidden="true">' + map([[25, 1], [25, 4], [16.66, 7], [25, 9], [8.34, 12]], function (p) { return '<i style="width:' + p[0] + '%;background:' + uvWord(p[1])[1] + '"></i>'; }) + '<b style="left:' + Math.min(100, q / 12 * 100).toFixed(1) + '%"></b></div>';
}
// Colours from cold to hot, one for every 5 degrees from -20 to 40
var WARM = ['#777df5', '#658efa', '#61a3fb', '#6bbbf9', '#6bc9e2', '#61cbb6', '#76ce8f', '#aad26d', '#d2c953', '#edb341', '#f58f36', '#eb5c32'];
function warm(v) { return isNaN(v) ? '–' : '<span class="deg deg' + Math.max(0, Math.min(11, Math.floor((v + 20) / 5))) + '">' + Core.show('temperature', v) + '</span>'; } // a temperature in the colour of its block
function thermo(now, lo, hi) { // blocks of 5 °C, bright up to the current temperature (white line); on the left today's range
  function y(v) { return 148 - (Math.max(-20, Math.min(40, v)) + 20) / 60 * 134; }
  function num(x, h, v, z, a) { return '<text x="' + x + '" y="' + h.toFixed(1) + '" font-size="' + z + '" fill="#fff"' + (a ? ' text-anchor="end"' : '') + '>' + v + '</text>'; }
  function text(v) { return bare('temperature', v, 0); }
  var s = '<svg width="96" height="160" viewBox="0 0 96 160" role="img" aria-label="' + T('Currently') + ' ' + Core.show('temperature', now) + ', ' + T('Max') + ' ' + bare('temperature', hi) + ', ' + T('Min') + ' ' + bare('temperature', lo) + '">', v, i, n = y(now).toFixed(1),
    yh = y(hi), yl = y(lo), h = Math.max(4, yl - yh), gap = Math.max(0, 14 - (yl - yh)) / 2, f = Core.label('temperature') === '°F';
  for (i = 0; i < 12; i++) { v = i * 5 - 20; s += '<rect x="42" y="' + (y(v + 5) + 1).toFixed(1) + '" width="16" height="9.2" rx="2.5" fill="' + WARM[i] + '" fill-opacity="' + (!i || v < now ? 1 : 0.25) + '"/>'; }
  for (v = f ? 0 : -20; v <= (f ? 100 : 40); v += f ? 20 : 10) s += num(69, y(f ? (v - 32) / 1.8 : v) + 4, fx(v, 0), 12);
  s += '<path d="M39 ' + n + 'h22" stroke="#0e1c2e" stroke-opacity=".7" stroke-width="6" stroke-linecap="round"/><path d="M39 ' + n + 'h22" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
  return s + '<rect x="30" y="' + ((yh + yl - h) / 2).toFixed(1) + '" width="4" height="' + h.toFixed(1) + '" rx="2" fill="#fff" fill-opacity=".85"/>' + num(25, yh + 4.5 - gap, text(hi), 13, 1) + num(25, yl + 4.5 + gap, text(lo), 13, 1) + '</svg>';
}
function arrow(diff, kind, up, down, neutral) { // kind: what the difference is of, '%' for humidity
  var dp = kind === '%' ? 0 : Core.decimals(kind), x = kind === '%' ? diff : Core.change(kind, diff);
  if (isNaN(x) || Math.abs(x) < Math.pow(10, -dp) / 2) return '';
  var s = t(diff > 0 ? up : down).replace('%s', fx(Math.abs(x), dp) + (kind === '%' ? '%' : (kind === 'temperature' ? '' : ' ') + Core.label(kind)));
  return '<span class="' + (diff > 0 ? 'up' : 'dn') + (neutral ? ' n' : '') + '" title="' + esc(s) + '"></span><span class="sr">' + esc(s) + '</span>';
}

/* ---------- words: the limits are in our own units, °C, mm and hPa ---------- */
function heatWord(tp, wc, hx) {
  if (tp > 32 && hx > 29) return hx > 54 ? ['Extreme Heat Danger', '#ba1928', '#fff'] : hx > 45 ? ['Heat Danger', '#d01f32', '#fff'] : hx > 39 ? ['Extremely Hot', '#e178a1', '#000'] : ['Hot', '#b5511f', '#fff'];
  if (wc < 16) return wc < -18 ? ['Extreme Cold', '#91acff', '#000'] : wc < -9 ? ['Very Cold', '#6b54e0', '#fff'] : wc < -1 ? ['Uncomfortably Cold', '#2f5fe6', '#fff'] : wc < 8 ? ['Cold', '#a9c8ff', '#000'] : ['Cool', '#c2dbf7', '#000'];
  if (tp <= 32) return tp < 26 ? ['Comfortable', '#c6ef8c', '#000'] : ['Warm', '#f0c15c', '#000'];
  return null;
}
function uvWord(u) {
  return u <= 0 ? ['None', '#e3e8ec', '#000'] : u < 3 ? ['Low', '#a4ce6a', '#000'] : u < 6 ? ['Medium', '#fbee09', '#000'] : u < 8 ? ['High', '#fd9125', '#000'] : u < 11 ? ['Very High', '#d92c24', '#fff'] : ['Extreme', '#6d4a8c', '#fff'];
}
function tag(w) { return w ? '<span class="tag" style="background:' + w[1] + ';color:' + w[2] + '">' + T(w[0]) + '</span>' : ''; }
function trendWord(x) { return Math.abs(x) <= 0.7 ? 'Steady' : x >= 2 ? 'Rising Rapidly' : x > 0 ? 'Rising Slowly' : x <= -2 ? 'Falling Rapidly' : 'Falling Slowly'; }
/* The station's own words lag behind ("Stopped raining" while the gauge still counts), so measured rain comes first.
   Below freezing the gauge only melts old snow. page.php says it the same way. */
function rainWord(r) { var k = n(r, 10) * 60; return !(k > 0) || n(r, 4) < 0.5 ? '' : k < 2.5 ? 'Light rain' : k < 10 ? 'Moderate rain' : 'Heavy rain'; }
/* The icon code for the header. The station's icon often shows the sun while its words say "Cloudy" or "Overcast": then the words count. */
function skyCode(r) {
  var c = WD[n(r, 48)] || 'K', w = String(r[49]);
  if (/cloudy|overcast|broken/i.test(w) && !/partly|few|patches|scattered/i.test(w)) c = c === 'w' ? 'Kw' : c.replace(/^[SM]C?/, 'K');
  else if (/^[SM]$/.test(c) && /cloud/i.test(w)) c += 'C';
  return !rainWord(r) || /[Rrsxt]/.test(c) ? c : c + 'r';
}
function condition(r) {
  var wet = rainWord(r), p = String(r[49]).replace(/_/g, ' ').replace(/ -/g, '').replace(/\\/g, ', ').split('/'), o = [], i, c;
  for (i = 0; i < p.length; i++) {
    c = p[i].replace(/^\s+|\s+$/g, '').toLowerCase();
    if (!c || (wet && /^(stopped raining|dry)$/.test(c))) continue;
    if (/rain|drizzle|shower|snow|sleet|hail|thunder/.test(c)) wet = '';
    c = t(c.charAt(0).toUpperCase() + c.slice(1));
    if (o.indexOf(c) < 0) o.push(c);
  }
  if (wet) o.push(t(wet));
  for (i = 1; i < o.length; i++) o[i] = o[i].charAt(0).toLowerCase() + o[i].slice(1);
  return o.join(', ');
}
function moonPhase(age, pct) {
  var wax = age <= 14.765;
  return pct < 1 ? 'New Moon' : pct <= 49 ? (wax ? 'Waxing Crescent' : 'Waning Crescent') : pct < 51 ? (wax ? 'First Quarter' : 'Last Quarter') : pct < 99 ? (wax ? 'Waxing Gibbous' : 'Waning Gibbous') : 'Full Moon';
}

/* ---------- values: raw files -> what the pages show ---------- */
/* V[name] = html. Elements with data-v="name" are filled and flash when the value changes. */
function n(a, i) { return a ? num(a[i]) : NaN; }
function tg(k) { return tags && tags[k] !== undefined ? tags[k] : ''; }
function u(x, d, unit) { return fx(x, d) + (isNaN(x) ? '' : ' <small>' + unit + '</small>'); } // for units that never change: W/m²
/* What the header's sky shows (js/sky.js). To look at another moment, add for example &sky=1650-SCr to the address:
   the time, then the icon code (see "Icon codes" above). */
function scene() {
  var r = raw, now = new Date().getTime(), at = r ? sent(r) : now, m = /^(\d\d)(\d\d)(?:-(\w+))?$/.exec(param('sky')), d;
  if (isNaN(at) || Math.abs(now - at) > 72e5) at = now; // old data: at least the time of day is right
  if (m) { d = Core.local(now); at = Core.utc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), +m[1], +m[2]); }
  var code = r ? skyCode(r) : 'S';
  Sky.set({ time: at, at: HOME, code: m && m[3] || code, rate: m && m[3] ? 0 : n(r, 10) * 60, wind: ms(n(r, 1)) || 0, from: n(r, 3), white: n(extra, 697) > 0, paused: paused });
}
function sent(r) { return Core.utc(+r[141], +r[36], +r[35], +r[29], +r[30]); } // when the station wrote these readings, UTC ms
/* Rising and setting of the sun and moon today, worked out once a day: s and m have rise and set (UTC ms, NaN if it does not happen), day0 is local midnight, next the sunrise of tomorrow */
var TODAY = {};
function today() {
  var d = Core.local(new Date().getTime()), y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, day = d.getUTCDate(), key = [y, mo, day].join(), z;
  if (TODAY.key !== key) { z = Core.utc(y, mo, day, 0, 0); TODAY = { key: key, day0: z, s: Astro.crossings('sun', z, HOME), m: Astro.crossings('moon', z, HOME), next: Astro.crossings('sun', z + 864e5, HOME).rise }; }
  return TODAY;
}
function phaseNow() { var b = Astro.bodies(new Date().getTime(), HOME).moon; return { days: b.age / 360 * 29.53, pct: Math.round(b.lit * 100), km: b.km }; }
function compute() {
  var r = raw, x = extra, now = new Date().getTime(), d0 = today(), rise = d0.s.rise, set = d0.s.set, moon = phaseNow(), full, fresh, next;
  if (r) {
    var tp = n(r, 4), wc = n(r, 44), hx = n(r, 45), wind = ms(n(r, 2)), gust = Math.max(wind, ms(n(r, 140))), bf = Core.beaufort(wind), w;
    V.temp = bare('temperature', tp) + '<sup>' + Core.label('temperature') + '</sup>'; V.tempB = Core.show('temperature', tp); V.tempN = bare('temperature', tp);
    V.tempA = arrow(tp - n(r, 90), 'temperature', 'Warmer %s than last hour', 'Colder %s than last hour');
    V.feels = Core.show('temperature', tp <= 16 ? wc : tp >= 27 ? hx : tp, 0);
    w = heatWord(tp, wc, hx); V.word = w ? '<span class="word" style="background:' + w[1] + ';color:' + w[2] + '">' + T(w[0]) + '</span>' : '';
    V.cond = esc(condition(r)); V.icon = icon(skyCode(r), condition(r));
    V.hi = warm(n(r, 46)); V.lo = warm(n(r, 47)); V.hiT = hm(r[174]); V.loT = hm(r[175]);
    V.thermo = thermo(tp, n(r, 47), n(r, 46));
    V.wind = wind > 0 ? q('wind', wind) : T('Calm'); V.windN = bare('wind', wind); V.gustN = bare('wind', gust);
    V.gust = gust > 0 ? q('wind', gust) : T('None');
    V.dir = wind > 0 ? T(dir(r[3])) : ''; V.dirN = T(dir(r[3]));
    V.rose = rose(r[3], !(wind > 0)); V.bft = bf + ' Bft, ' + T(BFT[bf]);
    V.gustMax = q('wind', ms(n(r, 71))); V.gustMaxT = hm(r[135]);
    V.rain = q('rain', n(r, 7)); V.rainN = bare('rain', n(r, 7)); w = n(r, 10) * 60; V.rainRate = u(Core.value('rain', w), Core.decimals('rain') === 1 && w < 10 ? 2 : Core.decimals('rain'), Core.label('rain') + '/' + T('h'));
    V.rainY = q('rain', n(r, 19)); V.rainM = q('rain', n(r, 8)); V.rainYr = q('rain', n(r, 9));
    V.hum = fx(n(r, 5), 0) + '%'; V.humN = fx(n(r, 5), 0);
    V.dew = Core.show('temperature', n(r, 72)); V.baro = q('pressure', n(r, 6)); V.baroN = bare('pressure', n(r, 6));
    V.baroT = trendWord(n(r, 50)); V.baroA = V.baroT === 'Steady' ? '' : arrow(n(r, 50), 'pressure', 'Rising %s per hour', 'Falling %s per hour', 1); V.baroT = T(V.baroT);
    V.baroD = (n(r, 50) > 0 ? '+' : '') + Core.show('pressure', n(r, 50)) + ' ' + T('per hour');
    V.uv = fx(n(r, 79), 1); V.uvW = 'UV ' + tag(uvWord(n(r, 79))); V.solar = u(n(r, 127), 0, 'W/m²') + ' <small>(' + fx(n(r, 34), 0) + '%)</small>';
    V.uvB = uvScale(n(r, 79));
    V.when = dayMonth(r[35], r[36]) + ' ' + esc(r[141]) + ' ' + Core.time(+r[29], +r[30]).replace(/^(\d+:\d\d)/, '$1:' + p2(+r[31]));
  }
  // the sun and the moon come from the calendar and the coordinates, not from the station
  V.sunrise = clock(rise); V.sunset = clock(set); V.moonrise = moonAt(d0.m, 'rise'); V.moonset = moonAt(d0.m, 'set');
  V.daylight = hoursMin(isNaN(rise) || isNaN(set) ? (d0.s.up ? 864e5 : 0) : set - rise);
  V.arc = sunArc(rise, set, now, V.daylight);
  next = now < rise ? rise : now < set ? set : d0.next; V.sunL = T(next === set ? 'Time to sunset' : 'Time to sunrise'); V.sunIn = isNaN(next) ? '–' : howLong(next - now);
  V.moon = moonSvg(moon.pct, moon.days <= 14.765); V.phase = T(moonPhase(moon.days, moon.pct)); V.illum = moon.pct + '%';
  full = Astro.phase(now, 180); fresh = Astro.phase(now, 0); next = Core.local(Math.min(full, fresh));
  V.moonL = T(full < fresh ? 'Next full moon' : 'Next new moon'); V.moonN = dayMonth(next.getUTCDate(), next.getUTCMonth() + 1); // always within a month, so no year
  if (x) {
    var hs = chData(CHART.hum), rs = chData(CHART.rain), some = Math.max.apply(null, rs) > 0;
    V.humS = spark(hs.slice(), 20); V.baroS = spark(chData(CHART.baro), 4); V.rainS = spark(rs, 1, 1); if (r) hs.push(n(r, 5));
    V.humR = fx(Math.min.apply(null, hs), 0) + '–' + fx(Math.max.apply(null, hs), 0) + '%';
    V.hiY = warm(n(x, 767)); V.loY = warm(n(x, 768)); V.hiYT = hm(x[769]); V.loYT = hm(x[770]);
    V.gustMonth = q('wind', ms(n(x, 73))); V.gustMonthT = +x[77] ? dayMonth(x[76], x[77]) : '';
    // This file comes less often than the live readings, so a new highest value may be in those first.
    var sh = n(x, 817), over = r && n(r, 127) > sh;
    V.solarHi = u(over ? n(r, 127) : sh, 0, 'W/m²'); V.solarHiT = over ? Core.time(+r[29], +r[30]) : sh > 0 ? hm(x[818]) : '';
    var dry = n(raw, 7) > 0 ? 0 : n(x, 482), wet = rainDays();
    V.rainC = dry > 0 && !some ? many(dry, 'day since last rain', 'days since last rain') : T('Last 24 Hours');
    if (station || lost.tags) V.rainMD = isNaN(wet) ? '' : wetDays(wet);
    V.snowDepth = n(x, 697) > 0 ? kv([['Snow Depth', q('snow', n(x, 697))]]) : '';
  }
  if (tags) {
    if (raw) V.diff24 = (function (v) { return isNaN(v) ? '–' : (v > 0 ? '+' : '') + fx(Core.change('temperature', v), 1) + Core.label('temperature') + arrow(v, 'temperature', 'Warmer %s than yesterday at this time', 'Colder %s than yesterday at this time'); })(n(raw, 4) - num(tg('temp24hoursago')));
    V.humA = arrow(num(tg('humchangelasthour')), '%', 'Increased %s since last hour', 'Decreased %s since last hour', 1);
    V.dewA = arrow(num(tg('dewchangelasthour')), 'temperature', 'Increased %s since last hour', 'Decreased %s since last hour', 1);
    var uh = num(tg('highuv')), more = raw && n(raw, 79) > uh;
    V.uvHi = fx(more ? n(raw, 79) : uh, 1); uh = more ? n(raw, 79) : uh;
    V.uvHiT = isNaN(uh) ? '' : T(uvWord(uh)[0]) + (uh > 0 ? ', ' + (more ? Core.time(+raw[29], +raw[30]) : hm(tg('highuvtime'))) : ''); // always there, so the card keeps its height
    V.run = q('distance', num(tg('windruntoday'))); V.rainYD = tg('dayswithrainyear') ? wetDays(num(tg('dayswithrainyear'))) : '';
  }
}
/* Weather-Display's own counters for these are stuck at 0, so api.php adds them up from the monthly reports. */
function sums(k) { return station && station.sums && station.sums[k] !== null && station.sums[k] !== undefined ? +station.sums[k] : NaN; }
function wetDays(k) { return many(k, 'rain day', 'rain days'); }
function rainDays() { return sums('rainDays') + (n(raw, 7) > 0 ? 1 : 0); }

function fill() {
  var els = $$('[data-v]'), i, k, v, s;
  for (i = 0; i < els.length; i++) {
    k = els[i].getAttribute('data-v'); v = V[k];
    if (v === undefined || els[i]._v === v) continue;
    els[i].innerHTML = v;
    if (seen[k] !== undefined && seen[k] !== v && els[i]._v !== undefined && k !== 'sunIn') els[i].className = els[i].className.replace(/ ?chg/, '') + ' chg';
    els[i]._v = v;
  }
  for (k in V) seen[k] = V[k];
  clearTimeout(chgTimer);
  chgTimer = setTimeout(function () { var c = $$('.chg'); for (var j = c.length - 1; j >= 0; j--) c[j].className = c[j].className.replace(/ ?chg/, ''); }, 4000);
  if (window.Sky) scene();
}
function v(k, cls) { return '<span data-v="' + k + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + (V[k] === undefined ? (k === 'word' ? '<span class="word" style="visibility:hidden">' + T('Cold') + '</span>' : /A$|^(thermo|icon|rose|moon|snowDepth|humS|baroS|rainS|arc|uvB)$/.test(k) ? '' : '–') : V[k]) + '</span>'; }

/* ---------- loading ---------- */
function split(s) { var a = s ? s.split(/\s+/) : []; return a[0] === '12345' && /!!/.test(s) ? a : null; }
function changed(what) { compute(); fill(); if (PAGES[page].data) PAGES[page].data(what); }
function loadLive() {
  var me = ++run;
  clearTimeout(timer);
  if (paused) return;
  get(CONFIG.data + 'clientraw.txt?' + new Date().getTime(), function (s) {
    if (me !== run) return;
    var a = split(s), first = !raw, was = bad;
    a = a && a.length > 170 ? a : null;
    bad = a ? 0 : bad + 1;
    if (a) { raw = a; changed(first ? 'raw' : ''); if (was > 2) loadSlow(); }
    updates++;
    if (CONFIG.updates && updates >= CONFIG.updates) paused = true;
    else timer = setTimeout(loadLive, !a && bad < 4 ? 3000 : Math.max(5, CONFIG.refresh) * 1000); // a bad copy usually means it was being uploaded: retry soon
    liveBox();
  });
}
function loadSlow() {
  if (paused) return;
  if (HAS.extra) get(CONFIG.data + 'clientrawextra.txt?' + Math.floor(new Date().getTime() / 6e4), function (s) {
    var a = split(s); lost.extra = !(a && a.length > 800);
    if (!lost.extra) extra = a;
    if (!lost.extra || !extra) changed('extra');
  });
  api('station', function (d) { lost.tags = !(d && d.tags); if (d) { station = d; tags = d.tags; } if (d || !tags) changed('tags'); });
}
setInterval(function () { loadSlow(); if (!paused) alertHome(); }, 300000); // a page left open must not go on saying that there are no warnings
setInterval(liveBox, 30000); // the age of the data is checked even when nothing loads
/* Why the readings may not be current. Empty when all is well. */
function notice() {
  if (paused) return t('Updates paused');
  if (!raw) return bad > 1 ? t('Live readings could not be loaded.') : '';
  if (bad > 2) return t('No connection. Showing readings from') + ' ' + V.when;
  var age = (new Date().getTime() - sent(raw)) / 6e4;
  return age > 15 ? t('The station has not sent new data since') + ' ' + V.when : '';
}
function liveWord() { return T(paused ? 'Resume' : bad > (raw ? 2 : 1) ? 'Try again' : 'Pause'); }
function liveBox() {
  var e = $('.note'), b = $('[data-do=live]'), s = notice();
  if (!e) return;
  if (e.textContent !== s) { e.textContent = s; say(s); }
  if (b.innerHTML !== liveWord()) b.innerHTML = liveWord();
}
function liveHtml() {
  return '<p class="live">' + (page === 'home' ? '' : '<b>' + v('tempB') + '</b> &nbsp;') + T('Updated') + ' ' + v('when') + ' <button type="button" data-do="live">' + liveWord() + '</button></p><p class="note">' + esc(notice()) + '</p>';
}

/* ---------- charts ---------- */
function series(b1, b2) { var a = [], i; for (i = 0; i < 20; i++) a.push(n(extra, b1 + i)); for (i = 0; i < 4; i++) a.push(n(extra, b2 + i)); return a; }
/* name, what is measured, first field of 20 hours, first of the last 4, '' line, 'z' line from 0, 'b' bars, colour */
var CH = [['Temperature', 'temperature', 21, 566, '', 'temp'], ['Wind', 'wind', 1, 562, 'z', 'wind'], ['Humidity', '%', 611, 631, '', 'hum'], ['Barometer', 'pressure', 439, 574, '', 'baro'], ['Rain', 'rain', 41, 570, 'b', 'rain'], ['Solar Radiation', 'W/m²', 491, 582, 'z', 'sun']], CHART = {};
map(CH, function (c) { CHART[c[5]] = c; }); if (!HAS.solar) CH.pop();
function fits(kind) { return !!Core.UNITS[kind]; } // a measurement whose unit can be chosen
function lab(c) { return fits(c[1]) ? Core.label(c[1]) : c[1]; }
function dps(c) { return fits(c[1]) ? Core.decimals(c[1]) : 0; }
function chData(c) { var a = series(c[2], c[3]), i; if (c[1] === 'wind') for (i = 0; i < a.length; i++) a[i] = ms(a[i]); return a; } // in our own units
function chShown(c) { var a = chData(c), i; if (fits(c[1])) for (i = 0; i < a.length; i++) a[i] = Core.value(c[1], a[i]); return a; }
function hours() { var a = [], i; for (i = 0; i < 20; i++) a.push(hm(extra[459 + i])); for (i = 0; i < 4; i++) a.push(hm(extra[578 + i])); return a; }
function chart(el, vals, labels, c) {
  if (!el) return;
  var unit = lab(c), dp = dps(c), kind = c[4], name = c[0];
  var W = Math.max(260, el.clientWidth), H = W > 600 ? 260 : 200, L = 46, R = 14, Tp = 26, B = 26, i, x, y;
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if (kind) lo = 0;
  var least = { temperature: 4, pressure: 4, '%': 20, rain: 1 }[c[1]] || 2, minSpan = fits(c[1]) ? Core.change(c[1], least) : least, span = Math.max(hi - lo, minSpan), from = lo, to = hi;
  if (kind) to = Math.max(hi, minSpan);
  else if (hi - lo < minSpan) { // a calm day: keep the scale this wide, with the readings in the middle, so that small changes look small
    from = (lo + hi - minSpan) / 2; to = from + minSpan;
    if (unit === '%') { from = Math.max(0, Math.min(100 - minSpan, from)); to = from + minSpan; }
  }
  var step = Core.step(span), stepDp = Core.places(step);
  var a = Math.floor(from / step + 1e-6) * step, b = Math.ceil(Math.max(to / step - 1e-6, hi / step + 0.05)) * step;
  if (unit === '%' && b > 100) b = 100;
  var pw = (W - L - R) / (kind === 'b' ? vals.length : vals.length - 1);
  function X(k) { return L + pw * (kind === 'b' ? k + 0.5 : k); }
  function Y(q) { return Tp + (H - Tp - B) * (1 - (q - a) / (b - a)); }
  var s = '<svg class="mc" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t(name) + ', ' + t('Last 24 Hours') + ': ' + fx(Math.min.apply(null, vals), dp) + ' – ' + fx(hi, dp) + ' ' + unit) + '">';
  for (y = a; y <= b + step / 1000; y += step) s += '<path class="' + (y === a ? 'base' : 'grid') + '" d="M' + L + ' ' + Math.round(Y(y)) + '.5H' + (W - R) + '"/><text x="' + (L - 8) + '" y="' + (Y(y) + 4) + '" text-anchor="end">' + fx(y, stepDp) + '</text>';
  var every = W > 600 ? 3 : 6;
  for (i = vals.length - 1; i >= 0; i -= every) s += '<text x="' + X(i) + '" y="' + (H - 7) + '" text-anchor="' + (i === vals.length - 1 && kind !== 'b' ? 'end' : 'middle') + '">' + esc(labels[i]) + '</text>';
  if (kind === 'b') {
    var bw = Math.min(24, pw - 2);
    for (i = 0; i < vals.length; i++) if (vals[i] > 0) { x = X(i) - bw / 2; y = Y(vals[i]); var q = Math.min(4, Y(0) - y); s += '<path class="br" d="M' + x + ' ' + Y(0) + 'V' + (y + q) + 'q0-' + q + ' ' + q + '-' + q + 'h' + (bw - 2 * q) + 'q' + q + ' 0 ' + q + ' ' + q + 'V' + Y(0) + 'z"/>'; }
  } else {
    var p = ''; for (i = 0; i < vals.length; i++) p += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(vals[i]).toFixed(1);
    if (kind) s += '<path class="ar" d="' + p + 'L' + X(vals.length - 1) + ' ' + Y(0) + 'L' + X(0) + ' ' + Y(0) + 'z"/>';
    s += '<path class="ln" d="' + p + '"/><circle class="dot ring" cx="' + X(vals.length - 1) + '" cy="' + Y(vals[vals.length - 1]) + '" r="5" stroke-width="2"/>';
  }
  function mark(i, below, cls) { // names the highest and lowest point; the first copy of the text is an outline that keeps lines away from it
    var x = Math.max(L + 26, Math.min(W - R - 14, X(i))), y = Y(vals[i]), at = '" x="' + x.toFixed(1) + '" y="' + (below && y < H - B - 22 ? y + 20 : y - 10).toFixed(1) + '" text-anchor="middle">' + fx(vals[i], dp) + '</text>';
    return (kind === 'b' ? '' : '<circle class="dot ring' + (cls || '') + '" cx="' + X(i) + '" cy="' + y + '" r="4" stroke-width="2"/>') + '<text class="halo' + at + '<text class="pt' + at;
  }
  if (kind && !hi) s += '<text class="none" x="' + (L + W - R) / 2 + '" y="' + (Tp + H - B) / 2 + '" text-anchor="middle">' + T(kind === 'b' ? 'No rain in the last 24 hours' : 'Nothing measured in the last 24 hours') + '</text>';
  if (hi > lo) s += mark(vals.indexOf(hi)) + (kind ? '' : mark(vals.indexOf(lo), 1, c[1] === 'temperature' ? ' cold' : ''));
  s += '<g style="display:none"><path class="cur" d=""/><circle class="dot ring" r="5" stroke-width="2"/></g></svg><div class="tip"></div>';
  el.innerHTML = s;
  var g = $('g', el), cur = $('.cur', el), dot = $('.dot', g), tip = $('.tip', el);
  function move(ev) {
    var e = ev.touches ? ev.touches[0] : ev, px = e.clientX - el.getBoundingClientRect().left;
    var k = Math.max(0, Math.min(vals.length - 1, kind === 'b' ? Math.floor((px - L) / pw) : Math.round((px - L) / pw)));
    g.style.display = ''; tip.style.display = 'block';
    cur.setAttribute('d', 'M' + X(k) + ' ' + Tp + 'V' + (H - B)); dot.setAttribute('cx', X(k)); dot.setAttribute('cy', Y(vals[k]));
    tip.innerHTML = esc(labels[k]) + ' &nbsp;<strong>' + fx(vals[k], dp) + ' ' + unit + '</strong>';
    tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, X(k) - tip.offsetWidth / 2)) + 'px';
  }
  function out() { g.style.display = 'none'; tip.style.display = 'none'; }
  el.onmousemove = el.ontouchstart = el.ontouchmove = move; el.onmouseleave = out;
}
function chStats(i, titled) { // now, highest and lowest of the last 24 hours, with their times; titled: the unit is in the heading already
  if (!extra) return '';
  var c = CH[i], a = chShown(c), h = hours(), hi = Math.max.apply(null, a), lo = Math.min.apply(null, a);
  function one(k, x, w, unit) { return '<span class="st"><span class="lab">' + T(k) + '</span> <b>' + fx(x, dps(c)) + '</b> <small>' + (titled ? '' : unit || '') + (w ? ' ' + T('at') + ' ' + esc(w) : '') + '</small></span>'; }
  if (c[4] === 'b') return one('Total', a[a.length - 1], '', lab(c)); // the rain adds up along the graph, so its last value is the total
  return one('Now', a[a.length - 1], '', lab(c)) + one('Max', hi, hi > 0 || !c[4] ? h[a.indexOf(hi)] : '') + (c[4] ? '' : one('Min', lo, h[a.indexOf(lo)]));
}
function draw(el, i) { var c = CH[i]; if (el) el.className = 'chart m-' + c[5]; if (extra) chart(el, chShown(c), hours(), c); }

/* ---------- small html builders ---------- */
function tr(k, val) { return '<tr><th scope="row">' + L(k) + '</th><td>' + val + '</td></tr>'; }
function th(c) { return '<th><span>' + T(c[0]) + (c[1] ? ' <br>' + c[1] : '') + '</span></th>'; }
function kv(rows) { return '<table class="kv"><tbody>' + map(rows, function (r) { return r ? tr(r[0], r[1]) : ''; }) + '</tbody></table>'; }
// The same table with a note of when it happened under the name. Each row: name, 'value|when', small note under the name.
function kvWhen(rows) {
  return '<table class="kv"><tbody>' + map(rows, function (r) { var a; if (!r) return ''; a = String(r[1]).split('|'); return '<tr><th scope="row">' + L(r[0]) + (a[1] ? '<small class="wh">' + a[1] + '</small>' : '') + (r[2] || '') + '</th><td>' + a[0] + '</td></tr>'; }) + '</tbody></table>';
}
// Rows whose name can change too: each has the name (or the value that holds it) and the value.
function kvNamed(rows) { return '<table class="kv"><tbody>' + map(rows, function (r) { return '<tr><th scope="row">' + (/^(sunL|moonL)$/.test(r[0]) ? v(r[0]) : r[0]) + '</th><td>' + v(r[1]) + '</td></tr>'; }) + '</tbody></table>'; }
function sub(s) { return '<br><small>' + s + '</small>'; }
function dayMonth(d, m, y) { // in the order the owner wants; the year only when it is given and not this one
  var mon = t('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' ')[m - 1] || '', other = y && +y !== Core.local(new Date().getTime()).getUTCFullYear();
  return CONFIG.dateOrder === 'mdy' ? mon + '\u00a0' + +d + (other ? ', ' + y : '') : +d + '\u00a0' + mon + (other ? '\u00a0' + y : '');
}
/* A card; m is the measurement it is about (icon and colour), cls its width */
function col(title, body, m, cls) { return '<section class="col ' + (cls || '') + '"><div class="card m-' + (m || '0') + '">' + (title ? (m ? '<h2 class="ic">' : '<h2>') + chip(m) + L(title) + '</h2>' : '') + body + '</div></section>'; }
function panel(html, m) { return '<div class="card box m-' + (m || '0') + '">' + html + '</div>'; }
function figs(a) { return '<div class="figs">' + map(a, function (f) { return !f ? '' : '<div><span class="lab">' + L(f[0]) + '</span> <span class="mid">' + f[1] + '</span>' + (f[2] || '') + '</div>'; }) + '</div>'; }
function wait() { return (lost.extra && !extra) || (lost.tags && !tags) || (bad > 1 && !raw) ? fail() : '<p class="muted">' + T('Loading…') + '</p>'; }
var FAIL = 'This information is not available right now. Please try again later.';
function fail() { say(t(FAIL)); return '<p class="msg">' + T(FAIL) + '</p>'; }
function put(id, html) { // a term that has the focus or an open explanation keeps it when its card is drawn again
  var e = document.getElementById(id), b, i, f = -1, o = -1; if (!e) return e;
  b = $$('.gl', e); for (i = 0; i < b.length; i++) { if (b[i] === document.activeElement) f = i; if (b[i] === tip.b) o = i; }
  e.innerHTML = html;
  b = $$('.gl', e); if (b[f]) b[f].focus({ preventScroll: true }); if (b[o]) { tip.b = b[o]; b[o].setAttribute('aria-expanded', 'true'); }
  return e;
}
/* The explanation of a term: opens when the mouse rests on it, or stays open after a click, a tap or Enter */
var tip = { el: document.createElement('div') }; tip.el.className = 'gtip'; document.body.appendChild(tip.el);
function openTip(b, stay) {
  var id = b.getAttribute('data-g'), i, r, w, h, y, W = document.documentElement.clientWidth;
  closeTip(); for (i = 0; TERMS[i][0] !== id; i++);
  tip.el.innerHTML = '<strong>' + T(TERMS[i][1]) + '</strong><p>' + T('g_' + id) + '</p><a href="' + url('glossary', id) + '">' + T('All terms') + '</a>';
  tip.b = b; tip.stay = stay; b.setAttribute('aria-expanded', 'true'); tip.el.style.display = 'block';
  r = b.getBoundingClientRect(); w = tip.el.offsetWidth; h = tip.el.offsetHeight; y = r.bottom + 8;
  if (y + h > document.documentElement.clientHeight && r.top - 8 - h > 0) y = r.top - 8 - h; // no room below: above it
  tip.el.style.left = Math.max(10, Math.min(W - w - 10, r.left)) + window.pageXOffset + 'px'; tip.el.style.top = y + window.pageYOffset + 'px';
  if (stay) say(tip.el.children[1].textContent);
}
function closeTip() { clearTimeout(tip.t); if (tip.b) tip.b.setAttribute('aria-expanded', 'false'); tip.b = null; tip.el.style.display = 'none'; }
document.addEventListener('mouseover', function (ev) {
  var b = up(ev.target); if (b && b.getAttribute('data-do') !== 'gl') b = null;
  if (tip.stay && tip.b) return;
  if (b && b === tip.b || tip.el.contains(ev.target)) { clearTimeout(tip.t); return; }
  clearTimeout(tip.t);
  if (b) tip.t = setTimeout(function () { if (document.body.contains(b)) openTip(b); }, 200); else if (tip.b) tip.t = setTimeout(closeTip, 300);
});
var view = 0; // goes up with every page, language or month shown, so that a late answer for an earlier one can be ignored
function ask(q, id, show, bad) { // cached for almost 5 minutes
  var c = ask[q], now = new Date().getTime(), mine = view;
  if (c && now - c.t < 28e4) { put(id, show(c.d)); return; }
  var slow = setTimeout(function () { if (mine === view) say(t('Loading…')); }, 1500);
  api(q, function (d) { clearTimeout(slow); if (box.textContent === t('Loading…')) say(''); if (d) ask[q] = { t: now, d: d }; if (mine === view) put(id, d ? show(d) : bad ? bad() : fail()); });
}

/* ---------- alerts ---------- */
// d.stale: the warnings service has not answered for an hour. Known warnings are still shown, but never "no alerts".
function warnLink() { return '<a href="' + esc(CONFIG.warnings.url) + '">' + esc(CONFIG.warnings.name) + '</a>'; }
function noAlerts() { return T('Weather warnings could not be loaded. Check') + ' ' + warnLink(); }
function alertNone() { return '<div class="al l0"><div class="wrap">' + noAlerts() + '</div></div>'; }
function alertBar(d) {
  if (d.stale && !d.alerts.length) return alertNone();
  if (!d.alerts.length) return '<div class="al"><div class="wrap">' + T('No current alerts for {region}') + '</div></div>';
  return map(d.alerts, function (a) { return '<div class="al l' + a.level + '"><div class="wrap" lang="' + esc(a.lang) + '"><strong>' + esc(a.headline || a.event) + '</strong> &nbsp;' + dt(a.from * 1000) + ' – ' + dt(a.to * 1000) + ' &nbsp;<a lang="' + lang + '" href="' + url('advisory') + '">' + T('Details') + '</a></div></div>'; }) + (d.stale ? alertNone() : '');
}
function alertHome() { if (page === 'home' && CONFIG.warnings) ask('alerts&lang=' + lang, 'alerts', alertBar, alertNone); }
var LEVEL = { 2: 'Yellow: be aware', 3: 'Orange: be prepared', 4: 'Red: take action' };
function alertFail() { return '<div class="albox al l0"><p>' + noAlerts() + '</p></div>'; }
function alertList(d) {
  var s = d.alerts.length ? map(d.alerts, function (a) {
    return '<div class="albox l' + a.level + '" lang="' + esc(a.lang) + '"><h2>' + esc(a.event || a.headline) + '</h2><p><strong lang="' + lang + '">' + T(LEVEL[a.level]) + '</strong><br>' + dt(a.from * 1000) + ' – ' + dt(a.to * 1000) + '</p><p>' + esc(a.text) + '</p><p>' + esc(a.advice) + '</p><p>' + esc(a.sender) + '</p></div>';
  }) : d.stale ? '' : '<div class="albox al"><h2>' + T('No current alerts for {region}') + '</h2></div>';
  if (d.stale) s += alertFail();
  return s + '<p class="muted">' + T('Checked') + ' ' + dt(d.time * 1000) + '. ' + T('Warnings come from the national weather service and may arrive with a delay. For the latest information see') + ' ' + warnLink() + '.</p>';
}

/* ---------- forecast ---------- */
/* What a language file can say about the forecast texts, which come translated from the service:
   _fix: [[pattern, replacement], ...] corrections; _dirs: 1 when wind directions in them are still Latin; _times: [[pattern, words], ...] for "AM Rain" -> "Rain in the morning" */
function words(s) {
  map(D._fix || [], function (f) { s = s.replace(new RegExp(f[0], 'g'), f[1]); });
  return D._dirs ? s.replace(/\b[NSEW]{1,3}\b/g, function (d) { return DIRS.indexOf(d) >= 0 ? t(d) : d; }) : s;
}
/* The time goes after the weather, so it never has to agree with it in gender. */
function timed(s) {
  var sep = (/\s*\/\s*/.exec(s) || [''])[0], a = sep ? s.split(sep) : [s], w = [], i, j, k = map0(D._times, function (x) { return [new RegExp(x[0], 'i'), x[1]]; }), some = 0;
  for (i = 0; i < a.length; i++) for (j = 0; j < k.length; j++) if (!w[i] && k[j][0].test(a[i])) { a[i] = a[i].replace(k[j][0], ' ').replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' '); w[i] = k[j][1]; some++; }
  if (!some) return s;
  if (some === 1 && w[0]) { w[a.length - 1] = w[0]; if (a.length > 1) w[0] = ''; } // "rain/snow in the morning": the time covers both
  for (i = 0; i < a.length; i++) if (w[i]) a[i] += ' ' + w[i];
  s = a.join(sep); return s.charAt(0).toUpperCase() + s.slice(1);
}
function phrase(s) { return D._times ? timed(s) : s.replace(/\bAM (?=\w)/g, 'Morning ').replace(/\bPM (?=\w)/g, 'Afternoon ').replace(/([ \/])([A-Z])(?=[a-z])/g, function (a, b, c) { return b + c.toLowerCase(); }); }
function deg(i) { return '<span class="t ' + (i.day ? 'hi' : 'lo') + '">' + Core.show('temperature', i.temp === null ? NaN : i.temp, 0) + '</span>'; }
function snow(s) { return esc(String(s).replace(/\d+(\.\d+)?/g, function (x) { return fx(Core.value('snow', +x), Core.label('snow') === 'in' && Core.value('snow', +x) < 0.95 ? 1 : 0); })) + ' ' + Core.label('snow'); } // "3-5" or "< 1"
/* The unit system asked for, so that the longer texts have the right units in them; as forecast_set() in page.php */
function fcAsk() { var o = Core.units(); return 'forecast&lang=' + lang + '&units=' + (o.temperature === 'F' ? 'us' : o.wind === 'mph' ? 'uk' : o.wind === 'm/s' ? 'ms' : 'metric'); }
function whole(x) { return fx(x === null ? NaN : x, 0); }
function fcCell(i, night) {
  return '<div class="day"><strong class="nm">' + esc(i.name) + '</strong>' + icon(WC[i.icon] || 'K', phrase(i.phrase)) + '<div class="tt">' + deg(i) + (night ? ' <span class="muted">/</span> ' + deg(night) : '') + '</div><div class="ds">' + esc(phrase(i.phrase)) +
    ' <div class="muted">' + T('Chance') + ' ' + whole(i.pop) + '%' + (+bare('rain', i.rain) > 0 ? ', <span class="nw">' + Core.show('rain', i.rain) + '</span>' : '') + (i.snow ? '<br>' + T('Snow') + ' ' + snow(i.snow) : '') + '</div>' +
    (i.day ? ' <span>UV ' + whole(i.uv) + ' ' + tag(uvWord(i.uv)) + '</span>' : '') + '</div></div>';
}
function fcTwo(d) {
  return '<div class="row two">' + map(d.items.slice(0, 2), function (i) {
    return '<div>' + icon(WC[i.icon] || 'K', phrase(i.phrase)) + '<h3>' + esc(i.name) + ' &nbsp;' + deg(i) + '</h3><p>' + esc(words(i.text)) + '</p></div>';
  }) + '</div>';
}
function pick(a, day) { var o = [], i; for (i = 0; i < a.length; i++) if (a[i].day === day) o.push(a[i]); return o; }
function fcDays(d, both) { return '<div class="row fc">' + map(d.items, function (i, k) { var nx = d.items[k + 1]; return i.day ? fcCell(i, both && nx && !nx.day ? nx : null) : ''; }) + '</div>'; } // both: day and night temperature together
function fcFull(d) {
  return panel('<h2>' + T('Days') + '</h2>' + fcDays(d)) + panel('<h2>' + T('Nights') + '</h2><div class="row fc">' + map(pick(d.items, false), function (i) { return fcCell(i); }) + '</div>') + '<div class="card box"><h2>' + T('In detail') + '</h2><table>' +
    map(d.items, function (i) { return '<tr><th scope="row"><strong>' + esc(i.name) + '</strong></th><td>' + esc(words(i.text)) + '</td></tr>'; }) + '</table></div><p class="muted">' + T('Forecast by The Weather Company (Weather Underground), updated') + ' ' + dt(d.time * 1000) + '</p>';
}

/* ---------- pages ---------- */
var PAGES = {
  home: {
    html: function () {
      var c = CARDS, o = '';
      if (c.wind) o += col('Wind', '<div class="row wind">' + v('rose') + '<div><div class="mid">' + v('wind') + '</div><strong class="wdir">' + v('dir') + '</strong><span class="lab">' + L('Gust') + '</span><strong>' + v('gust') + '</strong></div></div><p class="cap muted">' + term('bft', v('bft')) + '</p>' +
        kvWhen([HAS.tags && ['Wind run today', v('run')], ['Max gust today', v('gustMax') + '|' + v('gustMaxT')], HAS.extra && ['Max gust this month', v('gustMonth') + '|' + v('gustMonthT')]]), 'wind');
      if (c.rain) o += col('Rain', figs([['Rain Today', v('rain')], ['Rain Rate', v('rainRate')]]) + (HAS.extra ? v('rainS', 'sp') + '<p class="cap muted">' + v('rainC') + '</p>' : '') +
        kvWhen([['Rain Yesterday', v('rainY')], ['This month', v('rainM') + (HAS.reports ? '|' + v('rainMD') : '')], ['This year', v('rainYr') + (HAS.tags ? '|' + v('rainYD') : '')]]) + '<div data-v="snowDepth">' + (V.snowDepth || '') + '</div>', 'rain');
      if (c.humidity) o += col('Humidity & Barometer', '<div class="row pair"><div class="m-hum"><span class="lab">' + T('Humidity') + '</span><span class="mid">' + v('hum') + v('humA') + '</span>' + (HAS.extra ? v('humS', 'sp') : '') + '</div><div class="m-baro"><span class="lab">' + L('Barometer') + '</span><span class="mid">' + v('baro') + v('baroA') + '</span>' + (HAS.extra ? v('baroS', 'sp') : '') + '</div></div>' + (HAS.extra ? '<p class="cap muted">' + T('Last 24 Hours') + '</p>' : '') +
        kvWhen([['Dew Point', v('dew') + v('dewA')], HAS.extra && ['Humidity range', v('humR') + '|' + T('Last 24 Hours')], ['Baro Trend', v('baroT') + '|' + v('baroD')]]), 'hum');
      if (c.sun) o += col('Sun', sunBody(), 'sun');
      if (c.moon) o += col('Moon', moonBody('', ''), 'moon');
      if (c.uv && (HAS.uv || HAS.solar)) o += col(HAS.uv && HAS.solar ? 'UV & Solar' : HAS.uv ? 'UV Index' : 'Solar Radiation', figs([HAS.uv && ['UV Index', v('uv')], HAS.solar && ['Solar Radiation', v('solar')]]).replace('figs', 'figs uvf') + (HAS.uv ? v('uvB') + '<p class="cap muted">' + v('uvW') + '</p>' : '') +
        kvWhen([HAS.uv && HAS.tags && ['Max UV today', v('uvHi') + '|' + v('uvHiT')], HAS.solar && HAS.extra && ['Max solar today', v('solarHi') + '|' + v('solarHiT')]]), 'sun');
      return (CONFIG.warnings ? '<div id="alerts"><div class="al l0"><div class="wrap" style="visibility:hidden">' + T('No current alerts for {region}') + '</div></div></div>' : '') + '<div class="wrap home">' +
        // Every card: the main figures or a picture, one line of words, then rows of details. The first three are equally tall in each part.
        (o ? '<div class="sec"><div class="row cols">' + o + '</div></div>' : '') +
        (c.forecast && PAGES.forecast ? '<div class="sec first"><div class="card"><h2>' + T('Weather Forecast') + '</h2><div id="fc"><div class="fcw">' + wait() + '</div></div><p class="end"><a class="more" href="' + url('forecast') + '">' + T('Forecast details') + '</a></p></div></div>' : '') +
        (c.graphs && HAS.extra ? '<div class="sec"><div class="card"><h2>' + T('Last 24 Hours') + '</h2><div class="tabs">' + map(CH, function (c, i) { return '<button type="button" data-do="tab" data-i="' + i + '" class="m-' + c[5] + (i ? '" aria-pressed="false"' : ' on" aria-pressed="true"') + '><span class="mc">' + mi(c[5]) + '</span>' + T(c[0]) + '</button>'; }) + '</div><div class="stats" id="un"></div><div class="chart" id="ch"></div>' +
          (PAGES.graphs ? '<p class="end"><a class="more" href="' + url('graphs') + '">' + T('More graphs') + '</a></p>' : '') + '</div></div>' : '') + '</div>';
    },
    ready: function () {
      alertHome();
      if (document.getElementById('fc')) ask(fcAsk(), 'fc', function (d) { return fcTwo(d) + fcDays(d, 1); });
    },
    data: function (w) { if (w === 'extra' || w === 'draw') { if (!extra) { put('ch', wait()); return; } draw(document.getElementById('ch'), arg || 0); put('un', chStats(arg || 0)); } }
  },
  forecast: { title: 'Forecast details', html: function () { return sec('fc'); }, ready: function () { ask(fcAsk(), 'fc', fcFull); } },
  advisory: { title: 'Advisories', html: function () { return sec('al'); }, ready: function () { ask('alerts&lang=' + lang, 'al', alertList, alertFail); } },
  meteoblue: {
    title: 'Meteoblue Forecast', html: function () { return sec('mb'); },
    data: function (w) { // the coloured table for the days; on wide screens also their 3-hour steps
      if (w !== 'draw') return;
      var box = document.getElementById('mb'), dark = /dark/.test(document.body.className), W = box.offsetWidth - 42, wide = W >= 560, i, el,
        mine = Core.units(), place = CONFIG.meteoblue, site = 'https://www.meteoblue.com/' + lang + '/weather/', days = Math.max(4, Math.min(7, Math.floor(W / 58))), steps = Math.max(4, Math.min(7, Math.floor((W - 20) / 115))),
        key = [lang, dark, wide, days, steps, mine.temperature, mine.wind, mine.rain].join();
      function frame(kind, n, title, more, h) {
        return '<div class="mb" style="height:' + h + 'px"><p class="muted">' + T('Loading…') + '</p><iframe title="' + T('Meteoblue Forecast') + ': ' + T(title) + '" src="' + esc(site + 'widget/' + kind + '/' + place + '?geoloc=fixed&days=' + n + '&tempunit=' + (mine.temperature === 'F' ? 'FAHRENHEIT' : 'CELSIUS') + '&windunit=' + { 'm/s': 'METER_PER_SECOND', 'km/h': 'KILOMETER_PER_HOUR', mph: 'MILE_PER_HOUR', kn: 'KNOT', Bft: 'BEAUFORT' }[mine.wind] + more) + '" frameborder="0" sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe></div>';
      }
      if (box.getAttribute('data-key') === key) { if ((el = $('#mb .mb'))) el.style.height = Math.round(325 + 1.75 * W / days) + 'px'; return; }
      box.setAttribute('data-key', key);
      put('mb', panel((wide ? '<h2>' + T('Day by day') + '</h2>' : '') + frame('daily', days, 'Day by day', '&precipunit=' + (mine.rain === 'in' ? 'INCH' : 'MILLIMETER') + '&coloured=coloured&pictoicon=1&maxtemperature=1&mintemperature=1&windspeed=1&windgust=0&winddirection=1&uv=0&humidity=1&precipitation=1&precipitationprobability=1&spot=1&pressure=1&layout=' + (dark ? 'dark' : 'light'), Math.round(325 + 1.75 * W / days)) +
        '<p class="end"><a class="more" href="' + site + 'week/' + place + '">' + T('Full forecast on meteoblue') + '</a></p>') +
        (wide ? panel('<h2>' + T('Every 3 hours') + '</h2>' + frame('three', steps, 'Every 3 hours', '&nocurrent=1&noforecast=0&layout=' + (dark ? 'dark' : 'bright'), 520)) : ''));
      el = $$('#mb iframe'); for (i = 0; i < el.length; i++) el[i].onload = function () { var p = this.parentNode && this.parentNode.getElementsByTagName('p')[0]; if (p) p.style.display = 'none'; };
    }
  },
  uv: {
    title: 'UV Index Forecast', html: function () { return sec('uv'); },
    ready: function () {
      ask('uv', 'uv', function (d) {
        return '<div class="card box m-sun"><table class="uvt">' + map(d.days, function (x) {
          var w = uvWord(x.uv), p = x.date.split('-');
          return '<tr><th scope="row" class="nw">' + esc(dayName(x.date)) + ' <small class="muted">' + dayMonth(p[2], p[1]) + '</small></th><td class="trk"><div><span style="width:' + Math.min(100, x.uv / 12 * 100).toFixed(1) + '%;background:' + w[1] + '"></span></div></td><td class="nw"><strong>' + fx(x.uv, 1) + '</strong> &nbsp;' + tag(w) + '</td></tr>';
        }) + '</table></div><p class="muted">' + T('Scale') + ': 0–2 ' + T('Low') + ', 3–5 ' + T('Medium') + ', 6–7 ' + T('High') + ', 8–10 ' + T('Very High') + ', 11+ ' + T('Extreme') + '.</p><p class="muted">' + T('UV forecast courtesy of KNMI/ESA') + ' (<a href="https://www.temis.nl/">temis.nl</a>)</p>';
      });
    }
  },
  trends: { title: 'Weather Trends', html: function () { return sec('tr'); }, ready: function () { PAGES.trends.data('tags'); }, data: function (w) { if (w) put('tr', extra && raw && (tags || !HAS.tags) ? trends() : wait()); tint(); } },
  graphs: {
    title: 'Station Graphs', html: function () {
      return '<div class="wrap"><div class="sec"><h2>' + T('Last 24 Hours') + '</h2><div id="gw"></div><div id="gc"><div class="row cols c2">' + map(CH, function (c, i) { return '<div class="col"><div class="card gr m-' + c[5] + '"><h3 class="ic">' + chip(c[5]) + L(c[0]) + ' <span class="muted">' + lab(c) + '</span></h3><div class="stats" data-st="' + i + '"></div><div class="chart" data-ch="' + i + '"></div></div></div>'; }) +
        '</div><div class="tabs"><button type="button" data-do="table" aria-expanded="false">' + T('Show as a table') + '</button></div><div id="tb"></div></div></div>' + (HAS.graphs.length ? '<div class="sec"><h2>' + T('Graphs from Weather-Display') + '</h2><div class="row cols">' +
        map([['curr24hourgraph', 'Last 24 Hours'], ['curr72hourgraph', 'Last 72 Hours'], ['monthtodate', 'Month to Date']], function (g) { return HAS.graphs.indexOf(g[0]) < 0 ? '' : '<div class="col"><div class="card"><h3>' + T(g[1]) + '</h3><a class="wd" href="' + CONFIG.data + g[0] + '.gif"><img src="' + CONFIG.data + g[0] + '.gif" alt="' + T(g[1]) + '"></a></div></div>'; }) + '</div></div>' : '') + '</div>';
    },
    data: function (w) { if (!w || w === 'raw') return; var e = $$('[data-ch]'), no = lost.extra && !extra; put('gw', no ? fail() : ''); $('#gc').style.display = no ? 'none' : ''; if (no) return; for (var i = 0; i < e.length; i++) { draw(e[i], i); $('[data-st="' + i + '"]').innerHTML = chStats(i, 1); } }
  },
  history: { title: 'Station Monthly Reports', html: function () { return sec('hs'); }, ready: function () { history(); } },
  astronomy: { title: 'Sun/Moon Almanac', html: function () { return sec('as'); }, ready: function () { PAGES.astronomy.data('tags'); }, data: function (w) { if (w && w !== 'draw') put('as', astro()); if (w) { dayChart(); yearChart(); } else if (DC.tick) DC.tick(); } },
  quake: { title: 'Earthquake activity', html: function () { return sec('qk'); }, ready: function () { quakes(); } },
  lightning: { // the station's own counts, beside the live map of Blitzortung.org (the map stays as it is when the counts are refreshed)
    title: 'Lightning data', ready: function () { PAGES.lightning.data('tags'); },
    html: function () {
      return sec('', '<div class="cols qk">' + (HAS.lightning ? '<div class="col"><div class="card m-sun" id="lt">' + wait() + '</div></div>' : '') + (!CONFIG.lightningMap ? '' : '<div class="col w2"><div class="card m-sun"><h2>' + chip('bolt') + T('Live lightning map') + '</h2><div id="lm"></div>' +
        '<p>' + T('The strikes of the last 2 hours: white is the newest, dark red the oldest. When there is no storm, the map is empty.') + '</p><p class="muted">' + T('The map comes from Blitzortung.org, a network of volunteers with their own detectors, so it can differ from our counts. Do not rely on it for your safety.') + '</p>' +
        '<p class="muted">© <a href="https://www.blitzortung.org/">' + T('Blitzortung.org and contributors') + '</a>, <a href="https://www.openmaptiles.org/">OpenMapTiles</a>, <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>' +
        '<p class="end"><a class="more" href="https://map.blitzortung.org/#7/' + HOME.lat + '/' + HOME.lon + '">' + T('Open the full map') + '</a></p></div></div>') + '</div>');
    },
    data: function (w) {
      var dark = /dark/.test(document.body.className) ? 1 : 0, box = document.getElementById('lm'), last, far = num(tg('lighteningdistance'));
      if (w === 'draw') {
        if (!box || box.getAttribute('data-key') === String(dark)) return;
        box.setAttribute('data-key', dark);
        // Their own way of putting the map on another site: https://map.blitzortung.org/mapexample.html
        box.innerHTML = '<div class="mb lmap"><p class="muted">' + T('Loading…') + '</p><iframe title="' + T('Live lightning map') + '" src="' + esc('https://map.blitzortung.org/index.php?interactive=0&NavigationControl=0&FullScreenControl=0&Cookies=0&InfoDiv=0&MenuButtonDiv=0&ScaleControl=1&LinksCheckboxChecked=0&AudioCheckboxChecked=0&Advertisment=0&MapStyle=' + (dark ? '1&MapStyleRangeValue=0' : '2&MapStyleRangeValue=5') + '#6.5/' + HOME.lat + '/' + HOME.lon) + '" frameborder="0" sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe><b class="here" aria-hidden="true"><i></i>' + esc(mine(CONFIG.place)) + '</b></div>';
        box.getElementsByTagName('iframe')[0].onload = function () { var p = this.parentNode && this.parentNode.getElementsByTagName('p')[0]; if (p) p.style.display = 'none'; };
      } else if (w) {
        last = tg('laststrike'); last = last ? isoDay(last.slice(0, 10)) + ' ' + hm(last.slice(11)) : ''; // 2026-11-19 02:03
        put('lt', !tags ? wait() : '<h2 class="ic">' + chip('bolt') + T('Strikes detected by the station') + '</h2><table class="kv">' + map([['Last 30 min.', 'last30minutes'], ['Last Hour', 'lasthour'], ['Last 12 Hours', 'last12hour'], ['This month', 'month', 1], ['This year', 'year', 1]], function (r) { var c = tg('lighteningcount' + r[1]); return tr(r[0], esc(sp3(c)) + (r[2] && c !== '' ? ' <small>' + many(+c, 'strike', 'strikes').replace(/^\d+ /, '') + '</small>' : '')); }) +
          (last ? tr('Last strike', last) + (far > 0 ? tr('Distance of the last strike', q('distance', far)) : '') : '') + '</table><p class="muted">' + T('The station measures how far away a strike is, but not in which direction, so its strikes cannot be put on a map.') + '</p>');
      }
    }
  },
  links: { title: 'Links', html: function () { return sec('', '<div class="row cols c2 links">' + map(CONFIG.links, function (g) { return col(mine(g[0]), '<ul class="adrs">' + map(g[1], function (l) { return '<li><a href="' + esc(mine(l[1])) + '">' + esc(mine(l[0])) + '</a><span class="adr">' + T(mine(l[2])) + '</span></li>'; }) + '</ul>'); }) + '</div>'); } },
  about: { title: 'About', html: function () { return sec('', '<div class="card box"><h2>' + T('About this station') + '</h2>' + (mine(CONFIG.about) || aboutText()) + '</div><div class="card box"><h2>' + T('About this website') + '</h2><p>' + T('The live readings are renewed every %s seconds without reloading the page.').replace('%s', CONFIG.refresh) + '</p><p>' + T('It is made with Weatherclerk, a free website for weather stations.') + ' <a href="https://github.com/ddelsizov/weatherclerk">github.com/ddelsizov/weatherclerk</a></p><p>' + T('Weatherclerk builds on the work of the authors of the older templates for Weather-Display:') + ' <a href="https://saratoga-weather.org/">Saratoga-Weather.org</a>, <a href="http://www.carterlake.org">CarterLake.org</a>, <a href="http://www.tnetweather.com">TNET Weather</a>, <a href="http://www.642weather.com/weather/scripts.php">Long Beach Weather</a>, Designs by Haran.</p></div>'); } },
  status: { title: 'Status', html: function () { return sec('st'); }, ready: function () { PAGES.status.data('tags'); }, data: function (w) { if (w && w !== 'draw') put('st', station ? status() : wait()); } },
  glossary: { title: 'Glossary', html: function () {
    function group(sky) { var a = [], i; for (i = 0; i < TERMS.length; i++) if (!TERMS[i][3] === !sky) a.push([TERMS[i][0], t(TERMS[i][1])]); a.sort(function (p, q) { return p[1].localeCompare(q[1], lang); }); return map(a, function (x) { return '<div' + (x[0] === arg ? ' class="on"' : '') + '><h3 id="g-' + x[0] + '" tabindex="-1">' + esc(x[1]) + '</h3><p>' + T('g_' + x[0]) + '</p></div>'; }); }
    return sec('', '<div class="card box gls"><h2>' + T('Weather terms used on this site') + '</h2><p class="muted">' + T('On the other pages these terms have a dotted line. Point at one or tap it to see its explanation.') + '</p>' + group(0) + '</div><div class="card box gls"><h2>' + T('Sun and moon') + '</h2>' + group(1) + '</div>');
  } },
  sitemap: { title: 'Website Map', html: function () { return sec('', '<ul class="card box links">' + map(MENU, function (m) { return '<li>' + (m[2] ? T(m[0]) + '<ul>' + map(m[2], function (s) { return '<li><a href="' + url(s[1]) + '">' + T(s[0]) + '</a></li>'; }) + '</ul>' : '<a href="' + url(m[1]) + '">' + T(mine(m[0])) + '</a>') + '</li>'; }) + '</ul>'); } }
};
function aboutText() { // the short text used when the owner wrote none
  var h = CONFIG.height > 0 ? ' (' + (Core.label('distance') === 'mi' ? big(CONFIG.height * 3.28084) + ' ft' : CONFIG.height + ' m') + ')' : '';
  return '<p>' + T('This website shows the weather in {place}, measured by a private weather station.') + '</p>' + kv([CONFIG.model && ['Weather station', esc(mine(CONFIG.model))], ['Place', esc(placeName()) + (h ? '<small>' + h + '</small>' : '')], ['Weather software', '<a href="https://www.weather-display.com/">Weather-Display</a>']]);
}
/* The menu decides which pages there are (site_menu() in lib.php). The owner's own pages are added to them. */
var MENU = CONFIG.menu, SHOWN = { home: 1 };
map(MENU, function (m) { map(m[2] || [m], function (x) { SHOWN[x[1]] = 1; if (x[3]) PAGES[x[1]] = { title: x[0], own: true, html: function () { return sec('own'); }, ready: function () { ask('own&p=' + x[1] + '&lang=' + lang, 'own', function (d) { return '<div class="card box own">' + d.html + '</div>'; }); } }; }); });
(function (k) { for (k in PAGES) if (!SHOWN[k]) delete PAGES[k]; })();
function sunBody() { return v('arc', 'arc') + figs([['Sunrise', v('sunrise')], ['Sunset', v('sunset')]]) + kvNamed([['sunL', 'sunIn']]); }
function moonAt(m, k) { return !isNaN(m[k]) || !isNaN(m[k === 'rise' ? 'set' : 'rise']) ? clock(m[k]) : k === 'set' ? '–' : T(Astro.bodies(new Date().getTime(), HOME).moon.alt > -0.83 ? 'Up all day' : 'Down all day'); } // far north and south the moon can stay up or down for days
function moonBody() { return '<div class="row moon">' + v('moon') + '<div><strong class="mid">' + v('phase') + '</strong><br><span class="muted">' + v('illum') + ' ' + T('Illuminated') + '</span></div></div>' + kvNamed([[T('Moonrise'), 'moonrise'], [T('Moonset'), 'moonset'], ['moonL', 'moonN']]); }
function sec(id, html) { return '<div class="wrap"><div class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + (html || wait()) + '</div></div>'; }

/* ---------- trends ---------- */
/* The colours of the monthly tables in the last two hours: highest temperature red, lowest blue, rain in bold when some fell since the row below.
   Done after every reading, because the first row changes with it. */
function tint() {
  var rows = $$('#l2h tbody tr'), a = [], b = [], i, c, hi, lo;
  function val(i, k) { return num(rows[i].cells[k].textContent.replace('−', '-')); }
  for (i = 0; i < rows.length; i++) { a.push(val(i, 1)); b.push(val(i, 7)); }
  c = a.join(' ').split(' ').filter(function (q) { return q !== 'NaN'; }); hi = Math.max.apply(null, c); lo = Math.min.apply(null, c);
  for (i = 0; i < rows.length; i++) {
    rows[i].cells[1].className = hi > lo ? a[i] === hi ? 'hi' : a[i] === lo ? 'lo' : '' : '';
    rows[i].cells[7].className = b[i] > b[i + 1] ? 'wet' : '';
  }
}
function trends() {
  var h = ['Current', 5, 10, 15, 20, 30, 45, 60, 75, 90, 105, 120], x = extra;
  function un(k, kind) { return q(kind, num(tg(k))); }
  // Each row: name, value, then when it happened in a column of its own (time today and yesterday, otherwise the date).
  function date(d, m, y) { return +d && +m ? dayMonth(d, m, y) : '–'; }
  function on(i) { return '|' + date(x[i], x[i + 1], x[i + 2]); }
  function at(s, dir) { return '|' + (dir ? dir + '\u00a0' : '') + hm(s); }
  var kv = kvWhen;
  function dy(k) { return esc(tg(k)) + ' <small>' + T(+tg(k) === 1 ? 'day' : 'days') + '</small>'; }
  function lt(k) { var d = String(tg(k)).split(' ').pop(); return DIRS.indexOf(d) >= 0 ? T(d) : ''; }
  function rec(i, kind, k) { return q(kind, n(x, i) * (k || 1)) + on(i + 3); }
  function uv(i) { return fx(n(x, i), 1) + on(i + 3); }
  function odd(i) { return n(x, i) > (Math.abs(HOME.lat) < 38 ? 18 : 13) ? sub(T('probably a sensor error')) : ''; } // more is not possible here
  function all(cls, a) { return map0(a, function (r) { return [r[0], String(r[1]).replace(/^[^|]*/, function (z) { return '<span class="' + cls + '">' + z + '</span>'; })]; }); }
  function limit(key, c) { return t(key).replace('%s', Core.show('temperature', c, 0)); } // Weather-Display counts these days with fixed limits in °C
  var C = 'temperature', W = 'wind', H = 'pressure', kt = 0.514444;
  var s = !HAS.tags ? '<h2>' + T('Records and Stats') + '</h2><div class="row cols c2">' : '<h2>' + T('Last two hours') + '</h2><div class="card box"><div class="scroll"><table class="num fit" id="l2h"><thead><tr>' + map([['Time', ''], ['Temperature', Core.label(C)], ['Wind', Core.label(W)], ['Gust', Core.label(W)], ['Direction', ''], ['Humidity', '%'], ['Barometer', Core.label(H)], ['Rain', Core.label('rain')]], th) + '</tr></thead><tbody>' +
    map(h, function (m, i) {
      if (!i) return '<tr class="cur0"><td><strong>' + T('Current') + '</strong></td><td>' + map(['tempN', 'windN', 'gustN', 'dirN', 'humN', 'baroN', 'rainN'], function (k, j) { return (j ? '</td><td>' : '') + v(k); }) + '</td></tr>';
      return '<tr><td class="nw">' + m + ' ' + T('min ago').replace(/ (.*)/, '<span class="mo"> $1</span>') + '</td>' + map([['temp', C], ['wind', W], ['gust', W], ['dir'], ['hum', '%'], ['baro', H], ['rain', 'rain']], function (k) {
        var z = tg(k[0] + m + 'minuteago'); return '<td>' + (!k[1] ? T(z) : k[1] === '%' ? fx(num(z), 0) : bare(k[1], num(z), k[1] === H && Core.decimals(H) === 1 && z !== '' && z.indexOf('.') < 0 ? 0 : undefined)) + '</td>'; }) + '</tr>';
    }) + '</tbody></table></div></div></div><div class="sec"><h2>' + T('Records and Stats') + '</h2><div class="row cols c2">';
  s += col('Highest temperature', kv(all('hi', [['Today', q(C, n(raw, 46)) + at(raw[174])], ['Yesterday', q(C, n(x, 767)) + at(x[769])], ['Month', rec(61, C)], ['Year', rec(187, C)], ['Warmest day this month', rec(151, C)], ['Warmest night this month', rec(169, C)]]).concat(HAS.tags ? [[limit('Days above %s this month', 30), dy('daysTmaxGT30C')], [limit('Days above %s this month', 25), dy('daysTmaxGT25C')]] : [])), 'temp');
  s += col('Lowest temperature', kv(all('lo', [['Today', q(C, n(raw, 47)) + at(raw[175])], ['Yesterday', q(C, n(x, 768)) + at(x[770])], ['Month', rec(67, C)], ['Year', rec(193, C)], ['Coldest day this month', rec(163, C)], ['Coldest night this month', rec(157, C)]]).concat(HAS.tags ? [[limit('Days below %s this month', 0), dy('daysTminLT0C')], [limit('Days below %s this month', -15), dy('daysTminLTm15C')]] : [])), 'temp');
  s += col('Lowest wind chill', kv(all('lo', [['Today', q(C, n(raw, 78)) + at(raw[166])], ['Yesterday', q(C, n(x, 783)) + at(x[784])], ['Month', rec(133, C)], ['Year', rec(259, C)]])), 'temp');
  s += col('Lowest pressure', kv([['Today', q(H, n(raw, 132)) + at(x[800])], ['Yesterday', q(H, n(x, 772)) + at(x[774])], ['Month', rec(85, H)], ['Year', rec(211, H)]]), 'baro');
  s += col('Strongest gust', kv([['Now', v('gust')], HAS.tags && ['Last hour', un('maxgsthr', W) + '|' + lt('maxgsthr')], ['Today', q(W, ms(n(raw, 71))) + at(raw[135], T(tg('maxgstdirectionletter')))], ['Yesterday', q(W, ms(n(x, 779))) + at(x[780], lt('maxgustyest'))], ['Month', rec(73, W, kt)], ['Year', rec(199, W, kt)]]), 'wind');
  s += col('Strongest average wind', kv([['Now', v('wind') + '|' + v('dir')], ['Today', q(W, ms(n(raw, 113))) + at(x[808], T(tg('maxavgdirectionletter')))], ['Yesterday', q(W, ms(n(x, 781))) + at(x[782], lt('maxaverageyest'))], ['Month', rec(109, W, kt)], ['Year', rec(235, W, kt)]]), 'wind');
  s += col('Rain', kv([['Today', q('rain', n(raw, 7)), HAS.tags ? sub(Core.show('rain', num(tg('hourrn'))) + ' ' + T('last hour')) : ''], ['Yesterday', v('rainY')], HAS.tags && ['7 days before today', un('raincurrentweek', 'rain')],
    ['Month', v('rainM'), isNaN(rainDays()) ? '' : sub(wetDays(rainDays()))], !isNaN(sums('rainLastMonth')) && ['Last month', q('rain', sums('rainLastMonth'))], ['Year', v('rainYr'), tg('dayswithrainyear') ? sub(wetDays(num(tg('dayswithrainyear')))) : ''], !isNaN(sums('rainLastYear')) && ['Last year to this date', q('rain', sums('rainLastYear'))],
    tg('dateoflastrainalways') && ['Last rain', isoDay(tg('dateoflastrainalways')) + ' <small>' + hm(tg('timeoflastrainalways')) + '</small>'], ['Days since last rain', n(raw, 7) > 0 ? 0 : fx(n(x, 482), 0)]]), 'rain');
  if (HAS.solar || HAS.uv) s += col(HAS.solar && HAS.uv ? 'Highest solar radiation and UV' : HAS.uv ? 'UV Index' : 'Solar Radiation', kv((!HAS.solar ? [] : [['Solar today', u(n(x, 817), 0, 'W/m²') + at(x[818])], ['Solar yesterday', u(n(x, 791), 0, 'W/m²') + at(x[792])], ['Solar this month', u(n(x, 660), 0, 'W/m²') + on(663)], ['Solar this year', u(n(x, 672), 0, 'W/m²') + on(675)]]).concat(!HAS.uv ? [] : [
    HAS.tags && ['UV today', fx(num(tg('highuv')), 1) + (num(tg('highuv')) > 0 ? at(tg('highuvtime')) : '')], HAS.tags && ['UV yesterday', fx(num(tg('highuvyest')), 1) + at(tg('highuvyesttime'))], ['UV this month', uv(666), odd(666)], ['UV this year', uv(678), odd(678)]])), 'sun');
  s += col('Wind run', kv([['Today', un('windruntoday', 'distance')], ['Month', un('windruntodatethismonth', 'distance')], ['Year', un('windruntodatethisyear', 'distance')]]), 'wind');
  if (num(tg('VPet')) > 0 || sums('etMonth') > 0) s += col('Evapotranspiration', kv([num(tg('VPet')) > 0 && ['Today', un('VPet', 'rain')], !isNaN(sums('etYesterday')) && ['Yesterday', q('rain', sums('etYesterday'))], !isNaN(sums('etMonth')) && ['Month', q('rain', sums('etMonth'))]]), 'hum');
  return s + '</div>';
}
function hourTable() {
  var h = hours(), d = [], i; for (i = 0; i < CH.length; i++) d.push(chShown(CH[i]));
  return '<div class="scroll"><table class="num fit"><thead><tr><th>' + T('Time') + '</th>' + map(CH, function (c) { return th([c[0], lab(c)]); }) + '</tr></thead><tbody>' + map(h, function (x, k) { return '<tr><td>' + esc(x) + '</td>' + map(CH, function (c, j) { return '<td>' + fx(d[j][k], dps(c)) + '</td>'; }) + '</tr>'; }) + '</tbody></table></div>';
}

/* ---------- monthly reports: parsed from Weather-Display's own HTML files, whatever units they are in ---------- */
var HS = null;
/* "29.92 in." -> what it is and how much in our unit; about: the name of the line. null when there is no unit we know */
function reading(s, about) { var m = /([-+]?\d+(?:\.\d+)?)\s*([^\d\s(;,|]*)/.exec(s); return m ? Core.read(+m[1], m[2], about) : null; }
function history() {
  ask('months', 'hs', function (d) {
    if (!d.length) return fail();
    var m = arg && d.indexOf(arg) >= 0 ? arg : d[0], mine = view;
    get(CONFIG.data + MONTHS[+m.slice(4) - 1] + m.slice(0, 4) + '.htm', function (s) { if (mine !== view) return; HS = s ? parseMonth(s, m) : null; put('rep', HS ? monthHtml(HS) : fail()); if (HS && arg) say(t(MONTHS[+m.slice(4) - 1]) + ' ' + m.slice(0, 4)); }, true);
    return '<p class="pick"><label for="mon">' + T('Select a month') + '</label> &nbsp;<select id="mon" data-do="month">' + map(d, function (x) { return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + T(MONTHS[+x.slice(4) - 1]) + ' ' + x.slice(0, 4) + '</option>'; }) + '</select></p><div id="rep">' + wait() + '</div>';
  });
}
function parseMonth(s, m) {
  var r = { m: m, fix: /\d[^\n\d]* \*/.test(s), days: [], sum: [], sun: [], tot: [], rain: {} }, cur = null, part = '', note = null, lines = s.split(/\r?\n/), i, l, q;
  for (i = 0; i < lines.length; i++) {
    l = lines[i].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&deg;|\uFFFD/g, '°').replace(/^\s+|\s+$/g, '');
    if (/Any Special weather conditions for the day/i.test(l)) { note = ''; continue; }
    if (note !== null) { if (/<FONT COLOR/i.test(lines[i]) || /Extremes for/i.test(l)) { if (cur && note) cur.note = note; note = null; } else { if (l) note += (note ? ' ' : '') + l; continue; } }
    if (!l || /^-+$/.test(l)) continue;
    if ((q = /Extremes for day\s*:\s*(\d+)/i.exec(l))) { cur = { d: +q[1], rows: [] }; r.days.push(cur); part = 'day'; }
    else if (/Extremes for the month/i.test(l)) part = 'sum';
    else if (/^Day, Sunshine/i.test(l)) part = 'sun';
    else if (/^Daily rain totals/i.test(l)) { part = 'rain'; r.list = true; }
    else if (part === 'rain') { if ((q = /([\d.]+)\s*(mm|in\.?)\s+on day\s+(\d+)/i.exec(l))) r.rain[+q[3]] = Core.read(+q[1], q[2]).x; }
    else if ((q = /^(\d{1,2})\s+([\d:.]+)\s*hrs\s*,ET\s*:\s*([^,]*),([^,]*),?(.*)$/i.exec(l))) r.sun.push([+q[1], q[2], q[3], q[4], q[5].replace(/uv/i, '')]);
    else if ((q = /^([^=:]+?)\s*[=:]\s*(.+)$/.exec(l)) && !/^Click here/i.test(l)) {
      if (part === 'day') cur.rows.push([q[1], q[2]]); else if (/^(Sunshine|Frost|Ice|Very)/i.test(q[1])) r.tot.push([q[1], q[2]]); else if (part) r.sum.push([q[1], q[2]]);
    }
  }
  return r;
}
function find(rows, k) { for (var i = 0; i < rows.length; i++) if (rows[i][0].toLowerCase() === k.toLowerCase()) return rows[i][1]; return ''; }
function inMonth(m) { var s = t(MONTHS[m - 1]); return D._month ? s.replace(new RegExp(D._month[0]), D._month[1]) : s; } // the month inside a sentence: Greek needs another ending there
// One line of a report, such as "8.7 m/s from 333°(NNW) on day 09 at time 10:31", as a table row
function repRow(r, month) {
  var s = r[1], note = r[2] || '', dir = '', when = '', star = /\*\s*$/.test(s) ? '*' : ''; // corrected by hand
  s = s.replace(/\s*\*\s*$/, '');
  s = s.replace(/;\s*diff from climate av:\s*([+-]?[\d.]+)(\S*)/i, function (a, d, unit) {
    note = +d ? t(+d < 0 ? '%s colder than usual for %m' : '%s warmer than usual for %m').replace('%s', fx(Core.change('temperature', Math.abs(d) / (/F/i.test(unit) ? 1.8 : 1)), 1) + Core.label('temperature')) : t('as usual for %m');
    note = note.replace('%m', inMonth(month || +HS.m.slice(4))); return '';
  });
  s = s.replace(/\s*from\s*\d+°\s*\(\s*(\w+)\s*\)/i, function (a, d) { dir = T(d); return ''; });
  s = s.replace(/\s*on day\s*(\d+)\s*at time\s*([\d:]+)/i, function (a, d, h) { when = month ? esc(dayMonth(d, month)) + ' ' + hm(h) : hm(h); return ''; });
  s = s.replace(/^\s+|\s+$/g, '');
  var known = /^[-+]?[\d.]+\s*[^\d\s(]+\.?$/.test(s) ? reading(s, r[0]) : null;
  if (known) s = bare(known.kind, known.x) + ' ' + Core.label(known.kind);
  s = esc(s.replace(/^0+(?=\d)/, '').replace(/^-/, '−'));
  s = s.replace(/^(\d+°)\s*\(\s*(\w+)\s*\)$/, function (a, g, d) { return T(d) + ' <small>' + g + '</small>'; }).replace(/^([−\d.:]+)\s*([^\d\s.:]\S*)$/, function (a, q, unit) { return q + ' <small>' + (unit === 'hrs' ? T(unit) : unit) + '</small>'; });
  if (dir) when = dir + (when ? '\u00a0' + when : '');
  return [r[0], s + star + (when ? '|' + when : ''), note && sub(esc(note))];
}
function repRows(rows, month) { var o = [], i; for (i = 0; i < rows.length; i++) o.push(repRow(rows[i], month)); return kvWhen(o); }
// The month's figures, one card per measurement. A line that fits no group is kept, under "Other".
var REP = [['Temperature', 'temp', /temp|heat|chill|degree|^frost|^ice|cold/i], ['Wind', 'wind', /wind|gust|direction/i], ['Humidity', 'hum', /humid|dew/i], ['Barometer', 'baro', /barom|pressure/i], ['Rain', 'rain', /rain/i], ['Sun', 'sun', /sun/i], ['Other', '0', /./]];
function repCards(rows, mo) {
  var side = ['', ''], left = rows.slice(), i, k, own, rest;
  for (i = 0; i < REP.length; i++) {
    for (k = 0, own = [], rest = []; k < left.length; k++) (REP[i][2].test(left[k][0]) ? own : rest).push(left[k]);
    left = rest;
    if (own.length) side[i < 2 ? 0 : 1] += panel((REP[i][1] === '0' ? '<h3>' : '<h3 class="ic">' + chip(REP[i][1])) + T(REP[i][0]) + '</h3>' + repRows(own, mo), REP[i][1]);
  }
  return '<div class="row cols c2"><div class="col stack">' + side[0] + '</div><div class="col stack">' + side[1] + '</div></div>';
}
function monthHtml(r) {
  var mo = +r.m.slice(4), title = t(MONTHS[mo - 1]) + ' ' + r.m.slice(0, 4), sum = 0, k;
  // The report's own "Rainfall for month" is often 0.0 or still last month's, so the daily list is added up instead.
  // In some old reports the list misses days: when the report says clearly more, show both.
  if (r.list && r.days.length) {
    for (k in r.rain) sum += r.rain[k];
    for (k = 0; k < r.sum.length; k++) if (/^Rainfall for month$/i.test(r.sum[k][0])) {
      var old = reading(r.sum[k][1], 'rain'), now = raw && r.m === raw[141] + p2(+raw[36]);
      if (old && old.x > sum + 1 && !now) r.sum[k][2] = t('days add up to %s').replace('%s', Core.show('rain', sum)); else r.sum[k][1] = sum.toFixed(4) + ' mm';
    }
  }
  function f(d, key, kind) { // one cell of the table; kind: a unit that can be chosen, or '' for a plain number
    var x = find(d.rows, key), y = kind && reading(x, key), star = /\*\s*$/.test(x) ? '*' : ''; return (y ? bare(y.kind, y.x) : fx(num(x), kind ? 1 : 0)) + star;
  }
  var s = '<h2>' + esc(title.charAt(0).toUpperCase() + title.slice(1)) + '</h2>';
  if (r.fix) s += '<p class="muted">* ' + T('Corrected value: the sensor reading was wrong') + '</p>';
  if (r.sum.length) s += repCards(r.sum.concat(r.tot), mo);
  if (r.days.length) s += '<h2>' + T('Day by day') + '</h2><p class="muted">' + T('Choose a day to see all its values and its 24-hour graph.') + '</p><div class="card box"><div class="scroll"><table class="num fit"><thead><tr>' + map([['Day', ''], ['Max', Core.label('temperature')], ['Min', Core.label('temperature')], ['Average', Core.label('temperature')], ['Humidity', '%'], ['Barometer', Core.label('pressure')], ['Gust', Core.label('wind')], ['Rain', Core.label('rain')]], th) + '</tr></thead><tbody>' +
    map(r.days, function (d, i) {
      return '<tr><td><button type="button" class="lnk nw" data-do="day" data-i="' + i + '" aria-expanded="false">' + d.d + '<span class="mo"> ' + T(MONTHS[mo - 1]) + '</span></button></td><td class="hi">' + f(d, 'Maximum temperature', 1) + '</td><td class="lo">' + f(d, 'Minimum temperature', 1) + '</td><td>' + f(d, 'Average temperature', 1) + '</td><td>' + f(d, 'Average humidity', 0) + '</td><td>' + f(d, 'Average barometer', 1) + '</td><td class="nw">' + f(d, 'Maximum gust speed', 1) + '</td><td>' + (r.rain[d.d] ? '<strong>' + bare('rain', r.rain[d.d]) + '</strong>' : bare('rain', 0)) + '</td></tr>';
    }) + '</tbody></table></div></div>';
  if (r.sun.length) s += '<h2>' + T('Sunshine, evapotranspiration, solar radiation and UV') + '</h2><div class="card box"><div class="scroll"><table class="num fit" style="max-width:640px"><thead><tr>' + map([['Day'], ['Sunshine hours'], ['ET'], ['Max solar'], ['Max UV']], th) + '</tr></thead><tbody>' + map(r.sun, function (x) { return '<tr>' + map(x, function (c, k) { var y = k === 2 && reading(c, 'rain'); return '<td class="nw">' + (y ? Core.show(y.kind, y.x) : esc(String(c).replace(/^\s+|\s+$/g, ''))) + '</td>'; }) + '</tr>'; }) + '</tbody></table></div></div>';
  return s;
}
function drop(rows) { var o = [], i; for (i = 0; i < rows.length; i++) if (!/^Rainfall for year$/i.test(rows[i][0])) o.push(rows[i]); return o; } // that counter restarts mid-year
function toggleDay(b) {
  var row = b.parentNode.parentNode, nx = row.nextSibling, d = HS.days[+b.getAttribute('data-i')], tb = row.parentNode;
  if (nx && nx.className === 'det') { tb.removeChild(nx); b.setAttribute('aria-expanded', 'false'); return; }
  var r = document.createElement('tr'), c = document.createElement('td'); r.className = 'det'; c.colSpan = 8; c.style.textAlign = 'left';
  c.innerHTML = (d.note ? '<p>' + esc(d.note) + '</p>' : '') + '<div class="row hv"><div>' + repRows(drop(d.rows), 0) + '</div><div class="wd"><img alt="' + T('24-hour graph') + '" src="' + CONFIG.data + HS.m + p2(d.d) + '.gif"></div></div>';
  var im = $('img', c); im.onerror = function () { im.parentNode.innerHTML = '<p>' + T('No graph was saved for this day.') + '</p>'; };
  r.appendChild(c); tb.insertBefore(r, nx); b.setAttribute('aria-expanded', 'true');
}

/* ---------- astronomy ---------- */
function isoDay(s) { var m = /^(\d+)-(\d+)-(\d+)/.exec(s); return m ? dayMonth(m[3], m[2], m[1]) : '–'; } // 2026-12-24
function howLong(ms) { var m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60), k = Math.round(m / 1440); return h > 47 ? many(k, 'day', 'days') : (h ? h + ' ' + t('h') + ' ' + p2(m % 60) : m) + ' ' + t('min'); }
/* March equinox, June solstice, September equinox, December solstice, and the season that begins with each: the other way round in the south */
function seasons() {
  return map0([['Vernal Equinox', 'Start of Spring'], ['Summer Solstice', 'Start of Summer'], ['Autumn Equinox', 'Start of Fall'], ['Winter Solstice', 'Start of Winter']], function (r, k, a) { return a[(k + (SOUTH ? 2 : 0)) % 4]; });
}
function astro() {
  var now = new Date().getTime(), Y = Core.local(now).getUTCFullYear(), T0 = today(), i;
  function when(ms, day) { var o = Core.local(ms); return '<b class="nw">' + dayMonth(o.getUTCDate(), o.getUTCMonth() + 1, o.getUTCFullYear()) + '</b>' + (day ? '' : ' <span class="nw">' + clock(ms - 3e4) + '</span>'); }
  function rel(ms) { return ms < now ? esc(ago(ms)) : T('in %s').replace('%s', howLong(ms - now)); }
  // The four phases in the order they happen, beginning with the last one; the next one is marked
  var ph = map0([['New Moon', 0, 0, true], ['First Quarter Moon', 90, 50, true], ['Full Moon', 180, 100, true], ['Last Quarter Moon', 270, 50, false]], function (r) { var e = Astro.phase(now, r[1]); return { t: e, n: r[0], s: moonSvg(r[2], r[3]), d: r[1] }; });
  ph.sort(function (a, b) { return a.t - b.t; }); i = ph.pop(); i.t = Astro.phase(i.t - 32 * 864e5, i.d); ph.unshift(i); // the one after three others has also just been
  for (i = 0; i < 4; i++) if (ph[i].d === 180) ph[i].km = Astro.ecliptic(ph[i].t).moon.km;
  var nm = seasons(), se = map0(nm, function (r, k) { return { t: Astro.season(Y, k), n: r[0], w: r[1], k: (k + (SOUTH ? 2 : 0)) % 4 }; }), cur = -1;
  for (i = 0; i < 4; i++) if (se[i].t <= now) cur = i;
  YC.se = map0(se, function (e) { return e.t; });
  var up = se[(cur + 1) % 4], coming = map0(se, function (e, k) { return { t: e.t > now ? e.t : Astro.season(Y + 1, k), n: e.n, w: e.w, k: e.k }; }), upT = coming[(cur + 1) % 4].t;
  function tile(e, on, top, note, word, more) { return '<div class="tl' + (on ? ' on' : '') + '">' + top + '<div><h3>' + L(e.n) + '</h3>' + (note ? '<p class="muted">' + T(note) + '</p>' : '') + '<p>' + when(e.t) + '<br><small>' + rel(e.t) + '</small>' + (e.km ? '<br><small>' + T('Distance') + ' ' + km(e.km) + '</small>' : '') + '</p>' + (more || '') + (on ? '<span class="tag">' + T(word) + '</span> ' : '') + (e.km < 36e4 ? '<span class="tag sm">' + T('Supermoon') + '</span>' : '') + '</div></div>'; }
  var rise = T0.s.rise, set = T0.s.set, toSet = now >= rise && now < set, coming1 = now < rise ? rise : toSet ? set : T0.next, moon = [{ t: T0.m.rise, n: 'Moonrise', s: moonAt(T0.m, 'rise') }, { t: T0.m.set, n: 'Moonset', s: moonAt(T0.m, 'set') }];
  if (moon[1].t < moon[0].t) moon.reverse();
  var noon = sunNoon(now), a0 = SOUTH ? 3 : 1, last = [Astro.season(Y - 1, 3), se[1].t, se[3].t], sol = last[2] <= now ? 3 : last[1] <= now ? 1 : -1, solT = sol === 3 ? last[2] : sol === 1 ? last[1] : last[0], day = dayLen(noon), sup = Astro.superMoon(now), kmNow = phaseNow().km;
  function two(a) { return '<tr' + (a[3] ? ' class="' + a[3] + '"' : '') + '><th scope="row">' + L(a[0]) + '</th><td>' + a[1] + '</td><td>' + a[2] + '</td></tr>'; }
  function spanOf(x, y) { return clock(x) + ' – ' + clock(y); }
  function am(h) { return sunAt(noon, h, 0); } function pm(h) { return sunAt(noon, h, 1); }
  var low = Astro.bodies(noon, HOME).sun.alt <= 6, high = isNaN(am(6)) && low ? noon : NaN; // a winter sun that never gets above 6 degrees: golden until midday and from midday on
  return panel('<h2 class="ic">' + chip('sun') + T('Sun and moon today') + '</h2><p class="muted">' + L('Height above the horizon') + '. ' + T('Point at or tap the chart to see another time.') + '</p><div class="stats" id="dcr"></div><div class="chart" id="dc"></div>' +
      '<p class="keys dck">' + map([['d', 'Day'], ['g', 'Golden hour'], ['t', 'Twilight'], ['n', 'Night']], function (k) { return '<span class="ky"><svg width="16" height="16" aria-hidden="true"><rect class="sk-' + k[0] + '" x="1" y="1" width="14" height="14" rx="3"/></svg>' + T(k[1]) + '</span>'; }) + '</p>', 'sun') +
    '<div class="row cols c2">' + col('Sun', figs([['Sunrise', v('sunrise')], ['Sunset', v('sunset')]]) + kv([['Daylight', v('daylight')], ['Longer or shorter than yesterday', longer(day - dayLen(noon - 864e5))], [sol === a0 ? 'Since the summer solstice' : 'Since the winter solstice', longer(day - dayLen(sunNoon(solT)))], isNaN(coming1) ? 0 : [toSet ? 'Time to sunset' : 'Time to sunrise', howLong(coming1 - now)]]) +
      '<h3 class="twh">' + T('Twilight and golden hour') + '</h3>' + '<table class="kv tw"><thead><tr><td></td><th scope="col">' + T('Morning') + '</th><th scope="col">' + T('Evening') + '</th></tr></thead><tbody>' +
        two(['Golden hour', spanOf(am(-4), high || am(6)), spanOf(high || pm(6), pm(-4)), 'gh']) + two(['Blue hour', spanOf(am(-6), am(-4)), spanOf(pm(-4), pm(-6)), 'bh']) + two(['Twilight', spanOf(am(-18), rise), spanOf(set, pm(-18)), 'th']) + '</tbody></table>', 'sun') +
    col('Moon', '<div class="row moon">' + v('moon') + '<div><strong class="mid">' + v('phase') + '</strong><br><span class="muted">' + v('illum') + ' ' + T('Illuminated') + '</span></div></div>' + kv(map0(moon, function (m) { return [m.n, m.s]; }).concat([['Distance now', km(kmNow)], ['Nearest', when(Astro.apsis(now, 0), 1)], ['Farthest', when(Astro.apsis(now, 1), 1)], sup ? ['Next supermoon', when(sup.t)] : 0])) +
      '<div class="mdb" aria-hidden="true"><b style="left:' + Math.max(0, Math.min(100, (kmNow - 356400) / 503)).toFixed(1) + '%"></b></div><p class="mdl muted"><span>' + T('Nearest possible') + '<br>' + km(356400) + '</span><span>' + T('Farthest possible') + '<br>' + km(406700) + '</span></p>', 'moon') + '</div>' +
    panel('<h2 class="ic">' + chip('moon') + L('Moon phases') + '</h2><div class="tls">' + map(ph, function (e, k) { return tile(e, k === 1, e.s, '', 'Next'); }) + '</div>', 'moon') +
    panel('<h2 class="ic">' + chip('moon') + T('Eclipses visible from here') + '</h2><div class="tls">' + eclipses(now) + '</div><p class="muted">' + T('Never look at the sun without eclipse glasses.') + '</p>', 'moon') +
    panel('<h2 class="ic">' + chip('sun') + T('Seasons') + '</h2><p class="muted">' + T(up.w) + ': <strong>' + T('in %s').replace('%s', howLong(upT - now)) + '</strong></p><p class="muted">' + T('How long the day is here through the year. Point at or tap the chart to see another date.') + '</p><div class="stats" id="ycr"></div><div class="chart" id="yc"></div>' +
      '<div class="tls sea">' + map(coming, function (e, k) { var o = sunDay(sunNoon(e.t)); return tile(e, k === (cur + 4) % 4, '<i class="sw s' + e.k + '"></i>', e.w, 'Current season', '<p class="sd"><span>' + T('Day') + ' </span><b>' + hoursMin(o.len) + '</b></p><p class="sd"><span>' + T('Sun at midday') + ' </span><b>' + fx(o.top, 0) + '°</b></p>'); }) + '</div>', 'sun') + '<p class="muted">' + T('All times are local time at the station.') + '</p>';
}
/* Times of the day by the height of the sun. noon: a moment (UTC ms) from sunNoon. NaN when the sun does not reach that height on the day */
function sunNoon(ms) { var d = Core.local(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12) - HOME.lon * 24e4; }
function sunHigh(ms) { return Astro.bodies(ms, HOME).sun.alt; }
function sunAt(noon, alt, evening) {
  var a = noon + (evening ? 414e5 : -414e5), b = noon, m, i; // the sun is low at a, high at b
  if (sunHigh(a) > alt || sunHigh(b) < alt) return NaN;
  for (i = 0; i < 24; i++) { m = (a + b) / 2; if (sunHigh(m) < alt) a = m; else b = m; }
  return a;
}
function dayLen(noon) { var a = sunAt(noon, -0.833, 0), b = sunAt(noon, -0.833, 1); return isNaN(a) || isNaN(b) ? (sunHigh(noon) > -0.833 ? 864e5 : 0) : b - a; }
function sunDay(noon) { return { len: dayLen(noon), top: Math.max(sunHigh(noon), sunHigh(noon + 9e5), sunHigh(noon - 9e5)) }; }
function hoursMin(ms) { var m = Math.round(ms / 6e4); return Math.floor(m / 60) + ' ' + t('h') + ' ' + p2(m % 60) + ' ' + t('min'); }
function longer(ms) { // a change in the length of the day
  var s = Math.round(Math.abs(ms) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return (s ? ms < 0 ? '−' : '+' : '') + (h ? h + ' ' + t('h') + ' ' + p2(m) + ' ' + t('min') : (m ? m + ' ' + t('min') + ' ' : '') + s % 60 + ' ' + t('sec'));
}
function sp3(x) { return String(x).replace(/(\d)(\d{3})$/, '$1\u00a0$2'); } // 2 029, so that a count does not look like a year
function km(x) { return big(Core.value('distance', x), -2) + ' <small>' + Core.label('distance') + '</small>'; }
/* How far apart the centres of a disc (radius 30) and the disc in front of it (radius R) are when this part of the first one is covered */
function apart(R, part) {
  var r = 30, lo = R - r, hi = R + r, d, i, a, b;
  for (i = 0; i < 30; i++) {
    d = (lo + hi) / 2 || 0.01; a = Math.acos(Math.max(-1, Math.min(1, (d * d + r * r - R * R) / (2 * d * r)))); b = Math.acos(Math.max(-1, Math.min(1, (d * d + R * R - r * r) / (2 * d * R))));
    if (r * r * (a - Math.sin(2 * a) / 2) + R * R * (b - Math.sin(2 * b) / 2) > part * Math.PI * r * r) lo = d; else hi = d;
  }
  return d;
}
/* The same moon as in the phases: in front of the sun (0, 3, 4 as in js/astro.js), partly in the earth's shadow, which is 2.7 times as wide (1), or all of it (2) */
function eclipseSvg(kind, part) {
  function disc(x, R, col, clip) { return '<circle cx="' + x.toFixed(1) + '" cy="32" r="' + R + '" fill="' + col + '"' + (clip ? ' clip-path="url(#ecm)"' : '') + '/>'; }
  var x = apart(30, Math.min(0.995, part)), s = kind > 2 ? '<circle cx="32" cy="32" r="31" fill="#f5b83d"/>' + disc(32, kind === 3 ? 27.5 : 25, '#26313d') : kind === 2 ? disc(32, 30, '#c4573a') + SEAS.replace('#c9bc85', '#7a2a1a') : kind ? disc(32, 30, '#f0e6b8') + disc(32 - apart(81, part), 81, '#7a3a2a', true) + SEAS :
    disc(32, 30, '#f5b83d') + '<g clip-path="url(#ecm)"><g transform="translate(' + x.toFixed(1) + ' 0)">' + disc(32, 30, '#4b5a6a') + SEAS + '</g></g>';
  return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><clipPath id="ecm"><circle cx="32" cy="32" r="30"/></clipPath></defs>' + s + '</svg>';
}
var ECL = null; // worked out once, when the page is first opened
function eclipses(now) {
  if (!ECL) ECL = Astro.eclipses(now, HOME, 4, 30);
  return map(ECL, function (e) {
    var a = e[0], b = e[1], o = Core.local(a);
    return '<div class="tl">' + eclipseSvg(e[2], e[3] / 100) + '<div><h3>' + L(['Partial solar eclipse', 'Partial lunar eclipse', 'Total lunar eclipse', 'Total solar eclipse', 'Annular solar eclipse'][e[2]]) + '</h3><p><b class="nw">' + dayMonth(o.getUTCDate(), o.getUTCMonth() + 1) + ' ' + o.getUTCFullYear() + '</b> <span class="nw">' + clock(a) + ' – ' + clock(b) + '</span><br><small>' + T('Covered: %s').replace('%s', e[3] + '%') + '<br>' + (a > now ? T('in %s').replace('%s', howLong(a - now)) : T('Now')) + '</small></p></div></div>';
  });
}
function map0(a, f) { var o = [], i; for (i = 0; i < a.length; i++) o.push(f(a[i], i, a)); return o; }
/* Heights of the sun and moon from midnight to midnight, over a sky with the colours of the hour. Heights below
   the horizon are drawn a little closer together, the lower the closer. The times of rising and setting are in the cards below it and in the box at the top when a dot is pointed at. DC.at: the time (UTC ms) someone is pointing at, or 0. */
var DC = { at: 0, tick: null, run: 0 };
function dayChart() {
  var el = $('#dc'), out = $('#dcr'); DC.tick = null; if (!el || !window.Sky) return;
  var W = Math.max(250, el.clientWidth), H = W > 600 ? 350 : 290, L = 34, R = 8, Tp = 34, B = 30, N = 288, now = new Date().getTime(), d0 = today().day0, at = HOME, top = Math.abs(HOME.lat) < 35 ? 95 : 80,
    k = (H - Tp - B) / (top + 56), Y0 = Tp + top * k, P = W - L - R, i, j, a = [], s, p = ['', ''], sky, ev = [], day = N * 3e5, cur = 0, anim = window.requestAnimationFrame && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function X(ms) { return L + P * (ms - d0) / day; }
  function Y(q) { return Y0 - (q < 0 ? 0.83 - 90 * (1 - Math.exp(q / 90)) : q + 0.83 * Math.exp(-q * q / 100)) * k; } // near the horizon the air lifts them a little, and rising counts from the upper edge
  function kind(q) { return q >= 6 ? 'd' : q >= -4 ? 'g' : q > -18 ? 't' : 'n'; }
  function stop(x, c) { return '<stop class="sk-' + c + '" offset="' + x.toFixed(4) + '"/>'; }
  for (i = 0; i <= N; i++) { a.push(Astro.bodies(d0 + i * 3e5, at)); s = (i ? 'L' : 'M') + X(d0 + i * 3e5).toFixed(1) + ' '; p[0] += s + Y(a[i].sun.alt).toFixed(1); p[1] += s + Y(a[i].moon.alt).toFixed(1); }
  sky = stop(0, kind(a[0].sun.alt));
  for (i = 1; i <= N; i++) for (j = 0; j < 4; j++) { // the colours blend from one height of the sun to the next
    var q = [[-18, 'n'], [-8, 't'], [0, 'g'], [8, 'd']][a[i].sun.alt > a[i - 1].sun.alt ? j : 3 - j], lo = Math.min(a[i].sun.alt, a[i - 1].sun.alt), hi = Math.max(a[i].sun.alt, a[i - 1].sun.alt);
    if (q[0] > lo && q[0] <= hi) sky += stop(i / N, q[1]);
  }
  sky += stop(1, kind(a[N].sun.alt));
  function fade(id, cls) { return '<linearGradient id="' + id + '" x1="0" y1="' + Tp + '" x2="0" y2="' + Y0 + '" gradientUnits="userSpaceOnUse"><stop class="' + cls + '" offset="0" stop-opacity=".42"/><stop class="' + cls + '" offset="1" stop-opacity=".06"/></linearGradient>'; }
  function area(q, id) { return '<path clip-path="url(#dcup)" fill="url(#' + id + ')" d="' + q + 'L' + (W - R) + ' ' + Y0 + 'L' + L + ' ' + Y0 + 'Z"/>'; }
  s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + T('Sun and moon today') + '"><defs><linearGradient id="dcsky">' + sky + '</linearGradient>' + fade('dcfs', 'dcfs') + fade('dcfm', 'dcfm') +
    '<clipPath id="dcbox"><rect x="' + L + '" y="' + Tp + '" width="' + P + '" height="' + (H - Tp - B) + '" rx="10"/></clipPath><clipPath id="dcup"><rect x="' + L + '" y="' + Tp + '" width="' + P + '" height="' + (Y0 - Tp) + '"/></clipPath></defs>' +
    '<g clip-path="url(#dcbox)"><rect x="' + L + '" y="' + Tp + '" width="' + P + '" height="' + (H - Tp - B) + '" fill="url(#dcsky)"/>';
  for (i = -30; i <= 60; i += 30) if (i) s += '<path class="dcg" d="M' + L + ' ' + Math.round(Y(i)) + '.5H' + (W - R) + '"/>';
  s += area(p[1], 'dcfm') + area(p[0], 'dcfs') + '<path class="dcm" d="' + p[1] + '"/><path class="dcs" d="' + p[0] + '"/><rect class="dcu" x="' + L + '" y="' + Y0 + '" width="' + P + '" height="' + (H - B - Y0) + '"/></g><path class="dch" d="M' + L + ' ' + Y0 + 'H' + (W - R) + '"/>';
  for (i = -30; i <= 60; i += 30) s += '<text x="' + (L - 7) + '" y="' + (Y(i) + 4) + '" text-anchor="end">' + String(i).replace('-', '−') + '°</text>';
  for (i = 0; i <= 24; i += W > 600 ? 3 : 6) s += '<text x="' + X(d0 + i * 36e5) + '" y="' + (H - 6) + '" text-anchor="' + (i === 24 ? 'end' : i ? 'middle' : 'start') + '">' + (+CONFIG.clock === 12 ? (i % 12 || 12) + (i % 24 < 12 ? ' am' : ' pm') : p2(i % 24) + ':00') + '</text>';
  s += map([[today().s.rise, 'Sun', '↑'], [today().s.set, 'Sun', '↓'], [today().m.rise, 'Moon', '↑'], [today().m.set, 'Moon', '↓']], function (e) {
    if (isNaN(e[0])) return ''; ev.push({ t: e[0], s: T(e[1]) + ' ' + e[2] + ' ' + clock(e[0]) }); return '<circle class="dc' + e[1].charAt(0) + '" cx="' + X(e[0]).toFixed(1) + '" cy="' + Y0 + '" r="4"/>';
  });
  el.innerHTML = s + '<path class="dcn" d="M' + X(now).toFixed(1) + ' ' + Tp + 'V' + (H - B) + '"/><path class="dcc" id="dcc" d="M0 ' + (Tp - 6) + 'V' + (H - B) + '"/><g id="dcmo"><circle class="dcM dcw" r="14"/><circle class="dcM" r="7.5"/></g><g id="dcsu"><circle class="dcS dcw" r="17"/><circle class="dcS" r="9.5"/></g></svg><div class="tip"></div>';
  function slot(name, cls) { return '<span class="st dcb"><svg width="14" height="14" aria-hidden="true"><circle class="' + cls + '" cx="7" cy="7" r="6"/></svg> ' + T(name) + ' <b></b> <small></small></span>'; }
  out.innerHTML = '<span class="st dct"><b></b> <small></small></span>' + slot('Sun', 'dcS') + slot('Moon', 'dcM'); // the places stay, only the words in them change
  var tip = $('.tip', el), c = $('#dcc'), su = $('#dcsu'), mo = $('#dcmo'), bs = $$('b', out), sm = $$('small', out), last = '';
  function say1(n, b) { var up = b.alt > -0.83; bs[n].innerHTML = up ? fx(Math.max(0, b.alt), 0) + '°' : ''; sm[n].innerHTML = T(up ? dir(b.az) : 'below the horizon'); }
  function seen(q) { return Math.max(0.4, Math.min(1, q + 1.83)).toFixed(2); } // pale below the horizon
  function show(ms, hand) {
    var b = Astro.bodies(ms, at), x = X(ms), w = clock(ms - 3e4), z = b.sun.alt, near = '', key; cur = ms;
    if (hand) for (i = 0, key = 7; i < ev.length; i++) if (Math.abs(X(ev[i].t) - x) < key) { key = Math.abs(X(ev[i].t) - x); near = ev[i].s; }
    key = w + hand + near;
    c.setAttribute('transform', 'translate(' + x.toFixed(1) + ' 0)');
    su.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + Y(z).toFixed(1) + ')'); mo.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + Y(b.moon.alt).toFixed(1) + ')');
    su.setAttribute('opacity', seen(z)); mo.setAttribute('opacity', seen(b.moon.alt));
    if (key !== last) { // the words change once a minute, the drawing with every movement
      last = key; tip.innerHTML = near || (hand ? w : T('Now') + ' ' + w); tip.style.display = 'block'; tip.w = tip.offsetWidth; bs[0].innerHTML = w;
      sm[0].innerHTML = T(z <= -4 && z > -6 ? 'Blue hour' : { d: 'Day', g: 'Golden hour', t: 'Twilight', n: 'Night' }[kind(z)]); say1(1, b.sun); say1(2, b.moon);
    }
    tip.style.left = Math.max(0, Math.min(W - tip.w, x - tip.w / 2)).toFixed(1) + 'px';
  }
  function home() { // glides back to the present
    var from = cur, me = ++DC.run, t0 = 0, to; DC.at = 0; now = new Date().getTime(); to = Math.min(d0 + day, now);
    if (!anim || !from || Math.abs(from - to) < 3e5) { show(to, 0); return; }
    window.requestAnimationFrame(function step(t) {
      if (me !== DC.run || !document.body.contains(el)) return; t0 = t0 || t; var f = Math.min(1, (t - t0) / 350); f = 1 - Math.pow(1 - f, 3);
      show(from + (to - from) * f, f < 1 ? 1 : 0); if (f < 1) window.requestAnimationFrame(step);
    });
  }
  el.onmousemove = el.ontouchstart = el.ontouchmove = function (e) { e = e.touches ? e.touches[0] : e; DC.run++; DC.at = d0 + Math.max(0, Math.min(1, (e.clientX - el.getBoundingClientRect().left - L) / P)) * day; show(DC.at, 1); };
  el.onmouseleave = home;
  DC.tick = function () { if (!DC.at) { DC.run++; now = new Date().getTime(); if (now > d0 + day) dayChart(); else { $('.dcn', el).setAttribute('d', 'M' + X(now).toFixed(1) + ' ' + Tp + 'V' + (H - B)); show(now, 0); } } }; // with every live reading
  if (DC.at >= d0 && DC.at <= d0 + day) show(DC.at, 1); else { DC.at = 0; show(Math.min(d0 + day, now), 0); }
}

/* How long the day is on every date of this year, in the colours of the seasons.
   YC.se: when the seasons begin, YC.at: the day (from 0) someone is pointing at, or -1 */
var YC = { se: [], at: -1, y: 0, len: [] };
function yearChart() {
  var el = $('#yc'), out = $('#ycr'); if (!el || !window.Sky) return;
  var now = Core.local(new Date().getTime()), y = now.getUTCFullYear(), y0 = Date.UTC(y, 0, 1), N = Math.round((Date.UTC(y + 1, 0, 1) - y0) / 864e5), today = Math.floor((now.getTime() - y0) / 864e5),
    W = Math.max(250, el.clientWidth), H = W > 600 ? 230 : 200, L = 48, R = 8, Tp = 10, B = 26, P = W - L - R, i, s, p, stops = '', last = -1;
  function noon(i) { return Date.UTC(y, 0, 1 + i, 12) - HOME.lon * 24e4; }
  function X(i) { return L + P * (i + 0.5) / N; }
  function Y(ms) { return Tp + (h1 - ms / 36e5) * (H - Tp - B) / (h1 - h0); }
  function at(k) { return Math.floor((Core.local(YC.se[k]).getTime() - y0) / 864e5); }
  function stop(x, k) { stops += '<stop class="yc' + k + '" offset="' + Math.max(0, Math.min(1, x)).toFixed(4) + '"/>'; }
  if (YC.y !== y) { YC.y = y; YC.len = []; for (i = 0; i < N - 1; i += 4) YC.len.push([i, dayLen(noon(i))]); YC.len.push([N - 1, dayLen(noon(N - 1))]); }
  var h0 = 24, h1 = 0, flip = SOUTH ? 2 : 0, every; map(YC.len, function (q) { h0 = Math.min(h0, q[1] / 36e5); h1 = Math.max(h1, q[1] / 36e5); });
  h0 = Math.max(0, Math.floor(Math.min(h0 - 0.3, 10))); h1 = Math.min(24, Math.ceil(Math.max(h1 + 0.3, 14))); every = h1 - h0 > 15 ? 6 : h1 - h0 > 5 ? 3 : 1;
  p = map(YC.len, function (q, i) { return (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1); });
  stop(0, (3 + flip) % 4); for (i = 0; i < 4; i++) if (!isNaN(YC.se[i])) { stop(X(at(i)) / W - 0.008, (i + 3 + flip) % 4); stop(X(at(i)) / W + 0.008, (i + flip) % 4); }
  s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + T('Length of the day through the year') + '"><defs><linearGradient id="ycg" gradientUnits="userSpaceOnUse" x1="0" x2="' + W + '" y1="0" y2="0">' + stops + '</linearGradient></defs>';
  for (i = Math.ceil((h0 + 0.1) / every) * every; i < h1; i += every) s += '<path class="grid" d="M' + L + ' ' + Math.round(Y(i * 36e5)) + '.5H' + (W - R) + '"/><text x="' + (L - 7) + '" y="' + (Y(i * 36e5) + 4) + '" text-anchor="end">' + i + ' ' + T('h') + '</text>';
  s += '<path class="yca" fill="url(#ycg)" d="' + p + 'L' + X(N - 1).toFixed(1) + ' ' + (H - B) + 'L' + X(0).toFixed(1) + ' ' + (H - B) + 'Z"/><path class="base" d="M' + L + ' ' + (H - B) + '.5H' + (W - R) + '"/><path class="ycl" stroke="url(#ycg)" d="' + p + '"/>';
  s += map(t('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' '), function (m, i) { return W > 600 || i % 2 === 0 ? '<text x="' + X((Date.UTC(y, i, 15) - y0) / 864e5).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(m) + '</text>' : ''; });
  for (i = 0; i < 4; i++) if (!isNaN(YC.se[i])) s += '<circle class="ycd yc' + (i + flip) % 4 + '" cx="' + X(at(i)).toFixed(1) + '" cy="' + Y(dayLen(noon(at(i)))).toFixed(1) + '" r="5"/>';
  el.innerHTML = s + '<path class="dcn" d="M' + X(today).toFixed(1) + ' ' + Tp + 'V' + (H - B) + '"/><path class="dcc" d="M0 ' + Tp + 'V' + (H - B) + '"/><circle class="ycn" r="7"/></svg>';
  out.innerHTML = '<span class="st ycq"><b></b></span>' + map(['Day', 'Sun at midday'], function (k) { return '<span class="st"><span class="lab">' + T(k) + '</span> <b></b></span>'; });
  var c = $('.dcc', el), o = $('.ycn', el), v = $$('b', out);
  function show(i) {
    if (i === last) return; last = i;
    var q = sunDay(noon(i)), d = new Date(Date.UTC(y, 0, 1 + i)), x = X(i).toFixed(1);
    c.setAttribute('transform', 'translate(' + x + ' 0)'); o.setAttribute('cx', x); o.setAttribute('cy', Y(q.len).toFixed(1));
    v[0].innerHTML = i === today ? T('Today') : dayMonth(d.getUTCDate(), d.getUTCMonth() + 1);
    v[1].innerHTML = hoursMin(q.len); v[2].innerHTML = fx(q.top, 0) + '°';
  }
  el.onmousemove = el.ontouchstart = el.ontouchmove = function (e) { e = e.touches ? e.touches[0] : e; YC.at = Math.max(0, Math.min(N - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - L) / P * N))); show(YC.at); };
  el.onmouseleave = function () { YC.at = -1; show(today); };
  show(YC.at < 0 ? today : Math.min(N - 1, YC.at));
}

/* ---------- earthquakes (EMSC) ---------- */
var FAR = CONFIG.quakes; // km to the edge of the map; map.php draws the countries for the same distance
var REG = {
  'NEAR THE COAST OF WESTERN TURKEY': 'Off the coast of western Turkey', 'REPUBLIC OF NORTH MACEDONIA': 'North Macedonia', 'DODECANESE ISLANDS, GREECE': 'Dodecanese Islands', 'KERKIRA REGION, GREECE': 'Corfu',
  'BULGARIA-GREECE-TURKEY BORDER RG': 'Bulgaria–Greece–Turkey border', 'KOSOVO-SERBIA-N MAC. BORDER REG.': 'Kosovo–Serbia–North Macedonia border', 'UKRAINE-ROMANIA-MOLDOVA BDR REG': 'Ukraine–Romania–Moldova border'
};
function region(r) { return REG[r] || r.toLowerCase().replace(/(^|[ \-,])([a-z])(?!nd |f )/g, function (a, b, c) { return b + c.toUpperCase(); }); }
function regionHtml(r) { var e = region(r); return lang === 'en' || D[e] ? T(e) : '<span lang="en">' + esc(e) + '</span>'; }
var QK = { q: [], sel: 0, land: '', turn: 0 };
function ago(ms) {
  var m = Math.max(0, Math.round((new Date().getTime() - ms) / 6e4)), h = Math.round(m / 60), q = m < 120 ? m : h < 48 ? h : Math.round(h / 24);
  return q + (D._de && m >= 120 && q > 19 ? ' ' + D._de : '') + ' ' + t(m < 120 ? 'min ago' : h < 48 ? 'h ago' : 'days ago');
}
function eqBand(m) { return 'q' + Math.max(1, Math.min(5, Math.floor(m))); } // one colour per magnitude: below 2, 2, 3, 4, 5 and above
function eqMag(m, s) { return '<span class="mg ' + eqBand(m) + '">' + (s || fx(m, 1)) + '</span>'; }
function eqPos(e) { return { x: 180 + e.x / FAR * 160, y: 180 - e.y / FAR * 160, r: 2.2 + Math.max(0.5, e.m) * 1.7 }; } // on the 360 by 360 drawing
function polar(lat, lon) { // km east and north of the station, true in distance and direction; as map_point() in map.php
  var r = Math.PI / 180, a = lat * r, b = HOME.lat * r, d = (lon - HOME.lon) * r, c = Math.acos(Math.max(-1, Math.min(1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(d)))) * 6371, t = Math.atan2(Math.sin(d) * Math.cos(a), Math.cos(b) * Math.sin(a) - Math.sin(b) * Math.cos(a) * Math.cos(d));
  return { x: c * Math.sin(t), y: c * Math.cos(t), d: c };
}
function quakes(min) {
  var mine = view, turn = ++QK.turn; min = min || '';
  // The latest 100; the page says which days they cover
  get('https://www.seismicportal.eu/fdsnws/event/1/query?format=json&limit=130&lat=' + HOME.lat + '&lon=' + HOME.lon + '&maxradius=' + (FAR / 111).toFixed(2) + '&orderby=time' + (min ? '&minmag=' + min : ''), function (s) {
    if (mine !== view || turn !== QK.turn) return; // the page or the filter has changed since
    var d = null, back = document.activeElement && document.activeElement.getAttribute('data-do') === 'mag'; try { d = s === '' ? [] : JSON.parse(s).features; } catch (e) {}
    var more = '<p><a class="more" href="https://earthquakes.volcanodiscovery.com/?lat=' + Math.round(HOME.lat) + '&amp;lon=' + Math.round(HOME.lon) + '&amp;zoom=5">' + T('Open the interactive earthquake map') + '</a> (VolcanoDiscovery)</p>';
    if (!d) { put('qk', fail() + more); return; }
    var q = [], i, p, now = new Date().getTime(), order = [];
    for (i = 0; i < d.length; i++) {
      p = d[i].properties;
      var o = polar(p.lat, p.lon);
      p = { t: utcIso(p.time), m: p.mag, z: p.depth, r: p.flynn_region, x: o.x, y: o.y, d: o.d, lat: p.lat, lon: p.lon, id: p.unid };
      if (p.d <= FAR && q.length < 100) { order.push(q.length); q.push(p); }
    }
    order.sort(function (a, b) { return q[b].m - q[a].m; }); // the small ones are drawn last, on top
    QK.q = q; QK.sel = 0;
    function lbl(x, y, s, cls) { return '<text x="' + x + '" y="' + y + '" text-anchor="middle" class="' + (cls || 'lbl') + '">' + s + '</text>'; }
    var far = Core.value('distance', FAR), gap = Core.step(far), rings = [], k; for (k = gap; k <= far * 1.001; k += gap) rings.push(k); // round numbers in the visitor's unit
    var g = '<svg viewBox="0 0 360 360" role="img" aria-label="' + T('Earthquakes around the station by distance and direction') + '"><defs><clipPath id="eqin"><circle cx="180" cy="180" r="160"/></clipPath></defs><circle class="sea" cx="180" cy="180" r="160"/><g id="eqland">' + QK.land + '</g><circle cx="180" cy="180" r="160" class="ring0"/>' +
      map(rings, function (k) { var r = k / far * 160, w = k + ' ' + Core.label('distance'); return '<circle cx="180" cy="180" r="' + r.toFixed(1) + '" class="ring0"/>' + lbl(180, (183 + r).toFixed(1), w, 'km kmh') + lbl(180, (183 + r).toFixed(1), w, 'lbl km'); }) +
      lbl(180, 14, T('N')) + lbl(351, 184, T('E')) + lbl(180, 355, T('S')) + lbl(9, 184, T('W')) + '<path id="eqline" d=""/>' +
      map(order, function (k) { var e = q[k], o = eqPos(e); return '<circle class="eq ' + eqBand(e.m) + (now - e.t > 864e5 ? ' old' : '') + '" id="eq' + k + '" cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="' + o.r.toFixed(1) + '"/>'; }) +
      '<path class="eqhome" d="M180 173v14M173 180h14"/><circle id="eqs" r="0"/></svg><div class="tip"></div>';
    var full = q.length <= 25, from = q.length && dmy(Core.local(q[q.length - 1].t)), to = q.length && dmy(Core.local(q[0].t));
    var span = '<strong>' + (from === to ? to : from + ' – ' + to) + '</strong>', de = D._de && q.length > 19 ? ' ' + D._de : '';
    var range = T('Last %s earthquakes: %d').replace('%s', q.length + de).replace('%d', span);
    put('qk', panel('<h2 class="ic">' + chip('quake') + T('Around the station') + '</h2><div class="tabs mag">' + map([['', 'All'], ['3', 'Magnitude 3 and above']], function (b) { return '<button type="button" data-do="mag" data-m="' + b[0] + '" aria-pressed="' + (b[0] === min) + '"' + (b[0] === min ? ' class="on"' : '') + '>' + T(b[1]) + '</button>'; }) + '</div>' +
      (q.length ? '<p class="muted">' + range + '. ' + T('Point at or tap an earthquake to see its details.') + '</p><div class="row eqw"><div class="eqm" id="eqm">' + g + '</div><div class="eqi"><div id="eqi" aria-live="polite"></div>' +
        '<p class="keys"><span class="lab">' + L('Magnitude') + '</span> ' + map([[1, '&lt; 2'], [2, '2–2.9'], [3, '3–3.9'], [4, '4–4.9'], [5, '5+']], function (b) { return eqMag(b[0], b[1]); }) + '</p><p class="keys"><svg width="16" height="16" aria-hidden="true"><circle class="eq" cx="8" cy="8" r="6"/></svg>' + T('Last 24 Hours') + '<svg width="16" height="16" aria-hidden="true"><circle class="eq old" cx="8" cy="8" r="6"/></svg>' + T('Earlier') + '</p><p class="muted">' + T('The station is at the centre. Bigger circles are stronger earthquakes.') + '</p>' + more + '</div></div>'
        : '<p>' + T('No earthquakes found.') + '</p>' + more), 'quake') +
      (q.length ? panel('<h2>' + T('Latest earthquakes') + '</h2><p class="muted">' + range + '</p><div class="scroll"><table class="num fit" id="eqt"><thead><tr><th>' + T('Time') + '</th><th class="tx">' + T('Region') + '</th>' + map([['Magnitude'], ['Depth', Core.label('distance')], ['Distance', Core.label('distance')]], th) + '</tr></thead><tbody>' +
      map(q, function (e, k) { return '<tr data-do="eq" data-i="' + k + '"' + (k > 24 && !full ? ' style="display:none"' : '') + '><td class="tm">' + dt(e.t) + '</td><td class="tx">' + regionHtml(e.r) + '</td><td>' + eqMag(e.m) + '</td><td>' + bare('distance', e.z) + '</td><td>' + bare('distance', e.d) + '</td></tr>'; }) + '</tbody></table></div>' + (full ? '' : '<p><button type="button" class="btn" data-do="eqall">' + T('Show all') + ' (' + q.length + ')</button></p>') + '<p class="muted">' + T('Source') + ': <a href="https://www.emsc-csem.org/">EMSC</a></p>') : ''));
    if (back) $('[data-m="' + min + '"]').focus();
    if (!q.length) return;
    eqPick(0);
    if (!QK.land) get(CONFIG.api + '?q=map', function (m) { // countries and cities: Natural Earth, public domain
      var e = $('#eqland'), d; try { d = JSON.parse(m); } catch (x) {} if (!d || !d.land) return;
      QK.land = '<path class="land" clip-path="url(#eqin)" d="' + esc(d.land) + '"/>' + map(d.countries, function (c) { return '<text x="' + +c[1] + '" y="' + +c[2] + '" text-anchor="middle" class="cc">' + esc(c[0]) + '</text>'; }) +
        map(d.cities, function (c) { var left = c[1] > 180; return '<circle class="cty" cx="' + +c[1] + '" cy="' + +c[2] + '" r="1.6"/><text class="ctn" x="' + (+c[1] + (left ? -4 : 4)) + '" y="' + (+c[2] + 3) + '"' + (left ? ' text-anchor="end"' : '') + '>' + T(c[0]) + '</text>'; });
      if (e) e.innerHTML = QK.land; if (e && !e.firstChild) quakes(min); // IE cannot fill a part of a drawing: draw it all again
    });
    var box = $('#eqm'), tip = $('.tip', box);
    // The nearest earthquake within reach counts, so small and crowded points are easy to hit.
    box.onmousemove = box.onclick = function (ev) {
      var b = $('svg', box).getBoundingClientRect(), k = 360 / b.width, x = (ev.clientX - b.left) * k, y = (ev.clientY - b.top) * k, best = -1, near = 24 * k, i, o, c;
      for (i = 0; i < q.length; i++) { o = eqPos(q[i]); c = Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y)); if (c < near) { near = c; best = i; } }
      box.className = best < 0 ? 'eqm' : 'eqm on';
      tip.style.display = best < 0 ? 'none' : 'block'; if (best < 0) return;
      if (best !== QK.sel) eqPick(best);
      o = eqPos(q[best]); tip.innerHTML = eqMag(q[best].m) + ' &nbsp;' + regionHtml(q[best].r);
      x = o.x / k - tip.offsetWidth / 2; y = (o.y - o.r) / k - tip.offsetHeight - 10;
      tip.style.left = Math.max(0, Math.min(b.width - tip.offsetWidth, x)) + 'px'; tip.style.top = (y < 0 ? (o.y + o.r) / k + 10 : y) + 'px';
    };
    box.onmouseleave = function () { tip.style.display = 'none'; box.className = 'eqm'; };
    $('#eqt').onmouseover = function (ev) { var r = up(ev.target || ev.srcElement); if (r && r.getAttribute('data-do') === 'eq' && +r.getAttribute('data-i') !== QK.sel) eqPick(+r.getAttribute('data-i')); };
  });
}
// Marks one earthquake on the map and in the table, and writes its details
function eqPick(k) {
  var e = QK.q[k], o = eqPos(e), old = $('#eq' + QK.sel), c = $('#eq' + k), rows = $('#eqt').getElementsByTagName('tbody')[0].rows, len = Math.max(1, Math.sqrt((o.x - 180) * (o.x - 180) + (o.y - 180) * (o.y - 180))), cut = Math.max(0, 1 - (o.r + 4) / len);
  function cls(el, on) { el.setAttribute('class', el.getAttribute('class').replace(' sel', '') + (on ? ' sel' : '')); }
  cls(old, 0); cls(c, 1); rows[QK.sel].className = ''; rows[k].className = 'eqr'; QK.sel = k;
  $('#eqs').setAttribute('cx', o.x); $('#eqs').setAttribute('cy', o.y); $('#eqs').setAttribute('r', o.r + 4);
  $('#eqline').setAttribute('d', 'M180 180L' + (180 + (o.x - 180) * cut).toFixed(1) + ' ' + (180 + (o.y - 180) * cut).toFixed(1));
  function nav(i, name) { return '<button type="button" data-do="eqgo" data-i="' + i + '"' + (i < 0 || i >= QK.q.length ? ' disabled' : '') + '>' + T(name) + '</button>'; }
  var f = document.activeElement, side = f && f.getAttribute('data-do') === 'eqgo' ? (f === f.parentNode.firstChild ? 0 : 1) : -1;
  put('eqi', '<div class="eqh">' + eqMag(e.m) + '<div><h3>' + regionHtml(e.r) + '</h3>' + T(e.m < 3 ? 'Usually not felt' : e.m < 4 ? 'Felt slightly near the epicentre' : e.m < 5 ? 'Felt clearly, damage is rare' : 'Can cause damage near the epicentre') + '</div></div>' +
    kv([['Time', dt(e.t) + '<br><small>' + esc(ago(e.t)) + '</small>'], ['From the station', q('distance', e.d) + ' ' + T(dir((Math.atan2(e.x, e.y) * 180 / Math.PI + 360) % 360))], ['Depth', q('distance', e.z)], ['Epicentre', Math.abs(e.lat).toFixed(2) + '° ' + T(e.lat < 0 ? 'S' : 'N') + ', ' + Math.abs(e.lon).toFixed(2) + '° ' + T(e.lon < 0 ? 'W' : 'E')]]) +
    '<p class="eqn">' + nav(k - 1, 'Newer') + '<span>' + (k + 1) + ' / ' + QK.q.length + '</span>' + nav(k + 1, 'Older') + '</p><p><a class="more" href="https://www.seismicportal.eu/eventdetails.html?unid=' + encodeURIComponent(e.id) + '">' + T('Details at EMSC') + '</a></p>');
  if (side >= 0) { f = $('#eqi').getElementsByTagName('button'); (f[side].disabled ? f[1 - side] : f[side]).focus(); }
}
function utcIso(s) { var m = /(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(s); return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); }

/* ---------- status ---------- */
function started(s) { // Weather-Display writes this one date month first: 10:50:43 11/7/2026
  var m = /(\d+):(\d+):\d+\s+(\d+)\/(\d+)\/(\d+)/.exec(s); if (!m) return esc(s);
  var us = +m[3] <= 12; return dayMonth(m[us ? 4 : 3], m[us ? 3 : 4], m[5]) + ' ' + Core.time(+m[1], +m[2]);
}
function status() {
  var now = station.now, w = /^(\d+)-(\d+)-(\d+)$/.exec(tg('date')), h = Core.minutes(tg('time')), f = station.files;
  // name, when it was last written, after how many seconds it is late; stations send their files at very different intervals
  var rows = [['Live readings', f.realtime, 900], HAS.extra && ['Hourly values', f.extra, 7200], tags && ['File transfer', f.ftp, 7200], w && !isNaN(h) && ['Weather data', Core.utc(+w[1], +w[2], +w[3], Math.floor(h / 60), h % 60) / 1000, 7200], HAS.reports && ['Monthly report', f.month, 9e4]];
  function age(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 3600) + ':' + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60); }
  return (!tags ? '' : panel(kv([tg('windowsuptime') && ['Station computer running for', esc(tg('windowsuptime').replace(/ \d+ Seconds?$/, '').replace(/[A-Za-z]+/g, function (a) { return t(a).toLowerCase(); }))], tg('freememory') && ['Free memory', esc(tg('freememory').replace(/(\d)([A-Z])/, '$1 $2'))], ['Weather software', '<a href="https://www.weather-display.com/">Weather-Display</a> ' + esc(tg('wdversiononly'))], tg('Startimedate') && ['Last started', started(tg('Startimedate'))]]))) +
    '<h2>' + T('Is the data up to date?') + '</h2><div class="card box"><div class="scroll"><table class="num fit"><thead><tr>' + map([['Component'], ['Status'], ['Age', 'h:m:s'], ['Last update']], th) + '</tr></thead><tbody>' + map(rows, function (r) {
      if (!r) return '';
      if (!r[1]) return '<tr><td>' + T(r[0]) + '</td><td class="bad">' + T('Missing') + '</td><td>–</td><td>–</td></tr>';
      var ok = now - r[1] <= r[2];
      return '<tr><td>' + T(r[0]) + '</td><td class="' + (ok ? 'ok">' + T('Up to date') : 'bad">' + T('Late')) + '</td><td>' + age(now - r[1]) + '</td><td>' + dt(r[1] * 1000) + '</td></tr>';
    }) + '</tbody></table></div></div>';
}

/* ---------- frame ---------- */
function footer() {
  function own(k, p) { return SHOWN[p] ? '<li><a href="' + url(p) + '">' + T(k) + '</a></li>' : ''; }
  function pick(id, name, list, now) { return '<p class="fh"><label for="' + id + '">' + T(name) + '</label></p><select id="' + id + '" data-do="' + id + '">' + map(list, function (x) { return '<option value="' + x[0] + '"' + (x[0] === now ? ' selected' : '') + '>' + T(x[1]) + '</option>'; }) + '</select>'; }
  var site = CONFIG.stationLinks, c = CONFIG.contact, choose = (THEMES.length > 1 ? pick('theme', 'Style', map0(THEMES, function (x) { return [x[0], x[0]]; }), theme) : '') + (CONFIG.unitSwitch ? pick('units', 'Units', [['own', 'Of the station'], ['metric', 'Metric'], ['uk', 'British'], ['us', 'American']], unitSet) : '');
  return '<footer class="foot"><div class="wrap"><div class="ftc"><div class="fa"><p class="fh">' + esc(siteName()) + '</p><p>' + T('Never base important decisions on this or any weather information obtained from the Internet') + '.</p></div>' +
    (site.length ? '<div class="fs"><p class="fh">' + T('The station on other sites') + '</p><ul>' + map(site, function (x) { return '<li><a href="' + esc(x[1]) + '">' + (x[2] ? '<img class="tile" src="' + esc(x[2]) + '" width="32" height="32" alt="">' : '<span class="tile let" aria-hidden="true">' + esc(String(mine(x[0])).charAt(0)) + '</span>') + esc(mine(x[0])) + '</a></li>'; }) + '</ul></div>' : '') +
    '<div><p class="fh">' + T('Information') + '</p><ul>' + own('About', 'about') + own('Status', 'status') + own('Glossary', 'glossary') + own('Website Map', 'sitemap') + (c ? '<li><a href="' + esc(c.indexOf('@') > 0 && !/^\w+:/.test(c) ? 'mailto:' + c : c) + '">' + T('Contact Us') + '</a></li>' : '') + '</ul></div>' +
    (choose ? '<div>' + choose + '</div>' : '') + '</div>' +
    '<div class="fb"><span>© ' + new Date().getFullYear() + ' ' + esc(mine(CONFIG.owner) || siteName()) + '</span><span>' + T('Weather software') + ': <a href="https://www.weather-display.com/">Weather-Display</a></span><span>' + T('Website') + ': <a href="https://github.com/ddelsizov/weatherclerk">Weatherclerk</a></span><a class="totop" href="#" data-do="top">' + T('Top') + '</a></div></div></footer>';
}
function siteName() { return mine(CONFIG.title) || t('Weather in {place}'); }
function placeName() { var r = mine(CONFIG.area); return mine(CONFIG.place) + (r ? ', ' + r : ''); }
function hl() {
  return '<table class="hl" style="width:auto"><thead><tr><th></th><th>' + T('Today') + '</th>' + (HAS.extra ? '<th>' + T('Yesterday') + '</th>' : '') + '</tr></thead><tbody>' + map([['Highest', 'hi'], ['Lowest', 'lo']], function (r) { return '<tr><th>' + T(r[0]) + '</th><td><b>' + v(r[1]) + '</b>' + v(r[1] + 'T') + '</td>' + (HAS.extra ? '<td><b>' + v(r[1] + 'Y') + '</b>' + v(r[1] + 'YT') + '</td>' : '') + '</tr>'; }) + '</tbody></table>';
}
function render() {
  closeTip(); view++; document.documentElement.className = ''; // a new page starts with the menu closed
  var P = PAGES[page], home = page === 'home', title = home ? placeName() : t(mine(P.title));
  document.documentElement.lang = lang;
  document.title = (home ? '' : title + ' - ') + siteName();
  compute(); seo();
  function link(m) { return '<a href="' + url(m[1]) + '"' + (m[1] === page ? ' aria-current="page"' : '') + '>' + T(mine(m[0])) + '</a>'; }
  var s = '<a class="skip" href="#main" data-do="skip">' + T('Skip to content') + '</a><header class="bar"><div class="wrap row"><a class="brand" href="' + url('home') + '"' + (home ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M3 11.5L12 4l9 7.5M5.5 9.8V20h13V9.8M10 20v-5.5h4V20"/></svg>' + esc(siteName()) + '</a><button type="button" class="menu" data-do="menu" aria-expanded="false">' + T('Menu') + '</button><div class="shade" data-do="menu"></div><nav class="nav"><div class="nt"><strong>' + T('Menu') + '</strong><button type="button" class="nx" data-do="menu" aria-label="' + T('Close the menu') + '"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div><ul>' + map(MENU, function (m) {
    if (m[1] === 'home' || m[1] === 'glossary' || m[1] === 'sitemap') return ''; // the site's name is the link home; the others are linked at the bottom of the page
    if (!m[2]) return '<li' + (m[1] === page ? ' class="on"' : '') + '>' + link(m) + '</li>';
    var on = false; map(m[2], function (x) { if (x[1] === page) on = true; return ''; });
    return '<li class="' + (on ? 'on' : '') + '"><button type="button" data-do="sub" aria-expanded="false">' + T(m[0]) + '</button><ul>' + map(m[2], function (x) { return '<li' + (x[1] === page ? ' class="on"' : '') + '>' + link(x) + '</li>'; }) + '</ul></li>';
  }) + map(CONFIG.menuLinks, function (x) { return '<li><a href="' + esc(x[1]) + '">' + esc(mine(x[0])) + '</a></li>'; }) + '</ul></nav><div class="langs">' + map(MANY ? LANGS : [], function (l) { return '<a href="' + url(page, arg, l[0]) + '" lang="' + l[0] + '" hreflang="' + l[0] + '" title="' + l[2] + '" data-do="lang" data-l="' + l[0] + '"' + (l[0] === lang ? ' class="on" aria-current="true"' : '') + ' aria-label="' + l[1] + ' ' + l[2] + '"><svg viewBox="0 0 30 20" preserveAspectRatio="none" width="22" height="15" aria-hidden="true" focusable="false">' + l[3] + '</svg><span>' + l[1] + '</span></a>'; }) + '</div></div></header>';
  s += '<div class="sky' + (home ? '' : ' page') + '"><div class="wrap">' + (home ? '<h1 class="vh" tabindex="-1">' + esc(title) + '</h1>' : '<div class="head"><h1 tabindex="-1">' + esc(title) + '</h1>' + liveHtml() + '</div>'); // home: the name is in the bar already, so the title is only for screen readers and search engines
  if (home) s += '<div class="row now"><div class="tnow"><div><span class="big">' + v('temp') + '</span>' + v('tempA') + '</div><div class="cond"><span class="ico">' + v('icon') + '</span>' + v('cond') + '</div><div class="cond">' + L('Feels like') + ' ' + v('feels') + v('word') + '</div>' + liveHtml() + '</div><div class="orb" aria-hidden="true"></div><div class="hl"><div class="th">' + v('thermo') + '</div><div class="ex">' + hl() + '<div style="padding-top:8px">' + (HAS.tags ? T('24-hr difference') + ': ' + v('diff24') : '') + '</div></div></div></div>';
  s += '</div><div class="town"></div></div><main id="main" class="p-' + page + '" tabindex="-1">' + P.html() + '</main>' + footer();
  app.innerHTML = s;
  fitBar(); if (window.Sky) { Sky.attach($('.sky')); scene(); }
  if (P.ready) P.ready();
  if (P.data) P.data('draw');
}

function fitBar() { // a long name or a full menu: first less space, then smaller letters, at last a shortened name
  var b = $('.bar'), r = b && $('.bar .wrap'), i, l; if (!b || !('scrollWidth' in b)) return;
  function over() { var n = $('.nav ul'), g = $('.langs'), e = 0, li = n.children; if (!li.length || $('.menu').offsetWidth) return false; e = li[li.length - 1].getBoundingClientRect().right; return e > g.getBoundingClientRect().left + (g.children.length ? 0 : 1) || g.getBoundingClientRect().right > r.getBoundingClientRect().right - 19; }
  b.className = 'bar'; for (i = 1; i < 4 && over(); i++) b.className = 'bar t' + i;
}

/* ---------- addresses: ?lang=bg&p=history&m=202612 ---------- */
function param(k) { var m = new RegExp('[?&]' + k + '=([\\w-]+)').exec(location.search); return m ? m[1] : ''; }
function go(url) { if (window.history.pushState) { window.history.pushState(null, '', url); route(); } else location.href = url; }
function seo() { // tells search engines about the language versions of this page
  var old = $$('link[data-seo]'), hd = document.getElementsByTagName('head')[0], i, m = page === 'history' ? arg : '', base = location.protocol + '//' + location.host + location.pathname.replace(/index\.php$/, '');
  function add(rel, l, url) { var e = document.createElement('link'); e.rel = rel; if (l) e.setAttribute('hreflang', l); e.href = base + url.replace(/&amp;/g, '&'); e.setAttribute('data-seo', ''); hd.appendChild(e); }
  for (i = 0; i < old.length; i++) hd.removeChild(old[i]);
  add('canonical', '', page === 'home' && (!MANY || !known(param('lang'))) ? '' : url(page, m)); // the same as in index.php
  $('meta[name=description]').content = PAGES[page].own ? mine(PAGES[page].title) + ' - ' + siteName() : t('d_' + page);
  if (!MANY) return;
  for (i = 0; i < LANGS.length; i++) add('alternate', LANGS[i][0], url(page, m, LANGS[i][0]));
  add('alternate', 'x-default', page === 'home' ? '' : url(page, m, CONFIG.lang0));
}

/* ---------- events ---------- */
function up(el) { while (el && el !== document) { if (el.getAttribute && el.getAttribute('data-do')) return el; el = el.parentNode; } return null; }
function has(el, c) { return (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; }
function closeMenus(keep) { var o = $$('.nav li.open'); for (var i = 0; i < o.length; i++) if (o[i] !== keep) { o[i].className = o[i].className.replace(/ ?open/, ''); $('button', o[i]).setAttribute('aria-expanded', 'false'); } }
function menuOpen() { return has($('.bar'), 'open'); }
function menu(on, back) { // phones and tablets: the menu slides in over the page, with the group of this page already open
  var m = $('.menu'), li;
  closeMenus();
  $('.bar').className = on ? 'bar open' : 'bar'; document.documentElement.className = on ? 'still' : '';
  m.setAttribute('aria-expanded', String(on));
  if (on) { li = $('.nav>ul>.on'); if (li && $('button', li)) { li.className += ' open'; $('button', li).setAttribute('aria-expanded', 'true'); } $('.nx').focus({ preventScroll: true }); }
  else if (back) m.focus();
}
document.addEventListener('click', function (ev) {
  var el = up(ev.target), a = el && el.getAttribute('data-do'), li, i, b, ln = ev.target;
  while (ln && ln !== document && ln.nodeName !== 'A') ln = ln.parentNode;
  ln = ln && ln !== document ? ln.getAttribute('href') || '' : '';
  if (ln.charAt(0) === '?') { // our own page: open it without reloading, unless a new tab was asked for
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault(); go(ln);
    if (a === 'lang') $('[data-l=' + lang + ']').focus();
    return;
  }
  if (a !== 'sub' && !menuOpen()) closeMenus();
  if (a === 'gl') { if (tip.b === el && tip.stay) closeTip(); else openTip(el, true); return; }
  if (!tip.el.contains(ev.target)) closeTip();
  if (!a) return;
  if (a === 'sub') { li = el.parentNode; closeMenus(li); i = has(li, 'open'); li.className = i ? li.className.replace(/ ?open/, '') : li.className + ' open'; el.setAttribute('aria-expanded', String(!i)); }
  if (a === 'menu') menu(!menuOpen(), true);
  if (a === 'skip') { ev.preventDefault(); $('#main').focus(); }
  if (a === 'mag') quakes(el.getAttribute('data-m'));
  if (a === 'eqgo') eqPick(+el.getAttribute('data-i'));
  if (a === 'eq') { eqPick(+el.getAttribute('data-i')); i = $('#eqm').getBoundingClientRect(); if (i.top < 0) window.scrollBy(0, i.top - 20); } // a row: show it on the map
  if (a === 'eqall') { b = $('#eqt').getElementsByTagName('tbody')[0].rows; for (i = 0; i < b.length; i++) b[i].style.display = ''; el.parentNode.style.display = 'none'; }
  if (a === 'top') { ev.preventDefault(); window.scrollTo(0, 0); $('h1').focus(); }
  if (a === 'live') { paused = !paused && !(bad > (raw ? 2 : 1)); updates = 0; loadLive(); loadSlow(); alertHome(); liveBox(); if (window.Sky) scene(); }
  if (a === 'tab') { b = $$('.tabs button'); for (i = 0; i < b.length; i++) { b[i].className = b[i].className.replace(/ ?\bon\b/, '') + (b[i] === el ? ' on' : ''); b[i].setAttribute('aria-pressed', String(b[i] === el)); } arg = el.getAttribute('data-i'); PAGES.home.data('draw'); }
  if (a === 'table') { b = document.getElementById('tb'); b.innerHTML = b.innerHTML || !extra ? '' : '<div class="card box">' + hourTable() + '</div>'; i = !!b.innerHTML; el.className = i ? 'on' : ''; el.setAttribute('aria-expanded', i); }
  if (a === 'day') toggleDay(el);
});
document.addEventListener('change', function (ev) {
  var el = ev.target, a = el.getAttribute && el.getAttribute('data-do'), i;
  if (a === 'theme') { theme = el.value; store('style', theme); applyTheme(); if (page === 'meteoblue' || page === 'lightning') PAGES[page].data('draw'); }
  if (a === 'units') { unitSet = el.value; store('units', unitSet); useUnits(); i = window.pageYOffset; render(); window.scrollTo(0, i); $('#units').focus({ preventScroll: true }); }
  if (a === 'month') go(url('history', el.value).replace(/&amp;/g, '&'));
});
document.addEventListener('keydown', function (ev) { 
  var li = $('.nav li.open'), f = document.activeElement, e, i, first, last;
  if (ev.keyCode === 9 && menuOpen()) { // Tab stays inside the open menu
    e = $$('.nav a,.nav button');
    for (i = 0; i < e.length; i++) if (e[i].offsetWidth) { first = first || e[i]; last = e[i]; }
    if (!$('.nav').contains(f) || f === (ev.shiftKey ? first : last)) { ev.preventDefault(); (ev.shiftKey ? last : first).focus(); }
  }
  if (ev.keyCode === 9 && tip.b) { // Tab goes from the term to the link in its explanation, and from there on to what follows the term
    if (f === tip.b && !ev.shiftKey) { ev.preventDefault(); $('a', tip.el).focus({ preventScroll: true }); return; }
    if (tip.el.contains(f)) { tip.b.focus({ preventScroll: true }); if (ev.shiftKey) { ev.preventDefault(); return; } }
    closeTip();
  }
  if (ev.keyCode !== 27) return;
  if (tip.b) { if (tip.el.contains(f)) tip.b.focus({ preventScroll: true }); closeTip(); return; }
  if (menuOpen()) menu(false, true);
  else if (li) { closeMenus(); if (li.contains(f)) $('button', li).focus(); }
});
window.addEventListener('load', fitBar); // the letters have their real width now
var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (menuOpen() && !$('.menu').offsetWidth) menu(false); fitBar(); if (PAGES[page].data) PAGES[page].data('draw'); if (window.Sky) Sky.resize(); }, 200); });
function known(l) { for (var i = 0; i < LANGS.length; i++) if (LANGS[i][0] === l) return true; return false; } // only the ones offered, whatever the address or the browser's memory says
function setLang(l) { lang = l; D = (window.LANG && LANG[l]) || {}; if (MANY) store('lang', l); }
function withLang(l, then) { // each language is a file of its own, fetched when it is first wanted
  if (window.LANG && LANG[l]) { then(); return; }
  var e = document.createElement('script'); e.src = 'lang/' + l + '.js?v=' + CONFIG.version;
  e.onload = e.onerror = function () { e.onload = e.onerror = null; then(); }; document.getElementsByTagName('head')[0].appendChild(e);
}
var unitSet = CONFIG.unitSwitch && Core.SETS[store('units')] ? store('units') : 'own';
function useUnits() { Core.setup({ units: Core.SETS[unitSet] || CONFIG.units }); seen = {}; }
function route(first) {
  var was = page, p = param('p'), l = param('lang');
  if (first !== true && l !== lang && known(l)) { if (!LANG[l]) { withLang(l, function () { LANG[l] = LANG[l] || {}; route(); }); return; } setLang(l); }
  page = PAGES.hasOwnProperty(p) ? p : 'home'; arg = param('m');
  render();
  if (page === 'glossary' && arg && (p = document.getElementById('g-' + arg))) { p.focus(); p.scrollIntoView(); return; } // straight to one term
  if (first === true) return;
  if (was === page && page === 'history' && $('#mon')) { $('#mon').focus(); return; } // another month: stay on the list
  $('h1').focus(); window.scrollTo(0, 0); // keyboard and screen-reader users start at the new page
}
window.addEventListener('popstate', route);

/* ---------- start ---------- */
function browserLang() { // first visit: the first language the browser asks for that we have
  var a = navigator.languages || [navigator.language || navigator.userLanguage || ''], i, l;
  for (i = 0; i < a.length; i++) { l = String(a[i]).slice(0, 2).toLowerCase(); if (known(l)) return l; }
  return CONFIG.lang0;
}
(function (l) { withLang(l, function () { setLang(l); start(); }); })(!MANY ? CONFIG.lang : known(param('lang')) ? param('lang') : known(store('lang')) ? store('lang') : browserLang());
function start() {
theme = CONFIG.theme; (function (x) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i][0] === x) theme = x; })(store('style')); // the visitor's choice, otherwise the owner's
Core.setup({ zone: CONFIG.zone, clock: CONFIG.clock }); useUnits(); if (window.Sky) Sky.setup({ photo: CONFIG.photo, lights: CONFIG.lights, south: SOUTH });
(function (s) { // what the server already sent along, so that nothing starts empty
  var a = split(s && s.raw), b = split(s && s.extra);
  if (a && a.length > 170) raw = a;
  if (b && b.length > 800) extra = b;
  if (s && s.forecast) ask[s.asked] = { t: new Date().getTime(), d: s.forecast };
})(CONFIG.start);
applyTheme(); route(true); loadLive(); loadSlow();
}
})();
