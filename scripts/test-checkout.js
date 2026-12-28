#!/usr/bin/env node
/**
 * Album formats and Stripe Checkout shipping for digital, cassette, and CD.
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

const FREE = ["CC020", "CC039", "CC040", "CC041", "CC042", "CC053"];
const data = { catalog };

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
    if (key === "cassette" || key === "cd") assert.ok(!product.digital, fmt.sku);
    assert.ok(!String(product.name).includes("\u2014") || key === "digital", fmt.sku + " name");
  }
  if (rel.kind === "Album") {
    assert.ok(rel.formats.digital && rel.formats.digital.price > 0, rel.catalogue);
    assert.strictEqual(rel.formats.cassette.sku, "cs-" + rel.id);
    assert.strictEqual(rel.formats.cassette.price, 12, rel.catalogue + " cassette");
    assert.strictEqual(rel.formats.cd.sku, "cd-" + rel.id);
    assert.strictEqual(rel.formats.cd.price, 15, rel.catalogue + " cd");
    assert.ok(!rel.formats.vinyl, rel.catalogue + " vinyl left untouched");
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
  }
  if (rel.kind === "Single") {
    assert.ok(!rel.formats.vinyl, rel.catalogue + " single vinyl");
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
assert.ok(!yal.formats.vinyl);
const yalHtml = releasePage(yal, data);
assert.ok(yalHtml.includes("Cassette · $12"));
assert.ok(yalHtml.includes("CD · $15"));
assert.ok(yalHtml.includes('id="buyBtn"'));
assert.ok(yalHtml.includes('id="buyCdBtn"'));
assert.ok(!yalHtml.includes("Cassette · Sold out"));
assert.ok(!yalHtml.includes("disabled"));

const tellMe = findCat("CC009");
assert.strictEqual(tellMe.kind, "EP");
assert.strictEqual(tellMe.formats.cassette.sku, "cs-tell-me");
assert.strictEqual(tellMe.formats.cassette.price, 12);
assert.strictEqual(tellMe.formats.cd.sku, "cd-tell-me");
assert.strictEqual(tellMe.formats.cd.price, 15);
assert.ok(!tellMe.formats.vinyl);
const tellMeHtml = releasePage(tellMe, data);
assert.ok(tellMeHtml.includes("Cassette · $12"));
assert.ok(tellMeHtml.includes("CD · $15"));
assert.ok(tellMeHtml.includes('id="buyBtn"'));
assert.ok(tellMeHtml.includes('id="buyCdBtn"'));

const raindrops = findCat("CC078");
assert.strictEqual(raindrops.title, "My Favorite Things / To Keep Me Warm");
assert.strictEqual(raindrops.page, "/my-favorite-things");
assert.strictEqual(raindrops.formats.digital.price, 3);
assert.strictEqual(raindrops.formats.digital.sku, "dg-my-favorite-things");
assert.strictEqual(PRODUCTS["dg-my-favorite-things"].unitAmount, 300);
assert.strictEqual(raindrops.tracks[0].title, "My Favorite Things");
assert.strictEqual(raindrops.tracks[1].title, "To Keep Me Warm");
assert.strictEqual(raindrops.bandcampUrl, "https://artnouveaux.bandcamp.com/album/my-favorite-things-to-keep-me-warm");
assert.strictEqual(raindrops.artist, "art nouveaux");
assert.strictEqual(raindrops.artistId, "art-nouveaux");

const artNouveaux = findCat("CC073");
assert.strictEqual(artNouveaux.id, "art-nouveaux");
assert.strictEqual(artNouveaux.title, "art nouveaux");
assert.strictEqual(artNouveaux.page, "/art-nouveaux");
assert.strictEqual(artNouveaux.formats.digital.sku, "dg-art-nouveaux");
assert.strictEqual(artNouveaux.formats.cassette.sku, "cs-art-nouveaux");
assert.strictEqual(artNouveaux.formats.cd.sku, "cd-art-nouveaux");
assert.strictEqual(PRODUCTS["dg-art-nouveaux"].unitAmount, 450);
assert.strictEqual(PRODUCTS["dg-art-nouveaux"].name, "art nouveaux: Digital (Album)");

const artNouveaux2 = findCat("CC070");
assert.strictEqual(artNouveaux2.id, "art-nouveaux-2");
assert.strictEqual(artNouveaux2.title, "art nouveaux 2");
assert.strictEqual(artNouveaux2.page, "/art-nouveaux-2");
assert.strictEqual(artNouveaux2.formats.digital.sku, "dg-art-nouveaux-2");
assert.strictEqual(PRODUCTS["dg-art-nouveaux-2"].unitAmount, 700);
assert.strictEqual(PRODUCTS["dg-neighbourhood-spy"].unitAmount, PRODUCTS["dg-art-nouveaux"].unitAmount);
assert.strictEqual(PRODUCTS["cs-neighbourhood-spy"].unitAmount, PRODUCTS["cs-art-nouveaux"].unitAmount);
assert.strictEqual(PRODUCTS["cd-neighbourhood-spy"].unitAmount, PRODUCTS["cd-art-nouveaux"].unitAmount);
assert.strictEqual(PRODUCTS["dg-neighbourhood-spy-2"].unitAmount, PRODUCTS["dg-art-nouveaux-2"].unitAmount);
assert.ok(!raindrops.formats.vinyl);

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
  assert.strictEqual(disc.form["metadata[has_physical]"], "1");
  assert.strictEqual(disc.form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.strictEqual(disc.form["shipping_options[2][shipping_rate_data][fixed_amount][amount]"], "1500");

  const raindropDigital = await post([{ sku: "dg-my-favorite-things", qty: 1 }]);
  assert.strictEqual(raindropDigital.status, 200, JSON.stringify(raindropDigital.payload));
  assert.strictEqual(raindropDigital.form["metadata[has_physical]"], "0");
  assert.strictEqual(raindropDigital.form["line_items[0][price_data][unit_amount]"], "300");
  assert.strictEqual(raindropDigital.form["line_items[0][price_data][product_data][name]"], "My Favorite Things / To Keep Me Warm: Digital (Album)");
  assert.ok(!raindropDigital.form["shipping_address_collection[allowed_countries][0]"]);

  const artDigital = await post([{ sku: "dg-art-nouveaux", qty: 1 }]);
  assert.strictEqual(artDigital.status, 200, JSON.stringify(artDigital.payload));
  assert.strictEqual(artDigital.form["line_items[0][price_data][unit_amount]"], "450");
  assert.strictEqual(artDigital.form["line_items[0][price_data][product_data][name]"], "art nouveaux: Digital (Album)");

  const artTape = await post([{ sku: "cs-art-nouveaux", qty: 1 }]);
  assert.strictEqual(artTape.status, 200, JSON.stringify(artTape.payload));
  assert.strictEqual(artTape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(artTape.form["line_items[0][price_data][product_data][name]"], "art nouveaux: Cassette");

  const artDisc = await post([{ sku: "cd-art-nouveaux", qty: 1 }]);
  assert.strictEqual(artDisc.status, 200, JSON.stringify(artDisc.payload));
  assert.strictEqual(artDisc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(artDisc.form["line_items[0][price_data][product_data][name]"], "art nouveaux: CD");

  const art2Digital = await post([{ sku: "dg-art-nouveaux-2", qty: 1 }]);
  assert.strictEqual(art2Digital.status, 200, JSON.stringify(art2Digital.payload));
  assert.strictEqual(art2Digital.form["line_items[0][price_data][unit_amount]"], "700");
  assert.strictEqual(art2Digital.form["line_items[0][price_data][product_data][name]"], "art nouveaux 2: Digital (Album)");

  const art2Tape = await post([{ sku: "cs-art-nouveaux-2", qty: 1 }]);
  assert.strictEqual(art2Tape.status, 200, JSON.stringify(art2Tape.payload));
  assert.strictEqual(art2Tape.form["line_items[0][price_data][unit_amount]"], "1200");
  assert.strictEqual(art2Tape.form["line_items[0][price_data][product_data][name]"], "art nouveaux 2: Cassette");

  const art2Disc = await post([{ sku: "cd-art-nouveaux-2", qty: 1 }]);
  assert.strictEqual(art2Disc.status, 200, JSON.stringify(art2Disc.payload));
  assert.strictEqual(art2Disc.form["line_items[0][price_data][unit_amount]"], "1500");
  assert.strictEqual(art2Disc.form["line_items[0][price_data][product_data][name]"], "art nouveaux 2: CD");

  const legacyDigital = await post([{ sku: "dg-neighbourhood-spy", qty: 1 }]);
  assert.strictEqual(legacyDigital.status, 200, JSON.stringify(legacyDigital.payload));
  assert.strictEqual(legacyDigital.form["line_items[0][price_data][unit_amount]"], "450");
  assert.strictEqual(legacyDigital.form["line_items[0][price_data][product_data][name]"], "art nouveaux: Digital (Album)");

  const mostGutterDigital = await post([{ sku: "dg-most-gutter", qty: 1 }]);
  assert.strictEqual(mostGutterDigital.status, 200, JSON.stringify(mostGutterDigital.payload));
  assert.strictEqual(mostGutterDigital.form["line_items[0][price_data][unit_amount]"], "450");

  const modernDigital = await post([{ sku: "dg-modern-sounds", qty: 1 }]);
  assert.strictEqual(modernDigital.status, 200, JSON.stringify(modernDigital.payload));
  assert.strictEqual(modernDigital.form["line_items[0][price_data][unit_amount]"], "600");

  const youDontDigital = await post([{ sku: "dg-you-dont-know-me", qty: 1 }]);
  assert.strictEqual(youDontDigital.status, 200, JSON.stringify(youDontDigital.payload));
  assert.strictEqual(youDontDigital.form["line_items[0][price_data][unit_amount]"], "150");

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
