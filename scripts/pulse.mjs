#!/usr/bin/env node
/* data/pulse/<trackId>.bin: what the Visuals move to. Thirty bytes a second:
   the kick and bass in the low half of each byte, the hats in the high half,
   0 to 15 each. Measured here, so the player's audio is never touched in the
   browser (an iPhone mutes an element that goes through Web Audio).

     node scripts/pulse.mjs                 # every track
     node scripts/pulse.mjs tis-01 lgt-01   # only these

   Needs ffmpeg. Audio comes from the live site's stream, or from a folder of
   <trackId>.mp3 files named in CC_AUDIO. A track without a file still plays;
   the Visuals drift along instead. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = process.env.CC_SITE || "https://www.clubcopy.ca";
const DIR = path.join(root, "data", "pulse");
const RATE = 22050, FPS = 30, HOP = RATE / FPS;
const only = process.argv.slice(2);

function decode(file) {
  return new Promise((ok, no) => {
    const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "s16le", "pipe:1"]);
    const parts = [];
    let err = "";
    ff.stdout.on("data", (c) => parts.push(c));
    ff.stderr.on("data", (c) => (err += c));
    ff.on("error", no);
    ff.on("close", (code) => (code ? no(new Error(err.trim().slice(0, 200))) : ok(Buffer.concat(parts))));
  });
}
function measure(pcm) {
  const n = pcm.length >> 1, bins = Math.ceil(n / HOP), low = new Float32Array(bins), high = new Float32Array(bins);
  const kl = 1 - Math.exp((-2 * Math.PI * 110) / RATE), kh = 1 - Math.exp((-2 * Math.PI * 5000) / RATE);
  let a = 0, b = 0, h = 0, g = 0;
  for (let i = 0; i < n; i++) {
    const x = pcm.readInt16LE(i * 2) / 32768, k = Math.min(bins - 1, Math.floor(i / HOP));
    a += (x - a) * kl; b += (a - b) * kl;            /* under about 110 Hz */
    h += (x - h) * kh; g += (x - h - g) * kh;         /* what is left above 5 kHz */
    const hi = x - h - g;
    low[k] += b * b;
    high[k] += hi * hi;
  }
  const out = Buffer.alloc(bins), scale = (v) => {
    for (let i = 0; i < bins; i++) v[i] = Math.sqrt(v[i] / HOP);
    const top = Float32Array.from(v).sort()[Math.floor(bins * 0.97)] || 1;
    return (i) => Math.max(0, Math.min(15, Math.round(Math.pow(v[i] / top, 0.8) * 15)));
  };
  const l = scale(low), t = scale(high);
  for (let i = 0; i < bins; i++) out[i] = l(i) | (t(i) << 4);
  return out;
}

const jobs = [];
for (const r of JSON.parse(fs.readFileSync(path.join(root, "data/catalog.json"), "utf8")).releases) {
  if (r.page) for (const t of r.tracks || []) if (!only.length || only.includes(t.id)) jobs.push([r.id, t]);
}
fs.mkdirSync(DIR, { recursive: true });
const bad = [];
await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => {
  for (let j; (j = jobs.shift()); ) {
    const [rid, t] = j;
    const file = process.env.CC_AUDIO ? path.join(process.env.CC_AUDIO, t.id + ".mp3") : path.join(os.tmpdir(), `pulse-${process.pid}-${t.id}.mp3`);
    try {
      if (!process.env.CC_AUDIO) {
        const res = await fetch(`${SITE}/api/bandcamp-stream?r=${rid}&t=${t.id}&pipe=1`);
        if (!res.ok) throw new Error("stream " + res.status);
        fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      }
      const p = measure(await decode(file));
      if (Math.abs(p.length / FPS - t.duration) > 3) throw new Error(`audio is ${Math.round(p.length / FPS)} s, catalogue says ${t.duration}`);
      fs.writeFileSync(path.join(DIR, t.id + ".bin"), p);
    } catch (e) { bad.push(`${t.id}: ${e.message}`); }
    if (!process.env.CC_AUDIO) fs.rmSync(file, { force: true });
  }
}));
console.log(fs.readdirSync(DIR).length, "in data/pulse", bad.length ? "\nNot done:\n" + bad.join("\n") : "");
