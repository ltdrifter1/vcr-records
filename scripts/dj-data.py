#!/usr/bin/env python3
"""Measure tempo and key for every track, into data/dj.json.

These are measurements, not what the label says. The site prints them with a
"~". To print the real figure, put "bpm" or "key" on the track in
data/catalog.json: that always wins, and loses the "~".

Two tempo methods and three key profiles each get a vote. Where they do not
agree the value is left out rather than guessed.

    pip install essentia
    python3 scripts/dj-data.py                 # every track
    python3 scripts/dj-data.py mgt-04 tis-01   # only these

Audio comes from the live site's own stream endpoint.
"""
import json, os, subprocess, sys, tempfile
from multiprocessing import Pool

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "dj.json")
SITE = os.environ.get("CC_SITE", "https://www.clubcopy.ca")
NOTES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
FLAT = {"Db": "C#", "D#": "Eb", "Gb": "F#", "G#": "Ab", "A#": "Bb"}
FAST = {"Drum & Bass", "UK Garage", "House"}


def measure(path):
    import essentia
    essentia.log.infoActive = essentia.log.warningActive = False
    import essentia.standard as es
    a = es.MonoLoader(filename=path, sampleRate=44100)()
    n = len(a)
    parts = []
    for f in (0.25, 0.5, 0.75):
        s = max(0, int(n * f) - 30 * 44100)
        parts.append(float(es.RhythmExtractor2013(method="multifeature")(a[s : s + 60 * 44100])[0]))
    whole = float(es.PercivalBpmEstimator()(a))
    keys = [es.KeyExtractor(profileType=p)(a)[:2] for p in ("edma", "bgate", "temperley")]
    return whole, parts, keys


def octave(v, genre):
    """Beat trackers hear 174 as 87. Dance records are the faster of the two."""
    return v * 2 if genre in FAST and v < 95 else v


def tempo(whole, parts, genre):
    w = octave(whole, genre)
    m = octave(sorted(parts)[1], genre)
    if genre not in FAST and m > 150:
        m /= 2
    if genre in FAST and w < 95 * 2 and abs(w * 2 - m) < 2:
        w *= 2
    if abs(w - m) > 1.6 or not 60 <= m <= 180:
        return None
    return round(m)


def tone(keys):
    """Both dance profiles must agree, and the third must not contradict them:
    same key, or its relative major or minor (the same notes)."""
    k = [(FLAT.get(n, n), s) for n, s in keys]
    if k[0] != k[1]:
        return None
    i, s = NOTES.index(k[0][0]), k[0][1]
    rel = (NOTES[(i + 3) % 12], "major") if s == "minor" else (NOTES[(i + 9) % 12], "minor")
    if k[2] not in (k[0], rel):
        return None
    return k[0][0] + ("m" if s == "minor" else "")


def one(job):
    rid, tid, genre = job
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "a.mp3")
        url = f"{SITE}/api/bandcamp-stream?r={rid}&t={tid}&pipe=1"
        if subprocess.run(["curl", "-sSL", "--fail", "-m", "180", "-o", f, url]).returncode:
            return tid, None
        whole, parts, keys = measure(f)
    return tid, {"bpm": tempo(whole, parts, genre), "key": tone(keys)}


if __name__ == "__main__":
    want = set(sys.argv[1:])
    rel = json.load(open(os.path.join(ROOT, "data", "catalog.json")))["releases"]
    jobs = [(r["id"], t["id"], r.get("genre")) for r in rel for t in r["tracks"] if not want or t["id"] in want]
    try:
        data = json.load(open(OUT))
    except FileNotFoundError:
        data = {}
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for tid, got in pool.imap_unordered(one, jobs):
            if got:
                data[tid] = got
            print(tid, got or "no audio", flush=True)
    order = [t["id"] for r in rel for t in r["tracks"]]
    with open(OUT, "w") as f:
        f.write("{\n" + ",\n".join(f"  {json.dumps(t)}: {json.dumps(data[t])}" for t in order if t in data) + "\n}\n")
