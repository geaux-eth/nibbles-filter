# Which Nibble is each returned Gemini sheet drawn from? GEAUX sends the sheets in any order; this matches each sheet's
# first panel against the candidate Nibbles' own pictures (ORB points, the count that agree on one scale/turn/shift) and
# says which wins, how clearly, and how many panels the sheet has. Nibbles of one kind share most of their lines, so the
# best few by points are then lined up on the panel and compared by colour (median difference where the panel isn't green);
# the closest colour wins. "unknown" when even the best has under 60 agreeing points (not a sheet of these Nibbles).
# Usage: python3 tools/sheet_who.py <pictures dir with <id>.png> <comma-separated ids> <sheet> [<sheet> ...]
# Prints one JSON line per sheet: {"sheet", "id", "inliers", "colour" (the winner's colour difference), "next_colour"
# (the closest other candidate's), "panels"}.
import sys, json, numpy as np, cv2
from PIL import Image

pdir, ids, sheets = sys.argv[1], [int(x) for x in sys.argv[2].split(',')], sys.argv[3:]
orb = cv2.ORB_create(4000); bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
def feats(rgb):
    return orb.detectAndCompute(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), None)
IMG = {i: np.array(Image.open(f'{pdir}/{i}.png').convert('RGB').resize((1000, 1000), Image.LANCZOS)) for i in ids}
SRC = {i: feats(im) for i, im in IMG.items()}

def runs(m):
    out, x = [], 0
    while x < len(m):
        if m[x]:
            x0 = x
            while x < len(m) and m[x]: x += 1
            if x - x0 > 80: out.append((x0, x))
        x += 1
    return out

def panels(S):
    r, g, b = [S[..., c].astype(int) for c in range(3)]
    green = (g > 150) & (g > r * 1.4) & (g > b * 1.4)
    # Gemini's panels often touch along the bottom crop (bodies run into each other), so each row band is split into
    # columns on its top 60% only
    out = []
    for y0, y1 in runs((~green).sum(1) > 3):
        top = green[y0:y0 + int((y1 - y0) * .6)]
        out += [((y0, y1), x) for x in runs((~top).sum(0) > 3)]
    return out

for sp in sheets:
    S = np.array(Image.open(sp).convert('RGB'))
    P = panels(S)
    (y0, y1), (x0, x1) = P[0]
    pan = S[y0:y1, x0:x1].copy(); k2, d2 = feats(pan)
    r, g, b = [pan[..., c].astype(int) for c in range(3)]; gm = ((g > 150) & (g > r * 1.4) & (g > b * 1.4)).astype(np.uint8) * 255
    score, aff = {}, {}
    for i, (k1, d1) in SRC.items():
        m = bf.match(d2, d1) if d2 is not None and d1 is not None else []
        if len(m) < 8: score[i] = 0; continue
        p2 = np.float32([k2[q.queryIdx].pt for q in m]); p1 = np.float32([k1[q.trainIdx].pt for q in m])
        A, inl = cv2.estimateAffinePartial2D(p2, p1, ransacReprojThreshold=3)
        score[i] = int(inl.sum()) if inl is not None else 0; aff[i] = A
    best = sorted(score, key=score.get, reverse=True)
    if score[best[0]] < 60:
        print(json.dumps(dict(sheet=sp, id='unknown', inliers=score[best[0]], panels=len(P)))); continue
    col = {}
    for i in best[:6]:
        if score[i] < score[best[0]] * .5 or aff[i] is None: continue
        W = cv2.warpAffine(pan, aff[i], (1000, 1000)).astype(int)
        G = cv2.warpAffine(gm, aff[i], (1000, 1000), flags=cv2.INTER_NEAREST, borderValue=255) > 0
        col[i] = round(float(np.median(np.abs(W - IMG[i].astype(int)).sum(-1)[~G])), 1)
    win = min(col, key=col.get); rest = sorted(v for k, v in col.items() if k != win)
    print(json.dumps(dict(sheet=sp, id=win, inliers=score[win], colour=col[win], next_colour=rest[0] if rest else None, panels=len(P))))
