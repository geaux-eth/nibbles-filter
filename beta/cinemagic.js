// Cinemagic! — the Nibble trailer maker (cinemagic/index.html: the filter page with data-app="cinemagic").
// It borrows the page's Nibbles (art, drawn faces, lip sync) through the api handed to init(), and makes its own scenes.
// First style: the WALK-OUT, a wrestling-style entrance (lights down, the Nibble walks out through the crowd, a line,
// the name slams in, a pose, the end card). Everything is drawn from the scene clock, so the preview and the saved video
// are the same frame for frame, whatever the phone's frame rate.
let A = null;   // the page's api
export let on = false;

// ---------------------------------------------------------------------------------------------------------------------
// What a Nibble's character brings by default (the member can change all of it). Heights: the official character sheets.
const KIND = {
  Wolf:    { ring:'THE BIG BAD', from:'THE DEEP WOODS', height:'3½ HEADS', title:'ERRAND RUNNER', line:"I'll huff and I'll puff!" },
  Raccoon: { ring:'THE BANDIT', from:'THE VILLAGE ROOFTOPS', height:'2¾ HEADS', title:'EX-BANDIT', line:"What's yours is mine!" },
  Gnome:   { ring:'THE YOINKER', from:'THE FOREST FLOOR', height:'2 HEADS', title:'FOREST MISCHIEF', line:'Yoink!' },
  Ghost:   { ring:'THE PHANTOM', from:'BEYOND THE GRAVE', height:'2¼ HEADS', title:'ONCE HUMAN', line:'Boo-yah!' },
  Gecko:   { ring:'MISTER BUSINESS', from:'THE MERCHANT ROAD', height:'3⅔ HEADS', title:'TRAVELING MERCHANT', line:'Business is business.' },
  Cock:    { ring:'THE MAYOR', from:'CITY HALL', height:'3½ HEADS', title:'RETIRED FIGHTER', line:'Cock-a-doodle-DOOM!' },
  Beaver:  { ring:'THE BUILDER', from:'THE RIVER DAM', height:'3⅓ HEADS', title:'HARDWORKING BEAVER', line:'Dam right!' },
  Bear:    { ring:'THE HONEY BEAR', from:'THE HONEY HILLS', height:'3⅓ HEADS', title:'BULLY STOPPER', line:'Unbearable!' },
};
const ARENAS = [   // the page's own backdrops (bg/<file>.webp); the Cockfight Club entrance is the walk-out door
  ['cleeroy_ent', 'Cockfight Club'], ['cleeroy', 'Club Ring'], ['canyon', 'Canyon'], ['desert', 'Desert'], ['woods', 'Woods'],
  ['mountain', 'Mountain'], ['harvest', 'Harvest'], ['meadow', 'Meadow'], ['apartment', 'Apartment'],
];
const THEMES = { gold:['#ffd23f', '#ff8a1f'], red:['#ff3b4e', '#ffb000'], blue:['#3fc8ff', '#a46bff'], green:['#8ee26b', '#ffd23f'] };
const VOICES = [['am_michael', 'Big Mike'], ['am_fenrir', 'Fenrir'], ['bm_george', 'Sir George'], ['am_puck', 'Puck'], ['af_heart', 'Heart'], ['af_bella', 'Bella']];
const SHAPES = { Vertical:[720, 1280], Wide:[1280, 720], Square:[1080, 1080] };

const CM = {
  id:null, kind:'Cock', ring:'', from:'', line:'', arena:'cleeroy_ent', theme:'gold', shape:'Vertical',
  voice:'free', voiceId:'am_michael', voiceBuf:null, voiceKey:'', cues:null,
  playing:false, t0:0, rec:null, music:null, imgs:{}, tl:null, poster:10.2,
};
window.__cm = CM;   // (tests)

// ---------------------------------------------------------------------------------------------------------------------
// The timeline: when each beat starts (seconds). The line's length decides how long the taunt runs.
function timeline() {
  const vd = CM.voiceBuf ? CM.voiceBuf.duration : 0;
  const taunt = Math.min(6.5, Math.max(4.2, vd + 1.0));
  const T = { hit:2.2, lit:4.0, bill:5.2, billEnd:8.8, taunt:9.0 };
  T.slam = T.taunt + taunt; T.pose = T.slam + 4.4; T.end = T.pose + 3.4; T.dur = T.end + 4.0;
  T.voiceAt = T.taunt + 0.45;
  return T;
}
const BPM = 140, BEAT = 60 / BPM;

// a small seeded random, so the sparks and the crowd are the same in the preview and the video
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const easeIO = x => { x = clamp(x, 0, 1); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

// ---------------------------------------------------------------------------------------------------------------------
// Screens
const CSS = `
html[data-app=cinemagic] body{background:#0d0b14;color:#fff}
#cmDev{flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;max-width:560px;width:100%;margin:0 auto;padding:max(10px,env(safe-area-inset-top)) 12px max(10px,env(safe-area-inset-bottom));overflow:hidden}
.cm-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cm-logo{margin:0;line-height:0}.cm-logo img{height:56px;width:auto;display:block}
.cm-credit{font:800 10px/1.2 var(--body);color:#bdb6d6;text-align:right}.cm-credit b{color:#ffd23f}
html.in-nt .cm-head{display:none}
.cm-screen{position:relative;flex:0 1 auto;min-height:140px;display:flex;align-items:center;justify-content:center;background:#000;border:3px solid #2b2540;border-radius:18px;overflow:hidden}
.cm-screen canvas{display:block;max-width:100%;max-height:100%}
.cm-screen .toast{color:var(--ink)}
.cm-play{position:absolute;inset:0;margin:auto;width:74px;height:74px;border-radius:50%;border:3px solid #fff;background:rgba(0,0,0,.45);color:#fff;font-size:30px;display:flex;align-items:center;justify-content:center;cursor:pointer}
.cm-play[hidden]{display:none}
.cm-busy{position:absolute;left:10px;right:10px;bottom:10px;background:rgba(0,0,0,.7);border-radius:10px;padding:6px 10px;font:700 12px/1.3 var(--body);text-align:center}
.cm-busy[hidden]{display:none}
.cm-styles{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:none}
.cm-styles::-webkit-scrollbar{display:none}
.cm-chip{flex:none;border:2px solid #3a3357;background:#1a1626;color:#fff;border-radius:999px;padding:6px 12px;font:400 15px/1 var(--display);letter-spacing:.5px;cursor:pointer;white-space:nowrap}
.cm-chip.on{background:#ffd23f;border-color:#ffd23f;color:#161616}
.cm-chip[disabled]{opacity:.45;cursor:default}
.cm-chip small{font:700 10px var(--body);margin-left:4px;opacity:.8}
.cm-form{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding-bottom:4px}
.cm-row{background:#17131f;border:2px solid #2b2540;border-radius:14px;padding:9px 11px;display:flex;flex-direction:column;gap:6px}
.cm-row > label,.cm-lbl{font:400 13px/1 var(--display);letter-spacing:.6px;color:#ffd23f}
.cm-row input[type=text]{width:100%;background:#0d0b14;border:2px solid #3a3357;border-radius:10px;color:#fff;padding:8px 10px;font:700 16px var(--body)}
.cm-nib{display:flex;align-items:center;gap:10px}
.cm-nib button.face{width:58px;height:58px;border-radius:14px;border:2.5px solid #ffd23f;background:#222 center/cover no-repeat;cursor:pointer;flex:none}
.cm-nib .who{font:800 15px/1.25 var(--body)}.cm-nib .who small{display:block;font-weight:600;color:#bdb6d6;font-size:12px}
.cm-seg{display:flex;flex-wrap:wrap;gap:6px}
.cm-seg button{border:2px solid #3a3357;background:#0d0b14;color:#fff;border-radius:10px;padding:6px 10px;font:700 13px var(--body);cursor:pointer}
.cm-seg button.on{border-color:#ffd23f;background:#ffd23f;color:#161616}
.cm-note{font:600 12px/1.35 var(--body);color:#bdb6d6;margin:0}
.cm-bar{display:flex;gap:8px;flex:none}
.cm-btn{flex:1;border:3px solid #000;border-radius:14px;padding:12px 10px;font:400 18px/1 var(--display);letter-spacing:.8px;cursor:pointer;box-shadow:0 4px 0 #000}
.cm-btn.ghost{background:#1a1626;color:#fff;border-color:#3a3357;box-shadow:none}
.cm-btn.go{background:#df3a4e;color:#fff}
.cm-btn[disabled]{opacity:.5}
@media (orientation:landscape) and (min-width:760px){
  #cmDev{max-width:1100px;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(300px,1fr);grid-template-rows:auto auto 1fr auto;column-gap:14px}
  .cm-head{grid-column:2}.cm-screen{grid-column:1;grid-row:1 / 5;min-height:0;height:100%}
  .cm-styles{grid-column:2}.cm-form{grid-column:2}.cm-bar{grid-column:2}
}`;

function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));

let cv = null, cx = null, nibC = null, nibX = null, LOGO = null;

export function init(api) {
  A = api; CM.offerClip = (b, t, n) => A.offerClip(b, t, n);   // (tests)
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent:CSS }));
  const root = A.$('cmDev'); root.hidden = false;
  root.innerHTML = `
    <div class="cm-head"><h1 class="cm-logo"><img src="cinemagic_logo.webp" alt="Cinemagic!" width="168" height="56"></h1><div class="cm-credit">Nibble trailers<br>BUILT by <b>GEAUX</b></div></div>
    <div class="cm-screen" id="cmScreen"><canvas id="cmCanvas"></canvas>
      <button class="cm-play" id="cmPlay" type="button" aria-label="Play the preview">▶</button><div class="cm-busy" id="cmBusy" hidden></div></div>
    <div class="cm-styles" id="cmStyles">
      <button class="cm-chip on" type="button">WALK-OUT</button>
      <button class="cm-chip" type="button" disabled>GAME<small>soon</small></button>
      <button class="cm-chip" type="button" disabled>PRODUCT DROP<small>soon</small></button>
      <button class="cm-chip" type="button" disabled>STORY<small>soon</small></button>
    </div>
    <div class="cm-form" id="cmForm">
      <div class="cm-row"><span class="cm-lbl">YOUR NIBBLE</span><div class="cm-nib"><button class="face" id="cmFace" type="button" aria-label="Choose your Nibble"></button><div class="who" id="cmWho">Loading…</div></div></div>
      <div class="cm-row"><label for="cmRing">RING NAME</label><input type="text" id="cmRing" maxlength="22" autocomplete="off"></div>
      <div class="cm-row"><label for="cmFrom">HAILING FROM</label><input type="text" id="cmFrom" maxlength="28" autocomplete="off"></div>
      <div class="cm-row"><label for="cmLine">CATCHPHRASE</label><input type="text" id="cmLine" maxlength="60" autocomplete="off">
        <div class="cm-seg" id="cmVoice"><button type="button" data-v="free" class="on">Free voice</button><button type="button" data-v="mine">Record mine</button><button type="button" data-v="none">No voice</button></div>
        <div class="cm-seg" id="cmVoices"></div>
        <p class="cm-note" id="cmVoiceNote">A free voice reads the catchphrase, on this phone.</p></div>
      <div class="cm-row"><span class="cm-lbl">ARENA</span><div class="cm-seg" id="cmArena"></div></div>
      <div class="cm-row"><span class="cm-lbl">LIGHTS</span><div class="cm-seg" id="cmTheme"></div></div>
      <div class="cm-row"><span class="cm-lbl">SHAPE</span><div class="cm-seg" id="cmShape"></div></div>
    </div>
    <div class="cm-bar"><button class="cm-btn ghost" id="cmPrev" type="button">▶ PREVIEW</button><button class="cm-btn go" id="cmMake" type="button">● MAKE VIDEO</button></div>`;
  const toast = A.$('toast'); if (toast) A.$('cmScreen').appendChild(toast);
  cv = A.$('cmCanvas'); cx = cv.getContext('2d');
  LOGO = new Image(); LOGO.onload = () => poster(); LOGO.src = 'cinemagic_logo.webp';
  nibC = document.createElement('canvas'); nibX = nibC.getContext('2d');
  segs('cmArena', ARENAS, CM.arena, v => { CM.arena = v; loadImg(v); poster(); });
  segs('cmTheme', Object.keys(THEMES).map(k => [k, k[0].toUpperCase() + k.slice(1)]), CM.theme, v => { CM.theme = v; poster(); });
  segs('cmShape', Object.keys(SHAPES).map(k => [k, { Vertical:'9:16', Wide:'16:9', Square:'1:1' }[k]]), CM.shape, v => { CM.shape = v; size(); poster(); });
  segs('cmVoices', VOICES, CM.voiceId, v => { CM.voiceId = v; CM.voiceBuf = null; CM.voiceKey = ''; });
  A.$('cmVoice').onclick = e => { const b = e.target.closest('button'); if (!b) return; voiceMode(b.dataset.v); };
  for (const [k, f] of [['cmRing', 'ring'], ['cmFrom', 'from'], ['cmLine', 'line']]) A.$(k).oninput = e => { CM[f] = e.target.value; if (f === 'line' && CM.voice === 'free') { CM.voiceBuf = null; CM.voiceKey = ''; } poster(); };
  A.$('cmFace').onclick = () => { if (CM.playing || CM.rec) return; A.collection(id => pick(id), CM.id); };
  A.$('cmPlay').onclick = A.$('cmPrev').onclick = () => (CM.playing ? stop() : play(false));
  A.$('cmMake').onclick = () => { if (!CM.rec) play(true); };
  addEventListener('resize', fit); new ResizeObserver(fit).observe(A.$('cmScreen'));
  size(); loadImg(CM.arena);
  const mine = A.mine(); pick(mine && mine.length ? +mine[0] : 8212);
  // (Nibble This may say who the member is a moment after load: their first Nibble then, unless they already chose)
  let n = 0; const iv = setInterval(() => { const m = A.mine(); if (m && m.length && !CM.chosen && CM.id !== +m[0]) pick(+m[0]); if (++n > 20 || CM.chosen) clearInterval(iv); }, 500);
  // inside Nibble This: the main button goes in its own bar (tools.md: actions)
  if (A.IN_NT) { const NT = 'https://www.nibblethis.wtf';
    parent.postMessage({ type:'nibbles-plugin:actions', actions:[{ id:'make', label:'Make video', icon:'camera', primary:true }] }, NT);
    addEventListener('message', e => { if (e.origin === NT && e.data && e.data.type === 'nibbles-plugin:action' && e.data.id === 'make' && !CM.rec && !CM.playing) play(true); }); }
  CM.pick = id => pick(id); CM.setShape = v => { CM.shape = v; size(); poster(); };   // (tests)
  on = true;
}
function segs(id, items, cur, onPick) {
  const box = A.$(id); box.innerHTML = items.map(([v, n]) => `<button type="button" data-v="${esc(v)}"${v === cur ? ' class="on"' : ''}>${esc(n)}</button>`).join('');
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); onPick(b.dataset.v); };
}
function voiceMode(v) {
  CM.voice = v; CM.voiceBuf = null; CM.voiceKey = ''; CM.cues = null;
  A.$('cmVoice').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === v));
  A.$('cmVoices').hidden = v !== 'free';
  A.$('cmVoiceNote').textContent = v === 'free' ? 'A free voice reads the catchphrase, on this phone.' : v === 'mine' ? 'Tap Preview or Make video and you\'ll record it first (up to 5 seconds).' : 'The crowd does the talking.';
}
async function pick(id, mark = true) {
  if (mark && CM.id != null) CM.chosen = true;
  CM.id = id; A.$('cmWho').innerHTML = `${esc(A.nibbleName(id))}<small>Loading…</small>`;
  A.$('cmFace').style.backgroundImage = `url(thumbs/${id}.webp)`;
  try { if (!(await A.prepare(id))) { A.$('cmWho').innerHTML = `${esc(A.nibbleName(id))}<small>This one isn't ready yet. Pick another.</small>`; return; } await A.loadNibble(id); } catch (e) { console.warn(e); }
  let kind = 'Cock'; try { const t = await A.traitsOf(id); if (t && t.a && KIND[t.a.Character]) kind = t.a.Character; } catch (e) {}
  const d = KIND[CM.kind], k = KIND[kind];
  // (the defaults follow the Nibble; anything the member typed stays)
  if (!CM.ring || CM.ring === d.ring) CM.ring = k.ring;
  if (!CM.from || CM.from === d.from) CM.from = k.from;
  if (!CM.line || CM.line === d.line) { CM.line = k.line; CM.voiceBuf = null; CM.voiceKey = ''; }
  CM.kind = kind; A.$('cmRing').value = CM.ring; A.$('cmFrom').value = CM.from; A.$('cmLine').value = CM.line;
  A.$('cmWho').innerHTML = `${esc(A.nibbleName(id))}<small>${esc(k.title.toLowerCase())} · tap to change</small>`;
  poster();
}

// canvas size: the video's own size; shown fitted in the screen
function size() { const [w, h] = SHAPES[CM.shape]; cv.width = w; cv.height = h; nibC.width = w; nibC.height = h; fit(); }
function fit() {
  const s = A.$('cmScreen'); if (!s) return;
  const land = matchMedia('(orientation:landscape) and (min-width:760px)').matches;
  const aw = s.parentElement.clientWidth - (land ? 0 : 24), ah = land ? s.clientHeight - 6 : Math.max(160, innerHeight * 0.46);
  const r = cv.width / cv.height; let w = Math.min(aw, ah * r), h = w / r;
  cv.style.width = Math.floor(w) + 'px'; cv.style.height = Math.floor(h) + 'px';
  if (!land) s.style.height = Math.floor(h + 6) + 'px';
}
function loadImg(name) {
  if (CM.imgs[name]) return CM.imgs[name];
  const i = new Image(); i.onload = () => poster(); i.src = A.bgURL(name); return CM.imgs[name] = i;
}

// ---------------------------------------------------------------------------------------------------------------------
// Sound. The music and the crowd are made here (until the recorded tracks arrive); the hits use the page's own sounds.
async function makeMusic(T) {
  const sr = 44100, len = Math.ceil((T.dur - T.hit + 0.5) * sr), oc = new OfflineAudioContext(2, len, sr);
  const out = oc.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.connect(oc.destination);
  const master = oc.createGain(); master.gain.value = 0.8; master.connect(out);
  const noiseB = oc.createBuffer(1, sr, sr); { const d = noiseB.getChannelData(0); const r = rng(7); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
  const at = s => s - T.hit;   // (scene time to music time: the music starts on the hit)
  const kick = t => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(master); o.start(t); o.stop(t + 0.32); };
  const noise = (t, d, f, q, v, type = 'bandpass') => { const s = oc.createBufferSource(), b = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noiseB; b.type = type; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(b).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02); };
  const snare = t => { noise(t, 0.22, 1800, 0.7, 0.55); const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 190; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(master); o.start(t); o.stop(t + 0.14); };
  const hat = (t, v = 0.12) => noise(t, 0.05, 9000, 1.2, v, 'highpass');
  const crash = (t, v = 0.5) => noise(t, 1.8, 6500, 0.4, v, 'highpass');
  const dist = oc.createWaveShaper(); { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * 6); } dist.curve = c; }
  const amp = oc.createBiquadFilter(); amp.type = 'lowpass'; amp.frequency.value = 2600; const gG = oc.createGain(); gG.gain.value = 0.16; dist.connect(amp).connect(gG).connect(master);
  const chord = (t, d, root) => { for (const m of [1, 1.5, 2]) for (const det of [-6, 6]) { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'sawtooth'; o.frequency.value = root * m; o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01); g.gain.setValueAtTime(0.5, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(dist); o.start(t); o.stop(t + d + 0.02); } };
  const bass = (t, d, f) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'square'; o.frequency.value = f; const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.01, t + d); o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + d + 0.02); };
  const boom = t => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.4); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6); o.connect(g).connect(master); o.start(t); o.stop(t + 1.7); crash(t, 0.7); };
  const E = 82.41, G = 98, Aa = 110, D = 73.42;
  const riff = [E, E, G, Aa, E, E, D, E];
  const end = at(T.dur) + 0.2, slam = at(T.slam), pose = at(T.pose), endc = at(T.end);
  boom(0); chord(0, BEAT * 4, E);
  for (let b = 4, i = 0; b * BEAT < end; b++, i++) {
    const t = b * BEAT; if (t > end) break;
    const quietTaunt = t >= at(T.taunt) && t < slam - BEAT * 4;   // (the line is heard: drums only, softer)
    const build = t >= slam - BEAT * 4 && t < slam;
    if (t >= endc + BEAT * 4) { if (b % 4 === 0) chord(t, BEAT * 4, E); continue; }   // (the end card: the last chord rings)
    if (build) { snare(t); snare(t + BEAT / 2); if (b === Math.round(slam / BEAT) - 1) { snare(t + BEAT / 4); snare(t + BEAT * 3 / 4); } continue; }
    if (b % 2 === 0) kick(t); else snare(t);
    if (!quietTaunt) { hat(t); hat(t + BEAT / 2, 0.08); }
    if (!quietTaunt && b % 2 === 0) { const r = riff[(b >> 1) % riff.length]; chord(t, BEAT * 1.9, r); bass(t, BEAT * 0.9, r / 2); bass(t + BEAT, BEAT * 0.9, r / 2); }
    if (quietTaunt && b % 4 === 0) bass(t, BEAT * 3.5, E / 2);
  }
  boom(slam); chord(slam, BEAT * 4, E); boom(pose); crash(endc, 0.4);
  // a rising whoosh into the name
  { const s = oc.createBufferSource(), b = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noiseB; s.loop = true; b.type = 'bandpass'; b.Q.value = 3;
    const t0 = slam - BEAT * 4; b.frequency.setValueAtTime(300, t0); b.frequency.exponentialRampToValueAtTime(6000, slam); g.gain.setValueAtTime(0.001, t0); g.gain.exponentialRampToValueAtTime(0.35, slam - 0.02); g.gain.setValueAtTime(0, slam);
    s.connect(b).connect(g).connect(master); s.start(t0); s.stop(slam + 0.05); }
  return oc.startRendering();
}
// the crowd: filtered noise that swells on the hit, the name and the pose
async function makeCrowd(T) {
  const sr = 22050, len = Math.ceil(T.dur * sr), oc = new OfflineAudioContext(2, len, sr);
  const noiseB = oc.createBuffer(2, sr * 2, sr); for (let c = 0; c < 2; c++) { const d = noiseB.getChannelData(c); const r = rng(11 + c); let p = 0; for (let i = 0; i < d.length; i++) { p = p * 0.6 + (r() * 2 - 1) * 0.4; d[i] = p; } }
  const g = oc.createGain(); g.connect(oc.destination);
  for (const [f, q] of [[600, 0.8], [1400, 1.1], [2600, 1.4]]) { const s = oc.createBufferSource(), b = oc.createBiquadFilter(); s.buffer = noiseB; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(0, f / 3000); }
  const lv = [[0, .12], [1.8, .16], [T.hit, .16], [T.hit + .15, .9], [T.hit + 2, .55], [T.taunt, .3], [T.voiceAt, .14], [T.slam - .3, .3], [T.slam + .1, 1], [T.slam + 2.5, .6], [T.pose, .95], [T.end, .7], [T.dur, .25]];
  g.gain.setValueAtTime(lv[0][1], 0); for (const [t, v] of lv.slice(1)) g.gain.linearRampToValueAtTime(v * 0.55, t);
  return oc.startRendering();
}
// the catchphrase: the free voice (Kokoro, in the browser), the member's own recording, or none
let tts = null;
async function freeVoice(text, voice) {
  if (window.__cmTestVoice) return window.__cmTestVoice(text, voice);   // (tests: this workspace can't reach the voice model)
  busy('Getting the free voice ready (first time only, about 90 MB)…');
  if (!tts) {
    const { KokoroTTS } = await import(new URL('models/kokoro/kokoro.web.js', document.baseURI).href);   // (kokoro-js 1.2.1's own web build, Apache-2.0; the model and voices come from Hugging Face)
    tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype:'q8', device:'wasm',
      progress_callback:p => { if (p && p.status === 'progress' && p.total > 5e6) busy(`Getting the free voice ready: ${Math.round(p.progress || 0)}%`); } });
  }
  busy('The voice is reading your line…');
  const a = await tts.generate(text, { voice }), ac = A.audioCtx(), b = ac.createBuffer(1, a.audio.length, a.sampling_rate); b.copyToChannel(a.audio, 0); return b;
}
async function recordMine() {
  const ac = A.audioCtx(); busy('Say your catchphrase when the count hits GO (5 seconds)…');
  const st = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true } });
  for (const n of ['3', '2', '1']) { busy(`Get ready… ${n}`); await new Promise(r => setTimeout(r, 650)); }
  const chunks = [], mr = new MediaRecorder(st); mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => mr.onstop = r); mr.start(); busy('GO! Say it now…');
  await new Promise(r => setTimeout(r, 5000)); mr.stop(); await done; st.getTracks().forEach(t => t.stop());
  const ab = await new Blob(chunks, { type:mr.mimeType }).arrayBuffer();
  const b = await new Promise((res, rej) => ac.decodeAudioData(ab, res, rej));
  return trim(b);
}
// cut the quiet off both ends of a recording
function trim(b) {
  const d = b.getChannelData(0), win = Math.floor(b.sampleRate * 0.02); let a = 0, e = d.length;
  const loud = i => { let s = 0; for (let k = i; k < Math.min(d.length, i + win); k++) s += d[k] * d[k]; return Math.sqrt(s / win) > 0.02; };
  while (a < d.length && !loud(a)) a += win; while (e > a && !loud(e - win)) e -= win;
  a = Math.max(0, a - win * 4); e = Math.min(d.length, e + win * 6); if (e - a < win * 5) return b;
  const ac = A.audioCtx(), o = ac.createBuffer(b.numberOfChannels, e - a, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) o.copyToChannel(b.getChannelData(c).subarray(a, e), c); return o;
}
async function getVoice() {
  if (CM.voice === 'none' || !CM.line.trim()) { CM.voiceBuf = null; CM.cues = null; return; }
  const key = CM.voice + '|' + CM.voiceId + '|' + CM.line;
  if (CM.voiceBuf && (CM.voice === 'mine' ? CM.voiceKey.startsWith('mine') : CM.voiceKey === key)) return;
  CM.voiceBuf = CM.voice === 'mine' ? await recordMine() : await freeVoice(CM.line.trim(), CM.voiceId);
  CM.voiceKey = CM.voice === 'mine' ? 'mine' : key;
  busy('Matching the mouth to the words…'); CM.cues = await A.vmLipSync(CM.voiceBuf);
}

// ---------------------------------------------------------------------------------------------------------------------
// Playing and recording
function busy(msg) { const b = A.$('cmBusy'); if (!b) return; b.hidden = !msg; b.textContent = msg || ''; }
let snd = [];
// iPhone: the ring/silent switch mutes web sound unless the page says it's playing media. Done during the tap, before any
// waiting: the audio session set to playback, and a silent clip started on a real <audio> element (older iPhones)
const SILENT = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADgAABm0ALCwsLCwsLDw8PDw8PDxNTU1NTU1NXV1dXV1dXW1tbW1tbW19fX19fX19jo6Ojo6Ojp6enp6enp6erq6urq6urr6+vr6+vr7Pz8/Pz8/P39/f39/f3+/v7+/v7+//////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDaQAAAAAAAAZtL+ircQAAAAAAAAAAAAAAAAD/80DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRbAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
let unlockEl = null;
function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  try { if (!unlockEl) { unlockEl = new Audio(SILENT); unlockEl.loop = true; unlockEl.setAttribute('playsinline', ''); unlockEl.volume = 0.01; } unlockEl.play().catch(() => {}); } catch (e) {}
}
async function play(record) {
  if (CM.playing) return; unlockAudio(); const ac = A.audioCtx(); try { ac.resume(); } catch (e) {}
  A.$('cmPrev').disabled = A.$('cmMake').disabled = true; A.$('cmPlay').hidden = true;
  try {
    await getVoice();
    CM.tl = timeline(); busy('Setting up the lights…');
    const key = JSON.stringify(CM.tl);
    if (!CM.music || CM.music.key !== key) CM.music = { key, m:await makeMusic(CM.tl), c:await makeCrowd(CM.tl) };
    const fx = {}; for (const n of ['s_boom', 's_clang', 's_thunder', 's_whoosh', 's_fight', 's_bonk']) { try { fx[n] = await A.sound(n); } catch (e) {} }
    busy('');
    // (everything through one limiter, so the hits stacked on the music and the crowd never clip)
    const out = ac.createGain(); out.gain.value = 0.8; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.2;
    out.connect(lim); lim.connect(ac.destination);
    let dest = null; if (record) { dest = ac.createMediaStreamDestination(); lim.connect(dest); }
    const T = CM.tl, t0 = ac.currentTime + 0.25; snd = [];
    const at = (buf, t, v = 1) => { if (!buf) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = v; s.connect(g).connect(out); s.start(t0 + t); snd.push(s); };
    at(CM.music.c, 0, 0.9); at(CM.music.m, T.hit, 0.85);
    at(fx.s_boom, T.hit, 0.9); at(fx.s_boom, T.hit + 0.35, 0.6); at(fx.s_whoosh, T.bill - 0.1, 0.5);
    if (CM.voiceBuf) at(CM.voiceBuf, T.voiceAt, 1.25);
    letters().forEach((_, i) => at(fx.s_clang, T.slam + 0.1 + i * slamGap(), 0.32));
    at(fx.s_thunder, T.slam, 0.5); at(fx.s_boom, T.pose, 0.8); at(fx.s_fight, T.end + 0.4, 0.9);
    CM.t0 = performance.now() + 250; CM.playing = true; CM.record = record;
    if (record) startRec(dest, T.dur);
    A.trk && A.trk('cinemagic', [record ? 'make' : 'preview', CM.kind, CM.voice]);
  } catch (e) {
    console.warn('cinemagic', e); busy(''); A.$('cmPrev').disabled = A.$('cmMake').disabled = false; A.$('cmPlay').hidden = false;
    A.setStatus('', e && e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it, or pick Free voice.' : 'That didn\'t work: ' + (e && e.message || e), 'err', 6000);
  }
}
function stop() {
  for (const s of snd) { try { s.stop(); } catch (e) {} } snd = [];
  CM.playing = false; A.S.forceMouth = null; A.S.forceEye = null;
  A.$('cmPrev').disabled = A.$('cmMake').disabled = false; A.$('cmPlay').hidden = false; A.$('cmPrev').textContent = '▶ PREVIEW';
  if (CM.rec && CM.rec.state === 'recording') CM.rec.stop();
  poster();
}
function startRec(dest, dur) {
  const vs = cv.captureStream(30), st = new MediaStream([...vs.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const type = A.REC_TYPES.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const chunks = [], mr = new MediaRecorder(st, type ? { mimeType:type, videoBitsPerSecond:6_000_000 } : undefined); CM.rec = mr;
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  mr.onstop = () => { CM.rec = null; vs.getTracks().forEach(t => t.stop()); const mt = mr.mimeType || type || 'video/webm', blob = new Blob(chunks, { type:mt });
    if (blob.size < 1000) { A.setStatus('', 'The video came out empty. Try again.', 'err', 6000); return; }
    const name = `cinemagic-${(CM.ring || 'walkout').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.${mt.includes('mp4') ? 'mp4' : 'webm'}`;
    A.offerClip(blob, mt, name); };
  mr.start(250); A.$('cmPrev').textContent = '● RECORDING';
}

export function frame(now) {
  const t = CM.playing ? (now - CM.t0) / 1000 : CM.poster;
  if (CM.playing && t >= CM.tl.dur + 0.15) { stop(); return; }
  draw(Math.max(0, t), CM.playing ? CM.tl : timeline());
}
function poster() { if (!CM.playing && cv) draw(CM.poster, timeline()); }

// ---------------------------------------------------------------------------------------------------------------------
// The scene
const letters = () => [...(CM.ring || ' ').toUpperCase()];
const slamGap = () => Math.min(0.11, 1.4 / Math.max(1, letters().length));
function shake(t, T) {   // the camera kicks on the big hits and settles
  let k = 0; for (const [h, s] of [[T.hit, 1], [T.slam, 0.8], [T.pose, 0.9]]) if (t >= h) k = Math.max(k, s * Math.exp(-(t - h) * 5));
  letters().forEach((_, i) => { const h = T.slam + 0.1 + i * slamGap(); if (t >= h) k = Math.max(k, 0.35 * Math.exp(-(t - h) * 14)); });
  return [Math.sin(t * 91) * k, Math.cos(t * 77) * k];
}
function light(t, T) {   // how lit the arena is (0 dark … 1 full)
  if (t < T.hit) return 0.1 + 0.05 * (Math.sin(t * 23) > 0.6 ? 1 : 0) * span(t, 0.6, 2);
  return 0.62 + 0.38 * Math.exp(-(t - T.hit) * 1.6);
}
function draw(t, T) {
  const W = cv.width, H = cv.height, c = cx, [c1, c2] = THEMES[CM.theme], u = Math.min(W, H) / 720;
  const [sx, sy] = shake(t, T); c.save(); c.clearRect(0, 0, W, H); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  c.translate(sx * 14 * u, sy * 14 * u);
  const L = light(t, T);
  // the arena: the backdrop, slowly pushing in, dark until the hit
  const bg = CM.imgs[CM.arena];
  if (bg && bg.complete && bg.naturalWidth) {
    const z = 1.06 + 0.1 * easeIO(span(t, T.hit, T.taunt)) + 0.05 * span(t, T.slam, T.dur);
    const r = Math.max(W / bg.naturalWidth, H / bg.naturalHeight) * z, w = bg.naturalWidth * r, h = bg.naturalHeight * r;
    c.globalAlpha = 1; c.drawImage(bg, (W - w) / 2, (H - h) * 0.45, w, h);
    c.fillStyle = `rgba(6,4,14,${1 - L * 0.62})`; c.fillRect(-40, -40, W + 80, H + 80);
  }
  spotlights(c, t, T, W, H, c1, c2, L);
  // the Nibble
  nibble(t, T, W, H);
  smoke(c, t, W, H, u);
  sparks(c, t, T, W, H, u, c1, c2);
  crowd(c, t, T, W, H, u, c1);
  flash(c, t, T, W, H);
  text(c, t, T, W, H, u, c1, c2);
  // letterbox bars at the very start (cinema)
  const lb = (1 - ease(span(t, T.hit - 0.2, T.hit + 0.6))) * H * 0.11; if (lb > 0.5) { c.fillStyle = '#000'; c.fillRect(-40, -40, W + 80, lb + 40); c.fillRect(-40, H - lb, W + 80, lb + 40); }
  c.restore();
  vignette(c, W, H);
  if (t < T.end) mark(c, W, H, u);
}
function spotlights(c, t, T, W, H, c1, c2, L) {
  c.save(); c.globalCompositeOperation = 'lighter';
  const n = 3, on = t < T.hit ? (span(t, 0.7, 1.0) * (Math.sin(t * 31) > -0.3 ? 1 : 0.2)) * 0.6 : 1;
  for (let i = 0; i < n; i++) {
    if (t < T.hit && i !== 1) continue;
    const base = [0.12, 0.5, 0.88][i] * W, sw = t < T.hit ? 0 : Math.sin(t * 0.9 + i * 2.1) * 0.35;
    const tx = W * 0.5 + Math.sin(t * 0.7 + i * 1.7) * W * 0.35 * (i === 1 ? 0.3 : 1), ty = H * 0.95;
    const ang = Math.atan2(ty, tx - base) + sw * 0.1, len = H * 1.25, wd = H * 0.16;
    const g = c.createLinearGradient(base, 0, tx, ty); const col = i === 1 ? '#ffffff' : i === 0 ? c1 : c2;
    g.addColorStop(0, hexA(col, 0.55 * on)); g.addColorStop(1, hexA(col, 0));
    c.fillStyle = g; c.beginPath(); c.moveTo(base - 6, -10); c.lineTo(base + 6, -10);
    c.lineTo(base + Math.cos(ang - 0.12) * len, Math.sin(ang - 0.12) * len + wd * 0); c.lineTo(base + Math.cos(ang + 0.12) * len, Math.sin(ang + 0.12) * len); c.closePath(); c.fill();
  }
  c.restore();
}
function hexA(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`; }
// where the Nibble is and how big, at time t
// (the art's bottom: its face near the middle of the frame, but never so high that the body below it runs out above the crowd)
const feet = (sz, H) => clamp(0.47 * H + 0.5 * sz, H - 0.27 * sz, H + 0.04 * sz);
function pose(t, T, W, H) {
  const S1 = H > W * 1.2 ? W * 1.2 : Math.min(W, H) * 0.95;
  let sz, cxp = W / 2, top, roll = 0;
  const beat = Math.max(0, t - T.hit) / BEAT, ph = beat % 1, step = Math.floor(beat);
  if (t < T.taunt) {   // walking out, toward the camera, a step on every beat
    const k = easeIO(span(t, T.hit - 0.4, T.taunt));
    sz = S1 * (0.42 + 0.58 * k); const bob = t > T.hit ? Math.abs(Math.sin(ph * Math.PI)) * sz * 0.03 : 0;
    top = feet(sz, H) - sz - bob; roll = t > T.hit ? (step % 2 ? 1 : -1) * 0.035 * Math.sin(ph * Math.PI) : 0;
    cxp = W / 2 + Math.sin(t * 0.8) * W * 0.02 * (1 - k);
  } else if (t < T.slam) {   // the taunt: a little closer, nodding with the words
    const k = ease(span(t, T.taunt, T.taunt + 0.6)); sz = S1 * (1 + 0.1 * k); top = feet(sz, H) - sz; roll = Math.sin(t * 5.3) * 0.02;
  } else if (t < T.pose) {   // under the name
    sz = S1 * 1.08; top = feet(sz, H) - sz + Math.sin(t * 2) * 3;
  } else {   // the close-up pose, then the end card pulls back
    const k = ease(span(t, T.pose, T.pose + 0.35)), back = easeIO(span(t, T.end, T.end + 0.8));
    const close = S1 * 1.55, endsz = S1 * 0.86, s0 = S1 * 1.08, top0 = feet(s0, H) - s0, topC = H * 0.5 - close * 0.47, topE = Math.max(feet(endsz, H), H * 0.98 + endsz * 0.02) - endsz;
    sz = s0 + (close - s0) * k; sz = sz + (endsz - sz) * back;
    top = top0 + (topC - top0) * k; top = top + (topE - top) * back;
    roll = Math.sin(t * 3) * 0.015 * (1 - back);
  }
  return { sz, cx:cxp, top, roll };
}
function nibble(t, T, W, H) {
  const S = A.S; if (!S.art) return;
  const p = pose(t, T, W, H);
  // the face: the line's mouths, angry eyes for the taunt, a yell on the hits
  // (its own eyes throughout, blinking: the drawn angry eyes didn't sit right on every Nibble, e.g. over glasses)
  let m = 0; const e = null;
  if (CM.voiceBuf && t >= T.voiceAt && t < T.voiceAt + CM.voiceBuf.duration) { const q = cueAt(t - T.voiceAt); m = q == null ? (Math.sin(t * 30) > 0 ? 2 : 0) : q; }
  else if (t >= T.taunt && t < T.slam) { if (!CM.voiceBuf) m = t < T.taunt + 1.6 ? 3 : 0; }
  else if (t >= T.pose && t < T.pose + 1.2) m = 3;
  else if (t >= T.slam && t < T.slam + 0.5) m = 3;
  S.forceMouth = m; S.forceEye = e;
  nibX.setTransform(1, 0, 0, 1, 0, 0); nibX.clearRect(0, 0, W, H);
  const keepView = S.view, keepSolo = S.solo; S.solo = t < T.lit + 0.2; S.noRays = true;   // (in the dark it's only its own shape: no carried-on sides or rays, which would show as dark slabs)
  // (drawNibble's own frame: as wide as ours, with its bottom where we want the art's bottom; the side carry-on reaches our edges)
  S.view = { W, H:p.top + p.sz - p.sz * 0.06, size:p.sz };
  const old = A.setCtx(nibX);
  try { nibX.save(); nibX.translate(p.cx, p.top + p.sz); nibX.rotate(p.roll); nibX.translate(-p.cx, -(p.top + p.sz)); nibX.translate(p.cx - W / 2, 0); A.drawNibble(t * 1000 + 50000); nibX.restore(); }
  catch (e) { nibX.restore(); if (!CM.drawErr) { CM.drawErr = 1; console.warn('cinemagic draw', e); } }
  finally { A.setCtx(old); S.view = keepView; S.solo = keepSolo; S.noRays = false; }
  // before the lights come up it's a silhouette with a rim of light
  const lit = ease(span(t, T.lit - 0.15, T.lit + 0.25));
  if (lit < 1) { nibX.save(); nibX.globalCompositeOperation = 'source-atop'; nibX.fillStyle = `rgba(8,6,18,${0.94 * (1 - lit)})`; nibX.fillRect(0, 0, W, H); nibX.restore(); }
  // a soft glow behind it in the light's colour once it's lit
  if (t > T.lit) {
    const g = cx.createRadialGradient(p.cx, p.top + p.sz * 0.45, p.sz * 0.1, p.cx, p.top + p.sz * 0.45, p.sz * 0.75);
    g.addColorStop(0, hexA(THEMES[CM.theme][0], 0.28 * lit)); g.addColorStop(1, hexA(THEMES[CM.theme][0], 0));
    cx.save(); cx.globalCompositeOperation = 'lighter'; cx.fillStyle = g; cx.fillRect(0, 0, W, H); cx.restore();
  }
  cx.drawImage(nibC, 0, 0);
}
function cueAt(s) {   // the lip-sync mouth s seconds into the line (Rhubarb shapes → the Nibble's mouths)
  const C = CM.cues; if (!C || !C.length) return null; let lo = 0, hi = C.length - 1;
  while (lo < hi) { const mm = (lo + hi + 1) >> 1; if (C[mm][0] <= s) lo = mm; else hi = mm - 1; }
  const q = C[lo]; if (!(q[0] <= s && s < q[1])) return 0; return A.RHU_MOUTH[q[2]] ?? 0;
}
let smokeS = null;
function smoke(c, t, W, H, u) {
  if (!smokeS) { smokeS = document.createElement('canvas'); smokeS.width = smokeS.height = 256; const g = smokeS.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(210,205,230,0.55)'); r.addColorStop(1, 'rgba(210,205,230,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }
  const R = rng(5); c.save(); c.globalAlpha = 0.5;
  for (let i = 0; i < 9; i++) { const x0 = R() * W, sp = (R() - 0.5) * 40 * u, s = (220 + R() * 260) * u, y = H - s * 0.35 - R() * H * 0.12;
    c.drawImage(smokeS, ((x0 + sp * t) % (W + s)) - s / 2, y - s / 2, s * 1.6, s); }
  c.restore();
}
// pyro: sparks shot up from both sides on the hit and the pose (their paths come from the clock, so every frame is exact)
function sparks(c, t, T, W, H, u, c1, c2) {
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (const [t0, n, seed] of [[T.hit, 90, 3], [T.slam, 50, 9], [T.pose, 110, 17]]) {
    if (t < t0 || t > t0 + 2.6) continue; const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, born = t0 + R() * 0.6, life = 0.9 + R() * 1.0, a = t - born; const vx = (R() * 0.5 + 0.1) * -side * W * 0.5, vy = -(0.9 + R() * 0.7) * H, g = H * 1.6;
      const r1 = R(); if (a < 0 || a > life) continue;
      const x = (side < 0 ? W * 0.04 : W * 0.96) + vx * a, y = H * 0.98 + vy * a + 0.5 * g * a * a;
      const vxa = vx, vya = vy + g * a, k = 0.025; const al = 1 - a / life;
      c.strokeStyle = r1 < 0.5 ? hexA(c1, al) : r1 < 0.8 ? hexA('#ffffff', al) : hexA(c2, al); c.lineWidth = (2 + r1 * 3) * u;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - vxa * k, y - vya * k); c.stroke();
    }
  }
  // confetti on the pose
  if (t > T.pose && t < T.dur) { const R = rng(23); c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 70; i++) { const born = T.pose + R() * 1.2, a = t - born; const x0 = R() * W, sp = 0.15 + R() * 0.2, col = [c1, c2, '#ffffff', '#df3a4e'][i % 4], rot = R() * 6;
      if (a < 0) continue; const y = -20 * u + a * H * sp, x = x0 + Math.sin(a * 3 + rot) * 30 * u; if (y > H + 20) continue;
      c.save(); c.translate(x, y); c.rotate(rot + a * 4); c.fillStyle = col; c.fillRect(-7 * u, -3.5 * u, 14 * u, 7 * u * Math.abs(Math.cos(a * 5 + rot))); c.restore(); } }
  c.restore();
}
// the crowd in front of the camera: heads and raised arms, bouncing on the beat, lit at the edges
function crowd(c, t, T, W, H, u, c1) {
  const R = rng(31), n = Math.ceil(W / (95 * u)) + 2, beat = Math.max(0, t - T.hit) / BEAT, hype = t < T.hit ? 0.2 : 1;
  c.save();
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < n; i++) {
      const x = (i + (row ? 0.5 : 0) + (R() - 0.5) * 0.4) * W / (n - 2) - W * 0.05, s = (row ? 1.25 : 1) * (42 + R() * 14) * u;
      const jump = Math.max(0, Math.sin((beat + R()) * Math.PI)) * 14 * u * hype * (R() < 0.6 ? 1 : 0.3);
      const y = H - (row ? 0.02 : 0.085) * H - jump + (row ? s * 0.4 : 0), arm = R() < 0.45 && t > T.hit;
      c.fillStyle = row ? '#07050c' : '#120e1c';
      c.beginPath(); c.arc(x, y - s * 1.35, s * 0.52, 0, 7); c.fill();   // head
      c.beginPath(); c.ellipse(x, y + s * 0.3, s * 1.05, s * 1.1, 0, Math.PI, 0); c.lineTo(x + s * 1.05, H + 50); c.lineTo(x - s * 1.05, H + 50); c.fill();   // shoulders
      if (arm) { const sd = R() < 0.5 ? -1 : 1, wave = Math.sin((beat + i) * Math.PI * 0.5) * 0.3; c.save(); c.translate(x + sd * s * 0.75, y - s * 0.4); c.rotate(sd * (0.35 + wave)); c.fillRect(-s * 0.17, -s * 1.9, s * 0.34, s * 1.9); c.beginPath(); c.arc(0, -s * 1.95, s * 0.24, 0, 7); c.fill(); c.restore(); }
      if (t > T.hit && !row) { c.strokeStyle = hexA(c1, 0.45); c.lineWidth = 2.2 * u; c.beginPath(); c.arc(x, y - s * 1.35, s * 0.52, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    }
  }
  c.restore();
}
function flash(c, t, T, W, H) {
  let a = 0; for (const [h, s] of [[T.hit, 0.95], [T.lit, 0.35], [T.slam, 0.55], [T.pose, 0.8], [T.end, 0.4]]) if (t >= h) a = Math.max(a, s * Math.exp(-(t - h) * 7));
  if (a > 0.01) { c.fillStyle = `rgba(255,255,255,${a})`; c.fillRect(-40, -40, W + 80, H + 80); }
}
function vignette(c, W, H) {
  const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
}
function mark(c, W, H, u) {   // the logo, small, in the corner
  if (LOGO && LOGO.complete && LOGO.naturalWidth) { const w = 150 * u, h = w * LOGO.naturalHeight / LOGO.naturalWidth; c.save(); c.globalAlpha = 0.92; c.drawImage(LOGO, W - w - 12 * u, 10 * u, w, h); c.restore(); return; }
  c.save(); c.font = `${22 * u}px Frankys, Bangers, 'Lilita One', Impact, sans-serif`; c.textAlign = 'right'; c.textBaseline = 'top';
  c.globalAlpha = 0.85; c.lineWidth = 4 * u; c.strokeStyle = '#000'; c.strokeText('CINEMAGIC!', W - 16 * u, 14 * u); c.fillStyle = '#ffd23f'; c.fillText('CINEMAGIC!', W - 16 * u, 14 * u); c.restore();
}
// big lettering: gold, an ink outline and a dark drop
function bigText(c, s, x, y, fs, fill1, fill2, align = 'center', stroke = 0.12) {
  c.font = `${fs}px Frankys, Bangers, 'Lilita One', Impact, sans-serif`; c.textAlign = align; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText(s, x + fs * 0.05, y + fs * 0.07);
  c.lineWidth = fs * stroke; c.strokeStyle = '#000'; c.strokeText(s, x, y);
  const g = c.createLinearGradient(0, y - fs * 0.8, 0, y); g.addColorStop(0, fill1); g.addColorStop(1, fill2); c.fillStyle = g; c.fillText(s, x, y);
}
function fitSize(c, s, maxW, fs) { c.font = `${fs}px Frankys, Bangers, 'Lilita One', Impact, sans-serif`; const w = c.measureText(s).width; return w > maxW ? fs * maxW / w : fs; }
function text(c, t, T, W, H, u, c1, c2) {
  const vert = H > W * 1.2;
  // "LADIES AND GENTLEMEN…"
  if (t > 0.35 && t < T.hit) { const a = Math.min(span(t, 0.35, 0.8), 1 - span(t, T.hit - 0.25, T.hit)); c.save(); c.globalAlpha = a;
    const s1 = 'LADIES AND GENTLEMEN…', fs = fitSize(c, s1, W * 0.84, 46 * u); bigText(c, s1, W / 2, H * 0.42, fs, '#ffffff', '#cfc9e8');
    const s2 = 'MAKING THEIR WAY TO THE RING', fs2 = fitSize(c, s2, W * 0.8, 30 * u); if (t > 1.1) { c.globalAlpha = a * span(t, 1.1, 1.4); bigText(c, s2, W / 2, H * 0.42 + fs * 1.1, fs2, c1, c2); } c.restore(); }
  // the billing: a bar slides in at the bottom (hometown, height, title)
  if (t > T.bill && t < T.billEnd + 0.4) {
    const k = ease(span(t, T.bill, T.bill + 0.35)) - ease(span(t, T.billEnd, T.billEnd + 0.35)), K = KIND[CM.kind];
    const bw = W * (vert ? 0.86 : 0.5), bh = 108 * u, x = -bw + (bw + W * 0.07) * k, y = H * (vert ? 0.68 : 0.62);
    const sk = bh * 0.18, para = (x0, x1, y0, y1) => { c.beginPath(); c.moveTo(x0 + sk * (1 - y0 / bh), y0); c.lineTo(x1 + sk * (1 - y0 / bh), y0); c.lineTo(x1 + sk * (1 - y1 / bh), y1); c.lineTo(x0 + sk * (1 - y1 / bh), y1); c.closePath(); c.fill(); };
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(10,8,20,0.88)'; para(0, bw, 0, bh); c.fillStyle = c1; para(0, 10 * u, 0, bh); para(0, bw, bh - 5 * u, bh);
    c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = '#bdb6d6'; c.font = `800 ${17 * u}px 'Baloo 2', sans-serif`; c.fillText('HAILING FROM', 28 * u, 12 * u);
    const from = (CM.from || '').toUpperCase(); c.fillStyle = '#fff'; c.font = `${fitSize(c, from, bw - 50 * u, 38 * u)}px Frankys, Bangers, Impact, sans-serif`; c.fillText(from, 28 * u, 32 * u);
    c.fillStyle = c1; c.font = `800 ${16 * u}px 'Baloo 2', sans-serif`; c.fillText(`${K.height} TALL  ·  ${K.title}`, 28 * u, 76 * u);
    c.restore();
  }
  // the catchphrase, big, while it's said
  if (t > T.taunt + 0.3 && t < T.slam - 0.1 && CM.line.trim()) {
    const a = Math.min(span(t, T.taunt + 0.3, T.taunt + 0.6), 1 - span(t, T.slam - 0.35, T.slam - 0.1)), s = '“' + CM.line.trim().toUpperCase() + '”';
    c.save(); c.globalAlpha = a; const lines = wrap(c, s, W * 0.86, 54 * u); const fs = lines.fs;
    lines.l.forEach((ln, i) => bigText(c, ln, W / 2, H * (vert ? 0.2 : 0.2) + i * fs * 1.05 + fs, fs, '#ffffff', '#e6e0ff')); c.restore();
  }
  // the name slams in, letter by letter
  if (t > T.slam && t < T.end + 0.2) {
    const L = letters(), name = L.join(''), maxW = W * 0.9, fs = Math.min(fitSize(c, name, maxW, (vert ? 120 : 150) * u), (vert ? 120 : 150) * u);
    c.font = `${fs}px Frankys, Bangers, 'Lilita One', Impact, sans-serif`; const total = c.measureText(name).width;
    const out = 1 - ease(span(t, T.end - 0.1, T.end + 0.15)); let x = W / 2 - total / 2; const y = H * (vert ? 0.3 : 0.36);
    c.save(); c.globalAlpha = out * ease(span(t, T.slam, T.slam + 0.25));
    { const g = c.createLinearGradient(0, y - fs * 1.3, 0, y + fs * 1.4); g.addColorStop(0, 'rgba(6,4,14,0)'); g.addColorStop(0.3, 'rgba(6,4,14,0.72)'); g.addColorStop(0.75, 'rgba(6,4,14,0.72)'); g.addColorStop(1, 'rgba(6,4,14,0)'); c.fillStyle = g; c.fillRect(-40, y - fs * 1.3, W + 80, fs * 2.7); }
    c.globalAlpha = out;
    L.forEach((ch, i) => { const h = T.slam + 0.1 + i * slamGap(), a = t - h, w = c.measureText(ch).width; if (a > 0) {
      const k = ease(a / 0.18), sc = 2.6 - 1.6 * k; c.save(); c.translate(x + w / 2, y); c.scale(sc, sc); c.globalAlpha = out * clamp(a / 0.08, 0, 1);
      bigText(c, ch, 0, 0, fs, '#fff6b0', c2); c.restore(); } x += w; });
    const lastH = T.slam + 0.1 + L.length * slamGap();
    if (t > lastH) { c.globalAlpha = out * span(t, lastH, lastH + 0.3); const sub = `NIBBLE #${CM.id}  ·  THE ${CM.kind.toUpperCase()}`; const f2 = fitSize(c, sub, W * 0.8, 34 * u); bigText(c, sub, W / 2, y + f2 * 1.5, f2, '#ffffff', '#cfc9e8', 'center', 0.14); }
    c.restore();
  }
  // the end card
  if (t > T.end) {
    const a = span(t, T.end, T.end + 0.5); c.save(); c.globalAlpha = a;
    c.fillStyle = 'rgba(6,4,14,0.55)'; c.fillRect(0, 0, W, H * (vert ? 0.42 : 0.5));
    const name = letters().join(''), fs = fitSize(c, name, W * 0.86, (vert ? 96 : 110) * u);
    bigText(c, name, W / 2, H * (vert ? 0.15 : 0.2), fs, '#fff6b0', c2);
    const s2 = 'IS IN THE BUILDING!', f2 = fitSize(c, s2, W * 0.8, 44 * u); bigText(c, s2, W / 2, H * (vert ? 0.15 : 0.2) + f2 * 1.35, f2, '#ffffff', '#cfc9e8');
    const y3 = H * (vert ? 0.15 : 0.2) + f2 * 1.35 + 18 * u;
    if (LOGO && LOGO.complete && LOGO.naturalWidth) { const lw = Math.min(W * 0.5, 330 * u), lh = lw * LOGO.naturalHeight / LOGO.naturalWidth; c.drawImage(LOGO, (W - lw) / 2, y3, lw, lh); }
    c.restore();
  }
}
function wrap(c, s, maxW, fs0) {
  for (let fs = fs0; fs > 16; fs -= 2) { c.font = `${fs}px Frankys, Bangers, Impact, sans-serif`; const words = s.split(' '), l = []; let cur = '';
    for (const w of words) { const n = cur ? cur + ' ' + w : w; if (c.measureText(n).width > maxW && cur) { l.push(cur); cur = w; } else cur = n; } if (cur) l.push(cur);
    if (l.length <= 3) return { l, fs }; }
  return { l:[s], fs:16 };
}
