"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const C = require("../js/boardroom-core");
const game = require("../js/boardroom");
const { createApi, memoryStore, handler, normalizeKey } = require("../lib/boardroom");
const boardroomPage = require("./site/pages/boardroom");
const catalog = require("../data/catalog.json");

(async () => {
  /* Page ------------------------------------------------------------------ */
  const html = boardroomPage();
  assert.ok(html.includes('href="/boardroom"'), "special menu links to Boardroom");
  assert.ok(html.includes("Boardroom…"), "menu item uses the desk-accessory ellipsis");
  const special = html.slice(html.indexOf("menu--special"), html.indexOf("menu--special") + 700);
  assert.ok(special.indexOf("/boardroom") < special.indexOf("Clean Up"), "Boardroom sits above Clean Up");
  const footer = html.slice(html.indexOf('<footer class="footer">'), html.indexOf("</footer>"));
  assert.ok(footer.includes('href="/boardroom"'), "footer Control Strip links to Boardroom");
  assert.ok(footer.includes('href="/shipping"') && footer.includes('href="/account"'), "footer includes Shipping and Account");
  assert.ok(html.indexOf("/js/boardroom-core.js") < html.indexOf("/js/boardroom.js"), "rules load before the game");
  assert.ok(html.includes('id="brdCanvas"'), "page has the playfield");
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  assert.ok(!/music|catalogue|shuffle|record|track/i.test(main), "game copy stays a game");
  const gameJs = fs.readFileSync(path.join(__dirname, "../js/boardroom.js"), "utf8");
  const copy = (gameJs.match(/(?:toast|banner|showDialog)\("[^"]*"/g) || []).join(" ");
  assert.ok(!/music|catalogue|shuffle|record|track/i.test(copy), "dialog copy stays a game");
  assert.ok(!/dare your buddies/i.test(gameJs), "the welcome leads with the ride");
  assert.ok(gameJs.includes("The bar turns cyan"), "the run teaches the perfect window");
  assert.ok(gameJs.includes("The board rolls on its own"), "the welcome says the board rides itself");
  assert.ok(gameJs.includes("function followCam"), "the camera follows behind the rider");
  assert.ok(gameJs.includes("Boardroom3D"), "play view wires the 3D third-person renderer");
  assert.ok(gameJs.includes("brd-btn-hero"), "ride menu leads with a big Ride button");
  assert.ok(gameJs.includes('data-act="ride" data-autofocus'), "FREE RIDE is the default play button");
  assert.ok(gameJs.includes('data-act="missions"'), "MISSIONS is a second play button on the home tab");
  assert.ok(gameJs.includes("missions: !!opts.missions"), "a missions run is flagged so its goal shows on the HUD");
  assert.ok(gameJs.includes("brd-howto"), "home teaches how to play in three steps");
  assert.ok(gameJs.includes("featureChips"), "home lists the feature loop");
  assert.ok(gameJs.includes("ONE MORE RUN") || gameJs.includes("ONE MORE — SO CLOSE"), "results push another run");
  assert.ok(gameJs.includes("Third person"), "copy names the third-person view");
  assert.ok(gameJs.includes("boardroom.coach"), "the first ride teaches the three controls");
  const world3d = fs.readFileSync(path.join(__dirname, "../js/boardroom-3d.js"), "utf8");
  assert.ok(world3d.includes("PerspectiveCamera"), "3D view uses a perspective camera");
  assert.ok(world3d.includes("lookAt"), "3D camera looks down the line");
  assert.ok(html.includes('id="brdWorld"'), "page has the WebGL playfield");
  assert.ok(html.indexOf("/js/boardroom-3d.js") < html.indexOf("/js/boardroom.js"), "3D module loads before the game");
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "../vercel.json"), "utf8"));
  assert.ok(vercel.redirects.some((r) => r.source === "/cc-rom" && r.destination === "/boardroom"), "old CC-ROM link redirects");
  const fns = fs.readdirSync(path.join(__dirname, "../api")).filter((f) => f.endsWith(".js"));
  assert.ok(fns.length <= 12, "Hobby allows 12 functions, found " + fns.length);

  /* Background pile ---------------------------------------------------- */
  const tracks = game.collectTracks(catalog, false);
  assert.ok(tracks.length >= 40, "background pile, got " + tracks.length);
  tracks.forEach((t) => assert.ok(t.src.indexOf("/api/bandcamp-stream?") === 0 && t.src.indexOf("pipe=1") > 0, t.key));

  /* Courses ------------------------------------------------------------- */
  for (const w of C.WORLD_IDS) {
    const a = new C.Course(w, 1234);
    const b = new C.Course(w, 1234);
    a.ensure(20000);
    b.ensure(20000);
    assert.deepStrictEqual(a.obstacles.map((o) => [o.kind, Math.round(o.x)]), b.obstacles.map((o) => [o.kind, Math.round(o.x)]), w + " course is seeded");
    assert.strictEqual(a.ground(5000), b.ground(5000));
    assert.ok(a.obstacles.length > 10 && a.stickers.length > 40, w + " has things to ride");
    assert.ok(a.obstacles.every((o) => o.x > 500), w + " starts with a clear run-in");
    const kinds = new Set(a.obstacles.map((o) => o.kind));
    C.OBSTACLES[w].forEach((o) => assert.ok(kinds.has(o.kind), w + " uses " + o.kind));
    a.rails.forEach((r) => assert.ok(!a.ramps.some((rp) => rp.x < r.x + r.w && rp.x + rp.w > r.x), w + " rails and ramps never overlap"));
    a.prune(15000);
    assert.ok(a.obstacles.every((o) => o.x + o.w >= 14500), w + " prunes behind the rider");
  }
  const snow = new C.Course("snow", 9);
  assert.ok(snow.ground(4000) < snow.ground(0) - 600, "the peak runs downhill");
  const surfFace = new C.Course("surf", 3);
  let steep = 0;
  for (let x = 0; x < 2500; x += 3) steep = Math.max(steep, Math.abs(surfFace.slope(x)));
  assert.ok(steep > 0.32, "the swell has a face, got " + steep.toFixed(2));
  let taught = 0;
  for (const seed of [1, 2, 7, 9, 42, 99, 4242, 9001]) {
    const c = new C.Course("skate", seed);
    c.ensure(7000);
    const bird = c.birds.some((b) => b.x > 800 && b.x < 6000 && b.dy < 50);
    const pair = c.obstacles.some((o, i, a) => i > 0 && o.x < 6500 && o.x - a[i - 1].x < 240 && o.x - a[i - 1].x > 40);
    if (bird && pair) taught++;
  }
  assert.ok(taught >= 6, "zone 1 has a low bird and a pair to read, got " + taught);
  const sk = new C.Course("skate", 5);
  sk.ensure(5000);
  const rp = sk.ramps[0];
  assert.ok(rp, "street has kickers");
  assert.ok(sk.slope(rp.x + rp.w - 3) > 0.5, "kickers launch");

  /* Feel: landings, zones, speed ----------------------------------------- */
  assert.strictEqual(C.landGrade(0.95, null), "perfect");
  assert.strictEqual(C.landGrade(0.8, null), "clean");
  assert.strictEqual(C.landGrade(0.6, null), "sketchy", "a nearly-finished trick costs the combo, not a life");
  assert.strictEqual(C.landGrade(0.3, null), "bail");
  assert.strictEqual(C.landGrade(null, 0.04), "perfect", "landing as the trick ends is perfect");
  assert.strictEqual(C.landGrade(null, 0.12), "clean", "a beat late is clean, not a free perfect");
  assert.strictEqual(C.landGrade(null, 0.5), "clean");
  assert.ok(C.FEVER_NEED >= 12, "fever takes a real line, not a few hops");
  assert.ok(C.cruiseMul("snow", -0.35, 0) > 1.2, "the peak picks up speed on the fall");
  assert.ok(C.cruiseMul("snow", 0.25, 0) < 1, "climbing gives a little speed back");
  assert.ok(C.cruiseMul("snow", -0.35, 0) > C.cruiseMul("snow", -0.35, 20000), "late downhill eases off");
  assert.ok(C.cruiseMul("snow", -8, 0) <= 1.32, "downhill speed stays rideable");
  assert.strictEqual(C.cruiseMul("surf", 0, 0), 0.9);
  assert.strictEqual(C.cruiseMul("skate", -0.4, 0), 1);
  assert.ok(C.speedFor(1e6) * C.cruiseMul("snow", -8, 1e6) < 780, "peak late-game stays readable");
  assert.strictEqual(C.landGrade(null, -9 - 1), "clean", "a plain jump is clean");
  assert.strictEqual(C.zoneFor(0), 0);
  assert.strictEqual(C.zoneFor(499), 0);
  assert.strictEqual(C.zoneFor(1000), 2);
  assert.ok(C.zoneName("snow", 0) && C.zoneName("snow", 40).length, "zones always have a name");
  assert.ok(C.speedFor(5000) > C.speedFor(1500) + 100, "late zones keep getting faster");
  assert.ok(C.speedFor(1e6) <= 630, "speed tops out at something you can still ride");
  assert.ok(C.rankCounts("free") && !C.rankCounts("daily") && !C.rankCounts("dare") && !C.rankCounts("practice"), "rank only multiplies free rides");
  assert.strictEqual(C.weekKey("2026-11-29"), "2026-11-23", "weeks start on Monday");
  assert.strictEqual(C.weekKey("2026-11-30"), "2026-11-30");
  assert.deepStrictEqual(C.nextUnlock(1), { level: 2, names: ["Platinum deck"] });
  assert.strictEqual(C.nextUnlock(5).level, 6);
  const early = new C.Course("skate", 4242);
  early.ensure(60000);
  const pairs = early.obstacles.filter((o, i, a) => i > 0 && o.x - a[i - 1].x < 140);
  assert.ok(pairs.some((o) => o.x > 30000), "late zones stack obstacles");
  const lateSegs = early.obstacles.filter((o) => o.x > 40000).length / 2;
  const earlySegs = early.obstacles.filter((o) => o.x > 2000 && o.x < 22000).length;
  assert.ok(lateSegs >= earlySegs * 0.9, "the back half is at least as busy as the front");

  /* Progression --------------------------------------------------------- */
  assert.strictEqual(C.levelForXp(0), 1);
  assert.strictEqual(C.levelForXp(99), 1);
  assert.strictEqual(C.levelForXp(100), 2);
  assert.strictEqual(C.levelForXp(C.xpForLevel(6)), 6);
  assert.deepStrictEqual(C.levelRewards(3).worlds, ["snow"]);
  assert.deepStrictEqual(C.levelRewards(6).worlds, ["surf"]);
  assert.deepStrictEqual(C.levelRewards(10).riders, ["mac"]);
  assert.strictEqual(C.trickPoints(100, 0), 100);
  assert.strictEqual(C.trickPoints(100, 1), 50);
  assert.strictEqual(C.trickPoints(100, 9), 10);
  assert.notStrictEqual(C.missionAt(0).target, C.missionAt(12).target, "missions get harder each lap");
  assert.strictEqual(C.rankFor(0), 1);
  assert.strictEqual(C.rankFor(3), 2);

  const day = "2026-11-29";
  const d1 = C.dailyFor(day);
  assert.deepStrictEqual(d1, C.dailyFor(day), "daily is the same for everyone");
  assert.notDeepStrictEqual(d1.course.seed, C.dailyFor("2026-11-30").course.seed);
  assert.strictEqual(d1.list.length, 3);
  assert.notStrictEqual(d1.list[0].stat, d1.list[1].stat);
  assert.ok(C.WORLD_IDS.includes(d1.course.world));

  let s = C.newSave({ handle: "Dex_99!", name: "Dex", rider: "juno" });
  assert.strictEqual(s.handle, "dex_99");
  assert.strictEqual(s.rider, "juno");
  assert.deepStrictEqual(C.unlockedWorlds(s), ["skate"]);
  const opened = C.openDay(s, day);
  assert.ok(opened.claimed && opened.reward === C.STREAK_REWARDS[0]);
  assert.ok(!C.openDay(s, day).claimed, "streak pays once a day");
  C.openDay(s, "2026-11-30");
  assert.strictEqual(s.streak.count, 2);
  C.openDay(s, "2026-12-05");
  assert.strictEqual(s.streak.count, 1, "missing a day resets the streak");

  s = C.newSave({ handle: "rider1" });
  C.openDay(s, day);
  const run = C.emptyRun("skate");
  Object.assign(run, { score: 6200, meters: 700, stickers: 30, tricks: 8, flips: 4, grind: 3, air: 6, combo: 3, clean: 6, bonks: 2 });
  const flopBefore = s.stickers;
  const report = C.applyRun(s, run, day);
  assert.strictEqual(s.best.skate, 6200);
  assert.ok(report.xp >= 310, "score turns into XP");
  assert.ok(s.level >= 2, "first good run levels up");
  assert.ok(report.levelUps.length >= 1);
  assert.ok(report.missions.length >= 3, "early missions complete, got " + report.missions.length);
  assert.ok(C.rankOf(s) >= 2, "missions raise the rank");
  assert.ok(s.missions.every((m) => m.i >= 3), "finished missions are replaced");
  assert.ok(s.stickers > flopBefore + 30);
  assert.ok(s.owned.decks.includes("platinum"), "level 2 deck granted");
  const dailyDone = report.dailies.length;
  assert.ok(dailyDone >= 1, "a strong run clears a daily");
  const course = C.applyRun(s, Object.assign(C.emptyRun(d1.course.world, { daily: true, seed: d1.course.seed }), { score: d1.course.target + 1 }), day);
  assert.ok(course.dailies.some((d) => d.stat === "course"), "daily course target pays");
  assert.ok(s.daily.done[2]);
  assert.strictEqual(s.totals.runs, 2);

  const err = C.buy(s, "deck", "checker");
  assert.strictEqual(err, null);
  assert.ok(s.owned.decks.includes("checker"));
  assert.strictEqual(C.buy(s, "deck", "checker"), "owned");
  assert.strictEqual(C.buy(s, "rider", "rosa"), "level");
  assert.strictEqual(C.buy(s, "deck", "rainbow"), "level");
  s.stickers = 0;
  s.xp = C.xpForLevel(4);
  s.level = 4;
  assert.strictEqual(C.buy(s, "rider", "moss"), "stickers");

  const older = JSON.parse(JSON.stringify(s));
  older.updatedAt = 1;
  older.best.snow = 9999;
  older.owned.decks.push("neon");
  const newer = JSON.parse(JSON.stringify(s));
  newer.updatedAt = 2;
  newer.deck = "checker";
  newer.xp = 50;
  const merged = C.mergeSave(older, newer);
  assert.strictEqual(merged.deck, "checker", "newer look wins");
  assert.strictEqual(merged.best.snow, 9999, "bests never go down");
  assert.ok(merged.owned.decks.includes("neon"), "unlocks are kept");
  assert.strictEqual(merged.xp, s.xp, "XP never goes down");
  const junk = C.normalizeSave({ handle: "x_y", owned: { riders: ["mac", "nope"] }, rider: "nope", stickers: -5, xp: "lots" });
  assert.strictEqual(junk.rider, "dex");
  assert.strictEqual(junk.stickers, 0);
  assert.deepStrictEqual(junk.owned.riders, ["dex", "juno", "mac"]);
  const legacy = C.normalizeSave({ handle: "old_floppy", floppies: 37, totals: { floppies: 12 } });
  assert.strictEqual(legacy.stickers, 37, "saves from before the rename keep their balance");
  assert.strictEqual(legacy.totals.stickers, 12, "lifetime sticker total carries over");
  assert.ok(!("floppies" in legacy), "old field is not kept");

  /* Specials, gaps, sessions, disks -------------------------------------- */
  assert.strictEqual(C.specialFor("skate", "left", "right").name, "The 900");
  assert.strictEqual(C.specialFor("skate", "left", "left"), null, "a special needs two different directions");
  assert.strictEqual(C.specialFor("surf", "down", "up").pts, 700);
  assert.deepStrictEqual(C.gapsFor(["cone"], false).map((g) => g.name), ["Cone Gap"]);
  assert.deepStrictEqual(C.gapsFor(["cone", "hydrant"], true).map((g) => g.name), ["Rail Transfer", "Double Gap"]);
  assert.strictEqual(C.gapsFor([], false).length, 0);
  assert.ok(!C.rankCounts("session"), "sessions are scored raw");

  assert.strictEqual(C.sessionSeed("skate"), C.sessionSeed("skate"));
  assert.notStrictEqual(C.sessionSeed("skate"), C.sessionSeed("snow"));
  const ses = new C.Course("skate", C.sessionSeed("skate"), { tape: true });
  const ses2 = new C.Course("skate", C.sessionSeed("skate"), { tape: true });
  ses.ensure(40000);
  ses2.ensure(40000);
  assert.deepStrictEqual(ses.letters.map((l) => l.ch), ["S", "K", "A", "T", "E"], "the word is spelled in order");
  assert.deepStrictEqual(ses.letters.map((l) => Math.round(l.x)), ses2.letters.map((l) => Math.round(l.x)), "letters are seeded");
  assert.ok(ses.letters[0].x > 1500 && ses.letters[4].x < 14000, "all five letters are reachable inside two minutes");
  assert.ok(ses.tape && ses.tape.x > 14000 && ses.tape.x < 26000, "the secret tape hides past the letters");
  const plain = new C.Course("skate", 99);
  plain.ensure(40000);
  assert.strictEqual(plain.tape, null, "only sessions hide a tape");
  assert.ok(plain.letters.length === 5, "every course spells its word");
  let disksOnCourse = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const c = new C.Course("snow", seed);
    c.ensure(30000);
    disksOnCourse += c.powers.filter((p) => p.kind === "disk").length;
  }
  assert.ok(disksOnCourse > 5 && disksOnCourse < 80, "golden disks are rare, got " + disksOnCourse);

  assert.ok(C.levelRewards(4).trails.includes("sparkle"), "level 4 hands out the first trail");
  assert.strictEqual(C.levelRewards(5).disks, 1, "every fifth level hands out a disk");
  assert.strictEqual(C.levelRewards(18).decks.includes("bondi") && C.levelRewards(1).disks === 0, true);
  assert.ok(C.nextUnlock(20), "there is always something ahead well past the old level-15 wall");
  assert.ok(C.nextUnlock(20).names.length > 0);

  s = C.newSave({ handle: "rider1" });
  assert.strictEqual(s.disks, 1, "a new rider starts with a disk to open");
  assert.deepStrictEqual(s.owned.trails, ["none"]);
  assert.strictEqual(s.session.skate.best, 0);
  const firstPrize = C.openDisk(s);
  assert.ok(firstPrize && firstPrize.name, "a disk always pays");
  assert.strictEqual(s.disks, 0);
  assert.strictEqual(s.disksOpened, 1);
  assert.strictEqual(C.openDisk(s), null, "you can't open a disk you don't have");
  const again1 = C.newSave({ handle: "rider1" });
  again1.created = s.created;
  assert.deepStrictEqual(C.openDisk(again1), firstPrize, "the same disk opens the same way, so reloading can't re-roll it");

  s = C.newSave({ handle: "pity" });
  s.disks = 1;
  s.diskPity = C.DISK_PITY - 1;
  const pityPrize = C.openDisk(s);
  assert.ok(pityPrize.tier === "epic" || pityPrize.tier === "legendary", "the tenth dry disk is epic or better, got " + pityPrize.tier);
  assert.strictEqual(s.diskPity, 0);

  s = C.newSave({ handle: "goals" });
  const sesRun = C.emptyRun("skate", { session: true, seed: C.sessionSeed("skate") });
  Object.assign(sesRun, { score: 40000, letters: 5, gaps: 6, combo: 6, tape: 1 });
  const sesReport = C.applyRun(s, sesRun, day);
  assert.strictEqual(sesReport.goals.length, C.SESSION_GOALS.length, "one run can clear a whole goal list");
  assert.ok(sesReport.disks >= C.SESSION_GOALS.length, "every goal pays a disk");
  assert.strictEqual(s.session.skate.goals.filter(Boolean).length, C.SESSION_GOALS.length);
  assert.strictEqual(s.best.skate, 0, "a session score doesn't touch the free-ride best");
  const replay = C.applyRun(s, Object.assign(C.emptyRun("skate", { session: true }), { score: 1000, letters: 5 }), day);
  assert.strictEqual(replay.goals.length, 0, "a cleared goal doesn't pay twice");

  s.freezes = 1;
  s.streak = { last: "2026-11-28", count: 4 };
  const held = C.openDay(s, "2026-11-30");
  assert.strictEqual(held.froze, 1, "a freeze covers the missed day");
  assert.strictEqual(s.streak.count, 5);
  assert.strictEqual(s.freezes, 0);
  s.streak = { last: "2026-11-28", count: 4 };
  C.openDay(s, "2026-12-02");
  assert.strictEqual(s.streak.count, 1, "one freeze can't cover three missed days");

  assert.strictEqual(C.buy(s, "deck", "holo"), "disk", "disk-only gear can't be bought");
  s.owned.decks.push("holo");
  assert.strictEqual(C.buy(s, "deck", "holo"), "owned");

  const oldSave = C.normalizeSave({ handle: "old_rider", xp: 500 });
  assert.strictEqual(oldSave.disks, 1, "riders from before disks get one waiting");
  assert.ok(oldSave.session.surf.goals.length === C.SESSION_GOALS.length);

  /* API ------------------------------------------------------------------ */
  const store = memoryStore();
  const call = createApi(store);
  const reject = async (p, code) => {
    try {
      await p;
    } catch (e) {
      assert.strictEqual(e.code, code, e.message);
      return e;
    }
    assert.fail("expected " + code);
  };

  await reject(call("register", { handle: "x" }), "HANDLE");
  const a = await call("register", { handle: "Alice", name: "Alice", save: C.newSave({ handle: "alice" }) });
  assert.ok(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(a.key), "save key looks like a password");
  assert.strictEqual(a.save.handle, "alice");
  await reject(call("register", { handle: "alice" }), "TAKEN");
  const b = await call("register", { handle: "bob", name: "Bob" });
  await reject(call("sync", { save: {} }, "AAAA-BBBB-CCCC-DDDD"), "AUTH");

  const restored = await call("restore", { key: a.key.toLowerCase().replace(/-/g, " ") });
  assert.strictEqual(restored.save.handle, "alice", "save keys tolerate case and spacing");
  assert.strictEqual(normalizeKey("abcd efgh ijkl mnop"), "ABCD-EFGH-IJKL-MNOP");

  const aSave = C.newSave({ handle: "alice", name: "Alice" });
  aSave.best.skate = 4200;
  aSave.xp = 400;
  aSave.updatedAt = Date.now();
  const synced = await call("sync", { save: aSave }, a.key);
  assert.strictEqual(synced.save.best.skate, 4200);
  assert.strictEqual(synced.profile.level, C.levelForXp(400));
  const stale = C.newSave({ handle: "alice" });
  stale.updatedAt = 1;
  const resynced = await call("sync", { save: stale }, a.key);
  assert.strictEqual(resynced.save.best.skate, 4200, "a stale device can't wipe progress");

  await reject(call("buddy-add", { handle: "nobody" }, a.key), "NOT_FOUND");
  await reject(call("buddy-add", { handle: "alice" }, a.key), "HANDLE");
  await call("buddy-add", { handle: "@Bob" }, a.key);
  const bBuddies = await call("buddies", {}, b.key);
  assert.deepStrictEqual(bBuddies.buddies.map((x) => x.handle), ["alice"], "adding a buddy works both ways");
  assert.strictEqual(bBuddies.buddies[0].best.skate, 4200);

  const today = C.dayKey();
  const dc = C.dailyFor(today).course;
  await call("run", { world: dc.world, score: 3100, daily: true, seed: dc.seed, date: today }, b.key);
  const cheat = await call("run", { world: dc.world, score: 9999999, daily: true, seed: 42, date: today }, a.key);
  assert.ok(!cheat.dailyRank, "daily board only takes today's course");
  const daily = await call("leaderboard", { board: "daily" });
  assert.deepStrictEqual(daily.rows.map((r) => [r.handle, r.score]), [["bob", 3100]]);
  const street = await call("leaderboard", { board: "skate" });
  assert.strictEqual(street.rows[0].handle, "alice");
  assert.ok(street.rows[0].score <= 5000000, "scores are capped");
  const aBuddies = await call("buddies", {}, a.key);
  assert.strictEqual(aBuddies.buddies[0].daily, 3100, "buddy list shows today's daily score");

  assert.strictEqual((await call("rival", {}, b.key)).rival, null, "no rival without a ghost to race");
  const g1 = Array.from({ length: 60 }, (_, i) => i);
  const top = await call("run", { world: dc.world, score: 5200, daily: true, seed: dc.seed, date: today, ghost: g1 }, a.key);
  assert.ok(top.dailyBest && top.dailyRank === 1);
  const riv = await call("rival", {}, b.key);
  assert.strictEqual(riv.rival.handle, "alice", "rival is the rider just above you");
  assert.strictEqual(riv.rival.place, 1);
  assert.deepStrictEqual(riv.rival.ghost, g1);
  assert.strictEqual((await call("rival", {}, a.key)).rival, null, "first place has nobody to chase");
  assert.strictEqual((await call("rival", {})).rival.handle, "alice", "signed-out riders chase last place with a ghost");
  const worse = await call("run", { world: dc.world, score: 4000, daily: true, seed: dc.seed, date: today, ghost: [1, 2, 3] }, a.key);
  assert.ok(!worse.dailyBest, "a worse run doesn't replace the best");
  assert.deepStrictEqual((await call("rival", {}, b.key)).rival.ghost, g1, "the best run's ghost is kept");
  await call("run", { world: dc.world, score: 3600, daily: true, seed: dc.seed, date: today }, b.key);
  const week = await call("leaderboard", { board: "week" });
  assert.deepStrictEqual(week.rows.map((r) => [r.handle, r.score]), [["alice", 5200], ["bob", 3600]], "week adds each day's improvement once");

  await reject(call("dare", { to: "carol", world: "skate", seed: 7, score: 100 }, a.key), "NOT_BUDDY");
  const ghost = Array.from({ length: 30 }, (_, i) => i * 3);
  const dare = await call("dare", { to: "bob", world: "snow", seed: 77, score: 2500, ghost }, a.key);
  const inbox = await call("inbox", {}, b.key);
  assert.strictEqual(inbox.dares.length, 1);
  assert.strictEqual(inbox.dares[0].from, "alice");
  assert.ok(!("ghost" in inbox.dares[0]), "inbox stays light");
  const full = await call("dare-get", { id: dare.id }, b.key);
  assert.deepStrictEqual(full.dare.ghost, ghost);
  assert.strictEqual(full.dare.seed, 77);
  await reject(call("dare-result", { id: dare.id, score: 1 }, a.key), "NOT_FOUND");
  const res = await call("dare-result", { id: dare.id, score: 2600 }, b.key);
  assert.ok(res.dare.result.won);
  const again = await call("dare-result", { id: dare.id, score: 1 }, b.key);
  assert.ok(again.already && again.dare.result.score === 2600, "a dare settles once");
  const aInbox = await call("inbox", {}, a.key);
  assert.ok(aInbox.dares[0].mine && aInbox.dares[0].result.won, "sender sees the result");

  await call("buddy-remove", { handle: "bob" }, a.key);
  assert.strictEqual((await call("buddies", {}, b.key)).buddies.length, 0);

  /* HTTP wrapper -------------------------------------------------------- */
  const fake = (body, auth) => {
    const req = { method: "POST", body, headers: auth ? { authorization: "Bearer " + auth } : {} };
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = JSON.parse(s); } };
    return { req, res };
  };
  let t = fake({ action: "leaderboard", board: "skate" });
  await handler(t.req, t.res, null);
  assert.strictEqual(t.res.statusCode, 503);
  assert.strictEqual(t.res.body.code, "OFFLINE");
  t = fake(JSON.stringify({ action: "buddies" }), a.key);
  await handler(t.req, t.res, store);
  assert.strictEqual(t.res.statusCode, 200);
  t = fake({ action: "nope" });
  await handler(t.req, t.res, store);
  assert.strictEqual(t.res.statusCode, 400);

  console.log("boardroom ok (" + tracks.length + " tracks, " + store.kv.size + " keys)");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
