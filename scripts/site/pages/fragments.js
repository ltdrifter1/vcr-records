"use strict";
const L = require("../lib");
const { esc, attr, asset, money, clock, specLine, priceLine, formatGlyphs, playKey, dateShort, freeDownload, downloadHref } = L;

function digitalButton(rel, digital, className) {
  if (!digital || !digital.sku) return "";
  if (freeDownload(rel)) {
    return `<a class="${className}" href="${attr(downloadHref(rel))}">Free download</a>`;
  }
  return `<button type="button" class="${className}" data-add-release="${attr(rel.id)}" data-sku="${attr(digital.sku)}" data-name="${attr(rel.title + " — Digital")}" data-price="${attr(digital.price)}" data-image="${attr(asset(rel.cover))}">Digital · $${money(digital.price)}</button>`;
}

/** A release as a full-width row: text left, cover right. The catalogue number leads the spec line, then genre. */
function releaseRow(rel, opts) {
  opts = opts || {};
  const digital = rel.formats && rel.formats.digital;
  const n = rel.tracksCount || (rel.tracks || []).length;
  const total = L.releaseSeconds(rel);
  const extra = opts.extra ? ' data-extra="" hidden' : "";
  const genre = rel.genre ? `<span class="row-genre">${esc(rel.genre)}</span>` : "";
  const no = rel.catalogue ? `<span class="row-no">${esc(rel.catalogue)}</span>` : "";
  const count = n > 1 ? `<span class="row-extra">${n} tracks</span>` : "";
  const dur = total ? `<span class="row-extra">${esc(clock(total))}</span>` : "";
  return `<article class="row row--release" data-release="${attr(rel.id)}" data-artist-id="${attr(rel.artistId || "")}" data-genre="${attr(L.slugify(rel.genre))}"${extra}>
  <div class="row-main">
    <p class="mono row-meta">${no} ${genre} <span>${esc(rel.kind || "")}</span>${count}${dur}<span>${esc(dateShort(rel.released))}</span></p>
    ${opts.hideArtist ? "" : `<h3 class="row-artist">${esc(rel.artist)}</h3>`}
    <p class="row-title"><a href="${attr(rel.page)}">${esc(L.dashTitle(rel.title))}</a></p>
    <div class="row-actions">
      ${playKey(rel)}
      ${digitalButton(rel, digital, "btn btn-small cat-add")}
      <span class="mono row-fmt">${esc(formatGlyphs(rel))}</span>
    </div>
  </div>
  <a class="row-art" href="${attr(rel.page)}" aria-label="${attr(rel.title)}"><img src="${asset(rel.coverThumb || rel.cover)}" srcset="${asset(rel.coverThumb || rel.cover)} 480w, ${asset(rel.cover)} 1200w" sizes="${attr(opts.sizes || "(min-width: 900px) 280px, 40vw")}" alt="${attr(rel.title + " — artwork")}" width="1200" height="1200"${opts.eager ? ' fetchpriority="high"' : ' loading="lazy"'}/></a>
</article>`;
}

/** Homepage sleeve: the cover is the record. Number and artist under the name, then a genre tile. */
function releaseCard(rel, opts) {
  opts = opts || {};
  const digital = rel.formats && rel.formats.digital;
  const extra = opts.extra ? ' data-extra="" hidden' : "";
  const genre = rel.genre ? `<p class="sleeve-genre" title="${attr(rel.genre)}">${esc(rel.genre)}</p>` : "";
  const buy = !digital || !digital.sku
    ? ""
    : freeDownload(rel)
      ? `<span class="sleeve-offer"><a class="sleeve-buy" href="${attr(downloadHref(rel))}" aria-label="Free download">Free</a></span>`
      : `<span class="sleeve-offer"><button type="button" class="sleeve-buy" data-add-release="${attr(rel.id)}" data-sku="${attr(digital.sku)}" data-name="${attr(rel.title + " — Digital")}" data-price="${attr(digital.price)}" data-image="${attr(asset(rel.cover))}" aria-label="Add digital for $${money(digital.price)}">$${money(digital.price)}</button></span>`;
  return `<article class="sleeve-card" data-release="${attr(rel.id)}" data-artist-id="${attr(rel.artistId || "")}" data-genre="${attr(L.slugify(rel.genre))}"${extra}>
  <div class="sleeve-face">
    <a class="sleeve-art" href="${attr(rel.page)}" tabindex="-1" aria-hidden="true"><img src="${asset(rel.coverThumb || rel.cover)}" srcset="${asset(rel.coverThumb || rel.cover)} 480w, ${asset(rel.cover)} 1200w" sizes="${attr(opts.sizes || "(min-width: 1100px) 22vw, 46vw")}" alt="" width="1200" height="1200"${opts.eager ? ' fetchpriority="high"' : ' loading="lazy"'}/></a>
    ${playKey(rel, { className: "sleeve-key" })}
  </div>
  <div class="sleeve-copy">
    <h3 class="sleeve-title"><a href="${attr(rel.page)}">${esc(L.dashTitle(rel.title))}</a></h3>
    <p class="sleeve-by">${rel.catalogue ? `<span class="sleeve-no">${esc(rel.catalogue)}</span> ` : ""}${opts.hideArtist ? "" : `<span class="sleeve-artist">${esc(rel.artist)}</span>`}</p>
    ${genre}
    <div class="sleeve-foot">
      ${buy}
    </div>
  </div>
</article>`;
}

/** The catalogue row library.js also renders at runtime. Same classes. */
function catRow(rel) {
  const digital = rel.formats && rel.formats.digital;
  const href = rel.page || "#";
  const play = L.hasCue(rel)
    ? `<button type="button" class="cat-play" data-play-release="${attr(rel.id)}"${rel.previewTrackId ? ` data-play-track="${attr(rel.previewTrackId)}"` : ""} aria-label="Play ${attr(rel.title)}"><svg class="cp-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="cp-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/></svg></button><span class="cat-air status-chip status-chip--air" aria-hidden="true">On air</span>`
    : "";
  const price = digital && digital.price != null
    ? `<div class="cat-price"><p class="cat-price-line"><span class="cat-price-amt">${freeDownload(rel) ? "Free" : "$" + money(digital.price)}</span></p></div>`
    : "";
  const add = digital && digital.sku
    ? (freeDownload(rel)
      ? `<a class="btn btn-small cat-add cat-add--link" href="${attr(downloadHref(rel))}">Free download</a>`
      : `<button type="button" class="cat-add cat-add--price" data-add-release="${attr(rel.id)}" data-sku="${attr(digital.sku)}" data-name="${attr(rel.title + " — Digital")}" data-price="${attr(digital.price)}" data-image="${attr(asset(rel.cover))}" aria-label="Add ${attr(rel.title)} for $${money(digital.price)}">$${money(digital.price)}</button>`)
    : "";
  const no = rel.catalogue ? `<span class="cat-id cat-no">${esc(rel.catalogue)}</span>` : "";
  const genre = rel.genre ? `<span class="cat-id cat-genre">${esc(rel.genre)}</span>` : "";
  return `<article class="cat-row" data-release="${attr(rel.id)}" data-artist-id="${attr(rel.artistId || "")}" data-genre="${attr(L.slugify(rel.genre))}"><div class="cat-cover"><a href="${attr(href)}" tabindex="-1" aria-hidden="true"><img src="${asset(rel.coverThumb || rel.cover)}" alt="${attr(rel.title + " — " + rel.artist)}" width="480" height="480" loading="lazy"/></a>${play}</div><div class="cat-main"><a class="cat-title" href="${attr(href)}">${esc(L.dashTitle(rel.title))}</a><p class="cat-line">${no}<span class="cat-artist">${esc(rel.artist)}</span>${genre}</p><div class="cat-tags"><span class="cat-cue">${esc([rel.kind, formatGlyphs(rel), clock(L.releaseSeconds(rel))].filter(Boolean).join(" · "))}</span></div></div><div class="cat-side">${price}${add}</div></article>`;
}

module.exports = { releaseRow, releaseCard, catRow };
