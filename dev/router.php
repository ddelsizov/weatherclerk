<?php
// Weatherclerk, https://weatherclerk.org, MIT License
/* Weatherclerk on your own computer, with made-up stations:
     php -S localhost:8080 dev/router.php       then open  http://localhost:8080/?demo=usa   (or europe, south, small, notags)
   ?warning=1 shows example warnings, ?warning=0 the real ones again. With your own settings.php:  ?demo=off */
chdir(dirname(__DIR__)); $root = getcwd();
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
foreach (array('demo', 'warning') as $k) if (isset($_GET[$k]) && $path === '/') { setcookie("weatherclerk_$k", $_COOKIE["weatherclerk_$k"] = (string)$_GET[$k], 0, '/'); unset($_GET[$k]); }
require_once __DIR__ . '/demo.php';
$name = isset($_COOKIE['weatherclerk_demo']) ? $_COOKIE['weatherclerk_demo'] : (is_file("$root/settings.php") ? 'off' : 'europe');
if ($name !== 'off') {
  if (!isset(demo_stations()[$name])) $name = 'europe';
  putenv("WEATHERCLERK_DEMO=$name"); putenv('WEATHERCLERK_SETTINGS=' . __DIR__ . '/demo-settings.php'); putenv("WEATHERCLERK_CACHE=$root/demo/cache-$name"); if (!is_dir("$root/demo/cache-$name")) mkdir("$root/demo/cache-$name", 0777, true);
  $f = "$root/demo/$name/clientraw.txt"; clearstatcache(); if (!is_file($f) || filemtime($f) < time() - 18) demo_write($name);
}
if ($path === '/' || $path === '/index.php') { require "$root/index.php"; return true; }
if ($path === '/api.php' && isset($_GET['q']) && $_GET['q'] === 'alerts' && !empty($_COOKIE['weatherclerk_warning'])) {
  $t = time() - time() % 3600; $o = array();
  foreach (array(array(4, 'Red wind warning', 'Gusts up to 110 km/h (68 mph) are expected.'), array(2, 'Yellow fog warning', 'Visibility may drop below 200 metres.')) as $k => $w) $o[] = array('level' => $w[0], 'event' => $w[1], 'headline' => $w[1], 'text' => $w[2], 'advice' => 'An example to see how warnings look.', 'from' => $t + $k * 7200, 'to' => $t + 43200, 'lang' => 'en', 'sender' => 'EXAMPLE');
  header('Content-Type: application/json'); echo json_encode(array('time' => time(), 'stale' => false, 'alerts' => $o)); return true;
}
if (preg_match('#^/(cache|dev|services|tests|docs|\.)#', $path) || $path === '/settings.php') { http_response_code(404); echo 'Not found'; return true; }
return false;
