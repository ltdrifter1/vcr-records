/* Club Copy Radio. A station with no server.

   The running order is worked out from the clock: one week at a time, starting
   Monday 12:00 UTC (early Monday morning here), from a shuffle seeded with the
   week number. Every browser makes the same list from the same catalogue, so
   everybody who tunes in lands on the same record at the same second.

   A new release goes into the pool as soon as it is in data/catalog.json. The
   week is dealt again when that happens, so the record on air can change.

   Change the shows in SHOWS. Hours are Cumberland time, 0 to 24. The first line
   that fits wins. days: 0 is Sunday. */
(function (global) {
  "use strict";

  var ZONE = "America/Vancouver";
  var WEEK = 7 * 864e5;
  var EPOCH = Date.UTC(2024, 0, 1, 12);   /* a Monday */

  var SHOWS = [
    { id: "slow", name: "Slow Sunday", what: "Downtempo and jazz", days: [0], from: 5, to: 13, genres: ["Downtempo", "Jazz"] },
    { id: "jungle", name: "After Midnight", what: "Jungle and drum & bass", from: 0, to: 5, genres: ["Drum & Bass"] },
    { id: "early", name: "First Ferry", what: "Downtempo and jazz", from: 5, to: 9, genres: ["Downtempo", "Jazz"] },
    { id: "house", name: "House Rules", what: "House", from: 9, to: 13, genres: ["House"] },
    { id: "open", name: "Open Crate", what: "The whole catalogue", from: 13, to: 17, genres: null },
    { id: "garage", name: "Two Step Tea Time", what: "UK garage", from: 17, to: 21, genres: ["UK Garage"] },
    { id: "warm", name: "Warm Up", what: "Garage, then faster", days: [5, 6], from: 21, to: 24, genres: ["UK Garage", "Drum & Bass"] },
    { id: "late", name: "Lights Down", what: "House and garage", from: 21, to: 24, genres: ["House", "UK Garage"] }
  ];

  var clock = null;
  function local(ms) {
    if (!clock) clock = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short", hour: "numeric", hourCycle: "h23" });
    var day = 0, hour = 0;
    clock.formatToParts(new Date(ms)).forEach(function (p) {
      if (p.type === "weekday") day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.value);
      if (p.type === "hour") hour = Number(p.value) % 24;
    });
    return { day: day, hour: hour };
  }
  function showFor(day, hour) {
    for (var i = 0; i < SHOWS.length; i++) {
      var s = SHOWS[i];
      if ((!s.days || s.days.indexOf(day) >= 0) && hour >= s.from && hour < s.to) return s;
    }
    return SHOWS[4];
  }
  function showAt(ms) { var l = local(ms); return showFor(l.day, l.hour); }

  /* Same seed, same numbers, on every machine. */
  function dice(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function poolOf(catalog) {
    var out = [];
    (catalog.releases || []).forEach(function (r) {
      (r.tracks || []).forEach(function (t) {
        var d = Number(t.duration) || 0;
        if (d >= 40 && (t.bandcampTrackId || r.bandcampUrl || t.preview)) out.push({ release: r, track: t, ms: d * 1000 });
      });
    });
    return out;
  }

  var memo = { key: "", list: [], end: 0 };
  /* The running order from the top of the week to a little past `until`. */
  function order(catalog, now, until) {
    var week = Math.floor((now - EPOCH) / WEEK);
    var start = EPOCH + week * WEEK;
    var pool = poolOf(catalog);
    if (!pool.length) return [];
    var key = week + ":" + pool.length + ":" + pool[0].track.id;
    if (memo.key !== key) {
      memo = { key: key, list: [], end: start, roll: dice(week * 7919 + pool.length), bags: {}, start: start };
    }
    var stop = Math.min(until, start + WEEK);
    while (memo.end < stop) {
      var show = showAt(memo.end);
      var bag = memo.bags[show.id];
      if (!bag || !bag.length) {
        bag = pool.filter(function (p) { return !show.genres || show.genres.indexOf(p.release.genre) >= 0; });
        if (!bag.length) bag = pool.slice();
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(memo.roll() * (i + 1));
          var x = bag[i]; bag[i] = bag[j]; bag[j] = x;
        }
        memo.bags[show.id] = bag;
      }
      /* Not the same record twice running, when there is a choice. A record
         with more than half of what is left goes next, or it would be all
         that remained at the end. */
      var last = memo.list[memo.list.length - 1];
      var at = 0, left = {}, k;
      for (k = 0; k < bag.length; k++) left[bag[k].release.id] = (left[bag[k].release.id] || 0) + 1;
      var free = function (p) { return !last || p.release !== last.release; };
      for (k = 0; k < bag.length; k++) if (free(bag[k])) { at = k; break; }
      for (k = 0; k < bag.length; k++) if (free(bag[k]) && left[bag[k].release.id] * 2 > bag.length) { at = k; break; }
      var pick = bag.splice(at, 1)[0];
      memo.list.push({ at: memo.end, end: memo.end + pick.ms, show: show, release: pick.release, track: pick.track });
      memo.end += pick.ms;
    }
    return memo.list;
  }

  var skew = 0;   /* how far this device's clock is out */
  function time() { return Date.now() + skew; }

  /* What is on at a given moment, and the next few after it. */
  function on(catalog, ms, ahead) {
    var now = ms == null ? time() : ms;
    var list = order(catalog, now, now + (ahead || 1) * 15 * 6e4);
    var lo = 0, hi = list.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (list[mid].at <= now) lo = mid; else hi = mid - 1;
    }
    var slot = list[lo];
    if (!slot) return null;
    return { slot: slot, offset: Math.max(0, (now - slot.at) / 1000), next: list.slice(lo + 1, lo + 1 + (ahead || 1)), now: now };
  }

  /* Seven days of shows, for the radio page. */
  function week() {
    return [1, 2, 3, 4, 5, 6, 0].map(function (d) {
      var out = [];
      for (var h = 0; h < 24; h++) {
        var s = showFor(d, h);
        var tail = out[out.length - 1];
        if (tail && tail.show === s) tail.to = h + 1;
        else out.push({ show: s, from: h, to: h + 1 });
      }
      return { day: d, shows: out };
    });
  }

  var api = { on: on, showAt: showAt, week: week, time: time, SHOWS: SHOWS, ZONE: ZONE, order: order };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (global.CC_FRAMED) { global.CCRadio = global.parent.CCRadio; return; }
  global.CCRadio = api;

  /* ---- The strip along the top ---- */
  var catalog = null;
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function money(n) { return "$" + (Number(n) % 1 ? Number(n).toFixed(2) : Number(n)); }

  function paint() {
    if (!catalog) return;
    var st = on(catalog);
    if (!st) return;
    var r = st.slot.release;
    var live = !!(global.VCRPlayer && global.VCRPlayer.onAir && global.VCRPlayer.onAir());
    each("[data-radio-strip]", function (box) {
      box.hidden = false;
      box.classList.toggle("is-live", live);
      box.querySelector("[data-radio]").setAttribute("aria-pressed", live ? "true" : "false");
      var key = box.querySelector("[data-radio-key]");
      if (key) key.textContent = live ? "Stop" : "Listen";
      var no = box.querySelector("[data-radio-no]");
      if (!no) return;
      if (no.textContent !== r.catalogue) no.textContent = r.catalogue;
      var a = box.querySelector("[data-radio-title]");
      var words = st.slot.track.title;
      if (a.textContent !== words) a.textContent = words;
      a.href = r.page;
      a.title = st.slot.track.title + ", from " + r.title + ". On " + st.slot.show.name + ".";
      var show = box.querySelector("[data-radio-show]");
      if (show) show.textContent = st.slot.show.name;
      var buy = box.querySelector("[data-radio-buy]");
      var dig = r.formats && r.formats.digital;
      if (buy) {
        buy.hidden = !dig;
        if (dig && buy.getAttribute("data-for") !== r.id) {
          buy.setAttribute("data-for", r.id);
          buy.textContent = Number(dig.price) === 0 ? "Free" : "Buy " + money(dig.price);
          buy.setAttribute("aria-label", buy.textContent + ": " + r.title);
        }
      }
    });
    clearTimeout(paint.t);
    paint.t = setTimeout(paint, Math.max(1000, Math.min(60000, st.slot.end - st.now + 300)));
  }

  document.addEventListener("click", function (e) {
    var tune = e.target.closest && e.target.closest("[data-radio]");
    if (tune) {
      e.preventDefault();
      global.VCRPlayer.radio();
      return;
    }
    var buy = e.target.closest && e.target.closest("[data-radio-buy]");
    if (!buy || !catalog) return;
    var r = (catalog.releases || []).filter(function (x) { return x.id === buy.getAttribute("data-for"); })[0];
    var dig = r && r.formats && r.formats.digital;
    if (!dig) return;
    if (Number(dig.price) === 0) {
      global.open("/api/bandcamp-stream?r=" + encodeURIComponent(r.id) + "&t=" + encodeURIComponent(r.previewTrackId || r.tracks[0].id) + "&download=1", "_blank", "noopener");
      return;
    }
    if (!global.VCRCart) return;
    global.VCRCart.add({ sku: dig.sku, name: r.title + ": Digital", price: dig.price, image: "/" + String(r.cover).replace(/^\//, ""), qty: 1, id: dig.sku });
    buy.textContent = "Added";
    clearTimeout(buy._t);
    buy._t = setTimeout(function () { buy.removeAttribute("data-for"); paint(); }, 1800);
  });
  global.addEventListener("vcr:player", function (e) {
    var live = !!(global.VCRPlayer && global.VCRPlayer.onAir && global.VCRPlayer.onAir());
    if (live !== paint.live) { paint.live = live; paint(); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) paint(); });

  document.addEventListener("DOMContentLoaded", function () {
    if (!global.VCRPlayer || !global.VCRPlayer.catalog) return;
    global.VCRPlayer.catalog().then(function (c) { catalog = c; paint(); }).catch(function () {});
    /* A phone with the wrong time would be on a different record. Ask our own server. */
    fetch("/robots.txt", { method: "HEAD", cache: "no-store" }).then(function (r) {
      var d = Date.parse(r.headers.get("date") || "");
      if (isFinite(d) && Math.abs(d - Date.now()) > 4000) { skew = d - Date.now(); paint(); }
    }).catch(function () {});
  });
})(typeof window !== "undefined" ? window : globalThis);
