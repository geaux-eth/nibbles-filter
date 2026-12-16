// the face a Nibble rests on while the camera sees a face, against its own NFT picture: mean colour difference over the
// face's middle band (eyes down to the chin), per Nibble. Usage: ROOT=<repo> PAGE=index.html node restcheck.mjs <ids> <out.json>
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const S = process.env.PICS_DIR || '/tmp/claude-0/-home-claude/983647b0-485b-5cec-a0d0-3276a7c1b795/scratchpad';
const { serve } = await import('/home/claude/nibbles-filter/tools/test/serve2.mjs');
const ids = process.argv[2].split(',').map(Number), out = {};
const b = await chromium.launch(), pg = await b.newPage(); await serve(pg); await pg.route(/supabase|jsdelivr|googleapis/, r => r.fulfill({ json:[] }));
await pg.route('https://d24r2edyfve7yo.cloudfront.net/**', r => { const m = r.request().url().match(/(\d+)\.png/), f = m && `${S}/research/full/${m[1]}.png`; if (f && fs.existsSync(f)) r.fulfill({ path:f, contentType:'image/png', headers:{ 'access-control-allow-origin':'*' } }); else r.abort(); });
await pg.goto('http://127.0.0.1:8765/' + (process.env.PAGE || 'index.html')); await pg.waitForFunction(() => window.__nf && window.__nf.fetchNibble, null, { timeout:180000 });
for (const id of ids) {
  try {
    out[id] = await pg.evaluate(async id => { const nf = window.__nf; if (nf.prepare) await nf.prepare(id); const { art } = await nf.fetchNibble(id);
      const k = nf.liveRest ? nf.liveRest(id) : 0, N = 400;
      const px = im => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
      const a = px(art.mouths[0]), r = px(art.mouths[k]); let d = 0, n = 0;
      for (let i = 0; i < N * N; i++) { if (a[i * 4 + 3] < 128) continue; d += Math.abs(a[i * 4] - r[i * 4]) + Math.abs(a[i * 4 + 1] - r[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - r[i * 4 + 2]); n++; }
      return { rest:k, diff:+(d / n / 3).toFixed(2) }; }, id);
  } catch (e) { out[id] = { err:String(e).slice(0, 120) }; }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out)); console.log(JSON.stringify(out)); await b.close();
