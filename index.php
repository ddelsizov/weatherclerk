<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Every page of the site. Search engines, link previews and slow phones get the title, description, picture and main content from here (see page.php).
// js/app.js then draws the full page and keeps it up to date.
if (PHP_VERSION_ID < 70200) { header('Content-Type: text/plain; charset=utf-8'); exit('Weatherclerk needs PHP 7.2 or newer. This server runs PHP ' . PHP_VERSION . '. Most hosts let you choose the version in their control panel.'); }
require __DIR__ . '/lib.php';
require __DIR__ . '/page.php';
ini_set('display_errors', '0');
ini_set('zlib.output_compression', '1');
$C = settings();
if (!$C['ready']) { http_response_code(503); require __DIR__ . '/setup.php'; exit; } // no settings.php yet
$host = isset($_SERVER['HTTP_HOST']) && preg_match('/^[\w.-]+(:\d+)?$/', $_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost';
$home = preg_match('#^https?://[\w.:-]+/#', rtrim((string)$C['address'], '/') . '/') ? rtrim($C['address'], '/') . '/' : '';
$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
$get = function ($k) { return isset($_GET[$k]) && is_string($_GET[$k]) ? $_GET[$k] : ''; };
if ($home && ($want = parse_url($home, PHP_URL_HOST)) && ($now = strtolower(preg_replace('/:\d+$/', '', $host))) !== strtolower($want) && preg_replace('/^www\./', '', $now) === preg_replace('/^www\./', '', strtolower($want))) {
  header('Location: ' . $home . ($_GET ? '?' . http_build_query($_GET) : ''), true, 301); exit; // with or without www: one address
}
$has = station_has($C); $menu = site_menu($C, $has); $titles = site_titles($menu);
$langs = $C['langs']; $many = count($langs) > 1;
$auto = $many && !isset($langs[$get('lang')]); // no language in the address: the first one the browser asks for that we have, like browserLang() in js/app.js
$lang = isset($langs[$get('lang')]) ? $get('lang') : default_lang($C);
if ($auto && $C['languages']['from_browser']) foreach (explode(',', isset($_SERVER['HTTP_ACCEPT_LANGUAGE']) ? strtolower($_SERVER['HTTP_ACCEPT_LANGUAGE']) : '') as $l) if (isset($langs[substr(trim($l), 0, 2)])) { $lang = substr(trim($l), 0, 2); break; }
$page = isset($titles[$get('p')]) ? $get('p') : '';
$e = function ($s) { return htmlspecialchars((string)$s); };
$site = $e(site_name($C, $lang)); $own = isset($C['own_pages'][$page]);
$name = $page ? $e(text(per_lang($titles[$page], $lang), $lang, $C)) : '';
$title = $page ? "$name - $site" : $e(home_title($C, $lang));
$desc = $own ? $title : $e(text($page ? "d_$page" : 'd_home', $lang, $C));
$base = $home ?: ($secure ? 'https://' : 'http://') . $host . rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/';
$month = $page === 'history' && preg_match('/^\d{6}$/', $get('m')) ? 'm=' . $get('m') : '';
$self = $base . ($auto && !$page ? '' : search_url($C, $lang, $page, $month)); // the bare address is a page of its own: it picks the visitor's language, or is the front page in the default one
$data = known_data($C, $lang); $look = $C['look']; $w = lang_words($lang);
$js = function ($x) { return json_encode($x, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); };
$file = function ($f) use ($e) { $p = __DIR__ . '/' . $f; return $e($f) . (is_file($p) ? '?v=' . filemtime($p) : ''); };
$nonce = base64_encode(random_bytes(16)); // only scripts carrying this, or from this site, may run
$sites = function ($list) { return implode(' ', array_filter((array)$list, function ($x) { return is_string($x) && preg_match('#^https?://[\w.*-]+(:\d+)?$#', $x); })); };
$frames = trim((isset($titles['meteoblue']) ? 'https://www.meteoblue.com ' : '') . ($C['lightning_map'] && isset($titles['lightning']) ? 'https://map.blitzortung.org ' : '') . $sites($C['allow_frames']));
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: private, no-cache'); // the readings change every few seconds
if ($auto && $C['languages']['from_browser']) header('Vary: Accept-Language', false);
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-$nonce'; style-src 'self' 'unsafe-inline'; img-src " . trim("'self' data: " . $sites($C['allow_images'])) . "; connect-src 'self'" . (isset($titles['quake']) ? ' https://www.seismicportal.eu' : '')
  . '; frame-src ' . ($frames ?: "'none'") . "; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
header('X-Frame-Options: SAMEORIGIN'); // the same as frame-ancestors, for old browsers
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header_remove('X-Powered-By');
$dark = in_array($look['theme'], array('Black', 'Dark'), true);
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
<meta charset="utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= $title ?></title>
<meta name="description" content="<?= $desc ?>">
<link rel="canonical" href="<?= $self ?>" data-seo>
<?php if ($many) { foreach ($langs as $l => $n) { ?>
<link rel="alternate" hreflang="<?= $l ?>" href="<?= $base . search_url($C, $l, $page, $month) ?>" data-seo>
<?php } ?>
<link rel="alternate" hreflang="x-default" href="<?= $base . ($page ? page_url($C, default_lang($C), $page, $month) : '') ?>" data-seo>
<?php } ?>
<meta property="og:type" content="website">
<meta property="og:site_name" content="<?= $site ?>">
<meta property="og:title" content="<?= $title ?>">
<meta property="og:description" content="<?= $desc ?>">
<meta property="og:url" content="<?= $self ?>">
<?php if ($look['share'] !== '') { ?>
<meta property="og:image" content="<?= $base . $e($look['share']) ?>">
<meta name="twitter:card" content="summary_large_image">
<?php } if ($look['icon'] !== '') { ?>
<link rel="icon" href="<?= $e($look['icon']) ?>">
<link rel="apple-touch-icon" href="<?= $e($look['icon']) ?>">
<?php } foreach (array_filter(array('latin', isset($w['_font']) ? $w['_font'] : '')) as $f) { ?>
<link rel="preload" href="font/sofia-sans-<?= $e($f) ?>.woff2" as="font" type="font/woff2" crossorigin>
<?php } ?>
<link rel="stylesheet" href="<?= $file('css/style.css') ?>">
<?php if ($look['css'] !== '') { ?>
<link rel="stylesheet" href="<?= $file($look['css']) ?>">
<?php } ?>
</head>
<body class="<?= $dark ? 'dark' : 't-' . $e(str_replace(' ', '-', strtolower($look['theme']))) ?>">
<script nonce="<?= $nonce ?>">
/* The server does not know what the visitor chose before: if it differs from what it sent, wait for app.js instead of showing the wrong style, language or units. */
try {
  var s = localStorage.getItem('style'), l = localStorage.getItem('lang'), u = localStorage.getItem('units'), b = document.body, own = <?= $js($look['theme']) ?>;
  if (s === 'Black' || s === 'Dark') b.className = 'dark';
  if ((s && s !== own) || (u && u !== 'own') || (<?= $many ? 'true' : 'false' ?> && l && l !== document.documentElement.lang && !/[?&]lang=/.test(location.search))) { b.className += ' wait'; setTimeout(function () { b.className = b.className.replace(' wait', ''); }, 4000); }
} catch (e) {}
</script>
<div id="app"><?= first_view($C, $has, $menu, $page, $lang, $data) ?></div>
<script nonce="<?= $nonce ?>">var CONFIG = <?= $js(page_config($C, $has, $menu, $lang, $data)) ?>;</script>
<?php foreach (array_unique(array('en', $lang)) as $l) { ?>
<script src="<?= $e("lang/$l.js?v=" . version()) ?>"></script>
<?php } foreach (array('core', 'astro', 'sky', 'app') as $f) { ?>
<script src="<?= $file("js/$f.js") ?>"></script>
<?php } ?>
</body>
</html>
