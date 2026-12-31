#!/usr/bin/env node
/**
 * Album formats and Stripe Checkout shipping for digital, cassette, CD, and vinyl.
 */
const assert = require("assert");
const catalog = require("../data/catalog.json");
const {
  PRODUCTS,
  SHIPPING,
  MUSIC_SHIPPING,
  MUSIC_SHIP_COUNTRIES,
  isMusicProduct,
  musicMemberUnitAmount,
} = require("../lib/catalog");
const releasePage = require("./site/pages/release");

const FREE = ["CC020", "CC039", "CC040", "CC042", "CC053"];
const VINYL_IDS = [
  "classic-jazz",
  "you-are-love",
  "summer-madness",
  "j-adore",
  "tell-me",
  "pitch-black",
  "modern-sounds",
  "art-nouveaux-2",
];
const data = { catalog };

function assertVinyl(rel) {
  const vinyl = rel.formats && rel.formats.vinyl;
  assert.ok(vinyl, rel.catalogue + " vinyl");
  assert.strictEqual(vinyl.sku, "lp-" + rel.id);
  assert.strictEqual(vinyl.price, 35, rel.catalogue + " vinyl price");
  assert.strictEqual(vinyl.currency, "CAD");
  assert.ok(vinyl.image, rel.catalogue + " vinyl image");
  assert.ok(String(vinyl.image).split("?")[0] === "merch/formats/" + rel.id + "_vinyl.webp", rel.catalogue + " vinyl image");
  const product = PRODUCTS[vinyl.sku];
  assert.ok(product, "missing product " + vinyl.sku);
  assert.strictEqual(product.unitAmount, 3500, vinyl.sku + " amount");
  assert.strictEqual(product.format, "vinyl");
  assert.ok(!product.digital, vinyl.sku);
  assert.ok(isMusicProduct(product));
  const html = releasePage(rel, data);
  assert.ok(html.includes('id="buyVinylBtn"'), rel.id);
  assert.ok(html.includes("Vinyl LP · $35"), rel.id);
  assert.ok(html.includes(vinyl.sku), rel.id);
  assert.ok(html.includes(rel.title + ": Vinyl LP"), rel.id);
  assert.ok(html.includes("/" + vinyl.image), rel.id + " vinyl mockup");
  assert.ok(html.includes('data-format-preview="vinyl"'), rel.id);
}

function cents(price) {
  return Math.round(Number(price) * 100);
}

function findCat(code) {
  return catalog.releases.find((r) => r.catalogue === code);
}

for (const rel of catalog.releases) {
  for (const [key, fmt] of Object.entries(rel.formats || {})) {
    assert.ok(fmt.sku, rel.catalogue + " " + key + " missing sku");
    const product = PRODUCTS[fmt.sku];
    assert.ok(product, "missing product " + fmt.sku);
    assert.strictEqual(product.unitAmount, cents(fmt.price), fmt.sku + " amount");
    assert.strictEqual(product.format, key, fmt.sku + " format");
    if (key === "digital") assert.strictEqual(product.digital, true);
    if (key === "cassette" || key === "cd" || key === "vinyl") assert.ok(!product.digital, fmt.sku);
    assert.ok(!String(product.name).includes("\u2014") || key === "digital", fmt.sku + " name");
  }
  if (rel.kind === "Album") {
    assert.ok(rel.formats.digital && rel.formats.digital.price > 0, rel.catalogue);
    assert.strictEqual(rel.formats.cassette.sku, "cs-" + rel.id);
    assert.strictEqual(rel.formats.cassette.price, 12, rel.catalogue + " cassette");
    assert.strictEqual(rel.formats.cd.sku, "cd-" + rel.id);
    assert.strictEqual(rel.formats.cd.price, 15, rel.catalogue + " cd");
    if (VINYL_IDS.includes(rel.id)) assertVinyl(rel);
    else assert.ok(!rel.formats.vinyl, rel.catalogue + " vinyl left untouched");
    assert.ok(isMusicProduct(PRODUCTS[rel.formats.cd.sku]));
    assert.ok(isMusicProduct(PRODUCTS[rel.formats.cassette.sku]));
    const html = releasePage(rel, data);
    assert.ok(html.includes('id="buyDigitalBtn"'), rel.id);
    assert.ok(html.includes('id="buyBtn"'), rel.id);
    assert.ok(html.includes('id="buyCdBtn"'), rel.id);
    assert.ok(html.includes("Cassette · $12"), rel.id);
    assert.ok(html.includes("CD · $15"), rel.id);
    assert.ok(html.includes(rel.formats.digital.sku), rel.id);
    assert.ok(html.includes(rel.formats.cassette.sku), rel.id);
    assert.ok(html.includes(rel.formats.cd.sku), rel.id);
    assert.ok(!html.includes(rel.title + " \\u2014 Cassette"), rel.id);
    assert.ok(html.includes(rel.title + ": Cassette"), rel.id);
    assert.ok(html.includes(rel.title + ": CD"), rel.id);
    assert.ok(rel.formats.cassette.image, rel.catalogue + " cassette image");
    assert.ok(rel.formats.cd.image, rel.catalogue + " cd image");
    assert.ok(html.includes("/" + rel.formats.cassette.image), rel.id + " cassette mockup");
    assert.ok(html.includes("/" + rel.formats.cd.image), rel.id + " cd mockup");
    assert.ok(html.includes('data-format-preview="cassette"'), rel.id);
    assert.ok(html.includes('data-format-preview="cd"'), rel.id);
  }
  if (rel.kind === "Single") {
    if (VINYL_IDS.includes(rel.id)) assertVinyl(rel);
    else assert.ok(!rel.formats.vinyl, rel.catalogue + " single vinyl");
    const html = releasePage(rel, data);
    if (rel.id === "j-adore") {
      assert.strictEqual(rel.formats.cassette.sku, "cs-j-adore");
      assert.strictEqual(rel.formats.cassette.price, 12);
      assert.strictEqual(rel.formats.cd.sku, "cd-j-adore");
      assert.strictEqual(rel.formats.cd.price, 15);
      assert.ok(html.includes('id="buyBtn"'), rel.id);
      assert.ok(html.includes('id="buyCdBtn"'), rel.id);
      assert.ok(html.includes("Cassette · $12"), rel.id);
      assert.ok(html.includes("CD · $15"), rel.id);
    } else {
      assert.ok(!rel.formats.cassette, rel.catalogue + " single cassette");
      assert.ok(!rel.formats.cd, rel.catalogue + " single cd");
      assert.ok(!html.includes('id="buyCdBtn"'), rel.id);
      assert.ok(!html.includes("cs-" + rel.id), rel.id);
      assert.ok(!html.includes("cd-" + rel.id), rel.id);
    }
  }
}

for (const code of FREE) {
  const rel = findCat(code);
  assert.ok(rel, code);
  assert.strictEqual(rel.kind, "Single");
  assert.strictEqual(rel.formats.digital.price, 0);
  assert.strictEqual(rel.formats.digital.free, true);
  assert.strictEqual(PRODUCTS[rel.formats.digital.sku].unitAmount, 0);
  const html = releasePage(rel, data);
  assert.ok(html.includes("Free download"), code);
  assert.ok(!html.includes('id="buyDigitalBtn"'), code);
}

const yal = catalog.releases.find((r) => r.id === "you-are-love");
assert.strictEqual(yal.kind, "EP");
assert.strictEqual(yal.formats.cassette.sku, "cs-you-are-love");
assert.strictEqual(yal.formats.cassette.price, 12);
assert.ok(yal.formats.cassette.stock == null);
assert.strictEqual(yal.formats.cd.sku, "cd-you-are-love");
assert.strictEqual(yal.formats.cd.price, 15);
assertVinyl(yal);
const yalHtml = releasePage(yal, data);
assert.ok(yalHtml.includes("Cassette · $12"));
assert.ok(yalHtml.includes("CD · $15"));
assert.ok(yalHtml.includes("Vinyl LP · $35"));
assert.ok(yalHtml.includes('id="buyBtn"'));
assert.ok(yalHtml.includes('id="buyCdBtn"'));
assert.ok(yalHtml.includes('id="buyVinylBtn"'));
assert.ok(!yalHtml.includes("Cassette · Sold out"));
assert.ok(!yalHtml.includes("disabled"));

const tellMe = findCat("CC009");
assert.strictEqual(tellMe.kind, "EP");
assert.strictEqual(tellMe.formats.cassette.sku, "cs-tell-me");
assert.strictEqual(tellMe.formats.cassette.price, 12);
assert.strictEqual(tellMe.formats.cd.sku, "cd-tell-me");
assert.strictEqual(tellMe.formats.cd.price, 15);
assertVinyl(tellMe);
const tellMeHtml = releasePage(tellMe, data);
assert.ok(tellMeHtml.includes("Cassette · $12"));
assert.ok(tellMeHtml.includes("CD · $15"));
assert.ok(tellMeHtml.includes("Vinyl LP · $35"));
assert.ok(tellMeHtml.includes('id="buyBtn"'));
assert.ok(tellMeHtml.includes('id="buyCdBtn"'));
assert.ok(tellMeHtml.includes('id="buyVinylBtn"'));

const raindrops = findCat("CC078");
assert.strictEqual(raindrops.title, "My Favorite Things / To Keep Me Warm");
assert.strictEqual(raindrops.page, "/my-favorite-things");
assert.strictEqual(raindrops.formats.digital.price, 3);
assert.strictEqual(raindrops.formats.digital.sku, "dg-my-favorite-things");
assert.strictEqual(PRODUCTS["dg-my-favorite-things"].unitAmount, 300);
assert.strictEqual(raindrops.tracks[0].title, "My Favorite Things");
assert.strictEqual(raindrops.tracks[1].title, "To Keep Me Warm");
assert.strictEqual(raindrops.bandcampUrl, "https://artnouveaux.bandcamp.com/album/my-favorite-things-to-keep-me-warm");
assert.strictEqual(raindrops.artist, "LT Drifta");
assert.strictEqual(raindrops.artistId, "lt-drifta");
assert.strictEqual(raindrops.formats.cassette.image, "merch/formats/my-favorite-things_cassette.webp?v=4");
assert.strictEqual(raindrops.formats.cd.image, "merch/formats/my-favorite-things_cd.webp?v=2");
assert.ok(!raindrops.formats.vinyl);
const timeIs = findCat("CC077");
assert.strictEqual(timeIs.id, "time-is");
assert.strictEqual(timeIs.title, "Time Is");
assert.strictEqual(timeIs.page, "/time-is");
assert.strictEqual(timeIs.formats.digital.price, 4.5);
assert.strictEqual(timeIs.formats.digital.sku, "dg-time-is");
assert.strictEqual(PRODUCTS["dg-time-is"].unitAmount, 450);
assert.strictEqual(timeIs.tracks.length, 4);
assert.strictEqual(timeIs.tracks[0].title, "Time Is");
assert.strictEqual(timeIs.tracks[3].title, "That Song");
assert.strictEqual(timeIs.bandcampUrl, "https://dw1990.bandcamp.com/album/time-is");
assert.strictEqual(timeIs.artist, "DW");
assert.strictEqual(timeIs.formats.cassette.image, "merch/formats/time-is_cassette.webp?v=4");
assert.strictEqual(timeIs.formats.cd.image, "merch/formats/time-is_cd.webp?v=1");
assert.ok(!timeIs.formats.vinyl);
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.formats && r.formats.vinyl).map((r) => r.id).sort(),
  VINYL_IDS.slice().sort()
);

assert.strictEqual(MUSIC_SHIPPING.ca.amount, 600);
assert.strictEqual(MUSIC_SHIPPING.us.amount, 900);
assert.strictEqual(MUSIC_SHIPPING.row.amount, 1500);
assert.strictEqual(SHIPPING.ca.amount, 800);
assert.strictEqual(SHIPPING.us.amount, 1400);
assert.ok(MUSIC_SHIP_COUNTRIES.includes("CA"));
assert.ok(MUSIC_SHIP_COUNTRIES.includes("US"));
assert.ok(MUSIC_SHIP_COUNTRIES.includes("GB"));
assert.ok(MUSIC_SHIP_COUNTRIES.includes("JP"));
assert.ok(MUSIC_SHIP_COUNTRIES.length > 200);
assert.strictEqual(musicMemberUnitAmount(1200, "club"), 840);
assert.strictEqual(musicMemberUnitAmount(1500, "premium"), 750);
assert.strictEqual(musicMemberUnitAmount(1500, "club"), 1050);

function parseForm(body) {
  const out = {};
  String(body || "").split("&").forEach((part) => {
    if (!part) return;
    const i = part.indexOf("=");
    const k = decodeURIComponent(part.slice(0, i));
    out[k] = decodeURIComponent(part.slice(i + 1).replace(/\+/g, " "));
  });
  return out;
}

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: "",
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(s) {
      this.body = s == null ? "" : String(s);
    },
  };
}

async function post(items, extra) {
  const calls = [];
  const customer = extra && extra.customer;
  global.fetch = async (url, opts) => {
    const href = String(url);
    calls.push({ href, body: opts && opts.body });
    const json = (data, ok) => ({
      ok: ok !== false,
      json: async () => data,
    });
    if (href.includes("/customers")) return json({ data: customer ? [customer] : [] });
    if (href.includes("/prices")) return json({ data: [] });
    if (href.includes("/checkout/sessions")) {
      return json({ url: "https://checkout.stripe.com/c/pay/cs_test_album", id: "cs_test_album" });
    }
    return json({}, false);
  };
  const handler = require("../api/create-checkout-session");
  const res = mockRes();
  await handler(
    {
      method: "POST",
      headers: { origin: "https://www.clubcopy.ca", host: "www.clubcopy.ca" },
      body: Object.assign({ items }, extra && extra.body ? extra.body : {}),
    },
    res
  );
  const sessionCall = calls.find((c) => c.href.includes("/checkout/sessions"));
  return {
    status: res.statusCode,
    payload: JSON.parse(res.body || "{}"),
    form: sessionCall ? parseForm(sessionCall.body) : null,
  };
}

(async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_checkout_fixture";
  process.env.STRIPE_CURRENCY = "cad";

  const digital = await post([{ sku: "dg-setting-sun", qty: 1 }]);
  assert.strictEqual(digital.status, 200);
  assert.strictEqual(digital.form["metadata[has_physical]"], "0");
  assert.strictEqual(digital.form["line_items[0][price_data][unit_amount]"], "450");
  assert.strictEqual(digital.form["line_items[0][price_data][product_data][metadata][format]"], "digital");
  assert.ok(!digital.form["shipping_address_collection[allowed_countries][0]"]);
  assert.strictEqual(digital.form["line_items[0][price_data][product_data][name]"], "Setting Sun: Digital (Album)");

  const tape = await post([{ sku: "cs-setting-sun", qty: 1 }]);
  assert.strictEqual(tape.status, 200, JSON.stringify(tape.payload));
  assert.strictEqual(tape.form["metadata[has_physical]"], "1");
  assert.strictEqual(tape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(tape.form["line_items[0][price_data][product_data][metadata][format]"], "cassette");
  assert.strictEqual(tape.form["line_items[0][price_data][product_data][name]"], "Setting Sun: Cassette");
  assert.strictEqual(tape.form["shipping_address_collection[allowed_countries][0]"], "AC");
  assert.ok(Object.values(tape.form).includes("CA"));
  assert.ok(Object.values(tape.form).includes("US"));
  assert.ok(Object.values(tape.form).includes("GB"));
  assert.strictEqual(tape.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.strictEqual(tape.form["shipping_options[0][shipping_rate_data][display_name]"], "Canada: tracked");
  assert.strictEqual(tape.form["shipping_options[1][shipping_rate_data][fixed_amount][amount]"], "900");
  assert.strictEqual(tape.form["shipping_options[1][shipping_rate_data][display_name]"], "United States: tracked");
  assert.strictEqual(tape.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"], "1500");
  assert.strictEqual(tape.form["shipping_options[2][shipping_rate_data][display_name]"], "Rest of world: tracked");
  assert.ok(!tape.form["shipping_options[3][shipping_rate_data][fixed_amount][amount]"]);

  const disc = await post([{ sku: "cd-my-favorite-things", qty: 1 }]);
  assert.strictEqual(disc.status, 200, JSON.stringify(disc.payload));
  assert.strictEqual(disc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(disc.form["line_items[0][price_data][product_data][metadata][format]"], "cd");
  assert.strictEqual(disc.form["line_items[0][price_data][product_data][name]"], "My Favorite Things / To Keep Me Warm: CD");
  assert.strictEqual(disc.form["line_items[0][price_data][product_data][images][0]"], "https://www.clubcopy.ca/merch/formats/my-favorite-things_cd.webp?v=2");
  assert.strictEqual(disc.form["metadata[has_physical]"], "1");
  assert.strictEqual(disc.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.strictEqual(disc.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"], "1500");

  const tapeMockup = await post([{ sku: "cs-setting-sun", qty: 1, image: "https://www.clubcopy.ca/setting-sun-cover.webp" }]);
  assert.strictEqual(tapeMockup.status, 200, JSON.stringify(tapeMockup.payload));
  assert.strictEqual(tapeMockup.form["line_items[0][price_data][product_data][images][0]"], "https://www.clubcopy.ca/merch/formats/setting-sun_cassette.webp?v=4");

  const renamed = await post([{ sku: "dg-art-nouveaux-2", qty: 1 }]);
  assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.payload));
  assert.strictEqual(renamed.form["line_items[0][price_data][product_data][name]"], "art nouveaux 2: Digital (Album)");
  assert.strictEqual(renamed.form["line_items[0][price_data][unit_amount]"], "700");

  const legacySku = await post([{ sku: "cs-neighbourhood-spy-2", qty: 1 }]);
  assert.strictEqual(legacySku.status, 200, JSON.stringify(legacySku.payload));
  assert.strictEqual(legacySku.form["line_items[0][price_data][product_data][name]"], "art nouveaux 2: Cassette");
  assert.strictEqual(legacySku.form["line_items[0][price_data][product_data][images][0]"], "https://www.clubcopy.ca/merch/formats/art-nouveaux-2_cassette.webp?v=3");

  const raindropDigital = await post([{ sku: "dg-my-favorite-things", qty: 1 }]);
  assert.strictEqual(raindropDigital.status, 200, JSON.stringify(raindropDigital.payload));
  assert.strictEqual(raindropDigital.form["metadata[has_physical]"], "0");
  assert.strictEqual(raindropDigital.form["line_items[0][price_data][unit_amount]"], "300");
  assert.strictEqual(raindropDigital.form["line_items[0][price_data][product_data][name]"], "My Favorite Things / To Keep Me Warm: Digital (Album)");
  assert.ok(!raindropDigital.form["shipping_address_collection[allowed_countries][0]"]);

  const tellMeTape = await post([{ sku: "cs-tell-me", qty: 1 }]);
  assert.strictEqual(tellMeTape.status, 200, JSON.stringify(tellMeTape.payload));
  assert.strictEqual(tellMeTape.form["metadata[has_physical]"], "1");
  assert.strictEqual(tellMeTape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(tellMeTape.form["line_items[0][price_data][product_data][name]"], "Tell Me EP: Cassette");
  assert.strictEqual(tellMeTape.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");

  const tellMeDisc = await post([{ sku: "cd-tell-me", qty: 1 }]);
  assert.strictEqual(tellMeDisc.status, 200, JSON.stringify(tellMeDisc.payload));
  assert.strictEqual(tellMeDisc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(tellMeDisc.form["line_items[0][price_data][product_data][metadata][format]"], "cd");

  const yalTape = await post([{ sku: "cs-you-are-love", qty: 1 }]);
  assert.strictEqual(yalTape.status, 200, JSON.stringify(yalTape.payload));
  assert.strictEqual(yalTape.form["metadata[has_physical]"], "1");
  assert.strictEqual(yalTape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(yalTape.form["line_items[0][price_data][product_data][name]"], "You Are (Love): Cassette");
  assert.strictEqual(yalTape.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");

  const yalDisc = await post([{ sku: "cd-you-are-love", qty: 1 }]);
  assert.strictEqual(yalDisc.status, 200, JSON.stringify(yalDisc.payload));
  assert.strictEqual(yalDisc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(yalDisc.form["metadata[has_physical]"], "1");

  const jadoreTape = await post([{ sku: "cs-j-adore", qty: 1 }]);
  assert.strictEqual(jadoreTape.status, 200, JSON.stringify(jadoreTape.payload));
  assert.strictEqual(jadoreTape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(jadoreTape.form["metadata[has_physical]"], "1");
  assert.strictEqual(jadoreTape.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"], "1500");

  const jadoreDisc = await post([{ sku: "cd-j-adore", qty: 1 }]);
  assert.strictEqual(jadoreDisc.status, 200, JSON.stringify(jadoreDisc.payload));
  assert.strictEqual(jadoreDisc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(jadoreDisc.form["line_items[0][price_data][product_data][name]"], "j'adore: CD");

  const vinyl = await post([{ sku: "lp-classic-jazz", qty: 1 }]);
  assert.strictEqual(vinyl.status, 200, JSON.stringify(vinyl.payload));
  assert.strictEqual(vinyl.form["metadata[has_physical]"], "1");
  assert.strictEqual(vinyl.form["line_items[0][price_data][unit_amount]"], "3500");
  assert.strictEqual(vinyl.form["line_items[0][price_data][product_data][metadata][format]"], "vinyl");
  assert.strictEqual(vinyl.form["line_items[0][price_data][product_data][name]"], "Classic Jazz: Vinyl LP");
  assert.strictEqual(vinyl.form["line_items[0][price_data][product_data][images][0]"], "https://www.clubcopy.ca/merch/formats/classic-jazz_vinyl.webp?v=1");
  assert.strictEqual(vinyl.form["shipping_address_collection[allowed_countries][0]"], "AC");
  assert.ok(Object.values(vinyl.form).includes("CA"));
  assert.ok(Object.values(vinyl.form).includes("US"));
  assert.ok(Object.values(vinyl.form).includes("GB"));
  assert.strictEqual(vinyl.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.strictEqual(vinyl.form["shipping_options[0][shipping_rate_data][display_name]"], "Canada: tracked");
  assert.strictEqual(vinyl.form["shipping_options[1][shipping_rate_data][fixed_amount][amount]"], "900");
  assert.strictEqual(vinyl.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"], "1500");
  assert.ok(!vinyl.form["shipping_options[3][shipping_rate_data][fixed_amount][amount]"]);

  const vinylClub = await post([{ sku: "lp-modern-sounds", qty: 1 }], {
    body: { email: "member@example.com" },
    customer: { email: "member@example.com", metadata: { club_level: "club" } },
  });
  assert.strictEqual(vinylClub.status, 200, JSON.stringify(vinylClub.payload));
  assert.strictEqual(vinylClub.form["line_items[0][price_data][unit_amount]"], "2450");
  assert.strictEqual(vinylClub.form["metadata[club_level]"], "club");

  const club = await post([{ sku: "cd-setting-sun", qty: 1 }], {
    body: { email: "member@example.com" },
    customer: { email: "member@example.com", metadata: { club_level: "club" } },
  });
  assert.strictEqual(club.status, 200, JSON.stringify(club.payload));
  assert.strictEqual(club.form["line_items[0][price_data][unit_amount]"], "1050");
  assert.strictEqual(club.form["metadata[club_level]"], "club");

  const merch = await post([{ sku: "sm-tote", qty: 1 }]);
  assert.strictEqual(merch.status, 200, JSON.stringify(merch.payload));
  assert.strictEqual(merch.form["metadata[has_physical]"], "1");
  assert.strictEqual(merch.form["shipping_address_collection[allowed_countries][0]"], "CA");
  assert.strictEqual(merch.form["shipping_address_collection[allowed_countries][1]"], "US");
  assert.ok(!merch.form["shipping_address_collection[allowed_countries][2]"]);
  assert.strictEqual(merch.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "800");
  assert.strictEqual(merch.form["shipping_options[1][shipping_rate_data][fixed_amount][amount]"], "1400");
  assert.ok(!merch.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"]);

  const mixed = await post([
    { sku: "sm-tote", qty: 1 },
    { sku: "cd-pitch-black", qty: 1 },
  ]);
  assert.strictEqual(mixed.status, 200, JSON.stringify(mixed.payload));
  assert.strictEqual(mixed.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.ok(Object.values(mixed.form).includes("JP"));

  const free = await post([{ sku: "dg-get-me-down", qty: 1 }]);
  assert.strictEqual(free.status, 400);
  assert.strictEqual(free.payload.code, "FREE_DOWNLOAD");

  const unknown = await post([{ sku: "cd-not-a-release", qty: 1 }]);
  assert.strictEqual(unknown.status, 400);
  assert.ok(/Unknown product/.test(unknown.payload.error));

  const singlePhysical = await post([{ sku: "cs-say-it", qty: 1 }]);
  assert.strictEqual(singlePhysical.status, 400);

  console.log("test-checkout ok");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
