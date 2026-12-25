<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Five-day forecast of The Weather Company, with the key that Weather Underground gives to owners of a station.
return function ($C, $lang, $units) {
  $w = lang_words($lang); $S = $C['station'];
  $set = $units === 'us' ? 'e' : ($units === 'uk' ? 'h' : ($units === 'ms' ? 's' : 'm')); // their unit systems; the longer texts come with these units in them
  $url = 'https://api.weather.com/v3/wx/forecast/daily/5day?format=json&units=' . $set . '&language=' . (isset($w['_forecast']) ? $w['_forecast'] : 'en-US')
    . '&apiKey=' . rawurlencode($C['forecast']['key']) . '&geocode=' . $S['latitude'] . ',' . $S['longitude'];
  $f = "forecast-$lang-$units.json"; $body = fetch($f, $url, 3600, function ($s) { return has_list($s, 'daypart'); });
  return array('time' => filemtime($C['cache'] . "/$f"), 'items' => forecast_items($body, $units === 'us'));
};
