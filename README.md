# Weatherclerk

A free website for your weather station. It shows the files that [Weather-Display](https://www.weather-display.com/) already uploads as a fast, modern site that works on phones, on computers and in old browsers. You copy a folder to ordinary web hosting and fill in one settings file. No database, no accounts, nothing to build.

The "Clerk of the Weather" is an old English joke: the official who is said to decide whether it rains or shines.

![The home page of a made-up station](docs/home.png)

| On a phone, in °F and inches | Sun and moon, dark style |
|---|---|
| ![Home page on a phone](docs/phone.png) | ![Sun and moon page](docs/dark.png) |

## What it shows

- Live temperature, wind, rain, humidity, pressure, sun and UV, renewed every few seconds without loading the page again
- A header with the real sky: clouds, sun, moon, stars, rain and snow as they are now at your station
- Graphs of the last 24 hours, trends of the last two hours, records of the day, month and year
- The monthly reports of Weather-Display as readable pages, day by day
- Sun and moon: rise and set, twilight, golden hour, moon phases, supermoons, seasons and eclipses, worked out for your coordinates anywhere in the world
- Forecast, official warnings, UV forecast, earthquakes around you on a map, live lightning map
- A glossary that explains the words

Everything can be switched off, and what your station does not have stays away by itself.

**Units:** °C or °F; m/s, km/h, mph, knots or Beaufort; hPa, mbar, inHg or mmHg; mm or inches; km or miles; 24 or 12 hours; day or month first. Visitors can choose their own units.

**Languages:** English, Bulgarian, Greek and Romanian. You choose which ones are offered, or switch translations off. [Adding a language](lang/README.md) means translating one file.

**Look:** 16 colour styles, your own photo in the header, your own pages and links in the menu.

## What you need

- Weather-Display uploading `clientraw.txt` to your hosting (needed), and `clientrawextra.txt`, `testtags.php` and the monthly reports (each brings more pages)
- Hosting with PHP 7.2 or newer and the usual extensions curl, json, iconv and zlib

## Setting it up

1. [Download Weatherclerk](https://github.com/ddelsizov/weatherclerk/archive/refs/heads/main.zip), unpack it, and copy the contents to your website, to the top folder or to one of its own such as `weather`. The folders `demo`, `dev`, `docs` and `tests` are for developers and can stay away.
2. Copy `settings.example.php` to `settings.php`. Enter at least the name of the place, latitude, longitude, time zone, and the folder that Weather-Display uploads to. A complete example:

   ```php
   <?php
   return array(
     'station' => array(
       'name' => 'Springfield', 'region' => 'Illinois',
       'latitude' => 39.80, 'longitude' => -89.65,
       'time_zone' => 'America/Chicago',
     ),
     'data' => array('folder' => '../wx'),
     'units' => array('set' => 'us'),
     'clock' => 12,
     'date_order' => 'mdy',
     'warnings' => array('service' => 'nws'),
   );
   ```

3. Open `check.php` in your browser. It tells you what works, what is missing and how to fix it.
4. When everything is right, set `'check' => false`.

All settings are explained in [settings.example.php](settings.example.php). What you leave out keeps its standard value.

### Forecast

The forecast needs a key that Weather Underground gives free of charge to owners of a station that sends it data: wunderground.com, Member Settings, API Keys. Enter it under `'forecast'`. It stays on your server; visitors never see it. Without a key the site simply has no forecast.

### Official warnings

- USA: `'warnings' => array('service' => 'nws')`. The coordinates are enough.
- Europe: `'warnings' => array('service' => 'meteoalarm', 'country' => 'france', 'areas' => array('FR075'))`. `check.php` lists the codes of the areas in your country that have a warning at that moment.

### Your own pages, photo and style

Put your files in the folder `custom` and name them in `settings.php`. [custom/README.md](custom/README.md) has an example of each. The texts for "About", the links page and the links in the menu are settings too.

### Search engines

Add `Sitemap: https://your-address/sitemap.php` to the `robots.txt` at the top of your site.

## Updating

Copy the new version over the old one. Your `settings.php`, the folder `custom` and your data are not part of Weatherclerk, so they are never touched. New settings work with their standard values until you add them to your file.

## When something is wrong

| What you see | What to do |
|---|---|
| "The settings cannot be read" | A comma or a quote is missing near the line it names |
| The values do not change | Is `clientraw.txt` new? `check.php` shows its age |
| Times are off by an hour or more | Check `time_zone`, and the clock of the computer with Weather-Display |
| Dates have day and month the wrong way round | Set `'data' / 'date_order'` to `'dmy'` or `'mdy'` |
| No forecast or warnings | The folder `cache` must be writable; `check.php` names the reason |
| A sensor you do not have is shown, or the other way round | Set it under `'sensors'` |

## Trying it without a station

Five made-up stations come with it. With PHP on your computer:

```
php -S localhost:8080 dev/router.php
```

Then open `http://localhost:8080/?demo=europe`, or `usa`, `south` (Australia), `small` (few sensors) and `notags`. Add `&warning=1` to see example warnings.

## Privacy

Weatherclerk sets no cookies and counts nobody. The visitor's choice of language, units and style stays in their browser. A visitor's browser contacts another site only on these pages: earthquakes (EMSC), Meteoblue and the lightning map (Blitzortung.org). Switch them off if you prefer. Your server asks the forecast, warning and UV services with the coordinates from your settings.

## Helping

Ideas, bug reports and pull requests are welcome, above all new languages and warning services of other countries. The code has no build step: what you see is what runs. The browser code is plain ES5 so that old computers can use it.

```
php tests/units.php && php tests/site.php
node tests/astro.js && node tests/units.js && node tests/languages.js
```

A forecast or warning service is one small file in the folder `services`; copy the nearest one. [docs/design.md](docs/design.md) explains the reasons behind the main decisions.

## Thanks

Weatherclerk builds on the work of the authors of the older templates for Weather-Display: [Saratoga-Weather.org](https://saratoga-weather.org/), CarterLake.org, TNET Weather, Long Beach Weather and Designs by Haran. The letters are [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) (SIL Open Font License, see `font/OFL.txt`). The outlines of countries are from [Natural Earth](https://www.naturalearthdata.com/) (public domain). The astronomy is tested against [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT).

Weatherclerk is not connected with Weather-Display or with any of the services it can show. Never base important decisions on a private weather station.

[MIT License](LICENSE)
