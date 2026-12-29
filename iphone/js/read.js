'use strict';
// Чтение надписей на картинке плана: названия комнат, площадь, периметр, размеры. Считает маленькая сеть (веса в readw.js) прямо на телефоне, без интернета.
// Порядок: тёмные пятна → строки → ровная вырезка каждой строки → буквы → смысл. Похожие буквы кириллицы и латиницы для сети одна буква («скелет»).

const Read = {
  // ---------- строки ----------
  /** Суммы по прямоугольникам: быстрые среднее и разброс вокруг каждой точки. */
  sums(im) { const { w, h, g } = im, A = new Float64Array((w + 1) * (h + 1)), Q = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let a = 0, q = 0; for (let x = 0; x < w; x++) { const v = g[y * w + x]; a += v; q += v * v; const o = (y + 1) * (w + 1) + x + 1; A[o] = A[o - w - 1] + a; Q[o] = Q[o - w - 1] + q; } } return { A, Q }; },
  /** Тёмное на своём окружении: r — полуокно, k — строгость. Так видно и буквы на тёмной мебели. */
  ink(im, S, r, k = .2, min = 14) {
    const { w, h, g } = im, W = w + 1, B = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = (x1 - x0) * (y1 - y0), a = (S.A[y1 * W + x1] - S.A[y0 * W + x1] - S.A[y1 * W + x0] + S.A[y0 * W + x0]) / n, v = g[y * w + x]; if (a - v <= min) continue; const q = (S.Q[y1 * W + x1] - S.Q[y0 * W + x1] - S.Q[y1 * W + x0] + S.Q[y0 * W + x0]) / n, sd = Math.sqrt(Math.max(0, q - a * a)); if (v < a * (1 - k * (1 - sd / 128))) B[y * w + x] = 1; } }
    return B;
  },
  /** Убрать длинные прямые линии: стены, рамки, размерные линии. */
  strip(B, w, h, L) {
    const kill = new Uint8Array(w * h);
    for (const vert of [0, 1]) { const n = vert ? w : h, m = vert ? h : w, sa = vert ? 1 : w, sb = vert ? w : 1; for (let a = 0; a < n; a++) { let s = -1; for (let b = 0; b <= m; b++) { const on = b < m && B[a * sa + b * sb]; if (on && s < 0) s = b; if (!on && s >= 0) { if (b - s >= L) for (let x = s; x < b; x++) kill[a * sa + x * sb] = 1; s = -1; } } } }
    for (let i = 0; i < w * h; i++) if (kill[i]) B[i] = 0; return B;
  },
  comps(B, w, h) {
    const id = new Int32Array(w * h), out = [], q = new Int32Array(w * h); let c = 0;
    for (let s = 0; s < w * h; s++) if (B[s] && !id[s]) { let a = 0, b = 0; q[b++] = s; id[s] = ++c; let x0 = w, x1 = 0, y0 = h, y1 = 0; while (a < b) { const p = q[a++], x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let j = -1; j <= 1; j++) { const Y = y + j; if (Y < 0 || Y >= h) continue; for (let i = -1; i <= 1; i++) { const X = x + i; if (X < 0 || X >= w) continue; const n = Y * w + X; if (B[n] && !id[n]) { id[n] = c; q[b++] = n; } } } } out.push({ n: c, a: b, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 }); }
    return { id, out };
  },
  /** Строки: соседние пятна похожей высоты на одной линии. lo, hi — какой высоты бывают буквы. */
  lines(im, S, { r = 12, lo = 7, hi = 64 } = {}) {
    const { w, h } = im, B0 = Read.ink(im, S, r), B = Read.strip(B0.slice(), w, h, hi * 1.6 | 0), { id, out } = Read.comps(B, w, h), C = out.filter(c => c.h >= lo && c.h <= hi && c.w <= hi * 9 && c.a >= lo * 1.2 && (c.w <= c.h * 1.6 || c.a / (c.w * c.h) < .87) && c.a / (c.w * c.h) > .08), dots = out.filter(c => c.a >= 2 && c.w < hi * 1.2 && c.h < hi * .75);
    // «=» и дефис держат строку вместе: S=14,1 и кухня-гостиная, хотя сами ниже букв
    const bar = out.filter(c => c.w >= 3 && c.w >= c.h * 1.6 && c.w < hi && c.h < hi * .3 && c.h < lo * 3 && c.a / (c.w * c.h) > .55), two = new Set(); bar.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0); bar.forEach((a, i) => { for (let j = i + 1; j < bar.length && bar[j].y0 - a.y1 <= a.w * .8; j++) { const b = bar[j]; if (b.y0 - a.y1 < 1 || Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 1 < .75 * Math.max(a.w, b.w)) continue; two.add(a).add(b); C.push({ n: a.n, n2: b.n, soft: .95, a: a.a + b.a, x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: a.y0, y1: b.y1, w: Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0) + 1, h: b.y1 - a.y0 + 1 }); break; } }); for (const a of bar) if (!two.has(a) && a.h < lo * 1.5) C.push({ ...a, soft: .6 });
    const tie = (s, c) => { const y = (s.y0 + s.y1) / 2; return !c.soft && y > c.y0 + c.h * .2 && y < c.y1 - c.h * .12 && s.w < c.h * 1.1 && s.h < c.h * .65 && Math.max(c.x0 - s.x1, s.x0 - c.x1) < c.h * s.soft; };
    C.sort((a, b) => a.x0 - b.x0); const par = C.map((_, i) => i), root = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < C.length; i++) { const a = C[i]; for (let j = i + 1; j < C.length; j++) { const b = C[j]; if (b.x0 - a.x1 > hi * 1.2) break; if (a.soft || b.soft) { if (a.soft ? tie(a, b) : tie(b, a)) par[root(j)] = root(i); continue; } const H = Math.max(a.h, b.h), l = Math.min(a.h, b.h); if (l < H * .42 || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1 < l * .6 || b.x0 - a.x1 > H * .95) continue; par[root(j)] = root(i); } }
    const G = new Map(); C.forEach((c, i) => { const k = root(i); if (!G.has(k)) G.set(k, []); G.get(k).push(c); });
    const R = []; for (const L of G.values()) {
      if (L.every(c => c.soft)) continue; const hs = L.filter(c => !c.soft).map(c => c.h).sort((a, b) => a - b), H = hs[Math.floor(hs.length * .7)], x0 = Math.min(...L.map(c => c.x0)), x1 = Math.max(...L.map(c => c.x1)), y0 = Math.min(...L.map(c => c.y0)), y1 = Math.max(...L.map(c => c.y1)); if (x1 - x0 < H * .8 || y1 - y0 > H * 2.4) continue;
      const me = new Set(L), D = dots.filter(d => !me.has(d) && d.h < H * .75 && d.w < H * 1.2 && d.x0 >= x0 - H * .7 && d.x1 <= x1 + H * .9 && d.y0 >= y0 - H * .3 && d.y1 <= y1 + H * .4); R.push( /* точки, запятые, знак ² */ { x0: Math.min(x0, ...D.map(d => d.x0)), x1: Math.max(x1, ...D.map(d => d.x1)), y0: Math.min(y0, ...D.map(d => d.y0)), y1: Math.max(y1, ...D.map(d => d.y1)), H, ids: new Set([...L, ...D].flatMap(c => c.n2 ? [c.n, c.n2] : [c.n])), id });
    }
    // подпись пересекла створка или дуга двери: буквы за ней слиплись с линией. Смотрим, есть ли по строке дальше ещё штрихи, до стены
    for (const l of R) { const H = l.H, a = l.y0, b = l.y1, A = Math.max(0, a - H | 0), Z = Math.min(h - 1, b + H | 0), go = (x0, d) => { let end = x0, gap = 0; for (let x = x0 + d; x >= 0 && x < w && Math.abs(x - x0) < H * 13; x += d) { let n = 0, m = 0; for (let y = A; y <= Z; y++) if (B0[y * w + x]) { m++; if (y >= a && y <= b && B[y * w + x]) n++; } if (m > (Z - A + 1) * .9) break; if (n) { end = x; gap = 0; } else if (++gap > H * .95) break; } return Math.abs(end - x0) > H * .3 ? end : x0; }; const e0 = go(l.x0, -1), e1 = go(l.x1, 1); if (e0 < l.x0 || e1 > l.x1) l.ext = [e0, e1]; }
    return R;
  },
  /** Уменьшить или растянуть так же, как при обучении сети: треугольное окно, при сильном уменьшении — среднее по площади. */
  scale(T, w, h, nw, nh) {
    const cf = (n, m) => { const s = n / m, box = nh / h < .5, f = Math.max(1, s), R = (box ? .5 : 1) * f, O = []; for (let i = 0; i < m; i++) { const c = (i + .5) * s, a = Math.max(0, Math.floor(c - R + .5)), b = Math.min(n, Math.floor(c + R + .5)), k = []; let t = 0; for (let x = a; x < b; x++) { const d = (x + .5 - c) / f, v = box ? (d > -.5 && d <= .5 ? 1 : 0) : Math.max(0, 1 - Math.abs(d)); k.push(v); t += v; } O.push([a, k.map(v => v / t)]); } return O; };
    const X = cf(w, nw), Y = cf(h, nh), A = new Float32Array(nw * h), B = new Float32Array(nw * nh); for (let y = 0; y < h; y++) for (let x = 0; x < nw; x++) { const [a, k] = X[x]; let s = 0; for (let i = 0; i < k.length; i++) s += T[y * w + a + i] * k[i]; A[y * nw + x] = s; } for (let y = 0; y < nh; y++) { const [a, k] = Y[y]; for (let i = 0; i < k.length; i++) for (let x = 0; x < nw; x++) B[y * nw + x] += A[(a + i) * nw + x] * k[i]; } return B;
  },
  /** Вырезка для сети: высота 32, буквы 1, фон 0. Чужое вокруг букв закрашиваем; raw — оставляем как есть. */
  crop(im, L, raw) {
    const { x0, y0, x1, y1 } = L, h = y1 - y0 + 1, m = Math.max(2, Math.round(h * .09)), W = x1 - x0 + 1 + 2 * m, H = h + 2 * m, g = im.g, w = im.w, T = new Float32Array(W * H), V = []; let K = null;
    if (!raw) { K = new Uint8Array(W * H); const D = []; for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) if (i * i + j * j <= m * m + 1) D.push(j * W + i); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.ids.has(L.id[y * w + x])) { const p = (y - y0 + m) * W + x - x0 + m; for (const d of D) K[p + d] = 1; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[Math.min(im.h - 1, Math.max(0, y + y0 - m)) * w + Math.min(w - 1, Math.max(0, x + x0 - m))]; T[y * W + x] = v; if (!K || K[y * W + x]) V.push(v); }
    if (V.length < 9) return null; V.sort((a, b) => a - b); const a = V[V.length * .04 | 0], b = V[V.length * (K ? .86 : .8) | 0], f = 255 / Math.max(12, b - a); for (let i = 0; i < W * H; i++) T[i] = K && !K[i] ? 255 : Math.floor(Math.min(255, Math.max(0, (T[i] - a) * f)));
    const nw = Math.max(6, Math.round(W * 30 / H)); if (nw > 380) return null; const R = Read.scale(T, W, H, nw, 30), o = { w: nw + 2, g: new Float32Array((nw + 2) * 32) }; for (let y = 0; y < 30; y++) for (let x = 0; x < nw; x++) o.g[(y + 1) * o.w + x + 1] = 1 - R[y * nw + x] / 255; return o;
  },

  // ---------- сеть ----------
  net: null,
  /** Собрать движок. В приложении для Android страница его собрать не может (правило безопасности «только свои файлы»), зато может отдельный поток: он вернёт готовый. */
  async engine(bin) {
    try { return (await WebAssembly.instantiate(bin, {})).instance; } catch (e) { if (typeof Worker === 'undefined') throw e; }
    const m = await new Promise((ok, no) => { const w = new Worker('js/readmod.js'), end = (f, v) => { clearTimeout(t); w.terminate(); f(v); }, t = setTimeout(() => end(no, Error('wasm')), 15000); w.onmessage = e => e.data instanceof WebAssembly.Module ? end(ok, e.data) : end(no, Error(e.data)); w.onerror = () => end(no, Error('wasm')); w.postMessage(bin); }); return WebAssembly.instantiate(m, {});
  },
  /** Загрузить движок и веса: быстрый с векторными командами, на старых телефонах обычный. */
  async load() {
    if (Read.net) return Read.net; const o = ReadW, un = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }, fast = un(o.simd), bin = WebAssembly.validate(fast) ? fast : un(o.plain), x = (await Read.engine(bin)).exports;
    const q = new Int8Array(un(o.q).buffer), f = new Float32Array(un(o.f).buffer), M = x.memory.buffer, W = new Float32Array(M, x.weights(), 262144 * 2), op = new Int32Array(M, x.ops(), 256), N = o.cls.length + 1; let a = 0, b = 0, c = 0; op.set(o.ops); op[250] = N;
    for (const [kind, n, m] of o.parts) { const s = f.subarray(b, b + n), e = f.subarray(b + n, b + 2 * n); b += 2 * n; if (kind === 'd') for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) W[c + i * n + j] = q[a + i * n + j] * s[j]; else for (let g = 0; g < n; g += 8) for (let i = 0; i < m; i++) for (let j = 0; j < 8; j++) W[c + g * m + i * 8 + j] = q[a + g * m + i * 8 + j] * s[g + j]; a += n * m; c += n * m; W.set(e, c); c += n; }
    return Read.net = (g, w) => { const S = w + 2 + (w & 1), I = new Float32Array(M, x.image(), S * 34); I.fill(0); for (let y = 0; y < 32; y++) I.set(g.subarray(y * w, y * w + w), (y + 1) * S + 1); const T = (w + 1) >> 1; return { T, N, y: new Float32Array(M, x.run(w), T * N) }; };
  },
  /** Буквы из оценок сети. p — средняя уверенность, lo — уверенность в самой слабой букве. */
  text(c) {
    const { T, N, y } = Read.net(c.g, c.w), O = []; let q = 0, z = 0, n = 0; for (let t = 0; t < T; t++) { let b = 0, m = -1e9; for (let i = 0, k = t * N; i < N; i++) if (y[k + i] > m) { m = y[k + i]; b = i; } let e = 0; for (let i = 0, k = t * N; i < N; i++) e += Math.exp(y[k + i] - m); const p = 1 / e; if (b && b === q) O[O.length - 1][1] = Math.max(O[O.length - 1][1], p); else if (b) O.push([ReadW.cls[b - 1], p, t]); if (b || q) { z += Math.log(p); n++; } q = b; }
    return { s: O.map(o => o[0]).join('').replace(/ +/g, ' ').trim(), p: n ? Math.exp(z / n) : 0, lo: O.reduce((m, o) => o[0] === ' ' ? m : Math.min(m, o[1]), 1), v: O.reduce((a, o) => o[0] === ' ' ? a : a + o[1] - .55, 0) };
  },
  /** Прочитать строку несколькими способами и взять то, что повторяется увереннее всего. */
  best(im, L, first) {
    const T = new Map(), add = c => { if (!c) return; const t = Read.text(c); if (!t.s) return; const o = T.get(t.s) || { ...t, w: 0 }; o.w += t.p * t.p * (.4 + .6 * t.lo); if (t.p > o.p) { o.p = t.p; o.lo = t.lo; } T.set(t.s, o); }; add(first);
    const one = [...T.values()][0]; if (one && one.lo > .93 && one.p > .9) return one; const pad = d => ({ x0: L.x0 - d, y0: L.y0 - d, x1: L.x1 + d, y1: L.y1 + d }); add(Read.crop(im, L, true)); add(Read.crop(im, pad(1), true)); if (L.y1 - L.y0 > 16) add(Read.crop(im, pad(-1), true)); if (L.y1 - L.y0 > 20) add(Read.crop(im, pad(-2), true));
    let b = null; for (const t of T.values()) if (!b || t.w > b.w) b = t; if (b) b.o = [...T.values()].filter(t => t !== b && t.p > .6).sort((x, y) => y.w - x.w).slice(0, 3).map(t => t.s); return b; // o: другие прочтения, если уверенности мало
  },
  /** Все надписи картинки: место в точках картинки, прочитанное и смысл. im: { w, h, g }. */
  * plan(im) {
    const { w, h, g } = im, S = Read.sums(im), T = [], put = (l, r) => { if (r && r.s && r.p > .3) T.push({ x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1, x: (l.x0 + l.x1) / 2, y: (l.y0 + l.y1) / 2, h: l.H, s: r.s, p: r.p, lo: r.lo, v: r.v, o: r.o }); }; yield .04;
    const L = Read.lines(im, S); yield .1; L.push(...Read.lines(im, S, { r: 28, lo: 16 })); yield .16;
    // светлое на тёмном: белые буквы и подписи со светлой каймой на тёмной мебели
    const inv = { w, h, g: g.map(v => 255 - v) }, S2 = Read.sums(inv), dark = l => { const d = Math.max(2, Math.round((l.y1 - l.y0) * .22)); let s = 0, n = 0; for (const y of [l.y0 - d, l.y1 + d]) if (y >= 0 && y < h) for (let x = Math.max(0, l.x0); x <= Math.min(w - 1, l.x1); x += 2) { s += g[y * w + x]; n++; } for (const x of [l.x0 - d, l.x1 + d]) if (x >= 0 && x < w) for (let y = l.y0; y <= l.y1; y += 2) { s += g[y * w + x]; n++; } return n && s / n < 135; };
    const M = [...Read.lines(inv, S2, { r: 14 }), ...Read.lines(inv, S2, { r: 28, lo: 16 })].filter(l => l.y1 - l.y0 > 9 && dark(l)), N = L.length + M.length; yield .24;
    for (let i = 0; i < N; i++) { if (i % 5 === 4) yield .24 + .76 * i / N; const l = i < L.length ? L[i] : M[i - L.length]; if (i < L.length) {
        const t = Read.best(im, l, Read.crop(im, l)); put(l, t); if (!l.ext || !t || t.v < .35) continue; let b = t, q = l; const [e0, e1] = l.ext;
        for (const [x0, x1] of e0 < l.x0 && e1 > l.x1 ? [[e0, e1], [l.x0, e1], [e0, l.x1]] : [[e0, e1]]) { const z = { ...l, x0, x1 }, c = Read.crop(im, z, true), u = c && Read.text(c); if (u && u.v > b.v + .3 && u.p > .6) { b = u; q = z; } } if (b !== t) put(q, b);
      } else { const a = Read.crop(inv, l), b = a && Read.text(a), c = Read.best(im, l); put(l, b && b.s && (!c || b.p > c.p) ? b : c); } }
    // одну надпись находим несколькими способами: берём ту, где уверенно прочитано больше букв
    const val = t => t.v, same = (o, t) => Math.min(o.x1, t.x1) - Math.max(o.x0, t.x0) > .5 * Math.min(t.x1 - t.x0, o.x1 - o.x0) && Math.min(o.y1, t.y1) - Math.max(o.y0, t.y0) > .5 * Math.min(t.y1 - t.y0, o.y1 - o.y0); T.sort((a, b) => val(b) - val(a)); const O = []; for (const t of T) if (!O.some(o => same(o, t))) O.push(t);
    // or: какой площадь выходит в других прочтениях. Верим им, только если сходится с найденной комнатой
    const R = O.map(({ o, ...t }) => { const r = { ...t, ...Read.parse(t.s) }, num = q => q.m2 ?? q.num; if (t.lo > .93 && t.p > .9) return r; const A = [...(o || []), ...T.filter(u => u !== t && u.p > .5 && same(t, u)).flatMap(u => [u.s, ...(u.o || [])])].map(Read.parse), or = [...new Set(A.map(num))].filter(v => v > .4 && v !== num(r)).slice(0, 4); if (num(r) != null && or.length) r.or = or; return r; }); return [...R, ...Read.again(im, R)];
  },
  /** Второй взгляд: на плане комнаты подписаны, а у этой нашлась только площадь или только название. Недостающее стоит строкой выше или ниже: читаем это место несколькими вырезками, верим, если две сошлись. */
  again(im, R) {
    const S = Read.signs(R), val = s => s.m2 != null || s.num != null || s.per != null, out = []; if (S.filter(s => s.name).length < 2 || S.filter(val).length < 2) return out;
    for (const s of S) {
      const up = !s.name; if (!up && val(s)) continue; const L = s.L.slice().sort((a, b) => a.y0 - b.y0), t = up ? L[0] : L[L.length - 1], h = t.y1 - t.y0, c = (t.x0 + t.x1) / 2, W = t.x1 - t.x0, seen = new Map();
      for (const g of [0, .2]) for (const k of up ? [1, 1.4, 2] : [.6, .85, 1.1]) {
        const a = 1.1 * h, y = up ? t.y0 - g * h - a : t.y1 + g * h, b = { x0: Math.round(c - W * k / 2), x1: Math.round(c + W * k / 2), y0: Math.round(y), y1: Math.round(y + a) }; if (b.x0 < 2 || b.y0 < 2 || b.x1 > im.w - 3 || b.y1 > im.h - 3 || R.some(q => (q.name || q.m2 != null || q.num != null) && !s.L.includes(q) && Math.min(q.x1, b.x1) - Math.max(q.x0, b.x0) > 0 && Math.min(q.y1, b.y1) - Math.max(q.y0, b.y0) > .3 * Math.min(a, q.y1 - q.y0))) continue;
        const q = Read.crop(im, b, true), r = q && Read.text(q); if (!r || r.p < .8) continue; const m = Read.parse(r.s), key = up ? m.name && r.s.length > 3 && m.name.d < 2 && m.name.type + m.name.n : m.m2 ?? (/,/.test(r.s) ? m.num : null); if (!key) continue; const e = seen.get(key) || { n: 0, p: 0 }; e.n++; if (r.p > e.p) Object.assign(e, { p: r.p, t: { ...b, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, h: t.h, s: r.s, p: r.p, lo: r.lo, v: r.v, ...m } }); seen.set(key, e);
      }
      const best = [...seen.values()].sort((a, b) => b.n - a.n || b.p - a.p)[0]; if (best && best.n > 1) out.push(best.t);
    } return out;
  },

  // ---------- смысл ----------
  /** Скелет: то же сведение похожих букв, что было при обучении. */
  sk: (() => {
    const M = {}, put = (a, b) => [...a].forEach((c, i) => { M[c] = [...b][i] ?? [...b][0]; }); put('.;·', ',,,'); put('–—−', '---'); put('×*✕', 'ххх'); put('ёЁ', 'ее'); put('[]{}', '()()'); put('ABCEHKMOPTXYIІ', 'авсенкмортхуll'); put('aceKkopxyhiıİ', 'асеккорхуһііl'); put('əƏöÖüÜşŞçÇğĞ', 'әәооuussссgg'); put('ҳҲӯЎҮҰҺ³', 'ххўўүұһ²');
    const ok = new Set('0123456789,:-+/()=²№ абвгдежзийклмнопрстуфхцчшщъыьэюяәғқңөұүһіўbdfgjlmnqrstuvwz');
    return s => { let o = ''; for (let c of s) { c = M[c] || c; if (!ok.has(c)) c = c.toLowerCase(); c = M[c] || c; if (ok.has(c)) o += c; } return o.replace(/ +/g, ' ').trim(); };
  })(),
  /** Как комнаты подписывают на планах: вид, номер названия в справочнике, слова. */
  WORDS: `kitchen1 Кухня-гостиная|Гостиная-кухня|Гостинная-кухня|Кухня-столовая|Кухня-ниша|Кухня-студия|Студия|Kitchen-living|Oshxona-mehmonxona;kitchen0 Кухня|Кух.|Столовая|Ас үй|Асхана|Ашкана|Oshxona|Ошхона|Mətbəx|Kitchen|Mutfak|Dining room;bath0 Ванная|Ванная комната|Ван.|Жуынатын бөлме|Ванна бөлмесі|Жуунучу бөлмө|Hammom|Ҳаммом|Hamam|Bathroom|Bath|Banyo|Сауна|Парная;bath1 Санузел|С/у|С.у.|Сан.узел|Сан. уз.|Совмещенный санузел|Гостевой санузел|Санторап|Sanuzel|Санвузел;bath2 Душевая|Shower;wc0 Туалет|Туал.|Уборная|Дәретхана|Даараткана|Ажаткана|Прыбіральня|Hojatxona|Ҳожатхона|Tualet|WC|W.C.|Toilet;hall0 Прихожая|Прих.|Тамбур|Вестибюль|Прихожая-холл|Кіреберіс|Кире бериш|Пярэдні пакой|Прыхожая|Вітальня|Dahliz|Dəhliz|Entrance|Entry|Antre;hall1 Коридор|Кор.|Дәліз|Калідор|Koridor|Hallway|Corridor;hall2 Холл|Хол|Hall;store0 Гардероб|Гардеробная|Гард.|Киім бөлмесі|Гардэроб|Garderob|Qarderob|Wardrobe|Closet;store1 Кладовая|Кладовка|Кат.|Постирочная|Прачечная|Подсобка|Подсобное помещение|Хозблок|Хоз. помещение|Қойма|Кладоўка|Anbar|Storage|Laundry;balcony0 Балкон|Балк.|Balkon|Balcony|Eyvan;balcony1 Лоджия|Лодж.|Лоджыя|Loggia;tech0 Котельная|Бойлерная|Топочная;tech1 Техническое помещение|Тех. помещение|Серверная;garage0 Гараж|Garage;stairs0 Лестница|Лестничная клетка;out0 Терраса|Веранда|Terrace;out2 Крыльцо;room0 Гостиная|Гостинная|Гост.|Зал|Қонақ бөлме|Қонақ бөлмесі|Қонақжай|Конок бөлмө|Мейманкана|Mehmonxona|Меҳмонхона|Qonaq otağı|Living room|Living|Living area|Salon|Zal;room1 Спальня|Спал.|Мастер-спальня|Спальня родителей|Спальня гостевая|Жатын бөлме|Жатын бөлмесі|Уктоочу бөлмө|Yotoqxona|Ётоқхона|Yataq otağı|Bedroom|Master bedroom;room2 Детская|Дет.|Детская комната|Игровая|Балалар бөлмесі|Балдар бөлмөсү|Дзіцячая|Bolalar xonasi|Болалар хонаси|Uşaq otağı|Kids room;room3 Кабинет|Библиотека|Kabinet|Office|Study;room4 Комната|Жилая комната|Жилая|Жилая ком.|Общая комната|Гостевая|Бөлме|Бөлмө|Xona`,
  dic: null,
  lev: (a, b, top = 9) => { if (Math.abs(a.length - b.length) > top) return 99; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; let m = i; for (let j = 1; j <= b.length; j++) { const v = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); q.push(v); if (v < m) m = v; } if (m > top) return 99; p = q; } return p[b.length]; },
  /** Комната, похожая на прочитанное слово: прощаем одну ошибку на четыре буквы. */
  word(s) {
    const only = t => t.replace(/[^a-zа-яәғқңөұүһіў]/g, ''); Read.dic = Read.dic || Read.WORDS.split(';').flatMap(g => { const i = g.indexOf(' '), [, type, n] = g.slice(0, i).match(/(\D+)(\d)/); return g.slice(i + 1).split('|').flatMap(w => [...new Set([w, w.toUpperCase()].map(v => only(Read.sk(v))))].map(k => ({ type, n: +n, k, dot: w.length < 6 && w.endsWith('.') }))); }); // заглавные латинские похожи на другие буквы, чем строчные
    const t = only(s); let b = null; if (t.length < 2) return null; const see = (q, part) => { for (const w of Read.dic) { const n = w.k.length; if (part && n < 5) continue; const lim = w.dot || n < 4 || part && n < 8 ? 0 : n < 6 ? 1 : Math.floor(n / (part ? 5 : 4)), d = Read.lev(q, w.k, lim); if (d <= lim && (!b || d < b.d || d === b.d && n > b.k.length)) b = { ...w, d }; } };
    see(t); if (!b) for (const p of s.split(/[ ,:()+/-]+/)) if (only(p).length > 4) see(only(p), true); // «спальня с балконом», «детская 2»
    return b;
  },
  /** Смысл строки: m2 — площадь, per — периметр, name — комната, num — число без подписи, mm — размер, len — метры, h — высота, total — общая площадь, alt — чем могло быть число, если потерялась запятая. */
  parse(s) {
    const o = {}, n = v => parseFloat(v.replace(/ /g, '').replace(',', '.')), F = '(^|[^\\d,])', N = '(\\d{1,5}(?: ?, ?\\d{1,3})?)', cut = (m, a = '') => { t = t.slice(0, m.index) + a + ' ' + t.slice(m.index + m[0].length); }; let t = ' ' + s + ' ', m;
    const val = v => { v = v.replace(/ /g, ''); if (v.includes(',') || v.length < 3) return n(v); o.alt = [n(v.slice(0, -2) + ',' + v.slice(-2)), n(v.slice(0, -1) + ',' + v.slice(-1)), ...(v.length > 3 ? [n(v.slice(0, -3) + ',' + v.slice(-2)), n(v.slice(0, -2) + ',' + v.slice(-1))] : [])]; return v.length > 3 ? o.alt[0] : n(v); };
    t = t.replace(/^( (?:s ?[=:]? ?)?)(\d{1,3} ?, ?\d{1,2}) ?[мm]{2} ?²/, (a, b, c) => [1.5, 2.5].includes(n(c)) ? a : b + c + ' м²'); // широкая «м» прочиталась дважды; 1,5 и 2,5 мм² — это кабель
    t = t.replace(/(^ |[^а-яa-z\d²] ),\d{1,2}(?= ?[мm] ?²)/, '$1'); // «,8 м²»: первую цифру закрыла мебель, такому числу не верим
    if ((m = t.match(/(?:^|[^\d,])(\d{1,2} ?, ?\d{1,2}|\d{2,5}) ?[мm]{0,2} ?[хx×] ?(\d{1,2} ?, ?\d{1,2}|\d{2,5}) ?(?:[мm]{1,2}|с[мm])?(?![\d,])/))) { const a = n(m[1]), b = n(m[2]), u = Math.max(a, b) >= 1000 ? 1000 : Math.max(a, b) > 30 ? 100 : 1; if (Math.min(a, b) / u >= 1 && Math.max(a, b) / u < 30) o.wh = [a / u, b / u]; else o.item = true; cut(m); } // «285×280»: длина и ширина комнаты; «60×45» — мебель
    if (/общ|жил\S* пл|итог|всего|total/.test(t) && /\d/.test(t)) o.total = true;
    if ((m = t.match(new RegExp(`(?:^|[^а-яa-z])(?:р|п|l|пер[а-я]{0,8})(?:пот|ст|пл|пол|п)? ?,? ?[=:-]? ?${N} ?(?:[мm] ?,? ?(?:п|пог)?\\b|п ?,? ?[мm]|[мm])?(?![²\\d])`))) && (/[=:]|пер/.test(m[0]) || /[мm]|,\d/.test(m[0])) && !/^ ?²/.test(t.slice(m.index + m[0].length))) { o.per = n(m[1]); cut(m); }
    else if ((m = t.match(new RegExp(`${F}${N} ?(?:[мm] ?[,/]? ?п(?:ог)?|п ?[,/]? ?[мm]|пог ?,? ?[мm])(?![а-я])`)))) { o.per = n(m[2]); cut(m, m[1]); }
    if ((m = t.match(new RegExp(`${F}(?:s[а-я]{0,5}|площад\\S*|пл)? ?,? ?[=:-]? ?${N} ?(?:[мm] ?[²2](?!\\d)|кв ?,? ?[мm]|[мm] ?,? ?кв|sq ?,? ?m)`)))) { o.m2 = val(m[2]); cut(m, m[1]); }
    else if ((m = t.match(new RegExp(`(^|[^а-яa-z])(?:s(?:[а-я]{0,5}| помещ\\S*| потолка)|площад\\S*|пл) ?,? ?[=:-]? ?${N}(?![\\dх])`))) && !(/\d/.test(m[1]) && !m[2].includes(','))) { o.m2 = val(m[2]); cut(m); }
    if (o.per != null && o.m2 == null && (m = t.match(/(?:^|[ (,;])(\d{1,3} ?, ?\d{1,2})(?=[ ,;/)])/))) { o.m2 = n(m[1]); cut(m); } else if (o.m2 != null && o.per == null && (m = t.match(/(?:^|[ (,;/])(\d{1,2} ?, ?\d{1,2}) ?[мm]?,? /))) { o.per = n(m[1]); cut(m); }
    if (o.m2 == null && o.per == null && (m = t.match(/^ ?(\d{1,3} ?, ?\d{1,2}) ?\/ ?(\d{1,2} ?, ?\d{1,2}) ?[мm]?,? ?$/))) { o.m2 = n(m[1]); o.per = n(m[2]); t = ''; }
    if ((m = t.match(/(?:^|[^а-яa-z])[нһ] ?[=:-]? ?(\d{4}|\d ?, ?\d{1,3})/))) { const v = n(m[1]); o.h = v > 100 ? v / 1000 : v; cut(m); }
    const w = Read.word(t.trim()); if (w) o.name = { type: w.type, n: w.n, d: w.d };
    const r = t.trim().replace(/^[(),:=/-]+|[(),:=/-]+$/g, '').trim(); if (o.m2 == null && o.per == null) { if (/^\d{1,3} ?, ?\d{1,2}$/.test(r)) o.num = n(r); else if (o.name && (m = r.match(/(?:^|[ :-])(\d{1,3} ?, ?\d{1,2})$/))) o.num = n(m[1]); else if (/^\d{1,2} ?\d{3}$|^\d{3}$/.test(r)) { o.mm = n(r); val(r); } else if (/^\d{1,2}$/.test(r)) o.int = +r; else if ((m = r.match(/^(\d{1,2} ?, ?\d{1,3}) ?[мm]$/))) o.len = n(m[1]); }
    return o;
  },

  // ---------- подписи и комнаты ----------
  /** Надписи PDF, где текст уже есть: куски одной строки склеиваем, двойные (с тенью) убираем. x, y — середина куска, w — ширина. */
  rows(T) {
    const L = [], S = T.filter(t => !t.up && t.w > 0).sort((a, b) => a.x - a.w / 2 - b.x + b.w / 2); for (const t of S) { const x0 = t.x - t.w / 2, x1 = t.x + t.w / 2; if (L.some(l => l.I.some(q => q.s === t.s && Math.abs(q.x - t.x) < t.h * .5 && Math.abs(q.y - t.y) < t.h * .5))) continue; const l = L.find(l => Math.abs(l.y - t.y) < .4 * t.h && x0 - l.x1 < .9 * t.h && x0 > l.x1 - .6 * t.h && Math.min(l.h, t.h) > .6 * Math.max(l.h, t.h)); if (l) { l.s += (x0 - l.x1 > .15 * t.h ? ' ' : '') + t.s; l.x1 = x1; l.I.push(t); } else L.push({ s: t.s, x0, x1, y: t.y, h: t.h, I: [t] }); }
    return L.map(l => { const s = Read.sk(l.s); return { s, raw: l.s, p: 1, x0: l.x0, x1: l.x1, y0: l.y - l.h * .5, y1: l.y + l.h * .5, x: (l.x0 + l.x1) / 2, y: l.y, h: l.h * .72, ...Read.parse(s) }; });
  },
  /** Название комнаты, как оно написано в PDF: без номера впереди и площади сзади. */
  title(s) { const t = String(s || '').replace(/^\s*(?:№\s*)?\d+(?:[.,]\d+)*[.)]?\s*/, '').replace(/[\s,;:·—–-]*(?:s\s*=\s*)?\d+(?:[.,]\d+)?\s*(?:м|m|кв)?.*$/i, '').trim(); return t.length < 3 || t.length > 32 ? '' : t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t[0].toUpperCase() + t.slice(1); },
  /** Строки друг под другом — одна подпись: «Спальня», под ней «18,71 м²», ниже «P=17,4 м». x, y — середина подписи. */
  signs(L) {
    L = L.map(t => ({ ...t })); for (const u of L) if (/^[мm] ?[²2]$/.test(u.s)) { const a = L.filter(t => t.num != null && Math.abs(t.y - u.y) < .5 * Math.max(t.h, u.h) && u.x0 - t.x1 > -.3 * t.h && u.x0 - t.x1 < 1.8 * t.h).sort((a, b) => b.x1 - a.x1)[0]; if (a) { a.m2 = a.num; a.num = null; a.x1 = Math.max(a.x1, u.x1); a.x = (a.x0 + a.x1) / 2; } } // «12,5» и «м²» прочитались порознь
    const U = L.filter(t => !t.total && t.p > .55 && (t.name || t.m2 != null || t.per != null || t.num != null || t.len != null || t.mm != null || t.wh)).sort((a, b) => a.y - b.y).filter(t => !(t.name && t.m2 == null && t.per == null && t.num == null && L.some(u => u.item && u.y > t.y && u.y0 - t.y1 < (t.y1 - t.y0) * 1.3 && Math.abs(u.x - t.x) < t.y1 - t.y0))), out = [], K = ['name', 'm2', 'per', 'num', 'len', 'mm', 'alt', 'or', 'wh'];
    const by = (b, t) => { const H = Math.max(b.h, t.h), g = Math.max(t.y0 - b.y1, b.y0 - t.y1), w = Math.min(b.x1, t.x1) - Math.max(b.x0, t.x0); return Math.min(b.h, t.h) > H * .42 && (g < H * 1.5 && g > -H * .6 && w > .35 * Math.min(b.x1 - b.x0, t.x1 - t.x0) || Math.abs(b.y - t.y) < H * .5 && w < H * .3 && w > -H * (b.wh || t.wh ? 3.6 : 2.2)); };
    for (const t of U) {
      const s = out.find(s => s.L.some(b => by(b, t)) && !(t.name && s.name) && !(t.m2 != null && s.m2 != null) && !(t.per != null && s.per != null) && !(t.num != null && (s.num != null || s.m2 != null)));
      if (s) { s.L.push(t); for (const k of K) if (t[k] != null && s[k] == null) s[k] = t[k]; } else { const o = { L: [t] }; for (const k of K) o[k] = t[k]; out.push(o); }
    }
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (!(a.wh || b.wh) || a.name && b.name || a.wh && b.wh || a.per != null && b.per != null || (a.m2 ?? a.num) != null && (b.m2 ?? b.num) != null || !a.L.some(p => b.L.some(q => by(p, q)))) continue; a.L.push(...b.L); for (const k of K) if (b[k] != null && a[k] == null) a[k] = b[k]; out.splice(j, 1); i = -1; break; } // «3,8 м² · 187×205»: размер связывает площадь с названием
    for (const s of out) if (s.wh) { const v = s.wh[0] * s.wh[1]; if (s.m2 == null && s.num != null && Math.abs(s.num / v - 1) < .15) { s.m2 = s.num; s.num = null; } else if (s.m2 == null && s.num == null && s.per == null && s.name) s.m2 = Math.round(v * 100) / 100; if (!(s.m2 > .4) || Math.abs(Math.log(v / s.m2)) > .3) s.wh = null; }
    { const V = out.map(s => Read.area(s)).filter(Boolean).sort((a, b) => a - b), q = V[V.length >> 1]; for (const s of out) if (s.num > 90 && V.length > 3 && s.num > 6 * q) s.num = s.or = null; } // «175×55» прочиталось как 175,55
    const val = s => Read.area(s), all = sum(out, val); if (out.filter(val).length > 3) for (const s of out) if (val(s) && !s.name && Math.abs(val(s) / (all - val(s)) - 1) < .06) out.splice(out.indexOf(s), 1); // число равно сумме остальных — это общая площадь
    return out.filter(s => s.name || s.m2 != null || s.per != null || s.num != null).map(s => { const x0 = Math.min(...s.L.map(t => t.x0)), x1 = Math.max(...s.L.map(t => t.x1)), y0 = Math.min(...s.L.map(t => t.y0)), y1 = Math.max(...s.L.map(t => t.y1)); const nm = s.L.find(t => t.name && t.raw), t = nm && Read.title(nm.raw); return { ...s, ...(t ? { t } : {}), x: (x0 + x1) / 2, y: (y0 + y1) / 2, x0, x1, y0, y1 }; });
  },
  /** Таблица «номер, название, площадь» рядом с планом: названия одно под другим, числа на тех же строках. L — строки. Возвращает { rows: [{ type, n, m2 }], box } или null. */
  table(L) {
    const hh = t => t.y1 - t.y0, val = t => t.m2 ?? t.num ?? t.int, N = L.filter(t => t.name && !t.total && t.p > .5), V = L.filter(t => !t.name && t.p > .5 && val(t) > .4 && val(t) < 400), R = N.map(a => { const own = a.m2 ?? a.num, H = hh(a), Q = own != null ? [a] : V.filter(v => Math.abs(v.y - a.y) < .6 * Math.max(H, hh(v)) && v.x0 > a.x1 - .5 * H && v.x0 - a.x1 < 30 * H).sort((p, q) => (p.int != null) - (q.int != null) || p.x0 - q.x0); return { a, v: Q[0] || null }; });
    let best = null; for (const { a } of R) { const H = hh(a), G = R.filter(o => Math.abs(hh(o.a) / H - 1) < .5 && (Math.abs(o.a.x0 - a.x0) < 1.6 * H || Math.abs(o.a.x - a.x) < 1.2 * H)).sort((p, q) => p.a.y - q.a.y), i = G.findIndex(o => o.a === a); let s = i, e = i; while (s > 0 && G[s].a.y - G[s - 1].a.y < 5 * H) s--; while (e < G.length - 1 && G[e + 1].a.y - G[e].a.y < 5 * H) e++; const B = G.slice(s, e + 1), W = B.filter(o => o.v), X = W.map(o => o.v.x).sort((p, q) => p - q), m = X[X.length >> 1], K = W.filter(o => Math.abs(o.v.x - m) < 3 * H); if (B.length > 2 && K.length > 1 && K.length >= .5 * B.length && (!best || K.length > best.K.length)) best = { B, K, H }; }
    if (!best) return null; const { B, K, H } = best, A = B.map(o => o.a), Y = A.map(t => t.y); return { rows: B.map(o => ({ type: o.a.name.type, n: o.a.name.n, m2: K.includes(o) ? val(o.v) : null })), box: [Math.min(...A.map(t => t.x0)) - 6 * H, Math.min(...Y) - 3.5 * H, Math.max(...K.map(o => o.v.x1), ...A.map(t => t.x1)) + 1.5 * H, Math.max(...Y) + 3.5 * H] };
  },
  /** Площадь из подписи. a — сколько вышло по стенам: если запятая потерялась, берём то прочтение, которое сходится. */
  area(s, a) { const v = s.m2 > .4 ? s.m2 : s.num > .4 ? s.num : 0; if (!a || !s.alt && !s.or || v && Math.abs(Math.log(a / v)) < .2) return v; return [...(s.alt || []), ...(s.or || [])].find(x => x > .4 && Math.abs(Math.log(a / x)) < .1) || v; },
  perim: p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + hyp(b.x - a.x, b.y - a.y); }, 0),
  /** Масштаб по подписям: в комнате с одной подписью точек в метре √(площадь в точках / м²). Верим, когда комнаты сходятся между собой. */
  vote(rooms, signs, k0) {
    const V = []; rooms.forEach((r, n) => { const I = k0 ? Rec.inner(r.pts, k0, signs) : signs.filter(s => Geo.inside(r.pts, s)), s = k0 ? Rec.one(r.pts, I, k0) : I.length === 1 && I[0]; if (!s) return; const A_ = Geo.area(r.pts), put = (k, w) => V.push({ k, w, n, s }); const a = Read.area(s, k0 && A_ / k0 / k0), e = s.wh && Rec.whk(r.pts, s.wh); if (e && e[1] < .06) put(e[0], 1.4); else if (a) put(Math.sqrt(A_ / a), e ? .5 : s.m2 > .4 ? 1 : .6); if (s.per > 2) put(Read.perim(r.pts) / s.per, .8); });
    let best = null; for (const v of V) { const N = V.filter(u => Math.abs(Math.log(u.k / v.k)) < .075), w = [...new Set(N.map(u => u.n))].reduce((a, n) => a + Math.max(...N.filter(u => u.n === n).map(u => u.w)), 0) - sum(N, u => Math.abs(Math.log(u.k / v.k))); if (!best || w > best.w) best = { w, N }; }
    if (!best) return null; const N = best.N.slice().sort((a, b) => a.k - b.k), all = sum(N, u => u.w); let a = 0, k = N[0].k; for (const u of N) { a += u.w; k = u.k; if (a >= all / 2) break; } return { k, w: best.w, n: new Set(N.map(u => u.n)).size, of: new Set(V.map(u => u.n)).size };
  },
};
if (typeof module !== 'undefined') module.exports = { Read };
