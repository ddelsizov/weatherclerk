/* Weatherclerk, https://weatherclerk.org, MIT License */
// The browser's units, times and time zones must agree with PHP (tests/units.php).   node tests/units.js
var C = require('../js/core.js'), R = JSON.parse(require('child_process').execFileSync('php', [__dirname + '/units.php', '--json'])), bad = 0, n = 0;
function same(what, got, want) { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('WRONG', what, 'got', got, 'expected', want); } }
same('sets', C.SETS, R.sets);
R.show.forEach(function (r) { var u = {}; u[r[0]] = r[1]; C.setup({ units: u }); same(r.slice(0, 3).join(' '), C.show(r[0], r[2]).replace('−', '-'), r[3]); });
R.zones.forEach(function (z) { C.setup({ zone: z[1] }); z[2].forEach(function (t) { var d = C.local(t[0] * 1000), s = d.toISOString().slice(0, 16).replace('T', ' '); same(z[0], s, t[1]); var back = C.utc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()); same(z[0] + ' back', C.local(back).toISOString().slice(0, 16), d.toISOString().slice(0, 16)); }); });
[['8:05 PM', 1205], ['12:15_am', 15], ['7:03', 423], ['--', NaN], ['25:00', NaN]].forEach(function (t) { same('minutes ' + t[0], C.minutes(t[0]), t[1]); });
[[50, '°F', '', 'temperature', 10], [29.92, ' in.', 'Average barometer', 'pressure', 1013.2], [1, ' in.', 'Rainfall for day', 'rain', 25.4], [10, 'mph', '', 'wind', 4.5], [10, 'mi', '', 'distance', 16.1], [10, ' kts', '', 'wind', 5.1]].forEach(function (t) { var q = C.read(t[0], t[1], t[2]); same('read ' + t[1], [q.kind, Math.round(q.x * 10) / 10], [t[3], t[4]]); });
R.sky.forEach(function (k) { var w = C.skyWords(k[0], k[1], k[2], k[3]); same('words of ' + k[0] + ' at ' + k[1], w.join('|'), k[5]); same('picture of ' + k[0] + ' at ' + k[1], C.skyCode(k[4], w), k[6]); });
same('no such unit', C.read(1, 'GDD'), null);
console.log(bad ? bad + ' of ' + n + ' wrong' : 'units.js: all ' + n + ' right'); process.exit(bad ? 1 : 0);
