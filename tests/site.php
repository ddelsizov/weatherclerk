<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Opens every page of the made-up stations in every language, without a browser, and looks for errors.   php tests/site.php
require __DIR__ . '/../dev/demo.php';
$root = dirname(__DIR__); $port = 18000 + getmypid() % 2000; $bad = 0; $n = 0; $log = tempnam(sys_get_temp_dir(), 'weatherclerk');
$server = proc_open(PHP_BINARY . " -d display_errors=1 -d error_reporting=-1 -S 127.0.0.1:$port -t " . escapeshellarg($root) . ' ' . escapeshellarg("$root/dev/router.php"), array(1 => array('file', $log, 'w'), 2 => array('file', $log, 'a')), $pipes);
register_shutdown_function(function () use ($server, $log) { foreach (array(proc_get_status($server)['pid']) as $p) proc_terminate($server); @unlink($log); });
for ($i = 0; $i < 50 && !($c = @fsockopen('127.0.0.1', $port)); $i++) usleep(100000);
if (!$c) exit("The server did not start.\n"); fclose($c);
$get = function ($path, $demo, $more = '') use ($port, &$code) {
  $f = fopen("http://127.0.0.1:$port/$path", 'r', false, stream_context_create(array('http' => array('ignore_errors' => true, 'timeout' => 30, 'header' => "Cookie: weatherclerk_demo=$demo\r\n$more"))));
  $h = stream_get_meta_data($f); $code = (int)substr($h['wrapper_data'][0], 9, 3); $s = stream_get_contents($f); fclose($f); return $s;
};
$check = function ($ok, $what) use (&$bad, &$n) { $n++; if (!$ok) { $bad++; echo "WRONG $what\n"; } };
$errors = '/(<b>|PHP )?(Warning|Notice|Deprecated|Fatal error|Parse error)(<\/b>)?:\s/';
foreach (array_keys(demo_stations()) as $d) {
  $map = $get('sitemap.php', $d); $check($code === 200 && preg_match_all('#<loc>http://[^/]+/([^<]*)</loc>#', $map, $m) && @simplexml_load_string($map), "$d: sitemap.php"); $list = $m[1];
  foreach ($list as $u) { $u = html_entity_decode($u); $s = $get($u, $d); $check($code === 200 && !preg_match($errors, $s) && preg_match('/<h1[^>]*>[^<]+<\/h1>/', $s) && strpos($s, 'var CONFIG = {') && !preg_match('/\{(place|region|t:|km|wind|june)|NaN|undefined/', strip_tags(preg_replace('#<script.*?</script>#s', '', $s))), "$d: page $u ($code)"); }
  $j = json_decode($get('api.php?q=station', $d), true); $check($code === 200 && !empty($j['now']), "$d: station");
  $j = json_decode($get('api.php?q=months', $d), true); $check($code === 200 && is_array($j) && (count($j) > 12) === in_array($d, array('europe', 'usa', 'south'), true), "$d: months");
  $j = json_decode($get('api.php?q=map', $d), true); $check($code === 200 && !empty($j['land']) && count($j['countries']) > 0, "$d: map");
  if ($d !== 'small') { $j = json_decode($get('api.php?q=forecast&lang=en&units=metric', $d), true); $check($code === 200 && count($j['items']) > 9, "$d: forecast"); }
  echo "  $d: " . count($list) . " pages\n";
}
foreach (array('us' => '°F', 'metric' => '°C') as $u => $deg) $check(strpos($get("api.php?q=forecast&lang=en&units=$u", 'usa'), $deg) !== false, "forecast texts in $deg");
// The address without a language: the visitor's own (europe), or always the default one (south)
$head = function ($s) { return array(preg_match('/<html lang="(\w+)"/', $s, $m) ? $m[1] : '', preg_match('/rel="canonical" href="[^"]*\/([^"\/]*)"/', $s, $m) ? $m[1] : '-', preg_match('/hreflang="en" href="[^"]*\/([^"\/]*)"/', $s, $m) ? $m[1] : '-', preg_match('/<title>([^<]*)/', $s, $m) ? $m[1] : ''); };
$h = $head($get('', 'europe', "Accept-Language: bg\r\n")); $check(array_slice($h, 0, 3) === array('bg', '', '?lang=en'), 'europe: the language of the browser');
$h = $head($get('', 'south', "Accept-Language: el\r\n")); $check($h === array('en', '', '', 'Weather in Banksia Bay: live and forecast'), 'south: always the default language');
$h = $head($get('?lang=en', 'south')); $check($h[1] === '', 'south: the front page in the default language has one address');
$h = $head($get('?lang=el', 'south')); $check($h[0] === 'el' && $h[1] === '?lang=el', 'south: the other languages keep theirs');
$check(preg_match('#<loc>http://[^/]+/</loc>#', $get('sitemap.php', 'south')) === 1, 'south: the bare address is in sitemap.php');
// The same weather in °F and inches must give the same values as the °C it was made from
$j = json_decode($get('api.php?q=station', 'usa'), true); $now = demo_at(demo_station('usa'), $j['files']['realtime']); $check(abs($j['tags']['temp0minuteago'] - $now['temp']) < 0.1, 'usa: °F to °C'); $check(abs($j['tags']['baro0minuteago'] - $now['baro']) < 0.1, 'usa: inHg to hPa'); $check(abs($j['tags']['wind0minuteago'] - $now['wind']) < 0.1, 'usa: mph to m/s');
$get('api.php?q=own&p=../../settings&lang=en', 'usa'); $check($code === 404, 'own pages: no other files'); foreach (array('settings.php', 'cache/', 'dev/demo.php') as $u) { $get($u, 'usa'); $check($code === 404, "$u is closed"); }
if (preg_match($errors, (string)file_get_contents($log), $m)) { $check(false, 'PHP messages: ' . trim(substr(strstr(file_get_contents($log), $m[0]), 0, 400))); }
echo $bad ? "site: $bad of $n wrong\n" : "site: all $n right\n"; exit($bad ? 1 : 0);
