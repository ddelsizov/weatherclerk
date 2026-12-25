<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Makes img/world.txt.gz, the outline of all countries and the larger cities, from Natural Earth (naturalearthdata.com, public domain):
//   php dev/make-world.php ne_50m_admin_0_countries.geojson ne_50m_populated_places_simple.geojson
// Lines:  C code            a country begins
//         R lon lat ...     a ring of it, in hundredths of a degree, each point as the difference from the one before
//         P lon lat people name
$o = '';
$n = function ($x) { return (int)round($x * 100); };
foreach (json_decode(file_get_contents($argv[1]), true)['features'] as $f) {
  $p = $f['properties']; $code = isset($p['ISO_A2_EH']) && $p['ISO_A2_EH'] !== '-99' ? $p['ISO_A2_EH'] : $p['ISO_A2'];
  $o .= 'C ' . ($code === '-99' ? '' : $code) . "\n";
  foreach ($f['geometry']['type'] === 'Polygon' ? array($f['geometry']['coordinates']) : $f['geometry']['coordinates'] as $poly) foreach ($poly as $ring) {
    $a = array(); $lx = $ly = 0;
    foreach ($ring as $k => $c) { $x = $n($c[0]); $y = $n($c[1]); if ($k && $x === $lx && $y === $ly) continue; $a[] = ($x - $lx) . ' ' . ($y - $ly); $lx = $x; $ly = $y; }
    if (count($a) > 3) $o .= 'R ' . implode(' ', $a) . "\n";
  }
}
foreach (json_decode(file_get_contents($argv[2]), true)['features'] as $f) { $p = $f['properties']; $o .= 'P ' . $n($f['geometry']['coordinates'][0]) . ' ' . $n($f['geometry']['coordinates'][1]) . " $p[pop_max] $p[name]\n"; }
file_put_contents(__DIR__ . '/../img/world.txt.gz', gzencode($o, 9));
echo strlen($o), ' bytes, packed ', filesize(__DIR__ . '/../img/world.txt.gz'), "\n";
