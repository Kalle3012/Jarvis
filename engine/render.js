#!/usr/bin/env node
/* Rendert ein Video aus einer Szenen-Beschreibung (JSON) zu MP4.
   Aufruf: node engine/render.js content/woche-01/01-zinseszins.json output/woche-01/01-zinseszins.mp4
   Optional: --fps 30 --preview (nur jedes 6. Bild, für schnelle Kontrolle)

   Ablauf: Seite laden -> Zeitachse + Sound-Cues lesen -> Musik erzeugen ->
   jedes Bild per seek(t) setzen, Screenshot an ffmpeg streamen -> MP4 + Cover. */
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 ? process.argv[i + 1] : def;
}

async function main() {
  const [specPath, outPath] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
  if (!specPath || !outPath) {
    console.error('Aufruf: node engine/render.js <spec.json> <out.mp4> [--fps 30]');
    process.exit(1);
  }
  const fps = Number(arg('fps', 30));
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('Seitenfehler:', e.message); process.exitCode = 1; });
  await page.goto('file://' + path.resolve(__dirname, 'template.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(s => window.loadSpec(s), spec);
  await page.evaluate(() => document.fonts.ready);
  const tl = await page.evaluate(() => window.timeline());

  // Musik + Effekte
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-'));
  const cuesFile = path.join(tmp, 'cues.json');
  const wav = path.join(tmp, 'audio.wav');
  fs.writeFileSync(cuesFile, JSON.stringify(tl.cues));
  const musicInfo = execFileSync('python3', [path.join(__dirname, 'music.py'),
    '--dur', String(tl.duration), '--cues', cuesFile, '--seed', String(spec.seed || 1), '--out', wav]).toString().trim();

  const total = Math.round(tl.duration * fps);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-i', wav,
    '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-profile:v', 'high', '-level', '4.1',
    '-c:a', 'aac', '-b:a', '192k',
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000',
    '-shortest', '-movflags', '+faststart', outPath], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg Exit ' + c)))));

  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    await page.evaluate(t => window.seek(t), f / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 150 === 0) process.stderr.write(`  ${path.basename(outPath)}: Bild ${f}/${total}\n`);
  }
  ff.stdin.end();
  await ffDone;

  // Cover-Bild (für Reels/Shorts-Vorschau)
  await page.evaluate(t => window.seek(t), spec.cover ?? 2.2);
  await page.screenshot({ path: outPath.replace(/\.mp4$/, '.jpg'), type: 'jpeg', quality: 92 });
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });

  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(JSON.stringify({ out: outPath, duration: Number(tl.duration.toFixed(2)), frames: total, renderSeconds: Number(secs), music: JSON.parse(musicInfo) }));
}

main().catch(e => { console.error(e); process.exit(1); });
