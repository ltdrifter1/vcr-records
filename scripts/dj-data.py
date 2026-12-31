#!/usr/bin/env python3
"""Measure tempo and key for every track, into data/dj.json.

These are measurements, not what the label says. The site prints them with a
"~". To print the real figure, put "bpm" or "key" on the track in
data/catalog.json: that always wins, and loses the "~".

Two tempo methods and three key profiles each get a vote. Where they do not
agree the value is left out rather than guessed.

"beat" is the grid the Decks sync to: [exact tempo, seconds to the first beat].
It is found by laying a comb over the onsets, and left out when the comb does
not fit all the way through.

    pip install essentia numpy
    python3 scripts/dj-data.py                 # every track
    python3 scripts/dj-data.py tis-02 tis-01   # only these

Audio comes from the live site's own stream endpoint, or from a folder of
<trackId>.mp3 files named in CC_AUDIO.
"""
import os
for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS"):   # one worker, one thread
    os.environ.setdefault(k, "1")
import json, subprocess, sys, tempfile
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
    return whole, parts, keys, a


HOP = 221


def onsets(a, lo, hi):
    """How much louder each 5 ms is than the last, in one band."""
    import numpy as np
    n = 1024
    m = 1 + (len(a) - n) // HOP
    f = np.fft.rfftfreq(n, 1 / 44100)
    band, win = (f >= lo) & (f <= hi), np.hanning(n)
    out, last = np.zeros(m), None
    for s in range(0, m, 4000):
        at = np.arange(s, min(m, s + 4000))[:, None] * HOP + np.arange(n)
        x = np.log1p(800 * np.abs(np.fft.rfft(a[at] * win, axis=1))[:, band] / n)
        d = np.diff(np.vstack([x[:1] if last is None else last[None], x]), axis=0)
        out[s : s + len(d)] = np.maximum(d, 0).sum(1)
        last = x[-1]
    out -= out.mean()
    return out / (out.std() + 1e-9)


def grid(a, bpm):
    import numpy as np
    low, high = onsets(a, 30, 160), onsets(a, 160, 9000)
    o = low + high
    t = (np.arange(len(o)) * HOP + 512) / 44100

    def fit(b):
        return sum(w * abs(np.dot(o, np.exp(-2j * np.pi * h * b / 60 * t))) for h, w in ((1, 1), (2, 1), (4, 0.7)))

    wide = np.arange(bpm - 1.6, bpm + 1.6, 0.03)
    s = [fit(b) for b in wide]
    near = np.arange(wide[int(np.argmax(s))] - 0.03, wide[int(np.argmax(s))] + 0.031, 0.003)
    b = float(near[int(np.argmax([fit(x) for x in near]))])
    if abs(b - round(b)) < 0.012:
        b = float(round(b))
    p = 60 / b

    def fold(x, keep=slice(None)):
        k = np.exp(-0.5 * (np.arange(-6, 7) / 1.6) ** 2)
        h = np.bincount(((t[keep] % p) / p * 96).astype(int) % 96, x[keep], 96) / len(x[keep]) * 96
        return np.convolve(np.r_[h[-6:], h, h[:6]], k / k.sum(), "valid")

    whole = fold(o) + 0.8 * fold(low)
    ph = int(np.argmax(whole))
    # Hi-hats sit between the beats and can win. The kick and the bass decide
    # which half it is, and a file that starts on the beat gets the benefit.
    side = lambda i: sum(max(fold(onsets(a, *r))[(i + np.arange(-3, 4)) % 96].max(), 0) for r in ((25, 110), (110, 300)))
    if 40 <= ph <= 58 and side(ph) < 1.8 * side(ph + 48):
        ph = (ph + 48) % 96
    # The same phase, every fifteen seconds, or it is not a grid.
    top = int(np.argmax(whole))
    off = []
    for s0 in np.arange(0, t[-1] - 15, 15):
        h = fold(o, (t >= s0) & (t < s0 + 15))
        d = np.arange(-14, 15)
        off.append(d[int(np.argmax(h[(top + d) % 96]))] * p / 96)
    drift = float(np.percentile(np.abs(np.array(off) - np.median(off)), 75)) if off else 0
    if whole[top] < 0.95 or drift > 0.012:
        return None
    first = (ph + 0.5) / 96 * p
    return [round(b, 3), round(first - p if first > 0.85 * p else first, 3)]   # bars are counted from here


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
        f = os.path.join(os.environ.get("CC_AUDIO") or d, "a.mp3" if not os.environ.get("CC_AUDIO") else tid + ".mp3")
        url = f"{SITE}/api/bandcamp-stream?r={rid}&t={tid}&pipe=1"
        if not os.path.exists(f) and subprocess.run(["curl", "-sSL", "--fail", "-m", "180", "-o", f, url]).returncode:
            return tid, None
        whole, parts, keys, a = measure(f)
    got = {"bpm": tempo(whole, parts, genre), "key": tone(keys)}
    beat = grid(a, got["bpm"]) if got["bpm"] else None
    if beat:
        got["bpm"], got["beat"] = round(beat[0]), beat
    return tid, got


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
