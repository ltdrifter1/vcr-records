/* Boardroom — a Club Copy desk accessory. Skate, snow, surf.
   Rules and saves live in boardroom-core.js; this file plays, draws and talks to /api/boardroom. */
(function () {
  "use strict";

  function shuffle(list) {
    var i, j, tmp;
    for (i = list.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function collectTracks(catalog, preferFile) {
    var out = [];
    var releases = (catalog && catalog.releases) || [];
    var i, j;
    for (i = 0; i < releases.length; i++) {
      var rel = releases[i];
      if (!rel || !rel.page || String(rel.page).charAt(0) !== "/") continue;
      var tracks = rel.tracks || [];
      for (j = 0; j < tracks.length; j++) {
        var t = tracks[j];
        if (!t) continue;
        var preview = t.preview ? (String(t.preview).charAt(0) === "/" ? String(t.preview) : "/" + t.preview) : "";
        var stream = t.bandcampTrackId
          ? "/api/bandcamp-stream?r=" + encodeURIComponent(rel.id) + "&t=" + encodeURIComponent(t.id) + "&pipe=1"
          : "";
        if (!stream && !preview) continue;
        out.push({ key: rel.id + ":" + t.id, preview: preview, src: preferFile && preview ? preview : stream || preview });
      }
    }
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { shuffle: shuffle, collectTracks: collectTracks };
  }
  if (typeof document === "undefined") return;

  var C = window.BoardroomCore;
  var canvas = document.getElementById("brdCanvas");
  if (!C || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var screenEl = document.getElementById("brdScreen");
  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var $ = function (id) { return document.getElementById(id); };
  var hud = {
    score: $("brdScore"), mult: $("brdMult"), flop: $("brdFlop"), dist: $("brdDist"),
    lives: $("brdLives"), goal: $("brdGoal"), sound: $("brdSound"), pause: $("brdPause"),
  };
  var dlg = $("brdDlg");
  var dlgTitle = $("brdDlgTitle");
  var dlgBody = $("brdDlgBody");
  var toasts = $("brdToasts");
  var hint = $("brdHint");

  var SAVE_KEY = "boardroom.save";
  var KEY_KEY = "boardroom.key";
  var SOUND_KEY = "boardroom.sound";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var fmt = C.formatNumber;

  /* Save + network -------------------------------------------------------- */

  var save = null;
  var saveKey = "";
  var online = null;
  var buddiesCache = null;
  var inboxCache = null;

  function loadLocal() {
    try { save = C.normalizeSave(JSON.parse(localStorage.getItem(SAVE_KEY) || "null")); } catch (e) { save = null; }
    try { saveKey = localStorage.getItem(KEY_KEY) || ""; } catch (e) { saveKey = ""; }
    if (save && !save.handle) save = null;
  }
  function storeLocal() {
    if (!save) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  function setKey(k) {
    saveKey = k || "";
    try {
      if (saveKey) localStorage.setItem(KEY_KEY, saveKey);
      else localStorage.removeItem(KEY_KEY);
    } catch (e) {}
  }

  function api(action, body) {
    var payload = Object.assign({ action: action }, body || {});
    var headers = { "Content-Type": "application/json" };
    if (saveKey) headers.Authorization = "Bearer " + saveKey;
    return fetch("/api/boardroom", { method: "POST", headers: headers, body: JSON.stringify(payload) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.status === 503 || res.status === 404 || res.status === 405) online = false;
          else online = true;
          if (!res.ok) return { ok: false, status: res.status, code: data.code || "ERROR", error: data.error || "Something went wrong." };
          return { ok: true, data: data };
        });
      })
      .catch(function () {
        online = false;
        return { ok: false, status: 0, code: "OFFLINE", error: "Can't reach the server." };
      });
  }

  var syncTimer = 0;
  function persist(soon) {
    if (!save) return;
    save.updatedAt = Date.now();
    storeLocal();
    if (!saveKey) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, soon ? 50 : 1500);
  }
  function syncNow() {
    if (!saveKey || !save) return Promise.resolve(null);
    return api("sync", { save: save }).then(function (r) {
      if (r.ok && r.data.save) {
        var name = save.name;
        save = C.normalizeSave(r.data.save);
        if (!save.name) save.name = name;
        storeLocal();
        paintHud(true);
      } else if (r.status === 401) {
        setKey("");
      }
      return r;
    });
  }

  function goOnline(handle) {
    return api("register", { handle: handle, name: save.name, save: save }).then(function (r) {
      if (r.ok) {
        setKey(r.data.key);
        save = C.normalizeSave(r.data.save);
        storeLocal();
      }
      return r;
    });
  }

  /* Sound --------------------------------------------------------------- */

  var soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "0"; } catch (e) {}
  var actx = null;
  function sfx(freq, dur, type, vol, slideTo, delay) {
    if (!soundOn) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === "suspended") actx.resume();
      var o = actx.createOscillator();
      var g = actx.createGain();
      var now = actx.currentTime + (delay || 0);
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, now);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(vol || 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g);
      g.connect(actx.destination);
      o.start(now);
      o.stop(now + dur + 0.02);
    } catch (e) {}
  }
  function chime(notes, step, type) {
    notes.forEach(function (n, i) { sfx(n, 0.12, type || "square", 0.045, 0, i * (step || 0.07)); });
  }

  var bed = [];
  var bedAt = 0;
  var bedErrs = 0;
  var bedFile = false;
  var bedWanted = false;
  var bedAudio = null;
  function localHost() {
    var host = "";
    try { host = window.location.hostname || ""; } catch (e) {}
    return host === "localhost" || host === "127.0.0.1";
  }
  function bedPlay() {
    if (!bedAudio) return;
    var p = bedAudio.play();
    if (p && p.catch) p.catch(function () {});
  }
  function bedLoad() {
    var tr = bed[bedAt];
    if (!tr || !bedAudio) return;
    bedFile = false;
    bedAudio.src = tr.src;
    bedPlay();
  }
  function bedNext() {
    bedAt += 1;
    if (bedAt >= bed.length) {
      var lastTr = bed[bed.length - 1];
      shuffle(bed);
      if (bed.length > 1 && bed[0] === lastTr) bed.push(bed.shift());
      bedAt = 0;
    }
    bedLoad();
  }
  function bedOn() {
    bedWanted = true;
    if (!soundOn || !bed.length) return;
    try { if (window.VCRPlayer && window.VCRPlayer.pause) window.VCRPlayer.pause(); } catch (e) {}
    if (!bedAudio) {
      bedAudio = new Audio();
      bedAudio.volume = 0.45;
      bedAudio.setAttribute("playsinline", "");
      bedAudio.addEventListener("ended", bedNext);
      bedAudio.addEventListener("playing", function () { bedErrs = 0; });
      bedAudio.addEventListener("error", function () {
        var tr = bed[bedAt];
        if (tr && !bedFile && tr.preview && String(bedAudio.src).indexOf(tr.preview) < 0) {
          bedFile = true;
          bedAudio.src = tr.preview;
          bedPlay();
          return;
        }
        bedErrs += 1;
        if (bedErrs < bed.length) bedNext();
      });
      bedLoad();
    } else if (bedAudio.paused) bedPlay();
  }
  function bedOff() { if (bedAudio) bedAudio.pause(); }
  fetch("/data/catalog.json")
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (catalog) {
      bed = shuffle(collectTracks(catalog, localHost()));
      if (bedWanted) bedOn();
    })
    .catch(function () {});

  function paintSound() { hud.sound.setAttribute("aria-pressed", soundOn ? "true" : "false"); }
  paintSound();
  hud.sound.addEventListener("click", function () {
    soundOn = !soundOn;
    try { localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0"); } catch (e) {}
    paintSound();
    if (soundOn) { if (bedWanted) bedOn(); } else bedOff();
    hud.sound.blur();
  });

  /* Run state ------------------------------------------------------------ */

  var G = 1150;
  var JUMP = 410;
  var state = "menu";
  var course = null;
  var run = null;
  var mode = { kind: "free", dare: null, dareTo: "" };
  var clock = 0;
  var runTime = 0;
  var rider = null;
  var cam = { x: 0, y: 0 };
  var parts = [];
  var pops = [];
  var flash = 0;
  var shake = 0;
  var keys = {};
  var jumpHeld = false;
  var ghost = null;
  var ghostRec = [];
  var ghostAt = 0;
  var goalsSeen = {};
  var goalCheck = 0;
  var deadAt = 0;
  var lastReport = null;
  var lastRun = null;

  var GRIND_NAMES = { rail: "50-50", ledge: "Nosegrind", box: "Boardslide", log: "Log Ride" };
  var STRIPES = ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"];

  function speedFor(meters) {
    return 210 + 270 * (1 - Math.exp(-meters / 1300));
  }

  function newRider() {
    return {
      x: 60, y: 0, vy: 0, v: 210, grounded: true, grind: null, air: 0,
      trick: null, queued: null, combo: null, land: 0, stun: 0, invuln: 0,
      lives: 3, shield: false, magnet: 0, doubler: 0, crouch: 0, bailSpin: 0,
      board: null, prevY: 0, prevX: 0, clean: 0, armPhase: 0,
    };
  }

  function startRun(kind, opts) {
    opts = opts || {};
    var world = opts.world || "skate";
    var seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 4294967296) >>> 0;
    mode = { kind: kind, dare: opts.dare || null, dareTo: opts.dareTo || "" };
    course = new C.Course(world, seed);
    run = C.emptyRun(world, { daily: kind === "daily", seed: seed });
    rider = newRider();
    rider.y = course.ground(rider.x);
    cam.x = rider.x - view.w * view.lead;
    cam.y = rider.y;
    parts = [];
    pops = [];
    flash = 0;
    shake = 0;
    runTime = 0;
    ghostRec = [];
    ghostAt = 0;
    goalsSeen = {};
    ghost = opts.dare && opts.dare.ghost && opts.dare.ghost.length ? opts.dare.ghost : null;
    if (save) C.liveGoals(save, run, C.dayKey()).forEach(function (g) { if (g.done) goalsSeen[g.id] = true; });
    state = "play";
    hideDialog();
    bedOn();
    chime([523, 784], 0.07);
    paintHud(true);
    if (hud.goal) {
      var target = mode.dare ? mode.dare.score : mode.kind === "daily" ? C.dailyFor(C.dayKey()).course.target : 0;
      hud.goal.hidden = !target;
      hud.goal.textContent = target ? (mode.dare ? "Beat @" + mode.dare.from + ": " : "Target ") + fmt(target) : "";
    }
    showHint();
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
  }

  function showHint() {
    if (!hint) return;
    var coarse = false;
    try { coarse = window.matchMedia("(pointer: coarse)").matches; } catch (e) {}
    var t = C.TRICKS[run.world];
    hint.innerHTML = coarse
      ? "Tap to jump · swipe in the air for tricks · land on rails to grind"
      : "<b>Space</b> jump (hold = higher) · in the air: <b>←</b> " + esc(t.left.name) + " <b>→</b> " + esc(t.right.name) + " <b>↑</b> " + esc(t.up.name) + " <b>↓</b> " + esc(t.down.name) + " · jump onto rails to grind";
    hint.hidden = false;
    hint.classList.remove("is-out");
    clearTimeout(showHint.t);
    showHint.t = setTimeout(function () { hint.classList.add("is-out"); }, 4200);
  }

  function mult() {
    return (save ? C.rankOf(save) : 1) * (rider && rider.doubler > 0 ? 2 : 1);
  }

  function pop(x, y, text, color, big) {
    pops.push({ x: x, y: y, text: text, color: color || "#fff", life: big ? 1.2 : 0.8, max: big ? 1.2 : 0.8, big: !!big, world: true });
    if (pops.length > 14) pops.shift();
  }
  function banner(text, color) {
    pops.push({ x: 0, y: 0, text: text, color: color || "#fff", life: 1.3, max: 1.3, big: true, world: false });
  }

  function burst(x, y, colors, n, power) {
    if (reduce) n = Math.min(n, 6);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 40 + Math.random() * (power || 160);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 60, life: 0.3 + Math.random() * 0.5, max: 0.8, color: colors[i % colors.length] });
    }
    if (parts.length > 300) parts.splice(0, parts.length - 300);
  }

  function jump() {
    if (state !== "play" || !rider || rider.stun > 0) return;
    if (rider.grounded || rider.grind) {
      var sl = rider.grind ? course.slope(rider.x) : course.slope(rider.x);
      rider.vy = Math.max(0, sl * rider.v) + JUMP;
      if (rider.grind) endGrind();
      rider.grounded = false;
      rider.air = 0;
      rider.land = 0;
      sfx(330, 0.07, "square", 0.035, 520);
    }
  }

  function trick(dir) {
    if (state !== "play" || !rider || rider.stun > 0) return;
    if (rider.grounded || rider.grind) {
      if (dir === "up") jump();
      return;
    }
    if (rider.trick) {
      if (!rider.queued) rider.queued = dir;
      return;
    }
    beginTrick(dir);
  }

  function beginTrick(dir) {
    var def = C.TRICKS[run.world][dir];
    rider.trick = { dir: dir, def: def, p: 0 };
    sfx(600 + Math.random() * 200, 0.05, "triangle", 0.03);
  }

  function openCombo() {
    if (!rider.combo) rider.combo = { pot: 0, n: 0, names: [], counts: {} };
    return rider.combo;
  }

  function finishTrick() {
    var tr = rider.trick;
    rider.trick = null;
    var cb = openCombo();
    var before = cb.counts[tr.def.name] || 0;
    cb.counts[tr.def.name] = before + 1;
    cb.pot += C.trickPoints(tr.def.pts, before);
    cb.n += 1;
    cb.names.push(tr.def.name);
    run.tricks += 1;
    if (tr.dir === "left" || tr.dir === "right") run.flips += 1;
    run.trickCounts[tr.def.name] = (run.trickCounts[tr.def.name] || 0) + 1;
    sfx(880, 0.06, "square", 0.03, 1320);
    if (rider.queued) {
      var q = rider.queued;
      rider.queued = null;
      beginTrick(q);
    }
  }

  function bankCombo() {
    var cb = rider.combo;
    rider.combo = null;
    if (!cb || !cb.pot) return;
    var pts = Math.round(cb.pot * cb.n * mult());
    run.score += pts;
    run.combo = Math.max(run.combo, cb.n);
    pop(rider.x, rider.y + 52, "+" + fmt(pts), cb.n >= 3 ? "#ffe14a" : "#7CFF6B", cb.n >= 3);
    if (cb.n >= 4) {
      banner(cb.n >= 6 ? "SICK!" : "RADICAL!", "#ff2bd6");
      flash = 0.2;
    }
    chime(cb.n >= 3 ? [659, 880, 1175] : [659, 988], 0.05);
  }

  function startGrind(rail) {
    rider.grind = rail;
    rider.grounded = false;
    var cb = openCombo();
    var name = GRIND_NAMES[rail.kind] || "Grind";
    var before = cb.counts[name] || 0;
    cb.counts[name] = before + 1;
    cb.n += 1;
    cb.names.push(name);
    cb.pot += C.trickPoints(60, before);
    sfx(180, 0.12, "sawtooth", 0.025);
  }
  function endGrind() {
    rider.grind = null;
  }

  function crash(reason) {
    if (rider.invuln > 0 || rider.stun > 0) return;
    if (rider.shield) {
      rider.shield = false;
      rider.invuln = 1;
      shake = 0.5;
      flash = 0.4;
      pop(rider.x, rider.y + 50, "SAVED", "#3dfff2", true);
      sfx(220, 0.25, "square", 0.05, 90);
      return;
    }
    rider.lives -= 1;
    run.crashes += 1;
    rider.combo = null;
    rider.trick = null;
    rider.queued = null;
    rider.grind = null;
    rider.clean = 0;
    rider.stun = 0.9;
    rider.bailSpin = 0;
    rider.board = { x: rider.x, y: rider.y + 4, vx: rider.v * 0.6, vy: 260, spin: 0 };
    rider.vy = Math.max(rider.vy, 180);
    rider.grounded = false;
    rider.v *= 0.35;
    shake = 1;
    flash = 0.5;
    burst(rider.x, rider.y + 12, ["#fff", "#ffe14a", "#ff2bd6", "#3dfff2"], 26, 220);
    pop(rider.x, rider.y + 56, reason || "BAIL", "#ff5252", true);
    sfx(150, 0.45, "sawtooth", 0.07, 40);
    paintHud(true);
    if (rider.lives <= 0) {
      state = "over";
      deadAt = clock;
    }
  }

  function land() {
    var airTime = rider.air;
    rider.grounded = true;
    if (rider.trick) {
      if (rider.trick.p >= 0.72) finishTrick();
      else {
        crash("BAILED");
        return;
      }
    }
    rider.queued = null;
    if (airTime > 0.3) {
      rider.clean += 1;
      run.clean = Math.max(run.clean, rider.clean);
      burst(rider.x, rider.y, run.world === "snow" ? ["#fff", "#cfe3ff"] : run.world === "surf" ? ["#fff", "#9fe8ff"] : ["#ccc", "#999"], 6, 90);
      sfx(120, 0.06, "square", 0.03);
    }
    if (rider.combo) rider.land = 0.55;
  }

  function collect(x, y, kind) {
    if (kind === "floppy") {
      run.floppies += 1;
      run.score += 10 * mult();
      burst(x, y, ["#3dfff2", "#fff"], 4, 80);
      sfx(1200 + (run.floppies % 5) * 120, 0.05, "square", 0.025);
      return;
    }
    if (kind === "shield") {
      rider.shield = true;
      pop(x, y + 20, "HAPPY MAC", "#7CFF6B", true);
    } else if (kind === "magnet") {
      rider.magnet = 10;
      pop(x, y + 20, "MAGNET", "#ff5252", true);
    } else if (kind === "doubler") {
      rider.doubler = 9;
      pop(x, y + 20, "RAM DOUBLER ×2", "#ffe14a", true);
    }
    chime([784, 988, 1319], 0.05, "triangle");
    burst(x, y, STRIPES, 16, 160);
  }

  function update(dt) {
    runTime += dt;
    var r = rider;
    r.prevX = r.x;
    r.prevY = r.y;
    if (r.invuln > 0) r.invuln -= dt;
    if (r.magnet > 0) r.magnet -= dt;
    if (r.doubler > 0) r.doubler -= dt;

    var target = speedFor(run.meters);
    if (r.stun > 0) {
      r.stun -= dt;
      r.bailSpin += dt * 9;
      if (r.stun <= 0 && state === "play") {
        r.invuln = 1.4;
        r.board = null;
      }
    }
    r.v += (target - r.v) * Math.min(1, dt * (r.stun > 0 ? 0.5 : 0.8));
    if (r.grind) r.v = Math.max(r.v, target * 0.95);

    var nx = r.x + r.v * dt;
    course.ensure(nx + view.w + 200);

    if (r.grind) {
      r.x = nx;
      if (r.x > r.grind.x + r.grind.w) {
        r.vy = course.slope(r.x) * r.v;
        endGrind();
        r.air = 0;
      } else {
        r.y = course.ground(r.x) + r.grind.h;
        r.vy = course.slope(r.x) * r.v;
        run.grind += dt;
        rider.combo.pot += 60 * dt;
        if (Math.random() < 0.5) parts.push({ x: r.x - 4, y: r.y, vx: -60 - Math.random() * 60, vy: 40 + Math.random() * 60, life: 0.25, max: 0.3, color: Math.random() < 0.5 ? "#ffe14a" : "#fff" });
      }
    } else if (r.grounded) {
      var ball = r.y + r.vy * dt - 0.5 * G * dt * dt;
      r.x = nx;
      var g = course.ground(r.x);
      if (g < ball - 0.6 && r.stun <= 0) {
        r.grounded = false;
        r.y = ball;
        r.vy -= G * dt;
        r.air = 0;
      } else {
        r.y = g;
        r.vy = course.slope(r.x) * r.v;
      }
      if (r.land > 0) {
        r.land -= dt;
        if (r.land <= 0) bankCombo();
      }
    } else {
      r.x = nx;
      var grav = jumpHeld && r.vy > 0 && r.stun <= 0 ? G * 0.52 : G;
      r.vy -= grav * dt;
      r.y += r.vy * dt;
      r.air += dt;
      if (r.stun <= 0) run.air += dt;
      if (r.trick) {
        r.trick.p += dt / r.trick.def.dur;
        if (r.trick.p >= 1) finishTrick();
      }
      if (r.vy <= 0 && r.stun <= 0) {
        for (var k = 0; k < course.rails.length; k++) {
          var rl = course.rails[k];
          if (r.x < rl.x || r.x > rl.x + rl.w) continue;
          var top = course.ground(r.x) + rl.h;
          if (r.prevY >= top - 2 && r.y <= top) {
            r.y = top;
            if (r.trick) {
              if (r.trick.p >= 0.72) finishTrick();
              else { crash("BAILED"); break; }
            }
            startGrind(rl);
            break;
          }
        }
      }
      var gy = course.ground(r.x);
      if (!r.grind && r.y <= gy) {
        r.y = gy;
        r.vy = course.slope(r.x) * r.v;
        if (r.stun > 0) r.grounded = true;
        else land();
      }
    }

    if (r.board) {
      r.board.vy -= G * dt;
      r.board.x += r.board.vx * dt;
      r.board.y += r.board.vy * dt;
      r.board.spin += dt * 14;
      var bg = course.ground(r.board.x);
      if (r.board.y < bg) { r.board.y = bg; r.board.vy = Math.abs(r.board.vy) * 0.35; r.board.vx *= 0.7; }
    }

    if (state === "play" && r.stun <= 0 && r.invuln <= 0) collide();
    collectItems(dt);

    var moved = r.x - r.prevX;
    run.meters += moved / 10;
    run.score += (moved / 10) * mult();

    var desired = course.ground(r.x);
    var lift = r.y - desired - view.h * 0.42;
    if (lift > 0) desired += lift;
    cam.y += (desired - cam.y) * Math.min(1, dt * 7);
    cam.x = r.x - view.w * view.lead;

    if (course.birds.length) {
      for (var b = 0; b < course.birds.length; b++) course.birds[b].x += course.birds[b].vx * dt;
    }
    course.prune(cam.x);

    ghostAt += dt;
    if (ghostAt >= 0.1 && ghostRec.length < 9000) {
      ghostAt -= 0.1;
      var code = r.stun > 0 ? 4 : r.grind ? 3 : r.trick ? 2 : r.grounded ? 0 : 1;
      ghostRec.push(Math.round(r.x), Math.round(r.y), code);
    }

    goalCheck -= dt;
    if (goalCheck <= 0 && save) {
      goalCheck = 0.4;
      C.liveGoals(save, run, C.dayKey()).forEach(function (g2) {
        if (g2.done && !goalsSeen[g2.id]) {
          goalsSeen[g2.id] = true;
          toast(g2.kind + " complete", g2.text);
          chime([523, 659, 784, 1047], 0.06, "triangle");
        }
      });
    }
  }

  function collide() {
    var r = rider;
    var i;
    for (i = 0; i < course.obstacles.length; i++) {
      var o = course.obstacles[i];
      if (o.x > r.x + 6) break;
      if (o.hit || o.x + o.w < r.x - 6) continue;
      var top = course.ground(o.x + o.w / 2) + o.h;
      if (r.y >= top - 2) continue;
      if (!r.grounded && !r.grind && r.vy < 0 && r.prevY >= top - 3) {
        o.hit = true;
        r.y = top;
        r.vy = 360;
        r.air = 0;
        run.bonks += 1;
        var cb = openCombo();
        cb.pot += 50;
        cb.n += 1;
        cb.names.push("Bonk");
        pop(o.x, top + 20, "BONK!", "#ffe14a");
        sfx(240, 0.08, "square", 0.05, 480);
        continue;
      }
      o.hit = true;
      crash("WIPEOUT");
      return;
    }
    if (!r.grind) {
      for (i = 0; i < course.rails.length; i++) {
        var rl = course.rails[i];
        if (r.prevX < rl.x && r.x >= rl.x) {
          var rt = course.ground(rl.x) + rl.h;
          if (r.y < rt - 3) { crash("SLAMMED"); return; }
        }
      }
    }
    for (i = 0; i < course.birds.length; i++) {
      var b = course.birds[i];
      if (b.hit) continue;
      var by = course.ground(b.x) + b.dy;
      if (Math.abs(b.x - r.x) < 10 && by > r.y - 2 && by < r.y + 28) {
        b.hit = true;
        crash("BIRDSTRIKE");
        return;
      }
    }
  }

  function collectItems(dt) {
    var r = rider;
    var cx = r.x;
    var cy = r.y + 13;
    var i;
    for (i = 0; i < course.floppies.length; i++) {
      var f = course.floppies[i];
      if (f.got) continue;
      if (f.x > cx + 140) break;
      var fy = f.ay != null ? f.ay : course.ground(f.x) + f.dy;
      var dx = f.x - cx;
      var dy = fy - cy;
      if (r.magnet > 0 && Math.abs(dx) < 130 && Math.abs(dy) < 130) {
        f.ay = fy - dy * Math.min(1, dt * 9);
        f.x -= dx * Math.min(1, dt * 9);
        dx = f.x - cx;
        dy = f.ay - cy;
      }
      if (dx * dx + dy * dy < 15 * 15) {
        f.got = true;
        collect(f.x, fy, "floppy");
      }
    }
    for (i = 0; i < course.powers.length; i++) {
      var p = course.powers[i];
      if (p.got) continue;
      var py = course.ground(p.x) + p.dy;
      if (Math.abs(p.x - cx) < 15 && Math.abs(py - cy) < 18) {
        p.got = true;
        collect(p.x, py, p.kind);
      }
    }
  }

  function tickFx(dt) {
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      p.vy -= 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) parts.splice(i, 1);
    }
    for (i = pops.length - 1; i >= 0; i--) {
      pops[i].life -= dt;
      if (pops[i].world) pops[i].y += (pops[i].big ? 10 : 24) * dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    if (shake > 0) shake = Math.max(0, shake - dt * 2.2);
  }

  function finishRun() {
    state = "results";
    var key = C.dayKey();
    run.score = Math.floor(run.score);
    lastRun = { world: run.world, seed: run.seed, score: run.score, ghost: ghostRec.slice(), kind: mode.kind, dare: mode.dare, dareTo: mode.dareTo };
    lastReport = save ? C.applyRun(save, run, key) : null;
    var dareResult = null;
    if (mode.kind === "dare" && mode.dare && save) {
      var won = run.score > mode.dare.score;
      var dr = C.awardDare(save, won);
      lastReport.floppies += dr.floppies;
      lastReport.xp += dr.xp;
      lastReport.levelUps = lastReport.levelUps.concat(dr.levelUps);
      dareResult = { won: won, target: mode.dare.score, from: mode.dare.from };
      api("dare-result", { id: mode.dare.id, score: run.score });
      inboxCache = null;
    }
    lastReport.dare = dareResult;
    persist(true);
    if (saveKey) api("run", { world: run.world, score: run.score, daily: run.daily, seed: run.seed, date: key });
    paintHud(true);
    showResults();
    if (lastReport.levelUps.length) chime([392, 523, 659, 784, 1047], 0.09);
  }

  /* View + drawing ------------------------------------------------------- */

  var buf = document.createElement("canvas");
  var g = buf.getContext("2d");
  var view = { w: 480, h: 270, s: 2, base: 189, lead: 0.28 };
  var skyCache = {};

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(2, Math.floor(rect.width * dpr));
    var h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    var aspect = w / h;
    var lw, lh;
    if (aspect >= 280 / 240) { lh = 240; lw = Math.round(240 * aspect); }
    else { lw = 260; lh = Math.round(260 / aspect); }
    if (lw !== view.w || lh !== view.h) {
      view.w = lw;
      view.h = lh;
      buf.width = lw;
      buf.height = lh;
      skyCache = {};
    }
    view.s = w / lw;
    view.base = Math.round(lh * 0.7);
    view.lead = aspect < 1 ? 0.2 : 0.28;
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(screenEl);
  else window.addEventListener("resize", resize);
  resize();

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var SKIES = {
    skate: ["#4a5fd6", "#7f9cf5", "#c3d6ff", "#ffe2b8"],
    snow: ["#1f45b0", "#4a82df", "#9cc8ff", "#eaf6ff"],
    surf: ["#e2556b", "#ff8a5c", "#ffc46b", "#fff0b0"],
    menu: ["#3a2a7a", "#6a4fc4", "#c07ad6", "#ffc4a8"],
  };
  function hexRgb(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function sky(world) {
    if (skyCache[world]) return skyCache[world];
    var c = document.createElement("canvas");
    c.width = view.w;
    c.height = view.h;
    var cg = c.getContext("2d");
    var img = cg.createImageData(view.w, view.h);
    var stops = SKIES[world].map(hexRgb);
    var n = stops.length - 1;
    var span = view.h * 0.78;
    for (var y = 0; y < view.h; y++) {
      var v = Math.min(n - 0.0001, (y / span) * n);
      var bi = Math.floor(v);
      var fr = v - bi;
      for (var x = 0; x < view.w; x++) {
        var th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        var col = stops[fr > th ? bi + 1 : bi];
        var o = (y * view.w + x) * 4;
        img.data[o] = col[0];
        img.data[o + 1] = col[1];
        img.data[o + 2] = col[2];
        img.data[o + 3] = 255;
      }
    }
    cg.putImageData(img, 0, 0);
    skyCache[world] = c;
    return c;
  }

  function hash(i, salt) {
    var h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt | 0, 0xc2b2ae35);
    h ^= h >>> 13;
    h = Math.imul(h, 0x27d4eb2d);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  function sy(wy) { return view.base - (wy - cam.y); }
  function sx(wx) { return wx - cam.x; }

  function drawBackground(world, camX, lift) {
    g.drawImage(sky(world), 0, 0);
    var H = view.h;
    var hz = Math.round(view.base - 10 + lift * 0.25);
    var i, x, w, h, seg, off;
    if (world === "skate") {
      off = camX * 0.06;
      g.fillStyle = "#8d93c9";
      g.beginPath();
      g.moveTo(0, hz);
      for (x = 0; x <= view.w; x += 6) {
        var mx = x + off;
        g.lineTo(x, hz - 44 - 26 * Math.sin(mx / 90) - 14 * Math.sin(mx / 37 + 1));
      }
      g.lineTo(view.w, hz);
      g.fill();
      off = camX * 0.22;
      seg = 34;
      for (i = Math.floor(off / seg) - 1; i * seg - off < view.w + seg; i++) {
        w = 22 + Math.floor(hash(i, 3) * 14);
        h = 30 + Math.floor(hash(i, 4) * 60);
        x = Math.round(i * seg - off);
        g.fillStyle = hash(i, 5) < 0.5 ? "#565b8f" : "#4b4f7e";
        g.fillRect(x, hz - h, w, h);
        g.fillStyle = "#ffe14a";
        for (var wy = hz - h + 4; wy < hz - 6; wy += 6) {
          for (var wx = x + 3; wx < x + w - 3; wx += 5) {
            if (hash(wx * 7 + wy, i) < 0.35) g.fillRect(wx, wy, 2, 3);
          }
        }
      }
      off = camX * 0.55;
      seg = 180;
      g.strokeStyle = "#2a2840";
      g.lineWidth = 1;
      for (i = Math.floor(off / seg) - 1; i * seg - off < view.w + seg; i++) {
        x = Math.round(i * seg - off);
        g.fillStyle = "#3a3048";
        g.fillRect(x, hz - 70, 3, 72);
        g.fillRect(x - 6, hz - 66, 15, 2);
        g.beginPath();
        g.moveTo(x - 6, hz - 65);
        g.quadraticCurveTo(x + seg / 2, hz - 50, x + seg - 6, hz - 65);
        g.moveTo(x + 9, hz - 65);
        g.quadraticCurveTo(x + seg / 2 + 15, hz - 48, x + seg + 9, hz - 65);
        g.stroke();
      }
    } else if (world === "snow") {
      off = camX * 0.05;
      seg = 120;
      for (i = Math.floor(off / seg) - 1; i * seg - off < view.w + seg; i++) {
        x = i * seg - off;
        h = 70 + hash(i, 1) * 60;
        var pw = 90 + hash(i, 2) * 50;
        g.fillStyle = "#6c7fbf";
        g.beginPath();
        g.moveTo(x - pw / 2, hz);
        g.lineTo(x, hz - h);
        g.lineTo(x + pw / 2, hz);
        g.fill();
        g.fillStyle = "#f4f8ff";
        g.beginPath();
        g.moveTo(x - pw * 0.14, hz - h * 0.72);
        g.lineTo(x, hz - h);
        g.lineTo(x + pw * 0.14, hz - h * 0.72);
        g.lineTo(x + pw * 0.05, hz - h * 0.76);
        g.lineTo(x - pw * 0.03, hz - h * 0.7);
        g.fill();
      }
      off = camX * 0.3;
      seg = 26;
      for (i = Math.floor(off / seg) - 1; i * seg - off < view.w + seg; i++) {
        if (hash(i, 9) < 0.3) continue;
        x = Math.round(i * seg - off);
        h = 20 + hash(i, 8) * 22;
        g.fillStyle = "#1f5a4a";
        g.beginPath();
        g.moveTo(x - h * 0.3, hz + 2);
        g.lineTo(x, hz + 2 - h);
        g.lineTo(x + h * 0.3, hz + 2);
        g.fill();
        g.fillStyle = "#e8f2ff";
        g.fillRect(x - 1, hz + 2 - h, 2, 3);
      }
    } else {
      g.fillStyle = "#fff4b0";
      g.beginPath();
      g.arc(view.w * 0.68 - (camX * 0.01) % 40, hz - 36, 30, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffe07a";
      for (i = 0; i < 4; i++) g.fillRect(view.w * 0.68 - 34 - (camX * 0.01) % 40, hz - 30 + i * 6, 68, 2);
      off = camX * 0.04;
      seg = 260;
      g.fillStyle = "#a4507a";
      for (i = Math.floor(off / seg) - 1; i * seg - off < view.w + seg; i++) {
        if (hash(i, 6) < 0.4) continue;
        x = i * seg - off;
        w = 60 + hash(i, 7) * 80;
        g.beginPath();
        g.ellipse(x, hz - 4, w / 2, 10 + hash(i, 8) * 12, 0, Math.PI, 0);
        g.fill();
      }
      g.fillStyle = "#1d6f8f";
      g.fillRect(0, hz - 4, view.w, H - hz + 4);
      g.fillStyle = "#5fc6dc";
      off = camX * 0.2;
      for (i = 0; i < 40; i++) {
        var lx = ((hash(i, 11) * view.w * 2 - off) % (view.w + 40) + view.w + 40) % (view.w + 40) - 20;
        var ly = hz + hash(i, 12) * 40;
        g.fillRect(Math.round(lx), Math.round(ly), 6 + Math.floor(hash(i, 13) * 10), 1);
      }
    }
  }

  var GROUND = {
    skate: { fill: "#8e8e98", top: "#d6d6dc", edge: "#2b2b33", seam: "#7a7a84" },
    snow: { fill: "#ffffff", top: "#ffffff", edge: "#9db7e8", seam: "#dbe8ff" },
    surf: { fill: "#1b8fb0", top: "#e8fbff", edge: "#0d5a78", seam: "#137a9a" },
  };

  function drawGround(world) {
    var pal = GROUND[world];
    var x;
    g.fillStyle = pal.fill;
    g.beginPath();
    g.moveTo(-2, view.h + 2);
    for (x = -2; x <= view.w + 2; x += 2) g.lineTo(x, sy(course.ground(cam.x + x)));
    g.lineTo(view.w + 2, view.h + 2);
    g.closePath();
    g.fill();
    g.save();
    g.clip();
    if (world === "skate") {
      g.fillStyle = "#6f6f7a";
      g.fillRect(0, sy(course.base(cam.x)) + 10, view.w, view.h);
      g.fillStyle = "#ffe14a";
      var dash = 40;
      var o = ((cam.x % dash) + dash) % dash;
      for (x = -o; x < view.w; x += dash) g.fillRect(Math.round(x), sy(0) + 30, 18, 2);
      g.fillStyle = pal.seam;
      var seam = 48;
      o = ((cam.x % seam) + seam) % seam;
      for (x = -o; x < view.w; x += seam) g.fillRect(Math.round(x), sy(0) + 1, 1, 9);
    } else if (world === "snow") {
      g.fillStyle = pal.seam;
      for (x = 0; x < view.w; x += 2) {
        var gy = sy(course.ground(cam.x + x));
        for (var yy = gy + 14; yy < view.h; yy += 4) if (((x >> 1) + (yy >> 2)) % 3 === 0) g.fillRect(x, yy, 1, 1);
      }
    } else {
      g.fillStyle = "#137a9a";
      for (x = 0; x < view.w; x += 2) {
        var wy2 = sy(course.ground(cam.x + x));
        for (var y2 = wy2 + 10; y2 < view.h; y2 += 3) if (((x >> 1) * 3 + y2) % 5 === 0) g.fillRect(x, y2, 1, 1);
      }
      g.fillStyle = "#0d5a78";
      g.fillRect(0, view.base + 50, view.w, view.h);
    }
    g.restore();
    g.strokeStyle = pal.edge;
    g.lineWidth = 1;
    g.beginPath();
    for (x = -2; x <= view.w + 2; x += 2) {
      var py = sy(course.ground(cam.x + x)) + 0.5;
      if (x === -2) g.moveTo(x, py);
      else g.lineTo(x, py);
    }
    g.stroke();
    if (world === "surf") {
      g.fillStyle = "#ffffff";
      for (x = 0; x < view.w; x += 2) {
        var fy = sy(course.ground(cam.x + x));
        if (hash(Math.floor((cam.x + x) / 2), 21) < 0.5) g.fillRect(x, fy - 1, 2, 2);
      }
    } else if (world === "skate") {
      g.fillStyle = pal.top;
      for (x = 0; x < view.w; x += 2) g.fillRect(x, sy(course.ground(cam.x + x)) + 1, 2, 2);
    }
  }

  function drawRamps(world) {
    for (var i = 0; i < course.ramps.length; i++) {
      var rp = course.ramps[i];
      if (rp.x - cam.x > view.w + 10 || rp.x + rp.w - cam.x < -10) continue;
      var x;
      g.beginPath();
      g.moveTo(sx(rp.x), sy(course.base(rp.x)));
      for (x = rp.x; x <= rp.x + rp.w; x += 3) g.lineTo(sx(x), sy(course.ground(Math.min(x, rp.x + rp.w - 0.01))));
      var endTop = sy(course.ground(rp.x + rp.w - 0.01));
      g.lineTo(sx(rp.x + rp.w), endTop);
      g.lineTo(sx(rp.x + rp.w), sy(course.base(rp.x + rp.w)));
      g.closePath();
      g.fillStyle = world === "skate" ? "#c8955a" : world === "snow" ? "#f2f7ff" : "#9fe8ff";
      g.fill();
      g.strokeStyle = world === "skate" ? "#3a2412" : world === "snow" ? "#7f9fd8" : "#ffffff";
      g.lineWidth = 1;
      g.stroke();
      if (world === "skate") {
        g.fillStyle = "#8a5a2b";
        for (x = rp.x + 10; x < rp.x + rp.w; x += 12) g.fillRect(sx(x), sy(course.ground(x)) + 2, 1, sy(course.base(x)) - sy(course.ground(x)) - 2);
      } else if (world === "surf") {
        g.fillStyle = "#ffffff";
        g.fillRect(sx(rp.x + rp.w) - 3, endTop - 2, 5, 3);
      }
    }
  }

  function railLine(rl, color, thick) {
    g.strokeStyle = color;
    g.lineWidth = thick;
    g.beginPath();
    for (var x = rl.x; x <= rl.x + rl.w; x += 6) {
      var px2 = sx(Math.min(x, rl.x + rl.w));
      var py2 = sy(course.ground(Math.min(x, rl.x + rl.w)) + rl.h);
      if (x === rl.x) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    }
    g.lineTo(sx(rl.x + rl.w), sy(course.ground(rl.x + rl.w) + rl.h));
    g.stroke();
  }

  function drawRails(world) {
    for (var i = 0; i < course.rails.length; i++) {
      var rl = course.rails[i];
      if (rl.x - cam.x > view.w + 10 || rl.x + rl.w - cam.x < -10) continue;
      var x;
      if (rl.kind === "rail") {
        g.fillStyle = "#3a3a48";
        for (x = rl.x + 4; x < rl.x + rl.w; x += 40) g.fillRect(Math.round(sx(x)), sy(course.ground(x) + rl.h), 2, rl.h);
        g.fillRect(Math.round(sx(rl.x + rl.w - 3)), sy(course.ground(rl.x + rl.w) + rl.h), 2, rl.h);
        railLine(rl, "#1c1c24", 4);
        railLine(rl, world === "snow" ? "#ff5aa8" : "#c9ccd8", 2);
      } else {
        g.beginPath();
        for (x = rl.x; x <= rl.x + rl.w; x += 6) {
          var gx = Math.min(x, rl.x + rl.w);
          if (x === rl.x) g.moveTo(sx(gx), sy(course.ground(gx) + rl.h));
          else g.lineTo(sx(gx), sy(course.ground(gx) + rl.h));
        }
        g.lineTo(sx(rl.x + rl.w), sy(course.ground(rl.x + rl.w)));
        for (x = rl.x + rl.w; x >= rl.x; x -= 6) g.lineTo(sx(x), sy(course.ground(x)));
        g.lineTo(sx(rl.x), sy(course.ground(rl.x)));
        g.closePath();
        g.fillStyle = rl.kind === "ledge" ? "#b9b4a8" : rl.kind === "box" ? "#6a5cff" : "#8a5a2b";
        g.fill();
        g.strokeStyle = "#1c1c24";
        g.lineWidth = 1;
        g.stroke();
        railLine(rl, rl.kind === "ledge" ? "#e6e1d4" : rl.kind === "box" ? "#b9b0ff" : "#c08850", 2);
        if (rl.kind === "log") {
          g.fillStyle = "#5a3a1a";
          for (x = rl.x + 16; x < rl.x + rl.w - 8; x += 30) g.fillRect(Math.round(sx(x)), sy(course.ground(x) + rl.h * 0.5), 6, 1);
          g.fillStyle = "#e0b070";
          g.beginPath();
          g.ellipse(sx(rl.x + rl.w), sy(course.ground(rl.x + rl.w) + rl.h / 2), 2.5, rl.h / 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  function drawObstacle(o) {
    var bx = Math.round(sx(o.x));
    var by = Math.round(sy(course.ground(o.x + o.w / 2)));
    var w = o.w;
    var h = o.h;
    g.save();
    g.translate(bx, by);
    g.lineWidth = 1;
    g.strokeStyle = "#111";
    switch (o.kind) {
      case "cone":
        g.fillStyle = "#ff7a1a";
        g.beginPath(); g.moveTo(1, 0); g.lineTo(w / 2, -h); g.lineTo(w - 1, 0); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.fillRect(3, -8, w - 6, 2);
        g.fillStyle = "#333"; g.fillRect(-1, -1, w + 2, 2);
        break;
      case "hydrant":
        g.fillStyle = "#e03a3e";
        g.fillRect(2, -h + 4, w - 4, h - 4); g.strokeRect(2.5, -h + 4.5, w - 5, h - 5);
        g.beginPath(); g.arc(w / 2, -h + 4, w / 2 - 2, Math.PI, 0); g.fill(); g.stroke();
        g.fillRect(0, -h + 8, w, 3); g.strokeRect(0.5, -h + 8.5, w - 1, 3);
        break;
      case "trash":
        g.fillStyle = "#8b93a1";
        g.fillRect(1, -h + 3, w - 2, h - 3); g.strokeRect(1.5, -h + 3.5, w - 3, h - 4);
        g.fillStyle = "#6c7380";
        for (var t = 4; t < w - 2; t += 4) g.fillRect(t, -h + 6, 1, h - 8);
        g.fillStyle = "#a9b0bd"; g.fillRect(-1, -h, w + 2, 3); g.strokeRect(-0.5, -h + 0.5, w + 1, 3);
        break;
      case "barrier":
        g.fillStyle = "#fff";
        g.fillRect(0, -h, w, 6); g.strokeRect(0.5, -h + 0.5, w - 1, 6);
        g.fillStyle = "#e03a3e";
        for (var s2 = 0; s2 < w; s2 += 8) g.fillRect(s2 + 1, -h + 1, 4, 5);
        g.fillStyle = "#333"; g.fillRect(3, -h + 6, 2, h - 6); g.fillRect(w - 5, -h + 6, 2, h - 6);
        break;
      case "rock":
        g.fillStyle = o.w > 21 ? "#4a4f5c" : "#7d8290";
        g.beginPath(); g.moveTo(0, 0); g.lineTo(3, -h + 3); g.lineTo(w * 0.45, -h); g.lineTo(w - 3, -h + 4); g.lineTo(w, 0); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = run && run.world === "surf" ? "#fff" : "#f4f8ff";
        g.fillRect(4, -h + 1, w * 0.4, 2);
        break;
      case "stump":
        g.fillStyle = "#7a4a22"; g.fillRect(1, -h, w - 2, h); g.strokeRect(1.5, -h + 0.5, w - 3, h - 1);
        g.fillStyle = "#d9a86a"; g.fillRect(2, -h, w - 4, 2);
        g.fillStyle = "#fff"; g.fillRect(1, -h - 1, w - 2, 1);
        break;
      case "snowman":
        g.fillStyle = "#fff";
        g.beginPath(); g.arc(w / 2, -6, 7, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(w / 2, -16, 5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(w / 2, -23, 3.5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = "#ff7a1a"; g.fillRect(w / 2 - 6, -23, 4, 1);
        g.fillStyle = "#111"; g.fillRect(w / 2 - 2, -24, 1, 1); g.fillRect(w / 2 - 3, -h - 1, 7, 2);
        g.fillStyle = "#e03a3e"; g.fillRect(w / 2 - 4, -20, 8, 2);
        break;
      case "flag":
        g.fillStyle = "#333"; g.fillRect(3, -h, 2, h);
        g.fillStyle = "#e03a3e";
        g.beginPath(); g.moveTo(5, -h); g.lineTo(13, -h + 4 + Math.sin(clock * 8) * 1); g.lineTo(5, -h + 8); g.fill();
        break;
      case "buoy":
        var bob = reduce ? 0 : Math.sin(clock * 4 + o.x) * 1.5;
        g.translate(0, bob);
        g.fillStyle = "#e03a3e";
        g.beginPath(); g.moveTo(1, 0); g.lineTo(3, -h + 6); g.lineTo(w - 3, -h + 6); g.lineTo(w - 1, 0); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.fillRect(2, -9, w - 4, 3);
        g.fillStyle = "#333"; g.fillRect(w / 2 - 1, -h, 2, 6);
        g.fillStyle = Math.floor(clock * 3) % 2 ? "#ffe14a" : "#7a6a20"; g.fillRect(w / 2 - 2, -h - 2, 4, 3);
        break;
      case "fin":
        var fb = reduce ? 0 : Math.sin(clock * 3 + o.x) * 2;
        g.fillStyle = "#5c6b7a";
        g.beginPath(); g.moveTo(0 + fb, 0); g.quadraticCurveTo(w * 0.4 + fb, -h * 0.4, w * 0.75 + fb, -h); g.lineTo(w + fb, 0); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.fillRect(-2, -1, w + 4, 2);
        break;
      case "jelly":
        g.fillStyle = "#ff8ad8";
        g.beginPath(); g.arc(w / 2, -h + 6, w / 2, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = "#ff8ad8";
        for (var tt = 2; tt < w; tt += 3) { g.beginPath(); g.moveTo(tt, -h + 6); g.lineTo(tt + Math.sin(clock * 6 + tt) * 1.5, 0); g.stroke(); }
        break;
    }
    g.restore();
  }

  function drawFloppy(x, y, t) {
    var sc = reduce ? 1 : Math.abs(Math.cos(t));
    var w = Math.max(1, Math.round(8 * sc));
    var X = Math.round(x - w / 2);
    var Y = Math.round(y - 4);
    g.fillStyle = "#111";
    g.fillRect(X - 1, Y - 1, w + 2, 10);
    g.fillStyle = "#1c2a5a";
    g.fillRect(X, Y, w, 8);
    if (w > 3) {
      g.fillStyle = "#c9ccd2";
      g.fillRect(X + Math.round(w * 0.25), Y, Math.round(w * 0.5), 3);
      g.fillStyle = "#f3f1ea";
      g.fillRect(X + 1, Y + 4, w - 2, 4);
      g.fillStyle = "#ff2bd6";
      g.fillRect(X + 1, Y + 4, w - 2, 1);
    }
  }

  function drawPower(p) {
    var x = Math.round(sx(p.x));
    var y = Math.round(sy(course.ground(p.x) + p.dy) + (reduce ? 0 : Math.sin(clock * 4) * 2));
    g.save();
    g.translate(x, y);
    g.fillStyle = "rgba(255,255,255," + (0.25 + 0.2 * Math.sin(clock * 8)) + ")";
    g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#111";
    g.lineWidth = 1;
    if (p.kind === "shield") {
      g.fillStyle = "#e9e5da"; g.fillRect(-5, -7, 10, 13); g.strokeRect(-4.5, -6.5, 9, 12);
      g.fillStyle = "#111"; g.fillRect(-3, -5, 6, 5);
      g.fillStyle = "#7CFF6B"; g.fillRect(-2, -4, 1, 1); g.fillRect(1, -4, 1, 1); g.fillRect(-2, -2, 4, 1);
    } else if (p.kind === "magnet") {
      g.strokeStyle = "#111"; g.lineWidth = 5;
      g.beginPath(); g.arc(0, -1, 5, Math.PI, 0); g.lineTo(5, 5); g.moveTo(-5, -1); g.lineTo(-5, 5); g.stroke();
      g.strokeStyle = "#e03a3e"; g.lineWidth = 3; g.stroke();
      g.fillStyle = "#ddd"; g.fillRect(-6, 3, 3, 3); g.fillRect(4, 3, 3, 3);
    } else {
      g.fillStyle = "#1f7a3a"; g.fillRect(-7, -4, 14, 8); g.strokeRect(-6.5, -3.5, 13, 7);
      g.fillStyle = "#ffe14a"; for (var k = -6; k < 7; k += 3) { g.fillRect(k, 4, 1, 2); g.fillRect(k, -6, 1, 2); }
      g.fillStyle = "#fff"; g.font = "bold 6px Silom, Chicago, Geneva, sans-serif"; g.textAlign = "center"; g.fillText("2×", 0, 2);
    }
    g.restore();
  }

  function drawBird(b) {
    var x = Math.round(sx(b.x));
    var y = Math.round(sy(course.ground(b.x) + b.dy));
    var flap = reduce ? 0 : Math.sin(clock * 14 + b.phase);
    var body = run.world === "surf" ? "#ffffff" : run.world === "snow" ? "#222" : "#7d8396";
    g.fillStyle = body;
    g.strokeStyle = "#111";
    g.lineWidth = 1;
    g.beginPath(); g.ellipse(x, y, 6, 3, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - 2, y - 1); g.lineTo(x + 3, y - 1 - 6 * flap); g.lineTo(x + 5, y - 1); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#ffb800"; g.fillRect(x - 8, y - 1, 3, 1);
    g.fillStyle = "#111"; g.fillRect(x - 4, y - 2, 1, 1);
  }

  /* Riders + boards ------------------------------------------------------ */

  var LOOKS = {
    dex: { skin: "#b8774a", hair: "#1a1a1a", shirt: "#ffd23f", pants: "#2f5fa8", shoe: "#ffffff", hat: "#e03a3e" },
    juno: { skin: "#f2c79b", hair: "#ff7ac8", shirt: "#3dbfb0", pants: "#222222", shoe: "#e03a3e" },
    moss: { skin: "#7a4a2a", hair: "#2b1d12", shirt: "#f5821f", pants: "#6b4f2a", shoe: "#dddddd", band: "#61bb46" },
    rosa: { skin: "#9a5c35", hair: "#1f1410", shirt: "#963d97", pants: "#1c3d6e", shoe: "#ffd23f" },
    mac: { skin: "#e9e5da", hair: "#e9e5da", shirt: "#bdbdbd", pants: "#6f6f6f", shoe: "#333333" },
    ghost: { skin: "#ffffff", hair: "#ffffff", shirt: "#ffffff", pants: "#ffffff", shoe: "#ffffff", hat: "#ffffff" },
  };
  var DECK_STRIPES = {
    stock: ["#d9b77e", "#c9a46a", "#d9b77e"],
    platinum: ["#dddddd", "#dddddd", "#888888", "#dddddd"],
    checker: ["#ffffff", "#111111", "#ffffff", "#111111", "#ffffff", "#111111"],
    neon: ["#ff2bd6", "#3dfff2", "#ff2bd6", "#3dfff2"],
    floppy: ["#1c1f2a", "#1c1f2a", "#f3f1ea", "#ff2bd6", "#1c1f2a"],
    flame: ["#ffe14a", "#ff7a1a", "#e03a3e", "#e03a3e", "#7a1010"],
    cow: ["#ffffff", "#111111", "#ffffff", "#ffffff", "#111111", "#ffffff"],
    rainbow: STRIPES,
    chrome: ["#f5f9fc", "#c3ccd6", "#7a8796", "#c3ccd6", "#f5f9fc"],
  };

  function limb(c, pts, color, w) {
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.strokeStyle = "#111";
    c.lineWidth = w + 2;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }

  function drawBoard(c, world, deck, flip, shove) {
    var len = world === "surf" ? 18 : world === "snow" ? 15 : 12;
    var fy = Math.cos(flip || 0);
    var fx = Math.cos(shove || 0);
    c.save();
    c.scale(Math.abs(fx) < 0.12 ? 0.12 * (fx < 0 ? -1 : 1) : fx, Math.abs(fy) < 0.15 ? 0.15 * (fy < 0 ? -1 : 1) : fy);
    var stripes = DECK_STRIPES[deck] || DECK_STRIPES.stock;
    c.beginPath();
    if (world === "surf") {
      c.moveTo(-len, -1);
      c.quadraticCurveTo(-len - 1, -3.5, -len + 3, -3.5);
      c.lineTo(len - 6, -3.5);
      c.quadraticCurveTo(len, -3, len + 2, -1.5);
      c.quadraticCurveTo(len, 0.5, len - 6, 0.5);
      c.lineTo(-len + 3, 0.5);
      c.quadraticCurveTo(-len - 1, 0.5, -len, -1);
    } else if (world === "snow") {
      c.moveTo(-len, -3);
      c.quadraticCurveTo(-len - 2, -1, -len, 0);
      c.lineTo(len, 0);
      c.quadraticCurveTo(len + 2, -1, len, -3);
      c.closePath();
    } else {
      c.moveTo(-len - 2, -4);
      c.lineTo(-len + 1, -2);
      c.lineTo(len - 1, -2);
      c.lineTo(len + 2, -4);
      c.lineTo(len + 2, -3);
      c.lineTo(len, -0.5);
      c.lineTo(-len, -0.5);
      c.lineTo(-len - 2, -3);
      c.closePath();
    }
    c.save();
    c.clip();
    var span = (len + 3) * 2;
    var sw = span / stripes.length;
    for (var i = 0; i < stripes.length; i++) {
      c.fillStyle = stripes[i];
      c.fillRect(-len - 3 + i * sw, -5, sw + 0.5, 7);
    }
    c.restore();
    c.strokeStyle = "#111";
    c.lineWidth = 1;
    c.stroke();
    if (world === "skate") {
      c.fillStyle = "#555";
      c.fillRect(-len + 3, -0.5, 4, 1.5);
      c.fillRect(len - 7, -0.5, 4, 1.5);
      c.fillStyle = "#f3f1ea";
      c.strokeStyle = "#111";
      c.beginPath(); c.arc(-len + 5, 2, 1.8, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(len - 5, 2, 1.8, 0, Math.PI * 2); c.fill(); c.stroke();
    } else if (world === "snow") {
      c.fillStyle = "#222";
      c.fillRect(-8, -5, 4, 2);
      c.fillRect(4, -5, 4, 2);
    } else {
      c.fillStyle = "#111";
      c.beginPath(); c.moveTo(-len + 2, 0.5); c.lineTo(-len + 4, 4); c.lineTo(-len + 6, 0.5); c.fill();
      c.fillStyle = "rgba(0,0,0,.25)";
      c.fillRect(-len + 2, -2, len * 2 - 4, 0.6);
    }
    c.restore();
  }

  function drawHead(c, look, id, hx, hy, world) {
    if (id === "mac") {
      c.fillStyle = look.skin;
      c.strokeStyle = "#111";
      c.lineWidth = 1;
      c.fillRect(hx - 5, hy - 6, 10, 12);
      c.strokeRect(hx - 4.5, hy - 5.5, 9, 11);
      c.fillStyle = "#111";
      c.fillRect(hx - 3, hy - 4, 6, 5);
      c.fillStyle = "#7CFF6B";
      c.fillRect(hx - 2, hy - 3, 1, 1);
      c.fillRect(hx + 1, hy - 3, 1, 1);
      c.fillRect(hx - 2, hy - 1, 4, 1);
      c.fillStyle = "#111";
      c.fillRect(hx - 3, hy + 3, 3, 1);
      return;
    }
    if (id === "rosa") {
      c.fillStyle = look.hair;
      c.beginPath(); c.arc(hx - 1.5, hy - 2, 7.5, 0, Math.PI * 2); c.fill();
    } else if (id === "juno") {
      c.fillStyle = look.hair;
      c.beginPath(); c.arc(hx - 1.5, hy, 5.8, 0, Math.PI * 2); c.fill();
      c.fillRect(hx - 7, hy, 5, 5);
    }
    c.fillStyle = look.skin;
    c.strokeStyle = "#111";
    c.lineWidth = 1;
    c.beginPath(); c.arc(hx, hy, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
    if (id === "dex") {
      c.fillStyle = look.hat;
      c.beginPath(); c.arc(hx, hy - 0.5, 4.9, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
      c.fillRect(hx - 8, hy - 1.5, 4, 2);
      c.strokeRect(hx - 8.5, hy - 1.5, 4, 2);
    } else if (id === "juno") {
      c.fillStyle = look.hair;
      c.beginPath(); c.arc(hx, hy - 0.5, 4.9, Math.PI * 0.95, Math.PI * 1.9); c.closePath(); c.fill();
    } else if (id === "moss") {
      c.fillStyle = look.hair;
      c.beginPath(); c.arc(hx, hy - 0.5, 4.9, Math.PI, 0); c.closePath(); c.fill();
      limb(c, [[hx - 3, hy - 1], [hx - 6, hy + 6]], look.hair, 1.5);
      limb(c, [[hx - 1, hy - 1], [hx - 4, hy + 7]], look.hair, 1.5);
      c.fillStyle = look.band;
      c.fillRect(hx - 4.5, hy - 2.5, 9, 1.6);
    } else if (id === "rosa") {
      c.fillStyle = look.hair;
      c.beginPath(); c.arc(hx - 0.5, hy - 2.5, 4.4, Math.PI * 0.9, Math.PI * 1.95); c.closePath(); c.fill();
    }
    c.fillStyle = "#111";
    c.fillRect(Math.round(hx + 2), Math.round(hy - 1), 1, 2);
    if (world === "snow" && id !== "ghost") {
      c.fillStyle = "#222";
      c.fillRect(hx - 1, hy - 2, 6, 2.4);
      c.fillStyle = "#ff9a1a";
      c.fillRect(hx + 2, hy - 2, 2.5, 1.6);
    }
  }

  /** Draw a rider with its feet at (0,0) in the current transform. */
  function drawRiderAt(c, id, deck, world, pose) {
    var look = LOOKS[id] || LOOKS.dex;
    var cr = pose.crouch || 0;
    var grab = pose.grab || 0;
    var hipY = -13 + cr * 4;
    var kneeY = -7 + cr * 2;
    var shY = -22 + cr * 5 + grab * 3;
    var lean = (pose.lean || 0) + grab * 2;
    var hx = lean + 1;
    var hy = shY - 5;
    if (!pose.noBoard) {
      c.save();
      if (pose.boardRot) c.rotate(pose.boardRot);
      c.translate(pose.boardDx || 0, pose.boardDy || 0);
      drawBoard(c, world, deck, pose.flip, pose.shove);
      c.restore();
    }
    var shoe = world === "surf" && id !== "mac" ? look.skin : look.shoe;
    var arm = pose.arms || 0;
    var swing = pose.armSwing || 0;
    limb(c, [[lean - 1, shY + 1], [lean - 6, shY + 5 - arm * 6 + swing], [lean - 10, shY + 7 - arm * 10 + swing]], look.skin, 2);
    limb(c, [[-5, -3], [-5 - cr * 2.5, kneeY], [-1, hipY]], look.pants, 3);
    limb(c, [[5, -3], [5 + cr * 2.5, kneeY], [1, hipY]], look.pants, 3);
    c.fillStyle = shoe;
    c.strokeStyle = "#111";
    c.lineWidth = 1;
    c.fillRect(-8, -4, 5, 2.5);
    c.strokeRect(-8.5, -4.5, 5, 2.5);
    c.fillRect(3, -4, 5, 2.5);
    c.strokeRect(3.5, -4.5, 5, 2.5);
    limb(c, [[0, hipY], [lean, shY]], look.shirt, 6);
    if (grab > 0.3) {
      limb(c, [[lean + 1, shY + 1], [lean + 5, (shY + 1) * 0.5], [8, -4]], look.skin, 2);
    } else if (pose.method > 0.3) {
      limb(c, [[lean + 1, shY + 1], [lean - 4, shY + 8], [-9, -4]], look.skin, 2);
    } else {
      limb(c, [[lean + 1, shY + 1], [lean + 6, shY + 5 - arm * 6 - swing], [lean + 10, shY + 6 - arm * 11 - swing]], look.skin, 2);
    }
    drawHead(c, look, id, hx, hy, world);
  }

  function riderPose(r) {
    var pose = { crouch: 0.15, lean: 0, arms: 0, flip: 0, shove: 0, grab: 0, method: 0, armSwing: 0 };
    if (r.grounded) {
      pose.crouch = r.land > 0 ? 0.5 : 0.15 + Math.max(0, Math.sin(clock * 3)) * 0.08;
      pose.armSwing = reduce ? 0 : Math.sin(clock * 5) * 1.5;
    } else if (r.grind) {
      pose.crouch = 0.45;
      pose.arms = 0.7;
    } else {
      pose.crouch = 0.35;
      pose.arms = 0.6;
    }
    return pose;
  }

  function trickTransform(r, pose) {
    var tr = r.trick;
    var rot = 0;
    var spin = 1;
    if (!tr) return { rot: 0, spin: 1 };
    var p = Math.min(1, tr.p);
    var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    switch (tr.def.kind) {
      case "flip": pose.flip = e * Math.PI * 2; pose.boardDy = -Math.sin(p * Math.PI) * 4; pose.crouch = 0.7; break;
      case "flipR": pose.flip = -e * Math.PI * 2; pose.boardDy = -Math.sin(p * Math.PI) * 4; pose.crouch = 0.7; break;
      case "shove": pose.shove = e * Math.PI * 2; pose.boardDy = -Math.sin(p * Math.PI) * 3; pose.crouch = 0.6; break;
      case "grab": pose.grab = Math.sin(p * Math.PI) * 1.2; pose.crouch = 0.6 + pose.grab * 0.3; break;
      case "method": pose.method = Math.sin(p * Math.PI) * 1.2; pose.boardRot = -Math.sin(p * Math.PI) * 0.6; pose.crouch = 0.8; break;
      case "spin": spin = Math.cos(e * Math.PI * 2); pose.crouch = 0.5; break;
      case "backflip": rot = -e * Math.PI * 2; pose.crouch = 0.8; break;
      case "superman": pose.boardDx = Math.sin(p * Math.PI) * 6; pose.boardDy = -Math.sin(p * Math.PI) * 2; rot = -Math.sin(p * Math.PI) * 1.1; pose.arms = 1; break;
    }
    return { rot: rot, spin: spin };
  }

  function drawPlayer() {
    var r = rider;
    var x = Math.round(sx(r.x));
    var y = Math.round(sy(r.y));
    var id = save ? save.rider : "dex";
    var deck = save ? save.deck : "stock";
    if (r.invuln > 0 && r.stun <= 0 && Math.floor(clock * 14) % 2 === 0) return;
    g.save();
    g.translate(x, y);
    if (r.stun > 0) {
      g.translate(0, -12);
      g.rotate(r.bailSpin);
      g.translate(0, 12);
      drawRiderAt(g, id, deck, run.world, { crouch: 0.4, arms: 1, noBoard: true });
      g.restore();
      if (r.board) {
        g.save();
        g.translate(Math.round(sx(r.board.x)), Math.round(sy(r.board.y)));
        g.rotate(r.board.spin);
        drawBoard(g, run.world, deck, 0, 0);
        g.restore();
      }
      return;
    }
    var slopeRot = r.grounded || r.grind ? -Math.atan(course.slope(r.x)) : -Math.atan(r.vy / Math.max(1, r.v)) * 0.35;
    g.rotate(slopeRot);
    var pose = riderPose(r);
    var tt = trickTransform(r, pose);
    if (tt.rot) {
      g.translate(0, -12);
      g.rotate(tt.rot);
      g.translate(0, 12);
    }
    if (tt.spin !== 1) g.scale(Math.abs(tt.spin) < 0.15 ? 0.15 : tt.spin, 1);
    if (r.doubler > 0 && !reduce) {
      g.shadowColor = "#ffe14a";
      g.shadowBlur = 6;
    }
    drawRiderAt(g, id, deck, run.world, pose);
    g.restore();
    if (r.shield) {
      g.strokeStyle = "rgba(124,255,107," + (0.5 + Math.sin(clock * 8) * 0.25) + ")";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y - 13, 19, 0, Math.PI * 2);
      g.stroke();
    }
    if (r.magnet > 0 && !reduce) {
      g.strokeStyle = "rgba(255,82,82," + (0.25 + 0.15 * Math.sin(clock * 10)) + ")";
      g.beginPath();
      g.arc(x, y - 13, 26 + (clock * 30) % 12, 0, Math.PI * 2);
      g.stroke();
    }
  }

  function ghostSample(t) {
    if (!ghost) return null;
    var n = ghost.length / 3;
    var i = Math.floor(t * 10);
    if (i >= n - 1) return null;
    var f = t * 10 - i;
    var a = i * 3;
    var b = a + 3;
    return { x: ghost[a] + (ghost[b] - ghost[a]) * f, y: ghost[a + 1] + (ghost[b + 1] - ghost[a + 1]) * f, code: ghost[a + 2] };
  }

  function drawGhost() {
    var s = ghostSample(runTime);
    if (!s) return;
    var x = Math.round(sx(s.x));
    if (x < -30 || x > view.w + 30) return;
    var y = Math.round(sy(s.y));
    g.save();
    g.globalAlpha = 0.45;
    g.translate(x, y);
    if (s.code === 4) g.rotate(clock * 9);
    drawRiderAt(g, mode.dare.fromRider || "ghost", "platinum", run.world, { crouch: s.code === 0 ? 0.15 : 0.5, arms: s.code ? 0.6 : 0, grab: s.code === 2 ? 1 : 0 });
    g.restore();
    g.globalAlpha = 0.85;
    g.fillStyle = "#fff";
    g.font = "8px Silom, Chicago, Geneva, sans-serif";
    g.textAlign = "center";
    g.fillText("@" + mode.dare.from, x, y - 36);
    g.globalAlpha = 1;
  }

  function drawWorld() {
    var world = run.world;
    var lift = Math.max(0, cam.y - course.ground(rider.x));
    drawBackground(world, cam.x, lift);
    drawGround(world);
    drawRamps(world);
    drawRails(world);
    var i;
    for (i = 0; i < course.obstacles.length; i++) {
      var o = course.obstacles[i];
      if (o.x - cam.x > view.w + 10) break;
      if (o.x + o.w - cam.x < -10) continue;
      drawObstacle(o);
    }
    for (i = 0; i < course.floppies.length; i++) {
      var f = course.floppies[i];
      if (f.got) continue;
      var fx = sx(f.x);
      if (fx > view.w + 10) break;
      if (fx < -10) continue;
      drawFloppy(fx, sy(f.ay != null ? f.ay : course.ground(f.x) + f.dy), clock * 3 + f.x * 0.05);
    }
    for (i = 0; i < course.powers.length; i++) if (!course.powers[i].got) drawPower(course.powers[i]);
    for (i = 0; i < course.birds.length; i++) if (!course.birds[i].hit) drawBird(course.birds[i]);
    if (ghost && mode.dare) drawGhost();
    drawPlayer();
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.color;
      g.fillRect(Math.round(sx(p.x)), Math.round(sy(p.y)), 2, 2);
    }
    g.globalAlpha = 1;
  }

  var menuCourse = null;
  var menuX = 0;
  function drawMenuScene(dt) {
    var world = (save && save.lastWorld) || "skate";
    if (!menuCourse || menuCourse.world !== world) {
      menuCourse = new C.Course(world, 7);
      menuX = 0;
    }
    menuX += dt * (reduce ? 0 : 60);
    var saved = { course: course, cam: { x: cam.x, y: cam.y }, run: run };
    course = menuCourse;
    run = { world: world };
    course.ensure(menuX + view.w + 400);
    cam.x = menuX;
    cam.y = course.ground(menuX + view.w * view.lead);
    drawBackground(world, cam.x, 0);
    drawGround(world);
    drawRamps(world);
    drawRails(world);
    for (var i = 0; i < course.obstacles.length; i++) drawObstacle(course.obstacles[i]);
    course.prune(cam.x);
    course = saved.course;
    cam.x = saved.cam.x;
    cam.y = saved.cam.y;
    run = saved.run;
  }

  function hiText(text, x, y, size, color, align) {
    ctx.font = size + "px Silom, Chicago, Geneva, sans-serif";
    ctx.textAlign = align || "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(3, size * 0.22);
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawOverlay() {
    var S = view.s;
    var W = canvas.width;
    var i;
    for (i = 0; i < pops.length; i++) {
      var q = pops[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, (q.life / q.max) * 1.8));
      if (q.world) hiText(q.text, sx(q.x) * S, sy(q.y) * S, Math.round((q.big ? 15 : 10) * S), q.color);
      else hiText(q.text, W / 2, canvas.height * 0.3, Math.round(22 * S), q.color);
    }
    ctx.globalAlpha = 1;
    if (state === "play" && rider && rider.combo && rider.combo.n) {
      var cb = rider.combo;
      var names = cb.names.slice(-4).join(" + ");
      if (cb.names.length > 4) names = "… + " + names;
      hiText(names, W / 2, 26 * S, Math.round(9 * S), "#fff");
      hiText(fmt(Math.round(cb.pot)) + " × " + cb.n, W / 2, 40 * S, Math.round(12 * S), rider.land > 0 ? "#7CFF6B" : "#ffe14a");
    }
    if (state === "play" && rider) {
      var tags = [];
      if (rider.doubler > 0) tags.push(["RAM ×2 " + Math.ceil(rider.doubler), "#ffe14a"]);
      if (rider.magnet > 0) tags.push(["MAGNET " + Math.ceil(rider.magnet), "#ff7a7a"]);
      if (rider.shield) tags.push(["HAPPY MAC", "#7CFF6B"]);
      for (i = 0; i < tags.length; i++) hiText(tags[i][0], 8 * S, (16 + i * 11) * S, Math.round(8 * S), tags[i][1], "left");
    }
  }

  function draw(dt) {
    resize();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (state === "menu" || !course || !rider) drawMenuScene(dt);
    else {
      var jx = shake > 0 && !reduce ? Math.round((Math.random() - 0.5) * shake * 8) : 0;
      var jy = shake > 0 && !reduce ? Math.round((Math.random() - 0.5) * shake * 8) : 0;
      g.setTransform(1, 0, 0, 1, jx, jy);
      drawWorld();
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (flash > 0) {
        g.fillStyle = "rgba(255,255,255," + flash * 0.7 + ")";
        g.fillRect(0, 0, view.w, view.h);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    if (state !== "menu" && course && rider) drawOverlay();
  }

  /* HUD ------------------------------------------------------------------ */

  var shown = {};
  function paintHud(force) {
    var vals = {
      score: run ? fmt(Math.floor(run.score)) : "0",
      mult: "×" + mult(),
      flop: fmt((save ? save.floppies : 0) + (state === "play" && run ? run.floppies : 0)),
      dist: run ? fmt(Math.floor(run.meters)) : "0",
      lives: rider ? rider.lives : 3,
    };
    if (force || vals.score !== shown.score) hud.score.textContent = vals.score;
    if (force || vals.mult !== shown.mult) {
      hud.mult.textContent = vals.mult;
      hud.mult.classList.toggle("is-hot", !!(rider && rider.doubler > 0));
    }
    if (force || vals.flop !== shown.flop) hud.flop.textContent = vals.flop;
    if (force || vals.dist !== shown.dist) hud.dist.textContent = vals.dist;
    if (force || vals.lives !== shown.lives) {
      var html = "";
      for (var i = 0; i < 3; i++) html += '<i class="' + (i < vals.lives ? "is-on" : "") + '"></i>';
      hud.lives.innerHTML = html;
      hud.lives.setAttribute("aria-label", vals.lives + " boards left");
    }
    shown = vals;
  }

  function toast(title, text) {
    if (!toasts) return;
    var el = document.createElement("div");
    el.className = "brd-toast";
    el.innerHTML = "<b>" + esc(title) + "</b><span>" + esc(text) + "</span>";
    toasts.appendChild(el);
    while (toasts.children.length > 3) toasts.removeChild(toasts.firstChild);
    setTimeout(function () { el.classList.add("is-out"); }, 2600);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3100);
  }

  /* Previews (rider portraits for the menus) ----------------------------- */

  function paintPreview(cv, id, deck, world, scale) {
    var c = cv.getContext("2d");
    var lw = 40;
    var lh = 40;
    var tmp = paintPreview.tmp || (paintPreview.tmp = document.createElement("canvas"));
    tmp.width = lw;
    tmp.height = lh;
    var tg = tmp.getContext("2d");
    tg.clearRect(0, 0, lw, lh);
    tg.save();
    tg.translate(20, 34);
    drawRiderAt(tg, id, deck, world || "skate", { crouch: 0.15, arms: 0 });
    tg.restore();
    cv.width = lw * (scale || 2);
    cv.height = lh * (scale || 2);
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(tmp, 0, 0, cv.width, cv.height);
  }

  function paintDeck(cv, deck) {
    var c = cv.getContext("2d");
    var tmp = document.createElement("canvas");
    tmp.width = 36;
    tmp.height = 12;
    var tg = tmp.getContext("2d");
    var stripes = DECK_STRIPES[deck] || DECK_STRIPES.stock;
    var x0 = 2, y0 = 2, w = 32, h = 8;
    tg.fillStyle = "#000";
    tg.fillRect(x0 + 2, y0 - 1, w - 4, h + 2);
    tg.fillRect(x0, y0 + 1, w, h - 2);
    tg.fillRect(x0 + 1, y0, w - 2, h);
    tg.save();
    tg.beginPath();
    tg.rect(x0 + 2, y0, w - 4, h);
    tg.rect(x0 + 1, y0 + 1, w - 2, h - 2);
    tg.clip();
    for (var i = 0; i < h; i++) {
      for (var j = 0; j < w; j++) {
        var col;
        if (deck === "checker") col = (Math.floor(j / 2) + Math.floor(i / 2)) % 2 ? "#111" : "#fff";
        else if (deck === "cow") col = ((j * 7 + i * 13) % 23 < 4 || (j > 10 && j < 14 && i > 2 && i < 6)) ? "#111" : "#fff";
        else col = stripes[Math.floor((i / h) * stripes.length)];
        tg.fillStyle = col;
        tg.fillRect(x0 + j, y0 + i, 1, 1);
      }
    }
    tg.restore();
    tg.fillStyle = "rgba(0,0,0,.35)";
    [x0 + 7, x0 + w - 9].forEach(function (bx) { tg.fillRect(bx, y0 + 2, 2, 1); tg.fillRect(bx, y0 + h - 3, 2, 1); });
    cv.width = 108;
    cv.height = 36;
    c.imageSmoothingEnabled = false;
    c.drawImage(tmp, 0, 0, 108, 36);
  }

  function hydratePreviews(root) {
    root.querySelectorAll("canvas[data-rider]").forEach(function (cv) {
      paintPreview(cv, cv.getAttribute("data-rider"), cv.getAttribute("data-deck") || (save && save.deck) || "stock", cv.getAttribute("data-world") || "skate", Number(cv.getAttribute("data-scale")) || 2);
    });
    root.querySelectorAll("canvas[data-deckview]").forEach(function (cv) { paintDeck(cv, cv.getAttribute("data-deckview")); });
  }

  /* Dialogs --------------------------------------------------------------- */

  var tab = "ride";
  var board = "skate";

  function showDialog(title, html, cls) {
    dlgTitle.textContent = title;
    dlgBody.innerHTML = html;
    dlg.className = "brd-dlg" + (cls ? " " + cls : "");
    dlg.hidden = false;
    screenEl.classList.add("is-menu");
    hydratePreviews(dlgBody);
    var first = dlgBody.querySelector("[data-autofocus]") || dlgBody.querySelector(".brd-btn-default");
    if (first) {
      try { first.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function hideDialog() {
    dlg.hidden = true;
    screenEl.classList.remove("is-menu");
  }

  function xpBar(s) {
    var lo = C.xpForLevel(s.level);
    var hi = C.xpForLevel(s.level + 1);
    var pct = Math.max(0, Math.min(100, ((s.xp - lo) / (hi - lo)) * 100));
    return '<div class="brd-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '" aria-label="Level progress"><span style="width:' + pct.toFixed(1) + '%"></span></div>' +
      '<p class="brd-small">' + fmt(s.xp - lo) + " / " + fmt(hi - lo) + " XP to level " + (s.level + 1) + "</p>";
  }

  function worldIcon(w) {
    var paths = {
      skate: '<rect x="4" y="18" width="28" height="4" rx="2" fill="#d9b77e" stroke="#000"/><circle cx="10" cy="25" r="2.5" fill="#fff" stroke="#000"/><circle cx="26" cy="25" r="2.5" fill="#fff" stroke="#000"/><path d="M6 14h24" stroke="#ff2bd6" stroke-width="2"/>',
      snow: '<path d="M2 28 14 8l6 9 4-5 10 16z" fill="#6c7fbf" stroke="#000"/><path d="M11 13l3-5 3 5-1.5 1-1.5-1.5-1.5 1.5z" fill="#fff"/><rect x="6" y="26" width="24" height="3" rx="1.5" fill="#3dbfb0" stroke="#000"/>',
      surf: '<circle cx="24" cy="10" r="5" fill="#ffe07a"/><path d="M2 24c6-8 12-8 16 0s10 8 16 0v8H2z" fill="#1b8fb0" stroke="#000"/><path d="M8 20 28 12" stroke="#000" stroke-width="3" stroke-linecap="round"/><path d="M8 20 28 12" stroke="#ff7ac8" stroke-width="1.6" stroke-linecap="round"/>',
    };
    return '<svg viewBox="0 0 36 32" aria-hidden="true">' + paths[w] + "</svg>";
  }

  function tabs() {
    var list = [["ride", "Ride"], ["goals", "Challenges"], ["locker", "Locker"], ["buddies", "Buddies"], ["profile", "Profile"]];
    var dailyLeft = save ? save.daily.done.filter(function (d) { return !d; }).length : 0;
    return '<div class="brd-tabs" role="tablist">' + list.map(function (t) {
      var badge = t[0] === "goals" && dailyLeft ? '<em class="brd-badge">' + dailyLeft + "</em>" : t[0] === "buddies" && inboxCache && inboxCache.pending ? '<em class="brd-badge">' + inboxCache.pending + "</em>" : "";
      return '<button type="button" role="tab" class="brd-tab' + (tab === t[0] ? " is-on" : "") + '" aria-selected="' + (tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + badge + "</button>";
    }).join("") + "</div>";
  }

  function showMenu(which) {
    if (which) tab = which;
    state = "menu";
    bedWanted = false;
    if (!save) return showWelcome();
    var key = C.dayKey();
    var opened = C.openDay(save, key);
    if (opened.claimed) {
      persist();
      setTimeout(function () { toast("Day " + opened.count + " streak", "+" + opened.reward + " floppies"); chime([659, 784, 988], 0.06); }, 300);
    }
    var body = tabs() + '<div class="brd-panel">' + panel(tab) + "</div>";
    showDialog("Boardroom", body, "brd-dlg--menu");
    paintHud(true);
    if (tab === "buddies") loadBuddies();
  }

  function panel(which) {
    if (which === "goals") return goalsPanel();
    if (which === "locker") return lockerPanel();
    if (which === "buddies") return buddiesPanel();
    if (which === "profile") return profilePanel();
    return ridePanel();
  }

  function ridePanel() {
    var s = save;
    var daily = C.dailyFor(C.dayKey());
    var unlocked = C.unlockedWorlds(s);
    if (unlocked.indexOf(board) < 0) board = "skate";
    var worlds = C.WORLD_IDS.map(function (w) {
      var W = C.WORLDS[w];
      var open = unlocked.indexOf(w) >= 0;
      return '<button type="button" class="brd-world' + (board === w ? " is-on" : "") + (open ? "" : " is-locked") + '" data-world="' + w + '"' + (open ? "" : ' aria-disabled="true"') + ">" +
        worldIcon(w) + "<b>" + W.name + "</b><span>" + (open ? W.sport + " · best " + fmt(s.best[w]) : "Level " + W.unlock) + "</span></button>";
    }).join("");
    var dc = daily.course;
    return '<div class="brd-me">' +
      '<canvas class="brd-me-pic" data-rider="' + s.rider + '" data-deck="' + s.deck + '" width="80" height="80" aria-hidden="true"></canvas>' +
      '<div class="brd-me-copy"><p class="brd-me-name">' + esc(s.name) + ' <span>@' + esc(s.handle) + "</span></p>" +
      '<p class="brd-me-stats"><b>Level ' + s.level + "</b> · Rank ×" + C.rankOf(s) + " · " + fmt(s.floppies) + " floppies · " + s.streak.count + "-day streak</p>" + xpBar(s) + "</div></div>" +
      '<div class="brd-worlds">' + worlds + "</div>" +
      '<p class="brd-world-blurb">' + esc(C.WORLDS[board].blurb) + "</p>" +
      '<div class="brd-daily"><div>' + worldIcon(dc.world) + "</div><div><b>Daily Course · " + C.WORLDS[dc.world].name + "</b><span>Same course for every rider today. Target " + fmt(dc.target) + " · your best " + fmt(s.daily.courseBest) + "</span></div>" +
      '<button type="button" class="brd-btn" data-act="daily">Ride daily</button></div>' +
      '<div class="brd-actions"><span class="brd-small brd-keys">Enter to ride</span><button type="button" class="brd-btn brd-btn-default" data-act="ride">Ride ' + C.WORLDS[board].name + "</button></div>";
  }

  function goalsPanel() {
    var s = save;
    var key = C.dayKey();
    var daily = C.dailyFor(key);
    var dl = daily.list.map(function (d) {
      var done = s.daily.done[d.id];
      return '<li class="' + (done ? "is-done" : "") + '"><i class="brd-check" aria-hidden="true"></i><span>' + esc(d.text) + '</span><em>+' + d.reward.floppies + " · " + d.reward.xp + " XP</em></li>";
    }).join("");
    var missions = s.missions.map(function (slot) {
      var m = C.missionAt(slot.i);
      var prog = m.scope === "total" ? Math.min(1, slot.progress / m.target) : 0;
      return '<li><i class="brd-check" aria-hidden="true"></i><span>' + esc(m.text) + (m.scope === "total" ? ' <small>' + fmt(slot.progress) + "/" + fmt(m.target) + "</small>" : "") +
        (m.scope === "total" ? '<span class="brd-meter brd-meter--thin"><span style="width:' + (prog * 100).toFixed(0) + '%"></span></span>' : "") + "</span><em>+" + m.reward + "</em></li>";
    }).join("");
    var toRank = C.MISSIONS_PER_RANK - (s.missionsDone % C.MISSIONS_PER_RANK);
    var streak = C.STREAK_REWARDS.map(function (amt, i) {
      var day = ((s.streak.count - 1) % 7 + 7) % 7;
      var cls = i < day ? "is-past" : i === day ? "is-now" : "";
      return '<li class="' + cls + '"><b>Day ' + (i + 1) + "</b><span>" + amt + "</span></li>";
    }).join("");
    var left = 24 - new Date().getUTCHours();
    return '<h2 class="brd-h">Daily challenges <span class="brd-small">new set in ' + left + "h</span></h2>" +
      '<ul class="brd-goals">' + dl + "</ul>" +
      '<p class="brd-small">Finish all three for a Daily Sweep: +' + C.DAILY_SWEEP.floppies + " floppies" + (s.daily.sweep ? " ✓" : "") + ".</p>" +
      '<h2 class="brd-h">Missions <span class="brd-small">Rank ×' + C.rankOf(s) + " · " + toRank + " more to rank up</span></h2>" +
      '<ul class="brd-goals brd-goals--missions">' + missions + "</ul>" +
      '<p class="brd-small">Your rank multiplies every point you score.</p>' +
      '<h2 class="brd-h">Login streak</h2><ol class="brd-streak">' + streak + "</ol>";
  }

  function lockerPanel() {
    var s = save;
    var riders = C.RIDERS.map(function (r) {
      var owned = s.owned.riders.indexOf(r.id) >= 0;
      var on = s.rider === r.id;
      var label = on ? "Riding" : owned ? "Ride" : s.level < r.level ? "Level " + r.level : r.price ? r.price + " floppies" : "Level " + r.level;
      return '<button type="button" class="brd-item' + (on ? " is-on" : "") + (owned ? "" : " is-locked") + '" data-kind="rider" data-id="' + r.id + '">' +
        '<canvas data-rider="' + r.id + '" data-deck="' + s.deck + '" width="80" height="80" aria-hidden="true"></canvas><b>' + esc(r.name) + "</b><span>" + esc(label) + "</span></button>";
    }).join("");
    var decks = C.DECKS.map(function (d) {
      var owned = s.owned.decks.indexOf(d.id) >= 0;
      var on = s.deck === d.id;
      var label = on ? "On board" : owned ? "Use" : s.level < d.level ? "Level " + d.level : d.price ? d.price + " floppies" : "Level " + d.level;
      return '<button type="button" class="brd-item brd-item--deck' + (on ? " is-on" : "") + (owned ? "" : " is-locked") + '" data-kind="deck" data-id="' + d.id + '">' +
        '<canvas data-deckview="' + d.id + '" width="108" height="36" aria-hidden="true"></canvas><b>' + esc(d.name) + "</b><span>" + esc(label) + "</span></button>";
    }).join("");
    return '<p class="brd-small">You have <b>' + fmt(s.floppies) + "</b> floppies. Level-up rewards unlock on their own.</p>" +
      '<h2 class="brd-h">Riders</h2><div class="brd-grid">' + riders + "</div>" +
      '<h2 class="brd-h">Decks</h2><div class="brd-grid brd-grid--decks">' + decks + "</div>";
  }

  function buddiesPanel() {
    if (!saveKey) {
      if (online === false) {
        return '<div class="brd-note"><b>The Buddy List is offline.</b><p>Your save is safe on this computer. Buddies, leaderboards and dares come back when the server does.</p></div>' +
          '<div class="brd-actions"><button type="button" class="brd-btn" data-act="retry-online">Try again</button></div>';
      }
      return '<div class="brd-note"><b>Put @' + esc(save.handle) + ' online</b><p>Claim your handle so buddies can find you, and get a save key to play on any computer.</p></div>' +
        '<div class="brd-actions"><button type="button" class="brd-btn brd-btn-default" data-act="go-online">Go online</button></div><p class="brd-err" id="brdErr" role="alert"></p>';
    }
    return '<form class="brd-add" data-form="buddy"><label for="brdBuddy">Add a buddy by handle</label><div><input id="brdBuddy" name="handle" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="handle" maxlength="16"/><button type="submit" class="brd-btn">Add</button></div>' +
      '<p class="brd-small">Your handle is <b>@' + esc(save.handle) + "</b>. Share it.</p><p class=\"brd-err\" id=\"brdErr\" role=\"alert\"></p></form>" +
      '<div id="brdBuddyList"><p class="brd-small">Loading buddies…</p></div>' +
      '<h2 class="brd-h">Dares</h2><div id="brdInbox"><p class="brd-small">Loading…</p></div>' +
      '<h2 class="brd-h">Leaderboards</h2><div class="brd-seg" role="group" aria-label="Leaderboard">' +
      ["daily", "skate", "snow", "surf"].map(function (b) {
        return '<button type="button" class="brd-seg-btn" data-board="' + b + '">' + (b === "daily" ? "Daily" : C.WORLDS[b].name) + "</button>";
      }).join("") + '</div><div id="brdBoard"></div>';
  }

  function profilePanel() {
    var s = save;
    var t = s.totals;
    var rows = [
      ["Runs", t.runs], ["Distance", fmt(t.meters) + " m"], ["Tricks landed", t.tricks], ["Floppies collected", t.floppies],
      ["Grind time", fmt(t.grind) + " s"], ["Air time", fmt(t.air) + " s"], ["Dares won", t.daresWon + " / " + t.dares], ["Wipeouts", t.crashes],
    ].map(function (r) { return "<tr><th>" + r[0] + "</th><td>" + (typeof r[1] === "number" ? fmt(r[1]) : r[1]) + "</td></tr>"; }).join("");
    var keyBox = saveKey
      ? '<div class="brd-key"><span>Save key</span><code id="brdKey" data-key="' + esc(saveKey) + '">••••-••••-••••-••••</code><button type="button" class="brd-btn brd-btn-sm" data-act="show-key">Show</button><button type="button" class="brd-btn brd-btn-sm" data-act="copy-key">Copy</button></div>' +
        '<p class="brd-small">Like a password from an old game: type it on another computer to load this rider. Keep it secret.</p>'
      : '<p class="brd-small">This rider only lives on this computer. Go online from the Buddies tab to get a save key.</p>';
    return '<form class="brd-form" data-form="name"><label for="brdName">Display name</label><div><input id="brdName" name="name" maxlength="20" value="' + esc(s.name) + '"/><button type="submit" class="brd-btn">Save</button></div></form>' +
      '<p class="brd-small">Handle <b>@' + esc(s.handle) + "</b> · Level " + s.level + " · " + fmt(s.xp) + " XP</p>" + keyBox +
      '<table class="brd-table">' + rows + "</table>" +
      '<h2 class="brd-h">Best scores</h2><table class="brd-table">' + C.WORLD_IDS.map(function (w) { return "<tr><th>" + C.WORLDS[w].name + "</th><td>" + fmt(s.best[w]) + "</td></tr>"; }).join("") + "</table>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="restore">Load another rider…</button><button type="button" class="brd-btn" data-act="signout">Sign out</button></div>';
  }

  function showWelcome(err) {
    state = "menu";
    var riders = C.RIDERS.filter(function (r) { return r.starter; }).map(function (r, i) {
      return '<label class="brd-pick"><input type="radio" name="rider" value="' + r.id + '"' + (i === 0 ? " checked" : "") + '/><canvas data-rider="' + r.id + '" width="80" height="80" aria-hidden="true"></canvas><b>' + r.name + "</b><span>" + esc(r.blurb) + "</span></label>";
    }).join("");
    showDialog("Welcome to Boardroom",
      '<form class="brd-welcome" data-form="welcome">' +
      '<p>Skate the street, ride the peak, surf the swell. Land tricks, finish challenges, level up, and dare your buddies to beat you.</p>' +
      '<fieldset class="brd-picks"><legend>Pick your rider</legend>' + riders + "</fieldset>" +
      '<label for="brdHandle">Handle</label><input id="brdHandle" name="handle" required minlength="3" maxlength="15" pattern="[A-Za-z0-9_]{3,15}" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="3–15 letters, numbers or _" data-autofocus/>' +
      '<label for="brdNewName">Display name <span class="brd-small">(optional)</span></label><input id="brdNewName" name="name" maxlength="20" placeholder="What your buddies see"/>' +
      '<p class="brd-err" id="brdErr" role="alert">' + esc(err || "") + "</p>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="restore">I have a save key</button><button type="submit" class="brd-btn brd-btn-default">Create profile</button></div>' +
      "</form>", "brd-dlg--menu");
  }

  function showRestore(err) {
    showDialog("Load a rider",
      '<form class="brd-welcome" data-form="restore"><p>Type the save key from your other computer.</p>' +
      '<label for="brdKeyIn">Save key</label><input id="brdKeyIn" name="key" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" data-autofocus/>' +
      '<p class="brd-err" id="brdErr" role="alert">' + esc(err || "") + "</p>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="back">Cancel</button><button type="submit" class="brd-btn brd-btn-default">Load</button></div></form>');
  }

  function showPause() {
    state = "pause";
    keys = {};
    jumpHeld = false;
    showDialog("Paused",
      '<div class="brd-alert"><svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="6" fill="#ddd" stroke="#000" stroke-width="2"/><rect x="15" y="13" width="6" height="22" fill="#111"/><rect x="27" y="13" width="6" height="22" fill="#111"/></svg>' +
      "<div><p>Score <b>" + fmt(Math.floor(run.score)) + "</b> · " + fmt(Math.floor(run.meters)) + " m</p><p class=\"brd-small\">Space to resume</p></div></div>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="quit">End run</button><button type="button" class="brd-btn brd-btn-default" data-act="resume">Resume</button></div>');
  }

  function showResults() {
    var r = lastReport;
    var s = save;
    var title = r.dare ? (r.dare.won ? "You beat @" + r.dare.from + "!" : "@" + r.dare.from + " still wins.") : lastRun.kind === "daily" ? "Daily Course" : "Wipeout.";
    var icon = r.dare && r.dare.won || r.newBest
      ? '<svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="3" width="30" height="38" rx="4" fill="#e6e2d8" stroke="#000" stroke-width="2"/><rect x="14" y="8" width="20" height="16" fill="#111"/><circle cx="20" cy="14" r="1.6" fill="#7CFF6B"/><circle cx="28" cy="14" r="1.6" fill="#7CFF6B"/><path d="M19 18q5 4 10 0" fill="none" stroke="#7CFF6B" stroke-width="1.6"/><rect x="12" y="41" width="24" height="4" fill="#bbb" stroke="#000" stroke-width="1.5"/></svg>'
      : '<svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="22" cy="28" r="15" fill="#111"/><path d="M14 22a9 9 0 0 1 8-5" fill="none" stroke="#fff" stroke-width="2"/><path d="M31 16q6-9 12-4" fill="none" stroke="#111" stroke-width="2.5"/><path d="M42 6l2 4 4 1-4 2-1 4-2-4-4-1 4-2z" fill="#ffb800" stroke="#000" stroke-width=".8"/></svg>';
    var lines = [];
    r.levelUps.forEach(function (lu) {
      var bits = ["+" + lu.floppies + " floppies"];
      lu.worlds.forEach(function (w) { bits.push(C.WORLDS[w].name + " (" + C.WORLDS[w].sport + ") unlocked"); });
      lu.riders.forEach(function (id) { bits.push(C.findById(C.RIDERS, id).name + " joins the crew"); });
      lu.decks.forEach(function (id) { bits.push(C.findById(C.DECKS, id).name + " deck"); });
      lines.push('<li class="brd-lvl"><b>Level ' + lu.level + "!</b> " + esc(bits.join(" · ")) + "</li>");
    });
    r.missions.forEach(function (m) { lines.push("<li><b>Mission</b> " + esc(m.text) + " <em>+" + m.reward + "</em></li>"); });
    r.dailies.forEach(function (d) { lines.push("<li><b>Daily</b> " + esc(d.text) + " <em>+" + d.reward.floppies + "</em></li>"); });
    if (r.sweep) lines.push("<li><b>Daily Sweep!</b> All three done <em>+" + C.DAILY_SWEEP.floppies + "</em></li>");
    if (r.rankAfter > r.rankBefore) lines.push('<li class="brd-lvl"><b>Rank up!</b> Every point now counts ×' + r.rankAfter + "</li>");
    if (r.dare) lines.push("<li><b>Dare</b> " + (r.dare.won ? "Won. +75 floppies" : "Target was " + fmt(r.dare.target) + ". Run it back.") + "</li>");
    var canDare = saveKey && lastRun.kind === "free";
    var dareBtn = canDare ? '<button type="button" class="brd-btn" data-act="dare-pick">' + (lastRun.dareTo ? "Send dare to @" + esc(lastRun.dareTo) : "Dare a buddy…") + "</button>" : "";
    showDialog(title,
      '<div class="brd-alert">' + icon + '<div><p class="brd-big">' + fmt(lastRun.score) + (r.newBest ? ' <span class="brd-new">New best</span>' : "") + "</p>" +
      '<p class="brd-small">' + fmt(Math.floor(run.meters)) + " m · " + run.floppies + " floppies · " + run.tricks + " tricks" + (run.combo > 1 ? " · best combo ×" + run.combo : "") + " · +" + r.xp + " XP</p>" +
      "<p><b>Level " + s.level + "</b></p>" + xpBar(s) + "</div></div>" +
      (lines.length ? '<ul class="brd-report">' + lines.join("") + "</ul>" : "") +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="menu">Menu</button>' + dareBtn + '<button type="button" class="brd-btn brd-btn-default" data-act="again">Ride again</button></div>', "brd-dlg--results");
  }

  function showDarePicker() {
    showDialog("Dare a buddy", '<p class="brd-small">They ride your exact course with your ghost alongside. Beat ' + fmt(lastRun.score) + " to win.</p><div id=\"brdDareList\"><p class=\"brd-small\">Loading…</p></div>" +
      '<div class="brd-actions"><button type="button" class="brd-btn" data-act="results">Back</button></div>');
    api("buddies").then(function (res) {
      var el = $("brdDareList");
      if (!el) return;
      if (!res.ok) { el.innerHTML = '<p class="brd-err">' + esc(res.error) + "</p>"; return; }
      buddiesCache = res.data;
      if (!res.data.buddies.length) { el.innerHTML = '<p>No buddies yet. Add one from the Buddies tab.</p>'; return; }
      el.innerHTML = '<ul class="brd-list">' + res.data.buddies.map(function (b) {
        return '<li><canvas data-rider="' + esc(b.rider) + '" data-deck="' + esc(b.deck) + '" data-scale="1" width="40" height="40" aria-hidden="true"></canvas><span><b>' + esc(b.name) + "</b> @" + esc(b.handle) + ' · L' + b.level + '</span><button type="button" class="brd-btn brd-btn-sm" data-act="dare-send" data-handle="' + esc(b.handle) + '">Dare</button></li>';
      }).join("") + "</ul>";
      hydratePreviews(el);
    });
  }

  function sendDare(handle, btn) {
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    api("dare", { to: handle, world: lastRun.world, seed: lastRun.seed, score: lastRun.score, ghost: lastRun.ghost }).then(function (res) {
      if (res.ok) {
        toast("Dare sent", "@" + handle + " has to beat " + fmt(lastRun.score));
        lastRun.kind = "sent";
        showResults();
      } else if (btn) {
        btn.textContent = res.error;
      }
    });
  }

  function loadBuddies() {
    api("buddies").then(function (res) {
      var el = $("brdBuddyList");
      if (!el) return;
      if (!res.ok) {
        el.innerHTML = '<p class="brd-err">' + esc(res.error) + "</p>";
        return;
      }
      buddiesCache = res.data;
      var me = res.data.me;
      var rows = res.data.buddies.concat([Object.assign({ me: true }, me)]).sort(function (a, b) { return b.daily - a.daily || b.level - a.level; });
      el.innerHTML = res.data.buddies.length
        ? '<table class="brd-table brd-table--buddies"><thead><tr><th>Rider</th><th>Lvl</th><th>Today</th><th>Street</th><th>Peak</th><th>Swell</th><th></th></tr></thead><tbody>' +
          rows.map(function (b) {
            return "<tr" + (b.me ? ' class="is-me"' : "") + '><th><canvas data-rider="' + esc(b.rider) + '" data-deck="' + esc(b.deck) + '" data-scale="1" width="40" height="40" aria-hidden="true"></canvas><span><b>' + esc(b.name) + "</b>@" + esc(b.handle) + "</span></th><td>" + b.level + "</td><td>" + fmt(b.daily || 0) + "</td>" +
              C.WORLD_IDS.map(function (w) { return "<td>" + fmt((b.best && b.best[w]) || 0) + "</td>"; }).join("") +
              "<td>" + (b.me ? "" : '<button type="button" class="brd-btn brd-btn-sm" data-act="dare-ride" data-handle="' + esc(b.handle) + '">Dare</button>') + "</td></tr>";
          }).join("") + "</tbody></table>"
        : '<p class="brd-small">No buddies yet. Add a friend\'s handle above. Adding works both ways.</p>';
      hydratePreviews(el);
    });
    loadInbox();
    loadBoard("daily");
  }

  function loadInbox() {
    api("inbox").then(function (res) {
      var el = $("brdInbox");
      if (!res.ok) { if (el) el.innerHTML = '<p class="brd-err">' + esc(res.error) + "</p>"; return; }
      var dares = res.data.dares;
      inboxCache = { dares: dares, pending: dares.filter(function (d) { return !d.mine && !d.result; }).length };
      if (!el) return;
      if (!dares.length) { el.innerHTML = '<p class="brd-small">No dares yet. Finish a run and dare a buddy to beat it.</p>'; return; }
      el.innerHTML = '<ul class="brd-list brd-list--dares">' + dares.map(function (d) {
        var w = C.WORLDS[d.world].name;
        var status;
        var action = "";
        if (d.mine) {
          status = d.result ? (d.result.won ? "@" + d.to + " beat you with " + fmt(d.result.score) : "@" + d.to + " fell short: " + fmt(d.result.score)) : "Waiting on @" + d.to;
          return "<li><span><b>You → @" + esc(d.to) + "</b> · " + w + " · " + fmt(d.score) + "<br/><small>" + esc(status) + "</small></span></li>";
        }
        status = d.result ? (d.result.won ? "You won with " + fmt(d.result.score) : "You lost with " + fmt(d.result.score)) : "Beat " + fmt(d.score);
        if (!d.result) action = '<button type="button" class="brd-btn brd-btn-sm brd-btn-default" data-act="dare-play" data-id="' + esc(d.id) + '">Ride</button>';
        return "<li><span><b>@" + esc(d.from) + " dares you</b> · " + w + "<br/><small>" + esc(status) + "</small></span>" + action + "</li>";
      }).join("") + "</ul>";
    });
  }

  function loadBoard(which) {
    dlgBody.querySelectorAll(".brd-seg-btn").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-board") === which); });
    var el = $("brdBoard");
    if (el) el.innerHTML = '<p class="brd-small">Loading…</p>';
    api("leaderboard", { board: which }).then(function (res) {
      el = $("brdBoard");
      if (!el) return;
      if (!res.ok) { el.innerHTML = '<p class="brd-err">' + esc(res.error) + "</p>"; return; }
      var rows = res.data.rows;
      el.innerHTML = rows.length
        ? '<table class="brd-table brd-table--board"><tbody>' + rows.map(function (r) {
            return "<tr" + (save && r.handle === save.handle ? ' class="is-me"' : "") + "><td>" + r.place + "</td><th>" + esc(r.name) + " <small>@" + esc(r.handle) + "</small></th><td>L" + r.level + "</td><td>" + fmt(r.score) + "</td></tr>";
          }).join("") + "</tbody></table>"
        : '<p class="brd-small">' + (which === "daily" ? "Nobody has ridden today's course yet. Be first." : "No scores yet.") + "</p>";
    });
  }

  function setErr(msg) {
    var el = $("brdErr");
    if (el) el.textContent = msg || "";
  }

  function riderOrDeck(kind, id) {
    var owned = kind === "rider" ? save.owned.riders : save.owned.decks;
    if (owned.indexOf(id) >= 0) {
      if (kind === "rider") save.rider = id;
      else save.deck = id;
      sfx(660, 0.06, "square", 0.04);
      persist();
      showMenu("locker");
      return;
    }
    var err = C.buy(save, kind, id);
    var item = C.findById(kind === "rider" ? C.RIDERS : C.DECKS, id);
    if (!err) {
      if (kind === "rider") save.rider = id;
      else save.deck = id;
      chime([523, 659, 784, 1047], 0.06);
      toast("Unlocked", item.name);
      persist(true);
      showMenu("locker");
    } else {
      sfx(140, 0.15, "square", 0.04);
      toast(item.name, err === "level" ? "Reach level " + item.level + " first." : err === "floppies" ? "You need " + item.price + " floppies." : "Level-up reward at level " + item.level + ".");
    }
  }

  dlg.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-world],[data-act],[data-kind],[data-board]");
    if (!t || !dlg.contains(t)) return;
    if (t.hasAttribute("data-tab")) { showMenu(t.getAttribute("data-tab")); return; }
    if (t.hasAttribute("data-board")) { loadBoard(t.getAttribute("data-board")); return; }
    if (t.hasAttribute("data-world")) {
      var w = t.getAttribute("data-world");
      if (C.unlockedWorlds(save).indexOf(w) < 0) { toast(C.WORLDS[w].name + " is locked", "Reach level " + C.WORLDS[w].unlock + "."); return; }
      board = w;
      save.lastWorld = w;
      showMenu("ride");
      return;
    }
    if (t.hasAttribute("data-kind")) { riderOrDeck(t.getAttribute("data-kind"), t.getAttribute("data-id")); return; }
    var act = t.getAttribute("data-act");
    switch (act) {
      case "ride": startRun("free", { world: board }); break;
      case "daily":
        var dc = C.dailyFor(C.dayKey()).course;
        startRun("daily", { world: dc.world, seed: dc.seed });
        break;
      case "again":
        if (lastRun && lastRun.kind === "daily") startRun("daily", { world: lastRun.world, seed: lastRun.seed });
        else if (lastRun && lastRun.kind === "dare") startRun("practice", { world: lastRun.world, seed: lastRun.seed, dare: lastRun.dare });
        else startRun("free", { world: lastRun ? lastRun.world : board, dareTo: lastRun && lastRun.dareTo });
        break;
      case "menu": showMenu("ride"); break;
      case "results": showResults(); break;
      case "resume": state = "play"; hideDialog(); break;
      case "quit": finishRun(); break;
      case "dare-pick":
        if (lastRun.dareTo) sendDare(lastRun.dareTo, t);
        else showDarePicker();
        break;
      case "dare-send": sendDare(t.getAttribute("data-handle"), t); break;
      case "dare-ride": startRun("free", { world: board, dareTo: t.getAttribute("data-handle") }); break;
      case "dare-play":
        t.disabled = true;
        api("dare-get", { id: t.getAttribute("data-id") }).then(function (res) {
          if (!res.ok) { toast("Dare", res.error); t.disabled = false; return; }
          startRun("dare", { world: res.data.dare.world, seed: res.data.dare.seed, dare: res.data.dare });
        });
        break;
      case "go-online":
      case "retry-online":
        t.disabled = true;
        goOnline(save.handle).then(function (res) {
          if (res.ok) { toast("You're online", "Handle @" + save.handle + " is yours."); showMenu("buddies"); return; }
          if (res.code === "TAKEN") { showRename(); return; }
          showMenu("buddies");
          setErr(res.code === "OFFLINE" ? "" : res.error);
        });
        break;
      case "show-key":
        var k = $("brdKey");
        if (k) k.textContent = k.textContent.indexOf("•") >= 0 ? k.getAttribute("data-key") : "••••-••••-••••-••••";
        break;
      case "copy-key":
        try { navigator.clipboard.writeText(saveKey).then(function () { toast("Copied", "Save key is on the clipboard."); }); } catch (err) {}
        break;
      case "restore": showRestore(); break;
      case "back": if (save) showMenu("profile"); else showWelcome(); break;
      case "signout":
        if (!window.confirm(saveKey ? "Sign out on this computer? You'll need your save key to load this rider again." : "This rider has no save key and will be gone for good. Sign out anyway?")) return;
        try { localStorage.removeItem(SAVE_KEY); } catch (err2) {}
        setKey("");
        save = null;
        buddiesCache = inboxCache = null;
        showWelcome();
        break;
    }
  });

  function showRename() {
    showDialog("Handle taken",
      '<form class="brd-welcome" data-form="rename"><p>Someone already rides as @' + esc(save.handle) + ". Pick another handle to go online.</p>" +
      '<label for="brdHandle">Handle</label><input id="brdHandle" name="handle" required minlength="3" maxlength="15" pattern="[A-Za-z0-9_]{3,15}" autocapitalize="off" spellcheck="false" data-autofocus/>' +
      '<p class="brd-err" id="brdErr" role="alert"></p><div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="menu">Cancel</button><button type="submit" class="brd-btn brd-btn-default">Go online</button></div></form>');
  }

  dlg.addEventListener("submit", function (e) {
    var form = e.target.closest("form[data-form]");
    if (!form) return;
    e.preventDefault();
    var kind = form.getAttribute("data-form");
    var data = new FormData(form);
    var btn = form.querySelector("[type=submit]");
    if (kind === "welcome" || kind === "rename") {
      var handle = C.normalizeHandle(data.get("handle"));
      if (!C.HANDLE_RE.test(handle)) { setErr("Handles are 3–15 letters, numbers or _."); return; }
      if (btn) btn.disabled = true;
      if (kind === "welcome") {
        save = C.newSave({ handle: handle, name: data.get("name"), rider: data.get("rider") });
        storeLocal();
      } else {
        save.handle = handle;
      }
      goOnline(handle).then(function (res) {
        if (btn) btn.disabled = false;
        if (!res.ok && res.code === "TAKEN") {
          if (kind === "welcome") { save = null; try { localStorage.removeItem(SAVE_KEY); } catch (err) {} }
          setErr("@" + handle + " is taken. Try another.");
          return;
        }
        if (!res.ok && res.code !== "OFFLINE") {
          if (kind === "welcome" && online !== false) { setErr(res.error); save = null; return; }
        }
        storeLocal();
        if (res.ok) toast("Profile created", "Welcome, @" + save.handle + ". Your save key is in Profile.");
        else toast("Playing offline", "Your rider is saved on this computer.");
        tab = "ride";
        showMenu("ride");
      });
    } else if (kind === "restore") {
      var key = String(data.get("key") || "");
      if (btn) btn.disabled = true;
      var prevKey = saveKey;
      saveKey = key;
      api("restore", { key: key }).then(function (res) {
        if (btn) btn.disabled = false;
        if (!res.ok) {
          saveKey = prevKey;
          setErr(res.code === "OFFLINE" ? "The server is offline. Try again later." : res.error);
          return;
        }
        setKey(res.data.key);
        save = C.normalizeSave(res.data.save);
        storeLocal();
        toast("Welcome back", "@" + save.handle + " loaded.");
        showMenu("ride");
      });
    } else if (kind === "name") {
      save.name = C.cleanName(data.get("name")) || save.handle;
      persist(true);
      toast("Saved", "You're " + save.name + ".");
    } else if (kind === "buddy") {
      var h = C.normalizeHandle(data.get("handle"));
      if (!h) return;
      if (btn) btn.disabled = true;
      api("buddy-add", { handle: h }).then(function (res) {
        if (btn) btn.disabled = false;
        if (!res.ok) { setErr(res.error); return; }
        toast("Buddy added", res.data.buddy.name + " (@" + h + ")");
        form.reset();
        setErr("");
        loadBuddies();
      });
    }
  });

  /* Loop ------------------------------------------------------------------ */

  var last = 0;
  function frame(now) {
    var real = last ? Math.min(0.033, (now - last) / 1000) : 0.016;
    last = now;
    clock += real;
    if (state === "play") {
      update(real);
      tickFx(real);
      paintHud();
    } else if (state === "over") {
      update(real);
      tickFx(real);
      if (clock - deadAt > 1.1) finishRun();
    } else {
      tickFx(real);
    }
    draw(real);
    requestAnimationFrame(frame);
  }

  /* Input ----------------------------------------------------------------- */

  var DIRS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", KeyA: "left", KeyD: "right", KeyS: "down" };

  function typing(e) {
    var tag = (e.target && e.target.tagName) || "";
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);
  }

  window.addEventListener("keydown", function (e) {
    if (typing(e)) return;
    if (e.target && e.target.closest && e.target.closest("#nav, #navDrawer")) return;
    if (state === "play") {
      if (e.code === "Space" || e.code === "KeyW" || e.code === "KeyZ") {
        e.preventDefault();
        if (!e.repeat) { jumpHeld = true; jump(); }
        return;
      }
      if (DIRS[e.code]) {
        e.preventDefault();
        if (!e.repeat) trick(DIRS[e.code]);
        if (e.code === "ArrowUp") jumpHeld = true;
        return;
      }
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); showPause(); }
      return;
    }
    if (state === "pause" && (e.code === "Space" || e.code === "Escape" || e.code === "KeyP")) {
      e.preventDefault();
      state = "play";
      hideDialog();
      return;
    }
    if ((state === "results" || state === "menu") && !dlg.hidden && (e.code === "Space" || e.code === "Enter")) {
      var target = e.target && e.target.closest && e.target.closest("button, a");
      if (target && dlg.contains(target)) return;
      var def = dlgBody.querySelector(".brd-btn-default");
      if (def && !def.closest("form")) {
        e.preventDefault();
        def.click();
      }
    }
  }, true);
  window.addEventListener("keyup", function (e) {
    if (e.code === "Space" || e.code === "KeyW" || e.code === "KeyZ" || e.code === "ArrowUp") jumpHeld = false;
  });
  window.addEventListener("blur", function () { if (state === "play") showPause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden && state === "play") showPause(); });
  hud.pause.addEventListener("click", function () {
    hud.pause.blur();
    if (state === "play") showPause();
    else if (state === "pause") { state = "play"; hideDialog(); }
  });

  canvas.tabIndex = 0;
  var swipe = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "play") return;
    e.preventDefault();
    swipe = { x: e.clientX, y: e.clientY, used: false, id: e.pointerId };
    jumpHeld = true;
    jump();
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!swipe || swipe.used || state !== "play") return;
    var dx = e.clientX - swipe.x;
    var dy = e.clientY - swipe.y;
    var min = Math.max(18, canvas.getBoundingClientRect().width * 0.03);
    if (Math.abs(dx) < min && Math.abs(dy) < min) return;
    swipe.used = true;
    trick(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  });
  function endSwipe() { swipe = null; jumpHeld = false; }
  canvas.addEventListener("pointerup", endSwipe);
  canvas.addEventListener("pointercancel", endSwipe);

  /* Boot ------------------------------------------------------------------ */

  loadLocal();
  if (save) {
    C.openDay(save, C.dayKey());
    board = save.lastWorld && C.unlockedWorlds(save).indexOf(save.lastWorld) >= 0 ? save.lastWorld : "skate";
  }
  showMenu("ride");
  if (saveKey) {
    syncNow().then(function () { if (state === "menu" && !dlg.hidden && save) showMenu(tab); });
    api("inbox").then(function (res) {
      if (res.ok) {
        inboxCache = { dares: res.data.dares, pending: res.data.dares.filter(function (d) { return !d.mine && !d.result; }).length };
        if (inboxCache.pending) toast("You've been dared", inboxCache.pending + " dare" + (inboxCache.pending > 1 ? "s" : "") + " waiting in Buddies.");
        if (state === "menu" && !dlg.hidden && save && tab === "ride") showMenu("ride");
      }
    });
  } else if (save) {
    api("leaderboard", { board: "daily" });
  }
  paintHud(true);
  requestAnimationFrame(frame);
})();
