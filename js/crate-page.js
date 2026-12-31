/* /crate: your tunes, or somebody else's from a link (#c=id.id&n=name). */
(function () {
  "use strict";
  var K = window.CCKeys, C = window.CCCrate, P = window.VCRPlayer;
  var q = function (s) { return document.querySelector(s); };
  var tracks = null, theirs = null, playing = "";
  var clock = function (s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
  var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? n.toFixed(2) : Math.round(n)); };

  function link() {
    theirs = null;
    var h = new URLSearchParams(location.hash.slice(1)), c = h.get("c");
    if (c) theirs = { name: (h.get("n") || "").slice(0, 40), ids: c.split(".").filter(function (x, i, a) { return tracks[x] && a.indexOf(x) === i; }).slice(0, 200) };
  }
  function now() { return (theirs ? theirs.ids : C.list()).map(function (id) { return tracks[id]; }).filter(Boolean); }
  function set(list) { C.set(list.map(function (t) { return t.id; })); }
  function files(list) {                               /* one file per record, however many tunes from it */
    var seen = {};
    return list.map(function (t) { return t.release; }).filter(function (r) {
      var d = r.formats && r.formats.digital;
      return d && d.sku && Number(d.price) > 0 && !seen[r.id] && (seen[r.id] = 1);
    });
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function key(label, name, fn) { var b = el("button", "btn", label); b.type = "button"; b.setAttribute("aria-label", name); b.addEventListener("click", fn); return b; }

  function paint() {
    var list = now(), ol = q("[data-cr-list]"), mine = !theirs;
    var focus = document.activeElement && ol.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
    q("[data-cr-title]").textContent = mine ? "Your crate" : theirs.name || "Somebody’s crate";
    q("[data-cr-lede]").textContent = mine ? "Tunes you have put by. Kept in this browser, no account needed." : "Sent to you as a link. Keep it, or take it to the decks.";
    q("[data-cr-keys]").hidden = !list.length;
    q("[data-cr-empty]").hidden = !!list.length || !mine;
    q('[data-cr="keep"]').hidden = mine;
    q('[data-cr="order"]').hidden = !mine || list.length < 3;
    q('[data-cr="decks"]').hidden = !mine;
    var f = files(list), sum = f.reduce(function (n, r) { return n + price(r); }, 0), buy = q('[data-cr="buy"]');
    buy.hidden = !f.length;
    buy.textContent = "Buy the files · " + money(sum);
    q("[data-cr-sum]").textContent = list.length ? list.length + (list.length === 1 ? " tune, " : " tunes, ") + clock(list.reduce(function (n, t) { return n + (t.duration || 0); }, 0)) : mine ? "" : "None of these tunes are here any more.";
    ol.textContent = "";
    list.forEach(function (t, i) {
      var li = el("li", "cr-row" + (t.id === playing ? " is-on" : ""));
      li.setAttribute("data-id", t.id);
      var go = el("button", "cr-play"), img = new Image(56, 56);
      go.type = "button";
      go.setAttribute("aria-label", "Play " + t.title);
      img.alt = "";
      img.src = "/" + String(t.release.coverThumb || t.release.cover).replace(/^\//, "");
      go.append(img, el("i"));
      go.addEventListener("click", function () { play(i); });
      var w = el("span", "cr-words"), a = el("a", "", t.title), by = el("span", "", t.release.artist + ", " + t.release.catalogue);
      a.href = t.release.page;
      w.append(a, by);
      /* What the join sounds like: how this one follows the one above it. */
      var c = i ? K.compare(list[i - 1], t) : null;
      var join = el("span", "cr-join", !c || !c.rate ? "" : c.fit === 2 ? "Fits" : c.fit ? "In time" : "");
      join.title = "Against the tune above it";
      var nums = el("span", "cr-nums", [t.bpm || "", t.key ? K.WHEEL[t.key] : "", clock(t.duration)].filter(Boolean).join("  "));
      li.append(go, w, join, nums);
      if (mine) {
        var box = el("span", "cr-move");
        var up = key("↑", "Move " + t.title + " up", function () { shift(i, -1); }), down = key("↓", "Move " + t.title + " down", function () { shift(i, 1); });
        up.disabled = !i;
        down.disabled = i === list.length - 1;
        box.append(up, down, key("×", "Take " + t.title + " out", function () { C.toggle(t.id); }));
        li.append(box);
      }
      ol.append(li);
    });
    if (focus) Array.prototype.forEach.call(ol.querySelectorAll("button"), function (b) { if (b.getAttribute("aria-label") === focus && !b.disabled) b.focus({ preventScroll: true }); });
  }
  function price(r) {
    var d = r.formats.digital, m = window.ClubMember;
    return m && m.displayPrice ? Number(m.displayPrice(Number(d.price), d.sku)) : Number(d.price);
  }
  function shift(i, by) {
    var a = C.list().filter(function (id) { return tracks[id]; });
    a.splice(i + by, 0, a.splice(i, 1)[0]);
    C.set(a);
  }
  function play(i) {
    var list = now(), cur = P.current && P.current();
    if (list[i].id === playing && cur && cur.id === playing) { P.toggle(); return; }
    P.playList(list.map(function (t) { return { releaseId: t.release.id, trackId: t.id }; }), i);
  }

  q("[data-cr-keys]").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cr]"), what = b && b.getAttribute("data-cr"), list = now();
    if (what === "play") play(0);
    else if (what === "order") set(K.order(list));
    else if (what === "keep") {
      C.set(C.list().concat(theirs.ids));
      history.replaceState(null, "", "/crate");
      link();
      paint();
    } else if (what === "share") {
      var h = new URLSearchParams();
      h.set("c", list.map(function (t) { return t.id; }).join("."));
      if (theirs && theirs.name) h.set("n", theirs.name);
      window.CCShare.open({
        title: theirs && theirs.name ? theirs.name : "A crate of " + list.length + (list.length === 1 ? " tune" : " tunes"),
        url: location.origin + "/crate#" + h,
        name: theirs ? null : function (n) { if (n) h.set("n", n); else h.delete("n"); return location.origin + "/crate#" + h; },
        text: list.map(function (t, i) { return (i + 1) + ". " + t.release.artist + " – " + t.title + " [" + t.release.catalogue + "]"; }).join("\n")
      });
    } else if (what === "buy") {
      files(list).forEach(function (r) {
        var d = r.formats.digital;
        if (VCRCart.load().some(function (x) { return x.sku === d.sku; })) return;
        VCRCart.add({ sku: d.sku, name: r.title + ": Digital", price: Number(d.price), image: "/" + String(r.cover).replace(/^\//, ""), qty: 1, id: d.sku });
      });
      b.textContent = "In the cart";
      setTimeout(paint, 2000);
    }
  });

  window.addEventListener("cc:crate", function () { if (tracks) paint(); });
  window.addEventListener("hashchange", function () { if (tracks) { link(); paint(); } });
  function heard(d) {
    var id = d && d.track && d.playing ? d.track.id : "";
    if (id === playing) return;
    playing = id;
    document.querySelectorAll(".cr-row").forEach(function (li) { li.classList.toggle("is-on", li.getAttribute("data-id") === id); });
  }
  window.addEventListener("vcr:player", function (e) { heard(e.detail); });

  Promise.all([P.catalog(), fetch("/data/dj.json").then(function (r) { return r.json(); })]).then(function (got) {
    tracks = {};
    got[0].releases.forEach(function (r) {
      if (r.page) (r.tracks || []).forEach(function (t) {
        var d = got[1][t.id] || {};
        tracks[t.id] = { id: t.id, title: t.title, duration: t.duration, release: r, bpm: t.bpm || d.bpm || null, key: t.key || d.key || null, beat: d.beat || null };
      });
    });
    link();
    paint();
    if (P.getState) heard(P.getState());
  }).catch(function () { q("[data-cr-sum]").textContent = "Could not open the catalogue. Reload to try again."; });
})();
