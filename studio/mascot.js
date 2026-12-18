/* Maskottchen: sprechende Glühbirne ("Was dir keiner erklärt").
   Mund folgt der Lautstärke der Stimme, Augen blinzeln, Arme gestikulieren. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#1E2140';

  const SVG = `
  <svg viewBox="0 0 300 360" width="300" height="360">
    <defs><clipPath id="mclip"><path id="m-mclip"/></clipPath></defs>
    <g id="m-root">
      <g id="m-rays" stroke="${INK}" stroke-width="7" stroke-linecap="round" fill="none" opacity="0">
        <path d="M150 6 V-18"/><path d="M246 44 L262 28"/><path d="M54 44 L38 28"/><path d="M282 140 H304"/><path d="M18 140 H-4"/>
      </g>
      <g id="m-armL" transform="translate(56 196)">
        <path d="M0 0 Q-16 30 -6 64" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
        <circle cx="-6" cy="70" r="10" fill="#fff" stroke="${INK}" stroke-width="6"/>
      </g>
      <g id="m-armR" transform="translate(244 196)">
        <path d="M0 0 Q16 30 6 64" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
        <circle cx="6" cy="70" r="10" fill="#fff" stroke="${INK}" stroke-width="6"/>
      </g>
      <g id="m-base">
        <rect x="104" y="256" width="92" height="24" rx="9" fill="#CDD1DC" stroke="${INK}" stroke-width="7"/>
        <rect x="109" y="279" width="82" height="22" rx="9" fill="#B5BACA" stroke="${INK}" stroke-width="7"/>
        <path d="M124 300 H176 L166 318 Q150 326 134 318 Z" fill="${INK}"/>
      </g>
      <path id="m-glass" d="M108 258 C108 236 94 224 74 204 C54 184 42 164 42 140 A108 108 0 0 1 258 140 C258 164 246 184 226 204 C206 224 192 236 192 258 Z"
        fill="#FFD84D" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <ellipse cx="150" cy="128" rx="78" ry="66" fill="#FFEB8F" opacity=".75"/>
      <path d="M80 112 Q86 70 126 54" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".85"/>
      <circle cx="74" cy="138" r="6" fill="#fff" opacity=".8"/>
      <g id="m-face">
        <ellipse cx="96" cy="182" rx="14" ry="8" fill="#FF8F80" opacity=".5"/>
        <ellipse cx="204" cy="182" rx="14" ry="8" fill="#FF8F80" opacity=".5"/>
        <g id="m-brows" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round">
          <path d="M98 102 Q117 92 136 100"/><path d="M164 100 Q183 92 202 102"/>
        </g>
        <g id="m-eyes">
          <ellipse cx="117" cy="140" rx="21" ry="25" fill="#fff" stroke="${INK}" stroke-width="6"/>
          <ellipse cx="183" cy="140" rx="21" ry="25" fill="#fff" stroke="${INK}" stroke-width="6"/>
          <g id="m-pupils">
            <circle cx="117" cy="142" r="11" fill="${INK}"/><circle cx="183" cy="142" r="11" fill="${INK}"/>
            <circle cx="121" cy="137" r="3.6" fill="#fff"/><circle cx="187" cy="137" r="3.6" fill="#fff"/>
          </g>
        </g>
        <g id="m-mouthg">
          <path id="m-mouth" fill="#7A1F2B" stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
          <ellipse id="m-tongue" fill="#FF7A85" clip-path="url(#mclip)"/>
        </g>
      </g>
    </g>
  </svg>`;

  // Blinzeln: feste, leicht unregelmäßige Zeitpunkte (render.js meidet sie beim Titelbild)
  const blinks = [];
  for (let k = 0; k < 60; k++) blinks.push(0.9 + k * 3.3 + 0.9 * Math.sin(k * 1.9));

  function create(container) {
    container.innerHTML = SVG;
    const q = id => container.querySelector('#' + id);
    const el = {
      root: q('m-root'), armL: q('m-armL'), armR: q('m-armR'), eyes: q('m-eyes'), pupils: q('m-pupils'),
      brows: q('m-brows'), mouth: q('m-mouth'), clip: q('m-mclip'), tongue: q('m-tongue'), rays: q('m-rays'), face: q('m-face'),
    };
    function mouthPath(o, smile) {
      const y = 186;
      const w = 46 + 14 * o;
      const x0 = 150 - w / 2, x1 = 150 + w / 2;
      if (o < 0.07) {
        const d = `M${x0} ${y} Q150 ${y + 14 + 6 * smile} ${x1} ${y}`;
        return { d, closed: true, h: 0, w, y };
      }
      const h = 6 + 38 * o;
      const d = `M${x0} ${y} Q150 ${y + 7 + 4 * smile} ${x1} ${y} C${x1 - 3} ${y + h * 1.32} ${x0 + 3} ${y + h * 1.32} ${x0} ${y} Z`;
      return { d, closed: false, h, w, y };
    }

    function update(t, st) {
      // st: {open 0..1, talk 0..1, look [dx,dy], wave 0..1, point 0..1, excite 0..1}
      const open = st.open || 0;
      const m = mouthPath(open, st.smile == null ? 1 : st.smile);
      el.mouth.setAttribute('d', m.d);
      el.mouth.setAttribute('fill', m.closed ? 'none' : '#7A1F2B');
      el.clip.setAttribute('d', m.d);
      el.tongue.setAttribute('cx', 150);
      el.tongue.setAttribute('cy', m.y + m.h * 0.98);
      el.tongue.setAttribute('rx', m.w * 0.3);
      el.tongue.setAttribute('ry', Math.max(0.01, m.h * 0.36));
      el.tongue.style.display = m.closed ? 'none' : '';

      // Blinzeln
      let b = 1;
      if (!st.noBlink) for (const bt of blinks) { const d = Math.abs(t - bt); if (d < 0.075) { b = 0.08 + 0.92 * (d / 0.075); break; } }
      el.eyes.setAttribute('transform', `translate(0 140) scale(1 ${b.toFixed(3)}) translate(0 -140)`);
      const [lx, ly] = st.look || [0, 0];
      el.pupils.setAttribute('transform', `translate(${lx.toFixed(2)} ${ly.toFixed(2)})`);
      const browUp = -4 * (st.excite || 0) - 3 * Math.max(0, open - 0.55);
      el.brows.setAttribute('transform', `translate(0 ${browUp.toFixed(2)})`);

      // Körper: leichtes Wippen, beim Sprechen etwas mehr
      const talk = st.talk || 0;
      const bob = Math.sin(t * 2.4) * 4 + talk * Math.sin(t * 9.0) * 2.5;
      const tilt = Math.sin(t * 1.3) * 2.2 + talk * Math.sin(t * 4.1) * 1.8;
      el.root.setAttribute('transform', `translate(0 ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)} 150 300)`);

      // Arme
      const gest = talk * (Math.sin(t * 5.2) * 0.6 + Math.sin(t * 3.1 + 1) * 0.4);
      let aL = 28 + gest * 16, aR = -28 + Math.sin(t * 4.4 + 2) * talk * 16;
      const wave = st.wave || 0;
      if (wave > 0) aR = aR * (1 - wave) + (-150 + Math.sin(t * 12) * 16) * wave;
      const point = st.point || 0;
      if (point > 0) aL = aL * (1 - point) + (96 + Math.sin(t * 3) * 4) * point;
      el.armL.setAttribute('transform', `translate(56 196) rotate(${aL.toFixed(2)})`);
      el.armR.setAttribute('transform', `translate(244 196) rotate(${aR.toFixed(2)})`);

      const ex = st.excite || 0;
      el.rays.setAttribute('opacity', (ex * (0.75 + 0.25 * Math.sin(t * 8))).toFixed(3));
    }
    return { update };
  }
  window.Mascot = { create, blinks };
})();
