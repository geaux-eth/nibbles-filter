# Flattens the fur in closed-eye art made by eyes_from_sheet.py (7 Dec: Gemini's closed panels keep faint ghosts of the
# open eyes (thin lines, a slightly darker box round them) in shades just off the fur. They hardly show on the source
# Nibble, but the engine recolours the lids by their shade relative to the face colour, so on a pale or gold skin those
# ghosts turn into grey lines and patches). Every pixel within D (sum of |r|,|g|,|b|) of the source face colour becomes
# the face colour exactly, so it takes each Nibble's own fur; ink, bruises, hearts and real shading are much further off.
# Usage: python3 tools/eyes_flatten.py <faces/eyes/Kind_Trait> [D=45] [e3 e4]
import sys, json, numpy as np
from PIL import Image
d = sys.argv[1]; D = int(sys.argv[2]) if len(sys.argv) > 2 else 45; which = sys.argv[3:] or ['e3', 'e4']
F = np.array(json.load(open(f'{d}/face.json'))['face'], float)
for w in which:
    p = f'{d}/{w}.webp'
    try: im = np.array(Image.open(p).convert('RGBA'))
    except FileNotFoundError: continue
    a = im[..., 3] > 8; dist = np.abs(im[..., :3].astype(float) - F).sum(-1); m = a & (dist <= D) & (dist > 0)
    im[m, :3] = np.round(F).astype(np.uint8)
    Image.fromarray(im).save(p, lossless=True)
    print(w, 'flattened', int(m.sum()), 'of', int(a.sum()))
