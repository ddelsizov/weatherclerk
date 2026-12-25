<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// A made-up forecast for the made-up stations in dev/demo.php. Not for a real website.
return function ($C, $lang, $units) {
  $name = getenv('WEATHERCLERK_DEMO'); if (!$name) out(array('error' => 'only for the demo'), 404);
  require_once __DIR__ . '/../dev/demo.php'; $S = demo_station($name); $items = array(); $sets = unit_sets(); $u = $sets[isset($sets[$units]) ? $units : 'metric'];
  $d = new DateTime('now', $S['tz']); $early = (int)$d->format('G') < 15; $names = array('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday');
  for ($i = 0; $i < 6; $i++, $d->modify('+1 day')) {
    $v = demo_day($S, $d->format('Y-m-d')); $c = demo_at($S, (new DateTime($d->format('Y-m-d') . ' 13:00', $S['tz']))->getTimestamp())['cloud'];
    foreach (array(true, false) as $day) {
      if (!$i && $day && !$early) continue;
      $wet = $v['rain'] > 0 && $day; $cold = $v['temp']['hi'][0] < 1; $t = $day ? $v['temp']['hi'][0] : $v['temp']['lo'][0];
      $word = $wet ? ($cold ? 'Snow' : 'Rain') : ($c < 0.3 ? ($day ? 'Sunny' : 'Clear') : ($c < 0.65 ? 'Partly cloudy' : 'Cloudy'));
      $items[] = array('name' => text($day ? $names[$d->format('w')] : 'Night', $lang, $C), 'day' => $day, 'icon' => $wet ? ($cold ? 16 : 12) : ($c < 0.3 ? ($day ? 32 : 31) : ($c < 0.65 ? ($day ? 30 : 29) : 26)), 'phrase' => text($word, $lang, $C),
        'text' => text($word, $lang, $C) . '. ' . text($day ? 'Max' : 'Min', $lang, $C) . ' ' . show('temperature', $t, $u, 0) . '.', 'temp' => round($t, 1), 'pop' => $wet ? 80 : 10, 'rain' => $wet && !$cold ? $v['rain'] : 0, 'snow' => $wet && $cold ? '2-5' : '', 'uv' => $day ? round($v['uv']['hi'][0]) : 0);
    }
  }
  return array('time' => time(), 'items' => $items);
};
