'use strict';
// Объект (квартира или дом) и всё, что считается по его плану:
// группы, трассы и метраж кабеля, автоматы и УЗО, щит, проверки по нормам, смета и материалы.

const newProject = o => Object.assign({
  id: uid(), name: '', kind: 'flat', status: 'wait', created: Date.now(), updated: Date.now(),
  client: { name: '', phone: '', addr: '', note: '' },
  set: { ph: 1, kw: 7, H: 2.7, hs: 0.3, hw: 0.9, hk: 1, wall: 'concrete', route: 'ceil', topo: 'loop', prot: 'rcd', reserve: 10, relay: true, fire: false, spd: false, over: false, spare: 20, inLen: 5, main: 0, gofra: true, meter: false, meterW: 0, brand: '' },
  floors: [{ id: 'f1', t: '1 этаж' }], rooms: [], opens: [], pts: [], ug: [], gs: {}, pays: [], stages: [], photos: [], doc: {},
  est: { q: {}, p: {}, off: {}, extra: [], disc: 0, mat: true },
}, o);

const Obj = {
  /** Объект из старой записи или из копии: добавить недостающее, убрать битое. */
  fix(d) {
    const b = newProject(), p = Object.assign(b, d);
    p.set = Object.assign(newProject().set, d.set); p.client = Object.assign(newProject().client, d.client); p.est = Object.assign(newProject().est, d.est);
    for (const k of ['floors', 'rooms', 'opens', 'pts', 'ug', 'pays', 'stages', 'photos']) if (!Array.isArray(p[k])) p[k] = b[k];
    if (!p.floors.length) p.floors = newProject().floors;
    const fl = new Set(p.floors.map(f => f.id));
    p.rooms = p.rooms.filter(r => Array.isArray(r.pts) && r.pts.length > 2 && fl.has(r.f) && ROOM[r.type]);
    const rm = new Set(p.rooms.map(r => r.id));
    p.opens = p.opens.filter(o => rm.has(o.room)); p.pts = p.pts.filter(t => PT[t.type] && fl.has(t.f));
    for (const t of p.pts) if (t.room && !rm.has(t.room)) { t.room = null; t.wall = null; }
    p.gs = p.gs && typeof p.gs === 'object' ? p.gs : {}; p.doc = p.doc && typeof p.doc === 'object' ? p.doc : {}; p.photos = p.photos.filter(x => x && x.id); p.stages = p.stages.filter(s => s && s.id && s.t); for (const s of p.stages) { if (!Array.isArray(s.todo)) s.todo = []; if (!Array.isArray(s.cls)) s.cls = []; }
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
  kw(pt) { const t = PT[pt.type]; if (t.wpm) return (pt.len || t.len) * t.wpm / 1000; if (t.wpa) return (pt.area || t.area) * t.wpa / 1000; return pt.kw != null ? pt.kw : t.kw || 0; },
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

// ---------- что включает каждый выключатель ----------
/** Map: id выключателя → массив клавиш, в каждой — id светильников. */
function makeLinks(p) {
  const L = new Map(), sw = p.pts.filter(isSw), lamps = p.pts.filter(isLamp), taken = new Set();
  for (const s of sw) { L.set(s.id, Array.from({ length: Obj.posts(s) }, () => [])); if (s.links) for (const id in s.links) if (by(lamps, id)) { L.get(s.id)[clamp(s.links[id], 0, Obj.posts(s) - 1)].push(id); taken.add(id); } }
  const auto = sw.filter(s => !s.links), order = { lamp: 0, track: 0, lout: 0, spot: 1, led: 2, bra: 3, fan: 4 };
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
    const two = cs.filter(s => s.type === 'swp'), one = cs.filter(s => s.type !== 'swp'), main = two.length > 1 ? two : one.length ? [one[0]] : [cs[0]];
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
const impOk = g => g.kind === 'light' && g.pts.some(isSw) && g.pts.every(t => !isSw(t) || t.type === 'sw' || t.type === 'swp');
/** Чем управляется линия: '' — ничем, 'time' — реле времени, 'cont' — контактор, 'imp' — импульсные реле. */
const ctlOf = (p, g) => { const k = (p.gs[g.key] || {}).ctl || ''; return k === 'imp' && !impOk(g) ? '' : k; };
/** Цепи света линии: светильники, которые включаются вместе, и выключатели, которые это делают. */
function circuits(p, g, links) {
  const M = new Map();
  for (const s of g.pts.filter(isSw)) (links.get(s.id) || []).forEach(l => { const ids = l.filter(id => g.pts.some(t => t.id === id)); if (!ids.length) return; const k = ids.slice().sort().join(); if (!M.has(k)) M.set(k, { ids, sw: [] }); M.get(k).sw.push(s.id); });
  const L = [...M.values()], room = q => (by(p.rooms, (by(p.pts, q.ids[0]) || {}).room) || {}); // подпись: комната, а если цепей в ней несколько — ещё и что горит
  for (const q of L) { const r = room(q), same = L.filter(x => room(x).id === r.id), kinds = uniq(q.ids.map(id => PT[by(p.pts, id).type].s)); q.t = lower(r.t || 'свет') + (same.length > 1 ? ', ' + lower(kinds[0]) : ''); }
  return L;
}

// ---------- группы ----------
const SMALL = ['balcony', 'store', 'stairs', 'hall'];
/** Комнаты, соединённые с r дверью или проёмом. */
const linked = (p, r) => { const o = new Set(Obj.doors(p, r).filter(d => d.o.kind !== 'win').map(d => d.o.id)); return Obj.rooms(p, r.f).filter(q => q.id !== r.id && Obj.doors(p, q).some(d => o.has(d.o.id))); };
const lower = s => s ? s[0].toLowerCase() + s.slice(1) : s;
const roomNames = list => list.map(r => lower(r.t)).join(', ');

function makeGroups(p, links) {
  const G = new Map(), keyOf = new Map();
  const grp = (key, kind, t, rooms = []) => { if (!G.has(key)) G.set(key, { key, kind, t, rooms, pts: [] }); return G.get(key); };
  const put = (key, pt) => keyOf.set(pt.id, key);
  for (const fl of p.floors) {
    const f = fl.id, pts = p.pts.filter(t => t.f === f), rooms = Obj.rooms(p, f), many = p.floors.length > 1, tail = many ? `, ${fl.t}` : '';
    // свет
    const light = pts.filter(t => isLamp(t) || isSw(t)), lit = rooms.filter(r => !ROOM[r.type].out && light.some(t => t.room === r.id && isLamp(t)));
    const isOut = r => r && ROOM[r.type].out, via = r => r && r.type === 'balcony' && linked(p, r)[0] || r, split = lit.length > 3 && lit.some(r => r.type === 'room') && lit.some(r => r.type !== 'room');
    const lkey = r0 => { const r = via(r0); return isOut(r) ? `L:${f}:o` : split && (!r || r.type !== 'room') ? `L:${f}:2` : `L:${f}:1`; };
    if (light.length) {
      const A = lit.filter(r => lkey(r) === `L:${f}:1`), B = lit.filter(r => lkey(r) === `L:${f}:2`);
      grp(`L:${f}:1`, 'light', split ? 'Освещение: ' + (A.length > 2 ? 'комнаты' : roomNames(A)) + tail : 'Освещение' + tail);
      if (split) grp(`L:${f}:2`, 'light', 'Освещение: ' + (B.length > 3 ? 'кухня, санузлы, коридор' : roomNames(B)) + tail);
      if (light.some(t => isOut(Obj.room(p, t.room)))) grp(`L:${f}:o`, 'light', 'Освещение улицы' + tail);
    }
    const ofLamp = new Map(); for (const [s, K] of links) for (const g of K) for (const l of g) if (!ofLamp.has(s)) ofLamp.set(s, l);
    for (const t of light) { let r = Obj.room(p, t.room); if (isSw(t)) { const l = by(p.pts, ofLamp.get(t.id)); if (l) r = Obj.room(p, l.room); } put(lkey(r), t); }
    // розетки комнат
    const socks = pts.filter(isSock), of = r => socks.filter(t => t.room === r.id), posts = l => sum(l, Obj.posts);
    const big = rooms.filter(r => ['room', 'garage', 'tech'].includes(r.type) && of(r).length).map(r => ({ rooms: [r], n: posts(of(r)) }));
    for (let again = true; again;) {
      again = false; let best = null;
      for (const a of big) for (const b of big) if (a !== b && a.rooms.length === 1 && b.rooms.length === 1 && a.rooms[0].type === 'room' && b.rooms[0].type === 'room' && big.indexOf(a) < big.indexOf(b) && a.n + b.n <= 8) { const A = Geo.center(a.rooms[0].pts), B = Geo.center(b.rooms[0].pts), d = hyp(A.x - B.x, A.y - B.y); if (!best || d < best[0]) best = [d, a, b]; }
      if (best) { best[1].rooms.push(...best[2].rooms); best[1].n += best[2].n; big.splice(big.indexOf(best[2]), 1); again = true; }
    }
    for (const r of rooms.filter(r => SMALL.includes(r.type) && of(r).length).sort((a, b) => SMALL.indexOf(a.type) - SMALL.indexOf(b.type))) {
      const n = posts(of(r)), c = Geo.center(r.pts), nb = linked(p, r), ok = big.filter(g => g.n + n <= 10 && g.rooms[0].type === 'room').map(g => [Math.min(...g.rooms.map(q => Geo.distEdges(q.pts, c) - (nb.includes(q) ? 3 : 0))) + g.n * 0.2, g]).sort((a, b) => a[0] - b[0])[0];
      if (ok) { ok[1].rooms.push(r); ok[1].n += n; } else big.push({ rooms: [r], n });
    }
    for (const g of big) {
      const key = `S:${g.rooms[0].id}`, list = g.rooms.flatMap(of).sort((a, b) => g.rooms.findIndex(r => r.id === a.room) - g.rooms.findIndex(r => r.id === b.room) || Obj.around(p, a) - Obj.around(p, b));
      const parts = Math.ceil(g.n / 12); let n = 0;
      list.forEach(t => { const k = Math.min(parts - 1, Math.floor(n / (g.n / parts))); n += Obj.posts(t); const kk = k ? `${key}:${k + 1}` : key; grp(kk, 'sock', 'Розетки: ' + roomNames(g.rooms) + (parts > 1 ? ` ${k + 1}` : ''), g.rooms); put(kk, t); });
    }
    // кухня
    for (const r of rooms.filter(r => r.type === 'kitchen')) {
      const list = of(r).sort((a, b) => Obj.around(p, a) - Obj.around(p, b)), n = posts(list), parts = n > 4 ? 2 : 1; let k = 0;
      list.forEach(t => { const i = Math.min(parts - 1, Math.floor(k / (n / parts))); k += Obj.posts(t); const key = `K:${r.id}:${i + 1}`; grp(key, 'sock', `Розетки: ${lower(r.t)}${parts > 1 ? ' ' + (i + 1) : ''}`, [r]).kit = true; put(key, t); });
    }
    // санузлы и улица
    const wetR = rooms.filter(r => ['bath', 'wc'].includes(r.type)), wet = socks.filter(t => wetR.some(r => r.id === t.room));
    for (const t of wet) { grp(`W:${f}`, 'sock', 'Розетки: ' + roomNames(wetR.filter(r => of(r).length)) + tail, wetR).wet = true; put(`W:${f}`, t); }
    for (const t of socks) if (!keyOf.has(t.id)) { const o = isOut(Obj.room(p, t.room)); grp(`${o ? 'O' : 'S'}:${f}`, 'sock', (o ? 'Розетки на улице' : 'Розетки без комнаты') + tail); put(`${o ? 'O' : 'S'}:${f}`, t); }
    // техника
    const dev = pts.filter(t => ptCat(t) === 'dev' && !isLamp(t)), cnt_ = {}; dev.forEach(t => { cnt_[t.type] = (cnt_[t.type] || 0) + 1; });
    const pools = {};
    for (const t of dev) {
      const d = PT[t.type], r = Obj.room(p, t.for || t.room);
      if (d.join === 'kit') { const key = r && [...G.keys()].find(k => k === `K:${r.id}:1`) || r && [...keyOf].find(([id]) => { const q = by(pts, id); return q && q.room === r.id && isSock(q); })?.[1]; if (key) { put(key, t); continue; } }
      if (d.join === 'wet') { if (!G.has(`W:${f}`)) grp(`W:${f}`, 'sock', 'Санузел' + tail, wetR).wet = true; put(`W:${f}`, t); continue; }
      if (d.pool) { const P_ = pools[t.type] || (pools[t.type] = []), kw = Obj.kw(t); let g = P_.find(g => g.kw + kw <= 3.3); if (!g) { g = { kw: 0, key: `P:${f}:${t.type}:${P_.length + 1}`, rooms: [] }; P_.push(g); } g.kw += kw; if (r) g.rooms.push(r); const G_ = grp(g.key, 'dev', '', g.rooms); G_.t = `${d.t}: ${roomNames(uniq(g.rooms))}`; put(g.key, t); continue; }
      const many_ = p.pts.filter(x => x.type === t.type).length > 1;
      grp(`A:${t.id}`, 'dev', Obj.name(t) + (many_ && r ? `, ${lower(r.t)}` : ''), r ? [r] : []); put(`A:${t.id}`, t);
    }
  }
  for (const u of p.ug) grp(u.id, u.kind, u.t, []).user = true;
  for (const pt of p.pts) { if (!keyOf.has(pt.id)) continue; const key = pt.g && G.has(pt.g) ? pt.g : keyOf.get(pt.id); G.get(key).pts.push(pt); }
  const rank = { light: 0, sock: 1, dev: 2 };
  const list = [...G.values()].filter(g => g.pts.length).sort((a, b) => rank[a.kind] - rank[b.kind] || p.floors.findIndex(f => f.id === a.pts[0].f) - p.floors.findIndex(f => f.id === b.pts[0].f) || (a.wet ? 1 : 0) - (b.wet ? 1 : 0) || (a.kit ? 1 : 0) - (b.kit ? 1 : 0));
  list.forEach((g, i) => { g.no = i + 1; g.f = g.pts[0].f; const o = p.gs[g.key]; if (o && o.t) g.t = o.t; g.ctl = ctlOf(p, g); g.imp = g.ctl === 'imp' ? circuits(p, g, links) : []; g.keep = o && o.keep != null ? !!o.keep : g.pts.some(t => KEEP.includes(t.type)); });
  return list;
}

// ---------- трассы ----------
const SLAB = 0.3, TAIL = 0.2, TAILP = 1; // перекрытие, хвост у точки, хвост в щите
const COLD = ['balcony', 'out']; // через холодные комнаты чужой кабель не ведём

function makeWires(p, groups, links) {
  const panel = p.pts.find(t => t.type === 'panel') || null, low = p.pts.find(t => t.type === 'lowp') || panel, out = { segs: [], boxes: [], holes: new Map(), horiz: new Map(), nets: {}, lows: [], ctl: [], slab: 0 };
  const base = {}; { let z = 0; for (const f of p.floors) { base[f.id] = z; z += Obj.H(p, f.id) + SLAB; } }
  const S_ = p.set, info = new Map(), nets = {};
  // место подключения к сетке: чуть отступив от стены внутрь комнаты
  const anchor = pt => { let a = info.get(pt.id); if (a) return a; const q = Obj.pos(p, pt); let k = OFF; if (q.wall) { const r = Obj.room(p, pt.room); while (k > 0.03 && !Geo.inside(r.pts, P(q.x + q.nx * k, q.y + q.ny * k))) k -= 0.06; } a = { id: pt.id, pt, f: pt.f, x: q.x, y: q.y, a: q.wall ? P(rnd(q.x + q.nx * k, 1e-4), rnd(q.y + q.ny * k, 1e-4)) : P(rnd(q.x, 1e-4), rnd(q.y, 1e-4)), z: Obj.z(p, pt), room: pt.room, wall: q.wall ? pt.wall : null, u: q.u }; info.set(pt.id, a); return a; };
  /** Щит на своём этаже; на другом — стояк над (под) щитом. */
  const source = (pnl, f) => {
    if (!pnl) return null; const a = anchor(pnl); if (a.f === f) return a;
    const id = pnl.id + '@' + f; if (info.has(id)) return info.get(id);
    let q = a.a; const rs = Obj.rooms(p, f); if (rs.length && !Obj.roomAt(p, f, q)) { const n = rs.map(r => Geo.nearWall(r.pts, q) && { r, n: Geo.nearWall(r.pts, q) }).sort((x, y) => x.n.d - y.n.d)[0]; q = Geo.at(n.r.pts, n.n.i, clamp(n.n.u, OFF, Math.max(OFF, Geo.wall(n.r.pts, n.n.i) - OFF)), OFF); }
    const b = { id, pt: pnl, f, x: rnd(q.x, 1e-4), y: rnd(q.y, 1e-4), a: P(rnd(q.x, 1e-4), rnd(q.y, 1e-4)), riser: true, abs: base[a.f] + a.z, side: hyp(q.x - a.a.x, q.y - a.a.y) }; info.set(id, b); return b;
  };
  for (const fl of p.floors) {
    const f = fl.id, rs = Obj.rooms(p, f), pts = p.pts.filter(t => t.f === f && ptCat(t) !== 'mark'); if (!pts.length) continue;
    const marks = pts.map(t => anchor(t).a); for (const s of [panel, low]) { const a = source(s, f); if (a) marks.push(a.a); }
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
  const box = (g, a, m) => { const b = { id: 'b' + (out.boxes.length + 1), box: true, f: a.f, x: a.a.x, y: a.a.y, a: a.a, z: lvl(a.f, m), room: a.room, wall: null, g: g.key }; out.boxes.push(b); return b; };

  for (const g of groups) {
    const far = new Map(); g.far = 0; const reach = (s, from) => { const d = (far.get(from.id) || 0) + s.len; far.set(s.b.id, Math.max(far.get(s.b.id) || 0, d)); g.far = Math.max(g.far, d); };
    for (const f of uniq(g.pts.map(t => t.f))) {
      const src = source(panel, f), pts = g.pts.filter(t => t.f === f), boxy = S_.topo === 'box'; if (!src) continue;
      if (g.kind === 'light') {
        const m = S_.route === 'wall' ? 'wall' : 'ceil', sws = pts.filter(isSw), lamps = pts.filter(isLamp), fed = new Set(), heads = [];
        if (g.ctl === 'imp') { // от щита своя линия к светильникам каждой цепи и своя к каждой кнопке
          const run = l => { if (l.length) chain(src, l.map(anchor), (a, b, i) => reach(lay(g, a, b, { m, kind: i ? 'line' : 'feed' }), a)); };
          for (const q of g.imp) { const l = lamps.filter(t => q.ids.includes(t.id) && !fed.has(t.id)); l.forEach(t => fed.add(t.id)); run(l); }
          run(lamps.filter(t => !fed.has(t.id))); for (const s of sws) lay(g, src, anchor(s), { m, kind: 'ctl', cnt: Math.ceil((Obj.posts(s) + 1) / 3) }); continue;
        }
        const K = new Map(sws.map(s => [s.id, links.get(s.id) || []])), done = new Set(), pairs = [];
        for (const s of sws) { if (done.has(s.id)) continue; done.add(s.id); if (s.type === 'swp') { const ids = K.get(s.id).flat().sort().join(), q = ids && sws.find(x => x.type === 'swp' && !done.has(x.id) && K.get(x.id).flat().sort().join() === ids); if (q) { done.add(q.id); pairs.push([s, q]); heads.push(anchor(s)); continue; } } heads.push(anchor(s)); }
        const lone = lamps.filter(l => !sws.some(s => K.get(s.id).flat().includes(l.id))).map(anchor);
        const all = heads.concat(lone); if (!all.length) continue;
        const at = new Map(); // выключатель → коробка над ним
        chain(src, all, (a, b) => {
          const sw_ = b.pt && isSw(b.pt); let to = b; if (boxy && sw_) { to = box(g, b, m); at.set(b.id, to); }
          const from = at.get(a.id) || a, s = lay(g, from, to, { m, kind: 'feed' }); reach(s, from);
          if (to !== b) reach(lay(g, to, b, { m, kind: 'sw', cnt: Math.ceil((Obj.posts(b.pt) + 1) / 3), up: true }), to);
        });
        for (const s of sws) {
          const two = pairs.find(q => q[0] === s), second = pairs.find(q => q[1] === s); if (two) continue;
          let from = anchor(s); if (second) { const a = anchor(second[0]); reach(lay(g, a, from, { m, kind: 'sw', cnt: Obj.posts(s), up: true }), a); }
          const hub = at.get(s.id) || from;
          for (const gang of K.get(s.id)) {
            let cur = hub; const left = gang.filter(id => !fed.has(id) && lamps.some(l => l.id === id)).map(id => anchor(by(lamps, id)));
            while (left.length) { left.sort((x, y) => md(cur, x) - md(cur, y)); const q = left.shift(); fed.add(q.id); reach(lay(g, cur, q, { m, kind: 'line', up: cur === hub }), cur); cur = q; }
          }
        }
      } else {
        const m = S_.route, list = pts.map(anchor);
        if (boxy && list.length > 1) { // коробка на комнату у входа, от неё — луч к каждой точке
          const net = nets[f], t = treeOf(net, f, src), heads = [];
          for (const rid of uniq(pts.map(x => x.room))) { const own = list.filter(a => a.room === rid), best = own.slice().sort((x, y) => t.dist(net.node(x.a)) - t.dist(net.node(y.a)))[0]; if (own.length === 1) { heads.push([best, null]); continue; } heads.push([box(g, best, m), own]); }
          chain(src, heads.map(h => h[0]), (a, b) => reach(lay(g, a, b, { m, kind: 'feed', flatA: !!a.box, flatB: !!b.box }), a));
          for (const [b, own] of heads) if (own) for (const a of own) reach(lay(g, b, a, { m, flatA: true, up: true }), b);
        } else chain(src, list, (a, b, i) => reach(lay(g, a, b, { m, kind: i ? 'line' : 'feed' }), a));
      }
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
  // вертикальные штробы: спуск к точке считаем один раз, точки друг под другом — тоже
  const V = new Map(); out.vert = 0;
  for (const s of out.segs) { if (s.dir) continue; for (const [e, flat] of [[s.a, s.flatA], [s.b, s.flatB]]) { if (e.box || e.riser || flat || e.wall == null || isSrc(e)) continue; const k = `${e.room}:${e.wall}:${Math.round(e.u / 0.12)}`; V.set(k, Math.max(V.get(k) || 0, Math.abs(lvl(e.f, s.m) - e.z))); } }
  if (panel) V.set('panel', Math.abs(lvl(panel.f, S_.route) - Obj.z(p, panel)) * Math.max(1, Math.ceil(groups.length / 6)));
  out.vert = sum([...V.values()]); out.hor = sum([...out.horiz.values()]); out.chase = out.vert + out.hor;
  out.holeN = Math.ceil(sum([...out.holes.values()], h => Math.ceil(h.n / 4) * h.w) - 1e-9);
  out.slab = Math.ceil(uniq(out.segs.filter(s => s.a.riser).map(s => s.g + s.f)).length / 4);
  out.panel = panel; out.low = low; return out;
}
