// Jarvis Bau-Video: Ein Haus entsteht Stein für Stein (three.js, lokal, kostenlos).
// Die Seite wird von studio/render-bau.js gesteuert:
//   window.loadBau(spec) -> { duration, cues, steps, cover, warnings, counts }
//   window.seek(t)       -> zeichnet genau den Zeitpunkt t (deterministisch, kein Zufall zur Laufzeit)
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

// ------------------------------------------------------------------ Helfer
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const eOut = t => 1 - Math.pow(1 - t, 3);
const eInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eBack = t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const col = (hex, jitter = 0, r = Math.random) => {
  const c = new THREE.Color(hex);
  if (jitter) { const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h + (r() - 0.5) * jitter * 0.08, clamp(hsl.s + (r() - 0.5) * jitter * 0.3), clamp(hsl.l + (r() - 0.5) * jitter * 0.25)); }
  return c;
};
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function rich(str) { // *gelb*  #rot#  ^grün^
  const MK = { '*': 'mk', '#': 'mk red', '^': 'mk green' };
  let out = '', open = null;
  const s = String(str == null ? '' : str).replace(/(\d) (?=[%€]|Steine|Jahre|Tage|Meter|m\b)/g, '$1\u00A0');
  for (const ch of s) {
    if (MK[ch]) { if (open === ch) { out += '</span>'; open = null; } else if (!open) { out += `<span class="${MK[ch]}">`; open = ch; } else out += esc(ch); continue; }
    out += esc(ch);
  }
  return out + (open ? '</span>' : '');
}
const fmt = n => n.toLocaleString('de-DE');

// ------------------------------------------------------------------ Farben
const PAL = {
  concrete: '#b8b5ad', block: '#ece6da', ziegel: '#b4563d', beton: '#a9a8a3',
  anth: '#30343a', wood: '#a8794c', woodDark: '#6b4a2f', tile: '#8a3f2e', tileAnth: '#3a3e45',
  grass: '#6c9f48', grass2: '#5d8f3e', leaf: '#4e8a39', leaf2: '#6aa245', leafDry: '#8e9a4a', trunk: '#6b4a32',
  dirt: '#7a5a3f', dirt2: '#8b6b4b', asphalt: '#4b4e54', walk: '#bdb7ab', curb: '#9c978d', stone: '#a29c91', rubble: '#8f887d',
  glass: '#8fb0c4', lampOn: '#ffd59a', white: '#f4f1ea', water: '#4f86a6', snow: '#f4f7fb',
};
const FASSADE = { weiss: '#f3f0ea', creme: '#efe6d2', sand: '#e3d2ae', blau: '#a9bccc', grau: '#c9c9c4', anthrazit: '#3c4046', holz: '#a8794c', ziegel: '#b4563d', salbei: '#b9c7b0', terrakotta: '#c97b5a' };
const NACHBAR = ['#d9c7a5', '#c9d3d8', '#e3c1b0', '#d6d0b4', '#b9c4b0', '#e6dccb', '#a95a42', '#9c4a36'];

// ------------------------------------------------------------------ Renderer + Szene
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.1, 400);
const hemi = new THREE.HemisphereLight('#d6e6ff', '#6b5a45', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight('#bcd2ff', 0.35);
scene.add(fill);

// Himmel: vertikaler Verlauf (Tag -> Abend), als Textur
const skyCanvas = document.createElement('canvas'); skyCanvas.width = 4; skyCanvas.height = 256;
const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.Fog('#dfe8f0', 30, 95);
const SKY_DAY = ['#7fb2e5', '#b9d6f0', '#eef2ee'];
const SKY_DUSK = ['#2a4a8a', '#7b8fd0', '#f6b37e'];
const SKY_NIGHT = ['#14224d', '#3d5299', '#d98d6e'];
function paintSky(k) { // 0 Tag, 1 Abend, 2 Nacht
  const g = skyCanvas.getContext('2d');
  const a = k <= 1 ? SKY_DAY : SKY_DUSK, b = k <= 1 ? SKY_DUSK : SKY_NIGHT, f = k <= 1 ? k : k - 1;
  const c = i => new THREE.Color(a[i]).lerp(new THREE.Color(b[i]), f).getStyle();
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, c(0)); gr.addColorStop(0.55, c(1)); gr.addColorStop(1, c(2));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  skyTex.needsUpdate = true;
  scene.fog.color.set(c(2));
}

// ------------------------------------------------------------------ Geometrien + Materialien
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  rbox: new RoundedBoxGeometry(1, 1, 1, 2, 0.09),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
  sphere: new THREE.SphereGeometry(0.5, 16, 12),
};
const MATS = {
  rough: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.92, metalness: 0 }),
  smooth: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55, metalness: 0.05 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.85, flatShading: true }),
  metal: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.35, metalness: 0.6 }),
  water: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.15, metalness: 0.1 }),
};
// Fenster: drei Gruppen, die abends nacheinander warm leuchten
const GLASS = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: PAL.glass, roughness: 0.06, metalness: 0.2, emissive: '#ffc77a', emissiveIntensity: 0 }));
const LAMP = new THREE.MeshStandardMaterial({ color: '#fff6e0', roughness: 0.4, emissive: PAL.lampOn, emissiveIntensity: 0 });
const NWIN = new THREE.MeshStandardMaterial({ color: '#4d5a66', roughness: 0.2, metalness: 0.2, emissive: '#ffc77a', emissiveIntensity: 0 });
// Pool-Wasser: leuchtet abends türkis
const POOL = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.15, emissive: '#2fc6ff', emissiveIntensity: 0 });

// Schneefall (nur im Winter): eigene Instanzen, Position rein aus t berechnet
const FLAKES = 1800;
const snowMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), FLAKES);
snowMesh.frustumCulled = false;
snowMesh.visible = false;
scene.add(snowMesh);
let FLAKE = null;
function setupSnow(on, cx, cz, seed) {
  snowMesh.visible = !!on;
  if (!on) return;
  const R = mulberry(seed * 31 + 7);
  FLAKE = Array.from({ length: FLAKES }, () => ({ x: cx + (R() - 0.5) * 34, z: cz + (R() - 0.5) * 30, y0: R() * 18, v: 0.7 + R() * 0.6, ph: R() * 6.28, a: 0.2 + R() * 0.35, s: 0.07 + R() * 0.07 }));
}
function updateSnow(t) {
  if (!snowMesh.visible) return;
  const H = 18, m = new THREE.Matrix4();
  FLAKE.forEach((f, i) => {
    const y = H - ((H - f.y0 + t * f.v) % H);
    m.makeScale(f.s, f.s, f.s).setPosition(f.x + Math.sin(t * 0.8 + f.ph) * f.a, y, f.z + Math.cos(t * 0.6 + f.ph) * f.a * 0.6);
    snowMesh.setMatrixAt(i, m);
  });
  snowMesh.instanceMatrix.needsUpdate = true;
}

// Spiegelungen: Fenster, Pool und Metall spiegeln einen Himmel (einmal berechnet, ändert die übrige Beleuchtung nicht)
const ENV = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#6fa6dc'); gr.addColorStop(0.42, '#bcd8ef'); gr.addColorStop(0.5, '#eef2ee');
  gr.addColorStop(0.52, '#8a8f80'); gr.addColorStop(1, '#5d6450');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  // ein paar helle Wolken, damit Glas lebendig wirkt
  x.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [cx, cy, r] of [[40, 30, 14], [56, 34, 11], [150, 24, 16], [170, 28, 12], [215, 40, 10]]) { x.beginPath(); x.ellipse(cx, cy, r * 1.8, r * 0.7, 0, 0, 7); x.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  pm.dispose();
  return env;
})();
for (const m of [...GLASS, NWIN, POOL, MATS.water, MATS.metal]) { m.envMap = ENV; m.envMapIntensity = 0.9; m.needsUpdate = true; }

// ------------------------------------------------------------------ Bauteile
// Jedes Teil: { g, m, pos[x,y,z] (Mitte), size[sx,sy,sz], rot[x,y,z], color, t0, dur, anim, out, outDur, drop }
let PARTS = [];
let BATCHES = [];
let STATE = null;

function part(p) {
  const q = { g: 'box', m: 'rough', rot: [0, 0, 0], t0: -1, dur: 0.4, anim: 'pre', ...p };
  PARTS.push(q);
  return q;
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function partMatrix(q, t) {
  // Entfernen (Aufräumen)
  if (q.out != null && t >= q.out) {
    const p = clamp((t - q.out) / (q.outDur || 0.5));
    if (p >= 1) return ZERO;
    const k = 1 - eInOut(p);
    _p.set(q.pos[0], q.pos[1] - q.size[1] * (1 - k) * 0.5, q.pos[2]);
    _s.set(q.size[0] * k, q.size[1] * k, q.size[2] * k);
    _q.setFromEuler(_e.set(q.rot[0], q.rot[1], q.rot[2]));
    return _m.compose(_p, _q, _s);
  }
  let px = q.pos[0], py = q.pos[1], pz = q.pos[2], sx = q.size[0], sy = q.size[1], sz = q.size[2];
  if (q.anim !== 'pre') {
    if (t < q.t0 && q.anim !== 'sink') return ZERO;
    const p = clamp((t - q.t0) / q.dur);
    switch (q.anim) {
      case 'drop': { // fällt von oben, setzt mit kleinem Federn auf
        const h = q.drop || 2.2;
        const off = p < 0.72 ? h * (1 - Math.pow(p / 0.72, 2)) : h * 0.035 * Math.sin(Math.PI * (p - 0.72) / 0.28);
        py += off; break;
      }
      case 'grow': { const k = Math.max(0.0001, eOut(p)); py = q.pos[1] - sy / 2 + (sy * k) / 2; sy *= k; break; }
      case 'growx': { const k = Math.max(0.0001, eInOut(p)); px = q.pos[0] - sx / 2 + (sx * k) / 2; sx *= k; break; }
      case 'growz': { const k = Math.max(0.0001, eInOut(p)); pz = q.pos[2] - sz / 2 + (sz * k) / 2; sz *= k; break; }
      case 'pop': { const k = Math.max(0.0001, eBack(p)); sx *= k; sy *= k; sz *= k; break; }
      case 'slide': { const k = 1 - eOut(p); const d = q.from || [0, 0, 1]; px += d[0] * k; py += d[1] * k; pz += d[2] * k; break; }
      case 'sink': { // Boden senkt sich (Baugrube) oder hebt sich (Auffüllen): size[1] wechselt von sy0 zu sy
        const k = eInOut(p); const sy0 = q.sy0; const bottom = q.pos[1] - sy / 2; const cur = lerp(sy0, sy, k);
        py = bottom + cur / 2; sy = cur; break;
      }
      default: break;
    }
  }
  _p.set(px, py, pz);
  _q.setFromEuler(_e.set(q.rot[0], q.rot[1], q.rot[2]));
  _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s);
}

function buildBatches() {
  for (const b of BATCHES) { scene.remove(b.mesh); b.mesh.dispose(); }
  BATCHES = [];
  const groups = new Map();
  for (const q of PARTS) {
    const key = q.g + '|' + (typeof q.m === 'string' ? q.m : q.m.uuid);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  for (const [key, list] of groups) {
    const q0 = list[0];
    const mat = typeof q0.m === 'string' ? MATS[q0.m] : q0.m;
    const mesh = new THREE.InstancedMesh(GEO[q0.g], mat, list.length);
    mesh.castShadow = !list.every(q => q.noShadow);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    list.forEach((q, i) => { mesh.setColorAt(i, q.color instanceof THREE.Color ? q.color : new THREE.Color(q.color || '#fff')); });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
    BATCHES.push({ key, mesh, list });
  }
}

function updateParts(t) {
  for (const b of BATCHES) {
    for (let i = 0; i < b.list.length; i++) b.mesh.setMatrixAt(i, partMatrix(b.list[i], t));
    b.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ Bauplan
const BL = 0.5, BH = 0.25; // Planstein: Länge, Höhe (m), Mauer-Dicke folgt aus dem Haus

// Mauer entlang u (lokal), Öffnungen [{u0,u1,v0,v1}] (v relativ zum Mauerfuß). Gibt Lagen mit Segmenten zurück.
function wallCourses(len, h, openings, lintels) {
  const courses = [];
  const nC = Math.round(h / BH);
  for (let c = 0; c < nC; c++) {
    const v0 = c * BH, v1 = v0 + BH;
    const cut = [];
    for (const o of openings) if (o.v0 < v1 - 1e-6 && o.v1 > v0 + 1e-6) cut.push([o.u0, o.u1]);
    for (const l of lintels) if (l.v0 < v1 - 1e-6 && l.v1 > v0 + 1e-6) cut.push([l.u0, l.u1]);
    cut.sort((a, b) => a[0] - b[0]);
    const segs = [];
    let a = 0;
    for (const [x0, x1] of cut) { if (x0 > a + 0.04) segs.push([a, Math.min(x0, len)]); a = Math.max(a, x1); }
    if (a < len - 0.04) segs.push([a, len]);
    courses.push({ c, v0, v1, segs });
  }
  return courses;
}
function blocksInSeg(a, b, c) {
  const off = (c % 2) * (BL / 2);
  const out = [];
  let x = a;
  while (x < b - 0.04) {
    const nextB = Math.floor((x - off + 1e-6) / BL + 1) * BL + off; // nächste Fuge
    const e = Math.min(b, nextB);
    if (e - x > 0.04) out.push([x, e]);
    x = e;
  }
  return out;
}

function makePlan(spec, R) {
  const H = { breite: 5, tiefe: 9, geschosse: 2, dach: 'flach', wand: 'block', fassade: 'weiss', fenster: 'gross', akzent: 'holz', ...(spec.haus || {}) };
  const ort = spec.ort || 'luecke';
  const W = Math.round(H.breite / BL) * BL, D = Math.round(H.tiefe / BL) * BL;
  const n = clamp(Math.round(H.geschosse), 1, 3);
  const T = 0.3;                         // Mauerdicke
  const SH = 2.75;                       // lichte Geschosshöhe (11 Lagen)
  const SLAB = 0.25;                     // Decke
  const Y0 = 0.1;                        // Oberkante Bodenplatte
  const front = ort === 'luecke' ? 2.5 : 5, back = ort === 'luecke' ? 3 : 6;
  const side = ort === 'luecke' ? 0 : 5;
  const PW = W + 2 * side, PD = D + front + back;
  const hz = (back - front) / 2;         // Hausmitte (z), Grundstück um 0 zentriert
  const zF = hz + D / 2, zB = hz - D / 2, xL = -W / 2, xR = W / 2;
  const wallCol = H.wand === 'ziegel' ? PAL.ziegel : H.wand === 'beton' ? PAL.beton : PAL.block;
  const fasCol = H.fassade && H.fassade !== 'keine' ? (FASSADE[H.fassade] || H.fassade) : null;
  const accent = FASSADE[H.akzent] || H.akzent || PAL.wood;
  return { H, ort, W, D, n, T, SH, SLAB, Y0, front, back, side, PW, PD, hz, zF, zB, xL, xR, wallCol, fasCol, accent, R };
}

// Öffnungen je Wand und Geschoss
function openingsFor(P, wall, storey) {
  const { W, D, H, ort } = P;
  const len = wall === 'F' || wall === 'B' ? W : D - 2 * P.T;
  const big = H.fenster === 'gross';
  const out = [];
  if ((wall === 'L' || wall === 'R') && ort === 'luecke') return out;
  const snap = x => Math.round(x / 0.25) * 0.25;
  if (wall === 'F' && storey === 0) {
    const dw = 1.0, du = snap(Math.min(len * 0.22, 1.25));
    out.push({ u0: du, u1: du + dw, v0: 0, v1: 2.25, type: 'door' });
    const rest0 = du + dw + 0.75, rest1 = len - 0.5;
    if (rest1 - rest0 >= 1) out.push({ u0: snap(rest0), u1: snap(rest1), v0: big ? 0.25 : 0.75, v1: 2.25, type: 'win' });
    return out;
  }
  const wW = big ? 1.5 : 1.0;
  const k = Math.max(1, Math.floor((len - 0.5) / (wW + 1.0)));
  const gap = (len - k * wW) / (k + 1);
  for (let i = 0; i < k; i++) {
    const u0 = snap(gap + i * (wW + gap));
    out.push({ u0, u1: u0 + wW, v0: big ? 0.25 : 0.75, v1: 2.25, type: 'win' });
  }
  if (wall === 'B' && storey === 0 && big && len >= 4) { out.length = 0; out.push({ u0: 0.75, u1: snap(len - 0.75), v0: 0.25, v1: 2.25, type: 'win' }); }
  return out;
}

// Wand-Geometrie: Ursprung, Richtung, Normale nach außen
function wallFrame(P, wall) {
  const { xL, xR, zF, zB, T, W, D } = P;
  switch (wall) {
    case 'F': return { o: [xL, zF - T / 2], d: [1, 0], nrm: [0, 1], len: W };
    case 'B': return { o: [xR, zB + T / 2], d: [-1, 0], nrm: [0, -1], len: W };
    case 'L': return { o: [xL + T / 2, zB + T], d: [0, 1], nrm: [-1, 0], len: D - 2 * T };
    case 'R': return { o: [xR - T / 2, zF - T], d: [0, -1], nrm: [1, 0], len: D - 2 * T };
  }
}
const at = (f, u, off = 0) => [f.o[0] + f.d[0] * u + f.nrm[0] * off, f.o[1] + f.d[1] * u + f.nrm[1] * off];
const rotY = f => Math.atan2(-f.d[1], f.d[0]);

// ------------------------------------------------------------------ Szene + Zeitplan bauen
function buildWorld(spec) {
  PARTS = [];
  const R = mulberry((spec.seed || 1) * 7919 + 13);
  const P = makePlan(spec, R);
  const { W, D, n, T, SH, SLAB, Y0, PW, PD, hz, zF, zB, xL, xR, ort } = P;
  const steps = [];
  const cues = [];
  const counts = { steine: 0, teile: 0 };
  const snow = ort === 'winter';

  // ---------- Umgebung (steht von Anfang an)
  const groundCol = snow ? PAL.snow : PAL.grass2;
  const big = 140;
  // Boden rund ums Grundstück: vier dicke Platten (Erde unten, Oberfläche oben), Grundstück bleibt offen
  const ring = [
    [-big / 2, -PW / 2, -big / 2, big / 2],
    [PW / 2, big / 2, -big / 2, big / 2],
    [-PW / 2, PW / 2, -big / 2, -PD / 2],
    [-PW / 2, PW / 2, PD / 2, big / 2],
  ];
  for (const [x0, x1, z0, z1] of ring) {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
    part({ pos: [(x0 + x1) / 2, -0.66, (z0 + z1) / 2], size: [x1 - x0, 1.2, z1 - z0], color: PAL.dirt, noShadow: true });
    part({ pos: [(x0 + x1) / 2, -0.03, (z0 + z1) / 2], size: [x1 - x0, 0.06, z1 - z0], color: groundCol, noShadow: true });
  }
  // Straße + Gehweg vor dem Grundstück
  const zWalk = PD / 2, zRoad = PD / 2 + 2.2;
  part({ pos: [0, 0.005, zWalk + 1.1], size: [big, 0.06, 2.2], color: snow ? '#e8ecf0' : PAL.walk, noShadow: true });
  part({ pos: [0, 0.03, zRoad], size: [big, 0.12, 0.25], color: PAL.curb, noShadow: true });
  part({ pos: [0, -0.02, zRoad + 4], size: [big, 0.06, 8], color: PAL.asphalt, noShadow: true });
  for (let x = -60; x < 60; x += 4) part({ pos: [x, 0.012, zRoad + 4], size: [2, 0.01, 0.15], color: '#e8e4da', noShadow: true });

  // Nachbarn
  if (ort === 'luecke') {
    const H1 = 7.2 + R() * 1.6, H2 = 7.0 + R() * 2.0;
    neighbor(-W / 2 - 3.4, 6.8, H1, R);
    neighbor(W / 2 + 3.4, 6.8, H2, R);
    neighbor(-W / 2 - 10.2, 6.8, 7 + R() * 2, R);
    neighbor(W / 2 + 10.2, 6.8, 7 + R() * 2, R);
    // Hinterhöfe + Häuserreihe der Parallelstraße: gibt dem Bild Tiefe
    const zBack = hz - D / 2 - 3 - 9;
    for (let x = -27.2; x <= 27.3; x += 6.8) neighbor(x, 6.6, 6.6 + R() * 2.4, R, false, zBack, 7);
    for (let i = 0; i < 9; i++) {
      const x = (R() - 0.5) * 30;
      if (Math.abs(x) < W / 2 + 0.6) continue;           // nicht in die Lücke
      tree(x, hz - D / 2 - 1.5 - R() * 3, 0.7 + R() * 0.5, R, -1);
    }
  } else {
    for (let i = 0; i < 14; i++) {
      const a = R() * Math.PI * 2, r = 16 + R() * 18;
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 - 6;
      if (z > PD / 2 - 1) continue;
      tree(x, z, 0.8 + R() * 0.8, R, -1);
    }
    neighbor(-PW / 2 - 9, 8, 6.5, R, true);
    neighbor(PW / 2 + 9, 8, 6.2, R, true);
  }
  function neighbor(cx, w, h, R, detached, zz0, dd) {
    const c = NACHBAR[Math.floor(R() * NACHBAR.length)];
    const d = dd || (detached ? 9 : D + 1.5);
    const z = zz0 !== undefined ? zz0 : detached ? -4 : hz - 0.4;
    part({ pos: [cx, h / 2, z], size: [w, h, d], color: c, m: 'rough' });
    // Satteldach (zwei geneigte Platten)
    const rh = 2.6, half = d / 2 + 0.3, L = Math.hypot(half, rh) + 0.2, ang = Math.atan2(rh, half);
    for (const s of [-1, 1]) part({ pos: [cx, h + rh / 2, z + s * half / 2], size: [w + 0.4, 0.22, L], rot: [s * ang, 0, 0], color: '#6d3a2e' });
    part({ pos: [cx + w * 0.25, h + rh + 0.4, z], size: [0.6, 1.4, 0.6], color: '#7a3b2c' });
    // Fenster vorne
    const rows = Math.floor((h - 0.8) / 2.7), cols = Math.max(2, Math.floor(w / 2));
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x = cx - w / 2 + (k + 0.5) * (w / cols), y = 1.4 + r * 2.7, zz = z + d / 2;
      part({ pos: [x, y, zz + 0.04], size: [1.15, 1.55, 0.08], color: '#f2efe8', m: 'smooth' });
      part({ pos: [x, y, zz + 0.09], size: [0.95, 1.35, 0.04], m: NWIN, color: '#ffffff', noShadow: true });
    }
    part({ pos: [cx + w / 2 - 1.2, 1.1, z + d / 2 + 0.05], size: [1.1, 2.2, 0.1], color: '#4a3326', m: 'smooth' });
  }

  // ---------- Grundstück: Erde, Baugrube, Garten-Fläche
  const pitW = W + 0.8, pitD = D + 0.8;
  const pit = part({ pos: [0, -0.66, hz], size: [pitW, 1.2, pitD], color: PAL.dirt2, noShadow: true });
  // übrige Grundstücksfläche (Erde) in Streifen rund um die Grube
  const yard = [];
  const addYard = (x0, x1, z0, z1) => { if (x1 - x0 > 0.05 && z1 - z0 > 0.05) yard.push(part({ pos: [(x0 + x1) / 2, -0.66, (z0 + z1) / 2], size: [x1 - x0, 1.2, z1 - z0], color: PAL.dirt2, noShadow: true })); };
  addYard(-PW / 2, PW / 2, hz + pitD / 2, PD / 2);
  addYard(-PW / 2, PW / 2, -PD / 2, hz - pitD / 2);
  addYard(-PW / 2, -pitW / 2, hz - pitD / 2, hz + pitD / 2);
  addYard(pitW / 2, PW / 2, hz - pitD / 2, hz + pitD / 2);

  // Wildwuchs (Vorher-Zustand)
  const wild = [];
  const nWild = Math.round(PW * PD * 1.1);
  for (let i = 0; i < nWild; i++) {
    const x = (R() - 0.5) * (PW - 0.4), z = (R() - 0.5) * (PD - 0.4);
    const k = R();
    // im Winter: verschneite, blasse Pflanzen statt sattem Grün
    const cGrass = snow ? (R() < 0.5 ? '#a9b4a2' : '#d5dcd6') : R() < 0.5 ? PAL.leafDry : PAL.leaf2;
    const cBush = snow ? (R() < 0.6 ? '#dfe6e2' : '#8fa596') : PAL.leaf;
    if (k < 0.45) wild.push(part({ g: 'cone', m: 'leaf', pos: [x, 0.3, z], size: [0.35, 0.7 + R() * 0.6, 0.35], rot: [0, R() * 3, (R() - 0.5) * 0.4], color: col(cGrass, 1, R) }));
    else if (k < 0.8) { const s = 0.6 + R() * 0.9; wild.push(part({ g: 'ico', m: 'leaf', pos: [x, s * 0.35, z], size: [s * 1.2, s * 0.8, s], rot: [0, R() * 3, 0], color: col(cBush, snow ? 0.3 : 1, R) })); }
    else if (k < 0.93) { const s = 0.25 + R() * 0.35; wild.push(part({ g: 'ico', m: 'leaf', pos: [x, s * 0.3, z], size: [s * 1.3, s * 0.7, s], rot: [R(), R() * 3, R()], color: col(PAL.rubble, 1, R) })); }
    else { wild.push(part({ pos: [x, 0.15, z], size: [0.15, 0.3 + R() * 0.5, 0.15], rot: [(R() - 0.5) * 0.6, R() * 3, (R() - 0.5) * 0.6], color: col(PAL.woodDark, 1, R) })); }
  }
  // Erdoberfläche des Grundstücks (dunkler, wird beim Aufräumen sichtbar)
  const topsoil = [];
  for (const y of [pit, ...yard]) topsoil.push(part({ pos: [y.pos[0], -0.03, y.pos[2]], size: [y.size[0], 0.06, y.size[2]], color: col(snow ? PAL.snow : PAL.leafDry, 0.4, R), noShadow: true }));

  // ---------- Zeitplan
  let t = 0;
  const step = (id, label, dur, fn) => { const s = { id, label, t0: t, t1: t + dur }; fn(s); steps.push(s); t += dur; return s; };
  const intro = Number(spec.intro || 3.0);
  t = intro;

  // 1) Aufräumen: Welle von vorne nach hinten
  step('raeumen', 'Grundstück räumen', 5.5, s => {
    const zs = wild.map(w => w.pos[2]);
    const zMin = Math.min(...zs), zMax = Math.max(...zs);
    for (const w of wild) { w.out = s.t0 + 0.3 + (1 - (w.pos[2] - zMin) / (zMax - zMin + 1e-6)) * (s.t1 - s.t0 - 1.3) + R() * 0.3; w.outDur = 0.45; }
    for (const p of topsoil) { p.out = s.t1 - 0.6; p.outDur = 0.5; }
    for (let k = 0; k < 16; k++) cues.push({ t: s.t0 + 0.3 + k * (s.t1 - s.t0 - 1.0) / 16, type: 'swish', gain: 0.5 });
  });
  // 2) Baugrube
  step('aushub', 'Baugrube ausheben', 5, s => {
    pit.anim = 'sink'; pit.sy0 = 1.2; pit.size = [pitW, 0.62, pitD]; pit.pos = [0, -1.26 + 0.31, hz]; pit.t0 = s.t0 + 0.3; pit.dur = s.t1 - s.t0 - 0.8;
    cues.push({ t: s.t0 + 0.3, type: 'rumble', dur: s.t1 - s.t0 - 0.6, gain: 0.8 });
  });
  // 3) Bodenplatte (Beton, wird "gegossen")
  step('fundament', 'Bodenplatte gießen', 4.5, s => {
    const k = 5;
    for (let i = 0; i < k; i++) {
      const x0 = xL + (W * i) / k, x1 = xL + (W * (i + 1)) / k;
      part({ pos: [(x0 + x1) / 2, (Y0 - 0.64) / 2, hz], size: [x1 - x0 + 0.002, Y0 + 0.64, D], color: col(PAL.concrete, 0.15, R), anim: 'growx', t0: s.t0 + 0.3 + i * 0.65, dur: 0.75 });
    }
    cues.push({ t: s.t0 + 0.3, type: 'pour', dur: 3.3, gain: 0.9 });
  });

  // 4..) Geschosse
  const walls = ['F', 'R', 'B', 'L'];
  const wallSegs = []; // für den Putz
  const glassParts = [];
  for (let g = 0; g < n; g++) {
    const yb = Y0 + g * (SH + SLAB);
    const per = walls.map(w => {
      const f = wallFrame(P, w);
      const ops = openingsFor(P, w, g);
      const lint = ops.filter(o => o.v1 < SH - 0.01).map(o => ({ u0: Math.max(0, o.u0 - 0.25), u1: Math.min(f.len, o.u1 + 0.25), v0: o.v1, v1: o.v1 + BH }));
      return { w, f, ops, lint, courses: wallCourses(f.len, SH, ops, lint) };
    });
    const label = n === 1 ? 'Wände mauern' : g === 0 ? 'Erdgeschoss mauern' : g === 1 ? 'Obergeschoss mauern' : `${g + 1}. Geschoss mauern`;
    const nC = Math.round(SH / BH);
    step('mauern' + g, label, g === 0 ? 10 : 8, s => {
      const span = s.t1 - s.t0 - 0.9;
      for (let c = 0; c < nC; c++) {
        const ct0 = s.t0 + 0.2 + (c / nC) * span, cdur = span / nC;
        // alle Steine dieser Lage, einmal rund ums Haus
        const blocks = [];
        for (const W_ of per) {
          const cr = W_.courses[c];
          for (const [a, b] of cr.segs) for (const [u0, u1] of blocksInSeg(a, b, c)) blocks.push({ W_, u0, u1, v0: cr.v0 });
        }
        blocks.forEach((bk, i) => {
          const L = bk.u1 - bk.u0, um = (bk.u0 + bk.u1) / 2;
          const [x, z] = at(bk.W_.f, um);
          const vert = bk.W_.w === 'L' || bk.W_.w === 'R';
          part({ g: 'rbox', pos: [x, yb + bk.v0 + BH / 2, z], size: vert ? [T - 0.01, BH - 0.012, L - 0.012] : [L - 0.012, BH - 0.012, T - 0.01],
            color: col(P.wallCol, 0.5, R), anim: 'drop', drop: 1.6, t0: ct0 + (i / blocks.length) * cdur, dur: 0.38 });
          counts.steine++;
        });
        // Stürze über Fenstern/Türen
        for (const W_ of per) for (const l of W_.lint) {
          if (Math.abs(l.v0 - c * BH) > 1e-6) continue;
          const [x, z] = at(W_.f, (l.u0 + l.u1) / 2);
          const vert = W_.w === 'L' || W_.w === 'R';
          part({ pos: [x, yb + l.v0 + BH / 2, z], size: vert ? [T, BH - 0.01, l.u1 - l.u0] : [l.u1 - l.u0, BH - 0.01, T], color: col(PAL.concrete, 0.2, R), anim: 'drop', drop: 2.4, t0: ct0 + cdur * 0.5, dur: 0.45 });
          cues.push({ t: ct0 + cdur * 0.5 + 0.33, type: 'thud', gain: 0.5 });
        }
        for (let k = 0; k < 4; k++) cues.push({ t: ct0 + 0.28 + (k * cdur) / 4, type: 'clack', gain: 0.55 + 0.1 * (k % 2) });
      }
      for (const W_ of per) wallSegs.push({ ...W_, yb });
    });
    // Decke / Dachplatte
    const top = g === n - 1;
    if (!top || P.H.dach === 'flach') {
      step(top ? 'dachplatte' + g : 'decke' + g, top ? 'Dachplatte legen' : 'Decke legen', 4, s => {
        const k = Math.max(3, Math.round(D / 2));
        for (let i = 0; i < k; i++) {
          const z0 = zB + (D * i) / k, z1 = zB + (D * (i + 1)) / k;
          part({ pos: [0, yb + SH + SLAB / 2, (z0 + z1) / 2], size: [W + (top ? 0.3 : 0), SLAB, z1 - z0 - 0.01], color: col(PAL.concrete, 0.12, R), anim: 'drop', drop: 5, t0: s.t0 + 0.2 + i * ((s.t1 - s.t0 - 1.0) / k), dur: 0.6 });
          cues.push({ t: s.t0 + 0.2 + i * ((s.t1 - s.t0 - 1.0) / k) + 0.43, type: 'thud', gain: 0.9 });
          counts.teile++;
        }
      });
    }
  }
  const yTop = Y0 + n * SH + (n - 1) * SLAB; // Oberkante Mauerwerk oberstes Geschoss

  // Dach
  let roofTop = yTop + SLAB;
  if (P.H.dach === 'sattel') {
    const pitch = 38 * Math.PI / 180, half = W / 2, rh = half * Math.tan(pitch);
    roofTop = yTop + rh + 0.3;
    step('giebel', 'Giebel mauern', 4, s => {
      // Giebeldreiecke vorne + hinten
      const nC = Math.floor(rh / BH);
      for (const w of ['F', 'B']) {
        const f = wallFrame(P, w);
        for (let c = 0; c < nC; c++) {
          const v = c * BH, hw = half * (1 - (v + BH) / rh);
          if (hw < 0.2) break;
          const a = half - hw, b = half + hw;
          blocksInSeg(a, b, c).forEach(([u0, u1], i) => {
            const [x, z] = at(f, (u0 + u1) / 2);
            part({ g: 'rbox', pos: [x, yTop + v + BH / 2, z], size: [u1 - u0 - 0.012, BH - 0.012, T - 0.01], color: col(P.wallCol, 0.5, R), anim: 'drop', drop: 1.6, t0: s.t0 + 0.2 + (c / nC) * (s.t1 - s.t0 - 1.0) + i * 0.03, dur: 0.38 });
            counts.steine++;
          });
          wallSegs.push({ w, f, gable: true, yb: yTop, courses: [{ v0: v, v1: v + BH, segs: [[a, b]] }] });
        }
        for (let k = 0; k < 3; k++) cues.push({ t: s.t0 + 0.4 + k * 0.9, type: 'clack', gain: 0.5 });
      }
    });
    step('dachstuhl', 'Dachstuhl aufrichten', 4, s => {
      const L = Math.hypot(half + 0.5, rh + 0.35);
      const k = Math.round((D + 0.6) / 0.75);
      for (let i = 0; i <= k; i++) {
        const z = zB - 0.3 + (i * (D + 0.6)) / k;
        for (const sd of [-1, 1]) {
          part({ pos: [sd * (half + 0.5) / 2 - sd * 0.02, yTop + rh / 2 - 0.12, z], size: [L, 0.2, 0.08], rot: [0, 0, -sd * pitch], color: col(PAL.wood, 0.3, R), anim: 'drop', drop: 3, t0: s.t0 + 0.2 + (i / k) * (s.t1 - s.t0 - 1.0), dur: 0.45 });
        }
        if (i % 2 === 0) cues.push({ t: s.t0 + 0.2 + (i / k) * (s.t1 - s.t0 - 1.0) + 0.32, type: 'knock', gain: 0.6 });
      }
      part({ pos: [0, yTop + rh + 0.02, hz], size: [0.16, 0.22, D + 0.7], color: PAL.wood, anim: 'drop', drop: 3, t0: s.t0 + 0.1, dur: 0.5 });
    });
    step('dach', 'Dach decken', 5, s => {
      const L = Math.hypot(half + 0.55, rh + 0.4);
      const rows = 10;
      const tileCol = P.H.dachfarbe ? (FASSADE[P.H.dachfarbe] || P.H.dachfarbe) : (R() < 0.5 ? PAL.tile : PAL.tileAnth);
      for (let r = 0; r < rows; r++) {
        for (const sd of [-1, 1]) {
          const f0 = r / rows, f1 = (r + 1) / rows;
          const dx = Math.cos(pitch) * L, dy = Math.sin(pitch) * L;
          const xa = sd * (half + 0.55) - sd * dx * f0, ya = yTop - 0.3 + dy * f0 + 0.16;
          const xb = sd * (half + 0.55) - sd * dx * f1, yb2 = yTop - 0.3 + dy * f1 + 0.16;
          part({ pos: [(xa + xb) / 2, (ya + yb2) / 2, hz], size: [L / rows + 0.04, 0.07, D + 0.9], rot: [0, 0, -sd * pitch], color: col(tileCol, 0.25, R), m: 'smooth', anim: 'drop', drop: 1.4, t0: s.t0 + 0.2 + (r / rows) * (s.t1 - s.t0 - 1.2) + (sd > 0 ? 0.12 : 0), dur: 0.4 });
        }
        cues.push({ t: s.t0 + 0.2 + (r / rows) * (s.t1 - s.t0 - 1.2) + 0.3, type: 'clack', gain: 0.45 });
      }
      part({ pos: [0, roofTop - 0.12, hz], size: [0.34, 0.16, D + 0.95], color: col(tileCol, 0.1, R), m: 'smooth', anim: 'drop', drop: 1.4, t0: s.t1 - 0.9, dur: 0.45 });
    });
  } else {
    step('attika', 'Dach abdichten', 3.5, s => {
      // umlaufende Brüstung + Abdeckung
      const segs = [[xL - 0.15, xR + 0.15, zF + 0.15 - 0.12, 'x'], [xL - 0.15, xR + 0.15, zB - 0.15 + 0.12, 'x'], [zB - 0.15, zF + 0.15, xL - 0.15 + 0.12, 'z'], [zB - 0.15, zF + 0.15, xR + 0.15 - 0.12, 'z']];
      segs.forEach(([a, b, c, ax], i) => {
        const L = b - a, m = (a + b) / 2;
        const pos = ax === 'x' ? [m, yTop + SLAB + 0.25, c] : [c, yTop + SLAB + 0.25, m];
        const size = ax === 'x' ? [L, 0.5, 0.24] : [0.24, 0.5, L];
        part({ pos, size, color: col(P.fasCol || PAL.concrete, 0.05, R), anim: 'grow', t0: s.t0 + 0.2 + i * 0.4, dur: 0.6 });
        part({ pos: [pos[0], pos[1] + 0.27, pos[2]], size: ax === 'x' ? [L + 0.04, 0.05, 0.3] : [0.3, 0.05, L + 0.04], color: PAL.anth, m: 'metal', anim: 'drop', drop: 1, t0: s.t0 + 1.9 + i * 0.25, dur: 0.35 });
      });
      part({ pos: [0, yTop + SLAB + 0.02, hz], size: [W - 0.2, 0.03, D - 0.2], color: '#5a5f66', anim: 'growz', t0: s.t0 + 0.5, dur: 1.6, noShadow: true });
      cues.push({ t: s.t0 + 0.3, type: 'thud', gain: 0.5 }, { t: s.t0 + 2.2, type: 'clack', gain: 0.5 });
    });
    roofTop = yTop + SLAB + 0.55;
  }

  // Fenster + Türen
  step('fenster', 'Fenster und Tür einsetzen', 5, s => {
    const all = [];
    for (let g = 0; g < n; g++) {
      const yb = Y0 + g * (SH + SLAB);
      for (const w of walls) { const f = wallFrame(P, w); for (const o of openingsFor(P, w, g)) all.push({ f, o, yb, w }); }
    }
    all.forEach(({ f, o, yb, w }, i) => {
      const t0 = s.t0 + 0.2 + (i / Math.max(1, all.length)) * (s.t1 - s.t0 - 1.0);
      const vert = w === 'L' || w === 'R';
      const wid = o.u1 - o.u0, hgt = o.v1 - o.v0, um = (o.u0 + o.u1) / 2, vm = yb + (o.v0 + o.v1) / 2;
      const [x, z] = at(f, um, 0.02);
      const from = [f.nrm[0] * 0.9, 0, f.nrm[1] * 0.9];
      const S = (a, b) => (vert ? [b, a[1], a[0]] : a);
      const fw = 0.07;
      // Rahmen
      const frame = [[0, hgt / 2 - fw / 2, wid, fw], [0, -hgt / 2 + fw / 2, wid, fw], [-wid / 2 + fw / 2, 0, fw, hgt], [wid / 2 - fw / 2, 0, fw, hgt]];
      for (const [du, dv, sw, sh] of frame) {
        const px = x + f.d[0] * du, pz = z + f.d[1] * du;
        const sz = S([sw, sh, 0.14], 0.14);
        part({ pos: [px, vm + dv, pz], size: vert ? [0.14, sh, sw] : [sw, sh, 0.14], color: PAL.anth, m: 'smooth', anim: 'slide', from, t0, dur: 0.55 });
      }
      if (o.type === 'door') {
        part({ pos: [x, vm, z], size: vert ? [0.06, hgt - fw, wid - fw] : [wid - fw, hgt - fw, 0.06], color: P.accent, m: 'smooth', anim: 'slide', from, t0: t0 + 0.1, dur: 0.55 });
        const [hx, hzz] = at(f, um + wid * 0.32, 0.07);
        part({ pos: [hx, vm, hzz], size: vert ? [0.05, 0.5, 0.05] : [0.05, 0.5, 0.05], color: '#c9ccd1', m: 'metal', anim: 'pop', t0: t0 + 0.6, dur: 0.3 });
      } else {
        const gm = GLASS[i % 3];
        const gp = part({ pos: [x, vm, z], size: vert ? [0.03, hgt - fw * 1.6, wid - fw * 1.6] : [wid - fw * 1.6, hgt - fw * 1.6, 0.03], m: gm, color: '#ffffff', anim: 'slide', from, t0: t0 + 0.12, dur: 0.55, noShadow: true });
        glassParts.push(gp);
        if (wid > 1.6) { // Sprosse bei breiten Fenstern
          part({ pos: [x, vm, z], size: vert ? [0.1, hgt - fw, 0.06] : [0.06, hgt - fw, 0.1], color: PAL.anth, m: 'smooth', anim: 'slide', from, t0: t0 + 0.15, dur: 0.55 });
        }
      }
      cues.push({ t: t0 + 0.45, type: 'pop', gain: 0.5 });
      counts.teile++;
    });
  });

  // Putz / Fassade: Lage für Lage von unten nach oben
  if (P.fasCol) {
    step('fassade', 'Fassade verputzen', 4.5, s => {
      const items = [];
      for (const ws of wallSegs) for (const cr of ws.courses) for (const [a, b] of cr.segs) items.push({ ws, cr, a, b, y: ws.yb + cr.v0 });
      const yMin = Math.min(...items.map(i => i.y)), yMax = Math.max(...items.map(i => i.y));
      const accentWall = P.H.akzent && P.H.akzent !== 'keine' && P.ort !== 'luecke' ? 'R' : null;
      for (const it of items) {
        const { ws, cr, a, b } = it;
        const [x, z] = at(ws.f, (a + b) / 2, P.T / 2 + 0.012);
        const vert = ws.w === 'L' || ws.w === 'R';
        const L = b - a;
        const c = ws.w === accentWall ? P.accent : P.fasCol;
        part({ pos: [x, ws.yb + cr.v0 + BH / 2, z], size: vert ? [0.024, BH + 0.002, L + (ws.gable ? 0 : 0.02)] : [L + (ws.gable ? 0 : 0.02), BH + 0.002, 0.024], color: col(c, 0.04, R), m: 'smooth',
          anim: 'growx' === 'x' ? 'grow' : 'grow', t0: s.t0 + 0.2 + ((it.y - yMin) / (yMax - yMin + 1e-6)) * (s.t1 - s.t0 - 1.2), dur: 0.35, noShadow: true });
      }
      // Fensterbänke
      cues.push({ t: s.t0 + 0.2, type: 'spray', dur: s.t1 - s.t0 - 0.8, gain: 0.7 });
    });
  }

  // Pool (nur freistehend): seitlich neben dem Haus, gut sichtbar von vorne
  const pool = spec.pool && P.side >= 4.5 ? (() => {
    const x0 = W / 2 + 1.0, x1 = PW / 2 - 0.7, l = Math.min(6.5, D - 1);
    return { x0, x1, z0: hz - l / 2, z1: hz + l / 2, cx: (x0 + x1) / 2, cz: hz, w: x1 - x0, l };
  })() : null;
  const noGrass = (x, z) => pool && x > pool.x0 - 0.45 && x < pool.x1 + 0.45 && z > pool.z0 - 0.45 && z < pool.z1 + 1.9;

  // Garten
  step('garten', 'Garten anlegen', 6, s => {
    const s0 = s.t0 + 0.2, span = s.t1 - s.t0 - 0.6;
    // Graben um das Haus auffüllen
    pit.anim = 'sink'; // bleibt "sink", zweite Bewegung über eigenes Teil
    const fillP = part({ pos: [0, -0.66 + 0.29, hz], size: [pitW, 1.2 - 0.02, pitD], color: PAL.dirt2, anim: 'grow', t0: s0, dur: 0.8, noShadow: true });
    fillP.anim = 'sink'; fillP.sy0 = 0.62; fillP.size = [pitW, 1.18, pitD]; fillP.pos = [0, -1.26 + 0.59, hz];
    // Rasen in Kacheln, von vorne nach hinten
    const tiles = [];
    const step_ = 1.0;
    for (let x = -PW / 2 + step_ / 2; x < PW / 2; x += step_) for (let z = -PD / 2 + step_ / 2; z < PD / 2; z += step_) {
      if (Math.abs(x) < W / 2 + 0.05 && Math.abs(z - hz) < D / 2 + 0.05) continue;
      if (noGrass(x, z)) continue;
      tiles.push([x, z]);
    }
    const zMaxT = PD / 2;
    tiles.forEach(([x, z]) => {
      const k = (zMaxT - z) / PD;
      part({ pos: [x, 0.0, z], size: [step_ + 0.005, 0.06, step_ + 0.005], color: col(snow ? PAL.snow : PAL.grass, 0.35, R), anim: 'pop', t0: s0 + 0.7 + k * span * 0.55 + R() * 0.15, dur: 0.35, noShadow: true });
    });
    // Weg zur Tür
    const fF = wallFrame(P, 'F');
    const door = openingsFor(P, 'F', 0).find(o => o.type === 'door');
    if (door) {
      const [dx] = at(fF, (door.u0 + door.u1) / 2);
      const n_ = Math.max(2, Math.round((PD / 2 - zF) / 0.6));
      for (let i = 0; i < n_; i++) {
        const z = zF + 0.4 + i * ((PD / 2 - zF - 0.4) / n_);
        part({ pos: [dx + (i % 2 ? 0.08 : -0.08), 0.05, z + 0.25], size: [1.0, 0.06, 0.42], color: col(PAL.stone, 0.4, R), m: 'smooth', anim: 'pop', t0: s0 + 1.2 + i * 0.12, dur: 0.3 });
      }
      cues.push({ t: s0 + 1.3, type: 'pop', gain: 0.4 });
    }
    // Bäume, Hecken, Lampen
    const spots = [];
    if (P.ort === 'luecke') {
      spots.push([-W / 2 + 0.6, zF + 1.2, 'busch'], [W / 2 - 0.6, zF + 1.2, 'busch'], [-W / 2 + 0.7, zB - 1.4, 'baum'], [W / 2 - 0.7, zB - 1.8, 'busch'], [W / 2 - 0.5, PD / 2 - 0.4, 'lampe']);
    } else {
      spots.push([-PW / 2 + 1.2, PD / 2 - 1.2, 'baum'], [PW / 2 - 1.4, -PD / 2 + 1.5, 'baum'], [PW / 2 - 1.2, PD / 2 - 1.4, 'busch'], [-PW / 2 + 1.3, hz - 1, 'busch'], [-W / 2 - 1.2, zF + 0.8, 'lampe'], [W / 2 + 1.2, zF + 0.8, 'lampe']);
      // Hecke an der Grundstücksgrenze (hinten + Seiten)
      for (let x = -PW / 2 + 0.5; x < PW / 2; x += 1.0) part({ g: 'rbox', m: 'leaf', pos: [x, 0.55, -PD / 2 + 0.35], size: [1.02, 1.1, 0.7], color: col(PAL.leaf, 0.5, R), anim: 'grow', t0: s0 + 1.5 + R() * 1.5, dur: 0.6 });
    }
    spots.forEach(([x, z, kind], i) => {
      const t0 = s0 + 1.6 + i * 0.35;
      if (kind === 'baum') tree(x, z, 1.0 + R() * 0.3, R, t0);
      else if (kind === 'busch') { const sz = 0.9 + R() * 0.4; part({ g: 'ico', m: 'leaf', pos: [x, sz * 0.42, z], size: [sz * 1.2, sz * 0.9, sz], color: col(PAL.leaf2, 0.6, R), anim: 'pop', t0, dur: 0.5 }); }
      else if (kind === 'lampe') {
        part({ g: 'cyl', m: 'metal', pos: [x, 0.5, z], size: [0.09, 1.0, 0.09], color: PAL.anth, anim: 'grow', t0, dur: 0.4 });
        part({ g: 'sphere', m: LAMP, pos: [x, 1.08, z], size: [0.22, 0.22, 0.22], color: '#ffffff', anim: 'pop', t0: t0 + 0.3, dur: 0.3, noShadow: true });
      }
      cues.push({ t: t0 + 0.25, type: 'pop', gain: 0.35 });
    });
    // Außenlampen neben der Tür
    if (door) {
      const [lx, lz] = at(fF, door.u1 + 0.25, 0.2);
      part({ g: 'sphere', m: LAMP, pos: [lx, Y0 + 2.0, lz], size: [0.16, 0.16, 0.16], color: '#ffffff', anim: 'pop', t0: s.t1 - 1.0, dur: 0.3, noShadow: true });
    }
  });

  if (pool) step('pool', 'Pool bauen', Number(spec.poolDauer || 6.5), s => {
    const { x0, x1, z0, z1, cx, cz, w, l } = pool;
    const t0 = s.t0 + 0.2;
    // Aushub: dunkle Grube öffnet sich von vorne nach hinten
    part({ pos: [cx, 0.0, cz], size: [w + 0.1, 0.05, l + 0.1], color: '#3e3026', anim: 'growz', t0, dur: 1.1, noShadow: true });
    cues.push({ t: t0, type: 'rumble', dur: 1.3, gain: 0.6 });
    // Fliesen-Boden (hellblau)
    part({ pos: [cx, 0.03, cz], size: [w, 0.03, l], color: '#a9dbe6', m: 'smooth', anim: 'pop', t0: t0 + 1.2, dur: 0.4, noShadow: true });
    // Beckenrand: Steine rundherum, einer nach dem anderen
    const rim = [];
    const sw = 0.5, rw = 0.32;
    for (let x = x0 - rw / 2; x < x1 + rw / 2 - 0.01; x += sw) { rim.push([x + sw / 2, z1 + rw / 2, sw, rw]); }
    for (let z = z1; z > z0 + 0.01; z -= sw) { rim.push([x1 + rw / 2, z - sw / 2, rw, sw]); }
    for (let x = x1 + rw / 2; x > x0 - rw / 2 + 0.01; x -= sw) { rim.push([x - sw / 2, z0 - rw / 2, sw, rw]); }
    for (let z = z0; z < z1 - 0.01; z += sw) { rim.push([x0 - rw / 2, z + sw / 2, rw, sw]); }
    const rimSpan = 2.0;
    rim.forEach(([x, z, sx, sz], i) => {
      const tt = t0 + 1.4 + (i / rim.length) * rimSpan;
      part({ g: 'rbox', pos: [x, 0.08, z], size: [sx - 0.02, 0.14, sz - 0.02], color: col('#e9e4da', 0.05, R), m: 'smooth', anim: 'drop', t0: tt, dur: 0.35, drop: 1.2, noCount: true });
    });
    for (let k = 0; k < 8; k++) cues.push({ t: t0 + 1.4 + (k / 8) * rimSpan + 0.25, type: 'clack', gain: 0.4 });
    // Wasser läuft ein
    const tw = t0 + 1.4 + rimSpan + 0.2;
    part({ pos: [cx, 0.07, cz], size: [w, 0.05, l], color: '#36a9dc', m: POOL, anim: 'growz', t0: tw, dur: 1.8, noShadow: true });
    cues.push({ t: tw, type: 'pour', dur: 2.0, gain: 0.7 });
    // Holzdeck vor dem Becken + zwei Liegen
    const dz0 = z1 + rw + 0.05, dz1 = dz0 + 1.35;
    const boards = Math.round((x1 - x0 + 0.6) / 0.25);
    for (let i = 0; i < boards; i++) {
      const x = x0 - 0.3 + (i + 0.5) * ((x1 - x0 + 0.6) / boards);
      part({ pos: [x, 0.05, (dz0 + dz1) / 2], size: [(x1 - x0 + 0.6) / boards - 0.03, 0.06, dz1 - dz0], color: col(PAL.wood, 0.12, R), m: 'smooth', anim: 'growz', t0: tw + 0.4 + i * 0.05, dur: 0.35 });
    }
    cues.push({ t: tw + 0.5, type: 'knock', gain: 0.5 }, { t: tw + 1.1, type: 'knock', gain: 0.45 });
    for (const [k, lx] of [[0, x0 + w * 0.28], [1, x0 + w * 0.72]]) {
      const tt = tw + 1.5 + k * 0.3;
      part({ pos: [lx, 0.22, (dz0 + dz1) / 2 + 0.1], size: [0.62, 0.1, 1.0], color: '#f5f3ee', m: 'smooth', anim: 'pop', t0: tt, dur: 0.35 });
      part({ pos: [lx, 0.42, dz0 + 0.12], size: [0.62, 0.1, 0.5], rot: [0.9, 0, 0], color: '#f5f3ee', m: 'smooth', anim: 'pop', t0: tt + 0.1, dur: 0.35 });
      cues.push({ t: tt + 0.2, type: 'pop', gain: 0.35 });
    }
  });

  function tree(x, z, s, R, t0) {
    const anim = t0 < 0 ? 'pre' : 'grow';
    const h = 1.6 * s;
    part({ g: 'cyl', pos: [x, h / 2, z], size: [0.22 * s, h, 0.22 * s], color: col(PAL.trunk, 0.4, R), anim, t0, dur: 0.6 });
    const k = 2 + Math.floor(R() * 2);
    for (let i = 0; i < k; i++) {
      const r = (1.1 + R() * 0.5) * s;
      part({ g: 'ico', m: 'leaf', pos: [x + (R() - 0.5) * 0.6 * s, h + r * 0.35 + i * 0.35 * s, z + (R() - 0.5) * 0.6 * s], size: [r * 1.4, r * 1.2, r * 1.4], rot: [0, R() * 3, 0], color: col(snow ? '#7d9c86' : PAL.leaf, 0.6, R), anim: anim === 'pre' ? 'pre' : 'pop', t0: t0 + 0.4 + i * 0.12, dur: 0.5 });
    }
  }

  // Abend + Fertig
  const dusk = step('abend', spec.fertigText || 'Fertig!', Number(spec.abend || 6.5), s => {
    cues.push({ t: s.t0 + 0.2, type: 'riser', dur: 1.6, gain: 0.7 }, { t: s.t0 + 1.9, type: 'ding', gain: 0.9 });
  });
  const endDur = Number(spec.ende?.dauer || 3.2);
  const end = { t0: t, t1: t + endDur };
  t += endDur;
  const duration = t;

  // Lichter der Fenster (drei Wellen) + Lampen
  const lights = { t0: dusk.t0 + 1.6, t1: dusk.t0 + 3.2 };

  return { P, steps, cues, counts, duration, intro, dusk, end, lights, roofTop, yTop, pool, warnings: [] };
}


// ------------------------------------------------------------------ Baumaschinen (Bagger, Kran)
// Wenige bewegte Objekte: normale Meshes in Gruppen, Stellung rein aus t berechnet.
const RIGS = [];
const RIGMAT = {
  yellow: new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.5, metalness: 0.15 }),
  dark: new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: '#8d9399', roughness: 0.45, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: '#7f9db0', roughness: 0.1, metalness: 0.3, envMap: ENV, envMapIntensity: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.6 }),
  concrete: new THREE.MeshStandardMaterial({ color: '#a9a59c', roughness: 0.9 }),
  cable: new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.6 }),
};
const RIGBOX = new THREE.BoxGeometry(1, 1, 1);
function rbox(parent, mat, size, pos, rot) {
  const m = new THREE.Mesh(RIGBOX, mat);
  m.scale.set(...size); m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
// Stab von a nach b (für Gitter)
function strut(parent, mat, a, b, th) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = new THREE.Mesh(RIGBOX, mat);
  const len = A.distanceTo(B);
  m.scale.set(th, th, len);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.lookAt(B.x + parent.position.x * 0, B.y, B.z);
  m.castShadow = true;
  parent.add(m);
  // lookAt arbeitet in Weltkoordinaten; Gruppen stehen beim Bauen im Ursprung, darum passt es
  return m;
}

function makeExcavator() {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    rbox(g, RIGMAT.dark, [0.42, 0.5, 2.3], [sx * 0.62, 0.25, 0]);
    for (let i = 0; i < 5; i++) rbox(g, RIGMAT.steel, [0.44, 0.18, 0.18], [sx * 0.62, 0.12, -0.9 + i * 0.45], [Math.PI / 4, 0, 0]);
  }
  const turret = new THREE.Group(); turret.position.y = 0.55; g.add(turret);
  rbox(turret, RIGMAT.yellow, [1.5, 0.62, 1.7], [0, 0.31, 0.15]);
  rbox(turret, RIGMAT.dark, [1.5, 0.5, 0.42], [0, 0.3, 1.0]);
  rbox(turret, RIGMAT.yellow, [0.85, 1.0, 0.95], [-0.3, 1.12, -0.2]);
  rbox(turret, RIGMAT.glass, [0.72, 0.62, 0.03], [-0.3, 1.22, -0.68]);
  rbox(turret, RIGMAT.glass, [0.03, 0.55, 0.7], [-0.73, 1.2, -0.2]);
  const boom = new THREE.Group(); boom.position.set(0.32, 0.55, -0.7); turret.add(boom);
  rbox(boom, RIGMAT.yellow, [0.24, 0.3, 2.0], [0, 0, -1.0]);
  const stick = new THREE.Group(); stick.position.set(0, 0, -2.0); boom.add(stick);
  rbox(stick, RIGMAT.yellow, [0.2, 0.22, 1.45], [0, 0, -0.72]);
  const bucket = new THREE.Group(); bucket.position.set(0, 0, -1.45); stick.add(bucket);
  rbox(bucket, RIGMAT.dark, [0.6, 0.42, 0.5], [0, -0.12, -0.18]);
  for (let i = 0; i < 4; i++) rbox(bucket, RIGMAT.steel, [0.08, 0.08, 0.16], [-0.22 + i * 0.147, -0.36, -0.38]);
  scene.add(g);
  return { g, turret, boom, stick, bucket };
}

function makeCrane(H, jibL, cjL, wallCol) {
  const g = new THREE.Group();
  const tower = new THREE.Group(); g.add(tower);
  const a = 0.6, sec = 1.5, nSec = Math.max(4, Math.round(H / sec));
  const Ht = nSec * sec;
  rbox(tower, RIGMAT.concrete, [2.2, 0.5, 2.2], [0, 0.25, 0]);
  for (const [x, z] of [[-a, -a], [a, -a], [a, a], [-a, a]]) rbox(tower, RIGMAT.yellow, [0.1, Ht, 0.1], [x, 0.5 + Ht / 2, z]);
  for (let i = 0; i < nSec; i++) {
    const y0 = 0.5 + i * sec, y1 = y0 + sec;
    const faces = [[[-a, -a], [a, -a]], [[a, -a], [a, a]], [[a, a], [-a, a]], [[-a, a], [-a, -a]]];
    faces.forEach(([p, q], k) => {
      const flip = (i + k) % 2;
      strut(tower, RIGMAT.yellow, [p[0], flip ? y0 : y1, p[1]], [q[0], flip ? y1 : y0, q[1]], 0.06);
    });
  }
  const top = 0.5 + Ht;
  const slew = new THREE.Group(); slew.position.y = top; g.add(slew);
  rbox(slew, RIGMAT.yellow, [1.4, 0.5, 1.4], [0, 0.25, 0]);
  rbox(slew, RIGMAT.white, [0.9, 1.0, 1.0], [0.95, 0.6, 0.3]);
  rbox(slew, RIGMAT.glass, [0.03, 0.6, 0.8], [1.41, 0.7, 0.3]);
  rbox(slew, RIGMAT.yellow, [0.12, 2.4, 0.12], [0, 1.7, 0]);
  // Ausleger (nach +z) und Gegenausleger (nach -z), dreieckiges Gitter
  const jb = 0.45, jh = 0.75, y0 = 0.55;
  for (const sx of [-1, 1]) rbox(slew, RIGMAT.yellow, [0.08, 0.08, jibL + cjL], [sx * jb, y0, (jibL - cjL) / 2]);
  rbox(slew, RIGMAT.yellow, [0.08, 0.08, jibL + cjL], [0, y0 + jh, (jibL - cjL) / 2]);
  for (let z = -cjL; z < jibL - 0.01; z += 1.0) {
    for (const sx of [-1, 1]) strut(slew, RIGMAT.yellow, [sx * jb, y0, z], [0, y0 + jh, z + 0.5], 0.05);
    for (const sx of [-1, 1]) strut(slew, RIGMAT.yellow, [0, y0 + jh, z + 0.5], [sx * jb, y0, z + 1.0], 0.05);
  }
  // Abspannung zur Turmspitze
  strut(slew, RIGMAT.steel, [0, 2.9, 0], [0, y0 + jh, jibL * 0.7], 0.04);
  strut(slew, RIGMAT.steel, [0, 2.9, 0], [0, y0 + jh, -cjL + 0.4], 0.04);
  // Gegengewicht
  rbox(slew, RIGMAT.concrete, [1.3, 0.9, 1.4], [0, y0 - 0.3, -cjL + 0.9]);
  // Laufkatze, Seil, Haken, Last
  const trolley = new THREE.Group(); trolley.position.set(0, y0 - 0.1, jibL * 0.6); slew.add(trolley);
  rbox(trolley, RIGMAT.dark, [0.8, 0.2, 0.6], [0, 0, 0]);
  const rope = rbox(trolley, RIGMAT.cable, [0.03, 1, 0.03], [0, -0.5, 0]);
  const hook = new THREE.Group(); trolley.add(hook);
  rbox(hook, RIGMAT.dark, [0.3, 0.35, 0.3], [0, 0, 0]);
  rbox(hook, RIGMAT.steel, [1.0, 0.12, 1.0], [0, -0.75, 0]);
  for (let i = 0; i < 4; i++) rbox(hook, new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.9 }), [0.92, 0.22, 0.92], [0, -0.58 + i * 0.23, 0]);
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) strut(hook, RIGMAT.cable, [0, 0, 0], [x, -0.7, z], 0.02);
  scene.add(g);
  return { g, tower, slew, trolley, rope, hook, top, Ht };
}

function buildRigs(W) {
  const { P, steps } = W;
  const S = id => steps.find(s => s.id === id);
  const rae = S('raeumen'), aus = S('aushub'), fun = S('fundament');
  const luecke = P.ort === 'luecke';
  // Bagger: kommt von der Straße, räumt von vorne nach hinten, hebt die Grube aus, fährt wieder weg
  if (rae && aus && fun && W.spec.bagger !== false) {
    const ex = makeExcavator();
    const sc = luecke ? 1.0 : 1.25;
    ex.g.scale.setScalar(sc);
    const zStreet = P.PD / 2 + 4.5, zFront = P.PD / 2 - 1.2 * sc;
    const zDig = P.zB - 1.5 * sc;                     // gräbt von hinten, Blick zur Kamera
    const xLane = 0;
    const pitD = P.D + 0.8, pit0 = aus.t0 + 0.3, pitDur = aus.t1 - aus.t0 - 0.8;
    const tOut0 = aus.t1 - 1.7, tOut1 = fun.t0 + 0.35;
    RIGS.push(t => {
      const g = ex.g;
      g.visible = t > rae.t0 - 0.9 && t < tOut1 + 0.1;
      if (!g.visible) return;
      let z, rotY = 0, swing = 0, boomA = 0.35, stickA = -1.25, bucketA = -0.5;
      if (t < rae.t0 + 0.4) z = lerp(zStreet, zFront, eInOut(clamp((t - rae.t0 + 0.9) / 1.3)));
      else if (t < rae.t1 - 0.2) {
        const p = clamp((t - rae.t0 - 0.4) / (rae.t1 - rae.t0 - 1.0));
        z = lerp(zFront, zDig, p);
        const ph = t * 4.2;
        boomA = 0.25 + 0.15 * Math.sin(ph); stickA = -1.4 + 0.35 * Math.sin(ph + 1.2); bucketA = -0.6 + 0.5 * Math.sin(ph + 2.2);
        swing = 0.25 * Math.sin(t * 1.7);
      } else if (t < tOut0) {
        z = zDig;
        rotY = Math.PI * eInOut(clamp((t - rae.t1 + 0.2) / 0.9));   // umdrehen
        const ph = Math.max(0, t - aus.t0 - 0.2) * 3.4;
        const dig = clamp((t - aus.t0 - 0.2) / 0.3);
        boomA = lerp(0.35, 0.45 + 0.3 * Math.sin(ph), dig); stickA = lerp(-1.25, -1.0 - 0.5 * Math.sin(ph + 0.9), dig);
        bucketA = lerp(-0.5, -0.3 - 0.7 * Math.sin(ph + 1.8), dig);
        swing = 0.5 * Math.sin(ph * 0.5) * dig;
      } else {
        rotY = Math.PI;
        z = lerp(zDig, zStreet + 7, eInOut(clamp((t - tOut0) / (tOut1 - tOut0))));
      }
      // durch die Grube: Bagger folgt dem Boden nach unten
      const depth = 0.58 * clamp((t - pit0) / pitDur);
      const inside = clamp((pitD / 2 + 0.4 - Math.abs(z - P.hz)) / 0.8);
      g.position.set(xLane, -depth * inside, z);
      g.rotation.y = rotY;
      ex.turret.rotation.y = swing;
      ex.boom.rotation.x = boomA; ex.stick.rotation.x = stickA; ex.bucket.rotation.x = bucketA;
      g.rotation.x = 0.015 * Math.sin(t * 9);
    });
  }
  // Turmdrehkran: steht hinter dem Haus, von den Wänden bis zum Dach
  const m0 = S('mauern0');
  const roofEnd = steps.filter(s => ['dach', 'attika', 'dachplatte' + (P.n - 1)].includes(s.id)).map(s => s.t1).sort((a, b) => b - a)[0];
  if (m0 && roofEnd && W.spec.kran !== false) {
    const H = W.roofTop + 4.5;
    const tx = luecke ? 0 : -P.W / 2 + 0.6, tz = P.zB - (luecke ? 1.6 : 2.2);
    const jibL = Math.max(9, P.D + 4), cjL = 4.5;
    const cr = makeCrane(H, jibL, cjL, P.wallCol);
    cr.g.position.set(tx, 0, tz);
    const tIn = m0.t0 - 1.2, tOut = roofEnd + 0.1;
    // Richtung zur Hausmitte; beim Auf- und Abbauen zeigt der Ausleger nach hinten (vom Haus weg)
    const baseAng = Math.atan2(0 - tx, P.hz - tz);
    const sinkH = cr.top + 5;
    RIGS.push(t => {
      const g = cr.g;
      g.visible = t > tIn && t < tOut + 1.7;
      if (!g.visible) return;
      const up = eOut(clamp((t - tIn) / 1.0)), down = eInOut(clamp((t - tOut - 0.6) / 1.0));
      g.position.y = -(1 - up) * sinkH - down * sinkH;
      const turn = eInOut(clamp((t - tIn - 1.0) / 0.6)) * (1 - eInOut(clamp((t - tOut) / 0.6)));
      const work = baseAng + 0.35 * Math.sin(t * 0.33) - 0.15;
      cr.slew.rotation.y = lerp(baseAng + Math.PI, work, turn);
      const r = jibL * (0.45 + 0.25 * (0.5 + 0.5 * Math.sin(t * 0.55)));
      cr.trolley.position.z = lerp(2.5, r, turn);
      const drop = lerp(1.5, 2.0 + (cr.top - W.roofTop - 1.5) * (0.5 + 0.5 * Math.sin(t * 0.8 + 1.0)), turn);
      cr.rope.scale.y = drop; cr.rope.position.y = -drop / 2;
      cr.hook.position.y = -drop - 0.15;
      cr.hook.rotation.y = 0.3 * Math.sin(t * 0.6);
    });
  }
}
// Bauarbeiter: laufen ihre Runde ums Haus (Baulücke: im Vorgarten), mit Helm und Warnweste, einer trägt einen Stein
function makeWorker(vest, helmet, carry) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#d9a77f', roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: '#2c3e66', roughness: 0.8 });
  const vestM = new THREE.MeshStandardMaterial({ color: vest, roughness: 0.6 });
  const helmM = new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.4 });
  const legs = [-1, 1].map(sx => { const h = new THREE.Group(); h.position.set(sx * 0.1, 0.86, 0); g.add(h); rbox(h, pants, [0.15, 0.82, 0.17], [0, -0.41, 0]); rbox(h, RIGMAT.dark, [0.16, 0.1, 0.26], [0, -0.82, -0.04]); return h; });
  rbox(g, pants, [0.36, 0.2, 0.22], [0, 0.92, 0]);
  rbox(g, vestM, [0.42, 0.56, 0.25], [0, 1.28, 0]);
  rbox(g, RIGMAT.white, [0.43, 0.05, 0.26], [0, 1.2, 0]);
  rbox(g, RIGMAT.white, [0.43, 0.05, 0.26], [0, 1.36, 0]);
  const arms = [-1, 1].map(sx => { const h = new THREE.Group(); h.position.set(sx * 0.27, 1.5, 0); g.add(h); rbox(h, pants, [0.11, 0.56, 0.12], [0, -0.28, 0]); rbox(h, skin, [0.1, 0.1, 0.1], [0, -0.6, 0]); return h; });
  const head = new THREE.Mesh(GEO.sphere, skin); head.scale.setScalar(0.24); head.position.y = 1.7; head.castShadow = true; g.add(head);
  const helm = new THREE.Mesh(GEO.sphere, helmM); helm.scale.set(0.3, 0.17, 0.3); helm.position.y = 1.79; helm.castShadow = true; g.add(helm);
  rbox(g, helmM, [0.3, 0.02, 0.36], [0, 1.73, -0.04]);
  let stone = null;
  if (carry) stone = rbox(g, new THREE.MeshStandardMaterial({ color: carry, roughness: 0.9 }), [0.36, 0.22, 0.24], [0, 1.0, -0.32]);
  scene.add(g);
  return { g, legs, arms, stone };
}
function buildWorkers(W) {
  const { P, steps } = W;
  const S = id => steps.find(s => s.id === id);
  const fun = S('fundament'), gar = S('garten');
  if (!fun || !gar || W.spec.arbeiter === false) return;
  const luecke = P.ort === 'luecke';
  // Rundweg (geschlossenes Rechteck)
  let pts;
  if (luecke) {
    const z0 = P.zF + 0.75, z1 = P.PD / 2 - 0.45, x0 = -P.W / 2 + 0.45, x1 = P.W / 2 - 0.45;
    pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  } else {
    const m = 1.1, x0 = -P.W / 2 - m, x1 = P.W / 2 + m, z0 = P.zB - m, z1 = P.zF + m;
    pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  }
  const seg = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return { p, q, len: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
  const L = seg.reduce((a, b) => a + b.len, 0);
  const at = d => { d = ((d % L) + L) % L; for (const sg of seg) { if (d <= sg.len) { const k = d / sg.len; return { x: lerp(sg.p[0], sg.q[0], k), z: lerp(sg.p[1], sg.q[1], k), dx: sg.q[0] - sg.p[0], dz: sg.q[1] - sg.p[1] }; } d -= sg.len; } return { x: pts[0][0], z: pts[0][1], dx: 1, dz: 0 }; };
  const crew = [
    { w: makeWorker('#ff7a1a', '#f4f4f0', P.wallCol), v: 1.0, off: 0 },
    { w: makeWorker('#e8ff3a', '#f2b705', null), v: 1.25, off: L * 0.5 },
  ];
  const t0 = fun.t0 + 0.6, t1 = gar.t0 + 0.4;
  RIGS.push(t => {
    for (const c of crew) {
      const k = Math.min(eOut(clamp((t - t0) / 0.35)), 1 - eInOut(clamp((t - t1) / 0.35)));
      c.w.g.visible = k > 0.001;
      if (!c.w.g.visible) continue;
      const d = c.off + (t - t0) * c.v;
      const a = at(d);
      c.w.g.position.set(a.x, 0.05, a.z);
      c.w.g.rotation.y = Math.atan2(-a.dx, -a.dz);       // Blickrichtung = Laufrichtung (Modell schaut nach -z)
      c.w.g.scale.setScalar(k);
      const ph = d * 4.4;
      c.w.legs[0].rotation.x = 0.55 * Math.sin(ph); c.w.legs[1].rotation.x = -0.55 * Math.sin(ph);
      if (c.w.stone) { c.w.arms[0].rotation.x = c.w.arms[1].rotation.x = 1.15; }
      else { c.w.arms[0].rotation.x = -0.45 * Math.sin(ph); c.w.arms[1].rotation.x = 0.45 * Math.sin(ph); }
      c.w.g.position.y = 0.05 + 0.03 * Math.abs(Math.sin(ph));
    }
  });
}
function updateRigs(t) { for (const f of RIGS) f(t); }

// ------------------------------------------------------------------ Kamera
// Drohnen-Blick schräg von vorne. Am Anfang näher dran (Details), mit wachsendem Haus weiter weg,
// das Haus sitzt im unteren Teil des Bildes (oben liegen die Karten).
function cameraAt(W, t) {
  const { P, duration, dusk, roofTop } = W;
  const k = clamp(t / duration);
  const luecke = P.ort === 'luecke';
  const hFinal = roofTop + 0.6;
  // sichtbare Bauhöhe bis jetzt (weich)
  let h = 1.0;
  for (const s of W.steps) {
    if (t < s.t0) break;
    const p = eInOut(clamp((t - s.t0) / (s.t1 - s.t0)));
    if (s.id.startsWith('mauern')) h = Math.max(h, P.Y0 + Number(s.id.slice(6)) * (P.SH + P.SLAB) + P.SH * p);
    else if (s.id.startsWith('decke') || s.id.startsWith('dachplatte')) h = Math.max(h, P.Y0 + (Number(s.id.replace(/\D/g, '')) + 1) * (P.SH + P.SLAB));
    else if (['giebel', 'dachstuhl', 'dach', 'attika', 'fenster', 'fassade', 'garten', 'abend'].includes(s.id)) h = Math.max(h, lerp(h, hFinal, p));
  }
  const frameH = Math.max(h + 2.2, Math.max(P.W, P.D * 0.55) * 1.15, 6.5);   // so viel Höhe soll ins Bild
  const fov = THREE.MathUtils.degToRad(camera.fov);
  let d = frameH / (0.5 * 2 * Math.tan(fov / 2));                             // Haus füllt ca. 50 % der Bildhöhe
  if (!luecke) {
    // freistehend: auch die Breite (Haus, Pool, etwas Garten) muss ins Hochformat passen
    const hfov = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
    const frameW = W.pool ? (W.pool.x1 + 0.6) * 2 : Math.hypot(P.W, P.D) + 2.5;
    d = Math.max(d, frameW / (2 * Math.tan(hfov / 2)) * 0.92);
  }
  const fin = clamp((t - dusk.t0) / (duration - dusk.t0));
  d *= 1 + 0.10 * eInOut(fin);
  const swing = luecke ? 0.32 : 1.1;
  const ang = (luecke ? -0.16 : -0.75) + swing * eInOut(k);
  const elev = lerp(0.46, 0.34, eInOut(k)) - 0.06 * eInOut(fin);              // Blickwinkel von oben (rad)
  const target = new THREE.Vector3(W.pool ? W.pool.cx * 0.22 : 0, h * 0.42, P.hz + (luecke ? 0.8 : 0));
  const horiz = Math.cos(elev) * d, vert = Math.sin(elev) * d;
  camera.position.set(target.x + Math.sin(ang) * horiz, target.y + vert, target.z + Math.cos(ang) * horiz);
  // Blickpunkt über dem Haus: Haus rutscht im Bild nach unten
  const up = 0.16 * 2 * Math.tan(fov / 2) * d;
  camera.lookAt(target.x, target.y + up, target.z);
}

// ------------------------------------------------------------------ Oberfläche (Karten)
const $ = id => document.getElementById(id);
function setUI(W, t) {
  const fadeIO = (t0, t1, f = 0.3) => clamp(Math.min((t - t0) / f, (t1 - t) / f));
  const show = (el, o, dy = 0) => { el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${((1 - o) * dy).toFixed(1)}px)`; };
  const spec = W.spec;
  // Titel: am Anfang und beim Fertig-Bild
  const tIntroEnd = W.intro + 0.2;
  const titleO = Math.max(fadeIO(0, tIntroEnd, 0.25) * (t < 0.12 ? 1 : 1), fadeIO(W.dusk.t0 + 1.8, W.end.t0 + 0.1, 0.35));
  show($('title'), titleO, -24);
  const mk = clamp((t - 0.45) / 0.5);
  $('title').style.setProperty('--p', (t < W.dusk.t0 ? eOut(mk) : 1).toFixed(3));
  show($('brand'), Math.max(fadeIO(0, W.end.t0, 0.25)), 0);
  // Schritte
  const cur = W.steps.find(s => t >= s.t0 && t < s.t1);
  const work = W.steps.filter(s => s.id !== 'abend');
  if (cur && cur.id !== 'abend') {
    const i = work.indexOf(cur);
    if (W._stepShown !== cur.id) {
      $('stepNo').textContent = `Schritt ${i + 1} von ${work.length}`;
      $('stepText').innerHTML = rich(cur.label);
      W._stepShown = cur.id;
    }
    show($('step'), fadeIO(cur.t0 + 0.02, cur.t1 + 0.02, 0.22), -18);
    $('bar').firstElementChild.style.width = (clamp((t - cur.t0) / (cur.t1 - cur.t0 - 0.3)) * 100).toFixed(1) + '%';
    const fact = (spec.fakten || {})[cur.id.replace(/\d+$/, '')] || (spec.fakten || {})[cur.id];
    if (fact) { if (W._factShown !== cur.id) { $('fact').innerHTML = rich(fact); W._factShown = cur.id; } show($('fact'), fadeIO(cur.t0 + 0.6, cur.t1 - 0.1, 0.25), 16); }
    else show($('fact'), 0);
  } else { show($('step'), 0); show($('fact'), 0); }
  // Zähler: verbaute Steine
  const placed = W.blockTimes.filter(x => x <= t).length;
  const cO = placed > 0 ? Math.min(1, clamp((t - W.blockTimes[0]) / 0.3)) * (t < W.end.t0 ? 1 : fadeIO(-1, W.end.t0 + 0.3, 0.3)) : 0;
  if (W._placed !== placed) { $('counter').innerHTML = `${fmt(placed)}<small>Steine</small>`; W._placed = placed; }
  show($('counter'), cO, -10);
  // Schluss-Karte
  show($('end'), fadeIO(W.end.t0, W.duration + 5, 0.35), 30);
}

// ------------------------------------------------------------------ Licht über die Zeit
function setLight(W, t) {
  const dk = clamp((t - W.dusk.t0) / 2.2);             // Tag -> Abend
  const nk = clamp((t - W.dusk.t0 - 2.2) / 2.5) * 0.55;  // etwas weiter Richtung Nacht
  paintSky(dk + nk);
  const P = W.P;
  const sa = lerp(0.85, 0.25, dk);
  sun.position.set(lerp(-7, -12, dk), lerp(19, 7, dk), P.hz + lerp(15, 10, dk));
  sun.target.position.set(0, 0, P.hz);
  sun.intensity = lerp(2.7, 0.9, dk) * (1 - nk * 0.7);
  sun.color.set('#fff0d8').lerp(new THREE.Color('#ffb27a'), dk);
  hemi.intensity = lerp(1.15, 0.95, dk) * (1 - nk * 0.3);
  hemi.color.set('#d6e6ff').lerp(new THREE.Color('#a3b3ea'), dk);
  hemi.groundColor.set('#6b5a45').lerp(new THREE.Color('#40465a'), dk);
  fill.intensity = lerp(0.35, 0.12, dk);
  renderer.toneMappingExposure = lerp(1.0, 1.2, dk);
  const L = W.lights;
  GLASS.forEach((g, i) => { g.emissiveIntensity = 2.4 * eOut(clamp((t - L.t0 - i * 0.45) / 0.5)); });
  LAMP.emissiveIntensity = 3.0 * eOut(clamp((t - L.t0 - 0.2) / 0.6));
  NWIN.emissiveIntensity = 1.3 * eOut(clamp((t - L.t0 - 0.8) / 1.2));
  POOL.emissiveIntensity = 0.8 * eOut(clamp((t - L.t0 - 0.5) / 1.0));
}

// ------------------------------------------------------------------ API
window.loadBau = (spec) => {
  const W = buildWorld(spec);
  W.spec = spec;
  buildBatches();
  // Schatten-Kamera passend zum Grundstück
  const ext = Math.max(W.P.PW, W.P.PD) / 2 + 6;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 80 });
  sun.shadow.camera.updateProjectionMatrix();
  // Zeitpunkte, an denen Steine landen (für den Zähler)
  W.blockTimes = PARTS.filter(q => q.g === 'rbox' && q.anim === 'drop' && !q.noCount).map(q => q.t0 + q.dur * 0.72).sort((a, b) => a - b);
  // Titel + Schluss
  const tl = spec.titel || ['Ein Haus', 'in 60 Sekunden'];
  $('title').className = 'card tape';
  $('title').innerHTML = tl.map(l => `<span class="ln">${rich(l)}</span>`).join('') + (spec.untertitel ? `<span class="sub">${rich(spec.untertitel)}</span>` : '');
  $('step').className = 'card';
  $('fact').className = 'card';
  $('counter').className = 'card';
  $('end').className = 'card tape';
  const e = spec.ende || {};
  $('endKicker').textContent = e.kicker || 'Folg für mehr';
  $('endLines').innerHTML = (e.lines || ['Jeden Tag ein', 'neues *Projekt*.']).map(l => `<span class="ln">${rich(l)}</span>`).join('');
  $('endBtn').style.display = e.button === false ? 'none' : '';
  // Vorschau am Anfang (Standard an): fertiges Haus zeigen, dann zurückspulen und von vorn bauen.
  // Das Ende ist von der ersten Sekunde an versprochen, darum schauen mehr Leute bis zum Schluss.
  const tzs = spec.teaser === false ? null : (spec.teaser || {});
  W.TZ = tzs ? Number(tzs.dauer ?? 2.2) : 0;
  const tzLines = tzs ? (tzs.lines || ['Das bauen wir', 'jetzt *von null*.']) : [];
  $('teaser').className = 'card tape';
  $('teaserKicker').textContent = tzs ? (tzs.kicker || 'So sieht es am Ende aus') : '';
  $('teaserLines').innerHTML = tzLines.map(l => `<span class="ln">${rich(l)}</span>`).join('');
  const total = W.duration + W.TZ;
  const warnings = [...W.warnings];
  if (total < 60) warnings.push(`Video zu kurz: ${total.toFixed(1)} s (mindestens 60 s)`);
  if (tzLines.some(l => l.replace(/[*#^]/g, '').length > 22)) warnings.push('Vorschau-Zeile zu lang (max. 22 Zeichen)');
  // Text-Längen prüfen
  if (tl.some(l => l.replace(/[*#^]/g, '').length > 22)) warnings.push('Titelzeile zu lang (max. 22 Zeichen)');
  for (const [k, v] of Object.entries(spec.fakten || {})) if (String(v).length > 110) warnings.push(`Fakt "${k}" zu lang (max. 110 Zeichen)`);
  setupSnow(spec.schneefall ?? W.P.ort === 'winter', 0, W.P.hz, spec.seed || 1);
  buildRigs(W);
  buildWorkers(W);
  STATE = W;
  window.seek(0);
  // Cover/Vorschaubild: fertiges Haus am Abend mit Titel
  const cover = W.TZ + W.dusk.t0 + 3.6;
  // Alle Zeiten nach außen inklusive Vorschau; Geräusche der Vorschau: Wisch beim Start, schnelles Zurückspulen
  const cues = W.cues.map(c => ({ ...c, t: c.t + W.TZ }));
  if (W.TZ) {
    cues.push({ t: 0.05, type: 'swish', gain: 0.45 });
    for (let k = 0; k < 5; k++) cues.push({ t: W.TZ - TZ_REWIND + 0.05 + k * 0.13, type: 'swish', gain: 0.5 + 0.05 * k });
  }
  return {
    duration: Number(total.toFixed(3)), cues: cues.sort((a, b) => a.t - b.t),
    steps: W.steps.map(s => ({ id: s.id, label: s.label, t0: +(s.t0 + W.TZ).toFixed(2), t1: +(s.t1 + W.TZ).toFixed(2) })),
    teaser: W.TZ, cover: Number(cover.toFixed(2)), warnings, counts: { ...W.counts, teile: PARTS.length },
  };
};
// Vorschau: Zeit tt (außen) -> Bauzeit t (innen). Erst das fertige Haus am Abend (leichte Bewegung),
// dann in TZ_REWIND Sekunden einmal rückwärts durch den ganzen Bau bis zum leeren Grundstück.
const TZ_REWIND = 0.75;
function teaserTime(W, tt) {
  const fin = W.dusk.t0 + 4.4, hold = W.TZ - TZ_REWIND;
  if (tt < hold) return { t: fin - 0.6 + 0.6 * (tt / hold), card: 1 };
  const k = clamp((tt - hold) / TZ_REWIND);
  return { t: lerp(fin, 0, k * k * (3 - 2 * k)), card: 1 - clamp((tt - hold) / 0.18) };
}
function teaserUI(o) {
  for (const id of ['title', 'step', 'fact', 'counter', 'end']) { $(id).style.opacity = '0'; }
  $('brand').style.opacity = '1';
  $('teaser').style.opacity = o.toFixed(3);
  $('teaser').style.transform = `translateY(${((1 - o) * -24).toFixed(1)}px)`;
}
window.seek = (tt) => {
  const W = STATE;
  if (!W) return;
  const inTeaser = tt < (W.TZ || 0);
  const tz = inTeaser ? teaserTime(W, tt) : null;
  const t = inTeaser ? tz.t : tt - (W.TZ || 0);
  updateParts(t);
  updateSnow(t);
  updateRigs(t);
  setLight(W, t);
  cameraAt(W, t);
  if (inTeaser) teaserUI(tz.card);
  else { $('teaser').style.opacity = '0'; setUI(W, t); }
  renderer.render(scene, camera);
};
window.bauReady = true;
