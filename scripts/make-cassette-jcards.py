#!/usr/bin/env python3
"""Make cassette J-cards and shell labels from the catalog.

Six releases keep their real square cover, printed at the full width of
the card, with a flat panel sampled from the art.

The other eight originals are dubplates, record labels, or picture discs.
Seven are converted into a flat rectangular card: the disc, circular edge,
spindle hole, and grooves are removed, and the original colours, graphics,
and lettering are re-laid edge to edge. No new imagery, and no picture of
a record. J'adore uses the backup, because a clean rectangular conversion
of that picture disc did not come out: one flat colour, artist and title
on embossed label-maker strips.

No track lists are added beyond lettering that is already on the original
label. Shell labels stay plain: artist, title, catalogue number.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "data" / "catalog.json"
OUT = ROOT / "scripts" / "cassette-mockups" / "cards"

# Card front matches the photographed case opening. The spine is not shown
# from straight on, so the front card carries the full design.
FRONT = (1400, 2340)
SPINE = (340, 2340)
LABEL = (1600, 520)

FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
FONT_SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_SANS_REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"
FONT_DYMO = "/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf"

REAL_ART = {
    "setting-sun",
    "most-gutter",
    "art-nouveaux",
    "art-nouveaux-2",
    "modern-sounds",
    "tell-me",
}

# How each of the eight was made, written beside the cards for the report.
METHOD = {
    "my-favorite-things": "conversion",
    "time-is": "conversion",
    "lt-invades-blue-note": "conversion",
    "pitch-black": "conversion",
    "you-are-love": "conversion",
    "classic-jazz": "conversion",
    "j-adore": "label-maker backup",
    "summer-madness": "conversion",
}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def wrap(draw: ImageDraw.ImageDraw, text: str, fnt, max_w: int) -> list[str]:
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


def fit(draw, text, path, max_w, max_lines, start, minimum=28):
    size = start
    while size > minimum:
        fnt = font(path, size)
        lines = wrap(draw, text, fnt, max_w)
        if len(lines) <= max_lines and all(draw.textlength(line, font=fnt) <= max_w for line in lines):
            return fnt, lines
        size -= 2
    fnt = font(path, minimum)
    return fnt, wrap(draw, text, fnt, max_w)


def sample_panel(cover: Image.Image) -> tuple[int, int, int]:
    """Flat panel colour taken from the cover itself, not a washed edge average."""
    arr = np.asarray(cover.convert("RGB"))
    h, w = arr.shape[:2]
    # Inset past a pale border so the panel keeps the artwork's own colour.
    inset = arr[h // 12 : h - h // 12, w // 12 : w - w // 12]
    pixels = inset.reshape(-1, 3)
    # Use the median of the more saturated half so a cream margin cannot dull the red.
    sat = pixels.max(axis=1) - pixels.min(axis=1)
    chosen = pixels[sat >= np.median(sat)]
    if len(chosen) < 20:
        chosen = pixels
    med = np.median(chosen, axis=0)
    return tuple(int(v) for v in med)


def ink_for(paper: tuple[int, int, int]) -> tuple[int, int, int]:
    lum = 0.2126 * paper[0] + 0.7152 * paper[1] + 0.0722 * paper[2]
    return (28, 24, 20) if lum > 140 else (236, 232, 224)


def spine_image(paper, ink, catalogue: str, title: str) -> Image.Image:
    im = Image.new("RGB", SPINE, paper)
    label = f"{catalogue}   {title}"
    fnt = font(FONT_MED, 42)
    text = Image.new("RGBA", (SPINE[1], SPINE[0]), (0, 0, 0, 0))
    td = ImageDraw.Draw(text)
    td.text((48, 78), label, font=fnt, fill=ink + (255,))
    text = text.rotate(90, expand=True)
    im.paste(text, (0, 0), text)
    return im


def label_image(artist: str, title: str, catalogue: str) -> Image.Image:
    paper, ink = (244, 240, 232), (28, 24, 20)
    im = Image.new("RGB", LABEL, paper)
    draw = ImageDraw.Draw(im)
    draw.rectangle((0, 0, LABEL[0] - 1, LABEL[1] - 1), outline=ink, width=3)
    draw.text((48, 56), artist, font=font(FONT_MED, 54), fill=ink)
    title_font, lines = fit(draw, title, FONT_BOLD, LABEL[0] - 96, 2, 78, 36)
    y = 140
    for line in lines:
        draw.text((48, y), line, font=title_font, fill=ink)
        y += title_font.size + 8
    draw.text((48, LABEL[1] - 100), catalogue, font=font(FONT_REG, 42), fill=ink)
    return im


def cover_path(rel: dict) -> Path:
    return ROOT / rel["cover"]


def load_cover(rel: dict) -> Image.Image:
    return Image.open(cover_path(rel)).convert("RGB")


def rounded_mask(size, radius) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return mask


def paste_sticker(card: Image.Image, sticker: Image.Image, xy, scale: float):
    sticker = sticker.convert("RGBA")
    w = max(1, int(sticker.width * scale))
    h = max(1, int(sticker.height * scale))
    sticker = sticker.resize((w, h), Image.Resampling.LANCZOS)
    mask = rounded_mask(sticker.size, radius=max(6, h // 8))
    card.paste(sticker.convert("RGB"), xy, mask)


def keep_large(mask: np.ndarray, min_size: int = 40) -> np.ndarray:
    """Drop specks. Keeps connected marks of at least min_size pixels."""
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    out = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not visited[y, x]:
                comp = []
                q = [(y, x)]
                visited[y, x] = True
                qi = 0
                while qi < len(q):
                    cy, cx = q[qi]
                    qi += 1
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) >= min_size:
                    for cy, cx in comp:
                        out[cy, cx] = True
    return out


def extract_light_mark(im: Image.Image, box, floor=48, ceiling=150) -> Image.Image:
    """Lift a light logo off a dark ground. Returns RGBA."""
    crop = im.crop(box).convert("RGB")
    arr = np.asarray(crop).astype(np.float32)
    lum = arr.mean(axis=2)
    alpha = np.clip((lum - floor) / (ceiling - floor), 0, 1)
    # Keep the logo's own light ink, not the dark ground.
    rgba = np.dstack([arr, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def extract_dark_mark(im: Image.Image, box, floor=40, ceiling=170) -> Image.Image:
    """Lift a dark logo or drawing off a light ground. Returns RGBA."""
    crop = im.crop(box).convert("RGB")
    arr = np.asarray(crop).astype(np.float32)
    lum = arr.mean(axis=2)
    alpha = np.clip((ceiling - lum) / (ceiling - floor), 0, 1)
    rgba = np.dstack([arr, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def disc_radius(im: Image.Image) -> float:
    """Radius of the picture, measured on the bright upper third of the disc."""
    lum = np.asarray(im.convert("RGB")).mean(axis=2)
    h, w = lum.shape
    row = lum[h // 3]
    left = next(x for x in range(w) if row[x] > 28)
    right = next(x for x in range(w - 1, 0, -1) if row[x] > 28)
    return (right - left) / 2.0


def picture_rectangle(im: Image.Image) -> Image.Image:
    """Cut a portrait rectangle from inside the disc and scale it to the card.

    The rectangle's corners sit just inside the circular edge, so the card
    is filled with the original photograph and never reads as a circle.
    """
    im = im.convert("RGB")
    w, h = im.size
    radius = disc_radius(im) - 10
    aspect = FRONT[0] / FRONT[1]
    rect_h = 2 * radius / math.sqrt(1 + aspect * aspect)
    rect_w = rect_h * aspect
    cx, cy = w / 2, h / 2
    box = (
        int(round(cx - rect_w / 2)),
        int(round(cy - rect_h / 2)),
        int(round(cx + rect_w / 2)),
        int(round(cy + rect_h / 2)),
    )
    return im.crop(box).resize(FRONT, Image.Resampling.LANCZOS)


def embossed_strip(text: str, size: int, fill, max_w: int) -> Image.Image:
    """Glossy label-maker strip with raised white capitals and a thick edge."""
    text = text.upper()
    probe = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    while size > 28:
        fnt = font(FONT_DYMO, size)
        widths = [probe.textlength(ch, font=fnt) for ch in text]
        gap = size * 0.18
        total = sum(widths) + gap * max(0, len(text) - 1)
        pad_x = int(size * 0.72)
        if total + pad_x * 2 <= max_w:
            break
        size -= 2
    fnt = font(FONT_DYMO, size)
    widths = [probe.textlength(ch, font=fnt) for ch in text]
    gap = size * 0.18
    total = sum(widths) + gap * max(0, len(text) - 1)
    pad_x = int(size * 0.72)
    pad_y = int(size * 0.42)
    sw, sh = int(total + pad_x * 2), int(size + pad_y * 2)
    lip = 7
    im = Image.new("RGBA", (sw + lip, sh + lip), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    radius = max(8, sh // 7)
    # Thickness: a darker lip under the right and bottom edges.
    draw.rounded_rectangle((lip, lip, sw + lip - 1, sh + lip - 1), radius=radius, fill=(10, 10, 12, 255))
    # Glossy body, lighter along the top.
    body = Image.new("RGB", (sw, sh), fill)
    px = body.load()
    for y in range(sh):
        t = y / max(1, sh - 1)
        lift = int(38 * (1 - t) - 16 * t)
        for x in range(sw):
            px[x, y] = tuple(max(0, min(255, c + lift)) for c in fill)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw - 1, sh - 1), radius=radius, fill=255)
    im.paste(body, (0, 0), mask)
    draw = ImageDraw.Draw(im)
    draw.rounded_rectangle((1, 1, sw - 2, sh - 2), radius=radius, outline=(255, 255, 255, 70), width=2)
    draw.line((radius, 4, sw - radius, 4), fill=(255, 255, 255, 110), width=2)
    tx = pad_x
    ty = pad_y - 4
    for ch, cw in zip(text, widths):
        # Raised capitals: dark seat, bright crown, white face.
        draw.text((tx + 2, ty + 3), ch, font=fnt, fill=(0, 0, 0, 210))
        draw.text((tx - 1, ty - 2), ch, font=fnt, fill=(255, 255, 255, 230))
        draw.text((tx, ty), ch, font=fnt, fill=(248, 248, 244, 255))
        tx += cw + gap
    return im


def paste_centered(card: Image.Image, strip: Image.Image, y: int):
    x = (card.width - strip.width) // 2
    card.paste(strip, (x, y), strip)


def label_maker_card(paper, strip, artist: str, title: str) -> Image.Image:
    """Backup: flat card, artist and title on large embossed label-maker strips."""
    card = Image.new("RGB", FRONT, paper)
    artist_strip = embossed_strip(artist, 108, strip, FRONT[0] - 160)
    title_strip = embossed_strip(title, 96, strip, FRONT[0] - 160)
    gap = 48
    block = artist_strip.height + gap + title_strip.height
    y = (FRONT[1] - block) // 2
    paste_centered(card, artist_strip, y)
    paste_centered(card, title_strip, y + artist_strip.height + gap)
    return card


def add_release_strips(card: Image.Image, artist: str, title: str, y: int, strip=(36, 36, 40)):
    """Embossed label-maker strips so a logo-only front still names the release."""
    artist_strip = embossed_strip(artist, 78, strip, FRONT[0] - 180)
    title_strip = embossed_strip(title, 70, strip, FRONT[0] - 180)
    paste_centered(card, artist_strip, y)
    paste_centered(card, title_strip, y + artist_strip.height + 28)


def convert_my_favorite_things(rel: dict) -> Image.Image:
    src = load_cover(rel)
    paper = (228, 228, 230)
    card = Image.new("RGB", FRONT, paper)
    # The two original label-maker strips, lifted off the white dubplate.
    art = src.crop((286, 270, 588, 354))
    nouveaux = src.crop((448, 362, 912, 446))
    art_s = art.resize((int(art.width * 2.7), int(art.height * 2.7)), Image.Resampling.LANCZOS)
    nou_s = nouveaux.resize((int(nouveaux.width * 2.45), int(nouveaux.height * 2.45)), Image.Resampling.LANCZOS)
    # Keep the original stagger, centred as a pair on the full card.
    pair_w = max(art_s.width, nou_s.width) + 80
    left = (FRONT[0] - pair_w) // 2
    paste_sticker(card, art, (left, 640), 2.7)
    paste_sticker(card, nouveaux, (left + pair_w - nou_s.width, 900), 2.45)
    add_release_strips(card, rel["artist"], rel["title"], 1760, strip=(28, 28, 30))
    return card


def convert_time_is(rel: dict) -> Image.Image:
    src = load_cover(rel)
    paper = (22, 24, 23)
    card = Image.new("RGB", FRONT, paper)
    sticker = src.crop((688, 868, 956, 932))
    sw = int(sticker.width * 2.6)
    paste_sticker(card, sticker, ((FRONT[0] - sw) // 2, 980), 2.6)
    add_release_strips(card, rel["artist"], rel["title"], 1760, strip=(78, 78, 82))
    return card


def convert_classic_jazz(rel: dict) -> Image.Image:
    src = load_cover(rel)
    paper = (24, 24, 24)
    card = Image.new("RGB", FRONT, paper)
    crop = src.crop((838, 408, 1088, 528)).convert("RGB")
    arr = np.asarray(crop).astype(np.float32)
    lum = arr.mean(axis=2)
    alpha = np.clip((lum - 62) / (150 - 62), 0, 1)
    mask = keep_large(alpha > 0.15, min_size=40)
    alpha[~mask] = 0.0
    logo = Image.fromarray(np.dstack([arr, alpha * 255]).astype(np.uint8), "RGBA")
    logo = logo.resize((820, int(820 * logo.height / logo.width)), Image.Resampling.LANCZOS)
    x = (FRONT[0] - logo.width) // 2
    card.paste(logo, (x, 760), logo)
    add_release_strips(card, rel["artist"], rel["title"], 1680, strip=(78, 78, 82))
    return card


def convert_summer_madness(rel: dict) -> Image.Image:
    src = load_cover(rel)
    paper = (246, 246, 244)
    ink = (18, 18, 18)
    card = Image.new("RGB", FRONT, paper)
    logo = extract_dark_mark(src, (350, 190, 880, 520), floor=30, ceiling=200)
    logo = logo.resize((980, int(980 * logo.height / logo.width)), Image.Resampling.LANCZOS)
    card.paste(logo, ((FRONT[0] - logo.width) // 2, 340), logo)
    draw = ImageDraw.Draw(card)
    # Original lettering, reset flat now that the hole and the circle are gone.
    artist = "LT Drifta"
    title = "'Summer Madness'"
    af = font(FONT_SANS, 92)
    tf = font(FONT_SANS_REG, 64)
    draw.text(((FRONT[0] - draw.textlength(artist, font=af)) / 2, 1280), artist, font=af, fill=ink)
    draw.text(((FRONT[0] - draw.textlength(title, font=tf)) / 2, 1410), title, font=tf, fill=ink)
    cat = "VCR026D2"
    cf = font(FONT_SANS, 42)
    draw.text((140, 1188), cat, font=cf, fill=ink)
    dj = "FOR DJ USE ONLY"
    df = font(FONT_SANS, 36)
    draw.text(((FRONT[0] - draw.textlength(dj, font=df)) / 2, 1960), dj, font=df, fill=ink)
    return card


def convert_pitch_black(rel: dict) -> Image.Image:
    src = load_cover(rel)
    paper = (229, 230, 225)
    ink = (28, 28, 28)
    card = Image.new("RGB", FRONT, paper)
    logo = extract_dark_mark(src, (760, 368, 1010, 478), floor=35, ceiling=165)
    # Drop isolated specks and scratches that are not part of the logo.
    logo_arr = np.asarray(logo).copy()
    alpha = logo_arr[:, :, 3]
    logo_arr[alpha < 80, 3] = 0
    logo = Image.fromarray(logo_arr, "RGBA")
    logo = logo.resize((520, int(520 * logo.height / logo.width)), Image.Resampling.LANCZOS)
    card.paste(logo, (FRONT[0] - logo.width - 110, 220), logo)
    figure = extract_dark_mark(src, (560, 760, 1040, 1100), floor=30, ceiling=150)
    # Keep only the drawing. Drop the disc rim, the label ring, and stray type.
    fig = np.asarray(figure).copy()
    fh, fw = fig.shape[:2]
    src_arr = np.asarray(src)
    # Crop origin in the source image.
    ox, oy = 560, 760
    cy, cx = (src_arr.shape[0] - 1) / 2.0, (src_arr.shape[1] - 1) / 2.0
    radius = disc_radius(src) - 28
    yy, xx = np.mgrid[:fh, :fw]
    dist = np.sqrt((yy + oy - cy) ** 2 + (xx + ox - cx) ** 2)
    fig[dist > radius, 3] = 0
    # The centre label ring sits at the upper left of this crop.
    ring = np.sqrt((yy + oy - cy) ** 2 + (xx + ox - cx) ** 2)
    fig[ring < 210, 3] = 0
    figure = Image.fromarray(fig, "RGBA")
    figure = figure.resize((780, int(780 * figure.height / figure.width)), Image.Resampling.LANCZOS)
    card.paste(figure, (FRONT[0] - figure.width - 40, FRONT[1] - figure.height - 40), figure)
    draw = ImageDraw.Draw(card)
    lines = [
        "1.  Neighbourhood Spy    03:05",
        "2.  Primo    02:14",
        "3.  Pitch Black    06:00",
    ]
    mf = font(FONT_MONO, 36)
    y = 1480
    for line in lines:
        draw.text((120, y), line, font=mf, fill=ink)
        y += 58
    return card


def convert_blue_note(rel: dict) -> Image.Image:
    """Re-lay the Blue Note label as a rectangle. No disc, hole, or rim."""
    blue = (78, 122, 168)
    cream = (236, 232, 222)
    ink = (22, 22, 22)
    card = Image.new("RGB", FRONT, cream)
    draw = ImageDraw.Draw(card)
    band = 250
    draw.rectangle((0, 0, band, FRONT[1]), fill=blue)
    draw.rectangle((0, FRONT[1] - 280, FRONT[0], FRONT[1]), fill=blue)

    # BLUE, reading up the left band, as on the original label.
    blue_word = Image.new("RGBA", (900, 220), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blue_word)
    bf = font(FONT_SANS, 150)
    bd.text((20, 20), "BLUE", font=bf, fill=(236, 232, 222, 255))
    blue_word = blue_word.rotate(90, expand=True)
    card.paste(blue_word, (18, 620), blue_word)

    nf = font(FONT_SANS, 150)
    note = "NOTE"
    draw.text(((FRONT[0] - draw.textlength(note, font=nf)) / 2 + 40, FRONT[1] - 230), note, font=nf, fill=cream)

    arc = "THE FINEST IN JAZZ SINCE 1939"
    af = font(FONT_SANS, 42)
    draw.text((band + 70, 120), arc, font=af, fill=blue)

    draw.text((band + 70, 420), "TRACKS FROM", font=font(FONT_SANS, 40), fill=ink)
    draw.text((band + 70, 490), "SHADES OF BLUE", font=font(FONT_SANS, 78), fill=ink)
    draw.text((band + 70, 600), "LT DRIFTA INVADES BLUE NOTE", font=font(FONT_SANS, 40), fill=ink)

    tracks = [
        "1.  PLEASE SET ME AT EASE    4:51",
        "2.  MYSTIC BOUNCE    3:38",
    ]
    tf = font(FONT_SANS, 36)
    y = 1500
    for line in tracks:
        draw.text((band + 70, y), line, font=tf, fill=ink)
        y += 64
    return card


def convert_picture(rel: dict) -> Image.Image:
    return picture_rectangle(load_cover(rel))


def jadore_backup(rel: dict) -> Image.Image:
    """Picture-disc conversion did not come out clean, so use the backup.

    A portrait crop cuts the car. Filling the circle and extending the
    photograph left streaks, a smeared curb, and a false roof. The card
    is one flat dusk blue sampled from the original, with the artist and
    title on embossed label-maker strips.
    """
    src = np.asarray(load_cover(rel))
    h, w = src.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    inside = (xx - 602) ** 2 + (yy - 600) ** 2 < 500 ** 2
    paper = tuple(int(v) for v in np.median(src[inside], axis=0))
    return label_maker_card(paper, (16, 16, 18), rel["artist"], rel["title"])


CONVERTERS = {
    "my-favorite-things": convert_my_favorite_things,
    "time-is": convert_time_is,
    "lt-invades-blue-note": convert_blue_note,
    "pitch-black": convert_pitch_black,
    "you-are-love": convert_picture,
    "classic-jazz": convert_classic_jazz,
    "j-adore": jadore_backup,
    "summer-madness": convert_summer_madness,
}


def colours_of(front: Image.Image) -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    paper = sample_panel(front)
    return paper, ink_for(paper)


def real_art(rel: dict) -> tuple[Image.Image, Image.Image, Image.Image]:
    cover = load_cover(rel)
    paper = sample_panel(cover)
    ink = ink_for(paper)
    front = Image.new("RGB", FRONT, paper)
    art = cover.resize((FRONT[0], FRONT[0]), Image.Resampling.LANCZOS)
    front.paste(art, (0, 0))
    draw = ImageDraw.Draw(front)
    margin = 90
    max_w = FRONT[0] - margin * 2
    y = FRONT[0] + 80
    draw.text((margin, y), rel["artist"], font=font(FONT_REG, 40), fill=ink)
    title_font, lines = fit(draw, rel["title"], FONT_MED, max_w, 3, 56, 32)
    y += 70
    for line in lines:
        draw.text((margin, y), line, font=title_font, fill=ink)
        y += title_font.size + 10
    draw.text((margin, FRONT[1] - 120), rel["catalogue"], font=font(FONT_REG, 36), fill=ink)
    return front, spine_image(paper, ink, rel["catalogue"], rel["title"]), label_image(
        rel["artist"], rel["title"], rel["catalogue"]
    )


def converted(rel: dict) -> tuple[Image.Image, Image.Image, Image.Image]:
    front = CONVERTERS[rel["id"]](rel)
    paper, ink = colours_of(front)
    return front, spine_image(paper, ink, rel["catalogue"], rel["title"]), label_image(
        rel["artist"], rel["title"], rel["catalogue"]
    )


def cassette_releases():
    data = json.loads(CATALOG.read_text())
    return [rel for rel in data["releases"] if (rel.get("formats") or {}).get("cassette")]


def main():
    import sys

    OUT.mkdir(parents=True, exist_ok=True)
    wanted = set(sys.argv[1:])
    methods = []
    for rel in cassette_releases():
        if wanted and rel["id"] not in wanted:
            continue
        if rel["id"] in REAL_ART:
            front, spine, label = real_art(rel)
            method = "original art"
        elif rel["id"] in CONVERTERS:
            front, spine, label = converted(rel)
            method = METHOD[rel["id"]]
        else:
            raise SystemExit(f"no cassette card design for {rel['id']}")
        front.save(OUT / f"{rel['id']}-front.png")
        spine.save(OUT / f"{rel['id']}-spine.png")
        label.save(OUT / f"{rel['id']}-label.png")
        methods.append(f"{rel['id']}: {method}")
        print(f"card {rel['catalogue']} {rel['id']} ({method})")
    (OUT / "METHODS.txt").write_text("\n".join(methods) + "\n")


if __name__ == "__main__":
    main()
