#!/usr/bin/env python3
"""Design portrait cassette J-cards for releases whose album art is a record.

Each card is a tall front panel with a spine. Typography is set from the
catalog artist, title, and catalogue number. No record, disc, or label art.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "data" / "catalog.json"
TEXTURES = ROOT / "scripts" / "cassette-mockups" / "textures"
OUT = ROOT / "merch" / "cassette-jcards"

W, H = 1020, 2028
SPINE = 92

FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"

# Releases whose current cover is a record, a disc crop, or a record label.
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


def font(path, size):
    return ImageFont.truetype(path, size)


def cover_fill(path: Path, size: tuple[int, int]) -> Image.Image:
    im = Image.open(path).convert("RGB")
    tw, th = size
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (nw - tw) // 2
    y = (nh - th) // 2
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


def spine(card: Image.Image, catalogue: str, artist: str, fill, ink):
    draw = ImageDraw.Draw(card)
    draw.rectangle((0, 0, SPINE - 1, H - 1), fill=fill)
    draw.line((SPINE, 0, SPINE, H), fill=ink, width=2)
    label = f"{catalogue}   {artist}"
    fnt = font(FONT_MED, 28)
    # Draw vertical spine type, reading upward.
    tmp = Image.new("RGBA", (H - 80, SPINE), (0, 0, 0, 0))
    td = ImageDraw.Draw(tmp)
    td.text((0, 28), label, font=fnt, fill=ink)
    rotated = tmp.rotate(90, expand=True)
    card.paste(rotated, (8, 40), rotated)


def base_card(texture: Path) -> Image.Image:
    return cover_fill(texture, (W, H))


def draw_front(card, artist, title, catalogue, ink, muted, accent=None):
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    right = W - 56
    max_w = right - left
    draw.text((left, 64), "CLUB COPY", font=font(FONT_MED, 26), fill=muted)
    cat_font = font(FONT_REG, 26)
    cat_w = draw.textlength(catalogue, font=cat_font)
    draw.text((right - cat_w, 64), catalogue, font=cat_font, fill=muted)
    draw.line((left, 112, right, 112), fill=accent or muted, width=2)

    artist_font, artist_lines = fit_block(artist, FONT_MED, max_w, 2, 42, draw, 24)
    y = 148
    for line in artist_lines:
        draw.text((left, y), line, font=artist_font, fill=muted)
        y += int(artist_font.size * 1.15)

    title_font, title_lines = fit_block(title, FONT_BOLD, max_w, 5, 78, draw, 32)
    y += 28
    for line in title_lines:
        draw.text((left, y), line, font=title_font, fill=ink)
        y += int(title_font.size * 1.05)
    return y


def footer(card, genre, ink):
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    draw.line((left, H - 120, W - 56, H - 120), fill=ink, width=2)
    draw.text((left, H - 96), "CASSETTE", font=font(FONT_MED, 24), fill=ink)
    gfont = font(FONT_REG, 24)
    gw = draw.textlength(genre, font=gfont)
    draw.text((W - 56 - gw, H - 96), genre, font=gfont, fill=ink)


def photo_panel(cover_path: Path) -> Image.Image:
    """Take a rectangular crop from inside a circular cover. No disc edge."""
    im = Image.open(cover_path).convert("RGB")
    arr = np.asarray(im).astype(np.int16)
    lum = arr.mean(axis=2)
    mask = lum > 16
    ys, xs = np.where(mask)
    cx = int((xs.min() + xs.max()) / 2)
    cy = int((ys.min() + ys.max()) / 2)
    radius = int(min(xs.max() - xs.min(), ys.max() - ys.min()) / 2) - 8
    # Largest portrait rectangle that stays inside the circle.
    front_w = W - SPINE
    aspect = H / front_w
    # half-diagonal of the rect must be < radius
    half_w = int(radius / np.sqrt(1 + aspect * aspect)) - 4
    half_h = int(half_w * aspect)
    box = (cx - half_w, cy - half_h, cx + half_w, cy + half_h)
    crop = im.crop(box)
    return crop.resize((front_w, H), Image.Resampling.LANCZOS)


def card_my_favorite_things(rel):
    card = base_card(TEXTURES / "jcard-black-paper.jpg")
    spine(card, rel["catalogue"], rel["artist"], (18, 18, 18), (236, 232, 224))
    y = draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (244, 242, 236), (196, 192, 184))
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    # Rectangular bars from the release colours, set below the title.
    top = max(y + 48, 620)
    draw.rectangle((left, top, W - 56, top + 96), fill=(244, 242, 236))
    draw.rectangle((left, top + 116, W - 56, top + 212), fill=(244, 242, 236))
    draw.text((left + 28, top + 24), "ART", font=font(FONT_BOLD, 44), fill=(16, 16, 16))
    draw.text((left + 28, top + 140), "NOUVEAUX", font=font(FONT_BOLD, 44), fill=(16, 16, 16))
    footer(card, rel["genre"], (196, 192, 184))
    return card


def card_time_is(rel):
    card = base_card(TEXTURES / "jcard-charcoal-fog.jpg")
    spine(card, rel["catalogue"], rel["artist"], (22, 22, 24), (230, 224, 214))
    y = draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (236, 230, 220), (186, 180, 170))
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    top = max(y + 56, 560)
    draw.rectangle((left, top, left + 240, top + 150), fill=(232, 224, 210))
    draw.text((left + 36, top + 38), "DW", font=font(FONT_BOLD, 68), fill=(28, 26, 24))
    footer(card, rel["genre"], (186, 180, 170))
    return card


def card_pitch_black(rel):
    card = base_card(TEXTURES / "jcard-ink-corner.jpg")
    spine(card, rel["catalogue"], rel["artist"], (28, 28, 28), (240, 236, 228))
    draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (18, 18, 18), (70, 68, 64))
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    y = 620
    for i, track in enumerate(rel.get("tracks") or [], start=1):
        draw.text((left, y), f"{i}   {track['title']}", font=font(FONT_REG, 28), fill=(32, 30, 28))
        y += 44
    footer(card, rel["genre"], (40, 38, 36))
    return card


def card_classic_jazz(rel):
    card = base_card(TEXTURES / "jcard-black-paper.jpg")
    spine(card, rel["catalogue"], rel["artist"], (16, 16, 16), (232, 224, 210))
    y = draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (236, 228, 214), (176, 168, 156))
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    top = max(y + 80, 640)
    draw.rectangle((left, top, W - 56, top + 8), fill=(214, 196, 150))
    draw.text((left, top + 36), "JAZZ", font=font(FONT_BOLD, 92), fill=(214, 196, 150))
    footer(card, rel["genre"], (176, 168, 156))
    return card


def card_summer_madness(rel):
    card = base_card(TEXTURES / "jcard-cream-paper.jpg")
    spine(card, rel["catalogue"], rel["artist"], (36, 32, 28), (244, 238, 228))
    y = draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (22, 20, 18), (84, 76, 68))
    draw = ImageDraw.Draw(card)
    left = SPINE + 56
    top = max(y + 40, 520)
    draw.rectangle((left, top, W - 56, top + 10), fill=(28, 26, 24))
    footer(card, rel["genre"], (84, 76, 68))
    return card


def card_blue_note(rel):
    card = base_card(TEXTURES / "jcard-cream-paper.jpg")
    blue = cover_fill(TEXTURES / "jcard-blue-paper.jpg", (W, H))
    card.paste(blue.crop((0, 0, SPINE, H)), (0, 0))
    # Blue field on the lower front, rectangular, not a label.
    front = blue.crop((SPINE, 1180, W, H))
    card.paste(front, (SPINE, 1180))
    spine(card, rel["catalogue"], rel["artist"], (46, 92, 140), (244, 240, 230))
    draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (18, 18, 18), (46, 92, 140), accent=(46, 92, 140))
    footer(card, rel["genre"], (244, 240, 230))
    return card


def card_photo(rel, cover_name):
    card = Image.new("RGB", (W, H), (12, 12, 12))
    photo = photo_panel(ROOT / cover_name)
    card.paste(photo, (SPINE, 0))
    # Darken the lower photo so type stays readable.
    shade = Image.new("RGB", (W - SPINE, 520), (8, 8, 10))
    card.paste(Image.blend(card.crop((SPINE, H - 520, W, H)), shade, 0.55), (SPINE, H - 520))
    spine(card, rel["catalogue"], rel["artist"], (10, 10, 12), (236, 230, 222))
    draw_front(card, rel["artist"], rel["title"], rel["catalogue"], (248, 244, 238), (220, 214, 206))
    footer(card, rel["genre"], (236, 230, 222))
    return card


BUILDERS = {
    "my-favorite-things": card_my_favorite_things,
    "time-is": card_time_is,
    "pitch-black": card_pitch_black,
    "classic-jazz": card_classic_jazz,
    "summer-madness": card_summer_madness,
    "lt-invades-blue-note": card_blue_note,
    "you-are-love": lambda rel: card_photo(rel, "you-are-love-cover.webp"),
    "j-adore": lambda rel: card_photo(rel, "j-adore-cover.webp"),
}


def main():
    data = json.loads(CATALOG.read_text())
    by_id = {rel["id"]: rel for rel in data["releases"]}
    OUT.mkdir(parents=True, exist_ok=True)
    preview = Path("/tmp/cassette-work/jcards")
    preview.mkdir(parents=True, exist_ok=True)
    for rid in NEW_IDS:
        rel = by_id[rid]
        card = BUILDERS[rid](rel)
        card.save(OUT / f"{rid}.webp", "WEBP", quality=92, method=6)
        card.resize((510, 1014), Image.Resampling.LANCZOS).save(preview / f"{rid}.jpg", quality=90)
        print(f"designed {rel['catalogue']} {rid}")


if __name__ == "__main__":
    main()
