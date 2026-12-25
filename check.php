<?php
// Weatherclerk, https://weatherclerk.org, MIT License
/* Tells the person who sets up the site what works and what is missing. It shows no keys. Switch it off with 'check' => false in settings.php.
   On a command line:  php check.php */
if (PHP_VERSION_ID < 70200) exit('Weatherclerk needs PHP 7.2 or newer. This server runs PHP ' . PHP_VERSION . '. Most hosts let you choose the version in their control panel.');
define('WEATHERCLERK_CHECK', 1);
require __DIR__ . '/api.php';
$cli = PHP_SAPI === 'cli';
if (!$cli) { header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); }
if (!$C['check'] && $C['ready'] && !$cli) { http_response_code(404); exit('Not found'); }
$S = $C['station']; $list = array(); $part = '';
$say = function ($ok, $what, $help = '') use (&$list, &$part) { $list[] = array($ok, $part, $what, $help); }; // $ok: 1 right, 0 could be better, -1 wrong
$ago = function ($s) { return $s < 120 ? "$s seconds" : ($s < 7200 ? round($s / 60) . ' minutes' : ($s < 172800 ? round($s / 3600) . ' hours' : round($s / 86400) . ' days')); };

$part = 'The server';
$say(1, 'PHP ' . PHP_VERSION);
foreach (array('curl' => array(-1, 'the forecast, the warnings and the UV index'), 'json' => array(-1, 'everything'), 'iconv' => array(-1, 'the files of Weather-Display'), 'zlib' => array(0, 'the earthquake map')) as $x => $w)
  if (!extension_loaded($x)) $say($w[0], "The PHP extension $x is missing", "It is needed for $w[1]. Switch it on in the control panel of your host.");
if (!is_dir($C['cache'])) @mkdir($C['cache']);
if (is_writable($C['cache'])) $say(1, 'The folder cache can be written'); else $say(-1, 'The folder cache cannot be written', 'Give the web server the right to write there (755 or 775 in your FTP program). Without it there is no forecast and no warnings.');

$part = 'settings.php';
if ($C['wrong']) $say(-1, 'The settings cannot be read', $C['wrong']);
elseif (!$C['ready']) $say(-1, 'There is no settings.php yet', 'Copy settings.example.php to settings.php and enter your station there.');
else {
  $say(1, 'The settings can be read');
  $read = function ($f) { return require $f; }; $own = $read(settings_file()); $all = $read(__DIR__ . '/settings.example.php');
  $look = function ($own, $all, $path) use (&$look, $say) {
    foreach ($own as $k => $v) {
      if (!array_key_exists($k, $all)) { $near = ''; $far = 3; foreach ($all as $a => $x) if (($d = levenshtein((string)$k, (string)$a)) < $far) { $near = $a; $far = $d; } $say(0, 'Unknown setting ' . $path . "'$k'", $near ? "Did you mean '$near'?" : 'It does nothing. Look it up in settings.example.php.'); }
      elseif (is_array($v) && is_array($all[$k]) && $all[$k] && !isset($all[$k][0]) && $k !== 'own_pages') $look($v, $all[$k], "$path'$k' / ");
    }
  };
  $look($own, $all, '');
  $o = isset($own['station']) && is_array($own['station']) ? $own['station'] : array();
  if (!isset($o['latitude'], $o['longitude'])) $say(-1, 'The coordinates of the station are missing', "Enter 'latitude' and 'longitude' under 'station'. The sun, the moon, the forecast and the maps depend on them.");
  elseif (!is_numeric($o['latitude']) || !is_numeric($o['longitude']) || abs($o['latitude']) > 90 || abs($o['longitude']) > 180) $say(-1, 'The coordinates cannot be right', 'Write them as numbers with a point: 39.80 and -89.65.');
  else $say(1, place_name($C, default_lang($C)) . ', ' . abs($S['latitude']) . ($S['latitude'] < 0 ? '° south, ' : '° north, ') . abs($S['longitude']) . ($S['longitude'] < 0 ? '° west' : '° east'), 'Is this the place? A wrong sign is a common mistake.');
  if (empty($o['name'])) $say(-1, "The name of the place is missing ('station' / 'name')");
  if (empty($o['time_zone'])) $say(-1, 'The time zone is missing', 'Choose it from https://www.php.net/timezones');
  elseif ($S['time_zone'] !== $o['time_zone']) $say(-1, 'There is no time zone "' . $o['time_zone'] . '"', 'Choose it from https://www.php.net/timezones');
  else $say(1, $S['time_zone'] . ', where it is now ' . date('H:i') . ' on ' . date('j F Y'));
  foreach ((array)$C['languages']['offered'] as $l) if (!is_file(lang_file($l))) $say(0, "There is no file for the language \"$l\"", 'The folder lang has: ' . implode(', ', array_map(function ($f) { return basename($f, '.js'); }, glob(__DIR__ . '/lang/*.js'))));
  $say(1, 'Languages: ' . implode(', ', array_map(function ($l) { $w = lang_words($l); return isset($w['_name']) ? $w['_name'] : $l; }, array_keys($C['langs']))));
  foreach (array('photo', 'icon', 'share', 'css') as $k) if ($C['look'][$k] && !is_file(__DIR__ . '/' . $C['look'][$k])) $say(0, "The file for 'look' / '$k' is missing: " . $C['look'][$k]);
  foreach ($C['own_pages'] as $p => $x) { if (!preg_match('/^[a-z][a-z0-9-]*$/', $p)) $say(0, "The own page '$p' needs another short name", 'Only small letters, digits and -, beginning with a letter.'); if (empty($x['file']) || !is_file(__DIR__ . '/' . $x['file'])) $say(0, "The file of your page '$p' is missing"); }
}

$part = 'The files from Weather-Display';
$dir = data_dir($C); $raw = null; $extra = null; $tags = array(); $shown = $C['data']['folder'] === '' ? 'this folder' : 'the folder "' . $C['data']['folder'] . '"';
if (!is_dir($dir)) $say(-1, "There is no folder \"{$C['data']['folder']}\"", "Enter the folder that Weather-Display uploads to under 'data' / 'folder', seen from the folder of this file.");
else {
  $f = "$dir/clientraw.txt";
  if (!is_file($f)) $say(-1, "clientraw.txt is not in $shown", 'In Weather-Display: Setup, Client Raw / Live Data. Switch on the upload of clientraw.txt. Without this file there is no website.');
  elseif (!($raw = raw_file($C, 'clientraw.txt', 100))) $say(-1, 'clientraw.txt is there but it is not complete', 'It should begin with 12345 and end with !!. Load this page again in a minute; perhaps it was being uploaded.');
  else {
    $old = time() - filemtime($f);
    if ($old > 3600) $say(-1, 'clientraw.txt is ' . $ago($old) . ' old', 'Is Weather-Display running, and does the upload work?'); else $say(1, 'clientraw.txt, ' . $ago($old) . ' old', $old > 300 ? 'For live values, let Weather-Display upload it every minute or more often.' : '');
    $there = mktime((int)$raw[29], (int)$raw[30], (int)$raw[31], (int)$raw[36], (int)$raw[35], (int)$raw[141]); $off = $there - filemtime($f);
    if ($old < 3600 && abs($off) > 900) $say(0, 'The clock of the station shows ' . sprintf('%02d:%02d', $raw[29], $raw[30]) . ', but in ' . $S['time_zone'] . ' it was ' . date('H:i', filemtime($f)), 'Check the time zone here and the clock of the computer with Weather-Display.');
  }
  if ($extra = raw_file($C, 'clientrawextra.txt', 700)) $say(1, 'clientrawextra.txt'); else $say(0, 'clientrawextra.txt is missing or not complete', 'It brings the graphs, the values of yesterday and the records. In Weather-Display it is switched on beside clientraw.txt.');
  $tags = read_tags($C);
  if (count($tags) > 20) { $U = tag_units($tags); $order = date_order($C, $tags, $raw); $say(1, 'testtags.php, written in ' . implode(', ', $U), 'Dates are read as ' . ($order === 'mdy' ? 'month/day/year' : 'day/month/year') . (isset($tags['date']) ? ", so \"$tags[date]\" is " . (iso_date($tags['date'], $order) ?: 'not a date') : '') . ". If that is wrong, set 'data' / 'date_order'."); }
  else $say(0, 'testtags.php is missing', 'It brings the trends of the last two hours, UV and rain records, and lightning. In Weather-Display it is part of the PHP template files. Upload it every 5 to 10 minutes.');
  $m = report_months($C); if ($m) $say(1, count($m) . ' monthly reports, from ' . end($m) . ' to ' . $m[0]); else $say(0, 'No monthly reports', 'They are files such as ' . date('FY') . '.htm. Let Weather-Display upload them to the same folder for the page with the months.');
  if ($raw) { $h = station_has($C, true); $n = array(); foreach (array('solar' => 'solar radiation', 'uv' => 'UV', 'lightning' => 'lightning') as $k => $x) $n[] = $x . ': ' . ($h[$k] ? 'yes' : 'no'); $say(1, 'Sensors. ' . implode(', ', $n), "If one is wrong, set it under 'sensors'."); }
}

$part = 'Services from other websites';
$try = function ($name, $do, $help) use ($say) { try { $r = $do(); $say(1, $name . ($r ? ": $r" : ' works')); } catch (Throwable $e) { $say(-1, "$name: " . $e->getMessage(), $help . ' After a failure Weatherclerk waits 5 minutes before it asks again.'); } };
if ($C['forecast']['key'] === '') $say(0, 'No forecast', "It needs a key, free for owners of a station on Weather Underground. Enter it under 'forecast' / 'key'.");
elseif (!is_file($f = __DIR__ . '/services/' . basename($C['forecast']['service']) . '.php')) $say(-1, 'There is no forecast service "' . $C['forecast']['service'] . '"');
else $try('Forecast', function () use ($C, $f) { $give = require $f; $r = $give($C, default_lang($C), forecast_set($C['now_units'])); return count($r['items']) . ' parts of days'; }, 'Is the key right, and is the station still sending data to Weather Underground?');
if ($C['warnings']['service'] === '') $say(0, 'No official warnings', "In Europe and the USA they can be switched on under 'warnings'.");
elseif (!is_file($f = __DIR__ . '/services/' . basename($C['warnings']['service']) . '.php')) $say(-1, 'There is no warnings service "' . $C['warnings']['service'] . '"');
else {
  $W = require $f; $try('Warnings from ' . $W['name'], function () use ($C, $W) { $r = $W['get']($C, default_lang($C)); $n = count(alerts_now($r['alerts'], $C['warnings']['level'])); return $n ? "$n for your area now" : 'none for your area now'; }, 'Is the name of the country right? It is the English name, with - for spaces, such as united-kingdom.');
  if ($C['warnings']['service'] === 'meteoalarm' && !$C['warnings']['areas']) $say(-1, "No areas are chosen, so warnings are never shown", "Enter the codes of your area under 'warnings' / 'areas'. The areas with a warning at this moment are listed below; look again on a day with warnings in your area.");
  if ($C['warnings']['service'] === 'meteoalarm') try {
    $codes = array(); $j = meteoalarm_feed($C);
    foreach ($j['warnings'] as $w) foreach (isset($w['alert']['info']) ? $w['alert']['info'] : array() as $i) foreach (isset($i['area']) ? $i['area'] : array() as $a) foreach (isset($a['geocode']) ? $a['geocode'] : array() as $g) if (isset($g['value']) && isset($g['valueName']) && $g['valueName'] === 'EMMA_ID') $codes[$g['value']] = $a['areaDesc'];
    ksort($codes); $t = array(); foreach ($codes as $k => $v) $t[] = "$k $v"; if ($t) $say(1, 'Areas with a warning now', implode(', ', $t));
  } catch (Throwable $e) {}
}
if ($C['uv_forecast'] && !empty($C['pages']['uv'])) $try('UV forecast', function () use ($C) { fetch('uv.html', uv_address($C), 3600, 'has_uv'); return ''; }, 'The service may be down for a while.');

if ($cli) { $p = ''; foreach ($list as $l) { if ($l[1] !== $p) echo "\n" . ($p = $l[1]) . "\n"; echo ($l[0] > 0 ? '  ok     ' : ($l[0] ? '  WRONG  ' : '  -      ')) . $l[2] . "\n" . ($l[3] ? '         ' . $l[3] . "\n" : ''); } exit(array_filter($list, function ($l) { return $l[0] < 0; }) ? 1 : 0); }
$bad = count(array_filter($list, function ($l) { return $l[0] < 0; })); $e = function ($s) { return preg_replace('#https://[\w./-]+#', '<a href="$0">$0</a>', htmlspecialchars($s)); };
?>
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Weatherclerk: is everything right?</title><link rel="stylesheet" href="css/style.css">
<style>.ck{margin:0;padding:0;list-style:none}.ck li{padding:9px 0 9px 34px;border-top:1px solid #dfe6ec;position:relative}.ck li:first-child{border-top:0}.ck svg{position:absolute;left:4px;top:12px;width:20px;height:20px}.ck small{display:block;color:#5b6873;font-size:15px;line-height:21px}</style></head>
<body><main class="wrap" style="max-width:760px;padding-top:36px;padding-bottom:50px">
<h1><?= $bad ? ($bad === 1 ? 'One thing needs your attention' : "$bad things need your attention") : 'Everything that is needed works' ?></h1>
<p>This page is for you, not for your visitors. Load it again after each change. When you are done, set <code>'check' =&gt; false</code> in settings.php. <a href="./">To the website</a></p>
<?php $p = ''; foreach ($list as $i => $l) {
  if ($l[1] !== $p) { echo ($p ? '</ul></div>' : '') . '<div class="card box"><h2>' . $e($l[1]) . '</h2><ul class="ck">'; $p = $l[1]; }
  echo '<li><svg viewBox="0 0 20 20" role="img" aria-label="' . ($l[0] > 0 ? 'Right' : ($l[0] ? 'Wrong' : 'Could be better')) . '">' . ($l[0] > 0 ? '<circle cx="10" cy="10" r="9" fill="#2e7d32"/><path d="M5.5 10.5l3 3 6-7" stroke="#fff" stroke-width="2" fill="none"/>' : ($l[0] ? '<circle cx="10" cy="10" r="9" fill="#c62828"/><path d="M6.5 6.5l7 7m0-7l-7 7" stroke="#fff" stroke-width="2"/>' : '<circle cx="10" cy="10" r="9" fill="#5b6873"/><path d="M6 10h8" stroke="#fff" stroke-width="2"/>')) . '</svg>' . $e($l[2]) . ($l[3] ? '<small>' . $e($l[3]) . '</small>' : '') . '</li>';
} ?></ul></div></main></body></html>
