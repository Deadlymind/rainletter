# RainLetter

[Open RainLetter](https://rainletter.deadlymind.com/). Write a letter, choose what opens it and send one link. The reader sees a sealed envelope. Every letter has a key and an opening date.

## Start locally

With a current Node.js version, run `node tools/serve.mjs` and open [the local app](http://127.0.0.1:4410/). No installation or build step is needed. Links made on this loopback address only work on the same computer. Use **Open as reader** to try one.

For a phone, the static files need an HTTPS origin. The service worker caches the app on first visit. Opened letters, distance checks and moon calculations work offline once the app is cached. Getting a fresh weather report needs a connection.

The classic and [new design](https://rainletter.deadlymind.com/?look=new) share drafts, links and opened letters. The switch at the top sets a Loadout design cookie for one year. Switching back removes it. A shared link from the new design uses it for the visit. Both designs can be opened offline after the service worker finishes saving them. The new layout uses local [Newsreader](fonts/newsreader.OFL.txt) and [Manrope](fonts/manrope.OFL.txt) typefaces.

## Language

Use the globe in the header or in an open dialog. Both designs offer the same 20 languages. For example, [Arabic](https://rainletter.deadlymind.com/?lang=ar) and [Japanese](https://rainletter.deadlymind.com/?lang=ja) open directly. A language in the address takes priority, followed by your last selection, your browser languages and English. A first visit to each translation needs internet access. The app keeps English and the translations you use available offline once the browser has saved them.

The example changes language. Your own words, drawing, link and deadline stay the same. A shared letter opens with the reader’s language settings. Draft files store the original text and the stationery choices. The folding card uses the language selected when you print.

The local preview reads one language table at a time. The release job also writes translated HTML for both designs and their missing-page messages so that link previews can read the text before JavaScript runs.

Coordinates accept a dot or comma as the decimal separator, including values such as `.537` or `-,537`. Use whole days from 1 through 3,650 for the opening date. Drafts preserve unfinished fields so you can correct them before making a link.

## When it opens

- Rain includes drizzle, rain showers and thunderstorms. First snow means the first time the reader checks while the current weather reports snow. There are no background checks.
- Warm day means the first daylight check with a temperature of at least 20 °C. Clear night requires nighttime, a clear sky code and zero reported cloud cover.
- Sunset works for the hour after the estimated downward crossing of −0.833° solar altitude at the reader's position or chosen city. It runs locally. Terrain, refraction and the approximate solar model can shift sunset. Polar regions may have days without one.
- New and cached weather reports need a valid UTC timestamp no more than 30 minutes old or five minutes ahead. Check your device clock if reports are rejected.
- A weather check uses the reader’s location or one of the city centres listed in the app. Reports come from [Open-Meteo](https://open-meteo.com/), using its [weather codes](https://open-meteo.com/en/docs). Local conditions may differ, especially in passing showers.
- Full moon means the reader’s entire local calendar day of the estimated full moon, based on the Moon and Sun reaching opposite ecliptic longitudes. The approximation can be a day off near midnight.
- For a place, the sender enters a latitude and longitude or uses their current position. The reader checks the distance with their device. Both GPS checks for this key ask for a new fix if the device reports uncertainty over 100 metres. A fix can still be wrong.
- A letter opens automatically after 30 days by default. Choose 1 to 3,650 whole days, each 24 hours from link creation. This uses the device clock. Reopening the same link works in the same browser profile until site data is removed.

## Paper and files

- Choose one of three papers, seals and writing styles. Available cursive faces depend on the reader's device. Sketch a small picture with a finger, mouse, or the arrow keys and Space. The drawing uses at most 480 bytes. Shorten the message or sketch if the combined link exceeds 3,500 characters.
- Save a draft as a RainLetter JSON file and open it again or drop it on the editor. This includes entered coordinates, even if another key is selected. Drafts and one undo are kept in this tab. Save a file before closing the tab or if the browser reports a storage problem.
- After making the link, choose **Print folding card**. Cut and fold with the printed side out. Test the QR code before giving the card away. A single QR code can hold at most 2,953 ASCII bytes in byte mode. Send longer links directly. The QR encoder is Kazuhiko Arase's [QR Code Generator](vendor/LICENSE.txt).

## Privacy and limits

The letter, opening time and any chosen spot are encoded after `#`. Browsers leave that fragment out of requests to the site. **Someone who knows how can read the letter early.** Anyone with the full URL can see the chosen coordinates. Sharing services, browser history and clipboard tools may retain a copy of the link.

Only a weather check contacts Open-Meteo. It receives the selected city centre or device coordinates rounded to a roughly 5 km grid and sees the requester’s IP address. Distance and moon checks run on the device. The app stores the draft in the current tab and an identifier for each opened letter in browser storage. Clearing site data removes them. The active page keeps the last rounded location and weather reply in memory for up to five minutes. Reloading or leaving the page clears that copy. The next weather check then needs a connection. Private browsing or disabled storage can prevent these features from working.

The editor allows up to 1,500 Unicode code points, counting line breaks and emoji components. Longer inputs stay visible for editing and cannot be shared until shortened. The original link format carries a sorted alphabet and packed character indices or plain UTF-8, whichever is shorter. Existing links still work. Both formats include a checksum for damage detection and run entirely on the device.

For dense Chinese text that would exceed 3,500 characters, the app can use a second format. It supports the entire U+4E00–U+9FFF block, ASCII, U+3000–U+303F, U+FF01–U+FF65 and selected punctuation. It encodes the text in 80 URL fragment symbols. Even 1,500 distinct characters from this alphabet fit in 3,500 characters with a base URL up to 47 characters long. A longer base, uncommon ideograph extensions or mixed scripts can still exceed 3,500. The share panel warns about long links. Some messaging apps can shorten links or split them at punctuation, so send the complete URL.

## Checks

Run `node test/proof.mjs` to repeat the link and weather proof. Local results were 500 distinct letters restored exactly, 500 truncated links rejected and 12 opening decisions correct using six saved synthetic weather replies. The samples include Arabic, Chinese, emoji, combining marks, right-to-left scripts and line breaks.

Each longest sample is an original, complete 1,500-character letter with the largest metadata option (a place) and a 47-character base URL.

| Language | Distinct characters | Whole URL | Target |
| --- | ---: | ---: | ---: |
| English | 45 | 1,559 | ≤ 3,500 |
| Arabic | 41 | 1,474 | ≤ 3,500 |
| Chinese | 594 | 3,096 | ≤ 3,500 |

The extended proof adds 26 stress cases. It includes 14 samples of 1,500 distinct Han characters drawn from a seeded shuffle covering every one of the 20,992 primary ideographs, random draws with replacement, consecutive characters, punctuation, and all four keys. The largest complete URL was 3,500 characters, including the same 47-character base and full place metadata. Truncation, extra characters and mutations in the text and metadata were rejected. A local Chrome check at 390 pixels also opened the copied 3,475-character loopback link with all 1,500 shuffled characters intact.

`node test/conditions.mjs` checks the weather-code groups, rounded grid, 100-metre boundary, date line and a full moon date. `node test/boundaries.mjs` covers exact distances and stale weather. `node test/extras.mjs` exercises 189 combinations of key and stationery, with and without a drawing, the QR capacity boundary, malformed drafts and 64 sunset cases. Browser tests include quota failure, saved draft files, keyboard drawing and simulated weather.

The language checks compare the 19 translation files with the English table. On the runner, Chromium captures nine views per design, language and width at 320, 390 and 1,440 pixels. It checks the page bounds, labels, headings and selected pairs of elements for clipping or overlap. The Arabic, Japanese, Russian, German and Hindi journeys also reopen a downloaded draft, print a card to PDF and switch languages offline. Screenshots and draft files stay on the temporary runner.

[Check next](https://github.com/Deadlymind/rainletter/actions/workflows/check.yml) runs proofs and Chromium, Firefox and WebKit checks, including Caddy routing, without publishing. Browser tests use saved replies and simulated positions. [Publish](https://github.com/Deadlymind/rainletter/actions/workflows/publish.yml) runs on main and packages the checked static site and checksum in the `live` release, which the production server follows.

At 320 pixels wide, the Russian privacy heading adapts to the space inside the dialog. Its size can increase less than the surrounding text when text is enlarged. With larger custom fonts or a narrower screen, the heading may still wrap.

**Not tested** on physical phones or paper, on a real rainy or snowy day, with live weather replies, at a real GPS boundary or through third-party messaging services. The local moon model has no long-term ephemeris accuracy guarantee.
