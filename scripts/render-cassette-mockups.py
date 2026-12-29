#!/usr/bin/env python3
"""Render Club Copy cassette merch photos from the shared studio template.

Each release gets the clear Norelco case and the tape side by side.
The J-card uses the release cover art. The tape label uses the catalog
artist, title, and catalogue number exactly.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "scripts" / "cassette-mockups" / "template.jpg"
CATALOG = ROOT / "data" / "catalog.json"
OUT_DIR = ROOT / "merch" / "formats"
BANDCAMP_DIR = OUT_DIR / "bandcamp"

MASTER = 2400
SITE = 1200
THUMB = 480

# Measured on the 1024 studio template.
JCARD = (69, 358, 471, 651)
FACE = (572, 402, 950, 600)
LEFT_REEL = (662, 513, 30)
RIGHT_REEL = (859, 513, 30)
WINDOW = (696, 486, 826, 542)

FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"


def cassette_releases():
    data = json.loads(CATALOG.read_text())
    out = []
    for rel in data["releases"]:
        fmt = (rel.get("formats") or {}).get("cassette")
        if fmt:
            out.append(rel)
    return out


def sx(box, scale):
    return tuple(int(round(v * scale)) for v in box)


def edge_color(cover: Image.Image, side: str) -> tuple[int, int, int]:
    arr = np.asarray(cover.convert("RGB"))
    strip = arr[:, :8] if side == "left" else arr[:, -8:]
    med = np.median(strip.reshape(-1, 3), axis=0)
    return tuple(int(v) for v in med)


def make_jcard(cover: Image.Image, size: tuple[int, int]) -> Image.Image:
    w, h = size
    cover = cover.convert("RGB")
    card = Image.new("RGB", (w, h), edge_color(cover, "left"))
    draw = ImageDraw.Draw(card)
    side = h
    art = cover.resize((side, side), Image.Resampling.LANCZOS)
    x = (w - side) // 2
    if side > w:
        art = cover.resize((w, w), Image.Resampling.LANCZOS)
        y = (h - w) // 2
        card.paste(art, (0, max(y, 0)))
        return card
    if x > 0:
        draw.rectangle((0, 0, x, h), fill=edge_color(cover, "left"))
        draw.rectangle((x + side, 0, w, h), fill=edge_color(cover, "right"))
    card.paste(art, (max(x, 0), 0))
    return card


def apply_plastic(art: Image.Image, original: Image.Image) -> Image.Image:
    art_a = np.asarray(art).astype(np.float32)
    orig = np.asarray(original.convert("RGB")).astype(np.float32)
    lum = orig.mean(axis=2, keepdims=True)
    mean = float(lum.mean()) or 1.0
    lighting = np.clip(lum / mean, 0.78, 1.16)
    lit = np.clip(art_a * lighting, 0, 255)
    spec = np.clip((lum - 228.0) / 27.0, 0, 1)
    lit = lit * (1.0 - spec * 0.28) + 255.0 * (spec * 0.28)
    # faint diagonal glass sweep
    h, w = lum.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    sweep = np.clip(1.0 - np.abs((xx / w) * 0.65 + (yy / h) * 0.35 - 0.28) * 7.5, 0, 1)
    lit = np.clip(lit + sweep[..., None] * 10.0, 0, 255)
    return Image.fromarray(lit.astype(np.uint8), "RGB")


def cream_mask(region: Image.Image) -> np.ndarray:
    a = np.asarray(region.convert("RGB")).astype(np.int16)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    return (r > 200) & (g > 188) & (b > 165) & (r > b + 6) & (g > b)


def restore_plastic(canvas: Image.Image, original: Image.Image, box) -> Image.Image:
    l, t, r, b = box
    region = original.crop((l, t, r, b))
    mask = cream_mask(region)
    # Keep the printed card only where the blank insert was visible.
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
    while size > 11:
        font = ImageFont.truetype(font_path, size)
        lines = wrap_text(text, font, max_w, draw)
        if len(lines) <= max_lines and all(draw.textlength(line, font=font) <= max_w for line in lines):
            return font, lines
        size -= 1
    font = ImageFont.truetype(font_path, 11)
    return font, wrap_text(text, font, max_w, draw)


def draw_label(size, artist, title, catalogue) -> Image.Image:
    w, h = size
    img = Image.new("RGB", (w, h), (236, 226, 208))
    noise = np.random.default_rng(7).integers(-6, 7, size=(h, w, 1), dtype=np.int16)
    paper = np.clip(np.asarray(img).astype(np.int16) + noise, 0, 255).astype(np.uint8)
    img = Image.fromarray(paper, "RGB")
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, w - 1, h - 1), outline=(206, 194, 174))

    pad = int(w * 0.05)
    max_w = w - pad * 2
    cat_font = ImageFont.truetype(FONT_REG, max(12, int(h * 0.078)))
    cat_w = draw.textlength(catalogue, font=cat_font)
    artist_font, artist_lines = fit_lines(
        artist, FONT_MED, max(40, max_w - cat_w - int(w * 0.04)), 1, max(14, int(h * 0.095)), draw
    )
    if len(artist_lines) > 1:
        artist_font = ImageFont.truetype(FONT_MED, 12)
        artist_lines = [artist]
    title_font, title_lines = fit_lines(title, FONT_BOLD, max_w, 2, max(14, int(h * 0.112)), draw)

    # Keep every line in the band above the reel windows.
    y = int(h * 0.038)
    draw.text((pad, y), artist_lines[0], font=artist_font, fill=(48, 42, 36))
    draw.text((w - pad - cat_w, y + 1), catalogue, font=cat_font, fill=(78, 70, 62))
    y += int(max(artist_font.size, cat_font.size) * 1.18)
    for line in title_lines:
        draw.text((pad, y), line, font=title_font, fill=(24, 22, 20))
        y += int(title_font.size * 1.05)
    return img


def punch_from_source(canvas: Image.Image, source: Image.Image, scale: float) -> Image.Image:
    arr = np.array(canvas)
    src = np.array(source)
    yy, xx = np.ogrid[: arr.shape[0], : arr.shape[1]]
    for cx, cy, rad in (LEFT_REEL, RIGHT_REEL):
        cx, cy, rad = cx * scale, cy * scale, rad * scale
        mask = (xx - cx) ** 2 + (yy - cy) ** 2 <= rad ** 2
        arr[mask] = src[mask]
    out = Image.fromarray(arr)
    wl, wt, wr, wb = sx(WINDOW, scale)
    out.paste(source.crop((wl, wt, wr, wb)), (wl, wt))
    return out


def light_label(label: Image.Image) -> Image.Image:
    a = np.asarray(label).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    shade = 0.94 + 0.08 * (1.0 - yy / max(h - 1, 1)) + 0.03 * (1.0 - xx / max(w - 1, 1))
    a = np.clip(a * shade[..., None], 0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGB")


def render_one(rel, template: Image.Image) -> Image.Image:
    scale = MASTER / 1024
    canvas = template.resize((MASTER, MASTER), Image.Resampling.LANCZOS)
    source = canvas.copy()
    cover = Image.open(ROOT / rel["cover"])

    jbox = sx(JCARD, scale)
    jl, jt, jr, jb = jbox
    card = make_jcard(cover, (jr - jl, jb - jt))
    card = apply_plastic(card, source.crop(jbox))
    canvas.paste(card, (jl, jt))
    canvas = restore_plastic(canvas, source, jbox)

    fl, ft, fr, fb = sx(FACE, scale)
    label = light_label(draw_label((fr - fl, fb - ft), rel["artist"], rel["title"], rel["catalogue"]))
    canvas.paste(label, (fl, ft))
    canvas = punch_from_source(canvas, source, scale)
    return canvas


def save_release(rel, master: Image.Image):
    rid = rel["id"]
    site = master.resize((SITE, SITE), Image.Resampling.LANCZOS)
    thumb = master.resize((THUMB, THUMB), Image.Resampling.LANCZOS)
    site.save(OUT_DIR / f"{rid}_cassette.webp", "WEBP", quality=86, method=6)
    thumb.save(OUT_DIR / f"{rid}_cassette-480.webp", "WEBP", quality=82, method=6)
    BANDCAMP_DIR.mkdir(parents=True, exist_ok=True)
    master.resize((1600, 1600), Image.Resampling.LANCZOS).save(
        BANDCAMP_DIR / f"{rid}_cassette.jpg", "JPEG", quality=92, optimize=True, progressive=True
    )


def contact_sheet(paths, dest: Path):
    thumbs = [Image.open(p).convert("RGB").resize((360, 360), Image.Resampling.LANCZOS) for p in paths]
    cols = 4
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 360 + 40, rows * 400 + 40), (236, 234, 232))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(FONT_MED, 16)
    for i, (thumb, path) in enumerate(zip(thumbs, paths)):
        r, c = divmod(i, cols)
        x, y = 20 + c * 360, 20 + r * 400
        sheet.paste(thumb, (x, y))
        draw.text((x, y + 366), path.stem.replace("_cassette", ""), font=font, fill=(30, 30, 30))
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest, quality=90)


def main():
    template = Image.open(TEMPLATE).convert("RGB")
    releases = cassette_releases()
    preview_dir = Path("/tmp/cassette-work/preview")
    preview_dir.mkdir(parents=True, exist_ok=True)
    site_paths = []
    for rel in releases:
        master = render_one(rel, template)
        save_release(rel, master)
        preview = preview_dir / f"{rel['id']}.jpg"
        master.resize((1200, 1200), Image.Resampling.LANCZOS).save(preview, quality=90)
        site_paths.append(OUT_DIR / f"{rel['id']}_cassette.webp")
        print(f"rendered {rel['catalogue']} {rel['id']}")
    contact_sheet(site_paths, Path("/tmp/cassette-work/contact-sheet.jpg"))
    print(f"done {len(releases)} cassettes")


if __name__ == "__main__":
    main()
