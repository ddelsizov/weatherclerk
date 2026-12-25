/* Weatherclerk, https://weatherclerk.org, MIT License */
// Every language file: valid, complete, with the same placeholders.   node tests/languages.js        (--missing lists what each language still lacks)
var fs = require('fs'), dir = __dirname + '/../lang/', window = {}, LANG = {}, bad = 0, all = {}, META = ['_name', '_short', '_flag'];
function wrong(s) { bad++; console.log('WRONG ' + s); }
var files = fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); });
files.forEach(function (f) {
  var l = f.slice(0, -3), s = fs.readFileSync(dir + f, 'utf8'), a = s.indexOf('LANG.' + l + ' = {'), o; if (a < 0) return wrong(f + ': no "LANG.' + l + ' = {"');
  try { o = JSON.parse(s.slice(s.indexOf('{', a), s.lastIndexOf('}') + 1)); } catch (e) { return wrong(f + ' is not valid JSON: ' + e.message + ' (often a missing comma or quote)'); }
  LANG[l] = o; var seen = {}; s.split('\n').forEach(function (line) { var m = /^\s*("(?:[^"\\]|\\.)*"):/.exec(line); if (m) { if (seen[m[1]]) wrong(f + ' has ' + m[1] + ' twice'); seen[m[1]] = 1; } });
  META.forEach(function (k) { if (!o[k]) wrong(f + ' lacks ' + k); });
  if (l !== 'en') Object.keys(o).forEach(function (k) { if (k[0] !== '_') all[k] = 1; });
});
function marks(s) { return (String(s).match(/\{[a-z]+(?::-?\d+)?\}|%s/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().join(' '); }
Object.keys(LANG).forEach(function (l) {
  var o = LANG[l], miss = l === 'en' ? [] : Object.keys(all).filter(function (k) { return o[k] === undefined; });
  Object.keys(o).forEach(function (k) { if (k[0] === '_') return; if (typeof o[k] === 'string' && !o[k].trim()) wrong(l + ': empty text for "' + k + '"'); if (typeof o[k] !== 'string') return; var en = LANG.en[k] || k, a = marks(o[k]), b = marks(en); if (a !== b) wrong(l + ': "' + k.slice(0, 60) + '" has ' + (a || 'no placeholder') + ', English has ' + (b || 'none')); });
  console.log('  ' + l + ' ' + o._name + ': ' + Object.keys(o).length + ' texts' + (miss.length ? ', ' + miss.length + ' not translated (shown in English)' : ''));
  if (process.argv.indexOf('--missing') > 0) miss.forEach(function (k) { console.log('    ' + JSON.stringify(k)); });
});
console.log(bad ? 'languages: ' + bad + ' wrong' : 'languages: all right'); process.exit(bad ? 1 : 0);
