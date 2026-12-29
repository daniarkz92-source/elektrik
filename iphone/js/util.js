'use strict';
// Общие помощники: числа, текст, геометрия на плоскости. Все размеры в метрах.
// Геометрия комнат перенесена из «Потолка» (core.js: Geo) и дополнена под план квартиры.

const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const P = (x, y) => ({ x, y });
const hyp = Math.hypot;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const rnd = (v, step = 0.01) => { const k = Math.round(1 / step); return Math.round(v * k) / k; };
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const avg = a => sum(a) / (a.length || 1);
const uniq = a => [...new Set(a)];
const by = (list, id) => list.find(x => x.id === id) || null;
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- числа и текст ----------
const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const nfc = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => nf2.format(v);
const num1 = v => nf1.format(v);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const parseNum = s => { const v = parseFloat(String(s ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isFinite(v) ? v : null; };
const numTxt = v => v || v === 0 ? String(+(+v).toFixed(3)).replace('.', ',') : '';
/** Размер из поля: «3,2» — метры, «320» (больше 40) — сантиметры. */
const parseLen = t => { let v = parseNum(t); if (v == null) return null; if (v > 40) v /= 100; return rnd(v, 0.001); };
/** Русское и белорусское склонение: plural(5, 'точка', 'точки', 'точек'). */
const plural = (n, a, b, c) => { if (LANG !== 'ru' && LANG !== 'be') return a; const k = Math.abs(n) % 100, d = k % 10; const w = k > 10 && k < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; return LANG === 'be' && w !== a ? DICT['#pl'][w] ?? w : w; };
const cnt = (n, a, b, c) => nf0.format(n) + ' ' + plural(n, a, b, c);

// ---------- перспектива: снимок стены ↔ стена в метрах ----------
/** Матрица, которая переводит четыре точки a в четыре точки b (снимок ↔ стена). */
function homo(a, b) {
  const M = []; for (let i = 0; i < 4; i++) { const { x, y } = a[i], { x: X, y: Y } = b[i]; M.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X], [0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]); }
  for (let c = 0; c < 8; c++) { let m = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[m][c])) m = r; if (Math.abs(M[m][c]) < 1e-12) return null; [M[c], M[m]] = [M[m], M[c]]; for (let r = 0; r < 8; r++) { if (r === c) continue; const k = M[r][c] / M[c][c]; if (k) for (let j = c; j < 9; j++) M[r][j] -= k * M[c][j]; } }
  return [...M.map((r, i) => r[8] / r[i]), 1];
}
/** Точка через матрицу; w меньше нуля — точка за линией горизонта снимка. */
const homoAt = (M, x, y) => { const w = M[6] * x + M[7] * y + M[8]; return { x: (M[0] * x + M[1] * y + M[2]) / w, y: (M[3] * x + M[4] * y + M[5]) / w, w }; };
/** Метки должны быть выпуклым четырёхугольником: слева сверху, справа сверху, справа снизу, слева снизу. */
function quadOk(q) { if (!q || q.length !== 4) return false; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < 1e-3) return false; } return true; }

// ---------- геометрия ----------
const Geo = {
  area(p) { if (p.length < 3) return 0; let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; },
  signed(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return s / 2; },
  wall(p, i) { const a = p[i], b = p[(i + 1) % p.length]; return hyp(b.x - a.x, b.y - a.y); },
  per: p => sum(p.map((_, i) => Geo.wall(p, i))),
  bounds(p) {
    if (!p.length) return { x0: 0, y0: 0, x1: 0, y1: 0, w: 0, h: 0 };
    const xs = p.map(q => q.x), ys = p.map(q => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  },
  center(p) { const b = Geo.bounds(p); return P((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); },
  /** Точка внутри комнаты, где удобно писать название (для Г-образных центр рамки бывает снаружи). */
  label(p) {
    const c = Geo.center(p); if (Geo.inside(p, c) && Geo.distEdges(p, c) > 0.35) return c;
    const b = Geo.bounds(p); let best = c, bd = -1;
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const q = P(b.x0 + b.w * i / 12, b.y0 + b.h * j / 12); if (!Geo.inside(p, q)) continue; const d = Geo.distEdges(p, q); if (d > bd + 1e-6) { bd = d; best = q; } }
    return best;
  },
  inside(p, q) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; },
  /** Ближайшая точка отрезка: { t, x, y, d }. */
  near(a, b, q) { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / l2, 0, 1) : 0, x = a.x + dx * t, y = a.y + dy * t; return { t, x, y, d: hyp(q.x - x, q.y - y) }; },
  distEdges(p, q) { let best = Infinity; for (let i = 0; i < p.length; i++) best = Math.min(best, Geo.near(p[i], p[(i + 1) % p.length], q).d); return best; },
  /** Ближайшая стена: { i, u, x, y, d }, u — расстояние от начала стены. */
  nearWall(p, q) { let best = null; for (let i = 0; i < p.length; i++) { const n = Geo.near(p[i], p[(i + 1) % p.length], q); if (!best || n.d < best.d - 1e-9) best = { i, u: n.t * Geo.wall(p, i), x: n.x, y: n.y, d: n.d }; } return best; },
  /** Направление стены и нормаль внутрь комнаты. */
  frame(p, i) {
    const a = p[i], b = p[(i + 1) % p.length], len = hyp(b.x - a.x, b.y - a.y) || 1e-9, dx = (b.x - a.x) / len, dy = (b.y - a.y) / len, s = Geo.signed(p) >= 0 ? 1 : -1;
    return { a, b, len, dx, dy, nx: -dy * s, ny: dx * s };
  },
  at(p, i, u, off = 0) { const f = Geo.frame(p, i); return P(f.a.x + f.dx * u + f.nx * off, f.a.y + f.dy * u + f.ny * off); },
  rect: (w, h, x = 0, y = 0) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)],
  /** Г-образная комната: прямоугольник w×h без угла cw×ch справа внизу. */
  lshape: (w, h, cw, ch, x = 0, y = 0) => [P(x, y), P(x + w, y), P(x + w, y + h - ch), P(x + w - cw, y + h - ch), P(x + w - cw, y + h), P(x, y + h)],
  move: (p, dx, dy) => p.map(q => P(rnd(q.x + dx, 0.001), rnd(q.y + dy, 0.001))),
  /** Поворот на 90° по часовой вокруг центра рамки. */
  rot90(p, c = Geo.center(p)) { return p.map(q => P(rnd(c.x - (q.y - c.y), 0.001), rnd(c.y + (q.x - c.x), 0.001))); },
  crossSeg(a, b, c, d) {
    const cr = (o, u, v) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x), e = 1e-9;
    const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
    return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
  },
  selfCross(p) { const n = p.length; for (let i = 0; i < n; i++) for (let k = i + 2; k < n; k++) { if (i === 0 && k === n - 1) continue; if (Geo.crossSeg(p[i], p[i + 1], p[k], p[(k + 1) % n])) return true; } return false; },
  /** Убрать лишние углы: совпавшие и лежащие на прямой. */
  tidy(p) {
    let q = p.filter((a, i) => hyp(a.x - p[(i + 1) % p.length].x, a.y - p[(i + 1) % p.length].y) > 0.004);
    if (q.length < 4) return q;
    q = q.filter((o, i) => { const a = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length], cr = (o.x - a.x) * (b.y - a.y) - (o.y - a.y) * (b.x - a.x); return Math.abs(cr) > 0.002 * hyp(b.x - a.x, b.y - a.y); });
    return q;
  },
  /** Комнаты наложились друг на друга глубже eps. */
  overlap(a, b, eps = 0.03) {
    const A = Geo.bounds(a), B = Geo.bounds(b), x0 = Math.max(A.x0, B.x0), x1 = Math.min(A.x1, B.x1), y0 = Math.max(A.y0, B.y0), y1 = Math.min(A.y1, B.y1);
    if (x1 - x0 < eps || y1 - y0 < eps) return false;
    const nx = clamp(Math.ceil((x1 - x0) / 0.1), 2, 80), ny = clamp(Math.ceil((y1 - y0) / 0.1), 2, 80);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = P(x0 + (x1 - x0) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny); if (Geo.inside(a, q) && Geo.inside(b, q) && Geo.distEdges(a, q) > eps / 2 && Geo.distEdges(b, q) > eps / 2) return true; }
    return false;
  },
  letter: i => i < 26 ? String.fromCharCode(65 + i) : 'A' + (i - 25),
  wallName: (p, i) => Geo.letter(i) + '–' + Geo.letter((i + 1) % p.length),
};

if (typeof module !== 'undefined') module.exports = { uid, P, hyp, clamp, rnd, sum, avg, uniq, by, clone, num, num1, nf0, esc, parseNum, numTxt, parseLen, plural, cnt, Geo };
