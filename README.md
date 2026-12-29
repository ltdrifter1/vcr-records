# Club Copy

Static site for Club Copy, an independent record label from the Pacific Northwest.

## Design

Black ground, one grotesk, hairlines. The catalogue is the site. Direction and research in [`docs/redesign-2026-10.md`](docs/redesign-2026-10.md).

- Type: **Archivo** (variable width; expanded for display, normal for body) and **IBM Plex Mono** for catalogue data. No second display face.
- Ground: the paper colour. Night `#CFC6B8`, day `#F3EFE6`, ink `#1A1C1E`. The tooth is in the colour (`css/paper.webp`, overlaid). Signal is state (on air, active row, focus).
- Layout: full-width rows separated by one hairline; release rows put the text left and the cover right; the Library is a dense list with genre and artist filters and a sleeves view.
- One stylesheet: `css/cc.css`. The paper is the only texture. No stamp shadows, gel highlights, or a second typeface.

## Build

Every page is generated from the data files:

```bash
node scripts/build-site.js
```

Sources: `data/catalog.json` (releases, artists, notes, specs), `data/news.json` + `data/issues.json` + `data/zine.json` + `content/news/<id>.html` (Night Shift), `data/merch.json` (shop), `data/mixtapes.json` + `data/mix-genres.json` (mixtapes, read at runtime). Templates live in `scripts/site/`. The generated HTML is committed; Vercel serves it as static files, so run the build and commit the output after any data change. `scripts/migrate/` holds the one-time scripts that moved page-bound content into the data files.

Page scripts keep their DOM contracts: `js/player.js` (dock, Now Playing, streams), `js/plate.js` (home lead release), `js/library.js` (filters, rows), `js/tapes.js` (SoundCloud mixes), `js/zine.js` (Night Shift), `js/cart.js` + `js/cart-page.js`, `js/member.js` + `js/join.js` + `js/account-page.js`, `js/shop.js` + `js/product.js`, `js/cc.js` (on-air state and add-to-cart on generated rows).

## Commerce

- **Format prices (CAD):** Digital **$9** on the current EP (*You Are (Love)*); other digital files are priced per release · Cassette **$20** · Vinyl **$45**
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

## WHITEOUT

`whiteout.html` is a standalone arcade snowboarding game (`/whiteout`). It is not built by
`scripts/build-site.js`; the After Hours menu links to it, and it shares only the catalogue and the
stream endpoint with the rest of the site. It needs a keyboard, and that menu is hidden on phones.

- **Code:** `js/whiteout/` (ES modules, no bundler) and `css/whiteout.css`.
  `main.js` is the game loop, physics, scoring and camera; `world.js` the endless seeded mountain;
  `rider.js` the rider (knees and elbows solved each frame, so grabs hold the board; poses on springs); `fx.js` the low-res render target, tape shader, snow and the slide;
  `cain.js` is the real Mount Cain and `tour.js` its two modes (below);
  `sfx.js` synthesised effects (Web Audio); `music.js` the soundtrack; `ui.js` the HUD, menus and saved scores.
- **three.js:** r170, vendored unmodified at `js/vendor/three.module.min.js` from the npm package
  `three@0.170.0` (`build/three.module.min.js`, MIT, licence beside it).
  SHA-256 `08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7`.
- **Music:** shuffled from `data/catalog.json`, weighted toward drum & bass, through the same
  `/api/bandcamp-stream` path the site player uses, falling back to `previews/` files. The music
  `<audio>` element is never routed through Web Audio. On `localhost` there is no API, so only the
  tracks that have a file in `previews/` play. `clubcopy.shop` serves these pages without `/api`
  (the endpoint answers 404 there), so on any host other than `www.clubcopy.ca` the game falls back
  to the endpoint on `https://www.clubcopy.ca`.
- **Modes:** `day` (Mount Cain: a storm day, 10:00 to 4:00 at a minute a second, both T-bars, 21 runs),
  `tour` (West Bowl splitboard: beacon, duck the rope, ride, split, skin out, ride to the lodge) and
  `endless` (the original seeded mountain).
- **Mount Cain data:** `data/whiteout/cain.json` + `cain.bin`, true scale, metres, origin UTM 9N 688200 E 5566000 N.
  Unofficial; not affiliated with the ski area, and not for navigation.
  - Terrain: NRCan CDEM (about 20 m) via AWS Terrain Tiles, resampled to 10 m, plus a 100 m grid of the
    surrounding range. Contains information licensed under the Open Government Licence - Canada.
  - Runs, lifts, boundary, roads, buildings: OpenStreetMap contributors (ODbL) via Overture Maps 2026-12-16.0.
  - Trees: one per crown in the Meta / WRI 1 m canopy height map (CC BY 4.0, imagery © 2016 Maxar), thinned along runs, lifts and roads.
  - Not surveyed, made for the game: small relief under 10 m (wind texture, pillows, benches), run widths,
    which runs are groomed, rock placement, the up-track, tower spacing, and where the West Bowl line names begin.
- **Tricks:** X spins (A/D picks the way; a tap is a 180), W/S+X flips (wildcat, tamedog; add A/D for a rodeo or
  misty), Shift mid-spin tips it off axis (one cork per tap, and it has to come round before you land), Z grabs in
  nine directions. Names follow stance: frontside, backside, cab, switch backside. Rotation carries momentum:
  faster balled up on a grab, slower boned out.
- **Saved data:** `localStorage` key `cc.whiteout.v1` (best score, top five runs and volumes; `cain.day` and
  `cain.tour` hold those modes' own records).
- **Debug:** `?seed=N` fixes the endless mountain; `?mode=day|tour|endless` preselects; `?bot` lets the autopilot ride.
- Fonts are documented in `fonts/README.md`.

## Develop

```bash
node scripts/build-site.js && npx serve .
```

## Shred or Die

`/skate` is a hand-written browser game with the catalogue as its soundtrack. The site build leaves the folder alone. How it works, and how the music is wired: [`skate/README.md`](skate/README.md). Test it with `node scripts/test-skate.mjs`.

## Deploy

Vercel static hosting (`framework: null`, `outputDirectory: "."`). Root `index.html` is the homepage.
Merch checkout runs through `api/create-checkout-session.js` (Stripe, requires `STRIPE_SECRET_KEY`).
Shared Node helpers live in `/lib`, not `/api` — Hobby is capped at **12 serverless functions**, and every `.js` file under `/api` counts (that is why Instagram scrapers in `/api` failed production, and why `api/lib` still counted after they were moved).
Legacy / redirected URLs land on `/library` or `/merch`.
