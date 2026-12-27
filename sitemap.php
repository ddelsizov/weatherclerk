<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// The list of pages for search engines. Add this line to the robots.txt at the top of your site, with your own address:
//   Sitemap: https://example.com/sitemap.php
require __DIR__ . '/lib.php'; require __DIR__ . '/page.php';
$C = settings(); if (!$C['ready']) { http_response_code(503); exit; }
$host = isset($_SERVER['HTTP_HOST']) && preg_match('/^[\w.-]+(:\d+)?$/', $_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost';
$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
$base = $C['address'] ? rtrim($C['address'], '/') . '/' : ($secure ? 'https://' : 'http://') . $host . rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/';
$pages = array_merge(array(''), array_diff(array_keys(site_titles(site_menu($C, station_has($C)))), array('home', ''))); $langs = array_keys($C['langs']);
$e = htmlspecialchars($base, ENT_QUOTES | ENT_XML1); // search_url() is escaped already
header('Content-Type: application/xml; charset=utf-8'); header('Cache-Control: max-age=3600');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' . "\n";
foreach ($pages as $p) foreach ($langs as $l) {
  echo '<url><loc>' . $e . search_url($C, $l, $p) . '</loc>';
  if (count($langs) > 1) foreach ($langs as $o) echo '<xhtml:link rel="alternate" hreflang="' . $o . '" href="' . $e . search_url($C, $o, $p) . '"/>';
  echo "</url>\n";
}
echo "</urlset>\n";
