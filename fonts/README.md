# Fonts

## ChicagoFLF.woff2

The UI face for the Mac theme (`--ui` in `css/mac.css`): menus, window titles,
buttons and record titles. It is self-hosted because the face the theme was
designed around, Silom, only ships with macOS.

- **Design:** ChicagoFLF by Robin Casady, a TrueType recreation of Apple's Chicago.
- **File:** copied unmodified from the npm package `@sakun/system.css@0.1.11`
  (`dist/ChicagoFLF.woff2`).
  SHA-256 `5d25dcec1f8984c5e0aed398a7c90be8de86bb4f9bcfed4e7e1e2c3c13b7e742`.
- **Coverage:** 252 characters (Latin with accents and common punctuation).
  It has no arrows (`→`, `↗`) or `▶`; those fall through to the next font in the
  `--ui` stack.

### Licence status

Not fully settled, so read this before relying on it:

- The designer has stated that he considers ChicagoFLF public domain, and
  Font Library lists it as Public Domain: <https://fontlibrary.org/en/font/chicagoflf>
- No licence text ships with the font. The copyright field inside the file reads
  `4.1 (c)1990-92 by Richard A. Ware. All Rights Reserved.`; where that string
  comes from is unverified.
- Some font-download sites label it "free for personal use".

If a face with an explicit licence is preferred, Sysfont is a Chicago revival
under the SIL Open Font License: <https://arnesava.github.io/sysfont>

### Swapping the face

Replace the file, then update the `@font-face` rule and the first name in `--ui`
in `css/mac.css`, and the preload link in `scripts/site/lib.js`. Font files are
cached for a year (`vercel.json`), so give a changed file a new name. Rebuild
with `node scripts/build-site.js`.

## Jersey10.woff2 and VT323.woff2

The two faces of the WHITEOUT game (`whiteout.html`, `css/whiteout.css`).
Nothing else on the site loads them.

- **Jersey 10** is the display face: the logo, score numerals, buttons.
  Copied unmodified from the npm package `@fontsource/jersey-10@5.3.1`
  (`files/jersey-10-latin-400-normal.woff2`).
  SHA-256 `a606eb9b440abe7386c0e8aa2c081fb40d4a241758e2b0e49fdd963741ac4590`.
- **VT323** is the camcorder/terminal face: the HUD labels and on-screen display.
  Copied unmodified from the npm package `@fontsource/vt323@5.3.1`
  (`files/vt323-latin-400-normal.woff2`).
  SHA-256 `8ddbebcc1048154132e1d78eb9b1f7850bca1b7d857035ccf1cb4318ebc615b6`.
- **Coverage:** the Latin subset only. `▶` and `■` in the game are drawn with CSS, not glyphs.

### Licence

Both are under the SIL Open Font License 1.1. The licence texts shipped with the
packages sit beside the files: `Jersey10.LICENSE.txt` (© 2023 The Soft Type Project
Authors) and `VT323.LICENSE.txt` (© 2011 The VT323 Project Authors).
