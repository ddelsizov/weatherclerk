/* Weatherclerk, https://weatherclerk.org, MIT License */
// Sun, moon and eclipses against the results of Astronomy Engine (astro-reference.json, made with version 2.1.19, MIT licence).   node tests/astro.js
var A = require('../js/astro.js'), R = require('./astro-reference.json'), bad = 0, worst = {}, from = Date.UTC(2026, 11, 23), i;
function near(what, got, want, limit) { if (want === null) { if (!isNaN(got)) { bad++; console.log('WRONG', what, 'should not happen that day'); } return; } var d = Math.abs(got - want); worst[what] = Math.max(worst[what] || 0, d); if (!(d <= limit)) { bad++; console.log('WRONG', what, 'got', got, 'expected', want); } }
var t = from; R.phases.forEach(function (p) { t = A.phase(t + 6e4, p[0] * 90); near('moon phase, minutes', t / 6e4, p[1], 1.5); });
R.apsis.forEach(function (p) { var ms = A.apsis(p[1] * 6e4 - 3 * 864e5, p[0]); near('nearest and farthest moon, minutes', ms / 6e4, p[1], 45); near('distance of the moon, km', A.ecliptic(p[1] * 6e4).moon.km, p[2], 40); });
R.seasons.forEach(function (s) { for (i = 0; i < 4; i++) near('season, minutes', A.season(s[0], i) / 6e4, s[i + 1], 2); });
R.places.forEach(function (p) {
  ['sun', 'moon'].forEach(function (b) { p[b].forEach(function (d) { var c = A.crossings(b, d[0], p); near(b + ' rises, minutes', c.rise / 6e4, d[1], 1.6 * (Math.abs(p.lat) > 60 ? 2 : 1)); near(b + ' sets, minutes', c.set / 6e4, d[2], 1.6 * (Math.abs(p.lat) > 60 ? 2 : 1)); }); });
  var all = A.eclipses(from, p, 40, 60).filter(function (e) { return e[2] === 0 || e[2] > 2; });
  p.solar.forEach(function (s) {
    if (s[4] < 1) return; var e = all.filter(function (x) { return x[0] / 6e4 <= s[1] + 90 && x[1] / 6e4 >= s[1] - 90; })[0];
    if (!e) { if (s[5] > 0 || s[6] > 0 || s[7] > 0) { bad++; console.log('MISSING solar eclipse', p.name, new Date(s[1] * 6e4).toISOString(), s); } return; }
    if (s[5] > 1) near('solar eclipse begins, minutes', e[0] / 6e4, s[0], 2.5); if (s[6] > 1) near('solar eclipse ends, minutes', e[1] / 6e4, s[2], 2.5);
    if (s[7] > 1) near('sun covered, percent', e[3], s[4], 1.2);
    if ((s[3] === 'total') !== (e[2] === 3) || (s[3] === 'annular') !== (e[2] === 4)) { bad++; console.log('WRONG kind', p.name, s, e); }
  });
});
var seen = {}; [-60, 0, 60, 120, 180, -120].forEach(function (lon) { A.eclipses(from, { lat: 0, lon: lon }, 60, 15).forEach(function (e) { if (e[2] === 1 || e[2] === 2) var d = Math.round((e[0] + e[1]) / 2 / 864e5); if (!seen[d] || seen[d][3] < e[3]) seen[d] = e; }); });
R.lunar.forEach(function (m) { if (m[3] < 1) return; var d = Math.round(m[0] / 1440), e = seen[d] || seen[d - 1] || seen[d + 1]; if (!e || (e[2] === 2) !== (m[2] === 'total')) { bad++; console.log('WRONG lunar eclipse', new Date(m[0] * 6e4).toISOString(), m, e); } });
Object.keys(worst).forEach(function (k) { console.log('  largest difference, ' + k + ': ' + worst[k].toFixed(1)); });
console.log(bad ? bad + ' wrong' : 'astro: all right'); process.exit(bad ? 1 : 0);
