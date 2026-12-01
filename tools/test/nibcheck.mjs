// The all-Nibbles check (problems.md): every Nibble made the way the app makes it, each talking mouth measured against
// the problems GEAUX has found. Writes one line per Nibble (pass/fail and why) to <out>/results.jsonl, a strip of its mouths
// for every failure, and a summary. Resumes where it left off (Nibbles already in results.jsonl are skipped).
//   node tools/test/nibcheck.mjs <ids: all | builtins | 12,34,...> <out dir>
//   env: ROOT=<site folder> (default the repo: point it at an old copy to see a check fail on old art/code)
//        LIMIT=n (first n), SHARD=i/n (every n-th, from i), STRIPS=all (a strip for every Nibble)
// The measures (all in the mouth's box, on 1000 px pictures; a kit Nibble is compared with its kit, frame by frame):
//   teethTan   teeth the kit draws white that aren't white on the Nibble: measured, not failed (teeth_check.py checks the kits)
//   scraps     new dark marks: dark on the Nibble's talking frame, dark on neither the kit's frame nor the
//              Nibble's own face (scribbles over a bow, leftover outline bits)                              fail > 250 px
//   seam       the box's edge cutting through the picture: at the edge, the frame unlike the picture where
//              the kit's mouth changes nothing (a cut-off muzzle highlight)                                  fail > 60 px
//   noOpen     a mouth that doesn't open: the wide AH's new mouth-inside under half the kit's (hidden by gum,
//              smeared); for a built-in, under 3000 px                                                       fail
//   restFlash  the face a made video rests on, unlike the shut mouth in colour (drool, tongue, gum flashing
//              between words)                                                                                fail > 2500 px
//   foreign    colours on the talking frames that are neither this Nibble's own nor a mouth's (a kit's
//              collar or muzzle colour carried over)                                                         fail > 400 px
//   boxEdge    a straight cut edge with a colour step and no outline where a talking mouth was pasted
//              (the beaver's dark rectangles, the chip's white box)                                          fail >= 18 px
//   restOpen   the face a made video rests on is an open mouth (mouth open with no voice): its new
//              mouth-inside over a third of the AH's                                                        fail
//   noTwin     a big mouth of its own (open, grin) and no twin to talk from: the kit engine keeps it in
//              front of every talking mouth; or a hanging tongue or drool still there in the shut talking
//              mouths (hangLeft, both shut frames)                                                           fail > 300 px
//   teethSkin  teeth the kit's ink closes in white (not closed in on the kit's own picture) that aren't white on the
//              Nibble: a grin in the skin's colour                                                           fail > 400 px
//   liveOwn    with the camera on, the Nibble resting on its own big mouth between words instead of the closed
//              talking mouth (it talks from its twin's face)                                                  fail
//   outside    a talking frame changing the background round the Nibble (more than 3 px out from its outline)    fail > 600 px
//              (the kits' own jaws drop a little below the chin: ~230 px on wolves, ~400 on geckos)
//   blinkOff   the closed-eye layer changing the Nibble where its lines round the eyes aren't the kit's (other
//              eyes poking out, a cap's brim wiped)                                                         fail > 400 px
//   prepare    the Nibble can't be made at all                                                               fail
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const S = '/tmp/claude-0/-home-claude/983647b0-485b-5cec-a0d0-3276a7c1b795/scratchpad', ROOT = process.env.ROOT || '/home/claude/nibbles-filter';
process.env.ROOT = ROOT; const { serve } = await import('./serve2.mjs');
const out = process.argv[3]; fs.mkdirSync(out + '/strips', { recursive:true });
const T = JSON.parse(fs.readFileSync(ROOT + '/data/traits-min.json')), have = new Set(['full', 'fullw'].flatMap(d => fs.readdirSync(`${S}/research/${d}`).filter(f => /^\d+\.(png|webp)$/.test(f)).map(f => parseInt(f))));
const picFile = n => fs.existsSync(`${S}/research/full/${n}.png`) ? [`${S}/research/full/${n}.png`, 'image/png'] : fs.existsSync(`${S}/research/fullw/${n}.webp`) ? [`${S}/research/fullw/${n}.webp`, 'image/webp'] : null;
const pic = id => T.p[String(id)] || id, html = fs.readFileSync(ROOT + '/beta/index.html', 'utf8');
const builtins = [...html.matchAll(/option value="(\d+)">/g)].map(m => +m[1]);
let ids = process.argv[2] === 'all' ? [...new Set([...builtins, ...Array.from({ length:T.t.length }, (_, i) => i + 1).filter(id => have.has(pic(id)))])]
  : process.argv[2] === 'builtins' ? builtins : process.argv[2].split(',').map(Number);
if (process.env.SHARD) { const [i, n] = process.env.SHARD.split('/').map(Number); ids = ids.filter((_, k) => k % n === i); }
if (process.env.LIMIT) ids = ids.slice(0, +process.env.LIMIT);
const done = new Set(); const rf = out + '/results.jsonl'; if (fs.existsSync(rf)) for (const l of fs.readFileSync(rf, 'utf8').split('\n')) if (l) done.add(JSON.parse(l).id);
const b = await chromium.launch(); let pg;
const open = async () => { if (pg) await pg.close().catch(() => {}); pg = await b.newPage(); await serve(pg); await pg.route(/supabase|jsdelivr|googleapis/, r => r.fulfill({ json:[] }));
  await pg.route('https://d24r2edyfve7yo.cloudfront.net/**', r => { const m = r.request().url().match(/(\d+)\.png/), f = m && picFile(m[1]); if (f) r.fulfill({ path:f[0], contentType:f[1], headers:{ 'access-control-allow-origin':'*' } }); else r.abort(); });
  await pg.goto('http://127.0.0.1:8765/beta/index.html'); await pg.waitForFunction(() => window.__nf && window.__nf.ready, null, { timeout:120000 }); };
await open();
if (process.env.DBGF) await pg.evaluate(k => { window.__dbgFrame = k; }, +process.env.DBGF);
if (process.env.FLAGS) await pg.evaluate(f => { for (const k of f.split(',')) window[k] = true; }, process.env.FLAGS);
const kindOf = id => { const row = T.t[id - 1], j = T.k.indexOf('Character'), m = T.k.indexOf('Mouth'); return [row && row[j] >= 0 ? T.v[j][row[j]] : '?', row && row[m] >= 0 ? T.v[m][row[m]] : '?']; };
let n = 0;
for (const id of ids) {
  if (done.has(id)) continue;
  const t0 = Date.now();
  const r = await pg.evaluate(async ({ id, strip, mouthT }) => {
    const nf = window.__nf; let ok; try { ok = await nf.prepare(id); } catch (e) { return { err:'prepare: ' + String(e).slice(0, 120) }; }
    if (!ok && !nf.NIBBLES[id]) return { err:'prepare: not made' };
    const NB = nf.NIBBLES[id], L = NB.layout || {}, N = 1000, rest = nf.restOf(id), kit = NB.kit || null; let mb = L.mb;
    const load = async u => { const im = new Image(); im.src = u; await im.decode(); return im; };
    const cv = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
    const px = c => c.getContext('2d', { willReadFrequently:true }).getImageData(0, 0, N, N).data;
    const base = await load(nf.artOf(id, 'base'));
    // (a Nibble with a layout stores only its mouth's box; a built-in without one has ten whole pictures, as the app draws them)
    const frame = async k => { const c = cv(), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
      let m = null; try { m = await load(nf.artOf(id, 'm' + k)); } catch (e) {}
      if (!mb) { g.drawImage(m || base, 0, 0, N, N); return c; }
      g.drawImage(base, 0, 0, N, N); if (m) { g.clearRect(mb[0], mb[1], m.width, m.height); g.fillStyle = '#fff'; g.fillRect(mb[0], mb[1], m.width, m.height); g.drawImage(m, mb[0], mb[1]); } return c; };
    const F = []; let dump = null; for (let k = 0; k < 10; k++) { const fc = await frame(k); if (window.__dump && k === 1) dump = [fc.toDataURL(), (() => { const c = cv(); c.getContext('2d').drawImage(base, 0, 0, N, N); return c.toDataURL(); })()]; F.push(px(fc)); }
    if (!mb || mb[2] <= mb[0]) { mb = [N, N, 0, 0]; for (let k = 2; k < 10; k++) for (let p = 0; p < N * N; p++) { const i = p * 4; if (Math.abs(F[k][i] - F[1][i]) + Math.abs(F[k][i + 1] - F[1][i + 1]) + Math.abs(F[k][i + 2] - F[1][i + 2]) > 60) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; } } }
    if (mb[2] <= mb[0]) return { err:'mouth never changes' };
    const baseP = (() => { const c = cv(), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.drawImage(base, 0, 0, N, N); return px(c); })();
    let K = null;
    if (kit) { K = []; const kb = await load(`faces/${kit}/base.webp`);
      for (let k = 0; k < 10; k++) { const c = cv(), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.drawImage(kb, 0, 0, N, N); if (k) { const m = await load(`faces/${kit}/m${k}.webp`); g.drawImage(m, 0, 0, N, N); } K.push(px(c)); } }
    const x0 = Math.max(0, mb[0] - 4), y0 = Math.max(0, mb[1] - 4), x1 = Math.min(N - 1, mb[2] + 4), y1 = Math.min(N - 1, mb[3] + 4);
    const sum = (A, i) => A[i] + A[i + 1] + A[i + 2], dark = (A, i) => sum(A, i) < 200;
    const white = (A, i) => Math.min(A[i], A[i + 1], A[i + 2]) >= 195 && Math.max(A[i], A[i + 1], A[i + 2]) - Math.min(A[i], A[i + 1], A[i + 2]) <= 50;
    const red = (A, i) => A[i] > A[i + 1] * 1.8 && A[i] > A[i + 2] * 1.3 && A[i] > 60;   // (a mouth's dark red, red or pink; not brown fur (181,111,66), which passed a looser test)
    const mouthy = (A, i) => A[i] > A[i + 1] * 1.25 && A[i] > A[i + 2] * 1.05 && A[i] > 60;   // (a mouth's colours, light pink tongues too: not 'foreign')
    const inside = (A, i) => red(A, i) && sum(A, i) < 600;   // (a mouth's inside: its red and tongue; not 'dark', which on a dark-furred Nibble is the fur)
    const dif = (A, B, i) => Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    // masks over the box, grown by r (a square): 'is there one of these within r px'
    const W = x1 - x0 + 1, H = y1 - y0 + 1, at = (x, y) => (y - y0) * W + (x - x0);
    const mask = (A, test) => { const o = new Uint8Array(W * H); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (test(A, (y * N + x) * 4)) o[at(x, y)] = 1; return o; };
    const grow = (M, r) => { const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (M[y * W + x]) last = x; if (x - last <= r) t[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (M[y * W + x]) last = x; if (last - x <= r) t[y * W + x] = 1; } }
      for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (t[y * W + x]) last = y; if (y - last <= r) o[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (t[y * W + x]) last = y; if (last - y <= r) o[y * W + x] = 1; } }
      return o; };
    // the Nibble's own colours (its whole picture and its rest face, 16 levels a channel, grown by one level)
    const own = new Uint8Array(4096); for (const P of [F[0], F[rest]]) for (let i = 0; i < P.length; i += 4) own[(P[i] >> 4) * 256 + (P[i + 1] >> 4) * 16 + (P[i + 2] >> 4)] = 1;
    const ownG = new Uint8Array(4096); for (let q = 0; q < 4096; q++) if (own[q]) { const r = q >> 8, g = (q >> 4) & 15, b2 = q & 15; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) { const rr = r + a, gg = g + c, bb = b2 + d; if (rr >= 0 && gg >= 0 && bb >= 0 && rr < 16 && gg < 16 && bb < 16) ownG[rr * 256 + gg * 16 + bb] = 1; } }
    const ownNear = (A, i) => ownG[(A[i] >> 4) * 256 + (A[i + 1] >> 4) * 16 + (A[i + 2] >> 4)];
    const darkNear0 = grow(mask(F[0], dark), 3), darkNearR = grow(mask(F[rest], dark), 3);
    const m = { teethTan:0, scraps:0, seam:0, restFlash:0, foreign:0, boxEdge:0, open:[] }, per = {};
    // straight cut edges: where a talking frame's change from the shut mouth stops along a straight line, with a colour
    // step across it and no outline, that the Nibble's own picture doesn't have there (a pasted box: the beaver's dark
    // rectangles, the chip's white box)
    let kitNear = null;
    const edgeRun = A0 => { let best = 0, A = A0;
      // an edge: a hard colour step (> 45) with one side flat for 2 px across it (a pasted region's own edge; the other side
      // may be anything). One with dark within 5 px on the other side, or dark on the flat side, is an outline's edge: a run made mostly of those is a
      // stretch of drawn outline (a flat lip), not a cut
      const P = (x, y) => ((y + y0) * N + x + x0) * 4, ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
      const d3 = (i, j) => Math.abs(A[i] - A[j]) + Math.abs(A[i + 1] - A[j + 1]) + Math.abs(A[i + 2] - A[j + 2]);
      const step = (xa, ya, dx, dy) => { if (!ok(xa + 2 * dx, ya + 2 * dy) || !ok(xa - 4 * dx, ya - 4 * dy)) return 0;
        const i = P(xa, ya), j = P(xa - dx, ya - dy); if (d3(i, j) <= 45) return 0;
        let side = 0; if (d3(i, P(xa + dx, ya + dy)) <= 20 && d3(i, P(xa + 2 * dx, ya + 2 * dy)) <= 20) side = 1;
        else if (d3(j, P(xa - 2 * dx, ya - 2 * dy)) <= 20 && d3(j, P(xa - 3 * dx, ya - 3 * dy)) <= 20) side = -1; else return 0;
        let ink = dark(A, side > 0 ? i : j); for (let t = 1; t <= 5; t++) { const q = side > 0 ? P(xa - (t) * dx, ya - (t) * dy) : P(xa + (t - 1) * dx, ya + (t - 1) * dy); if (dark(A, q)) ink = true; }
        return ink ? 2 : 1; };
      const scan = (dx, dy) => { const L1 = dx ? W : H, L2 = dx ? H : W;
        for (let u = 1; u < L1; u++) { let run = 0, ink = 0;
          for (let v = 0; v < L2; v++) { const x = dx ? u : v, y = dx ? v : u; A = A0; const e = step(x, y, dx, dy); A = F[0]; const e0 = e && step(x, y, dx, dy); A = A0;
            if (e && !e0 && (!kitNear || kitNear[y * W + x])) { run++; if (e === 2) ink++; if (run > best && ink < 0.7 * run) { best = run; m.edgeAt = [x + x0, y + y0, dx ? 'v' : 'h']; } } else { run = 0; ink = 0; } } } };
      scan(1, 0); scan(0, 1);
      return best; };
    // a plain face colour of this Nibble in the box (for the faint lines below)
    let faceSum = 0; { const hs = []; for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const i = (y * N + x) * 4; if (sum(F[rest], i) >= 300 && !red(F[rest], i)) hs.push(sum(F[rest], i)); } hs.sort((a, b) => a - b); faceSum = hs.length ? hs[hs.length >> 1] : 600; }
    m.faint = 0;
    // teeth in the wrong colour: what a kit frame's ink closes in white (and the kit's own picture doesn't close in there),
    // not white on the Nibble (a grin's teeth in a yellow, blue or green ghost's skin colour, 28 Nov)
    m.teethSkin = 0;
    // drawn past the Nibble's outline: a talking frame changing the background round the Nibble (a kit's jaw or mouth corner
    // reaching past this Nibble's snout, stray strokes left where its own bigger jaw was: GEAUX's gecko, 30 Nov)
    // the camera's rest face between words: a Nibble that talks from its twin (or whose own mouth is big) must rest on the
    // closed talking mouth, not its own picture (GEAUX's phone run, 30 Nov: the wolf's own wide-open mouth back at every pause)
    m.liveOwn = !!(NB.twinRest && nf.liveRest && nf.liveRest(id) === 0);
    m.outside = 0;
    { const bgM = new Uint8Array(N * N), q = new Int32Array(N * N); let t = 0; const wh = p => { const i = p * 4; return baseP[i] > 248 && baseP[i + 1] > 248 && baseP[i + 2] > 248; };
      for (let x = 0; x < N; x++) for (const p of [x, (N - 1) * N + x]) if (wh(p) && !bgM[p]) { bgM[p] = 1; q[t++] = p; }
      for (let y = 0; y < N; y++) for (const p of [y * N, y * N + N - 1]) if (wh(p) && !bgM[p]) { bgM[p] = 1; q[t++] = p; }
      for (let h = 0; h < t; h++) { const p = q[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && !bgM[j] && wh(j)) { bgM[j] = 1; q[t++] = j; } }
      // (2 px in from the outline: its soft edge isn't the background)
      const near = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (!bgM[p]) { const x = p % N; for (let d = -3; d <= 3; d++) { const a = p + d, b = p + d * N; if (x + d >= 0 && x + d < N) near[a] = 1; if (b >= 0 && b < N * N) near[b] = 1; } }
      for (let k = 1; k < 10; k++) { const A = F[k]; let o = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = y * N + x; if (!bgM[p] || near[p]) continue; const i = p * 4; if (Math.abs(A[i] - baseP[i]) + Math.abs(A[i + 1] - baseP[i + 1]) + Math.abs(A[i + 2] - baseP[i + 2]) > 60) o++; } m.outside = Math.max(m.outside, o); } }
    // the blink (GEAUX's phone run, 30 Nov: an angry ghost's own eyes poking out of the kit's closed ones, a gold wolf's cap
    // brim wiped)
    m.blinkOff = 0; m.blinks = false; m.eyeSet = NB.eyeSet || null;
    { let E4 = null; try { E4 = await load(nf.artOf(id, 'e4')); } catch (e) {}
      if (E4 && E4.naturalWidth > 2) { m.blinks = true; const eb = L.eb, c = cv(), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.drawImage(base, 0, 0, N, N); if (eb && eb[2] > eb[0]) g.drawImage(E4, eb[0], eb[1]); else g.drawImage(E4, 0, 0, N, N); const C = px(c);
        let bx = [N, N, 0, 0]; for (let p = 0; p < N * N; p++) { const i = p * 4; if (Math.abs(C[i] - baseP[i]) + Math.abs(C[i + 1] - baseP[i + 1]) + Math.abs(C[i + 2] - baseP[i + 2]) > 40) { const x = p % N, y = (p / N) | 0; if (x < bx[0]) bx[0] = x; if (y < bx[1]) bx[1] = y; if (x > bx[2]) bx[2] = x; if (y > bx[3]) bx[3] = y; } }
        if (bx[2] > bx[0]) { // the face colour: the commonest light colour in the box on the closed eyes
          const cnt = new Map(); for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) { const i = (y * N + x) * 4; if (sum(C, i) < 300) continue; const k2 = (C[i] >> 3) * 1024 + (C[i + 1] >> 3) * 32 + (C[i + 2] >> 3); cnt.set(k2, (cnt.get(k2) || 0) + 1); }
          let fk = 0, fn = 0; for (const [k2, v] of cnt) if (v > fn) { fn = v; fk = k2; } const fc = [(fk >> 10) * 8 + 4, ((fk >> 5) & 31) * 8 + 4, (fk & 31) * 8 + 4];
          const face = (A, i) => Math.abs(A[i] - fc[0]) + Math.abs(A[i + 1] - fc[1]) + Math.abs(A[i + 2] - fc[2]) < 70;
          // where the layer changes this Nibble somewhere its own lines aren't the kit's (other eyes, a cap's brim over them):
          // a closed eye drawn over something it wasn't made for. Lines within 4 px of each other count as the same line
          // (closed-eye art made for this eye trait: no light colour of its own open eyes may be left showing through it)
          // closed-eye art made for this eye trait (30 Nov, after the full run; measured on the art the run caught): what shows
          // is (a) this Nibble's own open eyes left showing inside the closed lids: an unchanged pixel in a colour the closed
          // eyes mostly cover (a beak, a muzzle or the background aren't), and (b) its fur turned a colour that is neither a
          // shade of the lids nor ink: an ear's pink or a light rim the image tool drew round the source Nibble's eyes.
          // One-pixel edges don't count (a line's soft edge on any skin)
          if (NB.eyeSet) { const bw = bx[2] - bx[0] + 1, bh = bx[3] - bx[1] + 1, at2 = (x, y) => (y - bx[1]) * bw + (x - bx[0]);
            const dif = i => Math.abs(C[i] - baseP[i]) + Math.abs(C[i + 1] - baseP[i + 1]) + Math.abs(C[i + 2] - baseP[i + 2]), bin = (A, i) => (A[i] >> 4) * 256 + (A[i + 1] >> 4) * 16 + (A[i + 2] >> 4);
            const morph = (M, r, keep) => { let o = M; for (let k = 0; k < r; k++) { const n = new Uint8Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let v = keep ? 1 : 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; const w = xx >= 0 && yy >= 0 && xx < bw && yy < bh ? o[yy * bw + xx] : 0; if (keep ? !w : w) { v = keep ? 0 : 1; break; } } n[y * bw + x] = v; } o = n; } return o; };   // keep=1 erode, 0 dilate
            const open1 = M => morph(morph(M, 1, 1), 1, 0);
            const ch = new Uint8Array(bw * bh); for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) if (dif((y * N + x) * 4) > 40) ch[at2(x, y)] = 1;
            // inside the closed lids: the change closed up and its holes filled (flood from the box's edge)
            const cl = morph(morph(ch, 4, 0), 4, 1), outM = new Uint8Array(bw * bh), qf = []; for (let x = 0; x < bw; x++) for (const y of [0, bh - 1]) if (!cl[y * bw + x] && !outM[y * bw + x]) { outM[y * bw + x] = 1; qf.push(y * bw + x); } for (let y = 0; y < bh; y++) for (const x of [0, bw - 1]) if (!cl[y * bw + x] && !outM[y * bw + x]) { outM[y * bw + x] = 1; qf.push(y * bw + x); }
            for (let h = 0; h < qf.length; h++) { const p = qf[h], x = p % bw, y = (p / bw) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue; const q = yy * bw + xx; if (!outM[q] && !cl[q]) { outM[q] = 1; qf.push(q); } } }
            const lc = new Map(); for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) { const i = (y * N + x) * 4; if (ch[at2(x, y)] && sum(C, i) >= 60) { const k2 = bin(C, i); lc.set(k2, (lc.get(k2) || 0) + 1); } }
            let lk = -1, ln = 0; for (const [k2, v] of lc) if (v > ln) { ln = v; lk = k2; } const lid = [(lk >> 8) * 16 + 8, ((lk >> 4) & 15) * 16 + 8, (lk & 15) * 16 + 8], ld = lid[0] * lid[0] + lid[1] * lid[1] + lid[2] * lid[2] || 1;
            const shadeOf = (A, i) => { const t = (A[i] * lid[0] + A[i + 1] * lid[1] + A[i + 2] * lid[2]) / ld; return t >= 0.2 && t <= 1.6 && Math.abs(A[i] - t * lid[0]) + Math.abs(A[i + 1] - t * lid[1]) + Math.abs(A[i + 2] - t * lid[2]) < 60; };
            const tot = new Map(), cov = new Map(); for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) { const i = (y * N + x) * 4; if (sum(baseP, i) < 200 || shadeOf(baseP, i)) continue; const k2 = bin(baseP, i); tot.set(k2, (tot.get(k2) || 0) + 1); if (ch[at2(x, y)]) cov.set(k2, (cov.get(k2) || 0) + 1); }
            const lm = new Uint8Array(bw * bh), sm = new Uint8Array(bw * bh);
            for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) { const i = (y * N + x) * 4, q = at2(x, y);
              if (!outM[q] && Math.min(baseP[i], baseP[i + 1], baseP[i + 2]) < 250 && sum(baseP, i) >= 200 && !shadeOf(baseP, i) && dif(i) <= 30) { const k2 = bin(baseP, i), tt = tot.get(k2) || 0; if (tt >= 200 && (cov.get(k2) || 0) >= 0.5 * tt) lm[q] = 1; }
              if (dif(i) > 60 && shadeOf(baseP, i) && sum(C, i) >= 60 && !shadeOf(C, i)) sm[q] = 1; }
            let left = 0, spot = 0; const L1 = open1(lm), S1 = open1(sm); for (let q = 0; q < bw * bh; q++) { left += L1[q]; spot += S1[q]; }
            m.blinkLeft = left; m.blinkSpot = spot; m.blinkOff = left + spot; }
          else if (K) { const K0 = K[0], W2 = bx[2] - bx[0] + 81, H2 = bx[3] - bx[1] + 81, X0 = bx[0] - 40, Y0 = bx[1] - 40;
            const dm = A => { const o = new Uint8Array(W2 * H2); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const X = x + X0, Y = y + Y0; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const i = (Y * N + X) * 4; if (sum(A, i) < 200) o[y * W2 + x] = 1; } return o; };
            const gr = (M, r) => { const o = new Uint8Array(M.length); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (M[y * W2 + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W2 && yy < H2) o[yy * W2 + xx] = 1; } return o; };
            const dB = dm(baseP), dK = dm(K0), gB = gr(dB, 4), gK = gr(dK, 4);
            for (let y = bx[1]; y <= bx[3]; y++) for (let x = bx[0]; x <= bx[2]; x++) { const i = (y * N + x) * 4, j = (y - Y0) * W2 + (x - X0); if (Math.abs(C[i] - baseP[i]) + Math.abs(C[i + 1] - baseP[i + 1]) + Math.abs(C[i + 2] - baseP[i + 2]) <= 60) continue;
              if ((dB[j] && !gK[j]) || (dK[j] && !gB[j])) m.blinkOff++; } } } } }
    if (K) { const enc = A => { const o = new Uint8Array(W * H), q = new Int32Array(W * H); let t = 0; const nd = (x, y) => !dark(A, (y * N + x) * 4) && sum(A, (y * N + x) * 4) >= 300;
        for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) if (nd(x, y) && !o[at(x, y)]) { o[at(x, y)] = 1; q[t++] = at(x, y); }
        for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) if (nd(x, y) && !o[at(x, y)]) { o[at(x, y)] = 1; q[t++] = at(x, y); }
        for (let h = 0; h < t; h++) { const p = q[h], x = p % W + x0, y = ((p / W) | 0) + y0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < x0 || xx > x1 || yy < y0 || yy > y1) continue; const pp = at(xx, yy); if (!o[pp] && nd(xx, yy)) { o[pp] = 1; q[t++] = pp; } } }
        return o; };   // 1: reached from the box's edge without crossing ink
      const e0 = enc(K[0]);
      for (let k = 1; k < 10; k++) { const ek = enc(K[k]); let n = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = at(x, y), i = (y * N + x) * 4; if (ek[p] || !e0[p] || !white(K[k], i) || sum(K[k], i) < 690) continue; if (dif(F[k], K[k], i) > 90) n++; }   // (well off the kit's white: a sneer's teeth a touch blue on a navy gnome are still white)
        m.teethSkin = Math.max(m.teethSkin, n); } }
    for (let k = 1; k < 10; k++) { const A = F[k]; let tt = 0, sc = 0, se = 0, fo = 0, fa = 0;
      const KredNear = K && grow(mask(K[k], red), 8), KdarkNear = K && grow(mask(K[k], dark), 3);
      // faint lines: grey line bits beside the kit's lines that neither the kit's frame nor the Nibble's own picture has
      // (a twin's or this Nibble's old mouth line a few pixels off the new one: doubled lines, dotted strokes, 24 Nov)
      if (K) { const Kl = grow(mask(K[k], (B, i) => sum(B, i) < 450), 2), Al = mask(A, (B, i) => { if (red(B, i)) return false; const s0 = sum(B, i), L = s => s; const nb = d => sum(B, i + d * 4), nv = d => sum(B, i + d * N * 4); return (s0 < Math.min(nb(-4), nb(4)) - 150) || (s0 < Math.min(nv(-4), nv(4)) - 150); });
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = at(x, y), i = (y * N + x) * 4; if (!Al[p] || Kl[p] || dif(A, baseP, i) < 60) continue; fa++; }
        m.faint = Math.max(m.faint, fa); }
      const dA = mask(A, dark), solidA = (() => { const er = new Uint8Array(W * H); for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { let all = 1; for (let d = -4; d <= 4 && all; d += 2) if (!dA[(y + d) * W + x] || !dA[y * W + x + d]) all = 0; er[y * W + x] = all; } return grow(er, 4); })();
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4, p = at(x, y);
        if (K) {
          if (KredNear[p] && white(K[k], i) && !white(K[1], i) && !white(A, i) && sum(A, i) > 250) tt++;
          if (dark(A, i) && !KdarkNear[p] && !darkNearR[p] && !darkNear0[p] && !solidA[p]) sc++;   // (lines and specks, not a filled area: a black cock's feathers where the old beak tip was are its own feathers)
          const edge = x <= mb[0] + 1 || y <= mb[1] + 1 || x >= mb[2] - 1 || y >= mb[3] - 1;
          // (against the picture just outside the box on that side too, what the eye sees next to it: against the picture at the
          //  same spot alone it also counted a gum bubble taken away right at the box's edge with the nose the same on both
          //  sides, 27 Nov)
          const outs = []; if (edge) { if (x <= mb[0] + 1 && mb[0] > 1) outs.push((y * N + mb[0] - 2) * 4); if (x >= mb[2] - 1 && mb[2] < N - 2) outs.push((y * N + mb[2] + 2) * 4); if (y <= mb[1] + 1 && mb[1] > 1) outs.push(((mb[1] - 2) * N + x) * 4); if (y >= mb[3] - 1 && mb[3] < N - 2) outs.push(((mb[3] + 2) * N + x) * 4); }
          if (edge && dif(A, baseP, i) > 80 && (!outs.length || outs.some(o => Math.abs(A[i] - baseP[o]) + Math.abs(A[i + 1] - baseP[o + 1]) + Math.abs(A[i + 2] - baseP[o + 2]) > 80)) && dif(K[k], K[0], i) <= 30) { se++; if (k === 1 && (m.seamPts = m.seamPts || []).length < 400) m.seamPts.push([x, y, A[i], A[i + 1], A[i + 2], baseP[i], baseP[i + 1], baseP[i + 2]]); } }
        if (!dark(A, i) && !mouthy(A, i) && !white(A, i) && !ownNear(A, i) && dif(A, F[rest], i) > 60) fo++; }
            // (only near where the kit's mouths change something: a pasted edge is where the mouth was pasted; a twin's tail
            //  shading far from the mouth is the same in every frame a made video shows)
            if (!kitNear) { const KK = K || F, j0 = K ? 0 : 1, kc = new Uint8Array(W * H); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4; for (let j = j0 + 1; j < 10; j++) if (dif(KK[j], KK[j0], i) > 60) { kc[at(x, y)] = 1; break; } } kitNear = grow(kc, 40); }   // (a built-in has no kit: where its own talking frames change)
            const ea = m.edgeAt, be = k === 1 ? 0 : edgeRun(A); if (be < m.boxEdge || k === 1) m.edgeAt = ea; else m.edgeAt = [...(m.edgeAt || []), k];
      per[k] = [tt, sc, se, fo, be]; m.teethTan = Math.max(m.teethTan, tt); m.scraps = Math.max(m.scraps, sc); m.seam = Math.max(m.seam, se); m.foreign = Math.max(m.foreign, fo); m.boxEdge = Math.max(m.boxEdge, be); }
    // the mouth opens: the new mouth-inside in the small open and the wide AH, against the kit's own; and the face a made
    // video rests on, against the AH (a rest face this open is a mouth hanging open with no voice)
    for (const k of [2, 3, 5, rest]) { let a = 0, ka = 0; const ins = k === rest && k !== 3 ? red : inside; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4; if (ins(F[k], i) && !ins(F[1], i)) a++; if (K && inside(K[k], i) && !inside(K[1], i)) ka++; } m.open.push([k, a, ka]); }
    m.restOpen = m.open[3][1]; m.open.length = 3;
    { let ch = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4; if (dif(F[3], F[1], i) > 90) ch++; } m.ahChange = ch; }   // (how much the wide AH changes from the shut mouth: a robot's dark slot isn't red)
    // a big mouth of its own (tongue, drool, open, a grin) with no twin to talk from: the kit engine keeps it in front of
    // every talking mouth (a tongue hanging over every word). A frown is filled from its own face; a mustache, straw or match
    // is kept on purpose
    // A hanging tongue or drool (no twin, or one in other clothes that gives the face only): measured, the original's drool
    // blue and tongue pinks still where they were in the shut talking mouths (1 and 9), where the kit's own has none: from the mouth box's middle down, across its width.
    // Before 25 Nov this was failed outright (the engine kept it); the measure fails that old code (602: 4300 px, 177: 2900)
    const hangC = (A, i) => (A[i + 2] > 200 && A[i + 2] - A[i] > 60 && A[i + 1] > 150) || (A[i] > 200 && A[i + 1] > 90 && A[i + 2] > 100 && A[i] - A[i + 1] > 50);   // (drool blue, not a ghost's pale blue shading; tongue pinks)
    { let h = 0; if (K) for (const k of [1, 9]) for (let y = (y0 + y1) >> 1; y < N; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4; if (hangC(F[k], i) && hangC(baseP, i) && !hangC(K[k], i)) h++; } m.hangLeft = h; }
    const hanging = /Tongue|Drool|AWOOGA/.test(mouthT);
    m.noTwin = !!(K && NB.twin === false && !hanging && !/^(Smile|Frown|Mustache|Straw|Match)$/.test(mouthT));
    // (measured only where the engine takes it off (NB.hang: drool, on some kinds, index.html HANG_KINDS); the rest still keep it,
    //  failed as before)
    if (K && hanging && (NB.twin === false || NB.twinLoose)) m.noTwin = NB.hang ? m.hangLeft > 300 : true;

    // the rest face against the talking ones: what it shows that no talking frame has anywhere near (drool, a hanging tongue,
    // a gum bubble; a smile resting between words is a mouth like the talking ones, and isn't counted)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * N + x) * 4; if (rest === 1 || dif(F[rest], F[1], i) <= 90 || dark(F[rest], i)) continue;
      let seen = false; for (let k = 1; k < 10 && !seen; k++) { if (k === rest) continue; for (let dy = -4; dy <= 4 && !seen; dy += 2) for (let dx = -4; dx <= 4 && !seen; dx += 2) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const j = (yy * N + xx) * 4; if (Math.abs(F[k][j] - F[rest][i]) + Math.abs(F[k][j + 1] - F[rest][i + 1]) + Math.abs(F[k][j + 2] - F[rest][i + 2]) < 60) seen = true; } }
      if (!seen) m.restFlash++; }
    m.box = (mb[2] - mb[0]) * (mb[3] - mb[1]);
    let png = null;
    if (strip) { const Z = 180, pad = 60, bx = [Math.max(0, mb[0] - pad), Math.max(0, mb[1] - pad), Math.min(N, mb[2] + pad), Math.min(N, mb[3] + pad)], sc = Z / Math.max(bx[2] - bx[0], bx[3] - bx[1]);
      const c = document.createElement('canvas'); c.width = Z * 10; c.height = Z; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      const order = [rest, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].filter(k => k !== rest), ...(rest ? [0] : [])].slice(0, 10);
      for (let j = 0; j < order.length; j++) { const k = order[j], fc = cv(); fc.getContext('2d').putImageData(new ImageData(F[k], N, N), 0, 0);
        g.save(); g.translate(j * Z, 0); g.beginPath(); g.rect(0, 0, Z, Z); g.clip(); g.scale(sc, sc); g.translate(-bx[0], -bx[1]); g.drawImage(fc, 0, 0); g.restore();
        g.fillStyle = '#000'; g.font = '11px sans-serif'; g.fillText((j === 0 ? 'rest ' : '') + k + (per[k] ? ' ' + per[k].join('/') : ''), j * Z + 3, 11); }
      png = c.toDataURL(); }
    // (a close-up of the worst straight edge, marked, to look at: tools/test/nibcheck.mjs writes it as <id>.edge.png)
    if (m.boxEdge >= 18 && m.edgeAt && m.edgeAt[3]) { const [ex, ey, ed, ek] = m.edgeAt, c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d'), fc = cv();
      fc.getContext('2d').putImageData(new ImageData(F[ek], N, N), 0, 0); g.imageSmoothingEnabled = false; g.drawImage(fc, ex - 60, ey - 60, 120, 120, 0, 0, 240, 240);
      g.strokeStyle = '#0f0'; g.beginPath(); if (ed === 'h') { g.moveTo((60 - m.boxEdge) * 2, 126); g.lineTo(120, 126); } else { g.moveTo(126, (60 - m.boxEdge) * 2); g.lineTo(126, 120); } g.stroke(); m.edgePng = c.toDataURL(); }
    if (window.__dbgFrame) { const c = cv(); c.getContext('2d').putImageData(new ImageData(F[window.__dbgFrame], N, N), 0, 0); m.dbgPng = c.toDataURL(); }
    return { m, per, kit, rest, png, dump };
  }, { id, strip:true, mouthT:kindOf(id)[1] }).catch(e => ({ err:'page: ' + String(e).slice(0, 160) }));
  const [kind, mouth] = kindOf(id);
  const rec = { id, kind, mouth, ms:Date.now() - t0 };
  if (r.err) { rec.fail = [r.err]; if (/page:|Target|crash/.test(r.err)) await open(); }
  else { const m = r.m, f = [];
    // (teethTan is measured but doesn't fail a Nibble: it missed the brown bear fangs, which were in the kit itself, and flags the
    //  gecko grin's tinted ends; the kit's teeth are checked by tools/test/teeth_check.py, which caught the fangs)
    if (m.scraps > 250) f.push('scraps ' + m.scraps); if (m.seam > 60) f.push('seam ' + m.seam);
    if (m.restFlash > 2500) f.push('restFlash ' + m.restFlash); if (m.foreign > 400) f.push('foreign ' + m.foreign);
    if (m.boxEdge >= 18) f.push('boxEdge ' + m.boxEdge); if (m.noTwin) f.push('noTwin'); if (m.liveOwn) f.push('liveOwn'); if (m.outside > 600) f.push('outside ' + m.outside); if (m.blinkOff > (m.blinkSpot != null ? 200 : 400)) f.push('blinkOff ' + m.blinkOff);
    // (closed-eye art is made for this Nibble's eyes, so it must blink: every bear lost its blink on 30 Nov and nothing failed)
    if (m.eyeSet && !m.blinks) f.push('noBlink'); if (m.teethSkin > 400 && !/match|straw|mustache/i.test(String(mouth))) f.push('teethSkin ' + m.teethSkin);   // (not a match, straw or mustache: its own, drawn in front of the teeth)
    const ah = m.open.find(o => o[0] === 3); if (m.restOpen > 0.35 * ah[1]) f.push('restOpen ' + m.restOpen + '/' + ah[1]); if (r.kit ? ah[1] < 0.5 * ah[2] : m.ahChange < 2000) f.push('noOpen ' + ah[1] + (r.kit ? '/' + ah[2] : ''));
    Object.assign(rec, { kit:r.kit, rest:r.rest, m, per:r.per, fail:f }); }
  fs.appendFileSync(rf, JSON.stringify(rec) + '\n');
  if (rec.m && rec.m.edgePng) { if (rec.fail.length) fs.writeFileSync(`${out}/strips/${id}.edge.png`, Buffer.from(rec.m.edgePng.split(',')[1], 'base64')); delete rec.m.edgePng; }
  if (rec.m && rec.m.dbgPng) { fs.writeFileSync(`${out}/${id}.f${process.env.DBGF}.png`, Buffer.from(rec.m.dbgPng.split(',')[1], 'base64')); delete rec.m.dbgPng; }
  if (r.dump) { fs.writeFileSync(`${out}/${id}.f1.png`, Buffer.from(r.dump[0].split(',')[1], 'base64')); fs.writeFileSync(`${out}/${id}.base.png`, Buffer.from(r.dump[1].split(',')[1], 'base64')); }
  if (r.png && (rec.fail.length || process.env.STRIPS === 'all')) fs.writeFileSync(`${out}/strips/${id}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  if (++n % 25 === 0) { console.log(n, 'done'); await open(); if (process.env.FLAGS) await pg.evaluate(f => { for (const k of f.split(',')) window[k] = true; }, process.env.FLAGS); }   // (a fresh page now and then: the made Nibbles' memory back)
}
await b.close();
// summary
const all = fs.readFileSync(rf, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)), bad = all.filter(x => x.fail.length);
const by = {}; for (const x of bad) for (const f of x.fail) { const k = f.split(' ')[0]; (by[k] = by[k] || []).push(x.id); }
console.log(`${all.length} Nibbles checked, ${all.length - bad.length} pass, ${bad.length} fail`); for (const k in by) console.log(' ', k, by[k].length, by[k].slice(0, 12).join(','));
