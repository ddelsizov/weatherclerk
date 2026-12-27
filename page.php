<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// The first view of a page, written by the server: search engines, link previews and slow phones get real text and links at once.
// js/app.js then draws the full page in its place, so the outline here (bar, header, cards) follows the one in render() there.
// This file only defines functions; opened on its own it prints nothing. It needs lib.php.

/* weather.com's answer as a plain list of days and nights, in our own units. $us: the answer is in °F and inches */
function forecast_items($json, $us = false) {
  $j = json_decode((string)$json, true);
  if (!isset($j['daypart'][0]['daypartName'])) return array();
  $p = $j['daypart'][0]; $items = array();
  $num = function ($x) { return is_numeric($x) ? $x + 0 : null; };
  foreach ($p['daypartName'] as $i => $name) {
    if (!$name) continue;
    $temp = $num($p['temperature'][$i]); $rain = $num($p['qpf'][$i]); $snow = (string)$p['snowRange'][$i];
    if ($us) {
      if ($temp !== null) $temp = round(($temp - 32) / 1.8, 2);
      if ($rain !== null) $rain = round($rain * 25.4, 2);
      $snow = preg_replace_callback('/\d+(\.\d+)?/', function ($m) { return (string)round($m[0] * 2.54, 1); }, $snow);
    }
    $items[] = array('name' => $name, 'day' => $p['dayOrNight'][$i] === 'D', 'icon' => $p['iconCode'][$i],
      'phrase' => $p['wxPhraseLong'][$i], 'text' => trim(preg_replace('/\s+/', ' ', (string)$p['narrative'][$i])),
      'temp' => $temp, 'pop' => $num($p['precipChance'][$i]), 'rain' => $rain, 'snow' => $snow, 'uv' => $num($p['uvIndex'][$i]));
  }
  return $items;
}
/* The unit system the forecast is asked in, so that its longer texts have the right units in them. As fcAsk() in js/app.js */
function forecast_set($u) { return $u['temperature'] === 'F' ? 'us' : ($u['wind'] === 'mph' ? 'uk' : ($u['wind'] === 'm/s' ? 'ms' : 'metric')); }

/* What is already on the server: never waits for another website. Values older than an hour are left out. */
function known_data($C, $lang) {
  $o = array('raw' => '', 'extra' => '', 'forecast' => null);
  foreach (array('raw' => array('clientraw.txt', 171), 'extra' => array('clientrawextra.txt', 801)) as $k => $f)
    if ($a = raw_file($C, $f[0], $f[1], 3600)) $o[$k] = implode(' ', $a);
  $set = forecast_set($C['now_units']); $f = "$C[cache]/forecast-$lang-$set.json";
  if ($C['forecast']['key'] !== '' && is_file($f) && filemtime($f) > time() - 3600 && ($i = forecast_items(file_get_contents($f), $set === 'us'))) {
    $o['forecast'] = array('time' => filemtime($f), 'items' => $i); $o['asked'] = "forecast&lang=$lang&units=$set";
  }
  return $o;
}

/* The words of the glossary: the same as TERMS in js/app.js */
function terms() {
  return array('temp' => 'Average temperature', 'gdd' => 'Growing degrees days', 'corn' => 'Corn growing degree days', 'frost' => 'Frost days', 'ice' => 'Ice days', 'cold' => 'Very cold days',
    'feels' => 'Feels like', 'heat' => 'Heat index', 'chill' => 'Wind chill', 'dew' => 'Dew Point', 'press' => 'Barometer', 'gust' => 'Gust', 'bft' => 'Beaufort scale', 'run' => 'Wind run', 'rate' => 'Rain intensity',
    'uv' => 'UV Index', 'solar' => 'Solar Radiation', 'sun' => 'Sunshine hours', 'et' => 'Evapotranspiration', 'mag' => 'Magnitude', 'golden' => 'Golden hour', 'blue' => 'Blue hour', 'twilight' => 'Twilight', 'daylight' => 'Daylight',
    'height' => 'Height above the horizon', 'solstice' => 'Solstice', 'equinox' => 'Equinox', 'phase' => 'Moon phases', 'newmoon' => 'New Moon', 'quarter' => 'First and last quarter', 'fullmoon' => 'Full Moon', 'super' => 'Supermoon',
    'apsis' => 'Perigee and apogee', 'eclsun' => 'Solar eclipse', 'eclmoon' => 'Lunar eclipse');
}
function site_name($C, $l) { return per_lang($C['station']['title'], $l) ?: text('Weather in {place}', $l, $C); }
function home_title($C, $l) { return per_lang($C['station']['home_title'], $l) ?: site_name($C, $l); }
function place_name($C, $l) { $r = per_lang($C['station']['region'], $l); return per_lang($C['station']['name'], $l) . ($r === '' ? '' : ", $r"); }
function warnings_service($C) { // null, or its name and address
  if (!in_array($C['warnings']['service'], array('meteoalarm', 'nws'), true)) return null;
  $s = require __DIR__ . '/services/' . $C['warnings']['service'] . '.php';
  return array('name' => $s['name'], 'url' => $s['url']);
}

/* What js/app.js needs to know. Everything here can be seen by visitors, so no key and no folder of the server may be in it. */
function page_config($C, $has, $menu, $lang, $data) {
  $S = $C['station']; $L = $C['look']; $langs = array(); foreach ($C['langs'] as $l => $n) $langs[] = array((string)$l, $n[0], $n[1], $n[2]);
  return array('version' => version(), 'data' => data_url($C), 'api' => 'api.php', 'refresh' => max(5, (int)$C['data']['refresh']), 'updates' => max(0, (int)$C['data']['updates']),
    'lang' => $lang, 'lang0' => default_lang($C), 'fromBrowser' => (bool)$C['languages']['from_browser'], 'langs' => $langs,
    'place' => $S['name'], 'area' => $S['region'], 'title' => $S['title'], 'homeTitle' => $S['home_title'], 'region' => $C['warnings']['region'], 'at' => array('lat' => $S['latitude'], 'lon' => $S['longitude']), 'height' => (float)$S['height'],
    'model' => $S['model'], 'about' => $S['about'], 'owner' => $S['owner'], 'contact' => $S['contact'],
    'zone' => zone_list($S['time_zone']), 'clock' => (int)$C['clock'] === 12 ? 12 : 24, 'dateOrder' => $C['date_order'] === 'mdy' ? 'mdy' : 'dmy', 'units' => $C['now_units'], 'unitSwitch' => (bool)$C['units']['switch'],
    'theme' => $L['theme'], 'themes' => array_values((array)$L['themes']), 'photo' => $L['photo'], 'lights' => array_values((array)$L['photo_lights']),
    'menu' => $menu, 'menuLinks' => array_values($C['menu_links']), 'stationLinks' => array_values($C['station_links']), 'links' => array_values((array)$C['links']), 'cards' => $C['cards'], 'has' => $has,
    'warnings' => warnings_service($C), 'meteoblue' => $C['meteoblue'], 'quakes' => $C['earthquakes']['radius'], 'lightningMap' => (bool)$C['lightning_map'], 'start' => $data);
}
function version() { $v = 0; foreach (array('css/style.css', 'js/core.js', 'js/astro.js', 'js/sky.js', 'js/app.js', 'settings.php') as $f) if (is_file(__DIR__ . "/$f")) $v = max($v, filemtime(__DIR__ . "/$f")); foreach (glob(__DIR__ . '/lang/*.js') ?: array() as $f) $v = max($v, filemtime($f)); return $v; }

/* The page's own address behind the ?, ready for html; the language only when there is more than one */
function page_url($C, $lang, $p, $more = '') {
  $o = array(); if (count($C['langs']) > 1) $o[] = "lang=$lang"; if ($p) $o[] = "p=$p"; if ($more !== '') $o[] = $more;
  return $o ? '?' . implode('&amp;', $o) : '';
}
/* The same for search engines: when the bare address always shows the default language, it is the front page in that language */
function search_url($C, $lang, $p, $more = '') { return !$p && !$C['languages']['from_browser'] && $lang === default_lang($C) ? '' : page_url($C, $lang, $p, $more); }

/* $page '' is home; $menu from site_menu(); $data from known_data() */
function first_view($C, $has, $menu, $page, $lang, $data) {
  $U = $C['now_units']; $titles = site_titles($menu); $e = function ($s) { return htmlspecialchars((string)$s); };
  $t = function ($s) use ($lang, $C) { return htmlspecialchars(text($s, $lang, $C)); };
  $own = function ($s) use ($lang, $t) { return $t(per_lang($s, $lang)); }; // a title of ours, or one of the owner's
  $url = function ($p, $l = '') use ($C, $lang) { return page_url($C, $l ?: $lang, $p) ?: './'; };
  $q = function ($kind, $x) use ($U) { return show($kind, $x, $U); };
  $r = $data['raw'] === '' ? null : explode(' ', $data['raw']);
  $x = $data['extra'] === '' ? null : explode(' ', $data['extra']);
  $warm = function ($v) use ($q) { return is_numeric($v) ? '<span class="deg deg' . max(0, min(11, (int)floor(($v + 20) / 5))) . '">' . $q('temperature', $v) . '</span>' : '–'; }; // as warm() in app.js
  $hm = function ($s) use ($C) { return clock_time(hhmm($s), $C); };
  $kv = function ($rows) use ($t) { $s = '<table class="kv"><tbody>'; foreach ($rows as $k => $v) $s .= '<tr><th scope="row">' . $t($k) . "</th><td>$v</td></tr>"; return $s . '</tbody></table>'; };
  $link = function ($p) use ($t, $own, $titles, $url, $page) { return '<a href="' . $url($p) . '"' . ($p === $page ? ' aria-current="page"' : '') . '>' . ($p ? $own($titles[$p]) : $t('Home')) . '</a>'; };
  $site = $e(site_name($C, $lang));

  // the bar
  $s = '<a class="skip" href="#main">' . $t('Skip to content') . '</a><header class="bar"><div class="wrap row"><a class="brand" href="' . $url('') . '"' . ($page ? '' : ' aria-current="page"') . '>'
    . '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M3 11.5L12 4l9 7.5M5.5 9.8V20h13V9.8M10 20v-5.5h4V20"/></svg>' . $site
    . '</a><button type="button" class="menu">' . $t('Menu') . '</button><nav class="nav"><ul>';
  foreach ($menu as $m) {
    if (in_array($m[1], array('home', 'glossary', 'sitemap'), true)) continue;
    if (empty($m[2])) { $s .= '<li' . ($m[1] === $page ? ' class="on"' : '') . '>' . $link($m[1]) . '</li>'; continue; }
    $on = false; $sub = ''; foreach ($m[2] as $y) { $on = $on || $y[1] === $page; $sub .= '<li>' . $link($y[1]) . '</li>'; }
    $s .= '<li class="' . ($on ? 'on' : '') . '"><button type="button">' . $t($m[0]) . "</button><ul>$sub</ul></li>";
  }
  foreach ($C['menu_links'] as $m) $s .= '<li><a href="' . $e($m[1]) . '">' . $e(per_lang($m[0], $lang)) . '</a></li>';
  $s .= '</ul></nav><div class="langs">';
  if (count($C['langs']) > 1) foreach ($C['langs'] as $l => $n) $s .= '<a href="' . $url($page, $l) . "\" lang=\"$l\" hreflang=\"$l\" title=\"" . $e($n[1]) . '"' . ($l === $lang ? ' class="on"' : '') . ' aria-label="' . $e("$n[0] $n[1]") . '">'
    . '<svg viewBox="0 0 30 20" preserveAspectRatio="none" width="22" height="15" aria-hidden="true" focusable="false">' . $n[2] . '</svg><span>' . $e($n[0]) . '</span></a>';
  $s .= '</div></div></header>';

  // the header: the temperature now
  $live = '';
  if ($r) {
    $mon = explode(' ', $t('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec')); $mon = isset($mon[(int)$r[36] - 1]) ? $mon[(int)$r[36] - 1] : ''; $nb = "\u{a0}";
    $time = preg_replace('/^(\d+:\d\d)/', '$1:' . sprintf('%02d', $r[31]), clock_time(sprintf('%02d:%02d', $r[29], $r[30]), $C));
    $live = '<p class="live">' . ($page ? '<b>' . $q('temperature', $r[4]) . '</b> &nbsp;' : '') . $t('Updated') . ' ' . ($C['date_order'] === 'mdy' ? $mon . $nb . (int)$r[35] : (int)$r[35] . $nb . $mon) . ' ' . (int)$r[141] . " $time"
      . ($page ? ' <button type="button" style="visibility:hidden">' . $t('Pause') . '</button>' : '') . '</p><p class="note"></p>'; // the button only keeps its place; the front page has none
  }
  if ($page) $s .= '<div class="sky page"><div class="wrap"><div class="head"><h1 tabindex="-1">' . $own($titles[$page]) . "</h1>$live</div>";
  else {
    $s .= '<div class="sky"><div class="wrap"><h1 class="vh" tabindex="-1">' . $site . '</h1><div class="row now"><div class="tnow">';
    if ($r) {
      $words = array_values(array_unique(array_map($t, sky_words($r[49], $r[4], $r[5], $r[10]))));
      if (function_exists('mb_strtolower')) for ($k = 1; $k < count($words); $k++) $words[$k] = mb_strtolower(mb_substr($words[$k], 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($words[$k], 1, null, 'UTF-8');
      $feels = $r[4] <= 16 ? $r[44] : ($r[4] >= 27 ? $r[45] : $r[4]); $unit = units()['temperature'][$U['temperature']][0];
      $s .= '<div><span class="big">' . fixed(convert('temperature', (float)$r[4], $U['temperature']), 1) . "<sup>$unit</sup></span></div><div class=\"cond\">" . implode(', ', $words) . '</div><div class="cond">' . $t('Feels like') . ' ' . show('temperature', $feels, $U, 0) . "</div>$live";
    }
    $s .= '</div><div class="orb"></div><div class="hl"><div class="th"></div><div class="ex">';
    if ($r) $s .= '<table class="hl" style="width:auto"><thead><tr><th></th><th>' . $t('Today') . '</th>' . ($x ? '<th>' . $t('Yesterday') . '</th>' : '') . '</tr></thead><tbody><tr><th>' . $t('Highest') . '</th><td><b>' . $warm($r[46]) . '</b>' . $hm($r[174] ?? '') . '</td>' . ($x ? '<td><b>' . $warm($x[767]) . '</b>' . $hm($x[769]) . '</td>' : '') . '</tr><tr><th>' . $t('Lowest') . '</th><td><b>' . $warm($r[47]) . '</b>' . $hm($r[175] ?? '') . '</td>' . ($x ? '<td><b>' . $warm($x[768]) . '</b>' . $hm($x[770]) . '</td>' : '') . '</tr></tbody></table>'
      . ($has['tags'] ? '<div style="padding-top:8px;visibility:hidden">' . $t('24-hr difference') . ': –</div>' : '');
    $s .= '</div></div></div>';
  }
  $s .= '</div><div class="town"></div></div><main id="main" class="p-' . ($page ?: 'home') . '" tabindex="-1"><noscript><div class="wrap"><p class="msg">' . $t('Live readings and charts need JavaScript.') . '</p></div></noscript>';

  // the content
  $fc = '';
  if ($data['forecast']) {
    foreach ($data['forecast']['items'] as $k => $i) $fc .= '<tr><th scope="row"><strong>' . $e($i['name']) . '</strong></th><td>' . ($page || $k < 2 ? $e(forecast_words($i['text'], $lang, $C)) : show('temperature', $i['temp'], $U, 0)) . '</td></tr>';
    $fc = "<table>$fc</table>";
  }
  if (!$page) {
    $s .= '<div class="wrap home"><div class="sec"><div class="row cols">';
    $card = function ($name, $h, $b) use ($t, $C) { return empty($C['cards'][$name]) ? '' : '<section class="col"><div class="card"><h2>' . $t($h) . "</h2>$b</div></section>"; };
    if ($r) $s .= $card('wind', 'Wind', $kv(array('Now' => $q('wind', (float)$r[2] * 0.514444), 'Strongest gust' => $q('wind', (float)$r[71] * 0.514444))))
      . $card('rain', 'Rain', $kv(array('Rain Today' => $q('rain', $r[7]), 'Rain Yesterday' => $q('rain', $r[19]), 'This month' => $q('rain', $r[8]), 'This year' => $q('rain', $r[9]))))
      . $card('humidity', 'Humidity & Barometer', $kv(array('Humidity' => fixed($r[5], 0) . '%', 'Barometer' => $q('pressure', $r[6]), 'Dew Point' => $q('temperature', $r[72]))));
    $s .= '</div></div>' . (isset($titles['forecast']) && !empty($C['cards']['forecast']) ? '<div class="sec first"><div class="card"><h2>' . $t('Weather Forecast') . "</h2>$fc<p class=\"end\"><a class=\"more\" href=\"" . $url('forecast') . '">' . $t('Forecast details') . '</a></p></div></div>' : '') . '</div>';
  } elseif (isset($C['own_pages'][$page])) {
    $s .= '<div class="wrap"><div class="sec"><div class="card box own">' . own_page($C, $page, $lang) . '</div></div></div>'; // the owner's own html
  } else {
    $s .= '<div class="wrap"><div class="sec"><div class="card box"><p>' . $t("d_$page") . '</p>';
    if ($page === 'about') $s .= '<h2>' . $t('About this station') . '</h2>' . (per_lang($C['station']['about'], $lang) ?: '<p>' . $t('This website shows the weather in {place}, measured by a private weather station.') . '</p>');
    if ($page === 'forecast') $s .= $fc;
    if ($page === 'glossary') foreach (terms() as $k => $h) $s .= '<h3>' . $t($h) . '</h3><p>' . $t("g_$k") . '</p>';
    $s .= '</div></div></div>';
  }
  $s .= '</main><footer class="foot"><div class="wrap"><p class="fh">' . $site . '</p><ul><li>' . $link('') . '</li>';
  foreach ($titles as $p => $n) $s .= '<li>' . $link($p) . '</li>';
  return $s . '</ul></div></footer>';
}
/* Corrections to the forecast texts, from the language file. As words() in js/app.js */
function forecast_words($s, $lang, $C) {
  $w = lang_words($lang);
  foreach (isset($w['_fix']) ? $w['_fix'] : array() as $f) $s = preg_replace('/' . str_replace('/', '\/', $f[0]) . '/u', $f[1], $s);
  return empty($w['_dirs']) ? $s : preg_replace_callback('/\b[NSEW]{1,3}\b/', function ($m) use ($lang, $C) { return text($m[0], $lang, $C); }, $s);
}
