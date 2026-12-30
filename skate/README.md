# Shred or Die

`/skate`: a skate game set in a small, fast Vancouver, with the whole catalogue on shuffle. Two minutes on the clock, or free skate with no clock. You start at the downtown skate plaza and can roll to North Van, onto the ferry and from one end of the Island to the other without a loading screen. At Tofino and Ucluelet you can surf, in whatever the sea is really doing that day. Up to six people can share a room, to skate together or to battle. Plain ES modules, no build step, no analytics, and one small endpoint so that players can find each other. `scripts/build-site.js` does not touch this folder. The After Hours menu links here (`navHtml` in `scripts/site/lib.js`).

## Play

| Keys | |
|---|---|
| Arrows or WASD | steer, spin, balance. Up pushes harder, down brakes |
| Space | hold to crouch, let go to ollie. Let go right as you land and the combo carries on |
| X or J | every trick. In the air: a flip, with a direction for a different one. Tap again mid-flip to double it, keep holding in a big air to grab. Near a rail or ledge: hold to grind. On the ground: hold to manual. Behind a truck or a van on the Island: hold to skitch. With the meter in the red: a special. Right after landing a ramp: revert |
| E | through a door to the snow or bike game, where it says so |
| H | swap tapes: skate, snow, bike |
| Z, K, Shift | extras, one job each: only flips (or manuals), only grabs (or reverts), only grinds and skitches (L and C do too) |
| Tab or G | the map. In free skate you can jump to anywhere you have been |
| R | start over, any time |
| Esc or P | pause |
| M, N, B | music on/off, next track, sound effects on/off |

Standard gamepads work, and thumb controls appear after the first touch: a stick, TRICK and JUMP. `src/simple.js` is what turns the one button into flips, grabs, grinds and the rest. L and C are there because tapping Shift five times on Windows opens the Sticky Keys prompt.

Tricks add up, the number of tricks multiplies them, and nothing counts until you land. A quick hop (jumping as you land), a manual or a revert joins separate jumps into one combo. Repeats are worth less.

Hops in a row need tighter timing and manuals in a row start more off balance, until you touch a rail. That is what stops flat ground from being the best place to score, so keep it if you retune anything. A press that comes too early waits its turn: flips and grabs for 0.3 seconds, a jump before landing for 0.17. All of these are in `src/config.js`.

## The map

An arcade map, not a survey: about 1.6 km by 1.1 km, everything in roughly the right direction from everything else, with the distances squeezed so that a straight push from the plaza to the boat takes about a minute. North is −z, east is +x, one unit is a metre, and the Rear Lot (the original level) sits at the origin.

- `src/places.js` is the plan: coastlines, roads, the 32 named places with their boxes and start points, and the ferry berths. The ground, the map screen, the minimap and the tests all read it.
- `src/city.js`, `northshore.js` and `island.js` build what stands on it, out of `props.js` (cars, ledges, buildings, trees) and `shapes.js` (roads that climb, coastlines, bowls).
- `src/map.js` puts it all together and lists the gaps outside the lot.
- The first visit to a place stamps it on the map (1,000 points; 250 when you pass through again in a later run). Fall in the sea and you are put back where you last had solid ground.
- The ferry never really moves. `src/ferry.js` slides the world past the deck, then moves you and the boat to the other berth in one step, so you can skate the car deck while she sails. The clock stops for the first crossing of a run.
- Logging trucks and camper vans drive the Island's roads (`src/traffic.js` is their timetable, `rides.js` their bodies). Where each one is depends only on the time, so nothing has to be saved or sent: everyone in a room sees the same truck in the same place. Hang on to the back for a fast lift; let go and you keep the speed. No makers' names or badges on them, on purpose.
- The world is lit and drawn in 64 metre squares, nearest first, so nothing has to load.

Add a place: a row in `SPOTS`, a sign for it in `textures-city.js`, and something to skate. The boat carries no company's name or colours on purpose, and the shop signs are made up.

## Surfing

The SURF tape on the shelf (`/skate?surf=1`), SURF on the title screen, or skate into the sea at Long Beach (Tofino) or Florencia Bay (Ucluelet). Up paddles out, Down catches a wave, Left and Right turn up and down the face. X dives under white water when you are paddling. When you are riding it stalls for the tube beside the breaking part, holds a floater at the top, and walks to the nose out on the open face (Shift only stalls and Z only walks, if you want one of them for certain). Space off the lip is an air. Ride one onto the sand and you are back on wheels with the combo still running. Free skate only: a timed run never gets that far.

The surf is the real surf. `lib/surf-report.js` asks these, through `GET /api/skate-room?surf=1`, and one answer is shared by everybody for ten minutes:

| | What | From |
|---|---|---|
| Measured | wave height, period and direction offshore, hourly | La Perouse Bank buoy 46206, Environment and Climate Change Canada (NOAA's copy if that is down). It is about 30 km from either beach |
| Measured | tide | Tofino gauge 08615, Canadian Hydrographic Service |
| Forecast | up to three trains of waves, scaled to what the buoy measured | ECCC's GDWPS wave model |
| Forecast | wind at each beach | ECCC's HRDPS model, 2.5 km |
| Forecast | water temperature, which decides whether the wetsuit has a hood | ECCC's CIOPS-West ocean model |
| Issued | gale and storm warnings | ECCC marine forecast |

Nobody measures the waves on the beach itself, so that part is worked out, in `src/swell.js`:

- **By published formulas.** The swell bends in towards a beach that faces 224° (Long Beach) or 215° (Florencia Bay), then breaks at the height Komar and Gaughan's formula gives. Single waves vary around that the way real ones do (Rayleigh), in sets. The gap between waves is the real one.
- **By us.** How fast a wave peels and how hollow it is. They lean the right way (offshore wind, long swell and low tide make it hollower, onshore wind wrecks it) but no instrument says so. The sea bed is steeper than the real one so that the surf fits the map, no wave is taller than 5 m, and paddling out is quicker than it should be.

The SURF REPORT screen marks every line MEASURED, FORECAST or OUR MATHS and gives its time. A source that does not answer is shown as NO DATA. If there is no report at all, or it is over six hours old, the game uses the usual sea for the month from 35 years of the same buoy's readings, and says that instead of "today". Keep it that way: never fill a gap quietly. It is a game, not a safety forecast, and the screen says that too.

- `src/surf.js` fetches the report and puts it into words. The sea only changes when nobody at the keyboard is in it.
- `src/swell.js` is the waves. They depend on the report and the clock and nothing else, so everyone in a room sees the same wave at the same moment.
- `src/surfer.js` is paddling, riding, airs and wipeouts (`WAVE` is the tuning). `waves.js` draws the water, `surfrig.js` the poses, wetsuit and board, `pacific.js` the two beaches.

### Seventeen breaks

- **Getting there.** `E` (or the button) at the back of any beach is the van: a list of every break and its size today. `?go=1&at=raft` goes straight to one.
- **Where.** Tofino and Ucluelet: Long Beach, Florencia Bay, Cox Bay, North and South Chesterman, Mackenzie Beach, Incinerator Rock, Wickaninnish. North: Raft Cove, San Josef Bay, Grant Bay. South: Port Renfrew, Sombrio, Jordan River. East: Stories Beach, Kitty Coleman, Goose Spit.
- **Not on the map.** The new ones each have their own stretch of sand past the north edge (`SHORES` in `swell.js`), so `SPOTS` and the 32 places stay as they were.
- **The east side is flat** until it blows hard from the southeast down the Strait of Georgia. Those waves come from the live wind and a standard fetch formula (JONSWAP, about 100 km).
- **What is a guess.** Which way each new beach faces was measured off our own terrain, good to about 20°. How sheltered each one is (`lee`) is our estimate. Nobody has surfed these numbers.
- **FIRING** is a made-up best day, and says so. It is off in timed runs, the comp and rooms.

### Easier for people

`EASY` in `config.js` is what people play with: wider landings, longer rail reach, quicker get-ups. The demo and the older tests keep `TUNE`, so the recorded lap still lands. Dares are in `src/dares.js`: on your own only, never in the comp or a battle.

## Friends

WITH FRIENDS on the title screen makes a room with a five-letter code and a link (`/skate?room=CODE`). Anyone with either is in, up to six. In a room you share the map with no clock: names over heads, marks on the map, MEET UP in the pause menu to drop in beside someone. Anyone can call a battle: six seconds' notice, everybody lined up at the plaza, two minutes, best score. Someone who arrives half way through one waits for the next.

- `api/skate-room.js` introduces people to each other and is the only server part. A room is a handful of short records that vanish within a minute. It uses the same Redis as Club Credit if that is set up, and Vercel's runtime cache if not, so it needs no setup. No accounts and nothing kept beyond the nickname while you are there.
- `src/net.js` is the room from the player's side. Once two browsers have met they connect directly (WebRTC) and send their movement about 15 times a second. Direct means each browser learns the other's internet address, which the join screen says in plain words.
- Some networks refuse direct connections. Those pairs use the slow lane: the same movement carried by the room endpoint, about a second and a half late instead of an eighth of one. Scores and battles work the same.
- `src/motion.js` packs a rider into 25 whole numbers and plays them back smoothly. `src/mates.js` draws them. Nobody can bump into anybody.
- `src/versus.js` is the rules of a battle, worked out the same way on every machine from the same facts, so nobody has to be the host and anyone can leave. Scores are what each player's own browser says they are. That is fine among friends and no good for a public leaderboard.
- Previews on `pages.dev` have no endpoint of their own and use the one on www.clubcopy.ca.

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
| `src/places.js`, `map.js`, `city.js`, `northshore.js`, `island.js`, `ferry.js` | the map, see above |
| `src/park.js` | the Rear Lot |
| `src/builder.js`, `shapes.js`, `props.js`, `collision.js` | the kit everything is built from, and ray casts against it |
| `src/traffic.js`, `rides.js` | trucks and vans, see above |
| `src/surf.js`, `swell.js`, `surfer.js`, `waves.js`, `surfrig.js`, `pacific.js` | surfing, see above. The report itself is `lib/surf-report.js` |
| `src/friends.js`, `net.js`, `motion.js`, `mates.js`, `versus.js` | playing with other people, see above |
| `src/chart.js` | map screen and minimap |
| `src/score.js`, `progress.js` | combos and the meter; saves, goals, unlocks |
| `src/ps1.js`, `bake.js` | vertex snapping, part-affine textures, 15-bit dither, CRT pass, baked light |
| `src/textures.js`, `textures-city.js`, `world.js` | every texture is painted in code or taken from a sleeve |
| `src/rig.js`, `wardrobe.js`, `showroom.js` | the rider, decks and kits, the viewer |
| `src/camera.js`, `input.js`, `touch.js` | what they say |
| `src/ui.js`, `hud.js`, `screens.js` | interface, drawn on one canvas that goes through the CRT. Each control also has a real button or link over it |
| `src/demo.js`, `tape.js` | the title-screen run, stored as button presses |
| `vendor/three.min.js` | three.js r188, only the parts used |

Saves live in localStorage under `clubcopy-skate-v1`.

How the rider moves is all in `src/rig.js` and never touches the physics, so poses can be changed without recording the demo again. `P` holds a pose for each move, `TWEAK` is where each grab goes if you keep holding it, and arms, shoulders and head swing on springs while the board and feet arrive on time.

Add a kit: a row in `KITS` in `src/wardrobe.js`. `hat` is beanie, cap or bucket; `with` adds sleeves, hood, phones, chain or back (cap on backwards); `cloth` is work, denim, cord or cargo.

Add a board: a row in `DECKS` in `src/wardrobe.js` and a case in `paintDeck`. Add a gap: a row in `GAPS` in `src/map.js`.

## Test

```bash
node scripts/test-skate.mjs
```

```bash
node scripts/test-skate-room.js
```

```bash
node scripts/test-skate-friends.mjs
```

```bash
node scripts/test-skate-surf.mjs
```

What you ride where, all the breaks, dares, today's tape and the secret spots:

```sh
node scripts/test-extras.mjs
```

The first replays the demo, drives every road both ways, sails there and back, starts at all 32 places, mashes buttons all over the map, drives the trucks and vans and rides behind one of each, checks named gaps, scoring, saves, and that every track and file the game asks for exists. If you change physics on purpose the demo will drift off its line and the test says so. The second is the room endpoint. The third (about twenty seconds) puts up to six players in a room over pretend connections, breaks some of them, and checks that everyone agrees who is where and who won. The fourth reads made-up reports in the shape of the real ones, with sources missing, checks the waves against the formulas, and has a robot surf both beaches on good, big, small, blown-out and flat days.

## Rebuild three.js

```bash
npm i three@0.188.0 esbuild
```

Write `entry.js` with one line, `export { ... } from "three";`, listing the names after `export{` at the end of `vendor/three.min.js`, then:

```bash
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=three.min.js
```

## Licences

three.js is MIT (`vendor/three.LICENSE`). Changa One, Chakra Petch and Permanent Marker are open licensed, texts beside the files in `fonts/`. Surf data: Government of Canada (Environment and Climate Change Canada, Canadian Hydrographic Service, Fisheries and Oceans Canada) and NOAA. Which way the beaches face: © OpenStreetMap contributors. The report screen credits them, so leave that line in.
