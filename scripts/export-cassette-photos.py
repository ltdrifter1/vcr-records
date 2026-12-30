#!/usr/bin/env python3
"""Write the site cassette sizes from a 1600px square render."""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "merch" / "formats"
BANDCAMP = OUT / "bandcamp"


def export(rid: str, src: Path):
    im = Image.open(src).convert("RGB")
    if im.size != (1600, 1600):
        im = im.resize((1600, 1600), Image.Resampling.LANCZOS)
    BANDCAMP.mkdir(parents=True, exist_ok=True)
    im.save(BANDCAMP / f"{rid}_cassette.jpg", "JPEG", quality=90, progressive=True, optimize=True)
    im.resize((1200, 1200), Image.Resampling.LANCZOS).save(
        OUT / f"{rid}_cassette.webp", "WEBP", quality=86, method=6
    )
    im.resize((480, 480), Image.Resampling.LANCZOS).save(
        OUT / f"{rid}_cassette-480.webp", "WEBP", quality=82, method=6
    )
    print(f"exported {rid}")


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: export-cassette-photos.py <id> <render.png>")
    export(sys.argv[1], Path(sys.argv[2]))


if __name__ == "__main__":
    main()
