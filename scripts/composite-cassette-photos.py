#!/usr/bin/env python3
"""Composite Club Copy J-cards and labels onto real cassette photographs.

Case: DiscoA340, Blank Maxell Compact Cassette Case (Back)
  https://commons.wikimedia.org/wiki/File:Blank_Maxell_Compact_Cassette_Case_(Back).jpg
  CC0 1.0
Tape: Namroud Gorguis, black cassette with a blank label
  https://unsplash.com/photos/photo-of-black-and-brown-cassette-tape-FZWivbri0Xk
  Unsplash License

The case photograph is stood upright, masked to the rounded shell, and
printed with our J-card behind the clear lid. The cassette photograph keeps
its shell, and our label covers the blank label, including the chamfered
corners. No image generator.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CARDS = ROOT / "scripts" / "cassette-mockups" / "cards"
PHOTOS = ROOT / "scripts" / "cassette-mockups" / "photos"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"

BG = (246, 245, 242)

# Upright case, clockwise from the top-left. Spine is the thin left edge.
# Outer corners follow the plastic, inside the cast shadow.
CASE_OUTER = [(334, 354), (2534, 374), (2536, 3754), (332, 3774)]
CASE_RADIUS = 52
# J-card sits just inside the clear lip and covers the photographed insert.
CASE_CARD = [(530, 450), (2496, 460), (2492, 3704), (526, 3712)]
CASE_CARD_RADIUS = 34

# Unsplash cassette, landscape, head section at the bottom.
TAPE_BOX = (1278, 887, 2702, 1778)
LABEL_BOX = (1363, 953, 2630, 1537)
WINDOW_BOX = (1585, 1188, 2405, 1405)


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def perspective_coeffs(src, dst):
    matrix = []
    for (sx, sy), (dx, dy) in zip(src, dst):
        matrix.append([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy])
        matrix.append([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy])
    a = np.asarray(matrix, dtype=np.float64)
    b = np.asarray(src, dtype=np.float64).reshape(8)
    return np.linalg.solve(a, b)


def warp(im: Image.Image, dst_quad, canvas_size) -> Image.Image:
    src = [(0, 0), (im.width, 0), (im.width, im.height), (0, im.height)]
    coeffs = perspective_coeffs(src, dst_quad)
    return im.transform(canvas_size, Image.Transform.PERSPECTIVE, coeffs, Image.Resampling.BICUBIC)


def quad_mask(size, quad) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon(quad, fill=255)
    return mask


def rounded_case_mask(size, quad, radius: int) -> Image.Image:
    """Hand-fitted rounded outline. Corners are circular arcs, not a box."""
    scale = 3
    big = (size[0] * scale, size[1] * scale)
    mask = Image.new("L", big, 0)
    draw = ImageDraw.Draw(mask)
    pts = [(x * scale, y * scale) for x, y in quad]
    r = radius * scale
    draw.polygon(pts, fill=255)
    # Cut square corners back to the photographed radius.
    corners = [
        (pts[0], 180, 270),
        (pts[1], 270, 360),
        (pts[2], 0, 90),
        (pts[3], 90, 180),
    ]
    for (cx, cy), start, end in corners:
        # Clear the square corner, then restore the quarter disc.
        if start == 180:
            box = (cx, cy, cx + 2 * r, cy + 2 * r)
            clear = (cx, cy, cx + r, cy + r)
        elif start == 270:
            box = (cx - 2 * r, cy, cx, cy + 2 * r)
            clear = (cx - r, cy, cx, cy + r)
        elif start == 0:
            box = (cx - 2 * r, cy - 2 * r, cx, cy)
            clear = (cx - r, cy - r, cx, cy)
        else:
            box = (cx, cy - 2 * r, cx + 2 * r, cy)
            clear = (cx, cy - r, cx + r, cy)
        draw.rectangle(clear, fill=0)
        draw.pieslice(box, start, end, fill=255)
    mask = mask.resize(size, Image.Resampling.LANCZOS)
    return mask.filter(ImageFilter.GaussianBlur(0.6))


def upright_box(box, src_h: int):
    """Map a landscape box into the photo after a clockwise quarter turn."""
    x0, y0, x1, y1 = box
    return (src_h - y1, x0, src_h - y0, x1)


def fit_lines(draw, text, path, max_w, max_lines, start, minimum):
    size = start
    while size >= minimum:
        fnt = font(path, size)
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
        if len(lines) <= max_lines and all(draw.textlength(line, font=fnt) <= max_w for line in lines):
            return fnt, lines
        size -= 1
    fnt = font(path, minimum)
    return fnt, [text]


def shell_label(artist: str, title: str, catalogue: str, label_box, window_box) -> Image.Image:
    """Upright label. Type sits in the full-width bands above and below the window."""
    x0, y0, x1, y1 = label_box
    w, h = x1 - x0, y1 - y0
    im = Image.new("RGBA", (w, h), (244, 240, 232, 255))
    draw = ImageDraw.Draw(im)
    wx0 = window_box[0] - x0
    wy0 = window_box[1] - y0
    wx1 = window_box[2] - x0
    wy1 = window_box[3] - y0
    margin = 32
    max_w = w - margin * 2
    ink = (28, 24, 20, 255)
    top_limit = wy0 - 16
    artist_font, artist_lines = fit_lines(draw, artist, FONT_REG, max_w, 1, 30, 18)
    title_font, title_lines = fit_lines(draw, title, FONT_BOLD, max_w, 3, 32, 18)
    block_h = (
        len(artist_lines) * (artist_font.size + 4)
        + 10
        + len(title_lines) * (title_font.size + 4)
    )
    y = max(22, (top_limit - block_h) // 2)
    for line in artist_lines:
        draw.text((margin, y), line, font=artist_font, fill=ink)
        y += artist_font.size + 4
    y += 10
    for line in title_lines:
        draw.text((margin, y), line, font=title_font, fill=ink)
        y += title_font.size + 4
    cat_font = font(FONT_MED, 26)
    cat_y = wy1 + max(28, (h - wy1 - cat_font.size) // 2)
    draw.text((margin, cat_y), catalogue, font=cat_font, fill=ink)
    hole = Image.new("L", (w, h), 255)
    ImageDraw.Draw(hole).rounded_rectangle((wx0, wy0, wx1, wy1), radius=18, fill=0)
    im.putalpha(hole)
    return im


def light_label(label: Image.Image, photo: Image.Image, label_box) -> Image.Image:
    """Carry the photograph's label shading onto our printed label."""
    shade = photo.crop(label_box).convert("L").filter(ImageFilter.GaussianBlur(8))
    lum = np.asarray(shade).astype(np.float32)
    mid = float(np.median(lum)) or 1.0
    factor = np.clip(lum / mid, 0.88, 1.08)
    rgb = np.asarray(label.convert("RGB")).astype(np.float32)
    lit = np.clip(rgb * factor[..., None], 0, 255).astype(np.uint8)
    out = Image.fromarray(lit, "RGB").convert("RGBA")
    out.putalpha(label.getchannel("A"))
    return out


def label_cover_mask(size, label_box) -> Image.Image:
    """Cover the photographed label, including its dark border and chamfered corners."""
    x0, y0, x1, y1 = label_box
    # The source label is a hair larger than the yellow face, and the two
    # right-hand corners are cut on a diagonal.
    pad = 11
    chamfer = 46
    x0 -= pad
    y0 -= pad
    x1 += pad
    y1 += pad
    poly = [
        (x0, y0),
        (x1 - chamfer, y0),
        (x1, y0 + chamfer),
        (x1, y1 - chamfer),
        (x1 - chamfer, y1),
        (x0, y1),
    ]
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon(poly, fill=255)
    return mask


def neutralize_rim(photo: Image.Image, case_mask: Image.Image, card_mask: Image.Image) -> Image.Image:
    """Shift grey studio background showing through the clear rim to near-white."""
    arr = np.asarray(photo).astype(np.float32)
    h, w = arr.shape[:2]
    # Sample the photographed background just outside the case.
    samples = np.concatenate(
        [
            arr[20:80, 20:80].reshape(-1, 3),
            arr[20:80, w - 80 : w - 20].reshape(-1, 3),
            arr[h - 80 : h - 20, 20:80].reshape(-1, 3),
            arr[h - 80 : h - 20, w - 80 : w - 20].reshape(-1, 3),
        ],
        axis=0,
    )
    src_bg = np.median(samples, axis=0)
    dst = np.array(BG, dtype=np.float32)
    delta = dst - src_bg
    case = np.asarray(case_mask).astype(np.float32) / 255.0
    card = np.asarray(card_mask).astype(np.float32) / 255.0
    rim = np.clip(case - card, 0, 1)
    dist = np.linalg.norm(arr - src_bg, axis=2)
    # Clear plastic that is mostly the grey background moves toward near-white.
    # Specular highlights and dark edges stay where they are.
    weight = np.clip(1.0 - dist / 46.0, 0, 1) * rim
    shifted = arr + delta * weight[..., None]
    return Image.fromarray(np.clip(shifted, 0, 255).astype(np.uint8), "RGB")


def lid_highlight(photo: Image.Image, card_mask: Image.Image) -> Image.Image:
    """Soft specular from the photographed clear lid, with the insert blurred away."""
    printed = card_mask.point(lambda v: 255 if v > 20 else 0)
    flat = photo.filter(ImageFilter.GaussianBlur(18))
    cleaned = Image.composite(flat, photo, printed)
    lum = cleaned.convert("L")
    blur = lum.filter(ImageFilter.GaussianBlur(10))
    a = np.asarray(lum).astype(np.int16)
    b = np.asarray(blur).astype(np.int16)
    lift = np.clip((a - b - 6) * 2.2, 0, 255).astype(np.uint8)
    hi = Image.fromarray(lift, "L")
    hi = ImageChops.multiply(hi, card_mask)
    return hi.filter(ImageFilter.GaussianBlur(1.4))


def seat_card(canvas: Image.Image, card_mask: Image.Image) -> Image.Image:
    """Thin soft shadow where the card meets the clear rim."""
    edge = card_mask.filter(ImageFilter.GaussianBlur(7))
    inner = card_mask.filter(ImageFilter.MinFilter(9))
    ring = np.clip(
        np.asarray(edge).astype(np.int16) - np.asarray(inner).astype(np.int16),
        0,
        255,
    ).astype(np.uint8)
    ring = Image.fromarray(ring, "L").filter(ImageFilter.GaussianBlur(2.2))
    shade = Image.new("RGB", canvas.size, (28, 26, 24))
    return Image.composite(shade, canvas, ring.point(lambda v: int(v * 0.28)))


def prepare_case(front: Image.Image) -> Image.Image:
    photo = Image.open(PHOTOS / "case-back.jpg").convert("RGB").rotate(-90, expand=True)
    case_mask = rounded_case_mask(photo.size, CASE_OUTER, CASE_RADIUS)
    card_mask = rounded_case_mask(photo.size, CASE_CARD, CASE_CARD_RADIUS)
    photo = neutralize_rim(photo, case_mask, card_mask)

    # Fit the card to the opening. The card art is already the opening's shape.
    card = front.convert("RGB")
    warped = warp(card, CASE_CARD, photo.size)
    canvas = photo.copy()
    canvas.paste(warped, (0, 0), card_mask)
    canvas = seat_card(canvas, card_mask)

    hi = lid_highlight(Image.open(PHOTOS / "case-back.jpg").convert("RGB").rotate(-90, expand=True), card_mask)
    # Screen a restrained highlight so artwork colour stays put.
    base = np.asarray(canvas).astype(np.float32)
    lift = np.asarray(hi).astype(np.float32) / 255.0
    screened = 255.0 - (255.0 - base) * (1.0 - lift[..., None] * 0.46)
    canvas = Image.fromarray(np.clip(screened, 0, 255).astype(np.uint8), "RGB")

    out = canvas.convert("RGBA")
    out.putalpha(case_mask)
    return crop_alpha(out)


def prepare_tape(artist: str, title: str, catalogue: str) -> Image.Image:
    photo = Image.open(PHOTOS / "cassette-front.jpg").convert("RGB")
    src_h = photo.height
    photo = photo.rotate(-90, expand=True)
    label_box = upright_box(LABEL_BOX, src_h)
    window_box = upright_box(WINDOW_BOX, src_h)
    tape_box = upright_box(TAPE_BOX, src_h)

    # Paint over the whole photographed label first, including chamfered corners.
    cover = label_cover_mask(photo.size, label_box)
    # Leave the window open so the photographed hubs and tape stay visible.
    ImageDraw.Draw(cover).rounded_rectangle(window_box, radius=16, fill=0)
    cover = cover.filter(ImageFilter.GaussianBlur(0.4))
    cream = Image.new("RGB", photo.size, (244, 240, 232))
    canvas = Image.composite(cream, photo, cover)

    label = shell_label(artist, title, catalogue, label_box, window_box)
    label = light_label(label, photo, label_box)
    canvas = canvas.convert("RGBA")
    canvas.paste(label, (label_box[0], label_box[1]), label)

    x0, y0, x1, y1 = tape_box
    mask = Image.new("L", photo.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((x0, y0, x1, y1), radius=46, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(0.7))
    canvas.putalpha(mask)
    return canvas.crop((x0 - 8, y0 - 8, x1 + 8, y1 + 8))


def crop_alpha(im: Image.Image) -> Image.Image:
    alpha = np.asarray(im.getchannel("A"))
    ys, xs = np.where(alpha > 12)
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def contact_shadow(size, box, blur=28, opacity=70) -> Image.Image:
    shadow = Image.new("L", size, 0)
    draw = ImageDraw.Draw(shadow)
    x0, y0, x1, y1 = box
    draw.ellipse((x0 + 18, y1 - 28, x1 - 10, y1 + 36), fill=opacity)
    return shadow.filter(ImageFilter.GaussianBlur(blur))


def compose(rid: str, artist: str, title: str, catalogue: str) -> Image.Image:
    front = Image.open(CARDS / f"{rid}-front.png")
    case = prepare_case(front)
    tape = prepare_tape(artist, title, catalogue)

    frame = 1600
    target_w = int(frame * 0.88)
    gap = 46
    case_w = int((target_w - gap) * 0.54)
    tape_w = target_w - gap - case_w
    case_h = int(case.height * case_w / case.width)
    tape_h = int(tape.height * tape_w / tape.width)
    case = case.resize((case_w, case_h), Image.Resampling.LANCZOS)
    tape = tape.resize((tape_w, tape_h), Image.Resampling.LANCZOS)

    bg = Image.new("RGB", (frame, frame), BG)
    total_h = max(case_h, tape_h)
    top = (frame - total_h) // 2
    case_x = (frame - target_w) // 2
    tape_x = case_x + case_w + gap
    case_y = top + (total_h - case_h) // 2
    tape_y = top + (total_h - tape_h) // 2

    shadow = Image.fromarray(
        np.maximum(
            np.asarray(contact_shadow((frame, frame), (case_x, case_y, case_x + case_w, case_y + case_h))),
            np.asarray(contact_shadow((frame, frame), (tape_x, tape_y, tape_x + tape_w, tape_y + tape_h))),
        ),
        "L",
    )
    shade = Image.new("RGB", (frame, frame), (210, 208, 204))
    bg = Image.composite(shade, bg, shadow)
    bg.paste(case, (case_x, case_y), case)
    bg.paste(tape, (tape_x, tape_y), tape)
    return bg


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: composite-cassette-photos.py <id> <out.png>")
    rid, dest = sys.argv[1], Path(sys.argv[2])
    import json

    catalog = json.loads((ROOT / "data" / "catalog.json").read_text())
    rel = next(item for item in catalog["releases"] if item["id"] == rid)
    image = compose(rid, rel["artist"], rel["title"], rel["catalogue"])
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest)
    print(f"composited {rid} -> {dest}")


if __name__ == "__main__":
    main()
