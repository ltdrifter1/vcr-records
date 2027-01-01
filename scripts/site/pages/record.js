"use strict";
/* The parts of a record page that come from measurements and links between
   records, mixes and stories. Used by release.js. */
const fs = require("fs");
const path = require("path");
const L = require("../lib");
const { esc, attr, asset, clock } = L;

/* Waveform: data/peaks/<track>.json drawn as 100 bars in one path. */
function wave(trackId) {
  let peaks;
  try { peaks = L.readJSON(`data/peaks/${trackId}.json`).peaks; } catch (e) { return ""; }
  if (!peaks || !peaks.length) return "";
  const bars = 100;
  const step = peaks.length / bars;
  let d = "";
  for (let i = 0; i < bars; i++) {
    const p = Math.max(...peaks.slice(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step))));
    const h = Math.max(1, Math.round(p * 24));
    d += `M${i * 3} ${(24 - h) / 2}h2v${h}h-2z`;
  }
  const svg = `<svg viewBox="0 0 299 24" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  return `<span class="wave" data-wave title="Click to play from here">${svg}<span class="wave-on">${svg}</span></span>`;
}

/* Key, and its number on the mixing wheel DJs use. */
const { WHEEL } = require("../../../js/keys.js");
function dj(track, data) {
  const est = (data.dj || {})[track.id] || {};
  const bpm = track.bpm || est.bpm;
  const key = track.key || est.key;
  if (!bpm && !key) return "";
  const guess = (own) => (own ? "" : "~");
  const say = [bpm ? `${guess(track.bpm) ? "about " : ""}${bpm} beats per minute` : "", key ? `key of ${key.replace(/m$/, " minor")}` : ""].filter(Boolean).join(", ");
  return `<span class="track-dj" title="${attr(say)}">${bpm ? `<span class="dj-bpm">${guess(track.bpm)}${esc(bpm)}</span>` : ""}${key ? `<span class="dj-key">${guess(track.key)}${esc(key)}${WHEEL[key] ? ` <i>${WHEEL[key]}</i>` : ""}</span>` : ""}</span>`;
}
function djNote(tracks, data) {
  const guessed = tracks.some((t) => { const e = (data.dj || {})[t.id] || {}; return (!t.bpm && e.bpm) || (!t.key && e.key); });
  return guessed ? `<p class="dj-note">~ BPM and key are measured from the audio. Trust your ears.</p>` : "";
}

/* The back of the sleeve. Everything on it is from data/catalog.json. */
function back(rel) {
  const tracks = rel.tracks || [];
  const year = String(rel.released || rel.year || "").slice(0, 4);
  return `<div class="sleeve-back" id="sleeveBack" hidden>
        <img src="${asset(rel.coverThumb || rel.cover)}" alt="" loading="lazy" width="480" height="480"/>
        <div class="sleeve-back-print">
          <p class="sleeve-back-top"><span>${esc(rel.catalogue || "")}</span><span>${esc(rel.genre || "")}</span></p>
          <ol${tracks.length > 6 ? ' class="is-long"' : ""}>${tracks.map((t) => `<li><span>${esc(t.title)}</span><span>${clock(t.duration)}</span></li>`).join("")}</ol>
          <p class="sleeve-back-foot"><span>${esc(rel.artist)}<br/>${esc(L.dashTitle(rel.title))}</span><span>© ${esc(year)} Copy House Publishing<br/>Club Copy, British Columbia</span></p>
        </div>
      </div>`;
}

/* Mixes in the same style, by the tags SoundCloud holds for them. The more a
   mix is about this one style, the higher it goes. */
const STYLE = {
  "Drum & Bass": /jungle|drum\s*(&|and|n)\s*bass|dnb|d&b|atmospheric|liquid/i,
  "UK Garage": /garage|ukg|2.?step|speed garage/i,
  House: /house/i,
  Downtempo: /downtempo|chill|trip.?hop|instrumental hip|lo-?fi|neosoul/i,
  Jazz: /jazz|soul/i,
};
function mixes(rel, data) {
  const re = STYLE[rel.genre];
  const all = Object.values(data.mixtapes || {}).find(Array.isArray) || [];
  const tags = (data.mixGenres && data.mixGenres.tags) || {};
  if (!re) return [];
  const seen = new Set();
  return all
    .map((m) => {
      const list = tags[m.id] || [];
      const hits = list.filter((t) => re.test(t)).length;
      const title = m.title.replace(/\b(\w)\s(?=\w\b)/g, "$1");   /* "h o u s e" */
      return { m, score: (list.length ? hits / list.length : 0) + (re.test(title) ? 1 : 0) };
    })
    .filter((x) => x.score > 0.24)
    .sort((a, b) => b.score - a.score || String(b.m.published).localeCompare(String(a.m.published)))
    .filter(({ m }) => once(seen, m))
    .slice(0, 3)
    .map((x) => x.m);
}
/* One of each series: "Vol. 1 pt. 01" and "Vol. 1 pt. 04" are the same thing here. */
function once(seen, m) {
  const k = m.title.replace(/[^a-z]/gi, "").toLowerCase().slice(0, 14);
  return seen.has(k) ? false : !!seen.add(k);
}
function mixSection(rel, data) { return mixRow(mixes(rel, data), "Mixes in this style"); }
/* The newest mixes by one artist. SoundCloud's display name can change ("LT Drifta", "Club Copy"),
   so a mix also belongs to whoever owns the account it was posted from. */
function mixesBy(artist, data) {
  const all = Object.values(data.mixtapes || {}).find(Array.isArray) || [];
  const seen = new Set();
  const own = artist.id === "lt-drifta" ? "soundcloud.com/ltdrifta/" : "";
  return mixRow(all.filter((m) => once(seen, m) && (String(m.dj).replace("L.T.", "LT") === artist.name || (own && String(m.permalink).includes(own)))).slice(0, 3), "Newest mixes");
}
function mixRow(list, title) {
  if (!list.length) return "";
  const slim = list.map((m) => ({ id: m.id, title: m.title, dj: m.dj, cover: m.cover, permalink: m.permalink, year: m.year }));
  return `<section class="sec sec--near" aria-labelledby="mixes-title">${L.sectionHead(title, { titleId: "mixes-title", link: ["/tapes", "All mixtapes"] })}
  <div class="near-mixes">${list.map((m, i) => `<button type="button" class="near-mix" data-near-mix="${i}"><img src="${attr(m.cover)}" alt="" width="96" height="96" loading="lazy" referrerpolicy="no-referrer"/><span><b>${esc(m.title.replace(/\s{2,}/g, " "))}</b><span>${esc(m.dj)}, ${esc(m.runtime)}</span></span></button>`).join("")}</div>
  <script type="application/json" id="nearMixes">${JSON.stringify(slim).replace(/</g, "\\u003c")}</script></section>`;
}

/* Night Shift stories that play this record, then ones about its artist. */
function stories(rel, data) {
  const all = (data.news && data.news.articles) || [];
  const newest = (a, b) => String(b.date).localeCompare(String(a.date));
  const plays = all.filter((a) => a.listen && a.listen.page === rel.page).sort(newest);
  const about = all.filter((a) => (a.artists || []).includes(rel.artist) && !plays.includes(a)).sort(newest);
  return about.concat(plays).slice(0, 3);
}
function storyCard(a) {
  return `<a class="near-story" href="${attr(a.slug)}">${a.image ? `<img src="${asset(a.image)}" alt="${attr(a.imageAlt || "")}" loading="lazy" width="640" height="400"/>` : ""}<span class="near-story-words"><span class="near-story-kick">${esc(a.kicker || a.dateLabel || "")}</span><b>${esc(a.headline)}</b><span class="near-story-dek">${esc(a.dek || "")}</span></span></a>`;
}
function storySection(rel, data) {
  const list = stories(rel, data);
  if (!list.length) return "";
  return `<section class="sec sec--near" aria-labelledby="stories-title">${L.sectionHead("From Night Shift", { titleId: "stories-title", link: ["/news", "Read the zine"] })}
  <div class="near-stories">${list.map(storyCard).join("")}</div></section>`;
}

module.exports = { wave, dj, djNote, back, mixSection, mixesBy, storySection, storyCard };
