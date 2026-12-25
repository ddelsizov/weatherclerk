<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Official warnings in Europe, from the national weather services through EUMETNET Meteoalarm. check.php lists the codes of the areas.
function meteoalarm_feed($C) {
  $country = preg_replace('/[^a-z-]/', '', strtolower($C['warnings']['country']));
  return json_decode(fetch('alerts.json', "https://feeds.meteoalarm.org/api/v1/warnings/feeds-$country", 300, function ($s) { return has_list($s, 'warnings'); }), true);
}
return array('name' => 'meteoalarm.org', 'url' => 'https://www.meteoalarm.org/', 'get' => function ($C, $lang) {
  $j = meteoalarm_feed($C); $res = array();
  foreach ($j['warnings'] as $w) {
    if (empty($w['alert']['info'])) continue;
    $best = null; $bl = '';
    foreach ($w['alert']['info'] as $info) {
      $ours = false;
      foreach (isset($info['area']) ? $info['area'] : array() as $a)
        foreach (isset($a['geocode']) ? $a['geocode'] : array() as $g)
          if (isset($g['value']) && in_array($g['value'], (array)$C['warnings']['areas'], true)) $ours = true;
      if (!$ours) continue;
      $l = strtolower(substr(isset($info['language']) ? $info['language'] : 'en', 0, 2));
      if ($best === null || $l === $lang || ($l === 'en' && $bl !== $lang)) { $best = $info; $bl = $l; }
    }
    if ($best === null) continue;
    $level = 0; $g = function ($k) use ($best) { return isset($best[$k]) && is_string($best[$k]) ? $best[$k] : ''; };
    foreach (isset($best['parameter']) ? $best['parameter'] : array() as $p) if ($p['valueName'] === 'awareness_level') $level = (int)$p['value'];
    $res[] = array('level' => $level, 'event' => $g('event'), 'headline' => $g('headline'), 'text' => $g('description'), 'advice' => $g('instruction'),
      'from' => strtotime($g('onset') ?: $g('effective')), 'to' => strtotime($g('expires')), 'lang' => $bl, 'sender' => $g('senderName'));
  }
  return array('time' => filemtime($C['cache'] . '/alerts.json'), 'alerts' => $res);
});
