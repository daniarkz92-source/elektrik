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
  walls(im, k, thr, min = .45, one, swing) {
    const { w, h, g, q } = im, N = w * h, B = new Uint8Array(N), F = new Uint8Array(N), W = new Uint8Array(N); for (let i = 0; i < N; i++) { B[i] = g[i] < thr ? 1 : 0; F[i] = g[i] < 224 ? 1 : 0; } // F — бледные линии: на снимке окна видны еле-еле
    const L = Math.round(min * k), H = Rec.runs(B, w, h, L, false), V = Rec.runs(B, w, h, L, true), D = swing ? Rec.doors(H, V, F, w, h, k) : []; if (one) { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (H[i] || V[i]) W[i] = W[i - 1] = W[i + 1] = W[i - w] = W[i + w] = 1; } return { W, B, F, D, fill: false }; } // стена — любая длинная линия: чертёж тонкими линиями, где простенки у дверей короткие
    const t0 = Math.max(3, .05 * k), t1 = .55 * k, vote = new Map(); let all = 0;
    const poll = (R, vert) => { // каким цветом закрашены полосы толщиной со стену
      const n = vert ? h : w, m = vert ? w : h, sa = vert ? w : 1, sb = vert ? 1 : w; for (let a = 0; a < n; a += 2) { let last = -1, run = -1; for (let b = 0; b < m; b++) if (R[a * sa + b * sb]) { const d = b - last; if (last >= 0 && d === 1) { if (run < 0) run = last; } else { const l = last - run; if (run >= 0 && l > t0 && l <= t1) { all += l; const c = q[a * sa + (run + (l >> 1)) * sb]; if (!Rec.light(c)) vote.set(c, (vote.get(c) || 0) + l); } run = -1; } if (last >= 0 && d > t0 && d <= t1) { all += d; const c = q[a * sa + (last + (d >> 1)) * sb]; let s = 0; for (let x = last + 3; x < b - 2; x++) if (Rec.near(q[a * sa + x * sb], c)) s++; if (!Rec.light(c) && s >= (d - 5) * .7) vote.set(c, (vote.get(c) || 0) + d); } last = b; } }
    }; poll(H, false); poll(V, true);
    let solid = 0; const cols = []; for (const [c, v] of vote) if (v > all * .04) { cols.push(c); solid += v; }
    if (solid > all * .3 && cols.length) {
      const K = new Uint8Array(N); for (let i = 0; i < N; i++) for (const c of cols) if (Rec.near(q[i], c)) { K[i] = 1; break; } const t = Math.max(4, t0), X = Rec.runs(K, w, h, t, true), Y = Rec.runs(K, w, h, t, false); for (let i = 0; i < N; i++) W[i] = X[i] && Y[i] ? 1 : 0;
      for (let r = 0; r < 3; r++) { const P_ = W.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!P_[i] && B[i] && (P_[i - 1] || P_[i + 1] || P_[i - w] || P_[i + w])) W[i] = 1; } } // обводка вокруг заливки
      return { W, B, F, D, fill: true };
    }
    const band = (R, vert) => { const n = vert ? h : w, m = vert ? w : h, sa = vert ? w : 1, sb = vert ? 1 : w, T = new Uint8Array(N); for (let a = 0; a < n; a++) { let last = -1; for (let b = 0; b < m; b++) if (R[a * sa + b * sb]) { if (last >= 0) { const d = b - last; if (d >= 1 && d <= t1) { let ink = 0; for (let x = last + 1; x < b; x++) ink += B[a * sa + x * sb]; if (d === 1 || ink <= d * .25 || ink >= d * .75) for (let x = last; x <= b; x++) T[a * sa + x * sb] = 1; } } last = b; } } const Y = Rec.runs(Rec.runs(T, w, h, Math.max(6, .25 * k), vert), w, h, t0, !vert); for (let i = 0; i < N; i++) if (Y[i]) W[i] = 1; };
    band(H, false); band(V, true); return { W, B, F, D, fill: false };
  },
  /** Двери по дуге: тонкая створка и четверть круга от её конца. Створку из H и V убираем: это не стена. Возвращает проёмы: [петля, другой край]. */
  doors(H, V, F, w, h, k) {
    const out = []; for (const vert of [false, true]) { const R = vert ? V : H, c = Rec.comps(R, w, h); for (const o of c.out) {
      const l = (vert ? o.y1 - o.y0 : o.x1 - o.x0) + 1, t = (vert ? o.x1 - o.x0 : o.y1 - o.y0) + 1; if (l < .5 * k || l > 1.6 * k || t > .09 * k + 1) continue; const m = vert ? (o.x0 + o.x1) / 2 : (o.y0 + o.y1) / 2, a = vert ? o.y0 : o.x0, b = vert ? o.y1 : o.x1; let best = null;
      for (const [q0, d] of [[a, -1], [b, 1]]) for (const e of [1, -1]) for (let r = l; r > Math.max(.5 * k, l - .45 * k); r -= 1.5) { const q = q0 - d * r; let n = 0; for (let i = 0; i < 20; i++) { const u = (.12 + .76 * i / 19) * Math.PI / 2, f = d * Math.cos(u), g = e * Math.sin(u); let ok = false; for (let z = -2; z <= 2 && !ok; z++) { const x = Math.round((vert ? m + g * (r + z) : q + f * (r + z))), y = Math.round(vert ? q + f * (r + z) : m + g * (r + z)); ok = x >= 0 && y >= 0 && x < w && y < h && F[y * w + x] > 0; } n += ok; } if (n > 16 && (!best || n > best.n)) best = { n, q, e, r, d }; }
      if (!best) continue; const { q, e, r, d } = best; out.push(vert ? [m, q, m + e * r, q] : [q, m, q, m + e * r]); for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (c.id[y * w + x] === o.n && ((vert ? y : x) - q) * d > 1) R[y * w + x] = 0;
    } } return out;
  },
  /** Закрыть проёмы между стенами: до G всегда, до G2 — если вдоль проёма идёт линия (окно). out собирает закрытые места. */
  close(W, w, h, G, T, B, G2, out, eq) {
    const C = W.slice(); for (const vert of [false, true]) {
      const n = vert ? w : h, m = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1;
      if (eq) { // проём — это строки с одинаковыми краями (eq — на сколько точек край гуляет): окно не склеивается с комнатой за ним
        const R = []; let prev = []; for (let a = 0; a < n; a++) { const now = []; let last = -1; for (let b = 0; b < m; b++) if (W[a * sa + b * sb]) { if (last >= 0 && b - last > 1 && b - last <= G2) { const s = last + 1, e = b - 1, p = prev.find(p => Math.abs(p[1] - s) <= eq && Math.abs(p[2] - e) <= eq), g = p ? p[3] : []; if (!p) R.push(g); const q = [a, s, e, g]; g.push(q); now.push(q); } last = b; } prev = now; }
        for (const g of R) { if (g.length > T) continue; const l = g[g.length >> 1][2] - g[g.length >> 1][1] + 1; let line = 0; for (const [a, s, e] of g) { let q = 0; for (let b = s; b <= e; b++) q += B[a * sa + b * sb]; if (q > (e - s + 1) * .82) line++; } if (l > G && !line) continue; const a = (g[0][0] + g[g.length - 1][0] + 1) / 2, b = (g[g.length >> 1][1] + g[g.length >> 1][2] + 1) / 2; if (out) out.push({ x: vert ? a : b, y: vert ? b : a, l, t: g.length, vert, line: line > 0 }); for (const [a, s, e] of g) for (let b = s; b <= e; b++) C[a * sa + b * sb] = 1; } continue;
      }
      const F = new Uint8Array(w * h); for (let a = 0; a < n; a++) { let last = -1; for (let b = 0; b < m; b++) if (W[a * sa + b * sb]) { if (last >= 0 && b - last > 1 && b - last <= G2) for (let x = last + 1; x < b; x++) F[a * sa + x * sb] = 1; last = b; } }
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
  /** Способы искать стены, когда есть надписи: min — самый короткий отрезок стены, thick — самая толстая стена, gap — самая широкая дверь, isle — оставлять простенки, one — стеной считать любую длинную линию. */
  WAYS: [{ min: .45, thick: .6 }, { min: .45, thick: .36, gap: 1.05 }, { min: .45, thick: .36, gap: 1.05, isle: 1 }, { min: .25, thick: .6 }, { min: .25, thick: .36, gap: 1.05 }, { min: .16, thick: .36, gap: 1.05, one: 1 }],
  * roomsG(im, k, o = {}) {
    if (o.base) return Rec.redo(im, k, o); if (o.signs) { // подписи: собираем комнаты всеми способами, каждая сверится со своей подписью
      const way = (thr, v) => Object.assign(Rec.tryRooms(im, k, thr, { ...o, ...v }), { one: v.one }), T = []; for (const thr of [140, 205]) { yield T.length * .03; T.push(way(thr, Rec.WAYS[0])); }
      const more = T.flatMap(t => Rec.WAYS.slice(1).filter(v => v.min < .4 ? !t.fill : !v.isle || t.fill).map(v => () => way(t.thr, v))); if (!T.some(t => t.rooms.some(r => Rec.match(r.pts, k, o.signs) > .8))) return yield* Rec.photoG(im, k, { ...o, T, later: more }); // стены видны только по цвету: остальное пробуем, если по цвету нашлось не всё
      for (const f of more) { yield T.length * .015; T.push(f()); } return yield* Rec.photoG(im, k, { ...o, T }); }
    let best = null; for (const thr of o.thr ? [o.thr] : [140, 205]) { const r = Rec.tryRooms(im, k, thr, o); r.sum = sum(r.rooms, x => x.m2); if (!best || r.sum > best.sum * 1.08) best = r; if (best.fill) break; } if (o.photo) { const r = yield* Rec.photoG(im, k, o); if (r && (r.sum > best.sum * 1.15 && r.rooms.length >= best.rooms.length * .7 || r.sum > best.sum * 1.8 || r.rooms.length > best.rooms.length && r.sum > best.sum * .9)) return r; } return best;
  },
  tryRooms(im, k, thr, o) {
    const { w, h } = im, { W, F, fill, D } = o.vec ? { ...o.vec, W: o.vec.W.slice(), D: [] } : Rec.walls(im, k, thr, o.min, o.one, !!o.signs), c0 = Rec.comps(W, w, h), big = c0.out.reduce((m, x) => Math.max(m, x.area), 0), keep = new Set(c0.out.filter(x => { const a = x.x1 - x.x0 + 1, b = x.y1 - x.y0 + 1; return Math.max(a, b) > k || x.area > big * .2 || o.isle && Math.min(a, b) > .1 * k && x.area > a * b * .85; }).map(x => x.n)); // мелкие островки — мебель и рамки, не стены; isle — простенки между окном и дверью оставляем
    for (let i = 0; i < w * h; i++) if (W[i] && !keep.has(c0.id[i])) W[i] = 0;
    const put = (l, v, t) => { const [a, b, c, d] = l, n = Math.max(1, Math.ceil(hyp(c - a, d - b))); for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; for (let j = Math.max(0, Math.round(y - t)); j <= Math.min(h - 1, y + t); j++) for (let e = Math.max(0, Math.round(x - t)); e <= Math.min(w - 1, x + t); e++) W[j * w + e] = v; } };
    for (const l of o.del || []) put(l, 0, .16 * k); const E = Rec.close(W, w, h, .55 * k, .55 * k, F, .55 * k); W.set(E); // углы и мелкие разрывы
    for (const l of o.add || []) put(l, 1, .05 * k); for (const l of D) put(l, 1, 1);
    const gaps = [], G = (o.gap || 1.35) * k, tk = (o.thick || .6) * k, eq = o.signs ? Math.max(2, .04 * k) : 0, C1 = Rec.close(W, w, h, G, tk, F, G, gaps, eq), C = Rec.close(C1, w, h, 0, tk, F, 2.8 * k, gaps, eq), free = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) free[i] = C[i] ? 0 : 1;
    const c = Rec.comps(free, w, h), rooms = []; for (const r of c.out) { if (r.area < k * k || r.x0 <= 0 || r.y0 <= 0 || r.x1 >= w - 1 || r.y1 >= h - 1) continue; const pts = Rec.outline(c.id, r, w, k); if (pts && Geo.area(pts) > k * k && Geo.bounds(pts).w > .65 * k && Geo.bounds(pts).h > .65 * k) rooms.push({ pts, m2: Geo.area(pts) / k / k }); }
    return { rooms, gaps: gaps.filter(g => g.l > .5 * k && g.t > Math.max(3, .055 * k)), W, fill, thr };
  },
  /** Контур комнаты с прямыми углами: собираем длинные вертикальные и горизонтальные края и закрашиваем клетки между ними. */
  outline(id, r, w, k, one) { // one: две линии ближе 14 см всегда считать одной, иначе тонкий выступ режет комнату пополам
    const bw = r.x1 - r.x0 + 1, bh = r.y1 - r.y0 + 1, on = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && id[(y + r.y0) * w + x + r.x0] === r.n ? 1 : 0, X = new Float32Array(bw + 1), Y = new Float32Array(bh + 1);
    for (let y = 0; y < bh; y++) for (let x = 0; x <= bw; x++) if (on(x - 1, y) !== on(x, y)) X[x]++; for (let x = 0; x < bw; x++) for (let y = 0; y <= bh; y++) if (on(x, y - 1) !== on(x, y)) Y[y]++;
    const lines = (H, n) => { const d = Math.max(1, Math.round(.05 * k)), S_ = [], used = new Uint8Array(n + 1), out = []; for (let i = 0; i <= n; i++) { let s = 0, m = 0; for (let j = Math.max(0, i - d); j <= Math.min(n, i + d); j++) { s += H[j]; m += H[j] * j; } if (s > .3 * k) S_.push([s, m / s, i]); } S_.sort((a, b) => b[0] - a[0]); const far = Math.round(.14 * k); for (const [, m, i] of S_) { if (used[i] || one && used[Math.round(m)]) continue; out.push(m); for (let j = Math.max(0, Math.round(m) - far); j <= Math.min(n, Math.round(m) + far); j++) used[j] = 1; } for (const e of [0, n]) if (!out.some(v => Math.abs(v - e) < far * 2)) out.push(e); return out.sort((a, b) => a - b); };
    const xs = lines(X, bw), ys = lines(Y, bh), nx = xs.length - 1, ny = ys.length - 1; if (nx < 1 || ny < 1) return null; const M = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; const st = Math.max(1, Math.floor(Math.min(xs[i + 1] - xs[i], ys[j + 1] - ys[j]) / 24)); for (let y = Math.round(ys[j]); y < ys[j + 1]; y += st) for (let x = Math.round(xs[i]); x < xs[i + 1]; x += st) { s += on(x, y); n++; } M[j * nx + i] = n && s / n > .5 ? 1 : 0; }
    const cc = Rec.comps(M, nx, ny); if (!cc.out.length) return null; const n0 = cc.out.reduce((a, b) => b.area > a.area ? b : a).n, at = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && cc.id[j * nx + i] === n0, next = new Map(), add = (a, b) => { const q = a.join(); if (next.has(q)) next.get(q).push(b); else next.set(q, [b]); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (at(i, j)) { if (!at(i, j - 1)) add([i, j], [i + 1, j]); if (!at(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); if (!at(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!at(i - 1, j)) add([i, j + 1], [i, j]); }
    let best = null; for (const s of [...next.keys()]) while (next.get(s)?.length) { const L = [s.split(',').map(Number)]; let a = L[0], d = null, g = 0; while (g++ < 9999) { const o = next.get(a.join()); if (!o || !o.length) break; let e = 0; if (d && o.length > 1) e = Math.max(0, o.findIndex(b => (b[0] - a[0]) === -d[1] && (b[1] - a[1]) === d[0])); const b = o.splice(e, 1)[0]; d = [b[0] - a[0], b[1] - a[1]]; if (b[0] === L[0][0] && b[1] === L[0][1]) break; L.push(b); a = b; } const P_ = L.filter((q, i) => { const u = L[(i - 1 + L.length) % L.length], v = L[(i + 1) % L.length]; return (q[0] - u[0]) * (v[1] - q[1]) !== (q[1] - u[1]) * (v[0] - q[0]); }).map(([i, j]) => P(xs[i] + r.x0, ys[j] + r.y0)); if (P_.length > 3 && (!best || Math.abs(Geo.area(P_)) > Math.abs(Geo.area(best)))) best = P_; }
    return best;
  },
  /** Двери и окна: закрытые места раздаём стенам комнат. rooms — многоугольники в метрах, gaps — тоже в метрах. Если названия комнат прочитаны (name), проверяем по смыслу, а потерянную дверь ищем среди сомнительных мест (weak). */
  opens(rooms, gaps, weak = []) {
    const out = [], named = rooms.some(r => r.name), nm = n => rooms[n]?.name, gate = o => o.kind !== 'win', has = (o, n) => o.n === n || o.m === n, by = (o, n) => nm(o.n === n ? o.m : o.n);
    const put = (g, L) => {
      const S_ = []; rooms.forEach((r, n) => r.pts.forEach((_, i) => { const F = Geo.frame(r.pts, i); if ((Math.abs(F.dy) > .7) !== g.vert) return; const u = (g.x - F.a.x) * F.dx + (g.y - F.a.y) * F.dy, d = (g.x - F.a.x) * F.nx + (g.y - F.a.y) * F.ny; if (u < g.l * .3 || u > F.len - g.l * .3 || Math.abs(d) > .4 || d > .12) return; S_.push({ n, i, u, d: Math.abs(d), len: F.len }); }));
      if (!S_.length) return; S_.sort((a, b) => a.d - b.d); const a = S_[0], m = S_.find(x => x.n !== a.n)?.n, kin = m => { const in_ = m != null && nm(a.n) && nm(m) && nm(a.n) !== 'balcony' && nm(m) !== 'balcony'; return m != null ? g.line && g.l > 1.15 && !in_ ? 'win' : g.l > 1.15 ? 'pass' : 'door' : g.l > 1.15 || g.line && nm(a.n) !== 'hall' ? 'win' : 'door'; }, wd = Math.min(g.l, a.len - .06); if (wd < .5) return; // между комнатами окна не бывает, а узкий проём прихожей наружу — входная дверь
      const u = clamp(a.u, wd / 2 + .02, a.len - wd / 2 - .02); if (L.some(o => o.n === a.n && o.i === a.i && Math.abs(o.u - u) < (o.w + wd) / 2)) return;
      if (named) { const q = L.find(o => o.g.vert === g.vert && o.n !== a.n && Math.abs(g.vert ? o.g.x - g.x : o.g.y - g.y) < .5 && (o.g.l + g.l) / 2 - Math.abs(g.vert ? o.g.y - g.y : o.g.x - g.x) > .5 * Math.min(o.g.l, g.l)); if (q) { if (q.m == null) { q.m = a.n; q.kind = q.kin(a.n); } return; } } // та же дверь с другой стороны толстой стены
      L.push({ n: a.n, i: a.i, u, w: wd, kind: kin(m), m, g, kin });
    };
    for (const g of gaps) put(g, out);
    if (named) {
      const wet = n => ['wc', 'bath', 'store', 'balcony'].includes(nm(n)), halls = rooms.filter(r => r.name === 'hall').length, spare = []; for (const g of weak) { const L = []; put(g, L); if (L[0] && gate(L[0]) && L[0].w >= .55 && !out.some(o => o.g.vert === g.vert && hyp(o.g.x - g.x, o.g.y - g.y) < .5)) spare.push(L[0]); }
      const pick = n => { const L = spare.filter(o => nm(n) === 'hall' ? o.n === n && o.m == null : has(o, n) && o.m != null && !wet(o.n === n ? o.m : o.n) && (!wet(n) || by(o, n) === 'hall' || !halls)); return L.find(o => by(o, n) === 'hall') || L[0]; };
      rooms.forEach((r, n) => { if (!wet(n)) return; const D = out.filter(o => gate(o) && has(o, n)); if (D.length < 2) return; const best = D.find(o => by(o, n) === 'hall') || D.find(o => o.m != null) || D[0]; for (const o of D) { const z = o.n === n ? o.m : o.n; if (o !== best && !(z != null && !out.some(q => q !== o && gate(q) && has(q, z)) && !pick(z))) out.splice(out.indexOf(o), 1); } }); // у санузла, кладовой и балкона дверь одна, у санузла скорее в прихожую; вторую оставляем, если иначе в соседнюю комнату не попасть
      rooms.forEach((r, n) => { if (r.name === 'hall' ? halls > 1 || out.some(o => gate(o) && o.n === n && o.m == null) : out.some(o => gate(o) && has(o, n))) return; const o = pick(n); if (o && !out.includes(o)) out.push(o); }); // комнаты без двери не бывает
    }
    return out.map(({ n, i, u, w, kind }) => ({ n, i, u, w, kind }));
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
  open: (M, w, h, t, fill = .85) => {
    const W = w + 1, S = new Int32Array(W * (h + 1)), O = new Uint8Array(w * h), A = new Uint8Array(w * h), need = t * t * fill, add = M => { for (let y = 0, i = 0; y < h; y++) for (let x = 0, s = 0, o = (y + 1) * W + 1; x < w; x++, i++, o++) { s += M[i]; S[o] = S[o - W] + s; } }; add(M);
    for (let y = 0; y + t <= h; y++) for (let x = 0, a = y * W, b = (y + t) * W; x + t <= w; x++) if (S[b + x + t] - S[a + x + t] - S[b + x] + S[a + x] >= need) A[y * w + x] = 1; add(A);
    for (let y = 0, i = 0; y < h; y++) { const a = Math.max(0, y - t + 1) * W, b = (y + 1) * W; for (let x = 0; x < w; x++, i++) if (M[i]) { const c = Math.max(0, x - t + 1); if (S[b + x + 1] - S[a + x + 1] - S[b + c] + S[a + c]) O[i] = 1; } } return O;
  },
  /** Стены цвета t. up, dn — насколько светлее и темнее бывают стены, chr — насколько уходит оттенок. */
  toneWalls: (m, k, t, up = 24, dn = 34, chr = 16, thick = .5, tm = .05, sdm = 12.3) => {
    const { w, h, c } = m, N = w * h, K = new Uint8Array(N), W = new Uint8Array(N), Lt = (t.r + t.g + t.b) / 3, cr = t.r - Lt, cb = t.b - Lt;
    for (let i = 0, o = 0; i < N; i++, o += 4) { const R = c[o], B = c[o + 2], L = (R + c[o + 1] + B) / 3; if (L - Lt <= up && Lt - L <= dn && Math.abs(R - L - cr) <= chr && Math.abs(B - L - cb) <= chr) K[i] = 1; }
    const len = (K, vert) => { const R = new Uint16Array(N); if (vert) { for (let i = 0; i < N; i++) if (K[i]) R[i] = i < w ? 1 : R[i - w] + 1; for (let i = N - w - 1; i >= 0; i--) if (R[i] && R[i + w]) R[i] = R[i + w]; } else for (let y = 0, i = 0; y < h; y++) { let s = i; for (const e = i + w; i <= e; i++) if (i === e || !K[i]) { if (i > s) R.fill(i - s, s, i); s = i + 1; } i--; } return R; }, t0 = Math.max(3, tm * k);
    const Z = new Uint8Array(N); for (let i = 0; i < N; i++) Z[i] = 1 - K[i]; const q = Rec.comps(Z, w, h), K2 = K.slice(); for (const o of q.out) if (o.y1 - o.y0 < .35 * k && o.x1 - o.x0 < 2 * k) for (let y = o.y0; y <= o.y1; y++) for (let i = y * w + o.x0, e = i + o.x1 - o.x0; i <= e; i++) if (q.id[i] === o.n) K2[i] = 1; // надпись поверх мебели не делит её на полосы
    const O = Rec.open(K2, w, h, Math.round(thick * k)), B = Rec.comps(O, w, h), per = new Int32Array(B.out.length + 1), wal = new Int32Array(B.out.length + 1), D = 4; // толстые пятна: шахта с трёх сторон срослась со стенами, мебель нет
    for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) { const i = y * w + x, n = B.id[i]; if (!n) continue; for (let g = 0; g < 4; g++) { const v = g === 0 ? 1 : g === 1 ? -1 : g === 2 ? w : -w; if (B.id[i + v] !== n) { per[n]++; if (K[i + v * D]) wal[n]++; } } }
    const V = B.out.map(() => [0, 0, 0]); V.unshift(0); for (let i = 0; i < N; i++) if (B.id[i] && K[i]) { const v = V[B.id[i]], L = (c[i * 4] + c[i * 4 + 1] + c[i * 4 + 2]) / 3; v[0]++; v[1] += L; v[2] += L * L; } const sd = n => { const v = V[n]; return Math.sqrt(Math.max(0, v[2] / v[0] - (v[1] / v[0]) ** 2)); };
    const bad = B.out.filter(o => wal[o.n] < per[o.n] * .36 || sd(o.n) > sdm);
    const K0 = K.slice(); for (const o of bad) for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (B.id[y * w + x] === o.n) { const a = Math.max(0, x - 2); while (x < o.x1 && B.id[y * w + x + 1] === o.n) x++; const b = Math.min(w - 1, x + 2) + 1; for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++) K.fill(0, j * w + a, j * w + b); }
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
  /** Подписи внутри контура, без длин стен: голое число вплотную к стене, равное её длине, — не площадь. Если в комнате есть название, числу верим. */
  inner(pts, k, signs) {
    const I = signs.filter(s => Geo.inside(pts, s)); if (!I.length || I.some(s => s.name) || !I.some(s => s.num > .4)) return I; const a = Geo.area(pts) / k / k, n = pts.length;
    return I.filter(s => !(s.num > .4 && s.m2 == null && s.per == null && (s.side || Math.abs(Math.log(a / s.num)) > .05) && pts.some((p, i) => { const q = pts[(i + 1) % n]; return Math.abs(p.y - q.y) < .1 * k && Math.abs(Math.abs(p.x - q.x) / k / s.num - 1) < (s.side ? .15 : .035) && s.x > Math.min(p.x, q.x) && s.x < Math.max(p.x, q.x) && Math.min(Math.abs(s.y0 - p.y), Math.abs(s.y1 - p.y)) < .22 * k; })));
  },
  /** Все надписи одной комнаты → одна: название в середине, площадь в углу, а длины вдоль стен отбрасываем. null — тут, похоже, несколько комнат. */
  one(pts, I, k) {
    if (I.length < 2) return I[0] || null; const nm = I.filter(s => s.name), val = I.filter(s => s.m2 > .4 || s.per > 2 || s.num > .4), own = I.filter(s => s.own), ex = own.length === 1 ? own : val.filter(s => s.m2 > .4 || s.per > 2); if (nm.length > 1 || ex.length > 1) return null; let v = ex[0] || val[0]; // own: площадь вписал мастер, она главнее прочитанной
    if (!ex.length && val.length > 1) { const a = Geo.area(pts) / k / k, L = Rec.sides(pts).map(l => l / k); val.sort((p, q) => Math.abs(Math.log(a / p.num)) - Math.abs(Math.log(a / q.num))); v = val[0]; if (Math.abs(Math.log(a / v.num)) > .3 || val.slice(1).some(s => !L.some(l => Math.abs(l / s.num - 1) < .07))) return null; }
    return !v ? nm[0] : !nm.length || nm[0] === v ? v : { ...v, name: nm[0].name, L: [...nm[0].L, ...v.L] };
  },
  /** Длины сторон и размеры всей комнаты: с ними сверяем числа вдоль стен. */
  sides(p) { const B = Geo.bounds(p); return [B.w, B.h, ...p.map((a, i) => { const b = p[(i + 1) % p.length]; return hyp(a.x - b.x, a.y - b.y); })]; },
  /** Навсегда соединить надписи внутри найденных комнат. */
  tidy(signs, rooms, k) { let S = signs, len = 0; for (const r of rooms) { const I = Rec.inner(r.pts, k, S), n = S.length; S = S.filter(s => I.includes(s) || !Geo.inside(r.pts, s)); len += n - S.length; if (I.length < 2) continue; const s = Rec.one(r.pts, I, k); if (s) S = [...S.filter(x => !I.includes(x)), s]; } if (len > 1) for (const s of S) s.side = true; return S; }, // side: на этом плане вдоль стен подписаны их длины
  /** Насколько комната сходится со своей подписью: 1 — площадь та же, 0 — подписи нет, меньше нуля — подписей несколько или площадь другая. */
  match(pts, k, signs) { const q = Rec.fits(pts, k, signs), s = q > .3 && Rec.one(pts, Rec.inner(pts, k, signs), k), e = s && s.wh && Rec.whk(pts, s.wh); return !e ? q : e[1] < .08 && Math.abs(Math.log(e[0] / k)) < .08 ? q + .25 : q - .2; },
  fits(pts, k, signs) {
    const I = Rec.inner(pts, k, signs); if (!I.length) return 0; const s = Rec.one(pts, I, k); if (!s) { const v = I.map(s => Read.area(s)); return v.every(Boolean) && Math.abs(Math.log(Geo.area(pts) / k / k / sum(v))) < .12 ? .4 : -.5; } const a = Geo.area(pts) / k / k, m = Read.area(s, a); if (!m && !(s.per > 2)) return .3;
    const e = Math.max(m ? Math.abs(Math.log(a / m)) : 0, s.per > 2 ? Math.abs(Math.log(Read.perim(pts) / k / s.per)) * (m ? 1 : 2) : 0); return e < .1 ? 1.06 - e * 3 : e < .24 ? .91 - e * 1.5 : e < .36 ? .2 : -.3;
  },
  /** Площадь с плана в точках картинки, если в комнате одна подпись. */
  /** Подписаны длина и ширина комнаты («285×280»): [масштаб, при котором контур такого размера, насколько не сходятся пропорции]. */
  whk(pts, [a, b]) { const B = Geo.bounds(pts), one = (x, y) => [Math.sqrt(B.w / x * B.h / y), Math.abs(Math.log(B.w / x / (B.h / y)))], p = one(a, b), q = one(b, a); return p[1] < q[1] ? p : q; },
  want(p, k, signs) { const s = Rec.one(p, Rec.inner(p, k, signs), k); return s ? Read.area(s, Geo.area(p) / k / k) * k * k : 0; },
  /** Какая часть контура идёт по видимому краю: поперёк стены картинка меняется, а поперёк пустого места нет. */
  edge(im, p, k) {
    let n = 0, ok = 0; const { w, h, g } = im; p.forEach((a, i) => { const F = Geo.frame(p, i), m = Math.max(1, Math.round(F.len / (.1 * k))), was = ok; for (let j = 0; j < m; j++) { const x = a.x + F.dx * F.len * (j + .5) / m, y = a.y + F.dy * F.len * (j + .5) / m; let lo = 255, hi = 0; for (let e = -4; e <= 4; e++) { const X = Math.round(x + F.nx * e * .022 * k), Y = Math.round(y + F.ny * e * .022 * k); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const v = g[Y * w + X]; if (v < lo) lo = v; if (v > hi) hi = v; } n++; if (hi - lo > 26) ok++; } if (F.len > .5 * k && ok - was < m * .15) ok -= m; }); return n ? ok / n : 0; // целая сторона по пустому месту: такой стены нет
  },
  inter(a, b) { const A = Geo.bounds(a.pts), B = Geo.bounds(b.pts), x0 = Math.max(A.x0, B.x0), y0 = Math.max(A.y0, B.y0), x1 = Math.min(A.x0 + A.w, B.x0 + B.w), y1 = Math.min(A.y0 + A.h, B.y0 + B.h); if (x1 <= x0 || y1 <= y0) return 0; let s = 0; const n = 24; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = P(x0 + (i + .5) * (x1 - x0) / n, y0 + (j + .5) * (y1 - y0) / n); if (Geo.inside(a.pts, q) && Geo.inside(b.pts, q)) s++; } return s / n / n * (x1 - x0) * (y1 - y0); },
  /** Из многих попыток берём комнаты, которые получаются чаще всего и не лезут друг на друга. */
  agree(sets, k, ex = 1, signs = null, im = null) {
    const G = []; sets.forEach((rooms, n) => { for (const r of rooms) { r.a = Geo.area(r.pts); let g = null, bi = .84; for (const x of G) { const q = x.L[0]; if (q.a > r.a * 1.3 || r.a > q.a * 1.3) continue; const i = Rec.inter(q, r), u = i / (q.a + r.a - i); if (u > bi) { bi = u; g = x; } } if (g) { g.L.push(r); g.S.add(n); } else G.push({ L: [r], S: new Set([n]) }); } });
    const out = [], same_ = g => g.L.filter(r => r.pts.length === g.L[0].pts.length); for (const g of G) { g.L.sort((a, b) => a.pts.length - b.pts.length || a.a - b.a); const same = same_(g); g.r = same[same.length >> 1]; g.v = g.S.size; } G.sort((a, b) => b.v - a.v);
    // комнаты не лезут друг на друга: из всех наборов берём тот, где больше площади с большим числом голосов
    if (signs) for (const g of G) { let b = -9; for (const r of g.L) { const m = Rec.match(r.pts, k, signs), z = m > .3 && im ? m - .6 * (1 - Rec.edge(im, r.pts, k)) : m, q = z - Math.max(0, r.pts.length - 4) * .025; if (q > b + .02) { b = q; g.q = m; g.z = z; if (m > .3) g.r = r; } } }
    // стены всех цветов сразу ловят и лишнее: клетку на бумаге, тень. Комнату без подписи берём оттуда, только если другие попытки не нашли и подписанных
    const own = signs ? G.filter(g => g.q > .35) : [], base = own.length && own.filter(g => [...g.S].some(i => !sets[i].all)).length >= own.length / 2 ? sets.map((_, i) => i).filter(i => !sets[i].all) : null, votes = g => base ? base.filter(i => g.S.has(i)).length : g.v;
    const slim = p => 2 * Geo.area(p) / Read.perim(p) < .45 * k, L = G.filter(g => g.q > .35 || !(signs && slim(g.r.pts)) && votes(g) >= Math.max(2, (base || sets).length * .12)).map(g => ({ ...g, w: (g.q > .6 && Rec.want(g.r.pts, k, signs) || g.r.a) * (g.v / sets.length) ** (g.q > .6 ? ex * .1 : g.q > .35 ? ex * .35 : ex) * (signs ? g.q > 0 ? 1 + 1.6 * Math.max(.05, g.z) : g.q < 0 ? 1 + g.q : .8 : 1) })).sort((a, b) => b.w - a.w).slice(0, 26), hit = L.map(a => L.map(b => a !== b && Rec.inter(a.r, b.r) > .12 * Math.min(a.r.a, b.r.a))), rest = L.map((_, i) => sum(L.slice(i), g => g.w)); let top = -1, pick = [], n = 0;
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
  blend(G, sets, im, k, signs) {
    const f = k / 60, w = Math.ceil(im.w / f), h = Math.ceil(im.h / f), own = new Uint8Array(w * h); return G.map(g => {
      const V = new Uint8Array(w * h); let n = 0; for (const S of signs && g.q > .8 ? sets.map(S => S.filter(r => g.L.includes(r))) : sets) { // сошлось с подписью: усредняем только такие же контуры
        let m = null; for (const r of S) if (r.a < g.r.a * 1.45 && r.a > g.r.a * .69) { const i = Rec.inter(r, g.r), u = i / (r.a + g.r.a - i); if (u > .7 && (!m || u > m.u)) m = { r, u }; } if (!m) continue; n++; Rec.paint(m.r.pts, w, h, f, i => V[i]++); }
      const M = V.map((v, i) => v > n * .4 && !own[i] ? 1 : 0), c = Rec.comps(M, w, h), a = c.out.reduce((p, q) => !p || q.area > p.area ? q : p, null), pts = a && Rec.outline(c.id, a, w, 60); for (let i = 0; i < w * h; i++) if (M[i]) own[i] = 1; let q = pts ? pts.map(e => P(e.x * f, e.y * f)) : g.r.pts; const R = Geo.bounds(q); q = Rec.niche(q, k); if (Geo.area(q) > R.w * R.h * .955) q = Geo.rect(R.w, R.h, R.x0, R.y0); if (signs && g.q > .3 && Rec.match(q, k, signs) - q.length * .025 < g.q - g.r.pts.length * .025 - .02) q = g.r.pts; if (signs && q !== g.r.pts && G.some(x => x !== g && Rec.inter({ pts: q }, x.r) > .15 * x.r.a && Rec.inter(g.r, x.r) < .12 * x.r.a)) q = g.r.pts; return { pts: q, m2: Geo.area(q) / k / k, v: n / sets.length };
    });
  },
  /** Подпись осталась без комнаты: её комната слилась с соседней, уже выбранной. Вычитаем выбранные и берём остаток, у которого площадь ближе всего к подписи. */
  left(rooms, sets, im, k, signs) {
    const f = k / 60, w = Math.ceil(im.w / f), h = Math.ceil(im.h / f), out = []; let own = null;
    for (const s of signs) {
      if ([...rooms, ...out].some(r => Geo.inside(r.pts, s))) continue; if (!own) { own = new Uint8Array(w * h); for (const r of rooms) Rec.paint(r.pts, w, h, f, i => { own[i] = 1; }); }
      const at = Math.floor(s.y / f) * w + Math.floor(s.x / f), C = new Map(); let best = null; for (const S of sets) for (const r of S) if (Geo.inside(r.pts, s)) { const n = Math.round(Geo.area(r.pts) / k / k * 2), c = C.get(n) || { r, n: 0 }; c.n++; C.set(n, c); }
      for (const { r, n } of [...C.values()].sort((a, b) => b.n - a.n).slice(0, 8)) {
        const M = new Uint8Array(w * h); Rec.paint(r.pts, w, h, f, i => { if (!own[i]) M[i] = 1; }); const c = Rec.comps(Rec.open(M, w, h, 18, 1), w, h), id = c.id[at], q = id && Rec.outline(c.id, c.out[id - 1], w, 60); if (!q) continue;
        const pts = q.map(e => P(e.x * f, e.y * f)), a = Geo.area(pts) / k / k, v = signs.filter(z => Geo.inside(pts, z)).map(z => Read.area(z)); if (a < .8) continue; const e = v.length && v.every(Boolean) ? Math.abs(Math.log(a / sum(v))) : n < sets.length * .12 ? 9 : .2, b = e + pts.length * .012; if (e < .24 && (!best || b < best.b)) best = { b, pts, m2: a, v: n / sets.length };
      }
      if (best) { out.push(best); Rec.paint(best.pts, w, h, f, i => { own[i] = 1; }); }
    } return out;
  },
  /** Тонкие линии: темнее того, что вокруг них с обеих сторон. На цветном полу просто тёмных точек мало. */
  fine: (m, k) => { const { w, h, c } = m, N = w * h, L = new Float32Array(N), F = new Uint8Array(N), d = Math.max(3, Math.round(.09 * k)); for (let i = 0; i < N; i++) L[i] = Math.min(c[i * 4], c[i * 4 + 1], c[i * 4 + 2]); const at = 9; for (let y = d; y < h - d; y++) for (let x = d; x < w - d; x++) { const i = y * w + x; if (L[i] < Math.min(L[i - d], L[i + d]) - at || L[i] < Math.min(L[i - d * w], L[i + d * w]) - at) F[i] = 1; } return F; },
  /** Цветной план: скриншот программы, снимок экрана, стены любого цвета. Пробуем много раз с разной строгостью и берём то, что повторяется. */
  TRY: [[22, 30, 99], [22, 38, 12.3], [27, 30, 12.3], [27, 38, 99]], THICK: [[22, 34, 99, .95], [27, 38, 12.3, .95]], // THICK: стены толще полуметра, шахты и углы. Последнее число — стены нескольких цветов сразу: несущие и перегородки. Только когда комнаты есть с чем сверить
  * photoG(im, k0, o = {}) {
    if (!im.d) return null; const line = (l, f) => l.map(v => v / f), prep = (k, mul = 1) => { const f = k0 * mul / k, m = Rec.small(im.d, f); return { k, f, m, F: Rec.fine(m, k), o: { add: (o.add || []).map(l => line(l, f)), del: (o.del || []).map(l => line(l, f)) } }; };
    const q = prep(o.raw ? o.pp[0][0] : o.signs ? 54 : 66), sum_ = r => sum(r.rooms, x => x.m2); let best = null; if (o.tone) { const d = t => Math.abs(t.r - o.tone.r) + Math.abs(t.g - o.tone.g) + Math.abs(t.b - o.tone.b), t = Rec.tones(q.m, q.k).sort((a, b) => d(a) - d(b))[0]; if (t && d(t) < 48) best = { s: 9, t }; } if (!best && (o.photo || !o.T)) for (const t of Rec.tones(q.m, q.k)) { if (Math.min(t.r, t.g, t.b) > 225) continue; const s = Math.max(...[24, 30].map(dn => sum_(Rec.build(q.m.w, q.m.h, q.k, Rec.toneWalls(q.m, q.k, t, 24, dn + 4), q.F, q.o, .05, 0)))); if (!best || s > best.s) best = { s, t }; }
    if (best && best.s < 4) best = null; if (!best && !o.T) return null; const sets = [], gaps = [], T0 = Date.now(); let W = null; const need = o.signs && !o.raw ? o.signs.filter(s => s.m2 > .4 || s.num > .4 || s.per > 2) : [], called = need.filter(s => s.name).length, hit = need.map(() => 0), in_ = need.map(() => 0), put = (rooms, all) => { sets.push(Object.assign(rooms, { all })); need.forEach((s, i) => { let a = 0, b = 0; for (const r of rooms) if (Geo.inside(r.pts, s)) { a = 1; if (!b && Rec.match(r.pts, k0, o.signs) > .8) b = 1; } in_[i] += a; hit[i] += b; }); };
    (o.T || []).forEach((r, n) => { put(r.rooms, r.one); r.gaps.forEach(g => gaps.push({ ...g, n })); });
    // у каждой подписи с числом уже есть своя комната, найденная не один раз; чужие числа за стенами квартиры не ждём
    const cover = n => { if (!hit.some(v => v >= n)) return false; const B = Geo.bounds(sets.flatMap(x => x.filter(r => need.some(s => Geo.inside(r.pts, s))).flatMap(r => r.pts))); return need.every((s, i) => hit[i] >= n || !in_[i] && !s.name && (called > 2 || s.x < B.x0 || s.y < B.y0 || s.x > B.x0 + B.w || s.y > B.y0 + B.h)); }; let was = -1;
    if (best) for (const a_ of o.pp || (o.signs ? [[54, .78], [54, .64], [54, 1], [54, .7], [54, .58]] : [[66, 1], [66, .78]])) { if (sets.length && cover(2)) break; if (need.length && W) { const n = hit.filter(v => v > 1).length; if (n && n === was) break; was = n; } const p = a_[1] === 1 && a_[0] === q.k ? q : prep(...a_); const more = o.signs ? Rec.tones(p.m, p.k).filter(t => Math.min(t.r, t.g, t.b) < 216) : []; for (const [up, dn, sd, th = .5, all] of [...(o.try ? o.try.map(i => Rec.TRY[i]) : Rec.TRY), ...(o.signs ? o.try ? Rec.THICK.slice(0, 1) : Rec.THICK : []), ...(more.length > 1 ? [[22, 34, 99, .5, 1], [22, 34, 99, .95, 1]].slice(0, o.try ? 1 : 2) : [])]) { if (sets.length >= 20 && Date.now() - T0 > 25000 || W && cover(3)) break; yield Math.min(.95, sets.length / (o.signs ? 38 : 32)); const w0 = all ? more.map(t => Rec.toneWalls(p.m, p.k, t, up, dn, 16, th, .05, sd)).reduce((a, b) => { for (let i = 0; i < a.length; i++) a[i] |= b[i]; return a; }) : Rec.toneWalls(p.m, p.k, best.t, up, dn, 16, th, .05, sd); const mem = {}; for (const [te, tw] of o.signs ? [[.05, 0], [.07, 1]] : [[.05, 0], [.05, 1], [.07, 1], [.07, 0]]) { const r = Rec.build(p.m.w, p.m.h, p.k, w0.slice(), p.F, p.o, te, tw, mem); put(r.rooms.map(x => ({ m2: x.m2, pts: x.pts.map(e => P(e.x * p.f, e.y * p.f)) })), all); r.gaps.forEach(g => gaps.push({ ...g, x: g.x * p.f, y: g.y * p.f, l: g.l * p.f, t: g.t * p.f, n: sets.length - 1 })); } if (!W) W = { p, w: w0 }; } }
    if (o.later && !(W && (cover(1) || hit.filter(Boolean).length > need.length * .6))) for (const f of o.later) { yield .96; const r = f(), n = sets.length; o.T.push(r); put(r.rooms, r.one); r.gaps.forEach(g => gaps.push({ ...g, n })); }
    let chosen = Rec.agree(sets, k0, 1, o.signs, im), k1 = k0; if (o.signs && !o.raw) for (let i = 0; i < 2; i++) { const v = Read.vote(chosen.map(g => ({ pts: g.r.pts })), o.signs, k1); if (!v || v.n < 2 || Math.abs(v.k / k1 - 1) < .008) break; k1 = v.k; chosen = Rec.agree(sets, k1, 1, o.signs, im); } if (o.signs && !o.raw && !o.nt) { const k2 = Rec.tune(sets, k1, o.signs, im); if (Math.abs(k2 / k1 - 1) > .008) { k1 = k2; chosen = Rec.agree(sets, k1, 1, o.signs, im); } } if (o.raw) return { rooms: chosen.map(g => ({ pts: g.r.pts, v: g.v / sets.length })), tone: best.t, sets }; const rooms = Rec.blend(chosen, sets, im, k1, o.signs), G = []; if (o.signs) { rooms.push(...Rec.left(rooms, sets, im, k1, o.signs)); Rec.boxes(rooms, im, k1, o.signs); if (W) { const wall = (x, y) => W.w[Math.min(W.p.m.h - 1, Math.max(0, y / W.p.f) | 0) * W.p.m.w + Math.min(W.p.m.w - 1, Math.max(0, x / W.p.f) | 0)]; Rec.square(rooms, wall, k1, o.signs); Rec.reach(rooms, wall, k1, o.signs); } } for (const g of gaps) { if (g.l < .5 * k0 || g.t < .055 * k0) continue; const s = G.find(e => e.vert === g.vert && hyp(e.x - g.x, e.y - g.y) < .25 * k0 && Math.abs(e.l - g.l) < .35 * k0); if (s) { s.N.add(g.n); s.line = s.line || g.line; } else G.push({ ...g, N: new Set([g.n]) }); }
    if (!W) { const r = o.T.reduce((a, b) => sum(b.rooms, x => x.m2) > sum(a.rooms, x => x.m2) * 1.08 ? b : a); return { rooms, gaps: G.filter(g => g.N.size > 1), W: r.W, fill: r.fill, tone: null, sum: sum(rooms, x => x.m2) }; }
    const big = new Uint8Array(im.w * im.h); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) big[y * im.w + x] = W.w[Math.min(W.p.m.h - 1, (y / W.p.f) | 0) * W.p.m.w + Math.min(W.p.m.w - 1, (x / W.p.f) | 0)];
    const mem = new Map(), have = r => { if (!mem.has(r)) { const A = Geo.area(r.pts), L = []; sets.forEach((x, i) => { if (x.some(q => { const a = Geo.area(q.pts); if (Math.abs(Math.log(a / A)) > .25) return false; const n = Rec.inter(q, r); return n / (a + A - n) > .8; })) L.push(i); }); mem.set(r, L); } return mem.get(r); }; // попытки, где эта комната вышла как надо
    const real = (g, lim) => { if (g.N.size > sets.length * .4) return true; if (!o.signs) return false; let any = false, near = false; for (const r of rooms) { if (!r.pts.some((_, i) => { const F = Geo.frame(r.pts, i), u = (g.x - F.a.x) * F.dx + (g.y - F.a.y) * F.dy, d = (g.x - F.a.x) * F.nx + (g.y - F.a.y) * F.ny; return Math.abs(F.dy) > .7 === g.vert && u > 0 && u < F.len && Math.abs(d) < .4 * k1; })) continue; near = true; const h = have(r); if (h.length < 3) continue; any = true; if (h.filter(i => g.N.has(i)).length > h.length * lim) return true; } return !any && near && g.N.size > sets.length * lim * .8; }; // дверь считаем по попыткам, где вышла её комната: остальные о ней ничего не говорят
    G.sort((a, b) => b.N.size - a.N.size); const yes = G.filter(g => real(g, .38));
    return { rooms, gaps: yes, weak: o.signs ? G.filter(g => !yes.includes(g) && (g.N.size > sets.length * .2 || real(g, .2))) : [], W: big, fill: true, tone: best.t, sum: sum(rooms, x => x.m2) };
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
  /** На сколько комната расходится со своей подписью: 0 — точно. */
  off(p, k, s) { const a = Geo.area(p) / k / k, m = Read.area(s, a); return Math.max(m ? Math.abs(Math.log(a / m)) : 0, s.per > 2 ? Math.abs(Math.log(Read.perim(p) / k / s.per)) : 0); },
  /** Подписи, у которых комната не нашлась или вышла не той площади: пробуем прямоугольник по видимым краям. */
  boxes(rooms, im, k, signs) {
    for (const s of signs) {
      if (!(s.m2 > .4 || s.per > 2 || s.num > .4 && (s.name || !signs.some(z => z.name)))) continue; const r = rooms.find(r => Geo.inside(r.pts, s)); if (r && !Rec.inner(r.pts, k, [s]).length) continue; if (r && (signs.some(z => z !== s && Geo.inside(r.pts, z)) || Rec.off(r.pts, k, s) < .035)) continue; const b = Rec.box(im, k, s); if (!b || r && Rec.match(r.pts, k, [s]) > .5 && !(b.v > .86 && Rec.off(b.pts, k, s) < .03 && Rec.edge(im, b.pts, k) > Rec.edge(im, r.pts, k) - .02)) continue;
      const a = Geo.area(b.pts), H = s.y1 - s.y0, B = Geo.bounds(b.pts); if (s.m2 == null && s.per == null && !s.name && (s.y0 - B.y0 < H * .8 || B.y0 + B.h - s.y1 < H * .8)) continue; // число у самой стены — длина стены, а не площадь
      const on = rooms.filter(x => x !== r && Rec.inter(x, b) > .12 * Math.min(a, Geo.area(x.pts))); if (on.some(x => signs.some(z => Geo.inside(x.pts, z)) || Rec.inter(x, b) < .6 * Geo.area(x.pts))) continue; for (const x of on) rooms.splice(rooms.indexOf(x), 1); const q = { pts: b.pts, m2: b.m2, v: b.v }; if (r) rooms[rooms.indexOf(r)] = q; else rooms.push(q); // куски без подписи внутри неё — та же комната
    }
  },
  /** Прямоугольная комната вокруг подписи: четыре видимых края, между которыми ровно подписанная площадь или периметр. Для комнат, где стены не замкнулись: дверь, мебель, буквы поперёк стены. */
  box(im, k, s) {
    const S = Read.area(s) * k * k, U = s.per > 2 ? s.per * k : 0; if (!S && !U) return null; const { w, h, g } = im, cx = Math.round(s.x), cy = Math.round(s.y), R = Math.round(Math.min(7.5 * k, S ? S / (.75 * k) : U / 2)), X0 = Math.max(3, cx - R), X1 = Math.min(w - 4, cx + R), Y0 = Math.max(3, cy - R), Y1 = Math.min(h - 4, cy + R), W = X1 - X0 + 1, H = Y1 - Y0 + 1, d = Math.max(1, Math.round(.012 * k)), T = 24; if (W < .6 * k || H < .6 * k) return null;
    // сумма вдоль линии: сколько точек стоит на краю; за пределами букв
    const V = new Uint16Array(W * (H + 1)), Q = new Uint16Array((W + 1) * H), at = (x, y) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))], on = (a, m, b) => Math.abs(a - b) > T || m < Math.min(a, b) - T; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x + X0, Y = y + Y0, m = at(X, Y); V[(y + 1) * W + x] = V[y * W + x] + (on(at(X - d - 1, Y), m, at(X + d + 1, Y)) ? 1 : 0); Q[y * (W + 1) + x + 1] = Q[y * (W + 1) + x] + (on(at(X, Y - d - 1), m, at(X, Y + d + 1)) ? 1 : 0); }
    const cv = (x, a, b) => (V[b * W + x] - V[a * W + x]) / (b - a), ch = (y, a, b) => (Q[y * (W + 1) + b] - Q[y * (W + 1) + a]) / (b - a), hh = Math.round(.4 * k);
    // линии, у которых рядом с подписью есть сплошной кусок: дверь занимает только часть стены
    const pick = (n, L, c, f) => { const A = [], win = [0, -1, 1, -2, 2].map(i => [Math.max(0, c + i * hh * 1.5 - hh | 0), Math.min(L, c + i * hh * 1.5 + hh | 0)]).filter(([a, b]) => b - a > hh), q = i => win.reduce((m, [a, b]) => Math.max(m, f(i, a, b)), 0), Z = Array.from({ length: n }, (_, i) => q(i)); for (let i = 1; i < n - 1; i++) { const v = Z[i]; if (v < .8 || v < Z[i - 1] || v < Z[i + 1]) continue; const l = A[A.length - 1]; if (l && i - l[0] < 4) { if (v > l[1]) A[A.length - 1] = [i, v]; } else A.push([i, v]); } return A.length > 34 ? A.sort((a, b) => b[1] - a[1]).slice(0, 34) : A; };
    const LX = pick(W, H, cy - Y0, cv), LY = pick(H, W, cx - X0, ch), c0 = cx - X0, r0 = cy - Y0, m = .3 * k; let best = null;
    for (const [a] of LX) if (a < c0 - m) for (const [b] of LX) if (b > c0 + m && b - a > .65 * k) for (const [c] of LY) if (c < r0 - .2 * k) for (const [e] of LY) if (e > r0 + .2 * k && e - c > .65 * k) {
      const A = (b - a) * (e - c), P2 = 2 * (b - a + e - c), z = Math.max(S ? Math.abs(Math.log(A / S)) : 0, U ? Math.abs(Math.log(P2 / U)) : 0); if (z > .06) continue; const u = s.wh ? Math.min(...[s.wh, [s.wh[1], s.wh[0]]].map(([p, q]) => Math.max(Math.abs(Math.log((b - a) / k / p)), Math.abs(Math.log((e - c) / k / q))))) : 0; if (u > .07) continue; const q = [cv(a, c, e), cv(b, c, e), ch(c, a, b), ch(e, a, b)].sort((u, v) => u - v); if (q[0] < .3 || q[1] < .62) continue; const v = (q[0] + q[1] + q[2] + q[3]) / 4 - z * 2; if (!best || v > best.v) best = { v, z, q, pts: [P(a + X0, c + Y0), P(b + X0, c + Y0), P(b + X0, e + Y0), P(a + X0, e + Y0)] }; }
    return best && best.v > (s.wh ? .62 : S ? .74 : .84) ? { ...best, m2: Geo.area(best.pts) / k / k } : null;
  },
  /**
   * Масштаб по подписям комнат: комнаты ищем при разных масштабах, каждая найденная комната с одной подписью даёт свой ответ, верный тот, на котором сходятся разные комнаты.
   * Возвращает { k, n — сколько подписей сошлось, of — сколько подписей с числами, per — голые числа оказались периметрами }; если не сошлось, null.
   */
  * scaleG(im, signs, K = 44) {
    const L = Math.max(im.w, im.h), step = [15.55, 10.8, 22.4, 12.96, 18.66, 9, 7.5, 26.9], pool = [], T0 = Date.now(), of = signs.filter(s => s.m2 > .4 || s.per > 2 || s.num > .4 || s.alt).length; let tone = null, best = null, walls = 0; if (!of) return null; // walls: сколько комнат с подписью нашлось по тёмным стенам, без цвета
    const add = (rooms, k0) => { for (const r of rooms) {
      const I = signs.filter(s => Geo.inside(r.pts, s)), ex = I.filter(s => s.m2 > .4 || s.per > 2), bare = I.filter(s => !ex.includes(s) && s.num > .4); if (I.filter(s => s.name).length > 1 || ex.length > 1 || bare.length > 6) continue; const s = ex[0] || bare[0] || I[0], A_ = Geo.area(r.pts); if (!s) continue; let n = signs.indexOf(s); const put = (k, w, m) => { if (k > k0 / 2.2 && k < k0 * 2.2) pool.push({ k, w, n, m, r }); };
      if (!ex.length && bare.length > 1) { const L = Rec.sides(r.pts); for (const q of bare) if (q.num >= 1) { const k = Math.sqrt(A_ / q.num), on = bare.filter(x => x !== q && L.some(l => Math.abs(l / k / x.num - 1) < .045)).length; n = signs.indexOf(q); put(k, on === bare.length - 1 ? 1 : on ? .6 : .35 / bare.length, 1); } continue; } // площадь и длины стен: верим, когда длины сходятся со сторонами
      if (s.m2 > .4) { const e = s.wh && Rec.whk(r.pts, s.wh); if (e && e[1] < .06) put(e[0], 1.3); else put(Math.sqrt(A_ / s.m2), e ? .6 : 1); } else if (s.num > .4) { put(Math.sqrt(A_ / s.num), .7, 1); if (s.num > 3 && s.per == null) put(Read.perim(r.pts) / s.num, .66, 2); } for (const a of s.alt || []) if (a > .4 && a < 200) put(Math.sqrt(A_ / a), .4); if (s.per > 2) put(Read.perim(r.pts) / s.per, .8); } };
    // план занимает заметную часть кадра: подписанные комнаты обычно 35–70 % картинки, больше картинки не бывают
    const all = [1, 2].map(md => sum(signs, s => md === 2 && s.num > 3 && s.m2 == null && s.per == null ? (s.num / 4) ** 2 * .9 : Read.area(s) || (s.per > 2 ? (s.per / 4) ** 2 * .9 : 0))), fill = (k, md) => { const q = all[md - 1] * k * k / im.w / im.h; return q > 1.05 ? .3 : Math.min(1, Math.max(.05, q) / .3) ** .35; };
    const pick = () => { let b = null; for (const md of pool.some(u => u.m) ? [1, 2] : [1]) for (const v of pool) { if (v.m && v.m !== md) continue; const M = new Map(); for (const u of pool) { if (u.m && u.m !== md) continue; const d = Math.log(u.k / v.k) / .045, w = u.w * Math.exp(-d * d / 2); if (w > .1 && w > (M.get(u.n)?.[0] || 0)) M.set(u.n, [w, u.k, u.r]); } const w = sum([...M.values()], x => x[0]) * fill(v.k, md); if (!b || w > b.w) b = { w, M, k: v.k, per: md === 2 }; } if (b) { const V = [...b.M.values()]; b.k = Math.exp(sum(V, x => x[0] * Math.log(x[1])) / sum(V, x => x[0])); b.n = V.filter(x => Math.abs(Math.log(x[1] / b.k)) < .08).length; } return b; };
    for (let i = 0; i < step.length; i++) {
      if (i > 3 && Date.now() - T0 > 25000) break; yield i / step.length; const k = L / step[i]; if (i < 2 || i < 4 && walls || !tone) { const n = pool.length; for (const thr of [140, 205]) add(Rec.tryRooms(im, k, thr, {}).rooms, k); walls += pool.length - n; } const r = Rec.photo(im, k, { pp: [[K, 1]], try: [0, 2], raw: true, tone, signs }); if (r) { if (!tone) tone = r.tone; for (const x of r.sets) add(x, k); }
      best = pick(); if (best && best.n >= 3 && best.w > .75 * sum([...best.M.keys()], n => signs[n].m2 > .4 ? 1 : signs[n].per > 2 ? .8 : .7) && (i > 0 || [...best.M.keys()].some(n => signs[n].m2 > .4 || signs[n].per > 2))) { const R = [...best.M.values()].filter(x => Math.abs(Math.log(x[1] / best.k)) < .08).map(x => x[2]); if (signs.filter(s => (s.m2 > .4 || s.per > 2 || s.num > .4 || s.alt) && R.some(r => Geo.inside(r.pts, s))).length >= of * .7) break; } // длины стен внутри найденных комнат тоже считаем объяснёнными
    }
    return best && (best.n > 1 || best.w > .9) ? { ...best, of, tone, rooms: [...best.M.values()].filter(x => Math.abs(Math.log(x[1] / best.k)) < .08).map(x => x[2]) } : null;
  },
  /** Мастер дочертил или стёр стену на цветном плане: делим и соединяем уже найденные комнаты, заново план не ищем. */
  redo(im, k, o) {
    const f = Math.max(1, k / 60), w = Math.ceil(im.w / f), h = Math.ceil(im.h / f), K = k / f, M = new Uint8Array(w * h), old = o.base;
    const fill = (r, n) => { const b = Geo.bounds(r.pts); for (let y = Math.max(1, Math.floor(b.y0 / f)); y < Math.min(h - 1, (b.y0 + b.h) / f); y++) for (let x = Math.max(1, Math.floor(b.x0 / f)); x < Math.min(w - 1, (b.x0 + b.w) / f); x++) if (Geo.inside(r.pts, P((x + .5) * f, (y + .5) * f))) M[y * w + x] = n + 1; }; old.rooms.forEach(fill);
    for (let i = 0; i < w * h - w; i++) { const a = M[i], b = M[i + 1], c = M[i + w]; M[i] = a && !(b && b !== a) && !(c && c !== a) ? 1 : 0; } // комнаты, которые касаются друг друга, сами не сливаются
    const put = (l, v, t, e = 0) => { let [a, b, c, d] = l.map(q => q / f); const n0 = hyp(c - a, d - b) || 1, ux = (c - a) / n0 * e, uy = (d - b) / n0 * e; a -= ux; b -= uy; c += ux; d += uy; const n = Math.ceil(hyp(c - a, d - b)) || 1; for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; for (let j = Math.max(1, Math.round(y - t)); j <= Math.min(h - 2, y + t); j++) for (let g = Math.max(1, Math.round(x - t)); g <= Math.min(w - 2, x + t); g++) M[j * w + g] = v; } };
    for (const l of o.del || []) put(l, 1, .16 * K); for (const l of o.add || []) put(l, 0, .05 * K, .25 * K);
    // щель между новой стеной и старой не соединяет комнаты: сужаем, делим, расширяем обратно
    const t = Math.max(1, Math.round(.11 * K)), slim = (A_, n, m, sa, sb) => { const B_ = new Uint8Array(w * h); for (let a = 0; a < n; a++) { let run = 0; for (let b = 0; b <= m; b++) if (b < m && A_[a * sa + b * sb]) run++; else { for (let j = b - run + t; j < b - t; j++) B_[a * sa + j * sb] = 1; run = 0; } } return B_; }, c = Rec.comps(slim(slim(M, h, w, w, 1), w, h, 1, w), w, h), id = c.id; let edge = []; for (let i = 0; i < w * h; i++) if (id[i]) edge.push(i);
    for (let n = 0; n < t * 2 + 1; n++) { const next = []; for (const i of edge) for (const j of [i - 1, i + 1, i - w, i + w]) if (M[j] && !id[j]) { id[j] = id[i]; next.push(j); } edge = next; } for (const r of c.out) { r.area = 0; r.x0 = w; r.y0 = h; r.x1 = r.y1 = 0; } for (let i = 0; i < w * h; i++) if (id[i]) { const r = c.out[id[i] - 1], x = i % w, y = (i / w) | 0; r.area++; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y); }
    const rooms = []; for (const r of c.out) { if (r.area < K * K * .8) continue; const pts = Rec.outline(c.id, r, w, K, true); if (pts) { const q = pts.map(e => P(e.x * f, e.y * f)); const B = Geo.bounds(q), was = old.rooms.find(o => { const b = Geo.bounds(o.pts); return Math.max(Math.abs(b.x0 - B.x0), Math.abs(b.y0 - B.y0), Math.abs(b.w - B.w), Math.abs(b.h - B.h)) < .1 * k && Math.abs(Geo.area(o.pts) / Geo.area(q) - 1) < .03; }); rooms.push(was || { pts: q, m2: Geo.area(q) / k / k }); } } return { ...old, rooms, sum: sum(rooms, x => x.m2) }; // was: этой комнаты правка не коснулась
  },

  // ---------- комнаты по подписям ----------
  /** Разрезать многоугольник прямой: vert — вертикальной x = c. Возвращает все способы: [часть, часть, отрезок]. */
  slice(p, vert, c) {
    const n = p.length, a = q => vert ? q.x : q.y, b = q => vert ? q.y : q.x, mk = v => vert ? P(c, v) : P(v, c), X = []; for (let i = 0; i < n; i++) { const u = p[i], v = p[(i + 1) % n]; if ((a(u) > c) !== (a(v) > c)) X.push([b(u) + (b(v) - b(u)) * (c - a(u)) / (a(v) - a(u)), i]); }
    X.sort((x, y) => x[0] - y[0]); const out = []; for (let m = 0; m + 1 < X.length; m += 2) { const [v1, i] = X[m], [v2, j] = X[m + 1], go = (i, j, s, e) => { const L = [mk(s)]; for (let q = (i + 1) % n; ; q = (q + 1) % n) { L.push(p[q]); if (q === j) break; } L.push(mk(e)); return L; }; out.push([go(i, j, v1, v2), go(j, i, v2, v1), [mk(v1), mk(v2)]]); } return out;
  },
  /** Точный масштаб: тот, при котором площади подписанных комнат сходятся с самыми простыми контурами по видимым стенам. Иначе контур с лишними углами от мебели сам подстроится под неточный масштаб. */
  tune(sets, k, signs, im) {
    const V = signs.filter(s => s.m2 > .4 || s.per > 2 || s.num > .4), C = V.map(() => []); if (V.length < 3) return k; for (const x of sets) for (const r of x) { const I = Rec.inner(r.pts, k, V); if (I.length !== 1) continue; const n = V.indexOf(I[0]), a = Geo.area(r.pts), e = r.pts.length, m = Read.area(I[0], a / k / k); if (m ? Math.abs(Math.log(a / k / k / m)) > .3 : Math.abs(Math.log(Read.perim(r.pts) / k / I[0].per)) > .15) continue; const w = C[n].find(c => c.n === e && Math.abs(c.a / a - 1) < .01); if (w) w.v++; else C[n].push({ r, a, p: Read.perim(r.pts), n: e, v: 1, m, per: I[0].per, wh: I[0].wh && Rec.whk(r.pts, I[0].wh) }); }
    for (const L of C) for (const c of L) c.z = -.6 * (1 - Rec.edge(im, c.r.pts, k)) - Math.max(0, c.n - 4) * .035 - (c.v < 2 ? .08 : 0); let best = null; for (let d = -8; d <= 8; d++) { const q = k * (1 + d / 100); let t = -Math.abs(d) * .02; for (const L of C) { let b = 0; for (const c of L) { const e = c.m ? Math.abs(Math.log(c.a / q / q / c.m)) : 2 * Math.abs(Math.log(c.p / q / c.per)); b = Math.max(b, 1.06 - 3.2 * e + c.z + (c.wh && c.wh[1] < .06 && Math.abs(Math.log(c.wh[0] / q)) < .04 ? .3 : 0)); } t += b; } if (!best || t > best.t) best = { t, q }; } return best.q;
  },
  /** Контур остановился у шкафа или другой мебели вдоль стены: за стороной сначала пусто, а дальше настоящая стена. Двигаем сторону к ней, если площадь всё ещё сходится с подписью. wall(x, y) — закрашена ли тут стена. */
  reach(rooms, wall, k, signs) {
    for (const r of rooms) { const err = p => { const a = Geo.area(p) / k / k, m = Rec.want(p, k, signs) / k / k; return m ? Math.abs(Math.log(a / m)) : null; }; for (let i = 0; i < r.pts.length; i++) {
      const p = r.pts, n = p.length, F = Geo.frame(p, i), e = err(p); if (e === null) break; if (F.len < .8 * k) continue;
      const at = (d, no) => { let s = 0, m = 0; for (let u = .1 * k; u < F.len - .1 * k; u += .06 * k) { const x = F.a.x + F.dx * u - F.nx * d, y = F.a.y + F.dy * u - F.ny * d; m++; if (no ? rooms.some(q => q !== r && Geo.inside(q.pts, P(x, y))) : wall(x, y)) s++; } return s / m; };
      let near = 0; for (let d = 0; d <= .16; d += .03) near = Math.max(near, at(d * k)); if (near > .35) continue; let to = 0; for (let d = .2; d < 1 && !to; d += .03) { const v = at(d * k); if (v > .6) to = d; else if (at(d * k, true) > .2) break; } if (!to) continue;
      const q = p.slice(), j = (i + 1) % n, mv = v => P(v.x - F.nx * to * k, v.y - F.ny * to * k), out = (a, b) => (a.x - b.x) * -F.nx + (a.y - b.y) * -F.ny; if (out(p[i], p[(i - 1 + n) % n]) < -.1 && out(p[i], p[(i - 1 + n) % n]) > -(to + .1) * k || out(p[j], p[(j + 1) % n]) < -.1 && out(p[j], p[(j + 1) % n]) > -(to + .1) * k) continue; // соседняя сторона вывернулась бы
      q[i] = mv(p[i]); q[j] = mv(p[j]); const e2 = err(q); if (e2 !== null && e2 < .1 && e2 < e + .06) { r.pts = q; r.m2 = Geo.area(q) / k / k; }
    } } return rooms;
  },
  /** Шкаф, диван или тумба у стены вырезали из комнаты угол, а за ними видна настоящая стена. Возвращаем угол, если контур становится проще, а площадь всё ещё похожа на подписанную; стена (вентшахта) или другая комната внутри угла — значит, угол настоящий. */
  square(rooms, wall, k, signs) {
    const clean = L => { let p = L.slice(), was; do { was = p.length; p = p.filter((q, i) => { const u = p[(i - 1 + p.length) % p.length]; return hyp(q.x - u.x, q.y - u.y) > .5; }); p = p.filter((q, i) => { const u = p[(i - 1 + p.length) % p.length], v = p[(i + 1) % p.length]; return Math.abs((q.x - u.x) * (v.y - q.y) - (q.y - u.y) * (v.x - q.x)) > 1; }); } while (p.length !== was); return p; }, eq = (a, b) => Math.abs(a - b) < .03 * k;
    for (const r of rooms) for (let turn = 0; turn < 6; turn++) {
      const p = r.pts, n = p.length; if (n < 6 || p.some((a, i) => { const b = p[(i + 1) % n]; return !eq(a.x, b.x) && !eq(a.y, b.y); })) break; const m = Rec.want(p, k, signs) / k / k; if (!m) break; const err = q => Math.abs(Math.log(Geo.area(q) / k / k / m)), e0 = err(p), B = Geo.bounds(p), C = [];
      for (let i = 0; i < n; i++) { const u = p[(i - 1 + n) % n], c = p[i], v = p[(i + 1) % n], q = P(u.x + v.x - c.x, u.y + v.y - c.y); if (!Geo.inside(p, P((c.x + q.x) / 2, (c.y + q.y) / 2))) C.push([...p.slice(0, i), q, ...p.slice(i + 1)]); } // один вогнутый угол
      for (const [x, y] of [[B.x0, B.y0], [B.x0 + B.w, B.y0], [B.x0 + B.w, B.y0 + B.h], [B.x0, B.y0 + B.h]]) { if (p.some(q => eq(q.x, x) && eq(q.y, y))) continue; for (let i = 0; i < n; i++) for (let l = 2; l < n - 2; l++) { const u = p[i], v = p[(i + l) % n]; if (eq(u.x, x) && eq(v.y, y) || eq(u.y, y) && eq(v.x, x)) { const L = [P(x, y)]; for (let j = (i + l) % n; ; j = (j + 1) % n) { L.push(p[j]); if (j === i) break; } if (Geo.area(L) > Geo.area(p)) C.push(L); break; } } } // углы лесенкой: сразу до угла комнаты
      let best = null; for (const c of C) {
        const L = clean(c), off = n - L.length, e = err(L), a = (Geo.area(L) - Geo.area(p)) / k / k; if (off < 1 || L.length < 4 || a < .03 || e > .165 || e - e0 > .027 * off || best && e - .027 * off >= best.b) continue;
        let ok = true; for (let i = 0; i < L.length && ok; i++) { const F = Geo.frame(L, i), N = []; for (let t = .025 * k; t < F.len; t += .05 * k) { const q = P(F.a.x + F.dx * t, F.a.y + F.dy * t); if (!p.some((u, j) => { const v = p[(j + 1) % n]; return q.x > Math.min(u.x, v.x) - .04 * k && q.x < Math.max(u.x, v.x) + .04 * k && q.y > Math.min(u.y, v.y) - .04 * k && q.y < Math.max(u.y, v.y) + .04 * k; })) N.push(q); } if (N.length < 4) continue; let w = 0; for (let o = -.08; o <= .2; o += .04) w = Math.max(w, N.filter(q => wall(q.x - F.nx * o * k, q.y - F.ny * o * k)).length / N.length); if (w < .6) ok = false; } if (!ok) continue; // за новыми сторонами должна быть стена
        const Q = Geo.bounds(L); let inn = 0, all = 0, hit = 0; for (let y = Q.y0 + .03 * k; y < Q.y0 + Q.h; y += .06 * k) for (let x = Q.x0 + .03 * k; x < Q.x0 + Q.w; x += .06 * k) { const q = P(x, y); if (Geo.inside(p, q) || !Geo.inside(L, q)) continue; all++; if (wall(x, y)) inn++; if (rooms.some(o => o !== r && Geo.inside(o.pts, q))) hit++; } if (all && (inn > all * .4 || hit > all * .08) || signs.some(s => Geo.inside(L, s) && !Geo.inside(p, s))) continue; best = { L, b: e - .027 * off };
      }
      if (!best) break; r.pts = best.L; r.m2 = Geo.area(best.L) / k / k;
    } return rooms;
  },
  /** Комнаты слились через широкий проём, а подписей в них несколько: режем там, где площади сходятся с подписями. null — не получилось. */
  split(pts, signs, k) {
    const ar = p => Geo.area(p) / k / k, val = s => Read.area(s), tidy = p => p.filter((q, i) => { const u = p[(i - 1 + p.length) % p.length]; return hyp(q.x - u.x, q.y - u.y) > .5; }).filter((q, i, L) => { const u = L[(i - 1 + L.length) % L.length], v = L[(i + 1) % L.length]; return Math.abs((q.x - u.x) * (v.y - q.y) - (q.y - u.y) * (v.x - q.x)) > 1; });
    const go = (p, S_, left) => { // лучшая разбивка: [цена, [[часть, подпись]…], [разрезы]]
      if (S_.length === 1) { const m = val(S_[0]), e = m ? Math.max(0, Math.abs(Math.log(ar(p) / m)) - .05) : .05; return [e, [[p, S_[0]]], []]; }
      const C = [], B = Geo.bounds(p); for (const vert of [true, false]) { const lo = vert ? B.x0 : B.y0, hi = lo + (vert ? B.w : B.h), at = p.flatMap(q => { const c = vert ? q.x : q.y; return [[c - 1, 0], [c + 1, 0]]; }); for (let c = lo + .5 * k; c < hi - .4 * k; c += .1 * k) at.push([c, .1]); for (const [c, w] of at) if (c > lo + .3 * k && c < hi - .3 * k) for (const [a, b, l] of Rec.slice(p, vert, c)) { const A_ = S_.filter(s => Geo.inside(a, s)), D = S_.filter(s => !A_.includes(s)); if (!A_.length || !D.length) continue; const len = hyp(l[0].x - l[1].x, l[0].y - l[1].y) / k; if (len < .5) continue; const err = (q, L) => { const m = L.map(val); return m.every(Boolean) ? Math.max(0, Math.abs(Math.log(ar(q) / sum(m))) - .05) : 0; }; C.push([err(a, A_) + err(b, D) + w + .035 * len, a, b, A_, D, l]); } }
      C.sort((x, y) => x[0] - y[0]); let best = null; const seen = []; for (const [w0, a, b, A_, D, l] of C) { if (seen.length > (left > 1 ? 5 : 11)) break; if (best && w0 > best[0] + .3) break; const c = l[0].x === l[1].x ? l[0].x : l[0].y; if (seen.some(s => s[0] === (l[0].x === l[1].x) && Math.abs(s[1] - c) < .12 * k)) continue; seen.push([l[0].x === l[1].x, c]); const len = hyp(l[0].x - l[1].x, l[0].y - l[1].y) / k, u = go(a, A_, left - 1), v = u && go(b, D, left - 1); if (!v) continue; const w = u[0] + v[0] + .035 * len; if (!best || w < best[0]) best = [w, [...u[1], ...v[1]], [l, ...u[2], ...v[2]]]; }
      return best;
    };
    if (signs.length < 2 || signs.length > 5 || !signs.some(val)) return null; const r = go(pts, signs, signs.length); if (!r) return null; const bad = r[1].filter(([p, s]) => val(s) && Math.abs(Math.log(ar(p) / val(s))) > .22).length; if (bad) return null;
    return { rooms: r[1].map(([p]) => tidy(p)), cuts: r[2] };
  },
  /** Подвинуть все стены комнаты внутрь или наружу, чтобы площадь стала target или периметр per (в точках): стены на снимке видно с точностью до нескольких сантиметров. */
  fit(p, target, max, per) {
    let d = 0, q = p; const n = p.length, F = p.map((_, i) => Geo.frame(p, i)), at = d => p.map((v, i) => { const a = F[(i - 1 + n) % n], b = F[i]; return P(v.x + (a.nx + b.nx) * d, v.y + (a.ny + b.ny) * d); }); if (F.some((f, i) => Math.abs(f.nx * F[(i + 1) % n].nx + f.ny * F[(i + 1) % n].ny) > .05)) return null; // только прямые углы
    if (per) { d = (Read.perim(p) - per) / 8; return Math.abs(d) > max ? null : at(d); } // периметр: у любой комнаты с прямыми углами сдвиг всех стен на d меняет его на 8d
    for (let i = 0; i < 6; i++) { d += (Geo.area(q) - target) / Read.perim(q); if (Math.abs(d) > max) return null; q = at(d); } return q;
  },
  /** Привести найденное к подписям: разрезать слившиеся комнаты, взять общий масштаб, подогнать площади. У комнаты появляются sign, want — площадь с плана, ok — сошлось. */
  settle(R, signs, k, o = {}) {
    signs = Rec.tidy(signs, R.rooms, k); const rooms = [], gaps = R.gaps.slice(); for (const r of R.rooms) { const I = signs.filter(s => Geo.inside(r.pts, s)), c = o.cut !== false && I.length > 1 && Rec.split(r.pts, I, k); if (!c) { rooms.push(r); continue; } for (const pts of c.rooms) rooms.push({ pts, m2: Geo.area(pts) / k / k, cut: true }); for (const [a, b] of c.cuts) gaps.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: hyp(a.x - b.x, a.y - b.y), t: .1 * k, vert: Math.abs(a.x - b.x) < Math.abs(a.y - b.y), line: false }); }
    const v = Read.vote(rooms, signs, k); if (v && v.n > 1 && !o.keep) k = v.k; // масштаб вписан мастером или взят с листа — не трогаем
    return { ...R, k, signs, n: v ? v.n : 0, gaps, rooms: rooms.map(r => { const I = signs.filter(s => Geo.inside(r.pts, s)); if (I.length !== 1) return { ...r, m2: Geo.area(r.pts) / k / k, many: I.length > 1 }; const s = I[0], want = Read.area(s, Geo.area(r.pts) / k / k); let pts = r.pts, ok = null; if (want) { const e = Math.abs(Math.log(Geo.area(pts) / k / k / want)); ok = e < .16; const q = ok && !o.exact && Rec.fit(pts, want * k * k, Math.max(s.own ? .2 : .13, .045 * Math.sqrt(want)) * k); if (q) pts = q; else if (s.own || !o.exact) ok = e < (s.own ? .015 : .07); } else if (s.per > 2) { ok = Math.abs(Math.log(Read.perim(pts) / k / s.per)) < .08; const q = ok && !o.exact && Rec.fit(pts, 0, .13 * k, s.per * k); if (q) pts = q; } return { ...r, pts, raw: r.pts, m2: Geo.area(pts) / k / k, sign: s, want, ok }; }), lost: signs.filter(s => !rooms.some(r => Geo.inside(r.pts, s))) };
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
