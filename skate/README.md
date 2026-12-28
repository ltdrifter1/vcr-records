# Shred or Die

`/skate`: a two-minute score attack in one lot behind the pressing plant, with the whole catalogue on shuffle. Plain ES modules, no build step, no backend, no analytics. `scripts/build-site.js` does not touch this folder. The After Hours menu links here (`navHtml` in `scripts/site/lib.js`).

## Play

| Keys | |
|---|---|
| Arrows or WASD | steer, spin, balance. Up pushes harder, down brakes |
| Space | hold to crouch, let go to ollie. Let go right as you land and the combo carries on |
| J or Z | flip trick in the air (with a direction). Tap again mid-flip to double it. Hold on the ground to manual |
| K or X | grab in the air (hold). Right after landing a ramp: revert |
| Shift, L or C | hold near a rail or ledge to grind. Sideways to it: slide |
| J + K | special, when the meter is in the red |
| R | start over, any time |
| Esc or P | pause |
| M, N, B | music on/off, next track, sound effects on/off |

Standard gamepads work, and thumb controls appear after the first touch. L and C are there because tapping Shift five times on Windows opens the Sticky Keys prompt.

Tricks add up, the number of tricks multiplies them, and nothing counts until you land. A quick hop (jumping as you land), a manual or a revert joins separate jumps into one combo. Repeats are worth less.

Hops in a row need tighter timing and manuals in a row start more off balance, until you touch a rail. That is what stops flat ground from being the best place to score, so keep it if you retune anything. A press that comes too early waits its turn: flips and grabs for 0.3 seconds, a jump before landing for 0.17. All of these are in `src/config.js`.

## Music

`src/music.js` reads `/data/catalog.json`, the same file the shop is built from, so new releases join the shuffle on the next deploy. For each track it tries:

1. `/api/bandcamp-stream?r=RELEASE&t=TRACK&pipe=1`, the stream the site player uses. Needs `bandcampTrackId`. The Vercel deployment (www.clubcopy.ca) has this endpoint. Copies of the site on other hosts (Cloudflare previews, the old clubcopy.shop address) have no `/api`, so there the game asks www.clubcopy.ca for the stream (`streamBase` in `src/music.js`).
2. the track's local `preview`, if it has one.

A track that fails both is skipped. If nothing answers the strip says NO SIGNAL, and M tries again. Browsers block sound until the visitor presses something, so playback is attempted on load and otherwise starts on the first key, click or tap.

Like the site player, music runs on plain `<audio>` elements (two, for the crossfade) and never through Web Audio. Effects are separate, synthesised at start-up in `src/sfx.js`. The speaker cones and the VU meter move to `/data/peaks/TRACK.json` at the playhead. Following the clubcopy.ca link hands the song to the site player through its `vcr-player-v1` slot in sessionStorage; that only carries on the same domain.

## Files

| | |
|---|---|
| `src/main.js` | boot, loop, rules of a run, wiring |
| `src/config.js` | every number that decides how it feels, and the house scores |
| `src/tricks.js` | the trick tables |
| `src/skater.js` | physics at a fixed 120 steps a second. No DOM, runs in Node |
| `src/park.js`, `builder.js`, `collision.js` | the lot: geometry, rails, gaps, ray casts |
| `src/score.js`, `progress.js` | combos and the meter; saves, goals, unlocks |
| `src/ps1.js`, `bake.js` | vertex snapping, part-affine textures, 15-bit dither, CRT pass, baked light |
| `src/textures.js`, `world.js` | every texture is painted in code or taken from a sleeve |
| `src/rig.js`, `wardrobe.js`, `showroom.js` | the rider, decks and kits, the viewer |
| `src/camera.js`, `input.js`, `touch.js` | what they say |
| `src/ui.js`, `hud.js`, `screens.js` | interface, drawn on one canvas that goes through the CRT. Each control also has a real button or link over it |
| `src/demo.js`, `tape.js` | the title-screen run, stored as button presses |
| `vendor/three.min.js` | three.js r188, only the parts used |

Saves live in localStorage under `clubcopy-skate-v1`.

How the rider moves is all in `src/rig.js` and never touches the physics, so poses can be changed without recording the demo again. `P` holds a pose for each move, `TWEAK` is where each grab goes if you keep holding it, and arms, shoulders and head swing on springs while the board and feet arrive on time.

Add a kit: a row in `KITS` in `src/wardrobe.js`. `hat` is beanie, cap or bucket; `with` adds sleeves, hood, phones, chain or back (cap on backwards); `cloth` is work, denim, cord or cargo.

Add a board: a row in `DECKS` in `src/wardrobe.js` and a case in `paintDeck`. Add a gap: a row in `GAPS` in `src/park.js`.

## Test

```bash
node scripts/test-skate.mjs
```

Replays the demo, mashes buttons for 24 minutes of game time, checks named gaps, scoring, saves, and that every track and file the game asks for exists. If you change physics on purpose the demo will drift off its line and the test says so.

## Rebuild three.js

```bash
npm i three@0.188.0 esbuild
```

Write `entry.js` with one line, `export { ... } from "three";`, listing the names after `export{` at the end of `vendor/three.min.js`, then:

```bash
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=three.min.js
```

## Licences

three.js is MIT (`vendor/three.LICENSE`). Changa One, Chakra Petch and Permanent Marker are open licensed, texts beside the files in `fonts/`.
