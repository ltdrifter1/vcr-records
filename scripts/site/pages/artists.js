"use strict";
const L = require("../lib");
const { esc, attr, asset, onSite } = L;
const W = require("../rooms");
const R = require("./record");

const releasesOf = (artist, catalog) => catalog.releases.filter((r) => onSite(r) && r.artistId === artist.id).sort(W.newestFirst);

function artistsIndex(data) {
  const { catalog } = data;
  const roster = catalog.artists
    .map((a) => ({ a, mine: releasesOf(a, catalog) }))
    .sort((x, y) => (x.mine[0] && y.mine[0] ? W.newestFirst(x.mine[0], y.mine[0]) : y.mine.length - x.mine.length));
  const main = `
<header class="page-head">
  ${L.crumbs([["/", "Home"], [null, "Artists"]])}
  <h1 class="page-title">Artists</h1>
  <p class="page-lede">The roster. Pacific Northwest and beyond: house, UK garage, jungle and breaks.</p>
</header>
<ul class="plates" aria-label="Artists">
${roster.map(({ a, mine }, i) => W.artistPlate(a, mine, i === 0)).join("\n")}
</ul>`;
  return L.page({
    title: "Artists",
    description: "The Club Copy roster: " + catalog.artists.map((a) => a.name).join(", ") + ".",
    path: "/artists",
    main,
    styles: W.STYLES,
    scripts: ["cc.js"],
  });
}

/* What the catalogue adds up to for one artist. Counted, never typed in. */
function facts(releases, data) {
  const tracks = releases.flatMap((r) => r.tracks || []);
  if (!tracks.length) return [];
  const mins = Math.round(releases.reduce((n, r) => n + L.releaseSeconds(r), 0) / 60);
  const bpm = tracks.map((t) => Number(t.bpm || (data.dj[t.id] || {}).bpm)).filter(Boolean).sort((a, b) => a - b);
  const first = String(releases[releases.length - 1].released || "").slice(0, 4);
  return [
    [releases.length, releases.length === 1 ? "release" : "releases"],
    [tracks.length, tracks.length === 1 ? "tune" : "tunes"],
    [mins >= 90 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}` : mins, mins >= 90 ? "hours of music" : "minutes of music"],
    bpm.length > 1 && bpm[0] !== bpm[bpm.length - 1] ? [`${bpm[0]} to ${bpm[bpm.length - 1]}`, "beats per minute"] : null,
    first ? [first, "first record here"] : null,
  ].filter(Boolean);
}

/* Stories with this name on them, newest first. */
function stories(artist, data) {
  const list = data.news.articles.filter((a) => (a.artists || []).includes(artist.name)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3);
  if (!list.length) return "";
  return `<section class="sec sec--near" aria-labelledby="stories-title">${L.sectionHead("From Night Shift", { titleId: "stories-title", link: ["/news", "Read the zine"] })}
  <div class="near-stories">${list.map(R.storyCard).join("")}</div></section>`;
}

function artistPage(artist, data) {
  const { catalog } = data;
  const releases = releasesOf(artist, catalog);
  const latest = releases[0];
  const list = releases.filter(L.hasCue).flatMap((r) => (r.tracks || []).map((t) => r.id + "/" + t.id));
  const bc = artist.bandcamp
    ? String(artist.bandcamp).replace(/\/$/, "")
    : latest && latest.bandcampUrl
      ? latest.bandcampUrl.replace(/\/(track|album)\/.*$/, "")
      : "";
  const size = L.leadSize(artist.name, "");
  const sums = facts(releases, data);
  const main = `
<section class="lead lead--release lead--artist" aria-label="${attr(artist.name)}" style="--lead-size:${size[0]};--lead-size-s:${size[1]}">
  <p class="lead-top mono">
    <span class="lead-top-left"><span><a href="/">Home</a></span><span><a href="/artists">Artists</a></span></span>
    <span class="lead-clock"><span>${esc(artist.tagline || "")}</span></span>
  </p>
  <div class="lead-body">
    <div class="lead-copy">
      <div class="lead-lockup"><h1 class="lead-title">${esc(artist.name)}</h1></div>
      <div class="artist-words">
        ${L.bioBlock(artist.bio || artist.blurb, "page-lede")}
        <div class="lead-keys">
          ${list.length ? `<button type="button" class="btn btn-solid" data-play-list="${attr(list.join(","))}"><svg class="glyph-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l14-8z"/></svg><svg class="glyph-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg><span class="btn-label btn-label--play">${list.length > 1 ? "Play everything" : "Play"}</span><span class="btn-label btn-label--pause">Pause</span></button>` : ""}
          ${latest ? `<a class="btn" href="${attr(latest.page)}">Newest: ${esc(L.dashTitle(latest.title))}</a>` : ""}
          ${artist.id === "lt-drifta" ? `<a class="btn" href="/videos">Videos</a>` : ""}
          ${bc ? `<a class="btn" href="${attr(bc)}" rel="noopener noreferrer">Bandcamp ↗</a>` : ""}
        </div>
      </div>
    </div>
    ${artist.photo ? `<div class="lead-sleeve-col"><div class="lead-sleeve artist-face"><img src="${asset(artist.photo)}" alt="${attr(artist.name)}" width="1000" height="1000" fetchpriority="high"/></div></div>` : ""}
  </div>
  ${sums.length ? `<dl class="artist-sums">${sums.map(([n, w]) => `<div><dt>${esc(w)}</dt><dd>${esc(n)}</dd></div>`).join("")}</dl>` : ""}
</section>
${releases.length ? `<section class="sec" aria-labelledby="rel-title">${L.sectionHead("Records", { titleId: "rel-title", link: ["/library?artist=" + artist.id, "In the library"] })}<ul class="discs">${releases.map((r) => W.disc(r, { hideArtist: true })).join("\n")}</ul></section>` : `<section class="sec"><p class="page-lede">No releases on the site yet.</p></section>`}
${R.mixesBy(artist, data)}
${stories(artist, data)}
`;
  return L.page({
    title: artist.name,
    description: `${artist.name}: ${artist.tagline || ""}. ${L.bioParagraphs(artist.bio)[0] || artist.blurb || ""}`.replace(/\s+/g, " ").trim(),
    path: "/artists/" + artist.id,
    bodyClass: "artist-page",
    main,
    image: artist.photo,
    styles: W.STYLES,
    scripts: ["cc.js"],
    jsonld: [{ "@context": "https://schema.org", "@type": "MusicGroup", name: artist.name, url: L.ORIGIN + "/artists/" + artist.id, image: artist.photo ? L.ORIGIN + asset(artist.photo) : undefined, description: L.bioText(artist.bio) || undefined, memberOf: { "@type": "Organization", name: "Club Copy" } }],
  });
}

module.exports = { artistsIndex, artistPage };
