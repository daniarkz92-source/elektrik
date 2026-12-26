'use strict';
// Прокладка кабеля по плану: сетка прямых линий по комнатам и поиск самого короткого пути.
// Линии сетки идут вдоль стен (отступ OFF) и через каждую точку, поэтому трассы всегда прямые.

const OFF = 0.22;      // отступ трассы от стены на плане, м
const HOLE = 1.2;      // «цена» прохода через стену, м пути
const TURN = 0.35;     // «цена» поворота, м пути
const MID = 1.3;       // посреди потолка путь «дороже», чем вдоль стены: там люстра и крепёж

/** Простая двоичная куча: ключи отдельно, номера отдельно. */
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return top;
  }
}

/** Линии сетки по одной оси: обязательные (через точки) и желательные (вдоль стен). */
function gridAxis(hard, soft) {
  const a = [...hard].sort((x, y) => x - y).filter((v, i, s) => !i || v - s[i - 1] > 1e-4);
  const out = a.slice();
  for (const v of soft) if (!out.some(x => Math.abs(x - v) < 0.07)) out.push(v);
  return out.sort((x, y) => x - y);
}
const axisIdx = (a, v) => { let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v - 5e-5) lo = m + 1; else hi = m; } return lo && Math.abs(a[lo - 1] - v) < Math.abs(a[lo] - v) ? lo - 1 : lo; };

class Net {
  /** polys — контуры комнат этажа, marks — точки, через которые должны пройти линии, hug — только вдоль стен,
   *  kr — «цена» метра в каждой комнате: 1 коридор, 1,06 комната, 2,2 балкон и улица. */
  constructor(polys, marks, hug, kr = []) {
    this.polys = polys; this.hug = hug; this.bb = polys.map(Geo.bounds);
    this.kr = polys.map((_, i) => kr[i] || 1.06); // общие трассы ведём коридором, холодные комнаты обходим
    this.box = polys.map(p => p.length === 4 && p.every((a, i) => { const b = p[(i + 1) % 4]; return Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.y - b.y) < 1e-6; }));
    const sx = [], sy = [];
    for (const p of polys) for (let i = 0; i < p.length; i++) {
      const f = Geo.frame(p, i); if (f.len < 0.05) continue;
      if (Math.abs(f.dx) < 1e-6) sx.push(f.a.x + f.nx * OFF); else if (Math.abs(f.dy) < 1e-6) sy.push(f.a.y + f.ny * OFF);
      else { const m = Geo.at(p, i, f.len / 2, OFF); sx.push(m.x); sy.push(m.y); }
    }
    this.xs = gridAxis(marks.map(m => m.x), sx); this.ys = gridAxis(marks.map(m => m.y), sy);
    const nx = this.nx = this.xs.length, ny = this.ny = this.ys.length, N = nx * ny;
    this.rm = new Int16Array(N).fill(-1); this.ch = new Float32Array(N).fill(-1); this.cv = new Float32Array(N).fill(-1);
    polys.forEach((p, k) => {
      const b = this.bb[k];
      for (let iy = 0; iy < ny; iy++) { const y = this.ys[iy]; if (y < b.y0 || y > b.y1) continue; for (let ix = 0; ix < nx; ix++) { const x = this.xs[ix]; if (x < b.x0 || x > b.x1) continue; if (this.box[k] || Geo.inside(p, { x, y })) this.rm[iy * nx + ix] = k; } }
    });
    this.zone = new Int8Array(N); // 0 — не считали, 1 — толща стены, 2 — улица
  }
  node(q) { return axisIdx(this.ys, q.y) * this.nx + axisIdx(this.xs, q.x); }
  pt(n) { return P(this.xs[n % this.nx], this.ys[(n / this.nx) | 0]); }
  out(n) { let z = this.zone[n]; if (!z) { const q = this.pt(n); z = this.polys.some((p, k) => { const b = this.bb[k]; return q.x > b.x0 - .33 && q.x < b.x1 + .33 && q.y > b.y0 - .33 && q.y < b.y1 + .33 && Geo.distEdges(p, q) <= 0.32; }) ? 1 : 2; this.zone[n] = z; } return z === 2; }
  /** Цена шага между соседними узлами a и b. */
  cost(a, b, len) {
    const r1 = this.rm[a], r2 = this.rm[b];
    if (r1 >= 0 && r1 === r2) {
      const p = this.polys[r1], A = this.pt(a), B = this.pt(b);
      if (!this.box[r1]) for (const t of [.25, .5, .75]) if (!Geo.inside(p, P(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t))) return len * 2 + 2 * HOLE;
      const k = this.kr[r1]; return len * (Geo.distEdges(p, P((A.x + B.x) / 2, (A.y + B.y) / 2)) > 0.45 ? (this.hug ? 3 : k === 1 ? 1 : Math.max(k, MID)) : k);
    }
    if (r1 >= 0 && r2 >= 0) return len + HOLE;
    const far = (r1 < 0 && this.out(a)) || (r2 < 0 && this.out(b));
    return len * (far ? 6 : 2.5) + (r1 >= 0 || r2 >= 0 ? HOLE / 2 : 0);
  }
  h(n) { let c = this.ch[n]; if (c < 0) { const i = n % this.nx; c = this.ch[n] = this.cost(n, n + 1, this.xs[i + 1] - this.xs[i]); } return c; }
  v(n) { let c = this.cv[n]; if (c < 0) { const i = (n / this.nx) | 0; c = this.cv[n] = this.cost(n, n + this.nx, this.ys[i + 1] - this.ys[i]); } return c; }
  /** Обход от узла src. goal — остановиться, когда дошли (поиск А*); без goal — дерево путей по всему этажу. */
  run(src, goal = -1) {
    const nx = this.nx, ny = this.ny, N = nx * ny, D = new Float64Array(N * 2).fill(Infinity), B = new Int32Array(N * 2).fill(-1), done = new Uint8Array(N * 2), H = new Heap();
    const g = goal >= 0 ? this.pt(goal) : null, est = g ? n => Math.abs(this.xs[n % nx] - g.x) + Math.abs(this.ys[(n / nx) | 0] - g.y) : () => 0;
    D[src * 2] = D[src * 2 + 1] = 0; H.push(est(src), src * 2); H.push(est(src), src * 2 + 1);
    while (H.size) {
      const s = H.pop(); if (done[s]) continue; done[s] = 1; const n = s >> 1, dir = s & 1, d = D[s];
      if (n === goal) break;
      const ix = n % nx, iy = (n / nx) | 0;
      const go = (m, c, k) => { const t = m * 2 + k, nd = d + c + (k !== dir ? TURN : 0); if (nd < D[t] - 1e-9) { D[t] = nd; B[t] = s; H.push(nd + est(m), t); } };
      if (ix + 1 < nx) go(n + 1, this.h(n), 0); if (ix) go(n - 1, this.h(n - 1), 0);
      if (iy + 1 < ny) go(n + nx, this.v(n), 1); if (iy) go(n - nx, this.v(n - nx), 1);
    }
    return { src, dist: n => Math.min(D[n * 2], D[n * 2 + 1]), path: n => { let s = D[n * 2] <= D[n * 2 + 1] ? n * 2 : n * 2 + 1; if (!isFinite(D[s])) return [src, n]; const r = []; while (s >= 0) { const q = s >> 1; if (r[r.length - 1] !== q) r.push(q); s = B[s]; } return r.reverse(); } };
  }
  /** Путь между двумя узлами. */
  way(a, b) { return a === b ? [a] : this.run(a, b).path(b); }
  /** Ломаная без лишних точек на прямых. */
  poly(nodes) { const p = nodes.map(n => this.pt(n)); return p.filter((q, i) => !i || i === p.length - 1 || !((p[i - 1].x === q.x && q.x === p[i + 1].x) || (p[i - 1].y === q.y && q.y === p[i + 1].y))); }
  /** Шаги пути: { id, len, hole } — чтобы общую штробу и отверстие не считать дважды. */
  steps(nodes) { const r = []; for (let i = 0; i + 1 < nodes.length; i++) { const a = Math.min(nodes[i], nodes[i + 1]), b = Math.max(nodes[i], nodes[i + 1]), A = this.pt(a), B = this.pt(b); r.push({ id: a * 2 + (b - a === 1 ? 0 : 1), len: Math.abs(A.x - B.x) + Math.abs(A.y - B.y), hole: this.rm[a] !== this.rm[b] && (this.rm[a] >= 0 || this.rm[b] >= 0) ? (this.rm[a] >= 0 && this.rm[b] >= 0 ? 1 : 0.5) : 0 }); } return r; }
}

if (typeof module !== 'undefined') module.exports = { Net, Heap, OFF };
