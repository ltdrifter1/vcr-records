#!/usr/bin/env python3
"""Small copies of the shop photos for the Shop page: merch/club-copy/t/<name>-<hash>.webp,
640 px. The name carries a hash of the original, so a new photo is never shown
with an old small one; until this has been run the page uses the original.
Needs Pillow.   python3 scripts/shop-thumbs.py"""
import hashlib, json, os
from PIL import Image

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "merch/club-copy/t")
os.makedirs(out, exist_ok=True)
want = set()
for p in json.load(open(os.path.join(root, "data/merch.json")))["products"]:
    src = os.path.join(root, p["image"].split("?")[0])
    name = "%s-%s.webp" % (os.path.splitext(os.path.basename(src))[0], hashlib.sha1(open(src, "rb").read()).hexdigest()[:6])
    want.add(name)
    if not os.path.exists(os.path.join(out, name)):
        im = Image.open(src).convert("RGB")
        im.thumbnail((640, 640), Image.LANCZOS)
        im.save(os.path.join(out, name), quality=80, method=6)
        print(name, os.path.getsize(os.path.join(out, name)) // 1024, "KB")
for f in os.listdir(out):
    if f not in want:
        os.remove(os.path.join(out, f))
