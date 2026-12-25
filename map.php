<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// The map behind the earthquakes: countries and cities around the station, distances and directions from it true to scale.
// Only defines functions; api.php?q=map calls area_map() once and keeps the answer. The drawing is 360 x 360 with a circle of radius 160 in the middle.

/* Kilometres east and north on a map with the station in the middle (as polar() in js/app.js) */
function map_point($lat, $lon, $lat0, $lon0) {
  $a = deg2rad($lat); $b = deg2rad($lat0); $d = deg2rad($lon - $lon0);
  $c = acos(max(-1, min(1, sin($a) * sin($b) + cos($a) * cos($b) * cos($d)))) * 6371;
  $t = atan2(sin($d) * cos($a), cos($b) * sin($a) - sin($b) * cos($a) * cos($d));
  return array($c * sin($t), $c * cos($t));
}
function map_inside($ring, $x, $y) {
  $in = false; $n = count($ring);
  for ($i = 0, $j = $n - 1; $i < $n; $j = $i++)
    if (($ring[$i][1] > $y) !== ($ring[$j][1] > $y) && $x < ($ring[$j][0] - $ring[$i][0]) * ($y - $ring[$i][1]) / ($ring[$j][1] - $ring[$i][1]) + $ring[$i][0]) $in = !$in;
  return $in;
}
function area_map($file, $lat0, $lon0, $R) {
  $near = rad2deg($R / 6371) * 1.7; $far = 1.6 * $R; $land = array(); $city = array(); $code = '';
  $z = gzopen($file, 'r');
  while (($l = gzgets($z)) !== false) {
    $l = rtrim($l, "\n");
    if ($l[0] === 'C') { $code = substr($l, 2); continue; }
    if ($l[0] === 'P') { list(, $x, $y, $people, $name) = explode(' ', $l, 5); $p = map_point($y / 100, $x / 100, $lat0, $lon0); if (hypot($p[0], $p[1]) < $R * 0.95) $city[] = array((int)$people, $name, $p[0], $p[1]); continue; }
    $a = explode(' ', $l); $n = count($a); $x = $y = 0; $ring = array(); $s = $lat0 - $near; $t = $lat0 + $near; $any = false; $lo = $hi = null;
    for ($i = 1; $i < $n; $i += 2) { $x += $a[$i]; $y += $a[$i + 1]; $ring[] = array($x / 100, $y / 100); if ($y / 100 > $s && $y / 100 < $t) $any = true; }
    if (!$any && !map_inside($ring, $lon0, $lat0)) continue;
    $p = array(); $any = false; $prev = null; $q0 = end($ring);
    foreach ($ring as $c) { // long straight borders get points in between, because they are curved on this map
      $m = max(1, (int)ceil(max(abs($c[0] - $q0[0]), abs($c[1] - $q0[1])) / 0.5)); if (abs($c[0] - $q0[0]) > 180) $m = 1;
      for ($i = 1; $i <= $m; $i++) {
        $q = map_point($q0[1] + ($c[1] - $q0[1]) * $i / $m, $q0[0] + ($c[0] - $q0[0]) * $i / $m, $lat0, $lon0); $d = hypot($q[0], $q[1]);
        if ($d < 1.3 * $R) $any = true; else $q = array($q[0] / $d * $far, $q[1] / $d * $far); // what is far outside is drawn together on a ring around the map
        $q = array(180 + $q[0] / $R * 160, 180 - $q[1] / $R * 160);
        if ($prev && hypot($q[0] - $prev[0], $q[1] - $prev[1]) < ($d < 1.3 * $R ? 0.45 : 20)) continue;
        $p[] = $prev = $q;
      }
      $q0 = $c;
    }
    if (!$any && !map_inside($ring, $lon0, $lat0)) continue;
    if (!$any) $p = array(array(-80, -80), array(440, -80), array(440, 440), array(-80, 440)); // nothing but this country
    if (count($p) > 2) $land[] = array($code, $p);
  }
  gzclose($z);
  $path = '';
  foreach ($land as $r) { $c = array(); foreach ($r[1] as $q) $c[] = round($q[0], 1) . ' ' . round($q[1], 1); $path .= 'M' . implode('L', $c) . 'z'; }
  // the code of each country at the place farthest from its borders
  $cell = array(); $step = 9; $names = array();
  for ($x = 20; $x <= 340; $x += $step) for ($y = 20; $y <= 340; $y += $step) {
    $c = ''; if (hypot($x - 180, $y - 180) < 150) foreach ($land as $r) if ($r[0] !== '' && map_inside($r[1], $x, $y)) $c = $r[0]; // a country inside another one comes later or not at all; good enough for a label
    $cell[] = array($x, $y, $c);
  }
  foreach ($cell as $a) if ($a[2] !== '' && hypot($a[0] - 180, $a[1] - 180) > 30) {
    $m = 90; foreach ($cell as $b) if ($b[2] !== $a[2]) $m = min($m, hypot($a[0] - $b[0], $a[1] - $b[1]));
    if ($m > 12 && (!isset($names[$a[2]]) || $m > $names[$a[2]][2])) $names[$a[2]] = array($a[0], $a[1], $m);
  }
  $o = array(); foreach ($names as $k => $v) $o[] = array($k, $v[0], $v[1]);
  usort($city, function ($a, $b) { return $b[0] - $a[0]; }); $c = array();
  foreach ($city as $a) {
    $x = 180 + $a[2] / $R * 160; $y = 180 - $a[3] / $R * 160; $ok = hypot($x - 180, $y - 180) > 26 && count($c) < 6;
    foreach ($c as $b) if (abs($b[1] - $x) < 75 && abs($b[2] - $y) < 26) $ok = false;
    foreach ($o as $k => $b) if ($ok && abs($b[1] - $x) < 40 && abs($b[2] - $y) < 14) unset($o[$k]);
    if ($ok) $c[] = array($a[1], round($x, 1), round($y, 1));
  }
  return array('land' => $path, 'countries' => array_values($o), 'cities' => $c);
}
