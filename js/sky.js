/* Weatherclerk, https://weatherclerk.org, MIT License */
/* The live sky behind the page header. Plain ES5 and one <canvas>, no libraries; needs astro.js.
   Colours follow the real height of the sun over the station, the sun and moon stand where they are,
   and clouds, rain, sleet, snow, fog and thunder follow the station's own conditions.
   Without canvas support the plain colour in style.css stays. */
var Sky = (function () {
'use strict';
var RAD = Math.PI / 180, box = null, cv = null, cx = null, st = null, geo = null, layers = {}, raf = 0, last = 0, t0 = 0, slow = 0, off = false;
var photo = null, lamps = [], south = false, PW = 0, PH = 91; // the photo is drawn 91 pixels high, whatever its own size
var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
var next = window.requestAnimationFrame;

/* ---------- colours ---------- */
/* Sun height, then colours for the top, for just below the text, and for the horizon in the evening and in the morning.
   The first two stay dark enough for white text (4.5:1), so the bright colours keep to the horizon. */
var AIR = [
  [-18, '060b16', '0f1a2e', '1a2a44', '1a2a44'], [-12, '0a1326', '18284a', '2c3c63', '303a66'], [-7, '101d3c', '2e3763', '7d5672', '7a5a85'],
  [-3, '172b55', '4a4473', 'cf6a55', 'd4758a'], [0, '1d3b6b', '5c5078', 'ee8f4e', 'f2a07a'], [4, '1f4d80', '56678a', 'f3bd78', 'f6cf9a'],
  [10, '1b5690', '396c98', 'a9cbe0', 'b5d0e2'], [30, '17599a', '316da2', 'b4d8ec', 'b4d8ec'], [70, '155a9e', '2f6ea6', 'bfe0f2', 'bfe0f2']];
var GREY = [[-12, '0b1018', '151d28', '222c38'], [-3, '1a2434', '333c4d', '5a5a68'], [6, '2f3f4f', '435463', '84919c'], [25, '334557', '465866', '93a1ab']];
function hex(h) { return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]; }
function mix(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
function css(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? 1 : Math.max(0, a).toFixed(3)) + ')'; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function ramp(x, a, b) { return clamp((x - a) / (b - a), 0, 1); }
function pickRow(tab, alt, col) {
  var i = 1; while (i < tab.length - 1 && alt > tab[i][0]) i++;
  return mix(hex(tab[i - 1][col]), hex(tab[i][col]), ramp(alt, tab[i - 1][0], tab[i][0]));
}
function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

/* What to draw, worked out from the state given to set() */
function plan(s) {
  var c = s.code || '', b = Astro.bodies(s.time, s.at), a = b.sun.alt, p = { sun: b.sun, moon: b.moon, am: b.sun.az < 180 };
  p.orb = !/^[Kfw]/.test(c);                                     // sun, moon or stars can be seen
  p.rain = /R/.test(c) ? 1 : /[rx]/.test(c) ? 0.5 : 0; if (s.rate > 0) p.rain = Math.max(p.rain, clamp(s.rate / 8, 0.3, 1));
  p.snow = /[sx]/.test(c) ? 0.7 : 0; if (/s/.test(c)) p.rain = 0;
  p.fog = /f/.test(c); p.bolt = /t/.test(c);
  p.deck = /K/.test(c);                                          // overcast: clouds from edge to edge, no sun or moon
  p.gaps = p.deck && p.orb;                                      // the same clouds with gaps, and the sun shines through
  p.cover = p.gaps ? 0.6 : p.deck ? 1 : p.fog ? 0.7 : p.rain || p.snow ? 0.8 : /C/.test(c) ? 0.45 : 0;
  p.night = 1 - ramp(a, -9, 1); p.dark = 1 - ramp(a, -15, -6);
  p.warm = ramp(a, -8, -1) * (1 - ramp(a, 3, 11)) * (1 - 0.8 * ramp(p.cover, 0.5, 1));
  var g = p.cover >= 0.7 ? 0.9 : p.gaps ? 0.3 : p.cover * 0.35, wet = p.rain || p.bolt ? 0.14 : 0, black = [0, 0, 0];
  p.top = mix(mix(pickRow(AIR, a, 1), pickRow(GREY, a, 1), g), black, wet);
  p.mid = mix(mix(pickRow(AIR, a, 2), pickRow(GREY, a, 2), g), black, wet);
  p.low = mix(mix(pickRow(AIR, a, p.am ? 4 : 3), pickRow(GREY, a, 3), g), black, wet);
  p.pale = !!s.winter && p.deck && !p.gaps && !p.rain && !p.snow && !p.fog && !p.bolt && a > 5; // dry overcast on a winter day: bright, and dark text on it
  if (p.pale) { p.top = [196, 207, 218]; p.mid = [217, 225, 232]; p.low = [240, 243, 245]; }
  p.wind = clamp(s.wind || 0, 0, 25); p.way = (s.from > 180) === south ? 1 : -1; // we look towards the midday sun: a west wind comes from the right, south of the equator from the left
  p.wet = p.rain > 0 && p.snow > 0; p.white = s.white || (p.snow > 0 && !p.wet); // sleet: big wet flakes between the drops, which melt on the ground
  return p;
}

/* ---------- measuring the header ---------- */
function rectOf(el) { var r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; }
function measure() {
  var W = box.clientWidth, H = box.clientHeight, town = box.querySelector('.town').offsetHeight, wrap = rectOf(box.querySelector('.wrap')), win = box.querySelector('.orb'), i, r, els = box.querySelectorAll('h1,.live,.big,.cond,.now>.hl'), g = { W: W, H: H, town: town, hor: H - town, text: [], below: 0 }, head = (parseFloat(getComputedStyle(box.querySelector('.wrap')).paddingTop) || 0) + 6; // head: the menu and the languages are above this
  for (i = 0; i < els.length; i++) { r = rectOf(els[i]); if (els[i].className === 'cond' || els[i].nodeName === 'H1' || els[i].className === 'live') r.w = Math.min(r.w, 420); g.text.push(r); g.below = Math.max(g.below, r.y + r.h); }
  r = win && rectOf(win);
  if (r && r.w >= 84) { g.win = r; g.sink = r.y + r.h > g.hor - 90; } // sink: the window reaches the horizon, so the sun can set
  else { g.win = { x: wrap.x + wrap.w - 190, y: head, w: 170, h: g.hor - head }; g.sink = true; g.small = true; r = box.querySelector('.now>.hl'); if (r) { g.win.h = Math.max(40, rectOf(r).y - 8 - head); g.sink = false; } } // little room (tablets): the corner above the panel
  g.k = clamp(Math.min(g.win.w / 230, (g.small ? 0.62 : 1)), 0.45, 1);
  return g;
}
function spot(o, r) { // sun or moon: left to right from east to west, south of the equator right to left, higher as it climbs
  var w = geo.win, az = south ? (o.az + 180) % 360 : o.az, f = clamp((az - 60) / 240, 0, 1), up = Math.pow(clamp(o.alt, 0, 65) / 65, 0.6), low = geo.sink ? geo.hor + 4 : w.y + w.h - r - 8;
  if (az < 60 || az > 300) f = az > 180 ? 1 : 0;
  var p = { x: w.x + r + (w.w - 2 * r) * f, y: low - (low - w.y - r) * up + (o.alt < 0 && geo.sink ? -o.alt * 14 : 0), r: r }, i, q;
  if (geo.small) for (i = 0; i < geo.text.length; i++) { q = geo.text[i]; if (p.x + r > q.x && p.x - r < q.x + q.w && p.y + r > q.y && p.y - r < q.y + q.h) p.hide = true; }
  return p;
}

/* ---------- pieces ---------- */
function sheet(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function glow(c, x, y, r, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, css(col, a)); g.addColorStop(0.35, css(col, a * 0.38)); g.addColorStop(1, css(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
function puff(seed, light, shade) { // one soft cloud, 320 x 150
  var s = sheet(480, 225), c = s.getContext('2d'), R = rnd(seed), i, x, r, y, g; c.scale(1.5, 1.5);
  for (i = 0; i < 26; i++) {
    x = 45 + 230 * (i / 25); r = (16 + 30 * Math.sin(Math.PI * i / 25)) * (0.75 + 0.5 * R()); y = 112 - r * (0.35 + 0.75 * R());
    g = c.createRadialGradient(x, y, r * 0.25, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.65, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  c.globalCompositeOperation = 'source-atop'; g = c.createLinearGradient(0, 40, 0, 128); g.addColorStop(0, css(light)); g.addColorStop(0.45, css(mix(light, shade, 0.35))); g.addColorStop(1, css(shade)); c.fillStyle = g; c.fillRect(0, 0, 320, 150);
  return s;
}
function drawMoon(c, o, m) {
  var r = o.r, k = Math.cos(m.age * RAD);
  glow(c, o.x, o.y, r * 5, [214, 224, 255], 0.3 * m.lit);
  c.save(); c.translate(o.x, o.y); if ((m.age > 180) !== south) c.scale(-1, 1);
  c.fillStyle = 'rgba(200,210,235,.1)'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  for (var i = 0; i <= 24; i++) { var a = Math.PI / 2 - Math.PI * i / 24; c.lineTo(r * k * Math.cos(a), r * Math.sin(a)); }
  c.closePath(); c.fillStyle = '#f4efd9'; c.fill(); c.clip(); c.fillStyle = 'rgba(176,168,138,.38)';
  var h = [[-0.3, -0.35, 0.22], [0.25, 0.1, 0.27], [-0.35, 0.35, 0.15], [0.42, -0.42, 0.13], [0.05, 0.6, 0.12], [-0.62, 0.02, 0.1]];
  for (i = 0; i < h.length; i++) { c.beginPath(); c.arc(h[i][0] * r, h[i][1] * r, h[i][2] * r, 0, 7); c.fill(); }
  c.restore();
}

/* Everything that does not move: air, stars, sun, moon, hills */
function backLayer(p) {
  var g = geo, s = sheet(g.W * g.R, g.H * g.R), c = s.getContext('2d'), a = p.sun.alt, i, f, x, y; c.scale(g.R, g.R);
  var air = c.createLinearGradient(0, 0, 0, g.hor + 6), m = clamp(g.below / g.hor, 0.4, 0.95);
  air.addColorStop(0, css(p.top)); air.addColorStop(m, css(p.mid)); air.addColorStop(1, css(p.low)); c.fillStyle = air; c.fillRect(0, 0, g.W, g.H);
  p.stars = [];
  if (p.dark > 0 && p.cover < 0.6) {
    var R = rnd(4711), nStars = Math.round(g.W * g.hor / 3600), strength = p.dark * (1 - p.cover * 0.6) * (p.moon.alt > 0 ? 1 - 0.3 * p.moon.lit : 1);
    for (i = 0; i < nStars; i++) {
      x = R() * g.W; y = Math.pow(R(), 1.25) * (g.hor - 12); f = R(); var hit = false, q;
      for (var j = 0; j < g.text.length; j++) { q = g.text[j]; if (x > q.x - 4 && x < q.x + q.w + 4 && y > q.y - 2 && y < q.y + q.h + 2) hit = true; }
      if (hit) { R(); continue; }
      var star = { x: x, y: y, r: f > 0.96 ? 1.7 : f > 0.8 ? 1.15 : 0.7, a: strength * (0.4 + 0.6 * f) * (1 - 0.5 * y / g.hor), c: R() > 0.8 ? [255, 226, 190] : [226, 236, 255] };
      if (f > 0.9) p.stars.push(star); else { c.fillStyle = css(star.c, star.a); c.beginPath(); c.arc(x, y, star.r, 0, 7); c.fill(); }
    }
  }
  p.sunAt = spot(p.sun, 27 * g.k + 3); p.moonAt = spot(p.moon, 26 * g.k + 2);
  if (p.warm > 0) { // the glow lies flat along the horizon, below the text
    c.save(); c.beginPath(); c.rect(0, 0, g.W, g.H); c.clip(); c.translate(p.sunAt.x, g.hor); c.scale(1, Math.max(0.12, (g.hor - g.below) / (g.W * 0.34))); glow(c, 0, 0, g.W * 0.5, p.am ? [255, 190, 160] : [255, 150, 80], 0.75 * p.warm); c.restore();
  }
  if (p.orb && a > -2.2 && !p.sunAt.hide) {
    var warm = 1 - ramp(a, 0, 14), hue = mix([255, 244, 206], [255, 142, 66], warm), o = p.sunAt, dim = p.fog ? 0.5 : 1;
    glow(c, o.x, o.y, o.r * 4.4, hue, 0.5 * dim); glow(c, o.x, o.y, o.r * 2, hue, 0.6 * dim);
    c.fillStyle = css(mix([255, 250, 228], [255, 176, 92], warm), dim); c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill();
  } else if (p.orb && a < -1 && p.moon.alt > 0 && p.moon.lit > 0.02 && !p.moonAt.hide) drawMoon(c, p.moonAt, p.moon);
  if (p.fog) { c.fillStyle = css(p.low, 0.1); c.fillRect(0, 0, g.W, g.H); }
  // two lines of hills behind the town
  for (i = 0; i < 2; i++) {
    c.beginPath(); c.moveTo(0, g.H);
    for (x = 0; x <= g.W + 8; x += 8) { f = x / 210 + i * 40; y = (Math.sin(f) * 0.5 + Math.sin(f * 2.3 + 1) * 0.28 + Math.sin(f * 5.1) * 0.1 + 0.9) * (i ? 9 : 17) * (g.town > 70 ? 1 : 0.6); c.lineTo(x, g.hor + 8 - y); }
    c.lineTo(g.W, g.H); c.closePath(); c.fillStyle = css(mix(p.low, mix([44, 66, 84], [6, 11, 20], p.night), i ? 0.62 : 0.42)); c.fill();
  }
  return s;
}
/* The strip at the bottom: the owner's photo, faded into the hills and lit by the time of day, or drawn hills with trees */
function townLayer(p) {
  var g = geo, s = sheet(g.W * g.R, g.town * g.R), c = s.getContext('2d'), k = g.town / PH, w = PW * k, x, i, n, f; c.scale(g.R, g.R);
  if (!photo) return woods(p, c, s);
  if (!PW) return s; // not here yet
  if (g.town < PH) { k = 1; w = PW; }
  if (!(w > 0)) return s; // no size: the loops would never end
  var up = Math.max(0, g.town - PH * k); // low headers show the town and leave out the field
  x = g.W < 640 ? (g.W - w) * 0.15 : (g.W - w) / 2; n = 0; while (x > 0) { x -= w; n++; }
  var x0 = x, n0 = n, R, own = PH / photo.naturalHeight;
  for (; x < g.W; x += w, n++) { // every other copy is mirrored, so there is no seam on wide screens
    c.save(); c.translate(n % 2 ? x + w : x, up); c.scale(n % 2 ? -k : k, k); c.drawImage(photo, 0, 0, PW, PH); c.restore();
  }
  c.globalCompositeOperation = 'source-atop';
  if (p.white) { f = c.createLinearGradient(0, g.town * 0.2, 0, g.town * 0.55); f.addColorStop(0, 'rgba(232,240,248,.15)'); f.addColorStop(1, 'rgba(232,240,248,.72)'); c.fillStyle = f; c.fillRect(0, 0, g.W, g.town); }
  if (p.cover > 0.6) { c.fillStyle = p.pale ? 'rgba(168,180,192,.26)' : 'rgba(74,86,98,.3)'; c.fillRect(0, 0, g.W, g.town); }
  if (p.warm > 0) { c.fillStyle = 'rgba(255,140,70,' + (0.22 * p.warm).toFixed(2) + ')'; c.fillRect(0, 0, g.W, g.town); }
  c.fillStyle = 'rgba(7,13,26,' + (0.8 * p.night).toFixed(2) + ')'; c.fillRect(0, 0, g.W, g.town);
  if (p.fog) { c.fillStyle = css(p.low, 0.55); c.fillRect(0, 0, g.W, g.town); }
  if (p.night > 0.45 && lamps.length) for (x = x0, n = n0; x < g.W; x += w, n++) for (R = rnd(97), i = 0; i < 70; i++) { // lit windows
    var l = lamps[Math.floor(R() * lamps.length)], lx = (l[0] + (l[1] - l[0]) * R()) * own, ly = (l[2] + (l[3] - l[2]) * R()) * own, r = 0.6 + 0.6 * R();
    c.fillStyle = css(R() > 0.3 ? [255, 208, 128] : [255, 236, 200], ramp(p.night, 0.45, 0.9) * (0.45 + 0.5 * R())); c.fillRect(n % 2 ? x + w - lx * k : x + lx * k, up + ly * k, r * k * 1.3, r * k * 1.3);
  }
  c.globalCompositeOperation = 'destination-in'; f = c.createLinearGradient(0, up, 0, up + 22 * k); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); c.fillStyle = f; c.fillRect(0, 0, g.W, g.town);
  return s;
}
function woods(p, c, s) {
  var g = geo, day = p.white ? [[206, 217, 228], [176, 190, 204]] : [[74, 108, 88], [44, 74, 62]], R, i, x, y, h, col, tone, hill, w;
  function line(n) { return function (x) { var f = x / (n ? 260 : 340) + 7 + n * 31; return g.town * (n ? 0.62 : 0.3) - (Math.sin(f) * 0.55 + Math.sin(f * 2.1 + 2) * 0.3 + Math.sin(f * 4.7) * 0.08) * g.town * 0.2; }; }
  for (i = 0; i < 2; i++) {
    hill = line(i); tone = mix(day[i], [96, 108, 118], p.cover > 0.6 ? 0.35 : 0); if (p.fog) tone = mix(tone, p.low, i ? 0.4 : 0.7);
    col = mix(mix(tone, [214, 120, 78], 0.28 * p.warm), i ? [6, 11, 20] : [10, 17, 30], 0.88 * p.night); c.fillStyle = css(col);
    c.beginPath(); c.moveTo(0, g.town); for (x = 0; x <= g.W + 6; x += 6) c.lineTo(x, hill(x)); c.lineTo(g.W, g.town); c.closePath(); c.fill();
    c.fillStyle = css(mix(col, p.white ? [70, 92, 96] : [8, 22, 20], p.white ? 0.55 * (1 - p.night) + 0.1 : 0.4)); c.beginPath(); R = rnd(61 + i); // firs, in groups
    for (x = 0; x < g.W; x += 5 + 6 * R()) { w = Math.sin(x / 95 + i * 2) + 0.7 * Math.sin(x / 37 + i); h = (i ? 15 : 9) * (0.6 + 0.7 * R()); if (w > 0.25 + 0.6 * R()) { y = hill(x) + 2; c.moveTo(x, y - h); c.lineTo(x + h * 0.24, y); c.lineTo(x - h * 0.24, y); c.closePath(); } }
    c.fill();
  }
  return s;
}
/* Overcast: two layers of clouds from edge to edge, large above and small towards the horizon. Each ends the way it starts, so it can drift for ever.
   The lightest tone stays dark enough for white text (4.5:1). */
function deckLayers(p) {
  if (!p.deck) return [];
  if (p.pale) return paleLayers(p);
  var g = geo, q = clamp(g.hor / 330, 0.45, 1), T = g.W + 300, white = [255, 255, 255], out = [], n, i, j, x, w, h, y, s, c, f, a, R,
    wet = p.rain || p.bolt, light = mix(p.mid, white, (wet ? 0.15 : p.gaps ? 0.17 : g.small ? 0.19 : 0.24) * (1 - 0.6 * p.night)), dim = mix(p.mid, white, (wet ? 0.06 : p.gaps || g.small ? 0.1 : 0.14) * (1 - 0.6 * p.night)), shade = wet ? mix(p.top, [0, 0, 0], 0.16) : mix(p.top, p.mid, 0.45),
    art = [puff(11, light, shade), puff(29, dim, shade), puff(53, light, mix(shade, p.mid, 0.4))],
    rows = [[[0.9, 170], [0.76, 230], [0.6, 300]], [[0.44, 380], [0.22, 460], [0, 540]]]; // middle of each row (0 top, 1 horizon) and width of its clouds: far ones first
  for (n = 0; n < 2; n++) {
    s = sheet(T + g.W + 2, g.hor); c = s.getContext('2d'); R = rnd(n ? 83 : 17);
    for (i = 0; i < rows[n].length; i++) {
      w = rows[n][i][1] * q; j = Math.ceil(T / (w * 0.42)); f = T / j;
      while (j--) {
        x = (j + 0.5 * R()) * f; h = w * (0.8 + 0.4 * R()); y = rows[n][i][0] * g.hor + (R() - 0.5) * 34 * q - h * 0.27; c.globalAlpha = 0.72 + 0.2 * R();
        a = art[i % 2 === j % 2 ? 0 : 1 + Math.round(R())]; if (p.gaps && R() < 0.5) continue;
        c.drawImage(a, x, y, h, h * 0.47); if (x + h > T) c.drawImage(a, x - T, y, h, h * 0.47);
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; f = c.createLinearGradient(0, 0, 0, g.hor); f.addColorStop(0, '#000'); f.addColorStop(0.68, '#000'); f.addColorStop(0.97, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(0, 0, T + g.W + 2, g.hor); // thinner over the horizon
    c.globalCompositeOperation = 'source-over'; c.clearRect(T, 0, g.W + 2, g.hor); c.drawImage(s, 0, 0, g.W + 2, s.height, T, 0, g.W + 2, s.height); // the start once more, so one picture always fills the header
    out.push({ s: s, w: T, v: n ? 1 : 0.5 });
  }
  if (!wet && !p.snow && !p.fog && p.sun.alt > 5 && !p.sunAt.hide) { // a pale patch where the sun is, no disc; gone when the sun is low. Between clouds: its light on the cloud in front of it
    j = p.sunAt.r * 3; s = sheet(2 * j, 2 * j); glow(s.getContext('2d'), j, j, j, p.gaps ? [255, 240, 200] : [236, 240, 244], p.gaps ? 0.75 : 0.34 * ramp(p.sun.alt, 5, 14)); out.pale = { s: s, x: p.sunAt.x - j, y: p.sunAt.y - j };
  }
  return out;
}
/* A dry winter overcast: an even, bright sheet of cloud from layered noise, in two layers. Nothing in it is darker than DIM, so that dark text stays readable (4.5:1). */
var DIM = [188, 200, 212], LIT = [245, 247, 249];
function veil(T, seed, thin) { // thin: the upper layer, with holes. Repeats after T, so it can drift for ever
  var w = Math.max(8, Math.round(T / 4)), h = Math.max(2, Math.round(geo.hor / 4)), s = sheet(w, h), c = s.getContext('2d'), im = c.createImageData(w, h), d = im.data, R = rnd(seed), G = [], x, y, i, f, v, m, k,
    wide = Math.max(3, Math.round(T / 1000 * (thin ? 10 : 6)));
  for (i = 0; i < 1024; i++) G.push(R());
  function at(x, y, per, o) { x %= per; return G[(x * 57 + y * 131 + o * 311 + x * y * 7) % 1024]; }
  function noise(x, y, per, o) {
    var a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g);
    return (at(a, b, per, o) * (1 - f) + at(a + 1, b, per, o) * f) * (1 - g) + (at(a, b + 1, per, o) * (1 - f) + at(a + 1, b + 1, per, o) * f) * g;
  }
  function cloud(x, y) { var sum = 0, part = 0.5, per = wide, o; for (o = 0; o < 5; o++) { sum += part * noise(x * per / w + 3 * o, y, per, o); part /= 2; per *= 2; y *= 2; } return sum / 0.97; }
  for (y = 0; y < h; y++) for (f = y / h, v = (thin ? 7.5 : 5) * (0.55 * f + 0.6 * f * f * f) * geo.hor / 330 + 1, x = 0; x < w; x++) { // finer towards the horizon
    m = cloud(x, v); k = ramp(m + 0.9 * (cloud(x, v + 0.16) - m), 0.26, 0.74); k *= k * (3 - 2 * k); i = (y * w + x) * 4; // lit from above
    d[i] = DIM[0] + (LIT[0] - DIM[0]) * k; d[i + 1] = DIM[1] + (LIT[1] - DIM[1]) * k; d[i + 2] = DIM[2] + (LIT[2] - DIM[2]) * k;
    d[i + 3] = 255 * (thin ? 0.55 * ramp(m, 0.42, 0.68) : 0.92) * (1 - 0.95 * ramp(f, 0.6, 1));
  }
  c.putImageData(im, 0, 0); return s;
}
function paleLayers(p) {
  var g = geo, T = g.W + 300, out = [], n, s, c, r;
  for (n = 0; n < 2; n++) {
    s = sheet(T + g.W + 2, g.hor); c = s.getContext('2d'); c.drawImage(veil(T, n ? 83 : 17, n), 0, 0, T, s.height);
    c.drawImage(s, 0, 0, g.W + 2, s.height, T, 0, g.W + 2, s.height); out.push({ s: s, w: T, v: n ? 1 : 0.5 });
  }
  if (!p.sunAt.hide) { r = p.sunAt.r * 4.5; s = sheet(2 * r, 2 * r); glow(s.getContext('2d'), r, r, r, [255, 252, 244], 0.9 * ramp(p.sun.alt, 5, 14)); out.pale = { s: s, x: p.sunAt.x - r, y: p.sunAt.y - r }; }
  return out;
}
/* Clouds: some drift faintly behind the text, the bright ones stay in the free window beside it */
function cloudList(p) {
  if (!p.cover || (p.deck && !p.bolt)) return [];
  var g = geo, R = rnd(31), a = p.sun.alt, i, o = [], day = ramp(a, -6, 8), light, shade, w = g.win, k = g.k, full = p.cover >= 0.7, wet = p.rain || p.bolt;
  light = mix(mix([70, 84, 108], [250, 252, 255], day), [255, 190, 140], p.warm * 0.55); shade = mix(mix([32, 42, 60], wet ? [104, 118, 132] : full ? [140, 153, 166] : [176, 196, 214], day), [214, 110, 92], p.warm * 0.6);
  if (full) light = mix(light, shade, wet ? 0.6 : 0.4);
  var art = [puff(11, light, shade), puff(29, light, shade), puff(53, light, shade)], many = Math.ceil(g.W / (full ? 230 : 420)) + 1;
  if (!p.deck) for (i = 0; i < many; i++) o.push({ s: art[i % 3], x: (i + R() * 0.6) / many, y: -30 + (g.hor * (full ? 0.5 : 0.62)) * R(), w: (full ? 420 : 280) * (0.8 + 0.6 * R()), a: full ? 0.15 : 0.13, v: 0.7 + 0.6 * R() });
  if (!full) for (i = 0; i < Math.ceil(g.W / 500); i++) o.push({ s: art[i % 3], x: R(), y: g.hor - 44 - 8 * R(), w: 130 + 70 * R(), a: 0.4, v: 0.35, flat: 1 });
  var at = a > -2 ? p.sunAt : p.moonAt;
  if (g.small && p.orb && !at.hide && (a > -2 || p.moon.alt > 0)) o.push({ s: art[0], cx: at.x + at.r * 0.7, y: at.y - at.r * 0.75, w: at.r * 4.6, a: 0.93 }); // no room for the big clouds: one in front of the sun or moon
  if (g.small || (p.fog && !p.orb)) return o;
  var up = p.orb && (a > -2 || p.moon.alt > 0), mx = w.x + w.w / 2, top = Math.max(w.y, 8);
  if (p.orb) { var ox = up ? clamp(at.x + 44 * k, w.x + 70 * k, w.x + w.w - 60 * k) : mx, oy = up ? Math.min(at.y + 34 * k, g.sink ? g.hor - 34 : w.y + w.h - 38 * k) : top + 90 * k; o.push({ s: art[0], cx: ox, y: oy - 72 * k, w: 190 * k, a: 0.93 }); o.push({ s: art[1], cx: clamp(ox - 78 * k, w.x + 40 * k, w.x + w.w), y: oy - 24 * k, w: 120 * k, a: 0.7 }); }
  else { o.push({ s: art[1], cx: mx + 34 * k, y: top + 2 * k, w: 210 * k, a: 0.75 }); o.push({ s: art[2], cx: mx - 40 * k, y: top + 24 * k, w: 190 * k, a: 0.85 }); o.push({ s: art[0], cx: mx + 6 * k, y: top + 48 * k, w: 240 * k, a: 0.97 }); }
  return o;
}

function dark(on) { var e = document.documentElement; if (on) e.setAttribute('data-sky', 'pale'); else e.removeAttribute('data-sky'); } // dark text in the header, see style.css

/* ---------- one frame ---------- */
function draw(t) {
  if (!box || !st || !cx) return;
  if (!layers.back) {
    geo = geo || size(); cv.style.display = geo.town > 0 && geo.W > 0 ? '' : 'none';
    if (cv.style.display) { dark(false); geo = null; return; } // the stylesheet did not load: a plain page without the picture
    layers.p = plan(st); dark(layers.p.pale); layers.back = backLayer(layers.p); layers.town = townLayer(layers.p); layers.deck = deckLayers(layers.p); layers.clouds = cloudList(layers.p); layers.drops = null;
  }
  var g = geo, p = layers.p, i, o, x, y, w, h, s = t / 1000, c = cx, R;
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(layers.back, 0, 0); c.setTransform(g.R, 0, 0, g.R, 0, 0);
  for (i = 0; i < p.stars.length; i++) { o = p.stars[i]; c.fillStyle = css(o.c, o.a * (0.75 + 0.25 * Math.sin(s * (0.8 + i % 5 * 0.3) + i))); c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill(); }
  var flash = p.bolt && t ? Math.max(0, 1 - ((s + 6) % 11) / 0.7) : 0;
  for (i = 0; i < layers.deck.length; i++) {
    o = layers.deck[i]; x = (p.way * s * o.v * (1.5 + p.wind * 1.2)) % o.w; if (x > 0) x -= o.w;
    c.drawImage(o.s, x, 0);
  }
  if ((o = layers.deck.pale)) c.drawImage(o.s, o.x, o.y);
  for (i = 0; i < layers.clouds.length; i++) {
    o = layers.clouds[i]; w = o.w; h = w * 150 / 320 * (o.flat ? 0.5 : 1);
    if (o.cx !== undefined) x = o.cx - w / 2 + 7 * Math.sin(s / 9 + i);
    else { x = (o.x * (g.W + 2 * w) + p.way * s * o.v * (1.5 + p.wind * 1.2)) % (g.W + 2 * w); if (x < 0) x += g.W + 2 * w; x -= 1.5 * w; }
    if (p.bolt && i === layers.clouds.length - 1) bolt(c, t ? flash : 0.9);
    c.globalAlpha = o.a; c.drawImage(o.s, x, o.y, w, h);
  }
  c.globalAlpha = 1;
  if (flash > 0) { c.fillStyle = 'rgba(214,226,255,' + (0.1 * flash).toFixed(3) + ')'; c.fillRect(0, 0, g.W, g.H); } // one faint glow every 11 seconds
  c.drawImage(layers.town, 0, g.hor, g.W, g.town);
  if (p.fog) for (i = 0; i < 5; i++) { y = Math.max(g.hor - 70, g.below - 6) + i * 34; h = 46; o = c.createLinearGradient(0, y, 0, y + h); o.addColorStop(0, css(p.low, 0)); o.addColorStop(0.5, css(mix(p.low, [255, 255, 255], 0.25), 0.2 + 0.05 * Math.sin(s / 5 + i * 2))); o.addColorStop(1, css(p.low, 0)); c.fillStyle = o; c.fillRect(0, y, g.W, h); }
  if (p.rain || p.snow) {
    if (!layers.drops) { layers.drops = []; R = rnd(7); h = g.W * g.H / 3800; for (i = 0; i < h * (p.rain + p.snow); i++) layers.drops.push([R(), R(), 0.6 + 0.8 * R(), i < h * p.rain]); }
    var tilt = p.way * clamp(p.wind / 14, 0, 1);
    c.lineWidth = 1.1; c.strokeStyle = 'rgba(206,224,242,.42)'; c.beginPath();
    for (i = 0; i < layers.drops.length; i++) if ((o = layers.drops[i])[3]) {
      y = (o[1] * g.H + s * 520 * o[2]) % (g.H + 30) - 20; x = (o[0] * g.W * 1.3 + tilt * y * 0.45) % (g.W + 20); if (x < 0) x += g.W + 20; h = 17 * o[2];
      c.moveTo(x, y); c.lineTo(x + tilt * h * 0.45, y + h);
    }
    c.stroke(); c.fillStyle = 'rgba(255,255,255,.62)'; c.beginPath();
    for (i = 0; i < layers.drops.length; i++) if (!(o = layers.drops[i])[3]) {
      y = (o[1] * g.H + s * (p.wet ? 85 : 38) * o[2]) % (g.H + 10) - 5; x = (o[0] * g.W + tilt * s * 45 * o[2] + 12 * Math.sin(s * o[2] + i)) % (g.W + 10); if (x < 0) x += g.W + 10;
      h = (p.wet ? 2.3 : 1.7) * o[2]; c.moveTo(x + h, y); c.arc(x, y, h, 0, 7);
    }
    c.fill();
  }
}
function bolt(c, a) {
  if (a <= 0 || geo.small) return;
  var w = geo.win, k = geo.k, x = w.x + w.w / 2 + 10 * k, y = Math.max(w.y, 8) + 118 * k;
  c.globalAlpha = a; c.fillStyle = '#ffe27a'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 20 * k, y + 42 * k); c.lineTo(x - 5 * k, y + 42 * k); c.lineTo(x - 14 * k, y + 80 * k); c.lineTo(x + 20 * k, y + 30 * k); c.lineTo(x + 5 * k, y + 30 * k); c.lineTo(x + 16 * k, y); c.closePath(); c.fill(); c.globalAlpha = 1;
}
function shape(g) { return [g.W, g.H, g.town, Math.round(g.win.x / 3), Math.round(g.win.y / 3), Math.round(g.win.w / 3), Math.round(g.below / 3)].join(); }
function size() {
  var g = measure(); g.R = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3e6 / (g.W * g.H)));
  cv.width = Math.round(g.W * g.R); cv.height = Math.round(g.H * g.R);
  return g;
}

/* ---------- movement: only while visible, only when something moves, never against the visitor's wish ---------- */
function rate() { var p = layers.p; return !p ? 0 : p.rain || p.snow ? 30 : p.cover ? 15 : p.stars.length ? 8 : 0; }
function moving() { return next && !off && st && !st.paused && !(calm && calm.matches) && rate() > 0; }
function tick(now) {
  raf = 0; if (!moving()) return;
  raf = next(tick);
  if (now - last < 1000 / rate() - 4 || box.getBoundingClientRect().bottom < 0) return;
  last = now; if (!t0) t0 = now - 1;
  var a = new Date().getTime(); draw(now - t0); a = new Date().getTime() - a;
  slow = a > 28 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12) off = true; // too heavy for this computer: keep the still picture
}
function start() { if (!raf && moving()) raf = next(tick); }

return {
  setup: function (o) { // photo: an address or ''; lights: where its windows are, [left, right, top, bottom] in its own pixels; south: the station is south of the equator
    lamps = o.lights || []; south = !!o.south; if (!o.photo) return;
    photo = new Image(); photo.onload = function () { PW = photo.naturalWidth * PH / photo.naturalHeight; layers = {}; draw(0); }; photo.onerror = function () { photo = null; layers = {}; draw(0); }; photo.src = o.photo;
  },
  attach: function (el) { // called after the header has been drawn
    var c = document.createElement('canvas'); box = el; cx = c.getContext && c.getContext('2d'); if (!cx) return;
    cv = c; c.className = 'air'; c.setAttribute('aria-hidden', 'true'); el.insertBefore(c, el.firstChild); geo = null; layers = {}; if (st) { draw(last && t0 ? last - t0 : 0); start(); }
  },
  set: function (s) { // time (UTC ms), at {lat, lon}, code, rate mm/h, wind m/s, from (degrees), white (snow on the ground), winter (a dry overcast is bright), paused
    var k = [Math.round(s.time / 12e4), s.code, Math.round(s.rate) || s.rate > 0, Math.round(s.wind), s.from > 180, s.white].join(), same = st && k === st.key; s.key = k; st = s;
    if (!cx) return; if (!geo || shape(measure()) !== shape(geo)) { geo = null; same = false; } // a longer text moved things
    if (!same) { layers = {}; draw(last && t0 ? last - t0 : 0); } start();
  },
  resize: function () { if (cx && st) { geo = null; layers = {}; draw(last && t0 ? last - t0 : 0); start(); } }
};
})();
