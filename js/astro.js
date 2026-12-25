/* Weatherclerk, https://weatherclerk.org, MIT License */
/* Weatherclerk: where the sun and moon are, when they rise and set, seasons, moon phases and eclipses, for any place. Plain ES5.
   After Jean Meeus, Astronomical Algorithms (chapters 25, 27 and 47, the larger terms). Times are UTC in ms; at: {lat, lon} in degrees.
   tests/astro.js compares it with the Astronomy Engine library. */
var Astro = (function () {
'use strict';
var RAD = Math.PI / 180, DT = 70; // DT: seconds between even astronomical time and clock time in these decades
function sin(a) { return Math.sin(a * RAD); }
function cos(a) { return Math.cos(a * RAD); }
function turn(a) { return (a % 360 + 360) % 360; }
// The moon: multiples of its angle from the sun, the sun's angle, its own angle and its angle from the node; then longitude (0.000001 degree) and distance (m)
var ML = [0, 0, 1, 0, 6288774, -20905355, 2, 0, -1, 0, 1274027, -3699111, 2, 0, 0, 0, 658314, -2955968, 0, 0, 2, 0, 213618, -569925, 0, 1, 0, 0, -185116, 48888, 0, 0, 0, 2, -114332, -3149,
  2, 0, -2, 0, 58793, 246158, 2, -1, -1, 0, 57066, -152138, 2, 0, 1, 0, 53322, -170733, 2, -1, 0, 0, 45758, -204586, 0, 1, -1, 0, -40923, -129620, 1, 0, 0, 0, -34720, 108743,
  0, 1, 1, 0, -30383, 104755, 2, 0, 0, -2, 15327, 10321, 0, 0, 1, 2, -12528, 0, 0, 0, 1, -2, 10980, 79661, 4, 0, -1, 0, 10675, -34782, 0, 0, 3, 0, 10034, -23210, 4, 0, -2, 0, 8548, -21636,
  2, 1, -1, 0, -7888, 24208, 2, 1, 0, 0, -6766, 30824, 1, 0, -1, 0, -5163, -8379, 1, 1, 0, 0, 4987, -16675, 2, -1, 1, 0, 4036, -12831, 2, 0, 2, 0, 3994, -10445, 4, 0, 0, 0, 3861, -11650,
  2, 0, -3, 0, 3665, 14403, 0, 1, -2, 0, -2689, -7003, 2, 0, -1, 2, -2602, 0, 2, -1, -2, 0, 2390, 10056, 1, 0, 1, 0, -2348, 6322, 2, -2, 0, 0, 2236, -9884, 0, 1, 2, 0, -2120, 5751,
  0, 2, 0, 0, -2069, 0, 2, -2, -1, 0, 2048, -4950, 2, 0, 1, -2, -1773, 4130, 2, 0, 0, 2, -1595, 0, 4, -1, -1, 0, 1215, -3958, 0, 0, 2, 2, -1110, 0];
// The same angles, then latitude
var MB = [0, 0, 0, 1, 5128122, 0, 0, 1, 1, 280602, 0, 0, 1, -1, 277693, 2, 0, 0, -1, 173237, 2, 0, -1, 1, 55413, 2, 0, -1, -1, 46271, 2, 0, 0, 1, 32573, 0, 0, 2, 1, 17198, 2, 0, 1, -1, 9266,
  0, 0, 2, -1, 8822, 2, -1, 0, -1, 8216, 2, 0, -2, -1, 4324, 2, 0, 1, 1, 4200, 2, 1, 0, -1, -3359, 2, -1, -1, 1, 2463, 2, -1, 0, 1, 2211, 2, -1, -1, -1, 2065, 0, 1, -1, -1, -1870,
  4, 0, -1, -1, 1828, 0, 1, 0, 1, -1794, 0, 0, 0, 3, -1749, 0, 1, -1, 1, -1565, 1, 0, 0, 1, -1491, 0, 1, 1, 1, -1475, 0, 1, 1, -1, -1410, 0, 1, 0, -1, -1344, 1, 0, 0, -1, -1335];
var AU = 149597870.7;
/* Ecliptic longitude, latitude (degrees) and distance (km) of both, from the centre of the earth */
function ecliptic(ms) {
  var T = (ms / 864e5 - 10957.5 + DT / 86400) / 36525, D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, M = 357.5291092 + 35999.0502909 * T, m = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T,
    E = 1 - 0.002516 * T, l = 0, b = 0, r = 0, i, a, k, L1 = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, A1 = 119.75 + 131.849 * T, node = 125.04 - 1934.136 * T, c, s, ex = 0.016708634 - 0.000042037 * T;
  for (i = 0; i < ML.length; i += 6) { a = ML[i] * D + ML[i + 1] * M + ML[i + 2] * m + ML[i + 3] * F; k = Math.pow(E, Math.abs(ML[i + 1])); l += ML[i + 4] * k * sin(a); r += ML[i + 5] * k * cos(a); }
  for (i = 0; i < MB.length; i += 5) { a = MB[i] * D + MB[i + 1] * M + MB[i + 2] * m + MB[i + 3] * F; b += MB[i + 4] * Math.pow(E, Math.abs(MB[i + 1])) * sin(a); }
  l += 3958 * sin(A1) + 1962 * sin(L1 - F) + 318 * sin(53.09 + 479264.29 * T); b += -2235 * sin(L1) + 382 * sin(313.45 + 481266.484 * T) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(L1 - m) - 115 * sin(L1 + m);
  c = (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M); s = 280.46646 + 36000.76983 * T + 0.0003032 * T * T + c;
  var nut = -0.00478 * sin(node) - 0.00037 * sin(2 * (280.4665 + 36000.7698 * T)), R = 1.000001018 * (1 - ex * ex) / (1 + ex * cos(M + c));
  return { T: T, nut: nut, eps: 23.439291 - 0.0130042 * T + 0.00256 * cos(node), sun: { lon: s + nut - 0.005693 / R, lat: 0, km: R * AU }, moon: { lon: L1 + l / 1e6 + nut, lat: b / 1e6, km: 385000.56 + r / 1000 } };
}
function vector(o, eps) { // equatorial, km
  var x = cos(o.lat) * cos(o.lon), y = cos(o.lat) * sin(o.lon), z = sin(o.lat);
  return [o.km * x, o.km * (y * cos(eps) - z * sin(eps)), o.km * (y * sin(eps) + z * cos(eps))];
}
function seen(v, me, th, at) { // from the place itself: height above the horizon (without the air), direction, distance
  var x = v[0] - me[0], y = v[1] - me[1], z = v[2] - me[2], d = Math.sqrt(x * x + y * y + z * z), e = x * cos(th) + y * sin(th), f = -x * sin(th) + y * cos(th); // e: towards the meridian, f: east
  var up = e * cos(at.lat) + z * sin(at.lat), n = z * cos(at.lat) - e * sin(at.lat);
  return { alt: Math.asin(up / d) / RAD, az: turn(Math.atan2(f, n) / RAD), km: d, v: [x / d, y / d, z / d] };
}
function bodies(ms, at) {
  var e = ecliptic(ms), d = ms / 864e5 - 10957.5, th = turn(280.46061837 + 360.98564736629 * d + e.nut * cos(e.eps) + at.lon), u = Math.atan(0.99664719 * Math.tan(at.lat * RAD)), me = [6378.137 * Math.cos(u) * cos(th), 6378.137 * Math.cos(u) * sin(th), 6356.752 * Math.sin(u)];
  var s = seen(vector(e.sun, e.eps), me, th, at), m = seen(vector(e.moon, e.eps), me, th, at);
  m.here = m.km; m.km = e.moon.km; // km: from the centre of the earth, here: from the place
  m.age = turn(e.moon.lon - e.sun.lon); m.lit = (1 - cos(m.age) * cos(e.moon.lat)) / 2; // age: 0 new, 180 full
  return { sun: s, moon: m };
}

/* ---------- rising and setting ---------- */
/* From day0 (local midnight) on for 24 hours: when a body crosses a height. {rise, set}, NaN when it does not; up: above it the whole time */
function crossings(name, day0, at, alt) {
  var o = { rise: NaN, set: NaN, up: false }, i, a, b = NaN, step = 12e5, t;
  function h(ms) { var q = bodies(ms, at)[name]; return q.alt - (alt === undefined ? name === 'sun' ? -0.833 : -0.5667 - Math.asin(1737.4 / q.here) / RAD : alt); }
  for (i = 0; i <= 72; i++) {
    a = b; b = h(day0 + i * step); if (!i) { o.up = b > 0; continue; }
    if (a <= 0 === b <= 0) continue;
    t = zero(h, day0 + (i - 1) * step, day0 + i * step); if (b > 0) { if (isNaN(o.rise)) o.rise = t; } else if (isNaN(o.set)) o.set = t;
  }
  return o;
}
function zero(f, a, b) { var fa = f(a) > 0, i, m; for (i = 0; i < 24 && b - a > 200; i++) { m = (a + b) / 2; if (f(m) > 0 === fa) a = m; else b = m; } return (a + b) / 2; }

/* ---------- phases ---------- */
/* The next time after from that the moon is this far (degrees) ahead of the sun: 0 new, 90 first quarter, 180 full, 270 last quarter */
function phase(from, deg) {
  function off(ms) { var e = ecliptic(ms); return turn(e.moon.lon - e.sun.lon - deg + 180) - 180; }
  var e = ecliptic(from), t = from + turn(deg - (e.moon.lon - e.sun.lon)) / 12.1908 * 864e5, i;
  for (i = 0; i < 6; i++) t -= off(t) / 12.1908 * 864e5;
  return t <= from ? phase(from + 864e5, deg) : t;
}
/* The next time after from that the moon is nearest (far: farthest) */
function apsis(from, far) {
  var k = far ? -1 : 1, h = 36e5, t = from, i; function r(ms) { return k * ecliptic(ms).moon.km; }
  var a = r(t), b = r(t + 6 * h), c;
  for (i = 2; i < 200; i++) { c = r(t + i * 6 * h); if (b < a && b <= c) break; a = b; b = c; }
  var lo = t + (i - 2) * 6 * h, hi = t + i * 6 * h, m1, m2; while (hi - lo > 6e4) { m1 = lo + (hi - lo) / 3; m2 = hi - (hi - lo) / 3; if (r(m1) < r(m2)) hi = m2; else lo = m1; }
  return (lo + hi) / 2;
}
function superMoon(from) { // the next full moon nearer than 360 000 km
  var t = from, i, km; for (i = 0; i < 30; i++) { t = phase(t + 6e4, 180); km = ecliptic(t).moon.km; if (km < 36e4) return { t: t, km: km }; } return null;
}

/* ---------- seasons ---------- */
/* March equinox, June solstice, September equinox, December solstice (k 0-3) of year y; good to about a minute */
function season(y, k) {
  var c = [[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003], [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]][k],
    m = (y - 2000) / 1000, j = c[0] + m * (c[1] + m * (c[2] + m * (c[3] + m * c[4]))), T = (j - 2451545) / 36525, w = 35999.373 * T - 2.47, s = 0, i,
    p = [485, 324.96, 1934.136, 203, 337.23, 32964.467, 199, 342.08, 20.186, 182, 27.85, 445267.112, 156, 73.14, 45036.886, 136, 171.52, 22518.443, 77, 222.54, 65928.934, 74, 296.72, 3034.906, 70, 243.58, 9037.513, 58, 119.81, 33718.147, 52, 297.17, 150.678, 50, 21.02, 2281.226, 45, 247.54, 29929.562, 44, 325.15, 31555.956, 29, 60.93, 4443.417, 18, 155.12, 67555.328, 17, 288.79, 4562.452, 16, 198.04, 62894.029, 14, 199.76, 31436.921, 12, 95.39, 14577.848, 12, 287.11, 31931.756, 12, 320.81, 34777.259, 9, 227.73, 1222.114, 8, 15.45, 16859.074];
  for (i = 0; i < p.length; i += 3) s += p[i] * cos(p[i + 1] + p[i + 2] * T);
  return Math.round(((j + 0.00001 * s / (1 + 0.0334 * cos(w) + 0.0007 * cos(2 * w)) - 2440587.5) * 864e5 - DT * 1000) / 6e4) * 6e4;
}

/* ---------- eclipses ---------- */
/* How much of a disc of radius r is behind a disc of radius q when their centres are s apart */
function covered(r, q, s) {
  if (s >= r + q) return 0; if (s <= q - r) return 1; if (s <= r - q) return q * q / (r * r);
  var x = Math.acos((s * s + r * r - q * q) / (2 * s * r)), y = Math.acos((s * s + q * q - r * r) / (2 * s * q));
  return (r * r * (x - Math.sin(2 * x) / 2) + q * q * (y - Math.sin(2 * y) / 2)) / (Math.PI * r * r);
}
function sunCover(ms, at) { // seen from the place; ring: the moon is in front but too small
  var b = bodies(ms, at), v = b.sun.v, w = b.moon.v, s = Math.acos(Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2])), r = Math.asin(695700 / b.sun.km), q = Math.asin(1737.4 / b.moon.here);
  return { c: covered(r, q, s), ring: q < r && s < r - q, alt: b.sun.alt + 0.5 };
}
function moonCover(ms, at) { // the moon in the full shadow of the earth
  var e = ecliptic(ms), s = Math.acos(cos(e.moon.lat) * cos(e.moon.lon - e.sun.lon - 180)), p = Math.asin(6378.14 / e.moon.km), R = 1.02 * (0.99834 * p - Math.asin(695700 / e.sun.km) + Math.asin(6378.14 / e.sun.km));
  return { c: covered(Math.asin(1737.4 / e.moon.km), R, s), alt: at ? bodies(ms, at).moon.alt + 0.5 : 90 };
}
/* The next eclipses that can be seen from the place: [begins, ends (as seen there, while the sun or moon is up), kind, covered in percent].
   Kinds: 0 part of the sun, 1 part of the moon, 2 all of the moon, 3 all of the sun, 4 a ring of the sun is left */
function eclipses(from, at, many, years) {
  var o = [], t = from - 864e5 / 4, end = from + years * 365.25 * 864e5, k = turn(ecliptic(t).moon.lon - ecliptic(t).sun.lon) < 180 ? 180 : 0, f, i, a, b, best, q, ring, kind;
  while (o.length < many && t < end) {
    t = phase(t + 6e4, k); f = k ? moonCover : sunCover;
    if (Math.abs(ecliptic(t).moon.lat) < 1.6) {
      a = b = NaN; best = 0; ring = false;
      for (i = -132; i <= 132; i++) { q = f(t + i * 12e4, at); if (q.c > 0 && q.alt > 0) { if (isNaN(a)) a = t + i * 12e4; b = t + i * 12e4; if (q.c > best) { best = q.c; ring = q.ring; } } }
      if (best > 0.0005) {
        for (i = 0; i < 2 && f(a - 6e4, at).c > 0 && f(a - 6e4, at).alt > 0; i++) a -= 6e4; for (i = 0; i < 2 && f(b + 6e4, at).c > 0 && f(b + 6e4, at).alt > 0; i++) b += 6e4;
        if (b > from) { kind = k ? moonCover(t).c > 0.9999 ? 2 : 1 : ring ? 4 : best > 0.9999 ? 3 : 0; if (kind === 2 && best < 0.9999) kind = 1; o.push([a, b, kind, Math.max(1, kind === 0 || kind === 1 ? Math.min(99, Math.round(best * 100)) : Math.round(best * 100))]); }
      }
    }
    k = 180 - k;
  }
  return o;
}
return { bodies: bodies, ecliptic: ecliptic, crossings: crossings, phase: phase, apsis: apsis, superMoon: superMoon, season: season, eclipses: eclipses };
})();
if (typeof module === 'object') module.exports = Astro;
