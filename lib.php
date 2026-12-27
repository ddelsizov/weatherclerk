<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Shared by every PHP file: settings, texts, units, dates and the station's files. It only defines functions; opened on its own it prints nothing.
const WEATHERCLERK = '0.9.1';

/* ---------- settings ---------- */
/* settings.example.php holds every setting with its usual value; settings.php changes some of them. Lists are replaced, named groups are merged. */
function settings_merge($base, $own) {
  foreach ($own as $k => $v) {
    $group = isset($base[$k]) && is_array($base[$k]) && $base[$k] && !isset($base[$k][0]);
    $base[$k] = $group && is_array($v) ? settings_merge($base[$k], $v) : $v;
  }
  return $base;
}
function settings_file() { return getenv('WEATHERCLERK_SETTINGS') ?: __DIR__ . '/settings.php'; } // the environment is only used by the tests and the demo
function settings() {
  static $C = null;
  if ($C !== null) return $C;
  $own = null; $wrong = '';
  try { if (is_file(settings_file())) $own = require settings_file(); }
  catch (ParseError $e) { $wrong = 'There is a mistake in settings.php on line ' . $e->getLine() . ' or just above it: ' . $e->getMessage() . '. Often a comma or a quote is missing.'; }
  $C = settings_merge(require __DIR__ . '/settings.example.php', is_array($own) ? $own : array());
  $C['ready'] = is_array($own); $C['wrong'] = $wrong ?: ($own !== null && !is_array($own) ? 'settings.php does not begin with  return array(' : '');
  $C['cache'] = getenv('WEATHERCLERK_CACHE') ?: __DIR__ . '/cache';
  if (!in_array($C['station']['time_zone'], timezone_identifiers_list(DateTimeZone::ALL_WITH_BC), true)) $C['station']['time_zone'] = 'UTC';
  date_default_timezone_set($C['station']['time_zone']);
  $C['station']['latitude'] = max(-89.9, min(89.9, (float)$C['station']['latitude']));
  $C['station']['longitude'] = max(-180.0, min(180.0, (float)$C['station']['longitude']));
  $C['earthquakes']['radius'] = max(100, min(2000, (int)$C['earthquakes']['radius']));
  $C['now_units'] = units_of($C['units']);
  $C['langs'] = languages($C);
  return $C;
}

/* ---------- languages: one file each in the folder lang ---------- */
function lang_file($l) { return __DIR__ . "/lang/$l.js"; }
function lang_words($l) { // the file is JavaScript with one JSON object in it:  LANG.bg = {...};
  static $all = array();
  if (!isset($all[$l])) {
    $s = preg_match('/^[a-z]{2,3}$/', $l) && is_file(lang_file($l)) ? (string)file_get_contents(lang_file($l)) : '';
    $a = strpos($s, "LANG.$l = {"); $a = $a === false ? $a : strpos($s, '{', $a);
    $all[$l] = $a === false ? array() : (json_decode(substr($s, $a, strrpos($s, '}') - $a + 1), true) ?: array());
  }
  return $all[$l];
}
/* The languages to offer: code => short name, own name, flag. Always at least one. */
function languages($C) {
  $L = $C['languages']; $o = array();
  foreach ($L['translations'] ? array_merge((array)$L['offered'], array($L['default'])) : array($L['default']) as $l)
    if (is_string($l) && !isset($o[$l]) && ($w = lang_words($l))) $o[$l] = array($w['_short'], $w['_name'], isset($w['_flag']) ? $w['_flag'] : '');
  if (!$o) { $w = lang_words('en'); $o['en'] = array($w['_short'], $w['_name'], $w['_flag']); }
  return $o;
}
function default_lang($C) { return isset($C['langs'][$C['languages']['default']]) ? $C['languages']['default'] : key($C['langs']); }
function per_lang($x, $l) { // a setting that may have one text per language
  if (!is_array($x)) return (string)$x;
  return (string)(isset($x[$l]) ? $x[$l] : (isset($x['en']) ? $x['en'] : (string)reset($x)));
}
/* A text in the visitor's language, with the names filled in. js/app.js does the same in t(). */
function text($s, $l, $C) {
  $w = lang_words($l); $e = lang_words('en');
  $s = isset($w[$s]) ? $w[$s] : (isset($e[$s]) ? $e[$s] : $s);
  if (strpos($s, '{') !== false) {
    $S = $C['station']; $u = $C['now_units'];
    $s = str_replace(array('{place}', '{region}'), array(per_lang($S['name'], $l), per_lang($C['warnings']['region'], $l) ?: per_lang($S['name'], $l)), $s);
    if (isset($w['_in'])) $s = preg_replace('/' . $w['_in'][0] . '/u', $w['_in'][1], $s);
    $s = preg_replace_callback('/\{(t|wind|km|june|december|daydiff)(?::(-?[\d.]+))?\}/', function ($m) use ($S, $u, $w) {
      $lat = $S['latitude']; $x = isset($m[2]) ? (float)$m[2] : null;
      if ($m[1] === 't') return str_replace('-', '−', show('temperature', $x, $u, 0));
      if ($m[1] === 'wind') return $u['distance'] === 'mi' ? 'mph' : 'km/h';
      if ($m[1] === 'km') return $x === null ? $u['distance'] : number_format(round(convert('distance', $x, $u['distance']), -2), 0, '.', "\u{a0}") . ' ' . $u['distance'];
      if ($m[1] === 'daydiff') return (string)round(abs(day_hours($lat, 23.44) - day_hours($lat, -23.44)));
      return (string)round(max(0, 90 - abs($lat - ($m[1] === 'june' ? 23.44 : -23.44))));
    }, $s);
  }
  return $s;
}
function day_hours($lat, $dec) { // length of the day in hours when the sun is this far north
  $c = (sin(deg2rad(-0.833)) - sin(deg2rad($lat)) * sin(deg2rad($dec))) / (cos(deg2rad($lat)) * cos(deg2rad($dec)));
  return $c >= 1 ? 0 : ($c <= -1 ? 24 : rad2deg(acos($c)) / 7.5);
}

/* ---------- units ----------
   Inside, everything is °C, m/s, hPa, mm (rain), cm (snow) and km. Only show() turns it into the owner's units, and js/core.js into the visitor's.
   name => label, how many make one of ours, decimals, what is added. Keep in step with UNITS in js/core.js; tests/units.php compares them. */
function units() {
  return array(
    'temperature' => array('C' => array('°C', 1, 1, 0), 'F' => array('°F', 1.8, 1, 32)),
    'wind' => array('m/s' => array('m/s', 1, 1, 0), 'km/h' => array('km/h', 3.6, 1, 0), 'mph' => array('mph', 2.2369363, 1, 0), 'kn' => array('kn', 1.9438445, 1, 0), 'Bft' => array('Bft', 0, 0, 0)),
    'pressure' => array('hPa' => array('hPa', 1, 1, 0), 'mbar' => array('mbar', 1, 1, 0), 'inHg' => array('inHg', 0.02952998, 2, 0), 'mmHg' => array('mmHg', 0.75006158, 1, 0)),
    'rain' => array('mm' => array('mm', 1, 1, 0), 'in' => array('in', 0.03937008, 2, 0)),
    'snow' => array('cm' => array('cm', 1, 0, 0), 'in' => array('in', 0.3937008, 1, 0)),
    'distance' => array('km' => array('km', 1, 0, 0), 'mi' => array('mi', 0.62137119, 0, 0)));
}
function unit_sets() {
  return array('metric' => array('temperature' => 'C', 'wind' => 'km/h', 'pressure' => 'hPa', 'rain' => 'mm', 'snow' => 'cm', 'distance' => 'km'),
    'uk' => array('temperature' => 'C', 'wind' => 'mph', 'pressure' => 'hPa', 'rain' => 'mm', 'snow' => 'cm', 'distance' => 'mi'),
    'us' => array('temperature' => 'F', 'wind' => 'mph', 'pressure' => 'inHg', 'rain' => 'in', 'snow' => 'in', 'distance' => 'mi'));
}
function units_of($set) { // the setting 'units' as kind => unit, without mistakes
  $sets = unit_sets(); $o = $sets[isset($set['set']) && is_string($set['set']) && isset($sets[$set['set']]) ? $set['set'] : 'metric'];
  foreach (units() as $k => $all) if (!empty($set[$k]) && is_string($set[$k]) && isset($all[$set[$k]])) $o[$k] = $set[$k];
  return $o;
}
/* The station's words for the sky, as texts of the language files. The explanations are at SKY and skyWords() in js/core.js; keep them in step. */
function sky_table() {
  return array(array('^(stopped|recent|past)\b.*snow', 'Stopped snowing'), array('^(stopped|recent|past)\b', 'Stopped raining'), array('hail', 'Hail'), array('thunder ?storm|lightning|t-?storm|thunder.+', 'Thunderstorm'), array('freezing (rain|drizzle)', 'Freezing rain'), array('sleet|ice pellets|\b(rain|drizzle)\b.*snow|snow.*\b(rain|drizzle)\b', 'Sleet'), array('light.*snow|flurr', 'Light snow'), array('moderate.*snow', 'Moderate snow'), array('heavy.*snow|blizzard', 'Heavy snow'), array('snow', 'Snowfall'), array('light.*drizzle', 'Light drizzle'), array('moderate.*drizzle', 'Moderate drizzle'), array('heavy.*drizzle', 'Heavy drizzle'), array('drizzle', 'Drizzle'), array('very heavy.*(rain|shower)', 'Very heavy rain'), array('heavy.*(rain|shower)', 'Heavy rain'), array('moderate.*(rain|shower)', 'Moderate rain'), array('light.*(rain|shower)', 'Light rain'), array('\brain', 'Raining'), array('shower', 'Showers'), array('fog', 'Fog'), array('mist', 'Mist'), array('haz[ey]|smok[ey]', 'Haze'), array('^few clouds', 'A few clouds'), array('broken|^mainly cloudy', 'Mostly cloudy'), array('^clear sky|^fine$', 'Clear skies'), array('^wind', 'Windy'));
}
function wet_bulb($t, $h) { $h = $h > 0 ? $h : 90; return $t * atan(0.151977 * sqrt($h + 8.313659)) + atan($t + $h) - atan($h - 1.676331) + 0.00391838 * pow($h, 1.5) * atan(0.023101 * $h) - 4.686035; }
function sky_words($sent, $t, $hum, $rate) {
  $t = (float)$t; $k = (float)$rate * 60; $wet = $k > 0 && $t >= 0.5 ? ($k < 2.5 ? 'Light rain' : ($k < 10 ? 'Moderate rain' : 'Heavy rain')) : ''; $o = array();
  foreach (explode('/', str_replace(array('_', ' -', '\\'), array(' ', '', '/'), strtolower($sent))) as $c) {
    if (($c = trim($c)) === '') continue;
    $w = ucfirst($c); foreach (sky_table() as $x) if (preg_match("/$x[0]/", $c)) { $w = $x[1]; break; }
    if (preg_match('/snow$|^Snowfall/', $w) && wet_bulb($t, (float)$hum) >= 0.5) $w = 'Sleet';
    if ($wet && ($w === 'Stopped raining' || $w === 'Dry')) continue;
    if ($w === 'Stopped snowing' || preg_match('/rain$|^Raining|rizzle$|^Showers|^Hail|^Thunder|^Sleet|snow$|^Snowfall/', $w)) $wet = '';
    if (!in_array($w, $o, true)) $o[] = $w;
  }
  if ($wet) $o[] = $wet;
  return $o;
}
function beaufort($ms) { $b = 0; foreach (array(1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64) as $kn) if ($ms * 1.9438445 >= $kn - 0.001) $b++; return $b; }
function convert($kind, $x, $unit) { if ($unit === 'Bft') return beaufort($x); $u = units(); $u = $u[$kind][$unit]; return $x * $u[1] + $u[3]; }
function fixed($x, $d) { return is_numeric($x) ? preg_replace('/^-(?=0(\.0+)?$)/', '', number_format((float)$x, $d, '.', '')) : '–'; }
function show($kind, $x, $units, $d = null) { // our own unit -> text with the owner's unit
  $u = units(); $u = $u[$kind][$units[$kind]];
  return is_numeric($x) ? fixed(convert($kind, (float)$x, $units[$kind]), $d === null ? $u[2] : $d) . ($kind === 'temperature' ? '' : ' ') . $u[0] : '–';
}
/* A number in one of the units Weather-Display writes -> ours. Null when the unit is not known. $diff: a difference, so without the 32 of °F */
function to_base($x, $unit, $kind, $diff = false) {
  $unit = strtolower(preg_replace('/&deg;|°|\xB0|\x{FFFD}|[\s.]/u', '', $unit));
  $k = array(
    'temperature' => array('c' => 1, 'f' => 1 / 1.8),
    'wind' => array('m/s' => 1, 'ms' => 1, 'km/h' => 1 / 3.6, 'kmh' => 1 / 3.6, 'kph' => 1 / 3.6, 'mph' => 0.44704, 'kts' => 0.5144444, 'kt' => 0.5144444, 'kn' => 0.5144444, 'knots' => 0.5144444),
    'pressure' => array('hpa' => 1, 'mb' => 1, 'mbar' => 1, 'kpa' => 10, 'inhg' => 33.863886, 'in' => 33.863886, 'inches' => 33.863886, 'mmhg' => 1.3332237),
    'rain' => array('mm' => 1, 'in' => 25.4, 'inches' => 25.4, 'cm' => 10),
    'distance' => array('km' => 1, 'kms' => 1, 'mi' => 1.609344, 'miles' => 1.609344, 'nm' => 1.852));
  if (!isset($k[$kind][$unit]) || !is_numeric($x)) return null;
  if ($unit === 'f' && !$diff) $x -= 32;
  return round($x * $k[$kind][$unit], 4);
}

/* ---------- times and dates ---------- */
/* The time zone's changes as [UTC ms, minutes ahead of UTC], so that any browser can work out local time */
function zone_list($name) {
  $o = array(); $z = new DateTimeZone($name); $from = strtotime('-2 years');
  foreach ($z->getTransitions($from, strtotime('+12 years')) ?: array(array('ts' => $from, 'offset' => $z->getOffset(new DateTime()))) as $t)
    if (!$o || $o[count($o) - 1][1] !== $t['offset'] / 60) $o[] = array($t['ts'] * 1000, $t['offset'] / 60);
  return $o;
}
/* '8:05 PM', '20:05' or '8:05_pm' -> '20:05'; '' when there is no time in it */
function hhmm($s) {
  if (!preg_match('/(\d{1,2}):(\d{2})(?::\d{2})?[\s_]*([ap])?/i', (string)$s, $m)) return '';
  $h = (int)$m[1]; if (!empty($m[3])) $h = $h % 12 + (strtolower($m[3]) === 'p' ? 12 : 0);
  return $h < 24 && $m[2] < 60 ? sprintf('%02d:%s', $h, $m[2]) : '';
}
/* '24/12/2026' -> '2026-12-24' by the order of day and month; '' when it is not a date */
function iso_date($s, $order) {
  if (!preg_match('#(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})#', (string)$s, $m)) return '';
  if (strlen($m[1]) === 4) list($y, $mo, $d) = array($m[1], $m[2], $m[3]);
  else { $y = $m[3]; list($d, $mo) = $order === 'mdy' ? array($m[2], $m[1]) : array($m[1], $m[2]); }
  if ($y < 100) $y += 2000;
  return checkdate((int)$mo, (int)$d, (int)$y) ? sprintf('%04d-%02d-%02d', $y, $mo, $d) : '';
}
function clock_time($hm, $C) { // '20:05' -> '20:05' or '8:05 pm'
  if ((int)$C['clock'] !== 12 || !preg_match('/^(\d\d):(\d\d)$/', $hm, $m)) return $hm === '' ? '–' : $hm;
  return ((int)$m[1] % 12 ?: 12) . ":$m[2]\u{a0}" . ($m[1] < 12 ? 'am' : 'pm');
}

/* ---------- the station's files ---------- */
function data_url($C) { return rtrim((string)$C['data']['folder'], '/') . '/'; } // as the browser asks for it
function data_dir($C) {
  $f = rtrim((string)$C['data']['folder'], '/');
  return $f !== '' && $f[0] === '/' ? rtrim($_SERVER['DOCUMENT_ROOT'], '/') . $f : __DIR__ . ($f === '' ? '' : "/$f");
}
/* clientraw.txt or clientrawextra.txt as a list of fields; null when it is missing, too old or caught in the middle of an upload */
function raw_file($C, $name, $least, $age = 0) {
  $f = data_dir($C) . "/$name";
  if (!is_file($f) || ($age && filemtime($f) < time() - $age)) return null;
  $s = trim((string)file_get_contents($f)); $a = preg_split('/\s+/', $s);
  return $a[0] === '12345' && strpos($s, '!!') !== false && count($a) >= $least ? $a : null;
}
/* testtags.php as name => value. Read as text, never executed. */
function read_tags($C) {
  $tags = array(); $f = data_dir($C) . '/testtags.php';
  if (is_file($f) && preg_match_all('/^\s*\$(\w+)\s*=\s*(?:"([^"\r\n]*)"|\'([^\'\r\n]*)\'|([^;"\'\r\n]*))\s*;/m', (string)file_get_contents($f), $m, PREG_SET_ORDER))
    foreach ($m as $r) {
      $v = isset($r[4]) && $r[4] !== '' ? $r[4] : (isset($r[3]) && $r[3] !== '' ? $r[3] : $r[2]);
      $tags[$r[1]] = trim(html_entity_decode(iconv('ISO-8859-1', 'UTF-8', $v), ENT_QUOTES, 'UTF-8'));
    }
  return $tags;
}
/* The units Weather-Display names in testtags.php */
function tag_units($tags) {
  $o = array('temperature' => 'C', 'wind' => 'kts', 'pressure' => 'hPa', 'rain' => 'mm', 'distance' => 'km');
  foreach (array('temperature' => 'uomtemp', 'wind' => 'uomwind', 'pressure' => 'uombaro', 'rain' => 'uomrain', 'distance' => 'uomdistance') as $k => $n)
    if (!empty($tags[$n]) && to_base(1, $tags[$n], $k) !== null) $o[$k] = $tags[$n];
  if (empty($tags['uomdistance']) && to_base(1, $o['rain'], 'rain') > 1) $o['distance'] = 'mi';
  return $o;
}
/* Which comes first in the station's dates, the day or the month. Found by comparing with clientraw.txt, which gives them separately. */
function date_order($C, $tags, $raw) {
  if (in_array($C['data']['date_order'], array('dmy', 'mdy'), true)) return $C['data']['date_order'];
  if ($raw && isset($tags['date']) && preg_match('#^(\d{1,2})[/.-](\d{1,2})[/.-]#', $tags['date'], $m) && $m[1] !== $m[2]) {
    if ((int)$m[1] === (int)$raw[35] && (int)$m[2] === (int)$raw[36]) return 'dmy';
    if ((int)$m[2] === (int)$raw[35] && (int)$m[1] === (int)$raw[36]) return 'mdy';
  }
  foreach (array('date', 'dateoflastrainalways', 'moonrisedate', 'moonsetdate') as $k) // any day after the 12th tells it too
    if (isset($tags[$k]) && preg_match('#^(\d{1,2})[/.-](\d{1,2})[/.-]#', $tags[$k], $m)) { if ($m[1] > 12) return 'dmy'; if ($m[2] > 12) return 'mdy'; }
  return strpos(tag_units($tags)['temperature'], 'F') !== false ? 'mdy' : 'dmy';
}
/* The values the pages use, all in our units and with ISO dates and 24-hour times */
function station_tags($tags, $order) {
  $U = tag_units($tags); $o = array();
  $num = function ($k, $kind, $diff = false) use ($tags, $U, &$o) { // "4.6 mph   N" becomes "2.0564 N"
    if (!isset($tags[$k]) || !preg_match('/^\s*([-+]?\d+(?:[.,]\d+)?)\s*([^\s\d]*)\s*(\w*)\s*$/u', $tags[$k], $m)) return;
    $x = str_replace(',', '.', $m[1]); $dir = $m[3] !== '' ? $m[3] : (preg_match('/^[NESW]{1,3}$/', $m[2]) ? $m[2] : '');
    $v = $m[2] !== '' && $m[2] !== $dir ? to_base($x, $m[2], $kind, $diff) : null; if ($v === null) $v = to_base($x, $U[$kind], $kind, $diff);
    $o[$k] = $v . ($dir === '' ? '' : " $dir");
  };
  foreach (array(0, 5, 10, 15, 20, 30, 45, 60, 75, 90, 105, 120) as $m) {
    foreach (array('temp' => 'temperature', 'wind' => 'wind', 'gust' => 'wind', 'baro' => 'pressure', 'rain' => 'rain') as $k => $kind) $num("$k{$m}minuteago", $kind);
    foreach (array('dir', 'hum') as $k) if (isset($tags["$k{$m}minuteago"])) $o["$k{$m}minuteago"] = $tags["$k{$m}minuteago"];
  }
  $num('temp24hoursago', 'temperature'); $num('dewchangelasthour', 'temperature', true);
  foreach (array('maxgsthr', 'maxgustyest', 'maxaverageyest') as $k) $num($k, 'wind');
  foreach (array('raincurrentweek', 'hourrn', 'VPet') as $k) $num($k, 'rain');
  foreach (array('windruntoday', 'windruntodatethismonth', 'windruntodatethisyear', 'lighteningdistance') as $k) $num($k, 'distance');
  foreach (explode(' ', 'humchangelasthour highuv highuvyest windowsuptime freememory Startimedate wdversiononly dayswithrainyear daysTmaxGT30C daysTmaxGT25C daysTminLT0C daysTminLTm15C maxgstdirectionletter maxavgdirectionletter '
    . 'lighteningcountlast30minutes lighteningcountlasthour lighteningcountlast12hour lighteningcountmonth lighteningcountyear') as $k) if (isset($tags[$k])) $o[$k] = $tags[$k];
  foreach (array('highuvtime', 'highuvyesttime', 'timeoflastrainalways', 'time') as $k) if (isset($tags[$k])) $o[$k] = hhmm($tags[$k]);
  foreach (array('date', 'dateoflastrainalways') as $k) if (isset($tags[$k])) $o[$k] = iso_date($tags[$k], $order);
  if (isset($tags['lighteningcountlasttime']) && ($d = iso_date($tags['lighteningcountlasttime'], $order)) && ($h = hhmm($tags['lighteningcountlasttime']))) $o['laststrike'] = "$d $h";
  return $o;
}
/* Is there such a sensor? The settings decide, or a value above 0 in the station's records of today, yesterday, the month or the year. */
function has_sensor($C, $name, $extra, $tags) {
  $s = $C['sensors'][$name]; if ($s === true || $s === false) return $s;
  if ($name === 'lightning') { foreach (array('month', 'year') as $k) if (isset($tags["lighteningcount$k"]) && (float)$tags["lighteningcount$k"] > 0) return true; return false; }
  foreach ($name === 'uv' ? array(666, 678) : array(817, 791, 660, 672) as $i) if ($extra && isset($extra[$i]) && (float)$extra[$i] > 0) return true;
  return false;
}

/* ---------- the pages ---------- */
/* Every page that this station has, in the order of the menu: group => page => title. The browser gets this list, so it is decided only here. */
function site_menu($C, $has) {
  $P = $C['pages'];
  $on = function ($p) use ($P, $C, $has) {
    if (empty($P[$p])) return false;
    switch ($p) {
      case 'forecast': return $C['forecast']['service'] !== '' && $C['forecast']['key'] !== '';
      case 'advisory': return $C['warnings']['service'] !== '';
      case 'meteoblue': return $C['meteoblue'] !== '';
      case 'uv': return (bool)$C['uv_forecast'];
      case 'quake': return (bool)$C['earthquakes']['on'];
      case 'lightning': return $C['lightning_map'] || $has['lightning'];
      case 'history': return $has['reports'];
      case 'graphs': case 'trends': return $has['extra'];
      case 'links': return (bool)$C['links'];
    }
    return true;
  };
  $all = array('Forecast & Advisories' => array('forecast' => 'Forecast details', 'advisory' => 'Advisories', 'meteoblue' => 'Meteoblue Forecast', 'uv' => 'UV Index Forecast'),
    'Almanac' => array('trends' => 'Weather Trends', 'graphs' => 'Station Graphs', 'history' => 'Station Monthly Reports', 'astronomy' => 'Sun/Moon Almanac', 'quake' => 'Earthquake activity', 'lightning' => 'Lightning data'));
  $menu = array(array('Home', 'home'));
  foreach ($all as $group => $pages) {
    $o = array(); foreach ($pages as $p => $title) if ($on($p)) $o[] = array($title, $p);
    if (count($o) === 1) $menu[] = $o[0]; elseif ($o) $menu[] = array($group, 0, $o); // one page needs no group
  }
  $own = array(); foreach ($C['own_pages'] as $p => $x) if (preg_match('/^[a-z][a-z0-9-]*$/', $p) && !isset($P[$p]) && $p !== 'home') $own[] = array($x['title'], $p, null, 1);
  $rest = array(); foreach (array('links' => 'Links', 'about' => 'About', 'status' => 'Status') as $p => $title) if ($on($p)) $rest[] = array($title, $p);
  $room = 5 - (count($menu) - 1) - count($C['menu_links']); // more than five would not fit beside the name of the site
  if (count($own) + count($rest) <= $room) $menu = array_merge($menu, $own, $rest);
  elseif (count($own) < $room && count($rest) > 1) $menu = array_merge($menu, $own, array(array('More', 0, $rest)));
  else $menu[] = array('More', 0, array_merge($own, $rest));
  foreach (array('glossary' => 'Glossary', 'sitemap' => 'Website Map') as $p => $title) if ($on($p)) $menu[] = array($title, $p);
  return $menu;
}
function site_titles($menu) { $o = array(); foreach ($menu as $m) if (!empty($m[2])) { foreach ($m[2] as $x) $o[$x[1]] = $x[0]; } elseif ($m[1] !== 'home') $o[$m[1]] = $m[0]; return $o; }
/* What the station has, from its files. Remembered for 5 minutes, because every page asks. */
function station_has($C, $fresh = false) {
  $f = $C['cache'] . '/has.json';
  if (!$fresh && is_file($f) && filemtime($f) > time() - 300 && is_array($o = json_decode((string)file_get_contents($f), true)) && isset($o['tags'])) return $o;
  $x = raw_file($C, 'clientrawextra.txt', 800); $tags = read_tags($C); $dir = data_dir($C);
  $o = array('extra' => (bool)$x, 'tags' => (bool)$tags, 'reports' => (bool)report_months($C), 'graphs' => array());
  foreach (array('solar', 'uv', 'lightning') as $s) $o[$s] = has_sensor($C, $s, $x, $tags);
  foreach (array('curr24hourgraph', 'curr72hourgraph', 'monthtodate') as $g) if (is_file("$dir/$g.gif")) $o['graphs'][] = $g;
  if (is_dir($C['cache']) && is_writable($C['cache'])) file_put_contents($f, json_encode($o), LOCK_EX);
  return $o;
}
/* The warnings that are shown: from the chosen level, not over yet, and starting within two days. The services also send green ones, "nothing to warn about". */
function alerts_now($all, $level) {
  $o = array(); foreach ($all as $a) if ($a['level'] >= $level && $a['to'] > time() && $a['from'] < time() + 86400 * 2) $o[] = $a;
  return $o;
}
function report_months($C) { // '202612', newest first
  $o = array(); $dir = data_dir($C);
  foreach (glob("$dir/*.htm") ?: array() as $f)
    if (preg_match('/^(January|February|March|April|May|June|July|August|September|October|November|December)(\d{4})\.htm$/', basename($f), $m)) $o[] = $m[2] . date('m', strtotime("1 $m[1] 2000"));
  rsort($o); return $o;
}
/* Your own page in this language: the file next to it with the language in its name comes first */
function own_page($C, $p, $l) {
  $f = isset($C['own_pages'][$p]['file']) ? __DIR__ . '/' . $C['own_pages'][$p]['file'] : '';
  $g = preg_replace('/(\.\w+)$/', ".$l$1", $f);
  return $f === '' ? '' : (is_file($g) ? (string)file_get_contents($g) : (is_file($f) ? (string)file_get_contents($f) : ''));
}
