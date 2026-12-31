/* A mix as a link: the moves, packed small. Used by the Decks and by
   scripts/test-decks.js.

   Record ids go in as text, then each move as a few bytes: the gap since the
   last one, which deck and what, and the number. The whole lot is squeezed
   and written in letters a link can carry. */
(function (root) {
  "use strict";
  var LOAD = 0;
  var enc = new TextEncoder(), dec = new TextDecoder();

  function pack(name, log) {
    var ids = [], out = [];
    var num = function (n) { do { out.push((n & 127) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n > 0); };
    var signed = function (n) { num(n < 0 ? -n * 2 - 1 : n * 2); };
    log.forEach(function (e) { if (e[2] === LOAD && ids.indexOf(e[3]) < 0) ids.push(e[3]); });
    var head = enc.encode(JSON.stringify([String(name || "").slice(0, 40), ids]));
    num(head.length);
    head.forEach(function (b) { out.push(b); });
    var t = 0;
    log.forEach(function (e) {
      num(Math.max(0, e[0] - t));
      t = Math.max(t, e[0]);
      out.push(e[1] << 4 | e[2]);
      signed(e[2] === LOAD ? ids.indexOf(e[3]) : e[3]);
    });
    return new Uint8Array(out);
  }

  function unpack(b) {
    var p = 0;
    var num = function () {
      var n = 0, k = 1, c;
      do { if (p >= b.length || k > 1e12) throw new Error("cut short"); c = b[p++]; n += (c & 127) * k; k *= 128; } while (c & 128);
      return n;
    };
    var h = num();
    if (h > 4000 || p + h > b.length) throw new Error("not a mix");
    var head = JSON.parse(dec.decode(b.subarray(p, p + h)));
    p += h;
    var ids = head[1].map(String), t = 0, log = [];
    while (p < b.length) {
      if (log.length > 60000) throw new Error("too long");
      t += num();
      var c = b[p++], v = num();
      v = v % 2 ? -(v + 1) / 2 : v / 2;
      var e = [t, c >> 4, c & 15, v];
      if (e[1] > 1) throw new Error("not a mix");
      if (e[2] === LOAD) { e[3] = ids[v]; if (!e[3]) throw new Error("not a mix"); }
      log.push(e);
    }
    if (!log.length) throw new Error("empty");
    return { name: String(head[0]).slice(0, 40), ids: ids, log: log };
  }

  function through(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (a) { return new Uint8Array(a); });
  }
  function letters(bytes) {
    var s = "";
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function bytesOf(s) {
    var bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
  }

  /* "z" is squeezed, "r" is raw, for browsers that cannot squeeze. */
  function toText(name, log) {
    var raw = pack(name, log);
    if (typeof CompressionStream === "undefined") return Promise.resolve("r" + letters(raw));
    return through(raw, new CompressionStream("deflate-raw")).then(function (z) { return "z" + letters(z); });
  }
  function fromText(s) {
    return Promise.resolve().then(function () {
      var b = bytesOf(s.slice(1));
      if (s[0] === "r") return unpack(b);
      if (s[0] !== "z") throw new Error("not a mix");
      return through(b, new DecompressionStream("deflate-raw")).then(unpack);
    });
  }

  /* When each record is first heard: loaded and turning. */
  function tracklist(log, OP) {
    var on = [null, null], out = [];
    log.forEach(function (e) {
      if (e[2] === OP.load) on[e[1]] = e[3];
      if (e[2] === OP.play && on[e[1]]) {
        if (!out.some(function (x) { return x.id === on[e[1]]; })) out.push({ id: on[e[1]], at: e[0] / 1000 });
      }
    });
    return out;
  }

  var api = { toText: toText, fromText: fromText, pack: pack, unpack: unpack, tracklist: tracklist };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CCMix = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
