/* Jarvis Video-Engine
   Jede Szene ist eine reine Funktion der Zeit: window.seek(t) setzt den
   kompletten Zustand für Sekunde t. Dadurch wird jedes Bild exakt und
   reproduzierbar gerendert (keine Abhängigkeit von Echtzeit-Animationen). */
(function () {
  'use strict';

  // ---------- Helfer ----------
  const E = {
    outCubic: t => 1 - Math.pow(1 - t, 3),
    outQuart: t => 1 - Math.pow(1 - t, 4),
    outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    outBack: t => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  };
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const pr = (t, s, d) => (d <= 0 ? (t >= s ? 1 : 0) : cl((t - s) / d));
  const lerp = (a, b, p) => a + (b - a) * p;
  const fmt = (n, dec = 0) => Number(n).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const $ = id => document.getElementById(id);

  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const esc = ch => (ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : ch);

  // Markierungen im Text: *Akzent*  #rot#  ^grün^
  const MARK = { '*': 'acc', '#': 'bad', '^': 'good' };
  function rich(str) {
    let out = '', open = null;
    for (const ch of String(str || '')) {
      if (MARK[ch]) {
        if (open === MARK[ch]) { out += '</span>'; open = null; }
        else { if (open) out += '</span>'; out += `<span class="${MARK[ch]}">`; open = MARK[ch]; }
      } else out += esc(ch);
    }
    if (open) out += '</span>';
    return out;
  }
  // Zerlegt eine Zeile in Wörter (nur normale Leerzeichen trennen; \u00a0 hält zusammen)
  function richWords(str) {
    const parts = []; let cls = '', buf = '';
    const flush = () => {
      if (!buf) return;
      buf.split(/( +)/).forEach(tok => {
        if (!tok) return;
        if (/^ +$/.test(tok)) parts.push({ space: true });
        else parts.push({ text: tok, cls });
      });
      buf = '';
    };
    for (const ch of String(str)) {
      if (MARK[ch]) { flush(); cls = cls === MARK[ch] ? '' : MARK[ch]; }
      else buf += ch;
    }
    flush();
    return parts;
  }
  function wordsInto(container, lines, lineCls) {
    const words = [];
    lines.forEach(line => {
      const l = h('div', lineCls || 'line');
      richWords(line).forEach(p => {
        if (p.space) { l.appendChild(document.createTextNode(' ')); return; }
        const w = h('span', 'w' + (p.cls ? ' ' + p.cls : ''));
        w.textContent = p.text;
        l.appendChild(w); words.push(w);
      });
      container.appendChild(l);
    });
    return words;
  }
  function animWords(words, lt, start, stagger, dur) {
    words.forEach((w, i) => {
      const p = pr(lt, start + i * stagger, dur);
      const b = E.outBack(p);
      w.style.opacity = cl(p * 1.7);
      w.style.transform = `translateY(${(1 - b) * 46}px) scale(${0.78 + 0.22 * b})`;
    });
    return start + Math.max(0, words.length - 1) * stagger + dur;
  }
  function fadeUp(el, lt, start, dur = 0.45, dist = 40) {
    const p = E.outCubic(pr(lt, start, dur));
    el.style.opacity = p;
    el.style.transform = `translateY(${(1 - p) * dist}px)`;
  }
  function slideIn(el, lt, start, dur = 0.45, dist = 60) {
    const p = E.outCubic(pr(lt, start, dur));
    el.style.opacity = p;
    el.style.transform = `translateX(${(1 - p) * -dist}px)`;
  }
  const ICON = {
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#0b1022" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cross: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="#0b1022" stroke-width="3.4" stroke-linecap="round"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M6 3h12v18l-6-4.5L6 21z" fill="none" stroke="#cfd5f2" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  };

  // ---------- Szenentypen ----------
  const S = {};

  // Text / Hook: große Zeilen, Wort für Wort
  function textScene(sc, el, defSize) {
    const box = h('div', 'size-' + (sc.size || defSize));
    let kicker = null, sub = null, note = null;
    if (sc.kicker) { kicker = h('div', 'kicker', rich(sc.kicker)); box.appendChild(kicker); }
    const words = wordsInto(box, sc.lines, 'line');
    if (sc.sub) { sub = h('div', 'sub', rich(sc.sub)); box.appendChild(sub); }
    if (sc.note) { note = h('div', 'note', rich(sc.note)); box.appendChild(note); }
    el.appendChild(box);
    const start = sc.wordStart ?? (kicker ? 0.25 : 0.02);
    const stagger = sc.stagger ?? 0.085;
    return {
      update(lt) {
        if (kicker) fadeUp(kicker, lt, 0, 0.35, 20);
        const end = animWords(words, lt, start, stagger, 0.42);
        if (sub) fadeUp(sub, lt, end + 0.1, 0.45);
        if (note) fadeUp(note, lt, end + 0.35, 0.45);
      },
    };
  }
  S.hook = (sc, el) => textScene(sc, el, 'l');
  S.text = (sc, el) => textScene(sc, el, 'm');

  // Zähler: große Zahl zählt hoch oder runter
  S.counter = (sc, el) => {
    const box = h('div', 'center');
    const label = h('div', 'label', rich(sc.label || ''));
    const num = h('div', 'num ' + (sc.color || 'acc'));
    box.append(label, num);
    let sub = null, note = null;
    if (sc.sub) { sub = h('div', 'sub', rich(sc.sub)); box.append(sub); }
    if (sc.note) { note = h('div', 'note', rich(sc.note)); box.append(note); }
    el.appendChild(box);
    const start = sc.countStart ?? 0.45, cd = sc.countDur ?? 1.6;
    const from = sc.from ?? 0;
    return {
      cues: [{ t: start, type: 'riser', dur: cd }, { t: start + cd, type: 'ding' }],
      update(lt) {
        fadeUp(label, lt, 0, 0.4);
        const p = E.outExpo(pr(lt, start, cd));
        num.textContent = (sc.prefix || '') + fmt(lerp(from, sc.to, p), sc.decimals || 0) + (sc.suffix ?? '');
        const pop = pr(lt, start + cd, 0.3);
        num.style.opacity = cl(pr(lt, 0.15, 0.3));
        num.style.transform = `scale(${1 + 0.07 * Math.sin(Math.PI * pop)})`;
        if (sub) fadeUp(sub, lt, start + cd * 0.75, 0.45);
        if (note) fadeUp(note, lt, start + cd + 0.25, 0.45);
      },
    };
  };

  // Vergleich: zwei (oder mehr) Karten mit wachsenden Balken
  S.compare = (sc, el) => {
    const box = h('div', 'stack');
    let title = null, res = null, note = null;
    if (sc.title) { title = h('div', 'title', rich(sc.title)); box.append(title); }
    const max = Math.max(1, ...sc.items.map(i => i.value));
    const rows = sc.items.map(it => {
      const card = h('div', 'card cmp');
      const color = it.color || 'var(--acc)';
      card.innerHTML =
        `<div class="cmp-head"><div class="avatar" style="background:${color}">${esc(it.initial || it.name[0])}</div>` +
        `<div><div class="cmp-name">${rich(it.name)}</div><div class="cmp-detail">${rich(it.detail || '')}</div></div></div>` +
        `<div class="track"><div class="fill" style="background:${color}"></div></div>` +
        `<div class="cmp-val" style="color:${color}"></div>`;
      box.append(card);
      return { card, fill: card.querySelector('.fill'), val: card.querySelector('.cmp-val'), it };
    });
    if (sc.result) { res = h('div', 'result', rich(sc.result)); box.append(res); }
    if (sc.note) { note = h('div', 'note', rich(sc.note)); box.append(note); }
    el.append(box);
    const gs = sc.growStart ?? 0.9, gd = sc.growDur ?? 1.8;
    const cues = [{ t: gs, type: 'riser', dur: gd }, { t: gs + gd, type: 'ding' }];
    if (res) cues.push({ t: gs + gd + 0.45, type: 'pop' });
    return {
      cues,
      update(lt) {
        if (title) fadeUp(title, lt, 0, 0.4);
        const p = E.outQuart(pr(lt, gs, gd));
        rows.forEach((r, i) => {
          fadeUp(r.card, lt, 0.15 + i * 0.22, 0.45);
          const v = r.it.value * p;
          r.fill.style.width = (100 * v / max) + '%';
          r.val.textContent = (r.it.prefix || '') + fmt(v) + (r.it.suffix ?? '\u00a0€');
        });
        if (res) {
          const q = pr(lt, gs + gd + 0.4, 0.5), b = E.outBack(q);
          res.style.opacity = cl(q * 1.6);
          res.style.transform = `scale(${0.82 + 0.18 * b})`;
        }
        if (note) fadeUp(note, lt, gs + gd + 0.7, 0.4);
      },
    };
  };

  // Linien-Diagramm (1–2 Reihen), zeichnet sich von links nach rechts
  S.line = (sc, el) => {
    const box = h('div', 'stack');
    const card = h('div', 'card chart');
    const title = h('div', 'chart-title', rich(sc.title || ''));
    card.append(title);
    if (sc.series.length > 1 || sc.legend) {
      const lg = h('div', 'legend');
      lg.innerHTML = sc.series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
      card.append(lg);
    }
    const W = 816, H = 640, P = { l: 24, r: 34, t: 110, b: 70 };
    const n = sc.series[0].points.length;
    const ymax = sc.ymax ?? Math.max(...sc.series.flatMap(s => s.points)) * 1.04;
    const X = i => P.l + (W - P.l - P.r) * i / (n - 1);
    const Y = v => H - P.b - (H - P.t - P.b) * v / ymax;
    const uid = 'c' + Math.floor(Math.random() * 1e9);
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>` +
      `<clipPath id="${uid}"><rect x="0" y="0" width="0" height="${H}"/></clipPath>`;
    sc.series.forEach((s, k) => {
      svg += `<linearGradient id="${uid}g${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".38"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
    });
    svg += '</defs>';
    for (let g = 1; g <= 4; g++) {
      const y = H - P.b - (H - P.t - P.b) * g / 4;
      svg += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)" stroke-width="2"/>`;
    }
    svg += `<line x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}" stroke="rgba(255,255,255,.18)" stroke-width="2"/>`;
    (sc.xlabels || []).forEach((lab, i) => {
      svg += `<text x="${X(i)}" y="${H - P.b + 48}" fill="#8c96b8" font-size="28" font-weight="700" text-anchor="middle">${esc(lab)}</text>`;
    });
    svg += `<g clip-path="url(#${uid})">`;
    sc.series.forEach((s, k) => {
      const pts = s.points.map((v, i) => [X(i), Y(v)]);
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      if (s.area !== false && !s.dashed) svg += `<path d="${d} L ${X(n - 1)} ${H - P.b} L ${X(0)} ${H - P.b} Z" fill="url(#${uid}g${k})"/>`;
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dashed ? 5 : 8}" stroke-linecap="round" stroke-linejoin="round" ${s.dashed ? 'stroke-dasharray="14 14"' : ''}/>`;
    });
    svg += '</g>';
    sc.series.forEach((s, k) => {
      svg += `<circle class="dot${k}" r="13" fill="${s.color}" stroke="#0c1229" stroke-width="5" opacity="0"/>`;
      svg += `<text class="val${k}" fill="${s.color}" font-size="40" font-weight="900" text-anchor="end" opacity="0" paint-order="stroke" stroke="#121a38" stroke-width="12" stroke-linejoin="round"></text>`;
    });
    svg += '</svg>';
    const wrap = h('div', null, svg);
    wrap.style.position = 'relative';
    card.append(wrap);
    box.append(card);
    let gap = null, note = null;
    if (sc.gap) { gap = h('div', 'gap-pill', rich(sc.gap)); wrap.append(gap); }
    if (sc.note) { note = h('div', 'note', rich(sc.note)); box.append(note); }
    el.append(box);
    const clip = wrap.querySelector(`#${uid} rect`);
    const dots = sc.series.map((s, k) => wrap.querySelector('.dot' + k));
    const vals = sc.series.map((s, k) => wrap.querySelector('.val' + k));
    const ds = sc.drawStart ?? 0.6, dd = sc.drawDur ?? 2.6;
    return {
      cues: [{ t: ds, type: 'riser', dur: dd }, { t: ds + dd, type: 'ding' }].concat(gap ? [{ t: ds + dd + 0.35, type: 'pop' }] : []),
      update(lt) {
        fadeUp(card, lt, 0, 0.45);
        const p = E.inOut(pr(lt, ds, dd));
        const xi = p * (n - 1);
        clip.setAttribute('width', X(xi) + 14);
        const i0 = Math.min(n - 2, Math.floor(xi)), f = xi - i0;
        sc.series.forEach((s, k) => {
          const v = lerp(s.points[i0], s.points[i0 + 1], f);
          const x = X(xi), y = Y(v);
          dots[k].setAttribute('cx', x); dots[k].setAttribute('cy', y);
          dots[k].setAttribute('opacity', pr(lt, ds, 0.2));
          if (s.label !== false) {
            vals[k].textContent = fmt(v) + '\u00a0€';
            vals[k].setAttribute('x', Math.max(260, x - 6));
            vals[k].setAttribute('y', y - 30 + (s.labelDy || 0));
            // Nebenreihen (z. B. "eingezahlt") erst am Ende beschriften, damit nichts überlappt
            const lo = k === 0 || s.labelEarly ? pr(lt, ds + 0.2, 0.3) : pr(p, 0.82, 0.12);
            vals[k].setAttribute('opacity', lo);
          }
        });
        if (gap) {
          const q = pr(lt, ds + dd + 0.3, 0.45), b = E.outBack(q);
          const ys = sc.series.map(s => Y(s.points[n - 1]));
          gap.style.left = (sc.gapX ?? 330) + 'px';
          gap.style.top = (sc.gapY != null ? sc.gapY : ((ys[0] + ys[1]) / 2 - 36 + (sc.gapDy || 0))) + 'px';
          gap.style.opacity = cl(q * 1.6);
          gap.style.transform = `scale(${0.8 + 0.2 * b})`;
        }
        if (note) fadeUp(note, lt, ds + dd + 0.5, 0.4);
      },
    };
  };

  // Säulen-Diagramm
  S.bars = (sc, el) => {
    const box = h('div', 'stack');
    let title = null, note = null;
    if (sc.title) { title = h('div', 'title', rich(sc.title)); box.append(title); }
    const card = h('div', 'card bars-card');
    const bars = h('div', 'bars');
    const max = Math.max(...sc.items.map(i => i.value));
    const cols = sc.items.map((it, i) => {
      const col = h('div', 'bar-col');
      const val = h('div', 'bar-val', '');
      const bar = h('div', 'bar');
      const c = it.color || sc.color || 'var(--acc)';
      bar.style.background = `linear-gradient(180deg, ${c}, ${c}88)`;
      val.style.color = it.color || '#fff';
      const lab = h('div', 'bar-label', rich(it.label));
      col.append(val, bar, lab); bars.append(col);
      return { col, val, bar, it };
    });
    card.append(bars);
    if (sc.axis) card.append(h('div', 'axis-label', rich(sc.axis)));
    box.append(card);
    if (sc.note) { note = h('div', 'note', rich(sc.note)); box.append(note); }
    el.append(box);
    const gs = sc.growStart ?? 0.6, st = sc.stagger ?? 0.35, gd = sc.growDur ?? 0.8;
    return {
      cues: cols.map((c, i) => ({ t: gs + i * st + gd, type: 'pop' })),
      update(lt) {
        if (title) fadeUp(title, lt, 0, 0.4);
        fadeUp(card, lt, 0.1, 0.45);
        cols.forEach((c, i) => {
          const p = E.outCubic(pr(lt, gs + i * st, gd));
          c.bar.style.height = (p * 100 * c.it.value / max * 0.92) + '%';
          c.val.textContent = c.it.text ?? fmt(c.it.value * p);
          c.val.style.opacity = pr(lt, gs + i * st + gd * 0.5, 0.3);
        });
        if (note) fadeUp(note, lt, gs + cols.length * st + gd, 0.4);
      },
    };
  };

  // Liste mit Icons
  S.list = (sc, el) => {
    const box = h('div', 'stack');
    let title = null;
    if (sc.title) { title = h('div', 'title', rich(sc.title)); box.append(title); }
    const items = sc.items.map((it, i) => {
      const row = h('div', 'card item');
      const kind = it.icon || 'check';
      const ic = /^\d+$/.test(kind) ? `<div class="icon num">${kind}</div>` : `<div class="icon ${kind}">${ICON[kind] || ''}</div>`;
      row.innerHTML = ic + `<div class="item-text">${rich(it.text)}</div>`;
      box.append(row);
      return row;
    });
    el.append(box);
    const s0 = sc.itemStart ?? 0.45, st = sc.stagger ?? 0.5;
    return {
      cues: items.map((r, i) => ({ t: s0 + i * st, type: 'tick' })),
      update(lt) {
        if (title) fadeUp(title, lt, 0, 0.4);
        items.forEach((r, i) => slideIn(r, lt, s0 + i * st, 0.45));
      },
    };
  };

  // Quiz mit Auflösung
  S.quiz = (sc, el) => {
    const box = h('div', 'stack');
    const q = h('div', 'question', rich(sc.question));
    const timer = h('div', 'timer', '<div></div>');
    box.append(q, timer);
    const opts = sc.options.map((o, i) => {
      const row = h('div', 'card opt');
      row.innerHTML = `<div class="letter">${'ABCD'[i]}</div><div class="opt-text">${rich(o)}</div>`;
      box.append(row);
      return row;
    });
    let sub = null;
    if (sc.sub) { sub = h('div', 'sub', rich(sc.sub)); box.append(sub); }
    el.append(box);
    const reveal = sc.revealAt ?? 2.6;
    const fill = timer.firstChild;
    return {
      cues: [{ t: reveal, type: 'pop' }, { t: reveal + 0.05, type: 'ding' }],
      update(lt) {
        fadeUp(q, lt, 0, 0.4);
        fadeUp(timer, lt, 0.2, 0.3, 10);
        fill.style.width = (100 * (1 - pr(lt, 0.5, reveal - 0.5))) + '%';
        opts.forEach((o, i) => {
          slideIn(o, lt, 0.35 + i * 0.15, 0.4);
          const done = lt >= reveal;
          o.classList.toggle('right', done && i === sc.correct);
          if (done) {
            if (i === sc.correct) {
              const b = Math.sin(Math.PI * pr(lt, reveal, 0.35));
              o.style.transform = `scale(${1 + 0.05 * b})`;
            } else o.style.opacity = lerp(1, 0.32, pr(lt, reveal, 0.25));
          }
        });
        if (sub) fadeUp(sub, lt, reveal + 0.3, 0.4);
      },
    };
  };

  // Punkte-Raster (z. B. viele Firmen in einem ETF)
  S.dots = (sc, el) => {
    const box = h('div', 'stack');
    let title = null;
    if (sc.title) { title = h('div', 'title', rich(sc.title)); box.append(title); }
    const card = h('div', 'card dots-card');
    const grid = h('div', 'dots');
    const cols = sc.cols || 16, N = sc.count || 192;
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    const rnd = mulberry32(sc.seed || 7);
    const pal = ['#F5B942', '#7C8CFF', '#3DDC97', '#C792EA', '#5FD4F4'];
    const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - 0.5);
    const rank = new Array(N); order.forEach((idx, r) => { rank[idx] = r; });
    const dots = [];
    for (let i = 0; i < N; i++) {
      const d = h('div', 'dotc');
      d.style.background = pal[Math.floor(rnd() * pal.length)];
      grid.append(d); dots.push(d);
    }
    card.append(grid);
    const label = h('div', 'dots-label', rich(sc.label || ''));
    card.append(label);
    box.append(card);
    let fail = null;
    if (sc.failText) { fail = h('div', 'sub', rich(sc.failText)); box.append(fail); }
    el.append(box);
    const fs = sc.fillStart ?? 0.5, fd = sc.fillDur ?? 1.6;
    const failIdx = sc.failIndex ?? Math.floor(N * 0.43);
    const failAt = sc.failAt ?? (fs + fd + 0.8);
    return {
      cues: [{ t: fs, type: 'riser', dur: fd }, { t: fs + fd, type: 'ding' }].concat(fail ? [{ t: failAt, type: 'pop' }] : []),
      update(lt) {
        if (title) fadeUp(title, lt, 0, 0.4);
        fadeUp(card, lt, 0.1, 0.45);
        const shown = E.outQuart(pr(lt, fs, fd)) * N;
        dots.forEach((d, i) => {
          const r = rank[i];
          const p = cl(shown - r, 0, 1);
          let s = 0.4 + 0.6 * E.outBack(p);
          let o = 0.08 + 0.92 * p;
          if (fail && i === failIdx && lt >= failAt) {
            d.style.background = '#FF5C6C';
            d.style.boxShadow = '0 0 0 5px rgba(255,92,108,.35), 0 0 30px rgba(255,92,108,.8)';
            s = 1.25 + 0.4 * Math.sin(Math.PI * pr(lt, failAt, 0.4));
          } else if (fail && lt >= failAt) {
            o *= lerp(1, 0.4, pr(lt, failAt, 0.3));
          }
          d.style.opacity = o;
          d.style.transform = `scale(${s})`;
        });
        fadeUp(label, lt, fs + fd * 0.6, 0.4);
        if (fail) fadeUp(fail, lt, failAt + 0.2, 0.45);
      },
    };
  };

  // Abschluss / Call-to-Action
  S.cta = (sc, el) => {
    const box = h('div', 'size-' + (sc.size || 'l'));
    box.style.display = 'flex'; box.style.flexDirection = 'column';
    let kicker = null;
    if (sc.kicker) { kicker = h('div', 'kicker', rich(sc.kicker)); box.append(kicker); }
    const words = wordsInto(box, sc.lines, 'line');
    const btn = h('div', 'follow', rich(sc.button || '+ Folgen'));
    const save = h('div', 'save', ICON.bookmark + `<span>${rich(sc.save || 'Speichern, damit du es nicht vergisst')}</span>`);
    const disc = h('div', 'disclaimer', rich(sc.disclaimer || ''));
    box.append(btn, save);
    if (sc.disclaimer) box.append(disc);
    el.append(box);
    const wordEnd = 0.25 + Math.max(0, words.length - 1) * 0.08 + 0.42;
    return {
      cues: [{ t: wordEnd + 0.15, type: 'pop' }],
      update(lt) {
        if (kicker) fadeUp(kicker, lt, 0, 0.35, 20);
        const end = animWords(words, lt, 0.25, 0.08, 0.42);
        const q = pr(lt, end + 0.1, 0.45), b = E.outBack(q);
        const pulse = lt > end + 0.6 ? 1 + 0.035 * Math.sin((lt - end) * 5) : 1;
        btn.style.opacity = cl(q * 1.6);
        btn.style.transform = `scale(${(0.7 + 0.3 * b) * pulse})`;
        fadeUp(save, lt, end + 0.4, 0.4);
        if (sc.disclaimer) fadeUp(disc, lt, end + 0.6, 0.4);
      },
    };
  };

  // ---------- Zeitachse ----------
  const OVERLAP = 0.15;
  let SPEC = null, scenes = [], DUR = 0, CUES = [], particles = [];

  window.loadSpec = function (spec) {
    SPEC = spec;
    if (spec.accent) document.documentElement.style.setProperty('--acc', spec.accent);
    $('series').textContent = spec.series || 'Wissen';
    $('part').textContent = spec.partLabel || ('Teil ' + (spec.part || 1));
    const root = $('scenes');
    let t = 0;
    spec.scenes.forEach((sc, i) => {
      if (!S[sc.type]) throw new Error('Unbekannter Szenentyp: ' + sc.type);
      const el = h('div', 'scene');
      root.append(el);
      const inst = S[sc.type](sc, el);
      const last = i === spec.scenes.length - 1;
      scenes.push({ sc, el, inst, start: t, dur: sc.dur, last });
      t = t + sc.dur - (last ? 0 : OVERLAP);
    });
    DUR = t;
    // Sound-Cues
    CUES = [{ t: 0, type: 'impact' }];
    scenes.forEach((s, i) => {
      if (i > 0) CUES.push({ t: s.start, type: 'whoosh' });
      (s.inst.cues || []).forEach(c => CUES.push(Object.assign({}, c, { t: s.start + c.t })));
    });
    CUES = CUES.filter(c => c.t < DUR - 0.2).sort((a, b) => a.t - b.t);
    // Partikel
    const rnd = mulberry32(spec.seed || 42);
    const pc = $('particles');
    for (let i = 0; i < 34; i++) {
      const d = h('div', 'particle');
      const size = 3 + rnd() * 5;
      d.style.width = d.style.height = size + 'px';
      pc.append(d);
      particles.push({ el: d, x: rnd() * 1080, y: rnd() * 1920, sp: 12 + rnd() * 30, ph: rnd() * 6.28, amp: 10 + rnd() * 25 });
    }
    window.seek(0);
  };

  window.timeline = () => ({ duration: DUR, cues: CUES, scenes: scenes.map(s => ({ type: s.sc.type, start: s.start, dur: s.dur })) });

  window.seek = function (t) {
    scenes.forEach(s => {
      const lt = t - s.start;
      const visible = lt >= 0 && (lt <= s.dur || (s.last && t <= DUR + 1));
      s.el.style.display = visible ? 'flex' : 'none';
      if (!visible) return;
      const enter = s.start === 0 ? 1 : E.outCubic(pr(lt, 0, 0.4));
      const exit = s.last ? 0 : pr(lt, s.dur - 0.3, 0.3);
      s.el.style.opacity = enter * (1 - exit);
      s.el.style.transform = `translateY(${(1 - enter) * 60 - E.inOut(exit) * 50}px) scale(${1 - exit * 0.04})`;
      s.inst.update(lt, s.dur);
    });
    // HUD
    $('progressFill').style.width = (100 * cl(t / DUR)) + '%';
    // Maskottchen: schweben, blinzeln, bei "ding" hüpfen
    let jump = 0;
    CUES.forEach(c => {
      if ((c.type === 'ding' || c.type === 'pop') && t >= c.t && t < c.t + 0.45) {
        jump = Math.max(jump, Math.sin(Math.PI * (t - c.t) / 0.45));
      }
    });
    const bob = Math.sin(t * 2.2) * 6 - jump * 26;
    $('coin').style.transform = `translateY(${bob}px) rotate(${Math.sin(t * 1.3) * 5}deg) scale(${1 + jump * 0.06})`;
    $('shadow').setAttribute('opacity', (0.35 - jump * 0.15).toFixed(3));
    const halo = $('halo');
    if (halo) halo.setAttribute('opacity', (0.55 + 0.25 * Math.sin(t * 2.6) + jump * 0.6).toFixed(3));
    const bl = (t % 3.4);
    $('eyes').style.transform = `scaleY(${bl < 0.12 ? 0.12 : 1})`;
    // Hintergrund
    $('grid').style.backgroundPosition = `0px ${(t * 40) % 96}px`;
    $('glow').style.transform = `translate(${Math.sin(t * 0.5) * 40}px, ${Math.cos(t * 0.4) * 30}px) scale(${1 + 0.05 * Math.sin(t * 0.8)})`;
    particles.forEach(p => {
      const y = ((p.y - t * p.sp) % 1920 + 1920) % 1920;
      const x = p.x + Math.sin(t * 0.6 + p.ph) * p.amp;
      p.el.style.transform = `translate(${x}px, ${y}px)`;
      p.el.style.opacity = (0.12 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.5 + p.ph))).toFixed(3);
    });
  };
})();
