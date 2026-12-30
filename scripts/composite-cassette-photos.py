#!/usr/bin/env python3
"""Composite Club Copy J-cards and labels onto real cassette photographs.

Case: DiscoA340, Blank Maxell Compact Cassette Case (Front – With Compact Cassette)
  https://commons.wikimedia.org/wiki/File:Blank_Maxell_Compact_Cassette_Case_(Front_–_With_Compact_Cassette).jpg
  CC0 1.0
Tape: Namroud Gorguis, black cassette with a blank label
  https://unsplash.com/photos/photo-of-black-and-brown-cassette-tape-FZWivbri0Xk
  Unsplash License

The photographs are cut out, stood upright, and printed with our own card
and label. Brand marks on the case insert are covered. No image generator.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CARDS = ROOT / "scripts" / "cassette-mockups" / "cards"
PHOTOS = ROOT / "scripts" / "cassette-mockups" / "photos"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"

# Upright case photo (source rotated clockwise). Quads clockwise from top-left.
# The photographed insert shows the spine card face-on, so the spine stays
# on that panel and the front card fills the opening beside it.
CASE_OUTER = [(292, 332), (2772, 318), (2796, 4252), (268, 4264)]
# Spine and front overlap by a few pixels so the Maxell insert cannot show
# through the seam between them.
CASE_FRONT = [(1062, 410), (2690, 398), (2702, 4155), (1050, 4166)]
CASE_SPINE = [(400, 430), (1074, 418), (1086, 4138), (392, 4150)]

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


def rotate_quad(quad, src_size, turns_clockwise: int):
    """Map landscape points into a photo rotated clockwise."""
    w, h = src_size
    out = []
    for x, y in quad:
        if turns_clockwise % 4 == 1:
            out.append((h - 1 - y, x))
        elif turns_clockwise % 4 == 2:
            out.append((w - 1 - x, h - 1 - y))
        elif turns_clockwise % 4 == 3:
            out.append((y, w - 1 - x))
        else:
            out.append((x, y))
    return out


def polygon_alpha(size, quad, feather=1.2) -> Image.Image:
    mask = quad_mask(size, quad)
    if feather:
        mask = mask.filter(ImageFilter.GaussianBlur(feather))
    return mask


def highlights(photo: Image.Image) -> Image.Image:
    """Specular streaks from the clear plastic, as a lighten overlay.

    The insert is blurred first. Letter edges on the Maxell card are local
    contrast, and a plain high-pass reprints them onto our artwork.
    """
    printed = Image.new("L", photo.size, 0)
    draw = ImageDraw.Draw(printed)
    draw.polygon(CASE_SPINE, fill=255)
    draw.polygon(CASE_FRONT, fill=255)
    flat = photo.filter(ImageFilter.GaussianBlur(14))
    cleaned = Image.composite(flat, photo, printed)
    lum = cleaned.convert("L")
    blur = lum.filter(ImageFilter.GaussianBlur(6))
    a = np.asarray(lum).astype(np.int16)
    b = np.asarray(blur).astype(np.int16)
    lift = np.clip((a - b - 4) * 4, 0, 255).astype(np.uint8)
    return Image.fromarray(lift, "L")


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


def upright_box(box, src_h: int):
    """Map a landscape box into the photo after a clockwise quarter turn."""
    x0, y0, x1, y1 = box
    return (src_h - y1, x0, src_h - y0, x1)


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
    # The window is tall once the tape stands up. The bands above and below it
    # are wide enough for the title; the strip beside the window is not.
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
    # Punch the window so the photographed hubs and tape stay visible.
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


def in_case_front(front: Image.Image, catalogue: str) -> Image.Image:
    """Fit the J-card to the case opening without cropping or stretching the art."""
    fw = 1602
    fh = 3745
    card_h = int(round(fw * front.height / front.width))
    panel_colour = front.getpixel((front.width // 2, front.height - 8))
    panel = Image.new("RGB", (fw, fh), panel_colour)
    scaled = front.convert("RGB").resize((fw, card_h), Image.Resampling.LANCZOS)
    panel.paste(scaled, (0, 0))
    return panel


def prepare_case(front: Image.Image, spine: Image.Image, catalogue: str) -> Image.Image:
    photo = Image.open(PHOTOS / "case-front.jpg").convert("RGB").rotate(-90, expand=True)
    canvas = photo.copy()
    spine_im = warp(spine.convert("RGB"), CASE_SPINE, photo.size)
    canvas.paste(spine_im, (0, 0), quad_mask(photo.size, CASE_SPINE))
    card = warp(in_case_front(front, catalogue), CASE_FRONT, photo.size)
    canvas.paste(card, (0, 0), quad_mask(photo.size, CASE_FRONT))
    # Put the clear-plastic highlights back over the printed card.
    hi = highlights(photo)
    printed = np.maximum(
        np.asarray(quad_mask(photo.size, CASE_FRONT)),
        np.asarray(quad_mask(photo.size, CASE_SPINE)),
    )
    hi = Image.fromarray(np.minimum(np.asarray(hi), printed), "L")
    white = Image.new("RGB", photo.size, (255, 255, 255))
    canvas = Image.composite(white, canvas, hi.point(lambda v: int(v * 0.42)))
    alpha = polygon_alpha(photo.size, CASE_OUTER, feather=1.1)
    out = canvas.convert("RGBA")
    out.putalpha(alpha)
    return crop_alpha(out)


def prepare_tape(artist: str, title: str, catalogue: str) -> Image.Image:
    photo = Image.open(PHOTOS / "cassette-front.jpg").convert("RGB")
    src_h = photo.height
    # Stand upright first, then set the label so the type stays horizontal.
    photo = photo.rotate(-90, expand=True)
    label_box = upright_box(LABEL_BOX, src_h)
    window_box = upright_box(WINDOW_BOX, src_h)
    tape_box = upright_box(TAPE_BOX, src_h)
    label = shell_label(artist, title, catalogue, label_box, window_box)
    label = light_label(label, photo, label_box)
    canvas = photo.convert("RGBA")
    canvas.paste(label, (label_box[0], label_box[1]), label)
    # Silhouette of the shell. The cream label stays inside this mask.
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
    spine = Image.open(CARDS / f"{rid}-spine.png")
    case = prepare_case(front, spine, catalogue)
    tape = prepare_tape(artist, title, catalogue)

    # Fill about 88% of a 1600 px frame.
    frame = 1600
    target_w = int(frame * 0.88)
    gap = 46
    # Keep real relative widths: case is a little wider than the shell.
    case_w = int((target_w - gap) * 0.54)
    tape_w = target_w - gap - case_w
    case_h = int(case.height * case_w / case.width)
    tape_h = int(tape.height * tape_w / tape.width)
    case = case.resize((case_w, case_h), Image.Resampling.LANCZOS)
    tape = tape.resize((tape_w, tape_h), Image.Resampling.LANCZOS)

    bg = Image.new("RGB", (frame, frame), (246, 245, 242))
    total_h = max(case_h, tape_h)
    top = (frame - total_h) // 2
    case_x = (frame - target_w) // 2
    tape_x = case_x + case_w + gap
    case_y = top + (total_h - case_h) // 2
    tape_y = top + (total_h - tape_h) // 2

    shadow = Image.new("L", (frame, frame), 0)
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
