'use strict';
// «Расставить самой»: точки в комнате по её типу и по нормам. Мастер потом двигает и меняет их как хочет.

const Auto = {
  /** Что умеем ставить в комнату: [ключ, подпись, по умолчанию]. */
  options(p, r) {
    const el = p.set.stove !== 'gas', a = Geo.area(r.pts), bed = Auto.isBed(r);
    return ({
      room: [['sock', tr`Розетки по норме`, 1], ['light', tr`Люстра и выключатель`, 1], ['spots', tr`Точечные светильники`, bed ? 0 : 1], ['two', tr`Проходной выключатель у кровати`, bed ? 1 : 0], ['ac', tr`Кондиционер`, 1], ['low', tr`Интернет и ТВ`, 1]],
      kitchen: [['sock', tr`Розетки над столом и у стола`, 1], ['light', tr`Люстра и выключатель`, 1], ['spots', tr`Точечные светильники`, a > 10 ? 1 : 0], ['cook', tr`Варочная панель и духовка`, el ? 1 : 0], ['tech', tr`Холодильник, вытяжка, посудомойка`, 1]],
      hall: [['panel', tr`Щит у входной двери`, 1], ['light', tr`Свет и выключатели`, 1], ['sock', tr`Розетка`, 1], ['low', tr`Домофон и слаботочный щит`, 1], ['mst', tr`Кнопка «Всё выключить» у двери`, 0]],
      bath: [['marks', tr`Ванна и раковина на плане`, 1], ['light', tr`Свет, выключатель снаружи`, 1], ['sock', tr`Розетка IP44 у зеркала`, NR.trafo ? 0 : 1], ['wash', tr`Стиральная машина`, 1], ['boiler', tr`Водонагреватель`, 0], ['warm', tr`Тёплый пол`, 1], ['fan', tr`Вентилятор`, 1], ['towel', tr`Полотенцесушитель`, 0], ['kup', tr`Коробка уравнивания потенциалов`, 1]],
      wc: [['light', tr`Свет, выключатель снаружи`, 1], ['fan', tr`Вентилятор`, 1]],
      store: [['light', tr`Свет и выключатель`, 1]],
      balcony: [['light', tr`Свет, выключатель в комнате`, 1], ['sock', tr`Розетка IP44`, 1]],
      tech: [['light', tr`Свет, выключатель снаружи`, 1], ['sock', tr`Розетки`, 1], ['gasb', tr`Газовый котёл`, p.kind === 'house' ? 1 : 0], ['ebo', tr`Электрокотёл`, 0], ['pump', tr`Насос`, p.kind === 'house' ? 1 : 0], ['boiler', tr`Водонагреватель`, p.kind === 'house' ? 1 : 0]],
      garage: [['light', tr`Свет и выключатель`, 1], ['sock', tr`Розетки`, 1], ['gate', tr`Ворота`, 1], ['s380', tr`Розетка 380 В`, p.set.ph === 3 ? 1 : 0], ['ev', tr`Зарядка электромобиля`, 0]],
      stairs: [['light', tr`Свет и выключатель`, 1]],
      out: [['light', tr`Уличные светильники`, 1], ['sock', tr`Розетка IP44`, 1]],
    })[r.type] || [];
  },
  isBed: r => /спал|детск|дзіцяч|жатын|балалар|уктоо|балдар|yotoq|bolalar|yataq|uşaq|ննջա|մանկ/i.test(r.t),
  defaults(p, r) { return Object.fromEntries(Auto.options(p, r).map(([k, , d]) => [k, !!d])); },

  /** Свободные куски стен без дверей (и без окон, если noWin), вокруг уже стоящих точек — отступ. */
  spans(p, r, { noWin = true, near = 0.3 } = {}) {
    const ds = Obj.doors(p, r), res = [];
    r.pts.forEach((_, i) => {
      const len = Geo.wall(r.pts, i); let L = [[0.08, len - 0.08]];
      const cut = (a, b) => { L = L.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([m, n]) => n - m > 0.05)); };
      for (const d of ds) if (d.wall === i && (d.o.kind !== 'win' || noWin)) { const two = d.o.kind === 'door' && d.o.two, door = d.o.kind === 'door' && d.w < 2 || two, s = door && (d.o.flip ? d.own : !d.own), k = 0.42; cut(d.u - d.w / 2 - (door && (two || !s) ? k : 0.12), d.u + d.w / 2 + (door && (two || s) ? k : 0.12)); } // со стороны ручки место для выключателя, у двух створок с обеих сторон
      if (near) for (const t of p.pts) if (t.room === r.id && t.wall === i) cut(t.u - near, t.u + near);
      for (const [a, b] of L) if (b > a) res.push({ wall: i, a, b, len: b - a });
    });
    return res.sort((x, y) => y.len - x.len);
  },
  /** Тесно ли на стене: рядом уже стоит другой знак этой комнаты. */
  crowded(p, r, wall, u, gap = 0.4) { const q = Geo.at(r.pts, wall, u, 0.22); return p.pts.some(t => { if (t.room !== r.id || t.wall == null) return false; const a = Obj.pos(p, t); return hyp(a.x + a.nx * 0.22 - q.x, a.y + a.ny * 0.22 - q.y) < gap; }); },
  /** Точка на стене, привязанная к комнате. */
  wallPt(p, r, type, wall, u, o) { const len = Geo.wall(r.pts, wall), t = Object.assign({ id: uid(), type, f: r.f, room: r.id, wall, u: rnd(clamp(u, 0.05, Math.max(0.05, len - 0.05))) }, o), q = Obj.pos(p, t); t.x = q.x; t.y = q.y; p.pts.push(t); return t; },
  freePt(p, r, type, q, o) { const t = Object.assign({ id: uid(), type, f: r.f, room: r.id, wall: null, u: 0, x: rnd(q.x), y: rnd(q.y) }, o); p.pts.push(t); return t; },
  /** Место для выключателя у двери: со стороны ручки, в 20 см от проёма. */
  atDoor(p, r, d, gap = 0.2) {
    const len = Geo.wall(r.pts, d.wall), n = r.pts.length, start = d.o.flip ? d.own : !d.own; // петли в начале стены
    const busy = (w, u) => Auto.crowded(p, r, w, u, 0.36) || Obj.doors(p, r).some(x => x.wall === w && Math.abs(x.u - u) < x.w / 2 + 0.06);
    const side = s => s > 0 ? d.u + d.w / 2 + gap : d.u - d.w / 2 - gap, order = start ? [1, -1] : [-1, 1];
    for (const s of order) for (let k = 0; k < 4; k++) { const u = side(s) + s * k * 0.2; if (u > 0.06 && u < len - 0.06 && !busy(d.wall, u)) return { wall: d.wall, u }; }
    for (const s of order) { const w = s > 0 ? (d.wall + 1) % n : (d.wall - 1 + n) % n, L = Geo.wall(r.pts, w); for (let k = 0; k < 6; k++) { const v = Math.max(0.2, gap - 0.3) + k * 0.2, u = s > 0 ? v : L - v; if (u > 0.05 && u < L - 0.05 && !busy(w, u)) return { wall: w, u }; } }
    const q = Geo.at(r.pts, d.wall, d.u); let best = null; // тесно: ближайшее к двери свободное место, в крайнем случае вплотную
    for (const g of [0.36, 0.28, 0.2]) { for (const s of Auto.spans(p, r, { near: g })) for (let u = s.a; u <= s.b; u += 0.05) { if (Auto.crowded(p, r, s.wall, u, g)) continue; const a = Geo.at(r.pts, s.wall, u), k = hyp(a.x - q.x, a.y - q.y); if (!best || k < best[0]) best = [k, s.wall, u]; } if (best) break; }
    return best ? { wall: best[1], u: best[2] } : { wall: d.wall, u: 0.1 };
  },
  /** Слаботочный щит: на стене электрощита, если там есть место. */
  lowp(p, r) {
    const pn = p.pts.find(t => t.type === 'panel'); r = r || pn && Obj.room(p, pn.room) || p.rooms.find(q => q.type === 'hall') || p.rooms[0]; if (!r) return null; const w = pn && pn.room === r.id ? pn.wall : null, L = Auto.spans(p, r), s = L.find(s => w == null || s.wall === w) || L[0]; if (!s) return null;
    return Auto.wallPt(p, r, 'lowp', s.wall, s.wall === w ? (Math.abs(s.a - pn.u) < Math.abs(s.b - pn.u) ? s.a + 0.2 : s.b - 0.2) : s.a + 0.3);
  },
  /** Дверь, через которую в комнату входят: из коридора, иначе любая. */
  door(p, r) {
    const ds = Obj.doors(p, r).filter(d => d.o.kind !== 'win'), other = d => Auto.across(p, r, d);
    return ds.find(d => other(d) && other(d).type === 'hall') || ds.find(d => other(d) && other(d).type !== 'balcony' && other(d).type !== 'out') || ds.find(d => !other(d)) || ds[0] || null;
  },
  /** Комната по ту сторону двери. */
  across(p, r, d) { if (!d.own) return Obj.room(p, d.o.room); return Obj.rooms(p, r.f).find(q => q.id !== r.id && Obj.doors(p, q).some(x => x.o.id === d.o.id)) || null; },
  switchIn(p, r, type, n, o) { const d = Auto.door(p, r); let pl; if (d) pl = Auto.atDoor(p, r, d); else { const s = Auto.spans(p, r)[0]; if (!s) return null; pl = { wall: s.wall, u: s.a + 0.2 }; } return Auto.wallPt(p, r, type, pl.wall, pl.u, Object.assign({ n }, o)); },
  /** Выключатель снаружи: в соседней комнате у этой же двери. */
  switchOut(p, r, n, o) {
    const d = Auto.door(p, r), q = d && Auto.across(p, r, d); if (!q) return Auto.switchIn(p, r, 'sw', n, o);
    const e = Obj.doors(p, q).find(x => x.o.id === d.o.id), pl = Auto.atDoor(p, q, e); return Auto.wallPt(p, q, 'sw', pl.wall, pl.u, Object.assign({ n, for: r.id }, o));
  },
  /** Ровная сетка точечных светильников. */
  spots(p, r, n) {
    const b = Geo.bounds(r.pts); let best = null;
    for (let c = 1; c <= n; c++) { const w = Math.ceil(n / c); if (c * w !== n) continue; const k = Math.max(b.w / c / (b.h / w), b.h / w / (b.w / c)); if (!best || k < best[0]) best = [k, c, w]; }
    const [, c, w] = best || [0, n, 1]; for (let j = 0; j < w; j++) for (let i = 0; i < c; i++) { const q = P(b.x0 + b.w * (i + .5) / c, b.y0 + b.h * (j + .5) / w); if (Geo.inside(r.pts, q)) Auto.freePt(p, r, 'spot', q); }
  },
  /** Добрать блоки розеток до нужного числа: каждый следующий — подальше от остальных. */
  sockets(p, r, need, type, n, o) {
    for (;;) {
      const have = p.pts.filter(t => t.room === r.id && isSock(t)); if (have.length >= need) return;
      const c = []; for (const s of Auto.spans(p, r)) { if (s.len < 0.25) continue; const m = Math.min(0.3, s.len / 2); c.push([s.wall, s.a + m], [s.wall, s.b - m]); if (s.len > 2.4) c.push([s.wall, (s.a + s.b) / 2]); }
      if (!c.length) return;
      const pos = have.map(t => Obj.pos(p, t)), free = c.filter(([w, u]) => !Auto.crowded(p, r, w, u, 0.4)); let best = null;
      for (const [w, u] of free.length ? free : c) { const q = Geo.at(r.pts, w, u), d = pos.length ? Math.min(...pos.map(a => hyp(a.x - q.x, a.y - q.y))) : Geo.wall(r.pts, w); if (!best || d > best[0] + 1e-6) best = [d, w, u]; }
      Auto.wallPt(p, r, type, best[1], best[2], Object.assign({ n }, o));
    }
  },

  /** Коробка уравнивания потенциалов: низко на стене, подальше от воды и от других точек. */
  kup(p, r) {
    const water = p.pts.filter(t => t.room === r.id && ['bath', 'shower'].includes(t.type)); let best = null;
    for (const s of Auto.spans(p, r, { near: 0.12 })) for (let u = s.a + 0.05; u <= s.b; u += 0.1) { const q = Geo.at(r.pts, s.wall, u), k = Math.min(1, ...water.map(b => distMark(b, q))) - (Auto.crowded(p, r, s.wall, u, 0.3) ? 0.5 : 0); if (!best || k > best[0] + 1e-6) best = [k, s.wall, u]; }
    return Auto.wallPt(p, r, 'kup', best ? best[1] : 0, best ? best[2] : 0.2);
  },

  /** Входная дверь: сначала ищем в прихожей. */
  entry(p) { for (const r of p.rooms.filter(r => !ROOM[r.type].out && r.type !== 'balcony').sort((a, b) => (b.type === 'hall') - (a.type === 'hall'))) for (const d of Obj.doors(p, r)) if (d.o.kind === 'door' && d.w < 2) { const q = Auto.across(p, r, d); if (!q || q.type === 'out') return { r, d }; } return null; },
  /** Кнопка «Всё выключить» у входной двери, а если двери нет — рядом со щитом. */
  master(p) {
    const e = Auto.entry(p); if (e) { const a = Auto.atDoor(p, e.r, e.d); return Auto.wallPt(p, e.r, 'mst', a.wall, a.u); }
    const t = p.pts.find(t => t.type === 'panel' && t.room && t.wall != null); if (!t) return null; const r = Obj.room(p, t.room), len = Geo.wall(r.pts, t.wall); return Auto.wallPt(p, r, 'mst', t.wall, t.u + 0.6 < len ? t.u + 0.5 : t.u - 0.5);
  },

  /** Расставить точки в комнате. on — что включено (см. options). */
  fill(p, r, on = Auto.defaults(p, r)) {
    const start = p.pts.length, area = Geo.area(r.pts), W = (t, w, u, o) => Auto.wallPt(p, r, t, w, u, o), W_ = (q, t, w, u, o) => Auto.wallPt(p, q, t, w, u, o), F = (t, q, o) => Auto.freePt(p, r, t, q, o), C = Geo.label(r.pts), b = Geo.bounds(r.pts);
    const long = Math.max(b.w, b.h), dir = b.w >= b.h ? P(1, 0) : P(0, 1);
    const line = (type, n) => { for (let i = 0; i < n; i++) { const q = P(C.x + dir.x * (i - (n - 1) / 2) * long / n, C.y + dir.y * (i - (n - 1) / 2) * long / n); F(type, Geo.inside(r.pts, q) ? q : C); } };
    if (r.type === 'room') {
      const bed = Auto.isBed(r);
      if (on.light) { F('lamp', C); }
      if (on.spots) { const n = area > 22 ? 8 : area > 12 ? 6 : 4; const at = p.pts.length; Auto.spots(p, r, n); for (const t of p.pts.slice(at)) if (hyp(t.x - C.x, t.y - C.y) < 0.35) p.pts.splice(p.pts.indexOf(t), 1); }
      const sp0 = Auto.spans(p, r, { near: 0 }), dr = Auto.door(p, r), dq = dr ? Geo.at(r.pts, dr.wall, dr.u) : C, away = s => { const q = Geo.at(r.pts, s.wall, (s.a + s.b) / 2); return hyp(q.x - dq.x, q.y - dq.y); };
      const S0 = sp0.filter(s => s.len > sp0[0].len * 0.85).sort((a, b) => away(b) - away(a))[0], mid = S0 && (S0.a + S0.b) / 2;
      if (on.light || on.spots) { const n = on.light && on.spots ? 2 : 1, two = bed && on.two && S0 && S0.len > 2.4; Auto.switchIn(p, r, two ? 'swp' : 'sw', n); if (two) W('swp', S0.wall, mid - 1.35 > S0.a ? mid - 1.35 : S0.a + 0.15, { n, h: 0.7 }); }
      if (on.ac) { const w = p.opens.find(o => o.room === r.id && o.kind === 'win'), n = r.pts.length, sp = Auto.spans(p, r); const s = w && sp.filter(s => s.len > 0.6 && !(S0 && !bed && s.wall === S0.wall && sp.some(x => x.wall !== S0.wall && [(w.wall + 1) % n, (w.wall - 1 + n) % n].includes(x.wall))) && !(bed && S0 && s.wall === S0.wall) && [(w.wall + 1) % n, (w.wall - 1 + n) % n].includes(s.wall)).sort((x, y) => y.len - x.len)[0] || sp[0]; if (s) { const by0 = w && s.wall === (w.wall + 1) % n; W('ac', s.wall, by0 ? s.a + 0.45 : s.b - 0.45); } }
      if (on.sock && S0) {
        const zone = (w, u, s) => { if (!on.low) return; if (s && Frames.posts(s) + 2 <= FRMAX) { Frames.lay(p, [s, W('net', w, u), W('tv', w, u)], u); return; } const L = Geo.wall(r.pts, w), ok = v => v > 0.1 && v < L - 0.1 && !Auto.crowded(p, r, w, v, 0.34) && !Obj.doors(p, r).some(x => x.wall === w && x.o.kind !== 'win' && Math.abs(x.u - v) < x.w / 2 + 0.1); const V = [1, -1].map(k => [u + k * 0.42, u + k * 0.8]).concat([[u + 0.42, u - 0.42]]), v = V.find(a => a.every(ok)) || V[u + 0.9 < L ? 0 : 1]; W('net', w, v[0]); W('tv', w, v[1]); };
        if (bed && S0.len > 2.4) {
          W('sock', S0.wall, mid - 1, { n: 2, h: 0.7 }); W('sock', S0.wall, mid + 1, { n: 2, h: 0.7 });
          const S1 = Auto.spans(p, r).filter(s => s.wall !== S0.wall && s.len > 1).sort((a, b) => ((b.wall - S0.wall + 4) % 2 ? 0 : 1) - ((a.wall - S0.wall + 4) % 2 ? 0 : 1) || b.len - a.len)[0]; if (S1) zone(S1.wall, (S1.a + S1.b) / 2, W('sock', S1.wall, (S1.a + S1.b) / 2, { n: 2 }));
        } else zone(S0.wall, mid, W('sock', S0.wall, mid, { n: 3 })); // розетки, интернет и ТВ в одной рамке
        Auto.sockets(p, r, Math.max(3, sockNeed(r)), 'sock', 2);
      }
    }
    if (r.type === 'kitchen') {
      const sp = Auto.spans(p, r), A = sp[0], B = sp.find(s => s.wall !== A?.wall && s.len > 0.6);
      const d = Auto.door(p, r); let rev = false; if (A && d) { const q = Geo.at(r.pts, d.wall, d.u), a = Geo.at(r.pts, A.wall, A.a), c = Geo.at(r.pts, A.wall, A.b); rev = hyp(a.x - q.x, a.y - q.y) > hyp(c.x - q.x, c.y - q.y); }
      if (A) {
        const row = []; if (on.tech) row.push(['fridge', 0.55]); if (on.sock) row.push(['sockk', 0.5, { n: 2 }]); if (on.cook) row.push(['oven', 0.4], ['hob', 0.4]); if (on.tech) row.push(['hood', 0.4]); if (on.sock) row.push(['sockk', 0.5, { n: 2 }]); if (on.tech) row.push(['dish', 0.45]);
        const need = sum(row, x => x[1]), k = Math.min(1.15, A.len / Math.max(0.1, need)); let u = (A.len - need * k) / 2;
        for (const [t, w, o] of row) { const c = u + w * k / 2; W(t, A.wall, rev ? A.b - c : A.a + c, o); u += w * k; }
      }
      if (on.light) F('lamp', C); if (on.spots) { const at = p.pts.length; Auto.spots(p, r, area > 16 ? 6 : 4); for (const t of p.pts.slice(at)) if (hyp(t.x - C.x, t.y - C.y) < 0.35) p.pts.splice(p.pts.indexOf(t), 1); }
      if (on.light || on.spots) Auto.switchIn(p, r, 'sw', on.light && on.spots ? 2 : 1);
      if (on.sock) { if (B) W('sock', B.wall, (B.a + B.b) / 2, { n: 2 }); for (let i = 0; i < 4 && hasKit(p, r) < sockNeed(r); i++) Auto.sockets(p, r, p.pts.filter(t => t.room === r.id && isSock(t)).length + 1, 'sock', 2); if (area > 16) Auto.sockets(p, r, p.pts.filter(t => t.room === r.id && isSock(t)).length + 2, 'sock', 2); }
    }
    if (r.type === 'hall') {
      const ds = Obj.doors(p, r).filter(d => d.o.kind === 'door'), inn = ds.find(d => { const q = Auto.across(p, r, d); return !q || q.type === 'out'; }), has = t => p.pts.some(x => x.type === t);
      if (on.panel && !has('panel')) { const pl = inn ? Auto.atDoor(p, r, inn, 0.75) : null, s = Auto.spans(p, r)[0]; if (pl) W('panel', pl.wall, pl.u); else if (s) W('panel', s.wall, s.a + 0.5); }
      if (on.light) {
        const n = Math.max(1, Math.round(long / 1.5)); line(n > 1 ? 'spot' : 'lamp', n);
        if (long >= 4) { const a = inn ? Auto.atDoor(p, r, inn) : null, first = a ? W('swp', a.wall, a.u, { n: 1 }) : Auto.switchIn(p, r, 'swp', 1), q0 = first && Obj.pos(p, first); let best = null; for (const s of Auto.spans(p, r)) for (const u of [s.a + 0.15, s.b - 0.15]) { if (u < s.a || u > s.b || Auto.crowded(p, r, s.wall, u, 0.36)) continue; const q = Geo.at(r.pts, s.wall, u), d = hyp(q.x - q0.x, q.y - q0.y); if (!best || d > best[0]) best = [d, s.wall, u]; } if (best) W('swp', best[1], best[2], { n: 1 }); }
        else { const a = inn ? Auto.atDoor(p, r, inn) : null; if (a) W('sw', a.wall, a.u, { n: 1 }); else Auto.switchIn(p, r, 'sw', 1); }
      }
      if (on.low) { if (!has('lowp')) Auto.lowp(p, r); if (inn && !has('dom')) { const a = Auto.atDoor(p, r, inn, 0.2); W('dom', a.wall, a.u); } }
      if (on.mst && !has('mst')) Auto.master(p);
      if (on.sock) Auto.sockets(p, r, Math.max(1, sockNeed(r)), 'sock', 1);
    }
    if (r.type === 'bath') {
      const d = Auto.door(p, r), n = r.pts.length;
      if (on.marks && !p.pts.some(t => t.room === r.id && ['bath', 'shower'].includes(t.type))) {
        const cand = r.pts.map((_, i) => i).filter(i => Geo.wall(r.pts, i) >= 1.7 && !Obj.doors(p, r).some(x => x.wall === i && x.o.kind !== 'win')).sort((x, y) => { const q = d ? Geo.at(r.pts, d.wall, d.u) : C, m = i => { const a = Geo.at(r.pts, i, Geo.wall(r.pts, i) / 2); return hyp(a.x - q.x, a.y - q.y); }; return m(y) - m(x); });
        if (cand.length) { const i = cand[0], f = Geo.frame(r.pts, i), q = d ? Geo.at(r.pts, d.wall, d.u) : C, u = Math.abs((q.x - f.a.x) * f.dx + (q.y - f.a.y) * f.dy) < f.len / 2 ? f.len - 0.87 : 0.87, m = Geo.at(r.pts, i, u, 0.37); F('bath', m, { rot: Math.abs(f.dx) < 0.5 }); }
        else { const far = r.pts.map((q, i) => [d ? hyp(q.x - Geo.at(r.pts, d.wall, d.u).x, q.y - Geo.at(r.pts, d.wall, d.u).y) : 0, i]).sort((x, y) => y[0] - x[0])[0][1], q = r.pts[far], s = P(Math.sign(C.x - q.x), Math.sign(C.y - q.y)); F('shower', P(q.x + s.x * 0.47, q.y + s.y * 0.47)); }
      }
      const water = p.pts.filter(t => t.room === r.id && ['bath', 'shower'].includes(t.type));
      /** Самое свободное место на стене не ближе 65 см к воде. */
      const dry = () => { let best = null; for (const s of Auto.spans(p, r)) for (let u = s.a + 0.1; u <= s.b - 0.05; u += 0.1) { const q = Geo.at(r.pts, s.wall, u), m = water.length ? Math.min(...water.map(b => distMark(b, q))) : 2; if (m < 0.65 || Auto.crowded(p, r, s.wall, u, 0.42)) continue; const k = Math.min(m, 1.6) - (d && s.wall === d.wall ? 0.4 : 0); if (!best || k > best[0] + 1e-6) best = [k, s.wall, u]; } return best; };
      for (const [k, t, o] of [['wash', 'wash'], ['sock', 'sockw', { n: 1 }], ['boiler', 'boiler'], ['towel', 'towel']]) if (on[k]) { const q = dry(); if (q) W(t, q[1], q[2], o); }
      if (on.marks && !p.pts.some(t => t.room === r.id && t.type === 'sink')) { const s = p.pts.find(t => t.room === r.id && t.type === 'sockw' && t.wall != null); if (s) { const f = Geo.frame(r.pts, s.wall), u = clamp(s.u + (s.u > f.len / 2 ? -0.45 : 0.45), 0.32, f.len - 0.32); F('sink', Geo.at(r.pts, s.wall, u, 0.27), { rot: Math.abs(f.dx) < 0.5 }); } }
      if (on.fan) { const bowl = p.pts.find(t => t.room === r.id && t.type === 'sink'), c = Auto.spans(p, r).filter(s => !d || s.wall !== d.wall).flatMap(s => [s.a + 0.2, s.b - 0.2].map(u => { const q = Geo.at(r.pts, s.wall, u); return [Math.min(9, ...water.map(b => distMark(b, q))) - (bowl && distMark(bowl, q) < 0.35 ? 3 : 0) - (Auto.crowded(p, r, s.wall, u, 0.36) ? 3 : 0), s.wall, u]; })).sort((a, b) => b[0] - a[0])[0]; if (c) W('fan', c[1], c[2]); }
      if (on.light) { line('spot', area > 4.5 ? 3 : 2); Auto.switchOut(p, r, on.fan ? 2 : 1); }
      if (on.warm) { const q = d && Auto.across(p, r, d), o = { area: rnd(Math.max(1, (area - (on.marks ? 1.6 : 0.5)) * 0.85), 0.5), for: r.id }; if (q) { const e = Obj.doors(p, q).find(x => x.o.id === d.o.id), pl = Auto.atDoor(p, q, e); W_(q, 'warm', pl.wall, pl.u, o); } else { const s = dry(); if (s) W('warm', s[1], s[2], o); } }
    }
    if (on.kup && !p.pts.some(t => t.type === 'kup' && t.room === r.id)) Auto.kup(p, r);
    if (r.type === 'wc') { if (on.light) F('spot', C); if (on.fan) { const d = Auto.door(p, r), s = Auto.spans(p, r).find(s => !d || s.wall !== d.wall); if (s) W('fan', s.wall, (s.a + s.b) / 2); } if (on.light) Auto.switchOut(p, r, on.fan ? 2 : 1); }
    if (r.type === 'store' || r.type === 'stairs') if (on.light) { F('lamp', C); Auto.switchIn(p, r, 'sw', 1); }
    if (r.type === 'balcony') { if (on.light) { const n = b.w * b.h > 5 ? 2 : 1; line('lamp', n); Auto.switchOut(p, r, 1); } if (on.sock) { const s = Auto.spans(p, r)[0]; if (s) W('sockw', s.wall, s.b - 0.3, { h: 0.9 }); } }
    if (r.type === 'tech') { if (on.light) { F('lamp', C); Auto.switchOut(p, r, 1); } const put = (k, o) => { const s = Auto.spans(p, r)[0]; if (s) W(k, s.wall, s.a + Math.min(0.35, s.len / 2), o); }; if (on.gasb) put('gasb'); if (on.ebo) put('ebo'); if (on.boiler) put('boiler'); if (on.pump) put('pump'); if (on.sock) put('sock', { n: 2, h: 0.9 }); }
    if (r.type === 'garage') { if (on.light) { line('lamp', 2); Auto.switchIn(p, r, 'sw', 1); } const gate = Obj.doors(p, r).find(d => d.w > 2); if (on.gate) { if (gate) { const a = Auto.atDoor(p, r, gate, 0.35); W('gate', a.wall, a.u); } else { const s = Auto.spans(p, r)[0]; if (s) W('gate', s.wall, s.a + 0.4); } } if (on.sock) Auto.sockets(p, r, 3, 'sock', 2, { h: 0.9 }); const put = k => { const s = Auto.spans(p, r)[0]; if (s) W(k, s.wall, (s.a + s.b) / 2); }; if (on.s380) put('s380'); if (on.ev) put('ev'); }
    if (r.type === 'out') {
      const d = Auto.door(p, r), w = d ? d.wall : 0, len = Geo.wall(r.pts, w);
      if (on.light) { const at = d ? [d.u - d.w / 2 - 0.35, d.u + d.w / 2 + 0.35].filter(u => u > 0.1 && u < len - 0.1) : [len / 2]; at.slice(0, len > 3 ? 2 : 1).forEach(u => W('lout', w, u)); Auto.switchOut(p, r, 1); }
      if (on.sock) { const s = Auto.spans(p, r).find(s => s.wall === w); if (s) W('sockw', s.wall, s.b - 0.3, { h: 0.6 }); }
    }
    return p.pts.slice(start);
  },
  /** Весь объект: сначала прихожая со щитом, потом остальные. */
  all(p, replace) { if (replace) { p.pts = []; Lines.reset(p); } const o = ['hall', 'room', 'kitchen', 'bath', 'wc', 'store', 'balcony', 'tech', 'garage', 'stairs', 'out']; for (const r of p.rooms.slice().sort((a, b) => o.indexOf(a.type) - o.indexOf(b.type))) if (!p.pts.some(t => t.room === r.id && t.type !== 'panel' && t.type !== 'lowp' && !t.for)) Auto.fill(p, r); if (!p.pts.some(t => t.type === 'panel') && p.rooms.length) { const r = p.rooms.find(r => r.type === 'hall') || p.rooms[0], s = Auto.spans(p, r)[0]; if (s) Auto.wallPt(p, r, 'panel', s.wall, s.a + 0.3); } },
};
