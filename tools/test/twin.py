# Which twin a Nibble talks from (a copy of donorFor in beta/index.html, to list the Nibbles a change to it affects).
#   python3 tools/test/twin.py <id,...> [EXCL regex]       -> id, mouth, twin, loose
#   from tools/test/twin.py import twin                      (twin(id, excl) -> (twin id or 0, loose))
import json, re, sys, os
_T = json.load(open(os.path.join(os.path.dirname(__file__), '../../data/traits-min.json'))); _K = _T['k']; _V = _T['v']
def val(row, n): j = _K.index(n); return _V[j][row[j]] if row[j] >= 0 else None
SMILE_FIRST = {'Ghost', 'Cock', 'Gecko'}
def twin(i, excl='mask|goggle|dark magic|steam|kisses'):   # (TWIN_SKIP_ACC in beta/index.html)
    a = {n: val(_T['t'][i - 1], n) for n in _K}
    if a['Mouth'] in ('Smile',): return 0, False
    want = ['Smile'] if a['Mouth'] == 'Frown' else ['Smile', 'Frown']
    sf = a['Character'] in SMILE_FIRST
    def bad(row): acc = str(val(row, 'Accessory') or ''); return re.search(excl, acc, re.I) and val(row, 'Accessory') != a['Accessory']
    def sc(row, mo, full=True):
        acc = val(row, 'Accessory') == a['Accessory']
        s = (8 if sf else 2) if mo == 'Smile' else 1
        return s + ((16 if re.search('mask|goggle|cloak', str(a['Accessory'] or ''), re.I) else 4) if acc else 0) + (val(row, 'Eyes') == a['Eyes'])
    best = 0; bs = -1; loose = False
    for d, row in enumerate(_T['t'], 1):
        if d == i or val(row, 'Character') != a['Character'] or val(row, 'Skin') != a['Skin'] or val(row, 'Outfit') != a['Outfit'] or bad(row): continue
        mo = val(row, 'Mouth')
        if mo not in want: continue
        s = sc(row, mo)
        if s > bs: bs = s; best = d
    bm = val(_T['t'][best - 1], 'Mouth') if best else None
    if best and bm != 'Smile' and sf and 'Smile' in want and not re.search('tongue|drool|awooga|open|surprised', str(a['Mouth']), re.I):
        b2 = 0; s2 = -1
        for d, row in enumerate(_T['t'], 1):
            if d == i or val(row, 'Character') != a['Character'] or val(row, 'Skin') != a['Skin'] or val(row, 'Mouth') != 'Smile' or bad(row): continue
            s = (4 if val(row, 'Accessory') == a['Accessory'] else 0) + (val(row, 'Eyes') == a['Eyes'])
            if s > s2: s2 = s; b2 = d
        if b2: best = b2; loose = True
    if not best:
        for d, row in enumerate(_T['t'], 1):
            if d == i or val(row, 'Character') != a['Character'] or val(row, 'Skin') != a['Skin'] or bad(row): continue
            mo = val(row, 'Mouth')
            if mo not in want: continue
            s = sc(row, mo)
            if s > bs: bs = s; best = d; loose = True
    return best, loose
if __name__ == '__main__':
    ex = sys.argv[2] if len(sys.argv) > 2 else 'mask|goggle|dark magic|steam|kisses'
    for x in sys.argv[1].split(','):
        i = int(x); t, l = twin(i, ex); print(i, val(_T['t'][i - 1], 'Mouth'), t, l)
