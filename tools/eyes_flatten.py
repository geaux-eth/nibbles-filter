# Flattens the fur in closed-eye art made by eyes_from_sheet.py (7 Dec: Gemini's closed panels keep faint ghosts of the
# open eyes (thin lines, a slightly darker box or a lighter rim round them) in shades just off the fur. They hardly show on
# the source Nibble, but the engine recolours the lids by their shade relative to the face colour, so on another skin those
# ghosts turn into grey lines, dark blobs and patches).
# e3 (half closed, still shows eye whites and pupils): every pixel within D (sum of |r|,|g|,|b|) of the face colour becomes
#   the face colour exactly.
# e4 (closed): every pixel that is a shade of the face colour (the fur's own hue, lighter or darker) is put on one clean
#   scale: fur (t >= .75 of the face colour) becomes the face colour, lines (t < .3) pure black, and the soft edge between
#   them a plain mix of the two, so a lash keeps its smooth edge but no reddish or orange fringe on another skin. Colours
#   that aren't a shade of the fur (bruises, tears, sparkles, anything worn) stay as drawn.
# Usage: SRC_DIR=<folder of the source Nibbles' 1000 px pictures> python3 tools/eyes_flatten.py <faces/eyes/Kind_Trait> [D=45] [e3 e4]
import sys, json, numpy as np
from PIL import Image
d = sys.argv[1]; D = int(sys.argv[2]) if len(sys.argv) > 2 else 45; which = sys.argv[3:] or ['e3', 'e4']
F = np.array(json.load(open(f'{d}/face.json'))['face'], float)
for w in which:
    p = f'{d}/{w}.webp'
    try: im = np.array(Image.open(p).convert('RGBA'))
    except FileNotFoundError: continue
    a = im[..., 3] > 8; c = im[..., :3].astype(float)
    if w == 'e4':
        t = (c @ F) / (F @ F); res = np.abs(c - t[..., None] * F).sum(-1)
        shade = a & (res < .25 * c.sum(-1) + 30)
        s = np.clip((t - .3) / .45, 0, 1)
        # (a mid shade is a line's soft edge only next to a line's dark core; anywhere else it is a ghost line or a shadow
        #  the image tool left, and becomes fur: Bear Angry kept grey brow ghosts and a dark patch by the nose)
        from scipy import ndimage
        core = shade & (s < .15); s[shade & (s < 1) & ~ndimage.binary_dilation(core, iterations=3)] = 1
        out = np.round(s[..., None] * F).clip(0, 255).astype(np.uint8)
        im[shade, :3] = out[shade]; m = shade
        # (a closed lid holds no pale, dull colour of its own: those pixels are the sheet's muzzle edge or nose shine, redrawn a
        #  little off, and they lay over the Nibble's own muzzle as white specks and a white arc on the nose, Bear Angry 7 Dec.
        #  They go, so the Nibble's own muzzle and nose show)
        sat = c.max(-1) - c.min(-1); pale = a & ~shade & (c.sum(-1) > 450) & (sat < 130); im[pale, 3] = 0; print(w, 'pale removed', int(pale.sum()))
        # (slits the cutter left open where the sheet matched the picture, next to a lash or along a lid's edge: where the source
        #  Nibble has its eye there (its white or colours, not a line and not fur), the open eye showed through as grey ghost
        #  lines on every other Nibble, Bear Angry 7 Dec. Those become fur; slits over the Nibble's own lines stay open)
        import os
        sp = os.path.join(os.environ.get('SRC_DIR', ''), json.load(open(f'{d}/face.json'))['src']); sp = sp if os.environ.get('SRC_DIR') and os.path.exists(sp) else None
        if sp:
            src = np.array(Image.open(sp).convert('RGB').resize((1000, 1000), Image.LANCZOS)).astype(float)
            al = im[..., 3] > 128; cl = ndimage.binary_closing(al, iterations=8) & ~al
            sat = src.max(-1) - src.min(-1); eye = (np.abs(src - F).sum(-1) > 90) & ((src.sum(-1) > 650) | (sat > 120))   # (an eye's white or a strong eye colour; never a muzzle's tan)
            fill = cl & eye; im[fill, :3] = np.round(F).astype(np.uint8); im[fill, 3] = 255; print(w, 'slits filled', int(fill.sum()))
    else:
        dist = np.abs(c - F).sum(-1); m = a & (dist <= D) & (dist > 0)
        im[m, :3] = np.round(F).astype(np.uint8)
    Image.fromarray(im).save(p, lossless=True)
    if w == 'e4':   # (flat lids: the engine then never swaps in the Nibble's own fur shading under them, see kit.js)
        fj = json.load(open(f'{d}/face.json')); fj['flat'] = True; json.dump(fj, open(f'{d}/face.json', 'w'))
    print(w, 'flattened', int(m.sum()), 'of', int(a.sum()))
