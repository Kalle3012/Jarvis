/* Szenen-Typen des Studios. Jede Szene baut ihr DOM einmal (build) und
   meldet Animationen mit Zeitpunkten an. Zeiten können am gesprochenen Text
   hängen (ctx.T("w:Wort")), dadurch passt alles exakt zur Stimme.

   Inhaltszone: x 70–940, y 470–1190 (darunter Untertitel, rechts App-Buttons). */
(function () {
  'use strict';
  const S = window.SCENES = window.SCENES || {};
  const X0 = 70, XW = 870, Y0 = 470, Y1 = 1190;

  function place(el, x, y, w) {
    el.classList.add('abs');
    el.style.left = x + 'px'; el.style.top = y + 'px';
    if (w) el.style.width = w + 'px';
    return el;
  }
  function centerBlock(el, top, bottom) {
    // vertikal in [top,bottom] zentrieren
    const hgt = el.offsetHeight;
    el.style.top = Math.round(top + Math.max(0, (bottom - top - hgt) / 2)) + 'px';
  }

  // ---------------------------------------------------------------- hook
  // Große Schlagzeile + Maskottchen. Steht ab Bild 1 (kein leerer Anfang).
  S.hook = {
    mascot: 'hero',
    build(ctx, sc, U) {
      // Frage aus den Kommentaren: Kärtchen oben statt Kicker, ohne Benutzernamen (Datenschutz)
      let headTop = 390;
      if (sc.kommentar) {
        const card = U.h('div', 'cmt',
          `<div class="cmt-top"><svg class="cmt-av" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" fill="#E6E8F2" stroke="#1E2140" stroke-width="3"/>` +
          `<circle cx="26" cy="21" r="8" fill="#9EA3C0"/><path d="M11 43 Q26 27 41 43" fill="#9EA3C0"/></svg>` +
          `<span>${U.rich(sc.kommentarLabel || 'Frage aus den Kommentaren')}</span></div>` +
          `<div class="cmt-txt">${U.rich(sc.kommentar)}</div>`);
        ctx.el.appendChild(card);
        U.fitBox(card.querySelector('.cmt-txt'), XW - 70, 180, 34);
        card.dataset.base = 'rotate(-1.5deg)';
        ctx.A(card, 'pop', 0, 0.35);
        headTop = card.offsetTop + card.offsetHeight + 46;
      } else {
        U.kicker(ctx, sc.kicker === undefined ? 'Was dir keiner erklärt' : sc.kicker, 0);
      }
      let size = { xl: 118, l: 100, m: 86, s: 74 }[sc.size || (sc.kommentar ? 'm' : 'l')];
      const head = U.h('div', 'head');
      head.style.fontSize = size + 'px';
      (sc.lines || []).forEach((ln, i) => {
        const l = U.h('span', 'ln', U.rich(ln));
        head.appendChild(l);
      });
      place(head, X0, headTop, XW);
      ctx.el.appendChild(head);
      head.querySelectorAll('.ln').forEach(l => U.fit(l, XW, 60));
      // mit Kommentar-Kärtchen: über dem Maskottchen enden (Glühbirne beginnt bei y ≈ 850)
      for (let g = 0; g < 20 && sc.kommentar && headTop + head.offsetHeight > 860 && size > 56; g++) {
        size -= 4; head.style.fontSize = size + 'px';
        head.querySelectorAll('.ln').forEach(l => { l.style.fontSize = ''; U.fit(l, XW, 50); });
      }
      // Zeilen erscheinen sofort, die letzte(n) ggf. mit dem Wort (sc.reveal)
      head.querySelectorAll('.ln').forEach((l, i) => {
        const at = (sc.reveal || {})[i];
        if (at !== undefined) ctx.A(l, 'up', ctx.T(at, 0), 0.35, { dist: 30 });
      });
      ctx.marks(head, 0.4);
      // Serien-Etikett oben rechts ("Teil 1/3"), sichtbar ab dem ersten Bild (auch im Vorschaubild)
      const teil = sc.teil || ctx.spec.teil;
      if (teil) {
        const b = U.h('div', 'badge', U.rich(String(teil)));
        b.style.background = ctx.pillar.mk;
        ctx.el.appendChild(b);
        b.dataset.base = 'rotate(4deg)';
        if (sc.kommentar) b.style.top = '226px'; // sitzt dann wie ein Sticker auf der Ecke des Kommentar-Kärtchens
        ctx.A(b, 'pop', 0, 0.35);
      }
      if (sc.icon) {
        const ic = U.icon(sc.icon, 190);
        const box = U.h('div', 'abs');
        box.appendChild(ic);
        place(box, sc.iconX || 760, sc.iconY || 980);
        box.dataset.base = `rotate(${sc.iconRot || 8}deg)`;
        ctx.el.appendChild(box);
        ctx.draw(box, ctx.T(sc.iconAt, 0.5), 0.7);
      }
    },
  };

  // ---------------------------------------------------------------- text
  S.text = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const size = { xl: 112, l: 96, m: 80, s: 66 }[sc.size || 'm'];
      const box = U.h('div', 'abs');
      place(box, X0, Y0, sc.icon ? 640 : XW);
      const head = U.h('div', 'head');
      head.style.fontSize = size + 'px';
      (sc.lines || []).forEach(ln => head.appendChild(U.h('span', 'ln', U.rich(ln))));
      box.appendChild(head);
      let sub = null;
      if (sc.sub) {
        sub = U.h('div', 'sub', U.rich(sc.sub));
        sub.style.marginTop = '34px';
        box.appendChild(sub);
      }
      ctx.el.appendChild(box);
      head.querySelectorAll('.ln').forEach(l => U.fit(l, sc.icon ? 640 : XW, 52));
      centerBlock(box, Y0, sc.note ? Y1 - 90 : Y1);
      const lines = head.querySelectorAll('.ln');
      lines.forEach((l, i) => ctx.A(l, 'up', ctx.T((sc.at || [])[i], 0.05 + i * 0.12), 0.4, { dist: 34 }));
      if (sub) ctx.A(sub, 'up', ctx.T(sc.subAt, Math.max(0.5, ctx.segs.length > 1 ? ctx.segs[1].start : 0.6)), 0.4, { dist: 24 });
      ctx.marks(box, 0.5);
      if (sc.icon) {
        const ic = U.icon(sc.icon, 230);
        const ib = U.h('div', 'abs');
        ib.appendChild(ic);
        place(ib, 720, Math.max(Y0, parseFloat(box.style.top) + 10));
        ib.dataset.base = `rotate(${sc.iconRot == null ? 6 : sc.iconRot}deg)`;
        ctx.el.appendChild(ib);
        ctx.draw(ib, ctx.T(sc.iconAt, 0.25), 0.8);
      }
      if (sc.stamp) stamp(ctx, U, sc.stamp, sc.stampAt, sc.stampX, sc.stampY);
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 0.8), 1105);
    },
  };

  function stamp(ctx, U, text, at, x, y) {
    const st = U.h('div', 'abs', U.esc(text));
    Object.assign(st.style, {
      fontWeight: 900, fontSize: '76px', color: 'var(--red)', border: '9px solid var(--red)', borderRadius: '18px',
      padding: '4px 26px 8px', letterSpacing: '4px', textTransform: 'uppercase', background: 'rgba(255,255,255,.35)',
      mixBlendMode: 'multiply', whiteSpace: 'nowrap',
    });
    place(st, x || 560, y || 880);
    ctx.el.appendChild(st);
    // nie über den Rand: erst verkleinern, dann nach links schieben (Bühne 1080 breit, 40 px Rand)
    let fs = 76;
    while (st.offsetWidth > 900 && fs > 48) { fs -= 4; st.style.fontSize = fs + 'px'; }
    const maxX = 1040 - st.offsetWidth;
    if (parseFloat(st.style.left) > maxX) st.style.left = Math.max(40, maxX) + 'px';
    const t = ctx.T(at, 1.0);
    ctx.A(st, 'stamp', t, 0.28, { rot: -9 });
    ctx.cue('stamp', t + 0.12);
    return st;
  }

  // ---------------------------------------------------------------- big
  // Eine große Zahl (optional zählend) mit Beschriftung, Icon und Notiz-Pfeil.
  S.big = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const wrap = U.h('div', 'abs');
      place(wrap, X0, Y0, XW);
      wrap.style.textAlign = sc.align || 'center';
      if (sc.label) {
        const lb = U.h('div', 'sub', U.rich(sc.label));
        lb.style.marginBottom = '10px';
        lb.style.fontSize = (sc.labelSize || 62) + 'px';
        lb.style.color = 'var(--ink)';
        wrap.appendChild(lb);
        wrap._label = lb;
      }
      const val = U.h('div', 'head');
      val.style.fontSize = (sc.size || 200) + 'px';
      val.style.letterSpacing = '-4px';
      val.style.whiteSpace = 'nowrap';
      const num = U.h('span', sc.color === 'red' ? 'mk red' : sc.color === 'green' ? 'mk green' : (sc.color === 'plain' ? '' : 'mk'));
      val.appendChild(num);
      wrap.appendChild(val);
      const c = sc.count;
      // zum Einpassen den breiteren der beiden Werte nehmen
      const cTxt = v => (c.prefix || '') + U.fmt(v, c.dec || 0) + (c.suffix || '');
      num.textContent = c ? (cTxt(c.from || 0).length > cTxt(c.to).length ? cTxt(c.from || 0) : cTxt(c.to)) : (sc.value || '');
      if (sc.sub) {
        const sb = U.h('div', 'sub', U.rich(sc.sub));
        sb.style.marginTop = '14px';
        sb.style.fontSize = (sc.subSize || 58) + 'px';
        wrap.appendChild(sb);
        wrap._sub = sb;
      }
      let an = null;
      if (sc.annot && sc.annot.below) {
        an = U.h('div', 'hand', U.esc(sc.annot.text));
        Object.assign(an.style, { fontSize: (sc.annot.size || 70) + 'px', whiteSpace: 'pre', lineHeight: '0.95', marginTop: '34px', display: 'inline-block', transform: `rotate(${sc.annot.rot == null ? -3 : sc.annot.rot}deg)`, color: sc.annot.color || 'var(--ink2)' });
        wrap.appendChild(U.h('div', '')).appendChild(an);
      }
      ctx.el.appendChild(wrap);
      U.fit(val, XW, 80);
      let iconH = sc.icon ? (sc.iconSize || 220) : 0;
      // Alles muss in die Inhaltszone passen (darunter liegen die Untertitel)
      const avail = (sc.note ? Y1 - 80 : Y1) - Y0;
      let guard = 0;
      while (wrap.offsetHeight + (iconH ? iconH - 10 : 0) > avail && guard++ < 40) {
        if (iconH > 150) iconH -= 20;
        else { const fs = parseFloat(val.style.fontSize); if (fs <= 110) break; val.style.fontSize = (fs - 10) + 'px'; }
      }
      if (wrap.offsetHeight + (iconH ? iconH - 10 : 0) > avail) U.warn(`Szene ${ctx.i + 1}: Inhalt zu hoch für die Inhaltszone`);
      centerBlock(wrap, Y0 + (iconH ? iconH - 10 : 0), sc.note ? Y1 - 80 : Y1);
      const t0 = ctx.T(sc.at, 0.1);
      if (wrap._label) ctx.A(wrap._label, 'up', ctx.T(sc.labelAt, 0.05), 0.4, { dist: 24 });
      ctx.A(val, 'pop', t0, 0.45);
      ctx.cue('pop', t0);
      // count.at: Zahl steht erst mit "from" da und zählt später (z. B. 10.000 € -> 8.203 €);
      // count.until: Zählen endet genau, wenn das Zielwort gesprochen wird
      let tc = t0, cd = 0;
      if (c) {
        tc = c.at ? Math.max(t0, ctx.T(c.at, t0)) : t0;
        cd = c.dur || 1.4;
        if (c.until) cd = Math.max(0.6, ctx.T(c.until, tc + cd) + 0.15 - tc);
        ctx.A(num, 'count', tc, cd, { from: c.from || 0, to: c.to, prefix: c.prefix, suffix: c.suffix, dec: c.dec, ease: c.ease });
        const nt = Math.max(7, Math.round(cd * 5));
        for (let k = 0; k < nt; k++) ctx.cue('tick', tc + (k / nt) * cd * 0.8, { gain: 0.5 });
      }
      if (num.className) {
        num.dataset.own = '1';
        const tm = c ? tc + cd * (c.at ? 0.95 : 0.7) : t0 + 0.25;
        ctx.A(num, 'mark', tm, 0.35);
        // erst schwarz, beim Markieren in die Markerfarbe (z. B. rot nach dem Runterzählen)
        if (c && c.at) ctx.A(num, 'fn', tm, 0.05, { fn: p => { num.style.color = p > 0 ? '' : 'var(--ink)'; } });
      }
      if (wrap._sub) { ctx.A(wrap._sub, 'up', ctx.T(sc.subAt, t0 + 0.6), 0.4, { dist: 24 }); }
      ctx.marks(wrap, t0 + 0.7);
      if (sc.icon) {
        const ib = U.h('div', 'abs');
        ib.appendChild(U.icon(sc.icon, iconH));
        place(ib, (U.W - iconH) / 2 - 40, Math.max(Y0 - 30, parseFloat(wrap.style.top) - iconH + 10));
        ib.dataset.base = 'rotate(-6deg)';
        ctx.el.appendChild(ib);
        ctx.draw(ib, ctx.T(sc.iconAt, 0.15), 0.7);
      }
      if (an) { const ta = ctx.T(sc.annot.at, 1.2); ctx.A(an, 'write', ta, 0.5); ctx.cue('scribble', ta, { dur: 0.5 }); }
      else if (sc.annot) annotate(ctx, U, sc.annot, val);
      U.note(ctx, sc.note, ctx.T(sc.noteAt, t0 + 0.8), 1110);
    },
  };

  // Handschriftliche Notiz mit Pfeil auf ein Element
  function annotate(ctx, U, a, target) {
    const note = U.h('div', 'hand abs', U.esc(a.text));
    note.style.fontSize = (a.size || 64) + 'px';
    note.style.whiteSpace = 'pre';
    note.style.lineHeight = '0.95';
    note.style.transform = `rotate(${a.rot == null ? -4 : a.rot}deg)`;
    if (a.color) note.style.color = a.color;
    place(note, a.x, a.y);
    ctx.el.appendChild(note);
    const t = ctx.T(a.at, 1.2);
    ctx.A(note, 'write', t, 0.5);
    ctx.cue('scribble', t, { dur: 0.5 });
    if (a.to) {
      const ar = U.arrow(a.from[0], a.from[1], a.to[0], a.to[1], a.bend == null ? 0.25 : a.bend, a.color);
      ctx.el.appendChild(ar);
      ctx.A(ar.firstChild, 'draw', t + 0.35, 0.4);
    }
  }

  // ---------------------------------------------------------------- versus
  // Zwei Zettel nebeneinander (z. B. Lisa vs. Tom) mit Zählern und Balken.
  S.versus = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const items = sc.items || [];
      const cw = 405, gap = 50, top = Y0 + 20;
      // Ergebnis UND Fußnote: Zettel kürzer, damit beides darunter Platz hat (Untertitel ab y=1236)
      const both = !!(sc.result && sc.note);
      const chH = both ? 510 : sc.result ? 560 : 610;
      const barMax = both ? 60 : sc.result ? 90 : 140;
      const maxV = Math.max(...items.map(it => it.value || 0), 1);
      items.forEach((it, i) => {
        const card = U.h('div', 'card');
        place(card, X0 + i * (cw + gap), top, cw);
        card.style.height = chH + 'px';
        card.dataset.base = `rotate(${i ? 1.4 : -1.6}deg)`;
        card.appendChild(U.h('div', 'tape'));
        const ic = U.icon(it.icon || 'person', 170, it.color);
        Object.assign(ic.style, { position: 'absolute', left: (cw - 170) / 2 + 'px', top: '22px' });
        card.appendChild(ic);
        const nm = U.h('div', 'head', U.rich(it.name));
        Object.assign(nm.style, { position: 'absolute', left: '10px', right: '10px', top: '192px', fontSize: '78px', textAlign: 'center', whiteSpace: 'nowrap' });
        card.appendChild(nm);
        const dt = U.h('div', 'sub', U.rich(it.detail || ''));
        Object.assign(dt.style, { position: 'absolute', left: '10px', right: '10px', top: '282px', fontSize: '50px', textAlign: 'center', whiteSpace: 'nowrap' });
        card.appendChild(dt);
        const bar = U.h('div', 'abs');
        const bh = Math.max(16, (it.value || 0) / maxV * barMax);
        Object.assign(bar.style, {
          left: '90px', right: '90px', bottom: '104px', height: bh + 'px', borderRadius: '12px 12px 4px 4px',
          border: '7px solid var(--ink)', transformOrigin: '50% 100%',
          background: `repeating-linear-gradient(-35deg, ${it.color || 'var(--fc)'} 0 14px, rgba(255,255,255,.6) 14px 21px)`,
        });
        card.appendChild(bar);
        const val = U.h('div', 'head');
        Object.assign(val.style, { position: 'absolute', left: 0, right: 0, bottom: '22px', textAlign: 'center', fontSize: '70px', letterSpacing: '-2px', whiteSpace: 'nowrap' });
        card.appendChild(val);
        const suffix = it.suffix == null ? ' €' : it.suffix;
        val.textContent = U.fmt(it.value || 0) + suffix;
        ctx.el.appendChild(card);
        U.fit(nm, cw - 30, 40); U.fit(dt, cw - 30, 34); U.fit(val, cw - 24, 36);
        const tIn = ctx.T(it.at, 0.1 + i * 0.35);
        ctx.A(card, 'up', tIn, 0.45, { dist: 50 });
        ctx.A(ic, 'draw', tIn + 0.1, 0.6);
        ctx.cue('pop', tIn);
        const tV = ctx.T(it.valueAt != null ? it.valueAt : sc.valueAt, tIn + 1.0);
        ctx.A(bar, 'grow', tV, 0.9);
        ctx.A(val, 'count', tV, 1.0, { from: 0, to: it.value || 0, suffix });
        ctx.A(val, 'fade', tV, 0.15); // vorher keine irreführende "0 €"-Anzeige
        ctx.cue('scribble', tV, { dur: 0.6 });
        ctx.marks(card, tIn + 0.4);
      });
      if (sc.result) {
        const r = U.h('div', 'head', U.rich(sc.result));
        Object.assign(r.style, { fontSize: '80px', textAlign: 'center' });
        place(r, X0, top + chH + (both ? 22 : 36), XW);
        ctx.el.appendChild(r);
        U.fit(r, XW, 44);
        const tr = ctx.T(sc.resultAt, ctx.speechEnd - 0.6);
        ctx.A(r, 'pop', tr, 0.4);
        ctx.cue('ding', tr);
        ctx.marks(r, tr + 0.15, { noSync: true });
      }
      U.note(ctx, sc.note, ctx.T(sc.noteAt, ctx.T(sc.valueAt, 2.0)), top + chH + (both ? 124 : 28));
    },
  };

  // ---------------------------------------------------------------- chart (Linien)
  S.chart = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const L = X0 + 20, R = 900, T = Y0 + 40, B = 1080;
      const series = sc.series || [];
      const maxV = sc.max || Math.max(...series.flatMap(s => s.points)) * 1.08;
      const n = Math.max(...series.map(s => s.points.length));
      const x = i => L + (R - L) * (i / (n - 1));
      const y = v => B - (B - T) * (v / maxV);
      let svg = `<svg class="doodle ink abs" style="left:0;top:0;overflow:visible" width="${U.W}" height="${U.H}" viewBox="0 0 ${U.W} ${U.H}">`;
      svg += `<path class="s axis" pathLength="1" d="M${L} ${T - 30} V${B} H${R + 30}" style="stroke-width:6"/>`;
      series.forEach((s, si) => {
        const pts = s.points.map((v, i) => [x(i), y(v)]);
        // weiche Kurve (Catmull-Rom -> Bezier)
        let d = `M${pts[0][0]} ${pts[0][1]}`;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
          const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
          const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
          d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
        }
        if (s.area) svg += `<path class="area" data-si="${si}" d="${d} L${R} ${B} L${L} ${B} Z" style="fill:${s.color || 'var(--fc)'};opacity:0"/>`;
        svg += `<path class="s line" data-si="${si}" pathLength="1" d="${d}" style="stroke:${s.stroke || 'var(--ink)'};stroke-width:${s.width || 11};${s.dashed ? 'stroke-width:6' : ''}"/>`;
      });
      svg += `</svg>`;
      const holder = U.h('div', 'abs', svg, { left: 0, top: 0 });
      ctx.el.appendChild(holder);
      const s0 = holder.querySelector('svg');
      ctx.A(s0.querySelector('.axis'), 'line', 0.05, 0.4, { ease: 'lin' });
      const t0 = ctx.T(sc.drawAt, 0.4);
      const dd = sc.until ? Math.max(0.8, ctx.T(sc.until, t0 + 2.4) - t0) : (sc.drawDur || 2.4);
      s0.querySelectorAll('.line').forEach(p => {
        const s = series[+p.dataset.si];
        const ts = ctx.T(s.at, t0);
        if (s.dashed) {
          // gestrichelt: Maske über Clip-Rechteck
          p.style.strokeDasharray = '0.018 0.014';
          const clipId = 'c' + Math.random().toString(36).slice(2);
          const cp = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
          cp.id = clipId;
          const rc = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          rc.setAttribute('x', L - 10); rc.setAttribute('y', 0); rc.setAttribute('height', U.H); rc.setAttribute('width', 0);
          cp.appendChild(rc); s0.appendChild(cp);
          p.setAttribute('clip-path', `url(#${clipId})`);
          ctx.A(rc, 'fn', ts, s.dur || dd, { fn: q => rc.setAttribute('width', (R - L + 40) * U.E.inOutSine(q)) });
        } else ctx.A(p, 'line', ts, s.dur || dd);
        ctx.cue('scribble', ts, { dur: Math.min(1.6, s.dur || dd) });
      });
      s0.querySelectorAll('.area').forEach(p => {
        const s = series[+p.dataset.si];
        const ts = ctx.T(s.at, t0) + (s.dur || dd);
        ctx.A(p, 'fn', ts, 0.5, { fn: q => { p.style.opacity = (0.6 * q).toFixed(3); } });
      });
      // Beschriftungen am Ende der Linien
      series.forEach(s => {
        if (!s.label) return;
        const last = s.points[s.points.length - 1];
        const lb = U.h('div', 'hand abs', U.esc(s.label));
        lb.style.fontSize = (s.labelSize || 58) + 'px';
        lb.style.whiteSpace = 'nowrap';
        lb.style.lineHeight = '1';
        if (s.labelColor) lb.style.color = s.labelColor;
        const lx = s.labelX != null ? s.labelX : R - 300, ly = s.labelY != null ? s.labelY : y(last) - 80;
        place(lb, lx, ly);
        lb.style.transform = 'rotate(-3deg)';
        ctx.el.appendChild(lb);
        const ts = ctx.T(s.labelAt, ctx.T(s.at, t0) + (s.dur || dd) * 0.9);
        ctx.A(lb, 'write', ts, 0.45);
      });
      (sc.xlabels || []).forEach((t, i) => {
        if (sc.xstep && i % sc.xstep) return;
        const lb = U.h('div', 'abs', U.esc(t));
        Object.assign(lb.style, { fontWeight: 800, fontSize: '42px', color: '#6B7092', width: '120px', textAlign: 'center' });
        place(lb, x(i) - 60, B + 14);
        ctx.el.appendChild(lb);
        ctx.A(lb, 'fade', 0.2 + i * 0.03, 0.3);
      });
      if (sc.legend) {
        series.forEach((s, si) => {
          if (!s.name) return;
          const row = U.h('div', 'abs', `<svg width="80" height="20" viewBox="0 0 80 20"><path d="M4 10 H76" style="fill:none;stroke:${s.stroke || 'var(--ink)'};stroke-width:${s.dashed ? 6 : 9};stroke-linecap:round;${s.dashed ? 'stroke-dasharray:12 10' : ''}"/></svg><span>${U.esc(s.name)}</span>`);
          Object.assign(row.style, { display: 'flex', alignItems: 'center', gap: '14px', fontFamily: 'Caveat', fontWeight: 700, fontSize: '50px', color: s.dashed ? '#6B7092' : 'var(--ink)' });
          place(row, L + 40, T - 10 + (series.length - 1 - si) * 62);
          ctx.el.appendChild(row);
          ctx.A(row, 'write', ctx.T(s.at, t0) + 0.1, 0.4);
        });
      }
      if (sc.xtitle) {
        const xt = U.h('div', 'hand abs', U.esc(sc.xtitle));
        Object.assign(xt.style, { fontSize: '44px', width: '400px', textAlign: 'right' });
        place(xt, R - 380, B + 58);
        ctx.el.appendChild(xt);
        ctx.A(xt, 'fade', 0.3, 0.3);
      }
      if (sc.annot) annotate(ctx, U, sc.annot);
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 1.0), 1150);
    },
  };

  // ---------------------------------------------------------------- bars
  S.bars = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const items = sc.items || [];
      const n = items.length;
      const top = Y0 + 70, base = 1040, gap = n > 3 ? 40 : 70;
      const bw = Math.min(300, (XW - gap * (n - 1)) / n);
      const totalW = n * bw + (n - 1) * gap;
      const left = X0 + (XW - totalW) / 2;
      const maxV = sc.max || Math.max(...items.map(i => i.value));
      // Grundlinie
      const axis = U.h('div', 'abs', `<svg class="doodle ink" width="${XW + 20}" height="20" viewBox="0 0 ${XW + 20} 20"><path class="s" pathLength="1" d="M4 10 Q${XW / 2} 6 ${XW + 16} 11" style="stroke-width:7"/></svg>`);
      place(axis, X0 - 10, base - 6);
      ctx.el.appendChild(axis);
      ctx.A(axis.firstChild, 'draw', 0.05, 0.4);
      items.forEach((it, i) => {
        const x = left + i * (bw + gap);
        const hgt = Math.max(12, (it.value / maxV) * (base - top - 90));
        const bar = U.h('div', 'abs');
        Object.assign(bar.style, {
          left: x + 'px', width: bw + 'px', top: (base - hgt) + 'px', height: hgt + 'px',
          border: '7px solid var(--ink)', borderBottom: 'none', borderRadius: '14px 14px 0 0', transformOrigin: '50% 100%',
          background: `repeating-linear-gradient(-35deg, ${it.color || 'var(--fc)'} 0 16px, rgba(255,255,255,.5) 16px 23px)`,
        });
        bar.classList.add('ink');
        ctx.el.appendChild(bar);
        const val = U.h('div', 'head', U.rich(it.text || U.fmt(it.value)));
        Object.assign(val.style, { position: 'absolute', left: (x - 40) + 'px', width: (bw + 80) + 'px', textAlign: 'center', top: (base - hgt - 92) + 'px', fontSize: (sc.valueSize || 70) + 'px', letterSpacing: '-2px' });
        ctx.el.appendChild(val);
        const lb = U.h('div', 'sub', U.rich(it.label));
        Object.assign(lb.style, { position: 'absolute', left: (x - 30) + 'px', width: (bw + 60) + 'px', textAlign: 'center', top: (base + 18) + 'px', fontSize: (sc.labelSize || 40) + 'px', color: 'var(--ink)', lineHeight: '1.1' });
        ctx.el.appendChild(lb);
        U.fit(val, bw + 80, 36);
        const t = ctx.T(it.at, 0.3 + i * 0.45);
        ctx.A(lb, 'fade', t - 0.1 < 0 ? 0 : t - 0.1, 0.3);
        ctx.A(bar, 'grow', t, 0.7);
        const tv = it.valueAt ? Math.max(t + 0.5, ctx.T(it.valueAt, t + 0.5)) : t + 0.5;
        ctx.A(val, 'pop', tv, 0.35);
        ctx.cue('pop', tv);
        ctx.marks(val, tv + 0.2, { noSync: true, silent: true });
        if (it.icon) {
          const ib = U.h('div', 'abs');
          ib.appendChild(U.icon(it.icon, Math.min(130, bw - 40)));
          place(ib, x + (bw - Math.min(130, bw - 40)) / 2, base - hgt + 20);
          ctx.el.appendChild(ib);
          ctx.draw(ib, t + 0.6, 0.5, { silent: true });
        }
      });
      if (sc.annot) annotate(ctx, U, sc.annot);
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 1.0), 1146);
    },
  };

  // ---------------------------------------------------------------- list
  // Punkte erscheinen synchron zum Sprechen (Standard: Punkt i = Abschnitt i+offset)
  S.list = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const items = sc.items || [];
      const box = U.h('div', 'abs');
      place(box, X0, Y0, XW);
      const rows = [];
      items.forEach((it, i) => {
        const row = U.h('div', '');
        Object.assign(row.style, { display: 'flex', alignItems: 'center', gap: '34px', marginBottom: (i < items.length - 1 ? (sc.gap || 40) : 0) + 'px' });
        const ib = U.h('div', '');
        Object.assign(ib.style, { width: '140px', height: '140px', flex: '0 0 140px', position: 'relative' });
        let icon;
        if (/^\d+$/.test(String(it.icon || ''))) {
          icon = U.h('div', '', `<svg class="doodle ink" viewBox="0 0 200 200" width="140" height="140"><circle class="f" cx="100" cy="100" r="74"/><circle class="s" pathLength="1" cx="100" cy="100" r="74"/></svg>`);
          const num = U.h('div', 'head', U.esc(it.icon));
          Object.assign(num.style, { position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '74px', paddingBottom: '6px' });
          icon.appendChild(num);
          icon.style.position = 'relative';
        } else {
          icon = U.icon(it.icon || 'check', 140, it.icon === 'cross' || it.icon === 'crossCircle' ? 'var(--redmk)' : null);
          if (it.icon === 'cross') icon.querySelectorAll('.s').forEach(s => { s.style.stroke = 'var(--red)'; s.style.strokeWidth = 14; });
          if (it.icon === 'check') icon.querySelectorAll('.s').forEach(s => { s.style.stroke = 'var(--green)'; s.style.strokeWidth = 14; });
        }
        ib.appendChild(icon);
        const tx = U.h('div', 'head', U.rich(it.text));
        Object.assign(tx.style, { fontSize: (sc.size || 64) + 'px', lineHeight: '1.1', letterSpacing: '-1px', flex: '1', textWrap: 'balance' });
        if (it.sub) {
          const sb = U.h('div', 'sub', U.rich(it.sub));
          Object.assign(sb.style, { fontSize: '40px', marginTop: '8px', letterSpacing: '0' });
          tx.appendChild(sb);
        }
        row.appendChild(ib); row.appendChild(tx);
        box.appendChild(row);
        rows.push({ row, icon, tx });
      });
      ctx.el.appendChild(box);
      const avail = Y1 - Y0 - (sc.note ? 90 : 0);
      // Einpassen: alle Größen gemeinsam verkleinern (Kinder haben feste px-Größen)
      const base = sc.size || 64;
      const sizeAll = k => rows.forEach(r => {
        r.tx.style.fontSize = Math.round(base * k) + 'px';
        const sb = r.tx.querySelector('.sub'); if (sb) sb.style.fontSize = Math.round(40 * Math.max(k, 0.9)) + 'px';
        const sv = r.row.firstChild; const px = Math.round(140 * Math.max(k, 0.75));
        sv.style.width = sv.style.height = px + 'px'; sv.style.flex = `0 0 ${px}px`;
        sv.querySelectorAll('svg').forEach(g => { g.setAttribute('width', px); g.setAttribute('height', px); });
      });
      for (let k = 1, guard = 0; (box.scrollWidth > XW + 1 || box.offsetHeight > avail + 1) && k > 0.6 && guard++ < 20;) { k -= 0.04; sizeAll(k); }
      // Platz übrig: Zeilen luftiger verteilen statt oben zu kleben
      if (sc.gap == null && rows.length > 1) {
        const extra = Math.min(50, (avail - 40 - box.offsetHeight) / (rows.length - 1));
        if (extra > 0) rows.slice(0, -1).forEach(r => { r.row.style.marginBottom = (40 + extra) + 'px'; });
      }
      centerBlock(box, Y0, sc.note ? Y1 - 90 : Y1);
      const off = sc.offset == null ? (ctx.segs.length > items.length ? 1 : 0) : sc.offset;
      rows.forEach((r, i) => {
        const t = ctx.T(items[i].at, ctx.segs[i + off] ? ctx.segs[i + off].start : 0.3 + i * 0.6);
        ctx.A(r.row, 'left', t, 0.4, { dist: 50 });
        ctx.A(r.icon.tagName === 'svg' ? r.icon : r.icon.querySelector('svg'), 'draw', t + 0.05, 0.45);
        ctx.cue('pop', t);
        ctx.marks(r.tx, t + 0.3);
      });
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 1.0), 1110);
    },
  };

  // ---------------------------------------------------------------- quiz
  S.quiz = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker || 'Quiz', 0.02);
      const q = U.h('div', 'head', U.rich(sc.question));
      Object.assign(q.style, { fontSize: (sc.qsize || 70) + 'px', lineHeight: '1.1' });
      place(q, X0, Y0 - 10, XW);
      ctx.el.appendChild(q);
      U.fitBox(q, XW, 250, 44);
      ctx.A(q, 'up', 0.05, 0.4, { dist: 30 });
      const qh = q.offsetHeight;
      const opts = sc.options || [];
      const tReveal = ctx.T(sc.revealAt, ctx.segs.length > 1 ? ctx.segs[ctx.segs.length - 1].start : ctx.speechEnd);
      let y = Y0 + qh + 30;
      const cards = [];
      opts.forEach((o, i) => {
        const card = U.h('div', 'card');
        place(card, X0 + 10, y, XW - 40);
        card.style.height = '118px';
        card.style.display = 'flex'; card.style.alignItems = 'center';
        card.dataset.base = `rotate(${[-0.8, 0.7, -0.5, 0.6][i % 4]}deg)`;
        const letter = U.h('div', 'head', 'ABCD'[i]);
        Object.assign(letter.style, { width: '110px', textAlign: 'center', fontSize: '64px', color: 'var(--ink2)' });
        const tx = U.h('div', 'head', U.rich(o));
        Object.assign(tx.style, { fontSize: '52px', flex: '1', letterSpacing: '-1px' });
        card.appendChild(letter); card.appendChild(tx);
        ctx.el.appendChild(card);
        U.fit(tx, XW - 200, 34);
        const t = ctx.T((sc.optAt || [])[i], 0.35 + i * 0.25);
        ctx.A(card, 'left', t, 0.35, { dist: 60 });
        ctx.cue('pop', t);
        cards.push(card);
        y += 146;
      });
      // Countdown-Ring während der Denkpause
      const cdT = ctx.T(sc.countAt, tReveal - 1.6);
      const ring = U.h('div', 'abs', `<svg viewBox="0 0 200 200" width="150" height="150" class="doodle"><circle cx="100" cy="100" r="70" style="fill:#fff;stroke:#D7DCE8;stroke-width:16"/><circle class="cd" cx="100" cy="100" r="70" pathLength="1" style="fill:none;stroke:var(--ink);stroke-width:16;stroke-linecap:round" transform="rotate(-90 100 100)"/></svg>`);
      const num = U.h('div', 'head', '3');
      Object.assign(num.style, { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '64px' });
      ring.appendChild(num);
      // unter den Antworten (oben rechts sitzt das Maskottchen); verschwindet vor der Auflösung
      place(ring, (U.W - 150) / 2, y + 6);
      ctx.el.appendChild(ring);
      const cdc = ring.querySelector('.cd');
      ctx.A(ring, 'fn', cdT, Math.max(0.3, tReveal - cdT), {
        fn: (p, raw) => {
          const on = raw >= 0 && raw < 1.0;
          ring.style.opacity = on ? 1 : (raw >= 1 ? U.cl(1 - (raw - 1) * 4) : 0);
          cdc.style.strokeDasharray = '1 1';
          cdc.style.strokeDashoffset = p.toFixed(4);
          num.textContent = String(Math.max(1, 3 - Math.floor(p * 3)));
        },
      });
      for (let k = 0; k < 3; k++) ctx.cue('tick', cdT + k * (tReveal - cdT) / 3, { gain: 0.9 });
      // Auflösung: Kreis um die richtige Antwort, Rest blasser
      const ci = sc.correct || 0;
      const good = cards[ci];
      const circ = U.h('div', 'abs', `<svg class="doodle ink" viewBox="0 0 900 160" width="${XW + 10}" height="170" style="overflow:visible"><path class="s" pathLength="1" d="M60 30 C220 -6 700 0 850 40 C900 80 860 150 640 156 C380 166 80 160 30 110 C0 70 40 30 160 22" style="stroke:var(--green);stroke-width:10"/></svg>`);
      place(circ, X0 - 20, parseFloat(good.style.top) - 22);
      ctx.el.appendChild(circ);
      ctx.A(circ.firstChild, 'draw', tReveal, 0.5);
      ctx.cue('ding', tReveal + 0.1);
      cards.forEach((c, i) => {
        if (i === ci) { ctx.A(c, 'fn', tReveal, 0.3, { fn: p => { c.style.background = p > 0 ? `color-mix(in srgb, #FFFEFB ${100 - 45 * p}%, var(--greenmk))` : ''; } }); return; }
        // erst ab der Auflösung eingreifen – vorher steuert die Einblend-Animation die Deckkraft
        ctx.A(c, 'fn', tReveal, 0.3, { fn: p => { if (p > 0) c.style.opacity = (1 - 0.55 * p).toFixed(3); } });
      });
      if (sc.sub) {
        const sb = U.h('div', 'sub', U.rich(sc.sub));
        place(sb, X0, y + 4, XW);
        ctx.el.appendChild(sb);
        ctx.A(sb, 'up', ctx.T(sc.subAt, tReveal + 0.6), 0.4, { dist: 24 });
        ctx.marks(sb, tReveal + 0.9);
      }
    },
  };

  // ---------------------------------------------------------------- flow (Schritte mit Pfeilen)
  S.flow = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const steps = sc.steps || [];
      const n = steps.length;
      const rowH = Math.min(230, (Y1 - Y0 - 20) / n);
      const icS = Math.min(170, rowH - 40);
      steps.forEach((st, i) => {
        const y = Y0 + i * rowH;
        const ib = U.h('div', 'abs');
        ib.appendChild(U.icon(st.icon, icS, st.color));
        place(ib, X0 + 10, y + (rowH - icS) / 2 - 10);
        ctx.el.appendChild(ib);
        const tx = U.h('div', 'head', U.rich(st.text));
        Object.assign(tx.style, { fontSize: (sc.size || 58) + 'px', lineHeight: '1.08', letterSpacing: '-1px' });
        place(tx, X0 + icS + 50, y, XW - icS - 60);
        ctx.el.appendChild(tx);
        if (st.sub) {
          const sb = U.h('div', 'sub', U.rich(st.sub));
          Object.assign(sb.style, { fontSize: '38px', marginTop: '6px' });
          tx.appendChild(sb);
        }
        U.fitBox(tx, XW - icS - 60, rowH - 30, 36);
        tx.style.top = (y + (rowH - 30 - tx.offsetHeight) / 2) + 'px';
        const t = ctx.T(st.at, ctx.segs[i] ? ctx.segs[i].start : 0.3 + i * 0.7);
        ctx.draw(ib, t, 0.6);
        ctx.A(tx, 'left', t + 0.1, 0.4, { dist: 40 });
        ctx.marks(tx, t + 0.4);
        if (i < n - 1) {
          const ax = X0 + 10 + icS / 2;
          const ar = U.arrow(ax - 6, y + rowH / 2 + icS / 2 - 4, ax + 4, y + rowH + (rowH - icS) / 2 - 8, 0.18);
          ctx.el.appendChild(ar);
          const tn = ctx.T((steps[i + 1] || {}).at, ctx.segs[i + 1] ? ctx.segs[i + 1].start : t + 0.7);
          ctx.A(ar.firstChild, 'draw', Math.max(t + 0.5, tn - 0.35), 0.3);
        }
        if (st.stamp) stamp(ctx, U, st.stamp, st.stampAt, st.stampX || 640, y + 10);
      });
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 1.0), 1150);
    },
  };

  // ---------------------------------------------------------------- dots (Korb voller Firmen)
  S.dots = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const cols = sc.cols || 14, rows = sc.rows || 9;
      const size = 50, gap = 12;
      const gw = cols * size + (cols - 1) * gap;
      const left = X0 + (XW - gw) / 2, top = Y0 + 20;
      const r = U.rng(sc.seed || 3);
      const palette = ['var(--fc)', '#B5DCFF', '#FAC9E4', '#B4F0C3', '#FFCC9C'];
      const dots = [];
      for (let k = 0; k < cols * rows; k++) {
        const d = U.h('div', 'abs');
        const cx = left + (k % cols) * (size + gap), cy = top + Math.floor(k / cols) * (size + gap);
        Object.assign(d.style, { left: cx + 'px', top: cy + 'px', width: size + 'px', height: size + 'px', borderRadius: '50%', border: '5px solid var(--ink)', background: palette[Math.floor(r() * palette.length)] });
        ctx.el.appendChild(d);
        dots.push(d);
      }
      const tIn = ctx.T(sc.at, 0.2);
      // Erscheinen in zufälliger Reihenfolge über 1.2 s
      const order = dots.map((d, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      order.forEach((idx, j) => ctx.A(dots[idx], 'pop', tIn + (j / dots.length) * 1.2, 0.25));
      ctx.cue('scribble', tIn, { dur: 1.2 });
      if (sc.label) {
        const lb = U.h('div', 'sub', U.rich(sc.label));
        place(lb, X0, top + rows * (size + gap) + 18, XW);
        lb.style.textAlign = 'center';
        ctx.el.appendChild(lb);
        ctx.A(lb, 'up', ctx.T(sc.labelAt, tIn + 1.0), 0.4, { dist: 24 });
        ctx.marks(lb, tIn + 1.3);
      }
      if (sc.failAt !== undefined) {
        const fi = sc.failIndex == null ? Math.floor(cols * rows / 2) + 3 : sc.failIndex;
        const tf = ctx.T(sc.failAt, 3);
        const d = dots[fi];
        ctx.A(d, 'fn', tf, 0.5, { fn: p => { if (p > 0) { d.style.background = 'var(--red)'; d.style.transform = `translateY(${(p * p * 260).toFixed(1)}px) rotate(${(p * 70).toFixed(1)}deg)`; d.style.opacity = (1 - p * 0.9).toFixed(3); } } });
        ctx.cue('pop', tf);
        if (sc.failText) {
          const ft = U.h('div', 'hand abs', U.esc(sc.failText));
          Object.assign(ft.style, { fontSize: '58px', whiteSpace: 'pre', lineHeight: '0.95', transform: 'rotate(-3deg)' });
          place(ft, sc.failX || 120, sc.failY || 1060);
          ctx.el.appendChild(ft);
          ctx.A(ft, 'write', tf + 0.4, 0.5);
        }
      }
    },
  };

  // ---------------------------------------------------------------- icons (Reihe/Raster mit Beschriftung)
  S.icons = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      if (sc.title) U.title(ctx, sc.title, 0.1, Y0 - 90);
      const items = sc.items || [];
      const cols = sc.cols || Math.min(3, items.length);
      const rowsN = Math.ceil(items.length / cols);
      const cw = XW / cols, chh = Math.min(rowsN === 1 ? 440 : 330, (Y1 - Y0 - (sc.title ? 40 : 0)) / rowsN);
      const icS = Math.min(rowsN === 1 ? 240 : 190, chh - 120, cw - 40);
      const top0 = Y0 + (sc.title ? 40 : 0) + Math.max(0, (Y1 - Y0 - (sc.title ? 40 : 0) - rowsN * chh) / 2);
      items.forEach((it, i) => {
        const cx = X0 + (i % cols) * cw, cy = top0 + Math.floor(i / cols) * chh;
        const ib = U.h('div', 'abs');
        ib.appendChild(U.icon(it.icon, icS, it.color));
        place(ib, cx + (cw - icS) / 2, cy);
        ctx.el.appendChild(ib);
        const lb = U.h('div', 'head', U.rich(it.text));
        Object.assign(lb.style, { fontSize: (sc.size || (rowsN === 1 ? 54 : 44)) + 'px', textAlign: 'center', lineHeight: '1.05', letterSpacing: '-.5px', textWrap: 'balance' });
        place(lb, cx + 6, cy + icS + 18, cw - 12);
        ctx.el.appendChild(lb);
        U.fitBox(lb, cw - 12, chh - icS - 30, 30);
        const t = ctx.T(it.at, ctx.segs[i] ? ctx.segs[i].start : 0.3 + i * 0.5);
        ctx.draw(ib, t, 0.55, { silent: i > 2 });
        ctx.A(lb, 'up', t + 0.15, 0.35, { dist: 24 });
        if (it.cross) {
          const cr = U.icon('cross', icS + 40);
          cr.querySelectorAll('.s').forEach(s => { s.style.stroke = 'var(--red)'; s.style.strokeWidth = 12; });
          const cb = U.h('div', 'abs'); cb.appendChild(cr);
          place(cb, cx + (cw - icS - 40) / 2, cy - 20);
          ctx.el.appendChild(cb);
          ctx.A(cr, 'draw', ctx.T(it.cross, t + 1), 0.3);
          ctx.cue('scribble', ctx.T(it.cross, t + 1), { dur: 0.3 });
        }
        if (it.check) {
          const ck = U.icon('check', 120);
          ck.querySelectorAll('.s').forEach(s => { s.style.stroke = 'var(--green)'; s.style.strokeWidth = 14; });
          const cb = U.h('div', 'abs'); cb.appendChild(ck);
          place(cb, cx + cw - 130, cy - 10);
          ctx.el.appendChild(cb);
          ctx.A(ck, 'draw', ctx.T(it.check, t + 1), 0.3);
          ctx.cue('ding', ctx.T(it.check, t + 1), { gain: 0.6 });
        }
      });
      U.note(ctx, sc.note, ctx.T(sc.noteAt, 1.0), 1150);
    },
  };

  // ---------------------------------------------------------------- myth (Mythos -> Stempel)
  S.myth = {
    mascot: 'corner',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker || 'Mythos', 0.02);
      const card = U.h('div', 'card');
      place(card, X0 + 20, Y0 + 20, XW - 60);
      card.dataset.base = 'rotate(-1.5deg)';
      card.appendChild(U.h('div', 'tape'));
      const q = U.h('div', 'head', U.rich(sc.quote));
      Object.assign(q.style, { fontSize: (sc.size || 80) + 'px', padding: '70px 50px 60px', lineHeight: '1.1' });
      card.appendChild(q);
      ctx.el.appendChild(card);
      U.fitBox(q, XW - 60, 420, 44);
      ctx.A(card, 'up', 0.05, 0.45, { dist: 50 });
      ctx.marks(card, 0.6);
      const st = stamp(ctx, U, sc.stamp || 'Falsch', sc.stampAt, sc.stampX || 520, parseFloat(card.style.top) + card.offsetHeight - 70);
      if (sc.good) { st.style.color = 'var(--green)'; st.style.borderColor = 'var(--green)'; }
      if (sc.sub) {
        const sb = U.h('div', 'sub', U.rich(sc.sub));
        const stBottom = parseFloat(st.style.top) + st.offsetHeight + 40;
        place(sb, X0, Math.max(parseFloat(card.style.top) + card.offsetHeight + 90, stBottom), XW);
        ctx.el.appendChild(sb);
        U.fitBox(sb, XW, Y1 - parseFloat(sb.style.top), 34);
        const tSub = ctx.T(sc.subAt, ctx.T(sc.stampAt, 1) + 0.6);
        ctx.A(sb, 'up', tSub, 0.4, { dist: 24 });
        ctx.marks(sb, tSub + 0.3);
      }
    },
  };

  // ---------------------------------------------------------------- cta
  S.cta = {
    mascot: 'cta',
    build(ctx, sc, U) {
      U.kicker(ctx, sc.kicker, 0.02);
      const head = U.h('div', 'head');
      head.style.fontSize = ({ xl: 110, l: 96, m: 84 }[sc.size || 'l']) + 'px';
      (sc.lines || []).forEach(ln => head.appendChild(U.h('span', 'ln', U.rich(ln))));
      place(head, X0, 390, XW);
      ctx.el.appendChild(head);
      head.querySelectorAll('.ln').forEach((l, i) => { U.fit(l, XW, 54); ctx.A(l, 'up', ctx.T((sc.at || [])[i], 0.05 + i * 0.12), 0.4, { dist: 30 }); });
      ctx.marks(head, 0.5);
      // "Folgen"-Knopf als Kritzel
      if (sc.button !== false) {
        const btn = U.h('div', 'abs', `<svg class="doodle ink" viewBox="0 0 120 120" width="70" height="70"><path class="s" pathLength="1" d="M60 22 V98 M22 60 H98" style="stroke:#fff;stroke-width:16"/></svg><span>${U.esc(sc.button || 'Folgen')}</span>`);
        Object.assign(btn.style, { display: 'flex', alignItems: 'center', gap: '14px', padding: '18px 40px 20px 30px', background: 'var(--red)', color: '#fff', fontWeight: 900, fontSize: '68px', borderRadius: '70px', border: '6px solid var(--ink)', boxShadow: '6px 8px 0 var(--ink)' });
        place(btn, X0, 390 + head.offsetHeight + 40);
        btn.dataset.base = 'rotate(-2deg)';
        ctx.el.appendChild(btn);
        const tb = ctx.T(sc.buttonAt, 0.4);
        ctx.A(btn, 'pop', tb, 0.45);
        ctx.cue('pop', tb);
        // Tipp-Effekt
        ctx.A(btn, 'fn', tb + 0.9, 0.35, { fn: p => { if (p > 0 && p < 1) btn.style.transform = `rotate(-2deg) scale(${(1 - 0.08 * Math.sin(p * Math.PI)).toFixed(4)})`; } });
        ctx.cue('click', tb + 0.95);
      }
      if (sc.disclaimer) {
        const d = U.h('div', 'note', U.rich(sc.disclaimer));
        Object.assign(d.style, { top: '1140px', fontSize: '32px', textAlign: 'left' });
        ctx.el.appendChild(d);
        ctx.A(d, 'fade', 0.3, 0.4);
      }
    },
  };
})();
