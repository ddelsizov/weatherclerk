<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Units, dates and times in PHP. Also prints what tests/units.js compares with the browser's side.   php tests/units.php
require __DIR__ . '/../lib.php';
$bad = 0; $n = 0;
function same($what, $got, $want) { global $bad, $n; $n++; if ($got !== $want) { $bad++; fwrite(STDERR, "WRONG $what: got " . var_export($got, true) . ', expected ' . var_export($want, true) . "\n"); } }
$us = units_of(array('set' => 'us')); $m = units_of(array('set' => 'metric'));
same('us temperature', show('temperature', 0, $us), '32.0°F'); same('us pressure', show('pressure', 1013.25, $us), '29.92 inHg'); same('us rain', show('rain', 25.4, $us), '1.00 in'); same('metric wind', show('wind', 10, $m), '36.0 km/h');
same('minus nought', show('temperature', -0.04, $m), '0.0°C'); same('nothing', show('temperature', null, $m), '–'); same('own choice', units_of(array('set' => 'uk', 'wind' => 'kn', 'rain' => 'furlong'))['wind'], 'kn'); same('unknown unit ignored', units_of(array('set' => 'uk', 'rain' => 'furlong'))['rain'], 'mm'); same('unknown set', units_of(array('set' => 'x'))['temperature'], 'C');
same('°F read', to_base('50', '°F', 'temperature'), 10.0); same('difference in °F', to_base('1.8', 'F', 'temperature', true), 1.0); same('Latin-1 degree', round(to_base('50', 'F', 'temperature'), 2), 10.0); same('knots', round(to_base(10, 'kts', 'wind'), 2), 5.14); same('unknown', to_base(1, 'furlong', 'wind'), null);
same('time pm', hhmm('8:05 PM'), '20:05'); same('time with _', hhmm('12:15_am'), '00:15'); same('no time', hhmm('--'), ''); same('24 hours', hhmm('7:03'), '07:03');
same('date dmy', iso_date('3/11/2026', 'dmy'), '2026-11-03'); same('date mdy', iso_date('3/11/2026', 'mdy'), '2026-03-11'); same('date iso', iso_date('2026-11-3', 'mdy'), '2026-11-03'); same('no such date', iso_date('31/2/2026', 'dmy'), ''); same('two-digit year', iso_date('3.11.26', 'dmy'), '2026-11-03');
$t = station_tags(array('uomtemp' => '&deg;F', 'uomwind' => 'mph', 'uombaro' => 'in.', 'uomrain' => 'in', 'temp5minuteago' => '50.0', 'maxgsthr' => '10.0 mph   NNW', 'baro5minuteago' => '29.92', 'rain5minuteago' => '1.00', 'windruntoday' => '10.0', 'dewchangelasthour' => '+1.8', 'date' => '12/24/2026', 'lighteningcountlasttime' => '2:03:48 PM 11/19/2026'), 'mdy');
same('tags: temperature', $t['temp5minuteago'], '10'); same('tags: gust', $t['maxgsthr'], '4.4704 NNW'); same('tags: pressure', $t['baro5minuteago'], '1013.2075'); same('tags: rain', $t['rain5minuteago'], '25.4'); same('tags: miles follow inches', $t['windruntoday'], '16.0934'); same('tags: difference', $t['dewchangelasthour'], '1'); same('tags: date', $t['date'], '2026-12-24'); same('tags: last strike', $t['laststrike'], '2026-11-19 14:03');
$w = function ($level, $from, $to) { return array('level' => $level, 'from' => time() + $from * 3600, 'to' => time() + $to * 3600); };
same('warnings shown', count(alerts_now(array($w(1, -1, 5), $w(2, -5, -1), $w(3, 60, 70), $w(2, -1, 5), $w(3, 20, 30)), 2)), 2); // green, over, too far ahead, now, tomorrow
// The station's words: what it sent, °C, humidity, mm of rain a minute, picture number; then the words, and the picture's code (made in js/core.js only)
$c = array(
  array('Night_time/Snow_fall/Scattered_clouds_', 1.5, 93, 0.01, 15, 'Night time|Sleet|Scattered clouds', 'MCx'), array('Night_time/Stopped_snowing/Scattered_clouds_', 1.4, 93, 0.01, 1, 'Night time|Stopped snowing|Scattered clouds', 'MC'),
  array('Snow_fall/Overcast_', -2, 90, 0, 18, 'Snowfall|Overcast', 'Ks'), array('Snow_fall/Overcast_', 1.5, 50, 0, 18, 'Snowfall|Overcast', 'Ks'), array('Snow_fall/Overcast_', 4, 90, 0, 25, 'Sleet|Overcast', 'Kx'), array('Light_snow/Overcast', -1, 90, 0, 14, 'Light snow|Overcast', 'Ks'),
  array('Sunny/Snow_showers', -3, 80, 0, 0, 'Sunny|Snowfall', 'SCs'), array('Heavy_snow_showers', -3, 80, 0, 25, 'Heavy snow', 'Ks'), array('Snow_grains', -3, 80, 0, 25, 'Snowfall', 'Ks'), array('Light_rain_and_snow', -1, 90, 0, 20, 'Sleet', 'Kx'), array('Sleet', 2, 90, 0, 23, 'Sleet', 'Kx'),
  array('Dry/Overcast', 8, 90, 0.05, 18, 'Overcast|Moderate rain', 'Kr'), array('Stopped_raining/Overcast', 8, 90, 0.01, 34, 'Overcast|Light rain', 'Kr'), array('Stopped_raining/Overcast', 8, 90, 0, 34, 'Stopped raining|Overcast', 'K'), array('Dry/Overcast', -2, 90, 0.01, 18, 'Dry|Overcast', 'K'),
  array('Recent_showers/Overcast', 8, 90, 0, 18, 'Stopped raining|Overcast', 'K'), array('Light_rain_showers', 8, 90, 0, 22, 'Light rain', 'SCr'), array('Heavy_rain', 8, 90, 0, 18, 'Heavy rain', 'KR'), array('Thunder_storm_with_rain/Overcast', 18, 90, 0.2, 31, 'Thunderstorm|Overcast', 'Kt'), array('Freezing_rain', -1, 90, 0, 20, 'Freezing rain', 'Kr'),
  array('Freezing_fog', -1, 99, 0, 6, 'Fog', 'f'), array('Sunny/Dry/Clear_skies', 20, 40, 0, 0, 'Sunny|Dry|Clear skies', 'S'), array('Sunny\\Windy', 20, 40, 0, 0, 'Sunny|Windy', 'S'), array('Tornado', 20, 40, 0, 32, 'Tornado', 'Kw'), array('Snow_fall', 1.5, 'x', 0, 25, 'Sleet', 'Kx'), array('---', 5, 80, 0, 18, '---', 'K'),
  array('Mainly_cloudy/Dry', 3.2, 87, 0, 3, 'Mostly cloudy|Dry', 'K'));
foreach ($c as $k) same("words of $k[0] at $k[1]", implode('|', sky_words($k[0], $k[1], $k[2], $k[3])), $k[5]);
foreach (array('bg', 'el', 'ro') as $l) foreach (sky_table() as $k) same("$l has $k[1]", isset(lang_words($l)[$k[1]]), true);
// What the browser must show the same way: kind, unit, value, text
$o = array(); foreach (units() as $kind => $all) foreach ($all as $unit => $u) foreach (array(-31.27, -0.03, 0, 0.26, 4.45, 13.9, 33.4, 987.63) as $x) if ($x >= 0 || $kind === 'temperature') $o[] = array($kind, (string)$unit, $x, show($kind, $x, array($kind => $unit)));
$z = array(); foreach (array('Europe/Sofia', 'America/New_York', 'Australia/Lord_Howe', 'Asia/Kathmandu', 'Atlantic/Reykjavik', 'America/Sao_Paulo') as $name) { $w = array(); for ($i = 0; $i < 40; $i++) { $ts = 1774000000 + $i * 804321; $d = new DateTime("@$ts"); $d->setTimezone(new DateTimeZone($name)); $w[] = array($ts, $d->format('Y-m-d H:i')); } $z[] = array($name, zone_list($name), $w); }
if (in_array('--json', $argv, true)) echo json_encode(array('sets' => unit_sets(), 'show' => $o, 'zones' => $z, 'sky' => $c)); else echo $bad ? "$bad of $n wrong\n" : "units.php: all $n right\n";
exit($bad ? 1 : 0);
