/**
 * Shared Club Copy commerce catalog (server-side source of truth).
 * Format tiers: digital $8, cassette $20, CD $15, vinyl $45 (CAD).
 * Paid albums, EPs, and j'adore price cassette at $12 and CD at $15 on the release.
 * Vinyl LP on the nine Bandcamp vinyl releases is $35 CAD.
 * Clothing prices = prior × 1.25, rounded up to the next dollar.
 */

const FORMAT = {
  digital: { key: "fmt-digital", label: "Digital download", unitAmount: 800 },
  cassette: { key: "fmt-cassette", label: "Cassette", unitAmount: 2000 },
  cd: { key: "fmt-cd", label: "CD", unitAmount: 1500 },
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
  "dg-classic-jazz",
  "dg-champion-sound",
  "dg-summer-madness",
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
  "cs-you-are-love": {
    name: "You Are (Love): Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-you-are-love": {
    name: "You Are (Love): CD",
    unitAmount: 1500,
    format: "cd",
  },
  "dg-you-are-love": {
    name: "You Are (Love) — Digital (EP)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },
  "dg-tell-me": {
    name: "Tell Me EP: Digital (EP)",
    unitAmount: 499,
    digital: true,
    format: "digital",
  },
  "cs-tell-me": {
    name: "Tell Me EP: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-tell-me": {
    name: "Tell Me EP: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "dg-pitch-black": {
    name: "Pitch Black — Digital (Album)",
    unitAmount: 400,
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
  "dg-modern-sounds": {
    name: "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC: Digital (Album)",
    unitAmount: 600,
    digital: true,
    format: "digital",
  },
  "dg-art-nouveaux-2": {
    name: "art nouveaux 2: Digital (Album)",
    unitAmount: 700,
    digital: true,
    format: "digital",
  },
  "dg-lions-gate": {
    name: "Lions' Gate — Digital (Single)",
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
    unitAmount: 0,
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
    name: "Mr. Mac: Digital (Single)",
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
  "dg-art-nouveaux": {
    name: "art nouveaux: Digital (Album)",
    unitAmount: 450,
    digital: true,
    format: "digital",
  },
  "dg-most-gutter": {
    name: "Most Gutter: Digital (Album)",
    unitAmount: 450,
    digital: true,
    format: "digital",
  },
  "dg-my-favorite-things": {
    name: "My Favorite Things / To Keep Me Warm: Digital (Album)",
    unitAmount: 300,
    digital: true,
    format: "digital",
  },
  "dg-setting-sun": {
    name: "Setting Sun: Digital (Album)",
    unitAmount: 450,
    digital: true,
    format: "digital",
  },
  "dg-time-is": {
    name: "Time Is: Digital (Album)",
    unitAmount: 450,
    digital: true,
    format: "digital",
  },
  "dg-lt-invades-blue-note": {
    name: "LT Invades Blue Note: Tracks From Shades of Blue — Digital (Album)",
    unitAmount: 300,
    digital: true,
    format: "digital",
  },
  "dg-get-me-down": {
    name: "Nia Archives - Get Me Down (Molly's Hazy Jungle Edit) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-so-good": {
    name: "Jhené Aiko - So Good (Archie Bootleg) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-ipod-touch": {
    name: "Ninajirachi - iPod Touch (Archie's Garage Bootleg) — Digital (Single)",
    unitAmount: 0,
    digital: true,
    format: "digital",
  },
  "dg-summer-madness": {
    name: "Summer Madness — Digital (Album)",
    unitAmount: 900,
    digital: true,
    format: "digital",
  },

  // Paid albums: cassette $12, CD $15. Digital prices stay on each release.
  "cs-my-favorite-things": {
    name: "My Favorite Things / To Keep Me Warm: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-my-favorite-things": {
    name: "My Favorite Things / To Keep Me Warm: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-setting-sun": {
    name: "Setting Sun: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-setting-sun": {
    name: "Setting Sun: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-time-is": {
    name: "Time Is: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-time-is": {
    name: "Time Is: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-most-gutter": {
    name: "Most Gutter: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-most-gutter": {
    name: "Most Gutter: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-art-nouveaux": {
    name: "art nouveaux: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-art-nouveaux": {
    name: "art nouveaux: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-art-nouveaux-2": {
    name: "art nouveaux 2: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-art-nouveaux-2": {
    name: "art nouveaux 2: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-modern-sounds": {
    name: "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-modern-sounds": {
    name: "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-lt-invades-blue-note": {
    name: "LT Invades Blue Note: Tracks From Shades of Blue: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-lt-invades-blue-note": {
    name: "LT Invades Blue Note: Tracks From Shades of Blue: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-pitch-black": {
    name: "Pitch Black: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-pitch-black": {
    name: "Pitch Black: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-classic-jazz": {
    name: "Classic Jazz: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-classic-jazz": {
    name: "Classic Jazz: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-summer-madness": {
    name: "Summer Madness: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-summer-madness": {
    name: "Summer Madness: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "cs-j-adore": {
    name: "j'adore: Cassette",
    unitAmount: 1200,
    format: "cassette",
  },
  "cd-j-adore": {
    name: "j'adore: CD",
    unitAmount: 1500,
    format: "cd",
  },
  "lp-classic-jazz": {
    name: "Classic Jazz: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-you-are-love": {
    name: "You Are (Love): Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-summer-madness": {
    name: "Summer Madness: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-j-adore": {
    name: "j'adore: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-tell-me": {
    name: "Tell Me EP: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-pitch-black": {
    name: "Pitch Black: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-lt-invades-blue-note": {
    name: "LT Invades Blue Note: Tracks From Shades of Blue: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-modern-sounds": {
    name: "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
  },
  "lp-art-nouveaux-2": {
    name: "art nouveaux 2: Vinyl LP",
    unitAmount: 3500,
    format: "vinyl",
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

/** Shop merch rates (CAD cents). Merch-only carts ship to Canada and the US. */
const SHIPPING = {
  ca: { label: "Canada — tracked", amount: 800, minDays: 3, maxDays: 7 },
  us: { label: "United States — tracked", amount: 1400, minDays: 5, maxDays: 12 },
};

/**
 * Cassette, CD, and vinyl rates (CAD cents), shipped from Canada.
 * A cart that includes any of those formats uses these rates, even if merch is in the bag.
 */
const MUSIC_SHIPPING = {
  ca: { label: "Canada: tracked", amount: 600, minDays: 3, maxDays: 7 },
  us: { label: "United States: tracked", amount: 900, minDays: 5, maxDays: 12 },
  row: { label: "Rest of world: tracked", amount: 1500, minDays: 7, maxDays: 21 },
};

/** Stripe Checkout shipping countries. CD here is Congo, not the disc format. */
const MUSIC_SHIP_COUNTRIES = [
  "AC", "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ",
  "CA", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CV", "CW", "CY", "CZ",
  "DE", "DJ", "DK", "DM", "DO", "DZ",
  "EC", "EE", "EG", "EH", "ER", "ES", "ET",
  "FI", "FJ", "FK", "FO", "FR",
  "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY",
  "HK", "HN", "HR", "HT", "HU",
  "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IS", "IT",
  "JE", "JM", "JO", "JP",
  "KE", "KG", "KH", "KI", "KM", "KN", "KR", "KW", "KY", "KZ",
  "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY",
  "MA", "MC", "MD", "ME", "MF", "MG", "MK", "ML", "MM", "MN", "MO", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ",
  "NA", "NC", "NE", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ",
  "OM",
  "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PY",
  "QA",
  "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SZ",
  "TA", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ",
  "UA", "UG", "US", "UY", "UZ",
  "VA", "VC", "VE", "VG", "VN", "VU",
  "WF", "WS",
  "XK",
  "YE", "YT",
  "ZA", "ZM", "ZW", "ZZ",
];

function isPhysicalMusic(product) {
  return !!(product && (product.format === "cassette" || product.format === "cd" || product.format === "vinyl"));
}

/** Old Neighbourhood Spy SKUs still sitting in carts or Stripe lookup keys. */
const SKU_ALIASES = {
  "dg-neighbourhood-spy": "dg-art-nouveaux",
  "cs-neighbourhood-spy": "cs-art-nouveaux",
  "cd-neighbourhood-spy": "cd-art-nouveaux",
  "dg-neighbourhood-spy-2": "dg-art-nouveaux-2",
  "cs-neighbourhood-spy-2": "cs-art-nouveaux-2",
  "cd-neighbourhood-spy-2": "cd-art-nouveaux-2",
};

function resolveSku(sku) {
  const key = String(sku || "").toLowerCase();
  return SKU_ALIASES[key] || key;
}

const siteCatalog = require("../data/catalog.json");

/** Site-relative mockup path for a cassette, CD, or vinyl SKU, if the catalogue has one. */
function formatImageForSku(sku) {
  const resolved = resolveSku(sku);
  for (const rel of siteCatalog.releases || []) {
    for (const fmt of Object.values(rel.formats || {})) {
      if (fmt && fmt.sku === resolved && fmt.image) return fmt.image;
    }
  }
  return null;
}

/** Form fields for Checkout Session shipping. musicPhysical selects cassette/CD/vinyl rates. */
function checkoutShippingParams(musicPhysical, currency) {
  const cur = String(currency || "cad").toLowerCase();
  const rates = musicPhysical
    ? [MUSIC_SHIPPING.ca, MUSIC_SHIPPING.us, MUSIC_SHIPPING.row]
    : [SHIPPING.ca, SHIPPING.us];
  const countries = musicPhysical ? MUSIC_SHIP_COUNTRIES : ["CA", "US"];
  const params = {};
  countries.forEach((code, i) => {
    params[`shipping_address_collection[allowed_countries][${i}]`] = code;
  });
  rates.forEach((rate, i) => {
    const p = `shipping_options[${i}][shipping_rate_data]`;
    params[`${p}[type]`] = "fixed_amount";
    params[`${p}[fixed_amount][amount]`] = rate.amount;
    params[`${p}[fixed_amount][currency]`] = cur;
    params[`${p}[display_name]`] = rate.label;
    params[`${p}[delivery_estimate][minimum][unit]`] = "business_day";
    params[`${p}[delivery_estimate][minimum][value]`] = String(rate.minDays);
    params[`${p}[delivery_estimate][maximum][unit]`] = "business_day";
    params[`${p}[delivery_estimate][maximum][value]`] = String(rate.maxDays);
  });
  return params;
}

/**
 * Optional env override: STRIPE_PRICE_<SKU_WITH_UNDERSCORES>=price_xxx
 * e.g. STRIPE_PRICE_DG_ENTER=price_...
 */
function priceIdFromEnv(sku) {
  const key = `STRIPE_PRICE_${String(sku).toUpperCase().replace(/-/g, "_")}`;
  return process.env[key] || null;
}

/** Music formats take Club / Premium % off. Merch, bundles, membership do not. */
const MUSIC_FORMATS = new Set(["digital", "cassette", "cd", "vinyl"]);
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
  MUSIC_SHIPPING,
  MUSIC_SHIP_COUNTRIES,
  isPhysicalMusic,
  isCassetteOrCd: isPhysicalMusic,
  SKU_ALIASES,
  resolveSku,
  formatImageForSku,
  checkoutShippingParams,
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
