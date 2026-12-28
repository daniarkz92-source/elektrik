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
    return { w, h, g, q, d };
  },

  // ---------- стены ----------
  /** Прямые отрезки не короче L: по строкам или по столбцам; разрыв в две точки не считаем. */
  runs(B, w, h, L, vert) {
    const R = new Uint8Array(w * h), n = vert ? w : h, m = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1;
    for (let a = 0; a < n; a++) { let s = -1, gap = 0; for (let b = 0; b <= m; b++) { if (b < m && B[a * sa + b * sb]) { if (s < 0) s = b; gap = 0; } else if (s >= 0 && (++gap > 2 || b === m)) { const e = b - gap; if (e - s + 1 >= L) for (let x = s; x <= e; x++) R[a * sa + x * sb] = 1; s = -1; gap = 0; } } }
    return R;
  },
  /** Связные пятна: номер каждой точки и рамки пятен. */
  comps(M, w, h) { // по отрезкам строк: соседние отрезки сцепляем, потом нумеруем сверху вниз
    const id = new Int32Array(w * h), out = [], X0 = [], X1 = [], Up = [], row = new Int32Array(h + 1), root = a => { while (Up[a] !== a) a = Up[a] = Up[Up[a]]; return a; }; let n = 0, p0 = 0;
    for (let y = 0, o = 0; y < h; y++, o += w) { const s0 = n; row[y] = n; let p = p0; for (let x = 0; x < w; x++) { if (!M[o + x]) continue; const a = x; while (x < w && M[o + x]) x++; X0[n] = a; X1[n] = x - 1; Up[n] = n; while (p < s0 && X1[p] < a) p++; for (let q = p; q < s0 && X0[q] < x; q++) { const u = root(q), v = root(n); if (u < v) Up[v] = u; else Up[u] = v; } n++; } p0 = s0; } row[h] = n;
    const num = new Int32Array(n); let c = 0; for (let y = 0; y < h; y++) for (let r = row[y]; r < row[y + 1]; r++) { const u = root(r); let k = num[u]; if (!k) { k = num[u] = ++c; out.push({ n: k, area: 0, x0: w, x1: 0, y0: y, y1: y }); } const g = out[k - 1], a = X0[r], b = X1[r]; g.area += b - a + 1; if (a < g.x0) g.x0 = a; if (b > g.x1) g.x1 = b; g.y1 = y; id.fill(k, y * w + a, y * w + b + 1); }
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
  run: g => { let r; while (!(r = g.next()).done); return r.value; },
  rooms: (im, k, o) => Rec.run(Rec.roomsG(im, k, o)), photo: (im, k, o) => Rec.run(Rec.photoG(im, k, o)), guess: (im, K) => Rec.run(Rec.guessG(im, K)),
  * roomsG(im, k, o = {}) { if (o.base) return Rec.redo(im, k, o); let best = null; for (const thr of o.thr ? [o.thr] : [140, 205]) { const r = Rec.tryRooms(im, k, thr, o); r.sum = sum(r.rooms, x => x.m2); if (!best || r.sum > best.sum * 1.08) best = r; if (best.fill) break; } if (o.photo) { const r = yield* Rec.photoG(im, k, o); if (r && (r.sum > best.sum * 1.15 && r.rooms.length >= best.rooms.length * .7 || r.sum > best.sum * 1.8 || r.rooms.length > best.rooms.length && r.sum > best.sum * .9)) return r; } return best; },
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

  // ---------- цветной план и снимок экрана ----------
  /** Уменьшенная сглаженная картинка: сетка экрана и шум пропадают. s — во сколько раз меньше. */
  small(d, s) {
    // площадь каждой новой точки берём точно, с долями: иначе сетка экрана даёт свои полосы и результат скачет от мелочи
    const { width: W, height: H, data: a } = d, w = Math.floor(W / s), h = Math.floor(H / s), c = new Uint8ClampedArray(w * h * 4), A = new Float32Array(w * H * 3), T = new Float32Array(w * h * 3), r = s < 1 ? 1 : s;
    const cut = (n, N) => Array.from({ length: n }, (_, i) => { const m = (i + .5) * s, p = Math.max(0, m - r / 2), q = Math.min(N, m + r / 2), o = []; for (let j = Math.floor(p); j < q; j++) o.push([j, (Math.min(q, j + 1) - Math.max(p, j)) / (q - p)]); return o; }), X = cut(w, W), Y = cut(h, H);
    for (let x = 0; x < w; x++) for (const [j, v] of X[x]) for (let y = 0, o = x * 3, p = j * 4; y < H; y++, o += w * 3, p += W * 4) { A[o] += a[p] * v; A[o + 1] += a[p + 1] * v; A[o + 2] += a[p + 2] * v; }
    for (let y = 0; y < h; y++) for (const [j, v] of Y[y]) for (let i = 0, o = y * w * 3, p = j * w * 3; i < w * 3; i++) T[o + i] += A[p + i] * v;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let e = 0; e < 3; e++) { let t = 0, m = 0; for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { t += T[(j * w + i) * 3 + e]; m++; } c[(y * w + x) * 4 + e] = t / m; }
    return { w, h, c };
  },
  /** Цвета, которыми закрашены длинные полосы толщиной со стену. */
  tones(m, k) {
    const { w, h, c } = m, t0 = Math.max(3, .07 * k), t1 = .5 * k, V = new Map(), far = (p, q) => Math.max(Math.abs(c[p * 4] - c[q * 4]), Math.abs(c[p * 4 + 1] - c[q * 4 + 1]), Math.abs(c[p * 4 + 2] - c[q * 4 + 2]));
    for (const vert of [false, true]) {
      const n = vert ? h : w, l = vert ? w : h, sa = vert ? w : 1, sb = vert ? 1 : w, T = new Uint8Array(w * h);
      for (let a = 0; a < n; a++) { let s = 0; for (let b = 1; b <= l; b++) { const e = b === l || far(a * sa + b * sb, a * sa + (b - 1) * sb) > 9 || far(a * sa + b * sb, a * sa + ((s + b) >> 1) * sb) > 14; if (!e) continue; const d = b - s; if (d >= t0 - 2 && d <= t1 && s > 3 && b < l - 3) for (let x = s; x < b; x++) T[a * sa + x * sb] = 1; s = b; } }
      const R = Rec.runs(T, w, h, Math.round(.6 * k), vert); for (let i = 0; i < w * h; i++) if (R[i]) { const o = i * 4, q = (c[o] >> 3) << 10 | (c[o + 1] >> 3) << 5 | c[o + 2] >> 3; V.set(q, (V.get(q) || 0) + 1); }
    }
    const L = [...V].map(([q, n]) => ({ r: (q >> 10) * 8 + 4, g: (q >> 5 & 31) * 8 + 4, b: (q & 31) * 8 + 4, n })), out = [];
    for (let i = 0; i < 6 && L.length; i++) { let best = null; for (const x of L) { const N = L.filter(y => Math.abs(x.r - y.r) <= 16 && Math.abs(x.g - y.g) <= 16 && Math.abs(x.b - y.b) <= 16), s = N.reduce((a, y) => a + y.n, 0); if (!best || s > best.s) best = { s, N }; } const z = best, av = f => z.N.reduce((a, y) => a + y[f] * y.n, 0) / z.s; out.push({ r: av('r'), g: av('g'), b: av('b'), n: z.s }); for (const y of z.N) L.splice(L.indexOf(y), 1); }
    return out;
  },
  boxsum: (M, w, h) => { const Q = w + 1, S = new Int32Array(Q * (h + 1)); for (let y = 0; y < h; y++) { let a = 0; for (let x = 0; x < w; x++) { a += M[y * w + x]; S[(y + 1) * Q + x + 1] = S[y * Q + x + 1] + a; } } return (x0, y0, x1, y1) => S[y1 * Q + x1] - S[y0 * Q + x1] - S[y1 * Q + x0] + S[y0 * Q + x0]; },
  /** Размыкание квадратом со стороной t: остаются только толстые пятна. fill — какая доля квадрата должна быть закрашена. */
  open: (M, w, h, t, fill = .85) => { const f = Rec.boxsum(M, w, h), O = new Uint8Array(w * h), A = new Uint8Array(w * h), need = t * t * fill; for (let y = 0; y + t <= h; y++) for (let x = 0; x + t <= w; x++) if (f(x, y, x + t, y + t) >= need) A[y * w + x] = 1; const g = Rec.boxsum(A, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M[y * w + x] && g(Math.max(0, x - t + 1), Math.max(0, y - t + 1), x + 1, y + 1)) O[y * w + x] = 1; return O; },
  /** Стены цвета t. up, dn — насколько светлее и темнее бывают стены, chr — насколько уходит оттенок. */
  toneWalls: (m, k, t, up = 24, dn = 34, chr = 16, thick = .5, tm = .05, sdm = 12.3) => {
    const { w, h, c } = m, N = w * h, K = new Uint8Array(N), W = new Uint8Array(N), Lt = (t.r + t.g + t.b) / 3, cr = t.r - Lt, cb = t.b - Lt;
    for (let i = 0; i < N; i++) { const o = i * 4, L = (c[o] + c[o + 1] + c[o + 2]) / 3; K[i] = L - Lt <= up && Lt - L <= dn && Math.abs(c[o] - L - cr) <= chr && Math.abs(c[o + 2] - L - cb) <= chr ? 1 : 0; }
    const len = (K, vert) => { const R = new Uint16Array(N); if (vert) { for (let i = 0; i < N; i++) if (K[i]) R[i] = i < w ? 1 : R[i - w] + 1; for (let i = N - w - 1; i >= 0; i--) if (R[i] && R[i + w]) R[i] = R[i + w]; } else for (let y = 0, i = 0; y < h; y++) { let s = i; for (const e = i + w; i <= e; i++) if (i === e || !K[i]) { if (i > s) R.fill(i - s, s, i); s = i + 1; } i--; } return R; }, t0 = Math.max(3, tm * k);
    const Z = K.map(v => 1 - v), q = Rec.comps(Z, w, h), K2 = K.slice(); for (const o of q.out) if (o.y1 - o.y0 < .35 * k && o.x1 - o.x0 < 2 * k) for (let y = o.y0; y <= o.y1; y++) for (let i = y * w + o.x0, e = i + o.x1 - o.x0; i <= e; i++) if (q.id[i] === o.n) K2[i] = 1; // надпись поверх мебели не делит её на полосы
    const O = Rec.open(K2, w, h, Math.round(thick * k)), B = Rec.comps(O, w, h), per = new Int32Array(B.out.length + 1), wal = new Int32Array(B.out.length + 1), D = 4; // толстые пятна: шахта с трёх сторон срослась со стенами, мебель нет
    for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) { const i = y * w + x, n = B.id[i]; if (!n) continue; for (let g = 0; g < 4; g++) { const v = g === 0 ? 1 : g === 1 ? -1 : g === 2 ? w : -w; if (B.id[i + v] !== n) { per[n]++; if (K[i + v * D]) wal[n]++; } } }
    const V = B.out.map(() => [0, 0, 0]); V.unshift(0); for (let i = 0; i < N; i++) if (B.id[i] && K[i]) { const v = V[B.id[i]], L = (c[i * 4] + c[i * 4 + 1] + c[i * 4 + 2]) / 3; v[0]++; v[1] += L; v[2] += L * L; } const sd = n => { const v = V[n]; return Math.sqrt(Math.max(0, v[2] / v[0] - (v[1] / v[0]) ** 2)); };
    const bad = B.out.filter(o => wal[o.n] < per[o.n] * .36 || sd(o.n) > sdm);
    const K0 = K.slice(); for (const o of bad) for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (B.id[y * w + x] === o.n) for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(w - 1, x + 2); i++) K[j * w + i] = 0;
    const X = len(K, false), Y = len(K, true); for (let i = 0; i < N; i++) W[i] = K[i] && Math.min(X[i], Y[i]) >= t0 && Math.max(X[i], Y[i]) >= .35 * k ? 1 : 0;
    if (bad.length) for (const vert of [false, true]) { const th = len(W, !vert), n = vert ? w : h, l = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1, add = []; for (let a = 0; a < n; a++) { let last = -1, s = 0; for (let b = 0; b < l; b++) { const i = a * sa + b * sb; if (W[i]) { const g = b - last - 1; if (last >= 0 && g > 1 && g < 3 * k && s >= g * .9 && th[i + (b < l - 2 ? 2 * sb : 0)] <= .5 * k && th[a * sa + Math.max(0, last - 2) * sb] <= .5 * k) add.push([a, last, b]); last = b; s = 0; } else s += K0[i]; } } for (const [a, x, y] of add) for (let b = x + 1; b < y; b++) W[a * sa + b * sb] = 1; } // стена проходила сквозь снятое пятно
    return W;
  },
  /** Закрыть двери и окна: хотя бы с одной стороны проёма стена подходит к нему торцом. */
  shut(W, w, h, k, G, G2, F, out, te = .05) {
    const C = W.slice(), t0 = te * k, t1 = .5 * k;
    for (const vert of [false, true]) {
      // толщина стены на конце проёма: меряем только там, где проём есть
      const n = vert ? w : h, sa = vert ? 1 : w, sb = vert ? w : 1, Q = new Uint8Array(w * h), end = (a, b) => { const p = b * sb; if (!W[a * sa + p]) return false; let x = a, y = a; while (x > 0 && W[(x - 1) * sa + p] && y - x < t1) x--; while (y < n - 1 && W[(y + 1) * sa + p] && y - x < t1) y++; return y - x + 1 >= t0 && y - x + 1 <= t1; };
      const m = vert ? h : w, gap = (a, last, b) => { const e = end(a, Math.max(0, last - 2)), f = end(a, Math.min(m - 1, b + 2)); if (e && f || (e || f) && (!G || b - last <= G)) for (let x = last + 1; x < b; x++) Q[a * sa + x * sb] = 1; };
      if (vert) { const L = new Int32Array(w).fill(-1); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (W[i]) { const l = L[x]; if (l >= 0 && y - l > 1 && y - l <= G2) gap(x, l, y); L[x] = y; } }
      else for (let y = 0, i = 0; y < h; y++) { let l = -1; for (let x = 0; x < w; x++, i++) if (W[i]) { if (l >= 0 && x - l > 1 && x - l <= G2) gap(y, l, x); l = x; } }
      const c = Rec.comps(Q, w, h), ok = new Set(); for (const o of c.out) {
        const t = (vert ? o.x1 - o.x0 : o.y1 - o.y0) + 1, l = (vert ? o.y1 - o.y0 : o.x1 - o.x0) + 1; if (t > .6 * k || t < 2) continue; let line = 0; for (let a = vert ? o.x0 : o.y0; a <= (vert ? o.x1 : o.y1); a++) { let s = 0; for (let b = vert ? o.y0 : o.x0; b <= (vert ? o.y1 : o.x1); b++) s += F[a * sa + b * sb]; if (s > l * .82) line++; }
        if (!G && !line) continue; ok.add(o.n); if (out) out.push({ x: (o.x0 + o.x1 + 1) / 2, y: (o.y0 + o.y1 + 1) / 2, l, t, vert, line: line > 0 });
        for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0, i = y * w + x; x <= o.x1; x++, i++) if (c.id[i] === o.n) C[i] = 1;
      }
    } return C;
  },
  /** Закрасить многоугольник построчно: центр точки (x + .5) * f внутри. */
  paint(p, w, h, f, put) {
    const b = Geo.bounds(p), n = p.length; for (let y = Math.max(0, Math.floor(b.y0 / f)); y < Math.min(h, (b.y0 + b.h) / f); y++) { const Y = (y + .5) * f, X = []; for (let i = 0, j = n - 1; i < n; j = i++) { const u = p[i], v = p[j]; if ((u.y > Y) !== (v.y > Y)) X.push((v.x - u.x) * (Y - u.y) / (v.y - u.y) + u.x); } X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.ceil(X[i] / f - .5)); x < w && (x + .5) * f < X[i + 1]; x++) put(y * w + x); }
  },
  /** Комнаты по найденным стенам: te — с какой толщины стена считается стеной, а не створкой двери; twice — закрывать двери в два прохода. */
  build(w, h, k, W, F, o, te, twice, mem) {
    if (!mem || !mem.W) {
    const c0 = Rec.comps(W, w, h), big = c0.out.reduce((m, x) => Math.max(m, x.area), 0), keep = new Set(c0.out.filter(x => { const a = x.x1 - x.x0 + 1, b = x.y1 - x.y0 + 1; return x.area > big * .2 || Math.max(a, b) > .45 * k && !(Math.min(a, b) > .4 * k && x.area > .35 * a * b); }).map(x => x.n));
    for (let i = 0; i < w * h; i++) if (W[i] && !keep.has(c0.id[i])) W[i] = 0;
    const put = (l, v, t) => { const [a, b, c, d] = l, n = Math.max(1, Math.ceil(hyp(c - a, d - b))); for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; for (let j = Math.max(0, Math.round(y - t)); j <= Math.min(h - 1, y + t); j++) for (let e = Math.max(0, Math.round(x - t)); e <= Math.min(w - 1, x + t); e++) W[j * w + e] = v; } };
    for (const l of o.del || []) put(l, 0, .16 * k); const E = Rec.close(W, w, h, .3 * k, .4 * k, F, .3 * k); W.set(E);
    for (const l of o.add || []) put(l, 1, .05 * k); if (mem) mem.W = W; } else W = mem.W;
    let one = mem && mem[te]; if (!one) { const g = []; one = { g, C: Rec.shut(W, w, h, k, 1.2 * k, 2.3 * k, F, g, te) }; if (mem) mem[te] = one; } const gaps = one.g.slice(), C1 = one.C, C = Rec.shut(twice ? Rec.shut(C1, w, h, k, 1.1 * k, 1.1 * k, F, gaps, te) : C1, w, h, k, 0, 2.8 * k, F, gaps, te), free = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) free[i] = C[i] ? 0 : 1;
    const c = Rec.comps(free, w, h), rooms = []; for (const r of c.out) { if (r.area < k * k || r.x0 <= 0 || r.y0 <= 0 || r.x1 >= w - 1 || r.y1 >= h - 1) continue; const pts = Rec.outline(c.id, r, w, k); if (pts && Geo.area(pts) > k * k && Geo.bounds(pts).w > .65 * k && Geo.bounds(pts).h > .65 * k) rooms.push({ pts, m2: Geo.area(pts) / k / k }); }
    return { rooms, gaps, W, C };
  },
  inter(a, b) { const A = Geo.bounds(a.pts), B = Geo.bounds(b.pts), x0 = Math.max(A.x0, B.x0), y0 = Math.max(A.y0, B.y0), x1 = Math.min(A.x0 + A.w, B.x0 + B.w), y1 = Math.min(A.y0 + A.h, B.y0 + B.h); if (x1 <= x0 || y1 <= y0) return 0; let s = 0; const n = 24; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = P(x0 + (i + .5) * (x1 - x0) / n, y0 + (j + .5) * (y1 - y0) / n); if (Geo.inside(a.pts, q) && Geo.inside(b.pts, q)) s++; } return s / n / n * (x1 - x0) * (y1 - y0); },
  /** Из многих попыток берём комнаты, которые получаются чаще всего и не лезут друг на друга. */
  agree(sets, k, ex = 1) {
    const G = []; sets.forEach((rooms, n) => { for (const r of rooms) { r.a = Geo.area(r.pts); let g = null, bi = .84; for (const x of G) { const q = x.L[0]; if (q.a > r.a * 1.3 || r.a > q.a * 1.3) continue; const i = Rec.inter(q, r), u = i / (q.a + r.a - i); if (u > bi) { bi = u; g = x; } } if (g) { g.L.push(r); g.S.add(n); } else G.push({ L: [r], S: new Set([n]) }); } });
    const out = []; for (const g of G) { g.L.sort((a, b) => a.pts.length - b.pts.length || a.a - b.a); const m = g.L[0].pts.length, same = g.L.filter(r => r.pts.length === m); g.r = same[same.length >> 1]; g.v = g.S.size; } G.sort((a, b) => b.v - a.v);
    // комнаты не лезут друг на друга: из всех наборов берём тот, где больше площади с большим числом голосов
    const L = G.filter(g => g.v >= Math.max(2, sets.length * .12)).map(g => ({ ...g, w: g.r.a * (g.v / sets.length) ** ex })).sort((a, b) => b.w - a.w).slice(0, 26), hit = L.map(a => L.map(b => a !== b && Rec.inter(a.r, b.r) > .12 * Math.min(a.r.a, b.r.a))), rest = L.map((_, i) => sum(L.slice(i), g => g.w)); let top = -1, pick = [], n = 0;
    const walk = (i, w, P_) => { if (w > top) { top = w; pick = P_.slice(); } if (i >= L.length || w + rest[i] <= top || n++ > 2e5) return; if (!P_.some(j => hit[i][j])) { P_.push(i); walk(i + 1, w + L[i].w, P_); P_.pop(); } walk(i + 1, w, P_); }; walk(0, 0, []); 
    // две комнаты слились через незакрытую дверь, а в других попытках они есть порознь: берём порознь
    for (const i of pick) { const g = L[i], In = g.r.a < 9 * k * k ? [] : L.filter(x => x !== g && x.r.a > 2.4 * k * k && x.v >= Math.max(2, g.v * .2) && x.r.a < g.r.a * .85 && Rec.inter(x.r, g.r) > x.r.a * .9 && !pick.some(j => j !== i && Rec.inter(L[j].r, x.r) > .12 * Math.min(L[j].r.a, x.r.a))); let best = null; for (const a of In) for (const b of In) if (a.w > b.w && Rec.inter(a.r, b.r) < .08 * b.r.a && a.r.a + b.r.a > g.r.a * .82 && (!best || a.v * b.v > best[0].v * best[1].v)) best = [a, b]; out.push(...best || [g]); } out.sort((a, b) => b.v - a.v); return out;
  },
  /** Выступ внутрь комнаты от одной стены: большой — это мебель (кровать, шкаф), узкий — створка двери. Небольшие короба остаются. */
  niche(p, k) {
    p = p.slice(); let hit = true; while (hit && p.length > 6) { hit = false; const n = p.length, at = i => p[(i + n) % n], S_ = Math.sign(p.reduce((s, a, i) => s + a.x * at(i + 1).y - at(i + 1).x * a.y, 0)), turn = i => Math.sign((at(i).x - at(i - 1).x) * (at(i + 1).y - at(i).y) - (at(i).y - at(i - 1).y) * (at(i + 1).x - at(i).x)) * S_;
      for (let i = 0; i < n; i++) { if (turn(i) >= 0 || turn(i + 1) >= 0) continue; const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), l = hyp(b.x - a.x, b.y - a.y), m = hyp(d.x - c.x, d.y - c.y), t = hyp(c.x - b.x, c.y - b.y), z = Math.min(l, m); if (turn(i - 1) <= 0 && turn(i + 2) <= 0 || Math.abs(l - m) > .3 * k || !(t * z > .9 * k * k || t < .2 * k && z > .4 * k)) continue; const drop = new Set([a, b, c, d]), vert = Math.abs(c.x - b.x) < Math.abs(c.y - b.y), e = at(i - 2), g = at(i + 3), v = vert ? (Math.abs(a.y - e.y) > Math.abs(d.y - g.y) ? a.x : d.x) : (Math.abs(a.x - e.x) > Math.abs(d.x - g.x) ? a.y : d.y); if (vert) { if (Math.abs(e.x - a.x) > 1 || Math.abs(g.x - d.x) > 1) continue; e.x = g.x = v; } else { if (Math.abs(e.y - a.y) > 1 || Math.abs(g.y - d.y) > 1) continue; e.y = g.y = v; } p = p.filter(x => !drop.has(x)); hit = true; break; }
    } return p;
  },
  /** Контур по большинству попыток: где-то помешал шкаф, где-то дверь, а точка чаще всего посчитана верно. */
  blend(G, sets, im, k) {
    const f = k / 60, w = Math.ceil(im.w / f), h = Math.ceil(im.h / f), own = new Uint8Array(w * h); return G.map(g => {
      const V = new Uint8Array(w * h); let n = 0; for (const S of sets) { let m = null; for (const r of S) if (r.a < g.r.a * 1.45 && r.a > g.r.a * .69) { const i = Rec.inter(r, g.r), u = i / (r.a + g.r.a - i); if (u > .7 && (!m || u > m.u)) m = { r, u }; } if (!m) continue; n++; Rec.paint(m.r.pts, w, h, f, i => V[i]++); }
      const M = V.map((v, i) => v > n * .4 && !own[i] ? 1 : 0), c = Rec.comps(M, w, h), a = c.out.reduce((p, q) => !p || q.area > p.area ? q : p, null), pts = a && Rec.outline(c.id, a, w, 60); for (let i = 0; i < w * h; i++) if (M[i]) own[i] = 1; let q = pts ? pts.map(e => P(e.x * f, e.y * f)) : g.r.pts; const R = Geo.bounds(q); q = Rec.niche(q, k); if (Geo.area(q) > R.w * R.h * .955) q = Geo.rect(R.w, R.h, R.x0, R.y0); return { pts: q, m2: Geo.area(q) / k / k, v: n / sets.length };
    });
  },
  /** Тонкие линии: темнее того, что вокруг них с обеих сторон. На цветном полу просто тёмных точек мало. */
  fine: (m, k) => { const { w, h, c } = m, N = w * h, L = new Float32Array(N), F = new Uint8Array(N), d = Math.max(3, Math.round(.09 * k)); for (let i = 0; i < N; i++) L[i] = Math.min(c[i * 4], c[i * 4 + 1], c[i * 4 + 2]); const at = 9; for (let y = d; y < h - d; y++) for (let x = d; x < w - d; x++) { const i = y * w + x; if (L[i] < Math.min(L[i - d], L[i + d]) - at || L[i] < Math.min(L[i - d * w], L[i + d * w]) - at) F[i] = 1; } return F; },
  /** Цветной план: скриншот программы, снимок экрана, стены любого цвета. Пробуем много раз с разной строгостью и берём то, что повторяется. */
  TRY: [[22, 30, 99], [22, 38, 12.3], [27, 30, 12.3], [27, 38, 99]],
  * photoG(im, k0, o = {}) {
    if (!im.d) return null; const line = (l, f) => l.map(v => v / f), prep = (k, mul = 1) => { const f = k0 * mul / k, m = Rec.small(im.d, f); return { k, f, m, F: Rec.fine(m, k), o: { add: (o.add || []).map(l => line(l, f)), del: (o.del || []).map(l => line(l, f)) } }; };
    const q = prep(o.raw ? o.pp[0][0] : 66), sum_ = r => sum(r.rooms, x => x.m2); let best = null; if (o.tone) { const d = t => Math.abs(t.r - o.tone.r) + Math.abs(t.g - o.tone.g) + Math.abs(t.b - o.tone.b), t = Rec.tones(q.m, q.k).sort((a, b) => d(a) - d(b))[0]; if (t && d(t) < 48) best = { s: 9, t }; } if (!best) for (const t of Rec.tones(q.m, q.k)) { if (Math.min(t.r, t.g, t.b) > 225) continue; const s = Math.max(...[24, 30].map(dn => sum_(Rec.build(q.m.w, q.m.h, q.k, Rec.toneWalls(q.m, q.k, t, 24, dn + 4), q.F, q.o, .05, 0)))); if (!best || s > best.s) best = { s, t }; }
    if (!best || best.s < 4) return null; const sets = [], gaps = [], T0 = Date.now(); let W = null;
    for (const p of (o.pp || [[66, 1], [66, .78]]).map(a => a[1] === 1 && a[0] === q.k ? q : prep(...a))) for (const [up, dn, sd] of o.try ? o.try.map(i => Rec.TRY[i]) : Rec.TRY) { if (sets.length >= 20 && Date.now() - T0 > 25000) break; yield sets.length / 32; const w0 = Rec.toneWalls(p.m, p.k, best.t, up, dn, 16, .5, .05, sd); const mem = {}; for (const [te, tw] of [[.05, 0], [.05, 1], [.07, 1], [.07, 0]]) { const r = Rec.build(p.m.w, p.m.h, p.k, w0.slice(), p.F, p.o, te, tw, mem); sets.push(r.rooms.map(x => ({ m2: x.m2, pts: x.pts.map(e => P(e.x * p.f, e.y * p.f)) }))); r.gaps.forEach(g => gaps.push({ ...g, x: g.x * p.f, y: g.y * p.f, l: g.l * p.f, t: g.t * p.f, n: sets.length })); } if (!W) W = { p, w: w0 }; }
    const chosen = Rec.agree(sets, k0); if (o.raw) return { rooms: chosen.map(g => ({ pts: g.r.pts, v: g.v / sets.length })), tone: best.t }; const rooms = Rec.blend(chosen, sets, im, k0), G = []; for (const g of gaps) { if (g.l < .5 * k0 || g.t < .055 * k0) continue; const s = G.find(e => e.vert === g.vert && hyp(e.x - g.x, e.y - g.y) < .25 * k0 && Math.abs(e.l - g.l) < .35 * k0); if (s) { s.N.add(g.n); s.line = s.line || g.line; } else G.push({ ...g, N: new Set([g.n]) }); }
    const big = new Uint8Array(im.w * im.h); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) big[y * im.w + x] = W.w[Math.min(W.p.m.h - 1, (y / W.p.f) | 0) * W.p.m.w + Math.min(W.p.m.w - 1, (x / W.p.f) | 0)];
    return { rooms, gaps: G.filter(g => g.N.size > sets.length * .4).sort((a, b) => b.N.size - a.N.size), W: big, fill: true, tone: best.t, sum: sum(rooms, x => x.m2) };
  },
  /** Перекос снимка: на сколько завалены вертикали и горизонтали в разных местах. Возвращает [a, b, c, d]: наклон вертикалей a + b·u, горизонталей c + d·v; u, v от −1 до 1. */
  lean(m) {
    const { w, h, c } = m, V = [], G = [], L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = (c[i * 4] + c[i * 4 + 1] + c[i * 4 + 2]) / 3;
    for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x++) { const i = y * w + x, d = Math.abs(L[i + 1] - L[i - 1]); if (d > 24 && d >= Math.abs(L[i] - L[i - 2]) && d > Math.abs(L[i + 2] - L[i])) V.push([x, y]); }
    for (let x = 2; x < w - 2; x += 2) for (let y = 2; y < h - 2; y++) { const i = y * w + x, d = Math.abs(L[i + w] - L[i - w]); if (d > 24 && d >= Math.abs(L[i] - L[i - 2 * w]) && d > Math.abs(L[i + 2 * w] - L[i])) G.push([y, x]); }
    const fit = (Q, n, l) => { const H_ = new Float32Array(n + 200), sc = (a, b) => { H_.fill(0); for (const [p, q] of Q) { const s = (p - (a + b * (p / n * 2 - 1)) * (q - l / 2)) + 100, i = s | 0; if (i >= 0 && i < n + 199) { H_[i] += 1 - (s - i); H_[i + 1] += s - i; } } let t = 0; for (const v of H_) t += v * v; return t; };
      let best = [sc(0, 0) * 1.02, 0, 0]; for (const [st, r, r2] of [[.006, .06, .036], [.002, .006, .006], [.0007, .002, .002]]) { const [, a0, b0] = best; for (let a = -r; a <= r + 1e-9; a += st) for (let b = -r2; b <= r2 + 1e-9; b += st) { const s = sc(a0 + a, b0 + b); if (s > best[0]) best = [s, a0 + a, b0 + b]; } } return best.slice(1); };
    return [...fit(V, w, h), ...fit(G, h, w)];
  },
  /** Выпрямить: d — ImageData, L — перекос из lean. */
  unlean(d, L) {
    const { width: w, height: h, data: a } = d, o = new Uint8ClampedArray(w * h * 4), [A_, B_, C_, D_] = L;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = clamp(x + (A_ + B_ * (x / w * 2 - 1)) * (y - h / 2), 0, w - 1.01), Y = clamp(y + (C_ + D_ * (y / h * 2 - 1)) * (x - w / 2), 0, h - 1.01), i = X | 0, j = Y | 0, u = X - i, v = Y - j, p = (j * w + i) * 4, q = p + w * 4, t = (y * w + x) * 4; for (let e = 0; e < 3; e++) o[t + e] = (a[p + e] * (1 - u) + a[p + 4 + e] * u) * (1 - v) + (a[q + e] * (1 - u) + a[q + 4 + e] * u) * v; o[t + 3] = 255; }
    return { width: w, height: h, data: o };
  },

  /** Размеров на плане нет: примерный масштаб, при котором комнат находится больше всего. */
  * guessG(im, K = 44) {
    const L = Math.max(im.w, im.h), S_ = im.w * im.h; let best = null; const take = (rooms, k) => { const s = sum(rooms, r => Geo.area(r.pts) * (r.v || 1)) / S_ * Math.min(1, .4 + rooms.length * .15); const y = !best || s > best.s; if (y) best = { s, k }; return y; };
    const step = [10.8, 12.96, 15.55, 22.4, 9, 18.66, 7.5, 26.9], T0 = Date.now(); let tone = null; // цвет стен выбираем на первых шагах, дальше берём ближайший к нему
    for (let i = 0; i < step.length; i++) { if (i > 4 && best && Date.now() - T0 > 25000) break; yield i / step.length; const k = L / step[i]; if (i < 3 || !tone) take(Rec.rooms(im, k, {}).rooms, k); const r = Rec.photo(im, k, { pp: [[K, 1]], try: [0, 2], raw: true, tone: i > 2 ? tone : null }); if (r && take(r.rooms, k)) tone = r.tone; } // цветной план: прежний поиск на нём ничего не добавляет
    return best && best.s > .05 ? best.k : L / 12.5;
  },
  /** Мастер дочертил или стёр стену на цветном плане: делим и соединяем уже найденные комнаты, заново план не ищем. */
  redo(im, k, o) {
    const f = Math.max(1, k / 60), w = Math.ceil(im.w / f), h = Math.ceil(im.h / f), K = k / f, M = new Uint8Array(w * h), old = o.base;
    const fill = r => { const b = Geo.bounds(r.pts); for (let y = Math.max(1, Math.floor(b.y0 / f)); y < Math.min(h - 1, (b.y0 + b.h) / f); y++) for (let x = Math.max(1, Math.floor(b.x0 / f)); x < Math.min(w - 1, (b.x0 + b.w) / f); x++) if (Geo.inside(r.pts, P((x + .5) * f, (y + .5) * f))) M[y * w + x] = 1; }; old.rooms.forEach(fill);
    const put = (l, v, t, e = 0) => { let [a, b, c, d] = l.map(q => q / f); const n0 = hyp(c - a, d - b) || 1, ux = (c - a) / n0 * e, uy = (d - b) / n0 * e; a -= ux; b -= uy; c += ux; d += uy; const n = Math.ceil(hyp(c - a, d - b)) || 1; for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; for (let j = Math.max(1, Math.round(y - t)); j <= Math.min(h - 2, y + t); j++) for (let g = Math.max(1, Math.round(x - t)); g <= Math.min(w - 2, x + t); g++) M[j * w + g] = v; } };
    for (const l of o.del || []) put(l, 1, .16 * K); for (const l of o.add || []) put(l, 0, .05 * K, .25 * K);
    // щель между новой стеной и старой не соединяет комнаты: сужаем, делим, расширяем обратно
    const t = Math.max(1, Math.round(.11 * K)), slim = (A_, n, m, sa, sb) => { const B_ = new Uint8Array(w * h); for (let a = 0; a < n; a++) { let run = 0; for (let b = 0; b <= m; b++) if (b < m && A_[a * sa + b * sb]) run++; else { for (let j = b - run + t; j < b - t; j++) B_[a * sa + j * sb] = 1; run = 0; } } return B_; }, c = Rec.comps(slim(slim(M, h, w, w, 1), w, h, 1, w), w, h), id = c.id; let edge = []; for (let i = 0; i < w * h; i++) if (id[i]) edge.push(i);
    for (let n = 0; n < t * 2 + 1; n++) { const next = []; for (const i of edge) for (const j of [i - 1, i + 1, i - w, i + w]) if (M[j] && !id[j]) { id[j] = id[i]; next.push(j); } edge = next; } for (const r of c.out) { r.area = 0; r.x0 = w; r.y0 = h; r.x1 = r.y1 = 0; } for (let i = 0; i < w * h; i++) if (id[i]) { const r = c.out[id[i] - 1], x = i % w, y = (i / w) | 0; r.area++; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y); }
    const rooms = []; for (const r of c.out) { if (r.area < K * K * .8) continue; const pts = Rec.outline(c.id, r, w, K); if (pts) { const q = pts.map(e => P(e.x * f, e.y * f)); rooms.push({ pts: q, m2: Geo.area(q) / k / k }); } } return { ...old, rooms, sum: sum(rooms, x => x.m2) };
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
