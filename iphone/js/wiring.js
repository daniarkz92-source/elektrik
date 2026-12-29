'use strict';
// Щит с проводами: что с чем соединено и где лежит каждый провод. Здесь только расчёт, рисунок в wdraw.js, экран в wview.js.
// Единица длины — один модуль на рейке. Приборы стоят в том же порядке, что на вкладке «Вид».
//
// Как идут провода: ввод → вводной автомат → счётчик → реле → противопожарное УЗО → кросс-модуль → УЗО → гребёнка → автоматы.
// Ноль у каждого УЗО свой, земля общая. Провода лежат в каналах над рядами и под рядами, между рядами проходят
// в щелях между приборами или по бокам щита.

const WRH = 4.7, WRG = .3; // высота прибора и шаг между проводами, в модулях

const Wiring = { memo: new WeakMap(), of(p, c) { let w = Wiring.memo.get(c); if (!w) Wiring.memo.set(c, w = makeWiring(p, c)); return w; } };

/** Зажимы прибора: имя → [x от левого края, 0 сверху или 1 снизу]. i0… вход, o0… выход, iN и oN ноль, A1 и A2 катушка. */
function wTerms(m, ph3) {
  const T = {}, w = m.mod, put = (n, x, s) => { T[n] = [x, s]; }, poles = (n, N) => { for (let i = 0; i < n; i++) { put('i' + i, i + .5, 0); put('o' + i, i + .5, 1); } if (N) { put('iN', n + .5, 0); put('oN', n + .5, 1); } };
  if (m.k === 'main') poles(ph3 ? 3 : 1, !ph3);
  else if (m.k === 'meter') (ph3 ? ['i0', 'o0', 'i1', 'o1', 'i2', 'o2', 'iN', 'oN'] : ['i0', 'o0', 'iN', 'oN']).forEach((k, i, l) => put(k, w * (i + .5) / l.length, 1)); // клеммы 1…4 или 1…8 внизу
  else if (m.k === 'spd') { for (let i = 0; i < w - 1; i++) put('i' + i, i + .5, 0); put('iN', w - .5, 0); put('PE', w / 2, 1); }
  else if (m.k === 'relay') { put('i0', .5, 0); put('iN', 1.5, 0); put('o0', .5, 1); }
  else if (m.k === 'fire' || m.k === 'rcd' || m.k === 'rcbo') poles(w - 1, true);
  else if (m.k === 'time') { put('i0', .36, 0); put('iN', .98, 0); put('c', 1.62, 0); put('o', 1.62, 1); }
  else if (m.k === 'mst' || m.k === 'km' || m.k === 'imp') { const n = w === 1 ? 1 : m.poles, q = w === 1 ? .46 : w / (n + 1); for (let i = 0; i < n; i++) { put('i' + i, w === 1 ? .27 : q * (i + .5), 0); put('o' + i, w === 1 ? .27 : q * (i + .5), 1); } put('A1', w === 1 ? .73 : w - q / 2, 0); put('A2', w === 1 ? .73 : w - q / 2, 1); }
  else poles(w, false);
  return T;
}

function makeWiring(p, c) {
  const P_ = c.panel, ph3 = P_.ph3, F = ph3 ? ['L', 'L2', 'L3'] : ['L'], inS = c.cnt.inS, off = g => P_.master && !g.keep, fs = ph => ph3 ? (ph || 'A').split('').map(x => F['ABC'.indexOf(x)]) : ['L'];
  const dev = [], byG = new Map(), rows = P_.rows.map((row, r) => row.map((m, i) => { const all = ['main', 'meter', 'spd', 'fire', 'mst'].includes(m.k), d = { id: 'd' + dev.length, m, k: m.k, r, i, w: m.mod, t: wTerms(m, ph3), f: all ? F : m.k === 'cbr' ? [F[0]] : fs(m.g ? m.g.phase : m.of ? m.of.phase : m.phase) }; dev.push(d); if (m.g) byG.set(m.g, d); return d; }));
  const one = k => dev.filter(d => d.k === k), [main] = one('main'), [meter] = one('meter'), [spd] = one('spd'), relay = one('relay'), [fire] = one('fire'), [mst] = one('mst'), [cbr] = one('cbr'), T_ = (d, t) => `${d.id}.${t}`;

  // ---------- что с чем соединено ----------
  const J = [], link = (a, b, c, s, st, o) => J.push({ a, b, c, s, st, ...o });
  let L = F.map(f => 'in.' + f), N = 'in.N'; const thru = (d, st, n) => { F.forEach((f, i) => { link(L[i], T_(d, 'i' + i), f, inS, st, st === 'in' ? { cab: 1 } : 0); L[i] = T_(d, 'o' + i); }); if (n) { link(N, T_(d, 'iN'), 'N', inS, st, N === 'in.N' ? { cab: 1 } : 0); N = T_(d, 'oN'); } };
  const cross = c.groups.length > 1; thru(main, 'in', !ph3); const tapL = L.slice(); let tapN = ph3 ? '' : N;
  if (meter) { thru(meter, 'meter', true); if (ph3) tapN = T_(meter, 'iN'); }
  for (const d of relay) { const i = F.indexOf(d.f[0]); link(L[i], T_(d, 'i0'), d.f[0], inS, 'relay'); L[i] = T_(d, 'o0'); }
  if (fire) { if (!tapN) tapN = T_(fire, 'iN'); thru(fire, 'fire', true); }
  if (cross) { link(N, 'X.N', 'N', inS, 'cross', N === 'in.N' ? { cab: 1 } : 0); N = 'X.N'; if (!mst) F.forEach((f, i) => { link(L[i], 'X.' + f, f, inS, 'cross'); L[i] = 'X.' + f; }); }
  { let q = fire ? T_(fire, 'iN') : N; for (const d of relay) { link(q, T_(d, 'iN'), 'N', 1.5, 'relay'); q = T_(d, 'iN'); } }
  if (spd) { F.forEach((f, i) => link(tapL[i], T_(spd, 'i' + i), f, 6, 'spd')); link(tapN || N, T_(spd, 'iN'), 'N', 6, 'spd'); }

  // гребёнки: автоматы подряд, которые питает один прибор
  const key = d => d.k === 'rcbo' ? 'C' + d.f.join('') + (off(d.m.g) ? 'x' : '') : d.k === 'br' ? d.m.g.rcdNo ? 'R' + d.m.g.rcdNo : 'F' + d.f.join('') + (off(d.m.g) ? 'x' : '') : '', pcs = [];
  for (const row of rows) { let q = null; for (const d of row) { const k = key(d); if (k && q && q.k === k) q.d.push(d); else { q = k ? { k, r: d.r, d: [d], off: off(d.m.g) } : null; if (q) pcs.push(q); } } }
  let nk = 0; for (const q of pcs) { const d = q.d[0]; q.f = d.k === 'rcbo' ? [...d.f, 'N'] : d.f; q.t = f => f === 'N' ? 'iN' : 'i' + d.f.indexOf(f); if (q.d.length > 1) q.id = 'K' + nk++; q.at = f => q.id ? `${q.id}.${f}` : T_(d, q.t(f)); }
  const combs = pcs.filter(q => q.id);
  for (const u of one('rcd')) { let from = f => T_(u, 'o' + u.f.indexOf(f)); for (const q of pcs) if (q.k === 'R' + u.m.no) { for (const f of q.f) link(from(f), q.at(f), f, inS, 'comb', { u }); from = q.at; } }

  // кому нужны фаза и ноль с ввода: УЗО, гребёнки линий без УЗО, дифавтоматы, контактор
  const use = []; for (const row of rows) for (const d of row) { const q = pcs.find(q => q.d[0] === d); if (d.k === 'rcd') use.push({ d, f: [...d.f, 'N'], off: off(d.m.list[0]), at: f => T_(d, f === 'N' ? 'iN' : 'i' + d.f.indexOf(f)) }); else if (q && q.k[0] !== 'R') use.push({ d, f: q.f, off: q.off, at: q.at, st: q.d[0].k === 'rcbo' ? 'feed' : 'free' }); else if (d.k === 'cbr' || d.k === 'mst') use.push({ d, f: d.f, off: false, at: f => T_(d, 'i' + d.f.indexOf(f)), st: 'mst' }); }
  const xOf = d => sum(rows[d.r].slice(0, d.i), q => q.w), want = new Map(); // откуда заходить в ряд: справа или слева
  /** Провести провод f от src ко всем из U. star: в каждый ряд от кросс-модуля свой провод, внутри ряда от прибора к прибору. */
  const feed = (src, U, f, star) => { let at = src, side = 1; for (const r of uniq(U.map(u => u.d.r))) { const l = U.filter(u => u.d.r === r); if (star) { at = src; side = 1; } if (side > 0 && (star || r > 0)) l.reverse(); for (const u of l) { link(at, u.at(f), f, inS, u.st || 'feed'); at = u.at(f); } side = xOf(l[l.length - 1].d) > P_.perRow / 2 ? 1 : -1; } };
  if (mst) { F.forEach((f, i) => { feed(L[i], use.filter(u => !u.off && u.f.includes(f)), f, false); L[i] = T_(mst, 'o' + i); if (cross) { link(L[i], 'X.' + f, f, inS, 'mst'); L[i] = 'X.' + f; } }); }
  F.forEach((f, i) => feed(L[i], use.filter(u => (!mst || u.off) && u.f.includes(f)), f, cross)); feed(N, use.filter(u => u.f.includes('N')), 'N', cross);

  // ---------- линии: карточки под автоматами, их ноль и земля ----------
  const cards = [], bars = [], ln = dev.filter(d => d.m.g), nOf = new Map(); let nb = 0;
  for (const d of ln) { const g = d.m.g, near = []; for (let i = d.i + 1; i < rows[d.r].length && rows[d.r][i].m.of === g; i++) near.push(rows[d.r][i]); cards.push({ id: 'C' + g.no, g, r: d.r, d, ds: [d, ...near], ctl: dev.filter(q => q.m.of === g), con: [] }); }
  for (const k of uniq(ln.filter(d => d.k !== 'rcbo').map(d => d.m.g.rcdNo ? 'R' + d.m.g.rcdNo : 'F'))) {
    const u = k === 'F' ? null : one('rcd').find(d => 'R' + d.m.no === k); let from = u ? T_(u, 'oN') : N; const l = cards.filter(q => q.d.k !== 'rcbo' && (q.g.rcdNo ? 'R' + q.g.rcdNo : 'F') === k), rs = uniq(l.map(q => q.r)), need = l.length + sum(l, q => q.ctl.length);
    if (u && need === 1 && l[0].r === u.r) { nOf.set(l[0], from); continue; } // под УЗО одна линия: её ноль идёт прямо под зажим
    for (const r of rs) { const b = { id: 'N' + (++nb), k: 'N', r, u, l: l.filter(q => q.r === r) }; bars.push(b); link(from, b.id, 'N', inS, u ? 'n' : 'free'); if (u || !cross) from = b.id; for (const q of b.l) nOf.set(q, b.id); }
  }
  const has = rows.map((row, r) => cards.some(q => q.r === r) || !!cbr && cbr.r === r); let door = null;
  if (cbr) { door = { id: 'CD', door: true, r: cbr.r, d: cbr, ds: mst.r === cbr.r ? [cbr, mst] : [cbr], ctl: [], con: [{ c: 'L', n: 'L', a: T_(cbr, 'o0') }, { c: 'T', n: 'T', b: T_(mst, 'A1') }, { c: 'E', n: 'PE' }] }; cards.push(door); link('CD.T', T_(mst, 'A1'), 'T', 1.5, 'mst'); link(N, T_(mst, 'A2'), 'N', 1.5, 'mst'); }
  { let from = 'in.PE'; has.forEach((h, r) => { if (h) { const b = { id: 'E' + r, k: 'PE', r }; bars.push(b); link(from, b.id, 'E', inS, 'in', from === 'in.PE' ? { cab: 1 } : 0); if (spd && from === 'in.PE') link(T_(spd, 'PE'), b.id, 'E', 6, 'spd'); from = b.id; } }); }
  for (const q of cards) if (!q.door) {
    const { g, d, ctl } = q, no = nOf.get(q), t = ctl.find(x => x.k === 'time'), k = ctl.find(x => x.k === 'km'), im = ctl.filter(x => x.k === 'imp'), s = g.s, C = q.con, out = k || (t && g.ph !== 3 ? t : null);
    if (t) { link(T_(d, 'o0'), T_(t, 'i0'), d.f[0], s, 'ctl'); link(T_(t, 'i0'), T_(t, 'c'), d.f[0], s, 'ctl'); link(no || T_(d, 'oN'), T_(t, 'iN'), 'N', 1.5, 'ctl'); }
    if (k) { d.f.forEach((f, i) => link(T_(d, 'o' + i), T_(k, 'i' + i), f, s, 'ctl')); if (t) link(T_(t, 'o'), T_(k, 'A1'), 'T', 1.5, 'ctl'); link(no || T_(d, 'oN'), T_(k, 'A2'), 'N', 1.5, 'ctl'); }
    im.forEach((x, i) => { link(i ? T_(im[i - 1], 'i0') : T_(d, 'o0'), T_(x, 'i0'), d.f[0], s, 'ctl'); link(no || T_(d, 'oN'), T_(x, 'A2'), 'N', 1.5, 'ctl'); link(`${q.id}.A${i}`, T_(x, 'A1'), 'A', 1.5, 'ctl'); C.push({ c: 'A', n: 'A' + i, b: T_(x, 'A1') }, { c: 'T', n: 'T' + i, a: T_(x, 'o0') }); });
    if (im.length) C.push({ c: d.f[0], n: 'Lb', a: T_(d, 'o0') }); else if (k) d.f.forEach((f, i) => C.push({ c: f, n: f, a: T_(k, 'o' + i) })); else if (t) C.push({ c: d.f[0], n: d.f[0], a: T_(t, 'o') }); else d.f.forEach((f, i) => C.push({ c: f, n: f, a: T_(d, 'o' + i) }));
    if (k && !t) { C.push({ c: d.f[0], n: 'Lc', a: T_(d, 'o0') }, { c: 'T', n: 'Tc', b: T_(k, 'A1') }); link(`${q.id}.Tc`, T_(k, 'A1'), 'T', 1.5, 'ctl'); }
    C.push({ c: 'N', n: 'N', a: no || T_(d, 'oN') }, { c: 'E', n: 'PE' });
  }

  return wLayout({ p, c, P_, ph3, F, rows, dev, byG, J, pcs, combs, cards, bars, has, cross, door, inS, mst, cbr });
}

/** Раскладка: по каким каналам и щелям идёт каждый провод, где стоят приборы, шины и карточки. */
function wLayout(W) {
  const { P_, ph3, F, rows, dev, J, pcs, combs, cards, bars, has, cross } = W, R = rows.length, G = WRG, dv = new Map(dev.map(d => [d.id, d])), kb = new Map(combs.map(q => [q.id, q])), br = new Map(bars.map(b => [b.id, b])), cd = new Map(cards.map(q => [q.id, q]));
  // каналы: над рядом (T) и под рядом (B); если под рядом нет карточек, следующий канал тот же самый
  const T = [], B = [], ay = []; let nd = 0, y = 0; for (let r = 0; r < R; r++) { if (r && !has[r - 1]) T[r] = B[r - 1]; else { if (r) y += 9; T[r] = nd; ay[nd++] = y; } y += 7; B[r] = nd; ay[nd++] = y; }
  rows.forEach(row => { let x = 0; for (const d of row) { d.ax = x; x += d.w; } row.x1 = x; });
  // проходы: щель перед прибором i, свободное место в конце ряда, левый и правый бок щита
  const same = (r, i) => pcs.some(q => q.id && q.d.includes(rows[r][i - 1]) && q.d.includes(rows[r][i])), gap = new Map(), PS = [], L_ = { id: 'SL', side: -1, ax: -.5, ds: ay.map((_, i) => i), v: [] }, R_ = { id: 'SR', side: 1, ax: P_.perRow + .5, ds: L_.ds, v: [] };
  rows.forEach((row, r) => { for (let i = row.length ? 1 : 0; i <= row.length; i++) if (i === row.length || !same(r, i)) { const g = { id: `g${r}.${i}`, r, i, free: i === row.length, ax: i === row.length ? Math.min(row.x1 + .3, P_.perRow) : row[i].ax, ds: [T[r], B[r]], v: [] }; gap.set(g.id, g); PS.push(g); } }); PS.push(L_, R_);

  /** Конец провода: канал, в который он выходит, и сторона прибора. up — зажим смотрит вверх. */
  const end = ref => {
    const [id, t] = ref.split('.'), d = dv.get(id), q = kb.get(id), b = br.get(id), k = cd.get(id);
    if (d) { const [dx, s] = d.t[t]; return { k: 'dev', o: d, t, dx, d: s ? B[d.r] : T[d.r], up: !s, lo: d.ax + dx, hi: d.ax + dx }; }
    if (q) { const l = q.d, dx = l[0].t[q.t(t)][0]; return { k: 'comb', o: q, t, dx, d: T[q.r], up: true, lo: l[0].ax + dx, hi: l[l.length - 1].ax + dx }; }
    if (b) { const l = b.k === 'N' ? b.l.map(q => q.d.ax + .3) : [0]; return b.k === 'N' ? { k: 'N', o: b, d: B[b.r], up: true, lo: Math.min(...l), hi: Math.max(...l) } : { k: 'PE', o: b, d: B[b.r] + .5, lo: 0, hi: 0 }; }
    if (k) return { k: 'card', o: k, t, d: B[k.r], up: true, lo: k.d.ax + .2, hi: k.d.ax + (t === 'N' ? .2 : sum(k.ds, x => x.w)) };
    const x = id === 'X' ? P_.perRow - 2.4 : t === 'PE' ? -.5 : t === 'N' ? (ph3 ? 3.2 : 1.5) : .5 + F.indexOf(t); return { k: id, t, d: T[0], up: false, lo: x, hi: x };
  };
  const far = (x, e) => Math.max(e.lo - x, x - e.hi, 0), pay = (p, a, b) => Math.abs(ay[a] - ay[b]) * .8 + (p.side ? .6 : p.free ? .2 : 1.2 + .35 * p.v.length);
  /** Самый дешёвый путь между каналами: короче, меньше новых щелей. */
  const way = (a, b) => {
    if (a.d === b.d) return { D: [a.d], P: [] }; const Q = [], seen = new Set();
    for (const p of PS) if (p.ds.includes(a.d)) for (const e of p.ds) if (e !== a.d) Q.push({ c: far(p.ax, a) + pay(p, a.d, e), p, d: e, z: null });
    while (Q.length) {
      let k = 0; for (let i = 1; i < Q.length; i++) if (Q[i].c < Q[k].c) k = i; const s = Q.splice(k, 1)[0], id = s.p.id + ':' + s.d + (s.fin ? 'f' : ''); if (seen.has(id)) continue; seen.add(id);
      if (s.fin) { const P = [], D = []; for (let q = s; q; q = q.z) { P.unshift(q.p); D.unshift(q.d); } return { D: [a.d, ...D], P }; }
      if (s.d === b.d) Q.push({ ...s, c: s.c + far(s.p.ax, b), fin: true });
      for (const p of PS) if (p !== s.p && p.ds.includes(s.d)) for (const e of p.ds) if (e !== s.d) Q.push({ c: s.c + Math.abs(s.p.ax - p.ax) + pay(p, s.d, e), p, d: e, z: s });
    }
    return { D: [a.d], P: [] };
  };

  // жилы кабелей: прямо вниз от прибора или шины; всё остальное ведём как провод
  const V = [], H = [], add = (w, o) => { const v = { w, x: 0, ...o }; V.push(v); return v; }, drops = [];
  for (const q of cards) for (const k of q.con) if (k.a) { const e = end(k.a); if (e.k === 'N') continue; if (e.k === 'dev' && !e.up && q.ds.includes(e.o)) { const w = { a: k.a, b: `${q.id}.${k.n}`, c: k.c, drop: k, q }; k.v = add(w, { e, d: e.d, drop: true }); drops.push(k); } else J.push({ a: k.a, b: `${q.id}.${k.n}`, c: k.c, s: q.g ? q.g.s : 1.5, st: 'line', cab: 1 }); }

  // путь каждого провода: вертикали (зажим, щель, бок) и горизонтали между ними
  for (const w of J) {
    const a = end(w.a), b = end(w.b); let P, D, left = false; w.v = []; w.h = [];
    if (a.k === 'PE' || b.k === 'PE') { P = [L_]; D = a.k === 'PE' ? [] : [a.d]; }
    else { const i = b.k === 'comb' ? b.o.d[0].i : 0, g = b.k === 'comb' && w.u && w.u.r === b.o.r && w.u.i === i - 1 ? gap.get(`g${b.o.r}.${i}`) : null; if (g) { P = [g]; D = [a.d]; left = true; } else ({ P, D } = way(a, b)); }
    if (a.k !== 'PE') w.v.push(add(w, { e: a, d: a.d })); P.forEach((p, i) => { const v = add(w, { p, a: i ? D[i] : a.d, b: i + 1 < D.length ? D[i + 1] : left ? T[b.o.r] + .45 : b.d }); p.v.push(v); w.v.push(v); }); if (b.k !== 'PE' && !left) w.v.push(add(w, { e: b, d: b.d })); w.left = left; w.ea = a; w.eb = b;
    for (let i = 0; i + 1 < w.v.length; i++) { const h = { w, d: D[i], a: w.v[i], b: w.v[i + 1], n: 0 }; H.push(h); w.h.push(h); w.v[i].h1 = h; w.v[i + 1].h0 = h; }
  }

  // места приборов: щель шире, если в ней идут провода
  const used = []; let rail = P_.perRow; rows.forEach((row, r) => { let x = 0; row.forEach((d, i) => { const g = gap.get(`g${r}.${i}`); if (g) { g.x0 = x; if (g.v.length) x += g.v.length * G + .12; } d.x = x; x += d.w; }); used[r] = x; const g = gap.get(`g${r}.${row.length}`); g.x0 = x; rail = Math.max(rail, x + (g.v.length ? g.v.length * G + .3 : 0)); });
  for (const q of combs) { const l = q.d, a = l[0], z = l[l.length - 1]; q.x0 = a.x + a.t.i0[0] - .3; q.x1 = z.x + z.w - .2; }
  for (const q of cards) { const z = q.ds[q.ds.length - 1]; q.x0 = q.ds[0].x; q.x1 = z.x + z.w; }

  // кросс-модуль: по шине на провод, семь зажимов в шине
  const XB = cross ? [...F, 'N'] : [], xs = ph3 ? .27 : .3, xp = xs * XB.length, X = cross ? { x1: rail, x0: rail - (7 * xp + .62), bars: XB, hole: (f, i) => rail - 7 * xp - .05 + i * xp + XB.indexOf(f) * xs } : null;

  // зажимы, к которым подходит несколько проводов: у каждого провода своё место в зажиме
  const grp = new Map(), put = (k, v, xs) => { let g = grp.get(k); if (!g) grp.set(k, g = { k, v: [], xs }); g.v.push(v); v.g = g; };
  for (const v of V) if (v.e) { const e = v.e; if (e.k === 'dev') put(`${e.o.id}.${e.t}`, v, () => e.o.x + e.dx); else if (e.k === 'comb') { const o = v.h0 || v.h1, u = o.a === v ? o.b : o.a, ux = u.p ? u.p.side ? u.p.side * 99 : gap.get(u.p.id).x0 : u.e.lo, l = e.o.d, m = (l[0].x + l[l.length - 1].x) / 2, d = ux < m ? l[0] : l[l.length - 1]; put(`${e.o.id}.${e.t}.${d.id}`, v, () => d.x + e.dx); } else if (e.k === 'X') put('X.' + e.t, v, null); else if (e.k === 'in' && e.t !== 'PE') { const x = e.lo; put('in.' + e.t, v, () => x); } }
  for (const g of grp.values()) { const n = g.v.length; g.at = g.xs ? g.v.map((_, i) => g.xs() + (i - (n - 1) / 2) * (n > 2 ? .19 : .22)) : Array.from({ length: Math.max(7, n) }, (_, i) => X.hole(g.k.slice(2), i)); g.o = g.v.map((_, i) => i); }

  // места жил у входа в карточку: рядом со своей фазой, не ближе, чем на толщину провода
  const A_ = [.28, .5, .75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5].flatMap(v => [-v, v]), slots = q => {
    const busy = q.con.filter(k => k.v).map(k => k.v.x), x = busy.length ? Math.min(...busy) : q.x0 + .5, tk = [...busy], free = w => { for (const m of [.24, .17]) for (const d of w) { const v = x + d; if (v > q.x0 + .1 && v < q.x1 - .1 && tk.every(t => Math.abs(t - v) > m)) { tk.push(v); return v; } } return x + w[0]; };
    for (const k of q.con) if (!k.v && k.n === 'N') k.x = free(A_); for (const k of q.con) if (k.n === 'PE') k.x = free(busy.length > 1 ? [.5, .28, ...A_] : A_.map(v => -v)); for (const k of q.con) if (k.v) k.x = k.v.x; q.tk = tk;
  };

  // ряды проводов в каналах и в проходах
  const LN = ay.map(() => []), HS = ay.map((_, d) => H.filter(h => h.d === d)), at = (v, d) => v.e ? v.d === d : Math.min(v.a, v.b) <= d && Math.max(v.a, v.b) >= d, flat = h => Math.abs(h.a.x - h.b.x) < .03, clampTo = (v, a, b) => a > b ? (a + b) / 2 : clamp(v, a, b);
  // вертикаль в канале: 0 идёт насквозь, 1 от своего ряда вверх, 2 от своего ряда вниз
  const VS = ay.map((_, d) => V.filter(v => at(v, d)).map(v => { if (v.drop) return { v, t: 0 }; if (v.e) return { v, h: v.h0 || v.h1, t: v.e.up ? 2 : 1 }; const h = d === v.a ? v.h0 : d === v.b ? v.h1 : null; return h ? { v, h, t: (d === v.a ? v.b : v.a) > d ? 2 : 1 } : { v, t: 0 }; }));
  HS.forEach((l, d) => l.forEach((h, i) => { h.i = i; h.vs = VS[d].filter(e => e.h === h); }));
  for (const p of PS) { p.tr = p.v.map(v => [v]); p.in = uniq(p.v.flatMap(v => ay.map((_, d) => d).filter(d => at(v, d)))); } for (const p of [L_, R_]) p.tr = p.v.slice().sort((a, b) => Math.abs(a.a - a.b) - Math.abs(b.a - b.b)).map(v => [v]);
  const cards_ = ay.map((_, d) => cards.filter(q => B[q.r] === d)), bars_ = ay.map((_, d) => bars.filter(b => b.k === 'N' && B[b.r] === d)), fl = ay.map((_, d) => V.filter(v => v.e && !v.g && v.d === d));
  const track = p => p.tr.forEach((l, i) => { const x = (p.side < 0 ? -1 : 1) * (p.sh || 0) + (p.side ? (p.side < 0 ? -.5 - i * G : rail + .5 + i * G) : p.x0 + (p.free ? .3 : .06 + G / 2) + i * G); for (const v of l) v.x = x; }), ports = g => g.v.forEach((v, i) => { v.x = g.at[g.o[i]]; });
  /** Плавающие концы в канале: шины N, входы в карточки. Каждому своё место, по возможности прямо под проводом. */
  const near_ = (x, a, b, tk) => { for (const m of [.25, .2, .16]) for (let i = 0; i < 60; i++) for (const y of i ? [x - i * .08, x + i * .08] : [x]) if (y >= a - .001 && y <= b + .001 && tk.every(t => Math.abs(t - y) >= m)) return y; return x; }, other = v => { const o = v.h0 || v.h1; return o ? (o.a === v ? o.b : o.a).x : v.x; };
  const settle = d => {
    const row = []; for (const q of cards_[d]) { if (q.x == null || q.live) slots(q); q.at = q.tk.slice(); for (const k of q.con) if (k.v) row.push(k.v.x); }
    for (const v of fl[d]) if (v.e.k === 'in') v.x = other(v); else if (v.e.k === 'card') { const q = v.e.o; if (v.e.t === 'N') v.x = q.con.find(k => k.n === 'N').x; else { v.x = near_(clampTo(other(v), q.x0 + .16, q.x1 - .16), q.x0 + .16, q.x1 - .16, q.at); q.at.push(v.x); row.push(v.x); } }
    const bs = bars_[d]; for (const b of bs) { b.xs = b.l.map(q => q.con.find(k => k.n === 'N').x); const u = b.u && b.u.r === b.r ? [b.u.x + b.u.w - .5] : []; b.x0 = Math.min(...b.xs, ...u) - .28; b.x1 = Math.max(...b.xs) + (b.u ? .28 : .6); } bs.sort((a, b) => a.x0 - b.x0);
    bs.forEach((b, i) => { const lo = i ? bs[i - 1].x1 + .14 : -.1, hi = i + 1 < bs.length ? bs[i + 1].x0 - .14 : rail; for (let k = 0; k < 3; k++) { const want = (b.xs.length + b.np + row.filter(x => x > b.x0 - .2 && x < b.x1 + .3).length) * .27 + .3; if (b.x1 - b.x0 >= want) break; b.x1 = Math.max(b.x1, Math.min(hi, b.x0 + want)); if (b.x1 - b.x0 < want) b.x0 = Math.min(b.x0, Math.max(lo, b.x1 - want)); } b.tk = [...row, ...b.xs]; });
    for (const v of fl[d]) if (v.e.k === 'N') { const b = v.e.o; v.x = near_(clampTo(other(v), b.x0 + .16, b.x1 - .16), b.x0 + .16, b.x1 - .16, b.tk); b.tk.push(v.x); }
  };
  for (const b of bars) b.np = V.filter(v => v.e && v.e.o === b).length;
  for (const q of cards) q.live = q.con.some(k => k.v && k.v.g && k.v.g.v.length > 1);
  for (const p of PS) track(p); for (const g of grp.values()) ports(g); for (const q of cards) { slots(q); q.x = q.x0; } ay.forEach((_, d) => settle(d));
  const cap = Math.max(1, ...HS.map(l => l.length)), M = new Float64Array(cap * cap), S_ = new Float64Array(cap * cap), in_ = (x, h) => x > Math.min(h.a.x, h.b.x) + .01 && x < Math.max(h.a.x, h.b.x) - .01; let KC = 45; // цена провода, лежащего на другом
  /** Цена пар в канале: M[i][j] если i выше j, S_ если в одном ряду. Возвращает то, что от порядка не зависит. */
  const pairs = d => {
    const l = HS[d], n = l.length, E = VS[d]; let c = 0; for (const h of l) h.f = flat(h); const thru = E.filter(e => !e.t || e.h.f);
    for (let i = 0; i < n; i++) { const h = l[i]; if (h.f) continue; for (const e of thru) if (e.v.w !== h.w && in_(e.v.x, h)) c += 10; for (let j = 0; j < n; j++) { const q = l[j]; if (i === j || q.f) continue; let m = 0; if (h.w !== q.w) { for (const e of h.vs) if (e.t === 2) { if (in_(e.v.x, q)) m += 10; for (const u of q.vs) if (u.t === 1 && Math.abs(u.v.x - e.v.x) < .165) m += KC; } for (const u of q.vs) if (u.t === 1 && in_(u.v.x, h)) m += 10; } M[i * cap + j] = m; S_[i * cap + j] = Math.min(h.a.x, h.b.x) < Math.max(q.a.x, q.b.x) + .2 && Math.max(h.a.x, h.b.x) > Math.min(q.a.x, q.b.x) - .2 ? 150 : 0; } }
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], b = E[j]; if (Math.abs(a.v.x - b.v.x) < .165 && a.v.w !== b.v.w) { const s = a.t && !a.h.f ? a.t : 0, t = b.t && !b.h.f ? b.t : 0; if (!s || !t || s === t) c += KC; } }
    return c;
  };
  const cost = d => { let c = pairs(d); const ln = LN[d]; let K = 0; for (let i = 0; i < ln.length; i++) { const l = ln[i]; let live = 0; for (let a = 0; a < l.length; a++) { const h = l[a]; if (h.f) continue; live = 1; for (let b = a + 1; b < l.length; b++) if (!l[b].f) c += S_[h.i * cap + l[b].i]; for (let j = i + 1; j < ln.length; j++) for (const q of ln[j]) if (!q.f) c += M[h.i * cap + q.i]; } K += live; } return c + K * 2.4; };
  /** Расставить горизонтали канала по рядам: каждую на самое дешёвое место, пока становится лучше. */
  const lanes = d => {
    pairs(d); let did = false; for (let go = 0; go < 6; go++) {
      let ch = false; for (const h of HS[d]) { if (h.f) continue; const i = h.i, was = LN[d], base = was.map(l => l.filter(q => q !== h)), up = [], dn = [], eq = [], at_ = was.findIndex(l => l.includes(h)); for (const l of base) { let a = 0, b = 0, s = 0; for (const q of l) if (!q.f) { a += M[i * cap + q.i]; b += M[q.i * cap + i]; s += S_[i * cap + q.i]; } up.push(a); dn.push(b); eq.push(s); }
        let all = sum(up, x => x), best = 1e9, pos = 0, mode = 0, now = 1e9; for (let p = 0; p <= base.length; p++) { const c1 = all + 2.4; if (c1 < best - .01) { best = c1; pos = p; mode = 1; } if (p < base.length) { const live = base[p].some(q => !q.f), c0 = all - up[p] + eq[p] + (live ? 0 : 2.4); if (p === at_) now = c0; if (c0 < best - .01) { best = c0; pos = p; mode = 0; } all += dn[p] - up[p]; } }
        if (best < now - .01) { if (mode) base.splice(pos, 0, [h]); else base[pos].push(h); LN[d] = base.filter(l => l.length); ch = did = true; } }
      if (!ch) break;
    } return did;
  };
  HS.forEach((l, d) => { const up = e => e.t === 1, k = h => { const s = Math.abs(h.a.x - h.b.x), u = h.vs.filter(up).length; return u === 2 ? s : u === 1 ? 500 : 1000 - s; }; LN[d] = l.slice().sort((a, b) => k(a) - k(b)).map(h => [h]); lanes(d); });
  const trial = (ds, f, undo) => { const a = sum(ds, cost); f(); ds.forEach(settle); if (sum(ds, cost) < a - .01) return true; undo(); ds.forEach(settle); return false; }; let went = 0;
  for (let n = 0; n < 6; n++) {
    let did = false;
    for (const g of grp.values()) if (g.v.length > 1 || !g.xs) for (let i = 0; i < g.v.length; i++) for (let j = 0; j < g.at.length; j++) { if (g.o[i] === j) continue; const k = g.o.indexOf(j), o = g.o.slice(); if (trial([g.v[0].d], () => { if (k >= 0) g.o[k] = o[i]; g.o[i] = j; ports(g); }, () => { g.o = o; ports(g); })) did = true; }
    for (const p of PS) if (p.v.length > 1) for (const v of p.v) { const was = p.tr, base = was.map(l => l.filter(q => q !== v)).filter(l => l.length), all = () => sum(p.in, cost) + p.tr.length * 2, set = t => { p.tr = t; track(p); p.in.forEach(settle); }; let a = all(), top = null; for (let i = 0; i <= base.length; i++) for (const mode of p.side ? [0, 1] : [1]) { if (!mode && (i === base.length || base[i].some(q => Math.min(q.a, q.b) <= Math.max(v.a, v.b) && Math.max(q.a, q.b) >= Math.min(v.a, v.b)))) continue; const t = base.map(l => l.slice()); if (mode) t.splice(i, 0, [v]); else t[i].push(v); set(t); const b = all(); if (b < a - .01) { a = b; top = t; } } set(top || was); if (top) did = true; }
    ay.forEach((_, d) => { if (HS[d].length) did = lanes(d) || did; }); went = n; if (!did) break;
  }
  // если где-то провод всё же лёг на провод: двигаем именно эту пару и заново раскладываем канал
  const clash = () => { const out = new Set(); ay.forEach((_, d) => { const E = VS[d], ln = LN[d], no = e => ln.findIndex(l => l.includes(e.h)); for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], b = E[j]; if (Math.abs(a.v.x - b.v.x) >= .165 || a.v.w === b.v.w) continue; const s = a.t && !flat(a.h) ? a.t : 0, t = b.t && !flat(b.h) ? b.t : 0; if (!s || !t || s === t || (s === 2 ? no(a) <= no(b) : no(b) <= no(a))) { out.add(a.v); out.add(b.v); } } }); return out; };
  KC = 400; for (let n = 0; n < 3; n++) {
    const bad = clash(); if (!bad.size) break; let did = false;
    for (const v of bad) {
      const ds = v.p ? v.p.in : [v.d], ln = ds.map(d => LN[d]), all = () => sum(ds, cost), a0 = all(); let a = a0, best = null;
      const go = (f, undo) => { f(); ds.forEach(settle); ds.forEach(lanes); const b = all(); if (b < a - .01) { a = b; best = { f, ln: ds.map(d => LN[d]) }; } undo(); ds.forEach((d, i) => { LN[d] = ln[i]; settle(d); }); };
      if (v.g) { const g = v.g, i = g.v.indexOf(v), was = g.o.slice(); for (let j = 0; j < g.at.length; j++) if (was[i] !== j) { const o = was.slice(), k = o.indexOf(j); if (k >= 0) o[k] = o[i]; o[i] = j; go(() => { g.o = o; ports(g); }, () => { g.o = was; ports(g); }); } }
      if (v.p) { const p = v.p, was = p.tr, sh = p.sh || 0, base = was.map(l => l.filter(q => q !== v)).filter(l => l.length), set = (t, s) => { p.tr = t; p.sh = s; track(p); }; for (const s of p.free || p.side ? [0, .1, .2] : [0]) for (let i = 0; i <= base.length; i++) { const t = base.map(l => l.slice()); t.splice(i, 0, [v]); go(() => set(t, s), () => set(was, sh)); } }
      if (best) { best.f(); ds.forEach((d, i) => { LN[d] = best.ln[i]; settle(d); }); did = true; }
    }
    if (!did) break;
  }
  // сколько раз провода пересекаются: для проверки
  let cr = 0; ay.forEach((_, d) => { pairs(d); const ln = LN[d]; ln.forEach((l, i) => l.forEach(h => { if (h.f) return; for (const e of VS[d]) if (e.v.w !== h.w && !e.v.drop && in_(e.v.x, h)) { const j = e.t && !e.h.f ? ln.findIndex(q => q.includes(e.h)) : -1; if (j < 0 || (e.t === 1 ? j > i : j < i)) cr++; } })); });

  // высоты: каналы, ряды, шины, карточки
  const y0 = [], hh = cross ? (ph3 ? 2.35 : 1.6) : .9; let yy = hh; const Y = { row: [], n: [], pe: [], card: [], end: [] }, CH = 4.5;
  LN.forEach((l, d) => { LN[d] = l.map(q => q.filter(h => !flat(h))).filter(q => q.length); LN[d].forEach((q, i) => q.forEach(h => { h.n = i; })); });
  const duct = (d, top, bot) => { y0[d] = yy + top; yy += top + LN[d].length * G + bot; };
  for (let r = 0; r < R; r++) {
    const cb = pcs.some(q => q.id && q.r === r) ? .82 : .42; if (y0[T[r]] == null) duct(T[r], .3, cb); Y.row[r] = yy; yy += WRH;
    if (has[r]) { duct(B[r], .42, .3); if (bars.some(b => b.k === 'N' && b.r === r)) { Y.n[r] = yy; yy += .72; } Y.pe[r] = yy; yy += .95; Y.card[r] = yy; yy += CH + .45; }
    else { const next = r + 1 < R; duct(B[r], .42, next ? (pcs.some(q => q.id && q.r === r + 1) ? .82 : .42) : .3); } Y.end[r] = yy;
  }
  for (let r = 1; r < R; r++) if (!has[r - 1]) Y.row[r] = Math.max(Y.row[r], Y.row[r]);

  // точки каждого провода
  const ly = h => y0[h.d] + (h.n + .5) * G, yOf = v => { const e = v.e; return e.k === 'dev' ? e.up ? Y.row[e.o.r] + .2 : Y.row[e.o.r] + WRH - .2 : e.k === 'comb' ? Y.row[e.o.r] - .5 : e.k === 'N' ? Y.n[e.o.r] + .22 : e.k === 'card' ? Y.card[e.o.r] - .1 : e.k === 'X' ? .4 + XB.indexOf(e.t) * .44 : .5; };
  // на шину земли провода заходят слева друг под другом: сначала те, что пришли сверху, ближний к шине выше
  for (const b of bars) if (b.k === 'PE') { const x = w => (w.ea.o === b ? w.v[0] : w.v[w.v.length - 1]).x, l = J.filter(w => w.ea.o === b || w.eb.o === b), up = l.filter(w => w.eb.o === b).sort((p, q) => x(q) - x(p)), dn = l.filter(w => w.ea.o === b).sort((p, q) => x(p) - x(q)); b.in = [...up, ...dn]; }
  const peY = (b, w) => Y.pe[b.r] + .22 + (b.in.indexOf(w) - (b.in.length - 1) / 2) * .25;
  for (const w of J) {
    const q = []; w.v.forEach((v, i) => { if (i) { const h = w.v[i].h0; if (!flat(h)) q.push(P(h.a.x, ly(h)), P(h.b.x, ly(h))); } if (v.e && !i) q.unshift(P(v.x, yOf(v))); if (v.e && i) q.push(P(v.x, yOf(v))); });
    if (w.ea.k === 'PE') { const v = w.v[0], y = peY(w.ea.o, w); q.unshift(P(0, y), P(v.x, y)); } if (w.eb.k === 'PE') { const v = w.v[w.v.length - 1], y = peY(w.eb.o, w); q.push(P(v.x, y), P(0, y)); }
    if (w.left) { const v = w.v[w.v.length - 1], k = w.eb.o, n = k.f.length, i = k.f.indexOf(w.eb.t), yk = Y.row[k.r] - .36 - (n - 1) * .1 + (n - 1 - i) * .2; q.push(P(v.x, yk), P(k.x0 + .06, yk)); }
    w.path = q.filter((a, i) => !i || hyp(a.x - q[i - 1].x, a.y - q[i - 1].y) > .02);
  }
  for (const k of drops) { const e = k.v.e; k.y0 = Y.row[e.o.r] + WRH - .2; } for (const q of cards) for (const k of q.con) { if (k.n === 'PE') k.y0 = Y.pe[q.r] + .22; else if (!k.v && k.a) { const b = br.get(k.a); if (b) k.y0 = Y.n[b.r] + .22; } k.y1 = Y.card[q.r] - .1; }
  for (const b of bars) if (b.k === 'PE') { const xs = cards.filter(q => q.r === b.r).flatMap(q => q.con.filter(k => k.n === 'PE').map(k => k.x)); b.x0 = -.12; b.x1 = Math.max(1.2, ...xs) + .32; }
  const sl = L_.tr.length + (L_.sh || 0) / G, sr = R_.tr.length + (R_.sh || 0) / G;
  return Object.assign(W, { X, Y, rail, H: yy, hh, CH, x0: -.5 - Math.max(0, sl - 1) * G - .75, x1: rail + .5 + Math.max(0, sr - 1) * G + .75, wires: J, used, dv, kb, br, cd, cross_: cr, went, LN, PS });
}
