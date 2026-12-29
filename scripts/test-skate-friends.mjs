/* Shred or Die with friends, headless: rooms, the shared clock, movement over the wire and who wins. Three pretend browsers talk
   through the real /api/skate-room and pretend direct links. Run: node scripts/test-skate-friends.mjs (Node 22+). */

import assert from "node:assert";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => import(path.join(ROOT, "skate/src", f));
const [{ Room, clean, cleanCode, cleanName, goodCode, newCode, MAX }, { Track, pack, valid, WIDTH }, { NOTICE, ends, missed, ordinal, over, pick, standings }, { Skater, IDLE }, { buildPark }, { playTape, seeded }, { DEMO }] =
  await Promise.all(["net.js", "motion.js", "versus.js", "skater.js", "map.js", "tape.js", "demo.js"].map(src));
const handler = createRequire(import.meta.url)(path.join(ROOT, "api/skate-room.js"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 9000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail("never happened: " + what); await sleep(20); } };

/* ---- the endpoint, without a server ---- */
const line = () => ({ down: false, calls: 0 });
const fetcher = (wire) => async (url, q) => {
  wire.calls++;
  await sleep(4 + Math.random() * 12);
  if (wire.down) throw new Error("offline");
  const out = { status: 200, body: "" }, res = { setHeader() {}, writeHead(s) { out.status = s; }, end(b) { out.body = b || ""; }, status(s) { out.status = s; return res; }, json(b) { out.body = JSON.stringify(b); return res; }, send(b) { out.body = b; return res; }, set statusCode(s) { out.status = s; }, get statusCode() { return out.status; } };
  await handler({ method: q.method, headers: q.headers, body: q.body, query: {} }, res);
  return { status: out.status, ok: out.status === 200, json: async () => JSON.parse(out.body) };
};

/* ---- a stand-in for RTCPeerConnection: the "sdp" is a ticket number ---- */
const tickets = new Map();
class FakeRTC {
  constructor() { this.iceGatheringState = "complete"; this.connectionState = "new"; this.n = "sdp" + tickets.size; tickets.set(this.n, this); }
  createDataChannel() { const pc = this; return (this.ch = { readyState: "connecting", bufferedAmount: 0, send(s) { const o = pc.other; if (!o) return; setTimeout(() => { if (o.ch.readyState === "open") o.ch.onmessage({ data: s }); }, 5 + Math.random() * 20); } }); }
  async createOffer() { return { type: "offer", sdp: this.n }; }
  async createAnswer() { return { type: "answer", sdp: this.n }; }
  async setLocalDescription(d) { this.localDescription = d; }
  async setRemoteDescription(d) {
    const o = tickets.get(d.sdp);
    if (!o) throw new Error("bad sdp");
    this.other = o;
    if (d.type === "answer") setTimeout(() => { for (const x of [this, o]) { x.ch.readyState = "open"; x.ch.onopen(); } }, 10);
  }
  addEventListener() {}
  close() { this.ch.readyState = "closed"; this.connectionState = "closed"; }
}
const rider = (n, o = {}) => { const log = []; const r = new Room({ fetch: fetcher(o.wire || line()), RTC: o.RTC === undefined ? FakeRTC : o.RTC, say: (e, p) => log.push(e + (p ? ":" + p.info.n : "")), clock: o.skew ? () => performance.now() + o.skew : undefined }); r.log = log; r.join(o.room, { n, d: "spy", k: "cap", a: 1 }); return r; };

/* ---- nothing from outside gets in unchecked ---- */
{
  assert.ok(goodCode(newCode()) && newCode() !== newCode());
  assert.strictEqual(cleanCode(" bcd-fg "), "BCDFG");
  assert.strictEqual(cleanName("<b>dana</b> x"), "BDANAB X");
  assert.strictEqual(cleanName("a".repeat(50)).length, 10);
  assert.strictEqual(clean(null), null);
  assert.strictEqual(clean({ r: "1" }), null);
  const c = clean({ r: 3, n: "<img src=x>", d: "nope", k: 9, s: -5, c: "x", w: 1e9, a: 7, b: { id: "../..", at: 1 }, e: { i: 1, p: Infinity } });
  assert.deepStrictEqual([c.n, c.s, c.c, c.w, c.a, c.b, c.e.p], ["IMG SRCX", 0, 0, 99, 2, null, 0]);
  assert.ok(!valid([1, 2, 3]) && !valid(new Array(WIDTH).fill(1e9)) && !valid(new Array(WIDTH).fill("1")));
}

/* ---- three riders find each other, link up, and one leaves ---- */
const three = async () => {
  const wire = line(), room = newCode(), a = rider("ANNA", { room, wire, skew: 5000 }), b = rider("BO", { room, wire, skew: -3000 });
  await until("two riders in one room", () => a.peers.size === 1 && b.peers.size === 1);
  await until("a direct link", () => a.list[0].link && a.list[0].link.open && b.list[0].link && b.list[0].link.open);
  assert.ok(Math.abs(a.now() - b.now()) < 40, "one clock for everyone, whatever their computers think: " + (a.now() - b.now()));
  const c = rider("CY", { room, wire });
  await until("a third", () => [a, b, c].every((r) => r.peers.size === 2 && r.list.every((p) => p.link && p.link.open)));
  assert.deepStrictEqual(a.seats(), c.seats(), "same order everywhere, so same colours");
  await until("the order settles", () => a.seats()[2] === c.id);

  a.set({ s: 4200, e: { i: 1, p: 9000 } });
  await until("the score gets there", () => b.peers.get(a.id).info.s === 4200 && (c.peers.get(a.id).info.e || {}).p === 9000, 1500);
  const n = wire.calls;
  await sleep(1500);
  assert.ok(wire.calls - n <= 6, "linked up, the server is hardly needed: " + (wire.calls - n));

  /* The server goes away: linked riders carry on. */
  wire.down = true;
  await sleep(2500);
  b.set({ s: 77 });
  await until("still talking without the server", () => a.peers.get(b.id).info.s === 77, 1500);
  assert.strictEqual(a.state, "in");
  wire.down = false;

  c.leave();
  await until("gone at once", () => a.peers.size === 1 && b.peers.size === 1, 1000);
  assert.ok(a.log.includes("leave:CY"));

  /* The link dies without a word: noticed, and made again. */
  const was = a.list[0].link, wb = b.list[0].link;
  was.pc.other = wb.pc.other = null;
  await until("a dead line is replaced", () => a.list[0] && a.list[0].link && a.list[0].link !== was && a.list[0].link.open && b.list[0].link.open, 14000);
  a.leave(); b.leave();
};

/* ---- no direct link possible: the slow lane still carries everything ---- */
const slow = async () => {
  const room = newCode(), a = rider("ANNA", { room, RTC: null }), b = rider("BO", { room });
  await until("found each other", () => a.peers.size === 1 && b.peers.size === 1);
  for (let i = 0; i < 40; i++) { const row = new Array(WIDTH).fill(0); row[0] = Math.round(a.now()); row[1] = i * 50; row[4] = 80; row[9] = row[11] = 100; row[15] = 80; a.motion(row); await sleep(66); }
  const t = b.list[0].track;
  assert.ok(t.live, "movement arrives by the slow lane");
  let far = 0, steps = 0, last = null;
  const go = setInterval(() => { const row = new Array(WIDTH).fill(0); row[0] = Math.round(a.now()); row[1] = 2000 + steps * 13; row[4] = 80; row[9] = row[11] = 100; a.motion(row); }, 66);
  for (let i = 0; i < 180; i++) { await sleep(16); t.step(0.016, b.now()); if (last !== null) far = Math.max(far, Math.abs(t.p.x - last)); last = t.p.x; steps++; }
  clearInterval(go);
  assert.ok(far < 1.2, "and plays back without leaps: " + far.toFixed(2));
  assert.ok(t.lag < 3500, "at a bearable delay: " + t.lag.toFixed(0));
  a.set({ f: 1, s: 31337 });
  await until("so does the score", () => b.list[0].info.s === 31337 && b.list[0].info.f === 1, 3000);
  a.leave();
  await until("and goodbye", () => b.peers.size === 0, 5000);
  b.leave();
};

/* ---- six is a full room ---- */
const six = async () => {
  const room = newCode(), all = [];
  for (let i = 0; i < MAX; i++) all.push(rider("R" + i, { room }));
  await until("everybody sees everybody", () => all.every((r) => r.peers.size === MAX - 1), 12000);
  const late = rider("LATE", { room });
  await until("no room for a seventh", () => late.state === "full", 5000);
  assert.ok(!late.on && !late.timer);
  await until("fifteen links", () => all.every((r) => r.list.every((p) => p.link && p.link.open)), 12000);
  for (const r of all) r.leave();
};

if (!process.env.QUICK) await Promise.all([three(), slow(), six()]);

/* ---- movement: what the others see is what happened ---- */
{
  const park = buildPark(), sk = new Skater(park, () => {}, seeded(DEMO.seed));
  sk.reset(park.spawn);
  const next = playTape(DEMO.runs), rnd = seeded(11), T = new Track(), truth = [], STEP = 1 / 120;
  let t = 1e6, sent = 0, worst = 0, sum = 0, n = 0, wire = [], recent = [], right = 0, bytes = 0;
  const seen = new Set();
  for (let i = next(), k = 0; i; i = next(), k++) {
    sk.step(STEP, i);
    t += 1000 * STEP;
    truth.push([t, sk.p.x, sk.p.y + (sk.smooth || 0), sk.p.z, sk.state]);
    if (t - sent >= 66) { sent = t; const row = JSON.parse(JSON.stringify(pack(sk, t))); assert.ok(valid(row), "a real rider always passes the check: " + row); bytes += JSON.stringify(row).length; recent.push(row); if (rnd() > 0.08) wire.push([t + 30 + rnd() * 40, recent.slice(-3)]); }
    while (wire.length && wire[0][0] <= t) T.add(wire.shift()[1], t);
    if (k % 2) continue;
    const ev = T.step(2 * STEP, t);
    if (ev) seen.add(ev);
    if (!T.live || k < 200) continue;
    const q = truth[Math.max(0, truth.length - 1 - Math.round((t - T.at) / (1000 * STEP)))], d = Math.hypot(q[1] - T.p.x, q[2] - T.p.y, q[3] - T.p.z);
    worst = Math.max(worst, d); sum += d; n++; if (q[4] === T.state) right++;
  }
  assert.ok(sum / n < 0.12 && worst < 1.6, `close to the truth: ${(sum / n).toFixed(3)} m on average, ${worst.toFixed(2)} at worst`);
  assert.ok(right / n > 0.88, "the right thing under their feet: " + right / n);
  assert.ok(seen.has("ollie") && seen.has("land"), [...seen].join());
  assert.ok(T.lag < 330, "about a quarter second behind: " + T.lag);
  assert.ok(bytes / (truth.length / 120) < 2500, "light on the wire: " + Math.round(bytes / (truth.length / 120)) + " bytes a second");

  /* Holding on to a truck says which one and which side. */
  sk.tow = { car: park.traffic.cars[4], side: -0.5 };
  const u = new Track(); u.add([pack(sk, 5000)], 5000); u.step(0.01, 5000);
  assert.deepStrictEqual([u.tow.i, +u.tow.side.toFixed(2)], [4, -0.5]);
}

/* ---- who wins ---- */
{
  const b1 = { id: "aaaa", at: 10000, by: "x" }, b2 = { id: "bbbb", at: 9000, by: "y" }, b3 = { id: "cccc", at: 9000, by: "z" };
  assert.strictEqual(pick([b1, b3, b2], 5000), b2, "earliest call wins, then the id");
  assert.strictEqual(pick([b1], ends(b1)), null, "a finished one is no battle");
  assert.strictEqual(pick([{ id: "aaaa", at: 1e9 }], 5000), null, "nobody can book one for next week");
  assert.ok(!missed(b1, b1.at + 1000) && missed(b1, b1.at + 5000) && over(null, 1) && NOTICE > 3000);
  const r = (id, score, o = {}) => ({ id, name: id, battle: b1, score, best: 0, done: false, here: true, ...o });
  let s = standings(b1, [r("p", 500), r("q", 900, { done: true }), r("z", 9999, { battle: b2 })], 20000);
  assert.deepStrictEqual(s.rows.map((x) => x.id + x.place), ["q1", "p2"], "only people in this battle count");
  assert.ok(!s.settled);
  s = standings(b1, [r("p", 500, { done: true }), r("q", 500, { done: true, best: 300 }), r("m", 100, { done: true })], ends(b1) + 100);
  assert.deepStrictEqual(s.rows.map((x) => x.id + x.place), ["q1", "p1", "m3"], "a tie is a tie");
  assert.ok(s.settled);
  s = standings(b1, [r("p", 500, { done: true }), r("q", 900, { here: false })], ends(b1) + 100);
  assert.ok(s.settled && s.rows[0].out, "nobody waits for someone who left");
  assert.deepStrictEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal), ["1ST", "2ND", "3RD", "4TH", "11TH", "12TH", "13TH", "21ST", "22ND"]);
}

console.log("skate friends ok");
process.exit(0);
