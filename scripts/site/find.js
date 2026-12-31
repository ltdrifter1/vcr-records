"use strict";
/* data/find.json: one line for everything Find can find. Short keys, because
   it is fetched whole: k kind, n name, s second line, w more words, u address,
   i picture. Tunes add id, r (record), bpm, key; mixes add what the player needs. */
const L = require("./lib");
const { asset } = L;

module.exports = function find(data) {
  const { catalog, dj, news, merch, mixtapes, mixGenres } = data;
  const out = [];
  const releases = catalog.releases.filter(L.onSite).sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")));
  const line = (o) => out.push(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null)));
  for (const r of releases) {
    const i = asset(r.coverThumb || r.cover);
    line({ k: "record", n: r.title, s: `${r.artist}, ${r.catalogue}`, w: [r.genre, r.kind, r.year].join(" "), u: r.page, i });
    for (const t of r.tracks || []) {
      const d = dj[t.id] || {};
      line({ k: "tune", n: t.title, s: `${r.artist}, ${r.catalogue}`, w: `${r.title} ${r.genre}`, u: r.page, i, id: t.id, r: r.id, bpm: t.bpm || d.bpm, key: t.key || d.key });
    }
  }
  catalog.artists.forEach((a) => line({ k: "artist", n: a.name, s: a.tagline, w: a.blurb, u: "/artists/" + a.id, i: a.photo && asset(a.photo) }));
  news.articles.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach((a) => line({ k: "story", n: a.headline, s: [a.author, a.dateLabel].filter(Boolean).join(", "), w: [a.kicker, a.dek].concat(a.artists || [], a.places || []).join(" "), u: a.slug }));
  (mixtapes.tapes || []).forEach((t) => line({ k: "mix", n: t.title, s: [t.dj, t.runtime].filter(Boolean).join(", "), w: ((mixGenres.tags || {})[t.id] || []).join(" "), u: "/tapes", mix: { id: t.id, title: t.title, dj: t.dj, cover: t.cover, permalink: t.permalink, year: t.year } }));
  merch.products.forEach((p) => line({ k: "shop", n: p.name, s: `$${L.money(p.price)}, ${p.stock.toLowerCase()}`, w: `${p.typeLabel} ${p.fit || ""} ${p.lede || ""}`, u: "/merch/" + p.slug, i: asset(p.image) }));
  [["Library", "/library", "every record releases catalogue"], ["Artists", "/artists", "roster"], ["Mixtapes", "/tapes", "mixes dj sets soundcloud"], ["Radio", "/radio", "on air schedule shows"], ["The Decks", "/decks", "mix dj turntables crossfader"], ["Crate", "/crate", "saved playlist favourites"], ["Night Shift", "/news", "zine stories magazine"], ["Shop", "/merch", "merch clothes hoodie tee slipmat"], ["Arcade", "/play", "games skate surf snow"], ["Record Club", "/join", "membership join subscribe discount"], ["Videos", "/videos", "youtube"], ["Shipping & Returns", "/shipping", "delivery postage refund"], ["Contact", "/contact", "email demos press bookings"], ["About", "/about", "label who"], ["Cart", "/cart", "checkout bag"], ["Account", "/account", "credit card member"]]
    .forEach(([n, u, w]) => line({ k: "place", n, w, u }));
  line({ k: "place", n: "Visuals", s: "The whole screen, moving to the tune", w: "visualiser visualizer screensaver full screen", o: "visuals" });
  return "[\n" + out.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n";
};
