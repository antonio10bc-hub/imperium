// Escuchar y comprobar el audio sin jugar: abre dist/imperium.html en Chrome sin ventana y renderiza con un contexto de audio sin conexión
// (más rápido que en tiempo real) todos los efectos (SFX_LIST), los animales del paisaje, los fondos de ambiente, la música del menú y la
// música de cada civilización en calma y en batalla. Imprime el pico y el volumen medio de cada cosa (dBFS) para revisar la mezcla.
// Uso: npm run audio [-- --out=audio-out --civ=roma,japon --sec=20]   (requiere `npm run build`; CHROME=ruta para otro navegador)
//      npm run audio -- --check   solo comprueba (sin WAV): cada efecto del switch está en SFX_LIST, todo suena (> -60 dB) y nada satura (< 0 dB)
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const CHECK = process.argv.includes('--check'), OUT = arg('out') || 'audio-out', SEC = +(arg('sec') || 20), SR = CHECK ? 22050 : 44100;
const CHROME = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const fails = [];

// 1 · cada caso del switch de sfx() está en la lista del audit (si alguien añade un sonido, que no se quede sin comprobar)
const src = fs.readFileSync('src/audio.js', 'utf8'), body = src.slice(src.indexOf('export function sfx('), src.indexOf('// ---------- Vida del paisaje'));
const cases = [...body.matchAll(/case '([a-zA-Z]+)':/g)].map(m => m[1]);
const listed = new Set([...src.slice(src.indexOf('export const SFX_LIST'), src.indexOf('export const CRITTERS')).matchAll(/\['([a-zA-Z]+)'\]|'([a-zA-Z]+)'\]\.map\(k => \[k\]\)|\['([a-zA-Z]+)', /g)].flatMap(m => [m[1], m[3]]).filter(Boolean));
for (const k of src.match(/\.\.\.\[([^\]]*)\]\.map\(k => \[k\]\)/)[1].matchAll(/'([a-zA-Z]+)'/g)) listed.add(k[1]);
for (const m of src.matchAll(/\.map\(v => \['([a-zA-Z]+)', v\]\)/g)) listed.add(m[1]);
const missing = cases.filter(c => !listed.has(c)); if (missing.length) fails.push('sin comprobar (faltan en SFX_LIST): ' + missing.join(', '));

const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => fails.push('error: ' + String(e).slice(0, 200)));
// three.js: del CDN o, si no hay red (la nube), de node_modules (npm i --no-save three@0.160.0)
const local = 'node_modules/three/build/three.module.min.js';
if (fs.existsSync(local)) await p.route(/cdn\.jsdelivr\.net\/npm\/three@/, r => r.fulfill({ body: fs.readFileSync(local), contentType: 'text/javascript' }));
await p.goto('file://' + path.resolve('dist/imperium.html')); await p.waitForFunction(() => window.__game?.audioLab, null, { timeout: 120000 });

const res = await p.evaluate(async ({ SR, SEC, CHECK, civs }) => {
  const L = __game.audioLab; __game.S.soundOn = true; __game.S.musVol = 1; __game.S.sfxVol = 1;
  const db = x => x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -Infinity;
  const stats = (buf, a = 0, e = buf.length) => { let pk = 0, sum = 0; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = a; i < e; i++) { const v = Math.abs(d[i]); if (!(v <= pk)) pk = Number.isNaN(v) ? 9 : v; sum += v * v || 0; } } return { peak: db(pk), rms: db(Math.sqrt(sum / ((e - a) * 2))), raw: pk }; };
  const wav = buf => { const n = buf.length, dv = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 4, true);
    const A = buf.getChannelData(0), B = buf.getChannelData(1); for (let i = 0; i < n; i++) { dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, A[i])) * 32767, true); dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, B[i])) * 32767, true); }
    let s = ''; const u8 = new Uint8Array(dv.buffer); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const out = { files: {}, stats: {}, list: [] };
  // una serie de sonidos sueltos, uno tras otro, cada uno en su hueco
  const series = async (name, items, gap, play) => {
    const c = new OfflineAudioContext(2, Math.ceil(SR * (items.length * gap + 2.5)), SR); L.use(c); L.civ('roma'); 
    items.forEach((it, i) => c.suspend(.1 + i * gap).then(() => { play(it); c.resume().catch(() => {}); }));
    const buf = await c.startRendering();
    items.forEach((it, i) => { const lab = [].concat(it).join(':'); out.stats[lab] = stats(buf, Math.floor((.1 + i * gap) * SR), Math.floor((.1 + (i + 1) * gap) * SR)); out.list.push(`${(.1 + i * gap).toFixed(1)}s  ${lab}`); });
    if (!CHECK) out.files[name + '.wav'] = wav(buf);
  };
  await series('sfx', __game.SFX_LIST, 2.6, ([k, v]) => L.sfx(k, 0, v));
  await series('paisaje', __game.CRITTERS, 1.6, k => L.critter(k));
  // fondos de ambiente: 6 s de cada uno
  for (const k of ['wind', 'waves', 'rain', 'sand', 'leaves', 'river']) { const c = new OfflineAudioContext(2, SR * 6, SR); L.use(c); L.amb(k, 1); const buf = await c.startRendering(); out.stats['amb:' + k] = stats(buf, SR * 3); if (!CHECK) out.files[`amb-${k}.wav`] = wav(buf); }
  // música: el menú y cada civilización en calma y en batalla
  { const c = new OfflineAudioContext(2, SR * SEC, SR); L.use(c); L.menu(SEC); const buf = await c.startRendering(); out.stats['music:menu'] = stats(buf, SR * 4); if (!CHECK) out.files['music-menu.wav'] = wav(buf); }
  for (const id of civs || L.civs()) for (const battle of [false, true]) {
    const c = new OfflineAudioContext(2, SR * SEC, SR); L.use(c); L.civ(id); L.music(SEC - 1, battle); const buf = await c.startRendering();
    const key = `music:${id}${battle ? ':batalla' : ''}`; out.stats[key] = stats(buf, SR * 4); if (!CHECK) out.files[`music-${id}${battle ? '-batalla' : ''}.wav`] = wav(buf);
  }
  L.civ(null); return out;
}, { SR, SEC, CHECK, civs: arg('civ')?.split(',') });
await b.close();

for (const [k, v] of Object.entries(res.stats)) {
  const music = k.startsWith('music') || k.startsWith('amb'), lo = music ? .003 : .001, bad = !(v.raw > lo && v.raw < 1);
  if (bad) fails.push(`${k}: pico ${v.peak} dB (${v.raw >= 1 ? 'satura' : 'no suena'})`);
  if (!CHECK || bad) console.log(`${bad ? '✗' : ' '} ${k.padEnd(22)} pico ${String(v.peak).padStart(6)} dB   medio ${String(v.rms).padStart(6)} dB`);
}
if (!CHECK) { fs.mkdirSync(OUT, { recursive: true }); for (const [n, b64] of Object.entries(res.files)) fs.writeFileSync(path.join(OUT, n), Buffer.from(b64, 'base64')); fs.writeFileSync(path.join(OUT, 'sfx.txt'), res.list.join('\n') + '\n'); console.log(`→ ${OUT}/`); }
console.log(`${Object.keys(res.stats).length} sonidos y temas · ${cases.length} efectos en el switch`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('audio OK');
