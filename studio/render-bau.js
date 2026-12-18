#!/usr/bin/env node
/* Jarvis Bau-Video: ein Haus entsteht Stein für Stein, ohne Stimme, mit Musik und Geräuschen.
   Aufruf:
     node studio/render-bau.js content/woche-02/b1-luecke.json output/woche-02/b1-luecke.mp4
   Optionen:
     --workers 3          parallele Browser (jeder mit eigenem Grafik-Prozess)
     --stills 3,20,60     nur Einzelbilder (PNG) zu diesen Sekunden
     --sheet bild.jpg     Kontaktbogen: alle --every Sekunden ein Bild (Kontrolle)
     --every 4
     --cover-only         nur Titelbild (.jpg) und .info.json neu
     --allow-warnings     trotz Warnungen (z. B. zu kurz) weitermachen
   Ablauf: Seite (studio/bau/) berechnet Bauplan + Zeitplan -> Musik + Effekte (engine/music.py)
   -> Bilder (three.js, Software-WebGL) -> Ton auf -14 LUFS -> MP4 + Titelbild. Alles lokal und kostenlos. */
const { chromium } = require('playwright');
const { spawn, execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
function opt(name, def) { const i = argv.indexOf('--' + name); return i > -1 ? argv[i + 1] : def; }
function flag(name) { return argv.includes('--' + name); }
const positional = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').match(/^--(workers|stills|sheet|every|fps)$/));
const run = (cmd, args) => execFileSync(cmd, args, { maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
function measure(file) {
  const txt = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const I = txt.match(/I:\s+(-?[\d.]+|-inf) LUFS/g), P = txt.match(/Peak:\s+(-?[\d.]+|-inf) dBFS/g);
  const val = s => (s ? parseFloat(s.split(/\s+/)[1]) : NaN);
  return { I: val(I && I[I.length - 1]), peak: val(P && P[P.length - 1]) };
}

const ORIGIN = 'http://bau.local';
// Software-WebGL (SwiftShader): ein Grafik-Prozess pro Browser, darum bekommt jeder Worker einen eigenen Browser
const GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
async function openPage(browser, spec) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Dateien aus studio/ über eine feste Adresse ausliefern (ES-Module laufen nicht über file://)
  await page.route(ORIGIN + '/**', route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '');
    const file = path.join(__dirname, rel);
    if (!file.startsWith(__dirname) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'nicht gefunden' });
    route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await page.goto(ORIGIN + '/bau/bau.html');
  await page.waitForFunction(() => window.bauReady === true, null, { timeout: 30000 });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all(['900 80px Nunito', '800 40px Nunito', '700 40px Caveat'].map(f => document.fonts.load(f))); });
  const info = await page.evaluate(s => window.loadBau(s), spec);
  if (errors.length) throw new Error('Fehler in der Seite: ' + errors.join(' | '));
  return { page, info };
}

async function writeCover(page, info, outPath) {
  await page.evaluate(t => window.seek(t), info.cover);
  await page.screenshot({ path: outPath.replace(/\.mp4$/, '.jpg'), type: 'jpeg', quality: 92 });
}

async function main() {
  const [specPath, outPath] = positional;
  if (!specPath) { console.error('Aufruf: node studio/render-bau.js <spec.json> <out.mp4> [--sheet k.jpg]'); process.exit(1); }
  const fps = Number(opt('fps', 30));
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bau-'));
  const t0 = Date.now();
  const browser = await chromium.launch({ args: GL_ARGS });
  const { page, info } = await openPage(browser, spec);
  if (info.warnings.length && !flag('allow-warnings')) { await browser.close(); throw new Error('Spec-Probleme:\n - ' + info.warnings.join('\n - ')); }
  const duration = info.duration, total = Math.ceil(duration * fps);

  const stills = opt('stills'), sheet = opt('sheet');
  if (stills || sheet) {
    const times = stills ? stills.split(',').map(Number) : [];
    if (sheet) { const ev = Number(opt('every', 4)); for (let t = 0.3; t < duration; t += ev) times.push(+t.toFixed(2)); }
    const dir = stills ? (outPath || path.join(tmp, 'stills')) : path.join(tmp, 'sheet');
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (const t of times) {
      await page.evaluate(x => window.seek(x), t);
      const f = path.join(dir, `t${String(t.toFixed(2)).padStart(6, '0')}.png`);
      await page.screenshot({ path: f });
      files.push(f);
    }
    if (sheet) {
      const cols = 6, rows = Math.ceil(files.length / cols), list = path.join(tmp, 'list.txt');
      fs.writeFileSync(list, files.map(f => `file '${f}'`).join('\n'));
      run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=270:480,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='%{n}':x=6:y=6:fontsize=18:fontcolor=red,tile=${cols}x${rows}:padding=4:color=white`, '-frames:v', '1', sheet]);
      console.log(JSON.stringify({ sheet, frames: files.length, times, duration, steps: info.steps }));
    } else console.log(JSON.stringify({ stills: files, duration }));
    await browser.close();
    if (!flag('keep')) fs.rmSync(tmp, { recursive: true, force: true });
    return;
  }
  if (!outPath) throw new Error('Ausgabedatei fehlt');
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  const writeInfo = extra => fs.writeFileSync(outPath.replace(/\.mp4$/, '.info.json'),
    JSON.stringify({ id: spec.id, format: 'bau', duration: Number(duration.toFixed(2)), cover: info.cover, ...extra }, null, 2) + '\n');

  if (flag('cover-only')) {
    await writeCover(page, info, outPath);
    await browser.close();
    const old = fs.existsSync(outPath.replace(/\.mp4$/, '.info.json')) ? JSON.parse(fs.readFileSync(outPath.replace(/\.mp4$/, '.info.json'), 'utf8')) : {};
    writeInfo({ lufs: old.lufs });
    console.log(JSON.stringify({ cover: outPath.replace(/\.mp4$/, '.jpg'), t: info.cover }));
    fs.rmSync(tmp, { recursive: true, force: true });
    return;
  }

  // 1) Musik + Effekte
  fs.writeFileSync(path.join(tmp, 'cues.json'), JSON.stringify(info.cues));
  const minfo = JSON.parse(run('python3', [path.join(ROOT, 'engine', 'music.py'), '--dur', String(duration), '--cues', path.join(tmp, 'cues.json'),
    '--seed', String(spec.seed || 1), '--stems', tmp]).trim());

  // 2) Bilder (parallel)
  const workers = Math.max(1, Number(opt('workers', 3)));
  const per = Math.ceil(total / workers);
  const pages = [page], extra = [];
  for (let w = 1; w < workers; w++) {
    const b = await chromium.launch({ args: GL_ARGS });
    extra.push(b);
    pages.push((await openPage(b, spec)).page);
  }
  const parts = [];
  await Promise.all(pages.map(async (pg, w) => {
    const a = w * per, b = Math.min(total, a + per);
    if (a >= b) return;
    const part = path.join(tmp, `part${w}.mp4`);
    parts[w] = part;
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-maxrate', '6M', '-bufsize', '12M', '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-profile:v', 'high', '-level', '4.1', '-g', String(fps * 2), part], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg Exit ' + c)))));
    for (let f = a; f < b; f++) {
      await pg.evaluate(t => window.seek(t), f / fps);
      const buf = await pg.screenshot({ type: 'jpeg', quality: 93 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (w === 0 && (f - a) % 150 === 0) process.stderr.write(`  ${path.basename(outPath)}: ${Math.round(((f - a) / (b - a)) * 100)} %\n`);
    }
    ff.stdin.end();
    await done;
  }));
  await Promise.all(extra.map(b => b.close()));
  const list = path.join(tmp, 'parts.txt');
  fs.writeFileSync(list, parts.filter(Boolean).map(p => `file '${p}'`).join('\n'));
  const video = path.join(tmp, 'video.mp4');
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);

  // 3) Ton: Musik + Effekte, dann -14 LUFS (zwei Durchgänge)
  const music = path.join(tmp, 'music.wav'), fx = path.join(tmp, 'fx.wav');
  const gF = Number(spec.fxGain ?? -4);
  const premix = path.join(tmp, 'premix.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', music, '-i', fx, '-filter_complex',
    `[0:a]aresample=48000,volume=-3dB[m];[1:a]aresample=48000,volume=${gF}dB[f];[m][f]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95:level=false[out]`,
    '-map', '[out]', '-ar', '48000', premix]);
  const pass1 = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', premix, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const js = JSON.parse(pass1.slice(pass1.lastIndexOf('{'), pass1.lastIndexOf('}') + 1));
  const ln = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${js.input_i}:measured_TP=${js.input_tp}:measured_LRA=${js.input_lra}:measured_thresh=${js.input_thresh}:offset=${js.target_offset}:linear=true`;
  const audio = path.join(tmp, 'audio.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', premix, '-af', ln + ',aresample=48000', '-ar', '48000', audio]);

  // 4) Zusammenfügen + Titelbild
  run('ffmpeg', ['-y', '-v', 'error', '-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', outPath]);
  await writeCover(page, info, outPath);
  await browser.close();
  const fin = measure(audio);
  writeInfo({ lufs: fin.I });
  const res = { out: outPath, duration: Number(duration.toFixed(2)), frames: total, renderSeconds: Math.round((Date.now() - t0) / 1000),
    lufs: fin.I, truePeakish: fin.peak, music: minfo, cover: info.cover, steine: info.counts.steine };
  if (flag('keep')) res.tmp = tmp; else fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify(res));
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
