# Services

One small file per outside service that [Weatherclerk](https://weatherclerk.org) can ask. `api.php` includes the one named in the settings.

A **forecast** file returns a function `($C, $lang, $units)` that gives `array('time' => ..., 'items' => ...)`, with °C, mm and cm in the items (see `forecast_weather_com`).

A **warnings** file returns `array('name' => ..., 'url' => ..., 'get' => function ($C, $lang) {...})`. `get` gives `array('time' => ..., 'alerts' => ...)`; every warning has
`level` (2 yellow, 3 orange, 4 red), `event`, `headline`, `text`, `advice`, `from`, `to` (seconds since 1970), `lang` and `sender`.

Use `fetch()` from `api.php` for the download: it keeps copies, so that visitors do not cause a request each.
