/**
 * Shared Club Copy commerce catalog (server-side source of truth).
 * Format tiers: digital $8 · cassette $20 · vinyl $45 (CAD).
 * Clothing prices = prior × 1.25, rounded up to the next dollar.
 */

const FORMAT = {
  digital: { key: "fmt-digital", label: "Digital download", unitAmount: 800 },
  cassette: { key: "fmt-cassette", label: "Cassette", unitAmount: 2000 },
  vinyl: { key: "fmt-vinyl", label: "Vinyl", unitAmount: 4500 },
};

/** Shop quantities live in data/merch.json. Checkout reads them from here. */
const merchCatalog = require("../data/merch.json");

function stockFromShop(sku, fallback) {
  const products = (merchCatalog && merchCatalog.products) || [];
  const found = products.find((p) => p && p.sku === sku);
  if (!found || found.stockQty == null || found.stockQty === "") return fallback;
  const n = Number(found.stockQty);
  return Number.isFinite(n) ? n : fallback;
}

/** SKUs sold on merch.html (must stay in sync with the shop page). */
const MERCH_PAGE_SKUS = [
  "dg-she-spells-doom",
  "dg-classic-jazz",
  "dg-champion-sound",
  "dg-summer-madness",
  "dg-ep1",
  "dg-ep-6",
  "dg-j-adore",
  "sm-slipmat",
  "sm-poly-outer",
  "sm-simple-tee",
  "sm-longsleeve",
  "sm-sleeve-tee",
  "sm-hoodie",
  "sm-crewneck",
  "sm-cap",
  "sm-bikini",
];

/** @type {Record<string, { name: string, unitAmount: number, stock?: number, digital?: boolean, format?: string, bundle?: boolean }>} */
const PRODUCTS = {
  // Apparel (clothing +25% round up)
  "sm-simple-tee": { name: "Micro Tee", unitAmount: 4000, stock: stockFromShop("sm-simple-tee", 80) },
  "sm-globe-tee": { name: "Logo Tee", unitAmount: 4300, stock: 40 },
  "sm-longsleeve": { name: "Long Sleeve", unitAmount: 5300, stock: stockFromShop("sm-longsleeve", 0) },
  "sm-sleeve-tee": { name: "Sleeve Tee", unitAmount: 5500, stock: stockFromShop("sm-sleeve-tee", 0) },
  "sm-hoodie": { name: "Hoodie", unitAmount: 8500, stock: stockFromShop("sm-hoodie", 0) },
  "sm-crewneck": { name: "Crewneck", unitAmount: 7300, stock: stockFromShop("sm-crewneck", 0) },
  "sm-tote": { name: "Canvas Tote", unitAmount: 2400, stock: 50 },
  "sm-mug": { name: "Mug", unitAmount: 1800, stock: 40 },
  "sm-bikini": { name: "Bikini", unitAmount: 6000, stock: stockFromShop("sm-bikini", 0) },
  "sm-cap": { name: "Cap", unitAmount: 4500, stock: stockFromShop("sm-cap", 0) },
  "sm-slipmat": { name: "Slipmat Pair", unitAmount: 2200, stock: stockFromShop("sm-slipmat", 0) },
  "sm-sticker-pack": { name: "Logo Sticker Pack", unitAmount: 800, stock: 100 },
  "sm-poster": { name: "Chrome Logo Poster", unitAmount: 2000, stock: 40 },
  "sm-poly-outer": { name: "Poly Outer", unitAmount: 500, stock: stockFromShop("sm-poly-outer", 0) },
  "sm-pin": { name: "Logo Enamel Pin", unitAmount: 1200, stock: 80 },

  // Music — format-tier amounts
  "dg-j-adore": {
    name: "j'adore — Digital (Single)",
    unitAmount: 300,
    digital: true,
    format: "digital",
  },
  "dg-mixtape": {
    name: "mixtape (instrumental version) — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-thousand-knives": {
    name: "Thousand Knives — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-rose-rouge": {
    name: "Rose Rouge — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "cs-you-are-love": {
    name: "You Are (Love) — Cassette",
    unitAmount: FORMAT.cassette.unitAmount,
    stock: 0,
    format: "cassette",
  },
  "dg-you-are-love": {
    name: "You Are (Love) — Digital (EP)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-tell-me": {
    name: "Tell Me — Digital (EP)",
    unitAmount: 499,
    digital: true,
    format: "digital",
  },
  "dg-pitch-black": {
    name: "Pitch Black — Digital (Album)",
    unitAmount: 400,
    digital: true,
    format: "digital",
  },
  "dg-try-to-love-again": {
    name: "try to love again — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-run-it-back": {
    name: "run it back — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-please-wait": {
    name: "please wait — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-she-spells-doom": {
    name: "She Spells Doom — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-classic-jazz": {
    name: "Classic Jazz — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-champion-sound": {
    name: "Champion Sound — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-three-4-zone": {
    name: "Three 4 Zone — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-high-low": {
    name: "Lenzman, Redeyes - High & Low (Remix) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-shaolin-style": {
    name: "Lavery - Shaolin Style (L.T.'s VIP Mix) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-call-ur-name-girl": {
    name: "call ur name — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-que-sera": {
    name: "Que Sera — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-say-it": {
    name: "say it — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-you-dont-know-me": {
    name: "YOU DON'T KNOW ME — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-doomsday": {
    name: "Doomsday — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-modern-sounds": {
    name: "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC — Digital (Album)",
    unitAmount: 600,
    digital: true,
    format: "digital",
  },
  "dg-missing": {
    name: "Missing — Digital (Album)",
    unitAmount: 450,
    digital: true,
    format: "digital",
  },
  "dg-neighbourhood-spy-2": {
    name: "NEIGHBOURHOOD SPY 2 — Digital (Album)",
    unitAmount: 700,
    digital: true,
    format: "digital",
  },
  "dg-get-u-now": {
    name: "Get-U-Now — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-lions-gate": {
    name: "Lions' Gate — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-the-jamz": {
    name: "The Jamz — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-lifetime": {
    name: "l i f e t i m e — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-links": {
    name: "The Chameleon - Links (L.T.'s VIP Mix) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-artificial-intelligence": {
    name: "Artificial Intelligence — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-a-ap-forever": {
    name: "A$AP FOREVER — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-slims-return": {
    name: "Slims' Return (LT's Jungle Edit) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-st-germain-rose-rouge": {
    name: "St Germain - Rose Rouge (Molly's Hazy Edit: Jorja Smith Version) — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-give-everything": {
    name: "Give Everything — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-were-all-mad-here": {
    name: "All Mad Here — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-wake-up-mr-mac": {
    name: "Wake Up Mr. Mac — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-outta-tha-woods": {
    name: "Outta Tha Woods — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-02-just-cant-take": {
    name: "Just Can't Take — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-send-it": {
    name: "Send It — Digital (Album)",
    unitAmount: 500,
    digital: true,
    format: "digital",
  },
  "dg-lt-invades-blue-note": {
    name: "LT Invades Blue Note: Tracks From Shades of Blue — Digital (Album)",
    unitAmount: 300,
    digital: true,
    format: "digital",
  },
  "dg-why-is-my-heart-so-heavy": {
    name: "Why Is My Heart So Heavy — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-carry-me-home": {
    name: "Anile - Carry Me Home (LT's Bootleg) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-get-me-down": {
    name: "Nia Archives - Get Me Down (Molly's Hazy Jungle Edit) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-for-my-sins": {
    name: "For My Sins — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-so-good": {
    name: "Jhené Aiko - So Good (Archie Bootleg) — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-ipod-touch": {
    name: "Ninajirachi - iPod Touch (Archie's Garage Bootleg) — Digital (Single)",
    unitAmount: 150,
    digital: true,
    format: "digital",
  },
  "dg-summer-madness": {
    name: "Summer Madness — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-ep1": {
    name: "Lakeshore West 23:55 — Digital (EP)",
    unitAmount: 300,
    digital: true,
    format: "digital",
  },
  "dg-ep-6": {
    name: "EP-6 — Digital (EP)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },

  // Membership — Club Copy record club
  // Free — release alerts + catalog (no SKU)
  // Club — $5/yr · 30% off all music
  // Premium — $10+ /yr · 50% off all music + Club Credit
  "club-level": {
    name: "Club Copy Record Club — Club",
    unitAmount: 500,
    digital: true,
    format: "membership",
    level: "club",
    subscription: { interval: "year" },
  },
  "club-premium": {
    name: "Club Copy Record Club — Premium",
    unitAmount: 1000, // minimum; checkout accepts custom amount
    digital: true,
    format: "membership",
    level: "premium",
    // Annual contribution (variable amount) — not a fixed subscription price
    flexibleAmount: true,
    minAmountCents: 1000,
  },
  // Legacy alias
  "club-join": {
    name: "Club Copy Record Club — Premium",
    unitAmount: 1000,
    digital: true,
    format: "membership",
    level: "premium",
    flexibleAmount: true,
    minAmountCents: 1000,
  },

};

/** Flat shipping rates (CAD cents). Ships CA + US only. */
const SHIPPING = {
  ca: { label: "Canada — tracked", amount: 800 },
  us: { label: "United States — tracked", amount: 1400 },
};

/**
 * Optional env override: STRIPE_PRICE_<SKU_WITH_UNDERSCORES>=price_xxx
 * e.g. STRIPE_PRICE_DG_ENTER=price_...
 */
function priceIdFromEnv(sku) {
  const key = `STRIPE_PRICE_${String(sku).toUpperCase().replace(/-/g, "_")}`;
  return process.env[key] || null;
}

/** Music formats take Club / Premium % off. Merch, bundles, membership do not. */
const MUSIC_FORMATS = new Set(["digital", "cassette", "vinyl"]);
const MUSIC_DISCOUNT = { club: 0.3, premium: 0.5 };

function isMusicProduct(product) {
  return !!(product && MUSIC_FORMATS.has(product.format));
}

function musicDiscountRate(level) {
  return MUSIC_DISCOUNT[level] || 0;
}

/** Club 30% / Premium 50% off music, in cents. */
function musicMemberUnitAmount(unitAmount, level) {
  const n = Math.round(Number(unitAmount) || 0);
  const rate = musicDiscountRate(level);
  if (!rate || n <= 0) return n;
  return Math.max(1, Math.round(n * (1 - rate)));
}

/** @deprecated use musicMemberUnitAmount(unitAmount, level) */
function memberDigitalUnitAmount(unitAmount, level) {
  return musicMemberUnitAmount(unitAmount, level || "club");
}

function isMemberPricedDigital(product) {
  return isMusicProduct(product);
}

/**
 * Edits, remixes, refixes, VIP mixes and bootlegs are given away.
 * Original productions stay priced.
 */
function isFreeDownloadTitle(title) {
  return /\b(?:edits?|remix(?:es)?|refix(?:es)?|bootlegs?|vip mix(?:es)?)\b/i.test(
    String(title || "")
  );
}

module.exports = {
  FORMAT,
  PRODUCTS,
  MERCH_PAGE_SKUS,
  SHIPPING,
  priceIdFromEnv,
  MUSIC_FORMATS,
  MUSIC_DISCOUNT,
  isMusicProduct,
  musicDiscountRate,
  musicMemberUnitAmount,
  memberDigitalUnitAmount,
  isMemberPricedDigital,
  isFreeDownloadTitle,
  MEMBERSHIP: {
    free: {
      id: "free",
      label: "Free",
      priceLabel: "$0",
      blurb: "Get the letters — release alerts, catalog access, first listens.",
      layer: "catalog",
    },
    club: {
      id: "club",
      sku: "club-level",
      label: "Club",
      priceLabel: "$5/yr",
      blurb: "30% off all music — digital, cassette, vinyl.",
      layer: "digital",
    },
    premium: {
      id: "premium",
      sku: "club-premium",
      label: "Premium",
      priceLabel: "From $10/yr",
      blurb:
        "50% off all music, plus Club Credit toward cassettes you choose.",
      minAmountCents: 1000,
      creditMultMin: 2.5,
      creditMultMax: 5.0,
      layer: "physical",
    },
  },
};
