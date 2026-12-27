<?php
// Weatherclerk, https://weatherclerk.org, MIT License
/* Weatherclerk settings.
   1. Copy this file to  settings.php  and change the copy. Updates never touch settings.php.
   2. Leave out what you do not need: anything missing in settings.php is taken from this file.
   3. Open  check.php  in your browser: it tells you what is right and what is missing.

   Texts that visitors read can be one text for every language, or one per language:
     'name' => 'Springfield'
     'name' => array('en' => 'Athens', 'el' => 'Αθήνα')
   true switches something on, false switches it off. */
return array(

/* ---------- the station ---------- */
'station' => array(
  'name'      => 'Springfield',              // the place, as in "Weather in Springfield"
  'region'    => '',                         // country or region, shown after the name: "Springfield, Illinois"
  'title'     => '',                         // name of the site; empty: "Weather in <name>"
  'home_title' => '',                        // title of the front page for browser tabs and search engines, such as 'Weather in Springfield: live and forecast'; empty: the name of the site
  'latitude'  => 39.80,                      // north is positive, south negative; two decimals are enough
  'longitude' => -89.65,                     // east is positive, west negative
  'height'    => 0,                          // metres above sea level (0: not shown)
  'time_zone' => 'America/Chicago',          // from the list at https://www.php.net/timezones
  'model'     => '',                         // for example 'Davis Vantage Pro2' or 'Ecowitt GW3000'
  'about'     => '',                         // your own text for the page "About", as HTML; empty: a short standard text
  'owner'     => '',                         // shown at the bottom, after the ©
  'contact'   => '',                         // an e-mail address or the address of a contact page; anyone can read it
),
'address'     => '',                         // address of the site, such as 'https://weather.example.com/'; visitors of the
                                             // same address with or without www are sent there. Empty: any address works

/* ---------- the files from Weather-Display ---------- */
'data' => array(
  'folder'     => 'data',                    // where clientraw.txt is, seen from this folder: 'data', '..', '../wx', or '/data' from the top of the site
  'date_order' => 'auto',                    // how Weather-Display writes dates: 'dmy' (24/12/2026), 'mdy' (12/24/2026) or 'auto'
  'refresh'    => 20,                        // seconds between live updates
  'updates'    => 100,                       // pause after this many, to save traffic (0: never)
),
// 'auto' looks at the data. false hides a sensor that the station does not have, true always shows it.
'sensors' => array('solar' => 'auto', 'uv' => 'auto', 'lightning' => 'auto'),

/* ---------- units, times and dates ---------- */
'units' => array(
  'set'         => 'metric',                 // 'metric', 'uk' or 'us'; the lines below change single units of the set
  'temperature' => '',                       // 'C', 'F'
  'wind'        => '',                       // 'm/s', 'km/h', 'mph', 'kn', 'Bft'
  'pressure'    => '',                       // 'hPa', 'mbar', 'inHg', 'mmHg'
  'rain'        => '',                       // 'mm', 'in'
  'snow'        => '',                       // 'cm', 'in'
  'distance'    => '',                       // 'km', 'mi'
  'switch'      => true,                     // visitors may choose other units for themselves
),
'clock'       => 24,                         // 24 or 12 hours
'date_order'  => 'dmy',                      // 'dmy' (24 Dec) or 'mdy' (Dec 24) on the pages

/* ---------- languages ---------- */
'languages' => array(
  'default'      => 'en',                    // for visitors whose own language is not offered
  'from_browser' => true,                    // the address without a language shows the visitor's own; false: always the default one, also to search engines
  'translations' => true,                    // false: only the default language, no flags
  'offered'      => array('en', 'bg', 'el', 'ro'), // in this order; every language is a file in the folder lang
),

/* ---------- look ---------- */
'look' => array(
  'theme'       => 'Blue',                   // Black, Blue, Dark, Fall, Green, Ice Tea, Mocha, Orange, Pastel, Purple, Red, Salmon, Silver, Spring, Taupe, Teal
  'themes'      => array(),                  // the ones visitors can choose from; empty: all; array('Blue'): no choice
  'photo'       => '',                       // a wide, low picture for the bottom of the header, such as 'custom/skyline.jpg'; empty: drawn hills
  'photo_lights' => array(),                 // where lit windows may appear at night: array(left, right, top, bottom) in pixels of the photo, several of them
  'icon'        => 'img/icon.png',           // picture in the browser tab
  'share'       => 'img/share.png',          // picture shown when someone shares the site, 1200 x 630
  'css'         => '',                       // your own style sheet, such as 'custom/style.css'
),

/* ---------- pages and cards ---------- */
// A page also stays away by itself when its service below is off or it has no data.
'pages' => array(
  'forecast' => true, 'advisory' => true, 'meteoblue' => true, 'uv' => true,
  'trends' => true, 'graphs' => true, 'history' => true, 'astronomy' => true, 'quake' => true, 'lightning' => true,
  'links' => true, 'about' => true, 'status' => true, 'glossary' => true, 'sitemap' => true,
),
'cards' => array('wind' => true, 'rain' => true, 'humidity' => true, 'sun' => true, 'moon' => true, 'uv' => true, 'forecast' => true, 'graphs' => true),
/* Your own pages. The text is an HTML file in the folder custom; custom/webcam.bg.html is used for Bulgarian if it exists.
   'own_pages' => array('webcam' => array('title' => 'Webcam', 'file' => 'custom/webcam.html')),  */
'own_pages'  => array(),
/* Links to other places in the menu:  'menu_links' => array(array('Our village', 'https://example.com/')),  */
'menu_links' => array(),
/* Other sites that show your station, for the bottom of the page: name, address, picture (32 x 32, may be left out) */
'station_links' => array(),
/* The page "Links": groups with a name and lines of  name, address, what it is.
   Each of them, the address too, can be one per language:  array('en' => 'https://example.com/en/', 'bg' => 'https://example.com/')  */
'links' => array(
  array('Weather Education', array(
    array('International Cloud Atlas', 'https://cloudatlas.wmo.int/en/home.html', 'All types of clouds, by the World Meteorological Organization'),
    array('Met Office', 'https://weather.metoffice.gov.uk/learn-about', 'How the weather works, by the British weather service'),
    array('Glossary of Meteorology', 'https://glossary.ametsoc.org/', 'Over 12,000 weather terms explained'),
  )),
  array('Weather Station Info', array(
    array('Weather Display', 'https://www.weather-display.com/', 'The software our station runs on'),
    array('Weather-Watch', 'https://discourse.weather-watch.com/', 'Forum for weather station owners'),
    array('Saratoga-Weather.org', 'https://saratoga-weather.org/scripts.php', 'Free scripts for weather websites'),
  )),
),
/* Addresses that your own pages may show in a frame (a webcam or video) or load pictures from:  array('https://www.youtube-nocookie.com') */
'allow_frames' => array(),
'allow_images' => array(),

/* ---------- services from other websites ---------- */
/* Forecast: 'weather.com' with the key that Weather Underground gives to owners of a station (wunderground.com, Member Settings, API Keys).
   Without a key there is no forecast. The key stays on the server: visitors never see it. */
'forecast' => array('service' => 'weather.com', 'key' => ''),
/* Official warnings. In the USA:    array('service' => 'nws')
   In Europe:  array('service' => 'meteoalarm', 'country' => 'france', 'areas' => array('FR075'))  - check.php lists the codes of your country
   'level': the lowest level shown, 2 yellow, 3 orange, 4 red. 'region': the name of the area for "No current alerts for ..." */
'warnings' => array('service' => '', 'country' => '', 'areas' => array(), 'level' => 2, 'region' => ''),
/* Meteoblue: open your place on meteoblue.com and copy the end of the address, such as 'springfield_united-states_4250542'. Empty: no page */
'meteoblue'   => '',
'uv_forecast' => true,                       // from KNMI/ESA, anywhere in the world
'earthquakes' => array('on' => true, 'radius' => 600), // radius of the map in km, 100 to 2000
'lightning_map' => true,                     // live map of Blitzortung.org

/* ---------- for the person who runs the site ---------- */
'check' => true,                             // check.php answers; set it to false when everything works
);
