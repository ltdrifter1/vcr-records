/* Cut it out. Select a line in a story, or press a cutting, and it comes back
   as a picture: the words, pasted up in the volume's ink, with the story's name
   and address. Made here on the page; nothing is sent anywhere. */
(function () {
  "use strict";
  var article = document.querySelector("[data-story-id]"), body = article && article.querySelector(".news-body");
  if (!body || !window.HTMLDialogElement) return;
  var css = getComputedStyle(document.body);
  function face(name, back) { return (css.getPropertyValue(name) || back).trim(); }
  var INK = face("--vol-ink", "#ff3b2f"), POSTER = face("--poster", "Anton, Impact, sans-serif"), MARKER = face("--marker", "cursive"), TYPE = face("--type", "monospace");
  var title = article.querySelector("h1").textContent.trim(), W = 1080, H = 1350, MIN = 12, MAX = 220;
  var key, sheet, art, text = "", cut = 0;

  function tidy(t) { return String(t).replace(/\s+/g, " ").trim(); }

  function wrap(x, words, width) {
    var lines = [], line = "";
    words.forEach(function (w) {
      var next = line ? line + " " + w : w;
      if (line && x.measureText(next).width > width) { lines.push(line); line = w; } else line = next;
    });
    return lines.concat(line);
  }
  /* The largest size at which the line fits its box. */
  function fit(x, t, font, width, height, lead, top) {
    for (var size = top; ; size -= 4) {
      x.font = font(size);
      var lines = wrap(x, t.split(" "), width);
      if (size <= 30 || lines.length * size * lead <= height && lines.every(function (l) { return x.measureText(l).width <= width; })) return { size: size, lines: lines };
    }
  }
  function rand(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  function draw() {
    var x = art.getContext("2d"), r = rand(text.length * 97 + cut * 31 + 7), dark = cut === 2;
    var paper = dark ? "#111" : cut === 1 ? INK : "#fbfbf8", ink = dark ? "#fff" : "#111";
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = paper;
    x.fillRect(0, 0, W, H);
    /* A halftone rising from the foot of the sheet. */
    x.fillStyle = cut === 1 ? "#111" : INK;
    for (var row = 0, y = H; y > 520; y -= 15, row++) {
      var size = Math.pow((y - 520) / (H - 520), 1.5) * 13;
      for (var i = row % 2 ? 15 : 0; i < W + 30; i += 30) { x.beginPath(); x.arc(i, y, size, 0, 7); x.fill(); }
    }
    /* Toner that missed. */
    x.fillStyle = ink;
    for (var n = 0; n < 260; n++) { x.globalAlpha = r() * 0.5; x.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
    x.globalAlpha = 1;
    x.textBaseline = "alphabetic";

    x.fillStyle = ink;
    x.font = "400 92px " + POSTER;
    x.fillText("NIGHT", 60, 142);
    var w = x.measureText("NIGHT ").width;
    x.save(); x.translate(60 + w, 140); x.rotate(-0.06); x.font = "400 84px " + MARKER; x.fillText("Shift", 0, 0); x.restore();
    x.font = "400 32px " + TYPE;
    x.textAlign = "right";
    x.fillText(article.getAttribute("data-vol") || "", W - 60, 138);
    x.textAlign = "left";
    x.fillRect(60, 172, W - 120, 5);

    /* The line: strips of poster type, or the marker on one torn sheet. */
    var loud = cut !== 1, words = loud ? text.toUpperCase() : text, lead = loud ? 1.22 : 1.16;
    var f = fit(x, words, function (s) { return "400 " + s + "px " + (loud ? POSTER : MARKER); }, loud ? 880 : 820, 760, lead, text.length < 40 ? 210 : 150);
    var tall = f.lines.length * f.size * lead, at = 250 + Math.max(0, (790 - tall) / 2);
    x.save();
    x.translate(W / 2, at + tall / 2);
    x.rotate(cut === 1 ? 0.018 : -0.026);
    x.translate(-W / 2, -at - tall / 2);
    if (!loud) {
      x.fillStyle = "#111"; x.fillRect(82, at - 42, 940, tall + 100);
      x.fillStyle = "#fff"; x.fillRect(68, at - 56, 940, tall + 100);
    }
    f.lines.forEach(function (l, i) {
      var y = at + i * f.size * lead, left = loud ? 92 + r() * 14 : 124;
      if (loud) {
        x.fillStyle = dark ? "#fff" : i % 2 && f.lines.length > 2 ? INK : "#111";
        x.fillRect(left - 24, y, x.measureText(l).width + 48, f.size * lead + 2);
        x.fillStyle = dark || (i % 2 && f.lines.length > 2) ? "#111" : "#fff";
      } else x.fillStyle = "#111";
      x.fillText(l, left, y + f.size * (loud ? 1.03 : 0.98));
    });
    x.restore();

    /* Where it was cut from. */
    x.font = "400 52px " + POSTER;
    var name = title.toUpperCase();
    while (x.measureText(name).width > 860) name = name.replace(/.…?$/, "…");
    x.fillStyle = "#111"; x.fillRect(60, 1150, x.measureText(name).width + 48, 82);
    x.fillStyle = "#fff"; x.fillText(name, 84, 1210);
    x.font = "400 30px " + TYPE;
    var address = "clubcopy.ca/news/" + article.getAttribute("data-story-id");
    if (x.measureText(address).width > 900) address = "clubcopy.ca/news";
    x.fillStyle = "#fff"; x.fillRect(60, 1232, x.measureText(address).width + 48, 56);
    x.fillStyle = "#111"; x.fillText(address, 84, 1270);
    art.setAttribute("aria-label", "A cutting that reads: " + text);
  }

  function file(then) {
    art.toBlob(function (b) { then(b, "night-shift-" + article.getAttribute("data-story-id") + ".png"); }, "image/png");
  }
  function save() {
    file(function (b, name) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = name;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }
  function share() {
    file(function (b, name) {
      var f = new File([b], name, { type: "image/png" });
      navigator.share({ files: [f], title: title, url: location.href.split("#")[0] }).catch(function (e) { if (e.name !== "AbortError") save(); });
    });
  }
  function canShare() {
    try { return navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch (e) { return false; }
  }

  function build() {
    sheet = document.createElement("dialog");
    sheet.className = "cut-sheet";
    sheet.setAttribute("aria-label", "Your cutting");
    art = document.createElement("canvas");
    art.width = W; art.height = H;
    art.setAttribute("role", "img");
    var keys = document.createElement("div");
    keys.className = "cut-keys";
    [canShare() && ["Share", share], ["Save picture", save], ["Another cut", function () { cut = (cut + 1) % 3; draw(); }], ["Close", function () { sheet.close(); }]].filter(Boolean).forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = k[0]; b.addEventListener("click", k[1]);
      keys.appendChild(b);
    });
    sheet.append(art, keys);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
    document.body.appendChild(sheet);
  }
  function open(t) {
    text = t;
    if (!sheet) build();
    hide();
    var ready = document.fonts ? Promise.all([POSTER, MARKER, TYPE].map(function (f) { return document.fonts.load("400 40px " + f, t).catch(function () {}); })) : Promise.resolve();
    /* Fallback faces do if the web fonts are slow. */
    Promise.race([ready, new Promise(function (ok) { setTimeout(ok, 1500); })]).then(draw);
    draw();
    sheet.showModal();
  }

  function hide() { if (key) key.hidden = true; }
  function picked() {
    var s = window.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return "";
    var g = s.getRangeAt(0);
    if (!body.contains(g.commonAncestorContainer)) return "";
    /* Cuttings sit between paragraphs: a selection that crosses one leaves it out. */
    var copy = g.cloneContents();
    copy.querySelectorAll && copy.querySelectorAll(".scrap").forEach(function (n) { n.remove(); });
    var t = tidy(copy.textContent);
    return t.length >= MIN && t.length <= MAX ? t : "";
  }
  function offer() {
    var t = picked();
    if (!t) return hide();
    if (!key) {
      key = document.createElement("button");
      key.type = "button"; key.className = "cut-key"; key.textContent = "Cut it out";
      /* Pressing it must not drop the selection first. */
      key.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      key.addEventListener("click", function () { var now = picked() || key.line; if (now) open(now); });
      document.body.appendChild(key);
    }
    key.line = t;
    key.hidden = false;
    var b = window.getSelection().getRangeAt(0).getBoundingClientRect();
    key.style.left = Math.max(12, Math.min(innerWidth - key.offsetWidth - 12, b.right - key.offsetWidth)) + "px";
    key.style.top = Math.max(60, Math.min(innerHeight - 130, b.bottom + 14)) + "px";
  }
  var due = 0;
  document.addEventListener("selectionchange", function () { clearTimeout(due); due = setTimeout(offer, 220); });
  (document.getElementById("winBody") || window).addEventListener("scroll", function () { if (key && !key.hidden) offer(); }, { passive: true });

  body.addEventListener("click", function (e) {
    var s = e.target.closest(".scrap--line, .scrap--big");
    if (!s || picked()) return;
    open(tidy(Array.prototype.map.call(s.children, function (c) { return c.textContent; }).join(" ")));
  });
})();
