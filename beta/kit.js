// Kit engine: makes any Nibble talk from its own picture plus its kind's talking kit.
// Every Nibble of a kind is drawn in the same pose at the same spot, so a reference Nibble's 10 mouths and blink
// line up on all of them. The kit is recoloured to this Nibble's skin by comparing the two pictures at the same
// spots (outside the mouth), and only the pixels that really change are taken from the kit.

const N = 1000;
const cv = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
// one working canvas for reading pictures (a new 4 MB canvas per picture read piled up on phones)
let SCR = null;
const data = img => { const c = SCR || (SCR = cv()), g = c.getContext('2d', { willReadFrequently:true }); g.clearRect(0, 0, N, N); g.drawImage(img, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
const bin = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
const dist = (a, i, b, j) => Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);
const lum = (d, i) => d[i] + d[i + 1] + d[i + 2];

// colour palettes as a 32x32x32 grid of 5-bit colours, widened by r steps so near shades count too
function palette(count, min, r) {
  const o = new Uint8Array(32768);
  for (let k = 0; k < 32768; k++) { if (count[k] < min) continue; const R = k >> 10, G = (k >> 5) & 31, B = k & 31;
    for (let a = Math.max(0, R - r); a <= Math.min(31, R + r); a++) for (let b = Math.max(0, G - r); b <= Math.min(31, G + r); b++) for (let c = Math.max(0, B - r); c <= Math.min(31, B + r); c++) o[(a << 10) | (b << 5) | c] = 1; }
  return o;
}
const inPal = (P, r, g, b) => P[bin(Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)))] === 1;

function grow(m, r) {   // square dilate
  const t = new Uint8Array(N * N), o = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) { let c = 0; const row = y * N; for (let x = 0; x < Math.min(r, N); x++) c += m[row + x];
    for (let x = 0; x < N; x++) { if (x + r < N) c += m[row + x + r]; if (x - r - 1 >= 0) c -= m[row + x - r - 1]; t[row + x] = c > 0 ? 1 : 0; } }
  for (let x = 0; x < N; x++) { let c = 0; for (let y = 0; y < Math.min(r, N); y++) c += t[y * N + x];
    for (let y = 0; y < N; y++) { if (y + r < N) c += t[(y + r) * N + x]; if (y - r - 1 >= 0) c -= t[(y - r - 1) * N + x]; o[y * N + x] = c > 0 ? 1 : 0; } }
  return o;
}
function soft(m, px = 1.5) {   // mask -> blurred alpha 0..1
  const c = cv(), g = c.getContext('2d', { willReadFrequently:true }), id = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) id.data[i * 4 + 3] = m[i] ? 255 : 0;
  g.putImageData(id, 0, 0); const b = cv(), bg = b.getContext('2d', { willReadFrequently:true }); bg.filter = `blur(${px}px)`; bg.drawImage(c, 0, 0);
  const d = bg.getImageData(0, 0, N, N).data, a = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = Math.min(m[i] ? 1 : 0.999, d[i * 4 + 3] / 255); return a;
}

function unfleck(D) {
  const dk = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { const i = p * 4; if (D[i + 3] > 128 && D[i] + D[i + 1] + D[i + 2] < 140) dk[p] = 1; }
  const big = blobs(dk, 40);
  for (let p = 0; p < N * N; p++) { if (!dk[p] || big[p]) continue; const x = p % N, y = (p / N) | 0; let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const q = yy * N + xx; if (dk[q]) continue; const j = q * 4; r += D[j]; g += D[j + 1]; b += D[j + 2]; n++; }
    if (n) { const i = p * 4; D[i] = r / n; D[i + 1] = g / n; D[i + 2] = b / n; } }
}
// pixels set in m, minus specks smaller than min
function blobs(m, min) {
  const lab = new Int32Array(N * N), q = new Int32Array(N * N), out = new Uint8Array(N * N); let id = 0;
  for (let s = 0; s < N * N; s++) { if (!m[s] || lab[s]) continue; id++; let h = 0, t = 0; q[t++] = s; lab[s] = id;
    while (h < t) { const p = q[h++], x = p % N; for (const r of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (r >= 0 && r < N * N && m[r] && !lab[r]) { lab[r] = id; q[t++] = r; } }
    if (t >= min) for (let k = 0; k < t; k++) out[q[k]] = 1; }
  return out;
}
function fillHoles(m) {
  const seen = new Uint8Array(N * N), q = new Int32Array(N * N); let h = 0, t = 0;
  const push = p => { if (!m[p] && !seen[p]) { seen[p] = 1; q[t++] = p; } };
  for (let x = 0; x < N; x++) { push(x); push((N - 1) * N + x); } for (let y = 0; y < N; y++) { push(y * N); push(y * N + N - 1); }
  while (h < t) { const p = q[h++], x = p % N; if (x > 0) push(p - 1); if (x < N - 1) push(p + 1); if (p >= N) push(p - N); if (p < N * N - N) push(p + N); }
  return m.map((v, p) => v || !seen[p] ? 1 : 0);
}
function shrink(m, r) { const inv = m.map(v => v ? 0 : 1), g = grow(inv, r); return g.map(v => v ? 0 : 1); }

// fill the hole from the picture's own pixels around it, ring by ring (only from pixels this mouth leaves alone);
// ink lines barely count, so a fill takes the colour of the clothes, not of their outlines
function inpaint(T, hole, busy) {
  const out = new Map(), F = new Float32Array(N * N * 4), st = new Uint8Array(N * N);   // st: 0 unknown, 1 known source, 2 filled
  let front = [];
  for (let p = 0; p < N * N; p++) { if (hole[p]) { front.push(p); continue; } if (busy[p] || T[p * 4 + 3] <= 200) continue;
    // (a soft edge, part line and part face, carried in as a grey smear on a white ghost (the nibble check, 24 Nov): only flat
    //  colour counts fully)
    const i = p * 4, x = p % N; let flat = true; for (const j of [p - 1, p + 1, p - N, p + N]) { if (j < 0 || j >= N * N || (j === p - 1 && x === 0) || (j === p + 1 && x === N - 1)) continue; const k = j * 4; if (Math.abs(T[k] - T[i]) + Math.abs(T[k + 1] - T[i + 1]) + Math.abs(T[k + 2] - T[i + 2]) > 24) { flat = false; break; } }
    const w = T[i] + T[i + 1] + T[i + 2] < 200 ? 0.08 : flat ? 1 : 0.06; F[i] = T[i]; F[i + 1] = T[i + 1]; F[i + 2] = T[i + 2]; F[i + 3] = w; st[p] = 1; }
  if (!front.length) return out;
  for (let pass = 0; pass < 500 && front.length; pass++) {
    const next = [], add = [];
    for (const p of front) { const x = p % N; let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, q = p + dy * N + dx;
        if (xx < 0 || xx >= N || q < 0 || q >= N * N || !st[q]) continue; const j = q * 4, w = F[j + 3]; r += F[j] * w; g += F[j + 1] * w; b += F[j + 2] * w; n += w; }
      if (n >= 0.9) add.push(p, r / n, g / n, b / n, Math.min(1, n / 3)); else next.push(p); }
    if (!add.length) break;
    for (let k = 0; k < add.length; k += 5) { const p = add[k], j = p * 4; F[j] = add[k + 1]; F[j + 1] = add[k + 2]; F[j + 2] = add[k + 3]; F[j + 3] = add[k + 4]; st[p] = 2; }
    front = next;
  }
  for (let p = 0; p < N * N; p++) if (st[p] === 2) { const j = p * 4; out.set(p, [Math.round(F[j]), Math.round(F[j + 1]), Math.round(F[j + 2])]); }
  // then each filled pixel takes the colour of the nearest flat source, as the art is flat colour: an average of the colours
  // around came out as a grey smear between a ghost's white face and its pale blue shade (the nibble check, 24 Nov)
  { const src = new Int32Array(N * N).fill(-1), q = []; for (let p = 0; p < N * N; p++) if (st[p] === 1 && F[p * 4 + 3] === 1) { src[p] = p; q.push(p); }
    for (let h = 0; h < q.length; h++) { const p = q[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && src[j] < 0 && st[j] === 2) { src[j] = src[p]; q.push(j); } }
    for (const [p, c] of out) { const s0 = src[p]; if (s0 < 0 || c[0] + c[1] + c[2] < 200) continue; const j = s0 * 4; out.set(p, [T[j], T[j + 1], T[j + 2]]); } }
  return out;
}

// colour map from the reference's colours to this Nibble's, learned where both show the same body part
function colourMap(R, T, where, okT) {
  // per reference colour: the median of this Nibble's colours at the same spots, kept only when they agree
  const lists = new Map();
  for (let p = 0; p < N * N; p++) { if (!where[p]) continue; const i = p * 4;
    if (R[i + 3] < 220 || T[i + 3] < 220 || lum(R, i) < 75 || lum(T, i) < 75) continue;   // skip ink and see-through
    const k = bin(R[i], R[i + 1], R[i + 2]); let l = lists.get(k); if (!l) lists.set(k, l = []);
    l.push(p); }
  const known = [], rejected = [];
  const med = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
  for (let [k, ps] of lists) { if (ps.length < 12) continue;
    if (ps.length > 4000) { const st = ps.length / 4000; ps = Array.from({ length:4000 }, (_, j) => ps[Math.floor(j * st)]); }   // spread over the whole area, not just its top
    // (this Nibble's commonest colour at those spots, not each channel's median: a white ghost with a pale blue shade got a
    //  grey-blue in between, a band across its face in every talking mouth (the nibble check, 24 Nov))
    let tr, tg, tb; { const cnt = new Map(); for (const p of ps) { const i = p * 4, kk = bin(T[i], T[i + 1], T[i + 2]); let e = cnt.get(kk); if (!e) cnt.set(kk, e = [0, 0, 0, 0]); e[0]++; e[1] += T[i]; e[2] += T[i + 1]; e[3] += T[i + 2]; }
      let be = null; for (const e of cnt.values()) if (!be || e[0] > be[0]) be = e;
      if (be[0] >= ps.length * 0.25) { tr = be[1] / be[0]; tg = be[2] / be[0]; tb = be[3] / be[0]; } else { tr = med(ps.map(p => T[p * 4])); tg = med(ps.map(p => T[p * 4 + 1])); tb = med(ps.map(p => T[p * 4 + 2])); } }
    let agree = 0; for (const p of ps) { const i = p * 4; if (Math.abs(T[i] - tr) + Math.abs(T[i + 1] - tg) + Math.abs(T[i + 2] - tb) < 60) agree++; }
    if (agree < ps.length * 0.6) continue;   // this colour lands on different things in this Nibble (clothes, glasses): not skin to copy
    if (okT && !okT(tr, tg, tb, R[ps[0] * 4], R[ps[0] * 4 + 1], R[ps[0] * 4 + 2])) { rejected.push([tr, tg, tb, ps.length]); continue; }   // it lands on this Nibble's hat, clothes or background, not its skin
    const r = med(ps.map(p => R[p * 4])), g = med(ps.map(p => R[p * 4 + 1])), b = med(ps.map(p => R[p * 4 + 2]));
    known.push({ r, g, b, tr, tg, tb, n:ps.length, at:ps[ps.length >> 1] }); }
  colourMap.last = { known, rejected };
  const cache = new Map();
  return (r, g, b) => {
    const k = bin(r, g, b); let m = cache.get(k);
    if (m === undefined) { m = null; let best = 46;
      // the nearest known colour, with its shift blended with the other near ones, so neighbouring shades don't jump
      for (const c of known) { const d = Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b); if (d < best) { best = d; m = c; } }
      if (m) { let w = 0, dr = 0, dg = 0, db = 0; const r0 = ((r >> 3) << 3) + 4, g0 = ((g >> 3) << 3) + 4, b0 = ((b >> 3) << 3) + 4;
        for (const c of known) { const d = Math.abs(c.r - r0) + Math.abs(c.g - g0) + Math.abs(c.b - b0); if (d > best + 30) continue; const q = 1 / ((d + 6) * (d + 6));
          w += q; dr += (c.tr - c.r) * q; dg += (c.tg - c.g) * q; db += (c.tb - c.b) * q; }
        m = { r:0, g:0, b:0, tr:dr / w, tg:dg / w, tb:db / w, d:best }; }
      cache.set(k, m); }
    // a darker shade of a main skin colour (Gemini often draws the fur darker, and outlines fade into it): the same
    // shade of this Nibble's colour. Checked first for anything that isn't ink, since a dark detail colour can look alike.
    let bd = null, bs = 0, be = r + g + b >= 80 ? 22 : 40;
    for (const c of known) { if (c.r + c.g + c.b < 150) continue; const s0 = (r + g + b) / Math.max(1, c.r + c.g + c.b); if (s0 < 0.12 || s0 > 1.14) continue;   // (a lip shine, a touch lighter than the skin, too)
      const e = Math.abs(r - s0 * c.r) + Math.abs(g - s0 * c.g) + Math.abs(b - s0 * c.b); if (e < be) { be = e; bd = c; bs = s0; } }
    const shade = bd ? [bd.tr * bs, bd.tg * bs, bd.tb * bs].map(v => Math.max(0, Math.min(255, Math.round(v)))) : null;
    if (m && (!shade || m.d < 12)) return [m.tr + (r - m.r), m.tg + (g - m.g), m.tb + (b - m.b)].map(v => Math.max(0, Math.min(255, Math.round(v))));
    return shade || (m ? [m.tr + (r - m.r), m.tg + (g - m.g), m.tb + (b - m.b)].map(v => Math.max(0, Math.min(255, Math.round(v)))) : null);
  };
}

// T: this Nibble's picture (background cut, 1000 px). ref: { base, mouths[10], eyes[5] } of the kind's reference.
// Returns { frames[10], eyes[5], mouthBox, eyeBox } in the builder's format.
export function fromKit(Timg, ref, { blink = true, dbg = null, wideFace = false, loopBody = false, front = false, donor = null, rig = null, gum = false, transplant = true, post = true, collar = true, ink = true, hang = false, clothes = null, twinSkin = false, eyeChain = false, eyeAlt = null } = {}) {
  const T = data(Timg), T0 = T.slice(), R = data(ref.base), K = ref.mouths.map(data);
  const donorPure = donor ? (() => { const c = cv(); c.getContext('2d').drawImage(donor, 0, 0, N, N); return c; })() : null;   // (the twin as it is, for its own talking frames below)
  // Gemini's panels have small dark flecks in the fur: a dark spot too small to be part of a line takes the colour around it
  for (let k = 1; k < 10; k++) unfleck(K[k]);
  if (ref.eyes) ref._E = ref.eyes.map(e => e ? data(e) : null);
  // the mouth zone: where any reference mouth differs from the reference picture
  // (changed in at least 2 of the 9 mouths, so stray specks don't count)
  const hits = new Uint8Array(N * N), Z = new Uint8Array(N * N);
  for (let k = 1; k < 10; k++) { const D = K[k]; for (let p = 0; p < N * N; p++) { const i = p * 4; if (Math.abs(D[i + 3] - R[i + 3]) > 60 || dist(D, i, R, i) > 60) hits[p]++; } }
  { const keep = blobs(hits, 60); for (let p = 0; p < N * N; p++) Z[p] = keep[p]; }
  const Zd = grow(Z, 8), ring = grow(Zd, 46);
  // A Nibble whose own mouth is bigger than the kit's (open, AWOOGA, drooling, a tongue out...) hides what's under its jaw.
  // Every Nibble of a kind is drawn in the same pose, so another with the same skin and outfit and a plain mouth (the
  // donor) shows exactly what's there: the talking mouths are made as if this Nibble had that plain mouth. The resting
  // face stays this Nibble's own.
  // the twin's own mouth line, wiped off its face before anything is taken from it: inside the mouth area, its ink and the
  // soft edge round it become the nearest plain face pixel of the twin. Left on, it sat a pixel or two off the kit's line as
  // doubled lines, ticks and grey streaks on every twin-faced Nibble (ghosts most; the nibble check, 24 Nov)
  const redish = (A, i) => A[i] > A[i + 1] * 1.4 && A[i] - A[i + 1] > 50;   // (a mouth's reds and pinks: not wiped)
  let wipedM = null;   // (the twin's own mouth line, wiped: there the kit's frame decides, line or face)
  if (donor && !self.__noWipe) { const Dn0 = data(donor), reg = grow(Zd, 80), dk = new Uint8Array(N * N), wipe = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { if (!reg[p]) continue; const i = p * 4; if (Dn0[i + 3] > 200 && lum(Dn0, i) < 300) dk[p] = 1; }
    // (only its mouth line and marks: ink pieces lying mostly inside the mouth area. Its face's outline and anything
    //  crossing the area stay: wiping every dark pixel there cut boxes into 30-odd ghosts, 24 Nov)
    const lab = new Uint8Array(N * N), q = new Int32Array(N * N);
    for (let s0 = 0; s0 < N * N; s0++) { if (!dk[s0] || lab[s0] || !Zd[s0]) continue; let h = 0, t = 0, inZ = 0; q[t++] = s0; lab[s0] = 1;
      while (h < t) { const p = q[h++], x = p % N; if (Zd[p]) inZ++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && dk[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
      if (inZ >= t * 0.7 && t < 6000) for (let k = 0; k < t; k++) wipe[q[k]] = 1; }
    let fl = 0, fn = 0; for (let p = 0; p < N * N; p++) { const i = p * 4; if (Zd[p] && !wipe[p] && Dn0[i + 3] > 200 && lum(Dn0, i) >= 450) { fl += lum(Dn0, i); fn++; } }
    const fL = fn ? fl / fn : 600, wg = grow(wipe, 3);
    for (let p = 0; p < N * N; p++) { const i = p * 4; if (wg[p] && Dn0[i + 3] > 200 && lum(Dn0, i) < fL - 60 && !redish(Dn0, i)) wipe[p] = 1; }   // (its soft grey edge too)
    const src = new Int32Array(N * N).fill(-1), qq = [];
    for (let p = 0; p < N * N; p++) { if (wipe[p] || Dn0[p * 4 + 3] < 200 || lum(Dn0, p * 4) < fL - 60) continue; const x = p % N; if (!((x > 0 && wipe[p - 1]) || (x < N - 1 && wipe[p + 1]) || (p >= N && wipe[p - N]) || (p < N * N - N && wipe[p + N]))) continue; src[p] = p; qq.push(p); }
    for (let h = 0; h < qq.length; h++) { const p = qq[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && wipe[j] && src[j] < 0) { src[j] = src[p]; qq.push(j); } }
    // (each from the nearest flat face pixel straight above or below it, where there is one close: a mouth line between a
    //  gnome's white moustache band and its grey beard splits along its middle, each side its own colour. The nearest
    //  pixel any way round took the line's soft grey edge too and left white and grey dashes along it, 28 Nov)
    const flatD = j => { if (Dn0[j * 4 + 3] < 200 || wipe[j] || lum(Dn0, j * 4) < fL - 60) return false; const x = j % N; for (const o of [j - 2, j + 2, j - 2 * N, j + 2 * N]) { if (o < 0 || o >= N * N || (x < 2 && o === j - 2) || (x > N - 3 && o === j + 2)) continue; if (dist(Dn0, o * 4, Dn0, j * 4) > 18) return false; } return true; };
    const vsrc = new Int32Array(N * N).fill(-1);
    if (!self.__noVWipe) for (let p = 0; p < N * N; p++) { if (!wipe[p]) continue; let up = -1, dn = -1;
      for (let d = 1; d <= 24 && up < 0; d++) { const j = p - d * N; if (j < 0) break; if (!wipe[j] && flatD(j)) up = j; }
      for (let d = 1; d <= 24 && dn < 0; d++) { const j = p + d * N; if (j >= N * N) break; if (!wipe[j] && flatD(j)) dn = j; }
      if (up >= 0 && dn >= 0) vsrc[p] = (p - up <= dn - p) ? up : dn; }
    for (let p = 0; p < N * N; p++) { const s0 = vsrc[p] >= 0 ? vsrc[p] : wipe[p] ? src[p] : -1; if (s0 >= 0) { const i = p * 4, j = s0 * 4; Dn0[i] = Dn0[j]; Dn0[i + 1] = Dn0[j + 1]; Dn0[i + 2] = Dn0[j + 2]; } }
    wipedM = wipe; donor.getContext('2d').putImageData(new ImageData(Dn0, N, N), 0, 0); }
  const pastedM = new Uint8Array(N * N); let zoneM = null, DnW = null, looseCloth = null, eyeKeep = null, frontCloth = null;   // (DnW: the twin, its own mouth line wiped)
  if (donor) { const Dn = data(donor), zone = grow(Zd, 320), dm = new Uint8Array(N * N); DnW = Dn;
    let ztop = N; for (let p = 0; p < N * N; p++) if (Z[p]) { ztop = (p / N) | 0; break; }
    // (a gum bubble swells up over the snout, well above the mouth: all of it goes, GEAUX 21 Nov. The eyes stay this Nibble's own)
    // (a tongue sticking up past the mouth's top (a gecko's tongue curled over its lip) is the mouth too: it was cut flat
    //  along that line, its top left over every talking mouth (the nibble check, 24 Nov))
    const zNear = grow(Zd, 40);   // (a tongue is next to the mouth; a red cap isn't)
    for (let p = 0; p < N * N; p++) { const y = (p / N) | 0; if (y >= ztop - (gum ? 260 : 10)) continue; const i = p * 4;
      if (zNear[p] && T[i] > 190 && T[i + 1] < 150 && T[i] - T[i + 1] > 70 && dist(T, i, Dn, i) > 50) continue; zone[p] = 0; }   // (the eyes, a hat: this Nibble's own, never the donor's)
    // (with a gum bubble, only where the blink actually changes the picture: the beaver's blink layer reaches down over its whole snout)
    if (ref.eyes) for (const e of [ref.eyes[3], ref.eyes[4]]) if (e) { const E = data(e), ez = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (E[p * 4 + 3] > 20 && (!gum || dist(E, p * 4, R, p * 4) > 40)) ez[p] = 1;
      const tg = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { const i = p * 4; if (!ez[p] && zNear[p] && T[i] > 190 && T[i + 1] < 150 && T[i] - T[i + 1] > 70 && dist(T, i, Dn, i) > 50) tg[p] = 1; }
      const tgG = grow(tg, 9);   // (a tongue next to the eyes, with its outline, is still the tongue)
      const eg = grow(ez, 24); for (let p = 0; p < N * N; p++) if (eg[p] && !(tgG[p] && !ez[p])) zone[p] = 0; }
    for (let p = 0; p < N * N; p++) { if (!zone[p]) continue; const i = p * 4; if (Math.abs(T[i + 3] - Dn[i + 3]) > 60 || dist(T, i, Dn, i) > 50) dm[p] = 1; }
    // only the pieces that reach into the mouth area (the mouth itself, its drool or tongue); not eyes or anything else
    const lab = new Int32Array(N * N), q = new Int32Array(N * N), use = new Uint8Array(N * N); let id = 0;
    for (let s0 = 0; s0 < N * N; s0++) { if (!dm[s0] || lab[s0]) continue; id++; let h = 0, t = 0, inZ = 0; q[t++] = s0; lab[s0] = id;
      while (h < t) { const p = q[h++], x = p % N; if (Zd[p]) inZ++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && dm[j] && !lab[j]) { lab[j] = id; q[t++] = j; } }
      // (mostly in the mouth area: a hood, a scarf or a cape that the donor doesn't wear is this Nibble's own, never swapped)
      if (inZ >= 20) {
        // (a tongue curled out over the lip is mostly outside the mouth area, but it's the mouth: it stayed over every talking
        //  mouth, cut flat along the area's edge (the nibble check, 24 Nov))
        let pk = 0; for (let k = 0; k < t; k++) { const i = q[k] * 4; if (zNear[q[k]] && T[i] > 190 && T[i + 1] < 150 && T[i] - T[i + 1] > 70) pk++; }   // (next to the mouth: a red cap isn't a tongue)
        if (inZ >= t * (gum ? 0.08 : 0.3) || pk >= t * 0.4) for (let k = 0; k < t; k++) use[q[k]] = 1; } }
    // the gum bubble itself, whole: its pink (and the outline and shine inside it), joined to the mouth area
    let gm = null;
    if (gum) { const pink = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { const i = p * 4; if (T[i + 3] > 200 && T[i] > 170 && T[i] - T[i + 1] > 50 && T[i + 2] > T[i + 1] + 20) pink[p] = 1; }
      const lb = new Int32Array(N * N), q2 = new Int32Array(N * N), keep = new Uint8Array(N * N); let n2 = 0;
      for (let s0 = 0; s0 < N * N; s0++) { if (!pink[s0] || lb[s0]) continue; n2++; let h = 0, t = 0, inZ = 0; q2[t++] = s0; lb[s0] = n2;
        while (h < t) { const p = q2[h++], x = p % N; if (Zd[p]) inZ++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && pink[j] && !lb[j]) { lb[j] = n2; q2[t++] = j; } }
        if (inZ >= 20 && t >= 400) for (let k = 0; k < t; k++) keep[q2[k]] = 1; }
      gm = grow(fillHoles(grow(keep, 4)), 6); }
    // (a twin in other clothes (donor.loose): inside the mouth area only)
    const g = grow(fillHoles(use), 3); donor.box = [N, N, 0, 0]; zoneM = zone;
    if (gm) for (let p = 0; p < N * N; p++) if (gm[p]) { g[p] = 1; zone[p] = 1; }
    // (a loose twin's face also over this Nibble's own mouth where it pokes out of the mouth area, up to the area's lowest
    //  line: a mime ghost's round 'O' sits off to the side, and stayed whole beside every talking mouth (the nibble check, 24 Nov))
    // (a twin in other clothes: never over this Nibble's own clothes in the mouth area, a colour its outfit shows well away
    //  from the mouth too. A raccoon's gold chain came out red, the twin's bandana showing through it, 28 Nov)
    let myCloth = null; if (donor.loose && !self.__noLooseCloth) { looseCloth = new Uint8Array(N * N); const far = new Uint32Array(32768), fz = grow(Zd, 60);
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (!fz[p] && T[i + 3] > 200 && ((p / N) | 0) > ztop) far[bin(T[i], T[i + 1], T[i + 2])]++; }
      myCloth = p => { const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 150 || redish(T, i) || (gm && gm[p])) return false; const b = bin(T[i], T[i + 1], T[i + 2]); return far[b] >= 300 && dist(T, i, Dn, i) > 60; };
      // (with their own ink: the chain's links are outlined, and that ink is never this Nibble's mouth below)
      // (not inside the mouth area itself: a gold ghost's gold teeth are its mouth, 28 Nov)
      for (let p = 0; p < N * N; p++) if (zNear[p] && !Z[p] && myCloth(p)) looseCloth[p] = 1;
      looseCloth = grow(looseCloth, 4);
      for (let p = 0; p < N * N; p++) if (looseCloth[p] && ((gm && gm[p]) || (T[p * 4 + 3] > 200 && lum(T, p * 4) >= 150 && !myCloth(p) && dist(T, p * 4, Dn, p * 4) > 60 && !redish(T, p * 4) && lum(T, p * 4) < 450))) looseCloth[p] = 0;
      // (and what it wears there drawn back whole over every talking frame, the gaps between a chain's links too: the twin's
      //  red bandana showed between a raccoon's links, GEAUX's phone run 30 Nov)
      // (not a colour of its face just above the mouth: a gold ghost's whole body is its face's gold, and its gold teeth went too)
      if (!self.__noFrontCloth) { const zW = grow(Zd, 120), m0 = new Uint8Array(N * N), fcP = new Uint32Array(32768);
        for (let p = 0; p < N * N; p++) { const y = (p / N) | 0; if (y >= ztop || y < ztop - 150 || !zW[p]) continue; const i = p * 4; if (T[i + 3] > 200) fcP[bin(T[i], T[i + 1], T[i + 2])]++; }
        for (let p = 0; p < N * N; p++) if (zW[p] && ((p / N) | 0) > ztop && myCloth(p) && fcP[bin(T[p * 4], T[p * 4 + 1], T[p * 4 + 2])] < 30) m0[p] = 1;
        const big = blobs(grow(m0, 3), 400), fc = fillHoles(grow(big, 7)); let n = 0; for (let p = 0; p < N * N; p++) if (fc[p]) n++;
        if (n && n < 120000) frontCloth = fc; if (dbg) dbg.frontCloth = n; }
      if (dbg) dbg.looseCloth = looseCloth.reduce((a, v) => a + v, 0); }
    // (a monocle's chain hanging down the cheek into the mouth area: the eyes' own, never the twin's face over it. Its
    //  colours are what this Nibble shows round its eyes, outside the mouth area, that the twin doesn't, 28 Nov)
    if (eyeChain && !self.__noEyeHang) { const ep = new Uint32Array(32768), zg = grow(Zd, 200);
      for (let p = 0; p < N * N; p++) { if (zone[p] || !zg[p]) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 200 && dist(T, i, Dn, i) > 60) ep[bin(T[i], T[i + 1], T[i + 2])]++; }
      // (only pieces that carry on out of the mouth area into the eyes' own: a gold ghost's gold teeth match its monocle's gold)
      const km = new Uint8Array(N * N); let n = 0; for (let p = 0; p < N * N; p++) { if (!zg[p] || Z[p]) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 200 && !redish(T, i) && Math.max(T[i], T[i + 1], T[i + 2]) - Math.min(T[i], T[i + 1], T[i + 2]) > 60 && ep[bin(T[i], T[i + 1], T[i + 2])] >= 40 && dist(T, i, Dn, i) > 60) km[p] = 1; }   // (a coloured chain, never white: an eye's white matched a grin's teeth, 28 Nov)
      { const kg = grow(km, 6); for (let p = 0; p < N * N; p++) if (kg[p] && !km[p]) km[p] = 2; }   // (2: the few pixels between, their ink: the beads joined)
      { const lab = new Int32Array(N * N), q = new Int32Array(N * N), keep = new Uint8Array(N * N);
        for (let s0 = 0; s0 < N * N; s0++) { if (!km[s0] || lab[s0]) continue; let h = 0, t = 0, inZ = 0, out = 0; q[t++] = s0; lab[s0] = 1;
          while (h < t) { const p = q[h++], x = p % N; if (zone[p]) inZ++; else out++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && km[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
          let c1 = 0; for (let k = 0; k < t; k++) if (km[q[k]] === 1) c1++;
          if (inZ >= 20 && out >= 20 && c1 >= 40) for (let k = 0; k < t; k++) if (zone[q[k]] && !Z[q[k]] && km[q[k]] === 1) { keep[q[k]] = 1; n++; } }   // (never inside the mouth area itself: a gold ghost's gold grillz are its mouth)
        if (n) { eyeKeep = grow(keep, 4); if (looseCloth) for (let p = 0; p < N * N; p++) if (eyeKeep[p]) looseCloth[p] = 1; } }
      if (dbg) dbg.eyeKeep = n; }
    let lm = null;
    if (donor.loose) { let zb = 0; for (let p = 0; p < N * N; p++) if (Z[p]) zb = (p / N) | 0; const mt = new Uint8Array(N * N);
      for (let p = 0; p < N * N; p++) { if (!use[p] || !zNear[p] || ((p / N) | 0) > zb) continue; const i = p * 4; if (T[i + 3] > 200 && (lum(T, i) < 200 || redish(T, i))) mt[p] = 1; }
      lm = grow(fillHoles(grow(mt, 2)), 4); if (looseCloth) for (let p = 0; p < N * N; p++) if (looseCloth[p]) lm[p] = 0; }
    // (outside the mouth area the twin's face only goes where it takes something of this Nibble's mouth away: its own mouth
    //  line's dark corner, pasted over this Nibble's plain skin, stayed as a tick beside every talking mouth (the nibble check, 24 Nov))
    const inkOver = (p) => { if (Zd[p] || (gm && gm[p]) || self.__noInk || !ink) return false; const i = p * 4; if (Dn[i + 3] < 200 || T[i + 3] < 200) return false;
      if (redish(T, i) || (T[i + 2] > 180 && T[i + 1] > 150 && T[i] < 170 && T[i + 2] - T[i] > 50)) return false; return lum(Dn, i) < lum(T, i) - 60; };
    for (let p = 0; p < N * N; p++) if (g[p] && zone[p] && (!donor.loose || Zd[p] || (lm && lm[p]) || (gm && gm[p])) && !inkOver(p) && !(looseCloth && looseCloth[p]) && !(eyeKeep && eyeKeep[p])) { const i = p * 4, x = p % N, y = (p / N) | 0; const b = donor.box; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; T[i] = Dn[i]; T[i + 1] = Dn[i + 1]; T[i + 2] = Dn[i + 2]; T[i + 3] = Dn[i + 3]; pastedM[p] = 1; }
    // (the twin's face carries on where it differs from this Nibble's next to what was pasted, above the mouth: a happy or
    //  drooling beaver's nose is drawn lower than a smiling twin's, and the two nose lines met in a step at the paste's edge.
    //  The whole of the twin's lower nose comes over, so the line runs on (the nibble check, 27 Nov))
    if (!self.__noPasteOn && !donor.loose) { let zt = N; for (let p = 0; p < N * N; p++) if (Z[p]) { zt = (p / N) | 0; break; }
      const lab = new Int32Array(N * N), q = new Int32Array(N * N); let nb = 0, added = 0;
      for (let s0 = 0; s0 < N * N; s0++) { if (!dm[s0] || pastedM[s0] || lab[s0]) continue; nb++; let h = 0, t = 0, touch = 0, above = 0; q[t++] = s0; lab[s0] = nb;
        while (h < t) { const p = q[h++], x = p % N; if (((p / N) | 0) < zt + 40) above++;
          for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) { if (j < 0 || j >= N * N) continue; if (pastedM[j]) touch++; else if (dm[j] && !lab[j]) { lab[j] = nb; q[t++] = j; } } }
        if (touch >= 20 && above >= t * 0.8 && t < 15000 && !gum) for (let k = 0; k < t; k++) { const p = q[k], i = p * 4; if (eyeKeep && eyeKeep[p]) continue; T[i] = Dn[i]; T[i + 1] = Dn[i + 1]; T[i + 2] = Dn[i + 2]; T[i + 3] = Dn[i + 3]; pastedM[p] = 1; added++; } }
      if (dbg) dbg.pasteOn = added; } }
  // a hanging tongue or drool with no twin in its own outfit (hang): below the mouth area nothing takes it away, and it stayed
  // under every talking mouth (39 Nibbles; the nibble check's noTwin, 25 Nov). Its drool blue and tongue pinks, where they
  // touch the mouth area, and their outline round them, where no twin's face went, are filled from
  // this Nibble's own picture around them (its chin, its shirt). The resting face keeps them
  if (hang && !self.__noHang) { const core = new Uint8Array(N * N), zN = grow(Zd, 30); let ztH = N; for (let p = 0; p < N * N; p++) if (Z[p]) { ztH = (p / N) | 0; break; }
    // (and the colours of this Nibble's own mouth inside, whatever they are: a gold bear's or wolf's tongue is orange, and it
    //  stayed hanging under every talking mouth, 28 Nov. Not a colour this Nibble also wears well away from its mouth)
    // (only with a twin: a colour its face shows round the mouth (the muzzle, a shine) is face, not mouth)
    let mPal = null; if (!self.__noHangPal && DnW) { const mc = new Uint32Array(32768), far = new Uint32Array(32768), tw = new Uint32Array(32768), fz = grow(Zd, 250);
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (Zd[p] && DnW[i + 3] > 200) tw[bin(DnW[i], DnW[i + 1], DnW[i + 2])]++; if (T0[i + 3] < 200 || lum(T0, i) < 150) continue; const b = bin(T0[i], T0[i + 1], T0[i + 2]);
        if (!fz[p]) far[b]++; else if (Z[p] && dist(T0, i, DnW, i) > 50) mc[b]++; }   // (in the mouth area itself: a hood's drawstrings just under the chin aren't the mouth, 28 Nov)
      const twN = b => { let n = 0; const r = b >> 10, g = (b >> 5) & 31, bb = b & 31; for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) { const R2 = r + dr, G2 = g + dg, B2 = bb + db; if (R2 < 0 || G2 < 0 || B2 < 0 || R2 > 31 || G2 > 31 || B2 > 31) continue; n += tw[(R2 << 10) | (G2 << 5) | B2]; } return n; };
      for (let b = 0; b < 32768; b++) { const r = ((b >> 10) << 3) + 4, g = (((b >> 5) & 31) << 3) + 4, bb = ((b & 31) << 3) + 4; if (!(r > g * 1.25 && r > bb * 1.05)) continue;   // (a mouth's reds, pinks and oranges only: a gold bear's face was taken for its tongue)
        if (mc[b] >= 150 && far[b] < 400 && twN(b) < 60) (mPal = mPal || new Uint8Array(32768))[b] = 1; }
      if (dbg) dbg.hangPal = mPal ? mPal.reduce((a, v) => a + v, 0) : 0; }
    for (let p = 0; p < N * N; p++) { const i = p * 4; if (T[i + 3] < 200) continue;
      if (mPal && mPal[bin(T[i], T[i + 1], T[i + 2])]) { core[p] = 1; continue; }
      // (its own teeth too, where the twin has none: a wide-open gold wolf's lower fangs stayed as a white blob under every
      //  shut mouth, GEAUX's phone run 30 Nov)
      if (!self.__noHangTeeth && DnW && !pastedM[p] && ((p / N) | 0) > ztH && lum(T, i) >= 630 && Math.max(T[i], T[i + 1], T[i + 2]) - Math.min(T[i], T[i + 1], T[i + 2]) < 40 && dist(T, i, DnW, i) > 60) { core[p] = 1; continue; }
      if ((T[i + 2] > 170 && T[i + 2] - T[i] > 45 && T[i + 1] > 140) || (T[i] > 200 && T[i + 1] > 90 && T[i + 2] > 100 && T[i] - T[i + 1] > 50)) core[p] = 1; }   // (a darker tongue (a wolf's AWOOGA, 255,90,120) comes from the learned colours above; lower here, a hood's red drawstrings went too)
    const lab = new Int32Array(N * N), q = new Int32Array(N * N), keep = new Uint8Array(N * N); let nb = 0;
    for (let s0 = 0; s0 < N * N; s0++) { if (!core[s0] || lab[s0]) continue; nb++; let h = 0, t = 0, near = 0; q[t++] = s0; lab[s0] = nb;
      while (h < t) { const p = q[h++], x = p % N; if (zN[p]) near++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && core[j] && !lab[j]) { lab[j] = nb; q[t++] = j; } }
      if (near >= 10 && t >= 40) for (let k = 0; k < t; k++) keep[q[k]] = 1; }
    // (and the drops below it: a drop that fell off the drool's end is drool too)
    { const kn = grow(keep, 60); lab.fill(0); for (let s0 = 0; s0 < N * N; s0++) { if (!core[s0] || keep[s0] || lab[s0]) continue; let h = 0, t = 0, near = 0; q[t++] = s0; lab[s0] = 1;
        while (h < t) { const p = q[h++], x = p % N; if (kn[p]) near++; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && core[j] && !lab[j] && !keep[j]) { lab[j] = 1; q[t++] = j; } }
        if (near && t >= 8 && t < 6000) for (let k = 0; k < t; k++) keep[q[k]] = 1; } }
    const band = grow(keep, 11), hm = new Uint8Array(N * N); let n = 0;
    for (let p = 0; p < N * N; p++) if (band[p] && !pastedM[p]) { hm[p] = 1; n++; }
    // (filled ring by ring from the plain picture around, each pixel the average of its filled or plain neighbours: a ghost's
    //  shaded face has no flat colour to copy, and the drool was left as it was)
    if (n) { const busy = grow(core, 3), st = new Uint8Array(N * N);   // (the twin's face pasted in is a source; the drool and tongue never)
      for (let p = 0; p < N * N; p++) if (!hm[p] && (pastedM[p] || !busy[p]) && T[p * 4 + 3] > 200) st[p] = 1;
      // first the nearest plain colour (a shirt, a flat chin); where there's none near (a shaded face), the average around
      const f = inpaint(T, hm, (() => { const b = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (!st[p]) b[p] = 1; return b; })());
      for (const [p, c] of f) { const i = p * 4; T[i] = c[0]; T[i + 1] = c[1]; T[i + 2] = c[2]; T[i + 3] = 255; st[p] = 1; }
      let front = []; for (let p = 0; p < N * N; p++) if (hm[p] && !st[p]) front.push(p);
      for (let pass = 0; pass < 400 && front.length; pass++) { const next = [], add = [];
        for (const p of front) { const x = p % N; let r = 0, g = 0, b = 0, c = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, q = p + dy * N + dx; if ((!dx && !dy) || xx < 0 || xx >= N || q < 0 || q >= N * N || !st[q]) continue; const j = q * 4; r += T[j]; g += T[j + 1]; b += T[j + 2]; c++; }
          if (c >= 2) add.push(p, r / c, g / c, b / c); else next.push(p); }
        if (!add.length) break;
        for (let k = 0; k < add.length; k += 4) { const i = add[k] * 4; T[i] = Math.round(add[k + 1]); T[i + 1] = Math.round(add[k + 2]); T[i + 2] = Math.round(add[k + 3]); T[i + 3] = 255; st[add[k]] = 1; }
        front = next; } }
    if (dbg) dbg.hang = n; }
  for (let p = 0; p < N * N; p++) if (Zd[p]) ring[p] = 0;
  // and around the eyes (the blink layers): the fur there can differ from the snout's
  const EZ = new Uint8Array(N * N); let eyeRing = null;
  if (ref.eyes && ref.eyes[4]) { for (const k of [3, 4]) { const E = data(ref.eyes[k]); for (let p = 0; p < N * N; p++) if (E[p * 4 + 3] > 20) EZ[p] = 1; }
    eyeRing = grow(EZ, 34); for (let p = 0; p < N * N; p++) if (EZ[p] || Zd[p]) eyeRing[p] = 0; }
  // the reference's face colours (fur, snout, cheeks): the commonest colours just above the mouth
  let zy = 0, zn = 0; for (let p = 0; p < N * N; p++) if (Z[p]) { zy += (p / N) | 0; zn++; } zy = zn ? zy / zn : N / 2;
  const skinOf = (where, above) => { const cnt = new Map(); let tot = 0;
    for (let p = 0; p < N * N; p++) { if (!where[p] || (above && ((p / N) | 0) > zy)) continue; const i = p * 4; if (R[i + 3] < 220 || lum(R, i) < 75) continue; const k = bin(R[i], R[i + 1], R[i + 2]); cnt.set(k, (cnt.get(k) || 0) + 1); tot++; }
    return [...cnt].filter(([, n]) => n > tot * 0.02).sort((a, b) => b[1] - a[1]).map(([k]) => k); };   // commonest first
  const snout = skinOf(ring, true), eyeSkin = eyeRing ? skinOf(eyeRing, false) : [];
  const nearK = (list, r0, g0, b0) => { for (const k of list) { const r = (k >> 10) << 3, g = ((k >> 5) & 31) << 3, b = (k & 31) << 3; if (Math.abs(r0 - r - 4) + Math.abs(g0 - g - 4) + Math.abs(b0 - b - 4) < 42) return true; } return false; };
  // the mouth's own colours (inside, tongue, teeth): what the kit draws where the reference shows snout skin
  const mc = new Uint32Array(32768), body = new Uint32Array(32768);   // body: the reference's own colours at its mouth (chin, lips)
  for (let p = 0; p < N * N; p++) { if (!Zd[p] && !ring[p]) continue; const i = p * 4; if (R[i + 3] > 200 && lum(R, i) >= 75) body[bin(R[i], R[i + 1], R[i + 2])]++; }
  const bodyP = palette(body, 150, 1);
  for (let k = 1; k < 10; k++) { const D = K[k]; for (let p = 0; p < N * N; p++) { if (!Zd[p]) continue; const i = p * 4;
    if (R[i + 3] < 200 || D[i + 3] < 200 || !Z[p] || dist(D, i, R, i) < 60) continue; if (!inPal(bodyP, D[i], D[i + 1], D[i + 2])) mc[bin(D[i], D[i + 1], D[i + 2])]++; } }
  const mouthP = palette(mc, 15, 1);
  const mouthHue = (r, g, b) => r + g + b < 160 || (r + g + b < 300 && r > g * 1.5 && r > b * 1.3) || (r + g + b > 660 && Math.max(r, g, b) - Math.min(r, g, b) < 40) || (r > 60 && g < r * 0.45 && b < r * 0.75 && b > g * 0.6) || (r > 170 && b >= g * 0.95 && g < r * 0.78) || (r > 200 && r - g > 70 && r - b > 70 && b > g * 0.7 && r + g + b < 560);   // salmon tongues
  const isDrip = (r, g, b) => b > 180 && g > 150 && r < 170 && b - r > 50;   // drool: never a chin colour
  const isMouthC = (r, g, b) => r + g + b < 160 || (inPal(mouthP, r, g, b) && mouthHue(r, g, b));
  // fur around the eyes counts as skin too, but not a colour the mouth uses (white horns next to the eyes vs white teeth)
  // the jaw's own colours (a lighter chin, lips): the reference's colours inside the mouth zone
  const jaw = (() => { const cnt = new Map(); let tot = 0;
    for (let p = 0; p < N * N; p++) { if (!Z[p]) continue; const i = p * 4; if (R[i + 3] < 220 || lum(R, i) < 75 || isMouthC(R[i], R[i + 1], R[i + 2])) continue; const k = bin(R[i], R[i + 1], R[i + 2]); cnt.set(k, (cnt.get(k) || 0) + 1); tot++; }
    // a chin stays by the mouth; clothes the jaw moves over (a hoodie, a scarf) spread over the body too
    const nearZ = grow(Zd, 60), all = new Map(), by = new Map();
    for (let p = 0; p < N * N; p++) { const i = p * 4; if (R[i + 3] < 220) continue; const k = bin(R[i], R[i + 1], R[i + 2]); if (!cnt.has(k)) continue; all.set(k, (all.get(k) || 0) + 1); if (nearZ[p]) by.set(k, (by.get(k) || 0) + 1); }
    return [...cnt].filter(([k, n]) => n > tot * 0.03 && (by.get(k) || 0) >= (all.get(k) || 1) * 0.6).map(([k]) => k); })();
  const notMouth = k => !isMouthC(((k >> 10) << 3) + 4, (((k >> 5) & 31) << 3) + 4, ((k & 31) << 3) + 4);
  // (never the ink: near-black learned as 'skin' from a dark-furred reference turned every outline into fur colour)
  const kLum = k => ((k >> 10) << 3) + (((k >> 5) & 31) << 3) + ((k & 31) << 3) + 12;
  // (and never a colour the kit's own picture wears near its jaw, as listed for it (index.html KIT_CLOTHES): the wolf kit's
  //  grey shirt was learned as chin skin, so a wolf's own jacket and white collar there counted as its old mouth and were
  //  filled over as a grey box, 27 Nov)
  const notCloth = k => { if (!clothes || self.__noKitClothes) return true; const r = ((k >> 10) << 3) + 4, g = (((k >> 5) & 31) << 3) + 4, b = ((k & 31) << 3) + 4; return !clothes.some(c => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) < 48); };
  const skin = [...new Set([...snout, ...jaw.filter(notMouth), ...(eyeRing ? eyeSkin.filter(k => !snout.includes(k) && notMouth(k)) : [])])].filter(k => (kLum(k) >= 100 || k === snout[0]) && (k === snout[0] || notCloth(k)));
  const lumSkin = snout.length ? ((snout[0] >> 10) << 3) + (((snout[0] >> 5) & 31) << 3) + ((snout[0] & 31) << 3) + 12 : 600;
  const isSkinC = (r0, g0, b0) => { for (const k of skin) { const r = (k >> 10) << 3, g = ((k >> 5) & 31) << 3, b = (k & 31) << 3; if (Math.abs(r0 - r - 4) + Math.abs(g0 - g - 4) + Math.abs(b0 - b - 4) < 42) return true; } return false; };
  const plainSkin = (S, i) => { for (const k of skin) { const r = (k >> 10) << 3, g = ((k >> 5) & 31) << 3, b = (k & 31) << 3; if (Math.abs(S[i] - r - 4) + Math.abs(S[i + 1] - g - 4) + Math.abs(S[i + 2] - b - 4) < 24) return true; } return false; };   // (a plain skin colour of the kit, not a shade of it)
  const isSkin = (S, i) => { for (const k of skin) { const r = (k >> 10) << 3, g = ((k >> 5) & 31) << 3, b = (k & 31) << 3; if (Math.abs(S[i] - r - 4) + Math.abs(S[i + 1] - g - 4) + Math.abs(S[i + 2] - b - 4) < 42) return true; } return false; };
  // only fur / skin colours are recoloured; ink, teeth, tongue and the inside of the mouth stay as drawn
  const skinRing = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (((ring[p] && ((p / N) | 0) < zy + 25) || (eyeRing && eyeRing[p])) && isSkin(R, p * 4)) skinRing[p] = 1;
  // a colour this Nibble shows mostly where the reference shows skin or ink is this Nibble's skin; a hat, clothes
  // or the background mostly sit where the reference has something else
  // (a hat or hair sticks out past the reference's outline somewhere: skin never does, every Nibble of a kind has the same head)
  const tTot = new Uint32Array(32768), tOut = new Uint32Array(32768), rIn = new Uint8Array(N * N);
  for (let p = 0; p < N * N; p++) if (R[p * 4 + 3] >= 60) rIn[p] = 1;
  const rNear = grow(rIn, 14);   // a sticker rim or a slightly wider head is not sticking out
  for (let p = 0; p < N * N; p++) { const i = p * 4; if (T[i + 3] < 200) continue; const k = bin(T[i], T[i + 1], T[i + 2]); tTot[k]++;
    if (!rNear[p]) tOut[k]++; }
  // a colour only the eye area gives (not the snout): this Nibble must show it below its eyes too, where hats don't reach
  let belowP = null, lidC = null;
  if (eyeRing) { let ey = 0, en = 0; for (let p = 0; p < N * N; p++) if (EZ[p]) { ey += (p / N) | 0; en++; } ey = en ? ey / en : 0;
    const bc = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { if (!eyeRing[p] || ((p / N) | 0) < ey) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 75) bc[bin(T[i], T[i + 1], T[i + 2])]++; }
    belowP = palette(bc, 30, 1);
    let bk = -1, bn = 0; for (let k = 0; k < 32768; k++) { const r = ((k >> 10) << 3) + 4, g = (((k >> 5) & 31) << 3) + 4, b = ((k & 31) << 3) + 4; if (bc[k] > bn && r + g + b >= 160 && !(inPal(mouthP, r, g, b) && mouthHue(r, g, b))) { bn = bc[k]; bk = k; } }
    if (bk >= 0) { let r = 0, g = 0, b = 0, n = 0; for (let p = 0; p < N * N; p++) { if (!eyeRing[p] || ((p / N) | 0) < ey) continue; const i = p * 4; if (T[i + 3] > 200 && bin(T[i], T[i + 1], T[i + 2]) === bk) { r += T[i]; g += T[i + 1]; b += T[i + 2]; n++; } }
      lidC = [r / n, g / n, b / n]; } }
  const okT = (r, g, b, sr, sg, sb) => { if (belowP && sr !== undefined && !nearK(snout, sr, sg, sb) && !nearK(jaw, sr, sg, sb) && !inPal(belowP, r, g, b)) return false; let t = 0, s = 0; const R0 = r >> 3, G0 = g >> 3, B0 = b >> 3;
    for (let a = Math.max(0, R0 - 1); a <= Math.min(31, R0 + 1); a++) for (let c = Math.max(0, G0 - 1); c <= Math.min(31, G0 + 1); c++) for (let d = Math.max(0, B0 - 1); d <= Math.min(31, B0 + 1); d++) { const k = (a << 10) | (c << 5) | d; t += tTot[k]; s += tOut[k]; }
    return s < Math.max(40, t * 0.08); };
  // the jaw too (a lighter chin): learned just below the mouth area, where the chin and neck go on but no
  // Nibble's own mouth ever is (the colour must be the reference's jaw colour there, so its clothes don't count)
  { const jawK = new Set(jaw), below = grow(Zd, 40), tj = new Uint32Array(32768);
    // only colours this Nibble also shows on its own jaw (its chin), not a collar or shirt just below it
    for (let p = 0; p < N * N; p++) { if (!Z[p]) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 160 && R[i + 3] > 200 && isSkin(R, i) && !mouthHue(T[i], T[i + 1], T[i + 2]) && !isDrip(T[i], T[i + 1], T[i + 2])) tj[bin(T[i], T[i + 1], T[i + 2])]++; }
    // minus this Nibble's clothes: colours it shows where the reference wears clothes
    const tcl = new Uint32Array(32768);
    for (let p = 0; p < N * N; p++) { const i = p * 4; if (R[i + 3] > 220 && T[i + 3] > 200 && lum(R, i) >= 75 && !isSkin(R, i) && !isMouthC(R[i], R[i + 1], R[i + 2])) tcl[bin(T[i], T[i + 1], T[i + 2])]++; }
    for (let k = 0; k < 32768; k++) if (tcl[k] > 300 && tcl[k] > tj[k]) tj[k] = 0;
    const tjP = palette(tj, 30, 1);
    for (let p = 0; p < N * N; p++) { if (!Z[p] || ((p / N) | 0) < zy) continue; const i = p * 4; if (R[i + 3] < 220 || T[i + 3] < 200 || lum(T, i) < 160 || mouthHue(T[i], T[i + 1], T[i + 2]) || !inPal(tjP, T[i], T[i + 1], T[i + 2])) continue;
      if (jawK.has(bin(R[i], R[i + 1], R[i + 2])) || (isSkin(R, i) && !nearK(snout, R[i], R[i + 1], R[i + 2]))) skinRing[p] = 1; } }
  const map = colourMap(R, T, skinRing, okT);
  { const sm = snout.length ? map(((snout[0] >> 10) << 3) + 4, (((snout[0] >> 5) & 31) << 3) + 4, ((snout[0] & 31) << 3) + 4) : null; if (sm) lidC = sm; }   // lids: this Nibble's main face colour
  // better: the lid is the reference's own skin there, so this Nibble's colour where the reference shows that same skin
  // beside and below its eyes (not above, where hats sit). One colour for the whole lid, shaded like the kit's.
  let lidLum = 0, faceOwn = null;
  if (ref._E && ref._E[4]) { const E = ref._E[4], lc = new Uint32Array(32768);
    for (let p = 0; p < N * N; p++) { const i = p * 4; if (E[i + 3] > 200 && lum(E, i) >= 75 && isSkin(E, i)) lc[bin(E[i], E[i + 1], E[i + 2])]++; }
    let rk = -1, rn = 0; for (let k = 0; k < 32768; k++) if (lc[k] > rn) { rn = lc[k]; rk = k; }
    if (rk >= 0) { const rr = ((rk >> 10) << 3) + 4, rg = (((rk >> 5) & 31) << 3) + 4, rb = ((rk & 31) << 3) + 4; lidLum = rr + rg + rb;
      let ey = 0, en = 0; for (let p = 0; p < N * N; p++) if (EZ[p]) { ey += (p / N) | 0; en++; } ey = en ? ey / en : 0;
      const around = grow(EZ, 70), tc = new Uint32Array(32768); let tot = 0;
      for (let p = 0; p < N * N; p++) { if (!around[p] || EZ[p] || Zd[p] || ((p / N) | 0) < ey) continue; const i = p * 4;
        if (R[i + 3] < 220 || T[i + 3] < 220 || Math.abs(R[i] - rr) + Math.abs(R[i + 1] - rg) + Math.abs(R[i + 2] - rb) > 45) continue;
        tc[bin(T[i], T[i + 1], T[i + 2])]++; tot++; }
      // it must be a colour this Nibble also shows around its mouth (its face), not goggles, a monocle or glasses
      const rc2 = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { if (!ring[p] || Zd[p]) continue; const i = p * 4; if (T[i + 3] > 220) rc2[bin(T[i], T[i + 1], T[i + 2])]++; }
      const nearRing = k => { let t = 0; const a = k >> 10, b = (k >> 5) & 31, c = k & 31; for (let x = Math.max(0, a - 1); x <= Math.min(31, a + 1); x++) for (let y = Math.max(0, b - 1); y <= Math.min(31, b + 1); y++) for (let z = Math.max(0, c - 1); z <= Math.min(31, c + 1); z++) t += rc2[(x << 10) | (y << 5) | z]; return t; };
      let bk = -1, bn = 0; for (let k = 0; k < 32768; k++) if (tc[k] > bn && nearRing(k) >= 150) { bn = tc[k]; bk = k; }
      // the usual lid (the map's match for the reference's face colour) is kept when this Nibble really shows it there
      const oldK = lidC ? bin(lidC[0], lidC[1], lidC[2]) : -1; let oldN = 0;
      if (oldK >= 0) { const a = oldK >> 10, b = (oldK >> 5) & 31, c = oldK & 31; for (let x = Math.max(0, a - 1); x <= Math.min(31, a + 1); x++) for (let y = Math.max(0, b - 1); y <= Math.min(31, b + 1); y++) for (let z = Math.max(0, c - 1); z <= Math.min(31, c + 1); z++) oldN += tc[(x << 10) | (y << 5) | z]; }
      if (oldN >= tot * 0.15) { bk = -1; faceOwn = { ref:[rr, rg, rb], c:lidC, lum:rr + rg + rb }; }   // still this Nibble's face colour
      if (bk >= 0 && bn > 200 && bn > tot * 0.25) { let r = 0, g = 0, b = 0, n = 0;
        for (let p = 0; p < N * N; p++) { if (!around[p] || EZ[p] || Zd[p] || ((p / N) | 0) < ey) continue; const i = p * 4; if (T[i + 3] > 220 && bin(T[i], T[i + 1], T[i + 2]) === bk) { r += T[i]; g += T[i + 1]; b += T[i + 2]; n++; } }
        lidC = [r / n, g / n, b / n]; faceOwn = { ref:[rr, rg, rb], c:lidC, lum:lidLum }; } else lidLum = 0; } }
  if (dbg) Object.assign(dbg, { faceOwn, lidC, lumSkin, known: colourMap.last, map, okT, skin, snout, isMouthC, mouthP });
  // the reference's jaw skin, once this Nibble's own chin is known: the chin colour (shaded like the reference) when the
  // colour map says something far from it (a scarf or collar learned as the jaw)
  let chinOwn = null;
  const jawFix = (r, g, b, m) => { if (!chinOwn || !inPal(chinOwn.P, r, g, b) || inPal(mouthP, r, g, b)) return m; const sc = Math.min(1.1, (r + g + b) / chinOwn.lum), c = chinOwn.c.map(v => Math.max(0, Math.min(255, Math.round(v * sc))));
    return !m || Math.abs(m[0] - c[0]) + Math.abs(m[1] - c[1]) + Math.abs(m[2] - c[2]) > 90 ? c : m; };
  // the same for the reference's main face skin (the colour of its lids): this Nibble's own face colour from around its
  // eyes, when the map learned something far off (a hat or monocle where the reference shows its head)
  const faceFix = (r, g, b, m) => { if (!faceOwn || Math.abs(r - faceOwn.ref[0]) + Math.abs(g - faceOwn.ref[1]) + Math.abs(b - faceOwn.ref[2]) > 60) return m;
    const sc = Math.max(0.55, Math.min(1.04, (r + g + b) / faceOwn.lum)), c = faceOwn.c.map(v => Math.max(0, Math.min(255, Math.round(v * sc))));
    return !m || Math.abs(m[0] - c[0]) + Math.abs(m[1] - c[1]) + Math.abs(m[2] - c[2]) > 40 ? c : m; };   // (40, not 80: a white ghost's face mapped 20 shades blue-grey showed as a band, 24 Nov)
  let sharedP = null;   // (set below: colours this Nibble and the reference both have round the mouth, kept as they are)
  const mapped = (S, i) => { if (S[i + 3] < 8) return null; if (sharedP && inPal(sharedP, S[i], S[i + 1], S[i + 2])) return [S[i], S[i + 1], S[i + 2]]; if (lum(S, i) >= 160 && !isSkinC(S[i], S[i + 1], S[i + 2]) && inPal(mouthP, S[i], S[i + 1], S[i + 2]) && mouthHue(S[i], S[i + 1], S[i + 2])) return [S[i], S[i + 1], S[i + 2]]; const m = faceFix(S[i], S[i + 1], S[i + 2], jawFix(S[i], S[i + 1], S[i + 2], isSkinC(S[i], S[i + 1], S[i + 2]) || lum(S, i) < 260 ? map(S[i], S[i + 1], S[i + 2]) : null));
    // ink and the dark inside of the mouth stay dark: a reference with dark fur (a navy wolf) teaches 'dark becomes light'
    // for a white Nibble, which turned outlines into pale gaps and the inside of a pucker white
    if (m && m[0] + m[1] + m[2] - lum(S, i) > 200 && !isSkinC(S[i], S[i + 1], S[i + 2]) && ((lum(S, i) < 100 && Math.max(S[i], S[i + 1], S[i + 2]) - Math.min(S[i], S[i + 1], S[i + 2]) < 22) || lum(S, i) < 80 || (isMouthC(S[i], S[i + 1], S[i + 2]) && mouthHue(S[i], S[i + 1], S[i + 2]) && lum(S, i) >= 100))) return [S[i], S[i + 1], S[i + 2]];   // (grey-black ink only: a brown reference's dark fur shading still turns white on a white Nibble)
    return m || [S[i], S[i + 1], S[i + 2]]; };
  // the reference's own clothes near the mouth: when a closing jaw shows them, this Nibble's clothes are filled in instead
  const cloth = new Set(); { const cc = new Map(); let ct = 0;
    for (let p = 0; p < N * N; p++) { if (!ring[p] || ((p / N) | 0) < zy) continue; const i = p * 4; if (R[i + 3] < 220 || lum(R, i) < 75 || isSkin(R, i)) continue; const k = bin(R[i], R[i + 1], R[i + 2]); cc.set(k, (cc.get(k) || 0) + 1); ct++; }
    for (const [k, n] of cc) if (n > ct * 0.01) cloth.add(k); }
  // the face, in the reference: skin, the ink drawn on it, and the mouth itself
  const face0 = new Uint8Array(N * N);
  for (let p = 0; p < N * N; p++) { if (!Zd[p]) continue; const i = p * 4; if (R[i + 3] > 128 && (isSkin(R, i) || hits[p] >= 2)) face0[p] = 1; }
  const face = grow(face0, 3), face0core = new Uint8Array(N * N);
  for (let p = 0; p < N * N; p++) if (face0[p] && isSkin(R, p * 4)) face0core[p] = 1;   // where the reference shows skin, the kit's dark is the new mouth, not clothes
  // this Nibble's clothes: its colours along the bottom of the picture; and its face's colours (around the eyes), which
  // a colour that's both (fur all the way down) counts as
  const tb = new Uint32Array(32768), tfc = new Uint32Array(32768);
  for (let p = N * 900; p < N * N; p++) { const i = p * 4; if (T[i + 3] > 200) tb[bin(T[i], T[i + 1], T[i + 2])]++; }
  { let ey0 = N, ey1 = 0; if (ref.eyes && ref.eyes[4]) { const E = data(ref.eyes[4]); for (let p = 0; p < N * N; p++) if (E[p * 4 + 3] > 20) { const y = (p / N) | 0; if (y < ey0) ey0 = y; if (y > ey1) ey1 = y; } }
    if (ey1 > ey0) for (let p = ey0 * N; p < (ey1 + 1) * N; p++) { const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 75) tfc[bin(T[i], T[i + 1], T[i + 2])]++; } }
  const tBotP = palette(tb, 400, 1), tFaceP = palette(tfc, 300, 1);
  // this Nibble's clothes (colours along the bottom of its picture that its face doesn't have), and the ink lines next to them
  // (not a mouth colour, and far from what this Nibble's skin would be there: something it wears)
  const tCloth = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { if (!Zd[p] || ((p / N) | 0) <= zy) continue; const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 100 || R[i + 3] < 200 || !isSkin(R, i) || isMouthC(T[i], T[i + 1], T[i + 2])) continue;
    const m = mapped(R, i); if (m && Math.abs(m[0] - T[i]) + Math.abs(m[1] - T[i + 1]) + Math.abs(m[2] - T[i + 2]) > 110 && !(tFaceP && inPal(tFaceP, T[i], T[i + 1], T[i + 2]))) tCloth[p] = 1; }
  const tClothNear = grow(tCloth, 8);
  // where this Nibble's own mouth area differs from the reference (its own mouth trait): talking replaces it.
  // Only on the face: a different outfit or collar near the jaw stays this Nibble's own.
  // a colour both pictures have round the mouth, in good amounts, is one they share
  // (a cock's yellow beak): it stays that colour. Learned through the skin map it came out olive on a white cock (24 Nov)
  // the reference's commonest light colour round the mouth, when this Nibble's commonest there is far from it (a cream ghost
  // kit on a white or pink ghost)
  let rMainFar = null; { const rc = new Uint32Array(32768), tc0 = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { if (!ring[p] && !Zd[p]) continue; const i = p * 4; if (R[i + 3] > 200 && lum(R, i) >= 300) rc[bin(R[i], R[i + 1], R[i + 2])]++; if (T[i + 3] > 200 && lum(T, i) >= 300) tc0[bin(T[i], T[i + 1], T[i + 2])]++; }
    let rk = 0, tk = 0; for (let k = 1; k < 32768; k++) { if (rc[k] > rc[rk]) rk = k; if (tc0[k] > tc0[tk]) tk = k; }
    const c = k => [((k >> 10) << 3) + 4, (((k >> 5) & 31) << 3) + 4, ((k & 31) << 3) + 4], a = c(rk), b = c(tk);
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 60) rMainFar = a; }
  { const rf = new Uint32Array(32768), tf = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { if (!ring[p] && !Zd[p]) continue; const i = p * 4; if (T[i + 3] > 200) tf[bin(T[i], T[i + 1], T[i + 2])]++; } for (let p = 0; p < N * N; p++) { if (!ring[p] && !Zd[p]) continue; const i = p * 4; if (R[i + 3] > 200 && lum(R, i) >= 160) rf[bin(R[i], R[i + 1], R[i + 2])]++; }
    const sh = new Uint32Array(32768); let any = false; for (let k = 0; k < 32768; k++) if (rf[k] > 400 && tf[k] > 400) { const r = (k >> 10) << 3, g = ((k >> 5) & 31) << 3, b = (k & 31) << 3; if (!self.__noShSkin && rMainFar && Math.abs(r + 4 - rMainFar[0]) + Math.abs(g + 4 - rMainFar[1]) + Math.abs(b + 4 - rMainFar[2]) < 40) continue; sh[k] = Math.min(rf[k], tf[k]); any = true; }   // (not the reference's main face colour when this Nibble's face is another: a cream ghost's face is this ghost's own colour, mapped; a cream band was left on a white one's chin. A raccoon's grey that both share stays)
    if (any) sharedP = palette(sh, 400, 1); }
  const own = new Uint8Array(N * N);
  // (with a donor standing in, only the mouth zone itself: below it the difference is this Nibble's outfit, not its mouth)
  for (let p = 0; p < N * N; p++) { if (!Zd[p] || !face[p] || (donor && !Z[p])) continue; const i = p * 4, m = mapped(R, i);
    if (donor && lum(T, i) >= 200 && lum(R, i) < 300) continue;   // (the donor's collar or clothes where the reference shows fur)
    if (tBotP && lum(T, i) >= 160 && inPal(tBotP, T[i], T[i + 1], T[i + 2]) && !inPal(tFaceP, T[i], T[i + 1], T[i + 2])) continue;   // this Nibble's clothes (a collar where the reference shows chin fur): not its mouth
    if (!self.__noCollar && collar && ((p / N) | 0) > zy && lum(T, i) < 160 && tClothNear[p]) continue;   // (and the ink line along them: a ghost's collar outline was filled over as if a mouth, 24 Nov)
    if (Math.abs(T[i + 3] - R[i + 3]) > 60 || (m && Math.abs(m[0] - T[i]) + Math.abs(m[1] - T[i + 1]) + Math.abs(m[2] - T[i + 2]) > 70)) own[p] = 1; }
  // only round this Nibble's own mouth marks (ink, a mouth's reds and pinks, teeth) and their soft edges: a plain shade of its
  // own face that the reference doesn't have (a ghost's blue shading under its chin) isn't its mouth. It was filled from
  // around as if it were, which wiped the collar line under it and left a blob (the nibble check's seam, smiling ghosts, 24 Nov)
  if (!self.__noOwnCore) { const core = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { if (!own[p]) continue; const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 300 || redish(T, i) || mouthHue(T[i], T[i + 1], T[i + 2])) core[p] = 1; }
    const cg = grow(core, 8); for (let p = 0; p < N * N; p++) if (!cg[p] && ((p / N) | 0) > zy + 80) own[p] = 0;   // (well below the mouth only: round it, a muzzle shaped unlike the reference's is the mouth's, raccoons failed without it)
    // an ink line mostly outside the mouth area, just crossing into it (a collar's outline): this Nibble's body, never its mouth.
    // Only low down, under the chin: round the mouth an outline crossing in is a muzzle's, which goes with the mouth (raccoons, wolves)
    const reg = grow(Zd, 80), dk = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { if (!reg[p]) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) < 300) dk[p] = 1; }
    const lab = new Uint8Array(N * N), q = new Int32Array(N * N);
    for (let s0 = 0; s0 < N * N; s0++) { if (!dk[s0] || lab[s0] || !own[s0]) continue; let h = 0, t = 0, inZ = 0; q[t++] = s0; lab[s0] = 1;
      let zTop = N; while (h < t) { const p = q[h++], x = p % N; if (Zd[p]) { inZ++; zTop = Math.min(zTop, (p / N) | 0); } for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && dk[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
      if (t - inZ > inZ && t - inZ > 150 && zTop > zy + 60) { const m = new Uint8Array(N * N); for (let k = 0; k < t; k++) m[q[k]] = 1; const mg = grow(m, 3); for (let p = 0; p < N * N; p++) if (mg[p]) own[p] = 0; } } }
  const ownG = grow(own, 3);
  // a tongue or drool hanging out of this Nibble's mouth (Tongue Out, Drooling): gone while it talks
  const st0 = new Uint8Array(N * N), near = grow(Zd, 150);
  for (let p = 0; p < N * N; p++) { if (!near[p] || ((p / N) | 0) < zy - 20) continue; const i = p * 4; if (T[i + 3] < 200) continue;
    const r = T[i], g = T[i + 1], b = T[i + 2], pink = r > 190 && g < 150 && b > 70 && b < 215 && r - g > 70, drool = b > 180 && g > 150 && r < 170 && b - r > 50;
    if (!(pink || drool)) continue; const R0 = R[i], G0 = R[i + 1], B0 = R[i + 2];
    if (Math.abs(R0 - r) + Math.abs(G0 - g) + Math.abs(B0 - b) < 60) continue;   // the reference has the same thing here: not this Nibble's own
    st0[p] = 1; }
  const cc2 = new Uint32Array(32768), tc = new Uint32Array(32768);
  for (let p = 0; p < N * N; p++) { const i = p * 4;
    if (R[i + 3] > 220 && lum(R, i) >= 75 && !isSkin(R, i) && !isMouthC(R[i], R[i + 1], R[i + 2])) cc2[bin(R[i], R[i + 1], R[i + 2])]++;   // anywhere on the reference, around the mouth too (a scarf the jaw moves over)
    if (T[i + 3] > 200) tc[bin(T[i], T[i + 1], T[i + 2])]++; }
  const clothP = palette(cc2, 40, 1), ownP = palette(tc, 6, 2);
  const rc = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { const i = p * 4; if (R[i + 3] > 220 && lum(R, i) >= 75 && !isMouthC(R[i], R[i + 1], R[i + 2])) rc[bin(R[i], R[i + 1], R[i + 2])]++; }
  const refP = palette(rc, 40, 1);   // every colour of the reference's own body
  // this Nibble's own face colours around the mouth (a jaw shade must be one of these, not e.g. a yellow logo elsewhere)
  const tf = new Uint32Array(32768); for (let p = 0; p < N * N; p++) { if (!ring[p] && !Zd[p]) continue; const i = p * 4; if (T[i + 3] > 200) tf[bin(T[i], T[i + 1], T[i + 2])]++; }
  const faceP = palette(tf, 40, 2);
  const snoutC = snout.length ? [((snout[0] >> 10) << 3) + 4, (((snout[0] >> 5) & 31) << 3) + 4, ((snout[0] & 31) << 3) + 4] : null, snoutL = snoutC ? snoutC[0] + snoutC[1] + snoutC[2] : 999, snoutT = snoutC ? map(...snoutC) : null;
  // the same colours as a list (mouth colours left out), to snap a recoloured skin pixel the map got wrong (a mauve chin on
  // a white raccoon) to the nearest colour this Nibble's face really has
  const faceList = []; { const sum = new Map();
    for (let p = 0; p < N * N; p++) { if (!ring[p] && !Zd[p]) continue; const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 160 || mouthHue(T[i], T[i + 1], T[i + 2])) continue; const k = bin(T[i], T[i + 1], T[i + 2]);
      let e = sum.get(k); if (!e) sum.set(k, e = [0, 0, 0, 0]); e[0] += T[i]; e[1] += T[i + 1]; e[2] += T[i + 2]; e[3]++; }
    for (const e of sum.values()) if (e[3] >= 60) faceList.push([e[0] / e[3], e[1] / e[3], e[2] / e[3], e[3]]); }
  const snapFace = m => { if (!faceList.length || inPal(faceP, m[0], m[1], m[2])) return m; let best = null, bd = 1e9;
    for (const c of faceList) { const d = Math.abs(c[0] - m[0]) + Math.abs(c[1] - m[1]) + Math.abs(c[2] - m[2]); if (d < bd) { bd = d; best = c; } }
    return best && bd < 160 ? [Math.round(best[0]), Math.round(best[1]), Math.round(best[2])] : m; };
  // this Nibble's own chin: its commonest light, non-mouth colour just below the mouth area (for skin the map can't match)
  // the reference's jaw skin: its light colours inside the mouth area that aren't snout, mouth, or its clothes (clothes reach the bottom of the picture)
  const jawC = new Uint32Array(32768), botC = new Uint32Array(32768);
  for (let p = 0; p < N * N; p++) { const i = p * 4; if (R[i + 3] < 220 || lum(R, i) < 300) continue; const k = bin(R[i], R[i + 1], R[i + 2]);
    if (((p / N) | 0) > N * 0.88) botC[k]++; if (Z[p] && !nearK(snout, R[i], R[i + 1], R[i + 2]) && !mouthHue(R[i], R[i + 1], R[i + 2])) jawC[k]++; }
  for (let k = 0; k < 32768; k++) if (botC[k] > 200) jawC[k] = 0;
  const botP = palette(botC, 200, 1);   // what the reference wears: its colours along the bottom of the picture
  let jawP = palette(jawC, 60, 1);
  // no jaw colour of its own found (the jaw shares a colour with the snout above the mouth's middle): every light colour
  // in the mouth area but the main snout colour
  if (!jawP.some(v => v)) { for (let p = 0; p < N * N; p++) { const i = p * 4; if (R[i + 3] < 220 || lum(R, i) < 300 || !Z[p]) continue; const k = bin(R[i], R[i + 1], R[i + 2]);
      if (snout.length && k === snout[0]) continue; if (!mouthHue(R[i], R[i + 1], R[i + 2]) && !botC[k]) jawC[k]++; }
    jawP = palette(jawC, 60, 1); }
  const onJawR = i => R[i + 3] > 200 && inPal(jawP, R[i], R[i + 1], R[i + 2]);
  let chinT = null, lumJaw = 600, chinLearned = false;
  { const cnt = new Uint32Array(32768), rowS = new Float64Array(32768), below = new Uint8Array(N * N); let bk = -1, bn = 0;
    // the reference's jaw skin, in the upper half of the jaw below the mouth: a collar, shirt or scarf further down isn't the chin
    let zmax = zy; for (let p = 0; p < N * N; p++) if (Z[p]) zmax = Math.max(zmax, (p / N) | 0);
    const yLim = zy + Math.max(40, (zmax - zy) * 0.45);
    for (const lim of [yLim, 1e9]) { below.fill(0); cnt.fill(0); rowS.fill(0);   // nothing there (a tongue hanging over it): the whole jaw
    for (let p = 0; p < N * N; p++) if (Zd[p] && ((p / N) | 0) <= lim && onJawR(p * 4)) below[p] = 1;
    for (let p = 0; p < N * N; p++) { if (!below[p] || ((p / N) | 0) < zy) continue; const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 300 || mouthHue(T[i], T[i + 1], T[i + 2]) || isDrip(T[i], T[i + 1], T[i + 2]) || st0[p]) continue; const k = bin(T[i], T[i + 1], T[i + 2]); cnt[k]++; rowS[k] += (p / N) | 0; }
    // of the colours that cover a fair part of it, the lightest (a chin is the light belly colour; a scarf, collar or the
    // inside of this Nibble's own open mouth is darker)
    { let top = 0; for (let k = 0; k < 32768; k++) top = Math.max(top, cnt[k]); let best = -1;
      for (let k = 0; k < 32768; k++) if (cnt[k] > 40 && cnt[k] >= top * 0.3) { const L = (k >> 10) + ((k >> 5) & 31) + (k & 31); if (L > best) { best = L; bk = k; bn = cnt[k]; } } }
      if (bn > 40) break; }
    if (dbg) { dbg.chinCands = []; for (let k = 0; k < 32768; k++) if (cnt[k] > 60) dbg.chinCands.push([((k >> 10) << 3) + 4, (((k >> 5) & 31) << 3) + 4, ((k & 31) << 3) + 4, cnt[k], Math.round(rowS[k] / cnt[k] - zy)]); dbg.chinCands.sort((a, b) => b[3] - a[3]); dbg.zy = zy; }
    if (bn > 40) { let r = 0, g = 0, b = 0, n = 0; for (let p = 0; p < N * N; p++) { if (!below[p] || ((p / N) | 0) < zy) continue; const i = p * 4; if (T[i + 3] > 200 && bin(T[i], T[i + 1], T[i + 2]) === bk) { r += T[i]; g += T[i + 1]; b += T[i + 2]; n++; } } chinT = [r / n, g / n, b / n]; chinLearned = true; }
    { let jk = -1, jn = 0; for (let k = 0; k < 32768; k++) if (jawC[k] > jn) { jn = jawC[k]; jk = k; } if (jk >= 0) { lumJaw = ((jk >> 10) << 3) + (((jk >> 5) & 31) << 3) + ((jk & 31) << 3) + 12;
      if (!chinT) { // (nothing of the reference's jaw palette to learn from: this Nibble's own light colour just under its
        //  mouth, before the learned match of the reference's jaw colour, which on a dark gecko came out dark teal (24 Nov))
        const c2 = new Map(); for (let p = 0; p < N * N; p++) { const y = (p / N) | 0; if (!Zd[p] || y <= zy || y > zy + 120) continue; const i = p * 4;
          if (T[i + 3] < 200 || lum(T, i) < 300 || (T[i] > T[i + 1] * 1.3 && T[i] > T[i + 2] * 1.2) || isDrip(T[i], T[i + 1], T[i + 2]) || st0[p]) continue; const k = bin(T[i], T[i + 1], T[i + 2]); c2.set(k, (c2.get(k) || 0) + 1); }   // (a cream chin reads as 'teeth white': only reds and pinks are left out)
        let top = 0; for (const v of c2.values()) top = Math.max(top, v); let bk2 = -1, bl2 = -1;
        for (const [k, v] of c2) if (v > 200 && v >= top * 0.3) { const L = (k >> 10) + ((k >> 5) & 31) + (k & 31); if (L > bl2) { bl2 = L; bk2 = k; } }
        if (bk2 >= 0) { let r = 0, g = 0, b = 0, n = 0; for (let p = 0; p < N * N; p++) { const y = (p / N) | 0; if (!Zd[p] || y <= zy || y > zy + 120) continue; const i = p * 4; if (T[i + 3] > 200 && bin(T[i], T[i + 1], T[i + 2]) === bk2) { r += T[i]; g += T[i + 1]; b += T[i + 2]; n++; } } chinT = [r / n, g / n, b / n]; } }
      if (!chinT) chinT = map(((jk >> 10) << 3) + 4, (((jk >> 5) & 31) << 3) + 4, ((jk & 31) << 3) + 4); } } }   // too little chin showing: the learned match of the reference's jaw colour
  if (chinLearned) chinOwn = { c:chinT, P:jawP, lum:lumJaw };
  if (dbg) Object.assign(dbg, { chinT, lumJaw, jawN:jawC.reduce((a, v) => a + (v ? 1 : 0), 0) });
  // a hanging tongue or drool stays on a still body (the talking mouth draws over it); on a moving body (slime, fire)
  // only the resting face shows it, so the talking mouths paint out what's left of it below the jaw
  const stick = loopBody ? grow(st0, 5) : new Uint8Array(N * N);
  if (loopBody) for (let p = 0; p < N * N; p++) if (((p / N) | 0) <= zy) stick[p] = 0;
  const frames = [Timg];
  // for each pixel of the mouth area, the nearest one where the reference picture shows plain skin (within 14 px)
  const nearRS = new Int32Array(N * N).fill(-1); { const q = []; for (let p = 0; p < N * N; p++) { if (!Zd[p]) continue; const i = p * 4; if (R[i + 3] > 200 && lum(R, i) >= 260 && isSkin(R, i)) { nearRS[p] = p; q.push(p); } }
    for (let h = 0; h < q.length; h++) { const p = q[h], x = p % N, sp = nearRS[p], sx = sp % N, sy = (sp / N) | 0; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) { if (j < 0 || j >= N * N || nearRS[j] >= 0 || !Zd[j]) continue; if (Math.abs(j % N - sx) + Math.abs(((j / N) | 0) - sy) > 14) continue; nearRS[j] = sp; q.push(j); } } }
  let mb = [N, N, 0, 0];
  // (what the reference's own ink closes in round the mouth: its nose, its eyes. Only on a near-white reference face)
  let encR = null; if (!self.__noPaleTeeth) { let wn = 0, n = 0; for (let p = 0; p < N * N; p++) if (Zd[p] && R[p * 4 + 3] > 200) { n++; if (lum(R, p * 4) >= 630) wn++; }
    if (n && wn > n * 0.3) { const dk = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (Zd[p] && R[p * 4 + 3] > 120 && lum(R, p * 4) < 300) dk[p] = 1; const fh = fillHoles(dk); encR = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (fh[p] && !dk[p]) encR[p] = 1; } }
  for (let k = 1; k < 10; k++) {
    const D = K[k], use = new Uint8Array(N * N);
    // teeth: solid white blocks the mouth draws (a thin white lip shine isn't teeth: it's recoloured like the skin)
    const wt = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { if (!Zd[p]) continue; const i = p * 4; if (D[i + 3] > 200 && D[i] + D[i + 1] + D[i + 2] > 630 && Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2]) < 40) wt[p] = dist(D, i, R, i) > 40 ? 1 : (!self.__noPaleTeeth && encR && R[i + 3] > 200 && lum(R, i) >= 630) ? 2 : 0; }
    // (2: white over the reference's own near-white face (the cream ghost kit): teeth only where this mouth's ink closes it
    //  in and the reference's doesn't. Every grin on a yellow, blue or green ghost had teeth in its skin colour, 28 Nov)
    if (encR) { const dk = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (Zd[p] && D[p * 4 + 3] > 120 && lum(D, p * 4) < 300) dk[p] = 1; const fh = fillHoles(dk);
      for (let p = 0; p < N * N; p++) if (wt[p] === 2 && (!fh[p] || dk[p] || encR[p])) wt[p] = 0; }
    // (teeth sit against dark: the mouth's inside or ink lines; a shine sits on the skin)
    const teethM = new Uint8Array(N * N); { const lab = new Int32Array(N * N), q = new Int32Array(N * N); let id = 0;
      for (let s0 = 0; s0 < N * N; s0++) { if (!wt[s0] || lab[s0]) continue; id++; let h = 0, t = 0; q[t++] = s0; lab[s0] = id;
        while (h < t) { const p = q[h++], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && wt[j] && !lab[j]) { lab[j] = id; q[t++] = j; } }
        let ring = 0, dark = 0; for (let k = 0; k < t; k++) { const p = q[k], x = p % N; for (const j of [x > 4 ? p - 5 : -1, x < N - 5 ? p + 5 : -1, p - 5 * N, p + 5 * N]) if (j >= 0 && j < N * N && !wt[j]) { ring++; if (D[j * 4 + 3] > 120 && (lum(D, j * 4) < 450 || mouthHue(D[j * 4], D[j * 4 + 1], D[j * 4 + 2]))) dark++; } }
        if (t >= 30 && ring && dark > ring * 0.5) for (let k = 0; k < t; k++) teethM[q[k]] = 1; }
      // and solid: a shine is a thin streak (thinner than ~10 px all along); a tooth isn't
      const thick = grow(shrink(teethM, 6), 8); for (let p = 0; p < N * N; p++) if (teethM[p] && !thick[p]) teethM[p] = 0;
      const big = blobs(teethM, 250); for (let p = 0; p < N * N; p++) if (!big[p]) teethM[p] = 0; }
    for (let p = 0; p < N * N; p++) { if (!Zd[p]) continue; const i = p * 4;
      if (Math.abs(D[i + 3] - R[i + 3]) > 30 || dist(D, i, R, i) > 30 || (wt[p] === 2 && teethM[p])) use[p] = 1;   // (pale teeth: a change, though near the reference's own colour)
      // the sheet repainting the fur or clothes a slightly different shade (not a line, not the mouth's reds, pinks or
      // teeth) isn't a change: this Nibble keeps its own there (a black bear's shirt collar stays a collar)
      // (fur included: a black bear's chin fur repainted a shade off must not paint an albino's white over its own shirt)
      if (use[p] && !ownG[p] && D[i + 3] > 200 && R[i + 3] > 200 && dist(D, i, R, i) < (lum(R, i) < 200 ? 60 : 90) && lum(D, i) >= 75 && lum(R, i) >= 75 && !mouthHue(D[i], D[i + 1], D[i + 2]) && !mouthHue(R[i], R[i + 1], R[i + 2])) use[p] = 0; }
    // only solid changes count: scattered differences are Gemini redrawing the fur, and stay this Nibble's own
    const solid = fillHoles(grow(shrink(grow(blobs(use, 120), 3), 3), 0));
    const useG = grow(solid, 2); for (let p = 0; p < N * N; p++) { if (ownG[p] && face[p]) useG[p] = 1; useG[p] &= Zd[p]; }
    if (wipedM && !self.__noWK) for (let p = 0; p < N * N; p++) if (wipedM[p] && Zd[p] && D[p * 4 + 3] > 150 && lum(D, p * 4) < 450) useG[p] = 1;
    // pixels where this mouth shows the reference's clothes: filled from this Nibble's own picture around them
    // (a dark, wide, colourless area is clothing too: ink lines are thin and the mouth's inside is red)
    // anything here that isn't skin, the mouth (reds, pinks, teeth) or a thin ink line is the reference's clothes
    const hole = new Uint8Array(N * N), other = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { if (!useG[p]) continue; const i = p * 4; if (D[i + 3] < 200 || isSkin(D, i)) continue;
      if (!isMouthC(D[i], D[i + 1], D[i + 2]) && lum(D, i) >= 200) other[p] = 1; }   // the mouth is dark, red, pink or white teeth; clothes are anything else
    const wide = grow(shrink(other, 4), 4), subst0 = new Map();
    for (let p = 0; p < N * N; p++) if (other[p] && wide[p] && R[p * 4 + 3] > 200 && isSkin(R, p * 4)) { const i = p * 4;
      if (dist(D, i, R, i) <= 30 && Math.abs(D[i + 3] - R[i + 3]) <= 60 && T[i + 3] > 200) continue;   // (unchanged by this mouth: this Nibble's own, never a guessed chin colour (a dark gecko's cream jaw came out dark teal, 24 Nov))
      // the reference's clothes showing: filled from this Nibble's own; any other colour (a lighter lip Gemini drew) is its chin
      if (chinT && !inPal(clothP, D[i], D[i + 1], D[i + 2]) && !map(D[i], D[i + 1], D[i + 2])) { const sc = Math.min(1.0, lum(D, i) / lumJaw); subst0.set(p, chinT.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); }
      else hole[p] = 1; }
    // where this Nibble shows its own clothes (or their outlines) in its own picture, they're simply there: kept, not
    // guessed from around (the guess left scraps of shirt and skin under the chin, GEAUX's sitcom wolves)
    const ownCloth = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { if (!hole[p] && !(useG[p] && subst0.has(p))) continue; const i = p * 4;
      if (T[i + 3] > 200 && !(D[i + 3] > 150 && lum(D, i) < 100) && (tCloth[p] || (lum(T, i) < 100 && tClothNear[p]))) { hole[p] = 0; subst0.delete(p); ownCloth[p] = 1; } }   // (never the mouth's own outline)
    for (let p = 0; p < N * N; p++) if (stick[p] && !useG[p]) { hole[p] = 1; useG[p] = 1; }
    // nothing of the reference's own body may come through: where this mouth leaves the reference's clothes or
    // accessories as they were, this Nibble keeps its own; where it shows them moved, or shows any colour this Nibble
    // doesn't have that isn't a mouth colour, it is filled from this Nibble's own picture
    // unchanged by this mouth: the same colour AND both there (an ink line the mouth draws past the reference's outline,
    // where the reference is see-through black, isn't 'unchanged': it was being dropped, leaving gaps in the outline)
    const sameDR = i => dist(D, i, R, i) <= 30 && Math.abs(D[i + 3] - R[i + 3]) <= 60;
    const keepT = ownCloth, foreign = new Uint8Array(N * N), subst = subst0;
    for (let p = 0; p < N * N; p++) { if (!useG[p] || hole[p] || subst.has(p) || keepT[p]) continue; const i = p * 4; if (D[i + 3] < 200) continue;
      if (wt[p] === 2 && teethM[p]) continue;   // (pale teeth: teeth, never 'unchanged face')
      if (eyeKeep && eyeKeep[p] && D[i + 3] > 200 && (isSkin(D, i) || sameDR(i))) { keepT[p] = 1; continue; }   // (a monocle's chain: kept where the kit shows face there)
      if (wipedM && wipedM[p] && !self.__noWK && lum(D, i) < 450) continue;   // (where the twin's line was: the kit's frame, its line or its face, mapped; kept 'unchanged' it came out hollow)
      const mouthy = isMouthC(D[i], D[i + 1], D[i + 2]);
      // this Nibble's own mouth (a frown line, a grin) where the kit's mouth shows plain face: filled from this Nibble's own
      // face around it, not the reference's face colour mapped over (on a yellow ghost that left a pale streak)
      // (a twin's own mouth too: its frown or smile line, a few pixels off the kit's, doubled the kit's line into scribbles on
      //  twin-faced ghosts (the nibble check, 23 Nov))
      if ((own[p] || (ownG[p] && lum(T, i) < 450)) && sameDR(i) && R[i + 3] > 200 && isSkin(R, i)) { hole[p] = 1; continue; }
      // the reference's own clothes (not skin, not ink), only redrawn a shade off by the image tool: never part of a
      // talking mouth, this Nibble's own stays (a grey suspender came through as cream scraps on a plaid shirt)
      if (!mouthy && R[i + 3] > 200 && lum(R, i) >= 150 && !isSkin(R, i) && !isMouthC(R[i], R[i + 1], R[i + 2]) && dist(D, i, R, i) < 100 && !isSkin(D, i)) { keepT[p] = 1; continue; }
      // unchanged by this mouth: this Nibble's own, except where its own mouth is being replaced
      if (sameDR(i) && T[i + 3] < 40) { keepT[p] = 1; continue; }
      // and where no talking mouth of the kit changes anything at all (below the jaw: the reference's suspenders, collar,
      // neck): this Nibble's own, always (they were recoloured as if skin and left cream scraps on a plaid shirt)
      if (sameDR(i) && hits[p] < 2 && T[i + 3] > 200) { keepT[p] = 1; continue; }
      // below the mouth, outside the mouth itself, unchanged by this mouth: this Nibble's own clothes and their lines stay
      // (a naked reference's neck fur was painted over a tank top's neckline)
      if (sameDR(i) && ((p / N) | 0) > zy && T[i + 3] > 200 && (tCloth[p] || (lum(T, i) < 100 && tClothNear[p]))) { keepT[p] = 1; continue; }   // this Nibble has nothing here (the reference's backpack edge isn't its)
      // a line of the reference's own that this mouth leaves where it was, over something of this Nibble's that isn't a
      // line (the beaver reference's suspender edge across a beaver's bow, GEAUX 21 Nov): this Nibble's own
      if (sameDR(i) && lum(D, i) < 150 && T[i + 3] > 200 && lum(T, i) >= 150) { keepT[p] = 1; continue; }
      if (sameDR(i) && (!ownG[p] || (R[i + 3] > 200 && lum(R, i) >= 260 && !isSkin(R, i) && !isMouthC(R[i], R[i + 1], R[i + 2])))) { keepT[p] = 1; continue; }   // (a grey line edge isn't clothes)
      // skin: drawn in this Nibble's matching colour; a skin colour with no match here (a chin its hoodie hides) is filled from its own picture
      if (mouthy || isSkin(D, i)) { if (mouthy) continue; const mm = lum(D, i) < 75 || (sharedP && inPal(sharedP, D[i], D[i + 1], D[i + 2])) ? 1 : map(D[i], D[i + 1], D[i + 2]), m = mapped(D, i);
        const onJaw = onJawR(i);
        if (chinT && (!mm || (onJaw && !inPal(faceP, m[0], m[1], m[2])))) { const sc = Math.min(1.0, lum(D, i) / lumJaw); subst.set(p, chinT.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); continue; }
        if (!mm || !inPal(ownP, m[0], m[1], m[2])) foreign[p] = 1; continue; }
      if (sameDR(i)) continue;
      // another colour of the reference's body (a lighter lip) that this Nibble has no match for: its own chin colour
      if (chinT && inPal(refP, D[i], D[i + 1], D[i + 2]) && !inPal(clothP, D[i], D[i + 1], D[i + 2]) && !map(D[i], D[i + 1], D[i + 2])) { const sc = Math.min(1.0, lum(D, i) / lumJaw); subst.set(p, chinT.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); continue; }
      if (R[i + 3] < 60 && T[i + 3] < 200) continue;   // the mouth drawn past both outlines (a pucker's chin): drawn, not left see-through
      if (!(R[i + 3] > 200 && isSkin(R, i))) { keepT[p] = 1; continue; }
      if (chinT && !inPal(clothP, D[i], D[i + 1], D[i + 2]) && !map(D[i], D[i + 1], D[i + 2])) { const sc = Math.min(1.0, lum(D, i) / lumJaw); subst.set(p, chinT.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); continue; }   // over the reference's skin: a lip shade with no match here
      if (inPal(clothP, D[i], D[i + 1], D[i + 2]) || !inPal(ownP, D[i], D[i + 1], D[i + 2])) foreign[p] = 1; }
    { const f = blobs(foreign, 12); for (let p = 0; p < N * N; p++) if (f[p]) { const i = p * 4;
      // a shade the kit drew over the reference's own skin (a darker underside, a lighter shine): this Nibble's skin there,
      // shaded the same (filling it from around would leave blocks)
      if (R[i + 3] > 200 && isSkin(R, i) && lum(D, i) >= 160 && lum(R, i) >= 160) { const mR = mapped(R, i); if (mR) { const sc = Math.max(0.6, Math.min(1.12, lum(D, i) / lum(R, i)));
        // (the image tool's faint redraw noise, a few % off the kit's skin, isn't a shade: this Nibble's own there, or filled from
        //  around where that's its old mouth. Shaded, it showed as grey blocks across a two-tone gnome beard, 25 Nov)
        if (!self.__noShadeDZ && Math.abs(sc - 1) < 0.07) { if (!own[p] && T[i + 3] > 200 && lum(T, i) >= 300) keepT[p] = 1; else hole[p] = 1; continue; }
        subst.set(p, mR.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); continue; } }
      hole[p] = 1; } }
    // a hole on the reference's jaw skin that isn't its clothes showing (a lip, a chin shade): this Nibble's own chin colour
    // ...unless it lies on this Nibble's clothes: its own tongue or drool hanging over its shirt, with the shirt on most sides
    // of it (not its face): filled from the shirt around it. As chin colour it left a cream blob on the plaid (wolves, 25 Nov)
    const clothAt = q => { const j = q * 4; return tCloth[q] || (tBotP && inPal(tBotP, T[j], T[j + 1], T[j + 2]) && !(tFaceP && inPal(tFaceP, T[j], T[j + 1], T[j + 2]))); };
    const clothHole = new Uint8Array(N * N);
    const clothSide = p => { const x0 = p % N, y0 = (p / N) | 0; if (y0 <= zy) return false; let c = 0, s = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let x = x0, y = y0;
        for (let k = 0; k < 80; k++) { x += dx; y += dy; if (x < 0 || x >= N || y < 0 || y >= N) break; const q = y * N + x, j = q * 4;
          if (hole[q] || T[j + 3] < 200 || lum(T, j) < 100 || isMouthC(T[j], T[j + 1], T[j + 2])) continue;
          if (clothAt(q)) c++; else s++; break; } }
      return c >= 3 || (c >= 2 && s === 0); };
    if (chinT) for (let p = 0; p < N * N; p++) { if (!hole[p] || stick[p]) continue; const i = p * 4;
      if (T[i + 3] > 200 && !(D[i + 3] > 150 && lum(D, i) < 100) && (tCloth[p] || (lum(T, i) < 100 && tClothNear[p]))) { hole[p] = 0; keepT[p] = 1; continue; }   // (this Nibble's own clothes there: kept, not a chin-coloured arc)
      if (!self.__noClothSide && clothSide(p)) { clothHole[p] = 1; continue; }
      // (where the twin's face was put in, the twin shows what's there: its own face as it is, its two tones and shading.
      //  One chin colour over it left a flat grey block with straight edges on two-tone gnome beards, 28 Nov)
      // (and where this Nibble's own mouth line was left in, the twin's face there: chin grey drew the old frown as a grey stroke)
      if (!self.__noDonorHole && twinSkin && donor && Zd[p] && (pastedM[p] || !ownG[p])) { if (T[i + 3] > 200 && lum(T, i) >= 300 && !redish(T, i)) { if (dbg) dbg.donorHole = (dbg.donorHole || 0) + 1; continue; }
        if (DnW && DnW[i + 3] > 200 && lum(DnW, i) >= 450 && !redish(DnW, i)) { hole[p] = 0; subst.set(p, [DnW[i], DnW[i + 1], DnW[i + 2]]); if (dbg) dbg.donorHole2 = (dbg.donorHole2 || 0) + 1; continue; } }
      if ((onJawR(i) || (R[i + 3] > 200 && isSkin(R, i) && ((p / N) | 0) > zy)) && D[i + 3] > 200 && lum(D, i) >= 300 && !inPal(botP, D[i], D[i + 1], D[i + 2])) {
        hole[p] = 0; const sc = Math.min(1.0, lum(D, i) / lumJaw); subst.set(p, chinT.map(v => Math.max(0, Math.min(255, Math.round(v * sc))))); } }
    const fill = inpaint(T, grow(hole, 1), useG);
    // an outline the wipe cut through (a nose's bottom line where this Nibble's own open mouth touched it, a chin line): it
    // carries on through the gap. A filled pixel with this Nibble's own line on both sides of it, along a straight line that
    // goes on past both ends, is that line. Filled flat it left the line thinner with a step (happy and drooling beavers,
    // frowning gnomes: the nibble check, 27 Nov)
    // (measured 27 Nov on all 654: it fixed a wolf and broke a match cock and a frowning gnome, so it's off: __bridge turns it on)
    if (self.__bridge) { const hb = grow(hole, 1), dk = q => q >= 0 && q < N * N && !hb[q] && T[q * 4 + 3] > 200 && lum(T, q * 4) < 200;
      const dirs = []; for (let a = 0; a < 180; a += 15) dirs.push([Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]);
      const hit = (x, y, dx, dy) => { for (let k = 1; k <= 22; k++) { const xx = Math.round(x + dx * k), yy = Math.round(y + dy * k); if (xx < 0 || xx >= N || yy < 0 || yy >= N) return -1; const q = yy * N + xx; if (dk(q)) {
            for (const e of [6, 12]) { const x2 = Math.round(x + dx * (k + e)), y2 = Math.round(y + dy * (k + e)); if (x2 < 0 || x2 >= N || y2 < 0 || y2 >= N || !dk(y2 * N + x2)) return -1; } return q; }
          if (!hb[q]) return -1; } return -1; };
      let nb = 0;
      for (const [p, c] of fill) { if (c[0] + c[1] + c[2] < 200) continue; const x = p % N, y = (p / N) | 0;
        for (const [dx, dy] of dirs) { const a = hit(x, y, dx, dy); if (a < 0) continue; const b = hit(x, y, -dx, -dy); if (b < 0) continue;
          fill.set(p, [T[a * 4], T[a * 4 + 1], T[a * 4 + 2]]); nb++; break; } }
      if (dbg) dbg.bridge = (dbg.bridge || 0) + nb; }
    // (tried 25 Nov: each such patch a copy of the same shirt nearby, shifted to where its pattern lines up best. Nicer on a
    //  big plaid patch, but on the check it did worse than the flat fill (wolves 4, 108; a bear's collar got a step), so
    //  it's off: __clothCopy turns it on)
    if (self.__clothCopy) { const lab = new Int32Array(N * N), q = new Int32Array(N * N); let nb = 0;
      for (let s0 = 0; s0 < N * N; s0++) { if (!clothHole[s0] || lab[s0]) continue; nb++; let h = 0, t = 0; q[t++] = s0; lab[s0] = nb;
        while (h < t) { const p = q[h++], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && clothHole[j] && !lab[j]) { lab[j] = nb; q[t++] = j; } }
        const blob = Array.from(q.subarray(0, t)); if (t < 12) continue;
        const bm = new Uint8Array(N * N); for (const p of blob) bm[p] = 1; const g = grow(bm, 5), ring = [];
        for (const p of blob) { const x = p % N; for (let dy = -5; dy <= 5; dy += 1) for (let dx = -5; dx <= 5; dx += 1) { const xx = x + dx, r = p + dy * N + dx; if (xx < 0 || xx >= N || r < 0 || r >= N * N) continue; if (g[r] === 1 && !bm[r] && !hole[r] && T[r * 4 + 3] > 200 && clothAt(r)) { g[r] = 2; ring.push(r); } } }
        if (ring.length < 20) continue;
        const ok = r => r >= 0 && r < N * N && !hole[r] && !clothHole[r] && T[r * 4 + 3] > 200;
        let best = null, bs = Infinity;
        for (let dy = -150; dy <= 150; dy += 2) for (let dx = -150; dx <= 150; dx += 2) { if (Math.abs(dx) + Math.abs(dy) < 16) continue; const off = dy * N + dx;
          let bad = 0, cl = 0; for (let k = 0; k < blob.length; k += 3) { const p = blob[k], x = p % N + dx; if (x < 0 || x >= N || !ok(p + off)) { bad = 1; break; } if (clothAt(p + off) || lum(T, (p + off) * 4) < 100) cl++; }
          if (bad || cl < Math.ceil(blob.length / 3) * 0.9) continue;
          let sc = 0, n = 0; for (let k = 0; k < ring.length; k += 2) { const r = ring[k], x = r % N + dx; if (x < 0 || x >= N || !ok(r + off)) continue; const a = r * 4, b = (r + off) * 4; sc += Math.abs(T[a] - T[b]) + Math.abs(T[a + 1] - T[b + 1]) + Math.abs(T[a + 2] - T[b + 2]); n++; }
          if (n < ring.length / 4) continue; sc /= n; if (sc < bs) { bs = sc; best = off; } }
        if (best === null || bs > 60) continue;
        for (const p of blob) { const j = (p + best) * 4; if (p + best >= 0 && p + best < N * N && T[j + 3] > 200) fill.set(p, [T[j], T[j + 1], T[j + 2]]); } } }
    // (a twin's own mouth line: each of its pixels the colour of the nearest light pixel of the twin's face beside it, so the
    //  face's own shading carries on through; a fill from further around left a flat band with straight edges)
    const flatT = p => { const i = p * 4, x = p % N; for (const j of [p - 2, p + 2, p - 2 * N, p + 2 * N]) { if (j < 0 || j >= N * N || (x < 2 && j < p && j > p - N) || (x > N - 3 && j > p && j < p + N)) continue; const k = j * 4; if (Math.abs(T[k] - T[i]) + Math.abs(T[k + 1] - T[i + 1]) + Math.abs(T[k + 2] - T[i + 2]) > 18) return false; } return true; };
    // (the twin line's fill: from flat face only; its light soft edge copied along it made grey streaks, 24 Nov)
    const unline = new Map(); if (donor) { const q = [], seen = new Int32Array(N * N).fill(-1);
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 450 && ownG[p] && flatT(p)) { seen[p] = p; q.push(p); } }
      for (let h = 0, d = 0; h < q.length && d < 40000000; h++, d++) { const p = q[h], x = p % N, src = seen[p], sx = src % N, sy = (src / N) | 0;
        for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) { if (j < 0 || j >= N * N || seen[j] >= 0 || !ownG[j]) continue; const jx = j % N, jy = (j / N) | 0;
          if (Math.abs(jx - sx) + Math.abs(jy - sy) > 14) continue; seen[j] = src; q.push(j); } }
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (ownG[p] && T[i + 3] > 200 && lum(T, i) < 450 && seen[p] >= 0 && seen[p] !== p) { const s0 = seen[p] * 4; unline.set(p, [T[s0], T[s0 + 1], T[s0 + 2]]); } } }
    // something the kit's mouth takes away (the wolf's fangs, gone in the O and OO): what's behind it on this Nibble. Where
    // the reference shows background around it and this Nibble shows background there too, background; where this Nibble
    // has something there (a hood behind the fangs), that, in its own colour
    const behind = new Map();
    { const gone = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { const i = p * 4; if (useG[p] && R[i + 3] > 40 && D[i + 3] < 40 && T[i + 3] > 40) gone[p] = 1; }
      const lab = new Int32Array(N * N), q = new Int32Array(N * N);
      for (let s0 = 0; s0 < N * N; s0++) { if (!gone[s0] || lab[s0]) continue; let h = 0, t = 0; q[t++] = s0; lab[s0] = 1;
        while (h < t) { const p = q[h++], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && gone[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
        // the ring just outside it where the reference shows background
        const seen = new Set(), cols = []; let bgN = 0, n = 0;
        for (let k = 0; k < t; k++) { const p = q[k], x = p % N; for (let dy = -8; dy <= 8; dy += 2) for (let dx = -8; dx <= 8; dx += 2) { const xx = x + dx, j = p + dy * N + dx; if (xx < 0 || xx >= N || j < 0 || j >= N * N || gone[j] || seen.has(j)) continue; seen.add(j);
          if (R[j * 4 + 3] > 60) continue; n++; if (T[j * 4 + 3] < 60) bgN++; else if (lum(T, j * 4) >= 150) cols.push(j); } }
        if (n && bgN < n * 0.5 && cols.length) { const md = c => { const v = cols.map(j => T[j * 4 + c]).sort((x, y) => x - y); return v[v.length >> 1]; }, c = [md(0), md(1), md(2)];
          for (let k = 0; k < t; k++) behind.set(q[k], c); } } }
    if (dbg) { const c = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) c[p] = !useG[p] ? 0 : hole[p] ? 3 : keepT[p] ? 2 : subst.has(p) ? 4 : 1; (dbg.cls = dbg.cls || [])[k] = c; }
    const a = soft(useG), c = cv(), g = c.getContext('2d'), id = g.createImageData(N, N), o = id.data;
    for (let p = 0; p < N * N; p++) { const i = p * 4, w = a[p] > 0 && ownG[p] && T[i] + T[i + 1] + T[i + 2] < 450 ? 1 : a[p];   // (the soft rim over this Nibble's own mouth line: fully the new face, or the old line showed through as a grey band, 24 Nov)
      if (w <= 0) { o[i] = T[i]; o[i + 1] = T[i + 1]; o[i + 2] = T[i + 2]; o[i + 3] = T[i + 3]; continue; }
      // (the soft rim just outside the mouth's area: blended only where the mouth changes something. Where it doesn't, the
      // reference's own picture there (its suspender lines) was half drawn over this Nibble's own (scribbles on a bow))
      if (!useG[p] && sameDR(i)) { o[i] = T[i]; o[i + 1] = T[i + 1]; o[i + 2] = T[i + 2]; o[i + 3] = T[i + 3]; continue; }
      // with a donor, whatever this mouth leaves open is simply what the donor shows there (no guessing from around it)
      const f = donor && (hole[p] || fill.has(p)) ? (unline.get(p) || (ownG[p] && T[i] + T[i + 1] + T[i + 2] < 450 ? fill.get(p) : [T[i], T[i + 1], T[i + 2]])) : fill.get(p);   // (but not the twin's own mouth line: it showed through as a second line beside the kit's, 23 Nov)
      // teeth stay white: a white the mouth draws where the reference had no white there is teeth, never recoloured as skin
      const teeth = !f && !keepT[p] && wt[p] && teethM[p];
      // the reference's dark neck fur under its chin, drawn where this Nibble wears clothes (a tank top's neckline): this
      // Nibble's clothes stay (the reference is naked there; a shadow in its fur colour covered the shirt)
      const clothesT = !f && !teeth && !keepT[p] && !subst.has(p) && ((p / N) | 0) > zy && T[i + 3] > 200 && D[i + 3] > 200 && lum(D, i) < 330 && lum(D, i) >= 75 && isSkin(D, i)
        && !isMouthC(D[i], D[i + 1], D[i + 2]) && tBotP && inPal(tBotP, T[i], T[i + 1], T[i + 2]) && !inPal(tFaceP, T[i], T[i + 1], T[i + 2]) && !isSkin(R, i) === false && dist(T, i, R, i) > 60;
      // see-through in the kit's frame where the reference itself is (nearly) see-through: the mouth takes nothing away
      // there, so this Nibble's own (a hood's edge beside the jaw came out see-through)
      if (!f && D[i + 3] < 40 && R[i + 3] < 40 && T[i + 3] > 40 && !behind.has(p)) { for (let ch = 0; ch < 4; ch++) o[i + ch] = T[i + ch]; continue; }
      if (behind.has(p)) { const c = behind.get(p); for (let ch = 0; ch < 3; ch++) o[i + ch] = Math.round(T[i + ch] * (1 - w) + c[ch] * w); o[i + 3] = 255;
        const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; continue; }
      // a line the mouth draws (near-black, where the reference had something else): ink, never recoloured (a reference with
      // near-black fur taught the map 'dark becomes red' on a hooded Nibble, and the new mouth's outline came out red)
      const newInk = !f && D[i + 3] > 150 && lum(D, i) < 100 && Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2]) < 25 && (dist(D, i, R, i) > 40 || R[i + 3] < 150);
      let m = f ? f : teeth || newInk ? [D[i], D[i + 1], D[i + 2]] : subst.has(p) ? subst.get(p) : keepT[p] || clothesT ? [T[i], T[i + 1], T[i + 2]] : (mapped(D, i) || [T[i], T[i + 1], T[i + 2]]); const da = f ? 255 : keepT[p] || clothesT ? T[i + 3] : D[i + 3];
      // (the kit's plain skin (not a shade of it, not a line) where the twin shows its plain face: the twin's face as it is.
      //  The kit's one skin colour mapped over a two-tone gnome beard cut its light patches into grey blocks and scribbles
      //  along the kit's old mouth line, 28 Nov)
      // (twinSkin (gnomes): all the kit's skin round its mouth is the twin's face as it is, shades and all; only the mouth's
      //  ink and inside come from the kit. A two-tone beard has no one colour the kit's skin could map to, 28 Nov)
      const tS = twinSkin && !self.__noTwinSkin && donor && Zd[p] && !f && !teeth && !newInk && !clothesT && D[i + 3] > 200 && lum(D, i) >= 300 && (isSkin(D, i) || !isMouthC(D[i], D[i + 1], D[i + 2]));
      if (tS) { const c = (pastedM[p] || !ownG[p]) && T[i + 3] > 200 && lum(T, i) >= 300 && !redish(T, i) ? T : DnW && DnW[i + 3] > 200 && lum(DnW, i) >= 300 && !redish(DnW, i) ? DnW : null;
        if (c) { for (let ch = 0; ch < 3; ch++) o[i + ch] = Math.round(T[i + ch] * (1 - w) + c[i + ch] * w); o[i + 3] = Math.round(T[i + 3] * (1 - w) + 255 * w);
          if (useG[p]) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; } continue; } }
      const dP = !self.__noDonorPlain && twinSkin && donor && Zd[p] && (pastedM[p] || !ownG[p]) && !f && !teeth && !newInk && !subst.has(p) && !keepT[p] && !clothesT && D[i + 3] > 200 && plainSkin(D, i) && T[i + 3] > 200 && lum(T, i) >= 450 && !redish(T, i); if (dP) { m = [T[i], T[i + 1], T[i + 2]]; if (dbg) dbg.donorPlain = (dbg.donorPlain || 0) + 1; }
      const shine = lum(D, i) >= 630 && Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2]) < 40 && !teethM[p];   // white, but not a block of teeth
      if (!dP && !f && !teeth && !keepT[p] && !subst.has(p) && D[i + 3] > 200 && lum(D, i) >= 160 && (shine || !isMouthC(D[i], D[i + 1], D[i + 2]))) {
        // a shine a touch lighter than the face (a lip highlight) is this Nibble's face colour, a touch lighter
        const mR = R[i + 3] > 200 && lum(D, i) >= lum(R, i) && dist(D, i, R, i) < 60 && isSkin(R, i) ? mapped(R, i) : null;   // over the reference's own skin there
        if (mR) { const sc = Math.min(1.12, lum(D, i) / Math.max(1, lum(R, i))); m = mR.map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); }
        else if (!self.__noNearRS && nearRS[p] >= 0 && dist(D, i, R, nearRS[p] * 4) < 40 && mapped(R, nearRS[p] * 4)) { const j = nearRS[p] * 4, sc = Math.min(1.12, lum(D, i) / Math.max(1, lum(R, j))); m = mapped(R, j).map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); }   // (the reference's face just beside it, where its old line was painted over: snapped to the nearest colour of this face, a mime ghost's white face got a cream band from its eyes)
        else if (snoutT && lum(D, i) >= snoutL && Math.abs(D[i] - snoutC[0]) + Math.abs(D[i + 1] - snoutC[1]) + Math.abs(D[i + 2] - snoutC[2]) < 55) { const sc = Math.min(1.12, lum(D, i) / snoutL); m = snoutT.map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); }
        else m = snapFace(m); }   // a skin colour this face doesn't have
      for (let ch = 0; ch < 3; ch++) o[i + ch] = Math.round(T[i + ch] * (1 - w) + m[ch] * w);
      o[i + 3] = Math.round(T[i + 3] * (1 - w) + da * w);
      if (useG[p]) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; }
    }
    // inside the mouth area the kit's frame says where lines are: a dark pixel there that the kit's frame has no line near,
    // over plain skin, is a leftover of this Nibble's (or its twin's) own mouth line, and becomes the kit's face there.
    // (Doubled lines, ticks and streaks on smiling and twin-faced Nibbles, ghosts most: the nibble check, 24 Nov.) Things
    // worn in front (a mustache, a match) are drawn back over afterwards.
    if (!self.__noPost && post) { const dkD = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (Zd[p] && D[p * 4 + 3] > 120 && lum(D, p * 4) < 420) dkD[p] = 1;
      const nearD = grow(dkD, 3), ownW = grow(own, 6), fix = new Uint8Array(N * N); let nf = 0;
      for (let p = 0; p < N * N; p++) { if (!Zd[p] || !ownW[p] || nearD[p]) continue; const i = p * 4; if (o[i + 3] < 200) continue;
        if (D[i + 3] < 200 || !isSkin(D, i)) continue; if (keepT[p] && tCloth[p]) continue;
        const m = mapped(D, i); if (!m || lum(o, i) > m[0] + m[1] + m[2] - 60) continue;   // (darker than the face there: a line or its grey edge)
        fix[p] = 1; nf++; }
      if (nf) { // each takes the colour of the nearest face pixel round it that isn't one (no flat band of a learned colour)
        const fg = grow(fix, 1), src = new Int32Array(N * N).fill(-1), q = [];
        for (let p = 0; p < N * N; p++) if (fg[p] && !fix[p] && o[p * 4 + 3] > 200 && !nearD[p] && lum(o, p * 4) >= 420) { src[p] = p; q.push(p); }
        for (let h = 0; h < q.length; h++) { const p = q[h], x = p % N; for (const d of [-1, 1, -N, N]) { const r = p + d; if (r < 0 || r >= N * N || (d === -1 && x === 0) || (d === 1 && x === N - 1)) continue; if (!fix[r] || src[r] >= 0) continue; src[r] = src[p]; q.push(r); } }
        for (let p = 0; p < N * N; p++) if (fix[p] && src[p] >= 0) { const i = p * 4, j = src[p] * 4; o[i] = o[j]; o[i + 1] = o[j + 1]; o[i + 2] = o[j + 2]; o[i + 3] = 255; } } }
    g.putImageData(id, 0, 0); frames.push(c);
  }
  // drawn mouths (rig.js): the talking mouths drawn fresh on this Nibble's own picture (its plain-mouthed twin's face
  // under its own big mouth), in place of the ones copied from the reference. The blink and the rest stay as above.
  if (rig) { const tc = cv(), tg = tc.getContext('2d'), tid = tg.createImageData(N, N); tid.data.set(T); tg.putImageData(tid, 0, 0);
    const rf = rig.draw(tc, rig.def); mb = [N, N, 0, 0];
    for (let k = 1; k < 10; k++) { frames[k] = rf[k]; const D = data(rf[k]);
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (Math.abs(D[i + 3] - T0[i + 3]) > 8 || dist(D, i, T0, i) > 12) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; } } } }
  // This Nibble's own things where the mouth zone ends: the parts of it that differ from the reference (its own mouth
  // trait, a mustache, a straw, dark magic...) that reach out past the zone. Two kinds:
  //  - in front of the mouth (front: a mustache, straw, match, gum bubble, dark magic): drawn back over every talking
  //    mouth, whole, so they never get cut off where the zone ends
  //  - its own bigger mouth (a wide open beak, a big grin): the part past the zone is painted as the reference's face
  //    there, so the old mouth's outline doesn't hang around the new one
  { const zone = grow(Zd, 140), dif = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { if (!zone[p]) continue; const i = p * 4; if (T0[i + 3] < 100 && R[i + 3] < 100) continue;
      if (Math.abs(T0[i + 3] - R[i + 3]) > 80) { dif[p] = 1; continue; } const m = mapped(R, i); if (m && Math.abs(m[0] - T0[i]) + Math.abs(m[1] - T0[i + 1]) + Math.abs(m[2] - T0[i + 2]) > 80) dif[p] = 1; }
    const lab = new Int32Array(N * N), q = new Int32Array(N * N), fr = new Uint8Array(N * N), bh = new Uint8Array(N * N), acc = new Uint8Array(N * N); let id = 0;
    for (let s0 = 0; s0 < N * N; s0++) { if (!dif[s0] || lab[s0]) continue; id++; let h = 0, t = 0, inZ = 0; q[t++] = s0; lab[s0] = id;
      while (h < t) { const p = q[h++], x = p % N; if (Zd[p]) inZ++;
        for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && dif[j] && !lab[j]) { lab[j] = id; q[t++] = j; } }
      const out = t - inZ; if (!inZ || out < 40) continue;
      if (front === 'stick') {   // a straw: only the stick itself (the long part well past the mouth), never the grin
        // holding it (that would stay over every talking mouth)
        const far = grow(Zd, 6), part = new Uint8Array(N * N); for (let k = 0; k < t; k++) if (!far[q[k]]) part[q[k]] = 1;
        const lb2 = new Int32Array(N * N), q2 = new Int32Array(N * N); let n2 = 0;
        for (let s1 = 0; s1 < N * N; s1++) { if (!part[s1] || lb2[s1]) continue; n2++; let h2 = 0, t2 = 0, x0 = N, y0 = N, x1 = 0, y1 = 0; q2[t2++] = s1; lb2[s1] = n2;
          while (h2 < t2) { const p = q2[h2++], x = p % N, y = (p / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && part[j] && !lb2[j]) { lb2[j] = n2; q2[t2++] = j; } }
          if (Math.hypot(x1 - x0, y1 - y0) > 60) for (let k = 0; k < t2; k++) fr[q2[k]] = 1; }
        continue; }
      if (front === 'match' && donor) continue;
      if (front) { for (let k = 0; k < t; k++) fr[q[k]] = 1; continue; }
      // something this Nibble wears over its face, mostly above the mouth (sunglasses, a visor, a monocle chain): its own,
      // drawn back over every talking mouth where it reaches into the mouth zone (an opening beak cut a sunglasses rim)
      { let cy = 0; for (let k = 0; k < t; k++) cy += (q[k] / N) | 0; cy /= t;
        if (inZ < t * 0.25 && cy < zy - 20) { for (let k = 0; k < t; k++) acc[q[k]] = 1; continue; } }
      if (donor || rig) continue;   // (the donor already shows the face there; a drawn mouth leaves the rest of the face alone)
      if (inZ < t * 0.25 || t > 30000) continue;   // mostly outside the mouth: clothes, a collar, not the mouth
      // (and a mouth has a mouth's colours: a bow or a collar under the chin with none isn't one; the reference's suspender
      // lines were painted over a beaver's bow as its 'face', GEAUX 21 Nov)
      { let mc = 0; for (let k = 0; k < t; k++) { const i = q[k] * 4; if (T0[i + 3] > 200 && isMouthC(T0[i], T0[i + 1], T0[i + 2])) mc++; } if (mc < t * 0.08) continue; }
      for (let k = 0; k < t; k++) { const p = q[k], i = p * 4; if (Zd[p] || R[i + 3] < 200 || T[i + 3] < 100) continue;
        if (tBotP && inPal(tBotP, T[i], T[i + 1], T[i + 2]) && !inPal(tFaceP, T[i], T[i + 1], T[i + 2])) continue;   // (this Nibble's clothes: not its mouth; a plaid shirt's edge was painted cream)
        if (isSkin(R, i) || lum(R, i) < 160) bh[p] = 1; } }
    { let n = 0; for (let p = 0; p < N * N; p++) if (acc[p] && Zd[p]) n++;
      if (n) { const am = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (acc[p] && Zd[p]) am[p] = 1;
        const aw = soft(grow(am, 1), 0.8);
        for (let k = 1; k < frames.length; k++) { const g = frames[k].getContext('2d', { willReadFrequently:true }), id2 = g.getImageData(0, 0, N, N), o = id2.data;
          for (let p = 0; p < N * N; p++) { if (!(aw[p] > 0)) continue; const i = p * 4, w = aw[p]; for (let ch = 0; ch < 4; ch++) o[i + ch] = Math.round(o[i + ch] * (1 - w) + T0[i + ch] * w); }
          g.putImageData(id2, 0, 0); } } }
    if (dbg) Object.assign(dbg, { bh, fr, acc });
    let any = false; for (let p = 0; p < N * N && !any; p++) if (fr[p] || bh[p]) any = true;
    if (any) {
      const frm = front && front !== 'stick' ? fillHoles(fr) : fr, fa = front ? soft(grow(frm, 1), 1) : null;
      for (let k = 1; k < frames.length; k++) { const g = frames[k].getContext('2d', { willReadFrequently:true }), id2 = g.getImageData(0, 0, N, N), o = id2.data, D = K[k];
        // (a mustache lets the talking mouth show through it, outline and all: only what the mouth leaves as face is covered)
        const mo = front === 'mustache' ? (() => { const c = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) { const i = p * 4; if (Zd[p] && D[i + 3] > 120 && dist(D, i, R, i) > 60 && (isMouthC(D[i], D[i + 1], D[i + 2]) || lum(D, i) < 200)) c[p] = 1; } return grow(blobs(c, 40), 2); })() : null;
        for (let p = 0; p < N * N; p++) { const i = p * 4;
          if (fa && fa[p] > 0 && !(mo && mo[p])) { const w = fa[p]; for (let ch = 0; ch < 4; ch++) o[i + ch] = Math.round(o[i + ch] * (1 - w) + T0[i + ch] * w); continue; }
          if (bh[p]) { const m = mapped(R, i); if (m) { o[i] = m[0]; o[i + 1] = m[1]; o[i + 2] = m[2]; o[i + 3] = R[i + 3]; } } }
        g.putImageData(id2, 0, 0); }
      for (let p = 0; p < N * N; p++) if (frm[p] || bh[p]) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; }
    } }
  // A match held in the mouth: the whole match (its stick and red head), found by comparing this Nibble with its plain-mouthed
  // twin (the kit reference has the same muzzle colour as the stick, so only the red head stood out and the stick was lost),
  // drawn back whole over every talking mouth, where it is in the picture
  if (front === 'match' && donor) {
    const Dn = data(donor), zone = grow(Zd, 160), dm = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { if (!zone[p]) continue; const i = p * 4; if (T0[i + 3] > 128 && (Dn[i + 3] < 100 || dist(T0, i, Dn, i) > 70)) dm[p] = 1; }
    const lab = new Int32Array(N * N), q = new Int32Array(N * N), fr = new Uint8Array(N * N); let id = 0;
    for (let s0 = 0; s0 < N * N; s0++) { if (!dm[s0] || lab[s0]) continue; id++; let h = 0, t = 0, red = 0; q[t++] = s0; lab[s0] = id;
      while (h < t) { const p = q[h++], x = p % N, i = p * 4; if (T0[i] > 160 && T0[i + 1] < 110 && T0[i + 2] < 110) red++;
        for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && dm[j] && !lab[j]) { lab[j] = id; q[t++] = j; } }
      if (red >= 25 && t < 40000) for (let k = 0; k < t; k++) fr[q[k]] = 1;
      // (a big piece: the match joined to this Nibble's own open beak or mouth. Only the match: its red head and what lies
      //  outside the mouth area; the match was lost on most Match cocks, 28 Nov)
      else if (red >= 25 && !self.__noBigMatch) { const hd = new Uint8Array(N * N); for (let k = 0; k < t; k++) { const i = q[k] * 4; if (T0[i] > 160 && T0[i + 1] < 110 && T0[i + 2] < 110) hd[q[k]] = 1; } const hg = grow(hd, 30);
        for (let k = 0; k < t; k++) if (!Zd[q[k]] || hg[q[k]]) fr[q[k]] = 1; if (dbg) dbg.bigMatch = t; } }
    // (the stick runs from the red head into the lips: the part of the component that is the mouth line itself is left
    // to the talking mouth: only what's well outside the lips' line, and the stick's own outline, comes back)
    const body = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (fr[p] && lum(T0, p * 4) >= 150) body[p] = 1;
    const nearB = grow(body, 6); for (let p = 0; p < N * N; p++) if (fr[p] && !body[p] && !nearB[p]) fr[p] = 0;
    const fa = soft(grow(fr, 1), 1);
    for (let k = 1; k < frames.length; k++) { const g = frames[k].getContext('2d', { willReadFrequently:true }), id2 = g.getImageData(0, 0, N, N), o = id2.data;
      for (let p = 0; p < N * N; p++) { if (!(fa[p] > 0)) continue; const i = p * 4, w = fa[p]; for (let ch = 0; ch < 4; ch++) o[i + ch] = Math.round(o[i + ch] * (1 - w) + T0[i + ch] * w); }
      g.putImageData(id2, 0, 0); }
    for (let p = 0; p < N * N; p++) if (fr[p]) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; }
  }
  // the talking frames show the donor's pixels wherever this Nibble's big mouth was: all of that is part of the mouth box
  if (donor && donor.box && donor.box[2] >= donor.box[0]) { const b = donor.box; mb = [Math.min(mb[0], b[0]), Math.min(mb[1], b[1]), Math.max(mb[2], b[2]), Math.max(mb[3], b[3])]; }
  if (mb[2] < mb[0]) mb = [0, 0, 0, 0];
  // the blink: the reference's half-closed and closed eye layers, recoloured
  let eyes = [null, null, null, null, null], eb = [0, 0, 0, 0];
  if (blink && ref.eyes && ref.eyes[4]) {
    eb = [N, N, 0, 0];
    // the frown and raised-brow layers (when the kit has them) are recoloured the same way
    const has = k => { const E = ref._E[k]; if (!E) return false; for (let i = 3; i < E.length; i += 4) if (E[i] > 20) return true; return false; };
    // (each lid pixel takes this Nibble's own face colour nearest it, not one colour for the whole lid: a face shaded a few
    //  levels across showed the lids as a lighter box, 30 Nov)
    let nearFace = null; if (lidC && !self.__noLidNear) { const box = new Uint8Array(N * N); for (const k of [1, 2, 3, 4]) { const E = ref._E[k]; if (E) for (let p = 0; p < N * N; p++) if (E[p * 4 + 3] > 8) box[p] = 1; }
      const bg = grow(box, 30); nearFace = new Int32Array(N * N).fill(-1); const q = [];
      for (let p = 0; p < N * N; p++) { if (!bg[p]) continue; const i = p * 4; if (T[i + 3] > 200 && lum(T, i) >= 300 && Math.abs(T[i] - lidC[0]) + Math.abs(T[i + 1] - lidC[1]) + Math.abs(T[i + 2] - lidC[2]) < 45) { nearFace[p] = p; q.push(p); } }
      for (let h = 0; h < q.length; h++) { const p = q[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && bg[j] && nearFace[j] < 0) { nearFace[j] = nearFace[p]; q.push(j); } } }
    let overN = 0, layN = 0;
    const lidAt = p => nearFace && nearFace[p] >= 0 ? [T[nearFace[p] * 4], T[nearFace[p] * 4 + 1], T[nearFace[p] * 4 + 2]] : lidC;
    eyes = [null, ...[1, 2, 3, 4].map(k => { if (k < 3 && !has(k)) return null; const E = ref._E[k]; unfleck(E); const  c = cv(), g = c.getContext('2d'), id = g.createImageData(N, N), o = id.data;
      for (let p = 0; p < N * N; p++) { const i = p * 4; if (E[i + 3] < 8) continue;
        // (where the kit's layer is its own picture unchanged, this Nibble's own shows: recoloured, that part drew a soft box
        //  round the eyes and smudged the head's outline (GEAUX's green ghost, 30 Nov))
        if (!self.__noBlinkTrim && dist(E, i, R, i) <= 24 && R[i + 3] > 200) continue;   // (its soft edge too, at any alpha)
        // (something this Nibble wears over or round its eyes that the kit picture doesn't have there (a cap's brim, glasses,
        //  a bandage) stays in front: the lids never paint over it)
        if (!self.__noBlinkOver && R[i + 3] > 200 && T[i + 3] > 200) { const mR = mapped(R, i); if (mR && Math.abs(mR[0] - T[i]) + Math.abs(mR[1] - T[i + 1]) + Math.abs(mR[2] - T[i + 2]) > 110 && !(lum(R, i) < 200 && lum(T, i) < 200)) { if (k === 4) overN++; continue; } }
        if (k === 4 && E[i + 3] > 120) layN++;
        let m = mapped(E, i);
        // a lid colour this Nibble doesn't have: the skin just under its eyes, shaded like the kit's
        if (lidC && lidLum && E[i + 3] > 120 && lum(E, i) >= 75 && (isSkin(E, i) || !inPal(ownP, m[0], m[1], m[2]))) { const sc = Math.max(0.55, Math.min(self.__lidMax || 1.0, lum(E, i) / lidLum)); m = lidAt(p).map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); }   // a lid shade this Nibble doesn't have: its lid colour too (never lighter than it: a lighter box showed round closed eyes, 30 Nov)
        else if (lidC && E[i + 3] > 120 && lum(E, i) >= 75 && isSkin(E, i)) { const mm = map(E[i], E[i + 1], E[i + 2]);
          if (!mm || !inPal(ownP, mm[0], mm[1], mm[2]) || (belowP && !nearK(snout, E[i], E[i + 1], E[i + 2]) && !inPal(belowP, mm[0], mm[1], mm[2]))) {
            const sc = Math.min(1.0, lum(E, i) / Math.max(1, lumSkin)); m = lidAt(p).map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); } }
        o[i] = m[0]; o[i + 1] = m[1]; o[i + 2] = m[2]; o[i + 3] = E[i + 3];
        const x = p % N, y = (p / N) | 0; if (x < eb[0]) eb[0] = x; if (y < eb[1]) eb[1] = y; if (x > eb[2]) eb[2] = x; if (y > eb[3]) eb[3] = y; }
      g.putImageData(id, 0, 0); return c; })];
    // (and not when something worn covers the eyes: a cap pulled down over them left the lids in pieces round its brim)
    if (dbg) dbg.blinkOver = layN ? +(overN / layN).toFixed(3) : 0;
    if (!self.__noBlinkOver && layN && overN > layN * (self.__blinkOverMax || 0.03)) eb = [N, N, -1, -1];
    // closed-eye art made for this Nibble's own eye trait: its lids in this Nibble's own face colour round them, its lines as drawn
    if (eyeAlt && eyeAlt.e4 && !self.__noEyeAlt) { eb = [N, N, 0, 0]; const fL = Math.max(1, eyeAlt.face[0] + eyeAlt.face[1] + eyeAlt.face[2]);
      // (the lid colour: this Nibble's own face just round the eyes, the nearest one to each pixel (a navy wolf's fur, not one
      //  colour for every wolf: a flat black box showed round the closed eyes))
      const A4 = data(eyeAlt.e4), lay = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (A4[p * 4 + 3] >= 8) lay[p] = 1;
      const lg = grow(lay, 24), near = new Int32Array(N * N).fill(-1), qq = [];
      // (which colour round the eyes is the lid's: the commonest one just above them, the forehead's. The face colour found
      //  for the mouth is a bear's muzzle, and a black bear's lids came out as tan boxes, 30 Nov)
      let ly0 = N, ly1 = 0; for (let p = 0; p < N * N; p++) if (lay[p]) { const y = (p / N) | 0; if (y < ly0) ly0 = y; if (y > ly1) ly1 = y; }
      const yMid = (ly0 + ly1) >> 1, hist = new Map();
      for (let p = 0; p < N * N; p++) { if (!lg[p] || lay[p] || ((p / N) | 0) > yMid) continue; const i = p * 4; if (T[i + 3] < 200) continue;   // (dark fur too: a black bear's is as dark as the lines, which are thin and lose the count)
        const key = ((T[i] >> 3) << 10) | ((T[i + 1] >> 3) << 5) | (T[i + 2] >> 3); hist.set(key, (hist.get(key) || 0) + 1); }
      let bestK = -1, bestN = 0; for (const [key, cnt] of hist) if (cnt > bestN) { bestN = cnt; bestK = key; }
      // (unless something worn sits on the forehead: a cap's brim was the commonest colour above the eyes, and a bear in a black
      //  cap closed its eyes in black lids, 7 Dec. Then the commonest other colour beside the eyes, at eye height, when there's
      //  plenty of it; a black bear in a black cap keeps its black)
      if (bestK >= 0 && eyeAlt.hat && !self.__lidAbove) { const side = new Map(); for (let p = 0; p < N * N; p++) { const y = (p / N) | 0; if (!lg[p] || lay[p] || y < ly0 || y > yMid) continue; const i = p * 4; if (T[i + 3] < 200) continue;
          const key = ((T[i] >> 3) << 10) | ((T[i + 1] >> 3) << 5) | (T[i + 2] >> 3); side.set(key, (side.get(key) || 0) + 1); }
        let sK = -1, sN = 0, sTot = 0; for (const [key, cnt] of side) { sTot += cnt; if (cnt > sN) { sN = cnt; sK = key; } }
        const near = k => { const a = [(k >> 10) << 3, ((k >> 5) & 31) << 3, (k & 31) << 3]; let n = 0; for (const [key, cnt] of side) { const b = [(key >> 10) << 3, ((key >> 5) & 31) << 3, (key & 31) << 3]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 24) n += cnt; } return n; };
        const nA = near(bestK), kd = (k1, k2) => Math.abs((k1 >> 10) - (k2 >> 10)) + Math.abs(((k1 >> 5) & 31) - ((k2 >> 5) & 31)) + Math.abs((k1 & 31) - (k2 & 31));
        let oK = -1, oN = 0; for (const [key, cnt] of side) if (kd(key, bestK) > 3 && cnt > oN) { oN = cnt; oK = key; }
        if (dbg) dbg.lidSide = { above:bestK, aboveNear:nA, other:oK, otherNear:oK >= 0 ? near(oK) : 0, tot:sTot };
        // (first choice: this Nibble's own face colour, from round its mouth, when it's there beside the eyes too. A white rooster
        //  in a blue cap closed its eyes in blue lids: its white was there, just less of it than the brim)
        const cK = lidC ? ((Math.round(lidC[0]) >> 3) << 10) | ((Math.round(lidC[1]) >> 3) << 5) | (Math.round(lidC[2]) >> 3) : -1, nC = cK >= 0 ? near(cK) : 0;
        if (dbg) Object.assign(dbg.lidSide, { face:cK, faceNear:nC });
        // (and only when the colour above the eyes isn't fur at all: fur goes on down beside the eyes, a hat doesn't. A light
        //  bear in a newsboy hat had its light fur above the eyes and got its muzzle's tan instead, 7 Dec)
        //  (counted beside the lower half of the eyes, out past them: never the nose or a muzzle between and under them)
        let lx0 = N, lx1 = 0; for (let p = 0; p < N * N; p++) if (lay[p]) { const x = p % N; if (x < lx0) lx0 = x; if (x > lx1) lx1 = x; }
        let bTot = 0, bA = 0; for (let p = 0; p < N * N; p++) { const y = (p / N) | 0, x = p % N; if (!lg[p] || lay[p] || y < yMid || (x >= lx0 && x <= lx1)) continue; const i = p * 4; if (T[i + 3] < 200) continue; bTot++;
          const k = ((T[i] >> 3) << 10) | ((T[i + 1] >> 3) << 5) | (T[i + 2] >> 3); if (kd(k, bestK) <= 3) bA++; }
        if (dbg) Object.assign(dbg.lidSide, { below:bA, belowTot:bTot });
        if (cK >= 0 && kd(cK, bestK) <= 3) {}   // (the colour above the eyes is its face colour: the hat sits higher, nothing to change)
        else if (bA >= bTot * (self.__lidBelowMin || 0.1)) {}   // (it's fur: keep it)
        else if (cK >= 0 && nC > 200 && nC >= nA * (self.__lidFaceX || 0.15)) { let best = -1, bn = 0; for (const [key, cnt] of side) if (kd(key, cK) <= 3 && cnt > bn) { bn = cnt; best = key; } if (best >= 0) { bestK = best; bestN = Math.max(bn, 201); } }
        else if (oK >= 0 && oN > 200 && near(oK) >= nA * (self.__lidSideX || 0.5)) { bestK = oK; bestN = oN; } }
      let lidF = bestK >= 0 && bestN > 200 ? [((bestK >> 10) << 3) + 4, (((bestK >> 5) & 31) << 3) + 4, ((bestK & 31) << 3) + 4] : lidC;
      // (a flat lid is drawn in this colour itself, so it must be the fur's exact colour, not its bin's middle: a box a few shades off
      //  showed round the closed eyes, 7 Dec)
      if (eyeAlt.flat && bestK >= 0 && bestN > 200) { let r = 0, g2 = 0, b2 = 0, n = 0; for (let p = 0; p < N * N; p++) { if (!lg[p] || lay[p]) continue; const i = p * 4; if (T[i + 3] < 200) continue; if ((((T[i] >> 3) << 10) | ((T[i + 1] >> 3) << 5) | (T[i + 2] >> 3)) !== bestK) continue; r += T[i]; g2 += T[i + 1]; b2 += T[i + 2]; n++; }
        if (n) lidF = [Math.round(r / n), Math.round(g2 / n), Math.round(b2 / n)]; }
      if (dbg) { dbg.lidF = lidF; dbg.lidC = lidC; }
      const darkF = !!lidF && lidF[0] + lidF[1] + lidF[2] < (self.__darkF || 300);
      {
      for (let p = 0; p < N * N; p++) { if (!lg[p] || lay[p]) continue; const i = p * 4; const fcOK = j => j >= 0 && j < N * N && T[j * 4 + 3] > 200 && Math.abs(T[j * 4] - lidF[0]) + Math.abs(T[j * 4 + 1] - lidF[1]) + Math.abs(T[j * 4 + 2] - lidF[2]) < 60;
        if (lidF && fcOK(p) && fcOK(p - 4) && fcOK(p + 4) && fcOK(p - 4 * N) && fcOK(p + 4 * N)) { near[p] = p; qq.push(p); } }   // (its face colour only, never the muzzle or a line, nor a line's soft edge: those streaked down the lids)
      for (let h = 0; h < qq.length; h++) { const p = qq[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && lg[j] && near[j] < 0) { near[j] = near[p]; qq.push(j); } }
      // (something worn crossing the eyes' area (a halo's rim): a colour found just round the layer that is neither the face nor
      //  a line. The layer leaves it alone there, so the sheet's own head edge never stands up over it, 30 Nov)
      let worn = null; if (!self.__noWorn && lidF) { const hw = new Map();
        //  (only a strong colour that isn't this Nibble's skin: eye whites, glints, a muzzle and grey lines counted too, and black
        //  bears kept their white eyes with dark hearts in them when closed, 30 Nov)
        for (let p = 0; p < N * N; p++) { if (!lg[p] || lay[p]) continue; const i = p * 4; if (T[i + 3] < 200 || lum(T, i) < 200 || Math.abs(T[i] - lidF[0]) + Math.abs(T[i + 1] - lidF[1]) + Math.abs(T[i + 2] - lidF[2]) < 90) continue;
          if (Math.max(T[i], T[i + 1], T[i + 2]) - Math.min(T[i], T[i + 1], T[i + 2]) < (self.__wornSat || 90) || isSkinC(T[i], T[i + 1], T[i + 2])) continue;
          const key = ((T[i] >> 4) << 8) | ((T[i + 1] >> 4) << 4) | (T[i + 2] >> 4); hw.set(key, (hw.get(key) || 0) + 1); }
        //  (and only a colour that lives mostly outside the eyes' area: a halo's rim crosses it, but a gecko's hearts sit in its
        //  eyes, poke a little past the sheet's lids, and stayed on top of the closed eyes, 7 Dec)
        const hin = new Map(); for (let p = 0; p < N * N; p++) { if (!lay[p]) continue; const i = p * 4; if (T[i + 3] < 200) continue; const key = ((T[i] >> 4) << 8) | ((T[i + 1] >> 4) << 4) | (T[i + 2] >> 4); if (hw.has(key)) hin.set(key, (hin.get(key) || 0) + 1); }
        const wk = new Set(); for (const [key, cnt] of hw) if (cnt > 150 && cnt > (hin.get(key) || 0)) wk.add(key);
        if (wk.size) { worn = new Uint8Array(N * N); let wn = 0; for (let p = 0; p < N * N; p++) { if (!lay[p]) continue; const i = p * 4; if (T[i + 3] < 200) continue; if (wk.has(((T[i] >> 4) << 8) | ((T[i + 1] >> 4) << 4) | (T[i + 2] >> 4))) { worn[p] = 1; wn++; } }
          worn = grow(worn, 2); if (dbg) { dbg.wornN = wn; dbg.wornK = [...wk].map(k => [(k >> 8) << 4, ((k >> 4) & 15) << 4, (k & 15) << 4]); } } }
      const furAt = p => near[p] >= 0 ? [T[near[p] * 4], T[near[p] * 4 + 1], T[near[p] * 4 + 2]] : lidAt(p);
      // (the closed lids are solid: the sheets' lids are partly see-through in places, and a Nibble's own dollar signs showed
      //  through them faintly, 30 Nov. Inside the layer's outline, a little in from its edge, every drawn pixel is opaque)
      const solid = new Uint8Array(N * N); { const out = new Uint8Array(N * N), q = []; for (let p = 0; p < N * N; p++) { const x = p % N, y = (p / N) | 0; if (!lay[p] && (x === 0 || y === 0 || x === N - 1 || y === N - 1)) { out[p] = 1; q.push(p); } }
        for (let h = 0; h < q.length; h++) { const p = q[h], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && !lay[j] && !out[j]) { out[j] = 1; q.push(j); } }
        const near = grow(out, 3); for (let p = 0; p < N * N; p++) if (!near[p]) solid[p] = 1; }
      const mk = img => { const E = data(img), c = cv(), g = c.getContext('2d'), id = g.createImageData(N, N), o = id.data;
        for (let p = 0; p < N * N; p++) { const i = p * 4; if (E[i + 3] < 8) continue; if (worn && worn[p]) continue; let m;
          // (only the sheet's face colour, shaded, becomes this Nibble's: ink and the eyes' own colours (a half-open eye) as drawn)
          // (a darker shade of the sheet's face colour is face too, with its shading: a brown rooster's shadow side and the soft
          //  edge between a lid and its line stayed brown on a white rooster and a light rim on a dark bear, 30 Nov; lighter shades
          //  too, up to the rooster's highlight; never near-white, an eye's white stays white)
          const fd = eyeAlt.face[0] * eyeAlt.face[0] + eyeAlt.face[1] * eyeAlt.face[1] + eyeAlt.face[2] * eyeAlt.face[2], tt = fd > 0 ? (E[i] * eyeAlt.face[0] + E[i + 1] * eyeAlt.face[1] + E[i + 2] * eyeAlt.face[2]) / fd : 0;
          const shade = !self.__noShade && tt >= 0.25 && tt <= 1.45 && Math.max(E[i], E[i + 1], E[i + 2]) < 235 && Math.abs(E[i] - tt * eyeAlt.face[0]) + Math.abs(E[i + 1] - tt * eyeAlt.face[1]) + Math.abs(E[i + 2] - tt * eyeAlt.face[2]) < 45;
          const eD = E[i] + E[i + 1] + E[i + 2] < 200;
          // (and its own fur wherever the sheet has a colour that is neither face nor ink: what the image tool drew round
          //  the eyes (an ear's pink, a bubble's edge, a light rim) landed as specks on other skins)
          const tF = !self.__noOwnFur && !!lidF && T[i + 3] > 200 && Math.abs(T[i] - lidF[0]) + Math.abs(T[i + 1] - lidF[1]) + Math.abs(T[i + 2] - lidF[2]) < 60;
          if (shade && tF && darkF && !eyeAlt.flat && !self.__noOwnShade && Math.abs(tt - 1) < (self.__ownShadeTol || 0.35)) m = [T[i], T[i + 1], T[i + 2]];   // (on this Nibble's own fur, its own fur: the sheet's soft socket rings and rim light showed as grey rings and a pale strip on black roosters, 30 Nov)
          //  (dark fur only (darkF): on a white rooster or wolf the eye whites are near its fur, and the closed eyes showed its open
          //  ones, dollar signs and all, 30 Nov)
          else if (shade && eyeAlt.flat && lidF && !self.__flatFurAt) m = lidF.map(v => Math.max(0, Math.min(255, Math.round(v * Math.max(0.3, tt) + (tt > 1 ? (tt - 1) * 60 : 0)))));   // (a flat lid is one colour, this Nibble's own lid colour: the nearest fur's colour carried the dark shading by a bear's nose up into the lid as a blob, 7 Dec)
          else if (shade) m = furAt(p).map(v => Math.max(0, Math.min(255, Math.round(v * Math.max(0.3, tt) + (tt > 1 ? (tt - 1) * 60 : 0)))));   // (a highlight on black fur still reads lighter)
          else if (Math.abs(E[i] - eyeAlt.face[0]) + Math.abs(E[i + 1] - eyeAlt.face[1]) + Math.abs(E[i + 2] - eyeAlt.face[2]) > 70 && !(lum(E, i) > fL && Math.max(E[i], E[i + 1], E[i + 2]) - Math.min(E[i], E[i + 1], E[i + 2]) < 25 && Math.max(eyeAlt.face[0], eyeAlt.face[1], eyeAlt.face[2]) - Math.min(eyeAlt.face[0], eyeAlt.face[1], eyeAlt.face[2]) < 25 && lum(E, i) < 300)) m = tF && !eD ? furAt(p) : [E[i], E[i + 1], E[i + 2]];
          else { const sc = Math.max(0.55, Math.min(1.0, lum(E, i) / fL)); m = furAt(p).map(v => Math.max(0, Math.min(255, Math.round(v * sc)))); }
          let al = img === eyeAlt.e4 && solid[p] && !self.__noSolidLid ? 255 : E[i + 3];
          // (a flat lid's soft rim: over this Nibble's own fur it is that fur, so the rim blends away; over anything else (the open
          //  eye's outline under the rim) it is solid fur. A faint ring traced every closed eye where the rim half-showed the
          //  outline under it, 7 Dec)
          if (eyeAlt.flat && img === eyeAlt.e4 && al < 250 && shade && tt > 0.9 && !self.__noFlatRim) { if (tF) m = [T[i], T[i + 1], T[i + 2]]; else if (E[i + 3] > 24) al = 255; }
          o[i] = m[0]; o[i + 1] = m[1]; o[i + 2] = m[2]; o[i + 3] = al;
          const x = p % N, y = (p / N) | 0; if (x < eb[0]) eb[0] = x; if (y < eb[1]) eb[1] = y; if (x > eb[2]) eb[2] = x; if (y > eb[3]) eb[3] = y; }
        g.putImageData(id, 0, 0); return c; };
      const c4 = mk(eyeAlt.e4); eyes = [null, null, null, eyeAlt.e3 ? mk(eyeAlt.e3) : c4, c4]; } }
    if (eb[2] < eb[0]) { eb = [0, 0, 0, 0]; eyes = [null, null, null, null, null]; }
    // the half-closed layer shows the reference's own eyes under the lid: when this Nibble's eyes are different
    // (big, hearts, dollar signs...), it goes straight from open to closed instead
    else if (!(eyeAlt && eyeAlt.e4 && !self.__noEyeAlt)) { let d = 0, n = 0; for (let p = 0; p < N * N; p++) { if (!EZ[p]) continue; const i = p * 4; n++; if (Math.abs(T[i + 3] - R[i + 3]) > 60 || dist(T, i, R, i) > 90) d++; }
      if (n && d > n * 0.2) { eyes[3] = eyes[4]; eyes[1] = eyes[2] = null; } }   // (and no frown or raised brows: they'd show the reference's eyes)
  }
  // the face: everything the talking mouths and the blink touch, plus where this Nibble differs from the reference
  // (its own eyes, mouth, laser beams...). A trait loop is cut away here, so the face always shows through it.
  const face2 = new Uint8Array(N * N);
  for (const k of [1, 2]) if (eyes[k] && ref._E[k]) { const E = ref._E[k]; for (let p = 0; p < N * N; p++) if (E[p * 4 + 3] > 20) face2[p] = 1; }
  let zb = 0; for (let p = 0; p < N * N; p++) if (Zd[p]) zb = Math.max(zb, (p / N) | 0);   // the bottom of the mouth area: nothing below it is face
  for (let p = 0; p < N * N; p++) { const i = p * 4; if (Zd[p] || EZ[p] || ((p / N) < zb + 20 && T[i + 3] > 128 && (R[i + 3] < 128 || dist(T, i, R, i) > 90))) face2[p] = 1; }
  const fm0 = fillHoles(grow(blobs(face2, 60), 4));
  // a loop body with no face of its own (slime): the still face reaches well past its features above the chin, so the
  // soft edge never fades through a brow or cheek line (the loop's inner mask still keeps it inside the body)
  if (wideFace) { const wide = grow(fm0, 30); for (let p = 0; p < N * N; p++) if (wide[p] && (p / N) < zb - 10) fm0[p] = 1; }
  const faceMask = soft(fm0, 14);   // a wide soft edge, so the still face melts into the moving body
  // where the still face fades into the moving body below the mouth, any line it draws there would show as a faint
  // broken stroke (its own drips, a chin): painted over with the body colour around it
  if (wideFace) { const band = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) if (((p / N) | 0) > zy && faceMask[p] > 0.01 && faceMask[p] < 0.97) band[p] = 1;
    for (let k = 0; k < frames.length; k++) { let c = frames[k];
      if (k === 0) { c = cv(); c.getContext('2d').drawImage(Timg, 0, 0, N, N); frames[0] = c; }
      const g = c.getContext('2d', { willReadFrequently:true }), id = g.getImageData(0, 0, N, N), F = id.data, ink = new Uint8Array(N * N);
      for (let p = Math.ceil(zy) * N; p < N * N; p++) if (F[p * 4 + 3] > 100 && lum(F, p * 4) < 280) ink[p] = 1;
      // whole strokes: a line reaching into the fade goes entirely, not just its faded end
      const seen = new Uint8Array(N * N), q = new Int32Array(N * N), cut = new Uint8Array(N * N);
      for (let s0 = 0; s0 < N * N; s0++) { if (!ink[s0] || seen[s0]) continue; let h = 0, t = 0, hit = false; q[t++] = s0; seen[s0] = 1;
        while (h < t) { const p = q[h++], x = p % N; if (band[p]) hit = true;
          for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && ink[j] && !seen[j]) { seen[j] = 1; q[t++] = j; } }
        if (hit && t < 6000) for (let k = 0; k < t; k++) cut[q[k]] = 1; }   // (not the mouth itself: a big shape)
      const hole = grow(cut, 2); for (let p = 0; p < N * N; p++) if (((p / N) | 0) <= zy) hole[p] = 0;
      for (const [p, m] of inpaint(F, hole, new Uint8Array(N * N))) { const i = p * 4; F[i] = m[0]; F[i + 1] = m[1]; F[i + 2] = m[2]; }
      g.putImageData(id, 0, 0); } }
  // a twin in the same clothes: the talking frames are the twin's own (made from its picture exactly as for any plain-mouthed
  // Nibble), put on this Nibble wherever they change the twin's picture, and where this Nibble's own mouth was. Mapped through
  // this Nibble's half-twin picture, the twin's smile line and this Nibble's grin left doubled lines, ticks and hollow strokes
  // on every twin-faced Nibble (pink and green ghosts most: the nibble check, 24 Nov); plain-mouthed ones came out clean
  if (donorPure && transplant && !rig && !gum && !front && !wideFace && !loopBody && !self.__noTransplant) {
    const sub = fromKit(donorPure, ref, { blink:false }), Dp = data(donorPure); if (mb[2] <= mb[0]) mb = [N, N, 0, 0]; if (dbg) dbg.transplant = { loose:!!donor.loose };
    for (let k = 1; k < 10; k++) { if (!frames[k] || !sub.frames[k]) continue; const Sd = data(sub.frames[k]), g = frames[k].getContext('2d', { willReadFrequently:true }), id = g.getImageData(0, 0, N, N), o = id.data;
      for (let p = 0; p < N * N; p++) { const i = p * 4, tw = Math.abs(Sd[i + 3] - Dp[i + 3]) > 8 || dist(Sd, i, Dp, i) > 8, chg = Zd[p] && (pastedM[p] || tw || (donor.loose && dist(Dp, i, T0, i) > 24));   // (where the twin's frame changes its picture, and where its face was put in; a twin in other clothes: in the mouth area only, its face whole there (its line and this one's mouth doubled otherwise). Taking a same-clothes twin's whole mouth area cut its shirt and straps flat at the area's edge: geckos, 24 Nov)
        const mine = !pastedM[p] && (tCloth[p] || (tClothNear[p] && lum(T0, i) < 160) || (looseCloth && looseCloth[p]) || (eyeKeep && eyeKeep[p]));   // (this Nibble's own clothes or cloak there, which the twin may not wear: kept)
        if (!chg || mine) continue; const A = Sd; o[i] = A[i]; o[i + 1] = A[i + 1]; o[i + 2] = A[i + 2]; o[i + 3] = A[i + 3];   // (outside the mouth area: as made above)
        if ((Math.abs(A[i + 3] - T0[i + 3]) > 8 || dist(A, i, T0, i) > 8)) { const x = p % N, y = (p / N) | 0; if (x < mb[0]) mb[0] = x; if (y < mb[1]) mb[1] = y; if (x > mb[2]) mb[2] = x; if (y > mb[3]) mb[3] = y; } }
      g.putImageData(id, 0, 0); }
    for (const c of sub.frames) if (c && c.getContext && !frames.includes(c)) c.width = c.height = 0;
    if (mb[2] < mb[0]) mb = [0, 0, 0, 0]; }
  // (this Nibble's own worn piece under the chin, a loose twin's: drawn back last, over the twin's own talking frames too)
  if (frontCloth) { const DpF = DnW, frontNear = grow(frontCloth, 40); for (let k = 1; k < frames.length; k++) { if (!frames[k]) continue; const g = frames[k].getContext('2d', { willReadFrequently:true }), id2 = g.getImageData(0, 0, N, N), o = id2.data;
      for (let p = 0; p < N * N; p++) { if (!frontNear[p]) continue; const i = p * 4; if (T0[i + 3] < 200) continue;
        if (Z[p] && (!DpF || dist(o, i, DpF, i) > 40)) continue;   // (in the mouth area itself only where the frame shows the twin unchanged: never over the talking mouth's teeth)
        // (round it, only the twin's own clothes showing there: a colour the twin has at that spot and this Nibble doesn't)
        if (!frontCloth[p] && !(DpF && dist(o, i, DpF, i) < 40 && dist(o, i, T0, i) > 80 && o[i] > o[i + 1] * 1.4 && o[i] - o[i + 1] > 50 && !(T0[i] > T0[i + 1] * 1.4 && T0[i] - T0[i + 1] > 50))) continue;
        // (never over the talking mouth itself: its inside, teeth and lips where it reaches down to the chain)
        if (o[i] > o[i + 1] * 1.4 && o[i] - o[i + 1] > 50 && dist(o, i, T0, i) > 60 && (!DpF || dist(o, i, DpF, i) > 60)) continue;
        o[i] = T0[i]; o[i + 1] = T0[i + 1]; o[i + 2] = T0[i + 2]; o[i + 3] = T0[i + 3]; }
      g.putImageData(id2, 0, 0); } }
  // past this Nibble's own outline a talking frame may only draw a real piece of the mouth (a jaw dropping below the chin);
  // thin strokes and specks out there (a twin's or the kit's old jaw line a few pixels off, left on the background) go.
  // GEAUX's gecko, 30 Nov: three short lines hanging off the jaw in the wide mouths
  if (!self.__noOutStray && !loopBody && !wideFace) { let ns = 0; const zOut = grow(Zd, 60), t0op = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) t0op[p] = T0[p * 4 + 3] >= 40 ? 1 : 0; const near8 = grow(t0op, 8);   // (with a twin or without: the gecko kit's strap ends hung by Nibbles of either sort)
    for (let k = 1; k < frames.length; k++) { if (!frames[k] || !frames[k].getContext) continue; const g = frames[k].getContext('2d', { willReadFrequently:true }), id2 = g.getImageData(0, 0, N, N), o = id2.data, out = new Uint8Array(N * N);
      // (outside the twin's outline too, near the mouth: a happy gecko's own bigger jaw left its outline as strokes where its
      //  smiling twin's jaw is shorter)
      for (let p = 0; p < N * N; p++) if (DnW && zOut[p] && DnW[p * 4 + 3] < 40 && T0[p * 4 + 3] >= 40 && o[p * 4 + 3] >= 40 && dist(o, p * 4, T0, p * 4) > 60) out[p] = 1;   // (not this Nibble's own outline left as it is: a bear's cheek edge was cut flat)   // (only there: past the Nibble's own outline too it cut the bear kit's muzzle line where it drops below the chin, 30 Nov)
      // (what's thin out there: everything a 5 px brush can't reach from a solid part. A jaw drawn below the chin is solid
      //  with its outline on its edge and stays whole)
      if (!self.__noOutThin) // (whole thin pieces only: trimming the thin edges of a solid piece cut boxes into a surprised bear's own mouth, 30 Nov)
      { const lab = new Int32Array(N * N), q = new Int32Array(N * N);
        for (let s0 = 0; s0 < N * N; s0++) { if (!out[s0] || lab[s0]) continue; let h = 0, t = 0, deep = 0; q[t++] = s0; lab[s0] = 1;
          while (h < t) { const p = q[h++], x = p % N; if (!deep && x > 2 && x < N - 3) { let all = 1; for (const d of [-3, 3, -3 * N, 3 * N]) { const j = p + d; if (j < 0 || j >= N * N || !out[j]) all = 0; } if (all) deep = 1; }
            for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && out[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
          let ink = 0; for (let k2 = 0; k2 < t; k2++) if (lum(o, q[k2] * 4) < 300) ink++;   // (strokes: mostly ink; a light piece is a mouth's own fill)
          if (!deep && ink >= t * 0.5) for (let k2 = 0; k2 < t; k2++) { const i = q[k2] * 4; o[i] = DnW[i]; o[i + 1] = DnW[i + 1]; o[i + 2] = DnW[i + 2]; o[i + 3] = DnW[i + 3]; ns++; } } }
      // (and past this Nibble's own outline, only small pieces standing apart from the drawn face: a jaw drawn below the chin is
      //  joined to it and stays whole)
      if (!self.__noOutSmall) { const o2 = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (zOut[p] && T0[p * 4 + 3] < 40 && o[p * 4 + 3] >= 40) o2[p] = 1;
        const lab = new Int32Array(N * N), q = new Int32Array(N * N);
        for (let s0 = 0; s0 < N * N; s0++) { if (!o2[s0] || lab[s0]) continue; let h = 0, t = 0, touch = 0; q[t++] = s0; lab[s0] = 1;
          while (h < t) { const p = q[h++], x = p % N; for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) { if (j < 0 || j >= N * N) continue; if (!o2[j] && o[j * 4 + 3] >= 40) touch++; else if (o2[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } } }
          let ink = 0; for (let k2 = 0; k2 < t; k2++) if (lum(o, q[k2] * 4) < 300) ink++;
          if (t < 400 && touch < 6 && ink >= t * 0.5) for (let k2 = 0; k2 < t; k2++) { const i = q[k2] * 4; o[i] = T0[i]; o[i + 1] = T0[i + 1]; o[i + 2] = T0[i + 2]; o[i + 3] = T0[i + 3]; ns++; } } }
      // (thin pieces reaching well out past this Nibble's own outline: the gecko kit's strap and backpack edge, left as short
      //  strokes hanging off the jaw under it (GEAUX's 3854, 30 Nov). A jaw dropping a little below the chin is a band hugging
      //  the outline (within 8 px) and stays; one dropping further is solid and stays)
      if (!self.__noOutFar) { const o2 = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) if (zOut[p] && T0[p * 4 + 3] < 40 && o[p * 4 + 3] >= 10) o2[p] = 1;   // (their soft edges too, faint grey)
        const lab = new Int32Array(N * N), q = new Int32Array(N * N);
        for (let s0 = 0; s0 < N * N; s0++) { if (!o2[s0] || lab[s0]) continue; let h = 0, t = 0, far = 0, deep = 0; q[t++] = s0; lab[s0] = 1;
          while (h < t) { const p = q[h++], x = p % N; if (!near8[p]) far++;
            if (!deep && x > 2 && x < N - 3) { let all = 1; for (const d of [-3, 3, -3 * N, 3 * N]) { const j = p + d; if (j < 0 || j >= N * N || !o2[j]) all = 0; } if (all) deep = 1; }
            for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) if (j >= 0 && j < N * N && o2[j] && !lab[j]) { lab[j] = 1; q[t++] = j; } }
          if (!deep && t < 1500 && far >= 4) for (let k2 = 0; k2 < t; k2++) { const i = q[k2] * 4; o[i] = T0[i]; o[i + 1] = T0[i + 1]; o[i + 2] = T0[i + 2]; o[i + 3] = T0[i + 3]; ns++; } } }
        // (and hairs on a solid piece out there: what a 7 px brush can't cover, more than 8 px past the outline. The strap's
        //  strokes hang off the kit jaw's own dropped outline, which is solid enough to stay)
        if (!self.__noOutHair) { const keep = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) keep[p] = zOut[p] && T0[p * 4 + 3] < 40 && o[p * 4 + 3] >= 10 ? 1 : 0;
          const inv = new Uint8Array(N * N); for (let p = 0; p < N * N; p++) inv[p] = keep[p] ? 0 : 1;
          const er = grow(inv, 3); for (let p = 0; p < N * N; p++) er[p] = er[p] ? 0 : 1; const op = grow(er, 3);
          for (let p = 0; p < N * N; p++) if (keep[p] && !op[p] && !near8[p]) { const i = p * 4; o[i] = T0[i]; o[i + 1] = T0[i + 1]; o[i + 2] = T0[i + 2]; o[i + 3] = T0[i + 3]; ns++; } }
      // (bits of this Nibble's own outline left standing where the rest of its bigger jaw was wiped to the twin's look: thin
      //  pieces mostly ringed by the wiped background, GEAUX's open-mouthed gecko 3854, 30 Nov. A bear's cheek edge where its
      //  twin is narrower borders the face and the background past the outline instead, and stays)
      if (DnW && !self.__noOutLeft) { const rg = new Uint8Array(N * N), kept = new Uint8Array(N * N);
        for (let p = 0; p < N * N; p++) if (zOut[p] && DnW[p * 4 + 3] < 40 && T0[p * 4 + 3] >= 40) { rg[p] = 1; if (o[p * 4 + 3] >= 40 && dist(o, p * 4, T0, p * 4) <= 60) kept[p] = 1; }
        const lab = new Int32Array(N * N), q = new Int32Array(N * N);
        for (let s0 = 0; s0 < N * N; s0++) { if (!kept[s0] || lab[s0]) continue; let h = 0, t = 0, deep = 0, wiped = 0, edge = 0; q[t++] = s0; lab[s0] = 1;
          while (h < t) { const p = q[h++], x = p % N;
            if (!deep && x > 4 && x < N - 5) { let all = 1; for (const d of [-5, 5, -5 * N, 5 * N]) { const j = p + d; if (j < 0 || j >= N * N || !kept[j]) all = 0; } if (all) deep = 1; }   // (an outline left over is up to 9 px thick: only wider than 11 px counts as solid here)
            for (const j of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) { if (j < 0 || j >= N * N) continue;
              if (kept[j]) { if (!lab[j]) { lab[j] = 1; q[t++] = j; } continue; } edge++; if (rg[j] && o[j * 4 + 3] < 40) wiped++; } }
          if (!deep && t < 1500 && edge && wiped >= edge * 0.4) for (let k2 = 0; k2 < t; k2++) { const i = q[k2] * 4; o[i] = DnW[i]; o[i + 1] = DnW[i + 1]; o[i + 2] = DnW[i + 2]; o[i + 3] = DnW[i + 3]; ns++; } } }
      g.putImageData(id2, 0, 0); }
    if (dbg) dbg.outStray = ns; }
  const fm = cv(), fg = fm.getContext('2d'), fid = fg.createImageData(N, N);
  for (let p = 0; p < N * N; p++) fid.data[p * 4 + 3] = Math.round(faceMask[p] * 255);
  fg.putImageData(fid, 0, 0);
  return { frames, eyes, mouthBox:mb, eyeBox:eb, faceMask:fm };
}
