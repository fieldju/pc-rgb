// The case drawing: straight on through the side glass of the O11 Vision Compact.
// SVG draws hardware and light; an HTML layer on top holds the moving pictures.
const VB = { x: -156, y: 34, w: 904, h: 838 };
const GLOW = [0, .44, .66, .84, 1];              // brightness 0-4; monitors exaggerate dimness
const CYCLE = [8, 6, 4, 3, 2];                   // seconds per loop for speed 0-4
const RAINBOW = ['#ff2a2a', '#22e06a', '#3a6bff'];
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isRainbow = m => /rainbow|CandyBox|ColorCycle/i.test(m);

// How one light should look: CSS class + variables. `i` picks the color, `phase` staggers moving effects.
function light(effect, i = 0, phase = 0) {
  if (!effect || effect.disabled || effect.mode === 'Off') return { cls: 'off', style: '--c:#000;--o:0', color: null };
  const o = GLOW[effect.brightness ?? 4], cs = (effect.colors || []).map(hex), d = CYCLE[effect.speed ?? 2];
  const still = effect.mode === 'Static' || effect.mode === 'Paint', breathe = effect.mode === 'Breathing';
  const c = cs[i % (cs.length || 1)] || RAINBOW[0];
  if (still || breathe) return { cls: breathe ? 'breathe' : '', style: `--c:${c};--o:${o};--d:${d}s`, color: c };
  const set = isRainbow(effect.mode) || !cs.length ? RAINBOW : cs;
  return { cls: 'blend', color: set[0], style: `--c:${set[0]};--c0:${set[0]};--c1:${set[1 % set.length]};--c2:${set[2 % set.length]};--o:${o};--d:${d}s;animation-delay:-${(phase * d / 3).toFixed(2)}s` };
}
const L = (l, inner) => `<g class="light ${l.cls}" style="${l.style}">${inner}</g>`;

// ---- one model of the UNI FAN SL-INF LCD FLEX, measured from Lian Li's product photos (162 x 162 units).
// It can be drawn flat or projected onto any four-sided shape, so every fan in the case is the same object.
const N = 162, RING = 67, HUB = 37, LCD = 31.5;
function project(q) {                                   // q: where the corners (0,0) (N,0) (N,N) (0,N) land
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, hh = (dx1 * sy - sx * dy1) / det;
  const A = x1 - x0 + g * x1, B = x3 - x0 + hh * x3, D = y1 - y0 + g * y1, E = y3 - y0 + hh * y3;
  return (u, v) => { u /= N; v /= N; const w = g * u + hh * v + 1; return [(A * u + B * v + x0) / w, (D * u + E * v + y0) / w]; };
}
const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
let uid = 0;
// turn: fans joined in a row instead of a stack, so the light lines run along the top and bottom
function fanFace(f, quad, { turn = false, thumbs = false } = {}) {
  const raw = project(quad), P = turn ? (u, v) => raw(v, u) : raw, id = 'f' + (uid++);
  const p = pts => pts.map(([u, v], i) => (i ? 'L' : 'M') + P(u, v).map(n => n.toFixed(1)).join(' ')).join('');
  const circ = r => p(Array.from({ length: 49 }, (_, i) => [81 + r * Math.cos(i * Math.PI / 24), 81 + r * Math.sin(i * Math.PI / 24)])) + 'Z';
  const frame = p([[0, 0], [N, 0], [N, N], [0, N]]) + 'Z';
  const [cx, cy] = P(81, 81), ex = P(81 + RING, 81), ey = P(81, 81 + RING), size = Math.hypot(ex[0] - cx, ex[1] - cy), k = Math.max(.45, Math.min(1, size / 67));
  const tf = `matrix(${ex[0] - cx} ${ex[1] - cy} ${ey[0] - cx} ${ey[1] - cy} ${cx} ${cy})`;
  const line = p([[41, 1.5], [3.5, 40], [3.5, 122], [41, 160.5]]) + p([[121, 1.5], [158.5, 40], [158.5, 122], [121, 160.5]]);
  const corners = [[[0, 0], [37, 0], [0, 38]], [[N, 0], [125, 0], [N, 38]], [[0, N], [37, N], [0, 124]], [[N, N], [125, N], [N, 124]]].map(c => p(c) + 'Z').join('');
  // curved gaps between the nine blades, only a hint because they blur when spinning
  const gaps = Array.from({ length: 9 }, (_, i) => p(Array.from({ length: 7 }, (_, j) => { const r = HUB + (RING - HUB) * j / 6, a = i * Math.PI * 2 / 9 + j * .11; return [81 + r * Math.cos(a), 81 + r * Math.sin(a)]; }))).join('');
  const lcdAt = [P(81 - LCD, 81), P(81 + LCD, 81), P(81, 81 - LCD), P(81, 81 + LCD)], xs = lcdAt.map(q => q[0]), ys = lcdAt.map(q => q[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  return `<defs><clipPath id="${id}c"><path d="${circ(LCD)}"/></clipPath></defs>
    <path d="${frame}" class="fr"/><path d="${corners}" class="co"/>
    <path d="${line}" class="groove" stroke-width="${4.4 * k}"/>
    <path d="${circ(RING + 2)}" fill="#0a0b0d"/><path d="${circ(RING)}" fill="#25282f"/>
    ${L(f.blades, `<radialGradient id="${id}g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="${tf}">
      <stop offset=".5" style="stop-color:color-mix(in srgb, var(--c) 78%, white)"/><stop offset=".74" style="stop-color:var(--c)"/><stop offset="1" style="stop-color:color-mix(in srgb, var(--c) 72%, black)"/></radialGradient><path d="${circ(RING)}" fill="url(#${id}g)"/>`)}
    <path d="${gaps}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="${2.4 * k}"/>
    ${L(f.border, `<path d="${line}" fill="none" stroke="var(--c)" stroke-width="${8 * k}" opacity=".5" filter="url(#g4)"/><path d="${line}" fill="none" stroke="var(--c)" stroke-width="${3 * k}"/>`)}
    <path d="${circ(HUB)}" fill="#2b2d32" stroke="#17181b"/><path d="${circ(LCD + 1.5)}" fill="#000"/>
    ${thumbs && f.thumb ? `<image href="${esc(f.thumb)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" clip-path="url(#${id}c)"/>` : ''}
    <path d="${frame}" class="ol"/>`;
}
// the mirrored window on the fan's side edge: border color around it, nested edge-light lines inside
function fanEdge(f, quad, flip = false) {               // drawn in a 162 x 30 strip, then projected
  const raw = project(quad), P = (u, v) => raw(u, (flip ? 30 - v : v) * N / 30);
  const p = pts => pts.map(([u, v], i) => (i ? 'L' : 'M') + P(u, v).map(n => n.toFixed(1)).join(' ')).join('');
  const all = p([[0, 0], [N, 0], [N, 30], [0, 30]]) + 'Z';
  const win = p([[4, 10], [36, 10], [44, 4], [118, 4], [126, 10], [158, 10], [158, 26], [4, 26]]) + 'Z';
  const loop = i => p([[13 + i * 3, 21 - i * 2.6], [38 + i * 2, 21 - i * 2.6], [47 + i, 15 - i * 2.6], [115 - i, 15 - i * 2.6], [124 - i * 2, 21 - i * 2.6], [149 - i * 3, 21 - i * 2.6]]);
  return `<path d="${all}" class="fr"/><path d="${win}" fill="#040506"/>
    ${L(f.border, `<path d="${win}" fill="var(--c)" opacity=".2"/><path d="${win}" fill="none" stroke="var(--c)" stroke-width="1.6"/>`)}
    ${L(f.edge, `<path d="${loop(0)}" fill="none" stroke="var(--c)" stroke-width="7" opacity=".5" filter="url(#g4)"/><path d="${loop(2)}" fill="none" stroke="var(--c)" stroke-width="1" opacity=".45"/><path d="${loop(1)}" fill="none" stroke="var(--c)" stroke-width="1.4" opacity=".7"/><path d="${loop(0)}" fill="none" stroke="var(--c)" stroke-width="2.6"/>`)}`;
}
const DEFS = `<defs><filter id="g4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter><filter id="g8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter></defs>`;
// big picture of one fan for the editor, with its three lights named
function fanPortrait(f) {
  uid = 100;                                              // keep its ids apart from the case drawing's
  const tag = (y, t, x) => `<path d="M${x} ${y}H176" stroke="#8d95a8" stroke-width=".8"/><circle cx="${x}" cy="${y}" r="2" fill="#fff"/><text x="180" y="${y + 3.5}">${t}</text>`;
  return `<svg class="portrait" viewBox="-4 -4 252 212" aria-hidden="true">${DEFS}${fanFace(f, square(0, 0, N), { turn: true, thumbs: true })}${fanEdge(f, [[0, 168], [N, 168], [N, 202], [0, 202]])}
    ${tag(42, 'Border lines', 155)}${tag(81, 'Blades', 135)}${tag(188, 'Edge lights', 145)}</svg>`;
}
const SIDE_Y = [155, 317, 479], OUT = 150;
const REAR = [{ face: [[102, 83], [139, 106], [139, 268], [102, 263]], edge: [[78, 76], [78, 262], [102, 263], [102, 83]], out: [-146, 106] },
  { face: [[102, 266], [139, 271], [139, 437], [102, 447]], edge: [[78, 265], [78, 449], [102, 447], [102, 266]], out: [-146, 256] }];
const BOT = [[143, 303, 109, 292], [305, 465, 293, 476], [467, 640, 477, 660]].map(([a, b, c, d], i) => ({ face: [[a, 594], [b, 594], [d, 645], [c, 645]], edge: [[c, 645], [d, 645], [d, 678], [c, 678]], out: [167 + i * OUT, 716] }));

// m: the model built by caseModel() in app.js
function caseSVG(m) {
  uid = 0;
  const part = (id, label, inner) => `<g class="part${m.sel === id ? ' sel' : ''}${m.selGroup && id.startsWith(m.selGroup) ? ' insel' : ''}" data-part="${id}" tabindex="0" role="button" aria-label="${esc(label)}"><title>${esc(label)}</title>${inner}</g>`;
  const ring = (l, x, y, w, h, r) => L(l, `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="${r}" fill="var(--c)" opacity=".55" filter="url(#g8)"/><rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="${r}" fill="none" stroke="var(--c)" stroke-width="4"/>`);
  let s = `<svg viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" aria-label="Your PC">${DEFS}
    <path d="M47 700H140L112 738H47ZM737 700H650L678 738H737Z" fill="#191b21"/>
    <rect x="42" y="42" width="696" height="668" rx="5" fill="#0d0f14" stroke="#4a5060" stroke-width="2"/>
    <path d="M76 52H700L664 104H138Z" fill="#15181f"/><rect x="138" y="104" width="526" height="540" fill="#111319" stroke="#1f232c"/>
    <path d="M76 52L138 104V644L76 690Z" fill="#0f1116"/><path d="M138 644H664L700 690H76Z" fill="#14171d"/>
    <rect x="668" y="52" width="66" height="624" fill="#171a22" opacity=".8"/><rect x="44" y="52" width="30" height="650" fill="#1b1e26"/>
    <rect x="142" y="222" width="320" height="248" rx="5" fill="#171a21" stroke="#282d38"/><rect x="160" y="245" width="34" height="184" rx="4" fill="#20242d"/><rect x="216" y="230" width="124" height="40" rx="4" fill="#20242d"/>`;
  s += part('screen', 'Wide screen', ring(m.screenRing, 148, 135, 296, 74, 4) + `<rect x="148" y="135" width="296" height="74" fill="#000"/>`);
  s += `<path d="M362 330C420 330 430 235 462 215S490 150 520 140M362 350C434 350 444 250 472 230S500 165 530 152" fill="none" stroke="#2b303b" stroke-width="13"/>`;
  m.fans.side.forEach((f, i) => {
    const y = SIDE_Y[i], spill = `M501 ${y + 42}V${y + 120}M667 ${y + 42}V${y + 120}`;
    s += part(`fan:side:${i}`, f.label, L(f.edge, `<path d="${spill}" stroke="var(--c)" stroke-width="7" opacity=".55" filter="url(#g4)"/>`) + fanFace(f, square(503, y, N)));
  });
  s += part('ram', 'Memory lights', [384, 408].map(x => `<rect x="${x - 3}" y="249" width="16" height="188" fill="${m.ram[3]}" opacity=".22" filter="url(#g4)"/>` + m.ram.map((c, k) => `<rect x="${x}" y="${249 + k * 23.5}" width="10" height="23.6" fill="${c}"/>`).join('')).join('') + `<rect class="ol" x="379" y="244" width="44" height="198" rx="5"/>`);
  s += part('aio', 'Pump screen', ring(m.aioRing, 205, 304, 168, 79.3, 12) + `<rect x="205" y="304" width="168" height="79.3" rx="10" fill="#000"/>`);
  s += part('strimer', 'Light cable', m.strimer.map((l, k) => L(l, `<path d="M440 ${300 + k * 9}C470 ${300 + k * 9} 474 ${300 + k * 9} 499 ${312 + k * 9}" stroke="var(--c)" stroke-width="6" fill="none"/>`)).join('') + `<rect class="ol" x="434" y="293" width="68" height="70" rx="5"/>`);
  s += `<rect x="92" y="482" width="405" height="56" rx="8" fill="#23262e" stroke="#4a4f5c"/><path d="M110 490H210L240 530H110ZM480 490H380L350 530H480Z" fill="#14161b"/>`;
  const sets = [['rear', REAR, false], ['bottom', BOT, true]];
  for (const [g, spots, turn] of sets) m.fans[g].forEach((f, i) => {
    const q = spots[i];
    s += part(`fan:${g}:${i}`, f.label, fanEdge(f, q.edge) + fanFace(f, q.face, { turn, thumbs: true }) + fanFace(f, square(...q.out, OUT), { turn }));
  });
  // "same fans, seen from the front"
  return s + `<g class="note"><path d="M4 181H74M4 331H74" /><text x="-71" y="96">Rear fans, from the front</text><text x="700" y="800">Bottom fans,</text><text x="700" y="818">from above</text></g></svg>`;
}
// where each moving picture sits, in drawing units: [centre x, centre y, width, height, round]
const LW = 2 * LCD;
const SPOTS = { screen: [296, 172, 296, 74, 2], aio: [289, 343.6, 168, 79.3, 10] };
SIDE_Y.forEach((y, i) => { SPOTS[`fan:side:${i}`] = [584, y + 81, LW, LW, 99]; });
for (const [g, spots] of [['rear', REAR], ['bottom', BOT]]) spots.forEach(({ out: [x, y] }, i) => { SPOTS[`fan:${g}:${i}`] = [x + OUT / 2, y + OUT / 2, LW * OUT / N, LW * OUT / N, 99]; });
