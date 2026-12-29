'use strict';
// Объект (квартира или дом) и всё, что считается по его плану:
// группы, трассы и метраж кабеля, автоматы и УЗО, щит, проверки по нормам, смета и материалы.

const newProject = o => Object.assign({
  id: uid(), name: '', kind: 'flat', status: 'wait', created: Date.now(), updated: Date.now(),
  client: { name: '', phone: '', addr: '', note: '' },
  set: { ph: 1, kw: 7, H: 2.7, hs: 0.3, hw: 0.9, hk: 1, wall: 'concrete', route: 'ceil', topo: 'loop', prot: 'rcd', reserve: 10, relay: true, fire: false, spd: false, over: false, spare: 20, inLen: 5, main: 0, gofra: true, skob: 1, sep: 1, meter: false, meterW: 0, brand: '' },
  floors: [{ id: 'f1', t: tr`1 этаж` }], rooms: [], opens: [], pts: [], ug: [], mg: {}, lines: null, gs: {}, pays: [], stages: [], photos: [], unders: [], doc: {},
  est: { q: {}, p: {}, off: {}, extra: [], disc: 0, mat: true },
}, o);

const Obj = {
  /** Объект из старой записи или из копии: добавить недостающее, убрать битое. */
  fix(d) {
    const b = newProject(), p = Object.assign(b, d);
    p.set = Object.assign(newProject().set, { sep: 0, skob: 0 }, d.set); p.client = Object.assign(newProject().client, d.client); p.est = Object.assign(newProject().est, d.est);
    for (const k of ['floors', 'rooms', 'opens', 'pts', 'ug', 'pays', 'stages', 'photos', 'unders']) if (!Array.isArray(p[k])) p[k] = b[k];
    if (!p.floors.length) p.floors = newProject().floors;
    const fl = new Set(p.floors.map(f => f.id));
    p.rooms = p.rooms.filter(r => Array.isArray(r.pts) && r.pts.length > 2 && fl.has(r.f) && ROOM[r.type]);
    const rm = new Set(p.rooms.map(r => r.id));
    p.opens = p.opens.filter(o => rm.has(o.room)); p.pts = p.pts.filter(t => PT[t.type] && fl.has(t.f));
    for (const t of p.pts) if (t.room && !rm.has(t.room)) { t.room = null; t.wall = null; }
    p.lines = p.lines && typeof p.lines === 'object' ? { S: { ...p.lines.S }, L: { ...p.lines.L }, P: { ...p.lines.P } } : null; p.gs = p.gs && typeof p.gs === 'object' ? p.gs : {}; p.mg = p.mg && typeof p.mg === 'object' && !Array.isArray(p.mg) ? p.mg : {}; p.doc = p.doc && typeof p.doc === 'object' ? p.doc : {}; p.photos = p.photos.filter(x => x && x.id); p.stages = p.stages.filter(s => s && s.id && s.t); for (const s of p.stages) { if (!Array.isArray(s.todo)) s.todo = []; if (!Array.isArray(s.cls)) s.cls = []; }
    return p;
  },
  room: (p, id) => by(p.rooms, id),
  rooms: (p, f) => p.rooms.filter(r => r.f === f),
  H: (p, f) => (by(p.floors, f) || {}).H || p.set.H,
  type: pt => PT[pt.type],
  name: pt => pt.t || PT[pt.type].t,
  /** Место точки на плане: координаты и нормаль внутрь комнаты (для стенных). */
  pos(p, pt) {
    const r = pt.room && Obj.room(p, pt.room);
    if (r && pt.wall != null && r.pts[pt.wall]) { const f = Geo.frame(r.pts, pt.wall), u = clamp(pt.u, 0, f.len); return { x: f.a.x + f.dx * u, y: f.a.y + f.dy * u, nx: f.nx, ny: f.ny, dx: f.dx, dy: f.dy, wall: true, len: f.len, u }; }
    return { x: pt.x, y: pt.y, nx: 0, ny: 0, dx: 1, dy: 0, wall: false };
  },
  /** Высота точки от пола. */
  z(p, pt) {
    const t = PT[pt.type], H = Obj.H(p, pt.f);
    if (pt.h != null) return Math.min(pt.h, H);
    if (t.h === 'top' || t.h == null) return H;
    return Math.min(typeof t.h === 'string' ? p.set[t.h] : t.h, H);
  },
  posts: pt => pt.n || PT[pt.type].n || 1,
  /** Паспортная мощность, кВт. */
  kw(pt) { const t = PT[pt.type]; if (t.wpm) return (pt.len || t.len) * (pt.wm || t.wpm) / 1000; if (t.wpa) return (pt.area || t.area) * t.wpa / 1000; return pt.kw != null ? pt.kw : t.kw || 0; },
  /** Проёмы комнаты, в том числе записанные на соседней комнате: { o, wall, u, w }. */
  doors(p, r) {
    const res = [];
    for (const o of p.opens) {
      const q = Obj.room(p, o.room); if (!q || q.f !== r.f) continue;
      if (q.id === r.id) { res.push({ o, wall: o.wall, u: o.u, w: o.w, own: true }); continue; }
      if (o.kind === 'win') continue;
      const c = Geo.at(q.pts, o.wall, o.u), n = Geo.nearWall(r.pts, c); if (!n || n.d > 0.36) continue;
      const a = Geo.frame(q.pts, o.wall), b = Geo.frame(r.pts, n.i); if (Math.abs(a.dx * b.dx + a.dy * b.dy) < 0.9) continue;
      res.push({ o, wall: n.i, u: n.u, w: o.w, own: false });
    }
    return res;
  },
  /** Комната, в которой лежит точка плана. */
  roomAt(p, f, q) { const rs = Obj.rooms(p, f); for (let i = rs.length - 1; i >= 0; i--) if (Geo.inside(rs[i].pts, q)) return rs[i]; return null; },
  /** Сколько метров по стенам от первого угла — порядок точек по кругу комнаты. */
  around(p, pt) { const r = pt.room && Obj.room(p, pt.room); if (!r || pt.wall == null) return 1e3; let s = pt.u; for (let i = 0; i < pt.wall; i++) s += Geo.wall(r.pts, i); return s; },
  area: p => sum(p.rooms.filter(r => !ROOM[r.type].out), r => Geo.area(r.pts)),
};
/** Размер мебели, ориентира, зеркала: W — ширина, D — глубина, w и d — то же вдоль осей плана, h — высота, z — низ от пола. */
function markSize(t) { const q = PT[t.type], W = t.fw || q.w, D = t.fd || q.d, turn = q.fur ? (t.dir || 0) % 2 : t.rot; return { W, D, w: turn ? D : W, d: turn ? W : D, h: t.fh || q.tall || 0, z: t.fz ?? q.low ?? 0 }; }
/** Откуда меряют место u на стене i: выключатель у двери — от дверного откоса, остальное — от ближайшего угла. pts — точки рамки, right — заранее выбранный угол.
 *  e — место этой отметки вдоль стены, k — в какую сторону от неё точка, v — метры, right — отметка справа, если смотреть из комнаты, door — это откос. */
function wallRef(p, r, i, u, pts, right) {
  const L = Geo.wall(r.pts, i), cw = Geo.signed(r.pts) >= 0, l = cw ? u : L - u; let b = null;
  if (right == null && pts && pts.some(isCtl)) for (const d of Obj.doors(p, r)) if (d.wall === i && d.o.kind !== 'win') for (const k of [-1, 1]) { const e = d.u + k * d.w / 2, v = (u - e) * k; if (v >= 0 && (!b || v < b.v)) b = { e, k, v, right: cw === k < 0, door: d.o.id }; }
  if (b && (b.v <= 1 || b.v <= Math.min(l, L - l))) return b;
  right ??= l > L - l + 0.005; const k = right === cw ? -1 : 1; return { e: k > 0 ? 0 : L, k, v: right ? L - l : l, right, door: null };
}

// ---------- светодиодная лента ----------
const LEDV = 24, DRV = [60, 100, 150, 200, 250, 400]; // напряжение ленты и мощности блоков питания из образца цен
const Led = {
  /** Лента лежит от точки питания в одну сторону: to 1 — вправо, а стоя вниз, -1 — влево или вверх, если смотреть из комнаты. У начерченных раньше направления нет: они лежат по обе стороны от точки. */
  one: t => t.type === 'led' && !!t.to && !t.way,
  len: t => t.len || PT.led.len,
  side: (p, t) => t.to * (Geo.signed(Obj.room(p, t.room).pts) >= 0 ? 1 : -1),
  /** Куски ленты по стенам: [стена, от, до] по ходу от питания; длинная лента заворачивает за угол. */
  run(p, t) {
    const r = Obj.room(p, t.room), R = []; if (!r || t.wall == null || t.ver) return R; const n = r.pts.length, k = Led.side(p, t); let i = t.wall, u = clamp(t.u, 0, Geo.wall(r.pts, i)), left = Led.len(t);
    for (let g = 0; left > 0.005 && g <= n; g++) { const L = Geo.wall(r.pts, i), e = clamp(u + k * left, 0, L); if (Math.abs(e - u) > 0.001) R.push([i, u, e]); left -= Math.abs(e - u); i = (i + k + n) % n; u = k > 0 ? 0 : Geo.wall(r.pts, i); } return R;
  },
  /** Те же куски ломаной на плане, метры от точки питания. */
  way(p, t) {
    if (t.way) return t.way; if (!Led.one(t) || t.ver) return null; const r = Obj.room(p, t.room), q = Obj.pos(p, t), s = 0.05, W = [], R = Led.run(p, t); R.forEach(([i, a, b], j) => { const L = Geo.wall(r.pts, i), c = u => clamp(u, Math.min(s, L / 2), Math.max(L - s, L / 2)); W.push(Geo.at(r.pts, i, j ? c(a) : a, s), Geo.at(r.pts, i, j < R.length - 1 ? c(b) : b, s)); });
    return W.length ? [W.map(a => [rnd(a.x - q.x, 0.001), rnd(a.y - q.y, 0.001)])] : null;
  },
  /** Стоячая лента: от питания до другого конца, метры от пола. */
  rise(p, t) { const z = Obj.z(p, t); return [z, clamp(z - t.to * Led.len(t), 0, Obj.H(p, t.f))]; },
  top(p, t) { if (t.h != null && t.h > Obj.H(p, t.f) - 0.02) delete t.h; },
  /** Подключить с другого конца: лента остаётся на месте. */
  flip(p, t) { if (t.ver) { t.h = rnd(Led.rise(p, t)[1], 0.001); Led.top(p, t); } else { const R = Led.run(p, t); if (!R.length) return; const [i, , b] = R[R.length - 1]; t.wall = i; t.u = rnd(b, 0.001); const q = Obj.pos(p, t); t.x = rnd(q.x); t.y = rnd(q.y); } t.to = -t.to; },
  /** Дать ленте направление: старая лежала вокруг точки, теперь точка на левом конце. */
  aim(p, t) { if (t.to) return; const r = Obj.room(p, t.room), L = Geo.wall(r.pts, t.wall), k = Geo.signed(r.pts) >= 0 ? 1 : -1, l = Math.min(Led.len(t), L); delete t.ring; t.to = 1; t.u = rnd(clamp(t.u - k * l / 2, 0, L), 0.001); if (k > 0 ? t.u + l > L : t.u - l < 0) t.u = rnd(k > 0 ? L - l : l, 0.001); const q = Obj.pos(p, t); t.x = rnd(q.x); t.y = rnd(q.y); },
  /** Положить или поставить. */
  turn(p, t, ver) {
    Led.aim(p, t); if (!!t.ver === !!ver) return; delete t.h; const r = Obj.room(p, t.room), L = Geo.wall(r.pts, t.wall); if (ver) { t.ver = 1; t.to = 1; t.len = rnd(Math.min(Led.len(t), Obj.H(p, t.f)), 0.01); return; }
    delete t.ver; const k = Geo.signed(r.pts) >= 0 ? 1 : -1, a = k > 0 ? t.u : L - t.u; t.to = a > L / 2 ? -1 : 1; t.len = rnd(Math.max(0.3, Math.max(a, L - a) - 0.05), 0.1);
  },
  /** Новая лента: вдоль всей стены, питание с того края, где нажали. */
  fresh(p, t) { const r = Obj.room(p, t.room), L = Geo.wall(r.pts, t.wall), near = t.u <= L / 2, k = Geo.signed(r.pts) >= 0 ? 1 : -1; t.u = near ? 0.05 : rnd(L - 0.05, 0.001); t.to = near ? k : -k; t.len = Math.max(0.3, Math.floor((L - 0.05) * 10 + 0.01) / 10); t.drv = 'near'; const q = Obj.pos(p, t); t.x = rnd(q.x); t.y = rnd(q.y); },
  /** Блок питания с запасом 25 %: сколько и какой мощности. */
  drive(W) { const need = W * 1.25, n = Math.max(1, Math.ceil(need / DRV[DRV.length - 1])); return { n, w: DRV.find(x => x * n >= need) || DRV[DRV.length - 1] }; },
  /** Кабель 24 В от блока до ленты: сколько ниток и какое сечение, чтобы потерять не больше 3 %. */
  cable(W, L) { for (let n = 1; ; n++) { const i = W / LEDV / n, s = [1.5, 2.5, 4, 6].find(s => 2 * RHO * L * i / s / LEDV <= 0.03); if (s || n > 5) return { n, s: s || 6, drop: 200 * RHO * L * i / (s || 6) / LEDV }; } },
};

// ---------- общие рамки ----------
const POST = 0.071, FRMAX = 5; // между центрами соседних подрозетников, м; постов в самой длинной рамке
const FRT = new Set(['sock', 'sockk', 'sw', 'swp', 'swx', 'btn', 'dim', 'bbtn', 'net', 'tv', 'mst', 'warm', 'out', 'kout']);
const Frames = {
  can: t => FRT.has(t.type),
  /** Сколько мест в рамке занимает точка: выключатель на три клавиши — это одно место. */
  posts: t => isSock(t) || t.type === 'net' || t.type === 'tv' ? Obj.posts(t) : 1,
  gap: (a, b) => (Frames.posts(a) + Frames.posts(b)) / 2 * POST,
  /** Все рамки объекта: { pts — слева направо по ходу стены или сверху вниз, v — стоит вертикально, n — постов, room, wall, u и z — середина }. */
  of(p) {
    const W = new Map(), res = []; for (const t of p.pts) if (Frames.can(t) && t.room && t.wall != null) { const k = t.room + ':' + t.wall; W.set(k, [...(W.get(k) || []), t]); }
    for (const l of W.values()) {
      let left = l.map(t => ({ t, z: Obj.z(p, t), n: Frames.posts(t) }));
      // вертикальные: начинаются с точки с пометкой vt, одиночная точка вплотную сверху или снизу входит в ту же рамку
      if (l.some(t => t.vt)) for (const a of left.filter(a => a.t.vt).sort((a, b) => b.z - a.z)) {
        if (!left.includes(a)) continue; const F = [a]; let n = a.n;
        const add = down => { for (;;) { const e = down ? F[F.length - 1] : F[0], b = left.find(b => !F.includes(b) && (b.t.vt || b.n === 1) && Math.abs(b.t.u - a.t.u) < 0.013 && Math.abs((down ? e.z - b.z : b.z - e.z) - (e.n + b.n) / 2 * POST) < 0.013 && n + b.n <= FRMAX); if (!b) return; if (down) F.push(b); else F.unshift(b); n += b.n; } };
        add(true); add(false); if (n < 2) continue; left = left.filter(b => !F.includes(b));
        res.push({ pts: F.map(b => b.t), v: 1, n, room: a.t.room, wall: a.t.wall, u: a.t.u, z: (F[0].z + F[0].n * POST / 2 + F[F.length - 1].z - F[F.length - 1].n * POST / 2) / 2 });
      }
      left.sort((a, b) => a.t.u - b.t.u);
      while (left.length) {
        const a = left.shift(), F = [a.t]; let n = Frames.posts(a.t), e = a.t;
        for (;;) { const i = left.findIndex(b => Math.abs(b.z - a.z) < 0.031 && Math.abs(b.t.u - e.u - Frames.gap(e, b.t)) < 0.013 && n + Frames.posts(b.t) <= FRMAX); if (i < 0) break; e = left.splice(i, 1)[0].t; F.push(e); n += Frames.posts(e); }
        res.push({ pts: F, v: 0, n, room: a.t.room, wall: a.t.wall, z: a.z, u: (F[0].u - Frames.posts(F[0]) * POST / 2 + e.u + Frames.posts(e) * POST / 2) / 2 });
      }
    }
    return res;
  },
  at: (p, t) => Frames.can(t) && t.wall != null ? Frames.of(p).find(f => f.pts.includes(t)) || null : null,
  /** Поставить точки вплотную в одну рамку с серединой u. v — друг над другом, сверху вниз; z — высота середины, без неё прежняя. */
  lay(p, pts, u, v = 0, z = null) {
    const r = Obj.room(p, pts[0].room), L = Geo.wall(r.pts, pts[0].wall), h = sum(pts, Frames.posts) * POST, w = v ? POST : h; let a = clamp(u, Math.min(w / 2 + 0.01, L / 2), Math.max(L - w / 2 - 0.01, L / 2)) - w / 2;
    if (v && z == null) { const e = pts[pts.length - 1]; z = (Obj.z(p, pts[0]) + Frames.posts(pts[0]) * POST / 2 + Obj.z(p, e) - Frames.posts(e) * POST / 2) / 2; }
    let y = v ? clamp(z, h / 2 + 0.01, Obj.H(p, r.f) - h / 2 - 0.01) + h / 2 : 0;
    for (const t of pts) { const k = Frames.posts(t) * POST; if (v) { t.vt = 1; t.u = rnd(a + w / 2, 0.001); t.h = rnd(y - k / 2, 0.001); y -= k; } else { delete t.vt; if (z != null) t.h = rnd(z, 0.001); t.u = rnd(a + k / 2, 0.001); a += k; } const q = Obj.pos(p, t); t.x = rnd(q.x, 0.001); t.y = rnd(q.y, 0.001); }
  },
  /** Повернуть рамку: v = 1 — вертикально, 0 — горизонтально. Середина остаётся на месте. */
  turn: (p, f, v) => Frames.lay(p, f.pts, f.u, v, f.z),
  /** К какой рамке прилипнут точки mv, если поставить их на стену у места u на высоте z: { f, side, v, u, z } или null. Одиночные точки соединяются и рядом, и друг над другом; flat — только рядом; big — величина поста на рисунке, м: он крупнее настоящего. */
  snap(p, mv, room, wall, u, z, tu, tz = 0.031, flat = false, big = POST) {
    if (!mv.every(Frames.can)) return null; const n = sum(mv, Frames.posts), mine = mv.every(t => t.vt) ? 1 : 0; let best = null;
    for (const f of Frames.of({ ...p, pts: p.pts.filter(t => !mv.includes(t)) })) {
      if (f.room !== room || f.wall !== wall || f.n + n > FRMAX) continue;
      for (const v of f.n > 1 ? [f.v] : n > 1 ? [mine] : [0, 1]) for (const side of [-1, 1]) {
        if (v && flat) continue; const s = (f.n + n) / 2 * POST, x = v ? f.u : f.u + side * s, y = v ? f.z - side * s : f.z, S = Math.max(s, (f.n + n) / 2 * big - tu / 2), X = v ? x : f.u + side * clamp(side * (u - f.u), s, S), Y = v ? f.z - side * clamp(side * (f.z - z), s, S) : y, d = hyp(X - u, Y - z) + (v ? 0.01 : 0);
        if (Math.abs(X - u) < tu && Math.abs(Y - z) <= tz && (!best || d < best.d)) best = { f, side, v, u: x, z: y, d };
      }
    }
    return best;
  },
  /** Ближайшая рамка на той же стене, куда ещё войдёт эта. */
  near(p, pts, max = 1.5) { const a = pts[0], c = (pts[0].u + pts[pts.length - 1].u) / 2; return Frames.snap(p, pts, a.room, a.wall, c, Obj.z(p, a), max, 0.45); },
  /** Соединить с найденной рамкой: направление и высота становятся общими. */
  join(p, pts, s) { const k = sum(pts, Frames.posts) * POST / 2; for (const t of pts) { t.room = s.f.room; t.wall = s.f.wall; } Frames.lay(p, s.side < 0 ? [...pts, ...s.f.pts] : [...s.f.pts, ...pts], s.v ? s.f.u : s.f.u + s.side * k, s.v, s.v ? s.f.z - s.side * k : s.f.z); },
};

/** Переставить точку в рамке на одно место вправо (в вертикальной вниз), с последнего — на первое. */
function frSwap(p, t) { const F = Frames.at(p, t); if (!F || F.pts.length < 2) return; const l = F.pts.filter(x => x !== t), i = F.pts.indexOf(t); l.splice(i === F.pts.length - 1 ? 0 : i + 1, 0, t); Frames.lay(p, l, F.u, F.v, F.v ? F.z : null); }
/** Вынуть точку из рамки: она встаёт рядом, остальные сдвигаются. */
function frOut(p, t) {
  const F = Frames.at(p, t); if (!F || F.pts.length < 2) return; const r = Obj.room(p, t.room), L = Geo.wall(r.pts, t.wall), l = F.pts.filter(x => x !== t), k = Frames.posts(t) * POST; if (F.v) { const h = F.z + F.n * POST / 2, m = sum(l, Frames.posts); if (m > 1) Frames.lay(p, l, F.u, 1, h - m * POST / 2); else Frames.lay(p, l, F.u); const u = F.u + 0.12 + (POST + k) / 2; return Frames.lay(p, [t], u + k / 2 < L ? u : F.u - 0.12 - (POST + k) / 2); }
  const n = F.n * POST - k, a = F.u - F.n * POST / 2; Frames.lay(p, l, a + n / 2);
  const right = a + n + 0.12 + k / 2, u = right + k / 2 < L ? right : Math.max(k / 2, a - 0.12 - k / 2); Frames.lay(p, [t], u);
}

// ---------- что включает каждый выключатель ----------
/** Map: id выключателя → массив клавиш, в каждой — id светильников. */
function makeLinks(p) {
  const L = new Map(), sw = p.pts.filter(isSw), lamps = p.pts.filter(isLamp), taken = new Set();
  for (const s of sw) { L.set(s.id, Array.from({ length: Obj.posts(s) }, () => [])); if (s.links) for (const id in s.links) if (by(lamps, id)) { L.get(s.id)[clamp(s.links[id], 0, Obj.posts(s) - 1)].push(id); taken.add(id); } }
  const auto = sw.filter(s => !s.links), order = { lamp: 0, track: 0, lout: 0, spot: 1, led: 2, bra: 3, mir: 3, fan: 4 };
  const used = new Map(); // выключатель → комната, для которой он работает
  const rooms = uniq(lamps.filter(l => !taken.has(l.id)).map(l => l.room)).map(id => Obj.room(p, id)).filter(Boolean);
  const cand = r => {
    const own = auto.filter(s => (s.for || s.room) === r.id && (!s.for || s.for === r.id));
    if (own.length) return own;
    const near = []; // выключатель снаружи у двери: ванная, туалет, кладовая
    for (const d of Obj.doors(p, r)) { if (d.o.kind === 'win') continue; const c = Geo.at(r.pts, d.wall, d.u); for (const s of auto) { if (s.for || s.f !== r.f) continue; const q = Obj.pos(p, s), k = hyp(q.x - c.x, q.y - c.y); if (k < d.w / 2 + 0.6) near.push([k, s]); } }
    near.sort((a, b) => a[0] - b[0]); const s = near.find(x => !used.has(x[1].id)) || near[0]; return s ? [s[1]] : [];
  };
  rooms.sort((a, b) => auto.some(s => (s.for || s.room) === b.id) - auto.some(s => (s.for || s.room) === a.id));
  for (const r of rooms) {
    const list = lamps.filter(l => l.room === r.id && !taken.has(l.id)), cs = cand(r); if (!cs.length) continue;
    const two = cs.filter(s => s.type === 'swp' || s.type === 'swx'), btn = cs.filter(s => s.type === 'btn'), one = cs.filter(s => !isMulti(s)), main = two.length > 1 ? two : btn.length > 1 ? btn : one.length ? [one[0]] : [cs[0]];
    // бра — к ближайшему свободному выключателю, если он в комнате не один
    const free = cs.filter(s => !main.includes(s)); let rest = list;
    if (free.length) for (const l of list.filter(l => l.type === 'bra')) { const a = Obj.pos(p, l), s = free.map(s => { const b = Obj.pos(p, s); return [hyp(a.x - b.x, a.y - b.y), s]; }).sort((x, y) => x[0] - y[0])[0][1]; L.get(s.id)[0].push(l.id); rest = rest.filter(x => x !== l); used.set(s.id, r.id); }
    if (!rest.length) rest = [];
    const kinds = uniq(rest.map(l => order[l.type] ?? 1)).sort((a, b) => a - b);
    for (const s of main) {
      const K = L.get(s.id), n = K.length; used.set(s.id, r.id);
      if (kinds.length === 1 && n > 1 && rest.length > 1) { const a = Obj.pos(p, s), srt = rest.map(l => { const q = Obj.pos(p, l); return [hyp(q.x - a.x, q.y - a.y), l.id]; }).sort((x, y) => x[0] - y[0]); srt.forEach((x, i) => K[Math.min(n - 1, Math.floor(i * n / srt.length))].push(x[1])); }
      else for (const l of rest) K[Math.min(kinds.indexOf(order[l.type] ?? 1), n - 1)].push(l.id);
    }
  }
  return L;
}

// ---------- управление линией из щита ----------
/** Импульсные реле работают от кнопок: диммер и датчик с ними не соединить. */
const impOk = g => g.kind === 'light' && g.pts.some(isSw) && g.pts.every(t => !isSw(t) || t.type === 'sw' || isMulti(t));
/** Выключатели, которые включают те же светильники вместе с этим. */
const mates = (p, links, s) => { const key = x => (links.get(x.id) || []).flat().sort().join(), k = key(s); return !k ? [s] : p.pts.filter(x => isSw(x) && key(x) === k && (x === s || (s.type === 'btn' ? x.type === 'btn' : isMulti(s) && isMulti(x) && x.type !== 'btn'))); };
/** Чем управляется линия: '' — ничем, 'time' — реле времени, 'cont' — контактор, 'imp' — импульсные реле. */
const ctlOf = (p, g) => { const k = (p.gs[g.key] || {}).ctl || ''; return k === 'imp' && !impOk(g) ? '' : k; };
/** Цепи света линии: светильники, которые включаются вместе, и выключатели, которые это делают. */
function circuits(p, g, links) {
  const M = new Map();
  for (const s of g.pts.filter(isSw)) (links.get(s.id) || []).forEach(l => { const ids = l.filter(id => g.pts.some(t => t.id === id)); if (!ids.length) return; const k = ids.slice().sort().join(); if (!M.has(k)) M.set(k, { ids, sw: [] }); M.get(k).sw.push(s.id); });
  const L = [...M.values()], room = q => (by(p.rooms, (by(p.pts, q.ids[0]) || {}).room) || {}); // подпись: комната, а если цепей в ней несколько — ещё и что горит
  for (const q of L) { const r = room(q), same = L.filter(x => room(x).id === r.id), kinds = uniq(q.ids.map(id => PT[by(p.pts, id).type].s)); q.t = lower(r.t || tr`свет`) + (same.length > 1 ? ', ' + lower(kinds[0]) : ''); }
  return L;
}

// ---------- группы ----------
const SMALL = ['balcony', 'store', 'stairs', 'hall'];
/** Сколько розеток в точке: у вывода кабеля ни одной. */
const nSock = t => isSock(t) ? Obj.posts(t) : 0;
/** Комнаты, соединённые с r дверью или проёмом. */
const linked = (p, r) => { const o = new Set(Obj.doors(p, r).filter(d => d.o.kind !== 'win').map(d => d.o.id)); return Obj.rooms(p, r.f).filter(q => q.id !== r.id && Obj.doors(p, q).some(d => o.has(d.o.id))); };
const lower = s => s ? loCase(s[0]) + s.slice(1) : s;
const roomNames = list => list.map(r => lower(r.t)).join(', ');

// Линии щита запоминают свои комнаты: поставили ещё одну розетку — она встаёт на линию комнаты, а новых линий сама программа не добавляет.
// p.lines: S — комната → линия розеток, L — комната → линия света (1 или 2), P — на сколько частей поделена линия
const Lines = {
  get: p => p.lines && typeof p.lines === 'object' ? p.lines : { S: {}, L: {}, P: {} },
  /** Записать, как комнаты разошлись по линиям сейчас. */
  keep(p) {
    const o = Lines.get(p), n = { S: { ...o.S }, L: { ...o.L }, P: { ...o.P } }, ids = new Set(p.rooms.map(r => r.id)), M = makeGroups(p, makeLinks(p)).lines;
    Object.assign(n.S, M.S); Object.assign(n.L, M.L); Object.assign(n.P, M.P); for (const k of ['S', 'L']) for (const id in n[k]) if (!ids.has(id)) delete n[k][id];
    p.lines = n;
  },
  /** Какая группа получилась вместо этой: мастер мог объединить несколько. */
  to(p, key) { const M = p.mg || {}; for (let i = 0; i < 50 && M[key] && M[key] !== key; i++) key = M[key]; return key; },
  /** Объединить группы. Остаётся та, что строже: розетки, потом техника, потом свет. */
  merge(p, G) {
    const o = { sock: 0, dev: 1, light: 2 }, L = G.slice().sort((a, b) => o[a.kind] - o[b.kind] || b.posts - a.posts || a.no - b.no), main = L[0]; p.mg = { ...p.mg };
    for (const g of L.slice(1)) { p.mg[g.key] = main.key; delete p.gs[g.key]; } return main.key;
  },
  /** Из каких групп собрана эта. */
  parts: (p, key) => Object.keys(p.mg || {}).filter(k => Lines.to(p, k) === key),
  unmerge(p, key) { p.mg = { ...p.mg }; for (const k of Lines.parts(p, key)) delete p.mg[k]; },
  /** Разделить линию розеток: объединённая расходится обратно, иначе комнаты расходятся на две линии, одна комната делится пополам. */
  split(p, g) {
    if (Lines.parts(p, g.key).length) return Lines.unmerge(p, g.key);
    Lines.keep(p); const L = p.lines, base = g.key.replace(/^([SK]:[^:]+).*$/, '$1');
    if (g.kit) { L.P[base] = (L.P[base] || 1) + 1; return; }
    const R = uniq(g.pts.filter(onSock).map(t => t.room)).map(id => ({ id, n: sum(g.pts.filter(t => t.room === id), nSock) })).sort((a, b) => b.n - a.n), used = new Set(Object.values(L.S));
    if (R.length < 2) { L.P[base] = (L.P[base] || 1) + 1; return; }
    const A = [], B = []; let a = 0, b = 0; for (const r of R) if (a <= b) { A.push(r); a += r.n; } else { B.push(r); b += r.n; } // комнаты поровну на две линии; прежнее имя остаётся у той, где главная комната
    const mv = A.some(r => 'S:' + r.id === base) ? B : A, key = mv.map(r => 'S:' + r.id).find(k => !used.has(k)) || 'S:' + uid(); for (const r of mv) L.S[r.id] = key; delete L.P[base];
  },
  /** Собрать свою группу: t — название, L — точки, from — готовая группа, из которой её сделали. Возвращает её ключ. */
  own(p, id, t, L, lit, from) {
    const has = new Set(L); let u = p.ug.find(x => x.id === id); if (!u) { u = { id: 'U:' + uid() }; p.ug.push(u); if (from && p.gs[from.key] && from.pts.every(x => has.has(x))) { p.gs[u.id] = p.gs[from.key]; delete p.gs[from.key]; } }
    u.t = t; u.kind = userKind(L); if (p.gs[u.id]) { delete p.gs[u.id].t; if (!Object.keys(p.gs[u.id]).length) delete p.gs[u.id]; }
    const whole = (of, room) => uniq(p.pts.filter(of).map(room)).filter(r => r && p.pts.every(x => !of(x) || room(x) !== r || has.has(x))); u.S = whole(onSock, x => x.room); u.L = whole(x => lit.has(x.id), x => lit.get(x.id));
    for (const x of p.ug) if (x !== u) for (const [k, l] of [['S', L.filter(onSock).map(x => x.room)], ['L', L.map(x => lit.get(x.id))]]) if (x[k]) x[k] = x[k].filter(r => !l.includes(r));
    for (const x of p.pts) if (has.has(x)) x.g = u.id; else if (x.g === u.id) delete x.g; return u.id;
  },
  /** Убрать свою группу: её точки программа снова распределит сама. */
  disown(p, id) { p.ug = p.ug.filter(u => u.id !== id); for (const t of p.pts) if (t.g === id) delete t.g; delete p.gs[id]; if (p.mg) for (const k in p.mg) if (k === id || p.mg[k] === id) delete p.mg[k]; },
  /** Забыть всё и распределить комнаты по линиям заново. */
  reset(p) { delete p.lines; for (const t of p.pts) delete t.g; p.ug = []; p.mg = {}; },
};

/** На сколько линий развести розетки, чтобы каждой хватило автомата 16 А. */
const partsOf = (n, rooms, kw = 0) => { let k = 1; while (k < n && El.sockLoad(Math.ceil(n / k), rooms) + kw / k > SOCK_MAX) k++; return k; };
/** Название объединённой группы: что в ней есть и в каких комнатах. */
function mergedName(p, g) { const R = uniq(g.pts.map(t => t.room)).map(id => Obj.room(p, id)).filter(Boolean), s = g.pts.some(isSock), l = g.pts.some(isLamp), d = uniq(g.pts.filter(t => (ptCat(t) === 'dev' || !s && PT[t.type].lead) && !isLamp(t)).map(t => lower(Obj.name(t)))); const what = [s && tr`Розетки`, d.length && (d.length > 2 ? tr`техника` : d.join(', ')), l && tr`свет`].filter(Boolean).join(', '); return !what ? tr`Своя группа` : `${what[0].toUpperCase() + what.slice(1)}${R.length ? ': ' + roomNames(R) : ''}`; }

/** Вид своей группы по тому, что в ней: розетки строже техники, техника строже света. */
const userKind = L => L.some(isSock) ? 'sock' : L.every(t => isLit(t) || PT[t.type].lead && L.some(isLamp)) ? 'light' : 'dev';
const isLit = t => isLamp(t) || isSw(t) || isBell(t);
function makeGroups(p, links) {
  const sep = !!p.set.sep, lit_ = new Map(), G = new Map(), keyOf = new Map(), LN = Lines.get(p), now = { S: {}, L: {}, P: {} };
  const grp = (key, kind, t, rooms = []) => { if (!G.has(key)) G.set(key, { key, kind, t, rooms, pts: [] }); return G.get(key); };
  const put = (key, pt) => keyOf.set(pt.id, key), isOut = r => r && ROOM[r.type].out;
  const ofLamp = new Map(); for (const [s, K] of links) for (const g of K) for (const l of g) if (!ofLamp.has(s)) ofLamp.set(s, l);
  /** Розетка из той же рамки: вывод кабеля рядом с ней питается от её линии. */
  const beside = t => { const F = Frames.at(p, t); return F && F.pts.find(x => isSock(x) && keyOf.has(x.id)); };
  if (sep) { // у каждой комнаты своя линия света, выключатель стоит на линии своего светильника
    const line = (r, f) => { const o = isOut(r), k = !r ? `L:${f}:1` : o ? `L:${r.f}:o` : `L:${r.f}:r:${r.id}`; grp(k, 'light', (!r ? tr`Освещение` : o ? tr`Освещение улицы` : `${tr`Освещение:`} ${lower(r.t)}`) + (p.floors.length > 1 ? `, ${by(p.floors, r ? r.f : f).t}` : '')); return k; };
    const H = new Map(); for (const t of p.pts) if (isLamp(t) || isSw(t)) { const l = isSw(t) && by(p.pts, ofLamp.get(t.id)); H.set(t, Obj.room(p, l ? l.room : t.room) || null); }
    for (const r of p.rooms) for (const [t, q] of H) if (q === r) { lit_.set(t.id, r.id); put(line(r), t); }
    for (const [t, q] of H) if (!q) put(line(null, t.f), t);
    for (const t of p.pts) if (isBell(t)) { const b = t.type === 'bbtn' && p.pts.find(x => x.f === t.f && x.type === 'bell') || t, r = Obj.room(p, b.room), k = r && `L:${r.f}:r:${r.id}`; put(k && G.has(k) ? k : [...G.keys()].find(k => k.startsWith(`L:${t.f}:r:`)) || line(isOut(r) ? null : r || null, t.f), t); }
  }
  for (const fl of p.floors) {
    const f = fl.id, pts = p.pts.filter(t => t.f === f), rooms = Obj.rooms(p, f), many = p.floors.length > 1, tail = many ? `, ${fl.t}` : '';
    // свет
    const light = sep ? [] : pts.filter(isLit), lit = rooms.filter(r => !ROOM[r.type].out && light.some(t => t.room === r.id && isLamp(t)));
    const via = r => r && r.type === 'balcony' && linked(p, r)[0] || r, fit2 = lit.length > 3 && lit.some(r => r.type === 'room') && lit.some(r => r.type !== 'room');
    const kept = lit.filter(r => LN.L[r.id]), split = kept.length ? kept.some(r => LN.L[r.id] === 2) : fit2, part = r => !split ? 1 : r && LN.L[r.id] || (!r || r.type !== 'room' ? 2 : 1); // комната остаётся на своей линии света
    const lkey = r0 => { const r = via(r0); return isOut(r) ? `L:${f}:o` : `L:${f}:${part(r)}`; }; for (const r of lit) now.L[r.id] = part(via(r));
    if (light.length) {
      const A = lit.filter(r => lkey(r) === `L:${f}:1`), B = lit.filter(r => lkey(r) === `L:${f}:2`);
      grp(`L:${f}:1`, 'light', split ? `${tr`Освещение:`} ` + (A.length > 2 ? tr`комнаты` : roomNames(A)) + tail : tr`Освещение` + tail);
      if (split) grp(`L:${f}:2`, 'light', `${tr`Освещение:`} ` + (B.length > 3 ? tr`кухня, санузлы, коридор` : roomNames(B)) + tail);
      if (light.some(t => !isBell(t) && isOut(Obj.room(p, t.room)))) grp(`L:${f}:o`, 'light', tr`Освещение улицы` + tail);
    }
    const bell = light.find(t => t.type === 'bell');
    for (const t of light) { if (isBell(t)) { const r = Obj.room(p, (t.type === 'bbtn' && bell || t).room); put(isOut(r) && G.has(`L:${f}:1`) ? `L:${f}:1` : lkey(r), t); continue; } let r = Obj.room(p, t.room); if (isSw(t)) { const l = by(p.pts, ofLamp.get(t.id)); if (l) r = Obj.room(p, l.room); } if (r) lit_.set(t.id, r.id); put(lkey(r), t); }
    // розетки комнат
    const socks = pts.filter(onSock), of = r => socks.filter(t => t.room === r.id), posts = l => sum(l, nSock);
    const big = []; for (const r of rooms) if ((sep || LN.S[r.id]) && of(r).length && !['kitchen', 'bath', 'wc', 'out'].includes(r.type)) { if (sep) { big.push({ key: LN.S[r.id] && `S:${r.id}`, rooms: [r], n: posts(of(r)) }); continue; } const g = big.find(g => g.key === LN.S[r.id]); if (g) { g.rooms.push(r); g.n += posts(of(r)); } else big.push({ key: LN.S[r.id], rooms: [r], n: posts(of(r)) }); }
    for (const g of big) g.rooms.sort((a, b) => ('S:' + b.id === g.key) - ('S:' + a.id === g.key)); const fresh = r => !sep && of(r).length && !LN.S[r.id];
    for (const r of rooms.filter(r => ['room', 'garage', 'tech'].includes(r.type) && fresh(r))) {
      const n = posts(of(r)), c = Geo.center(r.pts), g = r.type === 'room' && big.filter(g => g.key && g.rooms[0].type === 'room' && El.sockLoad(g.n + n, g.rooms.length + 1) <= SOCK_MAX).map(g => [Math.min(...g.rooms.map(q => { const a = Geo.center(q.pts); return hyp(a.x - c.x, a.y - c.y); })), g]).sort((a, b) => a[0] - b[0])[0]; // новая комната сначала ищет место на готовой линии
      if (g) { g[1].rooms.push(r); g[1].n += n; } else big.push({ rooms: [r], n });
    }
    for (let again = !sep; again;) {
      again = false; let best = null;
      for (const a of big) for (const b of big) if (a !== b && !a.key && !b.key && a.rooms.length === 1 && b.rooms.length === 1 && a.rooms[0].type === 'room' && b.rooms[0].type === 'room' && big.indexOf(a) < big.indexOf(b) && El.sockLoad(a.n + b.n, 2) <= SOCK_MAX) { const A = Geo.center(a.rooms[0].pts), B = Geo.center(b.rooms[0].pts), d = hyp(A.x - B.x, A.y - B.y); if (!best || d < best[0]) best = [d, a, b]; }
      if (best) { best[1].rooms.push(...best[2].rooms); best[1].n += best[2].n; big.splice(big.indexOf(best[2]), 1); again = true; }
    }
    for (const r of rooms.filter(r => SMALL.includes(r.type) && fresh(r)).sort((a, b) => SMALL.indexOf(a.type) - SMALL.indexOf(b.type))) {
      const n = posts(of(r)), c = Geo.center(r.pts), nb = linked(p, r), ok = big.filter(g => El.sockLoad(g.n + n, g.rooms.filter(q => q.type === 'room').length) <= SOCK_MAX && g.rooms[0].type === 'room').map(g => [Math.min(...g.rooms.map(q => Geo.distEdges(q.pts, c) - (nb.includes(q) ? 3 : 0))) + g.n * 0.2, g]).sort((a, b) => a[0] - b[0])[0];
      if (ok) { ok[1].rooms.push(r); ok[1].n += n; } else big.push({ rooms: [r], n });
    }
    for (const g of big) {
      const key = g.key || `S:${g.rooms[0].id}`, list = g.rooms.flatMap(of).sort((a, b) => g.rooms.findIndex(r => r.id === a.room) - g.rooms.findIndex(r => r.id === b.room) || Obj.around(p, a) - Obj.around(p, b));
      const parts = LN.P[key] || (g.key ? 1 : partsOf(g.n, g.rooms.length)); let n = 0; for (const r of g.rooms) now.S[r.id] = key; now.P[key] = parts;
      list.forEach(t => { const k = g.n ? Math.min(parts - 1, Math.floor(n / (g.n / parts))) : 0; n += nSock(t); const kk = k ? `${key}:${k + 1}` : key; grp(kk, 'sock', `${tr`Розетки:`} ` + roomNames(g.rooms) + (parts > 1 ? ` ${k + 1}` : ''), g.rooms); put(kk, t); });
    }
    // кухня
    for (const r of rooms.filter(r => r.type === 'kitchen')) {
      const list = of(r).sort((a, b) => Obj.around(p, a) - Obj.around(p, b)), n = posts(list), parts = LN.P[`K:${r.id}`] || partsOf(n, 1, sum(pts.filter(t => PT[t.type].join === 'kit' && (t.for || t.room) === r.id), Obj.kw)); let k = 0; if (list.length) now.P[`K:${r.id}`] = parts;
      list.forEach(t => { const i = n ? Math.min(parts - 1, Math.floor(k / (n / parts))) : 0; k += nSock(t); const key = `K:${r.id}:${i + 1}`; grp(key, 'sock', tr`Розетки: ${lower(r.t)}${parts > 1 ? ' ' + (i + 1) : ''}`, [r]).kit = true; put(key, t); });
    }
    // санузлы и улица
    const wetR = rooms.filter(r => ['bath', 'wc'].includes(r.type)), wet = socks.filter(t => wetR.some(r => r.id === t.room));
    for (const t of wet) { const r = Obj.room(p, t.room), k = sep ? `W:${f}:${r.id}` : `W:${f}`; grp(k, 'sock', `${tr`Розетки:`} ` + roomNames(sep ? [r] : wetR.filter(r => of(r).length)) + tail, sep ? [r] : wetR).wet = true; put(k, t); }
    for (const t of socks) if (!keyOf.has(t.id)) { const o = isOut(Obj.room(p, t.room)); grp(`${o ? 'O' : 'S'}:${f}`, 'sock', (o ? tr`Розетки на улице` : tr`Розетки без комнаты`) + tail); put(`${o ? 'O' : 'S'}:${f}`, t); }
    for (const t of socks) if (PT[t.type].lead) { const q = beside(t); if (q) put(keyOf.get(q.id), t); }
    // техника
    const dev = pts.filter(t => ptCat(t) === 'dev' && !isLamp(t)), cnt_ = {}; dev.forEach(t => { cnt_[t.type] = (cnt_[t.type] || 0) + 1; });
    const pools = {};
    for (const t of dev) {
      const d = PT[t.type], r = Obj.room(p, t.for || t.room);
      if (d.join === 'kit') { const key = r && [...G.keys()].find(k => k === `K:${r.id}:1`) || r && [...keyOf].find(([id]) => { const q = by(pts, id); return q && q.room === r.id && isSock(q); })?.[1]; if (key) { put(key, t); continue; } }
      if (t.type === 'out') { const q = beside(t); if (q) { put(keyOf.get(q.id), t); continue; } } // вывод кабеля в общей рамке питается от её розеток
      if (d.join === 'wet') { const k = sep && r ? `W:${f}:${r.id}` : `W:${f}`; if (!G.has(k)) grp(k, 'sock', (sep && r ? `${d.t}: ${lower(r.t)}` : tr`Санузел`) + tail, sep && r ? [r] : wetR).wet = true; put(k, t); continue; }
      if (d.pool) { const pk = sep && r ? `${t.type}:${r.id}` : t.type, P_ = pools[pk] || (pools[pk] = []), kw = Obj.kw(t); let g = P_.find(g => g.kw + kw <= 3.3); if (!g) { g = { kw: 0, key: `P:${f}:${pk}:${P_.length + 1}`, rooms: [] }; P_.push(g); } g.kw += kw; if (r) g.rooms.push(r); const G_ = grp(g.key, 'dev', '', g.rooms); G_.t = `${d.t}: ${roomNames(uniq(g.rooms))}`; put(g.key, t); continue; }
      const many_ = p.pts.filter(x => x.type === t.type).length > 1;
      grp(`A:${t.id}`, 'dev', Obj.name(t) + (many_ && r ? `, ${lower(r.t)}` : ''), r ? [r] : []); put(`A:${t.id}`, t);
    }
  }
  // свои группы. S и L — комнаты, которые мастер отдал группе целиком: новая розетка или светильник там встаёт в неё же
  const mineS = new Map(), mineL = new Map(); for (const u of p.ug) { grp(u.id, u.kind, u.t, []).user = true; for (const id of u.S || []) mineS.set(id, u.id); for (const id of u.L || []) mineL.set(id, u.id); }
  const mine = t => onSock(t) ? mineS.get(t.room) : lit_.has(t.id) ? mineL.get(lit_.get(t.id)) : null;
  for (const pt of p.pts) { if (!keyOf.has(pt.id)) continue; const k0 = pt.g && G.has(pt.g) ? pt.g : mine(pt) || keyOf.get(pt.id), to = Lines.to(p, k0), key = G.has(to) ? to : k0, g = G.get(key); g.pts.push(pt); if (key !== k0) { const q = G.get(k0); (g.from || (g.from = new Set())).add(k0); g.wet = g.wet || q.wet; g.kit = g.kit || q.kit; } }
  for (const g of G.values()) if (g.user && g.pts.length) { const R = uniq(g.pts.map(t => t.room)).map(id => Obj.room(p, id)).filter(Boolean), at = (...k) => g.pts.some(t => onSock(t) && k.includes((Obj.room(p, t.room) || {}).type)); g.kind = userKind(g.pts); g.rooms = R; g.kit = g.kit || at('kitchen'); g.wet = g.wet || at('bath', 'wc'); if (g.kit) R.sort((a, b) => (b.type === 'kitchen') - (a.type === 'kitchen')); }
  for (const g of G.values()) if (!g.user && (g.from || g.kind === 'sock' && !g.pts.some(isSock) && (p.ug.length || g.pts.some(onSock)))) g.t = mergedName(p, g); // розетки ушли в свою группу или их нет: осталась одна техника и выводы
  const rank = { light: 0, sock: 1, dev: 2 };
  const list = [...G.values()].filter(g => g.pts.length).sort((a, b) => rank[a.kind] - rank[b.kind] || p.floors.findIndex(f => f.id === a.pts[0].f) - p.floors.findIndex(f => f.id === b.pts[0].f) || (a.wet ? 1 : 0) - (b.wet ? 1 : 0) || (a.kit ? 1 : 0) - (b.kit ? 1 : 0));
  list.forEach((g, i) => { g.no = i + 1; g.f = g.pts[0].f; const o = p.gs[g.key]; if (o && o.t) g.t = o.t; g.ctl = ctlOf(p, g); g.imp = g.ctl === 'imp' ? circuits(p, g, links) : []; g.keep = o && o.keep != null ? !!o.keep : g.pts.some(t => KEEP.includes(t.type)); });
  list.lines = now; list.lit = lit_; return list;
}

// ---------- уравнивание потенциалов ----------
/** Что присоединяют к коробке в ванной: [ключ, название, хомут, в каких случаях включено сразу]. */
const EQ = [['bath', tr`Металлическая ванна или поддон`, 0], ['cold', tr`Труба холодной воды`, 1], ['hot', tr`Труба горячей воды`, 1], ['drain', tr`Металлическая канализация`, 1], ['heat', tr`Отопление`, 1], ['towel', tr`Полотенцесушитель`, 1], ['pe', tr`Розетки ванной, контакт PE`, 0], ['floor', tr`Сетка или экран тёплого пола`, 0]];
const EQM = [['water', tr`Водопровод на вводе`, 1], ['gas', tr`Газовая труба после крана`, 1], ['heat', tr`Отопление`, 1], ['frame', tr`Металлический каркас дома`, 0]];
const Eq = {
  s: 4, pe: 2.5, up: 6, // мм² меди: от коробки к трубам, к контактам PE розеток (провод в стене или в гофре) и от коробки к щиту
  on(p, t, k) { const e = t.eq || {}; if (e[k] != null) return !!e[k]; const here = f => p.pts.some(x => x.room === t.room && f(x)); return k === 'cold' || k === 'hot' || (k === 'bath' ? here(x => x.type === 'bath') : k === 'towel' ? here(x => x.type === 'towel') : k === 'pe' ? here(x => isSock(x) || VIA[x.type]) : k === 'floor' && p.pts.some(x => x.type === 'warm' && (x.for || x.room) === t.room)); },
  /** Список присоединений с длиной провода. at — точки, к каждой из которых идёт свой провод, n — сколько проводов; точную длину по трассе потом ставит makeWires. */
  items(p, t) {
    const r = Obj.room(p, t.room), b = r ? Geo.bounds(r.pts) : { w: 2, h: 2 }, a = Obj.pos(p, t), z = Obj.z(p, t);
    const here = f => p.pts.filter(x => x.room === t.room && f(x)), way = x => { const q = Obj.pos(p, x); return Math.abs(q.x - a.x) + Math.abs(q.y - a.y) + (ptCat(x) === 'mark' ? z : Math.abs(Obj.z(p, x) - z)) + 0.4; };
    const at = { towel: here(x => x.type === 'towel'), pe: here(x => isSock(x) || VIA[x.type]) }, mid = (b.w + b.h) / 2 + 0.4, own = { bath: Math.max(0, ...here(x => x.type === 'bath' || x.type === 'shower').map(way)), towel: sum(at.towel, way), pe: sum(at.pe, way), floor: 1.5 };
    const S_ = t.eqS || {}, L = t.eqL || {}, T = t.eqT || {}, C = t.eqC || {}, H = t.eqH || {};
    return EQ.filter(([k]) => !H[k]).map(([k, name, clamp_]) => ({ k, t: T[k] || name, clamp: !!(C[k] ?? clamp_), on: Eq.on(p, t, k), n: at[k] && at[k].length || 1, at: at[k] && at[k].length && !L[k] ? at[k] : null, len: rnd(L[k] || own[k] || mid, 0.1), s: S_[k] || (k === 'pe' ? Eq.pe : Eq.s) })).concat(Eq.own(t.eqX, t.eq, L, S_));
  },
  /** Строки, которые мастер добавил сам. */
  own: (X, on, L, S_, l = '', s = '') => (Array.isArray(X) ? X : []).map(x => ({ k: x.id, t: x.t, clamp: !!x.c, on: (on || {})[x.id] == null || !!on[x.id], n: 1, len: L[l + x.id] || 3, s: S_[s + x.id] || Eq.s, own: true })),
  upS: t => (t.eqS || {}).up || Eq.up,
  /** Главная система уравнивания в доме: шина у щита и трубы на вводе. */
  main(p) {
    const e = p.set.eqm || {}, on = e.on != null ? !!e.on : p.kind === 'house', inS = SECT.find(x => PAIR[x] >= (p.set.main || El.main(p.set.kw, p.set.ph) || 100)) || 25, s = Math.min(SECT.find(x => x >= Math.max(6, inS / 2)), 16), gas = p.pts.some(t => t.type === 'gas' || t.type === 'gasb');
    return { on, s, pen: e.s_ground || Math.max(10, Math.min(16, inS)), items: EQM.filter(([k]) => !e['h_' + k]).map(([k, t, c]) => ({ k, t: e['t_' + k] || t, clamp: !!(e['c_' + k] ?? c), on: e[k] != null ? !!e[k] : k === 'water' || k === 'heat' || (k === 'gas' && gas), n: 1, len: e['l_' + k] || 8, s: e['s_' + k] || s })).concat(Eq.own(e.x, e, e, { ...Object.fromEntries((e.x || []).map(x => ['s_' + x.id, s])), ...e }, 'l_', 's_')), ground: { len: e.l_ground || 10 } };
  },
  /** Ванные, которым нужна коробка. */
  rooms: p => p.rooms.filter(r => r.type === 'bath' || (!ROOM[r.type].out && p.pts.some(t => t.room === r.id && (t.type === 'bath' || t.type === 'shower')))),
};

// ---------- трассы ----------
const SLAB = 0.3, TAIL = 0.2, TAILP = 1; // перекрытие, хвост у точки, хвост в щите
const COLD = ['balcony', 'out']; // через холодные комнаты чужой кабель не ведём

/** Какие n коробок комнаты оставить: по одной убираем ту, без которой остальным ближе всего. */
function keepBoxes(B, n) { const K = uniq(B.map(b => b.x + ':' + b.y)).map(k => B.find(b => b.x + ':' + b.y === k)), far = L => sum(B, b => Math.min(...L.map(k => hyp(k.x - b.x, k.y - b.y)))); while (K.length > n) { if (!n) return []; let best = null; for (const k of K) { const d = far(K.filter(x => x !== k)); if (!best || d < best[0] - 1e-9) best = [d, k]; } K.splice(K.indexOf(best[1]), 1); } return K.map(k => ({ x: k.x, y: k.y, a: k.a })); }
/** keep — где в комнатах остались коробки, если мастер поставил их меньше, чем вышло по расчёту. */
function makeWires(p, groups, links, keep = null) {
  const panel = p.pts.find(t => t.type === 'panel') || null, low = p.pts.find(t => t.type === 'lowp') || panel, out = { segs: [], boxes: [], holes: new Map(), horiz: new Map(), nets: {}, lows: [], ctl: [], leds: [], slab: 0 };
  const base = {}; { let z = 0; for (const f of p.floors) { base[f.id] = z; z += Obj.H(p, f.id) + SLAB; } }
  const S_ = p.set, info = new Map(), nets = {};
  // место подключения к сетке: чуть отступив от стены внутрь комнаты
  const spot = pt => { let a = info.get(pt.id); if (a) return a; const q = Obj.pos(p, pt); let k = OFF; if (q.wall) { const r = Obj.room(p, pt.room); while (k > 0.03 && !Geo.inside(r.pts, P(q.x + q.nx * k, q.y + q.ny * k))) k -= 0.06; } a = { id: pt.id, pt, f: pt.f, x: q.x, y: q.y, a: q.wall ? P(rnd(q.x + q.nx * k, 1e-4), rnd(q.y + q.ny * k, 1e-4)) : P(rnd(q.x, 1e-4), rnd(q.y, 1e-4)), z: Obj.z(p, pt), room: pt.room, wall: q.wall ? pt.wall : null, u: q.u }; info.set(pt.id, a); return a; };
  // лента с блоком питания в слаботочном щите: линия света идёт к блоку, а не к ленте
  const atLow = pt => pt.type === 'led' && pt.drv === 'low', anchor = pt => { const s = atLow(pt) && source(low, pt.f), k = pt.id + '@low'; if (!s) return spot(pt); if (!info.has(k)) info.set(k, { ...s, id: pt.id, pt }); return info.get(k); };
  /** Щит на своём этаже; на другом — стояк над (под) щитом. */
  const source = (pnl, f) => {
    if (!pnl) return null; const a = anchor(pnl); if (a.f === f) return a;
    const id = pnl.id + '@' + f; if (info.has(id)) return info.get(id);
    let q = a.a; const rs = Obj.rooms(p, f); if (rs.length && !Obj.roomAt(p, f, q)) { const n = rs.map(r => Geo.nearWall(r.pts, q) && { r, n: Geo.nearWall(r.pts, q) }).sort((x, y) => x.n.d - y.n.d)[0]; q = Geo.at(n.r.pts, n.n.i, clamp(n.n.u, OFF, Math.max(OFF, Geo.wall(n.r.pts, n.n.i) - OFF)), OFF); }
    const b = { id, pt: pnl, f, x: rnd(q.x, 1e-4), y: rnd(q.y, 1e-4), a: P(rnd(q.x, 1e-4), rnd(q.y, 1e-4)), riser: true, abs: base[a.f] + a.z, side: hyp(q.x - a.a.x, q.y - a.a.y) }; info.set(id, b); return b;
  };
  for (const fl of p.floors) {
    const f = fl.id, rs = Obj.rooms(p, f), pts = p.pts.filter(t => t.f === f && ptCat(t) !== 'mark'); if (!pts.length) continue;
    const marks = pts.map(t => spot(t).a); for (const s of [panel, low]) { const a = source(s, f); if (a) marks.push(a.a); }
    nets[f] = new Net(rs.map(r => r.pts), marks, S_.route === 'wall', rs.map(r => r.type === 'hall' ? 1 : COLD.includes(r.type) ? 2.2 : 1.06));
  }
  out.nets = nets; out.source = f => source(panel, f); out.lowSource = f => source(low, f);
  const tree = {}, treeOf = (net, f, s) => tree[s.id + f] || (tree[s.id + f] = net.run(net.node(s.a)));
  const lvl = (f, m) => m === 'floor' ? 0 : m === 'wall' ? Obj.H(p, f) - 0.2 : Obj.H(p, f);
  const isSrc = a => a.riser || a.pt === panel || a.pt === low;
  const drop = (a, m) => a.riser ? Math.abs(base[a.f] + lvl(a.f, m) - a.abs) + a.side : Math.abs(lvl(a.f, m) - a.z);
  /** Провести кабель от a к b. */
  const lay = (g, a, b, o) => {
    const net = nets[b.f], m = o.m, dir = a.wall != null && a.room === b.room && a.wall === b.wall && Math.abs(a.u - b.u) <= 1.2 && !isSrc(a) && !o.up;
    let path, nodes = null, plan;
    if (dir) { path = [P(a.x, a.y), P(b.x, b.y)]; plan = Math.abs(a.u - b.u) + Math.abs(a.z - b.z); }
    else {
      const na = net.node(a.a), nb = net.node(b.a); nodes = isSrc(a) ? treeOf(net, b.f, a).path(nb) : net.way(na, nb);
      path = net.poly(nodes); plan = hyp(a.x - a.a.x, a.y - a.a.y) + hyp(b.x - b.a.x, b.y - b.a.y) + sum(net.steps(nodes), s => s.len);
    }
    const n = o.cnt || 1, vert = dir ? 0 : (o.flatA ? 0 : drop(a, m)) + (o.flatB ? 0 : drop(b, m)), len = plan + vert + (isSrc(a) ? TAILP : TAIL) + TAIL;
    const s = { g: g.key, kind: o.kind || 'line', f: b.f, a, b, path, plan, vert, len, cnt: n, dir, m, flatA: !!o.flatA, flatB: !!o.flatB };
    out.segs.push(s);
    if (dir) out.horiz.set('d' + out.segs.length, plan);
    else for (const st of net.steps(nodes)) { const id = b.f + ':' + st.id; if (m === 'wall') out.horiz.set(id, st.len); if (st.hole) { const h = out.holes.get(id) || { n: 0, w: st.hole, f: b.f }; h.n += n; out.holes.set(id, h); } }
    return s;
  };
  const cold = id => COLD.includes((Obj.room(p, id) || {}).type), md = (a, b) => Math.abs(a.a.x - b.a.x) + Math.abs(a.a.y - b.a.y) + (a.room !== b.room ? 1.5 + (cold(a.room) || cold(b.room) ? 5 : 0) : 0) + (a.f !== b.f ? 50 : 0);
  /** Обойти точки шлейфом: первая — ближайшая к щиту, следующая — ближайшая к концу шлейфа. */
  const chain = (src, list, cb) => {
    const left = list.slice(), t = treeOf(nets[list[0].f], list[0].f, src), net = nets[list[0].f]; let cur = left.sort((x, y) => t.dist(net.node(x.a)) - t.dist(net.node(y.a)))[0];
    cb(src, cur, 0); left.splice(left.indexOf(cur), 1); const on = [{ a: cur, deg: 1 }];
    while (left.length) { let best = null; for (const o of on) { if (o.deg > 2) continue; for (const q of left) { const d = md(o.a, q) + (o.deg - 1) * 1.2; if (!best || d < best[0] - 1e-9) best = [d, o, q]; } } best[1].deg++; cb(best[1].a, best[2], 1); on.push({ a: best[2], deg: 1 }); left.splice(left.indexOf(best[2]), 1); }
  };
  const box = (g, a, m) => {
    const K = keep && keep.get(a.room), k = K && K.length ? K.slice().sort((x, y) => hyp(x.x - a.a.x, x.y - a.a.y) - hyp(y.x - a.a.x, y.y - a.a.y))[0] : null;
    const b = { id: 'b' + (out.boxes.length + 1), box: true, f: a.f, x: k ? k.x : a.a.x, y: k ? k.y : a.a.y, a: k ? k.a : a.a, z: lvl(a.f, m), room: a.room, wall: null, g: g.key }; if (k) { b.dup = !!k.used; k.used = true; } out.boxes.push(b); return b;
  };
  const noBox = id => !!(keep && keep.has(id) && !keep.get(id).length), boxy = S_.topo === 'box'; // мастер убрал из комнаты все коробки: там линия идёт шлейфом

  for (const g of groups) {
    const far = new Map(); g.far = 0; const reach = (s, from) => { const d = (far.get(from.id) || 0) + s.len; far.set(s.b.id, Math.max(far.get(s.b.id) || 0, d)); g.far = Math.max(g.far, d); };
    /** Свет: от src к выключателям, от них к светильникам. */
    const lit = (src, f, pts) => {
        const m = S_.route === 'wall' ? 'wall' : 'ceil', live = t => t.type === 'bell' || PT[t.type].lead, sws = pts.filter(isSw), lamps = pts.filter(isLamp), fed = new Set(), heads = [];
        const ring = () => { const bs = pts.filter(t => t.type === 'bell').map(anchor); if (bs.length) for (const t of pts) if (t.type === 'bbtn') { const b = anchor(t), a = bs.sort((x, y) => md(b, x) - md(b, y))[0]; lay(g, a, b, { m, kind: 'ctl', up: true }); } };
        if (g.ctl === 'imp') { // от щита своя линия к светильникам каждой цепи и своя к каждой кнопке
          const run = l => { if (l.length) chain(src, l.map(anchor), (a, b, i) => reach(lay(g, a, b, { m, kind: i ? 'line' : 'feed' }), a)); };
          for (const q of g.imp) { const l = lamps.filter(t => q.ids.includes(t.id) && !fed.has(t.id)); l.forEach(t => fed.add(t.id)); run(l); }
          run(lamps.filter(t => !fed.has(t.id)).concat(pts.filter(live))); for (const s of sws) lay(g, src, anchor(s), { m, kind: 'ctl', cnt: Math.ceil((Obj.posts(s) + 1) / 3) }); ring(); return;
        }
        const K = new Map(sws.map(s => [s.id, links.get(s.id) || []])), done = new Set(), pairs = [], mid = new Set();
        for (const s of sws) { if (done.has(s.id)) continue; done.add(s.id); if (s.type === 'swp') { const ids = K.get(s.id).flat().sort().join(), q = ids && sws.find(x => x.type === 'swp' && !done.has(x.id) && K.get(x.id).flat().sort().join() === ids); if (q) { done.add(q.id); const x = sws.filter(x => x.type === 'swx' && !mid.has(x.id) && K.get(x.id).flat().sort().join() === ids); x.forEach(x => { done.add(x.id); mid.add(x.id); }); pairs.push([s, q, x]); const h = heads.indexOf(anchor(s)); if (h < 0) heads.push(anchor(s)); continue; } } heads.push(anchor(s)); }
        const lone = lamps.filter(l => !sws.some(s => K.get(s.id).flat().includes(l.id))).concat(pts.filter(live)).map(anchor);
        const all = heads.filter(h => !mid.has(h.id)).concat(lone); if (!all.length) return;
        const at = new Map(); // выключатель → коробка над ним
        chain(src, all, (a, b) => {
          const sw_ = b.pt && isSw(b.pt); let to = b; if (boxy && sw_ && !noBox(b.room)) { to = box(g, b, m); at.set(b.id, to); }
          const from = at.get(a.id) || a, s = lay(g, from, to, { m, kind: 'feed' }); reach(s, from);
          if (to !== b) reach(lay(g, to, b, { m, kind: 'sw', cnt: Math.ceil((Obj.posts(b.pt) + 1) / 3), up: true }), to);
        });
        for (const s of sws) {
          const two = pairs.find(q => q[0] === s), second = pairs.find(q => q[1] === s); if (two || mid.has(s.id)) continue;
          let from = anchor(s); if (second) { // от первого проходного через перекрёстные ко второму
            let a = anchor(second[0]); const left = second[2].map(anchor); while (left.length) { left.sort((x, y) => md(a, x) - md(a, y)); const x = left.shift(); reach(lay(g, a, x, { m, kind: 'sw', cnt: Obj.posts(s), up: true }), a); a = x; }
            reach(lay(g, a, from, { m, kind: 'sw', cnt: Obj.posts(s), up: true }), a);
          }
          const hub = at.get(s.id) || from;
          for (const gang of K.get(s.id)) {
            let cur = hub; const left = gang.filter(id => !fed.has(id) && lamps.some(l => l.id === id)).map(id => anchor(by(lamps, id)));
            while (left.length) { left.sort((x, y) => md(cur, x) - md(cur, y)); const q = left.shift(); fed.add(q.id); reach(lay(g, cur, q, { m, kind: 'line', up: cur === hub }), cur); cur = q; }
          }
        }
        ring();
    };
    /** Розетки и техника. */
    const plain = (src, f, pts) => {
        const m = S_.route, list = pts.map(anchor);
        if (boxy && list.length > 1) { // коробка на комнату у входа, от неё — луч к каждой точке
          const net = nets[f], t = treeOf(net, f, src), heads = [];
          for (const rid of uniq(pts.map(x => x.room))) { const own = list.filter(a => a.room === rid); if (noBox(rid)) { heads.push(...own.map(a => [a, null])); continue; } const best = own.slice().sort((x, y) => t.dist(net.node(x.a)) - t.dist(net.node(y.a)))[0]; if (own.length === 1) { heads.push([best, null]); continue; } heads.push([box(g, best, m), own]); }
          chain(src, heads.map(h => h[0]), (a, b) => reach(lay(g, a, b, { m, kind: 'feed', flatA: !!a.box, flatB: !!b.box }), a));
          for (const [b, own] of heads) if (own) for (const a of own) reach(lay(g, b, a, { m, flatA: true, up: true }), b);
        } else chain(src, list, (a, b, i) => reach(lay(g, a, b, { m, kind: i ? 'line' : 'feed' }), a));
    };
    for (const f of uniq(g.pts.map(t => t.f))) {
      const src = source(panel, f), pts = g.pts.filter(t => t.f === f); if (!src) continue;
      if (g.kind === 'light') { lit(src, f, pts); continue; }
      const L = pts.filter(isLit), O = pts.filter(t => !isLit(t)); if (O.length) plain(src, f, O); if (!L.length) continue;
      // свет на линии розеток или техники берёт питание от ближайшей к нему точки
      const to = L.filter(isSw).length ? L.filter(isSw) : L; let hub = src, d = 1 / 0; for (const a of O.map(anchor)) for (const b of to.map(anchor)) { const x = md(a, b); if (x < d - 1e-9) { d = x; hub = a; } } lit(hub, f, L);
    }
    const own = out.segs.filter(s => s.g === g.key); g.len = sum(own, s => s.len * s.cnt); g.segs = own;
  }
  // слаботочные линии — каждая своя, от слаботочного щита
  for (const pt of p.pts) {
    const t = PT[pt.type]; if (t.cat !== 'low') continue; const src = source(low, pt.f); if (!src) continue;
    const g = { key: 'low:' + pt.id }, s = lay(g, src, anchor(pt), { m: S_.route === 'wall' ? 'wall' : S_.route, cnt: Obj.posts(pt) }); s.kind = 'low'; out.lows.push({ key: g.key, pt, cab: t.cab, cnt: Obj.posts(pt), len: s.len * s.cnt, seg: s });
  }
  // кабель управления от кнопки «Всё выключить» к контактору
  for (const pt of p.pts) if (pt.type === 'mst') { const src = source(panel, pt.f); if (!src) continue; const g = { key: 'mst:' + pt.id }, s = lay(g, src, anchor(pt), { m: S_.route === 'wall' ? 'wall' : 'ceil', kind: 'ctl' }); out.ctl.push({ key: g.key, pt, cab: cabKey(3, 1.5), len: s.len, seg: s }); }
  // лента с блоком питания в слаботочном щите: от блока к ней свой кабель 24 В, толще и в несколько ниток, если далеко
  for (const pt of p.pts) { const src = atLow(pt) && source(low, pt.f); if (!src) continue; const g = { key: 'led:' + pt.id }, s = lay(g, src, spot(pt), { m: S_.route === 'wall' ? 'wall' : 'ceil', kind: 'led' }), k = Led.cable(Obj.kw(pt) * 1000, s.len); s.cnt = k.n; out.leds.push({ key: g.key, pt, cab: cabKey(2, k.s), s: k.s, cnt: k.n, drop: k.drop, len: s.len * k.n, seg: s }); }
  // уравнивание потенциалов: от каждой коробки провод на шину PE в щите, а к каждой розетке и полотенцесушителю комнаты свой провод от коробки
  out.eq = []; for (const pt of p.pts) if (pt.type === 'kup') {
    const e = { key: 'eq:' + pt.id, pt, items: Eq.items(p, pt), len: 0, seg: null, segs: [] }, src = source(panel, pt.f), one = (a, b) => lay({ key: e.key }, a, b, { m: S_.route, kind: 'eq' }); if (src) { const s = one(src, anchor(pt)); e.len = s.len; e.seg = s; }
    if (nets[pt.f]) for (const x of e.items) if (x.on && x.at) { const l = x.at.map(t => one(anchor(pt), anchor(t))); x.len = rnd(sum(l, s => s.len), 0.1); e.segs.push(...l); } out.eq.push(e);
  }
  // вертикальные штробы: спуск к точке считаем один раз, точки друг под другом — тоже
  const V = new Map(); out.vert = 0;
  for (const s of out.segs) { if (s.dir) continue; for (const [e, flat] of [[s.a, s.flatA], [s.b, s.flatB]]) { if (e.box || e.riser || flat || e.wall == null || isSrc(e)) continue; const k = `${e.room}:${e.wall}:${Math.round(e.u / 0.12)}`; V.set(k, Math.max(V.get(k) || 0, Math.abs(lvl(e.f, s.m) - e.z))); } }
  if (panel) V.set('panel', Math.abs(lvl(panel.f, S_.route) - Obj.z(p, panel)) * Math.max(1, Math.ceil(groups.length / 6)));
  out.vert = sum([...V.values()]); out.hor = sum([...out.horiz.values()]); out.chase = out.vert + out.hor;
  out.holeN = Math.ceil(sum([...out.holes.values()], h => Math.ceil(h.n / 4) * h.w) - 1e-9);
  out.slab = Math.ceil(uniq(out.segs.filter(s => s.a.riser).map(s => s.g + s.f)).length / 4);
  // распаячные коробки: сколько вышло в каждой комнате и сколько поставил мастер
  const J = S_.jb || {}, inR = id => out.boxes.filter(b => b.room === id && !b.dup); out.auto = keep ? keep.auto : new Map(p.rooms.map(r => [r.id, inR(r.id).length]));
  if (!keep) { const K = new Map(); for (const r of p.rooms) { const l = inR(r.id); if (J[r.id] != null && J[r.id] < l.length) K.set(r.id, keepBoxes(l, J[r.id])); } if (K.size) { K.auto = out.auto; return makeWires(p, groups, links, K); } }
  out.boxes = out.boxes.filter(b => !b.dup);
  for (const r of p.rooms) { // лишние встают у выключателей и розеток, где коробки ещё нет, потом у стен
    const have = inR(r.id), n = J[r.id]; if (n == null || n <= have.length) continue;
    const C = p.pts.filter(t => t.room === r.id && t.wall != null && !['mark', 'pan', 'low'].includes(ptCat(t))).sort((a, b) => isCtl(b) - isCtl(a)).map(t => spot(t).a).concat(r.pts.map((_, i) => Geo.at(r.pts, i, Geo.wall(r.pts, i) / 2, OFF)));
    for (let i = have.length; i < n; i++) { const q = C.find(c => have.every(b => hyp(b.x - c.x, b.y - c.y) > 0.3)) || C[i % C.length], b = { id: 'x' + r.id + i, box: true, f: r.f, x: q.x, y: q.y, a: q, z: lvl(r.f, S_.route), room: r.id, wall: null, g: '', extra: true }; have.push(b); out.boxes.push(b); }
  }
  out.panel = panel; out.low = low; return out;
}
