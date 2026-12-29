#!/usr/bin/env python3
"""Render Club Copy cassette merch photos from the vertical studio template.

The case and tape stand on their short sides, side by side. Releases
with a designed cassette J-card use that portrait card. Other releases
use the album cover, shown complete. The tape label uses the catalog
artist, title, and catalogue number exactly.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "scripts" / "cassette-mockups" / "template-vertical.jpg"
CATALOG = ROOT / "data" / "catalog.json"
JCARD_DIR = ROOT / "merch" / "cassette-jcards"
OUT_DIR = ROOT / "merch" / "formats"
BANDCAMP_DIR = OUT_DIR / "bandcamp"

MASTER = 2400
SITE = 1200
THUMB = 480

# Measured on the 1024 vertical studio template.
JCARD = (136, 172, 476, 848)
LABEL = (656, 210, 878, 832)
# Top reel begins near y=338. Keep label type in the band above it.
TEXT_BOTTOM = 328

FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"


def cassette_releases():
    data = json.loads(CATALOG.read_text())
    return [rel for rel in data["releases"] if (rel.get("formats") or {}).get("cassette")]


def sx(box, scale):
    return tuple(int(round(v * scale)) for v in box)


def edge_color(cover: Image.Image, side: str) -> tuple[int, int, int]:
    arr = np.asarray(cover.convert("RGB"))
    strip = arr[:8, :] if side == "top" else arr[-8:, :]
    med = np.median(strip.reshape(-1, 3), axis=0)
    return tuple(int(v) for v in med)


def make_jcard(cover: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Fit the full square cover to the portrait case width. No crop."""
    w, h = size
    cover = cover.convert("RGB")
    card = Image.new("RGB", (w, h), edge_color(cover, "top"))
    draw = ImageDraw.Draw(card)
    side = w
    art = cover.resize((side, side), Image.Resampling.LANCZOS)
    y = (h - side) // 2
    if side > h:
        art = cover.resize((h, h), Image.Resampling.LANCZOS)
        x = (w - h) // 2
        card.paste(art, (max(x, 0), 0))
        return card
    if y > 0:
        draw.rectangle((0, 0, w, y), fill=edge_color(cover, "top"))
        draw.rectangle((0, y + side, w, h), fill=edge_color(cover, "bottom"))
    card.paste(art, (0, max(y, 0)))
    return card


def apply_plastic(art: Image.Image, original: Image.Image) -> Image.Image:
    art_a = np.asarray(art).astype(np.float32)
    orig = np.asarray(original.convert("RGB")).astype(np.float32)
    lum = orig.mean(axis=2, keepdims=True)
    mean = float(lum.mean()) or 1.0
    lighting = np.clip(lum / mean, 0.82, 1.14)
    lit = np.clip(art_a * lighting, 0, 255)
    spec = np.clip((lum - 214.0) / 30.0, 0, 1)
    lit = lit * (1.0 - spec * 0.22) + 255.0 * (spec * 0.22)
    h, w = lum.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    sweep = np.clip(1.0 - np.abs((xx / w) * 0.55 + (yy / h) * 0.45 - 0.22) * 6.5, 0, 1)
    lit = np.clip(lit + sweep[..., None] * 12.0, 0, 255)
    return Image.fromarray(lit.astype(np.uint8), "RGB")


def paper_mask(region: Image.Image, loose: bool = False) -> np.ndarray:
    a = np.asarray(region.convert("RGB")).astype(np.int16)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    if loose:
        mask = (r > 168) & (g > 154) & (b > 128) & (r > b + 4) & ((r + g + b) > 470)
    else:
        mask = (r > 188) & (g > 172) & (b > 145) & (r > b + 8) & (g > b + 2)
    # Close small holes so shadowed paper stays part of the insert.
    img = Image.fromarray((mask.astype(np.uint8) * 255), "L")
    img = img.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    return np.asarray(img) > 127


def restore_nonpaper(canvas: Image.Image, original: Image.Image, box, loose: bool = False) -> Image.Image:
    l, t, r, b = box
    region = original.crop((l, t, r, b))
    mask = paper_mask(region, loose=loose)
    base = np.array(canvas)
    src = np.array(original)
    sub = base[t:b, l:r]
    orig = src[t:b, l:r]
    sub[~mask] = orig[~mask]
    base[t:b, l:r] = sub
    return Image.fromarray(base)


def wrap_text(text, font, max_w, draw):
    words = text.split()
    lines, cur = [], ""
    for word in words:
        trial = word if not cur else f"{cur} {word}"
        if draw.textlength(trial, font=font) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines or [text]


def fit_lines(text, font_path, max_w, max_lines, start, draw):
    size = start
    while size > 12:
        font = ImageFont.truetype(font_path, size)
        lines = wrap_text(text, font, max_w, draw)
        if len(lines) <= max_lines and all(draw.textlength(line, font=font) <= max_w for line in lines):
            return font, lines
        size -= 1
    font = ImageFont.truetype(font_path, 12)
    return font, wrap_text(text, font, max_w, draw)


def paper_texture(size, base=(236, 226, 208)):
    w, h = size
    rng = np.random.default_rng(11)
    noise = rng.integers(-7, 8, size=(h, w, 1), dtype=np.int16)
    fiber = rng.integers(-3, 4, size=(h, w, 1), dtype=np.int16)
    img = np.clip(np.array(base, dtype=np.int16) + noise + fiber, 0, 255).astype(np.uint8)
    return Image.fromarray(img, "RGB")


def draw_label(size, artist, title, catalogue, text_bottom) -> Image.Image:
    w, h = size
    img = paper_texture((w, h))
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, w - 1, h - 1), outline=(206, 194, 174))

    pad = max(10, int(w * 0.07))
    max_w = w - pad * 2
    band = max(48, text_bottom - 8)
    cat_font = ImageFont.truetype(FONT_REG, max(13, int(band * 0.12)))
    cat_w = draw.textlength(catalogue, font=cat_font)
    artist_font, artist_lines = fit_lines(
        artist, FONT_MED, max(36, max_w - cat_w - 8), 1, max(15, int(band * 0.15)), draw
    )

    # Shrink the title until artist, title, and catalogue all sit above the reel.
    title_size = max(16, int(band * 0.18))
    title_font = ImageFont.truetype(FONT_BOLD, title_size)
    title_lines = wrap_text(title, title_font, max_w, draw)
    while title_size > 12:
        title_font = ImageFont.truetype(FONT_BOLD, title_size)
        title_lines = wrap_text(title, title_font, max_w, draw)
        block = (
            int(artist_font.size * 1.16)
            + len(title_lines) * int(title_font.size * 1.06)
            + int(cat_font.size * 1.2)
            + 10
        )
        if len(title_lines) <= 3 and block <= band and all(
            draw.textlength(line, font=title_font) <= max_w for line in title_lines
        ):
            break
        title_size -= 1

    y = 8
    draw.text((pad, y), artist_lines[0], font=artist_font, fill=(48, 42, 36))
    draw.text((w - pad - cat_w, y + 1), catalogue, font=cat_font, fill=(78, 70, 62))
    y += int(max(artist_font.size, cat_font.size) * 1.2)
    for line in title_lines:
        draw.text((pad, y), line, font=title_font, fill=(24, 22, 20))
        y += int(title_font.size * 1.06)
    return img


def light_label(label: Image.Image) -> Image.Image:
    a = np.asarray(label).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    shade = 0.95 + 0.07 * (1.0 - yy / max(h - 1, 1)) + 0.025 * (1.0 - xx / max(w - 1, 1))
    a = np.clip(a * shade[..., None], 0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGB")


def reframe(image: Image.Image) -> Image.Image:
    """Zoom the studio shot so the standing pair fills the square.

    Cropping the pair and pasting it onto a new backdrop left a visible
    rectangle. Scaling the original frame keeps the seamless gradient,
    contact shadows, and edge lighting continuous.
    """
    if image.size != (MASTER, MASTER):
        image = image.resize((MASTER, MASTER), Image.Resampling.LANCZOS)
    scale = MASTER / 1024
    # Template object bounds, including contact shadow.
    left = 58 * scale
    top = 132 * scale
    right = 978 * scale
    bottom = 910 * scale
    margin = MASTER * 0.035
    avail = MASTER - margin * 2
    fit = min(avail / (right - left), avail / (bottom - top))
    nw = int(round(MASTER * fit))
    nh = int(round(MASTER * fit))
    scaled = image.resize((nw, nh), Image.Resampling.LANCZOS)
    cx = ((left + right) / 2) * fit
    cy = ((top + bottom) / 2) * fit
    x0 = int(round(cx - MASTER / 2))
    y0 = int(round(cy - MASTER / 2))
    x0 = max(0, min(x0, max(0, nw - MASTER)))
    y0 = max(0, min(y0, max(0, nh - MASTER)))
    if nw < MASTER or nh < MASTER:
        canvas = Image.new("RGB", (MASTER, MASTER), scaled.getpixel((0, 0)))
        canvas.paste(scaled, ((MASTER - nw) // 2, (MASTER - nh) // 2))
        return canvas
    return scaled.crop((x0, y0, x0 + MASTER, y0 + MASTER))


def render_one(rel, template: Image.Image) -> Image.Image:
    scale = MASTER / 1024
    canvas = template.resize((MASTER, MASTER), Image.Resampling.LANCZOS)
    source = canvas.copy()
    jbox = sx(JCARD, scale)
    jl, jt, jr, jb = jbox
    designed = JCARD_DIR / f"{rel['id']}.webp"
    if designed.exists():
        # Portrait cassette J-card, already composed for the case.
        card = Image.open(designed).convert("RGB").resize(
            (jr - jl, jb - jt), Image.Resampling.LANCZOS
        )
    else:
        cover = Image.open(ROOT / rel["cover"])
        card = make_jcard(cover, (jr - jl, jb - jt))
    card = apply_plastic(card, source.crop(jbox))
    canvas.paste(card, (jl, jt))
    canvas = restore_nonpaper(canvas, source, jbox, loose=True)

    lbox = sx(LABEL, scale)
    ll, lt, lr, lb = lbox
    text_bottom = int(round((TEXT_BOTTOM - LABEL[1]) * scale))
    label = light_label(
        draw_label((lr - ll, lb - lt), rel["artist"], rel["title"], rel["catalogue"], text_bottom)
    )
    canvas.paste(label, (ll, lt))
    canvas = restore_nonpaper(canvas, source, lbox)
    return reframe(canvas)


def save_release(rel, master: Image.Image):
    rid = rel["id"]
    site = master.resize((SITE, SITE), Image.Resampling.LANCZOS)
    thumb = master.resize((THUMB, THUMB), Image.Resampling.LANCZOS)
    site.save(OUT_DIR / f"{rid}_cassette.webp", "WEBP", quality=90, method=6)
    thumb.save(OUT_DIR / f"{rid}_cassette-480.webp", "WEBP", quality=86, method=6)
    BANDCAMP_DIR.mkdir(parents=True, exist_ok=True)
    master.resize((1600, 1600), Image.Resampling.LANCZOS).save(
        BANDCAMP_DIR / f"{rid}_cassette.jpg", "JPEG", quality=93, optimize=True, progressive=True
    )


def main():
    import sys

    template = Image.open(TEMPLATE).convert("RGB")
    releases = cassette_releases()
    wanted = set(sys.argv[1:])
    if wanted:
        releases = [rel for rel in releases if rel["id"] in wanted]
        missing = wanted - {rel["id"] for rel in releases}
        if missing:
            raise SystemExit(f"unknown cassette ids: {', '.join(sorted(missing))}")
    preview_dir = Path("/tmp/cassette-work/preview")
    preview_dir.mkdir(parents=True, exist_ok=True)
    for rel in releases:
        master = render_one(rel, template)
        save_release(rel, master)
        master.resize((1200, 1200), Image.Resampling.LANCZOS).save(
            preview_dir / f"{rel['id']}.jpg", quality=92
        )
        print(f"rendered {rel['catalogue']} {rel['id']}")
    print(f"done {len(releases)} cassettes")


if __name__ == "__main__":
    main()
