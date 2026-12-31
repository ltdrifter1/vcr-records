/* Find: everything on the site in one box. data/find.json is made by the
   build (scripts/site/find.js). Words match any part of a name; a number is a
   tempo, "8A" or "Fm" is a key, and "170-176" is a range. window.CCFind. */
(function () {
  "use strict";
  var K = window.CCKeys, box, input, list, note, index = null, rows = [], at = 0, back = null;
  var KINDS = { tune: "Tunes", record: "Records", artist: "Artists", story: "Night Shift", mix: "Mixtapes", shop: "Shop", place: "Go to" };
  var MOST = { tune: 8, record: 6, artist: 4, story: 6, mix: 5, shop: 4, place: 6 };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function plain(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019']/g, ""); }

  function load() {
    return index ? Promise.resolve() : fetch("/data/find.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      index = d.map(function (x) {
        x.name = plain(x.n);
        x.all = plain([x.n, x.s, x.w].join(" "));
        if (x.key) x.wheel = K.WHEEL[x.key];
        return x;
      });
    });
  }

  /* "174", "170-176", "8A", "Fm" and "F#" come out of the words. */
  function read(text) {
    var q = { words: [], lo: 0, hi: 0, key: "" };
    plain(text).split(/\s+/).filter(Boolean).forEach(function (w) {
      var m;
      if ((m = /^(\d{2,3})\s*-\s*(\d{2,3})$/.exec(w)) && +m[1] >= 60 && +m[2] <= 200) { q.lo = +m[1]; q.hi = +m[2]; }
      else if ((m = /^(\d{2,3})(bpm)?$/.exec(w)) && +m[1] >= 60 && +m[1] <= 200) { q.lo = +m[1] - 1.5; q.hi = +m[1] + 1.5; q.word = w; }
      else if (/^(1[0-2]|[1-9])[ab]$/.test(w)) q.key = w.toUpperCase();
      else if (/^[a-g](#|b)?m$/.test(w)) q.key = K.WHEEL[w[0].toUpperCase() + w.slice(1)] || "";
      else if (w !== "bpm") q.words.push(w);
    });
    return q;
  }
  function rank(x, q) {
    var n = 0, i, w;
    if (q.lo || q.key) {
      var tempo = !q.lo || (x.k === "tune" && x.bpm && ((x.bpm >= q.lo && x.bpm <= q.hi) || (q.word && x.bpm * 2 >= q.lo && x.bpm * 2 <= q.hi)));
      var key = !q.key || (x.k === "tune" && x.wheel === q.key);
      if (!tempo || !key) {                       /* or the number is just part of a name */
        if (!(q.word && !q.key && x.all.indexOf(q.word.replace("bpm", "")) >= 0)) return 0;
      } else n += 6;
    }
    for (i = 0; i < q.words.length; i++) {
      w = q.words[i];
      if (x.name === w) n += 12;
      else if (x.name.indexOf(w) === 0) n += 8;
      else if (x.name.indexOf(" " + w) >= 0) n += 6;
      else if (x.all.indexOf(" " + w) >= 0 || x.all.indexOf(w) === 0) n += 3;
      else if (w.length > 2 && x.all.indexOf(w) >= 0) n += 1;
      else return 0;
    }
    if (q.words.length > 1 && x.name.indexOf(q.words.join(" ")) >= 0) n += 10;
    return n || 0;
  }
  function results(text) {
    var q = read(text), by = {}, out = [];
    if (!text.trim()) {
      return index.filter(function (x) { return x.k === "place"; }).concat(index.filter(function (x) { return x.k === "record"; }).slice(0, 5));
    }
    index.forEach(function (x, i) { var n = rank(x, q); if (n) (by[x.k] = by[x.k] || []).push([n, i, x]); });
    /* The kind with the best match goes first. */
    Object.keys(by).map(function (k) {
      by[k].sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
      return [by[k][0][0], k];
    }).sort(function (a, b) { return b[0] - a[0] || Object.keys(KINDS).indexOf(a[1]) - Object.keys(KINDS).indexOf(b[1]); })
      .forEach(function (g) { by[g[1]].slice(0, q.lo || q.key ? 40 : MOST[g[1]]).forEach(function (r) { out.push(r[2]); }); });
    return out;
  }

  function show() {
    rows = results(input.value);
    at = 0;
    list.textContent = "";
    var kind = "", group;
    rows.forEach(function (x, i) {
      if (x.k !== kind) {
        kind = x.k;
        group = el("div", "find-group");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", KINDS[kind]);
        var h = el("p", "find-kind", KINDS[kind]);
        h.setAttribute("aria-hidden", "true");
        group.append(h);
        list.append(group);
      }
      var r = el("div", "find-row");
      r.id = "find-" + i;
      r.setAttribute("role", "option");
      if (x.i) { var im = new Image(36, 36); im.alt = ""; im.loading = "lazy"; im.src = x.i; r.append(im); } else r.append(el("i", "find-dot"));
      var w = el("span", "find-words");
      w.append(el("b", "", x.n), el("span", "", x.s || ""));
      r.append(w);
      if (x.k === "tune") r.append(el("span", "find-nums", [x.bpm || "", x.wheel || ""].filter(Boolean).join("  ")));
      r.append(el("span", "find-do", x.k === "tune" || x.k === "mix" ? "Play" : "Open"));
      r.addEventListener("click", function (e) { pick(i, e.shiftKey); });
      r.addEventListener("pointermove", function () { if (at !== i) mark(i); });
      group.append(r);
    });
    note.textContent = !input.value.trim() ? "A tune, an artist, a story. A tempo like 174, or a key like 8A."
      : rows.length ? rows.length + " found" + (window.matchMedia("(pointer: coarse)").matches ? "." : ". Enter to " + (rows[0].k === "tune" || rows[0].k === "mix" ? "play" : "open") + ", Shift-Enter for its page.") : "Nothing by that name. Try fewer letters.";
    mark(0);
    list.scrollTop = 0;
  }
  function mark(i) {
    var old = list.querySelector('[aria-selected="true"]'), r = document.getElementById("find-" + i);
    if (old) old.setAttribute("aria-selected", "false");
    at = i;
    if (!r) { input.removeAttribute("aria-activedescendant"); return; }
    r.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", r.id);
  }
  function pick(i, page) {
    var x = rows[i];
    if (!x) return;
    box.close();
    if (!page && x.k === "tune" && window.VCRPlayer) { VCRPlayer.cue(x.r, x.id); return; }
    if (!page && x.k === "mix" && window.VCRPlayer) { VCRPlayer.playMix(x.mix, index.filter(function (y) { return y.k === "mix"; }).map(function (y) { return y.mix; })); return; }
    if (x.o) { window.CCLaunch[x.o](); return; }
    window.ClubCopy.go(x.u);
  }

  function build() {
    box = el("dialog", "find");
    box.setAttribute("aria-label", "Find");
    var bar = el("div", "share-bar"), x = el("button", "win-box win-close"), field = el("div", "find-field");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", function () { box.close(); });
    bar.append(x, el("span", "", "Find"));
    input = el("input");
    input.type = "text";
    input.enterKeyHint = "search";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-controls", "findList");
    input.setAttribute("aria-label", "Find a tune, an artist, a story, a tempo or a key");
    input.autocomplete = "off";
    input.spellcheck = false;
    input.placeholder = "Tune, artist, 174, 8A";
    field.append(input);
    list = el("div", "find-list");
    list.id = "findList";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Found");
    note = el("p", "find-note");
    note.setAttribute("role", "status");
    box.append(bar, field, list, note);
    document.body.append(box);
    input.addEventListener("input", function () { if (index) show(); });
    box.addEventListener("keydown", function (e) {
      e.stopPropagation();                       /* the iPod has its own ideas about Space and arrows */
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!rows.length) return;
        mark((at + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
        document.getElementById("find-" + at).scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && e.target === input) { e.preventDefault(); pick(at, e.shiftKey); }
    });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("close", function () { if (back && back.focus && back.isConnected) back.focus({ preventScroll: true }); });
  }
  function open(text) {
    if (!box) build();
    if (box.open) { box.close(); return; }
    back = document.activeElement;
    input.value = typeof text === "string" ? text : "";
    box.showModal();
    input.focus();
    note.textContent = "Opening the catalogue…";
    load().then(show).catch(function () { note.textContent = "Could not open the catalogue. Close this and try again."; });
  }
  window.CCFind = { open: open, _read: read };
})();
