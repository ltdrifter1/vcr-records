"use strict";
const L = require("../lib");
const { esc, attr, asset, money, clock, specLine, priceLine, formatGlyphs, dateLong, onSite, freeDownload, downloadHref } = L;
const { releaseRow } = require("./fragments");
const R = require("./record");

module.exports = function release(rel, data) {
  const { catalog } = data;
  const digital = rel.formats && rel.formats.digital;
  const cassette = rel.formats && rel.formats.cassette;
  const cd = rel.formats && rel.formats.cd;
  const vinyl = rel.formats && rel.formats.vinyl;
  const cassetteOut = cassette && (cassette.stock === 0 || cassette.soldOut);
  const cdOut = cd && (cd.stock === 0 || cd.soldOut);
  const vinylOut = vinyl && (vinyl.stock === 0 || vinyl.soldOut);
  const tracks = rel.tracks || [];
  const total = clock(L.releaseSeconds(rel));
  const others = catalog.releases
    .filter((r) => onSite(r) && r.id !== rel.id && r.artistId === rel.artistId)
    .sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")))
    .slice(0, 4);
  const notes = (rel.notes || []).map((p) => `<p>${esc(p)}</p>`).join("\n");
  const specs = Object.assign({ artist: rel.artist }, rel.specs || {});
  const specRows = [
    ["Artist", `<a href="/artists/${attr(rel.artistId)}">${esc(rel.artist)}</a>`],
    ["Catalogue", esc(rel.catalogue || "")],
    ["Format", esc(specs.format || [rel.kind, formatGlyphs(rel)].filter(Boolean).join(" · "))],
    ["Released", esc(specs.released || dateLong(rel.released))],
    ["Genre", esc(rel.genre || "")],
    ...Object.keys(specs)
      .filter((k) => / by$/.test(k) && specs[k])
      .map((k) => [esc(k.charAt(0).toUpperCase() + k.slice(1)), esc(specs[k])]),
    ["Credits", esc(rel.credits || "")],
    ["Published", esc(specs.published || "Club Copy · Copy House Publishing")],
  ].filter(([, v]) => v);

  const bind = {
    releaseId: rel.id,
    previewTrackId: rel.previewTrackId || (tracks[0] && tracks[0].id) || null,
    tracks: tracks.map((t) => ({ id: t.id, title: t.title })),
  };
  const free = freeDownload(rel);
  const coverSrc = asset(rel.cover);
  const cassetteSrc = cassette && cassette.image ? asset(cassette.image) : coverSrc;
  const cdSrc = cd && cd.image ? asset(cd.image) : coverSrc;
  const vinylSrc = vinyl && vinyl.image ? asset(vinyl.image) : coverSrc;
  const formats = {};
  if (cassette && cassette.sku) formats.cassette = { sku: cassette.sku, name: rel.title + ": Cassette", price: cassette.price, image: cassetteSrc };
  if (cd && cd.sku) formats.cd = { sku: cd.sku, name: rel.title + ": CD", price: cd.price, image: cdSrc };
  if (vinyl && vinyl.sku) formats.vinyl = { sku: vinyl.sku, name: rel.title + ": Vinyl LP", price: vinyl.price, image: vinylSrc };
  if (digital && digital.sku && !free) formats.digital = { sku: digital.sku, name: rel.title + ": Digital (" + rel.kind + ")", price: digital.price, image: coverSrc };

  const binds = ["bind(\"buyDigitalBtn\",\"digital\")", "bind(\"buyBtn\",\"cassette\")"];
  if (cd && cd.sku) binds.push("bind(\"buyCdBtn\",\"cd\")");
  if (vinyl && vinyl.sku) binds.push("bind(\"buyVinylBtn\",\"vinyl\")");
  const preview = {
    digital: { src: coverSrc, alt: rel.title + " cover" },
    cassette: cassette && cassette.sku ? { src: cassetteSrc, alt: rel.title + " cassette" } : null,
    cd: cd && cd.sku ? { src: cdSrc, alt: rel.title + " CD" } : null,
    vinyl: vinyl && vinyl.sku ? { src: vinylSrc, alt: rel.title + " vinyl" } : null,
  };
  const inline = `VCRReleaseBind(${JSON.stringify(bind)});
(function(){var F=${JSON.stringify(formats)};var P=${JSON.stringify(preview)};var t=null;var img=document.getElementById("artworkImg");var wrap=document.getElementById("artworkWrap");var back=document.getElementById("sleeveBack");function show(k){var p=P[k]||P.digital;if(!img||!p)return;var turn=back&&k==="back"===back.hidden;if(turn){back.hidden=k!=="back";if(wrap){wrap.classList.remove("is-turning");void wrap.offsetWidth;wrap.classList.add("is-turning");}}if(k!=="back"){img.src=p.src;img.alt=p.alt;}if(wrap){wrap.classList.toggle("is-physical",k==="cassette"||k==="cd"||k==="vinyl");}document.querySelectorAll("[data-format-preview]").forEach(function(btn){var on=btn.getAttribute("data-format-preview")===k;btn.classList.toggle("is-active",on);btn.setAttribute("aria-pressed",on?"true":"false");});}function bind(id,k){var b=document.getElementById(id);if(!b)return;var label=b.textContent;b.addEventListener("mouseenter",function(){show(k);});b.addEventListener("focus",function(){show(k);});b.addEventListener("click",function(){show(k);var f=F[k];if(!f||!window.VCRCart)return;VCRCart.add({sku:f.sku,name:f.name,price:f.price,image:f.image,qty:1,id:f.sku});b.textContent="Added";clearTimeout(t);t=setTimeout(function(){b.textContent=label;},2200);});}${binds.join(";")};document.querySelectorAll("[data-format-preview]").forEach(function(btn){btn.addEventListener("click",function(){show(btn.getAttribute("data-format-preview"));});});show("digital");})();`;

  const main = `
<section class="lead lead--release" aria-label="${attr(rel.title)}" data-release="${attr(rel.id)}" style="--lead-size:${L.leadSize(rel.title, rel.artist)[0]};--lead-size-s:${L.leadSize(rel.title, rel.artist)[1]}">
  <p class="lead-top mono">
    <span class="lead-top-left"><span><a href="/">Home</a></span><span><a href="/library">Library</a></span><span class="lead-cat">${esc(rel.genre || "")}</span></span>
    <span class="lead-clock"><span class="p-hide">Released</span><span>${esc(dateLong(rel.released))}</span></span>
  </p>
  <div class="lead-body listen-plate">
    <div class="lead-copy">
      <div class="lead-lockup">
        ${rel.catalogue ? `<p class="lead-no">${esc(rel.catalogue)}</p>` : ""}
        <p class="lead-artist"><a href="/artists/${attr(rel.artistId)}">${esc(rel.artist)}</a></p>
        <h1 class="lead-title">${esc(L.dashTitle(rel.title))}</h1>
      </div>
      <div class="lead-player">
        <div class="lead-keys ra-hero-ctas">
          ${[
            `<button type="button" class="btn btn-solid" id="heroListen" aria-label="Play"><svg class="glyph-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l14-8z"/></svg><svg class="glyph-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg><span class="btn-label btn-label--play">Play</span><span class="btn-label btn-label--pause">Pause</span></button>`,
            digital && digital.sku ? (free ? `<a class="btn" href="${attr(downloadHref(rel))}">Free download</a>` : `<button type="button" class="btn" id="buyDigitalBtn">Digital · $${money(digital.price)}</button>`) : "",
            cassette && cassette.sku ? `<button type="button" class="btn" id="buyBtn"${cassetteOut ? " disabled" : ""}>${cassetteOut ? "Cassette · Sold out" : "Cassette · $" + money(cassette.price)}</button>` : "",
            cd && cd.sku ? `<button type="button" class="btn" id="buyCdBtn"${cdOut ? " disabled" : ""}>${cdOut ? "CD · Sold out" : "CD · $" + money(cd.price)}</button>` : "",
            vinyl && vinyl.sku ? `<button type="button" class="btn" id="buyVinylBtn"${vinylOut ? " disabled" : ""}>${vinylOut ? "Vinyl LP · Sold out" : "Vinyl LP · $" + money(vinyl.price)}</button>` : "",
            `<button type="button" class="btn" data-share-release="${attr(rel.id)}" data-share-title="${attr(rel.title + " by " + rel.artist)}" data-share-url="${L.ORIGIN + rel.page}">Share</button>`,
          ].filter(Boolean).join("\n          ")}
        </div>
        <div class="ra-tracks hero-tracks" role="list" aria-label="Tracks">
          ${tracks.map((t, i) => `<div class="track-row" role="button" tabindex="0" data-index="${i}" data-duration="${attr(t.duration || 0)}"><span class="track-no">${String(t.trackNum || i + 1).padStart(2, "0")}</span><span class="track-title">${esc(t.title)}</span>${R.dj(t, data)}<button type="button" class="crate-key" data-crate="${attr(t.id)}" aria-pressed="false" aria-label="${attr(t.title)} in your crate"></button><span class="track-dur"><span data-track-elapsed></span>${clock(t.duration)}</span><button class="track-play-btn" type="button" aria-label="Play ${attr(t.title)}" tabindex="-1"></button>${R.wave(t.id)}</div>`).join("\n          ")}
        </div>
        <p class="mono p-msg ra-tracks-note" id="pMsg" aria-live="polite">Total ${total} · streaming on site · ${free ? "free download" : "files after checkout"}</p>
        ${R.djNote(tracks, data)}
      </div>
    </div>
    <div class="lead-sleeve-col">
    <div class="lead-sleeve listen-sleeve" id="artworkWrap">
      <img id="artworkImg" src="${coverSrc}" alt="${attr(rel.title + " cover")}" width="1200" height="1200" fetchpriority="high"/>
      <button type="button" class="listen-sleeve-hit" id="ipPlay" aria-label="Play / pause"><span class="listen-glyph"><svg class="i-play glyph-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l14-8z"/></svg><svg class="i-pause glyph-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg></span></button>
      ${R.back(rel)}
    </div>
    <div class="format-preview" role="group" aria-label="Look at the record">
      <button type="button" class="format-chip is-active" data-format-preview="digital" aria-pressed="true">Front</button>
      <button type="button" class="format-chip" data-format-preview="back" aria-pressed="false">Back</button>
      ${cassette && cassette.sku ? `<button type="button" class="format-chip" data-format-preview="cassette" aria-pressed="false">Cassette</button>` : ""}
      ${cd && cd.sku ? `<button type="button" class="format-chip" data-format-preview="cd" aria-pressed="false">CD</button>` : ""}
      ${vinyl && vinyl.sku ? `<button type="button" class="format-chip" data-format-preview="vinyl" aria-pressed="false">Vinyl</button>` : ""}
    </div>
    </div>
  </div>
  <p class="lead-foot mono"><span class="lead-foot-left"><span class="lead-cat">${esc(rel.genre || "")}</span><span>${esc(rel.kind || "")}</span><span class="p-hide">${tracks.length} ${tracks.length === 1 ? "track" : "tracks"}</span><span>${esc(formatGlyphs(rel) || Object.keys(rel.formats || {}).join(" + "))}</span></span>${rel.bandcampUrl ? `<a href="${attr(rel.bandcampUrl)}" rel="noopener noreferrer">Bandcamp ↗</a>` : rel.soundcloudUrl ? `<a href="${attr(rel.soundcloudUrl)}" rel="noopener noreferrer">SoundCloud ↗</a>` : `<a href="/library">Library →</a>`}</p>
</section>

<section class="sec release-about" aria-label="About the release">
  <div class="fact-rows">
    <div class="fact-row fact-row--notes"><p class="fact-label mono">Notes</p><div class="release-notes">${notes || `<p>${esc(rel.kind)} from ${esc(rel.artist)} on Club Copy.</p>`}</div></div>
    ${specRows.map(([k, v]) => `<div class="fact-row"><p class="fact-label mono">${k}</p><p class="fact-value">${v}</p></div>`).join("\n    ")}
  </div>
</section>

${R.mixSection(rel, data)}
${R.storySection(rel, data)}
${others.length ? `<section class="sec" aria-labelledby="also-title">${L.sectionHead("Also by " + rel.artist, { titleId: "also-title", link: ["/artists/" + rel.artistId, "Artist page"] })}<div class="rows">${others.map((r) => releaseRow(r, { hideArtist: true })).join("\n")}</div></section>` : ""}
`;

  const offers = [];
  if (digital && digital.price != null) offers.push({ "@type": "Offer", price: String(digital.price), priceCurrency: "CAD", availability: "https://schema.org/InStock", itemOffered: { "@type": "Product", name: rel.title + ": Digital" } });
  if (cassette && cassette.price != null) offers.push({ "@type": "Offer", price: String(cassette.price), priceCurrency: "CAD", availability: cassetteOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock", itemOffered: { "@type": "Product", name: rel.title + ": Cassette" } });
  if (cd && cd.price != null) offers.push({ "@type": "Offer", price: String(cd.price), priceCurrency: "CAD", availability: cdOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock", itemOffered: { "@type": "Product", name: rel.title + ": CD" } });
  if (vinyl && vinyl.price != null) offers.push({ "@type": "Offer", price: String(vinyl.price), priceCurrency: "CAD", availability: vinylOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock", itemOffered: { "@type": "Product", name: rel.title + ": Vinyl LP" } });

  return L.page({
    title: `${rel.title} — ${rel.artist}`,
    description: rel.description || `${rel.title} by ${rel.artist}. ${specLine(rel)}. ${priceLine(rel)}. Club Copy.`,
    path: rel.page,
    bodyClass: "archive-release release-page",
    main,
    image: rel.cover,
    share: L.releaseCard(rel),
    preload: rel.cover,
    ogType: "music.album",
    scripts: ["cc.js", "release-bind.js"],
    inline,
    jsonld: [
      {
        "@context": "https://schema.org",
        "@type": "MusicAlbum",
        name: rel.title,
        byArtist: { "@type": "MusicGroup", name: rel.artist, url: L.ORIGIN + "/artists/" + rel.artistId },
        albumReleaseType: rel.kind === "Album" ? "AlbumRelease" : rel.kind === "EP" ? "EPRelease" : "SingleRelease",
        datePublished: rel.released,
        image: L.ORIGIN + asset(rel.cover),
        recordLabel: { "@type": "Organization", name: "Club Copy" },
        catalogNumber: rel.catalogue,
        numTracks: tracks.length,
        track: tracks.map((t, i) => ({ "@type": "MusicRecording", name: t.title, position: i + 1, duration: t.duration ? `PT${Math.floor(t.duration / 60)}M${t.duration % 60}S` : undefined })),
        offers,
      },
    ],
  });
};
