# Club Copy

Static site for Club Copy, an independent record label from the Pacific Northwest.

## Design

Mac OS 8 platinum on a System 7 desktop: a grey desktop, a menu bar across the top, a column of desktop icons, and one window that holds the page. Every generated page gets this from the page shell, `page()` in `scripts/site/lib.js`, which writes `<html class="mac">`. The look itself is in `css/mac.css`.

- **Ground and palette:** the desktop is the `<html>` background: `--desk` grey (`#7a7d82` at night, `#c4c6cb` by day) under a top-to-bottom gradient, a fine dot pattern and an inline SVG grain. Night is the default. The Day/Night switch sets `data-theme` on `<html>` (kept in `localStorage` as `cc.theme`), and in `mac.css` it changes only the desktop greys. Chrome and controls are platinum grey (`--bg` `#dddddd`, `--bg-2` `#d4d4d4`, `--bg-3` `#c8c8c8`), the document area of the window is white unless a page repaints it (the Night Shift collage sheet does), and ink is `#000`. State is shown by inversion, black with white text (open menu, hovered list row, playing track), so `--signal` is `#000`. The accent is `--tide` `#2f5f9e`, for text links and the cart count.
- **Type:** two faces, both custom properties set in the `html.mac` block at the top of `css/mac.css`. `--ui` is the Chicago-style face for the menu bar, window titles, headings, buttons and labels: `"Silom", Chicago, Charcoal, Geneva, "Lucida Grande", Verdana, sans-serif`. `--body` is the reading face: `"Noto Sans", Geneva, Verdana, "Lucida Grande", "Trebuchet MS", sans-serif`, 15px on a 1.55 line. `page()` links one Google Fonts request that names both. Google Fonts answers it with Noto Sans only (it has no Silom family) and the repo has no `@font-face` rule, so `--ui` renders as Silom only on a machine that has Silom installed and otherwise as the next installed face in the stack. Night Shift pages also load Anton, Permanent Marker and Special Elite for the collage.
- **Stylesheets:** every page links `css/cc.css` and then `css/mac.css`. `cc.css` is the base sheet (reset, layout, components) and still carries the earlier look's variables: paper ground, Archivo, IBM Plex Mono. `mac.css` layers over it in two ways. Every rule in it is scoped under `html.mac` (or a window-state class, `html.mac-shut`, `-zoomed`, `-shaded`, `-placed`, `-list`), so it wins on specificity and source order. It also redefines the custom properties `cc.css` reads: `--bg`, `--ink`, `--line`, `--signal`, `--gutter`, the chrome heights, `--sans` (now `var(--body)`), `--display` (now `var(--ui)`), `--mono` (a Monaco and Courier New system stack) and `--paper: none`, which turns off the `css/paper.webp` texture. Archivo and IBM Plex Mono are no longer loaded. Page-specific sheets go in the `styles` option of `page()` and are linked after `mac.css`: `css/zine-collage.css` on Night Shift pages (`zinePage()` in `scripts/site/pages/zine.js`) and `css/join.css` on `/join`. `CSS_VERSION` in `lib.js` is the cache-busting query on `cc.css` and `mac.css`.
- **Shell:** `page()` writes three structural pieces into `<body>`, and an inline script in `<head>` (`THEME_BOOT`) applies the saved theme and window state before first paint.
  - `navHtml()`: the menu bar, `<header id="nav">`, fixed to the top. First row: the logo, five menus (Club Copy, Catalogue, Edit, View, After Hours), Account and Cart. Second row: the `#sky` report strip with Cumberland time, weather, surf and the Day/Night switch. It also writes `#navDrawer`, the phone menu.
  - `desktopHtml()`: the desktop icons, `<nav id="deskIcons">`, a fixed column down the right edge (Library, Artists, Mixtapes, Zine, Shop, Contact), plus a Club Copy icon that appears only while the window is closed and reopens it.
  - `<div id="win">`: the window. `windowBar()` writes the pinstriped title bar `#winBar` with close, collapse and zoom boxes and the page title. `#winBody` is the document area holding `<main id="main">` and the footer; it scrolls, the page does not. `#winGrow` is the resize corner.
- **Behaviour:** `js/site.js` runs the desktop. The title bar drags the window, the corner resizes it, a double-click on the title bar collapses it, and position and state are kept for the session in `sessionStorage` (`cc.macWin2`). View > by Icon / by List switches release grids between Finder icon and list views (`html.mac-list`, kept in `localStorage` as `cc.macView`). After Hours > Clean Up Desk puts the window back.
- **Components:** inside the window, controls are bevelled platinum (a `#ddd` face, a 2px border that is white on the top and left and `#404040` on the bottom and right, a 1px black ring; pressed flips the bevel), and lists are Finder lists: a catalogue row inverts to black on hover, and so does the track that is playing.
- **Phones (860px and under):** the menus and desktop icons are hidden and the hamburger opens `#navDrawer`. The window fills the screen inside a narrow margin and keeps its striped title bar, without the boxes or the resize corner.

History: [`docs/redesign-2026-10.md`](docs/redesign-2026-10.md) records the October 2026 redesign that `cc.css` came from (one grotesk, mono catalogue data, hairline rows, a flat ground). It is kept as history and is not the current direction; the Mac theme replaced that look.

## Build

Every page is generated from the data files:

```bash
node scripts/build-site.js
```

Sources: `data/catalog.json` (releases, artists, notes, specs), `data/news.json` + `data/issues.json` + `data/zine.json` + `content/news/<id>.html` (Night Shift), `data/merch.json` (shop), `data/mixtapes.json` + `data/mix-genres.json` (mixtapes, read at runtime). Templates live in `scripts/site/`. The generated HTML is committed; Vercel serves it as static files, so run the build and commit the output after any data change. `scripts/migrate/` holds the one-time scripts that moved page-bound content into the data files.

Page scripts keep their DOM contracts: `js/player.js` (dock, Now Playing, streams), `js/plate.js` (home lead release), `js/library.js` (filters, rows), `js/tapes.js` (SoundCloud mixes), `js/zine.js` (Night Shift), `js/cart.js` + `js/cart-page.js`, `js/member.js` + `js/join.js` + `js/account-page.js`, `js/shop.js` + `js/product.js`, `js/cc.js` (on-air state and add-to-cart on generated rows).

## Commerce

- **Format prices (CAD):** Digital **$9** on the current EP (*You Are (Love)*); other digital files are priced per release · Cassette **$12** · CD **$15** (no vinyl is on sale)
- **Membership (Record Club):** **Free** (alerts + catalog) · **Club** **$5/yr** (**30% off all music** — digital, cassette, vinyl) · **Premium** **from $10/yr** (**50% off all music**, plus pay-what-you-want → **2.5×–5.0× Club Credit** toward physical editions; $10→$25, $100+→5×)
- **Club Credit ledger:** email-keyed balance. Premium webhook grants **$25**; cart can apply credit at Checkout via one-time Stripe coupon; webhook debits on success. Storage: Upstash/Vercel KV if configured, else Stripe Customer metadata + balance transactions.
- **Physical** (cassette, CD, merch): bag → Stripe Checkout. Merch-only orders ship to **Canada & US** only ($8 / $14 CAD). An order with a cassette or CD uses the music rates and ships worldwide: $6 Canada / $9 US / $15 rest of world (`SHIPPING` and `MUSIC_SHIPPING` in `lib/catalog.js`).
- **Digital**: sold on-site (email delivery after Checkout).
- On-site listening plays Bandcamp `mp3-128` streams through the Club Copy player (`/api/bandcamp-stream` 302s to the live file; `/api/preview` returns the same URL as JSON). Local `previews/` files are a fallback only. Unwired or dead cues surface an error in the player. The player never routes the audio element through Web Audio, piped streams included: `MediaElementSource` hands playback to an `AudioContext`, which iOS mutes on the silent switch and which plays silence once the element falls back to a cross-origin bcbits URL. The dock's level meter reads `data/peaks/<trackId>.json` at the playhead instead.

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

## Develop

```bash
node scripts/build-site.js && npx serve .
```

## Deploy

Vercel static hosting (`framework: null`, `outputDirectory: "."`). Root `index.html` is the homepage.
Merch checkout runs through `api/create-checkout-session.js` (Stripe, requires `STRIPE_SECRET_KEY`).
Shared Node helpers live in `/lib`, not `/api` — Hobby is capped at **12 serverless functions**, and every `.js` file under `/api` counts (that is why Instagram scrapers in `/api` failed production, and why `api/lib` still counted after they were moved).
Legacy / redirected URLs land on `/library` or `/merch`.
