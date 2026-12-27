<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Settings of the made-up stations in dev/demo.php. Which one: the environment WEATHERCLERK_DEMO, set by dev/router.php and the tests.
require_once __DIR__ . '/demo.php';
$name = getenv('WEATHERCLERK_DEMO') ?: 'europe'; $all = demo_stations(); $S = $all[$name];
$more = array(
  'europe' => array('units' => array('set' => 'metric', 'wind' => 'm/s'), 'warnings' => array('service' => 'meteoalarm', 'country' => 'slovenia', 'areas' => array('SI003', 'SI002'), 'region' => array('en' => 'the north-east', 'bg' => 'североизтока', 'el' => 'τα βορειοανατολικά', 'ro' => 'nord-est')), 'meteoblue' => 'maribor_slovenia_3195506'),
  'usa' => array('units' => array('set' => 'us'), 'clock' => 12, 'date_order' => 'mdy', 'warnings' => array('service' => 'nws', 'region' => 'Douglas County'), 'look' => array('theme' => 'Teal'),
    'own_pages' => array('webcam' => array('title' => array('en' => 'Webcam', 'bg' => 'Камера'), 'file' => 'dev/own-page.html')), 'menu_links' => array(array('Our town', 'https://example.com/')), 'station_links' => array(array('Example network', 'https://example.com/station'))),
  'south' => array('units' => array('set' => 'metric'), 'languages' => array('offered' => array('en', 'el'), 'from_browser' => false), 'station' => array('home_title' => 'Weather in Banksia Bay: live and forecast'), 'cards' => array('moon' => false), 'pages' => array('uv' => false)),
  'notags' => array('units' => array('set' => 'uk'), 'warnings' => array('service' => 'meteoalarm', 'country' => 'united-kingdom', 'areas' => array('UK006')), 'look' => array('theme' => 'Orange'), 'menu_links' => array(array('Our village', 'https://example.com/'), array('Parish council', 'https://example.com/'))),
  'small' => array('units' => array('set' => 'metric', 'wind' => 'kn', 'switch' => false), 'languages' => array('translations' => false), 'look' => array('theme' => 'Dark', 'themes' => array('Dark')), 'warnings' => array('service' => ''), 'uv_forecast' => false, 'forecast' => array('key' => ''), 'earthquakes' => array('on' => true, 'radius' => 1000)));
return array_replace_recursive(array(
  'station' => array('name' => $S['name'], 'region' => $S['region'], 'latitude' => $S['lat'], 'longitude' => $S['lon'], 'height' => $S['height'], 'time_zone' => $S['zone'], 'model' => $S['all'] ? 'Example Station Pro' : '', 'owner' => 'Weatherclerk demo'),
  'data' => array('folder' => "demo/$name"),
  'forecast' => array('service' => 'demo', 'key' => 'demo')), $more[$name]);
