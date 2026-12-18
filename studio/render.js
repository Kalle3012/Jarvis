#!/usr/bin/env node
/* Jarvis Studio: rendert ein Video MIT Sprecher-Stimme.
   Aufruf:
     node studio/render.js content/woche-01/01-zinseszins.json output/woche-01/01-zinseszins.mp4
   Optionen:
     --workers 3          parallele Browser-Seiten (schneller)
     --stills 0.5,4,9     nur Einzelbilder (PNG) zu diesen Sekunden, kein Video
     --sheet bild.jpg     Kontaktbogen: alle --every Sekunden ein Bild (Kontrolle)
     --every 1.5
     --cover-only         nur das Titelbild (.jpg) und den Zeitpunkt in .info.json neu machen, Video bleibt
     --keep               Zwischendateien behalten (Ordner wird ausgegeben)

   Ablauf: Stimme (voice.py) -> Zeitplan -> Seite laden -> Musik+Effekte
   (music.py --stems) -> Bilder rendern -> Ton mischen (Stimme klar, Musik
   duckt automatisch) -> Lautheit auf -14 LUFS -> MP4 + Cover. */
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
function opt(name, def) { const i = argv.indexOf('--' + name); return i > -1 ? argv[i + 1] : def; }
function flag(name) { return argv.includes('--' + name); }
const positional = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').match(/^--(workers|stills|sheet|every|fps)$/));

function run(cmd, args, input) {
  return execFileSync(cmd, args, { maxBuffer: 1 << 28, input, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
}
function loudness(file) {
  const out = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  return out;
}
function measure(file) {
  const r = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const txt = r.stderr;
  const I = txt.match(/I:\s+(-?[\d.]+|-inf) LUFS/g);
  const P = txt.match(/Peak:\s+(-?[\d.]+|-inf) dBFS/g);
  const val = s => (s ? parseFloat(s.split(/\s+/)[1]) : NaN);
  return { I: val(I && I[I.length - 1]), peak: val(P && P[P.length - 1]) };
}

// Titelbild-Zeitpunkt: ganz am Ende der Hook-Szene (alle Markierungen sind dann sichtbar). Die Plattformen
// nehmen denselben Zeitpunkt als Vorschaubild aus dem Video: dort soll die Glühbirne nicht gerade blinzeln
// und den Mund möglichst wenig offen haben. Im Titelbild selbst ist der Mund immer zu. Spec-Feld "cover" hat Vorrang.
async function writeCover(page, spec, timing, outPath) {
  let coverT = spec.cover;
  if (coverT == null) {
    const blinks = await page.evaluate(() => (window.Mascot && window.Mascot.blinks) || []);
    const m = timing.mouth || { fps: 60, data: [] };
    const mouth = t => m.data[Math.max(0, Math.min(m.data.length - 1, Math.round(t * m.fps)))] || 0;
    const end = timing.scenes[0].end, latest = end - 0.3;
    let best = null;
    for (let t = latest; t >= Math.max(0.5, end - 0.55); t -= 0.025) {
      if (blinks.some(b => Math.abs(t - b) < 0.1)) continue;
      const score = mouth(t) + (latest - t) * 0.4;
      if (!best || score < best.score) best = { t, score };
    }
    coverT = best ? best.t : Math.max(0.5, end - 0.5);
  }
  await page.evaluate(() => window.setCoverMode(true));
  await page.evaluate(t => window.seek(t), coverT);
  await page.screenshot({ path: outPath.replace(/\.mp4$/, '.jpg'), type: 'jpeg', quality: 92 });
  return coverT;
}

async function openPage(browser, spec, timing) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.join(__dirname, 'template.html'));
  await page.evaluate(() => document.fonts.ready);
  // Schriften sicher laden (sonst falsche Maße beim Einpassen)
  await page.evaluate(async () => {
    await Promise.all(['900 80px Nunito', '800 40px Nunito', '700 40px Caveat'].map(f => document.fonts.load(f)));
  });
  const info = await page.evaluate(([s, t]) => window.loadSpec(s, t), [spec, timing]);
  if (errors.length) throw new Error('Fehler in der Seite: ' + errors.join(' | '));
  return { page, info };
}

async function main() {
  const [specPath, outPath] = positional;
  if (!specPath) {
    console.error('Aufruf: node studio/render.js <spec.json> <out.mp4> [--workers 3] [--stills 1,2] [--sheet s.jpg]');
    process.exit(1);
  }
  const fps = Number(opt('fps', 30));
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  const t0 = Date.now();

  // 1) Stimme + Zeitplan
  const vout = run('python3', [path.join(__dirname, 'voice.py'), '--spec', specPath, '--out-dir', tmp]);
  const vinfo = JSON.parse(vout.trim().split('\n').pop());
  if (vinfo.inexact && vinfo.inexact.length) console.error('WARNUNG ungenaue Wortzeiten:', vinfo.inexact);
  const timing = JSON.parse(fs.readFileSync(path.join(tmp, 'timing.json'), 'utf8'));
  const duration = timing.duration;
  const total = Math.ceil(duration * fps);

  const browser = await chromium.launch();
  const { page, info } = await openPage(browser, spec, timing);
  if (info.warnings && info.warnings.length && !flag('allow-warnings')) {
    await browser.close();
    throw new Error('Spec-Probleme:\n - ' + info.warnings.join('\n - '));
  }

  // Nur das Titelbild neu machen (Video bleibt unverändert, info.json bekommt den neuen Zeitpunkt)
  if (flag('cover-only')) {
    if (!outPath) throw new Error('Ausgabedatei fehlt');
    const coverT = await writeCover(page, spec, timing, outPath);
    await browser.close();
    const infoFile = outPath.replace(/\.mp4$/, '.info.json');
    const old = fs.existsSync(infoFile) ? JSON.parse(fs.readFileSync(infoFile, 'utf8')) : { id: spec.id, duration: Number(duration.toFixed(2)) };
    fs.writeFileSync(infoFile, JSON.stringify({ ...old, cover: Number(coverT.toFixed(2)) }, null, 2) + '\n');
    console.log(JSON.stringify({ cover: outPath.replace(/\.mp4$/, '.jpg'), t: Number(coverT.toFixed(2)) }));
    if (!flag('keep')) fs.rmSync(tmp, { recursive: true, force: true });
    return;
  }

  // Nur Einzelbilder / Kontaktbogen
  const stills = opt('stills');
  const sheet = opt('sheet');
  if (stills || sheet) {
    const times = stills ? stills.split(',').map(Number) : [];
    if (sheet) { const ev = Number(opt('every', 1.5)); for (let t = 0.4; t < duration; t += ev) times.push(+t.toFixed(2)); }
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
      const cols = 6;
      const list = path.join(tmp, 'list.txt');
      fs.writeFileSync(list, files.map(f => `file '${f}'`).join('\n'));
      const rows = Math.ceil(files.length / cols);
      run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=270:480,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='%{n}':x=6:y=6:fontsize=18:fontcolor=red,tile=${cols}x${rows}:padding=4:color=white`, '-frames:v', '1', sheet]);
      console.log(JSON.stringify({ sheet, frames: files.length, times }));
    } else console.log(JSON.stringify({ stills: files }));
    await browser.close();
    if (!flag('keep')) fs.rmSync(tmp, { recursive: true, force: true });
    return;
  }
  if (!outPath) throw new Error('Ausgabedatei fehlt');
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

  // 2) Musik + Effekte (getrennt)
  const tl = await page.evaluate(() => window.timeline());
  fs.writeFileSync(path.join(tmp, 'cues.json'), JSON.stringify(tl.cues));
  const minfo = JSON.parse(run('python3', [path.join(ROOT, 'engine', 'music.py'), '--dur', String(duration), '--cues', path.join(tmp, 'cues.json'),
    '--seed', String(spec.seed || 1), '--stems', tmp, '--calm']).trim());

  // 3) Bilder rendern (parallel in mehreren Seiten)
  const workers = Math.max(1, Number(opt('workers', 3)));
  const per = Math.ceil(total / workers);
  const pages = [page];
  for (let w = 1; w < workers; w++) pages.push((await openPage(browser, spec, timing)).page);
  const parts = [];
  await Promise.all(pages.map(async (pg, w) => {
    const a = w * per, b = Math.min(total, a + per);
    if (a >= b) return;
    const part = path.join(tmp, `part${w}.mp4`);
    parts[w] = part;
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-profile:v', 'high', '-level', '4.1', '-g', String(fps * 2), part], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg Exit ' + c)))));
    for (let f = a; f < b; f++) {
      await pg.evaluate(t => window.seek(t), f / fps);
      const buf = await pg.screenshot({ type: 'jpeg', quality: 94 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (w === 0 && (f - a) % 120 === 0) process.stderr.write(`  ${path.basename(outPath)}: ${Math.round(((f - a) / (b - a)) * 100)} %\n`);
    }
    ff.stdin.end();
    await done;
  }));
  const list = path.join(tmp, 'parts.txt');
  fs.writeFileSync(list, parts.filter(Boolean).map(p => `file '${p}'`).join('\n'));
  const video = path.join(tmp, 'video.mp4');
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);

  // 4) Ton mischen
  const voice = path.join(tmp, 'voice.wav'), music = path.join(tmp, 'music.wav'), fx = path.join(tmp, 'fx.wav');
  const mv = measure(voice), mm = measure(music);
  const VOICE_TARGET = -16;                           // Sprache
  const MUSIC_UNDER = Number(spec.musicUnder || 14);  // Musik so viele dB unter der Stimme (vor dem Ducking)
  const gV = VOICE_TARGET - mv.I;
  const gM = VOICE_TARGET - MUSIC_UNDER - mm.I;
  const gF = Number(spec.fxGain || -8);
  const graph = [
    `[0:a]aresample=48000,highpass=f=70,equalizer=f=190:t=q:w=1.0:g=-2,equalizer=f=3200:t=q:w=1.3:g=2.5,` +
    `equalizer=f=9000:t=h:w=3000:g=1.5,volume=${gV.toFixed(2)}dB,` +
    `acompressor=threshold=0.12:ratio=2.6:attack=6:release=90:makeup=1.3,pan=stereo|c0=c0|c1=c0,asplit=2[v][vk]`,
    `[1:a]aresample=48000,volume=${gM.toFixed(2)}dB[m]`,
    `[m][vk]sidechaincompress=threshold=0.025:ratio=7:attack=25:release=420[md]`,
    `[2:a]aresample=48000,volume=${gF}dB[f]`,
    `[v][md][f]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.95:level=false[out]`,
  ].join(';');
  const premix = path.join(tmp, 'premix.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', voice, '-i', music, '-i', fx, '-filter_complex', graph, '-map', '[out]', '-ar', '48000', premix]);
  // Zwei-Pass-Lautheit (gleichmäßig, ohne Pumpen)
  const pass1 = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', premix, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const js = JSON.parse(pass1.slice(pass1.lastIndexOf('{'), pass1.lastIndexOf('}') + 1));
  const ln = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${js.input_i}:measured_TP=${js.input_tp}:measured_LRA=${js.input_lra}:measured_thresh=${js.input_thresh}:offset=${js.target_offset}:linear=true`;
  const audio = path.join(tmp, 'audio.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', premix, '-af', ln + ',aresample=48000', '-ar', '48000', audio]);

  // 5) Zusammenfügen
  run('ffmpeg', ['-y', '-v', 'error', '-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', outPath]);

  // 6) Cover (ohne Untertitel, Mund zu)
  const coverT = await writeCover(page, spec, timing, outPath);
  await browser.close();

  const fin = measure(audio);
  const res = {
    out: outPath, duration: Number(duration.toFixed(2)), frames: total, renderSeconds: Math.round((Date.now() - t0) / 1000),
    lufs: fin.I, truePeakish: fin.peak, voiceGain: Number(gV.toFixed(1)), musicGain: Number(gM.toFixed(1)), music: minfo,
  };
  res.cover = Number(coverT.toFixed(2));
  // Begleitdatei für buffer.js (Vorschaubild-Zeitpunkt) und zur Kontrolle
  fs.writeFileSync(outPath.replace(/\.mp4$/, '.info.json'), JSON.stringify({ id: spec.id, duration: res.duration, cover: res.cover, lufs: res.lufs }, null, 2) + '\n');
  if (flag('keep')) res.tmp = tmp; else fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify(res));
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
