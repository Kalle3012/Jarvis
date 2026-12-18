/* Jarvis Studio – Kern
   Jedes Bild ist eine reine Funktion der Zeit: window.seek(t) setzt den
   kompletten Zustand. Die Zeiten kommen aus der Stimme (timing.json), damit
   Untertitel, Mund und Animationen exakt auf dem gesprochenen Wort sitzen. */
(function () {
  'use strict';
  const W = 1080, H = 1920;
  const SCROLL = 640;          // so weit "scrollt" das Papier pro Szenenwechsel
  const TR_PRE = 0.14, TR_LEN = 0.5;

  const E = {
    outCubic: t => 1 - Math.pow(1 - t, 3),
    outQuart: t => 1 - Math.pow(1 - t, 4),
    outBack: t => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  };
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const fmt = (n, dec = 0) => Number(n).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const warn = msg => { (window.__warnings = window.__warnings || []).push(msg); };

  function h(tag, cls, html, style) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (style) Object.assign(e.style, style);
    return e;
  }
  function rng(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ---------- Rubriken: Textmarker-Farbe, Füllfarbe, Papier ----------
  const PILLARS = {
    'Geld': { mk: '#FFD43B', fc: '#FFE07A', paper: 'karo' },
    'KI & Tech': { mk: '#8FCBFF', fc: '#B5DCFF', paper: 'punkte' },
    'Tech & Alltag': { mk: '#6FE3D2', fc: '#A6EEE3', paper: 'punkte' },
    'Lernen': { mk: '#8BE6A2', fc: '#B4F0C3', paper: 'karo' },
    'Kopf': { mk: '#F7A8D4', fc: '#FAC9E4', paper: 'liniert' },
    'Aktuell': { mk: '#FFB26B', fc: '#FFCC9C', paper: 'karo' },
  };

  function markerImg(color) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 40' preserveAspectRatio='none'><path d='M5 9 Q3 3 11 4 L189 2 Q197 2 196 10 L198 31 Q198 38 189 37 L12 39 Q3 39 5 31 Z' fill='${color}'/></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }

  // ---------- Text mit Markierungen ----------
  // *Akzent*  #rot#  ^grün^  ~durchgestrichen~  _unterstrichen_   \n = Zeilenumbruch
  const MK = { '*': 'mk', '#': 'mk red', '^': 'mk green', '~': 'strike', '_': 'uline' };
  const WAVE = `<svg viewBox="0 0 100 12" preserveAspectRatio="none"><path d="M2 7 Q14 1 26 6 T50 6 T74 6 T98 5" pathLength="1" fill="none" stroke="var(--red)" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke" style="stroke-width:7px"/></svg>`;
  function rich(str) {
    let out = '', open = null;
    // Zahl und Einheit nie trennen ("2 %" / "100 €")
    const s = String(str == null ? '' : str).replace(/(\d) (?=[%€]|Prozent|Euro|Jahre|Tage|Std)/g, '$1\u00A0')
      .replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2'); // "2–3" nie am Strich umbrechen
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\' && s[i + 1] === 'n') { out += '<br>'; i++; continue; }
      if (ch === '\n') { out += '<br>'; continue; }
      if (MK[ch]) {
        if (open === ch) { out += (ch === '_' ? WAVE : '') + '</span>'; open = null; }
        else if (!open) { out += `<span class="${MK[ch]}">`; open = ch; }
        else out += esc(ch);
        continue;
      }
      out += esc(ch);
    }
    if (open) out += '</span>';
    return out;
  }
  const norm = s => String(s).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');

  // ---------- Zustand ----------
  let SPEC = null, TIM = null;
  const scenes = [];
  const cues = [];
  let mascot = null, caps = [], coverMode = false;
  const stage = () => document.getElementById('stage');

  // ---------- Animationen ----------
  function applyAnim(a, lt) {
    const el = a.el;
    const raw = (lt - a.t0) / a.dur;
    const p = cl(raw);
    const base = a.base || '';
    switch (a.kind) {
      case 'pop': {
        const e = p <= 0 ? 0 : E.outBack(p);
        el.style.opacity = p <= 0 ? 0 : cl(p * 3);
        el.style.transform = `${base} scale(${(0.4 + 0.6 * e).toFixed(4)})`;
        break;
      }
      case 'fade': el.style.opacity = E.outCubic(p).toFixed(3); break;
      case 'up': case 'down': case 'left': case 'right': {
        const e = E.outCubic(p), d = (1 - e) * (a.dist || 60);
        const tr = a.kind === 'up' ? `translateY(${d}px)` : a.kind === 'down' ? `translateY(${-d}px)` : a.kind === 'left' ? `translateX(${d}px)` : `translateX(${-d}px)`;
        el.style.opacity = cl(p * 1.8).toFixed(3);
        el.style.transform = `${base} ${tr}`;
        break;
      }
      case 'draw': {
        const strokes = a._s || (a._s = Array.from(el.querySelectorAll('.s')));
        const fills = a._f || (a._f = Array.from(el.querySelectorAll('.f, .k, .w')));
        const n = Math.max(1, strokes.length);
        el.style.opacity = raw <= 0 ? 0 : 1;
        strokes.forEach((s, i) => {
          const q = cl((p * 1.15 - (i / n) * 0.9) / (1.15 / n + 0.25));
          s.style.strokeDasharray = '1 1';
          s.style.strokeDashoffset = (1 - E.outCubic(q)).toFixed(4);
          s.style.opacity = q <= 0 ? 0 : 1;
        });
        fills.forEach(f => { f.style.opacity = cl((p - 0.45) * 2.5).toFixed(3); });
        break;
      }
      case 'mark': case 'strike': {
        el.style.setProperty('--p', E.outCubic(p).toFixed(4));
        if (a.kind === 'mark') el.style.backgroundSize = `${(E.outCubic(p) * 100).toFixed(2)}% 72%`;
        break;
      }
      case 'uline': {
        const path = el.querySelector('svg path');
        if (path) { path.style.strokeDasharray = '1 1'; path.style.strokeDashoffset = (1 - E.outCubic(p)).toFixed(4); path.style.opacity = p > 0 ? 1 : 0; }
        break;
      }
      case 'count': {
        const v = lerp(a.from, a.to, a.ease === 'lin' ? p : E.outQuart(p));
        el.textContent = (a.prefix || '') + fmt(v, a.dec || 0) + (a.suffix || '');
        break;
      }
      case 'write': {
        el.style.opacity = raw <= 0 ? 0 : 1;
        el.style.clipPath = `inset(-30% ${((1 - p) * 112 - 12).toFixed(2)}% -30% -8%)`;
        break;
      }
      case 'stamp': {
        const e = E.outCubic(cl(p / 0.55));
        el.style.opacity = raw <= 0 ? 0 : cl(p * 4);
        el.style.transform = `${base} rotate(${a.rot || -8}deg) scale(${(2.3 - 1.3 * e).toFixed(4)})`;
        break;
      }
      case 'grow': {
        const e = E.outCubic(p);
        el.style.transform = `${base} ${a.axis === 'x' ? 'scaleX' : 'scaleY'}(${e.toFixed(4)})`;
        el.style.opacity = raw <= 0 ? 0 : 1;
        break;
      }
      case 'line': {
        el.style.strokeDasharray = '1 1';
        el.style.strokeDashoffset = (1 - (a.ease === 'lin' ? p : E.inOutSine(p))).toFixed(4);
        el.style.opacity = raw <= 0 ? 0 : 1;
        break;
      }
      case 'hide': { el.style.opacity = raw >= 0 ? cl(1 - p).toFixed(3) : el.style.opacity; break; }
      case 'fn': a.fn(p, raw, lt); break;
      default: break;
    }
  }

  // ---------- Szenen-Kontext ----------
  function makeCtx(i, sc, tsc, layer) {
    const base = tsc.start;
    const segs = tsc.segments;
    const anims = [];
    const ctx = {
      i, sc, spec: SPEC, tim: tsc, el: layer, anims, pillar: PILLARS[SPEC.series] || PILLARS.Geld,
      dur: tsc.end - tsc.start, segs: segs.map(s => ({ start: s.start - base, end: s.end - base })),
      speechEnd: segs.length ? segs[segs.length - 1].end - base : 0,
      // Zeitpunkt (lokal, Sekunden ab Szenenstart) aus einer Angabe:
      //  2 = Beginn Abschnitt 2 | 1.5 = Mitte Abschnitt 1 | "w:Wort" = wenn das Wort fällt
      //  "w:Wort@2" = Wort in Abschnitt 2 | "end" = Ende des Sprechens | "t:1.2" = feste Zeit
      //  Zusätze: "w:Wort+0.3", "1-0.2"
      T(at, def) {
        if (at === undefined || at === null || at === '') return def;
        if (typeof at === 'number') {
          const k = Math.floor(at), f = at - k;
          const s = segs[k];
          if (!s) { warn(`Szene ${i + 1}: Abschnitt ${k} gibt es nicht (nur ${segs.length})`); return def; }
          return s.start + (s.end - s.start) * f - base;
        }
        const str = String(at).trim();
        const m = /^(.*?)([+-]\d*\.?\d+)$/.exec(str);
        if (m && m[1] && !/^t:$/.test(m[1])) return ctx.T(isNaN(+m[1]) ? m[1] : +m[1], def) + parseFloat(m[2]);
        if (str === 'end') return ctx.speechEnd;
        if (str === 'start') return 0;
        if (str.startsWith('t:')) return parseFloat(str.slice(2));
        if (str.startsWith('w:') || str.startsWith('e:')) {
          let txt = str.slice(2), only = null;
          const mm = /@(\d+)$/.exec(txt);
          if (mm) { only = +mm[1]; txt = txt.slice(0, mm.index); }
          const target = norm(txt);
          let hit = null;
          for (let pass = 0; pass < 2 && !hit; pass++) {
            segs.forEach((s, si) => {
              if (hit || (only !== null && si !== only)) return;
              for (const w of s.words) {
                const n = norm(w.text);
                if (pass === 0 ? n === target : n.startsWith(target)) { hit = w; break; }
              }
            });
          }
          if (!hit) { warn(`Szene ${i + 1}: Wort "${txt}" kommt im Sprechtext nicht vor`); return def; }
          return (str.startsWith('e:') ? hit.t1 : hit.t0) - base;
        }
        if (!isNaN(+str)) return ctx.T(+str, def);
        warn(`Szene ${i + 1}: Zeitangabe "${str}" unverständlich`);
        return def;
      },
      A(el, kind, t0, dur, opts) {
        const a = Object.assign({ el, kind, t0, dur: dur == null ? 0.4 : dur, base: el && el.dataset ? (el.dataset.base || '') : '' }, opts || {});
        anims.push(a);
        applyAnim(a, -1);
        return a;
      },
      cue(type, t, extra) { cues.push(Object.assign({ type, t: base + t }, extra || {})); },
      // Markierungen im Element automatisch mit dem gesprochenen Wort synchronisieren
      marks(container, fallback, opts) {
        opts = opts || {};
        const list = container.querySelectorAll('.mk, .strike, .uline');
        let k = 0, last = -1;
        list.forEach(m => {
          if (m.dataset.own) return; // Szene steuert diese Markierung selbst
          const first = norm((m.textContent || '').trim().split(/\s+/)[0] || '');
          let t = null;
          if (first && !opts.noSync) {
            const before = ctx._quiet; ctx._quiet = true;
            t = findWord(first, last);
            ctx._quiet = before;
          }
          if (t === null) t = fallback + 0.25 * k;
          last = t;
          const kind = m.classList.contains('strike') ? 'strike' : m.classList.contains('uline') ? 'uline' : 'mark';
          ctx.A(m, kind, t + (opts.offset || 0), kind === 'mark' ? 0.32 : 0.35);
          if (!opts.silent && k < 2) ctx.cue(kind === 'mark' ? 'marker' : 'scribble', t, { dur: 0.3 });
          k++;
        });
      },
      draw(el, t0, dur, opts) {
        ctx.A(el, 'draw', t0, dur || 0.7);
        if (!(opts && opts.silent)) ctx.cue('scribble', t0, { dur: Math.min(0.9, (dur || 0.7)) });
      },
    };
    function findWord(target, after) {
      for (const s of segs) for (const w of s.words) {
        const t = w.t0 - base;
        if (t <= after + 0.01) continue;
        const n = norm(w.text);
        if (n === target || (target.length >= 4 && n.startsWith(target))) return t;
      }
      return null;
    }
    return ctx;
  }

  // ---------- Gemeinsame Bausteine ----------
  const UI = {
    kicker(ctx, text, t0 = 0.0) {
      if (!text) return null;
      const k = h('div', 'kicker', esc(text));
      const ul = h('div', 'ul', `<svg viewBox="0 0 300 22" preserveAspectRatio="none" width="100%" height="100%" class="doodle"><path class="s" pathLength="1" d="M4 14 Q80 4 150 11 T296 9" style="stroke-width:6"/></svg>`);
      k.appendChild(ul);
      ctx.el.appendChild(k);
      ctx.A(k, 'write', t0, 0.45);
      ctx.A(ul.firstChild, 'draw', t0 + 0.3, 0.35);
      return k;
    },
    title(ctx, text, t0 = 0.1, top) {
      if (!text) return null;
      const el = h('div', 'title', rich(text));
      if (top != null) el.style.top = top + 'px';
      ctx.el.appendChild(el);
      ctx.A(el, 'up', t0, 0.4, { dist: 30 });
      ctx.marks(el, t0 + 0.4);
      return el;
    },
    icon(name, size, color) { return window.iconSvg(name, { size, color }); },
    fit(el, maxW, minPx) {
      // einzeilig einpassen: echte Textbreite messen (unabhängig von Transformationen)
      // flex:none, sonst bestimmt ein Flex-Container die Breite statt des Textes
      const natural = () => { const sv = el.style.width, sf = el.style.flex; el.style.width = 'max-content'; el.style.flex = 'none'; const w = el.offsetWidth; el.style.width = sv; el.style.flex = sf; return w; };
      let fs = parseFloat(getComputedStyle(el).fontSize);
      let guard = 0;
      while (natural() > maxW + 1 && fs > (minPx || 30) && guard++ < 120) { fs -= 2; el.style.fontSize = fs + 'px'; }
      return fs;
    },
    fitBox(el, maxW, maxH, minPx) {
      let fs = parseFloat(getComputedStyle(el).fontSize);
      let guard = 0;
      while ((el.scrollWidth > maxW + 1 || el.offsetHeight > maxH + 1) && fs > (minPx || 30) && guard++ < 80) { fs -= 2; el.style.fontSize = fs + 'px'; }
      return fs;
    },
    note(ctx, text, t0, top) {
      if (!text) return null;
      const n = h('div', 'note', rich(text));
      n.style.top = (top || 1150) + 'px';
      ctx.el.appendChild(n);
      ctx.A(n, 'fade', t0, 0.5);
      return n;
    },
    arrow(x1, y1, x2, y2, bend = 0.25, color) {
      // Handgezeichneter Pfeil als SVG (absolute Koordinaten auf der Bühne)
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const dx = x2 - x1, dy = y2 - y1;
      const cx = mx - dy * bend, cy = my + dx * bend;
      const ang = Math.atan2(y2 - cy, x2 - cx);
      const L = 30;
      const a1 = ang + Math.PI * 0.82, a2 = ang - Math.PI * 0.82;
      const svg = `<svg class="doodle ink abs" style="left:0;top:0;overflow:visible" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <path class="s" pathLength="1" d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" style="${color ? 'stroke:' + color : ''}"/>
        <path class="s" pathLength="1" d="M${x2 + L * Math.cos(a1)} ${y2 + L * Math.sin(a1)} L${x2} ${y2} L${x2 + L * Math.cos(a2)} ${y2 + L * Math.sin(a2)}" style="${color ? 'stroke:' + color : ''}"/></svg>`;
      const d = h('div', 'abs', svg, { left: 0, top: 0, width: W + 'px', height: H + 'px', pointerEvents: 'none' });
      return d;
    },
    rich, esc, h, fmt, E, cl, lerp, norm, rng, W, H, warn,
  };

  // ---------- Untertitel ----------
  function buildCaptions() {
    const box = document.getElementById('captions');
    box.innerHTML = '';
    caps = [];
    if (SPEC.captions === false) return;
    TIM.scenes.forEach((tsc, si) => {
      if ((SPEC.scenes[si] || {}).captions === false) return;
      tsc.segments.forEach(seg => {
        // Symbole an das vorherige Wort hängen ("100 €" bleibt zusammen)
        const words = [];
        seg.words.forEach(w => {
          if (words.length && /^[€%]+[.,!?]*$/.test(w.text)) {
            const p = words[words.length - 1];
            p.text += '\u202F' + w.text; p.t1 = w.t1;
          } else words.push({ text: w.text, t0: w.t0, t1: w.t1 });
        });
        let cur = [], len = 0;
        const flush = () => { if (cur.length) caps.push({ words: cur }); cur = []; len = 0; };
        words.forEach((w, k) => {
          const L = w.text.length;
          if (cur.length && (len + 1 + L > 20 || cur.length >= 5)) flush();
          cur.push(w); len += (len ? 1 : 0) + L;
          const next = words[k + 1];
          if (/[.!?:;]["“”]?$/.test(w.text)) flush();
          else if (/[,–]$/.test(w.text) && len > 12) flush();
          else if (next && next.t0 - w.t1 > 0.35) flush();
        });
        flush();
      });
    });
    caps.forEach((c, k) => {
      const el = h('div', 'cap');
      c.words.forEach((w, j) => {
        const s = h('span', 'cw', esc(w.text));
        w.el = s;
        el.appendChild(s);
        if (j < c.words.length - 1) el.appendChild(document.createTextNode(' '));
      });
      box.appendChild(el);
      c.el = el;
      c.t0 = c.words[0].t0 - 0.06;
      c.t1 = c.words[c.words.length - 1].t1 + 0.32;
    });
    for (let k = 0; k < caps.length - 1; k++) caps[k].t1 = Math.min(caps[k].t1, caps[k + 1].t0);
    // Zu breite Zeilen verkleinern
    caps.forEach(c => { c.el.style.visibility = 'hidden'; UI.fitBox(c.el, 880, 180, 50); });
  }
  function updateCaptions(t) {
    let shown = null;
    for (const c of caps) {
      const on = !coverMode && t >= c.t0 && t < c.t1;
      c.el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) continue;
      shown = c;
      const p = cl((t - c.t0) / 0.12);
      c.el.style.transform = `scale(${(0.93 + 0.07 * E.outBack(p)).toFixed(4)})`;
      let active = -1;
      c.words.forEach((w, j) => { if (t >= w.t0 - 0.02) active = j; });
      c.words.forEach((w, j) => {
        w.el.className = 'cw' + (j < active ? '' : j === active ? ' now' : ' fut');
      });
    }
    return shown;
  }

  // ---------- Maskottchen ----------
  const MPOS = {
    hero: { x: 540, y: 1010, s: 1.08 },
    heroLow: { x: 540, y: 1040, s: 0.82 },
    left: { x: 250, y: 1020, s: 0.72 },
    side: { x: 850, y: 1050, s: 0.58 },
    cta: { x: 770, y: 965, s: 0.9 },
    corner: { x: 944, y: 380, s: 0.42 },
    hide: { x: 1250, y: 372, s: 0.36 },
  };
  function mascotMode(si) {
    const sc = SPEC.scenes[si] || {};
    if (sc.mascot) return sc.mascot;
    const def = (window.SCENES[sc.type] || {}).mascot;
    return def || 'corner';
  }
  function mouthAt(t) {
    const m = TIM.mouth;
    if (!m || !m.data.length) return 0;
    const x = t * m.fps;
    const i = Math.floor(x), f = x - i;
    const a = m.data[cl(i, 0, m.data.length - 1)] || 0, b = m.data[cl(i + 1, 0, m.data.length - 1)] || 0;
    return a + (b - a) * f;
  }
  function talkAt(t) {
    // geglättete Sprechaktivität (für Gesten)
    let s = 0, n = 0;
    for (let d = -0.3; d <= 0.3; d += 0.05) { s += mouthAt(t + d) > 0.12 ? 1 : 0; n++; }
    return s / n;
  }

  // ---------- Aufbau ----------
  function grain() {
    const c = document.createElement('canvas');
    c.width = 270; c.height = 480;
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height);
    const r = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 255 - Math.floor(Math.pow(r(), 3) * 46);
      img.data[i] = v; img.data[i + 1] = v - 2; img.data[i + 2] = v - 6; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    document.getElementById('grain').style.backgroundImage = `url(${c.toDataURL('image/png')})`;
  }

  window.loadSpec = function (spec, timing) {
    SPEC = spec; TIM = timing;
    window.__warnings = [];
    cues.length = 0; scenes.length = 0;
    const pil = PILLARS[spec.series] || PILLARS.Geld;
    const st = stage();
    st.style.setProperty('--mk', spec.marker || pil.mk);
    st.style.setProperty('--fc', spec.fill || pil.fc);
    st.style.setProperty('--mkimg', markerImg(spec.marker || pil.mk));
    st.style.setProperty('--mkimg-red', markerImg('#FFB4B6'));
    st.style.setProperty('--mkimg-green', markerImg('#A6EDC2'));
    document.getElementById('paper').className = spec.paper || pil.paper;
    grain();
    mascot = window.Mascot.create(document.getElementById('mascot'));

    if (!timing.scenes || timing.scenes.length !== spec.scenes.length) throw new Error('Timing passt nicht zur Szenenliste');
    const layers = document.getElementById('layers');
    layers.innerHTML = '';
    spec.scenes.forEach((sc, i) => {
      const def = window.SCENES[sc.type];
      if (!def) throw new Error(`Szene ${i + 1}: unbekannter Typ "${sc.type}"`);
      const layer = h('div', 'layer');
      layer.style.visibility = 'visible';
      layers.appendChild(layer);
      const ctx = makeCtx(i, sc, timing.scenes[i], layer);
      def.build(ctx, sc, UI);
      layer.style.visibility = 'hidden';
      scenes.push({ ctx, layer, start: timing.scenes[i].start, end: timing.scenes[i].end });
      if (i > 0) cues.push({ type: 'swipe', t: timing.scenes[i].start });
    });
    buildCaptions();
    window.seek(0);
    return { duration: timing.duration, warnings: window.__warnings };
  };

  window.setCoverMode = v => { coverMode = !!v; };

  window.seek = function (t) {
    const n = scenes.length;
    let k = 0;
    for (let i = 0; i < n; i++) if (t >= scenes[i].start) k = i;
    // Übergang an der Grenze zur Szene k (Papier scrollt nach oben)
    let e = 1, from = k;
    if (k > 0 && t < scenes[k].start + TR_LEN - TR_PRE) { e = E.inOut(cl((t - (scenes[k].start - TR_PRE)) / TR_LEN)); from = k - 1; }
    else if (k < n - 1 && t >= scenes[k + 1].start - TR_PRE) { e = E.inOut(cl((t - (scenes[k + 1].start - TR_PRE)) / TR_LEN)); from = k; k = k + 1; }
    scenes.forEach((s, i) => {
      let vis = false, y = 0, op = 1;
      if (from !== k) {
        if (i === from) { vis = true; y = -SCROLL * e; op = 1 - E.outCubic(e); }
        if (i === k) { vis = true; y = SCROLL * (1 - e); op = cl(e * 1.6); }
      } else if (i === k) vis = true;
      s.layer.style.visibility = vis ? 'visible' : 'hidden';
      if (!vis) return;
      s.layer.style.transform = y ? `translateY(${y.toFixed(1)}px)` : '';
      s.layer.style.opacity = op.toFixed(3);
      const lt = t - s.start;
      s.ctx.anims.forEach(a => applyAnim(a, lt));
      const def = window.SCENES[SPEC.scenes[i].type];
      if (def.update) def.update(s.ctx, lt, t);
    });
    const camY = (from !== k ? from + e : k) * SCROLL;
    const paper = document.getElementById('paper');
    paper.style.backgroundPosition = `0px ${(-camY).toFixed(1)}px`;
    document.getElementById('grain').style.backgroundPosition = `0px ${(-camY).toFixed(1)}px`;

    // Linien-Zittern (8 Wechsel pro Sekunde)
    stage().style.setProperty('--boil', `url(#boil${Math.floor(t * 8) % 3})`);

    // Maskottchen
    const mA = MPOS[mascotMode(from)] || MPOS.corner, mB = MPOS[mascotMode(k)] || MPOS.corner;
    const me = from !== k ? e : 1;
    const mx = lerp(mA.x, mB.x, me), my = lerp(mA.y, mB.y, me), ms = lerp(mA.s, mB.s, me);
    const mEl = document.getElementById('mascot');
    mEl.style.transform = `translate(${(mx - 150).toFixed(1)}px, ${(my - 180).toFixed(1)}px) scale(${ms.toFixed(4)})`;
    const curMode = mascotMode(k);
    const sc = SPEC.scenes[k] || {};
    const lt = t - scenes[k].start;
    const open = coverMode ? 0.0 : mouthAt(t);
    mascot.update(t, {
      open, talk: coverMode ? 0 : talkAt(t),
      look: curMode === 'corner' ? [-6, 3] : curMode === 'side' ? [-5, -2] : [0, 2],
      wave: (k === 0 && curMode.startsWith('hero')) ? cl(1 - Math.max(0, t - 0.9) / 0.4) * cl(t / 0.25) : (curMode === 'cta' && sc.wave !== false) ? cl((lt - 0.2) / 0.3) * cl((ctx_end(k) - t) / 0.3) : (sc.wave ? 1 : 0),
      point: curMode === 'corner' ? 1 : (sc.point ? 1 : 0),
      excite: sc.excite ? cl(lt / 0.3) : 0,
      smile: 1,
      noBlink: coverMode,
    });
    updateCaptions(t);
  };

  function ctx_end(k) { return scenes[k] ? scenes[k].end : 0; }

  window.timeline = function () {
    return { duration: TIM.duration, cues: cues.slice().sort((a, b) => a.t - b.t), warnings: window.__warnings };
  };

  window.STUDIO = { UI, PILLARS, E };
  window.SCENES = window.SCENES || {};
})();
