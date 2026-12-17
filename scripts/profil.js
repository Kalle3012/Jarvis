// Erzeugt Profilbild (für Instagram, TikTok, YouTube) und YouTube-Banner im Look der Videos.
//   node scripts/profil.js            → output/profil/profilbild.png, output/profil/youtube-banner.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '..', 'output', 'profil');
const PILLARS = [['Geld', '#F5B942'], ['KI & Tech', '#5FD4F4'], ['Lernen', '#3DDC97'], ['Kopf', '#C792EA']];

const bulb = (size) => `
<svg viewBox="0 0 100 110" width="${size}" height="${size * 1.1}" aria-hidden="true">
  <defs>
    <radialGradient id="g1" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#FFF6C9"/><stop offset=".5" stop-color="#FFD866"/><stop offset="1" stop-color="#F0A82A"/></radialGradient>
  </defs>
  <path d="M50 6 C29 6 15 21 15 40 C15 53 22 61 28 68 C32 73 34 77 34 82 L66 82 C66 77 68 73 72 68 C78 61 85 53 85 40 C85 21 71 6 50 6 Z" fill="url(#g1)" stroke="#C98A1B" stroke-width="3"/>
  <path d="M30 28 C33 19 41 14 48 13" stroke="#FFFBE6" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/>
  <rect x="34" y="82" width="32" height="8" rx="3" fill="#8C96B8"/>
  <rect x="36" y="90" width="28" height="7" rx="3" fill="#6F789C"/>
  <path d="M43 97 L57 97 L54 102 L46 102 Z" fill="#59617f"/>
  <rect x="35" y="34" width="9" height="14" rx="4.5" fill="#2A1A05"/>
  <rect x="56" y="34" width="9" height="14" rx="4.5" fill="#2A1A05"/>
  <circle cx="41.5" cy="37.5" r="1.8" fill="#fff"/><circle cx="62.5" cy="37.5" r="1.8" fill="#fff"/>
  <path d="M39 56 Q50 66 61 56" stroke="#2A1A05" stroke-width="4" fill="none" stroke-linecap="round"/>
  <circle cx="30" cy="54" r="4" fill="#FF8A65" opacity=".45"/><circle cx="70" cy="54" r="4" fill="#FF8A65" opacity=".45"/>
</svg>`;

function stars(n, w, h, seed = 7) {
  let s = seed, out = '';
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const d = 1.5 + r() * 3.5;
    out += `<i style="left:${(r() * w).toFixed(0)}px;top:${(r() * h).toFixed(0)}px;width:${d.toFixed(1)}px;height:${d.toFixed(1)}px;opacity:${(0.15 + r() * 0.5).toFixed(2)}"></i>`;
  }
  return out;
}

const base = `
* { margin:0; padding:0; box-sizing:border-box; }
body { background:#070a16; font-family:'Inter Display','Inter',sans-serif; color:#fff; overflow:hidden; }
.stage { position:relative; overflow:hidden; background: radial-gradient(120% 90% at 50% 40%, #19244d 0%, #0c1229 55%, #070a16 100%); }
.stars i { position:absolute; border-radius:50%; background:#d6ddff; }
.glow { position:absolute; border-radius:50%; background: radial-gradient(circle, rgba(255,216,102,.55) 0%, rgba(255,216,102,0) 62%); }
.grid { position:absolute; left:-50%; right:-50%; bottom:0; transform-origin: 50% 100%; transform: perspective(900px) rotateX(62deg);
  background-image: linear-gradient(rgba(120,140,255,.16) 2px, transparent 2px), linear-gradient(90deg, rgba(120,140,255,.16) 2px, transparent 2px);
  background-size: 110px 110px; -webkit-mask-image: linear-gradient(to top, #000 0%, transparent 85%); }
`;

const profilHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${base}
.stage { width:1080px; height:1080px; }
.glow { width:1000px; height:1000px; left:40px; top:20px; }
.b { position:absolute; left:50%; top:50%; transform: translate(-50%,-52%); filter: drop-shadow(0 30px 60px rgba(0,0,0,.45)); }
</style></head><body><div class="stage">
<div class="stars">${stars(60, 1080, 1080)}</div>
<div class="glow"></div>
<div class="b">${bulb(560)}</div>
</div></body></html>`;

const bannerHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${base}
.stage { width:2560px; height:1440px; }
.grid { height:620px; }
.glow { width:900px; height:900px; left:390px; top:270px; opacity:.8; }
.safe { position:absolute; left:507px; top:508px; width:1546px; height:423px; display:flex; align-items:center; gap:56px; padding: 0 40px; }
.b { flex:none; filter: drop-shadow(0 18px 40px rgba(0,0,0,.45)); }
.kick { font-family:'Inter',sans-serif; font-weight:800; font-size:30px; letter-spacing:.2em; color:#F5B942; text-transform:uppercase; }
h1 { font-weight:800; font-size:118px; line-height:1.02; letter-spacing:-.02em; margin-top:10px; white-space:nowrap; }
h1 em { font-style:normal; color:#FFD866; }
.pills { display:flex; gap:18px; margin-top:28px; }
.pill { display:flex; align-items:center; gap:12px; padding:12px 24px; border-radius:40px; background:rgba(255,255,255,.06); border:2px solid rgba(255,255,255,.12);
  font-family:'Inter',sans-serif; font-weight:700; font-size:30px; color:#dfe4ff; }
.pill i { width:16px; height:16px; border-radius:50%; }
.sub { font-family:'Inter',sans-serif; font-weight:600; font-size:32px; color:#8f99c2; margin-top:22px; }
</style></head><body><div class="stage">
<div class="stars">${stars(160, 2560, 1440, 11)}</div>
<div class="grid"></div>
<div class="glow"></div>
<div class="safe">
  <div class="b">${bulb(250)}</div>
  <div>
    <div class="kick">Jeden Tag in 30 Sekunden</div>
    <h1>Was dir <em>keiner</em> erklärt</h1>
    <div class="pills">${PILLARS.map(([n, c]) => `<div class="pill"><i style="background:${c};box-shadow:0 0 14px ${c}"></i>${n}</div>`).join('')}</div>
  </div>
</div>
</div></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [name, html, w, h] of [['profilbild.png', profilHtml, 1080, 1080], ['youtube-banner.png', bannerHtml, 2560, 1440]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    const safe = await page.$('.safe');
    if (safe) {
      const box = await safe.boundingBox();
      const inner = await page.evaluate(() => { const r = document.querySelector('.safe').scrollWidth; return r; });
      if (inner > box.width + 1) throw new Error(`Banner-Text ist breiter als der sichere Bereich (${inner} > ${box.width})`);
    }
    await page.screenshot({ path: path.join(OUT, name), clip: { x: 0, y: 0, width: w, height: h } });
    console.log('✓', path.join('output/profil', name));
  }
  await browser.close();
})();
