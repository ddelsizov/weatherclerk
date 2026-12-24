<?php
// Small JSON endpoint for the few things a browser cannot get by itself.
//   ?q=station                    values that exist only in testtags.php, plus file times
//   ?q=forecast&lang=bg&units=us  forecast (keeps the key private)
//   ?q=alerts&lang=bg             official warnings for the area
//   ?q=uv                         KNMI/TEMIS UV index forecast
//   ?q=months                     monthly reports in the data folder
//   ?q=map                        outline of the countries around the station, for the earthquake map
//   ?q=own&p=webcam&lang=bg       one of the owner's own pages
error_reporting(0);
ini_set('zlib.output_compression', '1');
require __DIR__ . '/lib.php';
require __DIR__ . '/page.php'; // forecast_items()
$C = settings();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function out($data, $code = 200, $keep = 60) {
  if (defined('WEATHERCLERK_CHECK')) throw new Exception(isset($data['error']) ? $data['error'] : 'error'); // check.php wants to say it in its own words
  http_response_code($code);
  header('Cache-Control: ' . ($code === 200 ? "max-age=$keep" : 'no-store'));
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
  exit;
}

// Cached download. An old copy (up to a day) is better than nothing if the source is down.
// Only one request at a time contacts the source, and after a failure nobody does for 5 minutes.
function fetch($name, $url, $ttl, $valid) {
  global $C;
  $file = $C['cache'] . '/' . $name;
  $copy = function ($age) use ($file) {
    clearstatcache();
    return is_file($file) && filemtime($file) + $age > time() && filemtime($file) >= @filemtime(settings_file()) ? file_get_contents($file) : false; // new settings: ask again
  };
  if (($body = $copy($ttl)) !== false) return $body;
  $old = function () use ($copy) {
    if (($body = $copy(86400)) !== false) return $body;
    out(array('error' => 'source unavailable'), 502);
  };
  if (!is_dir($C['cache'])) @mkdir($C['cache']);
  if (is_file("$file.fail") && filemtime("$file.fail") + 300 > time() && filemtime("$file.fail") >= @filemtime(settings_file())) return $old();
  $lock = is_writable($C['cache']) ? fopen("$file.lock", 'c') : false;
  if (!$lock) { // without a cache every visitor would use up the forecast key
    error_log('api.php: the cache folder is not writable');
    out(array('error' => 'cache folder is not writable'), 500);
  }
  if (!flock($lock, LOCK_EX | LOCK_NB)) { // another request is already asking
    if (($body = $copy(86400)) !== false) return $body;
    for ($i = 0; $i < 12; $i++) { usleep(250000); if (($body = $copy($ttl)) !== false) return $body; }
    out(array('error' => 'source unavailable'), 503);
  }
  if (($body = $copy($ttl)) !== false) return $body; // it arrived just before we got the lock
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
    CURLOPT_FOLLOWLOCATION => true, CURLOPT_ENCODING => '', CURLOPT_USERAGENT => 'Weatherclerk (weather station website; +https://github.com/ddelsizov/weatherclerk)',
  ));
  $body = curl_exec($ch);
  $ok = $body !== false && curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200 && call_user_func($valid, $body);
  if ($ok) {
    $tmp = $file . '.' . getmypid();
    if (file_put_contents($tmp, $body) !== false) rename($tmp, $file);
    if (is_file("$file.fail")) unlink("$file.fail");
    return $body;
  }
  touch("$file.fail");
  return $old();
}

// Rain and evapotranspiration by day of month, from a Weather-Display monthly report. Null if there is no daily data.
function report_days($dir, $ts) {
  $f = "$dir/" . date('FY', $ts) . '.htm';
  $s = is_file($f) ? strip_tags((string)file_get_contents($f)) : '';
  if (stripos($s, 'Extremes for day') === false) return null;
  $r = array('rain' => array(), 'et' => array());
  $p = stripos($s, 'Daily rain totals');
  if ($p !== false && preg_match_all('/([\d.]+)\s*(mm|in)\.?\s+on day\s+(\d+)/i', substr($s, $p), $m, PREG_SET_ORDER))
    foreach ($m as $x) $r['rain'][(int)$x[3]] = to_base($x[1], $x[2], 'rain');
  if (preg_match_all('/^\s*(\d{1,2})\s+[\d:.]+\s*hrs\s*,ET\s*:\s*([\d.]+)\s*(mm|in)?/mi', $s, $m, PREG_SET_ORDER))
    foreach ($m as $x) $r['et'][(int)$x[1]] = to_base($x[2], empty($x[3]) ? 'mm' : $x[3], 'rain');
  return $r;
}

// Totals that Weather-Display reports as 0: added up from the daily lists. They run up to yesterday.
function report_sums($dir) {
  $now = time(); $day = (int)date('j'); $y = (int)date('Y'); $mo = (int)date('n');
  $cur = report_days($dir, $now);
  if ($cur === null && $day === 1) $cur = array('rain' => array(), 'et' => array());
  $last = report_days($dir, mktime(12, 0, 0, $mo - 1, 1, $y));
  $yes = report_days($dir, mktime(12, 0, 0, $mo, $day - 1, $y)); $yd = (int)date('j', mktime(12, 0, 0, $mo, $day - 1, $y));
  $year = 0;
  for ($i = 1; $i <= $mo && $year !== null; $i++) {
    $r = report_days($dir, mktime(12, 0, 0, $i, 1, $y - 1));
    if ($r === null) { $year = null; break; }
    foreach ($r['rain'] as $d => $mm) if ($i < $mo || $d <= $day) $year += $mm;
  }
  return array(
    'rainDays' => $cur === null ? null : count($cur['rain']),
    'rainLastMonth' => $last === null ? null : round(array_sum($last['rain']), 2),
    'rainLastYear' => $year === null ? null : round($year, 2),
    'etYesterday' => isset($yes['et'][$yd]) ? $yes['et'][$yd] : null,
    'etMonth' => $cur === null ? null : round(array_sum($cur['et']), 2));
}

const UV_LINE = '#<td[^>]*>(?:&nbsp;|\s)*(\d{1,2} \w{3} \d{4})\s*</td>\s*<td[^>]*>\s*([\d.]+)\s*</td>#i'; // a day and its UV index in the table of temis.nl
function uv_address($C) { return 'https://www.temis.nl/uvradiation/nrt/uvindex.php?lon=' . $C['station']['longitude'] . '&lat=' . $C['station']['latitude']; }
function has_uv($s) { return (bool)preg_match(UV_LINE, $s); }
function has_list($s, $k) { $j = json_decode($s, true); return isset($j[$k]) && is_array($j[$k]); }
if (defined('WEATHERCLERK_CHECK')) return; // check.php only needs the functions

$get = function ($k) { return isset($_GET[$k]) && is_string($_GET[$k]) ? $_GET[$k] : ''; };
$lang = isset($C['langs'][$get('lang')]) ? $get('lang') : default_lang($C);
$q = $get('q');

if ($q === 'station') {
  $dir = data_dir($C);
  if (!is_dir($dir)) out(array('error' => 'no data folder'), 500);
  $all = read_tags($C); $raw = raw_file($C, 'clientraw.txt', 142);
  $month = "$dir/" . date('FY') . '.htm';
  if (!is_file($month)) $month = "$dir/" . date('FY', strtotime('first day of last month')) . '.htm';
  $t = function ($f) { return is_file($f) ? filemtime($f) : null; };
  out(array('now' => time(), 'tags' => $all ? station_tags($all, date_order($C, $all, $raw)) : null, 'sums' => report_sums($dir), 'files' => array(
    'realtime' => $t("$dir/clientraw.txt"), 'extra' => $t("$dir/clientrawextra.txt"), 'ftp' => $t("$dir/testtags.php"), 'month' => $t($month))));
}

if ($q === 'forecast') {
  if ($C['forecast']['key'] === '' || !preg_match('/^[\w.]+$/', $C['forecast']['service']) || !is_file($f = __DIR__ . '/services/' . $C['forecast']['service'] . '.php')) out(array('error' => 'no forecast'), 404);
  $units = in_array($get('units'), array('us', 'uk', 'metric', 'ms'), true) ? $get('units') : 'metric';
  $give = require $f; out($give($C, $lang, $units));
}

if ($q === 'alerts') {
  if (!in_array($C['warnings']['service'], array('meteoalarm', 'nws'), true)) out(array('error' => 'no warnings'), 404);
  $service = require __DIR__ . '/services/' . $C['warnings']['service'] . '.php';
  $d = $service['get']($C, $lang); $res = array();
  foreach ($d['alerts'] as $a) if ($a['level'] >= $C['warnings']['level'] && $a['to'] > time() && $a['from'] < time() + 86400 * 2) $res[] = $a;
  usort($res, function ($a, $b) { return $b['level'] - $a['level'] ?: $a['from'] - $b['from']; });
  out(array('time' => $d['time'], 'stale' => $d['time'] < time() - 3600, 'alerts' => $res)); // stale: the service has not answered for an hour, so newer warnings may be missing
}

if ($q === 'uv') {
  if (!$C['uv_forecast']) out(array('error' => 'switched off'), 404);
  preg_match_all(UV_LINE, fetch('uv.html', uv_address($C), 3600, 'has_uv'), $m, PREG_SET_ORDER);
  $res = array();
  foreach ($m as $r) if (($d = date('Y-m-d', strtotime($r[1]))) >= date('Y-m-d')) $res[] = array('date' => $d, 'uv' => (float)$r[2]);
  out(array('days' => $res));
}

if ($q === 'months') out(report_months($C));

if ($q === 'map') { // worked out once for each place and radius, then kept
  require __DIR__ . '/map.php';
  $S = $C['station']; $R = $C['earthquakes']['radius']; $f = $C['cache'] . "/map-$S[latitude]-$S[longitude]-$R.json";
  $d = is_file($f) && filemtime($f) > filemtime(__DIR__ . '/img/world.txt.gz') ? json_decode((string)file_get_contents($f), true) : null;
  if (!$d) { $d = area_map(__DIR__ . '/img/world.txt.gz', $S['latitude'], $S['longitude'], $R); if (is_writable($C['cache'])) file_put_contents($f, json_encode($d), LOCK_EX); }
  out($d, 200, 86400);
}

if ($q === 'own') {
  $s = own_page($C, $get('p'), $lang);
  out($s === '' ? array('error' => 'no such page') : array('html' => $s), $s === '' ? 404 : 200);
}

out(array('error' => 'unknown request'), 400);
