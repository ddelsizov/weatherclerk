# Changes

## Not released yet

- `'from_browser' => false` under `'languages'` makes the address without a language always show the default language, instead of the visitor's own. Search engines do not ask for a language, so without it they see English there. Languages chosen by a visitor are still remembered.
- `'home_title'` under `'station'` gives the front page its own title for browser tabs and search engines.
- The main heading of the front page, for screen readers and search engines, is the name of the site instead of the place and region.
- The measured sunlight counts for the clouds in the header and the small weather icon. When the station says "cloudy" but the sun shines through, the sky shows clouds with gaps and the sun between them, or only a few clouds in strong sun. It needs a solar sensor and the sun at least 5° high; rain, snow, thunder and fog stay as reported.
- "Mainly cloudy" from Weather-Display is understood and translated, as "Mostly cloudy" was.
- The front page has no "Pause" button any more. "Resume" and "Try again" still appear there when the updates have stopped or the connection is lost. The other pages keep the button.

## 0.9.1, 25 December 2026

- Weatherclerk has a home: https://weatherclerk.org. Settings and data stay as they are.
- The README shows more of what it does.
- Sleet is a condition of its own: when the station reports snow but the air is too warm for it to stay frozen, the words, the icon and the sky show rain and snow together.
- The words, the icon and the sky in the header always say the same. Many more wordings of Weather-Display are understood and translated, for example "Snow fall" and "Stopped snowing".
- `check.php` counts only the warnings that are really shown, without the green and expired ones.
- The addresses on the page "Links" can be different for each language.
- A site without a picture under "The station on other sites" gets its first letter on a proper tile.
- Izmir and Tirana have their local names on the earthquake map.

## 0.9.0, 24 December 2026

The first public version: one settings file, units, four languages, colour styles, sun and moon for any place, warnings for Europe and the USA, a page that checks the set-up, and five made-up stations to try it with. Version 1.0 follows when it has proved itself at more stations.
