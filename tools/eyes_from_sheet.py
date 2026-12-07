# Closed-eye art for one eye trait of a kind (30 Nov: the kits' own closed eyes fit only the kit Nibble's own eyes; over
# any other eyes they left this Nibble's eyes poking out). From a Gemini sheet of three panels on green (open, half-closed,
# closed) drawn from one Nibble with those eyes: each panel is cut off the green and lined up with that Nibble's own picture
# (scale, turn and shift, from matching points), and only what the half-closed and closed panels change round the eyes is
# kept, in the 1000 px frame every Nibble of the kind shares. Written to faces/eyes/<kind>_<trait>/e3.webp, e4.webp plus
# face.json (the source Nibble's face colour there, for recolouring onto any skin).
# Usage: python3 tools/eyes_from_sheet.py <kind> "<eye trait>" <sheet> <source picture 1000px png> [preview.png]
# (only round the kit's own eyes: the kit's closed-eye layer, grown 40 px, bounds the area)
import sys, os, json, numpy as np, cv2
from PIL import Image
from scipy import ndimage
kind, trait, sheet, srcp = sys.argv[1:5]
KIT = {'Wolf': 271, 'Bear': 1680, 'Cock': 310, 'Gecko': 6965, 'Raccoon': 1992, 'Ghost': 757, 'Gnome': 67, 'Beaver': 929}
KE = np.array(Image.open(f'faces/{KIT[kind]}/e4.webp').convert('RGBA'))[..., 3] > 20; prev = sys.argv[5] if len(sys.argv) > 5 else None
S = np.array(Image.open(sheet).convert('RGB')); src = np.array(Image.open(srcp).convert('RGB').resize((1000, 1000), Image.LANCZOS))
r, g, b = [S[..., c].astype(int) for c in range(3)]
green = (g > 150) & (g > r * 1.4) & (g > b * 1.4)
ys_ = np.where((~green).sum(1) > 3)[0]   # panels can touch along the bottom crop: split columns on the top 60% of the drawing
cols = (~green[ys_.min():ys_.min() + int((ys_.max() - ys_.min()) * .6)]).sum(0) > 3; runs = []; x = 0
while x < S.shape[1]:
    if cols[x]:
        x0 = x
        while x < S.shape[1] and cols[x]: x += 1
        if x - x0 > 80: runs.append((x0, x))
    x += 1
assert len(runs) == 3, f'panels found: {len(runs)}'
# each panel runs out to the middle of the green gaps on either side (where the drawings touch lower down, nothing is cut)
runs = [((runs[i - 1][1] + x0) // 2 if i else 0, (x1 + runs[i + 1][0]) // 2 if i < len(runs) - 1 else S.shape[1]) for i, (x0, x1) in enumerate(runs)]
orb = cv2.ORB_create(6000); gs = cv2.cvtColor(src, cv2.COLOR_RGB2GRAY); k1, d1 = orb.detectAndCompute(gs, None); bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
P = []
for x0, x1 in runs:
    pan = S[:, x0:x1].copy(); gm = green[:, x0:x1]
    k2, d2 = orb.detectAndCompute(cv2.cvtColor(pan, cv2.COLOR_RGB2GRAY), None); m = bf.match(d2, d1)
    p2 = np.float32([k2[q.queryIdx].pt for q in m]); p1 = np.float32([k1[q.trainIdx].pt for q in m])
    A, inl = cv2.estimateAffinePartial2D(p2, p1, ransacReprojThreshold=3)
    print('panel', x0, 'scale', round(float(np.hypot(A[0, 0], A[0, 1])), 3), 'inliers', int(inl.sum()), len(m))
    W = cv2.warpAffine(pan, A, (1000, 1000), flags=cv2.INTER_LINEAR, borderValue=(0, 255, 0))
    G = cv2.warpAffine(gm.astype(np.uint8) * 255, A, (1000, 1000), flags=cv2.INTER_NEAREST, borderValue=255) > 0
    P.append((W.astype(int), G))
# then line the panels up again on the eyes alone: the image tool sometimes draws the eyes a little off from where they sit on
# the head (Cock Suspicious, 30 Nov: its eyes came out higher, and the open eye's lower lid showed under the closed one)
if os.environ.get('NOLOCAL') is None:
    kb0 = ndimage.binary_dilation(KE, iterations=int(os.environ.get('KB', 40)))
    ys0, xs0 = np.where(kb0); y0, y1, x0, x1 = ys0.min(), ys0.max(), xs0.min(), xs0.max()
    g1 = cv2.cvtColor(src[y0:y1, x0:x1].astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    g2 = cv2.cvtColor(P[0][0][y0:y1, x0:x1].clip(0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    win = cv2.createHanningWindow(g1.shape[::-1], cv2.CV_32F)
    (dx, dy), resp = cv2.phaseCorrelate(g2, g1, win)
    print('eye shift', round(dx, 1), round(dy, 1), 'response', round(resp, 2))
    if resp > 0.1 and abs(dx) <= 40 and abs(dy) <= 40 and (abs(dx) > 1 or abs(dy) > 1):
        Mt = np.float32([[1, 0, dx], [0, 1, dy]])
        P = [(cv2.warpAffine(W.astype(np.float32), Mt, (1000, 1000), borderValue=(0, 255, 0)).astype(int),
              cv2.warpAffine(G.astype(np.uint8) * 255, Mt, (1000, 1000), flags=cv2.INTER_NEAREST, borderValue=255) > 0) for W, G in P]
O, OG = P[0]
# the eye area: where the closed panel differs from the open one (solid changes), grown; never the green
d4 = (np.abs(P[2][0] - O).sum(-1) > 70) & ~P[2][1] & ~OG
core = ndimage.binary_opening(d4, iterations=2); lab, n = ndimage.label(core)
sz = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s > 300])
kb = ndimage.binary_dilation(KE, iterations=int(os.environ.get('KB', 40))); keep &= kb   # (KB=60 when a Nibble's eyes sit lower than the kit's: Cock Suspicious kept its open eye's lower lid)
ys, xs = np.where(keep); box = np.zeros((1000, 1000), bool); box[max(0, ys.min() - 25):ys.max() + 25, max(0, xs.min() - 25):xs.max() + 25] = True; box &= kb
area = ndimage.binary_dilation(keep, iterations=14) & box
area = ndimage.binary_fill_holes(area)   # (7 Dec: a heart close to the fur's colour changed too little to count, and left a heart-shaped hole the Nibble's own eye showed through)
lum = lambda X: X.sum(-1)
# the face colour: the commonest non-ink colour the closed panel puts where the eyes were
C4 = P[2][0][keep & (lum(P[2][0]) > 90)]; q = (C4 // 8); kk = q[:, 0] * 1024 + q[:, 1] * 32 + q[:, 2]; mk = np.bincount(kk).argmax()
fc = np.median(C4[kk == mk], 0)
import re
base = re.sub(r'^(Gnome .+?)\s+(Pale|Stone|Dark|Wood|Gold)\s*$', r'\1', trait).strip()   # same rule as eyeBase in index.html
out = f'faces/eyes/{kind}_{base.replace(" ", "_")}'; os.makedirs(out, exist_ok=True)
# the Nibble's own lines that aren't the eyes' (its nose, its head's outline, brows away from the eyes) stay as drawn: the
# image tool redrew them a little differently in each panel
srcI = src.astype(int); ink = lum(srcI) < min(200, .6 * lum(fc))   # (7 Dec: on a black or brown source the fur itself is under 200, so every line the sheet drew there was taken for the Nibble's own and cut out: the open eye showed through as ghost lines)
eyeC = (np.abs(srcI - fc).sum(-1) > 90) & ~ink & area
eyeC = ndimage.binary_opening(eyeC, iterations=2); eyeZone = np.zeros((1000, 1000), np.uint8)
lb, nb = ndimage.label(ndimage.binary_dilation(eyeC, iterations=8))   # (stripes and pieces of one eye joined)
for i in range(1, nb + 1):   # each eye: the hull round its colours (pupils and shine inside it), grown a little
    yy, xx = np.where(lb == i)
    if len(yy) < 300: continue
    hull = cv2.convexHull(np.stack([xx, yy], 1).astype(np.int32)); cv2.fillPoly(eyeZone, [hull], 1)
# (and each piece the closed panel changes, whole: a black pupil at an eye's lower edge sat outside the hull of the eye's
#  colours and stayed as the Nibble's own ink, the bears of 30 Nov; a white wolf's eye whites are its fur's colour and
#  gave no hull at all)
# (only pieces at the eyes themselves: the image tool redraws a muzzle's edge, an ear or a brow a little off, and the hull of
#  that change took the muzzle top, the nose and an ear's pink onto every other skin, 30 Nov)
eyeHull0 = eyeZone > 0   # (the eyes' own colours and what they hold: pupils, shine)
nearEye = ndimage.binary_dilation(eyeZone > 0, iterations=10) if eyeZone.any() else None
for i in range(1, n + 1):
    if sz[i - 1] < 300: continue
    yy, xx = np.where((lab == i) & kb)
    if len(yy) < 300: continue
    if nearEye is not None and nearEye[yy, xx].mean() < 0.3: continue
    hull = cv2.convexHull(np.stack([xx, yy], 1).astype(np.int32)); cv2.fillPoly(eyeZone, [hull], 1)
eyeHull = eyeZone > 0; eyeZone = ndimage.binary_dilation(eyeHull, iterations=10)   # (with the eye's own outline)
keepOwn = ink & ~eyeZone
for k, (W, G) in ((3, P[1]), (4, P[2])):
    d = (np.abs(W - O).sum(-1) > 40) & area & ~G
    d = ndimage.binary_closing(d, iterations=2) & area & ~G & ~keepOwn
    d |= eyeZone & ~G   # (the eyes whole: where the sheet's eyes sit a pixel off the picture's, their edges showed as streaks)
    d = ndimage.binary_closing(d, iterations=12) & area & ~G   # (one piece: the gap between two eyes let a stripe show)
    d &= ~((np.abs(W - srcI).sum(-1) < 60) & ~eyeHull)   # (not what the sheet left as the picture: a muzzle's edge)
    d &= ~((np.abs(W - srcI).sum(-1) < 60) & ink & ~ndimage.binary_dilation(eyeHull0 | eyeC, iterations=5))   # (7 Dec: eyeC alone left out a wide pupil's middle, so a closed lash drawn across it was cut and the pupil's shine showed through)   # (nor the nose beside the eyes, where the sheet left it: recoloured, an albino bear's came out gray)
    if os.environ.get('NOTIGHT') is None: d &= ndimage.binary_dilation(eyeHull, iterations=int(os.environ.get('TIGHT', 8)))   # (the eyes and their outline only: everything else stays the Nibble's own)
    a = ndimage.gaussian_filter(d.astype(float), 0.7); a[~area] = 0
    W = W.copy(); sp = (W[..., 1] > W[..., 0] + 40) & (W[..., 1] > W[..., 2] + 40); W[sp, 1] = np.maximum(W[sp, 0], W[sp, 2])   # (the sheet's green fringe)
    L = np.zeros((1000, 1000, 4), np.uint8); L[..., :3] = W.clip(0, 255); L[..., 3] = (a.clip(0, 1) * 255).astype(np.uint8)
    Image.fromarray(L).save(f'{out}/e{k}.webp', 'WEBP', lossless=True); print('e%d' % k, 'px', int(d.sum()))
json.dump({'face': [float(v) for v in fc], 'src': os.path.basename(srcp)}, open(f'{out}/face.json', 'w'))
if prev:
    V = Image.new('RGB', (1500, 400), 'white')
    for n, k in enumerate((0, 3, 4)):
        im = Image.fromarray(src).convert('RGBA')
        if k: im.alpha_composite(Image.open(f'{out}/e{k}.webp'))
        ys, xs = np.where(area); c = (xs.min() - 60, ys.min() - 60, xs.min() + 440, ys.min() + 340)
        V.paste(im.convert('RGB').crop(c), (500 * n, 0))
    V.save(prev)
print('face colour', fc)
