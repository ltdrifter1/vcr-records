/* Club Copy — Skate Session (Special menu). */
(function () {
  "use strict";

  var canvas = document.getElementById("skateCanvas");
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var overlay = document.getElementById("skateOverlay");
  var overlayTitle = document.getElementById("skateOverlayTitle");
  var overlayCopy = document.getElementById("skateOverlayCopy");
  var dropBtn = document.getElementById("skateDrop");
  var scoreEl = document.getElementById("skateScore");
  var comboEl = document.getElementById("skateCombo");
  var bestEl = document.getElementById("skateBest");
  var nowEl = document.getElementById("skateNow");
  var nowTrackEl = document.getElementById("skateNowTrack");
  var grindAcc = 0;

  var W = 320;
  var H = 180;
  var GROUND = 148;
  var HS_KEY = "cc.skateBest";
  var best = 0;
  try {
    best = Math.max(0, parseInt(localStorage.getItem(HS_KEY) || "0", 10) || 0);
  } catch (e) {}

  var state = "title";
  var score = 0;
  var combo = 1;
  var comboTimer = 0;
  var distance = 0;
  var speed = 1.55;
  var shake = 0;
  var flash = 0;
  var musicArmed = false;
  var lastTs = 0;
  var pops = [];
  var sparks = [];
  var floats = [];

  var skater = {
    x: 78,
    y: GROUND,
    vy: 0,
    onGround: true,
    grinding: false,
    crouch: false,
    spin: 0,
    trick: "",
    trickLock: 0,
    boardAngle: 0,
    alive: true,
    invuln: 0,
  };

  var world = [];
  var nextSpawn = 120;
  var bgScroll = 0;
  var keys = Object.create(null);
  var holdJump = false;
  var holdGrind = false;
  var reduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function rnd(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function resize() {
    var rect = canvas.parentElement.getBoundingClientRect();
    var scale = Math.max(2, Math.min(4, Math.floor(Math.min(rect.width / W, rect.height / H)) || 2));
    canvas.width = W * scale;
    canvas.height = H * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function setHud() {
    if (scoreEl) scoreEl.textContent = String(Math.floor(score));
    if (comboEl) {
      comboEl.hidden = combo <= 1 || state !== "play";
      comboEl.textContent = "×" + combo;
    }
    if (bestEl) bestEl.textContent = "BEST " + best;
  }

  function floatText(text, x, y, color) {
    floats.push({ text: text, x: x, y: y, life: 1, color: color || "#fff" });
  }

  function pop(x, y, n, color) {
    var i;
    for (i = 0; i < n; i++) {
      pops.push({
        x: x,
        y: y,
        vx: rnd(-1.6, 1.6),
        vy: rnd(-2.4, -0.4),
        life: rnd(0.4, 0.9),
        color: color || "#ffd45a",
      });
    }
  }

  function spark(x, y) {
    sparks.push({
      x: x + rnd(-4, 4),
      y: y + rnd(-2, 1),
      vx: rnd(-0.4, 0.8),
      vy: rnd(-1.2, -0.2),
      life: rnd(0.15, 0.35),
    });
  }

  function resetRun() {
    score = 0;
    combo = 1;
    comboTimer = 0;
    distance = 0;
    speed = 1.55;
    shake = 0;
    flash = 0;
    pops.length = 0;
    sparks.length = 0;
    floats.length = 0;
    world.length = 0;
    nextSpawn = 40;
    skater.x = 78;
    skater.y = GROUND;
    skater.vy = 0;
    skater.onGround = true;
    skater.grinding = false;
    skater.crouch = false;
    skater.spin = 0;
    skater.trick = "";
    skater.trickLock = 0;
    skater.boardAngle = 0;
    skater.alive = true;
    skater.invuln = 0.6;
    grindAcc = 0;
    seedOpening();
    setHud();
  }

  function seedOpening() {
    world.push({ type: "flat", x: 0, w: 280 });
    world.push({ type: "rail", x: 300, w: 90, y: GROUND - 10 });
    world.push({ type: "flat", x: 420, w: 160 });
    world.push({ type: "gap", x: 600, w: 42 });
    world.push({ type: "flat", x: 642, w: 200 });
    world.push({ type: "cone", x: 720, y: GROUND });
    world.push({ type: "tape", x: 780, y: GROUND - 34 });
  }

  function spawnChunk() {
    var edge = 0;
    var i;
    for (i = 0; i < world.length; i++) {
      edge = Math.max(edge, world[i].x + world[i].w);
    }
    if (edge > distance + 520) return;

    var roll = Math.random();
    var x = Math.max(edge + rnd(18, 46), distance + 300);
    if (roll < 0.28) {
      var gapW = 30 + Math.min(54, distance / 900) + rnd(0, 18);
      world.push({ type: "gap", x: x, w: gapW });
      world.push({ type: "flat", x: x + gapW, w: rnd(90, 180) });
    } else if (roll < 0.55) {
      var railW = rnd(70, 140);
      world.push({ type: "rail", x: x, w: railW, y: GROUND - (Math.random() < 0.35 ? 18 : 10) });
      if (Math.random() < 0.55) {
        world.push({ type: "tape", x: x + railW * 0.5, y: GROUND - 48 - rnd(0, 18) });
      }
      world.push({ type: "flat", x: x + railW, w: rnd(70, 140) });
    } else if (roll < 0.75) {
      world.push({ type: "car", x: x, w: 54, y: GROUND });
      world.push({ type: "flat", x: x + 54, w: rnd(100, 170) });
      if (Math.random() < 0.4) world.push({ type: "tape", x: x + 24, y: GROUND - 58 });
    } else {
      world.push({ type: "flat", x: x, w: rnd(110, 200) });
      if (Math.random() < 0.7) world.push({ type: "cone", x: x + rnd(30, 90), y: GROUND });
      if (Math.random() < 0.45) world.push({ type: "tape", x: x + rnd(40, 120), y: GROUND - 30 - rnd(0, 20) });
    }
  }

  function underfoot() {
    var footX = skater.x + 10;
    var bestRail = null;
    var overGap = false;
    var i;
    var o;
    for (i = 0; i < world.length; i++) {
      o = world[i];
      if (footX < o.x || footX > o.x + o.w) continue;
      if (o.type === "gap") overGap = true;
      if (o.type === "rail") bestRail = o;
    }
    return { gap: overGap, rail: bestRail };
  }

  function bumpCombo(amount) {
    comboTimer = 1.6;
    if (amount > 0) combo = Math.min(6, combo + amount);
    setHud();
  }

  function addScore(n, label, x, y) {
    var mult = 1 + (combo - 1) * 0.35;
    var gained = Math.max(1, Math.floor(n * mult));
    score += gained;
    if (label) floatText(label + " +" + gained, x, y, "#ffd45a");
    setHud();
  }

  function doOllie() {
    if (state !== "play" || !skater.alive) return;
    if (!skater.onGround && !skater.grinding) return;
    skater.grinding = false;
    skater.onGround = false;
    skater.vy = holdJump ? -5.1 : -4.35;
    skater.boardAngle = -0.35;
    skater.trick = "";
    skater.trickLock = 0;
    pop(skater.x + 8, skater.y, 4, "#fff");
    addScore(10, "OLLIE", skater.x, skater.y - 18);
  }

  function doTrick(dir) {
    if (state !== "play" || !skater.alive) return;
    if (skater.onGround || skater.grinding) return;
    if (skater.trickLock > 0) return;
    skater.trick = dir < 0 ? "KICKFLIP" : "HEELFLIP";
    skater.spin = dir < 0 ? -1 : 1;
    skater.trickLock = 0.7;
    skater.boardAngle += dir * 0.8;
    bumpCombo(1);
    addScore(40, skater.trick, skater.x, skater.y - 24);
    pop(skater.x + 8, skater.y - 8, 6, dir < 0 ? "#7ad7ff" : "#ff8ad4");
  }

  function crash(reason) {
    if (!skater.alive) return;
    skater.alive = false;
    skater.grinding = false;
    skater.onGround = false;
    skater.vy = -2.2;
    shake = 10;
    flash = 0.35;
    pop(skater.x + 8, skater.y - 6, 18, "#ff6b4a");
    combo = 1;
    setHud();
    if (score > best) {
      best = Math.floor(score);
      try {
        localStorage.setItem(HS_KEY, String(best));
      } catch (e) {}
    }
    window.setTimeout(function () {
      state = "over";
      showOverlay(
        score >= best && score > 0 ? "NEW BEST" : "BAILED",
        (reason || "Session over") + " · " + Math.floor(score) + " pts",
        "Again"
      );
    }, 650);
  }

  function showOverlay(title, copy, btn) {
    if (!overlay) return;
    overlay.hidden = false;
    if (overlayTitle) overlayTitle.textContent = title;
    if (overlayCopy) overlayCopy.textContent = copy;
    if (dropBtn) dropBtn.textContent = btn || "Drop In";
  }

  function hideOverlay() {
    if (overlay) overlay.hidden = true;
  }

  function paintNowPlaying(detail) {
    if (!nowEl || !nowTrackEl) return;
    var track = detail && detail.track;
    if (!track) {
      nowEl.hidden = true;
      return;
    }
    var title = track.title || "Untitled";
    var artist = track.artist || track.releaseTitle || "";
    nowTrackEl.textContent = artist ? title + " — " + artist : title;
    nowEl.hidden = false;
  }

  function startMusicShuffle() {
    if (musicArmed) return;
    musicArmed = true;
    document.body.classList.add("vcr-dock-away");
    var player = window.VCRPlayer;
    if (!player || typeof player.shuffle !== "function") return;
    try {
      var st = player.getState && player.getState();
      if (st && st.playing) {
        paintNowPlaying(st);
        return;
      }
      player.shuffle();
    } catch (e) {}
  }

  window.addEventListener("vcr:player", function (e) {
    paintNowPlaying(e.detail || {});
  });
  if (window.VCRPlayer && window.VCRPlayer.getState) {
    try {
      paintNowPlaying(window.VCRPlayer.getState());
    } catch (e) {}
  }
  document.body.classList.add("vcr-dock-away");

  function dropIn() {
    startMusicShuffle();
    resetRun();
    state = "play";
    hideOverlay();
  }

  function update(dt) {
    bgScroll += speed * 12 * dt;
    if (state === "title") {
      skater.y = GROUND + Math.sin(performance.now() / 350) * 1.5;
      return;
    }
    if (state !== "play" || !skater.alive) {
      if (!skater.alive) {
        skater.vy += 18 * dt;
        skater.y += skater.vy;
        skater.spin += dt * 8;
      }
      tickFx(dt);
      return;
    }

    distance += speed * 60 * dt;
    speed = Math.min(3.35, 1.55 + distance / 4200);
    nextSpawn -= 60 * dt;
    if (nextSpawn <= 0) {
      spawnChunk();
      nextSpawn = rnd(18, 42);
    }

    skater.crouch = !!(holdGrind || keys.ArrowDown || keys.KeyS) && skater.onGround;
    if (skater.invuln > 0) skater.invuln -= dt;
    if (skater.trickLock > 0) skater.trickLock -= dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0 && combo > 1) {
        combo = Math.max(1, combo - 1);
        comboTimer = combo > 1 ? 1.2 : 0;
        setHud();
      }
    }

    var footing = underfoot();
    if (skater.grinding && footing.rail) {
      skater.y = footing.rail.y;
      skater.vy = 0;
      skater.onGround = false;
      spark(skater.x + 6, skater.y + 2);
      grindAcc += 10 * dt * (1 + (combo - 1) * 0.2);
      if (grindAcc >= 1) {
        var grindPts = Math.floor(grindAcc);
        grindAcc -= grindPts;
        score += grindPts;
        setHud();
      }
      if (Math.random() < 0.02) floatText("GRIND", skater.x, skater.y - 14, "#ffd45a");
      comboTimer = Math.max(comboTimer, 0.9);
    } else if (skater.grinding && !footing.rail) {
      skater.grinding = false;
      skater.vy = -1.2;
    }

    if (!skater.grinding) {
      skater.vy += 16.5 * dt;
      skater.y += skater.vy;
      if (skater.y >= GROUND) {
        if (footing.gap) {
          crash("Ate concrete");
        } else {
          var hard = skater.vy > 7.2;
          skater.y = GROUND;
          skater.vy = 0;
          skater.onGround = true;
          skater.boardAngle *= 0.4;
          if (skater.trick) {
            if (hard) crash("Slappy landing");
            else {
              addScore(30, "STICKY", skater.x, skater.y - 20);
              bumpCombo(1);
              pop(skater.x + 8, skater.y, 8, "#9dff7a");
            }
            skater.trick = "";
          } else if (hard) {
            addScore(8, "HEAVY", skater.x, skater.y - 16);
          }
          if ((holdGrind || keys.ArrowDown || keys.KeyS) && footing.rail) {
            skater.grinding = true;
            skater.onGround = false;
            skater.y = footing.rail.y;
            bumpCombo(1);
            addScore(25, "LOCK IN", skater.x, skater.y - 18);
          }
        }
      } else {
        skater.onGround = false;
        if (!skater.grinding && footing.rail && skater.vy > 0 && skater.y >= footing.rail.y - 6 && skater.y <= footing.rail.y + 8) {
          skater.grinding = true;
          skater.y = footing.rail.y;
          skater.vy = 0;
          skater.trick = "";
          bumpCombo(1);
          addScore(25, "GRIND", skater.x, skater.y - 16);
        }
      }
    }

    if (skater.boardAngle !== 0) {
      skater.boardAngle *= skater.onGround ? 0.7 : 0.96;
      if (Math.abs(skater.boardAngle) < 0.02) skater.boardAngle = 0;
    }

    // Obstacles + tapes
    var i;
    var o;
    var foot = skater.x + 10;
    for (i = world.length - 1; i >= 0; i--) {
      o = world[i];
      o.x -= speed * 60 * dt;
      if (o.x + o.w < -40) {
        world.splice(i, 1);
        continue;
      }
      if (o.type === "tape" && !o.got) {
        if (Math.abs(foot - (o.x + 4)) < 14 && Math.abs(skater.y - o.y) < 22) {
          o.got = true;
          bumpCombo(1);
          addScore(75, "TAPE", o.x, o.y - 10);
          pop(o.x, o.y, 10, "#e23b10");
        }
      }
      if ((o.type === "cone" || o.type === "car") && skater.invuln <= 0) {
        var top = o.type === "car" ? GROUND - 22 : GROUND - 12;
        if (
          foot > o.x + 4 &&
          foot < o.x + o.w - 4 &&
          skater.y > top &&
          !skater.grinding
        ) {
          if (skater.y < GROUND - 2 && skater.vy < 0) continue;
          crash(o.type === "car" ? "Hood ornament" : "Cone city");
        }
      }
    }

    // Passive score for rolling — distance is the slow base drip
    score += speed * 3.5 * dt;
    setHud();
    tickFx(dt);
  }

  function tickFx(dt) {
    var i;
    for (i = pops.length - 1; i >= 0; i--) {
      pops[i].life -= dt;
      pops[i].x += pops[i].vx;
      pops[i].y += pops[i].vy;
      pops[i].vy += 6 * dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      sparks[i].life -= dt;
      sparks[i].x += sparks[i].vx;
      sparks[i].y += sparks[i].vy;
      if (sparks[i].life <= 0) sparks.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      floats[i].life -= dt;
      floats[i].y -= 18 * dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - 30 * dt);
    if (flash > 0) flash = Math.max(0, flash - dt);
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1b2a3a");
    g.addColorStop(0.45, "#3a4f5f");
    g.addColorStop(1, "#8a6a4a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Sun / moon disc
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath();
    ctx.arc(260, 36, 18, 0, Math.PI * 2);
    ctx.fill();

    var i;
    var x;
    for (i = 0; i < 8; i++) {
      x = ((i * 54 - bgScroll * 0.15) % (W + 60)) - 30;
      ctx.fillStyle = i % 2 ? "#243240" : "#2c3b4a";
      ctx.fillRect(x, 70, 40, 60);
      ctx.fillStyle = "#1a2430";
      ctx.fillRect(x + 6, 78, 8, 10);
      ctx.fillRect(x + 20, 78, 8, 10);
      ctx.fillRect(x + 6, 96, 8, 10);
      ctx.fillRect(x + 20, 96, 8, 10);
    }

    // Distant street haze
    ctx.fillStyle = "rgba(210, 150, 90, 0.18)";
    ctx.fillRect(0, 118, W, 20);
  }

  function drawGround() {
    ctx.fillStyle = "#2a2c2e";
    ctx.fillRect(0, GROUND + 2, W, H - GROUND);
    ctx.fillStyle = "#3d4044";
    ctx.fillRect(0, GROUND, W, 3);
    var i;
    var x;
    for (i = 0; i < 12; i++) {
      x = ((i * 36 - distance) % (W + 36)) - 18;
      ctx.fillStyle = "#d8c27a";
      ctx.fillRect(x, GROUND + 1, 18, 2);
    }
  }

  function drawWorld() {
    var i;
    var o;
    for (i = 0; i < world.length; i++) {
      o = world[i];
      if (o.type === "gap") {
        ctx.fillStyle = "#121314";
        ctx.fillRect(o.x, GROUND - 1, o.w, 28);
        ctx.fillStyle = "#4a3030";
        ctx.fillRect(o.x - 2, GROUND - 2, 2, 6);
        ctx.fillRect(o.x + o.w, GROUND - 2, 2, 6);
      } else if (o.type === "rail") {
        ctx.fillStyle = "#6e7378";
        ctx.fillRect(o.x, o.y + 2, o.w, 3);
        ctx.fillStyle = "#c4a35a";
        ctx.fillRect(o.x, o.y, o.w, 2);
        ctx.fillStyle = "#4a4e52";
        ctx.fillRect(o.x + 4, o.y + 5, 3, GROUND - o.y);
        ctx.fillRect(o.x + o.w - 7, o.y + 5, 3, GROUND - o.y);
      } else if (o.type === "cone") {
        ctx.fillStyle = "#e23b10";
        ctx.beginPath();
        ctx.moveTo(o.x + 6, GROUND);
        ctx.lineTo(o.x + 11, GROUND - 14);
        ctx.lineTo(o.x + 16, GROUND);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(o.x + 9, GROUND - 8, 4, 2);
      } else if (o.type === "car") {
        ctx.fillStyle = "#2f5f9e";
        ctx.fillRect(o.x, GROUND - 16, 50, 16);
        ctx.fillStyle = "#1d3d68";
        ctx.fillRect(o.x + 10, GROUND - 24, 28, 10);
        ctx.fillStyle = "#9ad0ff";
        ctx.fillRect(o.x + 14, GROUND - 22, 8, 6);
        ctx.fillRect(o.x + 26, GROUND - 22, 8, 6);
        ctx.fillStyle = "#111";
        ctx.fillRect(o.x + 6, GROUND - 4, 8, 4);
        ctx.fillRect(o.x + 36, GROUND - 4, 8, 4);
      } else if (o.type === "tape" && !o.got) {
        ctx.fillStyle = "#111";
        ctx.fillRect(o.x, o.y, 12, 8);
        ctx.fillStyle = "#e23b10";
        ctx.fillRect(o.x + 1, o.y + 1, 10, 6);
        ctx.fillStyle = "#111";
        ctx.fillRect(o.x + 3, o.y + 2, 2, 4);
        ctx.fillRect(o.x + 7, o.y + 2, 2, 4);
      }
    }
  }

  function drawSkater() {
    var x = skater.x;
    var y = skater.y;
    var crouch = skater.crouch ? 3 : 0;
    ctx.save();
    ctx.translate(x + 10, y);
    if (!skater.alive) ctx.rotate(skater.spin);
    else if (skater.boardAngle) ctx.rotate(skater.boardAngle * 0.35);

    // Board
    ctx.save();
    ctx.rotate(skater.boardAngle);
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(-11, 1, 22, 3);
    ctx.fillStyle = "#c4a35a";
    ctx.fillRect(-10, 0, 20, 2);
    ctx.fillStyle = "#444";
    ctx.fillRect(-7, 3, 3, 3);
    ctx.fillRect(4, 3, 3, 3);
    ctx.restore();

    // Body
    var bodyY = -16 + crouch;
    ctx.fillStyle = skater.invuln > 0 && ((performance.now() / 60) | 0) % 2 ? "#fff" : "#111";
    ctx.fillRect(-3, bodyY, 7, 12);
    // Head
    ctx.fillStyle = "#e8d7b8";
    ctx.fillRect(-2, bodyY - 7, 6, 6);
    // Cap
    ctx.fillStyle = "#e23b10";
    ctx.fillRect(-3, bodyY - 9, 8, 3);
    ctx.fillRect(3, bodyY - 8, 4, 2);
    // Arms
    ctx.fillStyle = "#111";
    if (skater.grinding) {
      ctx.fillRect(-8, bodyY + 2, 5, 2);
      ctx.fillRect(4, bodyY + 2, 5, 2);
    } else if (!skater.onGround) {
      ctx.fillRect(-9, bodyY, 5, 2);
      ctx.fillRect(5, bodyY - 2, 5, 2);
    } else {
      ctx.fillRect(-7, bodyY + 3, 4, 2);
      ctx.fillRect(4, bodyY + 3, 4, 2);
    }
    // Legs
    ctx.fillRect(-3, bodyY + 11, 2, 5 - crouch);
    ctx.fillRect(2, bodyY + 11, 2, 5 - crouch);

    ctx.restore();
  }

  function drawFx() {
    var i;
    for (i = 0; i < pops.length; i++) {
      ctx.globalAlpha = Math.max(0, pops[i].life);
      ctx.fillStyle = pops[i].color;
      ctx.fillRect(pops[i].x, pops[i].y, 2, 2);
    }
    for (i = 0; i < sparks.length; i++) {
      ctx.globalAlpha = Math.max(0, sparks[i].life * 2);
      ctx.fillStyle = "#ffe08a";
      ctx.fillRect(sparks[i].x, sparks[i].y, 2, 2);
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < floats.length; i++) {
      ctx.globalAlpha = Math.max(0, floats[i].life);
      ctx.fillStyle = floats[i].color;
      ctx.font = "bold 8px monospace";
      ctx.fillText(floats[i].text, floats[i].x, floats[i].y);
    }
    ctx.globalAlpha = 1;
    if (flash > 0) {
      ctx.fillStyle = "rgba(255,80,40," + flash * 0.45 + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawScan() {
    if (reduced) return;
    var y;
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    for (y = 0; y < H; y += 2) ctx.fillRect(0, y, W, 1);
  }

  function draw() {
    var ox = shake ? rnd(-1.5, 1.5) * (shake / 10) : 0;
    var oy = shake ? rnd(-1.2, 1.2) * (shake / 10) : 0;
    ctx.save();
    ctx.translate(ox, oy);
    drawSky();
    drawGround();
    drawWorld();
    drawSkater();
    drawFx();
    ctx.restore();
    drawScan();

    if (state === "play" && skater.grinding) {
      ctx.fillStyle = "#ffd45a";
      ctx.font = "bold 8px monospace";
      ctx.fillText("GRIND", 8, 16);
    }
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function onKey(e, down) {
    keys[e.code] = down;
    if (!down) return;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (state === "title" || state === "over") dropIn();
      else doOllie();
    } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault();
      doTrick(-1);
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault();
      doTrick(1);
    } else if (e.code === "ArrowDown" || e.code === "KeyS") {
      e.preventDefault();
    }
  }

  window.addEventListener("keydown", function (e) {
    holdJump = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW";
    holdGrind = e.code === "ArrowDown" || e.code === "KeyS";
    onKey(e, true);
  });
  window.addEventListener("keyup", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") holdJump = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") holdGrind = false;
    onKey(e, false);
  });

  if (dropBtn) {
    dropBtn.addEventListener("click", function (e) {
      e.preventDefault();
      dropIn();
    });
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state === "title" || state === "over") {
      dropIn();
      return;
    }
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width;
    if (x < 0.28) doTrick(-1);
    else if (x > 0.72) doTrick(1);
    else doOllie();
  });

  document.querySelectorAll("[data-skate]").forEach(function (btn) {
    var act = btn.getAttribute("data-skate");
    function press(e) {
      e.preventDefault();
      if (state === "title" || state === "over") {
        dropIn();
        return;
      }
      if (act === "jump") {
        holdJump = true;
        doOllie();
      } else if (act === "left") doTrick(-1);
      else if (act === "right") doTrick(1);
      else if (act === "grind") holdGrind = true;
    }
    function release() {
      if (act === "jump") holdJump = false;
      if (act === "grind") holdGrind = false;
    }
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  window.addEventListener("resize", resize);
  resize();
  setHud();
  showOverlay("SESSION", "Drop in. Music shuffles from the catalogue.", "Drop In");
  seedOpening();
  requestAnimationFrame(frame);
})();
