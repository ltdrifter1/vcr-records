const assert = require("assert");
const bc = require("../lib/bandcamp");

const html =
  '<div data-tralbum="{&quot;trackinfo&quot;:[{&quot;id&quot;:1,&quot;track_id&quot;:1,&quot;title&quot;:&quot;DESIRE&quot;,&quot;file&quot;:{&quot;mp3-128&quot;:&quot;//t4.bcbits.com/stream/abc/mp3-128/1&quot;}}]}"></div>';

const tralbum = bc.parseTralbum(html);
assert.ok(tralbum);
assert.strictEqual(tralbum.trackinfo[0].title, "DESIRE");

const abs = bc.absoluteUrl("//t4.bcbits.com/stream/abc/mp3-128/1");
assert.strictEqual(abs, "https://t4.bcbits.com/stream/abc/mp3-128/1");
assert.ok(bc.streamAllowed(abs));
assert.ok(bc.streamAllowed("//t4.bcbits.com/stream/abc/mp3-128/1"));
assert.ok(!bc.streamAllowed("https://evil.example/x.mp3"));
assert.strictEqual(
  bc.publicPage({ bandcampUrl: "https://forsberg.bandcamp.com/track/a-ap-forever" }),
  "https://forsberg.bandcamp.com/track/a-ap-forever"
);
assert.strictEqual(bc.publicPage({ bandcampUrl: "http://forsberg.bandcamp.com/track/x" }), null);
assert.strictEqual(bc.publicPage({ bandcampUrl: "https://evil.example/track/x" }), null);
assert.strictEqual(bc.publicPage({}), null);
assert.strictEqual(bc.isClientChallenge("<html><title>Client Challenge</title></html>"), true);
assert.strictEqual(bc.isClientChallenge("<html><title>Client Challenge</title>" + "x".repeat(9000) + "</html>"), false);
assert.strictEqual(bc.isClientChallenge("<html><title>A real release</title></html>"), false);

const picked = bc.pickStream(tralbum, { title: "Desire" });
assert.ok(picked);
assert.strictEqual(picked.src, abs);

const href = bc.findDiscographyHref(
  '<a href="/album/need-u"></a><a href="/track/desire"></a>',
  "Need U"
);
assert.strictEqual(href, "/album/need-u");

const desireHref = bc.findDiscographyHref('<a href="/track/desire"></a>', "DESIRE");
assert.strictEqual(desireHref, "/track/desire");

const gorillaHtml =
  '<div data-tralbum="{&quot;trackinfo&quot;:[{&quot;id&quot;:3833459465,&quot;track_id&quot;:3833459465,&quot;title&quot;:&quot;Little Simz - Gorilla (Molly\'s Hazy Edit)&quot;,&quot;file&quot;:{&quot;mp3-128&quot;:&quot;//t4.bcbits.com/stream/gor/mp3-128/1&quot;}}]}"></div>';
const gorillaTr = bc.parseTralbum(gorillaHtml);
const gorillaCue = bc.pickStream(gorillaTr, { title: "Gorilla (Molly’s Hazy Edit)" });
assert.ok(gorillaCue);
assert.ok(/\/gor\//.test(gorillaCue.src));

const mixHtml =
  '<div data-tralbum="{&quot;trackinfo&quot;:[{&quot;id&quot;:1,&quot;track_num&quot;:1,&quot;title&quot;:&quot;intro&quot;,&quot;file&quot;:{&quot;mp3-128&quot;:&quot;//t4.bcbits.com/stream/a/mp3-128/1&quot;}},{&quot;id&quot;:2666317723,&quot;track_num&quot;:2,&quot;title&quot;:&quot;soul bounce&quot;,&quot;file&quot;:{&quot;mp3-128&quot;:&quot;//t4.bcbits.com/stream/b/mp3-128/2&quot;}}]}"></div>';
const mixTr = bc.parseTralbum(mixHtml);
const mixByNum = bc.pickStream(mixTr, { title: "weekend girl", trackNum: 2 });
assert.ok(mixByNum);
assert.strictEqual(mixByNum.title, "soul bounce");

const catalog = require("../data/catalog.json");
const products = require("../lib/catalog").PRODUCTS;
assert.ok(!catalog.releases.some((r) => r.id === "gorilla" || r.id === "m-a-s-s-i-v-e"));
assert.ok(!catalog.releases.some((r) => r.artistId === "molly-haze" || r.artist === "Molly Haze"));
assert.ok(!products["dg-gorilla"]);
assert.ok(!products["dg-cherry-coloured-funk"]);
assert.ok(!catalog.releases.some((r) => r.id === "anything-you-can-do" || r.catalogue === "CC019"));
assert.ok(!products["dg-anything-you-can-do"]);
assert.ok(!catalog.releases.some((r) => r.id === "if-ya-want" || r.catalogue === "CC021"));
assert.ok(!products["dg-if-ya-want"]);
assert.ok(!catalog.releases.some((r) => ["CC023", "CC024", "CC026", "CC027", "CC028"].includes(r.catalogue)));
assert.ok(!catalog.releases.some((r) => r.id === "l-t-drifta"));
assert.ok(!catalog.releases.some((r) => r.id === "freed-from" || r.id === "call-anytime" || r.catalogue === "CC029"));
assert.ok(!products["dg-freed-from"]);
assert.ok(!products["dg-call-anytime"]);
assert.ok(!catalog.releases.some((r) => r.id === "i-give-everything" || r.catalogue === "CC022"));
assert.ok(!products["dg-i-give-everything"]);
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "lt-drifta").map((r) => r.id).sort(),
  ["02-just-cant-take", "artificial-intelligence", "carry-me-home", "champion-sound", "classic-jazz", "ep1", "for-my-sins", "get-me-down", "high-low", "lazy-dub", "links", "lt-invades-blue-note", "send-it", "shaolin-style", "slims-return", "summer-madness", "three-4-zone", "why-is-my-heart-so-heavy"]
);
assert.deepStrictEqual(
  ["get-me-down", "three-4-zone"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artist, r.released, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC020", "Nia Archives - Get Me Down (Molly's Hazy Jungle Edit)", "LT Drifta", "2026-10-19", "dg-get-me-down", "https://ltdrifta.bandcamp.com/track/nia-archives-get-me-down-mollys-hazy-jungle-edit", "gmd-01", 324, 2636373644, 0],
    ["CC014", "Three 4 Zone", "LT Drifta", "2026-10-18", "dg-three-4-zone", "https://ltdrifta.bandcamp.com/track/three-4-zone", "t4z-01", 401, 3048030883, 150],
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "whats-luv" || r.id === "everyday" || r.catalogue === "CC033" || r.catalogue === "CC025"));
assert.ok(!products["dg-whats-luv"]);
assert.ok(!products["dg-everyday"]);
assert.deepStrictEqual(
  ["high-low", "lifetime", "shaolin-style", "links"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.kind, r.released, r.page, r.previewTrackId, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC037", "Lenzman, Redeyes - High & Low (Remix)", "lt-drifta", "Single", "2026-10-25", "/high-low", "hl-01", 0, "dg-high-low", "https://ltdrifta.bandcamp.com/track/lenzman-redeyes-high-low-remix", "hl-01", 267, 1473938968, 0],
    ["CC032", "l i f e t i m e", "forsberg", "Single", "2026-10-24", "/lifetime", "lft-01", 1.5, "dg-lifetime", "https://forsberg.bandcamp.com/track/l-i-f-e-t-i-m-e", "lft-01", 288, 2823529420, 150],
    ["CC034", "Lavery - Shaolin Style (L.T.'s VIP Mix)", "lt-drifta", "Single", "2026-10-24", "/shaolin-style", "sha-01", 0, "dg-shaolin-style", "https://ltdrifta.bandcamp.com/track/lavery-shaolin-style-l-t-s-vip-mix", "sha-01", 278, 717888588, 0],
    ["CC031", "The Chameleon - Links (L.T.'s VIP Mix)", "lt-drifta", "Single", "2026-10-23", "/links", "lnk-01", 0, "dg-links", "https://ltdrifta.bandcamp.com/track/the-chameleon-links-l-t-s-vip-mix", "lnk-01", 297, 414441591, 0],
  ]
);

const tellMe = catalog.releases.find((r) => r.id === "tell-me");
assert.ok(tellMe);
assert.strictEqual(tellMe.artist, "Riscape");
assert.strictEqual(tellMe.artistId, "riscape");
assert.strictEqual(tellMe.catalogue, "CC009");
assert.strictEqual(tellMe.title, "Tell Me");
assert.strictEqual(tellMe.kind, "EP");
assert.strictEqual(tellMe.released, "2026-10-10");
assert.strictEqual(tellMe.page, "/tell-me");
assert.strictEqual(tellMe.previewTrackId, "tm-01");
assert.strictEqual(tellMe.formats.digital.sku, "dg-tell-me");
assert.strictEqual(tellMe.formats.digital.price, 4.99);
assert.ok(/riscape\.bandcamp\.com\/album\/tell-me-ep/.test(tellMe.bandcampUrl));
assert.deepStrictEqual(
  tellMe.tracks.map((t) => [t.title, t.duration, t.bandcampTrackId]),
  [
    ["My Whole Life", 125, 682747105],
    ["Tell Me Something", 112, 2146358393],
    ["Tell Me Nothing", 239, 3789541219],
  ]
);
assert.strictEqual(products["dg-tell-me"].unitAmount, 499);
assert.strictEqual(bc.pickCueTrack(tellMe).id, "tm-01");

const yal = catalog.releases.find((r) => r.id === "you-are-love");
assert.ok(yal);
assert.strictEqual(yal.status, "Available");
assert.strictEqual(yal.previewTrackId, "yal-01");
assert.ok(/riscape\.bandcamp\.com/.test(yal.bandcampUrl));
assert.strictEqual(yal.formats.digital.sku, "dg-you-are-love");
assert.strictEqual(yal.formats.cassette.stock, 0);
assert.strictEqual(bc.pickCueTrack(yal).id, "yal-01");
assert.strictEqual(bc.pickCueTrack(yal, "yal-02").id, "yal-02");
assert.strictEqual(yal.tracks[3].title, "Days Like This");
assert.strictEqual(yal.tracks[3].bandcampTrackId, 1221909968);

const forsberg = catalog.artists.find((a) => a.id === "forsberg");
assert.ok(forsberg);
assert.strictEqual(forsberg.name, "Forsberg");
assert.strictEqual(forsberg.slug, "/artists/forsberg");
const pleaseWait = catalog.releases.find((r) => r.id === "please-wait");
assert.ok(pleaseWait);
assert.strictEqual(pleaseWait.artist, "Forsberg");
assert.strictEqual(pleaseWait.artistId, "forsberg");
assert.strictEqual(pleaseWait.catalogue, "CC010");
assert.strictEqual(pleaseWait.title, "please wait");
assert.strictEqual(pleaseWait.kind, "Single");
assert.strictEqual(pleaseWait.released, "2026-10-17");
assert.strictEqual(pleaseWait.page, "/please-wait");
assert.strictEqual(pleaseWait.previewTrackId, "pw-01");
assert.strictEqual(pleaseWait.formats.digital.sku, "dg-please-wait");
assert.strictEqual(pleaseWait.formats.digital.price, 1.5);
assert.ok(/forsberg\.bandcamp\.com\/track\/please-wait/.test(pleaseWait.bandcampUrl));
assert.deepStrictEqual(
  pleaseWait.tracks.map((t) => [t.title, t.duration, t.bandcampTrackId]),
  [["please wait", 330, 1737504659]]
);
assert.strictEqual(products["dg-please-wait"].unitAmount, 150);
assert.strictEqual(bc.pickCueTrack(pleaseWait).id, "pw-01");
const jadore = catalog.releases.find((r) => r.id === "j-adore");
assert.strictEqual(jadore.artist, "Forsberg");
assert.strictEqual(jadore.artistId, "forsberg");
assert.strictEqual(jadore.title, "j'adore");
assert.strictEqual(jadore.bandcampUrl, "https://forsberg.bandcamp.com/album/jadore");
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "forsberg").map((r) => r.id),
  [
    "que-sera",
    "a-ap-forever",
    "lifetime",
    "pitch-black",
    "try-to-love-again",
    "run-it-back",
    "please-wait",
    "j-adore",
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "safe-as" || r.catalogue === "CC018"));
assert.ok(!products["dg-safe-as"]);
assert.ok(!catalog.releases.some((r) => r.id === "outta-this-mess" || r.catalogue === "CC016"));
assert.ok(!products["dg-outta-this-mess"]);
assert.ok(!catalog.releases.some((r) => r.id === "deeper" || r.catalogue === "CC017"));
assert.ok(!products["dg-deeper"]);
assert.ok(!catalog.releases.some((r) => r.id === "rose-rouge-edit" || r.catalogue === "CC015"));
assert.ok(!products["dg-rose-rouge-edit"]);

const pitchBlack = catalog.releases.find((r) => r.id === "pitch-black");
assert.ok(pitchBlack);
assert.strictEqual(pitchBlack.catalogue, "CC013");
assert.strictEqual(pitchBlack.title, "Pitch Black");
assert.strictEqual(pitchBlack.kind, "Album");
assert.strictEqual(pitchBlack.released, "2026-10-18");
assert.strictEqual(pitchBlack.page, "/pitch-black");
assert.strictEqual(pitchBlack.previewTrackId, "pb-01");
assert.strictEqual(pitchBlack.formats.digital.sku, "dg-pitch-black");
assert.strictEqual(pitchBlack.formats.digital.price, 4);
assert.strictEqual(pitchBlack.bandcampUrl, "https://forsberg.bandcamp.com/album/pitch-black");
assert.deepStrictEqual(
  pitchBlack.tracks.map((t) => [t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    ["pb-01", "Neighbourhood Spy", 185, 3106180149],
    ["pb-02", "Primo", 134, 440450174],
    ["pb-03", "Pitch Black", 360, 2277520901],
  ]
);
assert.strictEqual(products["dg-pitch-black"].unitAmount, 400);
assert.strictEqual(bc.pickCueTrack(pitchBlack).id, "pb-01");
assert.strictEqual(bc.pickCueTrack(pitchBlack, "pb-03").id, "pb-03");

const tryToLoveAgain = catalog.releases.find((r) => r.id === "try-to-love-again");
assert.ok(tryToLoveAgain);
assert.strictEqual(tryToLoveAgain.catalogue, "CC012");
assert.strictEqual(tryToLoveAgain.title, "try to love again");
assert.strictEqual(tryToLoveAgain.kind, "Single");
assert.strictEqual(tryToLoveAgain.released, "2026-10-18");
assert.strictEqual(tryToLoveAgain.page, "/try-to-love-again");
assert.strictEqual(tryToLoveAgain.previewTrackId, "ttla-01");
assert.strictEqual(tryToLoveAgain.formats.digital.sku, "dg-try-to-love-again");
assert.strictEqual(tryToLoveAgain.formats.digital.price, 1.5);
assert.strictEqual(tryToLoveAgain.bandcampUrl, "https://forsberg.bandcamp.com/track/try-to-love-again");
assert.deepStrictEqual(
  tryToLoveAgain.tracks.map((t) => [t.id, t.title, t.duration, t.bandcampTrackId]),
  [["ttla-01", "try to love again", 360, 898873433]]
);
assert.strictEqual(products["dg-try-to-love-again"].unitAmount, 150);
assert.strictEqual(bc.pickCueTrack(tryToLoveAgain).id, "ttla-01");

const runItBack = catalog.releases.find((r) => r.id === "run-it-back");
assert.ok(runItBack);
assert.strictEqual(runItBack.artist, "Forsberg");
assert.strictEqual(runItBack.artistId, "forsberg");
assert.strictEqual(runItBack.catalogue, "CC011");
assert.strictEqual(runItBack.title, "run it back");
assert.strictEqual(runItBack.kind, "Single");
assert.strictEqual(runItBack.released, "2026-10-18");
assert.strictEqual(runItBack.page, "/run-it-back");
assert.strictEqual(runItBack.previewTrackId, "rib-01");
assert.strictEqual(runItBack.formats.digital.sku, "dg-run-it-back");
assert.strictEqual(runItBack.formats.digital.price, 1.5);
assert.strictEqual(runItBack.bandcampUrl, "https://forsberg.bandcamp.com/track/run-it-back");
assert.deepStrictEqual(
  runItBack.tracks.map((t) => [t.id, t.title, t.duration, t.bandcampTrackId]),
  [["rib-01", "run it back", 150, 2830265795]]
);
assert.strictEqual(products["dg-run-it-back"].unitAmount, 150);
assert.strictEqual(bc.pickCueTrack(runItBack).id, "rib-01");

const three4Zone = catalog.releases.find((r) => r.id === "three-4-zone");
assert.ok(three4Zone);
assert.strictEqual(three4Zone.artist, "LT Drifta");
assert.strictEqual(three4Zone.artistId, "lt-drifta");
assert.strictEqual(three4Zone.catalogue, "CC014");
assert.strictEqual(three4Zone.title, "Three 4 Zone");
assert.strictEqual(three4Zone.kind, "Single");
assert.strictEqual(three4Zone.released, "2026-10-18");
assert.strictEqual(three4Zone.page, "/three-4-zone");
assert.strictEqual(three4Zone.previewTrackId, "t4z-01");
assert.strictEqual(three4Zone.formats.digital.sku, "dg-three-4-zone");
assert.strictEqual(three4Zone.formats.digital.price, 1.5);
assert.strictEqual(three4Zone.bandcampUrl, "https://ltdrifta.bandcamp.com/track/three-4-zone");
assert.deepStrictEqual(
  three4Zone.tracks.map((t) => [t.id, t.title, t.duration, t.bandcampTrackId]),
  [["t4z-01", "Three 4 Zone", 401, 3048030883]]
);
assert.strictEqual(products["dg-three-4-zone"].unitAmount, 150);
assert.strictEqual(bc.pickCueTrack(three4Zone).id, "t4z-01");

const { isFreeDownloadTitle } = require("../lib/catalog");
assert.strictEqual(
  bc.freeDownloadUrl({ freeDownloadPage: "https://bandcamp.com/download?id=1&type=track" }),
  "https://bandcamp.com/download?id=1&type=track"
);
assert.strictEqual(bc.freeDownloadUrl({ freeDownloadPage: "https://evil.example/x" }), null);
assert.strictEqual(bc.freeDownloadUrl({}), null);

for (const rel of catalog.releases) {
  const digital = rel.formats && rel.formats.digital;
  if (!digital) continue;
  // Bandcamp name-your-price at $0 stays free. A bootleg title is not enough
  // once Bandcamp sets a minimum (iPod Touch, So Good, the Archie Rose Rouge edit, Que Sera).
  const pricedDespiteTitle = rel.id === "ipod-touch" || rel.id === "so-good" || rel.id === "st-germain-rose-rouge" || rel.id === "que-sera";
  if ((isFreeDownloadTitle(rel.title) && !pricedDespiteTitle) || digital.free) {
    assert.strictEqual(digital.price, 0, rel.title);
    assert.strictEqual(digital.free, true, rel.title);
    assert.strictEqual(products[digital.sku].unitAmount, 0, rel.title);
  } else {
    assert.ok(digital.price > 0, rel.title);
    assert.ok(!digital.free, rel.title);
    assert.ok(products[digital.sku].unitAmount > 0, rel.title);
  }
}

assert.deepStrictEqual(
  ["ipod-touch", "so-good", "for-my-sins"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC040", "Ninajirachi - iPod Touch (Archie's Garage Bootleg)", "archie", "2026-11-09", "/ipod-touch", 1.5, "dg-ipod-touch", "https://archie4ever.bandcamp.com/track/ninajirachi-ipod-touch-archies-garage-bootleg", "ipt-01", 232, 3733824340, 150],
    ["CC039", "Jhené Aiko - So Good (Archie Bootleg)", "archie", "2026-11-09", "/so-good", 1.5, "dg-so-good", "https://archie4ever.bandcamp.com/track/jhen-aiko-so-good-archie-bootleg", "sgd-01", 218, 2796235860, 150],
    ["CC038", "For My Sins", "lt-drifta", "2026-10-25", "/for-my-sins", 1.5, "dg-for-my-sins", "https://ltdrifta.bandcamp.com/track/for-my-sins", "fms-01", 240, 3491237466, 150],
  ]
);

assert.ok(!catalog.releases.some((r) => r.id === "renegade-snares" || r.catalogue === "CC030"));
assert.ok(!products["dg-renegade-snares"]);
assert.deepStrictEqual(
  ["artificial-intelligence", "a-ap-forever", "slims-return"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC043", "Artificial Intelligence", "lt-drifta", "2026-10-30", "/artificial-intelligence", 1.5, "dg-artificial-intelligence", "https://ltdrifta.bandcamp.com/track/artificial-intelligence", "ari-01", 243, 1927802715, 150],
    ["CC042", "A$AP FOREVER", "forsberg", "2026-10-30", "/a-ap-forever", 0, "dg-a-ap-forever", "https://forsberg.bandcamp.com/track/a-ap-forever", "aaf-01", 232, 2534897252, 0],
    ["CC041", "Slims' Return (LT's Jungle Edit)", "lt-drifta", "2026-10-29", "/slims-return", 0, "dg-slims-return", "https://ltdrifta.bandcamp.com/track/slims-return-lts-jungle-edit", "slr-01", 268, 1601527236, 0],
  ]
);
const classicJazz = catalog.releases.find((r) => r.id === "classic-jazz");
assert.deepStrictEqual(
  classicJazz.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "cjz-01", "Naima", 280, 1160879306],
    [2, "cjz-02", "My One and Only Love", 335, 1354942851],
    [3, "cjz-03", "Sentimental Mood", 313, 968788690],
    [4, "cjz-04", "Four", 232, 3543321373],
    [5, "cjz-05", "Colors of You", 249, 2495793093],
    [6, "cjz-07", "Variations In Fall", 305, 2845806792],
    [7, "cjz-06", "Taste Honey", 254, 1897886972],
  ]
);
const champion = catalog.releases.find((r) => r.id === "champion-sound");
assert.strictEqual(champion.released, "2025-12-15");
assert.strictEqual(catalog.releases.find((r) => r.id === "j-adore").formats.digital.price, 3);
assert.strictEqual(products["dg-j-adore"].unitAmount, 300);

const lakeshore = catalog.releases.find((r) => r.id === "ep1");
assert.ok(!lakeshore.bandcampUrl);
assert.deepStrictEqual(
  ["st-germain-rose-rouge", "give-everything", "were-all-mad-here", "02-just-cant-take", "wake-up-mr-mac", "lt-invades-blue-note", "outta-tha-woods", "why-is-my-heart-so-heavy", "carry-me-home"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.kind, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC053", "St Germain - Rose Rouge (Molly's Hazy Edit: Jorja Smith Version)", "archie", "Single", "2026-11-10", "/st-germain-rose-rouge", 1.5, "dg-st-germain-rose-rouge", "https://archie4ever.bandcamp.com/track/st-germain-rose-rouge-mollys-hazy-edit-jorja-smith-version", "srr-01", 237, 3125623343, 150],
    ["CC052", "Give Everything", "archie", "Single", "2026-11-09", "/give-everything", 1.5, "dg-give-everything", "https://archie4ever.bandcamp.com/track/give-everything", "gev-01", 222, 2354268309, 150],
    ["CC051", "All Mad Here", "archie", "Single", "2026-11-09", "/were-all-mad-here", 1.5, "dg-were-all-mad-here", "https://archie4ever.bandcamp.com/track/all-mad-here", "wamh-01", 282, 63309943, 150],
    ["CC050", "Just Can't Take", "lt-drifta", "Single", "2026-11-09", "/02-just-cant-take", 1.5, "dg-02-just-cant-take", "https://ltdrifta.bandcamp.com/track/just-cant-take", "jct-01", 209, 1699937414, 150],
    ["CC049", "Wake Up Mr. Mac", "archie", "Single", "2026-11-06", "/wake-up-mr-mac", 1.5, "dg-wake-up-mr-mac", "https://archie4ever.bandcamp.com/track/wake-up-mr-mac", "wum-01", 188, 4002056174, 150],
    ["CC048", "LT Invades Blue Note: Tracks From Shades of Blue", "lt-drifta", "Album", "2026-11-06", "/lt-invades-blue-note", 3, "dg-lt-invades-blue-note", "https://ltdrifta.bandcamp.com/album/lt-invades-blue-note-tracks-from-shades-of-blue", "lbn-01", 292, 108853771, 300],
    ["CC047", "Outta Tha Woods", "archie", "Single", "2026-11-09", "/outta-tha-woods", 1.5, "dg-outta-tha-woods", "https://archie4ever.bandcamp.com/track/outta-tha-woods", "otw-01", 286, 1458289628, 150],
    ["CC046", "Why Is My Heart So Heavy", "lt-drifta", "Single", "2026-11-03", "/why-is-my-heart-so-heavy", 1.5, "dg-why-is-my-heart-so-heavy", "https://ltdrifta.bandcamp.com/track/why-is-my-heart-so-heavy", "wih-01", 257, 2291011584, 150],
    ["CC045", "Anile - Carry Me Home (LT's Bootleg)", "lt-drifta", "Single", "2026-10-31", "/carry-me-home", 0, "dg-carry-me-home", "https://ltdrifta.bandcamp.com/track/anile-carry-me-home-lts-bootleg", "cmh-01", 243, 2056516668, 0],
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "skin-to-skin" || r.catalogue === "CC044"));
assert.ok(!catalog.releases.some((r) => r.id === "dont-cry" || r.catalogue === "CC036"));
assert.ok(!catalog.releases.some((r) => r.id === "some-kinda-heaven" || r.catalogue === "CC035"));
assert.ok(!products["dg-skin-to-skin"]);
assert.ok(!products["dg-dont-cry"]);
assert.ok(!products["dg-some-kinda-heaven"]);
const madHere = catalog.releases.find((r) => r.id === "were-all-mad-here");
assert.deepStrictEqual(
  [madHere.catalogue, madHere.title, madHere.artistId, madHere.kind, madHere.genre, madHere.released, madHere.page, madHere.formats.digital.price, madHere.formats.digital.sku, madHere.bandcampUrl, madHere.tracks[0].id, madHere.tracks[0].duration, madHere.tracks[0].bandcampTrackId, products[madHere.formats.digital.sku].unitAmount],
  ["CC051", "All Mad Here", "archie", "Single", "UK Garage", "2026-11-09", "/were-all-mad-here", 1.5, "dg-were-all-mad-here", "https://archie4ever.bandcamp.com/track/all-mad-here", "wamh-01", 282, 63309943, 150]
);
assert.ok(!catalog.releases.some((r) => r.catalogue === "CC054"));
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "archie").map((r) => r.id),
  ["missing", "say-it", "the-jamz", "call-ur-name-girl", "get-u-now", "st-germain-rose-rouge", "give-everything", "were-all-mad-here", "wake-up-mr-mac", "outta-tha-woods", "ipod-touch", "so-good"]
);
assert.ok(!catalog.releases.some((r) => r.id === "w-h-a-t-s-l-u-v" || r.catalogue === "CC055"));
assert.ok(!products["dg-w-h-a-t-s-l-u-v"]);
assert.ok(!catalog.releases.some((r) => r.catalogue === "CC057"));
assert.ok(!catalog.releases.some((r) => r.id === "get-u-now-album" || r.catalogue === "CC060"));
assert.ok(!products["dg-get-u-now-album"]);
const callUrName = catalog.releases.find((r) => r.id === "call-ur-name-girl");
assert.deepStrictEqual(
  [callUrName.catalogue, callUrName.title, callUrName.artistId, callUrName.kind, callUrName.genre, callUrName.released, callUrName.page, callUrName.formats.digital.price, callUrName.formats.digital.sku, callUrName.bandcampUrl, callUrName.tracks[0].id, callUrName.tracks[0].duration, callUrName.tracks[0].bandcampTrackId, products[callUrName.formats.digital.sku].unitAmount],
  ["CC058", "call ur name", "archie", "Single", "UK Garage", "2026-11-13", "/call-ur-name-girl", 1.5, "dg-call-ur-name-girl", "https://archie4ever.bandcamp.com/track/call-ur-name-2", "cun-01", 219, 2583621297, 150]
);
const queSera = catalog.releases.find((r) => r.id === "que-sera");
assert.deepStrictEqual(
  [queSera.catalogue, queSera.title, queSera.artistId, queSera.kind, queSera.genre, queSera.released, queSera.page, queSera.formats.digital.price, queSera.formats.digital.sku, queSera.bandcampUrl, queSera.tracks[0].id, queSera.tracks[0].duration, queSera.tracks[0].bandcampTrackId, products[queSera.formats.digital.sku].unitAmount],
  ["CC062", "Que Sera", "forsberg", "Single", "House", "2026-11-25", "/que-sera", 1.5, "dg-que-sera", "https://forsberg.bandcamp.com/track/que-sera", "qsr-01", 245, 771604924, 150]
);
assert.ok(!catalog.releases.some((r) => r.id === "b-o-t-a" || r.catalogue === "CC063"));
assert.ok(!products["dg-b-o-t-a"]);
const sayIt = catalog.releases.find((r) => r.id === "say-it");
assert.deepStrictEqual(
  [sayIt.catalogue, sayIt.title, sayIt.artistId, sayIt.kind, sayIt.genre, sayIt.released, sayIt.page, sayIt.formats.digital.price, sayIt.formats.digital.sku, sayIt.bandcampUrl, sayIt.tracks[0].id, sayIt.tracks[0].duration, sayIt.tracks[0].bandcampTrackId, products[sayIt.formats.digital.sku].unitAmount],
  ["CC065", "say it", "archie", "Single", "UK Garage", "2026-11-26", "/say-it", 1.5, "dg-say-it", "https://archie4ever.bandcamp.com/track/say-it-2", "say-01", 257, 2118311274, 150]
);
const getUNow = catalog.releases.find((r) => r.id === "get-u-now");
assert.deepStrictEqual(
  [getUNow.catalogue, getUNow.title, getUNow.artistId, getUNow.kind, getUNow.genre, getUNow.released, getUNow.page, getUNow.formats.digital.price, getUNow.formats.digital.sku, getUNow.bandcampUrl, getUNow.tracks[0].id, getUNow.tracks[0].duration, getUNow.tracks[0].bandcampTrackId, products[getUNow.formats.digital.sku].unitAmount],
  ["CC064", "Get-U-Now", "archie", "Single", "UK Garage", "2026-11-13", "/get-u-now", 1.5, "dg-get-u-now", "https://archie4ever.bandcamp.com/track/get-u-now", "gun-01", 398, 2370203316, 150]
);
const lionsGate = catalog.releases.find((r) => r.id === "lions-gate");
assert.deepStrictEqual(
  [lionsGate.catalogue, lionsGate.title, lionsGate.artistId, lionsGate.kind, lionsGate.genre, lionsGate.released, lionsGate.page, lionsGate.formats.digital.price, lionsGate.formats.digital.sku, lionsGate.bandcampUrl, lionsGate.tracks[0].id, lionsGate.tracks[0].duration, lionsGate.tracks[0].bandcampTrackId, products[lionsGate.formats.digital.sku].unitAmount],
  ["CC061", "Lions' Gate", "dw", "Single", "Downtempo", "2026-11-14", "/lions-gate", 1.5, "dg-lions-gate", "https://dw1990.bandcamp.com/track/lions-gate", "lgt-01", 189, 3483021454, 150]
);
const theJamz = catalog.releases.find((r) => r.id === "the-jamz");
assert.deepStrictEqual(
  [theJamz.catalogue, theJamz.title, theJamz.artistId, theJamz.kind, theJamz.genre, theJamz.released, theJamz.page, theJamz.formats.digital.price, theJamz.formats.digital.sku, theJamz.bandcampUrl, theJamz.tracks[0].id, theJamz.tracks[0].duration, theJamz.tracks[0].bandcampTrackId, products[theJamz.formats.digital.sku].unitAmount],
  ["CC059", "The Jamz", "archie", "Single", "UK Garage", "2026-11-13", "/the-jamz", 1.5, "dg-the-jamz", "https://archie4ever.bandcamp.com/track/the-jamz", "jam-01", 395, 970818772, 150]
);
assert.ok(!catalog.releases.some((r) => r.id === "shades-of-blue" || r.catalogue === "CC056"));
assert.ok(!products["dg-shades-of-blue"]);
const blueNote = catalog.releases.find((r) => r.id === "lt-invades-blue-note");
assert.deepStrictEqual(
  blueNote.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "lbn-01", "Please Set Me At Ease", 292, 108853771],
    [2, "lbn-02", "Mystic Bounce", 186, 266144003],
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "any-jungle"));
assert.ok(!catalog.releases.some((r) => r.artistId === "rosco" || r.artist === "Rosco"));
assert.ok(!catalog.artists.some((a) => a.id === "rosco"));
const neighbourhoodSpy = catalog.artists.find((a) => a.id === "neighbourhood-spy");
assert.ok(neighbourhoodSpy);
assert.strictEqual(neighbourhoodSpy.name, "Neighbourhood Spy");
assert.strictEqual(neighbourhoodSpy.bandcamp, "https://neighbourhoodspy.bandcamp.com");
assert.strictEqual(neighbourhoodSpy.photo, "artists/neighbourhood-spy.webp");
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "neighbourhood-spy").map((r) => r.id),
  ["neighbourhood-spy", "neighbourhood-spy-2", "modern-sounds", "you-dont-know-me", "doomsday"]
);
const modernSounds = catalog.releases.find((r) => r.id === "modern-sounds");
assert.deepStrictEqual(
  [modernSounds.catalogue, modernSounds.title, modernSounds.artistId, modernSounds.kind, modernSounds.genre, modernSounds.released, modernSounds.page, modernSounds.formats.digital.price, modernSounds.formats.digital.sku, modernSounds.bandcampUrl, modernSounds.tracks.length, products[modernSounds.formats.digital.sku].unitAmount],
  ["CC068", "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC", "neighbourhood-spy", "Album", "UK Garage", "2026-11-27", "/modern-sounds", 6, "dg-modern-sounds", "https://neighbourhoodspy.bandcamp.com/album/modern-sounds-in-uk-garage-and-jungle-music", 5, 600]
);
assert.deepStrictEqual(
  modernSounds.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "msu-01", "HEARD EM SAY", 257, 708623529],
    [2, "msu-02", "THINK TWICE", 245, 107145328],
    [3, "msu-03", "YOU DON'T KNOW ME", 299, 1576141837],
    [4, "msu-04", "I ONLY HAVE EYES FOR YOU", 387, 3819408538],
    [5, "msu-05", "THE HEART (TIME)", 292, 2546187733],
  ]
);
const youDont = catalog.releases.find((r) => r.id === "you-dont-know-me");
assert.deepStrictEqual(
  [youDont.catalogue, youDont.title, youDont.artistId, youDont.kind, youDont.released, youDont.page, youDont.formats.digital.price, youDont.formats.digital.sku, youDont.bandcampUrl, youDont.tracks[0].id, youDont.tracks[0].duration, youDont.tracks[0].bandcampTrackId, products[youDont.formats.digital.sku].unitAmount],
  ["CC066", "YOU DON'T KNOW ME", "neighbourhood-spy", "Single", "2026-11-27", "/you-dont-know-me", 1.5, "dg-you-dont-know-me", "https://neighbourhoodspy.bandcamp.com/track/you-dont-know-me-2", "ydk-01", 299, 1141969136, 150]
);
const doomsday = catalog.releases.find((r) => r.id === "doomsday");
assert.deepStrictEqual(
  [doomsday.catalogue, doomsday.title, doomsday.artistId, doomsday.kind, doomsday.released, doomsday.page, doomsday.formats.digital.price, doomsday.formats.digital.sku, doomsday.bandcampUrl, doomsday.tracks.length, products[doomsday.formats.digital.sku].unitAmount],
  ["CC067", "Doom", "neighbourhood-spy", "Album", "2026-11-27", "/doomsday", 7, "dg-doomsday", "https://neighbourhoodspy.bandcamp.com/album/doom", 8, 700]
);
assert.deepStrictEqual(
  doomsday.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "dmd-01", "Overture (Intro)", 116, 2539084093],
    [2, "dmd-07", "Answered Prayer", 331, 141250499],
    [3, "dmd-03", "Goodnight My Love", 275, 4193627385],
    [4, "dmd-04", "You Don't Know Me", 299, 1339968133],
    [5, "dmd-05", "Comes Love", 268, 3839277276],
    [6, "dmd-02", "The Time We Faced Doom", 257, 2443991551],
    [7, "dmd-06", "The Mystery of Doom", 16, 1443728357],
    [8, "dmd-08", "Fall", 284, 2769534421],
  ]
);
const neighbourhoodSpy2 = catalog.releases.find((r) => r.id === "neighbourhood-spy-2");
assert.deepStrictEqual(
  [neighbourhoodSpy2.catalogue, neighbourhoodSpy2.title, neighbourhoodSpy2.artistId, neighbourhoodSpy2.kind, neighbourhoodSpy2.genre, neighbourhoodSpy2.released, neighbourhoodSpy2.page, neighbourhoodSpy2.formats.digital.price, neighbourhoodSpy2.formats.digital.sku, neighbourhoodSpy2.bandcampUrl, neighbourhoodSpy2.tracks.length, products[neighbourhoodSpy2.formats.digital.sku].unitAmount],
  ["CC070", "NEIGHBOURHOOD SPY 2", "neighbourhood-spy", "Album", "House", "2026-11-29", "/neighbourhood-spy-2", 7, "dg-neighbourhood-spy-2", "https://neighbourhoodspy.bandcamp.com/album/neighbourhood-spy-2", 7, 700]
);
assert.deepStrictEqual(
  neighbourhoodSpy2.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "ns2-03", "Soul Vibe", 240, 3109130585],
    [2, "ns2-05", "281-330", 309, 347205314],
    [3, "ns2-02", "Venus", 310, 2984499045],
    [4, "ns2-01", "Don't Cry", 229, 3254721655],
    [5, "ns2-04", "Interstellar Love", 323, 3597456417],
    [6, "ns2-06", "Tracey In My Room", 232, 3550093117],
    [7, "ns2-07", "All I Need To Get By", 226, 4087908497],
  ]
);
const missing = catalog.releases.find((r) => r.id === "missing");
assert.deepStrictEqual(
  [missing.catalogue, missing.title, missing.artistId, missing.kind, missing.genre, missing.released, missing.page, missing.formats.digital.price, missing.formats.digital.sku, missing.bandcampUrl, missing.tracks.length, products[missing.formats.digital.sku].unitAmount],
  ["CC069", "Missing", "archie", "Album", "UK Garage", "2026-11-29", "/missing", 4.5, "dg-missing", "https://archie4ever.bandcamp.com/album/missing", 3, 450]
);
assert.deepStrictEqual(
  missing.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "mis-01", "It Could Be Sweet", 326, 3189907514],
    [2, "mis-02", "Teardrop", 329, 1363663787],
    [3, "mis-03", "Missing", 326, 2259453345],
  ]
);

const sendIt = catalog.releases.find((r) => r.id === "send-it");
assert.deepStrictEqual(
  [sendIt.catalogue, sendIt.title, sendIt.artistId, sendIt.kind, sendIt.genre, sendIt.released, sendIt.page, sendIt.formats.digital.price, sendIt.formats.digital.sku, sendIt.bandcampUrl, sendIt.tracks.length, products[sendIt.formats.digital.sku].unitAmount],
  ["CC071", "Send It", "lt-drifta", "Album", "Drum & Bass", "2026-11-29", "/send-it", 5, "dg-send-it", "https://ltdrifta.bandcamp.com/album/send-it", 4, 500]
);
assert.deepStrictEqual(
  sendIt.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "snd-01", "Outer Space", 177, 3541957533],
    [2, "snd-02", "Send It", 202, 4095271604],
    [3, "snd-03", "Care To Elaborate?", 355, 425697317],
    [4, "snd-04", "New Stance", 243, 2090016363],
  ]
);

const lazyDub = catalog.releases.find((r) => r.id === "lazy-dub");
assert.deepStrictEqual(
  [lazyDub.catalogue, lazyDub.title, lazyDub.artistId, lazyDub.kind, lazyDub.genre, lazyDub.released, lazyDub.page, lazyDub.formats.digital.price, lazyDub.formats.digital.sku, lazyDub.bandcampUrl, lazyDub.tracks[0].id, lazyDub.tracks[0].duration, lazyDub.tracks[0].bandcampTrackId, products[lazyDub.formats.digital.sku].unitAmount],
  ["CC072", "Lazy Dub", "lt-drifta", "Single", "Drum & Bass", "2026-11-29", "/lazy-dub", 1.5, "dg-lazy-dub", "https://ltdrifta.bandcamp.com/track/lazy-dub", "lzd-01", 263, 1038138330, 150]
);
const neighbourhoodSpyAlbum = catalog.releases.find((r) => r.id === "neighbourhood-spy");
assert.deepStrictEqual(
  [neighbourhoodSpyAlbum.catalogue, neighbourhoodSpyAlbum.title, neighbourhoodSpyAlbum.artistId, neighbourhoodSpyAlbum.kind, neighbourhoodSpyAlbum.genre, neighbourhoodSpyAlbum.released, neighbourhoodSpyAlbum.page, neighbourhoodSpyAlbum.formats.digital.price, neighbourhoodSpyAlbum.formats.digital.sku, neighbourhoodSpyAlbum.bandcampUrl, neighbourhoodSpyAlbum.tracks.length, products[neighbourhoodSpyAlbum.formats.digital.sku].unitAmount],
  ["CC073", "Neighbourhood Spy", "neighbourhood-spy", "Album", "UK Garage", "2026-12-03", "/neighbourhood-spy", 9, "dg-neighbourhood-spy", "https://neighbourhoodspy.bandcamp.com/album/neighbourhood-spy", 5, 900]
);
assert.deepStrictEqual(
  neighbourhoodSpyAlbum.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "nsy-01", "Thrill Is Gone", 302, 2423795114],
    [2, "nsy-02", "Corner Store", 423, 2032066151],
    [3, "nsy-03", "Got To Do", 209, 2958258413],
    [4, "nsy-04", "I Try", 332, 4013505996],
    [5, "nsy-05", "Way Higher", 178, 2550533039],
  ]
);
assert.strictEqual(neighbourhoodSpy2.previewTrackId, "ns2-03");

console.log("bandcamp lib ok");
