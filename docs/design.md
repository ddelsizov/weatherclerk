# Weatherclerk: design

Status: 24 December 2026. The name comes from the "Clerk of the Weather", in old English stories the official who decides whether it rains or shines.

## What and why

A free, open source website for personal weather stations that run Weather-Display. An owner uploads a folder to ordinary web hosting, fills in one settings file and gets a modern site from the files Weather-Display already uploads. It grows out of the site of one station, which becomes its first installation.

## Goals

- Complete from the first version: everything the original site has, for any place in the world where the outside services allow it.
- Set up by someone who can edit a text file and upload by FTP. No build step, no database, no accounts.
- Light, and usable in old browsers, like the original.

Not goals: a hosted service, a control panel with a login, replacing Weather-Display.
It would be a failure if an update overwrote an owner's settings, or if the site showed a wrong unit without anyone noticing.

## Approaches

1. **One settings file and a check page (chosen).** Nothing to log in to, easy to back up and to compare.
2. A setup wizard in the browser. Friendlier, but it needs a password and write access on every site: one more thing to attack.
3. A generator that builds a ready site on the owner's computer. Fast pages, but every change needs the tool again.

## Settings

`settings.php`, copied from `settings.example.php`. Updates never contain `settings.php`, `custom/` or `data/`.

| Group | Contents |
|---|---|
| Station | name, place and region (per language if wanted), latitude, longitude, height, time zone, station model, owner text, contact |
| Data | folder with the Weather-Display files, order of day and month in their dates |
| Units | temperature °C/°F; wind m/s, km/h, mph, knots, Beaufort; pressure hPa, mbar, inHg, mmHg; rain mm/in; snow cm/in; distance km/mi; ready sets "metric", "UK", "US"; 12 or 24 hour clock; date order |
| Languages | which ones are offered, which one is the default, and `translations` on/off. Off, or only one language: no flags, no language in the addresses |
| Look | default theme and themes offered, header photo or drawn hills only, icon, share picture |
| Pages | every page and home card on/off; own pages and own menu links; own list of links |
| Services | forecast key, warnings, UV, earthquakes (radius), lightning map, Meteoblue: each on/off |

## Units

- Everything is converted once, on reading, to °C, m/s, hPa and mm, using the units written in `testtags.php`. `clientraw.txt` always has fixed units.
- Everything is formatted once, on showing. No page does its own arithmetic.
- The visitor can switch between the owner's units and the metric or US set; the browser remembers it.
- Rounding, colour scales, chart steps and words such as "warmer by 0.4°" follow the unit. Differences are converted without the offset (1 °C = 1.8 °F).
- The monthly reports of Weather-Display are read with the units named in their own headings.

## Places

- Time zone and summer time come from PHP's own time zone list and are sent to the page, so any zone works in old browsers.
- Sun, moon and header sky from the coordinates, also south of the equator (seasons and the moon's shape turn round).
- Eclipses worked out for the owner's coordinates instead of a fixed table.
- Earthquake map drawn for the owner's place and radius from a world outline (Natural Earth, public domain).
- Warnings: Meteoalarm in Europe, National Weather Service in the USA; elsewhere the block is hidden. One small file per service, so others can be added.
- Forecast: Weather Underground with the owner's own key; without a key the forecast is hidden. Also one file per service.

## Languages

English, Bulgarian, Greek and Romanian at the start. One file per language; a new one is a copy of the English file. Texts name the station through a placeholder, never directly. A missing text falls back to English. A script lists missing texts.

## Missing data

A card without its sensor (solar, UV, lightning, soil and so on) does not appear. With `clientraw.txt` alone the live page still works, so other software that writes this file can be used too.

## Check page

`check.php` says in plain words what is right and what is missing: PHP version, files found and how old they are, time zone, units found in the data, forecast key accepted, folder for temporary files writable. It shows no keys and no folder paths. It only answers while `check` is on in the settings.

## Quality

- Automatic tests on GitHub for every change: unit conversion, reading of the data files, dates, languages complete, PHP 7.4 to 8.x, old-browser JavaScript.
- Made-up stations as test data: metric in Europe, US units in the USA, one south of the equator, and one with few sensors. The same data gives new users a demo to try.

## Publishing

- Licence: MIT. The font keeps its own (SIL OFL).
- New history: nothing from the private repository's past, and no station data, keys, photo of the town, or logos of other companies.
- About 130 to 150 short words per language are the same as in the language files of the older Saratoga/Carterlake templates, for which no licence was found. They are translated again before publishing. The credit to those authors stays.
- README with pictures, step by step setup, list of settings, help for common problems, how to contribute, change log. Versions are numbered; an update says what to do.

## Left out of the first version

Public data API with a database; other station software beyond `clientraw.txt`; more warning services.

## The first station

Its live site stays as it is until the project gives the same result from its settings. The change then needs its owner's yes, like every upload.
