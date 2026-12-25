<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Official warnings of the National Weather Service of the USA, for the coordinates of the station.
return array('name' => 'weather.gov', 'url' => 'https://www.weather.gov/alerts', 'get' => function ($C, $lang) {
  $S = $C['station'];
  $j = json_decode(fetch('alerts.json', "https://api.weather.gov/alerts/active?point=$S[latitude],$S[longitude]", 300, function ($s) { return has_list($s, 'features'); }), true);
  $res = array(); $levels = array('Extreme' => 4, 'Severe' => 3, 'Moderate' => 2, 'Minor' => 2);
  foreach ($j['features'] as $f) {
    $p = $f['properties']; $g = function ($k) use ($p) { return isset($p[$k]) && is_string($p[$k]) ? $p[$k] : ''; };
    if ($g('status') !== 'Actual' || $g('messageType') === 'Cancel') continue;
    $res[] = array('level' => isset($levels[$g('severity')]) ? $levels[$g('severity')] : 2, 'event' => $g('event'), 'headline' => $g('event'),
      'text' => $g('description'), 'advice' => $g('instruction'), 'from' => strtotime($g('onset') ?: $g('effective')), 'to' => strtotime($g('ends') ?: $g('expires')), 'lang' => 'en', 'sender' => $g('senderName'));
  }
  return array('time' => filemtime($C['cache'] . '/alerts.json'), 'alerts' => $res);
});
