// Save a Nibble's talking frames at full size, as the app makes them (for looking at a flaw up close).
//   node tools/test/dumpframes.mjs <id> <frames, e.g. 1,3,9> <out dir>     (ROOT, FLAGS as nibcheck.mjs)
// Writes <out>/<id>_<k>.png for each frame and <out>/<id>_base.png (the Nibble's own picture as the app draws it).
// With EYES=1 each blink layer is saved too, drawn over the Nibble's picture (<id>_e1..e4.png).
// With DBG=1 the kit engine's debug object (window.__kdbg) is printed as JSON, and its pixel classes per frame saved as
// <id>_cls<k>.png (red: the kit's colour mapped, green: this Nibble's own kept, blue: filled, yellow: a substitute colour).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const S = '/tmp/claude-0/-home-claude/983647b0-485b-5cec-a0d0-3276a7c1b795/scratchpad', ROOT = process.env.ROOT || '/home/claude/nibbles-filter';
process.env.ROOT = ROOT; const { serve } = await import('./serve2.mjs');
const picFile = n => fs.existsSync(`${S}/research/full/${n}.png`) ? [`${S}/research/full/${n}.png`, 'image/png'] : fs.existsSync(`${S}/research/fullw/${n}.webp`) ? [`${S}/research/fullw/${n}.webp`, 'image/webp'] : null;
const [id, fr, out] = [+process.argv[2], process.argv[3].split(',').map(Number), process.argv[4]]; fs.mkdirSync(out, { recursive:true });
const b = await chromium.launch(), pg = await b.newPage(); await serve(pg); await pg.route(/supabase|jsdelivr|googleapis/, r => r.fulfill({ json:[] }));
await pg.route('https://d24r2edyfve7yo.cloudfront.net/**', r => { const m = r.request().url().match(/(\d+)\.png/), f = m && picFile(m[1]); if (f) r.fulfill({ path:f[0], contentType:f[1], headers:{ 'access-control-allow-origin':'*' } }); else r.abort(); });
await pg.goto('http://127.0.0.1:8765/beta/index.html'); await pg.waitForFunction(() => window.__nf && window.__nf.ready, null, { timeout:120000 });
if (process.env.FLAGS) await pg.evaluate(f => { for (const k of f.split(',')) window[k] = true; }, process.env.FLAGS);
const res = await pg.evaluate(async ({ id, fr, dbg, eyesToo }) => { const nf = window.__nf; if (dbg) window.__kdbg = {}; await nf.prepare(id); const NB = nf.NIBBLES[id], L = NB.layout || {}, N = 1000, mb = L.mb;
  const load = async u => { const im = new Image(); im.src = u; await im.decode(); return im; };
  const base = await load(nf.artOf(id, 'base')); const o = {};
  const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); return [c, g]; };
  for (const k of fr) { const [c, g] = sheet(); let m = null; try { m = await load(nf.artOf(id, 'm' + k)); } catch (e) {}
    if (!mb) g.drawImage(m || base, 0, 0, N, N); else { g.drawImage(base, 0, 0, N, N); if (m) { g.clearRect(mb[0], mb[1], m.width, m.height); g.fillStyle = '#fff'; g.fillRect(mb[0], mb[1], m.width, m.height); g.drawImage(m, mb[0], mb[1]); } }
    o[k] = c.toDataURL(); }
  { const [c, g] = sheet(); g.drawImage(base, 0, 0, N, N); o.base = c.toDataURL(); }
  // the blink: each eye layer drawn over the shut mouth, as the app draws it (EYES=1)
  if (eyesToo) { const eb = L.eb; for (const k of [1, 2, 3, 4]) { let e = null; try { e = await load(nf.artOf(id, 'e' + k)); } catch (err) {} if (!e || e.naturalWidth < 2) continue;
      const [c, g] = sheet(); g.drawImage(base, 0, 0, N, N); if (eb && eb[2] > eb[0]) g.drawImage(e, eb[0], eb[1]); else g.drawImage(e, 0, 0, N, N); o['e' + k] = c.toDataURL(); } }
  if (dbg && window.__kdbg && window.__kdbg.cls) for (const [k, c0] of Object.entries(window.__kdbg.cls)) { if (!c0) continue; const n = Math.round(Math.sqrt(c0.length)), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), P = [[0, 0, 0], [255, 0, 0], [0, 200, 0], [0, 0, 255], [255, 200, 0]];
    for (let p = 0; p < c0.length; p++) { const v = P[c0[p]] || [255, 255, 255]; im.data.set([...v, 255], p * 4); } g.putImageData(im, 0, 0); o['cls' + k] = c.toDataURL(); }
  let d = null; if (dbg) { const keep = {}; for (const [k, v] of Object.entries(window.__kdbg || {})) if (!ArrayBuffer.isView(v) && !(Array.isArray(v) && v.length && ArrayBuffer.isView(v[0]))) keep[k] = v; d = JSON.stringify(keep); }
  return { o, d, twin:NB.twin, loose:NB.twinLoose }; }, { id, fr, dbg:!!process.env.DBG, eyesToo:!!process.env.EYES });
for (const [k, u] of Object.entries(res.o)) fs.writeFileSync(`${out}/${id}_${k}.png`, Buffer.from(u.split(',')[1], 'base64'));
console.log(JSON.stringify({ twin:res.twin, loose:res.loose }));
if (res.d) console.log(res.d);
await b.close();
