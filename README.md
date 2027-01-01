# Club Copy

Static site for Club Copy, an independent record label from the Pacific Northwest.

## Design

Black ground, one grotesk, hairlines. The catalogue is the site. Direction and research in [`docs/redesign-2026-10.md`](docs/redesign-2026-10.md).

- Type: **Archivo** (variable width; expanded for display, normal for body) and **IBM Plex Mono** for catalogue data. No second display face.
- Ground: the paper colour. Night `#CFC6B8`, day `#F3EFE6`, ink `#1A1C1E`. The tooth is in the colour (`css/paper.webp`, overlaid). Signal is state (on air, active row, focus).
- Layout: full-width rows separated by one hairline; release rows put the text left and the cover right; the Library is a dense list with genre and artist filters and a sleeves view.
- Home opens with one lead release, shown as its sleeve and its cassette. It is `lead` at the top of `data/catalog.json` (a release id); change it and rebuild. If the id is missing, the newest release leads.
- One stylesheet: `css/cc.css`. The paper is the only texture. No stamp shadows, gel highlights, or a second typeface.

## Build

Every page is generated from the data files:

```bash
node scripts/build-site.js
```

Sources: `data/catalog.json` (releases, artists, notes, specs), `data/news.json` + `data/issues.json` + `data/zine.json` + `content/news/<id>.html` (Night Shift), `data/merch.json` (shop), `data/mixtapes.json` + `data/mix-genres.json` (mixtapes, read at runtime). Templates live in `scripts/site/`. The generated HTML is committed; Vercel serves it as static files, so run the build and commit the output after any data change. `scripts/migrate/` holds the one-time scripts that moved page-bound content into the data files.

Page scripts keep their DOM contracts: `js/desk.js` (windows), `js/radio.js` + `js/radio-page.js` (Club Copy Radio), `js/player.js` (dock, Now Playing, streams), `js/plate.js` (home lead release), `js/library.js` (filters, rows), `js/tapes.js` (SoundCloud mixes), `js/zine.js` (Night Shift), `js/cart.js` + `js/cart-page.js`, `js/member.js` + `js/join.js` + `js/account-page.js`, `js/shop.js` + `js/product.js`, `js/cc.js` (on-air state and add-to-cart on generated rows).

## Commerce

- **Format prices (CAD):** Digital **$9** on the current EP (*You Are (Love)*); other digital files are priced per release · Cassette **$12** · CD **$15** · Vinyl **$35**
- **Membership (Record Club):** **Free** (alerts + catalog) · **Club** **$5/yr** (**30% off all music** — digital, cassette, vinyl) · **Premium** **from $10/yr** (**50% off all music**, plus pay-what-you-want → **2.5×–5.0× Club Credit** toward physical editions; $10→$25, $100+→5×)
- **Club Credit ledger:** email-keyed balance. Premium webhook grants **$25**; cart can apply credit at Checkout via one-time Stripe coupon; webhook debits on success. Storage: Upstash/Vercel KV if configured, else Stripe Customer metadata + balance transactions.
- **Physical** (vinyl, cassette, merch): bag → Stripe Checkout. Ships **Canada & US** only ($8 / $14 CAD).
- **Digital**: sold on-site (email delivery after Checkout).
- On-site listening plays Bandcamp `mp3-128` streams through the Club Copy player (`/api/bandcamp-stream` 302s to the live file; `/api/preview` returns the same URL as JSON). Local `previews/` files are a fallback only. Unwired or dead cues surface an error in the player. The player never routes the audio element through Web Audio, piped streams included: `MediaElementSource` hands playback to an `AudioContext`, which iOS mutes on the silent switch and which plays silence once the element falls back to a cross-origin bcbits URL. Anything that follows the level of the music reads `data/peaks/<trackId>.json` at the playhead instead.

### Player

The dock (`js/player.js`, styled in `css/mac.css` under "Player dock") is an iPod on its side with a one-bit Mac screen. Day is the white iPod, night (`data-theme="night"`) the black one with its backlight on; the hardware colours are the `--pod-*` and `--lcd-*` properties. The site's night accent, `--signal`, is the same backlight blue; errors use `--error`.

- Wheel: MENU opens the full-screen iPod, ⏮ ⏭ and ▶❙❙ do what they say, the centre also plays and pauses, and turning the ring seeks 3 seconds a notch. Clicks follow Settings → Clicker on the iPod.
- Screen: tap it for Now Playing on the full-screen iPod. The close box is top left. Lines too long for the screen scroll while music plays, unless reduced motion is on.
- Covers are dithered to one bit in the browser. A cover served from another host can't be read back, so it is shown greyed instead.

### The desk

The music never stops because the page never leaves. The first page you land on is the desk: it owns the player and the menu bar. `js/desk.js` opens every page after that in a window on it, as the real page in a same-origin frame, so each page's own scripts and styles run as they are.

- An icon or a menu opens its own window, or brings the open one forward. A link inside a page changes that window; hold Alt (Option) to open it in a new one. Six at most, then the oldest at the back goes. Phones have one window.
- The address bar, tab title and Back always belong to the front window. Every address still works on its own, and with no JavaScript every link is a plain link.
- In a frame `<html>` has `is-framed`, `window.CC_FRAMED` is set, and `window.VCRPlayer` is the desk's player. Page scripts need nothing special, but leave a page with `ClubCopy.go(url)` rather than `location.href`. Anything that must take the whole tab, such as Stripe, uses `window.top.location`.
- The games, checkout and downloads are not windows. The games take the tab, so the music stops there and picks up again when you come back.
- This needs `X-Frame-Options: SAMEORIGIN` in `vercel.json`. `DENY` would break it.

### Club Copy Radio

One station, no server. `js/radio.js` works out the week's running order from the clock, with a shuffle seeded by the week number, so everybody hears the same record at the same second (to within the accuracy of their device's clock, which is checked against ours). `/radio` shows the week.

- Change the shows, hours and genres in `SHOWS` at the top of `js/radio.js`, then rebuild so `/radio` prints the new week.
- It plays releases only. SoundCloud mixes can't be started in step from a clock.
- Skip, rewind or scrub and you have picked the record up yourself: the radio lets go. Pause, and Listen brings you back to what is on now, not to where you were. `/?radio` is a link to the station.
- It needs true track lengths in `data/catalog.json`. A new release re-deals the current week.
- Test it with `node scripts/test-radio.js`.

### Record pages

- Waveforms are drawn at build time from `data/peaks/<trackId>.json`. Click one to play from there.
- **BPM and key are measured, not supplied.** `scripts/dj-data.py` writes `data/dj.json`, and the page marks them with a `~`. Where the methods disagree the value is left out. To print the real figure, put `"bpm"` or `"key"` on the track in `data/catalog.json`; that wins and loses the `~`.
- Mixing and mastering credits go in the release's `specs` as `"mastered by"`, `"written by"` and so on. Any that are filled in are printed; none are guessed.
- The back of the sleeve, "Mixes in this style" and "From Night Shift" are built from the catalogue, the SoundCloud tags and the stories' `listen` field (`scripts/site/pages/record.js`).

### The Decks

`/decks` is two turntables, a crossfader and every playable track in the catalogue.

- `js/decks/engine.js` is the sound: an AudioWorklet with its own audio context. It is separate from the iPod on purpose. The iPod's audio element must never go through Web Audio, or iPhones mute it.
- Records are fetched whole from `/api/bandcamp-stream?…&pipe=1` and decoded in the browser. Only what is on, or about to be on, a deck is kept in memory.
- **Sync** needs a beat grid: `"beat": [tempo, seconds to the first beat]` in `data/dj.json`, measured by `scripts/dj-data.py`. Tracks without one are too loose to measure and are mixed by ear. A new track needs that script run before it can sync.
- `js/keys.js` decides what "Fits" (tempo and key, at the speed you would play it) and what is only "In time". The Crate's Mix order uses the same rules.
- **A mix is a list of moves, not a recording.** `js/decks/mix.js` packs it into the link after `#m=`. The numbers in `OP` in `engine.js` are in people's links: add to them, never renumber them. Taking a record down, or changing a track's `id`, breaks the mixes that use it, and the page says so.
- `node scripts/test-decks.js` checks sync, the kills, scratching, and that a mix comes back out of its link the same.

### The Crate

`js/crate.js` keeps a list of track ids in the browser (`localStorage`, `cc.crate`). Any button with `data-crate="<track id>"` adds or removes one, and every window hears about it. `/crate` plays them in order, sorts them for mixing, sends them to the decks, and shares them as `/crate#c=<ids>&n=<name>`. There is no account and nothing is stored on a server.

### Visuals

View > Visuals, the iPod menu, the Radio page and the Decks open a full-screen show in one-bit dither (`js/visuals.js`, WebGL). It also comes up as a screen saver after three minutes with a tune on; View > Screen Saver turns that off.

- It never listens to the sound, so it cannot mute an iPhone. Each track's kick and hats are measured ahead of time into `data/pulse/<trackId>.bin`, about 8 KB, and read by the clock. **A new or changed track needs `node scripts/pulse.mjs <trackId>`** (needs ffmpeg). Without it the show still runs, only not in time.
- **Nothing may flash.** `node scripts/test-visuals.js` steps every scene through real tunes and fails if any part of the screen flashes more than 2.5 times a second (the WCAG limit is three). Run it after any change to a scene. Needs Playwright.
- Poster saves the moment as a 1080 by 1920 picture with the title and clubcopy.ca on it.

### Find

Cmd-K, Ctrl-K or the magnifying glass. The build writes `data/find.json` (`scripts/site/find.js`), so new records, stories, mixes and shop things are in it without doing anything. A number is a tempo (`174`, `170-176`), `8A` or `Fm` is a key. `js/launch.js` is the only part every page loads.

### The walls

Shop, Artists, the artist pages, Mixtapes and Cart share `scripts/site/rooms.js` and `css/rooms.css`. The big plate is the featured thing in the shop, or whoever put a record out last. A new or changed shop photo wants `python3 scripts/shop-thumbs.py`; until then the page uses the full-size one.

### Night Shift

What makes a story land, and where each piece lives. After any change run `node scripts/build-site.js`.

- **Hook.** `hook` on a story in `data/news.json`: one line that sells it, on its card, on the masthead and under its headline. Keep it true to the story. Without one, the card shows the standfirst and the "Next" picture uses the first line pulled from the story.
- **Cuttings.** `data/scraps.json`, by story id: pulled lines, figures, record labels and details of the picture, set beside the text. `scripts/site/scraps.js` explains the shapes. A pulled line has to be in the story word for word, or the build stops.
- **Ink.** `ink` on a volume in `data/issues.json`. Its cover, play keys and cuttings print in it.
- **The press.** `js/press.js` prints any `img[data-press]` in two inks with WebGL: the cover, the masthead prints and a cover story's own picture. The photograph shows through under the pointer, and the dots follow the kick in `data/pulse`. Mixes have no pulse file, so the print holds still for them. Without WebGL it is a plain duotone. Reduced motion stops all of it.
- **The remote.** Docked under every story: play, chapter, minutes left, next. Each `<h2>` in the story is a track. `<h2>Sources</h2>` and its list are lifted out of the story and set small at the back, with the file card and the `news-ctas` links.
- **Cut it out.** `js/cut.js` turns a selected line (12 to 220 characters), or a cutting someone presses, into a 1080 × 1350 picture to save or share. It is drawn in the browser and sent nowhere.
- **Read.** A story counts as read when its last paragraph has been on screen. The list stays on the device (`cc-nightshift-read`) and stamps the cards and covers.
- **Play keys.** From the story's `listen` field. Catalogue records and mixes go to the site player. Anything else opens its own embed in place.
- **Next volume.** `issues.next` has the date, the `teaser.line` and the `teaser.image` (any picture in `img/`; it is blurred and inked). The form goes to the newsletter list. Nothing is sent by itself.
- **Small pictures.** When a volume goes up run `python3 scripts/zine-thumbs.py`, then the build. Without it the page uses the full pictures.
- **Checks.** `node scripts/test-zine.js`.

### Links that travel

- **Share cards.** `node scripts/share-cards.js` draws `img/share/<id>.jpg` for every record and the main pages (needs Playwright). Run it after a sleeve or title changes, then build again. The build tells you when a card is out of date and uses the sleeve until then.
- **A moment.** `/<record>?t=<track id>&at=<seconds>` opens the record there, one press from playing.
- **Embed.** `/embed?r=<release id>` is one record in a small iPod for somebody else's site. It is the only page `vercel.json` lets other sites frame.
- **Install.** `manifest.webmanifest` lets a phone or computer keep the site as an app.

### Cassette pictures

Cassette product photos live in `merch/formats/<release-id>_cassette.webp` (1200) and `_cassette-480.webp`. Each cassette has one photo. Release pages, the cart, and checkout use that photo. Pictures are cached for a day, so when you change one, raise its `?v=` in `data/catalog.json` and rebuild.

### Mix genre tags

The genre tags under each mix are SoundCloud's own genre + tags for that mix. The RSS feed doesn't carry them, so they are snapshotted from the track pages: `node scripts/sync-soundcloud-genres.js` writes `data/mix-genres.json` (run it when mixes are added or retagged, then commit the file). The summary line reports how many mixes came back with tags; it exits non-zero if none did. A mix with no SoundCloud tags falls back to genre words in its title (`GENRE_RULES` in `js/tapes.js`), and shows no tags if there are none.

### Video feed

The "Video feed" on `/videos` comes from the public RSS feed of the LT Drifta YouTube channel (no API key): `node scripts/sync-youtube-videos.js` writes `data/videos.json`, and `node scripts/build-site.js` renders the list. The `Sync video feed` workflow runs both daily and commits when the list changed. The feed carries the latest 15 uploads. When it returns fewer than 15, that is the whole channel and videos missing from it are removed. When it returns 15, older entries already in the file are kept, and a stored video new enough to have been inside that window but missing from it is removed. A click on a row swaps the thumbnail for the embed on `youtube-nocookie.com` and pauses the site player.

### Stripe setup

1. Set `STRIPE_SECRET_KEY` on Vercel (prefer a restricted key `rk_…`).
2. Sync Products/Prices: `STRIPE_SECRET_KEY=… node scripts/sync-stripe-catalog.js --music-only`
3. Paste printed `STRIPE_PRICE_*` env vars into Vercel (optional; Checkout works with `price_data` until set).
4. Add webhook endpoint `/api/stripe-webhook` for `checkout.session.completed` and set `STRIPE_WEBHOOK_SECRET`.

See `docs/stripe-integration-plan.md` for the full plan.

## SHRED OR DIE

The surf report for the west coast breaks (`js/surf.js`) is on the wall there too.

`/play` (`play.html`, `css/play.css`, `js/play/`) is the one way in to all of it: SKATE (`/skate`), SURF (`/skate?surf=1`), SNOW (WHITEOUT, `/whiteout`),
BIKE (WASHOUT, `/washout`) and RALLY (DUSTOUT, `/rally`). Surfing lives inside the skate game; that address opens it at the surf report, and backing out of the report goes to the shelf.
**Arcade** on the site's menu bar (and in the phone menu) links here, next to **iPod**. Each game is still its own page and its own address still works, room and
crew links included. `scripts/build-site.js` leaves this page alone.

- **`js/play/link.js`** is the thread. Every game imports it, and `GAMES` is the list of tapes (`play.html` has the same five in the same order):
  - *Swap tapes:* `H` in any game, or the button on its title and pause screens.
  - *Doors:* `E` where the game says so. Skate into Cumberland or Campbell River for the bikes, or Mount Washington for the van to Mount Cain, and Seylynn
    or Horseshoe Bay for Fromme or Cypress. In WASHOUT's
    island mode, Nanaimo has the boat to Horseshoe Bay (skate), Mount Cain has the snow and Cumberland has its trails. At Mount Cain, the truck in the lot drives down to Cumberland.
  - *The song and the volume* come with you (`cc.song` in `sessionStorage`; the players' `carry`).
  - *THE COMP:* one online competition across all of them, below. `?comp=1` on any game's address starts its event.
  - *Progress* on the shelf is read out of each game's own save. Nothing is copied, so there is nothing to keep in step.
- **Address parameters:** `?go=1` skips the title, `&at=` picks a place (`/skate?go=1&at=horseshoe`, `/washout?mode=island&go=1&at=NANAIMO`).
- **One set of keys:** A/D or left/right steer, W go, S brake, Space jump, X (or J) tricks, E when prompted. X does the obvious thing for where you are;
  a direction picks which one. In the air it is a flip or spin, or a grab if you hold it (it lets go before you land), and on the ground a manual, a wheelie or a butter.
  In skate it also grinds, tows and does specials (`skate/src/simple.js`). The older separate keys still work.
- **Test:** `node scripts/test-play.mjs`.

### What ties the five together

- **What you ride is decided by the ground.** Wheels in the city, a snowboard on snow, on foot on sand, a surfboard in the sea. No skating on the beach.
- **Thumbs:** `js/play/pad.js` puts a stick and buttons on SNOW, BIKE and RALLY by sending the same key presses a keyboard would, so the games did not change. SKATE and SURF have their own in `skate/src/touch.js`, which uses the same stick. BIKE pedals itself and RALLY holds the gas on a phone.
- **Slow phones:** `js/play/pace.js` draws the last pass at fewer pixels when frames come late. It only steps down.
- **Today's tape:** `js/play/daily.js`, one small job in each game, new at midnight in BC, with a count of days in a row. Kept in the browser.
- **Secret spots:** `js/play/secrets.js` lists ten, two in each game, with a clue on the shelf for the next one. All made up. `js/play/extras.js` puts the ones in SNOW, BIKE and RALLY on the ground; the others are in `skate/src`.
- **Test:** `node scripts/test-extras.mjs`.

### The comp

Six events (skate, surf, snow, bike, rally, drift), one board, a new one every Monday at 08:00 UTC. Everybody gets the same course: the week picks the sea, the seeds, the
rally stage and the street. As many goes as you like and the best one counts. Each event is worth about 1,000 points for a good run and the total is the sum.

- **`js/play/comp.js`** is the weeks, events, points and the browser's own copy (`cc.comp.v1`). `js/play/link.js` runs the clock and the card at the end, `js/play/main.js` draws the board.
- **`lib/comp.js`** is the server, reached at `/api/skate-room?comp=1` because the site is at its limit of twelve functions. It keeps the best of each event per player, turns away impossible numbers and
  never shows anybody another player's key. Names are three letters.
- **How long the board lasts.** With `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_` pair) set in Vercel it is kept in Redis. Without them it falls back to Vercel's runtime cache, which is
  kept per region and can be emptied at any time; every browser sends its own scores again when it next looks, so the board refills as people come back. Set the two variables before running a comp for a prize.
- **Scores are the browser's word.** The server checks that a score is possible, not that it happened.
- **Test:** `node scripts/test-comp.mjs`.

## DUSTOUT

`rally.html` is a standalone rally and drift game (`/rally`), on WASHOUT's Vancouver Island. Keyboard, or thumbs on a phone. `scripts/build-site.js` does not touch it.

- **RALLY** is six stages on real logging mainlines, about three kilometres each, against the clock, with a co-driver and your own ghost. **DRIFT** is ninety seconds on a main street for points:
  Dunsmuir Avenue in Cumberland, First Avenue in Ladysmith, Commercial Street in Nanaimo and Main Street in Tofino.
- **Keys:** W gas, S brake (and reverse), A/D steer, Space handbrake, T back on the road, C camera, V co-driver, R again, P pause.
- **Code:** `js/rally/`. `car.js` is the car (four springs, a grip circle at each axle), `notes.js` reads corners off the road for the co-driver and works out the time to beat, `world.js` lays a stage or a street
  over the Island, `body.js` the car you see, `drift.js` the scoring, `sfx.js` engine, tyres and voice (the browser's own speech), `ui.js` menus and saves (`cc.dustout.v1`), `main.js` the loop. The rest is WASHOUT's engine.
- **Real:** which road, where it goes and how the land rises and falls, from the same OpenStreetMap and terrain data as WASHOUT's Island (`scripts/rally/build.mjs` writes `data/rally/stages.json`).
  The Island engine rounds the map's points into curves, so the road you drive is usually within a metre of the stored line on the stages and up to 15 m off it in the odd bend; Tofino's Main Street, which has only seven points, is up to 18 m off.
- **Ours:** the crests are added for air, every stage is the same eight metres wide, the weather is chosen per stage, and the shopfronts outside Cumberland are made up. Nothing here says a rally was ever run on
  these roads. They are working industrial roads; do not drive them like this.
- **Test:** `node scripts/test-rally.mjs`.

## WHITEOUT

`whiteout.html` is a standalone arcade snowboarding game (`/whiteout`). It is not built by
`scripts/build-site.js`; `/play` links to it, and it shares only the catalogue and the
stream endpoint with the rest of the site. Keyboard, or thumbs on a phone.

- **Code:** `js/whiteout/` (ES modules, no bundler) and `css/whiteout.css`.
  `main.js` is the game loop, physics, scoring and camera; `world.js` the endless seeded mountain;
  `figure.js` everybody's body, clothes and hats, and the eight riders you can pick; `rider.js` the rider (knees and elbows solved each frame, so grabs hold the board; poses on springs); `fx.js` the low-res render target, tape shader, snow and the slide;
  `cain.js` is the real Mount Cain, `props.js` its trees and terrain park, `rigs.js` the vehicles, `people.js` the crowd and fires,
  `lot.js` the parking lot, RV park and lodge, `lift.js` the T-bars and their lines, `lodge.js` playing in the lodge and RV park, `nest.js` the hidden sauna, `tour.js` its three modes,
  `dares.js` dares and the heater (all modes) and
  `lines.js` the medals, backcountry laps, skinning and rails (below);
  `net.js` the crew connection, `crew.js` riding with other people: lobby, games, results;
  `sfx.js` synthesised effects (Web Audio); `music.js` the soundtrack; `ui.js` the HUD, menus and saved scores.
- **three.js:** r170, vendored unmodified at `js/vendor/three.module.min.js` from the npm package
  `three@0.170.0` (`build/three.module.min.js`, MIT, licence beside it).
  SHA-256 `08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7`.
- **Music:** shuffled from `data/catalog.json`, weighted toward drum & bass, through the same
  `/api/bandcamp-stream` path the site player uses, falling back to `previews/` files. The music
  `<audio>` element is never routed through Web Audio. On `localhost` there is no API, so only the
  tracks that have a file in `previews/` play. Cloudflare's preview copies serve these pages without `/api`
  (the endpoint answers 404 there), so on any host other than `www.clubcopy.ca` the game falls back
  to the endpoint on `https://www.clubcopy.ca`.
- **Modes:** `day` (Mount Cain: a storm day, 10:00 to 4:00 at a minute a second, both T-bars, 20 named runs and the park),
  `tour` (West Bowl splitboard: Death Chute, The Chimney, Main Draw, 3 O'Clock Trees), `abel` (out the east rope to
  Dream Chute, Heaven and Hell) and `endless` (the original seeded mountain).
- **Riding with friends:** up to eight in a crew, joined by a six-character code or a `?crew=CODE` link (5 on the title screen). Ride Together (any mode; bonuses for a
  party train, jumping together and high fives), Race (top to bottom, or one run; tricks and drafting give speed), 3 Minute Jam (best score) and Last Standing (endless, same mountain).
  G jumps to the nearest rider, 1 to 4 shout. Competitions do not pause.
  - There is no server of ours. Browsers find each other through public [Nostr](https://nostr.com/) relays using [Trystero](https://github.com/dmotz/trystero) 0.27.0 (MIT),
    then talk directly over WebRTC. It is bundled with esbuild as `js/vendor/trystero.min.js`, exporting only `joinRoom` and `getRelaySockets`, and loaded only when a crew is opened.
    SHA-256 `1f0978c87f1e6b1c44d65cd904c579d064f51b2c9d874467bfd3291be0f0c241`.
  - Direct connections mean crew members can see each other's IP address; the lobby says so. There is no TURN relay, so some pairs of networks will not connect.
    In a crew of three or more, anyone who can reach both passes messages along.
  - Everyone runs their own ride and reports it, so results are on trust. Everything received is checked and clamped before use.
  - Raise `V` in `net.js` when the messages change (`WIRE` in `crew.js` is the order of a snapshot): crews on different versions are told to reload.
    `RIDERS` in `figure.js` is saved and sent by position, so only add to the end.
- **Getting around:** W crouches (faster, lazier steering, a head start on a jump), S stands tall (slower, then an edge goes in). At a T-bar, E gets in line;
  Space yells "single!" and whoever is riding alone waves you up; S leaves. T at the lower T-bar, or E at its door, goes into the lodge. Drinks there raise what tricks pay
  and make the board wander until they wear off. E at the bottom of the RV park gets a tow back up. Close to the ground the game lets go of grabs and finishes a rotation
  for you if it is nearly round ("HELD ON"), without the clean landing bonus.
- **Edges:** throw the board in fast and it slides and scrubs speed; hold the arc and it bites and carries (`_edge` in `main.js`).
- **Smoke:** some adults in the lift lines, round the fires and behind the bus are smoking. Z on the T-bar takes a pull if your partner has one, and riding through the circle is a contact high:
  for a while the air runs slower and the heater cools slower.
- **The Nest:** Space throws water, each ladle adds more to the pot and an unknown amount of heat. S gets out and keeps it, double in the red; all the way to the top and you lose it.
  Getting out leaves you loose: more pop, and saved landings count as clean.
- **Dares and the heater:** the filmer, or whoever you rode up with, dares you to do something, harder each time. Tricks landed fill the heater; full, everything pays
  double until it cools or you bail. Dares and RV park points count for the score but not toward a run's medal.
- **The loop:** every named run and line keeps your best and a bronze, silver or gold (`medalAt` in `lines.js`; `L` opens
  the line book). In the two splitboard modes each extra lap pays half as much again, the slope gets easier to set off,
  and the clock runs: home before 4:30 PM doubles what your lines made, after dark you lose the bonus. Skinning is
  A, D, A, D in time.
- **Mount Cain data:** `data/whiteout/cain.json` + `cain.bin`, true scale, metres, origin UTM 9N 688200 E 5565000 N, 3.2 by 3.0 km.
  Unofficial; not affiliated with the ski area, and not for navigation.
  - Terrain: NRCan CDEM (about 20 m) via AWS Terrain Tiles, resampled to 10 m, plus a 100 m grid of the
    surrounding range. Contains information licensed under the Open Government Licence - Canada.
  - Runs, lifts, boundary, roads, buildings: OpenStreetMap contributors (ODbL) via Overture Maps 2026-12-16.0.
  - Trees: one per crown in the Meta / WRI 1 m canopy height map (CC BY 4.0, imagery © 2016 Maxar), thinned along runs, lifts and roads.
  - Runs were checked against the ski area's own trail map: names, grades and order match, and every centre line sits in a
    clearing in the canopy map (Pete's Trees is in the trees, as it should be).
  - **Out of bounds lines (`lines` in `cain.json`) are estimates.** Nobody publishes their coordinates. Each was laid
    down a fall line in the terrain data to fit what is written or was described by a local:
    Death Chute, The Chimney and Main Draw from [Ski Canada](https://skicanadamag.com/looking-back/) and
    [Citizen Class](https://citizenclass.ca/near-death-experiences/); 3 O'Clock Trees (short, huge old trees far apart,
    off the Ridge into the West Bowl) from a local, with the 74 giants added by hand because the canopy map does not show them;
    Dream Chute from [Backcountry Skiing Canada](https://www.backcountryskiingcanada.com/Vancouver-Island-Backcountry-Skiing).
    Nothing is published on Heaven or Hell: they are two plausible lines on Mount Abel. Do not tour by any of this.
  - The terrain park is ours. The real hill has a bunny hill there and no park.
  - The parking lot sits on the open gravel along Mount Cain Road between the way in and the lower T-bar, campers on the uphill side
    with their tarps behind them, as the [hill's own parking rules](https://www.mountcain.com/) ask. Which rigs are there, and their spots, are ours.
    Hitting one is a bail; clearing one in the air pays. It fills and empties through the day (`DAY` in `lot.js`, plus a random mood per run):
    rigs drive in and out, and fires, crowds and the length of the lift lines follow.
  - The RV park is on the "Cabin/RV Park Lots" the hill's [parking lot map](https://www.mountcain.com/wp-content/uploads/2026/11/parking-lot-map-980x385-1.jpg)
    marks beside the road just west of the lot. That it exists and roughly where is published; its layout, the trailers, the jumps, the box and the party are ours.
  - The main lodge is where the same map and the [village map](https://www.mountcain.com/village-map/) put it. The inside, the shotski and the dance floor are ours.
  - The Nest is a sauna on the downhill side of the lodge. Nothing public says there is one or where, so the spot, the hut and the inside are ours. Nothing on screen points to it.
  - Side hits: wind lips down the runs, marked with a pair of wands (`_sideHits` in `cain.js`). Placed by rule, not surveyed: never in trees, on a corner, under a lift or in the village.
  - T-bar ride times are the real ones, on fast forward. The lines, and who is in them, are ours.
  - Not surveyed, made for the game: small relief under 10 m (wind texture, pillows, benches), run widths,
    which runs are groomed, rock placement, chute walls, the first aid huts, the up-tracks, tower spacing, and where the names of the slopes in the West Bowl begin.
- **Tricks:** hold Space to load a jump and let go on the lip for a bigger one; X+A/D spins, a tap of X is a 180, holding X alone is a grab, W/S+X flips (wildcat, tamedog; C is a flip on its own key, back by default, W+C front, X+C a rodeo; add A/D for a rodeo or
  misty), Shift mid-spin tips it off axis (one cork per tap, and it has to come round before you land), Z grabs in
  nine directions. Names follow stance: frontside, backside, cab, switch backside. Rotation carries momentum:
  faster balled up on a grab, slower boned out. Land on a rail to grind it, A/D to boardslide.
- **Saved data:** `localStorage` key `cc.whiteout.v1` (best score, top five runs and volumes; `cain.day`,
  `cain.tour` and `cain.abel` hold those modes' own records, `cain.lines` the line book).
- **Debug:** `?seed=N` fixes the endless mountain; `?mode=day|tour|abel|endless` preselects; `?bot` lets the autopilot ride;
  `?relay=ws://host:port` uses another Nostr relay for crews (on `localhost` only).
- Fonts are documented in `fonts/README.md`.

## WASHOUT

`washout.html` is WHITEOUT's sibling (`/washout`, linked from `/play`): mountain biking on Cumberland's trails and
through the village, on the North Shore above Vancouver, and along the logging roads of Vancouver Island by dirt bike, mountain bike or e-bike. It is not built by
`scripts/build-site.js`. It uses WHITEOUT's tape shader, music and menus unchanged and has its own everything else. Keyboard, or thumbs on a phone.

- **Code:** `js/washout/` and `css/washout.css` (on top of `css/whiteout.css`). `main.js` is the game loop, scoring and camera;
  `ride.js` the bike physics; `bike.js` the bikes and rider; `land.js` the ground engine (terrain, roads and trails with a grade, forest);
  `cumberland.js` the trails and village; `island.js` the streamed island; `endless.js` the seeded mountain; `modes.js` the six modes;
  `shore.js` Fromme, Seymour and Cypress (built on `cumberland.js`: woodwork you can ride, slabs, the skyline) and `shoremode.js` the afternoon on them;
  `atlas.js` the map screen; `dares.js`, `fx.js`, `sfx.js`, `ui.js`, `kit.js` as in WHITEOUT.
- **Modes:** `day` THE FOREST (39 named trails, 2 PM to sunset, shuttle between runs), `shore` NORTH SHORE
  (52 named trails on three mountains, a van between them, a bonus for riding all three before dark), `town` TAPE RUN (deliver tapes round the village),
  `night` NIGHT RIDE (headlamp, battery, a cougar, get the haul home), `endless` (outrun a mudslide), `island` THE ISLAND.
- **Keys:** A/D steer, W pedal or throttle, S brake, Space hop (hold and let go on the lip), X tricks (+A/D spin, +W/S flip, hold for a style, tap for a barspin, manual on the ground),
  Z + direction picks the style, C flips, Shift tuck or tailwhip, E shuttle, van or throw a tape, T back up, V swap rides (island, Shore), Tab next mountain on the Shore's map, G or Tab map, L trail book, R restart, Q modes, Esc pause.
- **Rides (island):** the dirt bike is fast and loud; the mountain bike has the best tricks; the e-bike flattens hills, helps up to 32 km/h
  (the [BC limit](https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/cycling/cycling-regulations-restrictions-rules/e-bikes)) and charges in towns.
  The top speeds and the battery range are the game's.
- **Cumberland data:** `data/washout/cumberland.json` + `.bin`, true scale, metres. Trails, streets, buildings, businesses and creeks: OpenStreetMap contributors
  (ODbL) and others via Overture Maps 2026-12-16.0. Terrain: NRCan CDEM via AWS Terrain Tiles. Forest height: Meta / WRI 1 m canopy (CC BY 4.0, imagery © 2016 Maxar).
- **North Shore data:** `data/washout/shore/`, one `.json` + `.bin` per mountain in the same format and from the same sources as Cumberland, loaded when you first go there.
  `skyline.json` is every downtown tower mapped at 55 m or taller, where it stands and as tall as mapped.
  - Real: where the 52 trails go, the streets, houses and creeks, the shape of the land (10 m grid) and the height of the forest. The ladder bridges marked `real` in the code stand where a bridge is mapped.
  - Made for the game: every other ladder, skinny, log ride, teeter-totter, drop, jump and rock slab, and the 40 m sky bridge on Boogieman. What kind of thing is on a trail
    follows published descriptions of it; where it is and what it looks like is ours. So are the trucks at the bottom.
  - Left out: trails that are officially closed (Pink Starfish, Lower Griffen Switchbacks, New Normal, Sexit), about 270 more mapped names we did not confirm
    against a published listing, and anything whose name does not belong in a game. Being in the game does not mean a trail is open or sanctioned.
  - Grades: 36 of the 52 follow ratings published online (mostly Trailforks). The other 16 are estimated from how steep they are and say `(EST.)` on the map.
- **Island data:** `data/washout/island/`, about 30 MB in 609 tiles of 8 km, streamed as you ride (the 9 to 16 around you). BC Albers metres.
  - Real, from the same sources: about 32,000 km of tracks, 8,800 km of logging mains and forest service roads, 5,900 km of residential and village
    streets and 2,400 km of highway and avenues, with their names, 3,262 bridges, 3,329 lakes and the shape of the land (40 m grid).
  - Ground and forest colour: Sentinel-2, clearest of the July to September scenes of 2022 to 2025 (contains modified Copernicus Sentinel data).
    Where forest stands and how tall it is: the canopy map, averaged to 40 m. Newer cutblocks may still show as forest.
  - Places: 182 towns, villages and big lakes with a mapped road inside the circle that counts as there, plus Mount Cain, whose spot comes from WHITEOUT's data. Electoral areas and roadless lakes are left out.
- **Not surveyed, made for the game:** every individual tree, stump and rock; anything smaller than the terrain grid; road surface, width, banking, ruts and
  waterbars; roadside signs and kilometre boards; what bridges look like; island houses; traffic; on the Cumberland and North Shore trails, the jumps, berms and rollers.
  Gates, closures, washouts and private land are not modelled. **It is a game, not a map to ride by.**
- **Trail grades:** seven were checked against published ratings: black for Bucket of Blood, Bear Buns, That Dam Trail and Truffle Shuffle, double black for
  Sphagnum P.I., blue for Teapot and Steam Donkey. The rest are estimated from how steep they are and say `(EST.)` on the map.
- **Rebuilding the data:** `scripts/washout/` (Python: numpy, scipy, shapely, pyproj, rasterio, pyarrow, pillow, requests), run from that folder. Release in `rel.txt`.
  Cumberland: `ov.py` (one call per theme), `terr.py`, `terr2.py`, `can.py`, `pack.py`. North Shore: `shore/`, the same steps for the three boxes in `hills.py`, then `sky.py`. Island: `iov.py`, `idem.py`, `isat.py`, `ican.py`, `imos.py`, `iways.py`, `ipack.py`,
  `iidx.py`, `iplaces.py`. They are the working scripts, kept for the record; only the last two have been re-run from there.
- **Saved data:** `localStorage` key `cc.washout.v1` (scores, trail book, places found, last ride and where you left it).
- **Debug:** `?mode=day|shore|town|night|endless|island`, `?at=fromme|seymour|cypress` with `shore`, `?seed=N`, `?trail=Name`, `?bot`, `?rain`.

## Develop

```bash
node scripts/build-site.js && npx serve .
```

## Shred or Die

`/skate` is a hand-written browser game with the catalogue as its soundtrack. The site build leaves the folder alone. How it works, and how the music is wired: [`skate/README.md`](skate/README.md). Test it with `node scripts/test-skate.mjs`, the multiplayer with `node scripts/test-skate-room.js` and `node scripts/test-skate-friends.mjs`, and the surfing with `node scripts/test-skate-surf.mjs`. The surf at Tofino and Ucluelet follows live Government of Canada buoy, tide and forecast data (`lib/surf-report.js`).

## Deploy

Vercel static hosting (`framework: null`, `outputDirectory: "."`). Root `index.html` is the homepage.
Merch checkout runs through `api/create-checkout-session.js` (Stripe, requires `STRIPE_SECRET_KEY`).
Shared Node helpers live in `/lib`, not `/api` — Hobby is capped at **12 serverless functions**, and every `.js` file under `/api` counts (that is why Instagram scrapers in `/api` failed production, and why `api/lib` still counted after they were moved).
Legacy / redirected URLs land on `/library` or `/merch`.

The only public address is `www.clubcopy.ca`. `clubcopy.shop` is retired: it was a Cloudflare Pages copy of this repository, and `functions/_middleware.js` now sends every address on it to the same page on the real site. Vercel ignores that folder.
