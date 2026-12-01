/* Boardroom — rules, courses, progression and saves.
   Shared by the game (window.BoardroomCore), the API and the tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BoardroomCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SAVE_VERSION = 1;

  /* Seeds ---------------------------------------------------------------- */

  function hashString(str) {
    var h = 2166136261 >>> 0;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dayKey(date) {
    var d = date instanceof Date ? date : new Date(date == null ? Date.now() : date);
    return d.toISOString().slice(0, 10);
  }

  function prevDayKey(key) {
    var d = new Date(key + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return dayKey(d);
  }

  /* Worlds and tricks ---------------------------------------------------- */

  var WORLDS = {
    skate: { id: "skate", name: "Street", sport: "Skate", unlock: 1, blurb: "Cones in the lane. Kickers when you want air." },
    snow: { id: "snow", name: "Peak", sport: "Snow", unlock: 3, blurb: "The hill pulls. Steeper fall, more speed." },
    surf: { id: "surf", name: "Swell", sport: "Surf", unlock: 6, blurb: "The face throws you. Time the lip." },
  };
  var WORLD_IDS = ["skate", "snow", "surf"];

  var TRICKS = {
    skate: {
      left: { name: "Kickflip", pts: 100, dur: 0.42, kind: "flip" },
      right: { name: "Heelflip", pts: 100, dur: 0.42, kind: "flipR" },
      up: { name: "Melon Grab", pts: 140, dur: 0.48, kind: "grab" },
      down: { name: "Shove-It", pts: 110, dur: 0.36, kind: "shove" },
    },
    snow: {
      left: { name: "Backflip", pts: 220, dur: 0.62, kind: "backflip" },
      right: { name: "360", pts: 150, dur: 0.5, kind: "spin" },
      up: { name: "Indy Grab", pts: 120, dur: 0.45, kind: "grab" },
      down: { name: "Method", pts: 140, dur: 0.5, kind: "method" },
    },
    surf: {
      left: { name: "Aerial", pts: 130, dur: 0.45, kind: "spin" },
      right: { name: "Rodeo Flip", pts: 230, dur: 0.64, kind: "backflip" },
      up: { name: "Rail Grab", pts: 120, dur: 0.45, kind: "grab" },
      down: { name: "Superman", pts: 180, dur: 0.55, kind: "superman" },
    },
  };
  /** Special tricks: two different directions in quick succession while the Special meter is lit. */
  var SPECIALS = {
    skate: {
      "left>right": { name: "The 900", pts: 900, dur: 0.85, kind: "spin3" },
      "right>left": { name: "Hardflip Late Flip", pts: 700, dur: 0.7, kind: "flip2" },
      "up>down": { name: "Christ Air", pts: 750, dur: 0.75, kind: "christ" },
      "down>up": { name: "Kickflip McTwist", pts: 850, dur: 0.85, kind: "doubleback" },
    },
    snow: {
      "left>right": { name: "Misty 1080", pts: 950, dur: 0.9, kind: "spin3" },
      "right>left": { name: "Double Cork", pts: 900, dur: 0.85, kind: "doubleback" },
      "up>down": { name: "Japan Air", pts: 700, dur: 0.7, kind: "christ" },
      "down>up": { name: "Rodeo 720", pts: 800, dur: 0.8, kind: "flip2" },
    },
    surf: {
      "left>right": { name: "Full Rotation", pts: 850, dur: 0.85, kind: "spin3" },
      "right>left": { name: "Double Rodeo", pts: 950, dur: 0.9, kind: "doubleback" },
      "up>down": { name: "Superman Air", pts: 750, dur: 0.75, kind: "christ" },
      "down>up": { name: "Kerrupt Flip", pts: 700, dur: 0.7, kind: "flip2" },
    },
  };
  var SPECIAL_WINDOW = 0.3;

  function specialFor(world, first, second) {
    var list = SPECIALS[world] || SPECIALS.skate;
    return first && second && first !== second ? list[first + ">" + second] || null : null;
  }

  /* Gaps ----------------------------------------------------------------- */

  var GAP_LABELS = {
    cone: "Cone", hydrant: "Hydrant", trash: "Trash Can", barrier: "Barrier",
    rock: "Rock", stump: "Stump", snowman: "Snowman", flag: "Gate",
    buoy: "Buoy", fin: "Shark", jelly: "Jelly",
  };

  /** What one airborne stretch was worth: obstacles cleared and whether it went rail to rail. */
  function gapsFor(cleared, railToRail) {
    var out = [];
    if (railToRail) out.push({ name: "Rail Transfer", pts: 250 });
    var n = cleared ? cleared.length : 0;
    if (n === 1) out.push({ name: (GAP_LABELS[cleared[0]] || "Big") + " Gap", pts: 100 });
    else if (n === 2) out.push({ name: "Double Gap", pts: 300 });
    else if (n >= 3) out.push({ name: "Huge Transfer", pts: 600 });
    return out;
  }

  var REPEAT_FACTOR = [1, 0.5, 0.25, 0.1];

  function trickPoints(base, timesBefore) {
    var f = REPEAT_FACTOR[Math.min(timesBefore, REPEAT_FACTOR.length - 1)];
    return Math.round(base * f);
  }

  /* Landings, manuals, fever --------------------------------------------- */

  /* `late` is only the beat after a trick finishes. Wider than this and a
     panicked trick on a flat jump lands "perfect" by accident. */
  var LAND = { perfect: 0.9, clean: 0.72, sketchy: 0.5, late: 0.07 };
  var MANUAL_MAX = 3;
  var LINK_WINDOW = 0.55;
  var FEVER_NEED = 12;
  var FEVER_TIME = 6;

  /**
   * How a landing went. `p` is the progress of a trick still turning (null when
   * none is), `since` is seconds since the last trick finished in this air.
   */
  function landGrade(p, since) {
    if (p != null) {
      if (p >= LAND.perfect) return "perfect";
      if (p >= LAND.clean) return "clean";
      if (p >= LAND.sketchy) return "sketchy";
      return "bail";
    }
    return since != null && since >= 0 && since <= LAND.late ? "perfect" : "clean";
  }

  /* Zones ---------------------------------------------------------------- */

  var ZONE_M = 500;
  var ZONE_NAMES = {
    skate: ["Warm Up", "Downtown", "Rush Hour", "Night Shift", "Overtime", "Boardroom"],
    snow: ["First Chair", "Tree Line", "Black Run", "Whiteout", "Avalanche", "Summit"],
    surf: ["Paddle Out", "Set Waves", "Reef Break", "Big Swell", "Storm Surge", "Pipeline"],
  };

  function zoneFor(meters) {
    return Math.max(0, Math.floor((meters || 0) / ZONE_M));
  }
  function zoneName(world, z) {
    var list = ZONE_NAMES[world] || ZONE_NAMES.skate;
    return z < list.length ? list[z] : list[list.length - 1] + " " + (z - list.length + 2);
  }
  /** Cruising speed: eases up over the first kilometre, then each zone adds a notch. */
  function speedFor(meters) {
    var m = meters || 0;
    return 210 + 270 * (1 - Math.exp(-m / 1300)) + Math.min(150, zoneFor(m) * 15);
  }

  /**
   * What a world does to that cruise. Slope is rise per pixel (negative = downhill).
   * Peak picks up speed on the fall and gives a little back on the climb. The boost
   * eases off late, because the base cruise is already fast. Swell stays slower so
   * the face, not the clock, is the event.
   */
  function cruiseMul(world, slope, meters) {
    var sl = slope || 0;
    if (world === "surf") return 0.9;
    if (world === "snow") {
      var late = Math.min(1, Math.max(0, meters || 0) / 9000);
      var boost = Math.min(0.3, Math.max(0, -sl) * 1.05) * (1 - late * 0.4);
      var drag = Math.min(0.12, Math.max(0, sl) * 0.45);
      return 1 + boost - drag;
    }
    return 1;
  }

  /** Rank multiplies free rides only. Daily Course, sessions and dares are scored raw so they stay fair. */
  function rankCounts(kind) {
    return kind === "free";
  }

  /* Letters and sessions -------------------------------------------------- */

  var WORDS = { skate: "SKATE", snow: "SHRED", surf: "SWELL" };
  var LETTER_START = 1600;
  var LETTER_GAP = 2600;
  var LETTER_DY = 60;
  var TAPE_DY = 125;

  var SESSION_TIME = 120;
  var SESSION_GOALS = [
    { id: "high", stat: "score", target: 8000, text: "High Score: {n}" },
    { id: "pro", stat: "score", target: 20000, text: "Pro Score: {n}" },
    { id: "sick", stat: "score", target: 40000, text: "Sick Score: {n}" },
    { id: "letters", stat: "letters", target: 5, text: "Collect {word}" },
    { id: "gaps", stat: "gaps", target: 6, text: "Hit {n} gaps" },
    { id: "combo", stat: "combo", target: 6, text: "Land a ×{n} combo" },
    { id: "tape", stat: "tape", target: 1, text: "Find the secret tape" },
  ];
  var SESSION_GOAL_REWARD = 100;

  function sessionSeed(world) {
    return hashString("boardroom-session:" + world);
  }
  function spelled(world) {
    return (WORDS[world] || WORDS.skate).split("").join("-");
  }
  function sessionGoals(world) {
    return SESSION_GOALS.map(function (g, i) {
      return {
        i: i,
        id: g.id,
        stat: g.stat,
        target: g.target,
        text: g.text.replace("{n}", formatNumber(g.target)).replace("{word}", spelled(world)),
      };
    });
  }

  function weekKey(date) {
    var d = new Date(dayKey(date) + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return dayKey(d);
  }

  /* Riders, decks, levels ------------------------------------------------ */

  var RIDERS = [
    { id: "dex", name: "Dex", level: 1, price: 0, starter: true, blurb: "Backwards cap. Never bails twice." },
    { id: "juno", name: "Juno", level: 1, price: 0, starter: true, blurb: "Pink bob, black jeans, no fear." },
    { id: "moss", name: "Moss", level: 4, price: 300, blurb: "Locs, headband, all style." },
    { id: "rosa", name: "Rosa", level: 7, price: 600, blurb: "Big hair. Bigger air." },
    { id: "mac", name: "Happy Mac", level: 10, price: 0, blurb: "Boots in one second flat." },
  ];

  var DECKS = [
    { id: "stock", name: "Stock", level: 1, price: 0, colors: ["#d9b77e", "#a57a3d"] },
    { id: "platinum", name: "Platinum", level: 2, price: 0, colors: ["#dddddd", "#888888"] },
    { id: "checker", name: "Checker", level: 1, price: 150, colors: ["#ffffff", "#111111"] },
    { id: "neon", name: "Neon", level: 3, price: 250, colors: ["#ff2bd6", "#3dfff2"] },
    { id: "floppy", name: "Floppy", level: 5, price: 400, colors: ["#1c1f2a", "#f3f1ea"] },
    { id: "flame", name: "Flame", level: 7, price: 0, colors: ["#ff7a1a", "#e03a3e"] },
    { id: "cow", name: "Cow Spots", level: 8, price: 600, colors: ["#ffffff", "#111111"] },
    { id: "rainbow", name: "Six Colours", level: 12, price: 0, colors: ["#61bb46", "#009ddc"] },
    { id: "chrome", name: "Chrome", level: 15, price: 1200, colors: ["#e8eef4", "#7a8796"] },
    { id: "bondi", name: "Bondi Blue", level: 18, price: 0, colors: ["#0aa5b8", "#e8f4f6"] },
    { id: "graphite", name: "Graphite", level: 22, price: 0, colors: ["#5b6066", "#2a2d31"] },
    { id: "tangerine", name: "Tangerine", level: 26, price: 0, colors: ["#ff8a1f", "#ffe0b8"] },
    { id: "snowwhite", name: "Snow", level: 30, price: 0, colors: ["#ffffff", "#d8dde3"] },
    { id: "holo", name: "Holographic", level: 1, price: 0, disk: "epic", colors: ["#ff2bd6", "#3dfff2"] },
    { id: "gold", name: "Gold Master", level: 1, price: 0, disk: "legendary", colors: ["#ffe27a", "#b8860b"] },
  ];

  /** Trails stream off the board in the air and on rails. */
  var TRAILS = [
    { id: "none", name: "No trail", level: 1, colors: [] },
    { id: "sparkle", name: "Sparkle", level: 4, colors: ["#ffffff", "#ffe14a"] },
    { id: "rainbow", name: "Six Colours", level: 9, colors: ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"] },
    { id: "floppy", name: "Stickers", level: 13, colors: ["#1c2a5a", "#ff2bd6"], shape: "floppy" },
    { id: "bubbles", name: "Bubbles", level: 17, colors: ["#9fe8ff", "#ffffff"], shape: "ring" },
    { id: "flame", name: "Flame", level: 20, colors: ["#ffe14a", "#ff7a1a", "#e03a3e"] },
    { id: "matrix", name: "Green Screen", level: 24, colors: ["#7CFF6B", "#1f7a3a"], shape: "glyph", glyph: "01" },
    { id: "stars", name: "Starfield", level: 28, colors: ["#ffffff", "#c3d6ff"], shape: "star" },
    { id: "cmd", name: "Command Key", level: 32, colors: ["#ffffff", "#ffe14a"], shape: "glyph", glyph: "⌘" },
    { id: "holo", name: "Holo Trail", level: 1, disk: "epic", colors: ["#ff2bd6", "#3dfff2", "#ffe14a", "#ffffff"] },
    { id: "happy", name: "Happy Macs", level: 1, disk: "epic", colors: ["#e9e5da", "#7CFF6B"], shape: "mac" },
    { id: "goldtrail", name: "Gold Dust", level: 1, disk: "legendary", colors: ["#ffe27a", "#ffd23f", "#b8860b", "#ffffff"], shape: "star" },
  ];

  var MAX_LEVEL = 99;
  function xpForLevel(n) {
    return 50 * (n - 1) * n;
  }
  function levelForXp(xp) {
    var n = 1;
    while (n < MAX_LEVEL && xp >= xpForLevel(n + 1)) n++;
    return n;
  }

  var DISK_EVERY = 5;

  /** What a level grants on arrival: free riders/decks/trails, worlds, stickers, and a Mystery Disk every fifth level. */
  function levelRewards(level) {
    var out = { stickers: 25 + level * 5, riders: [], decks: [], trails: [], worlds: [], disks: level % DISK_EVERY === 0 ? 1 : 0 };
    if (level <= 1) return out;
    RIDERS.forEach(function (r) { if (r.level === level && !r.price && !r.starter) out.riders.push(r.id); });
    DECKS.forEach(function (d) { if (d.level === level && !d.price && !d.disk && d.id !== "stock") out.decks.push(d.id); });
    TRAILS.forEach(function (t) { if (t.level === level && !t.disk && t.id !== "none") out.trails.push(t.id); });
    WORLD_IDS.forEach(function (w) { if (WORLDS[w].unlock === level) out.worlds.push(w); });
    return out;
  }

  /** The next level that hands out something, for the "almost there" line. Never runs dry: every fifth level has a disk. */
  function nextUnlock(level) {
    for (var lv = level + 1; lv <= Math.min(MAX_LEVEL, level + 20); lv++) {
      var r = levelRewards(lv);
      var names = r.worlds.map(function (w) { return WORLDS[w].name; })
        .concat(r.riders.map(function (id) { return findById(RIDERS, id).name; }))
        .concat(r.decks.map(function (id) { return findById(DECKS, id).name + " deck"; }))
        .concat(r.trails.map(function (id) { return findById(TRAILS, id).name + " trail"; }));
      if (r.disks) names.push("a Mystery Disk");
      if (names.length) return { level: lv, names: names };
    }
    return null;
  }

  /* Mystery Disks --------------------------------------------------------- */

  var DISK_TIERS = [
    { id: "common", name: "Common", odds: 0.6 },
    { id: "rare", name: "Rare", odds: 0.27 },
    { id: "epic", name: "Epic", odds: 0.1 },
    { id: "legendary", name: "Legendary", odds: 0.03 },
  ];
  var DISK_PITY = 10;
  var MAX_DISKS = 99;

  function diskPool(save, tier) {
    var out = [];
    DECKS.forEach(function (d) { if (d.disk === tier && save.owned.decks.indexOf(d.id) < 0) out.push({ kind: "deck", id: d.id, name: d.name + " deck" }); });
    TRAILS.forEach(function (t) { if (t.disk === tier && save.owned.trails.indexOf(t.id) < 0) out.push({ kind: "trail", id: t.id, name: t.name }); });
    return out;
  }

  /** Disks left before the pity timer guarantees an Epic or better. */
  function diskPityLeft(save) {
    return Math.max(1, DISK_PITY - (save.diskPity || 0));
  }

  /**
   * Open one Mystery Disk. Seeded by the save and how many disks it has opened,
   * so reloading the page can't re-roll it. Returns the prize or null.
   */
  function openDisk(save) {
    if (!save || save.disks <= 0) return null;
    var r = rng(hashString("boardroom-disk:" + save.handle + ":" + save.created + ":" + save.disksOpened));
    var roll = r();
    var tier = "common";
    var acc = 0;
    for (var i = 0; i < DISK_TIERS.length; i++) {
      acc += DISK_TIERS[i].odds;
      if (roll < acc) { tier = DISK_TIERS[i].id; break; }
    }
    if ((tier === "common" || tier === "rare") && save.diskPity + 1 >= DISK_PITY) tier = r() < 0.2 ? "legendary" : "epic";
    var prize = { tier: tier, kind: "stickers", id: "", amount: 0, name: "" };
    if (tier === "common") {
      prize.amount = 40 + Math.round(r() * 16) * 5;
    } else if (tier === "rare") {
      var pick = r();
      if (pick < 0.35) prize = { tier: tier, kind: "mac", id: "", amount: 1, name: "Happy Mac token" };
      else if (pick < 0.65) prize = { tier: tier, kind: "freeze", id: "", amount: 1, name: "Streak Freeze" };
      else prize.amount = 200 + Math.round(r() * 20) * 5;
    } else {
      var pool = diskPool(save, tier);
      if (pool.length) {
        var item = pool[Math.floor(r() * pool.length)];
        prize = { tier: tier, kind: item.kind, id: item.id, amount: 1, name: item.name };
      } else {
        prize.amount = tier === "legendary" ? 1500 : 600;
      }
    }
    if (prize.kind === "stickers") {
      prize.name = formatNumber(prize.amount) + " stickers";
      save.stickers += prize.amount;
    } else if (prize.kind === "mac") save.macs += 1;
    else if (prize.kind === "freeze") save.freezes += 1;
    else if (prize.kind === "deck") save.owned.decks.push(prize.id);
    else if (prize.kind === "trail") save.owned.trails.push(prize.id);
    save.disks -= 1;
    save.disksOpened += 1;
    save.diskPity = tier === "epic" || tier === "legendary" ? 0 : save.diskPity + 1;
    save.updatedAt = Date.now();
    return prize;
  }

  function addDisks(save, n, report, why) {
    var add = Math.max(0, Math.min(n, MAX_DISKS - save.disks));
    if (!add) return;
    save.disks += add;
    if (report) {
      report.disks += add;
      report.diskWhy.push(why);
    }
  }

  function findById(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* Missions ------------------------------------------------------------- */

  var MISSION_TEMPLATES = [
    { stat: "stickers", scope: "run", base: 15, step: 10, text: "Grab {n} stickers in one run" },
    { stat: "tricks", scope: "run", base: 3, step: 3, text: "Land {n} tricks in one run" },
    { stat: "meters", scope: "run", base: 300, step: 250, text: "Ride {n} m in one run" },
    { stat: "grind", scope: "run", base: 2, step: 2, text: "Grind for {n} seconds in one run" },
    { stat: "score", scope: "run", base: 1500, step: 2500, text: "Score {n} in one run" },
    { stat: "combo", scope: "run", base: 3, step: 1, text: "Land a ×{n} combo" },
    { stat: "runs", scope: "total", base: 3, step: 2, text: "Finish {n} runs" },
    { stat: "stickers", scope: "total", base: 100, step: 150, text: "Collect {n} stickers in total" },
    { stat: "flips", scope: "total", base: 5, step: 10, text: "Land {n} flips or spins in total" },
    { stat: "bonks", scope: "run", base: 1, step: 1, text: "Bonk {n} obstacles in one run" },
    { stat: "air", scope: "run", base: 4, step: 4, text: "Spend {n} seconds in the air in one run" },
    { stat: "clean", scope: "run", base: 5, step: 4, text: "Land {n} jumps in a row without a crash" },
  ];
  var MISSION_SLOTS = 3;
  var MISSIONS_PER_RANK = 3;
  var MAX_RANK = 30;

  function formatNumber(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function missionAt(i) {
    var tpl = MISSION_TEMPLATES[i % MISSION_TEMPLATES.length];
    var tier = Math.floor(i / MISSION_TEMPLATES.length);
    var target = tpl.base + tpl.step * tier;
    return {
      i: i,
      stat: tpl.stat,
      scope: tpl.scope,
      target: target,
      text: tpl.text.replace("{n}", formatNumber(target)),
      reward: 40 + tier * 25,
    };
  }

  function rankFor(missionsDone) {
    return Math.min(MAX_RANK, 1 + Math.floor((missionsDone || 0) / MISSIONS_PER_RANK));
  }

  /* Daily ---------------------------------------------------------------- */

  var DAILY_TEMPLATES = [
    { stat: "stickers", values: [25, 40, 55], text: "Grab {n} stickers in one run" },
    { stat: "tricks", values: [6, 10, 15], text: "Land {n} tricks in one run" },
    { stat: "meters", values: [600, 900, 1300], text: "Ride {n} m in one run" },
    { stat: "grind", values: [3, 5, 8], text: "Grind for {n} seconds in one run" },
    { stat: "combo", values: [3, 4, 6], text: "Land a ×{n} combo" },
    { stat: "air", values: [6, 10, 15], text: "Spend {n} seconds in the air in one run" },
    { stat: "bonks", values: [2, 3, 5], text: "Bonk {n} obstacles in one run" },
  ];
  var DAILY_REWARDS = [
    { stickers: 60, xp: 40 },
    { stickers: 90, xp: 60 },
    { stickers: 140, xp: 100 },
  ];
  var DAILY_SWEEP = { stickers: 100, xp: 50 };
  var STREAK_REWARDS = [20, 30, 40, 50, 75, 100, 200];

  function dailyFor(key) {
    var r = rng(hashString("boardroom-daily:" + key));
    var pool = DAILY_TEMPLATES.slice();
    var a = pool.splice(Math.floor(r() * pool.length), 1)[0];
    var b = pool.splice(Math.floor(r() * pool.length), 1)[0];
    var dayNum = Math.floor(new Date(key + "T12:00:00Z").getTime() / 86400000);
    var world = WORLD_IDS[((dayNum % 3) + 3) % 3];
    var courseSeed = hashString("boardroom-course:" + key);
    var courseTarget = [3000, 4000, 5000][Math.floor(r() * 3)];
    return {
      date: key,
      course: { world: world, seed: courseSeed, target: courseTarget },
      list: [
        { id: 0, stat: a.stat, target: a.values[0], text: a.text.replace("{n}", formatNumber(a.values[0])), reward: DAILY_REWARDS[0] },
        { id: 1, stat: b.stat, target: b.values[1], text: b.text.replace("{n}", formatNumber(b.values[1])), reward: DAILY_REWARDS[1] },
        { id: 2, stat: "course", target: courseTarget, text: "Score " + formatNumber(courseTarget) + " on today's Daily Course", reward: DAILY_REWARDS[2] },
      ],
    };
  }

  /* Saves ---------------------------------------------------------------- */

  var TOTAL_KEYS = ["runs", "stickers", "tricks", "flips", "meters", "grind", "air", "bonks", "crashes", "dares", "daresWon", "gaps", "specials", "sessions"];
  var HANDLE_RE = /^[a-z0-9_]{3,15}$/;

  function normalizeHandle(h) {
    return String(h || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 15);
  }
  function cleanName(n) {
    return String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20);
  }
  function num(v, max) {
    var n = Math.floor(Number(v) || 0);
    if (!isFinite(n) || n < 0) n = 0;
    return max ? Math.min(n, max) : n;
  }

  function newSave(opts) {
    opts = opts || {};
    var rider = findById(RIDERS, opts.rider) && findById(RIDERS, opts.rider).starter ? opts.rider : "dex";
    var s = {
      v: SAVE_VERSION,
      handle: normalizeHandle(opts.handle),
      name: cleanName(opts.name) || normalizeHandle(opts.handle),
      rider: rider,
      deck: "stock",
      lastWorld: "skate",
      xp: 0,
      level: 1,
      stickers: 50,
      missionsDone: 0,
      missionNext: MISSION_SLOTS,
      missions: [],
      trail: "none",
      owned: { riders: ["dex", "juno"], decks: ["stock"], trails: ["none"] },
      best: { skate: 0, snow: 0, surf: 0 },
      totals: {},
      daily: { date: "", done: [false, false, false], courseBest: 0, sweep: false },
      streak: { last: "", count: 0 },
      disks: 1,
      disksOpened: 0,
      diskPity: 0,
      macs: 0,
      freezes: 0,
      session: {},
      created: Date.now(),
      updatedAt: Date.now(),
    };
    for (var i = 0; i < MISSION_SLOTS; i++) s.missions.push({ i: i, progress: 0 });
    TOTAL_KEYS.forEach(function (k) { s.totals[k] = 0; });
    WORLD_IDS.forEach(function (w) { s.session[w] = emptySession(); });
    return s;
  }

  function emptySession() {
    return { best: 0, goals: SESSION_GOALS.map(function () { return false; }) };
  }

  function normalizeSave(raw) {
    if (!raw || typeof raw !== "object") return null;
    var s = newSave({ handle: raw.handle, name: raw.name, rider: "dex" });
    s.xp = num(raw.xp, 1e9);
    s.level = levelForXp(s.xp);
    s.stickers = num(raw.stickers != null ? raw.stickers : raw.floppies, 1e8);
    s.missionsDone = num(raw.missionsDone, 1e6);
    s.missionNext = Math.max(MISSION_SLOTS, num(raw.missionNext, 1e6));
    if (Array.isArray(raw.missions) && raw.missions.length) {
      s.missions = raw.missions.slice(0, MISSION_SLOTS).map(function (m) {
        return { i: num(m && m.i, 1e6), progress: num(m && m.progress, 1e9) };
      });
      while (s.missions.length < MISSION_SLOTS) s.missions.push({ i: s.missionNext++, progress: 0 });
    }
    var owned = raw.owned || {};
    s.owned.riders = uniq(["dex", "juno"].concat(filterIds(owned.riders, RIDERS)));
    s.owned.decks = uniq(["stock"].concat(filterIds(owned.decks, DECKS)));
    s.owned.trails = uniq(["none"].concat(filterIds(owned.trails, TRAILS)));
    s.rider = s.owned.riders.indexOf(raw.rider) >= 0 ? raw.rider : "dex";
    s.lastWorld = WORLDS[raw.lastWorld] ? raw.lastWorld : "skate";
    s.deck = s.owned.decks.indexOf(raw.deck) >= 0 ? raw.deck : "stock";
    s.trail = s.owned.trails.indexOf(raw.trail) >= 0 ? raw.trail : "none";
    s.disks = raw.disks == null ? 1 : num(raw.disks, MAX_DISKS);
    s.disksOpened = num(raw.disksOpened, 1e6);
    s.diskPity = num(raw.diskPity, DISK_PITY);
    s.macs = num(raw.macs, 99);
    s.freezes = num(raw.freezes, 9);
    WORLD_IDS.forEach(function (w) {
      var rs = (raw.session && raw.session[w]) || {};
      s.session[w] = {
        best: num(rs.best, 1e8),
        goals: SESSION_GOALS.map(function (g, i) { return !!(rs.goals && rs.goals[i]); }),
      };
    });
    WORLD_IDS.forEach(function (w) { s.best[w] = num(raw.best && raw.best[w], 1e8); });
    TOTAL_KEYS.forEach(function (k) { s.totals[k] = num(raw.totals && raw.totals[k], 1e9); });
    if (raw.totals && raw.totals.stickers == null && raw.totals.floppies != null) s.totals.stickers = num(raw.totals.floppies, 1e9);
    var d = raw.daily || {};
    s.daily = {
      date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : "",
      done: [0, 1, 2].map(function (i) { return !!(d.done && d.done[i]); }),
      courseBest: num(d.courseBest, 1e8),
      sweep: !!d.sweep,
    };
    var st = raw.streak || {};
    s.streak = { last: /^\d{4}-\d{2}-\d{2}$/.test(st.last) ? st.last : "", count: num(st.count, 1e5) };
    s.created = num(raw.created) || Date.now();
    s.updatedAt = num(raw.updatedAt) || 0;
    return s;
  }

  function uniq(list) {
    var seen = {};
    return list.filter(function (x) {
      if (seen[x]) return false;
      seen[x] = true;
      return true;
    });
  }
  function filterIds(list, catalog) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (id) { return !!findById(catalog, id); });
  }

  /** Server and client saves meet here. Progress only goes up; the newer save picks the look. */
  function mergeSave(a, b) {
    a = normalizeSave(a);
    b = normalizeSave(b);
    if (!a) return b;
    if (!b) return a;
    var newer = b.updatedAt >= a.updatedAt ? b : a;
    var older = newer === a ? b : a;
    var out = JSON.parse(JSON.stringify(newer));
    out.xp = Math.max(a.xp, b.xp);
    out.level = levelForXp(out.xp);
    WORLD_IDS.forEach(function (w) { out.best[w] = Math.max(a.best[w], b.best[w]); });
    TOTAL_KEYS.forEach(function (k) { out.totals[k] = Math.max(a.totals[k], b.totals[k]); });
    out.owned.riders = uniq(newer.owned.riders.concat(older.owned.riders));
    out.owned.decks = uniq(newer.owned.decks.concat(older.owned.decks));
    out.owned.trails = uniq(newer.owned.trails.concat(older.owned.trails));
    if (older.disksOpened > newer.disksOpened) {
      out.disks = older.disks;
      out.disksOpened = older.disksOpened;
      out.diskPity = older.diskPity;
    }
    WORLD_IDS.forEach(function (w) {
      out.session[w].best = Math.max(a.session[w].best, b.session[w].best);
      out.session[w].goals = a.session[w].goals.map(function (g, i) { return g || b.session[w].goals[i]; });
    });
    if (older.missionsDone > newer.missionsDone) {
      out.missionsDone = older.missionsDone;
      out.missionNext = older.missionNext;
      out.missions = JSON.parse(JSON.stringify(older.missions));
    }
    if (older.daily.date === newer.daily.date) {
      out.daily.done = [0, 1, 2].map(function (i) { return a.daily.done[i] || b.daily.done[i]; });
      out.daily.courseBest = Math.max(a.daily.courseBest, b.daily.courseBest);
      out.daily.sweep = a.daily.sweep || b.daily.sweep;
    }
    out.created = Math.min(a.created, b.created);
    return out;
  }

  function rankOf(save) {
    return rankFor(save.missionsDone);
  }

  function unlockedWorlds(save) {
    return WORLD_IDS.filter(function (w) { return save.level >= WORLDS[w].unlock; });
  }

  function daysBetween(a, b) {
    return Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);
  }

  /** Daily rollover + streak. Returns { claimed, reward, froze } when today's login bonus pays out. */
  function openDay(save, key) {
    var out = { claimed: false, reward: 0, count: save.streak.count, froze: 0 };
    if (save.daily.date !== key) {
      save.daily = { date: key, done: [false, false, false], courseBest: 0, sweep: false };
    }
    if (save.streak.last !== key) {
      var missed = save.streak.last ? daysBetween(save.streak.last, key) - 1 : -1;
      if (missed > 0 && save.streak.count > 0 && save.freezes >= missed) {
        save.freezes -= missed;
        out.froze = missed;
        missed = 0;
      }
      save.streak.count = missed === 0 ? save.streak.count + 1 : 1;
      save.streak.last = key;
      out.reward = STREAK_REWARDS[(save.streak.count - 1) % STREAK_REWARDS.length];
      save.stickers += out.reward;
      out.claimed = true;
      out.count = save.streak.count;
      save.updatedAt = Date.now();
    }
    return out;
  }

  function emptyRun(world, opts) {
    opts = opts || {};
    return {
      world: world,
      daily: !!opts.daily,
      session: !!opts.session,
      seed: opts.seed >>> 0,
      gaps: 0,
      letters: 0,
      tape: 0,
      specials: 0,
      disksFound: 0,
      score: 0,
      meters: 0,
      stickers: 0,
      tricks: 0,
      flips: 0,
      grind: 0,
      air: 0,
      bonks: 0,
      combo: 0,
      clean: 0,
      crashes: 0,
      perfects: 0,
      fevers: 0,
      zone: 0,
      trickCounts: {},
    };
  }

  function missionValue(save, slot, run) {
    var m = missionAt(slot.i);
    if (m.scope === "total") return slot.progress + (m.stat === "runs" ? (run.finished ? 1 : 0) : num(run[m.stat]));
    return num(run[m.stat]);
  }

  function dailyValue(item, run) {
    if (item.stat === "course") return run.daily ? num(run.score) : 0;
    return num(run[item.stat]);
  }

  /** Live checks during a run, for the "complete!" toasts and the near-miss pills. */
  function liveGoals(save, run, key) {
    var out = [];
    save.missions.forEach(function (slot) {
      var m = missionAt(slot.i);
      var v = missionValue(save, slot, run);
      out.push({ id: "m" + slot.i, kind: "Mission", stat: m.stat, text: m.text, value: v, target: m.target, done: v >= m.target });
    });
    if (save.daily.date === key) {
      dailyFor(key).list.forEach(function (d) {
        if (save.daily.done[d.id]) return;
        if (d.stat === "course" && !run.daily) return;
        var v = dailyValue(d, run);
        out.push({ id: "d" + d.id, kind: "Daily", stat: d.stat, text: d.text, value: v, target: d.target, done: v >= d.target });
      });
    }
    if (run.session && save.session[run.world]) {
      var done = save.session[run.world].goals;
      sessionGoals(run.world).forEach(function (g) {
        if (done[g.i]) return;
        var v = num(run[g.stat]);
        out.push({ id: "s" + g.i, kind: "Goal", stat: g.stat, text: g.text, value: v, target: g.target, done: v >= g.target });
      });
    }
    return out;
  }

  function grantLevelUps(save, from, report) {
    for (var lv = from + 1; lv <= save.level; lv++) {
      var r = levelRewards(lv);
      save.stickers += r.stickers;
      r.riders.forEach(function (id) { if (save.owned.riders.indexOf(id) < 0) save.owned.riders.push(id); });
      r.decks.forEach(function (id) { if (save.owned.decks.indexOf(id) < 0) save.owned.decks.push(id); });
      r.trails.forEach(function (id) { if (save.owned.trails.indexOf(id) < 0) save.owned.trails.push(id); });
      if (r.disks) addDisks(save, r.disks, report, "Level " + lv);
      report.levelUps.push({ level: lv, stickers: r.stickers, riders: r.riders, decks: r.decks, trails: r.trails, worlds: r.worlds, disks: r.disks });
    }
  }

  function addXp(save, xp, report) {
    var before = save.level;
    save.xp += xp;
    save.level = levelForXp(save.xp);
    report.xp += xp;
    if (save.level > before) grantLevelUps(save, before, report);
  }

  /** Fold a finished run into the save. Pure apart from mutating `save`. */
  function applyRun(save, run, key) {
    run.finished = true;
    var report = {
      score: run.score,
      xp: 0,
      xpBefore: save.xp,
      stickers: run.stickers,
      levelBefore: save.level,
      levelUps: [],
      missions: [],
      dailies: [],
      sweep: false,
      rankBefore: rankOf(save),
      rankAfter: 0,
      newBest: false,
      disks: 0,
      diskWhy: [],
      goals: [],
      sessionBest: false,
      sessionDone: 0,
    };
    var w = run.world;
    if (run.session && save.session[w]) {
      var ss = save.session[w];
      if (run.score > ss.best) {
        report.sessionBest = ss.best > 0;
        ss.best = run.score;
      }
      sessionGoals(w).forEach(function (g) {
        if (ss.goals[g.i] || num(run[g.stat]) < g.target) return;
        ss.goals[g.i] = true;
        report.goals.push(g);
        save.stickers += SESSION_GOAL_REWARD;
        report.stickers += SESSION_GOAL_REWARD;
        addDisks(save, 1, report, g.text);
      });
      report.sessionDone = ss.goals.filter(Boolean).length;
      if (report.goals.length && report.sessionDone === SESSION_GOALS.length) addDisks(save, 2, report, WORLDS[w].name + " complete");
      save.totals.sessions += 1;
    } else if (WORLDS[w] && run.score > save.best[w]) {
      report.newBest = save.best[w] > 0;
      save.best[w] = run.score;
    }
    if (run.disksFound) addDisks(save, Math.min(3, num(run.disksFound)), report, "Found on the course");
    save.stickers += run.stickers;
    save.totals.runs += 1;
    save.totals.stickers += run.stickers;
    save.totals.tricks += run.tricks;
    save.totals.flips += run.flips;
    save.totals.meters += Math.floor(run.meters);
    save.totals.grind += Math.floor(run.grind);
    save.totals.air += Math.floor(run.air);
    save.totals.bonks += run.bonks;
    save.totals.crashes += run.crashes;
    save.totals.gaps += num(run.gaps);
    save.totals.specials += num(run.specials);

    addXp(save, Math.max(5, Math.floor(run.score / 20)), report);

    var slots = save.missions;
    for (var s = 0; s < slots.length; s++) {
      var slot = slots[s];
      var m = missionAt(slot.i);
      var val = missionValue(save, slot, run);
      if (val >= m.target) {
        report.missions.push(m);
        save.stickers += m.reward;
        report.stickers += m.reward;
        save.missionsDone += 1;
        slots[s] = { i: save.missionNext++, progress: 0 };
      } else if (m.scope === "total") {
        slot.progress = val;
      }
    }
    report.rankAfter = rankOf(save);
    if (report.rankAfter > report.rankBefore) addDisks(save, report.rankAfter - report.rankBefore, report, "Rank ×" + report.rankAfter);

    if (key) {
      if (save.daily.date !== key) save.daily = { date: key, done: [false, false, false], courseBest: 0, sweep: false };
      if (run.daily) save.daily.courseBest = Math.max(save.daily.courseBest, run.score);
      var daily = dailyFor(key);
      daily.list.forEach(function (d) {
        if (save.daily.done[d.id]) return;
        if (dailyValue(d, run) >= d.target) {
          save.daily.done[d.id] = true;
          save.stickers += d.reward.stickers;
          report.stickers += d.reward.stickers;
          report.dailies.push(d);
          addXp(save, d.reward.xp, report);
        }
      });
      if (!save.daily.sweep && save.daily.done.every(Boolean)) {
        save.daily.sweep = true;
        report.sweep = true;
        save.stickers += DAILY_SWEEP.stickers;
        report.stickers += DAILY_SWEEP.stickers;
        addXp(save, DAILY_SWEEP.xp, report);
        addDisks(save, 1, report, "Daily Sweep");
      }
    }
    save.updatedAt = Date.now();
    return report;
  }

  /** Locker purchase. Returns an error code or null. */
  function buy(save, kind, id) {
    var list = kind === "rider" ? RIDERS : DECKS;
    var item = findById(list, id);
    var owned = kind === "rider" ? save.owned.riders : save.owned.decks;
    if (!item) return "unknown";
    if (owned.indexOf(id) >= 0) return "owned";
    if (item.disk) return "disk";
    if (save.level < item.level) return "level";
    if (!item.price) return "reward";
    if (save.stickers < item.price) return "stickers";
    save.stickers -= item.price;
    owned.push(id);
    save.updatedAt = Date.now();
    return null;
  }

  function awardDare(save, won) {
    save.totals.dares += 1;
    var report = { xp: 0, levelUps: [], stickers: 0, disks: 0, diskWhy: [] };
    if (won) {
      save.totals.daresWon += 1;
      save.stickers += 75;
      report.stickers = 75;
      addXp(save, 60, report);
    } else {
      addXp(save, 15, report);
    }
    save.updatedAt = Date.now();
    return report;
  }

  /* Courses -------------------------------------------------------------- */

  var OBSTACLES = {
    skate: [
      { kind: "cone", w: 10, h: 14 },
      { kind: "hydrant", w: 12, h: 18 },
      { kind: "trash", w: 15, h: 22 },
      { kind: "barrier", w: 26, h: 15 },
    ],
    snow: [
      { kind: "rock", w: 20, h: 12 },
      { kind: "stump", w: 14, h: 14 },
      { kind: "snowman", w: 16, h: 26 },
      { kind: "flag", w: 8, h: 24 },
    ],
    surf: [
      { kind: "rock", w: 22, h: 14 },
      { kind: "buoy", w: 12, h: 20 },
      { kind: "fin", w: 18, h: 14 },
      { kind: "jelly", w: 14, h: 12 },
    ],
  };
  var RAILS = { skate: ["rail", "ledge"], snow: ["box", "rail"], surf: ["log", "log"] };
  var POWERS = ["shield", "magnet", "doubler"];
  var DISK_POWER_ODDS = 0.12;

  /** `opts.tape` hides a secret tape somewhere between 1,500 and 2,400 m (sessions). */
  function Course(world, seed, opts) {
    this.world = WORLDS[world] ? world : "skate";
    this.seed = seed >>> 0;
    this.r = rng(this.seed || 1);
    var r = this.r;
    this.p1 = r() * Math.PI * 2;
    this.p2 = r() * Math.PI * 2;
    this.ramps = [];
    this.rails = [];
    this.obstacles = [];
    this.stickers = [];
    this.birds = [];
    this.powers = [];
    this.letters = [];
    this.word = WORDS[this.world];
    this.letterNext = 0;
    this.tape = null;
    this.tapeAt = opts && opts.tape ? 15000 + rng(this.seed ^ 0x7a9e)() * 9000 : -1;
    this.end = 520;
    this.count = 0;
  }

  Course.prototype.base = function (x) {
    if (this.world === "snow") return -0.26 * x + 36 * Math.sin(x / 210 + this.p1) + 16 * Math.sin(x / 84 + this.p2);
    if (this.world === "surf") return 26 * Math.sin(x / 108 + this.p1) + 11 * Math.sin(x / 46 + this.p2);
    return 0;
  };

  Course.prototype.rampAt = function (x) {
    var list = this.ramps;
    for (var i = list.length - 1; i >= 0; i--) {
      var rp = list[i];
      if (rp.x > x) continue;
      if (x < rp.x + rp.w) return rp;
      if (rp.x + rp.w < x - 400) break;
    }
    return null;
  };

  Course.prototype.ground = function (x) {
    var g = this.base(x);
    var rp = this.rampAt(x);
    if (rp) {
      var t = (x - rp.x) / rp.w;
      g += rp.h * t * t;
    }
    return g;
  };

  Course.prototype.slope = function (x) {
    return (this.ground(x + 1) - this.ground(x - 1)) / 2;
  };

  Course.prototype.ensure = function (x) {
    var guard = 0;
    while (this.end < x && guard++ < 200) this.segment();
  };

  /** Drop everything that is well behind the rider. */
  Course.prototype.prune = function (x) {
    var cut = x - 500;
    function keep(list, right) {
      var n = 0;
      while (n < list.length && right(list[n]) < cut) n++;
      if (n) list.splice(0, n);
    }
    keep(this.ramps, function (o) { return o.x + o.w; });
    keep(this.rails, function (o) { return o.x + o.w; });
    keep(this.obstacles, function (o) { return o.x + o.w; });
    keep(this.stickers, function (o) { return o.x; });
    this.birds = this.birds.filter(function (b) { return b.x > cut; });
    keep(this.powers, function (o) { return o.x; });
    keep(this.letters, function (o) { return o.x; });
  };

  Course.prototype.addSticker = function (x, dy) {
    this.stickers.push({ x: x, dy: dy, got: false });
  };

  Course.prototype.arc = function (x0, x1, peak, n) {
    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0.5 : i / (n - 1);
      this.addSticker(x0 + (x1 - x0) * t, 12 + peak * 4 * t * (1 - t));
    }
  };

  Course.prototype.segment = function () {
    var r = this.r;
    var x = this.end;
    var w = this.world;
    var diff = Math.min(1, x / 14000);
    var late = Math.max(0, Math.min(1, (x - 14000) / 36000));
    var len = 420 - diff * 70 - late * 40 + r() * 160;
    var roll = r();
    this.count++;
    /* Intro: stickers, a rail, one cone, then a low bird and a second cone.
       After that the first kilometre trades some empty lines for birds. */
    if (this.count <= 1) roll = 0.05;
    else if (this.count === 2) roll = 0.7;
    else if (this.count === 3) roll = 0.1;
    else if (this.count === 4) roll = 0.88;
    else if (this.count === 5) roll = 0.22;
    else if (this.count > 5 && x < 6500 && roll < 0.1) roll = 0.88;

    if (roll < 0.16) {
      var n = 5 + Math.floor(r() * 4);
      for (var i = 0; i < n; i++) this.addSticker(x + 60 + i * 22, 10);
    } else if (roll < 0.44) {
      var ob = OBSTACLES[w][Math.floor(r() * OBSTACLES[w].length)];
      var ox = x + len * 0.45;
      this.obstacles.push({ kind: ob.kind, x: ox, w: ob.w, h: ob.h, hit: false });
      this.arc(ox - 70, ox + ob.w + 70, 50 + ob.h, 5);
      var pairChance = diff < 0.5 ? 0.72 : 0.45 + late * 0.35;
      if (diff > 0.18 && r() < pairChance) {
        var ob2 = OBSTACLES[w][Math.floor(r() * OBSTACLES[w].length)];
        var gap = (diff < 0.5 ? 150 : 55) + r() * 40;
        var ox2 = ox + ob.w + gap;
        this.obstacles.push({ kind: ob2.kind, x: ox2, w: ob2.w, h: ob2.h, hit: false });
        len += diff < 0.5 ? 30 : 60;
        if (late > 0.2 && r() < late * 0.6) {
          var ob4 = OBSTACLES[w][Math.floor(r() * OBSTACLES[w].length)];
          this.obstacles.push({ kind: ob4.kind, x: ox2 + ob2.w + 55 + r() * 30, w: ob4.w, h: ob4.h, hit: false });
          len += 70;
        }
      }
    } else if (roll < 0.64) {
      var kinds = RAILS[w];
      var rw = 150 + Math.floor(r() * (140 + diff * 120));
      var rx = x + 90;
      var rh = w === "surf" ? 12 : 18 + Math.floor(r() * 8);
      this.rails.push({ kind: kinds[Math.floor(r() * kinds.length)], x: rx, w: rw, h: rh });
      for (var fx = rx + 20; fx < rx + rw - 10; fx += 26) this.addSticker(fx, rh + 12);
      len = Math.max(len, rw + 200);
    } else if (roll < 0.84) {
      var kw = w === "surf" ? 96 + Math.floor(r() * 36) : 70 + Math.floor(r() * 30);
      var kh = w === "surf" ? 54 + Math.floor(r() * 22) : w === "snow" ? 40 + Math.floor(r() * 18) : 30 + Math.floor(r() * 16);
      var kx = x + 70;
      this.ramps.push({ kind: w === "surf" ? "lip" : "kicker", x: kx, w: kw, h: kh });
      if (diff > 0.25 && r() < 0.5) {
        var ob3 = OBSTACLES[w][Math.floor(r() * OBSTACLES[w].length)];
        this.obstacles.push({ kind: ob3.kind, x: kx + kw + 90 + r() * 50, w: ob3.w, h: ob3.h, hit: false });
      }
      this.arc(kx + kw + 20, kx + kw + 220, 70 + kh, 6);
      len = Math.max(len, kw + 320);
    } else if (roll < 0.93) {
      var bx = x + len * 0.55;
      var teach = this.count === 4;
      /* Low birds sit just over a grounded rider: jumping hits them, cruising doesn't.
         High birds are a held jump. The first bird is always the low lesson. */
      var dy = teach ? 38 : (x < 8000 && r() < 0.62 ? 36 + r() * 8 : 74 + r() * 20 - late * 8);
      this.birds.push({ x: bx, dy: dy, vx: -(teach ? 28 : 30 + late * 30 + r() * 30), phase: r() * 6, hit: false });
      for (var j = 0; j < 4; j++) this.addSticker(bx - 40 + j * 24, 10);
    } else {
      var px = x + len * 0.5;
      var kind = r() < DISK_POWER_ODDS ? "disk" : POWERS[Math.floor(r() * POWERS.length)];
      this.powers.push({ kind: kind, x: px, dy: 46, got: false });
      this.arc(px - 80, px - 20, 30, 3);
    }
    var mid = x + len * 0.5;
    var birdy = roll >= 0.84 && roll < 0.93;
    if (!birdy && this.letterNext < this.word.length && mid > LETTER_START + this.letterNext * LETTER_GAP) {
      this.letters.push({ ch: this.word.charAt(this.letterNext), i: this.letterNext, x: mid, dy: LETTER_DY, got: false });
      this.letterNext++;
    } else if (!birdy && this.tapeAt > 0 && !this.tape && mid > this.tapeAt) {
      this.tape = { x: mid, dy: TAPE_DY, got: false };
    }
    this.end = x + len;
  };

  return {
    SAVE_VERSION: SAVE_VERSION,
    WORLDS: WORLDS,
    WORLD_IDS: WORLD_IDS,
    TRICKS: TRICKS,
    SPECIALS: SPECIALS,
    SPECIAL_WINDOW: SPECIAL_WINDOW,
    specialFor: specialFor,
    gapsFor: gapsFor,
    WORDS: WORDS,
    SESSION_TIME: SESSION_TIME,
    SESSION_GOALS: SESSION_GOALS,
    sessionSeed: sessionSeed,
    sessionGoals: sessionGoals,
    TRAILS: TRAILS,
    DISK_TIERS: DISK_TIERS,
    DISK_PITY: DISK_PITY,
    openDisk: openDisk,
    diskPityLeft: diskPityLeft,
    RIDERS: RIDERS,
    DECKS: DECKS,
    MISSION_SLOTS: MISSION_SLOTS,
    MISSIONS_PER_RANK: MISSIONS_PER_RANK,
    STREAK_REWARDS: STREAK_REWARDS,
    DAILY_SWEEP: DAILY_SWEEP,
    HANDLE_RE: HANDLE_RE,
    OBSTACLES: OBSTACLES,
    hashString: hashString,
    rng: rng,
    dayKey: dayKey,
    prevDayKey: prevDayKey,
    trickPoints: trickPoints,
    LAND: LAND,
    MANUAL_MAX: MANUAL_MAX,
    LINK_WINDOW: LINK_WINDOW,
    FEVER_NEED: FEVER_NEED,
    FEVER_TIME: FEVER_TIME,
    ZONE_M: ZONE_M,
    landGrade: landGrade,
    zoneFor: zoneFor,
    zoneName: zoneName,
    speedFor: speedFor,
    cruiseMul: cruiseMul,
    rankCounts: rankCounts,
    weekKey: weekKey,
    nextUnlock: nextUnlock,
    xpForLevel: xpForLevel,
    levelForXp: levelForXp,
    levelRewards: levelRewards,
    findById: findById,
    missionAt: missionAt,
    rankFor: rankFor,
    rankOf: rankOf,
    dailyFor: dailyFor,
    normalizeHandle: normalizeHandle,
    cleanName: cleanName,
    newSave: newSave,
    normalizeSave: normalizeSave,
    mergeSave: mergeSave,
    unlockedWorlds: unlockedWorlds,
    openDay: openDay,
    emptyRun: emptyRun,
    liveGoals: liveGoals,
    applyRun: applyRun,
    buy: buy,
    awardDare: awardDare,
    formatNumber: formatNumber,
    Course: Course,
  };
});
