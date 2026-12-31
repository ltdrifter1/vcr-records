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
  ["champion-sound", "classic-jazz", "get-me-down", "lt-invades-blue-note", "setting-sun", "slims-return", "summer-madness"],
);
assert.deepStrictEqual(
  ["get-me-down"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artist, r.released, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC020", "Nia Archives - Get Me Down (Molly's Hazy Jungle Edit)", "LT Drifta", "2026-10-19", "dg-get-me-down", "https://ltdrifta.bandcamp.com/track/nia-archives-get-me-down-mollys-hazy-jungle-edit", "gmd-01", 324, 2636373644, 0],
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "whats-luv" || r.id === "everyday" || r.catalogue === "CC033" || r.catalogue === "CC025"));
assert.ok(!products["dg-whats-luv"]);
assert.ok(!products["dg-everyday"]);

const tellMe = catalog.releases.find((r) => r.id === "tell-me");
assert.ok(tellMe);
assert.strictEqual(tellMe.artist, "Riscape");
assert.strictEqual(tellMe.artistId, "riscape");
assert.strictEqual(tellMe.catalogue, "CC009");
assert.strictEqual(tellMe.title, "Tell Me EP");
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
assert.strictEqual(products["dg-tell-me"].name, "Tell Me EP: Digital (EP)");
assert.strictEqual(bc.pickCueTrack(tellMe).id, "tm-01");

const yal = catalog.releases.find((r) => r.id === "you-are-love");
assert.ok(yal);
assert.strictEqual(yal.status, "Available");
assert.strictEqual(yal.previewTrackId, "yal-01");
assert.ok(/riscape\.bandcamp\.com/.test(yal.bandcampUrl));
assert.strictEqual(yal.formats.digital.sku, "dg-you-are-love");
assert.strictEqual(yal.formats.cassette.sku, "cs-you-are-love");
assert.strictEqual(yal.formats.cassette.price, 12);
assert.ok(yal.formats.cassette.stock == null);
assert.strictEqual(yal.formats.cd.sku, "cd-you-are-love");
assert.strictEqual(yal.formats.cd.price, 15);
assert.strictEqual(products["cs-you-are-love"].unitAmount, 1200);
assert.strictEqual(products["cs-you-are-love"].stock, undefined);
assert.strictEqual(products["cd-you-are-love"].unitAmount, 1500);
assert.strictEqual(tellMe.formats.cassette.sku, "cs-tell-me");
assert.strictEqual(tellMe.formats.cassette.price, 12);
assert.strictEqual(tellMe.formats.cd.sku, "cd-tell-me");
assert.strictEqual(tellMe.formats.cd.price, 15);
assert.strictEqual(products["cs-tell-me"].unitAmount, 1200);
assert.strictEqual(products["cd-tell-me"].unitAmount, 1500);
assert.strictEqual(bc.pickCueTrack(yal).id, "yal-01");
assert.strictEqual(bc.pickCueTrack(yal, "yal-02").id, "yal-02");
assert.strictEqual(yal.tracks[3].title, "Days Like This");
assert.strictEqual(yal.tracks[3].bandcampTrackId, 1221909968);

const forsberg = catalog.artists.find((a) => a.id === "forsberg");
assert.ok(forsberg);
assert.strictEqual(forsberg.name, "Forsberg");
assert.strictEqual(forsberg.slug, "/artists/forsberg");
const jadore = catalog.releases.find((r) => r.id === "j-adore");
assert.strictEqual(jadore.artist, "Forsberg");
assert.strictEqual(jadore.artistId, "forsberg");
assert.strictEqual(jadore.title, "j'adore");
assert.strictEqual(jadore.bandcampUrl, "https://forsberg.bandcamp.com/album/jadore");
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "forsberg").map((r) => r.id),
  [
    "a-ap-forever",
    "pitch-black",
    "j-adore",
  ]
);
assert.ok(!catalog.releases.some((r) => r.id === "safe-as"));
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
  // Bandcamp name-your-price at $0 stays free, including the bootleg singles.
  if (isFreeDownloadTitle(rel.title) || digital.free) {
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
  ["ipod-touch", "so-good"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC040", "Ninajirachi - iPod Touch (Archie's Garage Bootleg)", "art-nouveaux", "2026-11-09", "/ipod-touch", 0, "dg-ipod-touch", "https://artnouveaux.bandcamp.com/track/ninajirachi-ipod-touch-archies-garage-bootleg", "ipt-01", 232, 2837258747, 0],
    ["CC039", "Jhené Aiko - So Good (Archie Bootleg)", "art-nouveaux", "2026-11-09", "/so-good", 0, "dg-so-good", "https://artnouveaux.bandcamp.com/track/jhen-aiko-so-good-archie-bootleg", "sgd-01", 218, 2565876489, 0],
  ]
);

assert.ok(!catalog.releases.some((r) => r.id === "renegade-snares" || r.catalogue === "CC030"));
assert.ok(!products["dg-renegade-snares"]);
assert.deepStrictEqual(
  ["a-ap-forever", "slims-return"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC042", "A$AP FOREVER", "forsberg", "2026-10-30", "/a-ap-forever", 0, "dg-a-ap-forever", "https://forsberg.bandcamp.com/track/a-ap-forever", "aaf-01", 232, 2534897252, 0],
    ["CC041", "Slims' Return (LT's Jungle Edit)", "lt-drifta", "2026-10-29", "/slims-return", 0, "dg-slims-return", "https://ltdrifta.bandcamp.com/track/slims-return-lts-jungle-edit", "slr-01", 268, 1601527236, 0],
  ]
);
const classicJazz = catalog.releases.find((r) => r.id === "classic-jazz");
assert.deepStrictEqual(
  classicJazz.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "cjz-01", "Naima", 299, 1160879306],
    [2, "cjz-02", "My One and Only Love", 310, 1354942851],
    [3, "cjz-03", "Sentimental Mood", 316, 968788690],
    [4, "cjz-04", "Four", 288, 3543321373],
    [5, "cjz-05", "Colors of You", 266, 2495793093],
    [6, "cjz-07", "Variations In Fall", 282, 2845806792],
    [7, "cjz-06", "Taste Of Honey", 324, 1897886972],
  ]
);
const champion = catalog.releases.find((r) => r.id === "champion-sound");
assert.strictEqual(champion.released, "2025-12-15");
assert.strictEqual(catalog.releases.find((r) => r.id === "j-adore").formats.digital.price, 3);
assert.strictEqual(products["dg-j-adore"].unitAmount, 300);
assert.strictEqual(jadore.formats.cassette.sku, "cs-j-adore");
assert.strictEqual(jadore.formats.cassette.price, 12);
assert.strictEqual(jadore.formats.cd.sku, "cd-j-adore");
assert.strictEqual(jadore.formats.cd.price, 15);
assert.strictEqual(products["cs-j-adore"].unitAmount, 1200);
assert.strictEqual(products["cd-j-adore"].unitAmount, 1500);

assert.deepStrictEqual(
  ["st-germain-rose-rouge", "were-all-mad-here", "wake-up-mr-mac", "lt-invades-blue-note", "outta-tha-woods"].map((id) => {
    const r = catalog.releases.find((x) => x.id === id);
    const t = r.tracks[0];
    return [r.catalogue, r.title, r.artistId, r.kind, r.released, r.page, r.formats.digital.price, r.formats.digital.sku, r.bandcampUrl, t.id, t.duration, t.bandcampTrackId, products[r.formats.digital.sku].unitAmount];
  }),
  [
    ["CC053", "St Germain - Rose Rouge (Molly's Hazy Edit: Jorja Smith Version)", "art-nouveaux", "Single", "2026-11-10", "/st-germain-rose-rouge", 0, "dg-st-germain-rose-rouge", "https://artnouveaux.bandcamp.com/track/st-germain-rose-rouge-mollys-hazy-edit-jorja-smith-version", "srr-01", 237, 426781577, 0],
    ["CC051", "All Mad Here", "art-nouveaux", "Single", "2026-11-09", "/were-all-mad-here", 1.5, "dg-were-all-mad-here", "https://artnouveaux.bandcamp.com/track/all-mad-here", "wamh-01", 282, 1940092441, 150],
    ["CC049", "Mr. Mac", "art-nouveaux", "Single", "2026-11-06", "/wake-up-mr-mac", 1.5, "dg-wake-up-mr-mac", "https://artnouveaux.bandcamp.com/track/mr-mac", "wum-01", 188, 2383595154, 150],
    ["CC048", "LT Invades Blue Note: Tracks From Shades of Blue", "lt-drifta", "Album", "2026-11-06", "/lt-invades-blue-note", 3, "dg-lt-invades-blue-note", "https://ltdrifta.bandcamp.com/album/lt-invades-blue-note-tracks-from-shades-of-blue", "lbn-01", 292, 108853771, 300],
    ["CC047", "Outta Tha Woods", "art-nouveaux", "Single", "2026-11-09", "/outta-tha-woods", 1.5, "dg-outta-tha-woods", "https://artnouveaux.bandcamp.com/track/outta-tha-woods", "otw-01", 286, 3336356316, 150],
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
  ["CC051", "All Mad Here", "art-nouveaux", "Single", "UK Garage", "2026-11-09", "/were-all-mad-here", 1.5, "dg-were-all-mad-here", "https://artnouveaux.bandcamp.com/track/all-mad-here", "wamh-01", 282, 1940092441, 150]
);
assert.ok(!catalog.releases.some((r) => r.catalogue === "CC054"));
assert.ok(!catalog.releases.some((r) => r.artistId === "archie"));
assert.ok(!catalog.artists.some((a) => a.id === "archie" || a.name === "Archie"));
assert.ok(!JSON.stringify(catalog).includes("archie4ever"));
assert.deepStrictEqual(
  catalog.releases.filter((r) => ["say-it", "st-germain-rose-rouge", "were-all-mad-here", "wake-up-mr-mac", "outta-tha-woods", "ipod-touch", "so-good"].includes(r.id)).map((r) => r.artistId),
  ["art-nouveaux", "art-nouveaux", "art-nouveaux", "art-nouveaux", "art-nouveaux", "art-nouveaux", "art-nouveaux"]
);
const vercel = require("../vercel.json");
for (const source of ["/artists/archie", "/artists/archie/", "/artists/archie.html"]) {
  const hit = (vercel.redirects || []).find((r) => r.source === source);
  assert.ok(hit, source);
  assert.strictEqual(hit.destination, "/artists/art-nouveaux");
  assert.strictEqual(hit.permanent, true);
}
assert.ok(!catalog.releases.some((r) => r.id === "w-h-a-t-s-l-u-v" || r.catalogue === "CC055"));
assert.ok(!products["dg-w-h-a-t-s-l-u-v"]);
assert.ok(!catalog.releases.some((r) => r.catalogue === "CC057"));
assert.ok(!catalog.releases.some((r) => r.id === "get-u-now-album" || r.catalogue === "CC060"));
assert.ok(!products["dg-get-u-now-album"]);
assert.ok(!catalog.releases.some((r) => r.id === "b-o-t-a" || r.catalogue === "CC063"));
assert.ok(!products["dg-b-o-t-a"]);
const sayIt = catalog.releases.find((r) => r.id === "say-it");
assert.deepStrictEqual(
  [sayIt.catalogue, sayIt.title, sayIt.artistId, sayIt.kind, sayIt.genre, sayIt.released, sayIt.page, sayIt.formats.digital.price, sayIt.formats.digital.sku, sayIt.bandcampUrl, sayIt.tracks[0].id, sayIt.tracks[0].duration, sayIt.tracks[0].bandcampTrackId, products[sayIt.formats.digital.sku].unitAmount],
  ["CC065", "say it", "art-nouveaux", "Single", "UK Garage", "2026-11-26", "/say-it", 1.5, "dg-say-it", "https://artnouveaux.bandcamp.com/track/say-it", "say-01", 257, 3157338982, 150]
);
const lionsGate = catalog.releases.find((r) => r.id === "lions-gate");
assert.deepStrictEqual(
  [lionsGate.catalogue, lionsGate.title, lionsGate.artistId, lionsGate.kind, lionsGate.genre, lionsGate.released, lionsGate.page, lionsGate.formats.digital.price, lionsGate.formats.digital.sku, lionsGate.bandcampUrl, lionsGate.tracks[0].id, lionsGate.tracks[0].duration, lionsGate.tracks[0].bandcampTrackId, products[lionsGate.formats.digital.sku].unitAmount],
  ["CC061", "Lions' Gate", "dw", "Single", "Downtempo", "2026-11-14", "/lions-gate", 1.5, "dg-lions-gate", "https://dw1990.bandcamp.com/track/lions-gate", "lgt-01", 189, 3483021454, 150]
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
const artNouveaux = catalog.artists.find((a) => a.id === "art-nouveaux");
assert.ok(artNouveaux);
assert.strictEqual(artNouveaux.name, "art nouveaux");
assert.strictEqual(artNouveaux.bandcamp, "https://artnouveaux.bandcamp.com");
assert.strictEqual(artNouveaux.photo, "artists/art-nouveaux.webp?v=bc5");
assert.ok(!catalog.artists.some((a) => a.id === "neighbourhood-spy" || a.name === "Neighbourhood Spy"));
assert.deepStrictEqual(
  catalog.releases.filter((r) => r.artistId === "art-nouveaux").map((r) => r.id),
  ["my-favorite-things", "most-gutter", "art-nouveaux", "art-nouveaux-2", "modern-sounds", "you-dont-know-me", "say-it", "st-germain-rose-rouge", "were-all-mad-here", "wake-up-mr-mac", "outta-tha-woods", "ipod-touch", "so-good"]
);
const modernSounds = catalog.releases.find((r) => r.id === "modern-sounds");
assert.deepStrictEqual(
  [modernSounds.catalogue, modernSounds.title, modernSounds.artistId, modernSounds.kind, modernSounds.genre, modernSounds.released, modernSounds.page, modernSounds.formats.digital.price, modernSounds.formats.digital.sku, modernSounds.bandcampUrl, modernSounds.tracks.length, products[modernSounds.formats.digital.sku].unitAmount],
  ["CC068", "MODERN SOUNDS IN UK GARAGE AND JUNGLE MUSIC", "art-nouveaux", "Album", "UK Garage", "2026-11-27", "/modern-sounds", 6, "dg-modern-sounds", "https://artnouveaux.bandcamp.com/album/modern-sounds-in-uk-garage-and-jungle-music", 5, 600]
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
  ["CC066", "YOU DON'T KNOW ME", "art-nouveaux", "Single", "2026-11-27", "/you-dont-know-me", 1.5, "dg-you-dont-know-me", "https://artnouveaux.bandcamp.com/track/you-dont-know-me-2", "ydk-01", 299, 1141969136, 150]
);
const artNouveaux2 = catalog.releases.find((r) => r.id === "art-nouveaux-2");
assert.deepStrictEqual(
  [artNouveaux2.catalogue, artNouveaux2.title, artNouveaux2.artistId, artNouveaux2.kind, artNouveaux2.genre, artNouveaux2.released, artNouveaux2.page, artNouveaux2.formats.digital.price, artNouveaux2.formats.digital.sku, artNouveaux2.bandcampUrl, artNouveaux2.tracks.length, products[artNouveaux2.formats.digital.sku].unitAmount],
  ["CC070", "art nouveaux 2", "art-nouveaux", "Album", "House", "2026-11-29", "/art-nouveaux-2", 7, "dg-art-nouveaux-2", "https://artnouveaux.bandcamp.com/album/art-nouveaux-2", 6, 700]
);
assert.deepStrictEqual(
  artNouveaux2.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "ns2-03", "Soul Vibe", 240, 3109130585],
    [2, "ns2-07", "All I Need To Get By", 226, 4087908497],
    [3, "ns2-04", "Interstellar Love", 323, 3597456417],
    [4, "ns2-06", "Tracey In My Room", 232, 3550093117],
    [5, "ns2-05", "281-330", 309, 347205314],
    [6, "ns2-01", "Don't Cry", 229, 3254721655],
  ]
);
const artNouveauxAlbum = catalog.releases.find((r) => r.id === "art-nouveaux");
assert.deepStrictEqual(
  [artNouveauxAlbum.catalogue, artNouveauxAlbum.title, artNouveauxAlbum.artistId, artNouveauxAlbum.kind, artNouveauxAlbum.genre, artNouveauxAlbum.released, artNouveauxAlbum.page, artNouveauxAlbum.formats.digital.price, artNouveauxAlbum.formats.digital.sku, artNouveauxAlbum.bandcampUrl, artNouveauxAlbum.tracks.length, products[artNouveauxAlbum.formats.digital.sku].unitAmount],
  ["CC073", "art nouveaux", "art-nouveaux", "Album", "UK Garage", "2026-12-03", "/art-nouveaux", 4.5, "dg-art-nouveaux", "https://artnouveaux.bandcamp.com/album/art-nouveaux", 4, 450]
);
assert.deepStrictEqual(
  artNouveauxAlbum.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "nsy-03", "Got To Do", 209, 2958258413],
    [2, "nsy-04", "I Try", 332, 4013505996],
    [3, "nsy-05", "Way Higher", 178, 2550533039],
    [4, "nsy-01", "Thrill Is Gone", 302, 2423795114],
  ]
);
assert.strictEqual(artNouveaux2.previewTrackId, "ns2-03");
assert.strictEqual(artNouveauxAlbum.previewTrackId, "nsy-03");
assert.ok(!catalog.releases.some((r) => r.id === "neighbourhood-spy" || r.id === "neighbourhood-spy-2"));
assert.ok(!products["dg-neighbourhood-spy"] && !products["dg-neighbourhood-spy-2"]);
assert.strictEqual(require("../lib/catalog").resolveSku("cs-neighbourhood-spy"), "cs-art-nouveaux");

// Releases deleted from Bandcamp on or before 2026-12-28 are gone from the catalogue and the checkout products.
const deletedFromBandcamp = [
  ["missing", "CC069"], ["the-jamz", "CC059"], ["call-ur-name-girl", "CC058"], ["get-u-now", "CC064"], ["give-everything", "CC052"],
  ["que-sera", "CC062"], ["lifetime", "CC032"], ["try-to-love-again", "CC012"], ["run-it-back", "CC011"], ["please-wait", "CC010"],
  ["lazy-dub", "CC072"], ["send-it", "CC071"], ["why-is-my-heart-so-heavy", "CC046"], ["carry-me-home", "CC045"], ["artificial-intelligence", "CC043"],
  ["for-my-sins", "CC038"], ["02-just-cant-take", "CC050"], ["three-4-zone", "CC014"], ["high-low", "CC037"], ["links", "CC031"], ["doomsday", "CC067"],
  ["tell-me-more", "CC076"],
  ["shaolin-style", "CC075"],
  ["snowday", null], ["ep1", "CC008"],
];
const mostGutter = catalog.releases.find((r) => r.id === "most-gutter");
assert.strictEqual(mostGutter.catalogue, "CC074");
assert.strictEqual(mostGutter.previewTrackId, "mgt-04");
assert.deepStrictEqual(
  mostGutter.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "mgt-04", "How It Feels", 310, 621976951],
    [2, "mgt-03", "Prologue", 77, 2085977258],
    [3, "mgt-01", "Always Find A Way", 180, 972735314],
    [4, "mgt-02", "On A Mission", 240, 2216353584],
  ]
);
for (const [id, cc] of deletedFromBandcamp) {
  assert.ok(!catalog.releases.some((r) => r.id === id || (cc && r.catalogue === cc)), id);
  for (const f of ["dg-", "cs-", "cd-"]) assert.ok(!products[f + id], f + id);
}
assert.ok(!catalog.releases.some((r) => (r.tracks || []).some((t) => t.title === "Corner Store")));

const settingSun = catalog.releases.find((r) => r.id === "setting-sun");
assert.deepStrictEqual(
  [settingSun.catalogue, settingSun.title, settingSun.artistId, settingSun.kind, settingSun.genre, settingSun.released, settingSun.page, settingSun.formats.digital.price, settingSun.formats.digital.sku, settingSun.bandcampUrl, settingSun.previewTrackId, settingSun.tracks.length, products[settingSun.formats.digital.sku].unitAmount, products[settingSun.formats.digital.sku].name],
  ["CC018", "Setting Sun", "lt-drifta", "Album", "Drum & Bass", "2026-12-18", "/setting-sun", 4.5, "dg-setting-sun", "https://ltdrifta.bandcamp.com/album/setting-sun", "ssu-01", 4, 450, "Setting Sun: Digital (Album)"]
);
assert.deepStrictEqual(
  settingSun.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "ssu-01", "Failure To Communicate", 245, 3491586864],
    [2, "ssu-02", "Cool Jazz", 318, 3372652649],
    [3, "ssu-03", "Setting Sun", 314, 623008997],
    [4, "ssu-04", "Pacific", 245, 101974237],
  ]
);
const favoriteThings = catalog.releases.find((r) => r.id === "my-favorite-things");
assert.deepStrictEqual(
  [favoriteThings.catalogue, favoriteThings.title, favoriteThings.artistId, favoriteThings.kind, favoriteThings.genre, favoriteThings.released, favoriteThings.page, favoriteThings.formats.digital.price, favoriteThings.formats.digital.sku, favoriteThings.bandcampUrl, favoriteThings.previewTrackId, favoriteThings.tracks.length, products[favoriteThings.formats.digital.sku].unitAmount, products[favoriteThings.formats.digital.sku].name],
  ["CC078", "My Favorite Things / To Keep Me Warm", "art-nouveaux", "Album", "Drum & Bass", "2026-12-18", "/my-favorite-things", 3, "dg-my-favorite-things", "https://artnouveaux.bandcamp.com/album/my-favorite-things-to-keep-me-warm", "mft-01", 2, 300, "My Favorite Things / To Keep Me Warm: Digital (Album)"]
);
assert.deepStrictEqual(
  favoriteThings.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "mft-01", "My Favorite Things", 796, 523081763],
    [2, "mft-02", "To Keep Me Warm", 241, 3365277763],
  ]
);
const timeIs = catalog.releases.find((r) => r.id === "time-is");
assert.deepStrictEqual(
  [timeIs.catalogue, timeIs.title, timeIs.artistId, timeIs.kind, timeIs.genre, timeIs.released, timeIs.page, timeIs.formats.digital.price, timeIs.formats.digital.sku, timeIs.bandcampUrl, timeIs.previewTrackId, timeIs.tracks.length, products[timeIs.formats.digital.sku].unitAmount, products[timeIs.formats.digital.sku].name],
  ["CC077", "Time Is", "dw", "Album", "Downtempo", "2026-12-18", "/time-is", 4.5, "dg-time-is", "https://dw1990.bandcamp.com/album/time-is", "tis-01", 4, 450, "Time Is: Digital (Album)"]
);
assert.deepStrictEqual(
  timeIs.tracks.map((t) => [t.trackNum, t.id, t.title, t.duration, t.bandcampTrackId]),
  [
    [1, "tis-01", "Time Is", 200, 990533168],
    [2, "tis-02", "Greensleeves", 237, 499608003],
    [3, "tis-03", "Snowday", 250, 1814140100],
    [4, "tis-04", "That Song", 227, 53590489],
  ]
);
assert.strictEqual(timeIs.formats.cassette.sku, "cs-time-is");
assert.strictEqual(timeIs.formats.cassette.price, 12);
assert.strictEqual(timeIs.formats.cd.sku, "cd-time-is");
assert.strictEqual(timeIs.formats.cd.price, 15);
assert.ok(!timeIs.formats.vinyl);
assert.strictEqual(products["cs-time-is"].unitAmount, 1200);
assert.strictEqual(products["cd-time-is"].unitAmount, 1500);
assert.ok(!catalog.releases.some((r) => r.id === "snowday"));
assert.ok(!products["dg-snowday"] && !products["cs-snowday"] && !products["cd-snowday"]);
assert.strictEqual(products["dg-wake-up-mr-mac"].name, "Mr. Mac: Digital (Single)");
assert.strictEqual(catalog.releases.find((r) => r.id === "outta-tha-woods").catalogue, "CC047");

console.log("bandcamp lib ok");
