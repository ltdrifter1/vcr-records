"use strict";
/* The walls: shop plates, artist plates and sleeves, shared by the Shop, the
   artist pages, Mixtapes and the Cart. Styles in css/rooms.css. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const L = require("./lib");
const { esc, attr, asset, money, freeDownload, downloadHref } = L;

const STYLES = ["/css/rooms.css?v=" + L.VERSION];
const newestFirst = (a, b) => String(b.released || "").localeCompare(String(a.released || ""));

/* The 640 px copy of a shop photo, if scripts/shop-thumbs.py has made one. */
function shopThumb(src) {
  const file = path.join(L.ROOT, src.split("?")[0]);
  if (!fs.existsSync(file)) return "";
  const hash = crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex").slice(0, 6);
  const small = `merch/club-copy/t/${path.basename(file, path.extname(file))}-${hash}.webp`;
  return fs.existsSync(path.join(L.ROOT, small)) ? "/" + small : "";
}

const soldOut = (p) => p.stockQty != null && Number(p.stockQty) <= 0;

/** One thing in the shop. The first on the page is the big one. */
function shopPlate(p, opts) {
  opts = opts || {};
  const data = [
    ["data-type", p.type],
    ["data-sku", p.sku],
    ["data-name", p.name],
    ["data-sort", p.sort],
    ["data-stock-qty", p.stockQty],
  ].filter(([, v]) => v !== "" && v != null).map(([k, v]) => `${k}="${attr(v)}"`).join(" ");
  const sold = soldOut(p);
  const small = shopThumb(p.image);
  /* One size and one colour can go straight in the cart from here. */
  const quick = !sold && !p.sizes.length && !p.colours.length && !p.needsSize;
  const h = opts.level || 3;
  const act = sold ? "Tell me when it's back" : p.sizes.length ? "Pick a size" : "See it";
  return `<li class="product plate${p.featured ? " product--featured" : ""}${sold ? " is-sold" : ""}${opts.lead ? " is-lead" : ""} is-shown" ${data}>
  <a class="plate-face" href="/merch/${attr(p.slug)}" tabindex="-1" aria-hidden="true"><img src="${small || asset(p.image)}"${small ? ` srcset="${small} 640w, ${asset(p.image)} 1200w" sizes="${opts.lead ? "(min-width: 861px) 44vw, 94vw" : "(min-width: 861px) 22vw, 46vw"}"` : ""} alt="" width="640" height="640"${opts.lead ? ' fetchpriority="high"' : ' loading="lazy"'}/>${sold ? `<span class="plate-tag">Sold out</span>` : ""}</a>
  <div class="plate-words">
    <h${h} class="plate-name"><a href="/merch/${attr(p.slug)}">${esc(p.name.replace(/^Club Copy /, ""))}</a></h${h}>
    <p class="plate-price">$${money(p.price)}${sold ? `<span class="sr-only">, sold out</span>` : ""}</p>
    ${p.lede ? `<p class="plate-dek">${esc(p.lede)}</p>` : ""}
    <p class="plate-do">${quick
      ? `<button type="button" class="btn btn-small" data-add-release="" data-line="${attr(p.sku + "::::")}" data-sku="${attr(p.sku)}" data-name="${attr(p.cartName || p.name)}" data-price="${attr(p.price)}" data-image="${attr(p.cartImage || asset(p.image))}">Add to cart<span class="sr-only">: ${esc(p.name)}</span></button>`
      : `<a class="btn btn-small" href="/merch/${attr(p.slug)}">${act}<span class="sr-only">: ${esc(p.name)}</span></a>`}</p>
  </div>
</li>`;
}

/* The same order js/shop.js puts them in, so nothing jumps when it runs. */
function shopOrder(products) {
  const type = (p) => ({ clothing: 1, goods: 2, bundles: 3 }[p.type] || 4);
  return products.slice().sort((a, b) =>
    (b.featured && !soldOut(b) ? 1 : 0) - (a.featured && !soldOut(a) ? 1 : 0) ||
    soldOut(a) - soldOut(b) || type(a) - type(b) || (b.sort || 0) - (a.sort || 0) || a.name.localeCompare(b.name));
}

/** One artist. Whoever put a record out last is the big one. */
function artistPlate(a, mine, lead) {
  const latest = mine[0];
  return `<li class="plate plate--artist${lead ? " is-lead" : ""}" id="${attr(a.id)}">
  <div class="plate-face">${a.photo ? `<a href="/artists/${attr(a.id)}" tabindex="-1" aria-hidden="true"><img src="${asset(a.photo)}" alt="" width="1000" height="1000"${lead ? ' fetchpriority="high"' : ' loading="lazy"'}/></a>` : ""}${latest ? L.playKey(latest, { className: "disc-key" }) : ""}</div>
  <div class="plate-words">
    <h2 class="plate-name"><a href="/artists/${attr(a.id)}">${esc(a.name)}</a></h2>
    ${mine.length ? `<p class="plate-price">${mine.length} ${mine.length === 1 ? "release" : "releases"}</p>` : ""}
    <p class="plate-dek">${esc(a.tagline || "")}</p>
    ${latest ? `<p class="plate-dek">Latest: <a href="${attr(latest.page)}">${esc(L.dashTitle(latest.title))}</a></p>` : ""}
  </div>
</li>`;
}

/** A record on a wall of sleeves. */
function disc(rel, opts) {
  opts = opts || {};
  const d = rel.formats && rel.formats.digital;
  const line = [rel.catalogue, opts.hideArtist ? "" : rel.artist, String(rel.released || rel.year || "").slice(0, 4)].filter(Boolean).join(", ");
  const buy = !d || !d.sku ? "" : freeDownload(rel)
    ? `<a class="btn btn-small" href="${attr(downloadHref(rel))}">Free<span class="sr-only"> download: ${esc(rel.title)}</span></a>`
    : `<button type="button" class="btn btn-small" data-add-release="${attr(rel.id)}" data-sku="${attr(d.sku)}" data-name="${attr(rel.title + " — Digital")}" data-price="${attr(d.price)}" data-image="${attr(asset(rel.cover))}">$${money(d.price)}<span class="sr-only">, add to cart: ${esc(rel.title)}, digital</span></button>`;
  return `<li class="disc" data-release="${attr(rel.id)}">
  <div class="disc-face"><a href="${attr(rel.page)}" tabindex="-1" aria-hidden="true"><img src="${asset(rel.coverThumb || rel.cover)}" srcset="${asset(rel.coverThumb || rel.cover)} 480w, ${asset(rel.cover)} 1200w" sizes="(min-width: 861px) 22vw, 46vw" alt="" width="480" height="480" loading="lazy"/></a>${L.playKey(rel, { className: "disc-key" })}</div>
  <h3 class="disc-title"><a href="${attr(rel.page)}">${esc(L.dashTitle(rel.title))}</a></h3>
  <p class="disc-line">${esc(line)}</p>
  <p class="disc-foot"><span>${esc(rel.genre || "")}</span>${buy}</p>
</li>`;
}

module.exports = { STYLES, newestFirst, shopPlate, shopOrder, artistPlate, disc };
