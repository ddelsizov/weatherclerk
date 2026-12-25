# Languages

Every file here is one language of [Weatherclerk](https://weatherclerk.org). To add one, for example German:

1. Copy `ro.js` to `de.js`. (Not `en.js`: it only holds the English texts that differ from their short name.)
2. Change `LANG.ro = {` to `LANG.de = {`, and the lines that begin with `_` as described below.
3. Translate the right side of every line. The left side stays as it is.
4. Add `'de'` to `'offered'` under `'languages'` in `settings.php`.
5. Run `node tests/languages.js --missing`. It finds mistakes and lists what is still missing. Missing texts appear in English, so an unfinished file already works.

A pull request with your language is very welcome, and so are corrections by native speakers.

## Placeholders

| In the text | Becomes |
|---|---|
| `{place}`, `{region}` | the place of the station and the area of the warnings |
| `{t:10}` | 10 °C in the visitor's unit, such as 50°F |
| `{wind}` | km/h or mph |
| `{km}`, `{km:360000}` | the unit of distance, or a distance with its unit |
| `{june}`, `{december}`, `{daydiff}` | height of the midday sun in late June and late December, and the difference between the longest and the shortest day, at the station |
| `%s` | a value, such as in "Warmer %s than last hour" |

The name of a place is always put in as the owner wrote it. If your language changes the endings of names, choose a sentence that works with any name, such as "Weather: {place}".

## Lines that begin with _

| Name | Meaning |
|---|---|
| `_name`, `_short`, `_flag` | the language in its own words, two letters, and the inside of a 30 x 20 SVG flag |
| `_forecast` | the code the forecast service uses, such as `de-DE` |
| `_font` | `cyrillic` or `greek` when the language needs that font file; leave it out for Latin letters |
| `_dirs` | 1 when the wind directions in the forecast texts should be translated |
| `_month` | a rule (search, replace) for the name of a month inside a sentence, when it needs another ending there |
| `_in` | a rule for the word before the name of a place, such as the Bulgarian "в" that becomes "във" |
| `_de` | a word that goes after larger numbers, as in the Romanian "20 de zile" |
| `_times`, `_fix` | lists of rules that correct the texts of the forecast service, such as "AM" and "PM" |

Leave out what you do not need.
