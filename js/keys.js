/* Which records go together: tempo, and key on the mixing wheel. Used by the
   crate, the decks and the page builder. */
(function (root) {
  "use strict";
  var WHEEL = { Abm: "1A", Ebm: "2A", Bbm: "3A", Fm: "4A", Cm: "5A", Gm: "6A", Dm: "7A", Am: "8A", Em: "9A", Bm: "10A", "F#m": "11A", "C#m": "12A", B: "1B", "F#": "2B", "C#": "3B", Ab: "4B", Eb: "5B", Bb: "6B", F: "7B", C: "8B", G: "9B", D: "10B", A: "11B", E: "12B" };
  var NOTE = { C: 0, "C#": 1, D: 2, Eb: 3, E: 4, F: 5, "F#": 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

  function tempo(x) { return x ? (x.beat ? x.beat[0] : x.bpm) || 0 : 0; }

  /* The speed b must run at to match a, half and double time allowed. */
  function speed(a, b) {
    var ta = tempo(a) * (a && a.rate || 1), tb = tempo(b), best = 0;
    if (!ta || !tb) return 0;
    [0.5, 1, 2].forEach(function (m) {
      var r = ta * m / tb;
      if (!best || Math.abs(Math.log(r)) < Math.abs(Math.log(best))) best = r;
    });
    return best;
  }

  /* Speeding a record up raises its key with it, so the keys are compared at
     the speeds they will be played at. null: one of them has no key. */
  function inKey(a, b, rate) {
    if (!a || !b || !a.key || !b.key) return null;
    var minor = function (k) { return /m$/.test(k); };
    var major = function (k) { return (NOTE[k.replace(/m$/, "")] + (minor(k) ? 3 : 0)) % 12; };
    var d = major(b.key) - major(a.key) + 12 * Math.log2(rate || 1) - 12 * Math.log2(a.rate || 1);
    d = ((d % 12) + 12) % 12;
    var near = function (n) { return Math.min(Math.abs(d - n), 12 - Math.abs(d - n)) < 0.36; };
    return near(0) || (minor(a.key) === minor(b.key) && (near(5) || near(7)));
  }

  /* 2 fits, 1 in time only, 0 neither, and a cost to sort by. */
  function compare(a, b) {
    var r = speed(a, b);
    if (!r) return { rate: 0, fit: 0, cost: 60 };
    var far = Math.abs(r - 1), key = inKey(a, b, r);
    var fit = far > 0.08 ? 0 : key ? 2 : 1;
    return { rate: r, key: key, fit: fit, cost: far * 100 + (key ? 0 : key === null ? 3 : 5) };
  }

  /* An order to play a pile of records in: start slow, then always the
     closest one left. Records with no tempo go last. */
  function order(list) {
    var left = list.slice().sort(function (a, b) { return (tempo(a) || 999) - (tempo(b) || 999); });
    var out = left.length ? [left.shift()] : [];
    while (left.length) {
      var last = out[out.length - 1], best = 0, cost = Infinity;
      left.forEach(function (x, i) { var c = compare(last, x).cost; if (c < cost - 1e-9) { cost = c; best = i; } });
      out.push(left.splice(best, 1)[0]);
    }
    return out;
  }

  var api = { WHEEL: WHEEL, tempo: tempo, speed: speed, inKey: inKey, compare: compare, order: order };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CCKeys = api;
})(typeof window !== "undefined" ? window : this);
