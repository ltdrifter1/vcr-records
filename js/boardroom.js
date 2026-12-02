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
  var rootEl = document.getElementById("brd") || screenEl;
  var worldCanvas = document.getElementById("brdWorld");
  var world3d = null;
  if (window.Boardroom3D && worldCanvas) {
    try { world3d = window.Boardroom3D.create(worldCanvas); } catch (e) { world3d = null; }
  }
  function use3d() {
    return !!(world3d && world3d.active && world3d.active());
  }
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
  var cam = { x: 0, y: 0, look: 0 };
  var coach = null;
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
  var freeze = 0;
  var runRank = 1;
  var punch = 0;
  var downHeld = false;
  var pbRec = [];
  var pb = null;
  var rival = null;
  var chase = [];
  var chaseAt = 0;
  var passed = [];
  var bestBefore = 0;
  var bestCalled = false;
  var flopChain = 0;
  var flopAt = -9;
  var sessionLeft = 0;
  var letterMask = 0;
  var overtime = 0;
  var nearShown = {};
  var pills = [];
  var coarse = false;
  try { coarse = window.matchMedia("(pointer: coarse)").matches; } catch (e) {}

  var GRIND_NAMES = { rail: "50-50", ledge: "Nosegrind", box: "Boardslide", log: "Log Ride" };
  var STRIPES = ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"];
  var PB_PREFIX = "boardroom.pb.";

  function buzz(pattern) {
    if (!coarse || reduce || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (e) {}
  }

  /* Personal-best ghosts are stored as [x, height above ground, pose, score] so they
     ride any course in a world, not just the seed they were recorded on. */
  function pbSlot(kind, world) {
    return kind === "daily" ? "daily" : kind === "free" ? world : kind === "session" ? "session-" + world : "";
  }
  function loadPb(kind, world, seed) {
    var slot = pbSlot(kind, world);
    if (!slot) return null;
    try {
      var p = JSON.parse(localStorage.getItem(PB_PREFIX + slot) || "null");
      if (!p || !Array.isArray(p.g) || p.g.length < 8) return null;
      if (slot === "daily" && (p.date !== C.dayKey() || p.seed !== seed)) return null;
      return p;
    } catch (e) { return null; }
  }
  function storePb(kind, world, seed, score) {
    var slot = pbSlot(kind, world);
    if (!slot || pbRec.length < 8) return;
    var old = loadPb(kind, world, seed);
    if (old && old.score >= score) return;
    try { localStorage.setItem(PB_PREFIX + slot, JSON.stringify({ score: score, seed: seed, date: C.dayKey(), g: pbRec })); } catch (e) {}
  }

  function newRider() {
    return {
      x: 60, y: 0, vy: 0, v: 210, lat: 0, latV: 0, grounded: true, grind: null, air: 0,
      trick: null, queued: null, combo: null, land: 0, stun: 0, invuln: 0,
      lives: 3, shield: false, magnet: 0, doubler: 0, crouch: 0, bailSpin: 0,
      board: null, prevY: 0, prevX: 0, clean: 0, armPhase: 0, face: 0,
      manual: 0, manualDone: false, lastTrickEnd: -9, fever: 0, feverMeter: 0, zone: 0,
      cleared: [], offRail: false, bal: 0, balV: 0, balT: 0,
    };
  }

  function startRun(kind, opts) {
    opts = opts || {};
    var world = opts.world || "skate";
    var seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 4294967296) >>> 0;
    mode = { kind: kind, dare: opts.dare || null, dareTo: opts.dareTo || "", missions: !!opts.missions };
    course = new C.Course(world, seed, { tape: kind === "session" });
    run = C.emptyRun(world, { daily: kind === "daily", session: kind === "session", seed: seed });
    rider = newRider();
    sessionLeft = kind === "session" ? C.SESSION_TIME : 0;
    overtime = 0;
    letterMask = 0;
    nearShown = {};
    pills = [];
    rootEl.classList.toggle("is-session", kind === "session");
    rider.y = course.ground(rider.x);
    snapCam();
    if (world3d && world3d.setWorld) world3d.setWorld(world);
    if (screenEl) screenEl.classList.add("is-3d");
    parts = [];
    pops = [];
    flash = 0;
    shake = 0;
    runTime = 0;
    ghostRec = [];
    pbRec = [];
    ghostAt = 0;
    goalsSeen = {};
    freeze = 0;
    punch = 0;
    flopChain = 0;
    chase = [];
    chaseAt = 0;
    passed = [];
    rival = null;
    bestCalled = false;
    ghost = opts.dare && opts.dare.ghost && opts.dare.ghost.length ? opts.dare.ghost : null;
    runRank = save && C.rankCounts(kind) ? C.rankOf(save) : 1;
    pb = loadPb(kind, world, seed);
    bestBefore = !save ? 0 : kind === "daily" ? save.daily.courseBest : kind === "free" ? save.best[world] : kind === "session" ? save.session[world].best : 0;
    if (save) C.liveGoals(save, run, C.dayKey()).forEach(function (g) { if (g.done) goalsSeen[g.id] = true; });
    state = "play";
    hideDialog();
    bedOn();
    chime([523, 784], 0.07);
    if (save && save.macs > 0 && (kind === "free" || kind === "session")) {
      save.macs -= 1;
      rider.shield = true;
      persist();
      setTimeout(function () { toast("Happy Mac token", "You start this run with a shield. " + save.macs + " left."); }, 400);
    }
    paintHud(true);
    if (hud.goal) {
      var target = mode.dare ? mode.dare.score : mode.kind === "daily" ? C.dailyFor(C.dayKey()).course.target : 0;
      var openMission = save && mode.missions ? C.liveGoals(save, run, C.dayKey()).filter(function (g) { return g.kind === "Mission" && !g.done; })[0] : null;
      hud.goal.hidden = !target && kind !== "session" && !openMission;
      hud.goal.textContent = kind === "session" ? "Time " + clockText(sessionLeft) : openMission ? "Mission · " + openMission.text : target ? (mode.dare ? "Beat @" + mode.dare.from + ": " : "Target ") + fmt(target) : "";
    }
    if (kind === "session") banner("2:00 SESSION · " + C.WORLDS[world].name.toUpperCase(), "#ffe14a");
    loadChase(kind, world, seed);
    beginCoach();
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
  }

  /** Scores to pass during the run: the leaderboard plus buddies, lowest first. */
  function loadChase(kind, world, seed) {
    if (kind !== "free" && kind !== "daily") return;
    if (online === false && !saveKey) return;
    var token = run;
    var me = save ? save.handle : "";
    var byHandle = {};
    function add(handle, name, score, buddy) {
      if (!handle || handle === me || !(score > 0)) return;
      var cur = byHandle[handle];
      if (!cur || cur.score < score) byHandle[handle] = { handle: handle, name: name || handle, score: score, buddy: buddy || (cur && cur.buddy) };
    }
    if (buddiesCache && buddiesCache.buddies) {
      buddiesCache.buddies.forEach(function (b) { add(b.handle, b.name, kind === "daily" ? b.daily : b.best && b.best[world], true); });
    }
    api("leaderboard", { board: kind === "daily" ? "daily" : world }).then(function (res) {
      if (run !== token || !res.ok) return;
      res.data.rows.forEach(function (r) { add(r.handle, r.name, r.score, false); });
      chase = Object.keys(byHandle).map(function (h) { return byHandle[h]; }).sort(function (a, b) { return a.score - b.score; });
      chaseAt = 0;
      while (chaseAt < chase.length && chase[chaseAt].score < run.score) chaseAt++;
    });
    if (kind === "daily") {
      api("rival", {}).then(function (res) {
        if (run !== token || !res.ok || !res.data.rival || ghost) return;
        rival = res.data.rival;
        if (rival.ghost.length < 6) rival = null;
      });
    }
  }

  /** First rides get three beats. Everyone else gets one line, then it gets out of the way. */
  function coachTaught() {
    try { return localStorage.getItem("boardroom.coach") === "1"; } catch (e) { return false; }
  }
  function beginCoach() {
    clearTimeout(showHint.t);
    clearTimeout(showHint.t2);
    var fresh = !coachTaught() && (!save || !save.totals || save.totals.runs < 3);
    if (!fresh) { coach = null; showHint(); return; }
    coach = { step: 0, t: 0, did: false };
    paintCoach();
  }
  function paintCoach() {
    if (!hint || !coach) return;
    var lines = coarse
      ? [
        "You're behind the board. <b>Tap</b> to jump. Hold for height.",
        "In the air, <b>swipe</b> for a trick. On the ground, swipe to lean.",
        "The bar turns cyan when it's time to land. That's a perfect.",
      ]
      : [
        "You're behind the board. <b>Space</b> jumps. Hold for height.",
        "Air: <b>←→</b> trick. Ground: <b>←→</b> lean across the lane.",
        "The bar turns cyan when it's time to land. That's a perfect.",
      ];
    hint.classList.add("is-coach");
    hint.classList.remove("is-out");
    hint.hidden = false;
    hint.innerHTML = '<span class="brd-coach-n">' + (coach.step + 1) + "/3</span> " + lines[coach.step];
  }
  function noteCoach(what) {
    if (!coach) return;
    if ((what === "jump" && coach.step === 0) || (what === "trick" && coach.step === 1)) coach.did = true;
  }
  function advanceCoach() {
    if (!coach) return;
    coach.step += 1;
    coach.t = 0;
    coach.did = false;
    if (coach.step > 2) endCoach();
    else paintCoach();
  }
  function endCoach() {
    coach = null;
    try { localStorage.setItem("boardroom.coach", "1"); } catch (e) {}
    if (!hint) return;
    hint.classList.remove("is-coach");
    hint.classList.add("is-out");
  }
  function tickCoach(dt) {
    if (!coach || state !== "play") return;
    coach.t += dt;
    if (coach.step < 2 && coach.t > 0.85 && coach.did) advanceCoach();
    else if (coach.step === 0 && coach.t > 4.2) advanceCoach();
    else if (coach.step === 1 && coach.t > 4.6) advanceCoach();
    else if (coach.step === 2 && coach.t > 3.4) endCoach();
  }
  function showHint() {
    if (!hint) return;
    hint.classList.remove("is-coach", "is-out");
    hint.hidden = false;
    hint.innerHTML = coarse
      ? "Third person. Tap to jump. Swipe to lean or trick. Land on cyan."
      : "Third person. <b>Space</b> jumps. <b>←→</b> lean on the ground, trick in the air. Land on cyan.";
    clearTimeout(showHint.t);
    clearTimeout(showHint.t2);
    showHint.t = setTimeout(function () { if (hint && !coach) hint.classList.add("is-out"); }, 5200);
  }

  function clockText(t) {
    var s = Math.max(0, Math.ceil(t));
    return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  function mult() {
    return runRank * (rider && rider.doubler > 0 ? 2 : 1) * (rider && rider.fever > 0 ? 2 : 1);
  }

  function hitstop(t) {
    if (reduce) return;
    freeze = Math.max(freeze, t);
  }

  function feed(n) {
    var r = rider;
    if (r.fever > 0 || n <= 0) return;
    r.feverMeter = Math.min(C.FEVER_NEED, r.feverMeter + n);
    if (r.feverMeter >= C.FEVER_NEED) {
      r.feverMeter = 0;
      r.fever = C.FEVER_TIME;
      r.magnet = Math.max(r.magnet, C.FEVER_TIME);
      run.fevers += 1;
      banner("SPECIAL!", "#ffe14a");
      pop(r.x, r.y + 70, "←→ " + C.specialFor(run.world, "left", "right").name.toUpperCase(), "#ffe14a");
      flash = 0.12;
      punch = 0.07;
      hitstop(0.08);
      buzz([20, 30, 40]);
      chime([523, 659, 784, 1047, 1319, 1568], 0.04, "triangle");
    }
  }

  function extraBoard(why) {
    if (rider.lives >= 3) return;
    rider.lives += 1;
    pop(rider.x, rider.y + 64, "EXTRA BOARD", "#7CFF6B", true);
    toast("Extra board", why);
    chime([784, 1047, 1568], 0.06, "triangle");
    paintHud(true);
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

  /** Swell: remember the steepest face you climbed, and let that lip throw you. */
  function crestPop() {
    var r = rider;
    if (!run || run.world !== "surf") return;
    if (downHeld || (coarse && swipe)) return;
    var sl = course.slope(r.x);
    if (sl > 0.14) {
      r.face = Math.max(r.face || 0, Math.min(sl, 1.2));
      return;
    }
    if (r.face > 0.3 && sl < 0.06) {
      var face = r.face;
      r.face = 0;
      r.vy = 380 + face * 220;
      r.grounded = false;
      r.air = 0;
      if (r.manual > 0) { r.manual = 0; r.manualDone = true; }
      sfx(240, 0.09, "sine", 0.035, 520);
      return;
    }
    if ((r.face || 0) <= 0.3 && sl < 0.1) r.face = 0;
  }

  function jump() {
    if (state !== "play" || !rider || rider.stun > 0) return;
    if (rider.grounded || rider.grind) {
      var sl = course.slope(rider.x);
      /* Carry the face into the launch so kickers and lips throw under a lagging chase cam. */
      var launch = Math.max(0, sl * rider.v * 1.05) + JUMP;
      if (sl > 0.35) launch += Math.min(90, (sl - 0.35) * rider.v * 0.35);
      rider.vy = launch;
      if (rider.grind) endGrind();
      else rider.offRail = false;
      rider.cleared = [];
      endManual(false);
      rider.grounded = false;
      rider.face = 0;
      rider.air = 0;
      rider.land = 0;
      rider.lastTrickEnd = -9;
      rider.manualDone = false;
      sfx(330, 0.07, "square", 0.035, 520);
      noteCoach("jump");
    }
  }

  function steer(dir) {
    if (!rider || rider.stun > 0) return;
    if (dir === "left") rider.latV = Math.max(rider.latV - 7, -9);
    if (dir === "right") rider.latV = Math.min(rider.latV + 7, 9);
  }

  function trick(dir) {
    if (state !== "play" || !rider || rider.stun > 0) return;
    if (rider.grounded || rider.grind) {
      if (dir === "up") jump();
      else if ((dir === "left" || dir === "right") && (rider.grind || rider.manual > 0)) nudge(dir === "left" ? -1 : 1);
      else if ((dir === "left" || dir === "right") && rider.grounded) steer(dir);
      return;
    }
    var tr = rider.trick;
    if (tr && !tr.special && rider.fever > 0 && tr.dir !== dir && runTime - tr.at < C.SPECIAL_WINDOW) {
      var sp = C.specialFor(run.world, tr.dir, dir);
      if (sp) {
        rider.trick = { dir: dir, def: sp, p: 0, at: runTime, special: true };
        rider.queued = null;
        pop(rider.x, rider.y + 60, sp.name.toUpperCase(), "#ffe14a", true);
        flash = Math.max(flash, 0.25);
        punch = Math.max(punch, 0.08);
        hitstop(0.05);
        buzz([15, 20, 15]);
        chime([784, 1047, 1319, 1568], 0.03, "triangle");
        return;
      }
    }
    if (tr) {
      if (!rider.queued) rider.queued = dir;
      return;
    }
    beginTrick(dir);
  }

  function beginTrick(dir) {
    var def = C.TRICKS[run.world][dir];
    rider.trick = { dir: dir, def: def, p: 0, at: runTime, special: false };
    noteCoach("trick");
    sfx(600 + Math.random() * 200, 0.05, "triangle", 0.03);
  }

  /** ← → while grinding or in a manual push the balance needle back toward the middle. */
  function nudge(side) {
    var r = rider;
    if (coarse) return;
    r.balV += side * 1.6;
    r.bal += side * 0.06;
    sfx(side < 0 ? 520 : 620, 0.03, "triangle", 0.02);
  }

  function resetBalance() {
    rider.bal = (Math.random() - 0.5) * 0.12;
    rider.balV = (Math.random() - 0.5) * 0.3;
    rider.balT = 0;
  }

  /** The balance needle tips further the longer you hold a grind or manual. Returns true when it falls. */
  function tickBalance(dt) {
    var r = rider;
    if (coarse) return false;
    r.balT += dt;
    var tip = 1.1 + r.balT * 0.9;
    r.balV += (r.bal * tip * 2.2 + (Math.random() - 0.5) * 0.9) * dt;
    r.balV *= 1 - Math.min(1, dt * 1.2);
    r.bal += r.balV * dt;
    return Math.abs(r.bal) >= 1;
  }

  /** Drop the combo you were building, loudly when it was worth something. */
  function loseCombo() {
    var cb = rider.combo;
    rider.combo = null;
    if (!cb || !cb.pot) return;
    var worth = Math.round(cb.pot * cb.n * mult());
    if (worth < 300) return;
    pop(rider.x, rider.y + 84, "LOST " + fmt(worth), "#ff5252", true);
    burst(rider.x, rider.y + 40, ["#ff5252", "#ffe14a", "#fff"], Math.min(40, 12 + cb.n * 3), 260);
    sfx(392, 0.3, "sawtooth", 0.05, 98, 0.05);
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
    if (tr.special) {
      run.specials += 1;
      burst(rider.x, rider.y + 14, ["#ffe14a", "#fff", "#ff2bd6"], 16, 180);
    }
    if (tr.dir === "left" || tr.dir === "right") run.flips += 1;
    run.trickCounts[tr.def.name] = (run.trickCounts[tr.def.name] || 0) + 1;
    rider.lastTrickEnd = runTime;
    var step = Math.pow(2, Math.min(cb.n - 1, 12) / 12);
    sfx(880 * step, 0.06, "square", 0.03, 1320 * step);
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
      banner(cb.n >= 10 ? "LEGENDARY!" : cb.n >= 8 ? "INSANE!" : cb.n >= 6 ? "SICK!" : "RADICAL!", "#ff2bd6");
      flash = 0.2;
    }
    if (cb.n >= 3) {
      hitstop(Math.min(0.12, 0.03 + cb.n * 0.012));
      punch = Math.max(punch, Math.min(0.12, 0.025 * cb.n));
      shake = Math.max(shake, Math.min(0.5, 0.08 * cb.n));
    }
    buzz(cb.n >= 4 ? 30 : 12);
    chime([523, 659, 784, 1047, 1319, 1568, 2093].slice(0, Math.min(7, 2 + cb.n)), 0.045);
    feed(Math.floor(cb.n / 2));
    if (cb.n >= 8) extraBoard("×" + cb.n + " combo");
  }

  function startManual() {
    var r = rider;
    var cb = r.combo;
    if (!cb || r.manual > 0 || r.manualDone) return;
    var before = cb.counts.Manual || 0;
    cb.counts.Manual = before + 1;
    cb.n += 1;
    cb.names.push("Manual");
    cb.pot += C.trickPoints(80, before);
    r.manual = 0.0001;
    r.land = 0;
    resetBalance();
    sfx(420, 0.08, "triangle", 0.03, 620);
  }
  /** Stepping off a manual reopens the link window; running out of balance banks the combo. */
  function endManual(bank) {
    var r = rider;
    if (!r || r.manual <= 0) return;
    r.manual = 0;
    r.manualDone = true;
    if (bank) {
      pop(r.x, r.y + 40, "BALANCE!", "#3dfff2");
      bankCombo();
    } else if (r.grounded) {
      r.land = C.LINK_WINDOW;
    }
  }

  /** Grade a touchdown on ground or rail. Returns false when it was a bail. */
  function gradeLanding() {
    var r = rider;
    var grade = C.landGrade(r.trick ? r.trick.p : null, runTime - r.lastTrickEnd);
    r.queued = null;
    if (grade === "bail") {
      crash("BAILED");
      return false;
    }
    if (grade === "sketchy") {
      r.trick = null;
      r.cleared = [];
      loseCombo();
      r.clean = 0;
      r.v *= 0.75;
      r.feverMeter = Math.max(0, r.feverMeter - 2);
      shake = Math.max(shake, 0.35);
      pop(r.x, r.y + 50, "SKETCHY", "#ff9a3d", true);
      sfx(200, 0.18, "sawtooth", 0.045, 110);
      buzz(25);
      return true;
    }
    if (r.trick) finishTrick();
    if (grade === "perfect" && r.combo) {
      r.combo.pot = Math.round(r.combo.pot * 1.25) + 50;
      run.perfects += 1;
      pop(r.x, r.y + 64, "PERFECT", "#3dfff2", true);
      burst(r.x, r.y + 4, ["#3dfff2", "#fff", "#ff2bd6"], 14, 150);
      chime([1319, 1760], 0.035, "triangle");
      hitstop(0.045);
      punch = Math.max(punch, 0.05);
      buzz(15);
      feed(2);
    }
    return true;
  }

  /** Bank the gaps from the air you just finished into the combo. */
  function scoreGaps(toRail) {
    var r = rider;
    var list = C.gapsFor(r.cleared, toRail && r.offRail);
    r.cleared = [];
    r.offRail = false;
    if (!list.length) return;
    var cb = openCombo();
    list.forEach(function (gp, i) {
      cb.pot += gp.pts;
      cb.n += 1;
      cb.names.push(gp.name);
      run.gaps += 1;
      pop(r.x, r.y + 92 + i * 12, "GAP! " + gp.name.toUpperCase(), "#ffe14a");
    });
    chime([988, 1319], 0.04, "square");
    feed(1);
  }

  function startGrind(rail) {
    scoreGaps(true);
    rider.grind = rail;
    rider.grounded = false;
    resetBalance();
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
    rider.offRail = true;
    rider.cleared = [];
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
    if (mode.kind !== "session") rider.lives -= 1;
    run.crashes += 1;
    loseCombo();
    rider.cleared = [];
    rider.offRail = false;
    rider.trick = null;
    rider.queued = null;
    rider.grind = null;
    rider.clean = 0;
    rider.manual = 0;
    rider.fever = 0;
    rider.feverMeter = 0;
    hitstop(0.08);
    buzz([40, 30, 60]);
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
    rider.face = 0;
    rider.manualDone = false;
    if (!gradeLanding()) return;
    scoreGaps(false);
    if (airTime > 0.3) {
      rider.clean += 1;
      run.clean = Math.max(run.clean, rider.clean);
      burst(rider.x, rider.y, run.world === "snow" ? ["#fff", "#cfe3ff"] : run.world === "surf" ? ["#fff", "#9fe8ff"] : ["#ccc", "#999"], 6, 90);
      sfx(120, 0.06, "square", 0.03);
      if (airTime > 0.6) sfx(70, 0.2, "sine", 0.12, 40);
      buzz(8);
      /* Flat hops don't fill fever. A lip, a held jump or a kicker does. */
      if (airTime > 0.85) feed(1);
    }
    if (rider.combo) {
      rider.land = C.LINK_WINDOW;
      if (downHeld || (coarse && swipe)) startManual();
    }
  }

  function collect(x, y, kind) {
    if (kind === "floppy") {
      run.floppies += 1;
      run.score += 10 * mult();
      flopChain = runTime - flopAt < 0.45 ? flopChain + 1 : 0;
      flopAt = runTime;
      burst(x, y, ["#3dfff2", "#fff"], 4, 80);
      sfx(1047 * Math.pow(2, Math.min(flopChain, 12) / 12), 0.05, "square", 0.025);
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
    } else if (kind === "disk") {
      run.disksFound += 1;
      banner("MYSTERY DISK!", "#ffd23f");
      flash = Math.max(flash, 0.3);
      punch = Math.max(punch, 0.08);
      hitstop(0.06);
      buzz([20, 30, 20]);
      burst(x, y, ["#ffe27a", "#ffd23f", "#fff", "#b8860b"], 30, 220);
      chime([659, 988, 1319, 1976], 0.05, "triangle");
      return;
    }
    chime([784, 988, 1319], 0.05, "triangle");
    burst(x, y, STRIPES, 16, 160);
  }

  function collectLetter(l, y) {
    l.got = true;
    run.letters += 1;
    letterMask |= 1 << l.i;
    var word = course.word;
    pop(l.x, y + 18, l.ch, "#ffe14a", true);
    burst(l.x, y, ["#ffe14a", "#fff", "#ff2bd6"], 14, 160);
    sfx(523 * Math.pow(2, run.letters / 6), 0.12, "square", 0.05);
    chime([784 * Math.pow(2, run.letters / 12), 1175 * Math.pow(2, run.letters / 12)], 0.05, "triangle");
    buzz(12);
    if (run.letters === word.length) {
      var pts = 2500 * mult();
      run.score += pts;
      run.disksFound += 1;
      banner(word + "!", "#ffe14a");
      pop(rider.x, rider.y + 74, "+" + fmt(pts) + " · MYSTERY DISK", "#ffd23f", true);
      flash = Math.max(flash, 0.45);
      punch = Math.max(punch, 0.1);
      shake = Math.max(shake, 0.35);
      hitstop(0.09);
      buzz([20, 40, 20, 40]);
      chime([523, 659, 784, 1047, 1319, 1568, 2093], 0.05, "triangle");
      feed(3);
    }
  }

  function collectTape(y) {
    course.tape.got = true;
    run.tape = 1;
    var pts = 1000 * mult();
    run.score += pts;
    banner("SECRET TAPE!", "#3dfff2");
    pop(course.tape.x, y + 20, "+" + fmt(pts), "#3dfff2", true);
    flash = Math.max(flash, 0.5);
    punch = Math.max(punch, 0.1);
    hitstop(0.1);
    buzz([30, 30, 30]);
    burst(course.tape.x, y, ["#3dfff2", "#ff2bd6", "#fff", "#ffe14a"], 36, 240);
    chime([392, 523, 659, 784, 1047, 1319], 0.06, "triangle");
  }

  function tickSession(dt) {
    var r = rider;
    var before = Math.ceil(sessionLeft);
    sessionLeft = Math.max(0, sessionLeft - dt);
    var now = Math.ceil(sessionLeft);
    if (now !== before && now <= 10 && now > 0) {
      sfx(now <= 3 ? 1320 : 880, 0.07, "square", 0.04);
      if (now <= 3) pop(r.x, r.y + 90, String(now), "#ff5252", true);
    }
    if (sessionLeft > 0) return;
    var busy = r.combo || r.trick || r.grind || r.manual > 0 || !r.grounded || r.stun > 0;
    if (busy && overtime < 6) {
      if (!overtime) pop(r.x, r.y + 96, "FINISH THE COMBO!", "#ffe14a", true);
      overtime += dt;
      return;
    }
    if (r.combo) bankCombo();
    state = "over";
    deadAt = clock;
    banner("TIME!", "#ffe14a");
    chime([1047, 784, 523], 0.12, "square");
    buzz([40, 40, 80]);
  }

  function emitTrail(r) {
    var tr = save ? C.findById(C.TRAILS, save.trail) : null;
    if (!tr || !tr.colors.length || reduce) return;
    if (r.grounded && !r.grind && r.manual <= 0) return;
    var chance = tr.shape === "glyph" || tr.shape === "mac" || tr.shape === "floppy" ? 0.18 : 0.7;
    if (Math.random() > chance) return;
    parts.push({
      x: r.x - 6 + Math.random() * 4, y: r.y + 2 + Math.random() * 10,
      vx: -40 - Math.random() * 50, vy: 20 + Math.random() * 30,
      life: 0.5, max: 0.5, color: tr.colors[Math.floor(Math.random() * tr.colors.length)],
      shape: tr.shape || "", glyph: tr.glyph ? tr.glyph.charAt(Math.floor(Math.random() * tr.glyph.length)) : "", grav: 0.2,
    });
  }

  /** Put the chase cam on the rider's back. Used when a run starts so the first frame doesn't ease in. */
  function snapCam() {
    var lead = camLead();
    cam.x = rider.x - view.w * lead;
    cam.y = course.ground(rider.x);
    cam.look = 0;
  }

  /**
   * Third-person chase framing. The camera hangs behind the rider and looks
   * down the line: speed opens the street, slope and vertical speed tilt the
   * look a beat ahead, and air eases up late so a jump feels like the camera
   * is on your back instead of locked to the board.
   */
  function camLead() {
    var speed = rider ? Math.max(0, rider.v) : 210;
    return Math.max(0.14, view.lead - Math.min(0.12, Math.max(0, speed - 180) / 2800));
  }
  function followCam(dt) {
    var r = rider;
    var lead = camLead();
    var tx = r.x - view.w * lead;
    var screenX = r.x - cam.x;
    /* Soft box: keep the rider in the left third so the street stays readable. */
    var minX = view.w * 0.12;
    var maxX = view.w * 0.3;
    if (screenX < minX) cam.x = r.x - minX;
    else if (screenX > maxX) cam.x = r.x - maxX;
    else {
      var dx = tx - cam.x;
      var kx = 1 - Math.exp(-dt * (Math.abs(dx) > 80 ? 10 : 6.5));
      cam.x += dx * kx;
    }

    var ground = course.ground(r.x);
    var air = Math.max(0, r.y - ground);
    /* Look a short way down the line so hills and kickers read before you hit them. */
    var lookAhead = Math.min(200, 70 + r.v * 0.28);
    var ahead = course.ground(r.x + lookAhead) - ground;
    var wantLook = Math.max(-view.h * 0.1, Math.min(view.h * 0.14, ahead * 0.55));
    if (!r.grounded && !r.grind) {
      wantLook += Math.max(-view.h * 0.1, Math.min(view.h * 0.16, r.vy * 0.045));
    }
    cam.look += (wantLook - cam.look) * (1 - Math.exp(-dt * 3.4));

    /* Big air: catch up so the rider never leaves the frame. Land: hang a beat. */
    var airFollow = air > view.h * 0.32 ? 0.62 : 0.38;
    var ty = ground + Math.min(air * airFollow, view.h * 0.3) + cam.look;
    var dy = ty - cam.y;
    var yRate = Math.abs(dy) > 55 ? 7.2 : (r.grounded && r.land > 0 ? 1.7 : 2.7);
    cam.y += dy * (1 - Math.exp(-dt * yRate));
  }

  function update(dt) {
    runTime += dt;
    var r = rider;
    if (mode.kind === "session" && state === "play") {
      tickSession(dt);
      if (state !== "play") return;
    }
    emitTrail(r);
    r.prevX = r.x;
    r.prevY = r.y;
    /* Third-person lane sway: A/D or ←→ lean across the road. */
    if (r.stun <= 0) {
      var holdL = keys.ArrowLeft || keys.KeyA;
      var holdR = keys.ArrowRight || keys.KeyD;
      if (holdL && !holdR && (r.grounded || r.grind || !r.trick)) r.latV = Math.max(r.latV - 22 * dt, -9);
      if (holdR && !holdL && (r.grounded || r.grind || !r.trick)) r.latV = Math.min(r.latV + 22 * dt, 9);
      r.latV *= 1 - Math.min(1, dt * 3.2);
      r.lat += r.latV * dt;
      r.lat = Math.max(-2.6, Math.min(2.6, r.lat));
    }
    if (r.invuln > 0) r.invuln -= dt;
    if (r.magnet > 0) r.magnet -= dt;
    if (r.doubler > 0) r.doubler -= dt;
    if (r.fever > 0) {
      r.fever -= dt;
      if (r.fever <= 0) { r.fever = 0; pop(r.x, r.y + 56, "SPECIAL OVER", "#ff9ae8"); }
      else if (!reduce && Math.random() < 0.8) parts.push({ x: r.x - 6, y: r.y + 6 + Math.random() * 16, vx: -80 - Math.random() * 60, vy: 10, life: 0.35, max: 0.4, color: STRIPES[Math.floor(Math.random() * 6)] });
    }

    var slNow = course.slope(r.x);
    var target = C.speedFor(run.meters) * C.cruiseMul(run.world, slNow, run.meters) * (r.fever > 0 ? 1.15 : 1);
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
      } else if (tickBalance(dt)) {
        r.vy = 60;
        endGrind();
        r.offRail = false;
        r.air = 0;
        bailBalance();
      } else {
        r.y = course.ground(r.x) + r.grind.h;
        r.vy = course.slope(r.x) * r.v;
        run.grind += dt;
        rider.combo.pot += 60 * dt;
        if (Math.random() < 0.5) parts.push({ x: r.x - 4, y: r.y, vx: -60 - Math.random() * 60, vy: 40 + Math.random() * 60, life: 0.25, max: 0.3, color: Math.random() < 0.5 ? "#ffe14a" : "#fff" });
      }
    } else if (r.grounded) {
      /* Ballistic step: crests drop out from under the board so the chase cam can hang. */
      var ball = r.y + r.vy * dt - 0.5 * G * dt * dt;
      r.x = nx;
      var gnd = course.ground(r.x);
      if (gnd < ball - 0.6 && r.stun <= 0) {
        r.grounded = false;
        r.face = 0;
        r.y = ball;
        r.vy -= G * dt;
        r.air = 0;
      } else {
        r.y = gnd;
        r.vy = course.slope(r.x) * r.v;
      }
      var wantManual = downHeld || (coarse && !!swipe);
      if (r.manual > 0) {
        if (!r.combo) r.manual = 0;
        else if (!wantManual) endManual(false);
        else if (tickBalance(dt)) {
          r.manual = 0;
          r.manualDone = true;
          bailBalance();
        } else {
          r.manual += dt;
          r.combo.pot += 50 * dt;
          if (r.manual >= C.MANUAL_MAX) endManual(true);
        }
      } else if (wantManual && r.combo && r.land > 0 && r.stun <= 0) {
        startManual();
      }
      if (r.land > 0 && r.manual <= 0) {
        r.land -= dt;
        if (r.land <= 0) bankCombo();
      }
      if (r.grounded && r.stun <= 0) crestPop();
    } else {
      r.x = nx;
      /* Hold stretches the apex; release snaps down so landings read under a lagging cam. */
      var grav = jumpHeld && r.vy > 0 && r.stun <= 0 ? G * 0.5 : (r.vy < 0 ? G * 1.08 : G);
      r.vy -= grav * dt;
      r.y += r.vy * dt;
      r.air += dt;
      if (r.stun <= 0) run.air += dt;
      for (var q = 0; q < course.obstacles.length && r.stun <= 0; q++) {
        var ob = course.obstacles[q];
        var obx = ob.x + ob.w / 2;
        if (obx > r.x) break;
        if (obx <= r.prevX || ob.hit) continue;
        if (r.y > course.ground(obx) + ob.h) r.cleared.push(ob.kind);
      }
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
            if (!gradeLanding()) break;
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

    var zone = C.zoneFor(run.meters);
    if (zone > r.zone && state === "play") {
      r.zone = zone;
      run.zone = zone;
      var bonus = 100 * zone * mult();
      run.score += bonus;
      banner("ZONE " + (zone + 1) + " · " + C.zoneName(run.world, zone).toUpperCase(), "#3dfff2");
      pop(r.x, r.y + 70, "+" + fmt(bonus), "#3dfff2");
      chime([392, 523, 784], 0.08, "triangle");
      punch = Math.max(punch, 0.07);
      if (zone % 2 === 0) extraBoard(fmt(zone * C.ZONE_M) + " m cleared");
    }

    if (bedAudio && !bedAudio.paused) {
      var vol = r.fever > 0 ? 0.6 : !r.grounded && !r.grind && r.air > 0.45 ? 0.22 : 0.45;
      bedAudio.volume = Math.max(0, Math.min(1, bedAudio.volume + (vol - bedAudio.volume) * Math.min(1, dt * 6)));
    }

    followCam(dt);
    tickCoach(dt);

    if (course.birds.length) {
      for (var b = 0; b < course.birds.length; b++) course.birds[b].x += course.birds[b].vx * dt;
    }
    course.prune(cam.x);

    ghostAt += dt;
    if (ghostAt >= 0.1 && ghostRec.length < 9000) {
      ghostAt -= 0.1;
      var code = r.stun > 0 ? 4 : r.grind ? 3 : r.trick ? 2 : r.grounded ? 0 : 1;
      ghostRec.push(Math.round(r.x), Math.round(r.y), code);
      pbRec.push(Math.round(r.x), Math.round(r.y - course.ground(r.x)), code, Math.floor(run.score));
    }

    if (state === "play") {
      if (!bestCalled && bestBefore > 0 && run.score > bestBefore) {
        bestCalled = true;
        banner("NEW BEST!", "#7CFF6B");
        chime([523, 659, 784, 1047, 1319], 0.06, "triangle");
        buzz([15, 40, 15]);
      }
      while (chaseAt < chase.length && run.score > chase[chaseAt].score) {
        var who = chase[chaseAt++];
        passed.push(who.handle);
        pop(r.x, r.y + 78, "PASSED @" + who.handle, who.buddy ? "#ff9ae8" : "#fff", true);
        chime([659, 988], 0.05, "triangle");
      }
    }

    goalCheck -= dt;
    if (goalCheck <= 0 && save) {
      goalCheck = 0.4;
      var near = [];
      C.liveGoals(save, run, C.dayKey()).forEach(function (g2) {
        if (g2.done && !goalsSeen[g2.id]) {
          goalsSeen[g2.id] = true;
          toast(g2.kind + " complete", g2.text);
          chime([523, 659, 784, 1047], 0.06, "triangle");
          if (g2.kind === "Goal") {
            banner("GOAL!", "#7CFF6B");
            flash = Math.max(flash, 0.25);
          }
        }
        var frac = g2.target ? g2.value / g2.target : 0;
        if (!g2.done && frac >= 0.6) near.push({ g: g2, frac: frac });
      });
      near.sort(function (a, b) { return b.frac - a.frac; });
      pills = near.slice(0, 2).map(function (n) {
        if (!nearShown[n.g.id]) {
          nearShown[n.g.id] = true;
          sfx(1175, 0.05, "triangle", 0.025);
        }
        return { text: pillText(n.g), frac: n.frac };
      });
    }
  }

  var PILL_LABELS = {
    floppies: "Floppies", tricks: "Tricks", meters: "Distance", grind: "Grind", score: "Score", combo: "Combo",
    bonks: "Bonks", air: "Air", clean: "Clean", flips: "Flips", course: "Score", letters: "Letters", gaps: "Gaps", tape: "Tape",
  };
  function pillText(g) {
    var v = g.value;
    var shown = g.stat === "grind" || g.stat === "air" ? (Math.floor(v * 10) / 10).toFixed(1) : fmt(Math.floor(v));
    return (PILL_LABELS[g.stat] || g.kind) + " " + shown + "/" + fmt(g.target);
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
      if (r.fever > 0) { smash(o.x + o.w / 2, top); continue; }
      crash("WIPEOUT");
      return;
    }
    if (!r.grind && r.fever <= 0) {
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
        if (r.fever > 0) { smash(b.x, by); continue; }
        crash("BIRDSTRIKE");
        return;
      }
    }
  }

  function bailBalance() {
    var r = rider;
    loseCombo();
    r.clean = 0;
    r.v *= 0.8;
    r.feverMeter = Math.max(0, r.feverMeter - 2);
    shake = Math.max(shake, 0.3);
    pop(r.x, r.y + 50, "LOST BALANCE", "#ff9a3d", true);
    sfx(200, 0.18, "sawtooth", 0.045, 110);
    buzz(25);
  }

  function smash(x, y) {
    var pts = 100 * mult();
    run.score += pts;
    pop(x, y + 16, "SMASH +" + fmt(pts), "#ff2bd6");
    burst(x, y, STRIPES, 18, 220);
    shake = Math.max(shake, 0.4);
    hitstop(0.03);
    sfx(160, 0.12, "square", 0.05, 60);
    buzz(12);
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
    for (i = 0; i < course.letters.length; i++) {
      var l = course.letters[i];
      if (l.got) continue;
      var ly = course.ground(l.x) + l.dy;
      if (Math.abs(l.x - cx) < 16 && Math.abs(ly - cy) < 20) collectLetter(l, ly);
    }
    var tp = course.tape;
    if (tp && !tp.got) {
      var ty = course.ground(tp.x) + tp.dy;
      if (Math.abs(tp.x - cx) < 16 && Math.abs(ty - cy) < 20) collectTape(ty);
    }
  }

  function tickFx(dt) {
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      p.vy -= 500 * (p.grav != null ? p.grav : 1) * dt;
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
    if (punch > 0) punch = Math.max(0, punch - dt * (0.06 + punch * 1.6));
  }

  /** Close the run. `quick` skips the results dialog for an instant restart. */
  function finishRun(quick) {
    if (rider && rider.combo && rider.combo.pot) bankCombo();
    state = "results";
    var key = C.dayKey();
    run.score = Math.floor(run.score);
    if (bedAudio) bedAudio.volume = 0.45;
    var dailyBefore = save ? save.daily.courseBest : 0;
    lastRun = {
      world: run.world, seed: run.seed, score: run.score, ghost: ghostRec.slice(), kind: mode.kind, dare: mode.dare, dareTo: mode.dareTo,
      raw: Math.floor(run.score / runRank), bestBefore: bestBefore, passed: passed.slice(), next: chaseAt < chase.length ? chase[chaseAt] : null,
      near: save ? C.liveGoals(save, run, key).filter(function (g) { return !g.done && g.target && g.value / g.target >= 0.6; }) : [],
    };
    storePb(mode.kind, run.world, run.seed, run.score);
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
    rootEl.classList.remove("is-session");
    if (saveKey && mode.kind !== "session") {
      var improved = run.daily && run.score > dailyBefore;
      api("run", { world: run.world, score: run.score, daily: run.daily, seed: run.seed, date: key, ghost: improved ? lastRun.ghost : undefined }).then(function (res) {
        if (res.ok && res.data.dailyRank && res.data.dailyBest) toast("Daily Course", "You're #" + res.data.dailyRank + " today.");
      });
    }
    paintHud(true);
    if (lastReport.levelUps.length) chime([392, 523, 659, 784, 1047], 0.09);
    if (quick) {
      if (lastReport.newBest || lastReport.sessionBest) toast("New best", fmt(run.score));
      lastReport.levelUps.forEach(function (lu) { toast("Level " + lu.level, "+" + lu.floppies + " floppies"); });
      lastReport.missions.forEach(function (m) { toast("Mission complete", m.text); });
      lastReport.goals.forEach(function (g) { toast("Goal complete", g.text); });
      if (lastReport.disks) toast("Mystery Disk ×" + lastReport.disks, "Open it from the Ride tab.");
      return;
    }
    showResults();
  }

  function rideAgain() {
    if (lastRun && lastRun.kind === "session") startRun("session", { world: lastRun.world, seed: C.sessionSeed(lastRun.world) });
    else if (lastRun && lastRun.kind === "daily") startRun("daily", { world: lastRun.world, seed: lastRun.seed });
    else if (lastRun && (lastRun.kind === "dare" || lastRun.kind === "practice")) startRun("practice", { world: lastRun.world, seed: lastRun.seed, dare: lastRun.dare });
    else startRun("free", { world: lastRun ? lastRun.world : board, dareTo: lastRun && lastRun.dareTo });
  }

  /** R: bin this run (it still counts) and drop straight into the next one. */
  function quickRetry() {
    if (state === "play" || state === "over" || state === "pause") finishRun(true);
    else if (state !== "results") return;
    rideAgain();
  }

  /* View + drawing ------------------------------------------------------- */

  var buf = document.createElement("canvas");
  var g = buf.getContext("2d");
  var view = { w: 480, h: 270, s: 2, base: 200, lead: 0.22 };
  var skyCache = {};
  var zoom = { z: 1, x: 0, y: 0 };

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
    /* Chase framing: rider sits low-left with more street and sky ahead. */
    view.base = Math.round(lh * 0.74);
    view.lead = aspect < 1 ? 0.18 : 0.22;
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
    } else if (p.kind === "disk") {
      g.fillStyle = "rgba(255,210,63," + (0.35 + 0.25 * Math.sin(clock * 10)) + ")";
      g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#b8860b"; g.fillRect(-7, -7, 14, 14);
      g.fillStyle = "#ffd23f"; g.fillRect(-6, -6, 12, 12);
      g.fillStyle = "#fff6c8"; g.fillRect(-3, -6, 6, 4);
      g.fillStyle = "#b8860b"; g.fillRect(1, -5, 1, 2);
      g.fillStyle = "#fffbe6"; g.fillRect(-4, 1, 8, 5);
      g.fillStyle = "#111"; g.font = "bold 5px Silom, Chicago, Geneva, sans-serif"; g.textAlign = "center"; g.fillText("?", 0, 6);
      g.strokeRect(-6.5, -6.5, 13, 13);
    } else {
      g.fillStyle = "#1f7a3a"; g.fillRect(-7, -4, 14, 8); g.strokeRect(-6.5, -3.5, 13, 7);
      g.fillStyle = "#ffe14a"; for (var k = -6; k < 7; k += 3) { g.fillRect(k, 4, 1, 2); g.fillRect(k, -6, 1, 2); }
      g.fillStyle = "#fff"; g.font = "bold 6px Silom, Chicago, Geneva, sans-serif"; g.textAlign = "center"; g.fillText("2×", 0, 2);
    }
    g.restore();
  }

  function drawLetter(l) {
    var x = Math.round(sx(l.x));
    if (x < -20 || x > view.w + 20) return;
    var y = Math.round(sy(course.ground(l.x) + l.dy) + (reduce ? 0 : Math.sin(clock * 3 + l.i) * 2));
    var spin = reduce ? 1 : Math.cos(clock * 2.4 + l.i);
    g.save();
    g.translate(x, y);
    g.fillStyle = "rgba(255,225,74," + (0.25 + 0.15 * Math.sin(clock * 6)) + ")";
    g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill();
    g.scale(Math.abs(spin) < 0.2 ? 0.2 : Math.abs(spin), 1);
    g.font = "bold 16px Silom, Chicago, Geneva, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 3;
    g.strokeStyle = "#111";
    g.strokeText(l.ch, 0, 1);
    g.fillStyle = "#ffe14a";
    g.fillText(l.ch, 0, 1);
    g.restore();
    g.textBaseline = "alphabetic";
  }

  function drawTape(t) {
    var x = Math.round(sx(t.x));
    if (x < -20 || x > view.w + 20) return;
    var y = Math.round(sy(course.ground(t.x) + t.dy) + (reduce ? 0 : Math.sin(clock * 2) * 2));
    g.save();
    g.translate(x, y);
    if (!reduce) {
      for (var k = 0; k < 4; k++) {
        var a = clock * 2 + k * Math.PI / 2;
        g.fillStyle = k % 2 ? "#3dfff2" : "#ff2bd6";
        g.fillRect(Math.round(Math.cos(a) * 14) - 1, Math.round(Math.sin(a) * 9) - 1, 2, 2);
      }
    }
    g.fillStyle = "#111"; g.fillRect(-9, -5, 18, 11);
    g.fillStyle = "#2a2a2a"; g.fillRect(-8, -4, 16, 9);
    g.fillStyle = "#f3f1ea"; g.fillRect(-6, -3, 12, 3);
    g.fillStyle = "#ff2bd6"; g.fillRect(-6, -3, 12, 1);
    g.fillStyle = "#777"; g.fillRect(-5, 1, 3, 3); g.fillRect(2, 1, 3, 3);
    g.restore();
  }

  function drawPart(p) {
    var x = Math.round(sx(p.x));
    var y = Math.round(sy(p.y));
    g.fillStyle = p.color;
    switch (p.shape) {
      case "ring":
        g.strokeStyle = p.color;
        g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.stroke();
        break;
      case "star":
        g.fillRect(x - 1, y, 3, 1);
        g.fillRect(x, y - 1, 1, 3);
        break;
      case "floppy":
        g.fillStyle = "#1c2a5a"; g.fillRect(x - 2, y - 2, 4, 4);
        g.fillStyle = "#f3f1ea"; g.fillRect(x - 1, y, 2, 2);
        break;
      case "mac":
        g.fillStyle = "#e9e5da"; g.fillRect(x - 2, y - 3, 5, 6);
        g.fillStyle = "#111"; g.fillRect(x - 1, y - 2, 3, 2);
        break;
      case "glyph":
        g.font = "6px Silom, Chicago, Geneva, sans-serif";
        g.textAlign = "center";
        g.fillText(p.glyph || "*", x, y);
        break;
      default:
        g.fillRect(x, y, 2, 2);
    }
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
    if (r.grounded && r.manual > 0) {
      pose.crouch = 0.3;
      pose.arms = 0.9;
      pose.lean = -2;
      pose.armSwing = reduce ? 0 : Math.sin(clock * 11) * 2;
    } else if (r.grounded) {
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
      case "spin3": spin = Math.cos(e * Math.PI * 5); pose.crouch = 0.6; pose.grab = Math.sin(p * Math.PI); break;
      case "flip2": pose.flip = e * Math.PI * 4; pose.shove = e * Math.PI * 2; pose.boardDy = -Math.sin(p * Math.PI) * 6; pose.crouch = 0.8; break;
      case "doubleback": rot = -e * Math.PI * 4; pose.crouch = 0.9; pose.grab = Math.sin(p * Math.PI) * 0.8; break;
      case "christ": pose.boardDy = -Math.sin(p * Math.PI) * 7; pose.arms = Math.sin(p * Math.PI) * 1.4; pose.crouch = 0.1; rot = Math.sin(p * Math.PI) * 0.25; break;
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
    if (r.manual > 0 && r.grounded) {
      g.translate(-7, 0);
      g.rotate(-0.2 - (reduce ? 0 : Math.sin(clock * 9) * 0.05) - (r.manual / C.MANUAL_MAX) * 0.08);
      g.translate(7, 0);
    }
    if ((r.grind || r.manual > 0) && !coarse) g.rotate(Math.max(-1, Math.min(1, r.bal)) * 0.3);
    if (r.fever > 0 && !reduce) {
      g.shadowColor = r.trick && r.trick.special ? "#ffe14a" : STRIPES[Math.floor(clock * 12) % 6];
      g.shadowBlur = r.trick && r.trick.special ? 14 : 8;
    }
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

  /** Samples every 0.1 s, `stride` numbers each: [x, y, pose] or, for PB ghosts, [x, dy, pose, score]. */
  function ghostSample(list, stride, t) {
    if (!list) return null;
    var n = Math.floor(list.length / stride);
    var i = Math.floor(t * 10);
    if (i >= n - 1) return null;
    var f = t * 10 - i;
    var a = i * stride;
    var b = a + stride;
    return {
      x: list[a] + (list[b] - list[a]) * f,
      y: list[a + 1] + (list[b + 1] - list[a + 1]) * f,
      code: list[a + 2],
      score: stride > 3 ? list[a + 3] + (list[b + 3] - list[a + 3]) * f : 0,
    };
  }

  function drawGhostAt(s, riderId, label, alpha, color) {
    var x = Math.round(sx(s.x));
    if (x < -30 || x > view.w + 30) return;
    var y = Math.round(sy(s.y));
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    if (s.code === 4) g.rotate(clock * 9);
    drawRiderAt(g, riderId || "ghost", "platinum", run.world, { crouch: s.code === 0 ? 0.15 : 0.5, arms: s.code ? 0.6 : 0, grab: s.code === 2 ? 1 : 0 });
    g.restore();
    g.globalAlpha = 0.85;
    g.fillStyle = color || "#fff";
    g.font = "8px Silom, Chicago, Geneva, sans-serif";
    g.textAlign = "center";
    g.fillText(label, x, y - 36);
    g.globalAlpha = 1;
  }

  function drawGhosts() {
    if (pb) {
      var p = ghostSample(pb.g, 4, runTime);
      if (p) drawGhostAt({ x: p.x, y: course.ground(p.x) + p.y, code: p.code }, save ? save.rider : "ghost", "PB", 0.3, "#7CFF6B");
    }
    if (ghost && mode.dare) {
      var d = ghostSample(ghost, 3, runTime);
      if (d) drawGhostAt(d, mode.dare.fromRider, "@" + mode.dare.from, 0.45);
    } else if (rival) {
      var rv = ghostSample(rival.ghost, 3, runTime);
      if (rv) drawGhostAt(rv, rival.rider, "#" + rival.place + " @" + rival.handle, 0.45, "#ff9ae8");
    }
  }

  function drawSpeedLines() {
    if (reduce || !rider) return;
    var heat = Math.max(0, (rider.v - 420) / 160) + (rider.fever > 0 ? 0.8 : 0);
    if (heat <= 0.05) return;
    var fever = rider.fever > 0;
    var n = Math.min(fever ? 22 : 14, Math.round(heat * (fever ? 14 : 10)));
    g.fillStyle = "rgba(255,255,255,0.4)";
    for (var i = 0; i < n; i++) {
      var y = Math.floor(hash(i, 7) * view.h * 0.8);
      var len = 20 + hash(i, 11) * 50;
      var x = view.w - (((clock * (600 + hash(i, 3) * 500)) + hash(i, 5) * view.w) % (view.w + len));
      if (fever) g.fillStyle = STRIPES[(i + Math.floor(clock * 10)) % 6];
      g.fillRect(Math.round(x), y, Math.round(len), fever ? 2 : 1);
    }
    if (fever) {
      var band = Math.max(1, Math.round(view.h * 0.007));
      for (var s = 0; s < 3; s++) {
        g.fillStyle = STRIPES[(s + Math.floor(clock * 12)) % 6];
        g.globalAlpha = rider.fever < 1.5 && Math.floor(clock * 8) % 2 ? 0.3 : 0.8;
        g.fillRect(0, s * band, view.w, band);
        g.fillRect(0, view.h - (s + 1) * band, view.w, band);
      }
      g.globalAlpha = 1;
    }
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
    for (i = 0; i < course.letters.length; i++) if (!course.letters[i].got) drawLetter(course.letters[i]);
    if (course.tape && !course.tape.got) drawTape(course.tape);
    for (i = 0; i < course.birds.length; i++) if (!course.birds[i].hit) drawBird(course.birds[i]);
    drawGhosts();
    for (i = 0; i < parts.length; i++) {
      if (!parts[i].shape) continue;
      g.globalAlpha = Math.max(0, parts[i].life / parts[i].max);
      drawPart(parts[i]);
    }
    g.globalAlpha = 1;
    drawPlayer();
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.shape) continue;
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.color;
      g.fillRect(Math.round(sx(p.x)), Math.round(sy(p.y)), 2, 2);
    }
    g.globalAlpha = 1;
    drawSpeedLines();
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
    cam.look = 0;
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

  function hiText(text, x, y, size, color, align, font) {
    ctx.font = (font ? "700 " : "") + size + "px " + (font || "Silom, Chicago, Geneva, sans-serif");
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
      if (q.world) {
        var sp = screenOf(q.x, q.y);
        hiText(q.text, (sp.x - zoom.x) * zoom.z * S, (sp.y - zoom.y) * zoom.z * S, Math.round((q.big ? 15 : 10) * S), q.color);
      } else hiText(q.text, W / 2, canvas.height * 0.4, Math.round(Math.min(22, 300 / Math.max(8, q.text.length)) * S), q.color);
    }
    ctx.globalAlpha = 1;
    if (state === "play" && rider && rider.combo && rider.combo.n) {
      var cb = rider.combo;
      var worth = Math.round(cb.pot * cb.n * mult());
      var heat = worth >= 20000 ? 4 : worth >= 8000 ? 3 : worth >= 3000 ? 2 : worth >= 1000 ? 1 : 0;
      var heatCol = heat === 4 ? STRIPES[Math.floor(clock * 12) % 6] : ["#ffffff", "#ffe14a", "#ff9a3d", "#ff2bd6"][heat];
      var pulse = reduce ? 1 : 1 + Math.sin(clock * (8 + heat * 4)) * 0.04 * heat;
      var stackFont = "Arial Black, Noto Sans, Impact, sans-serif";
      var stack = cb.names.slice(-5);
      var lx = 16 * S;
      var ly = 22 * S;
      var ni;
      for (ni = 0; ni < stack.length; ni++) {
        hiText(stack[ni], lx, ly + ni * 13 * S, Math.round(12 * S), "#ffffff", "left", stackFont);
      }
      var syScore = ly + Math.max(1, stack.length) * 13 * S + 2 * S;
      hiText("×" + cb.n, lx, syScore, Math.round(16 * S), "#ffe14a", "left", stackFont);
      hiText(fmt(worth), lx, syScore + 16 * S, Math.round((13 + heat) * S * pulse), heat ? heatCol : "#ffe14a", "left", stackFont);
      var my = 28 * S;
      if (rider.manual > 0) meter(W / 2, my, 70 * S, 1 - rider.manual / C.MANUAL_MAX, rider.manual > C.MANUAL_MAX * 0.7 ? "#ff5252" : "#3dfff2", "MANUAL");
      else if (rider.land > 0) meter(W / 2, my, 70 * S, rider.land / C.LINK_WINDOW, "#7CFF6B", coarse ? "HOLD OR JUMP" : "↓ MANUAL · JUMP");
    }
    if (state === "play" && rider && rider.trick) {
      var tp = Math.min(1, rider.trick.p);
      var tc = tp >= C.LAND.perfect ? "#3dfff2" : tp >= C.LAND.clean ? "#ffe14a" : "#ff5252";
      var ty = rider.combo && rider.combo.n ? (heat ? 74 * S : 58 * S) : 40 * S;
      meter(W / 2, ty, 86 * S, tp, tc, tp >= C.LAND.perfect ? "LAND" : "");
    }
    if (state === "play" && rider && !coarse && (rider.grind || rider.manual > 0) && rider.stun <= 0) balanceMeter();
    if (state === "play" && rider) {
      var tags = [];
      if (rider.fever > 0) tags.push(["SPECIAL ×2 " + Math.ceil(rider.fever), STRIPES[Math.floor(clock * 8) % 6]]);
      if (rider.doubler > 0) tags.push(["RAM ×2 " + Math.ceil(rider.doubler), "#ffe14a"]);
      if (rider.magnet > 0 && rider.fever <= 0) tags.push(["MAGNET " + Math.ceil(rider.magnet), "#ff7a7a"]);
      if (rider.shield) tags.push(["HAPPY MAC", "#7CFF6B"]);
      for (i = 0; i < tags.length; i++) hiText(tags[i][0], W - 8 * S, (16 + i * 11) * S, Math.round(8 * S), tags[i][1], "right");

      var bw = Math.min(W * 0.46, 240 * S);
      var bh = Math.max(6, Math.round(7 * S));
      var bx = (W - bw) / 2;
      var by = canvas.height - 14 * S;
      ctx.fillStyle = "#000";
      ctx.fillRect(bx - 2, by - bh - 2, bw + 4, bh + 4);
      ctx.fillStyle = "#241c10";
      ctx.fillRect(bx, by - bh, bw, bh);
      var fill = rider.fever > 0 ? rider.fever / C.FEVER_TIME : rider.feverMeter / C.FEVER_NEED;
      ctx.fillStyle = rider.fever > 0 ? STRIPES[Math.floor(clock * 10) % 6] : "#ffe14a";
      ctx.fillRect(bx, by - bh, Math.max(0, Math.round(bw * fill)), bh);
      hiText(rider.fever > 0 ? "SPECIAL · ←→ ↑↓" : "SPECIAL", W / 2, by - bh - 3 * S, Math.round(8 * S), "#ffe14a", "center", "Arial Black, Noto Sans, Impact, sans-serif");

      var word = course.word;
      var lx = 10 * S;
      var ly = canvas.height - 18 * S;
      for (var li = 0; li < word.length; li++) {
        hiText(word.charAt(li), lx + li * 10 * S, ly, Math.round(9 * S), letterMask & (1 << li) ? "#ffe14a" : "rgba(255,255,255,0.3)", "left");
      }
      if (run.tape) hiText("▣", lx + word.length * 10 * S + 4 * S, ly, Math.round(9 * S), "#3dfff2", "left");

      for (var pi = 0; pi < pills.length; pi++) {
        var py = (16 + (tags.length + pi) * 11) * S;
        hiText(pills[pi].text, W - 8 * S, py, Math.round(8 * S), pills[pi].frac >= 0.9 && Math.floor(clock * 4) % 2 ? "#ffe14a" : "#c3d6ff", "right");
      }

      if (mode.kind === "session" && sessionLeft <= 10) {
        var big = sessionLeft <= 0 ? "OVERTIME" : clockText(sessionLeft);
        hiText(big, W / 2, canvas.height - 32 * S, Math.round((sessionLeft <= 3 ? 16 : 12) * S), sessionLeft <= 3 ? "#ff5252" : "#ffe14a");
      }

      var right = W - 8 * S;
      var line = canvas.height - 6 * S;
      if (chase.length) {
        var ahead = chase.length - chaseAt;
        var next = chaseAt < chase.length ? chase[chaseAt] : null;
        var place = next ? "#" + (ahead + 1) : "#1";
        hiText(next ? place + " · " + fmt(Math.ceil(next.score - run.score)) + " to @" + next.handle : place + " · top of the board", right, line, Math.round(8 * S), next && next.buddy ? "#ff9ae8" : "#fff", "right");
        line -= 11 * S;
      }
      var ps = pb ? ghostSample(pb.g, 4, runTime) : null;
      if (ps && pb.score > 0) {
        var delta = Math.floor(run.score - ps.score);
        hiText("vs PB " + (delta >= 0 ? "+" : "−") + fmt(Math.abs(delta)), right, line, Math.round(8 * S), delta >= 0 ? "#7CFF6B" : "#ff7a7a", "right");
      }
    }
  }

  function screenOf(wx, wy) {
    if (use3d()) {
      var dx = (wx - rider.x) * 0.12;
      return { x: view.w * 0.5 + dx, y: view.h * 0.58 - (wy - rider.y) * 0.08 };
    }
    return { x: sx(wx), y: sy(wy) };
  }

  /** THPS-style balance bar over the rider: keep the needle in the middle with ← →. */
  function balanceMeter() {
    var S = view.s;
    var sp = screenOf(rider.x, rider.y);
    var cx = (sp.x - zoom.x) * zoom.z * S;
    var cy = (sp.y - zoom.y) * zoom.z * S - 46 * S;
    var w = 44 * S;
    var h = Math.max(3, Math.round(3 * S));
    var b = Math.max(-1, Math.min(1, rider.bal));
    var danger = Math.abs(b) > 0.7;
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(Math.round(cx - w / 2) - 1, Math.round(cy) - 1, Math.round(w) + 2, h + 2);
    ctx.fillStyle = "#7CFF6B";
    ctx.fillRect(Math.round(cx - w * 0.15), Math.round(cy), Math.round(w * 0.3), h);
    ctx.fillStyle = "#ffe14a";
    ctx.fillRect(Math.round(cx - w * 0.35), Math.round(cy), Math.round(w * 0.2), h);
    ctx.fillRect(Math.round(cx + w * 0.15), Math.round(cy), Math.round(w * 0.2), h);
    ctx.fillStyle = "#ff5252";
    ctx.fillRect(Math.round(cx - w / 2), Math.round(cy), Math.round(w * 0.15), h);
    ctx.fillRect(Math.round(cx + w * 0.35), Math.round(cy), Math.round(w * 0.15), h);
    var nx = Math.round(cx + b * w / 2);
    ctx.fillStyle = danger && Math.floor(clock * 10) % 2 ? "#ff5252" : "#fff";
    ctx.fillRect(nx - Math.max(1, Math.round(S)), Math.round(cy - 3 * S), Math.max(2, Math.round(2 * S)), h + Math.round(6 * S));
  }

  function meter(cx, y, w, frac, color, label) {
    var S = view.s;
    var h = Math.max(2, Math.round(2.5 * S));
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(Math.round(cx - w / 2) - 1, y - 1, Math.round(w) + 2, h + 2);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(cx - w / 2), y, Math.round(w * Math.max(0, Math.min(1, frac))), h);
    if (label) hiText(label, cx, y + h + 8 * S, Math.round(6 * S), "#fff");
  }

  function riderLook() {
    var id = save ? save.rider : "dex";
    return LOOKS[id] || LOOKS.dex;
  }

  function deckColors() {
    var d = C.findById(C.DECKS, save ? save.deck : "stock");
    return d && d.colors && d.colors.length ? d.colors : ["#d9b77e", "#a57a3d"];
  }

  function draw(dt) {
    resize();
    var play3d = use3d() && course && rider && state !== "menu";
    var menu3d = use3d() && state === "menu";
    if (screenEl) screenEl.classList.toggle("is-3d", !!(play3d || menu3d));

    if (menu3d) {
      var menuWorld = (save && save.lastWorld) || "skate";
      if (!menuCourse || menuCourse.world !== menuWorld) {
        menuCourse = new C.Course(menuWorld, 7);
        menuX = 480;
      }
      menuX += dt * (reduce ? 0 : 150);
      menuCourse.ensure(menuX + 2600);
      menuCourse.prune(menuX);
      var menuY = menuCourse.ground(menuX);
      world3d.sync({
        course: menuCourse,
        rider: {
          x: menuX, y: menuY, v: 260,
          lat: Math.sin(menuX * 0.004) * 0.7,
          bal: 0, grounded: true, vy: 0, stun: 0, invuln: 0, manual: 0,
        },
        world: menuWorld,
        look: riderLook(),
        deck: deckColors(),
        shake: 0,
        punch: 0,
      });
      world3d.render();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, view.w, view.h);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    if (play3d) {
      followCam(0); /* keep 2D cam/overlay math coherent for meters */
      try {
        world3d.sync({
          course: course,
          rider: rider,
          world: run.world,
          look: riderLook(),
          deck: deckColors(),
          shake: reduce ? 0 : shake,
          punch: reduce ? 0 : punch,
        });
        world3d.render();
      } catch (err) {
        play3d = false;
      }
    }
    if (play3d) {
      /* The flat city lives on the offscreen buffer. A same-size width write does not
         always drop its clip, and blitting that buffer paints the old city over the
         chase view. Resize once so the clip dies, then copy only the white flash. */
      var bw = buf.width;
      var bh = buf.height;
      buf.width = bw + 1;
      buf.width = bw;
      buf.height = bh;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      if (flash > 0) {
        g.fillStyle = "rgba(255,255,255," + flash * 0.55 + ")";
        g.fillRect(0, 0, bw, bh);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (flash > 0) ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
      zoom = { z: 1, x: 0, y: 0 };
      drawOverlay();
      return;
    }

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
    var z = state === "menu" || reduce ? 1 : 1 + punch;
    zoom = { z: 1, x: 0, y: 0 };
    if (z > 1.001) {
      var cw = view.w / z;
      var ch = view.h / z;
      var punchLead = rider ? camLead() : view.lead;
      zoom = {
        z: z,
        x: rider ? Math.max(0, Math.min(view.w - cw, sx(rider.x) - cw * punchLead)) : (view.w - cw) / 2,
        y: (view.h - ch) * 0.68,
      };
      ctx.drawImage(buf, zoom.x, zoom.y, cw, ch, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    }
    if (state !== "menu" && course && rider) drawOverlay();
  }

  /* HUD ------------------------------------------------------------------ */

  var shown = {};
  function paintHud(force) {
    var vals = {
      score: run ? fmt(Math.floor(run.score)) : "0",
      mult: "×" + ((state === "menu" || state === "results") && save ? C.rankOf(save) : mult()),
      flop: fmt((save ? save.floppies : 0) + (state === "play" && run ? run.floppies : 0)),
      dist: run ? fmt(Math.floor(run.meters)) : "0",
      lives: rider ? rider.lives : 3,
      timer: mode.kind === "session" && state !== "menu" ? clockText(sessionLeft) : "",
    };
    if (hud.goal) {
      if (vals.timer && (force || vals.timer !== shown.timer)) {
        hud.goal.hidden = false;
        hud.goal.textContent = "Time " + vals.timer;
        hud.goal.classList.toggle("is-low", sessionLeft <= 10);
      } else if (!vals.timer && shown.timer) {
        hud.goal.hidden = true;
        hud.goal.textContent = "";
        hud.goal.classList.remove("is-low");
      }
    }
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
    root.querySelectorAll("canvas[data-trailview]").forEach(function (cv) { paintTrail(cv, cv.getAttribute("data-trailview")); });
  }

  function paintTrail(cv, id) {
    var tr = C.findById(C.TRAILS, id);
    var c = cv.getContext("2d");
    cv.width = 108;
    cv.height = 36;
    c.imageSmoothingEnabled = false;
    c.fillStyle = "#14122a";
    c.fillRect(0, 0, 108, 36);
    if (!tr || !tr.colors.length) {
      c.fillStyle = "#555";
      c.font = "11px Silom, Chicago, Geneva, sans-serif";
      c.textAlign = "center";
      c.fillText("off", 54, 22);
      return;
    }
    for (var i = 0; i < 26; i++) {
      var x = 8 + i * 3.6 + Math.sin(i * 1.7) * 2;
      var y = 18 + Math.sin(i * 0.6) * 7 + Math.cos(i * 2.3) * 3;
      var col = tr.colors[i % tr.colors.length];
      c.globalAlpha = 0.35 + (i / 26) * 0.65;
      c.fillStyle = col;
      c.strokeStyle = col;
      if (tr.shape === "glyph") {
        if (i % 3) continue;
        c.font = "10px Silom, Chicago, Geneva, sans-serif";
        c.fillText(tr.glyph.charAt(i % tr.glyph.length), x, y + 4);
      } else if (tr.shape === "ring") {
        if (i % 2) continue;
        c.beginPath(); c.arc(x, y, 2.5, 0, Math.PI * 2); c.stroke();
      } else if (tr.shape === "star") {
        c.fillRect(x - 2, y, 5, 1); c.fillRect(x, y - 2, 1, 5);
      } else if (tr.shape === "floppy" || tr.shape === "mac") {
        if (i % 3) continue;
        c.fillStyle = tr.shape === "mac" ? "#e9e5da" : "#1c2a5a";
        c.fillRect(x - 3, y - 3, 6, 7);
        c.fillStyle = tr.shape === "mac" ? "#111" : "#f3f1ea";
        c.fillRect(x - 2, y - 2 + (tr.shape === "mac" ? 0 : 3), 4, 2);
      } else {
        c.fillRect(Math.round(x), Math.round(y), 3, 3);
      }
    }
    c.globalAlpha = 1;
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
    var list = [["ride", "Play"], ["goals", "Quests"], ["locker", "Gear"], ["buddies", "Social"], ["profile", "You"]];
    var dailyLeft = save ? save.daily.done.filter(function (d) { return !d; }).length : 0;
    return '<div class="brd-tabs" role="tablist">' + list.map(function (t) {
      var badge = t[0] === "goals" && dailyLeft ? '<em class="brd-badge">' + dailyLeft + "</em>" : t[0] === "buddies" && inboxCache && inboxCache.pending ? '<em class="brd-badge">' + inboxCache.pending + "</em>" : "";
      return '<button type="button" role="tab" class="brd-tab' + (tab === t[0] ? " is-on" : "") + '" aria-selected="' + (tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + badge + "</button>";
    }).join("") + "</div>";
  }

  function howToPlay() {
    var jump = coarse ? "Tap" : "Space";
    var lean = coarse ? "Swipe" : "← →";
    return '<ol class="brd-howto" aria-label="How to play">' +
      '<li><b>' + jump + "</b><span>Jump</span></li>" +
      "<li><b>" + lean + "</b><span>Lean / trick</span></li>" +
      "<li><b>Cyan</b><span>Land perfect</span></li>" +
      "</ol>";
  }

  function featureChips() {
    return '<ul class="brd-feats" aria-label="What you unlock">' +
      "<li><b>Combos</b> chain tricks for multipliers</li>" +
      "<li><b>Floppies</b> buy decks and riders</li>" +
      "<li><b>Quests</b> daily rewards + streak loot</li>" +
      "<li><b>Worlds</b> Street → Peak → Swell</li>" +
      "</ul>";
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
      setTimeout(function () {
        toast("Day " + opened.count + " streak", "+" + opened.reward + " floppies" + (opened.froze ? " · a freeze covered " + opened.froze + " missed day" + (opened.froze > 1 ? "s" : "") : ""));
        chime([659, 784, 988], 0.06);
      }, 300);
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
        worldIcon(w) + "<b>" + W.name + "</b><span>" + (open ? "best " + fmt(s.best[w]) : "Lv " + W.unlock) + "</span></button>";
    }).join("");
    var dc = daily.course;
    var disks = s.disks
      ? '<div class="brd-diskbar is-pulse">' + ICON_DISK + "<div><b>Open your Mystery Disk!</b><span>+floppies · rare decks · pity " + C.diskPityLeft(s) + "</span></div>" +
        '<button type="button" class="brd-btn brd-btn-gold" data-act="open-disk" data-from="menu">Open ×' + s.disks + "</button></div>"
      : "";
    var ss = s.session[board];
    var sdone = ss.goals.filter(Boolean).length;
    var dailyDone = s.daily.done.filter(Boolean).length;
    var nextDaily = daily.list.find(function (d, i) { return !s.daily.done[i]; });
    var nu = C.nextUnlock(s.level);
    var tease = nextDaily
      ? "Next quest: " + nextDaily.text + " · +" + nextDaily.reward.floppies + " floppies"
      : nu
        ? "Next unlock Lv " + nu.level + ": " + nu.names[0] + " · " + fmt(C.xpForLevel(nu.level) - s.xp) + " XP"
        : "Keep the streak · Day " + s.streak.count;
    var firstMission = s.missions.length ? C.missionAt(s.missions[0].i) : null;
    var missionLine = firstMission ? firstMission.text : "Clear your missions";
    var hook = '<p class="brd-hook' + (dailyDone >= 3 || s.disks ? " is-hot" : "") + '"><b>' + s.streak.count + "-day streak</b> · " +
      dailyDone + "/3 quests · " + fmt(s.floppies) + " floppies · Rank ×" + C.rankOf(s) + "</p>";
    return '<div class="brd-home">' +
      '<div class="brd-me brd-me--tight">' +
      '<canvas class="brd-me-pic" data-rider="' + s.rider + '" data-deck="' + s.deck + '" width="80" height="80" aria-hidden="true"></canvas>' +
      '<div class="brd-me-copy"><p class="brd-me-name">' + esc(s.name) + ' <span>Lv ' + s.level + "</span></p>" + xpBar(s) + "</div></div>" +
      howToPlay() +
      hook +
      '<div class="brd-playchoice">' +
      '<button type="button" class="brd-btn brd-btn-default brd-btn-hero is-pulse" data-act="ride" data-autofocus><b>FREE RIDE</b><small>Just skate ' + esc(C.WORLDS[board].name) + "</small></button>" +
      '<button type="button" class="brd-btn brd-btn-default brd-btn-hero" data-act="missions"><b>MISSIONS</b><small>' + esc(missionLine) + "</small></button>" +
      "</div>" +
      '<p class="brd-tease">' + esc(tease) + "</p>" +
      disks +
      '<div class="brd-worlds">' + worlds + "</div>" +
      featureChips() +
      '<div class="brd-modes">' +
      '<button type="button" class="brd-mode" data-act="daily"><b>Daily Course</b><span>Beat ' + fmt(dc.target) + " on " + C.WORLDS[dc.world].name + "</span><em>GO</em></button>" +
      '<button type="button" class="brd-mode" data-act="session"><b>2-min Session</b><span>' + sdone + "/" + C.SESSION_GOALS.length + " goals cleared</span><em>GO</em></button>" +
      "</div></div>";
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
    var dailyDone = s.daily.done.filter(Boolean).length;
    return '<p class="brd-hook' + (dailyDone >= 3 ? " is-hot" : "") + '"><b>' + dailyDone + "/3</b> today · streak day <b>" + s.streak.count + "</b> · Rank ×" + C.rankOf(s) + "</p>" +
      '<div class="brd-playhero"><button type="button" class="brd-btn brd-btn-default brd-btn-hero is-pulse" data-act="ride">RIDE FOR LOOT</button></div>' +
      '<h2 class="brd-h">Daily quests <span class="brd-small">reset in ' + left + "h</span></h2>" +
      '<ul class="brd-goals">' + dl + "</ul>" +
      '<p class="brd-small">Clear all three → sweep +' + C.DAILY_SWEEP.floppies + " floppies" + (s.daily.sweep ? " ✓" : "") + ".</p>" +
      '<h2 class="brd-h">Missions <span class="brd-small">' + toRank + " to next rank</span></h2>" +
      '<ul class="brd-goals brd-goals--missions">' + missions + "</ul>" +
      '<h2 class="brd-h">Login streak loot</h2><ol class="brd-streak">' + streak + "</ol>";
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
      var label = on ? "On board" : owned ? "Use" : d.disk ? "Mystery Disk · " + cap(d.disk) : s.level < d.level ? "Level " + d.level : d.price ? d.price + " floppies" : "Level " + d.level;
      return '<button type="button" class="brd-item brd-item--deck' + (on ? " is-on" : "") + (owned ? "" : " is-locked") + (d.disk ? " is-" + d.disk : "") + '" data-kind="deck" data-id="' + d.id + '">' +
        '<canvas data-deckview="' + d.id + '" width="108" height="36" aria-hidden="true"></canvas><b>' + esc(d.name) + "</b><span>" + esc(label) + "</span></button>";
    }).join("");
    var trails = C.TRAILS.map(function (t) {
      var owned = s.owned.trails.indexOf(t.id) >= 0;
      var on = s.trail === t.id;
      var label = on ? "On" : owned ? "Use" : t.disk ? "Mystery Disk · " + cap(t.disk) : "Level " + t.level;
      return '<button type="button" class="brd-item brd-item--deck' + (on ? " is-on" : "") + (owned ? "" : " is-locked") + (t.disk ? " is-" + t.disk : "") + '" data-kind="trail" data-id="' + t.id + '">' +
        '<canvas data-trailview="' + t.id + '" width="108" height="36" aria-hidden="true"></canvas><b>' + esc(t.name) + "</b><span>" + esc(label) + "</span></button>";
    }).join("");
    return '<p class="brd-small">You have <b>' + fmt(s.floppies) + "</b> floppies" + (s.disks ? " and <b>" + s.disks + "</b> Mystery Disk" + (s.disks > 1 ? "s" : "") + ' <button type="button" class="brd-btn brd-btn-sm brd-btn-gold" data-act="open-disk" data-from="locker">Open</button>' : "") + ". Level-up rewards unlock on their own.</p>" +
      '<h2 class="brd-h">Riders</h2><div class="brd-grid">' + riders + "</div>" +
      '<h2 class="brd-h">Decks</h2><div class="brd-grid brd-grid--decks">' + decks + "</div>" +
      '<h2 class="brd-h">Trails</h2><div class="brd-grid brd-grid--decks">' + trails + "</div>";
  }

  function cap(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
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
      ["daily", "week", "skate", "snow", "surf"].map(function (b) {
        return '<button type="button" class="brd-seg-btn" data-board="' + b + '">' + (b === "daily" ? "Daily" : b === "week" ? "Week" : C.WORLDS[b].name) + "</button>";
      }).join("") + '</div><p class="brd-small">Daily and Week are raw scores, no rank multiplier. Week adds up your best Daily Course each day since Monday.</p><div id="brdBoard"></div>';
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
    showDialog("Drop in",
      '<form class="brd-welcome" data-form="welcome">' +
      '<p class="brd-how"><b>The board rolls on its own.</b> Learn three moves, then chase a high score.</p>' +
      howToPlay() +
      featureChips() +
      '<fieldset class="brd-picks"><legend>Pick a rider</legend>' + riders + "</fieldset>" +
      '<label for="brdHandle">Handle</label><input id="brdHandle" name="handle" required minlength="3" maxlength="15" pattern="[A-Za-z0-9_]{3,15}" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="your_handle" data-autofocus/>' +
      '<label for="brdNewName">Display name <span class="brd-small">(optional)</span></label><input id="brdNewName" name="name" maxlength="20" placeholder="What buddies see"/>' +
      '<p class="brd-err" id="brdErr" role="alert">' + esc(err || "") + "</p>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="restore">Save key</button><button type="submit" class="brd-btn brd-btn-default brd-btn-hero is-pulse">PLAY</button></div>' +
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
    downHeld = false;
    showDialog("Paused",
      '<div class="brd-alert"><svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="6" fill="#ddd" stroke="#000" stroke-width="2"/><rect x="15" y="13" width="6" height="22" fill="#111"/><rect x="27" y="13" width="6" height="22" fill="#111"/></svg>' +
      "<div><p>Score <b>" + fmt(Math.floor(run.score)) + "</b> · " + fmt(Math.floor(run.meters)) + " m</p><p class=\"brd-small\">Space to resume</p></div></div>" +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="quit">End run</button><button type="button" class="brd-btn brd-btn-default" data-act="resume">Resume</button></div>');
  }

  var ICON_HAPPY = '<svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="3" width="30" height="38" rx="4" fill="#e6e2d8" stroke="#000" stroke-width="2"/><rect x="14" y="8" width="20" height="16" fill="#111"/><circle cx="20" cy="14" r="1.6" fill="#7CFF6B"/><circle cx="28" cy="14" r="1.6" fill="#7CFF6B"/><path d="M19 18q5 4 10 0" fill="none" stroke="#7CFF6B" stroke-width="1.6"/><rect x="12" y="41" width="24" height="4" fill="#bbb" stroke="#000" stroke-width="1.5"/></svg>';
  var ICON_BOMB = '<svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="22" cy="28" r="15" fill="#111"/><path d="M14 22a9 9 0 0 1 8-5" fill="none" stroke="#fff" stroke-width="2"/><path d="M31 16q6-9 12-4" fill="none" stroke="#111" stroke-width="2.5"/><path d="M42 6l2 4 4 1-4 2-1 4-2-4-4-1 4-2z" fill="#ffb800" stroke="#000" stroke-width=".8"/></svg>';
  var ICON_DISK = '<svg class="brd-disk-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 3h22l4 4v22H3z" fill="#ffd23f" stroke="#000" stroke-width="1.5"/><path d="M8 3h14v9H8z" fill="#fff6c8" stroke="#000"/><path d="M17 4.5h3v6h-3z" fill="#b8860b"/><path d="M7 17h18v12H7z" fill="#fffbe6" stroke="#000"/><text x="16" y="27" font-size="9" text-anchor="middle" font-family="Silom, Chicago, sans-serif">?</text></svg>';

  var resAnim = null;

  function levelPct(xp) {
    var lv = C.levelForXp(xp);
    var lo = C.xpForLevel(lv);
    var hi = C.xpForLevel(lv + 1);
    return { level: lv, pct: Math.max(0, Math.min(100, ((xp - lo) / (hi - lo)) * 100)), into: xp - lo, need: hi - lo };
  }

  function showResults() {
    var r = lastReport;
    var s = save;
    var session = lastRun.kind === "session";
    var gap = lastRun.bestBefore > 0 && !r.newBest && !r.sessionBest && lastRun.score < lastRun.bestBefore ? lastRun.bestBefore - lastRun.score : 0;
    var close = gap > 0 && gap <= lastRun.bestBefore * 0.2;
    var wiped = !session && !!(rider && rider.lives <= 0);
    var best = r.newBest || r.sessionBest || (session && !lastRun.bestBefore && lastRun.score > 0);
    var title = r.dare ? (r.dare.won ? "You beat @" + r.dare.from + "!" : "@" + r.dare.from + " still wins.") : session ? (r.goals.length ? "Goals complete!" : "Session over") : r.newBest ? "New best!" : close ? "So close." : wiped ? "Wipeout." : lastRun.kind === "daily" ? "Daily Course" : "Run over.";
    var stamp = r.dare && r.dare.won ? "WINNER" : best ? "NEW BEST" : r.goals.length ? "GOAL!" : "";
    var happy = session ? !!(best || r.goals.length || (r.dare && r.dare.won)) : !wiped || !!(r.newBest || (r.dare && r.dare.won));
    var lines = [];
    r.goals.forEach(function (g) { lines.push('<li class="brd-lvl"><b>Goal</b> ' + esc(g.text) + " <em>+Disk</em></li>"); });
    if (session) lines.push("<li><b>Goals</b> " + r.sessionDone + "/" + C.SESSION_GOALS.length + " done in " + esc(C.WORLDS[lastRun.world].name) + (r.sessionDone === C.SESSION_GOALS.length ? " · all clear!" : "") + "</li>");
    r.levelUps.forEach(function (lu) {
      var bits = ["+" + lu.floppies + " floppies"];
      lu.worlds.forEach(function (w) { bits.push(C.WORLDS[w].name + " (" + C.WORLDS[w].sport + ") unlocked"); });
      lu.riders.forEach(function (id) { bits.push(C.findById(C.RIDERS, id).name + " joins the crew"); });
      lu.decks.forEach(function (id) { bits.push(C.findById(C.DECKS, id).name + " deck"); });
      (lu.trails || []).forEach(function (id) { bits.push(C.findById(C.TRAILS, id).name + " trail"); });
      if (lu.disks) bits.push("Mystery Disk");
      lines.push('<li class="brd-lvl"><b>Level ' + lu.level + "!</b> " + esc(bits.join(" · ")) + "</li>");
    });
    r.missions.forEach(function (m) { lines.push("<li><b>Mission</b> " + esc(m.text) + " <em>+" + m.reward + "</em></li>"); });
    r.dailies.forEach(function (d) { lines.push("<li><b>Daily</b> " + esc(d.text) + " <em>+" + d.reward.floppies + "</em></li>"); });
    if (r.sweep) lines.push("<li><b>Daily Sweep!</b> All three done <em>+" + C.DAILY_SWEEP.floppies + " +Disk</em></li>");
    if (r.rankAfter > r.rankBefore) lines.push('<li class="brd-lvl"><b>Rank up!</b> Every point now counts ×' + r.rankAfter + " <em>+Disk</em></li>");
    if (r.dare) lines.push("<li><b>Dare</b> " + (r.dare.won ? "Won. +75 floppies" : "Only " + fmt(r.dare.target - lastRun.score + 1) + " short of @" + esc(r.dare.from) + ". Run it back.") + "</li>");
    if (gap) lines.unshift('<li class="brd-lvl"><b>' + (close ? "So close!" : "Your best") + "</b> " + fmt(gap) + " short of " + fmt(lastRun.bestBefore) + "</li>");
    (lastRun.near || []).slice(0, 2).forEach(function (g) {
      lines.push('<li class="brd-near"><b>Almost</b> ' + esc(g.text) + " <em>" + esc(pillText(g).replace(/^\S+ /, "")) + "</em></li>");
    });
    if (lastRun.kind === "daily") {
      var target = C.dailyFor(C.dayKey()).course.target;
      if (lastRun.score < target) lines.push("<li><b>Target</b> " + fmt(target - lastRun.score) + " to go on today's course</li>");
    }
    if (lastRun.passed.length) lines.push("<li><b>Passed</b> " + lastRun.passed.slice(-4).map(function (h) { return "@" + esc(h); }).join(", ") + (lastRun.passed.length > 4 ? " +" + (lastRun.passed.length - 4) : "") + "</li>");
    if (lastRun.next) lines.push("<li><b>Next up</b> @" + esc(lastRun.next.handle) + " · " + fmt(lastRun.next.score - lastRun.score + 1) + " to pass</li>");
    var nu = C.nextUnlock(s.level);
    if (nu) lines.push("<li><b>Level " + nu.level + "</b> unlocks " + esc(nu.names.join(", ")) + " · " + fmt(C.xpForLevel(nu.level) - s.xp) + " XP to go</li>");

    var diskBox = s.disks
      ? '<div class="brd-diskbar is-pending">' + ICON_DISK + "<div><b>" + (r.disks ? "+" + r.disks + " Mystery Disk" + (r.disks > 1 ? "s" : "") : "Mystery Disk" + (s.disks > 1 ? "s" : "") + " waiting") + "</b><span>" +
        esc(r.disks ? r.diskWhy.slice(0, 3).join(" · ") : "You have " + s.disks + " to open.") + "</span></div>" +
        '<button type="button" class="brd-btn brd-btn-gold" data-act="open-disk" data-from="results">Open' + (s.disks > 1 ? " (" + s.disks + ")" : "") + "</button></div>"
      : "";
    var canDare = saveKey && lastRun.kind === "free";
    var dareBtn = canDare ? '<button type="button" class="brd-btn" data-act="dare-pick">' + (lastRun.dareTo ? "Send dare to @" + esc(lastRun.dareTo) : "Dare a buddy…") + "</button>" : "";
    var animate = !reduce && !r.played;
    var startXp = animate ? r.xpBefore : s.xp;
    var lp = levelPct(startXp);
    var stats = fmt(Math.floor(run.meters)) + " m" + (session ? "" : " · zone " + (run.zone + 1)) + " · " + run.floppies + " floppies · " + run.tricks + " tricks" +
      (run.specials ? " · " + run.specials + " special" + (run.specials > 1 ? "s" : "") : "") + (run.gaps ? " · " + run.gaps + " gaps" : "") +
      (run.perfects ? " · " + run.perfects + " perfect" : "") + (run.combo > 1 ? " · best combo ×" + run.combo : "") + " · +" + r.xp + " XP";
    showDialog(title,
      '<div class="brd-alert">' + (happy ? ICON_HAPPY : ICON_BOMB) + '<div><p class="brd-big"><span id="brdResScore">' + (animate ? "0" : fmt(lastRun.score)) + "</span>" +
      (stamp ? ' <span class="brd-new brd-stamp' + (animate ? "" : " is-in") + '" id="brdResStamp">' + stamp + "</span>" : "") + "</p>" +
      '<p class="brd-small">' + stats + "</p>" +
      '<p><b id="brdResLvl">Level ' + lp.level + "</b></p>" +
      '<div class="brd-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Level progress"><span id="brdResXp" style="width:' + lp.pct.toFixed(1) + '%"></span></div>' +
      '<p class="brd-small" id="brdResXpText">' + fmt(lp.into) + " / " + fmt(lp.need) + " XP to level " + (lp.level + 1) + "</p></div></div>" +
      (lines.length ? '<ul class="brd-report">' + lines.map(function (l) { return animate ? l.replace("<li", '<li data-pending="1"') : l; }).join("") + "</ul>" : "") +
      diskBox +
      '<div class="brd-playhero" style="margin-top:10px"><button type="button" class="brd-btn brd-btn-default brd-btn-hero is-pulse" data-act="again" data-autofocus>' + (close ? "ONE MORE — SO CLOSE" : session ? "RUN IT BACK" : best ? "BEAT THAT AGAIN" : "ONE MORE RUN") + '</button></div>' +
      '<div class="brd-actions brd-actions--split"><button type="button" class="brd-btn" data-act="menu">Menu</button>' + dareBtn + '</div>', "brd-dlg--results");
    if (!animate) {
      dlgBody.querySelectorAll(".is-pending").forEach(function (el) { el.classList.remove("is-pending"); });
      return;
    }
    playResults(r, s, !!stamp);
  }

  /** Count the score up, stamp it, fill the XP bar (levels and all), then deal out the report one line at a time. */
  function playResults(r, s, stamped) {
    r.played = true;
    var scoreEl = $("brdResScore");
    var stampEl = $("brdResStamp");
    var xpEl = $("brdResXp");
    var xpText = $("brdResXpText");
    var lvlEl = $("brdResLvl");
    var items = Array.prototype.slice.call(dlgBody.querySelectorAll("[data-pending]"));
    var diskEl = dlgBody.querySelector(".brd-diskbar.is-pending");
    var final = lastRun.score;
    var countT = Math.min(1.3, 0.45 + String(final).length * 0.12);
    var xpFrom = r.xpBefore;
    var xpTo = s.xp;
    var t0 = 0;
    var lastTick = -1;
    var shownLevel = C.levelForXp(xpFrom);
    var stampAt = countT + 0.05;
    var xpAt = stampAt + (stamped ? 0.45 : 0.1);
    var xpT = xpTo > xpFrom ? Math.min(1.4, 0.5 + (C.levelForXp(xpTo) - shownLevel) * 0.35) : 0;
    var listAt = xpAt + xpT + 0.1;
    var dealt = 0;
    var anim = { done: false };
    function setXp(v) {
      var lp = levelPct(v);
      xpEl.style.transition = "none";
      xpEl.style.width = lp.pct.toFixed(1) + "%";
      xpText.textContent = fmt(lp.into) + " / " + fmt(lp.need) + " XP to level " + (lp.level + 1);
      if (lp.level !== shownLevel) {
        shownLevel = lp.level;
        lvlEl.textContent = "Level " + lp.level + "!";
        lvlEl.parentNode.classList.remove("is-pop");
        void lvlEl.parentNode.offsetWidth;
        lvlEl.parentNode.classList.add("is-pop");
        chime([523, 659, 784, 1047, 1319], 0.05, "triangle");
        buzz([20, 30, 20]);
      }
    }
    function finish() {
      if (anim.done) return;
      anim.done = true;
      resAnim = null;
      scoreEl.textContent = fmt(final);
      if (stampEl) stampEl.classList.add("is-in");
      setXp(xpTo);
      items.forEach(function (el) { el.removeAttribute("data-pending"); });
      if (diskEl) diskEl.classList.remove("is-pending");
    }
    function step(now) {
      if (anim.done || dlg.hidden || !document.body.contains(scoreEl)) { anim.done = true; resAnim = null; return; }
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      var f = Math.min(1, t / countT);
      var eased = 1 - Math.pow(1 - f, 3);
      scoreEl.textContent = fmt(Math.round(final * eased));
      var tick = Math.floor(t / 0.055);
      if (f < 1 && tick !== lastTick) {
        lastTick = tick;
        sfx(500 + eased * 900, 0.025, "square", 0.018);
      }
      if (stampEl && t >= stampAt && !stampEl.classList.contains("is-in")) {
        stampEl.classList.add("is-in");
        sfx(110, 0.18, "square", 0.07, 55);
        chime([784, 1047, 1568], 0.05, "triangle");
        buzz(30);
        confetti(dlg, 26);
      }
      if (xpT && t >= xpAt) setXp(xpFrom + (xpTo - xpFrom) * Math.min(1, (t - xpAt) / xpT));
      while (dealt < items.length && t >= listAt + dealt * 0.17) {
        items[dealt].removeAttribute("data-pending");
        var hot = items[dealt].classList.contains("brd-lvl");
        sfx(hot ? 1047 : 784, 0.05, "triangle", 0.03);
        dealt++;
      }
      var diskAt = listAt + items.length * 0.17 + 0.1;
      if (diskEl && t >= diskAt && diskEl.classList.contains("is-pending")) {
        diskEl.classList.remove("is-pending");
        chime([659, 988, 1319], 0.05, "triangle");
      }
      if (t >= diskAt + 0.05 && dealt >= items.length && (!xpT || t >= xpAt + xpT)) { finish(); return; }
      requestAnimationFrame(step);
    }
    anim.finish = finish;
    resAnim = anim;
    requestAnimationFrame(step);
  }

  function confetti(host, n) {
    if (reduce) return;
    var box = document.createElement("div");
    box.className = "brd-confetti";
    for (var i = 0; i < n; i++) {
      var p = document.createElement("i");
      p.style.left = (5 + Math.random() * 90) + "%";
      p.style.background = STRIPES[i % STRIPES.length];
      p.style.animationDelay = (Math.random() * 0.25).toFixed(2) + "s";
      p.style.setProperty("--dx", Math.round((Math.random() - 0.5) * 120) + "px");
      p.style.setProperty("--rot", Math.round(Math.random() * 720 - 360) + "deg");
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1800);
  }

  /* Mystery Disks ---------------------------------------------------------- */

  var TIER_COLORS = { common: "#9aa3ad", rare: "#3d8bff", epic: "#b23dff", legendary: "#ffb800" };
  var diskFrom = "menu";

  function prizeArt(p) {
    if (p.kind === "deck") return '<canvas data-deckview="' + p.id + '" width="108" height="36" aria-hidden="true"></canvas>';
    if (p.kind === "trail") return '<canvas data-trailview="' + p.id + '" width="108" height="36" aria-hidden="true"></canvas>';
    if (p.kind === "mac") return ICON_HAPPY;
    if (p.kind === "freeze") return '<svg class="brd-alert-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#cfe9ff" stroke="#000" stroke-width="2"/><path d="M24 8v32M10 16l28 16M10 32l28-16" stroke="#1f6fd0" stroke-width="3" stroke-linecap="round"/></svg>';
    return '<svg class="brd-alert-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 1.5h11l2 2v11h-13z" fill="#1c1f2a" stroke="#000"/><path d="M4 1.5h7v4.5H4z" fill="#c9ccd2"/><path d="M8.5 2.5h1.5v2.5H8.5z" fill="#1c1f2a"/><path d="M3.5 8.5h9v5.5h-9z" fill="#f3f1ea"/><path d="M3.5 8.5h9v1.2h-9z" fill="#ff2bd6"/></svg>';
  }

  function prizeBlurb(p) {
    if (p.kind === "mac") return "Your next free ride or session starts with a shield.";
    if (p.kind === "freeze") return "Miss a day and your streak survives. You have " + save.freezes + ".";
    if (p.kind === "deck") return "Fresh deck, straight into your Locker.";
    if (p.kind === "trail") return "Streams off your board in the air and on rails.";
    return "Straight into your floppy stash. You have " + fmt(save.floppies) + ".";
  }

  /** Open one disk: a System 7 copy dialog that builds tension, then the reveal. */
  function openDiskDialog(from) {
    if (from) diskFrom = from;
    if (resAnim) resAnim.finish();
    var prize = C.openDisk(save);
    if (!prize) { toast("No disks", "Level up, finish goals and sweep the dailies to earn more."); return; }
    persist(true);
    var tier = C.findById(C.DISK_TIERS, prize.tier);
    showDialog("Mystery Disk",
      '<div class="brd-copy">' + ICON_DISK + '<div><p>Copying “Mystery Disk” to Locker…</p>' +
      '<div class="brd-meter brd-meter--copy"><span id="brdCopy" style="width:0%"></span></div>' +
      '<p class="brd-small" id="brdCopyText">Reading disk…</p></div></div>' +
      '<div class="brd-prize is-pending" id="brdPrize" style="--tier:' + TIER_COLORS[prize.tier] + '">' +
      '<p class="brd-tier">' + esc(tier.name.toUpperCase()) + "</p>" + prizeArt(prize) +
      '<p class="brd-prize-name">' + esc(prize.name) + "</p><p class=\"brd-small\">" + esc(prizeBlurb(prize)) + "</p></div>" +
      '<div class="brd-actions brd-actions--split" id="brdPrizeActs" hidden><button type="button" class="brd-btn" data-act="disk-done">Done</button>' +
      (prize.kind === "deck" || prize.kind === "trail" ? '<button type="button" class="brd-btn" data-act="equip" data-equip="' + prize.kind + '" data-id="' + prize.id + '">Equip</button>' : "") +
      (save.disks ? '<button type="button" class="brd-btn brd-btn-gold brd-btn-default" data-act="open-disk">Open another (' + save.disks + ")</button>" : "") +
      "</div>" +
      '<p class="brd-small brd-pity">' + (prize.tier === "epic" || prize.tier === "legendary" ? "Lucky. " : "") + "Epic or better guaranteed within " + C.diskPityLeft(save) + " disk" + (C.diskPityLeft(save) > 1 ? "s" : "") + ".</p>", "brd-dlg--disk");
    var bar = $("brdCopy");
    var label = $("brdCopyText");
    var box = $("brdPrize");
    var acts = $("brdPrizeActs");
    var rare = prize.tier !== "common";
    var dur = reduce ? 0 : rare ? 1.6 : 1.1;
    var t0 = 0;
    var hinted = false;
    var lastSeek = 0;
    function reveal() {
      bar.style.width = "100%";
      label.textContent = "Done.";
      box.classList.remove("is-pending");
      box.classList.add("is-" + prize.tier);
      acts.hidden = false;
      var def = acts.querySelector(".brd-btn-default") || acts.querySelector("[data-act=disk-done]");
      try { def.focus({ preventScroll: true }); } catch (e) {}
      if (prize.tier === "legendary") {
        chime([523, 659, 784, 1047, 1319, 1568, 2093, 2637], 0.06, "triangle");
        confetti(dlg, 60);
        buzz([30, 40, 30, 40, 60]);
      } else if (prize.tier === "epic") {
        chime([523, 784, 1047, 1319, 1568], 0.06, "triangle");
        confetti(dlg, 40);
        buzz([20, 30, 40]);
      } else if (prize.tier === "rare") {
        chime([659, 988, 1319], 0.06, "triangle");
        confetti(dlg, 16);
      } else {
        chime([784, 1047], 0.06, "triangle");
      }
    }
    if (!dur) { reveal(); return; }
    function step(now) {
      if (dlg.hidden || !document.body.contains(bar)) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      var f = Math.min(1, t / dur);
      var shown = f < 0.7 ? f / 0.7 * 0.8 : 0.8 + (f - 0.7) / 0.3 * 0.2;
      bar.style.width = (shown * 100).toFixed(1) + "%";
      if (t - lastSeek > 0.09 + Math.random() * 0.12) {
        lastSeek = t;
        sfx(90 + Math.random() * 60, 0.03, "square", 0.03);
      }
      if (!hinted && f > 0.72) {
        hinted = true;
        label.textContent = rare ? "Wait… something's on here." : "Almost there…";
        if (rare) {
          bar.parentNode.style.setProperty("--tier", TIER_COLORS[prize.tier]);
          bar.parentNode.classList.add("is-tier");
          sfx(prize.tier === "legendary" ? 1568 : prize.tier === "epic" ? 1319 : 1047, 0.2, "triangle", 0.05);
        }
      }
      if (f >= 1) { reveal(); return; }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function showDarePicker() {
    showDialog("Dare a buddy", '<p class="brd-small">They ride your exact course with your ghost alongside. Beat ' + fmt(lastRun.raw) + " to win (raw score, no rank multiplier).</p><div id=\"brdDareList\"><p class=\"brd-small\">Loading…</p></div>" +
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
    api("dare", { to: handle, world: lastRun.world, seed: lastRun.seed, score: lastRun.raw, ghost: lastRun.ghost }).then(function (res) {
      if (res.ok) {
        toast("Dare sent", "@" + handle + " has to beat " + fmt(lastRun.raw));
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
        : '<p class="brd-small">' + (which === "daily" ? "Nobody has ridden today's course yet. Be first." : which === "week" ? "No Daily Course scores this week yet." : "No scores yet.") + "</p>";
    });
  }

  function setErr(msg) {
    var el = $("brdErr");
    if (el) el.textContent = msg || "";
  }

  function riderOrDeck(kind, id) {
    if (kind === "trail") {
      var tr = C.findById(C.TRAILS, id);
      if (!tr) return;
      if (save.owned.trails.indexOf(id) >= 0) {
        save.trail = id;
        sfx(660, 0.06, "square", 0.04);
        persist();
        showMenu("locker");
      } else {
        sfx(140, 0.15, "square", 0.04);
        toast(tr.name, tr.disk ? "Only found in Mystery Disks." : "Level-up reward at level " + tr.level + ".");
      }
      return;
    }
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
      toast(item.name, err === "disk" ? "Only found in Mystery Disks." : err === "level" ? "Reach level " + item.level + " first." : err === "floppies" ? "You need " + item.price + " floppies." : "Level-up reward at level " + item.level + ".");
    }
  }

  dlg.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-world],[data-act],[data-kind],[data-board]");
    if (resAnim && (!t || t.getAttribute("data-act") !== "open-disk")) {
      resAnim.finish();
      if (!t) return;
    }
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
      case "missions": startRun("free", { world: board, missions: true }); break;
      case "session": startRun("session", { world: board, seed: C.sessionSeed(board) }); break;
      case "open-disk": openDiskDialog(t.getAttribute("data-from")); break;
      case "disk-done":
        if (diskFrom === "results" && lastReport) showResults();
        else showMenu(diskFrom === "locker" ? "locker" : "ride");
        break;
      case "equip":
        if (t.getAttribute("data-equip") === "deck") save.deck = t.getAttribute("data-id");
        else save.trail = t.getAttribute("data-id");
        persist();
        t.disabled = true;
        t.textContent = "Equipped";
        sfx(660, 0.06, "square", 0.04);
        break;
      case "daily":
        var dc = C.dailyFor(C.dayKey()).course;
        startRun("daily", { world: dc.world, seed: dc.seed });
        break;
      case "again": rideAgain(); break;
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
        if (kind === "welcome") {
          toast(res.ok ? "You're in" : "Playing offline", "@" + save.handle);
          startRun("free", { world: "skate" });
          return;
        }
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
    if (freeze > 0 && (state === "play" || state === "over")) {
      freeze -= real;
      tickFx(real * 0.2);
    } else if (state === "play") {
      update(real);
      tickFx(real);
      paintHud();
    } else if (state === "over") {
      update(real);
      tickFx(real);
      if (clock - deadAt > 0.9) finishRun();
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
    if (e.code === "KeyR" && !e.repeat && !e.metaKey && !e.ctrlKey && (state === "play" || state === "over" || state === "pause" || state === "results")) {
      e.preventDefault();
      quickRetry();
      return;
    }
    if (e.code === "ArrowDown" || e.code === "KeyS") downHeld = true;
    if (state === "over" && (e.code === "Space" || e.code === "Enter")) {
      e.preventDefault();
      if (!e.repeat) finishRun();
      return;
    }
    if (state === "play") {
      var inAir = rider && !rider.grounded && !rider.grind && rider.stun <= 0;
      if (e.code === "KeyW" && inAir) {
        e.preventDefault();
        if (!e.repeat) trick("up");
        return;
      }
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
    if (state === "results" && resAnim && !resAnim.done && (e.code === "Space" || e.code === "Enter" || e.code === "Escape")) {
      e.preventDefault();
      resAnim.finish();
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
    if (e.code === "ArrowDown" || e.code === "KeyS") downHeld = false;
  });
  window.addEventListener("blur", function () { downHeld = false; if (state === "play") showPause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden && state === "play") showPause(); });
  hud.pause.addEventListener("click", function () {
    hud.pause.blur();
    if (state === "play") showPause();
    else if (state === "pause") { state = "play"; hideDialog(); }
  });

  canvas.tabIndex = 0;
  var swipe = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (state === "over") { e.preventDefault(); finishRun(); return; }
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
