#!/usr/bin/env node
/* Schnelle Kontrolle: rendert Standbilder zu bestimmten Zeiten als Kontaktbogen.
   Aufruf: node scripts/preview.js <spec.json> <out.png> [Bilder pro Szene, Standard 1] */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const [specPath, out, perScene = '1'] = process.argv.slice(2);
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => console.error('Seitenfehler:', e.message));
  await page.goto('file://' + path.resolve(__dirname, '../engine/template.html'));
  await page.evaluate(s => window.loadSpec(s), spec);
  await page.evaluate(() => document.fonts.ready);
  const tl = await page.evaluate(() => window.timeline());
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-'));
  const times = [];
  tl.scenes.forEach(s => {
    const k = Number(perScene);
    for (let i = 1; i <= k; i++) times.push(s.start + s.dur * (k === 1 ? 0.8 : i / (k + 0.4)));
  });
  for (let i = 0; i < times.length; i++) {
    await page.evaluate(t => window.seek(t), times[i]);
    await page.screenshot({ path: path.join(tmp, `p_${String(i).padStart(2, '0')}.png`) });
  }
  await browser.close();
  const cols = Math.min(4, times.length), rows = Math.ceil(times.length / cols);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-pattern_type', 'glob', '-i', path.join(tmp, 'p_*.png'),
    '-vf', `scale=360:-1,tile=${cols}x${rows}:padding=6:color=white`, '-frames:v', '1', out]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify({ out, duration: tl.duration, times: times.map(t => +t.toFixed(2)), cues: tl.cues.length }));
})();
