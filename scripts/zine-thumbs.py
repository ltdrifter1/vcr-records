#!/usr/bin/env python3
"""Small copies of the Night Shift pictures used on the front page: the covers on
the wall and the prints on the masthead. img/zine/<name>-640.webp. Until this has
been run for a picture the page uses the original. Needs Pillow.
  python3 scripts/zine-thumbs.py"""
import json, math, os
from PIL import Image, ImageStat

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "img/zine")
os.makedirs(out, exist_ok=True)
articles = json.load(open(os.path.join(root, "data/news.json")))["articles"]
issues = json.load(open(os.path.join(root, "data/issues.json")))
covers = {v["coverSlug"] for v in issues["volumes"] + issues.get("backIssues", [])}
want = set()
for a in articles:
    if not a.get("image") or not (a["slug"] in covers or a["volume"] == issues["current"]):
        continue
    src = os.path.join(root, a["image"].split("?")[0])
    name = os.path.splitext(os.path.basename(src))[0] + "-640.webp"
    want.add(name)
    dst = os.path.join(out, name)
    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
        im = Image.open(src).convert("RGB")
        im.thumbnail((640, 640), Image.LANCZOS)
        # One ink on a night photograph prints solid black, so lift the dark ones.
        mean = ImageStat.Stat(im.convert("L")).mean[0]
        if mean < 95:
            g = max(0.42, math.log(95 / 255) / math.log(max(mean, 1) / 255))
            im = im.point([round(255 * (i / 255) ** g) for i in range(256)] * 3)
        im.save(dst, quality=78, method=6)
for f in os.listdir(out):
    if f not in want:
        os.remove(os.path.join(out, f))
print(len(want), "pictures,", sum(os.path.getsize(os.path.join(out, f)) for f in want) // 1024, "KB")
