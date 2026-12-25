<?php
// Weatherclerk, https://weatherclerk.org, MIT License
/* Made-up weather stations, to try Weatherclerk without a station of your own and to test it. It writes the same files as Weather-Display:
     php dev/demo.php europe        clientraw.txt, clientrawextra.txt, testtags.php, graphs and 14 monthly reports into demo/europe
   The weather is worked out from the date alone, so a value never changes after it has been "measured".
   Stations: europe (metric), usa (°F, inches, mph, month first), south (Australia, km/h), small (Iceland, few sensors, knots),
   notags (England, only the two clientraw files). */

function demo_stations() {
  return array(
    'europe' => array('name' => array('en' => 'Lakeview', 'bg' => 'Долно Езеро', 'el' => 'Λίμνη', 'ro' => 'Lacul Mic'), 'region' => '', 'lat' => 46.55, 'lon' => 15.65, 'zone' => 'Europe/Ljubljana', 'height' => 270, 'seed' => 11, 'mean' => 10.5, 'range' => 10.5, 'units' => array('C', 'm/s', 'hPa', 'mm', 'km'), 'order' => 'dmy', 'all' => true),
    'usa' => array('name' => 'Prairie Creek', 'region' => 'Kansas', 'lat' => 38.95, 'lon' => -95.25, 'zone' => 'America/Chicago', 'height' => 265, 'seed' => 23, 'mean' => 13.5, 'range' => 13.5, 'units' => array('F', 'mph', 'inHg', 'in', 'mi'), 'order' => 'mdy', 'all' => true),
    'south' => array('name' => 'Banksia Bay', 'region' => 'New South Wales', 'lat' => -34.05, 'lon' => 151.10, 'zone' => 'Australia/Sydney', 'height' => 25, 'seed' => 37, 'mean' => 18, 'range' => 5.5, 'units' => array('C', 'km/h', 'hPa', 'mm', 'km'), 'order' => 'dmy', 'all' => true),
    'small' => array('name' => 'Hraunvik', 'region' => 'Iceland', 'lat' => 66.05, 'lon' => -17.35, 'zone' => 'Atlantic/Reykjavik', 'height' => 0, 'seed' => 5, 'mean' => 4, 'range' => 5.5, 'units' => array('C', 'kts', 'mb', 'mm', 'km'), 'order' => 'dmy', 'all' => false),
    'notags' => array('name' => 'Oakhurst upon the Water', 'region' => 'England', 'lat' => 52.2, 'lon' => -1.9, 'zone' => 'Europe/London', 'height' => 60, 'seed' => 51, 'mean' => 10.5, 'range' => 6.5, 'units' => array('C', 'mph', 'mb', 'mm', 'mi'), 'order' => 'dmy', 'all' => 1));
}
function demo_chance($seed, $day, $n) { return hexdec(substr(md5("$seed/$day/$n"), 0, 7)) / 0xfffffff; } // 0 to 1, always the same for the same day
function demo_smooth($S, $t, $n) { $d = ($t + $S['shift']) / 86400; $i = (int)floor($d); $f = $d - $i; $f = $f * $f * (3 - 2 * $f); return demo_chance($S['seed'], $i, $n) * (1 - $f) + demo_chance($S['seed'], $i + 1, $n) * $f; }
function demo_sun($S, $t) { // height of the sun in degrees
  $n = $t / 86400 - 10957.5; $g = deg2rad(357.529 + 0.98560028 * $n); $l = deg2rad(280.459 + 0.98564736 * $n + 1.915 * sin($g) + 0.02 * sin(2 * $g)); $e = deg2rad(23.439);
  $dec = asin(sin($e) * sin($l)); $h = deg2rad(280.46062 + 360.98564737 * $n + $S['lon']) - atan2(cos($e) * sin($l), cos($l)); $a = deg2rad($S['lat']);
  return rad2deg(asin(sin($a) * sin($dec) + cos($a) * cos($dec) * cos($h)));
}
function demo_station($name) { $s = demo_stations(); $S = $s[$name]; $S['tz'] = new DateTimeZone($S['zone']); $S['shift'] = $S['tz']->getOffset(new DateTime('2026-01-01')); return $S; }
/* The weather at one moment, in °C, m/s, hPa and mm/h */
function demo_at($S, $t) {
  $day = ($t + $S['shift']) / 86400; $n = (int)floor($day); $h = ($day - $n) * 24; $c = function ($k) use ($S, $n) { return demo_chance($S['seed'], $n, $k); };
  $sun = demo_sun($S, $t); $cloud = demo_smooth($S, $t, 'cloud'); $cloud = max(0, min(1, $cloud * 1.5 - 0.25));
  $wet = $c('wet') < 0.3; $from = $c('from') * 18; $len = 2 + 5 * $c('len'); $rate = 0; if ($wet && $h > $from && $h < $from + $len) { $rate = (0.4 + 5 * $c('much') * $c('much')) * sin(M_PI * ($h - $from) / $len); $cloud = max($cloud, 0.85); }
  $year = cos(2 * M_PI * (fmod($t / 86400 + 0.5, 365.2425) - 202) / 365.2425) * ($S['lat'] < 0 ? -1 : 1);
  $temp = $S['mean'] + $S['range'] * $year + 7 * (demo_smooth($S, $t, 'warm') - 0.5) + (1 - 0.6 * $cloud) * (abs($S['lat']) > 60 ? 1.5 : 4.5) * cos(2 * M_PI * ($h - 15) / 24) - min(1.5, $rate / 2) + 0.4 * sin($t / 1700);
  $hum = max(22, min(98, 72 + 18 * $cloud - 3 * (1 - $cloud) * cos(2 * M_PI * ($h - 15) / 24) * 5 + 12 * ($rate > 0) - 10 * (demo_smooth($S, $t, 'dry') - 0.3)));
  $wind = max(0, (0.6 + 7 * pow(demo_smooth($S, $t, 'wind'), 2)) * (0.75 + 0.35 * cos(2 * M_PI * ($h - 14) / 24)) + 0.6 * sin($t / 610) + 0.4 * sin($t / 173)); if ($wind < 0.3) $wind = 0;
  $gust = $wind * (1.45 + 0.25 * sin($t / 97)) + 0.3 * ($wind > 0);
  $sol = $sun > 0 ? 1080 * pow(sin(deg2rad($sun)), 1.15) * (1 - 0.72 * $cloud) : 0;
  $g = log(max(1, $hum) / 100) + 17.27 * $temp / (237.7 + $temp); $dew = 237.7 * $g / (17.27 - $g);
  $chill = $temp <= 10 && $wind > 1.3 ? 13.12 + 0.6215 * $temp - 11.37 * pow($wind * 3.6, 0.16) + 0.3965 * $temp * pow($wind * 3.6, 0.16) : $temp;
  $e = 6.112 * exp(5417.753 * (1 / 273.16 - 1 / (273.15 + $dew)));
  return array('temp' => $temp, 'hum' => $hum, 'dew' => $dew, 'chill' => min($temp, $chill), 'heat' => max($temp, $temp + 0.5555 * ($e - 10)), 'wind' => $wind, 'gust' => $gust, 'dir' => (int)fmod(360 * demo_smooth($S, $t, 'dir') + 40 * sin($t / 5000) + 720, 360),
    'baro' => 1002 + 30 * demo_smooth($S, $t, 'baro') + 1.2 * sin(2 * M_PI * $h / 12), 'rate' => $rate, 'solar' => $sol, 'uv' => $sun > 0 ? max(0, 11.5 * pow(sin(deg2rad($sun)), 2.3) * (1 - 0.55 * $cloud)) : 0, 'cloud' => $cloud, 'sun' => $sun);
}
/* One day added up, until now if it is today: highest and lowest values as array(value, time) */
function demo_day($S, $date, $until = PHP_INT_MAX) {
  static $keep = array(); $k = "$S[seed]/$date"; if ($until === PHP_INT_MAX && isset($keep[$k])) return $keep[$k];
  $t = (new DateTime($date, $S['tz']))->getTimestamp(); $end = (new DateTime("$date +1 day", $S['tz']))->getTimestamp(); $o = array('n' => 0, 'rain' => 0, 'run' => 0, 'sunny' => 0, 'et' => 0, 'x' => 0, 'y' => 0); $step = 900;
  foreach (array('temp', 'hum', 'dew', 'baro', 'chill', 'heat', 'wind', 'gust', 'solar', 'uv', 'rate') as $q) $o[$q] = array('sum' => 0, 'hi' => array(-9999, 0), 'lo' => array(9999, 0));
  for (; $t < $end && $t <= $until; $t = $t < $until && $t + $step > $until ? $until : $t + $step) { // the last value of today is the one of this moment
    $w = demo_at($S, $t); $o['n']++; $o['rain'] += $w['rate'] / 4; $o['run'] += $w['wind'] * 0.9; if ($w['solar'] > 120 && $w['cloud'] < 0.45) $o['sunny'] += 0.25; $o['et'] += max(0, $w['solar']) / 26000 * max(0.2, 1 + $w['temp'] / 25) * 4 / 4;
    $o['x'] += $w['wind'] * cos(deg2rad($w['dir'])); $o['y'] += $w['wind'] * sin(deg2rad($w['dir']));
    foreach ($o as $q => $v) if (is_array($v)) { $o[$q]['sum'] += $w[$q]; if ($w[$q] > $v['hi'][0]) $o[$q]['hi'] = array($w[$q], $t, $w['dir']); if ($w[$q] < $v['lo'][0]) $o[$q]['lo'] = array($w[$q], $t, $w['dir']); }
  }
  foreach ($o as $q => $v) if (is_array($v)) $o[$q]['av'] = $v['sum'] / max(1, $o['n']);
  $o['dir'] = (int)round(rad2deg(atan2($o['y'], $o['x'])) + 360) % 360; $o['rain'] = round($o['rain'], 1); if ($o['rain'] < 0.2) $o['rain'] = 0;
  if ($until === PHP_INT_MAX) $keep[$k] = $o;
  return $o;
}
function demo_point($d) { $n = array('N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'); return $n[(int)floor($d / 22.5 + 0.5) % 16]; }
function demo_put($f, $s) { file_put_contents("$f.new", $s); rename("$f.new", $f); }

function demo_write($name, $now = null) {
  $S = demo_station($name); $now = $now ?: time(); $dir = __DIR__ . "/../demo/$name"; if (!is_dir($dir)) mkdir($dir, 0777, true);
  list($ut, $uw, $ub, $ur, $ud) = $S['units'];
  // our units -> the station's, as text
  $T = function ($x, $d = 1) use ($ut) { return number_format($ut === 'F' ? $x * 1.8 + 32 : $x, $d, '.', ''); }; $dT = function ($x) use ($ut) { return number_format($ut === 'F' ? $x * 1.8 : $x, 1, '.', ''); };
  $W = function ($x) use ($uw) { $k = array('m/s' => 1, 'km/h' => 3.6, 'mph' => 2.2369363, 'kts' => 1.9438445); return number_format($x * $k[$uw], 1, '.', ''); };
  $B = function ($x) use ($ub) { return $ub === 'inHg' ? number_format($x * 0.02952998, 3, '.', '') : number_format($x, 1, '.', ''); };
  $R = function ($x) use ($ur) { return $ur === 'in' ? number_format($x / 25.4, 3, '.', '') : number_format($x, 1, '.', ''); };
  $K = function ($x) use ($ud) { return number_format($ud === 'mi' ? $x / 1.609344 : $x, 1, '.', ''); };
  $f = function ($x, $d = 1) { return number_format($x, $d, '.', ''); }; $kn = function ($x) { return number_format($x * 1.9438445, 1, '.', ''); };
  $D = function ($t, $how) use ($S) { return (new DateTime("@$t"))->setTimezone($S['tz'])->format($how); };
  $date = $S['order'] === 'mdy' ? 'n/j/Y' : 'j/n/Y'; $clock = $S['order'] === 'mdy' ? 'g:i A' : 'H:i';
  $w = demo_at($S, $now); $today = $D($now, 'Y-m-d'); $yest = $D($now - 86400, 'Y-m-d'); $a = demo_day($S, $today, $now); $y = demo_day($S, $yest); $hour = demo_at($S, $now - 3600); $old = demo_at($S, $now - 86400);

  // the month and the year so far, from the days before today and today
  $sum = array('month' => null, 'year' => null);
  foreach (array('month' => $D($now, 'Y-m-01'), 'year' => $D($now, 'Y-01-01')) as $k => $from) {
    $o = array('rain' => 0, 'wet' => 0, 'run' => 0, 'hi' => array(), 'lo' => array(), 'et' => 0, 'last' => '', 'over30' => 0, 'over25' => 0, 'under0' => 0, 'under15' => 0);
    for ($t = new DateTime($from, $S['tz']); ($q = $t->format('Y-m-d')) <= $today; $t->modify('+1 day')) {
      $v = $q === $today ? $a : demo_day($S, $q); $o['rain'] += $v['rain']; $o['run'] += $v['run']; $o['et'] += $v['et']; if ($v['rain'] > 0) { $o['wet']++; $o['last'] = $q; }
      $o['over30'] += $v['temp']['hi'][0] > 30; $o['over25'] += $v['temp']['hi'][0] > 25; $o['under0'] += $v['temp']['lo'][0] < 0; $o['under15'] += $v['temp']['lo'][0] < -15;
      foreach (array('temp', 'baro', 'chill', 'wind', 'gust', 'solar', 'uv') as $n) { if (!isset($o['hi'][$n]) || $v[$n]['hi'][0] > $o['hi'][$n][0]) $o['hi'][$n] = $v[$n]['hi']; if (!isset($o['lo'][$n]) || $v[$n]['lo'][0] < $o['lo'][$n][0]) $o['lo'][$n] = $v[$n]['lo']; }
    }
    $sum[$k] = $o;
  }
  $m = $sum['month']; $j = $sum['year']; $dry = 0; for ($t = $now; $dry < 60; $t -= 86400, $dry++) if (($t === $now ? $a : demo_day($S, $D($t, 'Y-m-d')))['rain'] > 0) break; $lastRain = $now - $dry * 86400;

  // clientraw.txt: always knots, °C, hPa and mm
  $r = array_fill(0, 178, '0'); $night = $w['sun'] < -1; $c = $w['cloud'];
  $words = ($night ? 'Night_time' : ($w['sun'] < 4 ? ($D($now, 'G') < 12 ? 'Dawn' : 'Dusk') : ($c < 0.25 ? 'Sunny' : ($c < 0.6 ? 'Mostly_sunny' : 'Cloudy')))) . '/' . ($w['rate'] > 0 ? ($w['rate'] < 2.5 ? 'Light_rain' : 'Moderate_rain') : 'Dry') . '/' . ($c < 0.12 ? 'Clear_skies' : ($c < 0.3 ? 'A_few_clouds' : ($c < 0.6 ? 'Scattered_clouds' : ($c < 0.85 ? 'Mostly_cloudy' : 'Overcast'))));
  foreach (array(0 => '12345', 1 => $kn($w['wind']), 2 => $kn($w['wind']), 3 => $w['dir'], 4 => $f($w['temp']), 5 => round($w['hum']), 6 => $f($w['baro']), 7 => $f($a['rain']), 8 => $f($m['rain']), 9 => $f($j['rain']), 10 => $f($w['rate'] / 60, 3), 19 => $f($y['rain']),
    29 => $D($now, 'H'), 30 => $D($now, 'i'), 31 => $D($now, 's'), 32 => "Demo-$name", 34 => $w['sun'] > 0 ? round(min(100, $w['solar'] / (10.8 * pow(sin(deg2rad($w['sun'])), 1.15) + 0.01))) : 0, 35 => $D($now, 'j'), 36 => $D($now, 'n'), 141 => $D($now, 'Y'), 44 => $f($w['chill']), 45 => $f($w['heat']),
    46 => $f($a['temp']['hi'][0]), 47 => $f($a['temp']['lo'][0]), 48 => $w['rate'] > 0 ? ($night ? 15 : 20) : ($c < 0.3 ? ($night ? 1 : 0) : ($c < 0.6 ? ($night ? 4 : 19) : ($night ? 13 : 18))), 49 => $words, 50 => $f($w['baro'] - $hour['baro']), 71 => $kn($a['gust']['hi'][0]), 72 => $f($w['dew']), 74 => $D($now, $date), 78 => $f($a['chill']['lo'][0]),
    79 => $S['all'] ? $f($w['uv']) : '0.0', 90 => $f($hour['temp']), 113 => $kn($a['wind']['hi'][0]), 127 => $S['all'] ? $f($w['solar']) : '0.0', 131 => $f($a['baro']['hi'][0]), 132 => $f($a['baro']['lo'][0]), 135 => $D($a['gust']['hi'][1], $clock), 140 => $kn($w['gust']), 166 => $D($a['chill']['lo'][1], $clock),
    160 => $S['lat'], 161 => -$S['lon'], 174 => $D($a['temp']['hi'][1], $clock), 175 => $D($a['temp']['lo'][1], $clock), 177 => '!!C10.37S152!!') as $i => $v) $r[$i] = str_replace(' ', '_', (string)$v);
  demo_put("$dir/clientraw.txt", implode(' ', $r));
  if (!$S['all']) return; // the small station sends nothing else

  // clientrawextra.txt
  $x = array_fill(0, 821, '0'); $x[0] = '12345'; $x[820] = '!!C10.37S152!!'; $top = $now - $now % 3600;
  for ($i = 0; $i < 24; $i++) {
    $t = $top - (23 - $i) * 3600; $q = demo_at($S, $t); $p = function ($first, $last) use ($i) { return $i < 20 ? $first + $i : $last + $i - 20; }; $rain = 0; for ($u = $top - 24 * 3600; $u < $t; $u += 900) $rain += demo_at($S, $u)['rate'] / 4;
    $x[$p(1, 562)] = $kn($q['wind']); $x[$p(21, 566)] = $f($q['temp']); $x[$p(41, 570)] = $f($rain); $x[$p(439, 574)] = $f($q['baro']); $x[$p(459, 578)] = str_replace(' ', '_', $D($t, $clock)); $x[$p(491, 582)] = $f($q['solar']); $x[$p(611, 631)] = round($q['hum']);
  }
  $rec = function ($i, $v, $how) use (&$x, $D) { $x[$i] = $how($v[0]); foreach (array('H', 'i', 'j', 'n', 'Y') as $k => $n) $x[$i + 1 + $k] = $D($v[1], $n); };
  $rec(61, $m['hi']['temp'], $f); $rec(67, $m['lo']['temp'], $f); $rec(73, $m['hi']['gust'], $kn); $rec(85, $m['lo']['baro'], $f); $rec(109, $m['hi']['wind'], $kn); $rec(133, $m['lo']['chill'], $f); $rec(151, $m['hi']['temp'], $f); $rec(157, $m['lo']['temp'], $f);
  $warm = null; $cold = null; for ($i = 1; $i < $D($now, 'j'); $i++) { $v = demo_day($S, $D($now, 'Y-m-') . sprintf('%02d', $i)); if (!$warm || $v['temp']['lo'][0] > $warm[0]) $warm = $v['temp']['lo']; if (!$cold || $v['temp']['hi'][0] < $cold[0]) $cold = $v['temp']['hi']; }
  $rec(163, $cold ?: $a['temp']['hi'], $f); $rec(169, $warm ?: $a['temp']['lo'], $f); $rec(187, $j['hi']['temp'], $f); $rec(193, $j['lo']['temp'], $f); $rec(199, $j['hi']['gust'], $kn); $rec(211, $j['lo']['baro'], $f); $rec(235, $j['hi']['wind'], $kn); $rec(259, $j['lo']['chill'], $f);
  $rec(660, $m['hi']['solar'], $f); $rec(666, $m['hi']['uv'], $f); $rec(672, $j['hi']['solar'], $f); $rec(678, $j['hi']['uv'], $f);
  foreach (array(482 => $dry, 697 => 0, 767 => $f($y['temp']['hi'][0]), 768 => $f($y['temp']['lo'][0]), 769 => $D($y['temp']['hi'][1], $clock), 770 => $D($y['temp']['lo'][1], $clock), 772 => $f($y['baro']['lo'][0]), 774 => $D($y['baro']['lo'][1], $clock), 779 => $kn($y['gust']['hi'][0]), 780 => $D($y['gust']['hi'][1], $clock),
    781 => $kn($y['wind']['hi'][0]), 782 => $D($y['wind']['hi'][1], $clock), 783 => $f($y['chill']['lo'][0]), 784 => $D($y['chill']['lo'][1], $clock), 791 => $f($y['solar']['hi'][0]), 792 => $D($y['solar']['hi'][1], $clock), 800 => $D($a['baro']['lo'][1], $clock), 808 => $D($a['wind']['hi'][1], $clock), 817 => $f($a['solar']['hi'][0]), 818 => $D($a['solar']['hi'][1], $clock)) as $i => $v) $x[$i] = $v;
  foreach ($x as $i => $v) $x[$i] = str_replace(' ', '_', (string)$v);
  demo_put("$dir/clientrawextra.txt", implode(' ', $x));

  if ($S['all'] !== true) return; // no testtags.php and no reports

  // testtags.php
  $g = array('uomtemp' => $ut, 'uombaro' => $ub, 'uomwind' => $uw, 'uomrain' => $ur, 'uomdistance' => $ud, 'time' => $D($now, $clock), 'date' => $D($now, $date), 'windowsuptime' => '12 Days 4 Hours 10 Minutes 5 Seconds', 'freememory' => '3.10GB', 'Startimedate' => $D($now - 12 * 86400, 'H:i:s n/j/Y'), 'wdversiononly' => '10.37S');
  foreach (array(0, 5, 10, 15, 20, 30, 45, 60, 75, 90, 105, 120) as $i) { $q = demo_at($S, $now - $i * 60); $rain = demo_day($S, $D($now - $i * 60, 'Y-m-d'), $now - $i * 60)['rain']; $g += array("temp{$i}minuteago" => $T($q['temp']), "wind{$i}minuteago" => $W($q['wind']), "gust{$i}minuteago" => $W($q['gust']), "dir{$i}minuteago" => demo_point($q['dir']), "hum{$i}minuteago" => round($q['hum']), "baro{$i}minuteago" => $B($q['baro']), "rain{$i}minuteago" => $R($rain)); }
  $top = array(0, $now); $rh = 0; for ($t = $now - 3600; $t <= $now; $t += 300) { $q = demo_at($S, $t); $rh += $q['rate'] / 12; if ($q['gust'] > $top[0]) $top = array($q['gust'], $t, $q['dir']); }
  $week = 0; for ($i = 1; $i <= 7; $i++) $week += demo_day($S, $D($now - $i * 86400, 'Y-m-d'))['rain'];
  $g += array('temp24hoursago' => $T($old['temp']), 'humchangelasthour' => sprintf('%+d', round($w['hum']) - round($hour['hum'])), 'dewchangelasthour' => sprintf('%+.1f', $dT($w['dew'] - $hour['dew'])), 'maxgsthr' => $W($top[0]) . " $uw   " . demo_point(isset($top[2]) ? $top[2] : 0), 'maxgustyest' => $W($y['gust']['hi'][0]) . " $uw   " . demo_point($y['gust']['hi'][2]), 'maxaverageyest' => $W($y['wind']['hi'][0]) . " $uw   " . demo_point($y['wind']['hi'][2]),
    'maxgstdirectionletter' => demo_point($a['gust']['hi'][2]), 'maxavgdirectionletter' => demo_point($a['wind']['hi'][2]), 'highuv' => $f($a['uv']['hi'][0]), 'highuvtime' => $D($a['uv']['hi'][1], $clock), 'highuvyest' => $f($y['uv']['hi'][0]), 'highuvyesttime' => $D($y['uv']['hi'][1], $clock), 'raincurrentweek' => $R($week), 'hourrn' => $R($rh), 'VPet' => $R($a['et']),
    'windruntoday' => $K($a['run']), 'windruntodatethismonth' => $K($m['run']) . " $ud", 'windruntodatethisyear' => $K($j['run']) . " $ud", 'dayswithrainyear' => $j['wet'], 'daysTmaxGT30C' => $m['over30'], 'daysTmaxGT25C' => $m['over25'], 'daysTminLT0C' => $m['under0'], 'daysTminLTm15C' => $m['under15'],
    'dateoflastrainalways' => $D($lastRain, $date), 'timeoflastrainalways' => $D($lastRain - $lastRain % 3600, $clock), 'lighteningcountlast30minutes' => 0, 'lighteningcountlasthour' => 2, 'lighteningcountlast12hour' => 9, 'lighteningcountmonth' => 31, 'lighteningcountyear' => 1480, 'lighteningdistance' => $K(24), 'lighteningcountlasttime' => $D($now - 2700, 'G:i:s ' . $date));
  $s = "<?php\n"; foreach ($g as $k => $v) $s .= "\$$k = '$v';\n"; demo_put("$dir/testtags.php", $s);

  // the monthly reports, in Latin-1 as Weather-Display writes them
  $at = function ($v) use ($D) { return $D($v[1], '\o\n \d\a\y d \a\t \t\i\m\e H:i'); }; $ub2 = $ub === 'inHg' ? 'in.' : $ub; $ur2 = $ur === 'in' ? 'in.' : $ur;
  $lines = function ($v, $rm, $ry) use ($T, $W, $B, $R, $K, $at, $ut, $uw, $ub2, $ur2, $ud) {
    return " Average temperature     = {$T($v['temp']['av'])}°$ut\n Average humidity        = " . round($v['hum']['av']) . "%\n Average dewpoint        = {$T($v['dew']['av'])}°$ut\n Average barometer       = {$B($v['baro']['av'])} $ub2\n Average windspeed       = {$W($v['wind']['av'])} $uw\n Average gustspeed       = {$W($v['gust']['av'])} $uw\n Average direction       = " . sprintf('%03d', $v['dir']) . '° (' . demo_point($v['dir']) . ")\n"
      . " Rainfall for month      = {$R($rm)} $ur2\n Rainfall for year       = {$R($ry)} $ur2\n" . ($v['days'] ?? 0 ? '' : " Rainfall for day        = {$R($v['rain'])} $ur2\n") . " Maximum rain per minute = {$R($v['rate']['hi'][0] / 60)} $ur2 {$at($v['rate']['hi'])}\n<FONT COLOR=\"#FF0000\"> Maximum temperature     = {$T($v['temp']['hi'][0])}°$ut {$at($v['temp']['hi'])}</FONT>\n<FONT COLOR=\"#3333FF\"> Minimum temperature     = {$T($v['temp']['lo'][0])}°$ut {$at($v['temp']['lo'])}</FONT>\n"
      . '<FONT COLOR="#000000"> Maximum humidity        = ' . round($v['hum']['hi'][0]) . "% {$at($v['hum']['hi'])}\n Minimum humidity        = " . round($v['hum']['lo'][0]) . "% {$at($v['hum']['lo'])}\n Maximum pressure        = {$B($v['baro']['hi'][0])} $ub2 {$at($v['baro']['hi'])}\n Minimum pressure        = {$B($v['baro']['lo'][0])} $ub2 {$at($v['baro']['lo'])}\n"
      . " Maximum windspeed       = {$W($v['wind']['hi'][0])} $uw {$at($v['wind']['hi'])}\n Maximum gust speed      = {$W($v['gust']['hi'][0])} $uw  from " . sprintf('%03d', $v['gust']['hi'][2]) . '°(' . demo_point($v['gust']['hi'][2]) . ") {$at($v['gust']['hi'])}\n" . ($v['days'] ?? 0 ? '' : ' Daily wind run          = ' . sprintf('%05.1f', $K($v['run'])) . "$ud\n") . " Maximum heat index      = {$T($v['heat']['hi'][0])}°$ut {$at($v['heat']['hi'])}\n";
  };
  $first = new DateTime($D($now, 'Y-m-01'), $S['tz']);
  for ($k = 0; $k < 14; $k++, $first->modify('-1 month')) {
    $file = "$dir/" . $first->format('FY') . '.htm'; if (is_file($file) && ($k > 1 ? filesize($file) > 1000 : filemtime($file) > $now - 3600)) continue;
    $s = '<HTML><BODY><PRE>'; $rm = 0; $ry = 0; $total = null; $sunny = ''; $wetList = ''; $hours = 0; $frost = 0; $ice = 0; $n = 0; $highs = 0; $lows = 0; $gdd = 0;
    for ($t = new DateTime($first->format('Y-01-01'), $S['tz']); $t < $first; $t->modify('+1 day')) $ry += demo_day($S, $t->format('Y-m-d'))['rain'];
    for ($t = clone $first; $t->format('Ym') === $first->format('Ym') && $t->format('Y-m-d') < $today; $t->modify('+1 day')) {
      $v = demo_day($S, $t->format('Y-m-d')); $n++; $i = $t->format('d'); $rm += $v['rain']; $ry += $v['rain']; $hours += $v['sunny']; $frost += $v['temp']['lo'][0] < 0; $ice += $v['temp']['hi'][0] < 0; $highs += $v['temp']['hi'][0]; $lows += $v['temp']['lo'][0]; $gdd += max(0, (min(30, max(10, $v['temp']['hi'][0])) + min(30, max(10, $v['temp']['lo'][0]))) / 2 - 10);
      $s .= "\n<FONT COLOR=\"#3333FF\"><B>Averages and Extremes for day :$i</B></font>\n------------------------------------------------------------\n<FONT COLOR=\"#000000\">\n" . $lines($v, $rm, $ry) . "\n</FONT>\n<A HREF=\"" . $t->format('Ymd') . '.gif">Click here for todays 24 hour graph  :' . (int)$i . "</A>\n<br>";
      $sunny .= " $i " . sprintf('%02d:%02d', floor($v['sunny']), 60 * fmod($v['sunny'], 1)) . "hrs ,ET :{$R($v['et'])} $ur  ,{$f($v['solar']['hi'][0])} W/m²  ,{$f($v['uv']['hi'][0])} uv\n"; if ($v['rain'] > 0) $wetList .= '  ' . sprintf($ur === 'in' ? '%06.3f' : '%04.1f', $R($v['rain'])) . " $ur2  on day " . (int)$i . "\n";
      if (!$total) { $total = $v; $total['days'] = 1; } else { $total['days']++; foreach ($v as $q => $z) if (is_array($z)) { if ($z['hi'][0] > $total[$q]['hi'][0]) $total[$q]['hi'] = $z['hi']; if ($z['lo'][0] < $total[$q]['lo'][0]) $total[$q]['lo'] = $z['lo']; $total[$q]['av'] += ($z['av'] - $total[$q]['av']) / $total['days']; } else $total[$q] += $z; }
    }
    if (!$total) { demo_put($file, "$s</PRE></BODY></HTML>"); continue; }
    $total['dir'] = (int)round(rad2deg(atan2($total['y'], $total['x'])) + 360) % 360; $usual = $S['mean'] + $S['range'] * cos(2 * M_PI * ($first->format('z') + 15 - 202) / 365.2425) * ($S['lat'] < 0 ? -1 : 1);
    $s .= "\n   Averages and Extremes for the month of " . $first->format('F Y') . "\n\n---------------------------------------------------------------------------------------------\n" . preg_replace('/^( Average temperature[^\n]*)/', '$1; diff from climate av: ' . $dT($total['temp']['av'] - $usual) . "°$ut", $lines($total, $rm, $ry))
      . " Avg daily max temp      = {$T($highs / $n)}°$ut\n Avg daily min temp      = {$T($lows / $n)}°$ut\n Growing degrees days    =" . $f($ut === 'F' ? $gdd * 1.8 : $gdd) . " GDD\n Total windrun           = {$K($total['run'])}$ud\n------------------------------------------\nDay, Sunshine hours, ET, max solar, max uv\n------------------------------------------\n$sunny"
      . ' Sunshine hours month to date= ' . sprintf('%d:%02d', floor($hours), 60 * fmod($hours, 1)) . " hrs\n Frost days= $frost\n Ice days= $ice\n -----------------------------------\n Daily rain totals\n -----------------------------------\n$wetList</FONT></PRE></BODY></HTML>";
    demo_put($file, iconv('UTF-8', 'ISO-8859-1', $s));
  }
}
if (PHP_SAPI === 'cli' && isset($argv[0]) && realpath($argv[0]) === __FILE__) {
  $all = array_keys(demo_stations()); $want = array_slice($argv, 1) ?: $all;
  foreach ($want as $n) { if (!in_array($n, $all, true)) { echo 'Stations: ' . implode(', ', $all) . "\n"; exit(1); } $t = microtime(true); demo_write($n); printf("demo/%s written in %.1f s\n", $n, microtime(true) - $t); }
}
