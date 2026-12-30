#!/usr/bin/env python3
"""Design portrait cassette J-cards for the eight redesigned releases.

Each card shares one Club Copy grid: spine, header, artist, title, track
list, and footer. Imagery, crop, and colour change with the release.
All type is set from the catalog. No record, disc, or label art.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "data" / "catalog.json"
ART = ROOT / "scripts" / "cassette-mockups" / "art"
OUT = ROOT / "merch" / "cassette-jcards"

W, H = 1020, 2028
SPINE = 92

FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"

NEW_IDS = (
    "my-favorite-things",
    "time-is",
    "pitch-black",
    "classic-jazz",
    "summer-madness",
    "lt-invades-blue-note",
    "you-are-love",
    "j-adore",
)

# Shared family grid. Imagery, crop, and ink change; the type positions do not.
LOOK = {
    "my-favorite-things": {
        "art": "art-my-favorite-things.jpg",
        "ink": (22, 16, 12),
        "muted": (78, 58, 40),
        "rule": (42, 30, 22),
        "spine": (28, 20, 16),
        "spine_ink": (244, 232, 210),
        "panel": (236, 222, 196),
        "header_h": 470,
        "footer_h": 340,
        "header_fade": 0.94,
        "footer_fade": 0.96,
        "focus_y": 0.42,
        "contrast": 1.08,
    },
    "time-is": {
        "art": "art-time-is.jpg",
        "ink": (236, 230, 220),
        "muted": (176, 168, 156),
        "rule": (176, 168, 156),
        "spine": (14, 14, 16),
        "spine_ink": (230, 224, 214),
        "panel": (10, 10, 12),
        "header_h": 420,
        "footer_h": 400,
        "focus_y": 0.38,
        "contrast": 1.08,
    },
    "pitch-black": {
        "art": "art-pitch-black.jpg",
        "ink": (18, 16, 14),
        "muted": (72, 66, 58),
        "rule": (28, 24, 20),
        "spine": (12, 12, 12),
        "spine_ink": (236, 230, 220),
        "panel": (232, 226, 214),
        "header_h": 500,
        "footer_h": 380,
        "header_fade": 0.88,
        "footer_fade": 0.92,
        "focus_y": 0.46,
        "contrast": 1.1,
    },
    "classic-jazz": {
        "art": "art-classic-jazz.jpg",
        "ink": (244, 228, 196),
        "muted": (206, 168, 104),
        "rule": (196, 154, 86),
        "spine": (12, 8, 6),
        "spine_ink": (236, 210, 160),
        "panel": (8, 6, 5),
        "header_h": 430,
        "footer_h": 500,
        "header_fade": 0.9,
        "footer_fade": 0.96,
        "focus_y": 0.48,
        "contrast": 1.1,
    },
    "summer-madness": {
        "art": "art-summer-madness.jpg",
        "ink": (255, 242, 214),
        "muted": (232, 188, 104),
        "rule": (220, 176, 92),
        "spine": (10, 18, 12),
        "spine_ink": (244, 226, 180),
        "panel": (6, 12, 8),
        "header_h": 420,
        "footer_h": 560,
        "header_fade": 0.9,
        "footer_fade": 0.96,
        "focus_y": 0.4,
        "contrast": 1.08,
    },
    "lt-invades-blue-note": {
        "art": "art-blue-note.jpg",
        "ink": (232, 242, 250),
        "muted": (150, 196, 228),
        "rule": (120, 176, 214),
        "spine": (8, 28, 58),
        "spine_ink": (226, 238, 248),
        "panel": (6, 16, 36),
        "header_h": 540,
        "footer_h": 340,
        "header_fade": 0.9,
        "footer_fade": 0.94,
        "focus_y": 0.55,
        "contrast": 1.08,
    },
    "you-are-love": {
        "art": "art-you-are-love.jpg",
        "ink": (32, 22, 36),
        "muted": (92, 64, 88),
        "rule": (92, 64, 88),
        "spine": (42, 28, 48),
        "spine_ink": (248, 232, 236),
        "panel": (236, 206, 214),
        "header_h": 430,
        "footer_h": 400,
        "header_fade": 0.82,
        "footer_fade": 0.94,
        "focus_y": 0.62,
        "contrast": 1.06,
    },
    "j-adore": {
        "art": "art-j-adore.jpg",
        "ink": (236, 244, 250),
        "muted": (156, 206, 224),
        "rule": (120, 184, 210),
        "spine": (8, 22, 36),
        "spine_ink": (226, 238, 246),
        "panel": (6, 14, 24),
        "header_h": 430,
        "footer_h": 340,
        "header_fade": 0.9,
        "footer_fade": 0.94,
        "focus_y": 0.58,
        "contrast": 1.08,
    },
}


def font(path, size):
    return ImageFont.truetype(path, size)


def cover_fill(path: Path, size: tuple[int, int], focus_y: float = 0.5) -> Image.Image:
    im = Image.open(path).convert("RGB")
    tw, th = size
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (nw - tw) // 2
    y = int(round((nh - th) * focus_y))
    y = max(0, min(y, nh - th))
    return im.crop((x, y, x + tw, y + th))


def wrap(text, fnt, max_w, draw):
    words = text.split()
    lines, cur = [], ""
    for word in words:
        trial = word if not cur else f"{cur} {word}"
        if draw.textlength(trial, font=fnt) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines or [text]


def fit_block(text, path, max_w, max_lines, start, draw, min_size=22):
    size = start
    while size > min_size:
        fnt = font(path, size)
        lines = wrap(text, fnt, max_w, draw)
        if len(lines) <= max_lines and all(draw.textlength(line, font=fnt) <= max_w for line in lines):
            return fnt, lines
        size -= 1
    fnt = font(path, min_size)
    return fnt, wrap(text, fnt, max_w, draw)


def draw_tracked(draw, xy, text, fnt, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking
    return x


def spine(card: Image.Image, catalogue: str, artist: str, fill, ink):
    draw = ImageDraw.Draw(card)
    draw.rectangle((0, 0, SPINE - 1, H - 1), fill=fill)
    label = f"{catalogue}   {artist}"
    fnt = font(FONT_MED, 28)
    tmp = Image.new("RGBA", (H - 80, SPINE), (0, 0, 0, 0))
    td = ImageDraw.Draw(tmp)
    td.text((0, 28), label, font=fnt, fill=ink)
    rotated = tmp.rotate(90, expand=True)
    card.paste(rotated, (8, 40), rotated)


def fade_band(card: Image.Image, top: int, bottom: int, color, strength: float, edge: str):
    """Soft type band. Opaque at the outer edge, clear where it meets the image."""
    region = np.asarray(card.crop((SPINE, top, W, bottom))).astype(np.float32)
    h = region.shape[0]
    t = np.linspace(0, 1, h, dtype=np.float32)
    hold = 0.7
    if edge == "top":
        fall = np.clip((t - hold) / (1.0 - hold), 0, 1)
        alpha = strength * (1.0 - fall) ** 1.2
    else:
        start = 1.0 - hold
        fall = np.clip((start - t) / start, 0, 1)
        alpha = strength * (1.0 - fall) ** 1.2
    tint = np.array(color, dtype=np.float32)
    mixed = region * (1.0 - alpha[:, None, None]) + tint * alpha[:, None, None]
    card.paste(Image.fromarray(np.clip(mixed, 0, 255).astype(np.uint8), "RGB"), (SPINE, top))


def paper_grain(card: Image.Image, amount: float = 7.0) -> Image.Image:
    arr = np.asarray(card).astype(np.float32)
    rng = np.random.default_rng(26)
    noise = rng.normal(0, amount, arr.shape[:2]).astype(np.float32)
    arr = np.clip(arr + noise[:, :, None], 0, 255)
    return Image.fromarray(arr.astype(np.uint8), "RGB")


def design(rel) -> Image.Image:
    look = LOOK[rel["id"]]
    card = Image.new("RGB", (W, H), look["panel"])
    art = cover_fill(ART / look["art"], (W - SPINE, H), look.get("focus_y", 0.5))
    art = ImageEnhance.Contrast(art).enhance(look.get("contrast", 1.06))
    art = art.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    card.paste(art, (SPINE, 0))

    fade_band(card, 0, look["header_h"], look["panel"], look.get("header_fade", 0.9), "top")
    fade_band(card, H - look["footer_h"], H, look["panel"], look.get("footer_fade", 0.94), "bottom")
    card = paper_grain(card)

    spine(card, rel["catalogue"], rel["artist"], look["spine"], look["spine_ink"])
    draw = ImageDraw.Draw(card)
    left = SPINE + 48
    right = W - 48
    max_w = right - left

    mark = font(FONT_MED, 22)
    draw_tracked(draw, (left, 38), "CLUB COPY", mark, look["muted"], 2.4)
    cat_font = font(FONT_REG, 22)
    cat_w = draw.textlength(rel["catalogue"], font=cat_font)
    draw.text((right - cat_w, 38), rel["catalogue"], font=cat_font, fill=look["muted"])
    draw.line((left, 78, right, 78), fill=look["rule"], width=2)

    artist_font, artist_lines = fit_block(rel["artist"], FONT_MED, max_w, 1, 32, draw, 22)
    draw.text((left, 100), artist_lines[0], font=artist_font, fill=look["muted"])

    title_font, title_lines = fit_block(rel["title"], FONT_BOLD, max_w, 4, 62, draw, 28)
    y = 154
    for line in title_lines:
        draw.text((left, y), line, font=title_font, fill=look["ink"])
        y += int(title_font.size * 1.04)

    tracks = rel.get("tracks") or []
    track_font = font(FONT_REG, 23)
    num_font = font(FONT_MED, 23)
    block_h = len(tracks) * 32
    # Sit the list inside the opaque part of the footer wash.
    held_top = (H - look["footer_h"]) + int(look["footer_h"] * 0.32)
    ty = max(H - look["footer_h"] + 36, held_top)
    if ty + block_h > H - 92:
        ty = H - 92 - block_h
    for i, track in enumerate(tracks, start=1):
        num = f"{i}"
        draw.text((left, ty), num, font=num_font, fill=look["muted"])
        draw.text((left + 36, ty), track["title"], font=track_font, fill=look["ink"])
        ty += 32

    draw.line((left, H - 78, right, H - 78), fill=look["rule"], width=2)
    draw.text((left, H - 56), "CASSETTE", font=font(FONT_MED, 20), fill=look["muted"])
    gfont = font(FONT_REG, 20)
    gw = draw.textlength(rel["genre"], font=gfont)
    draw.text((right - gw, H - 56), rel["genre"], font=gfont, fill=look["muted"])
    return card


def main():
    data = json.loads(CATALOG.read_text())
    by_id = {rel["id"]: rel for rel in data["releases"]}
    OUT.mkdir(parents=True, exist_ok=True)
    preview = Path("/tmp/cassette-work/jcards")
    preview.mkdir(parents=True, exist_ok=True)
    for rid in NEW_IDS:
        rel = by_id[rid]
        card = design(rel)
        card.save(OUT / f"{rid}.webp", "WEBP", quality=92, method=6)
        card.save(preview / f"{rid}.jpg", quality=93)
        print(f"designed {rel['catalogue']} {rid}")


if __name__ == "__main__":
    main()
