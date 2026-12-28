'use strict';
// Распознавание плана с картинки прямо на телефоне: стены, комнаты, проёмы и одинаковые значки.
// Ничего не отправляется в интернет. Картинка — ImageData; k — сколько точек картинки в одном метре.

const Rec = {
  // ---------- подготовка ----------
  /** Убрать тень и желтизну бумаги: каждый участок сравниваем с самым светлым местом рядом. */
  even(d) {
    const { width: w, height: h, data: a } = d, T = 48, nx = Math.ceil(w / T), ny = Math.ceil(h / T), B = [0, 1, 2].map(() => new Float32Array(nx * ny)), hist = new Uint32Array(256); let dark = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let c = 0; c < 3; c++) { hist.fill(0); let n = 0; for (let y = j * T; y < Math.min(h, (j + 1) * T); y += 2) for (let x = i * T; x < Math.min(w, (i + 1) * T); x += 2) { hist[a[(y * w + x) * 4 + c]]++; n++; } let v = 255, s = 0; while (v > 0 && (s += hist[v]) < n * .12) v--; B[c][j * nx + i] = v; }
    const M = B.map(b => { const r = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = 0; for (let y = Math.max(0, j - 1); y <= Math.min(ny - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(nx - 1, i + 1); x++) m = Math.max(m, b[y * nx + x]); r[j * nx + i] = Math.max(60, m); if (m < 244) dark++; } return r; });
    if (dark < nx * ny * .06) return d; // лист и так белый
    for (let y = 0; y < h; y++) { const fy = clamp((y + .5) / T - .5, 0, ny - 1), j = Math.min(ny - 1, fy | 0), j1 = Math.min(ny - 1, j + 1), ky = fy - j; for (let x = 0; x < w; x++) { const fx = clamp((x + .5) / T - .5, 0, nx - 1), i = Math.min(nx - 1, fx | 0), i1 = Math.min(nx - 1, i + 1), kx = fx - i, o = (y * w + x) * 4; for (let c = 0; c < 3; c++) { const m = M[c], v = (m[j * nx + i] * (1 - kx) + m[j * nx + i1] * kx) * (1 - ky) + (m[j1 * nx + i] * (1 - kx) + m[j1 * nx + i1] * kx) * ky; a[o + c] = Math.min(255, a[o + c] * 255 / v); } } }
    return d;
  },
  /** Картинка для расчёта: g — темнота точки, q — её цвет в 4096 оттенках. */
  prep(d) {
    const { width: w, height: h, data: a } = d, g = new Uint8Array(w * h), q = new Uint16Array(w * h);
    for (let i = 0, o = 0; i < w * h; i++, o += 4) { g[i] = Math.min(a[o], a[o + 1], a[o + 2]); q[i] = (a[o] >> 4) << 8 | (a[o + 1] >> 4) << 4 | a[o + 2] >> 4; }
    return { w, h, g, q };
  },

  // ---------- стены ----------
  /** Прямые отрезки не короче L: по строкам или по столбцам; разрыв в две точки не считаем. */
  runs(B, w, h, L, vert) {
    const R = new Uint8Array(w * h), n = vert ? w : h, m = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1;
    for (let a = 0; a < n; a++) { let s = -1, gap = 0; for (let b = 0; b <= m; b++) { if (b < m && B[a * sa + b * sb]) { if (s < 0) s = b; gap = 0; } else if (s >= 0 && (++gap > 2 || b === m)) { const e = b - gap; if (e - s + 1 >= L) for (let x = s; x <= e; x++) R[a * sa + x * sb] = 1; s = -1; gap = 0; } } }
    return R;
  },
  /** Связные пятна: номер каждой точки и рамки пятен. */
  comps(M, w, h) {
    const id = new Int32Array(w * h), out = [], st = new Int32Array(w * h); let n = 0;
    for (let p = 0; p < w * h; p++) if (M[p] && !id[p]) {
      n++; let t = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[t++] = p; id[p] = n;
      while (t) { const q = st[--t], x = q % w, y = (q / w) | 0; area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x > 0 && M[q - 1] && !id[q - 1]) { id[q - 1] = n; st[t++] = q - 1; } if (x < w - 1 && M[q + 1] && !id[q + 1]) { id[q + 1] = n; st[t++] = q + 1; } if (y > 0 && M[q - w] && !id[q - w]) { id[q - w] = n; st[t++] = q - w; } if (y < h - 1 && M[q + w] && !id[q + w]) { id[q + w] = n; st[t++] = q + w; } }
      out.push({ n, area, x0, x1, y0, y1 });
    }
    return { id, out };
  },
  near: (a, b) => Math.abs((a >> 8) - (b >> 8)) <= 1 && Math.abs((a >> 4 & 15) - (b >> 4 & 15)) <= 1 && Math.abs((a & 15) - (b & 15)) <= 1,
  light: c => (c >> 8) >= 14 && (c >> 4 & 15) >= 14 && (c & 15) >= 14,
  /** Стены: закрашенные узнаём по цвету заливки, остальные — по паре параллельных линий на толщину стены. */
  walls(im, k, thr) {
    const { w, h, g, q } = im, N = w * h, B = new Uint8Array(N), F = new Uint8Array(N), W = new Uint8Array(N); for (let i = 0; i < N; i++) { B[i] = g[i] < thr ? 1 : 0; F[i] = g[i] < 224 ? 1 : 0; } // F — бледные линии: на снимке окна видны еле-еле
    const L = Math.round(.45 * k), H = Rec.runs(B, w, h, L, false), V = Rec.runs(B, w, h, L, true), t0 = Math.max(3, .05 * k), t1 = .55 * k, vote = new Map(); let all = 0;
    const poll = (R, vert) => { // каким цветом закрашены полосы толщиной со стену
      const n = vert ? h : w, m = vert ? w : h, sa = vert ? w : 1, sb = vert ? 1 : w; for (let a = 0; a < n; a += 2) { let last = -1, run = -1; for (let b = 0; b < m; b++) if (R[a * sa + b * sb]) { const d = b - last; if (last >= 0 && d === 1) { if (run < 0) run = last; } else { const l = last - run; if (run >= 0 && l > t0 && l <= t1) { all += l; const c = q[a * sa + (run + (l >> 1)) * sb]; if (!Rec.light(c)) vote.set(c, (vote.get(c) || 0) + l); } run = -1; } if (last >= 0 && d > t0 && d <= t1) { all += d; const c = q[a * sa + (last + (d >> 1)) * sb]; let s = 0; for (let x = last + 3; x < b - 2; x++) if (Rec.near(q[a * sa + x * sb], c)) s++; if (!Rec.light(c) && s >= (d - 5) * .7) vote.set(c, (vote.get(c) || 0) + d); } last = b; } }
    }; poll(H, false); poll(V, true);
    let solid = 0; const cols = []; for (const [c, v] of vote) if (v > all * .04) { cols.push(c); solid += v; }
    if (solid > all * .3 && cols.length) {
      const K = new Uint8Array(N); for (let i = 0; i < N; i++) for (const c of cols) if (Rec.near(q[i], c)) { K[i] = 1; break; } const t = Math.max(4, t0), X = Rec.runs(K, w, h, t, true), Y = Rec.runs(K, w, h, t, false); for (let i = 0; i < N; i++) W[i] = X[i] && Y[i] ? 1 : 0;
      for (let r = 0; r < 3; r++) { const P_ = W.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!P_[i] && B[i] && (P_[i - 1] || P_[i + 1] || P_[i - w] || P_[i + w])) W[i] = 1; } } // обводка вокруг заливки
      return { W, B, F, fill: true };
    }
    const band = (R, vert) => { const n = vert ? h : w, m = vert ? w : h, sa = vert ? w : 1, sb = vert ? 1 : w, T = new Uint8Array(N); for (let a = 0; a < n; a++) { let last = -1; for (let b = 0; b < m; b++) if (R[a * sa + b * sb]) { if (last >= 0) { const d = b - last; if (d >= 1 && d <= t1) { let ink = 0; for (let x = last + 1; x < b; x++) ink += B[a * sa + x * sb]; if (d === 1 || ink <= d * .25 || ink >= d * .75) for (let x = last; x <= b; x++) T[a * sa + x * sb] = 1; } } last = b; } } const Y = Rec.runs(Rec.runs(T, w, h, Math.max(6, .25 * k), vert), w, h, t0, !vert); for (let i = 0; i < N; i++) if (Y[i]) W[i] = 1; };
    band(H, false); band(V, true); return { W, B, F, fill: false };
  },
  /** Закрыть проёмы между стенами: до G всегда, до G2 — если вдоль проёма идёт линия (окно). out собирает закрытые места. */
  close(W, w, h, G, T, B, G2, out) {
    const C = W.slice(); for (const vert of [false, true]) {
      const n = vert ? w : h, m = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1, F = new Uint8Array(w * h); for (let a = 0; a < n; a++) { let last = -1; for (let b = 0; b < m; b++) if (W[a * sa + b * sb]) { if (last >= 0 && b - last > 1 && b - last <= G2) for (let x = last + 1; x < b; x++) F[a * sa + x * sb] = 1; last = b; } }
      const c = Rec.comps(F, w, h), ok = new Set(); for (const o of c.out) {
        const t = (vert ? o.x1 - o.x0 : o.y1 - o.y0) + 1, l = (vert ? o.y1 - o.y0 : o.x1 - o.x0) + 1; if (t > T) continue; let line = 0; for (let a = vert ? o.x0 : o.y0; a <= (vert ? o.x1 : o.y1); a++) { let s = 0; for (let b = vert ? o.y0 : o.x0; b <= (vert ? o.y1 : o.x1); b++) s += B[a * sa + b * sb]; if (s > l * .82) line++; }
        if (l > G && !line) continue; ok.add(o.n); if (out) out.push({ x: (o.x0 + o.x1 + 1) / 2, y: (o.y0 + o.y1 + 1) / 2, l, t, vert, line: line > 0 });
      } for (let i = 0; i < w * h; i++) if (F[i] && ok.has(c.id[i])) C[i] = 1;
    } return C;
  },

  // ---------- комнаты ----------
  /**
   * Комнаты: замкнутые места между стенами. add — стены, которые мастер дочертил, del — которые стёр: [x0, y0, x1, y1].
   * Возвращает многоугольники в точках картинки и проёмы.
   */
  rooms(im, k, o = {}) { let best = null; for (const thr of o.thr ? [o.thr] : [140, 205]) { const r = Rec.tryRooms(im, k, thr, o); r.sum = sum(r.rooms, x => x.m2); if (!best || r.sum > best.sum * 1.08) best = r; if (best.fill) break; } return best; },
  tryRooms(im, k, thr, o) {
    const { w, h } = im, { W, F, fill } = Rec.walls(im, k, thr), c0 = Rec.comps(W, w, h), big = c0.out.reduce((m, x) => Math.max(m, x.area), 0), keep = new Set(c0.out.filter(x => Math.max(x.x1 - x.x0, x.y1 - x.y0) > k || x.area > big * .2).map(x => x.n)); // мелкие островки — мебель и рамки, не стены
    for (let i = 0; i < w * h; i++) if (W[i] && !keep.has(c0.id[i])) W[i] = 0;
    const put = (l, v, t) => { const [a, b, c, d] = l, n = Math.max(1, Math.ceil(hyp(c - a, d - b))); for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; for (let j = Math.max(0, Math.round(y - t)); j <= Math.min(h - 1, y + t); j++) for (let e = Math.max(0, Math.round(x - t)); e <= Math.min(w - 1, x + t); e++) W[j * w + e] = v; } };
    for (const l of o.del || []) put(l, 0, .16 * k); const E = Rec.close(W, w, h, .55 * k, .55 * k, F, .55 * k); W.set(E); // углы и мелкие разрывы
    for (const l of o.add || []) put(l, 1, .05 * k);
    const gaps = [], G = 1.35 * k, C1 = Rec.close(W, w, h, G, .6 * k, F, G, gaps), C = Rec.close(C1, w, h, 0, .6 * k, F, 2.8 * k, gaps), free = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) free[i] = C[i] ? 0 : 1;
    const c = Rec.comps(free, w, h), rooms = []; for (const r of c.out) { if (r.area < k * k || r.x0 <= 0 || r.y0 <= 0 || r.x1 >= w - 1 || r.y1 >= h - 1) continue; const pts = Rec.outline(c.id, r, w, k); if (pts && Geo.area(pts) > k * k && Geo.bounds(pts).w > .65 * k && Geo.bounds(pts).h > .65 * k) rooms.push({ pts, m2: Geo.area(pts) / k / k }); }
    return { rooms, gaps: gaps.filter(g => g.l > .5 * k && g.t > Math.max(3, .055 * k)), W, fill, thr };
  },
  /** Контур комнаты с прямыми углами: собираем длинные вертикальные и горизонтальные края и закрашиваем клетки между ними. */
  outline(id, r, w, k) {
    const bw = r.x1 - r.x0 + 1, bh = r.y1 - r.y0 + 1, on = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && id[(y + r.y0) * w + x + r.x0] === r.n ? 1 : 0, X = new Float32Array(bw + 1), Y = new Float32Array(bh + 1);
    for (let y = 0; y < bh; y++) for (let x = 0; x <= bw; x++) if (on(x - 1, y) !== on(x, y)) X[x]++; for (let x = 0; x < bw; x++) for (let y = 0; y <= bh; y++) if (on(x, y - 1) !== on(x, y)) Y[y]++;
    const lines = (H, n) => { const d = Math.max(1, Math.round(.05 * k)), S_ = [], used = new Uint8Array(n + 1), out = []; for (let i = 0; i <= n; i++) { let s = 0, m = 0; for (let j = Math.max(0, i - d); j <= Math.min(n, i + d); j++) { s += H[j]; m += H[j] * j; } if (s > .3 * k) S_.push([s, m / s, i]); } S_.sort((a, b) => b[0] - a[0]); const far = Math.round(.14 * k); for (const [, m, i] of S_) { if (used[i]) continue; out.push(m); for (let j = Math.max(0, Math.round(m) - far); j <= Math.min(n, Math.round(m) + far); j++) used[j] = 1; } for (const e of [0, n]) if (!out.some(v => Math.abs(v - e) < far * 2)) out.push(e); return out.sort((a, b) => a - b); };
    const xs = lines(X, bw), ys = lines(Y, bh), nx = xs.length - 1, ny = ys.length - 1; if (nx < 1 || ny < 1) return null; const M = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; const st = Math.max(1, Math.floor(Math.min(xs[i + 1] - xs[i], ys[j + 1] - ys[j]) / 24)); for (let y = Math.round(ys[j]); y < ys[j + 1]; y += st) for (let x = Math.round(xs[i]); x < xs[i + 1]; x += st) { s += on(x, y); n++; } M[j * nx + i] = n && s / n > .5 ? 1 : 0; }
    const cc = Rec.comps(M, nx, ny); if (!cc.out.length) return null; const n0 = cc.out.reduce((a, b) => b.area > a.area ? b : a).n, at = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && cc.id[j * nx + i] === n0, next = new Map(), add = (a, b) => { const q = a.join(); if (next.has(q)) next.get(q).push(b); else next.set(q, [b]); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (at(i, j)) { if (!at(i, j - 1)) add([i, j], [i + 1, j]); if (!at(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); if (!at(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!at(i - 1, j)) add([i, j + 1], [i, j]); }
    let best = null; for (const s of [...next.keys()]) while (next.get(s)?.length) { const L = [s.split(',').map(Number)]; let a = L[0], d = null, g = 0; while (g++ < 9999) { const o = next.get(a.join()); if (!o || !o.length) break; let e = 0; if (d && o.length > 1) e = Math.max(0, o.findIndex(b => (b[0] - a[0]) === -d[1] && (b[1] - a[1]) === d[0])); const b = o.splice(e, 1)[0]; d = [b[0] - a[0], b[1] - a[1]]; if (b[0] === L[0][0] && b[1] === L[0][1]) break; L.push(b); a = b; } const P_ = L.filter((q, i) => { const u = L[(i - 1 + L.length) % L.length], v = L[(i + 1) % L.length]; return (q[0] - u[0]) * (v[1] - q[1]) !== (q[1] - u[1]) * (v[0] - q[0]); }).map(([i, j]) => P(xs[i] + r.x0, ys[j] + r.y0)); if (P_.length > 3 && (!best || Math.abs(Geo.area(P_)) > Math.abs(Geo.area(best)))) best = P_; }
    return best;
  },
  /** Двери и окна: закрытые места раздаём стенам комнат. rooms — многоугольники в метрах, gaps — тоже в метрах. */
  opens(rooms, gaps) {
    const out = []; for (const g of gaps) {
      const S_ = []; rooms.forEach((r, n) => r.pts.forEach((_, i) => { const F = Geo.frame(r.pts, i); if ((Math.abs(F.dy) > .7) !== g.vert) return; const u = (g.x - F.a.x) * F.dx + (g.y - F.a.y) * F.dy, d = (g.x - F.a.x) * F.nx + (g.y - F.a.y) * F.ny; if (u < g.l * .3 || u > F.len - g.l * .3 || Math.abs(d) > .4 || d > .12) return; S_.push({ n, i, u, d: Math.abs(d), len: F.len }); }));
      if (!S_.length) continue; S_.sort((a, b) => a.d - b.d); const a = S_[0], two = S_.some(x => x.n !== a.n), kind = two ? g.line && g.l > 1.15 ? 'win' : g.l > 1.15 ? 'pass' : 'door' : g.line || g.l > 1.15 ? 'win' : 'door', wd = Math.min(g.l, a.len - .06); if (wd < .5) continue;
      const u = clamp(a.u, wd / 2 + .02, a.len - wd / 2 - .02); if (out.some(o => o.n === a.n && o.i === a.i && Math.abs(o.u - u) < (o.w + wd) / 2)) continue; out.push({ n: a.n, i: a.i, u, w: wd, kind });
    } return out;
  },

  // ---------- одинаковые значки ----------
  /** Рамка значка под пальцем: ближайший рисунок, не считая стен и длинных линий. Возвращает [x, y, ширина, высота]. */
  symbol(im, k, x, y, W) {
    const { w, h, g } = im, R = Math.round(.75 * k), x0 = Math.max(0, Math.round(x - R)), y0 = Math.max(0, Math.round(y - R)), bw = Math.min(w, Math.round(x + R)) - x0, bh = Math.min(h, Math.round(y + R)) - y0; if (bw < 8 || bh < 8) return null; const B = new Uint8Array(bw * bh); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) B[j * bw + i] = g[(j + y0) * w + i + x0] < 170 && !(W && W[(j + y0) * w + i + x0]) ? 1 : 0;
    for (const v of [false, true]) { const L = Rec.runs(B, bw, bh, Math.round(.7 * k), v); for (let i = 0; i < bw * bh; i++) if (L[i]) B[i] = 0; }
    const c = Rec.comps(B, bw, bh), px = x - x0, py = y - y0, L = c.out.filter(o => o.area > 6 && Math.max(o.x1 - o.x0, o.y1 - o.y0) > .06 * k && Math.max(o.x1 - o.x0, o.y1 - o.y0) < .95 * k && o.x0 > 0 && o.y0 > 0 && o.x1 < bw - 1 && o.y1 < bh - 1), dist = (o, a, b) => hyp(Math.max(o.x0 - a, 0, a - o.x1), Math.max(o.y0 - b, 0, b - o.y1)); if (!L.length) return null;
    const a = L.reduce((m, o) => dist(o, px, py) < dist(m, px, py) || dist(o, px, py) === dist(m, px, py) && o.area > m.area ? o : m); if (dist(a, px, py) > .3 * k) return null; const b = { ...a }; for (const o of L) if (o !== a && Math.max(o.x0 - b.x1, b.x0 - o.x1, o.y0 - b.y1, b.y0 - o.y1) < .03 * k && Math.max(Math.max(b.x1, o.x1) - Math.min(b.x0, o.x0), Math.max(b.y1, o.y1) - Math.min(b.y0, o.y0)) < 1.3 * Math.max(a.x1 - a.x0, a.y1 - a.y0)) { b.x0 = Math.min(b.x0, o.x0); b.y0 = Math.min(b.y0, o.y0); b.x1 = Math.max(b.x1, o.x1); b.y1 = Math.max(b.y1, o.y1); } // части одного значка
    if (Math.max(b.x1 - b.x0, b.y1 - b.y0) < .1 * k) return null; const m = Math.max(b.x1 - b.x0, b.y1 - b.y0) > .25 * k ? 0 : 2, X0 = clamp(b.x0 + x0 - m, 0, w - 1), Y0 = clamp(b.y0 + y0 - m, 0, h - 1); return [X0, Y0, Math.min(w, b.x1 + x0 + m + 1) - X0, Math.min(h, b.y1 + y0 + m + 1) - Y0];
  },
  /** Найти такие же значки, как в рамке box, в любом из четырёх поворотов и в зеркале: [[сходство, x, y]]. */
  async find(im, box, min = .66, tick) {
    const s = Math.max(1, Math.max(box[2], box[3]) / 20), w = Math.floor(im.w / s), h = Math.floor(im.h / s), raw = new Float32Array(w * h), O = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, n = 0; for (let j = Math.floor(y * s); j < (y + 1) * s && j < im.h; j++) for (let i = Math.floor(x * s); i < (x + 1) * s && i < im.w; i++) { a += 255 - im.g[j * im.w + i]; n++; } raw[y * w + x] = a / n / 255; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; O[i] = (raw[i] * 4 + (raw[i - 1] + raw[i + 1] + raw[i - w] + raw[i + w]) * 2 + raw[i - w - 1] + raw[i - w + 1] + raw[i + w - 1] + raw[i + w + 1]) / 16; }
    const bx = clamp(Math.round(box[0] / s), 0, w - 3), by_ = clamp(Math.round(box[1] / s), 0, h - 3), t0 = { w: Math.max(3, Math.min(w - bx, Math.round(box[2] / s))), h: Math.max(3, Math.min(h - by_, Math.round(box[3] / s))) }; t0.o = new Float32Array(t0.w * t0.h); for (let y = 0; y < t0.h; y++) for (let x = 0; x < t0.w; x++) t0.o[y * t0.w + x] = O[(by_ + y) * w + bx + x];
    const rot = t => { const r = new Float32Array(t.w * t.h), n = t.h; for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) r[x * n + (n - 1 - y)] = t.o[y * t.w + x]; return { w: t.h, h: t.w, o: r }; }, mir = t => { const r = new Float32Array(t.w * t.h); for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) r[y * t.w + t.w - 1 - x] = t.o[y * t.w + x]; return { w: t.w, h: t.h, o: r }; };
    let V = [t0]; for (let i = 0; i < 3; i++) V.push(rot(V[i])); V = V.concat(V.map(mir)); const same = (a, b) => { if (a.w !== b.w || a.h !== b.h) return false; let d = 0, m = 0; for (let i = 0; i < a.o.length; i++) { d += Math.abs(a.o[i] - b.o[i]); m += a.o[i]; } return d < m * .12; }; V = V.filter((t, i) => !V.slice(0, i).some(q => same(q, t))); // круглый значок не ищем восемь раз
    const Q = w + 1, S1 = new Float64Array(Q * (h + 1)), S2 = new Float64Array(Q * (h + 1)); for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const v = O[y * w + x]; a += v; b += v * v; S1[(y + 1) * Q + x + 1] = S1[y * Q + x + 1] + a; S2[(y + 1) * Q + x + 1] = S2[y * Q + x + 1] + b; } }
    const H = []; let n0 = 0; for (const t of V) {
      if (tick) await tick(n0++ / V.length); const n = t.w * t.h; let m = 0; for (const v of t.o) m += v; m /= n; const d = Float32Array.from(t.o, v => v - m); let dd = 0; for (const v of d) dd += v * v; const tot = m * n, box_ = (S, x, y) => S[(y + t.h) * Q + x + t.w] - S[y * Q + x + t.w] - S[(y + t.h) * Q + x] + S[y * Q + x];
      for (let y = 0; y <= h - t.h; y++) for (let x = 0; x <= w - t.w; x++) { const a = box_(S1, x, y); if (a < tot * .6 || a > tot * 2.2) continue; const sd = box_(S2, x, y) - a * a / n; if (sd < dd * .35) continue; let c = 0; for (let j = 0; j < t.h; j++) { const p = (y + j) * w + x, u = j * t.w; for (let i = 0; i < t.w; i++) c += O[p + i] * d[u + i]; } const z = c / Math.sqrt(sd * dd + 1e-9); if (z >= min && H.length < 60000) H.push([z, (x + t.w / 2) * s, (y + t.h / 2) * s]); }
    }
    H.sort((a, b) => b[0] - a[0]); const out = [], R = Math.min(box[2], box[3]) * .6; for (const c of H) if (!out.some(o => hyp(o[1] - c[1], o[2] - c[2]) < R)) out.push(c); return out;
  },

  // ---------- надписи ----------
  /** Слова на планах → вид комнаты и название. Порядок важен: «кухня-гостиная» раньше «гостиной». */
  WORDS: [[/кух\S*\s*[-–/+]?\s*(гостин|столов|ниш)|студи|kitchen.{0,3}living/i, 'kitchen', 1], [/кухн|кухня|ас\s?үй|ас\s?бөлме|oshxona|mətbəx|խոհանոց|kitchen|ашкана/i, 'kitchen', 0], [/ванн|bath|жуын|жуу|hammom|hamam|լոգարան/i, 'bath', 0], [/сан\.?\s*\/?\s*(уз|у\b)|с\/у|с\.\s?у|санвузол|restroom|sanuzel|санитар/i, 'bath', 1], [/душ|shower/i, 'bath', 2], [/туал|прыбір|уборн|\bwc\b|toilet|дәрет|hojat|tualet|զուգարան/i, 'wc', 0], [/прихож|прыхож|вітальн|тамбур|вестиб|entry|дәліз|dahliz|նախասրահ/i, 'hall', 0], [/корид|калідор|коридор|hallway|corridor|koridor|միջանցք|вітальня хол/i, 'hall', 1], [/холл|\bхол\b|\bhall\b/i, 'hall', 2], [/гардер|wardrobe|closet|garderob/i, 'store', 0], [/клад|камора|постироч|прачеч|хозяй|storage|laundry|pantry|қойма/i, 'store', 1], [/лодж|loggia/i, 'balcony', 1], [/балкон|balcon|balkon/i, 'balcony', 0], [/котель|бойлер|топочн|boiler/i, 'tech', 0], [/технич|utility/i, 'tech', 1], [/гараж|garage|garaj/i, 'garage', 0], [/лестн|лесвіц|stairs/i, 'stairs', 0], [/террас|веранд|patio|terrace/i, 'out', 0], [/крыльц|porch/i, 'out', 2], [/спальн|опочив|bedroom|жатын|yotoq|yataq|ննջ|уктоо/i, 'room', 1], [/детск|дзіцяч|kids|балалар|bolalar|uşaq|մանկ/i, 'room', 2], [/кабинет|office|study|kabinet/i, 'room', 3], [/гостин|\bзал\b|living|қонақ|mehmon|qonaq|հյուրաս|мейман/i, 'room', 0]],
  /** Что написано в комнате: вид и номер названия из справочника. */
  word(s) { for (const [re, type, n] of Rec.WORDS) if (re.test(s)) return { type, n }; return null; },
  /**
   * Масштаб по размерным линиям: рядом с числом «7200» ищем линию и засечки на её концах. n — сколько размеров сошлось между собой.
   * texts: s, x, y, h — высота надписи в точках. Возвращает { k, n, a, b, len } или null.
   */
  dims(im, texts) {
    const { w, h, g } = im, L = []; for (const t of texts.flatMap(t => /\d{3}/.test(t.s) ? [{ ...t, up: false }, { ...t, up: true }] : [])) { // наклон надписи PDF сообщает не всегда, пробуем оба
      const m = t.s.replace(/[\s\u00a0]/g, '').match(/^(\d{3,5})\*?$/); if (!m || +m[1] < 400 || +m[1] > 30000) continue; const at = t.up ? (u, v) => v >= 0 && v < w && u >= 0 && u < h && g[u * w + v] < 200 : (u, v) => u >= 0 && u < w && v >= 0 && v < h && g[v * w + u] < 200, c = Math.round(t.up ? t.y : t.x), o = Math.round(t.up ? t.x : t.y), H = Math.max(6, t.h), wide = m[1].length * H * .3; let best = null;
      for (let d = Math.round(H * .4); d < H * 2.6 && !best; d++) for (const sg of [1, -1]) {
        const v = o + d * sg; let a = c, b = c, gap = 0; while (gap < 3 && a > 0) { a--; gap = at(a, v) || at(a, v + 1) ? 0 : gap + 1; } a += gap; gap = 0; const N = t.up ? h : w; while (gap < 3 && b < N) { b++; gap = at(b, v) || at(b, v + 1) ? 0 : gap + 1; } b -= gap; if (b - a < wide * 2.2) continue;
        const tick = u => { let s = 0; for (let e = 3; e <= 6; e++) for (const q of [u - e, u - e + 1, u, u + e - 1, u + e]) if (at(q, v + e * sg)) { s++; break; } return s > 2; }; let l = c - 2, r = c + 2; while (l > a && !tick(l)) l--; while (r < b && !tick(r)) r++; const mid = (e, s) => { let q = e, n = 0; while (n < 14 && tick(q + s)) { q += s; n++; } return (e + q) / 2; }; l = mid(l, -1); r = mid(r, 1); if (r - l > wide * 1.2) best = { l, r, v };
      }
      if (best) L.push({ k: (best.r - best.l) / (+m[1] / 1000), len: +m[1] / 1000, a: t.up ? P(best.v, best.l) : P(best.l, best.v), b: t.up ? P(best.v, best.r) : P(best.r, best.v) });
    }
    let top = null; for (const x of L) { const s = L.filter(y => Math.abs(y.k / x.k - 1) < .02); if (!top || s.length > top.length || s.length === top.length && x.len > top[0].len) top = [x, ...s.filter(y => y !== x)]; } if (!top) return null; const one = top.reduce((a, b) => b.len > a.len ? b : a); return { ...one, n: top.length };
  },
  /** Масштаб с листа: «1:50», «М 1:100». Берём самый частый. */
  scale(texts) { const n = new Map(); for (const t of texts) for (const m of t.s.matchAll(/(?:^|[^\d:.,])1\s*[:÷]\s*(20|25|40|50|75|100|125|150|200|250|300|400|500)(?!\d)/g)) n.set(+m[1], (n.get(+m[1]) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || 0; },
};
