'use strict';
// Рисование плана на холсте: стены, двери и окна, знаки, трассы кабеля, размеры.
// Один и тот же код рисует экран, превью и листы PDF.

const PAL = {
  light: { bg: '#EDF0F3', grid: 'rgba(43,49,58,.055)', floor: '#FFFFFF', wet: '#F1F7FB', out: '#F5F3EE', wall: '#39424E', wall2: '#9AA4AF', win: '#7FA9CC', ink: '#1A212A', mut: '#6A7481', halo: '#FFFFFF', sel: '#C4562A', selbg: 'rgba(196,86,42,.10)', dim: '#7B8592', mark: '#8A95A2', c: k => CAT[k].c, dark: false },
  dark: { bg: '#101317', grid: 'rgba(255,255,255,.04)', floor: '#1E2329', wet: '#1B262E', out: '#191C1F', wall: '#98A3AF', wall2: '#59626D', win: '#6FA8D6', ink: '#ECEFF2', mut: '#98A2AD', halo: '#1E2329', sel: '#F08A55', selbg: 'rgba(240,138,85,.14)', dim: '#8B95A1', mark: '#6D7782', c: k => CAT[k].d, dark: true },
};
const WT = 0.14; // толщина наружной стены на плане, м
const FONT = 'Manrope, -apple-system, system-ui, sans-serif';
const paths = {}; const glyph = k => paths[k] || (paths[k] = new Path2D(GL[k]));
const eqCol = pal => pal.dark ? '#5CC98A' : '#1E8A4C'; // провода уравнивания потенциалов
const grpCat = g => g.kind === 'light' ? 'light' : g.kind === 'sock' ? 'sock' : g.kind === 'low' ? 'low' : 'dev';

/** Подготовить холст под плотность экрана. Возвращает [контекст, ширина, высота] в точках экрана. */
function setupCanvas(c, w = c.clientWidth, h = c.clientHeight) {
  const d = Math.min(3, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h];
}
/** Масштаб и сдвиг, чтобы этаж вошёл в поле. */
function fitView(p, f, w, h, pad = 34) {
  const rs = Obj.rooms(p, f); if (!rs.length) return { s: 46, ox: w / 2 - 46 * 2, oy: h / 2 - 46 * 1.6 };
  const b = Geo.bounds(rs.flatMap(r => r.pts)), pd = typeof pad === 'number' ? [pad, pad, pad, pad] : pad, s = clamp(Math.min((w - pd[1] - pd[3]) / Math.max(b.w, 0.5), (h - pd[0] - pd[2]) / Math.max(b.h, 0.5)), 4, 160);
  return { s, ox: pd[3] + (w - pd[1] - pd[3] - b.w * s) / 2 - b.x0 * s, oy: pd[0] + (h - pd[0] - pd[2] - b.h * s) / 2 - b.y0 * s };
}
const toPx = (V, q) => P(V.ox + q.x * V.s, V.oy + q.y * V.s);
const toM = (V, q) => P((q.x - V.ox) / V.s, (q.y - V.oy) / V.s);
const trace = (g, pts, close = true) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); if (close) g.closePath(); };

function drawGrid(g, V, w, h, pal) {
  if (V.s < 14) return; g.strokeStyle = pal.grid; g.lineWidth = 1; g.beginPath();
  for (let x = V.ox % V.s; x < w; x += V.s) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = V.oy % V.s; y < h; y += V.s) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
}
/** Стены: сначала толстый контур всех комнат, затем заливка полов — соседние стены сливаются сами. */
function drawRooms(g, p, f, V, pal, o = {}) {
  const rs = Obj.rooms(p, f), px = r => r.pts.map(q => toPx(V, q)); g.lineJoin = 'miter'; g.miterLimit = 4;
  const thin = r => r.type === 'balcony' || r.type === 'out';
  for (const r of rs) if (thin(r)) { trace(g, px(r)); g.strokeStyle = pal.wall2; g.lineWidth = Math.max(2, 0.14 * V.s); if (r.type === 'out') g.setLineDash([Math.max(4, V.s * .16), Math.max(3, V.s * .1)]); g.stroke(); g.setLineDash([]); }
  for (const r of rs) if (!thin(r)) { trace(g, px(r)); g.strokeStyle = pal.wall; g.lineWidth = Math.max(3, WT * 2 * V.s); g.stroke(); }
  g.fillStyle = pal.wall; for (const q of thickWalls(p, f)) { trace(g, q.map(v => toPx(V, v))); g.fill(); }
  for (const r of rs) { trace(g, px(r)); g.fillStyle = roomWet(r) ? pal.wet : thin(r) ? pal.out : pal.floor; g.fill(); if (o.sel === r.id) { g.fillStyle = pal.selbg; g.fill(); } }
}
/** Просвет между комнатами шире двух нарисованных стен, но не больше полуметра: это одна толстая стена. */
let TW = { k: '', L: [] };
function thickWalls(p, f) {
  const rs = Obj.rooms(p, f), key = rs.map(r => r.id + r.pts.map(q => q.x + ',' + q.y).join()).join(';'); if (TW.k === key) return TW.L; const E = rs.flatMap(r => r.pts.map((_, i) => ({ r, ...Geo.frame(r.pts, i) }))).filter(e => e.len > .1 && (Math.abs(e.dx) > .999 || Math.abs(e.dy) > .999)), L = [];
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], b = E[j]; if (a.r === b.r || a.nx * b.nx + a.ny * b.ny > -.99) continue; const d = -((b.a.x - a.a.x) * a.nx + (b.a.y - a.a.y) * a.ny); if (d < .2 || d > .5) continue; const u = q => (q.x - a.a.x) * a.dx + (q.y - a.a.y) * a.dy, v = [u(b.a), u(P(b.a.x + b.dx * b.len, b.a.y + b.dy * b.len))], s = Math.max(0, Math.min(...v)), e = Math.min(a.len, Math.max(...v)); if (e - s < .05) continue; const at = (t, k) => P(a.a.x + a.dx * t - a.nx * k, a.a.y + a.dy * t - a.ny * k); L.push([at(s - .02, 0), at(e + .02, 0), at(e + .02, d), at(s - .02, d)]); }
  TW = { k: key, L }; return L;
}
/** Толщина стены за проёмом: до комнаты по ту сторону, а если там улица, то обычная. */
function openDeep(p, r, F, u) {
  const q = P(F.a.x + F.dx * u, F.a.y + F.dy * u); let best = 1; for (const s of Obj.rooms(p, r.f)) if (s !== r) for (let i = 0; i < s.pts.length; i++) { const E = Geo.frame(s.pts, i); if (E.nx * F.nx + E.ny * F.ny > -.99) continue; const d = -((E.a.x - q.x) * F.nx + (E.a.y - q.y) * F.ny), v = (q.x - E.a.x) * E.dx + (q.y - E.a.y) * E.dy; if (d > -.02 && d < best && v > 0 && v < E.len) best = d; }
  return best > .5 ? WT : Math.max(best, .02) + .012;
}
function drawOpens(g, p, f, V, pal, o = {}) {
  for (const op of p.opens) {
    const r = Obj.room(p, op.room); if (!r || r.f !== f || !r.pts[op.wall]) continue;
    const F = Geo.frame(r.pts, op.wall), u0 = op.u - op.w / 2, u1 = op.u + op.w / 2, T = openDeep(p, r, F, op.u), at = (u, k) => toPx(V, P(F.a.x + F.dx * u + F.nx * k, F.a.y + F.dy * u + F.ny * k)), sel = o.sel === op.id, col = sel ? pal.sel : pal.wall;
    const a = at(u0, 0.012), b = at(u1, 0.012), c = at(u1, -T), d = at(u0, -T); trace(g, [a, b, c, d]); g.fillStyle = pal.floor; g.fill();
    if (op.kind === 'win') { g.strokeStyle = sel ? pal.sel : pal.win; g.lineWidth = Math.max(1, Math.min(1.6, V.s * .03)); trace(g, [a, b, c, d]); g.stroke(); const m = at(u0, -T / 2), n = at(u1, -T / 2); trace(g, [m, n], false); g.stroke(); }
    else if (op.kind === 'pass') { if (sel) { g.strokeStyle = pal.sel; g.lineWidth = 2; trace(g, [a, b, c, d]); g.stroke(); } }
    else if (op.w > 2 && !op.two) { g.strokeStyle = col; g.lineWidth = Math.max(1, V.s * .03); g.setLineDash([5, 3]); for (const k of [-T * .35, -T * .7]) { trace(g, [at(u0, k), at(u1, k)], false); g.stroke(); } g.setLineDash([]); }
    else if (op.two) { // две створки: петли по краям
      const k = op.out ? -1 : 1, base = op.out ? -T : 0, M_ = at(op.u, base), l = op.w / 2; g.strokeStyle = col; for (const hu of [u0, u1]) { const H = at(hu, base), L = at(hu, base + k * l); g.lineWidth = Math.max(1, Math.min(2, V.s * .035)); trace(g, [H, L], false); g.stroke(); const a0 = Math.atan2(L.y - H.y, L.x - H.x), a1 = Math.atan2(M_.y - H.y, M_.x - H.x); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; g.globalAlpha = sel ? .8 : .35; g.lineWidth = 1; g.beginPath(); g.arc(H.x, H.y, l * V.s, a0, a1, da < 0); g.stroke(); g.globalAlpha = 1; }
    } else { // полотно и дуга открывания
      const hu = op.flip ? u0 : u1, ou = op.flip ? u1 : u0, k = op.out ? -1 : 1, base = op.out ? -T : 0, H = at(hu, base), L = at(hu, base + k * op.w), E = at(ou, base), R_ = op.w * V.s;
      g.strokeStyle = col; g.lineWidth = Math.max(1, Math.min(2, V.s * .035)); trace(g, [H, L], false); g.stroke();
      const a0 = Math.atan2(L.y - H.y, L.x - H.x), a1 = Math.atan2(E.y - H.y, E.x - H.x); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      g.globalAlpha = sel ? .8 : .35; g.lineWidth = 1; g.beginPath(); g.arc(H.x, H.y, R_, a0, a1, da < 0); g.stroke(); g.globalAlpha = 1;
    }
  }
}

// ---------- знаки ----------
/** Знак точки. X, Y — место на стене (или центр), ang — направление внутрь комнаты, k — масштаб. */
function drawSym(g, type, n, X, Y, ang, k, col, pal, o = {}) {
  const t = PT[type]; g.save(); g.translate(X, Y); g.rotate(ang - Math.PI / 2); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  const both = f => { g.strokeStyle = pal.halo; g.lineWidth = 5; f(true); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.7; f(false); };
  if (o.off) g.translate(0, o.off);
  if (t.lead) { // вывод кабеля: рамка на стене, из неё выходит кабель
    both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 3.5); g.stroke(); rr(g, -6, 3.5, 12, 12, 2.5); g.fillStyle = pal.halo; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, 8.5); g.bezierCurveTo(0, 13, 5, 11.5, 5, 18.5); g.stroke(); if (!h) { g.beginPath(); g.arc(0, 8.5, 2, 0, 7); g.fillStyle = col; g.fill(); } });
  } else if (t.cat === 'sock') { // ГОСТ 21.210: дуга вершиной к стене, черта — заземляющий контакт, заливка — IP44. У накладной розетки корпус стоит на стене
    const R = 6.6; if (t.face) both(() => g.strokeRect(-R - 1.5, .5, 2 * R + 3, 3));
    both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 4); g.stroke(); g.beginPath(); g.arc(0, 4 + R, R, Math.PI, 0); if (t.ip || h) { g.closePath(); if (!h) g.fill(); } g.stroke(); if (h) { g.fillStyle = pal.halo; g.fill(); } else { g.beginPath(); g.moveTo(-R, 4); g.lineTo(R, 4); g.stroke(); if (!t.ip) { g.beginPath(); g.moveTo(0, 4); g.lineTo(0, 4 + R); g.stroke(); } if (type === 'sockf') { g.strokeRect(-R - 2, 1.5, 2 * R + 4, R + 5.5); } } });
    if (n > 1) badge(g, String(n), R + 5.5, 4 + R, ang, col, pal);
  } else if (type === 'btn') { // кнопка без фиксации: кольцо с точкой
    both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 3); g.stroke(); g.beginPath(); g.arc(0, 9, 6, 0, 7); g.fillStyle = pal.halo; g.fill(); g.stroke(); if (!h) { g.beginPath(); g.arc(0, 9, 2.4, 0, 7); g.fillStyle = col; g.fill(); } }); if (n > 1) badge(g, String(n), 11, 9, ang, col, pal);
  } else if (t.sw) {
    const two = type === 'swp' || type === 'swx', y = 8.5; // перекрёстный: рычажки в четыре стороны
    both(h => {
      g.beginPath(); if (t.wall) { g.moveTo(0, 0); g.lineTo(0, y - 3.2); } g.moveTo(3.2, y); g.arc(0, y, 3.2, 0, 7); g.stroke(); if (!h && type !== 'mot') g.fill(); else if (h) { g.fillStyle = pal.halo; g.fill(); }
      for (const v of type === 'swx' ? [1, -1] : [1]) for (const s of two ? [1, -1] : [1]) { const Q = v < 0 ? 8 : 9; g.beginPath(); g.moveTo(s * 2.3, y + v * 2.3); g.lineTo(s * Q, y + v * Q); for (let i = 0; i < n; i++) { const q = Q - i * 2.9; g.moveTo(s * q, y + v * q); g.lineTo(s * (q + 2.7), y + v * (q - 2.7)); if (type === 'dim') { g.moveTo(s * q, y + q); g.lineTo(s * (q - 2.7), y + q + 2.7); } } g.stroke(); }
    });
  } else if (t.lamp && t.cat === 'light') {
    const x4 = (r, y = 0) => { const q = r * .707; g.moveTo(-q, y - q); g.lineTo(q, y + q); g.moveTo(q, y - q); g.lineTo(-q, y + q); };
    const fill = pal.dark ? '#3A2F17' : '#FFF3D6';
    if (type === 'lamp') { both(h => { g.beginPath(); g.arc(0, 0, 8.6, 0, 7); g.fillStyle = h ? pal.halo : fill; g.fill(); g.stroke(); if (!h) { g.beginPath(); x4(8.6); g.stroke(); g.beginPath(); g.arc(0, 0, 2.3, 0, 7); g.fillStyle = col; g.fill(); } }); }
    else if (type === 'spot') { both(h => { g.beginPath(); g.arc(0, 0, 4.7, 0, 7); g.fillStyle = h ? pal.halo : fill; g.fill(); g.stroke(); if (!h) { g.lineWidth = 1.2; g.beginPath(); x4(4.7); g.stroke(); } }); }
    else if (type === 'track') { g.rotate(-(ang - Math.PI / 2) + (o.rot ? Math.PI / 2 : 0)); const L = Math.max(16, (o.len || 2) * (o.s || 10) / k) / 2; both(h => { g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); for (const x of [-L * .66, 0, L * .66]) { g.beginPath(); g.arc(x, 0, 3.4, 0, 7); g.fillStyle = h ? pal.halo : fill; g.fill(); g.stroke(); } }); }
    else if (type === 'mir') { const w = Math.max(15, (o.len || t.w) * (o.s || 10) / k) / 2; both(h => { rr(g, -w, 1, 2 * w, 4.5, 1.6); g.fillStyle = h ? pal.halo : fill; g.fill(); g.stroke(); g.beginPath(); for (const [x, d] of [[0, 0], [-w * .55, -1.6], [w * .55, 1.6]]) { g.moveTo(x, 8.2); g.lineTo(x + d, 12.6); } g.stroke(); }); }
    else if (type === 'led' && o.feed) { // питание начерченной ленты: блок у ленты или точка, если он в слаботочном щите; у стоячей — стрелки вверх и вниз
      both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 3); g.stroke(); g.beginPath(); if (o.low) g.arc(0, 5.6, 3, 0, 7); else g.rect(-4.5, 3, 9, 5.5); g.fillStyle = h ? pal.halo : o.low ? col : fill; g.fill(); g.stroke(); if (o.ver) { g.beginPath(); g.moveTo(0, 11); g.lineTo(0, 20); for (const [y, s] of [[11, 1], [20, -1]]) { g.moveTo(-2.6, y + s * 2.6); g.lineTo(0, y); g.lineTo(2.6, y + s * 2.6); } g.stroke(); } });
    }
    else if (type === 'led') { const z = (o.s || 6) / k, L = Math.max(14, (o.len || 5) * z) / 2, [c0, c1] = o.cut || [99, 99]; if (o.len !== .01) { g.strokeStyle = col; g.lineWidth = 2.4; g.setLineDash([1, 5]); g.beginPath(); g.moveTo(-Math.min(L, c0 * z), 5); g.lineTo(Math.min(L, c1 * z), 5); g.stroke(); g.setLineDash([]); } both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 3); g.stroke(); g.beginPath(); g.rect(-4.5, 3, 9, 5.5); g.fillStyle = h ? pal.halo : fill; g.fill(); g.stroke(); }); }
    else { both(h => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 3.5); g.stroke(); g.beginPath(); g.arc(0, 9.5, 6, 0, 7); g.fillStyle = h ? pal.halo : type === 'lout' ? col : fill; g.fill(); g.stroke(); if (!h) { g.strokeStyle = type === 'lout' ? pal.halo : col; g.lineWidth = 1.3; g.beginPath(); x4(6, 9.5); g.stroke(); } }); }
  } else if (type === 'panel') { // щит: половина закрашена
    const W = 11, H = 9; both(h => { g.beginPath(); g.rect(-W, 1.5, 2 * W, H); g.fillStyle = pal.halo; g.fill(); g.stroke(); if (!h) { g.beginPath(); g.moveTo(-W, 1.5); g.lineTo(W, 1.5); g.lineTo(-W, 1.5 + H); g.closePath(); g.fillStyle = col; g.fill(); } });
  } else { // техника, слаботочка, вентилятор — плашка со значком
    const w = 8.6, y = t.wall && !o.free ? 4 + w : 0; both(h => { if (y) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 4); g.stroke(); } if (h) rr(g, -w - 1, y - w - 1, 2 * w + 2, 2 * w + 2, 5.5); else rr(g, -w, y - w, 2 * w, 2 * w, 4.5); g.fillStyle = h ? pal.halo : col; g.fill(); });
    g.save(); g.translate(0, y); g.rotate(-(ang - Math.PI / 2)); g.scale(.56, .56); g.translate(-12, -12); g.strokeStyle = pal.dark ? '#14171B' : '#fff'; g.lineWidth = 2.3; g.stroke(glyph(GL[type] ? type : 'out')); g.restore();
    if (n > 1) badge(g, String(n), w + 5, y, ang, col, pal);
  }
  g.restore();
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
/** Число у знака: всегда стоит прямо, как бы ни был повёрнут знак. */
function badge(g, s, x, y, ang, col, pal) { g.save(); g.translate(x, y); g.rotate(-(ang - Math.PI / 2)); g.font = `800 9.5px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = pal.halo; g.strokeText(s, 0, .5); g.fillStyle = col; g.fillText(s, 0, .5); g.restore(); }
function txt(g, s, x, y, size, col, o = {}) { g.font = `${o.w || 700} ${size}px ${FONT}`; g.textAlign = o.a || 'center'; g.textBaseline = 'middle'; if (o.halo) { g.lineWidth = o.hw || 3; g.lineJoin = 'round'; g.strokeStyle = o.halo; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); }

/** Разложить знаки. Общая рамка стоит одним блоком; если на стене тесно, знак немного сдвигается вдоль неё или отходит вглубь комнаты, и тонкая линия ведёт к его месту. */
function layoutPts(p, f, V, k) {
  const res = [], walls = new Map(), fr = new Map(); for (const F of Frames.of(p)) if (F.pts.length > 1 && F.pts[0].f === f) for (const t of F.pts) fr.set(t.id, F);
  for (const t of p.pts) { if (t.f !== f || ptCat(t) === 'mark') continue; const q = Obj.pos(p, t), S_ = toPx(V, q), e = { pt: t, X: S_.x, Y: S_.y, ang: q.wall ? Math.atan2(q.ny, q.nx) : Math.PI / 2, off: 0, wall: q.wall, u: q.u * V.s, len: q.len, dx: q.dx, dy: q.dy }; res.push(e); if (q.wall) { const key = t.room + ':' + t.wall; walls.set(key, [...(walls.get(key) || []), e]); } }
  const half = e => (e.pt.type === 'panel' ? 12 : isSock(e.pt) ? (Obj.posts(e.pt) > 1 ? 11 : 8) : e.pt.type === 'mir' ? Math.max(8, markSize(e.pt).W * V.s / k / 2) : 9.5) * k, D = 19 * k;
  for (const l of walls.values()) {
    const U = new Map(), L = l[0].len * V.s, busy = []; for (const e of l) { const F = fr.get(e.pt.id), key = F ? F.pts[0].id : e.pt.id, q = U.get(key) || { F, l: [] }; q.l.push(e); U.set(key, q); }
    const us = [...U.values()]; for (const q of us) { q.v = !!(q.F && q.F.v); q.l.sort((a, b) => q.v ? Obj.z(p, a.pt) - Obj.z(p, b.pt) : a.u - b.u); q.n = q.v ? q.l.length : 1; q.w = q.v ? Math.max(...q.l.map(half)) * 2 : sum(q.l, half) * 2; q.at = q.F ? q.F.u * V.s : q.l[0].u; q.z = Obj.z(p, q.l[0].pt); }
    for (const q of us.sort((a, b) => a.at - b.at || a.z - b.z)) {
      const s0 = q.w > L ? (L - q.w) / 2 : clamp(q.at - q.w / 2, 0, L - q.w); let best = null;
      for (let lv = 0; lv < 12 && (!best || lv * 13 * k < best.c); lv++) { const hit = busy.filter(b => b.lo < lv + q.n && b.hi > lv); for (const s of [s0, ...hit.flatMap(b => [b.b, b.a - q.w])]) { if (s !== s0 && (s < 0 || s > L - q.w) || hit.some(b => s < b.b - .5 && s + q.w > b.a + .5)) continue; const c = Math.abs(s - s0) + lv * 13 * k; if (!best || c < best.c) best = { c, s, lv }; } }
      const { s, lv } = best || { s: s0, lv: 0 }, e0 = q.l[0], c = Math.cos(e0.ang), n = Math.sin(e0.ang), O = P(e0.X, e0.Y), u0 = e0.u, W = (u, d) => P(O.x + e0.dx * (u - u0) + c * d, O.y + e0.dy * (u - u0) + n * d); busy.push({ a: s, b: s + q.w, lo: lv, hi: lv + q.n }); let x = s;
      q.l.forEach((e, i) => { const h = half(e), u = q.v ? s + q.w / 2 : x + h, X = W(u, 0); x += 2 * h; e.X = X.x; e.Y = X.y; e.u = u; e.off = (q.v ? lv + i : lv) * D; });
      if (lv) e0.lead = [W(q.at, 0), W(s + q.w / 2, lv * D)]; if (q.l.length > 1) e0.box = [W(s, lv * D + 1.5 * k), W(s + q.w, lv * D + 1.5 * k), W(s + q.w, (lv + q.n) * D), W(s, (lv + q.n) * D)];
    }
  }
  for (const e of res) { const d = e.wall ? (onSock(e.pt) || isSw(e.pt) || e.pt.type === 'mir' ? 9 : 12.5) * k + e.off : 0; e.cx = e.X + Math.cos(e.ang) * d; e.cy = e.Y + Math.sin(e.ang) * d; }
  return res;
}
/** Шина трека и лента своей линией, как начерчено: way — ломаные от точки питания, t.hs — светильники на шине. */
function drawWay(g, p, t, V, col, pal, k, way = t.way) {
  const q = Obj.pos(p, t), at = ([x, y]) => toPx(V, P(q.x + x, q.y + y)), fill = pal.dark ? '#3A2F17' : '#FFF3D6'; g.save(); g.lineJoin = 'miter'; g.lineCap = 'butt';
  if (t.type === 'track') { const w = Math.max(4.5, .06 * V.s); for (const W of way) { const L = W.map(at), ring = L.length > 3 && hyp(L[0].x - L[L.length - 1].x, L[0].y - L[L.length - 1].y) < 3; for (const [lw, c] of [[w + 3, pal.halo], [w, col], [w - 2.2, fill]]) { trace(g, ring ? L.slice(0, -1) : L, ring); g.lineWidth = lw; g.strokeStyle = c; g.stroke(); } } g.fillStyle = col; for (const [x, y, v, l] of t.hs || []) { const X = at([x, y]), a = Math.max(8, (l || .3) * V.s), b = w + .6; g.fillRect(X.x - (v ? b : a) / 2, X.y - (v ? a : b) / 2, v ? b : a, v ? a : b); } }
  else { g.lineCap = 'round'; for (const W of way) { const L = W.map(at); trace(g, L, false); g.lineWidth = 6 * k; g.strokeStyle = fill; g.stroke(); g.lineWidth = 2.6 * k; g.strokeStyle = col; g.setLineDash([.1, 4.6 * k]); g.stroke(); g.setLineDash([]); } }
  g.restore();
}
function drawMark(g, p, t, V, pal, sel) {
  if (PT[t.type].fur) return drawFur(g, t, V, pal, sel); const M_ = markSize(t), w = M_.w * V.s, h = M_.d * V.s, q = toPx(V, t); g.save(); g.translate(q.x, q.y); g.strokeStyle = sel ? pal.sel : pal.mark; g.lineWidth = sel ? 2 : 1.3; g.fillStyle = pal.floor;
  if (t.type === 'gas') { g.beginPath(); g.arc(0, 0, Math.max(6, .06 * V.s), 0, 7); g.fillStyle = '#E8B400'; g.fill(); txt(g, tr`Г`, 0, .5, 8.5, '#1A212A', { w: 800 }); if (sel) { g.beginPath(); g.arc(0, 0, 10, 0, 7); g.stroke(); } g.restore(); return; }
  rr(g, -w / 2, -h / 2, w, h, Math.min(w, h) * .12); g.fill(); g.stroke();
  const m = Math.min(w, h) * .13; if (t.type === 'bath') { rr(g, -w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m, Math.min(w, h) * .36); g.stroke(); } else if (t.type === 'sink') { g.beginPath(); g.ellipse(0, 0, w * .34, h * .32, 0, 0, 7); g.stroke(); } else { g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.globalAlpha = .5; g.stroke(); }
  g.restore();
}
/** Мебель сверху. Рисуем спинкой вверх и поворачиваем: dir — куда смотрит спинка (0 вверх, 1 вправо, 2 вниз, 3 влево). */
function drawFur(g, t, V, pal, sel) {
  const { W, D } = markSize(t), s = V.s, w = W * s, h = D * s, q = toPx(V, t), x0 = -w / 2, y0 = -h / 2, T = t.type, m = v => v * s, line = (...a) => { g.beginPath(); for (let i = 0; i < a.length; i += 4) { g.moveTo(a[i], a[i + 1]); g.lineTo(a[i + 2], a[i + 3]); } g.stroke(); }, box = (x, y, a, b, r = 0) => { rr(g, x, y, Math.max(0, a), Math.max(0, b), Math.max(0, Math.min(r, a / 2, b / 2))); g.stroke(); };
  g.save(); g.translate(q.x, q.y); g.rotate((t.dir || 0) * Math.PI / 2); g.strokeStyle = sel ? pal.sel : pal.mark; g.lineWidth = sel ? 2 : 1.3; g.lineJoin = 'round'; g.fillStyle = sel ? pal.selbg : pal.dark ? '#262C33' : '#F4F6F8';
  const soft = ['sofa', 'arm', 'chair', 'bowl'].includes(T), r = soft ? m(.08) : m(.02); if (T === 'kitu') g.setLineDash([5, 3]); if (T !== 'bowl') { rr(g, x0, y0, w, h, Math.min(r, w / 2, h / 2)); g.fill(); g.stroke(); } g.setLineDash([]); g.lineWidth = sel ? 1.5 : 1;
  if (T === 'ward') { line(x0 + m(.05), 0, -x0 - m(.05), 0); g.globalAlpha = .6; for (let x = x0 + m(.18); x < -x0 - m(.1); x += m(.2)) line(x - m(.04), -h * .3, x + m(.04), h * .3); g.globalAlpha = 1; }
  else if (T === 'bed') { const n = W >= 1.2 ? 2 : 1, a = m(.07), pw = (w - a * (n + 1)) / n, ph = Math.min(m(.42), h * .24); line(x0, y0 + m(.05), -x0, y0 + m(.05)); for (let i = 0; i < n; i++) box(x0 + a + i * (pw + a), y0 + m(.1), pw, ph, m(.08)); const y = y0 + m(.18) + ph; line(x0, y, -x0, y); line(-x0 - w * .32, y, -x0, y + w * .2); }
  else if (T === 'sofa' || T === 'arm') { const a = Math.min(m(.18), w * .2), b = Math.min(m(.22), h * .3), n = T === 'arm' ? 1 : Math.max(1, Math.round((W - .36) / .8)); line(x0 + a, y0 + b, -x0 - a, y0 + b); line(x0 + a, y0 + b, x0 + a, -y0, -x0 - a, y0 + b, -x0 - a, -y0); for (let i = 1; i < n; i++) { const x = x0 + a + (w - 2 * a) * i / n; line(x, y0 + b, x, -y0); } }
  else if (T === 'chair') line(x0 + m(.03), y0 + m(.07), -x0 - m(.03), y0 + m(.07));
  else if (T === 'night' || T === 'chest') { line(x0, -y0 - m(.04), -x0, -y0 - m(.04)); const n = Math.max(1, Math.round(W / .5)); for (let i = 1; i < n; i++) line(x0 + w * i / n, -y0 - m(.04), x0 + w * i / n, -y0); if (T === 'night') { g.beginPath(); g.arc(0, -m(.02), Math.min(w, h) * .22, 0, 7); g.stroke(); } }
  else if (T === 'tele') { g.fillStyle = sel ? pal.sel : pal.mark; rr(g, x0, y0, w, Math.max(h, 3), 1); g.fill(); }
  else if (T === 'kitl' || T === 'kitu') { const n = Math.max(1, Math.round(W / .6)); g.globalAlpha = .6; for (let i = 1; i < n; i++) line(x0 + w * i / n, y0, x0 + w * i / n, -y0); g.globalAlpha = 1; if (T === 'kitl') line(x0, -y0 - m(.04), -x0, -y0 - m(.04)); }
  else if (T === 'bowl') { const b = h * .3; box(x0, y0, w, b, m(.03)); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, y0 + b + (h - b) / 2, w * .46, (h - b) / 2, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, y0 + b + (h - b) * .53, w * .3, (h - b) * .32, 0, 0, 7); g.stroke(); }
  g.restore();
  const n = t.t || (T === 'thing' ? PT[T].s : ''); if (n) { const a = (t.dir || 0) % 2 ? h : w, b = (t.dir || 0) % 2 ? w : h, z = clamp(s * .2, 8.5, 12); g.font = `600 ${z}px ${FONT}`; const l = g.measureText(n).width; if (l < a - 4 && b > z) txt(g, n, q.x, q.y, z, pal.mut, { w: 600, halo: pal.dark ? '#262C33' : '#F4F6F8' }); else if (l < b - 4 && a > z) { g.save(); g.translate(q.x, q.y); g.rotate(-Math.PI / 2); txt(g, n, 0, 0, z, pal.mut, { w: 600, halo: pal.dark ? '#262C33' : '#F4F6F8' }); g.restore(); } }
}

// ---------- трассы ----------
/** Ломаная трассы со сдвигом d: параллельные группы идут рядом, а не друг на друге. */
function lanePath(s, d) {
  const src = a => a.riser || a.pt && (a.pt.type === 'panel' || a.pt.type === 'lowp'), W = q => q.wall != null;
  if (s.dir) { const f = P(s.a.a.x - s.a.x, s.a.a.y - s.a.y), l = hyp(f.x, f.y) || 1, k = 0.1 / l; return [P(s.a.x, s.a.y), P(s.a.x + f.x * k, s.a.y + f.y * k), P(s.b.x + f.x * k, s.b.y + f.y * k), P(s.b.x, s.b.y)]; }
  const N = s.path, n = N.length, res = []; if (W(s.a)) res.push(src(s.a) ? null : P(s.a.x, s.a.y));
  if (n < 2) return [P(s.a.x, s.a.y), ...N, P(s.b.x, s.b.y)];
  const hor = i => Math.abs(N[i].y - N[i + 1].y) <= Math.abs(N[i].x - N[i + 1].x);
  const wallH = a => Math.abs(a.a.x - a.x) < Math.abs(a.a.y - a.y); // стена идёт горизонтально
  const sh = N.slice(0, -1).map((_, i) => { const first = i === 0 && !src(s.a), last = i === n - 2 && !src(s.b); if (first && (!W(s.a) || hor(i) !== wallH(s.a))) return 0; if (last && (!W(s.b) || hor(i) !== wallH(s.b))) return 0; return d; });
  const V_ = N.map((q, i) => { let x = 0, y = 0; if (i > 0) { if (hor(i - 1)) y = sh[i - 1]; else x = sh[i - 1]; } if (i < n - 1) { if (hor(i)) y = sh[i]; else x = sh[i]; } if ((i === 0 && src(s.a)) || (i === n - 1 && src(s.b))) { x = d; y = d; } return P(q.x + x, q.y + y); });
  if (res[0] === null) res[0] = wallH(s.a) ? P(s.a.x + d, s.a.y) : P(s.a.x, s.a.y + d);
  res.push(...V_); if (W(s.b)) res.push(P(s.b.x, s.b.y)); return res;
}
function roundPoly(g, q, r) { g.beginPath(); g.moveTo(q[0].x, q[0].y); for (let i = 1; i < q.length - 1; i++) { const a = q[i - 1], b = q[i], c = q[i + 1], k = Math.min(r, hyp(b.x - a.x, b.y - a.y) / 2, hyp(c.x - b.x, c.y - b.y) / 2); g.arcTo(b.x, b.y, c.x, c.y, k); } const e = q[q.length - 1]; g.lineTo(e.x, e.y); }
function drawWires(g, p, f, V, c, pal, o = {}) {
  const lines = [...c.groups.map(g => ({ key: g.key, col: pal.c(grpCat(g)), segs: g.segs })), ...c.w.lows.map(l => ({ key: l.key, col: pal.c('low'), segs: [l.seg] })), ...c.w.ctl.map(l => ({ key: l.key, col: pal.c('light'), segs: [l.seg] })), ...c.w.leds.map(l => ({ key: l.key, col: pal.c('light'), segs: [l.seg] })), ...c.w.eq.filter(l => l.seg || l.segs.length).map(l => ({ key: l.key, col: eqCol(pal), segs: [l.seg, ...l.segs].filter(Boolean) }))].map(l => ({ ...l, segs: l.segs.filter(s => s.f === f) })).filter(l => l.segs.length);
  const n = lines.length, dl = Math.min(0.05, 0.3 / Math.max(1, n - 1)), sel = o.group; g.lineCap = 'round'; g.lineJoin = 'round';
  const one = (l, i, on) => { const d = (i - (n - 1) / 2) * dl; g.strokeStyle = l.col; g.globalAlpha = sel ? (on ? 1 : .13) : .85; g.lineWidth = (on && sel ? 2.8 : 1.45) * (o.lw || 1); for (const s of l.segs) { roundPoly(g, lanePath(s, d).map(q => toPx(V, q)), 5); if (s.kind === 'led') g.setLineDash([1.5, 4]); else if ((s.kind === 'sw' || s.kind === 'ctl') && !on) g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]); } g.globalAlpha = 1; };
  lines.forEach((l, i) => { if (l.key !== sel) one(l, i, !sel); }); lines.forEach((l, i) => { if (l.key === sel) one(l, i, true); });
  for (const b of c.w.boxes) if (b.f === f && (!sel || b.g === sel)) { const q = toPx(V, b); g.beginPath(); g.arc(q.x, q.y, 4 * (o.k || 1), 0, 7); g.fillStyle = pal.floor; g.fill(); g.strokeStyle = pal.ink; g.lineWidth = 1.5; g.stroke(); g.beginPath(); g.arc(q.x, q.y, 1.4, 0, 7); g.fillStyle = pal.ink; g.fill(); }
  for (const src of [c.w.source(f), c.w.lowSource(f)]) if (src && src.riser) { const q = toPx(V, src), k = o.k || 1; g.beginPath(); g.arc(q.x, q.y, 8 * k, 0, 7); g.fillStyle = pal.floor; g.fill(); g.strokeStyle = pal.ink; g.lineWidth = 1.6; g.stroke(); g.beginPath(); g.moveTo(q.x, q.y + 4 * k); g.lineTo(q.x, q.y - 4 * k); g.moveTo(q.x - 3 * k, q.y - 1 * k); g.lineTo(q.x, q.y - 4 * k); g.lineTo(q.x + 3 * k, q.y - 1 * k); g.stroke(); }
}
/** Пунктир от выключателя к его светильникам. */
function drawLinks(g, p, f, V, c, pal, swId, lay) {
  const K = c.links.get(swId); if (!K) return; const at = id => lay.find(e => e.pt.id === id), a = at(swId); if (!a) return; const cols = [pal.c('light'), pal.c('sock'), pal.c('low')];
  K.forEach((l, i) => { g.strokeStyle = cols[i % 3]; g.lineWidth = 1.8; g.setLineDash([5, 4]); for (const id of l) { const b = at(id); if (!b) continue; g.beginPath(); g.moveTo(a.cx, a.cy); g.quadraticCurveTo((a.cx + b.cx) / 2 + (b.cy - a.cy) * .12, (a.cy + b.cy) / 2 - (b.cx - a.cx) * .12, b.cx, b.cy); g.stroke(); } g.setLineDash([]); });
}

// ---------- подписи и размеры ----------
const mTxt = v => v.toFixed(2).replace('.', ',');
/** Размерная линия вдоль отрезка a–b (в точках экрана), сдвинутая на off. */
function dimLine(g, a, b, s, off, col, size, halo) {
  const l = hyp(b.x - a.x, b.y - a.y); if (l < 8) return; const dx = (b.x - a.x) / l, dy = (b.y - a.y) / l, nx = -dy, ny = dx, A = P(a.x + nx * off, a.y + ny * off), B = P(b.x + nx * off, b.y + ny * off);
  g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); for (const q of [A, B]) { g.moveTo(q.x - (dx + nx) * 3.5, q.y - (dy + ny) * 3.5); g.lineTo(q.x + (dx + nx) * 3.5, q.y + (dy + ny) * 3.5); } g.stroke();
  let an = Math.atan2(dy, dx); if (an > Math.PI / 2 + .01 || an <= -Math.PI / 2 + .01) an += Math.PI; g.save(); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2); g.rotate(an); txt(g, s, 0, off > 0 === (an === Math.atan2(dy, dx)) ? size * .75 : -size * .7, size, col, { halo, w: 700 }); g.restore();
}
/** Подпись комнаты — там, где меньше знаков; если в две строки тесно, то в одну. Места подписей остаются в V.names. */
function drawNames(g, p, f, V, pal, lay, o = {}) {
  const size = o.size || clamp(V.s * .24, 9, 13); V.names = [];
  for (const r of Obj.rooms(p, f)) {
    const b = Geo.bounds(r.pts), a = num1(Geo.area(r.pts)) + ` ${tr`м²`}`; g.font = `700 ${size}px ${FONT}`; const w1 = g.measureText(r.t).width, w2 = g.measureText(a).width, w = Math.max(w1, w2) / 2 + 3, h = size * 1.25, c = toPx(V, Geo.label(r.pts));
    if (w * 2 > b.w * V.s + 6 && w * 2 > b.h * V.s) continue; const near = lay.filter(e => e.pt.room === r.id).map(e => ({ cx: e.cx, cy: e.cy, w: 9 * (o.k || 1), h: 9 * (o.k || 1) })).concat(p.pts.filter(t => t.room === r.id && ptCat(t) === 'mark').map(t => { const d = markSize(t), q = toPx(V, t); return { cx: q.x, cy: q.y, w: d.w * V.s / 2, h: d.d * V.s / 2 }; }), p.pts.filter(t => t.f === f && (t.way || Led.one(t))).flatMap(t => { const q = Obj.pos(p, t); return (Led.way(p, t) || []).flatMap(W => W.slice(1).flatMap((e, i) => { const a = W[i], n = Math.max(1, Math.ceil(hyp(e[0] - a[0], e[1] - a[1]) * V.s / 14)); return Array.from({ length: n + 1 }, (_, j) => { const X = toPx(V, P(q.x + a[0] + (e[0] - a[0]) * j / n, q.y + a[1] + (e[1] - a[1]) * j / n)); return { cx: X.x, cy: X.y, w: 5, h: 5 }; }); })); }));
    const find = (w, h, extra) => { let best = null; for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) { const q = P(b.x0 + b.w * i / 14, b.y0 + b.h * j / 14); if (!Geo.inside(r.pts, q) || Geo.distEdges(r.pts, q) * V.s < h * .8) continue; const X = toPx(V, q), hit = near.filter(e => Math.abs(e.cx - X.x) < w + e.w && Math.abs(e.cy - X.y) < h + e.h).length, out = [-1, 1].some(s => !Geo.inside(r.pts, toM(V, P(X.x + s * w, X.y)))) ? 1.5 : 0, clash = V.names.some(e => Math.abs(e.x - X.x) < w + e.w && Math.abs(e.y - X.y) < h + e.h) ? 20 : 0, k = hit * 3 + out * 3 + clash + hyp(X.x - c.x, X.y - c.y) / 90 + extra; if (!best || k < best.k) best = { k, x: X.x, y: X.y, w, h }; } return best; };
    const A_ = find(w, h, 0), W1 = (w1 + w2) / 2 + size * .35, B_ = !A_ || A_.k > 2.5 ? find(W1, size * .62, .8) : null, C_ = (!A_ || A_.k > 2.5) && (!B_ || B_.k > 2.5) ? find(w1 / 2 + 2, size * .62, 1.6) : null, q = [A_, B_, C_].filter(Boolean).sort((x, y) => x.k - y.k)[0] || { x: c.x, y: c.y, w, h, k: 0 }, one = q === B_; if (q.k >= 20 || (V.s < 44 && q.k >= 4.5)) continue; V.names.push(q); // негде: лучше без подписи, чем поверх чужой
    if (q === C_) txt(g, r.t, q.x, q.y, size, pal.ink, { halo: pal.halo });
    else if (one) { const x = q.x - W1 + size * .1; txt(g, r.t, x, q.y, size, pal.ink, { halo: pal.halo, a: 'left' }); txt(g, a, x + w1 + size * .5, q.y, size * .88, pal.mut, { halo: pal.halo, w: 600, a: 'left' }); }
    else { txt(g, r.t, q.x, q.y - size * .55, size, pal.ink, { halo: pal.halo }); txt(g, a, q.x, q.y + size * .65, size * .88, pal.mut, { halo: pal.halo, w: 600 }); }
  }
}
/** Буквы углов комнаты: по ним называются стены на развёртках. */
function drawLetters(g, r, V, size, col, halo, off = 1, busy = []) { r.pts.forEach((q, i) => { const n = r.pts.length, F = Geo.frame(r.pts, i), E = Geo.frame(r.pts, (i + n - 1) % n), X = toPx(V, q); let k = size * off; for (const t of [1, 2.3, 3.6]) { const x = X.x + (F.nx + E.nx) * size * off * t, y = X.y + (F.ny + E.ny) * size * off * t; if (!busy.some(e => Math.abs(e.x - x) < e.w + size * .3 && Math.abs(e.y - y) < e.h + size * .3)) { k = size * off * t; break; } } txt(g, Geo.letter(i), X.x + (F.nx + E.nx) * k, X.y + (F.ny + E.ny) * k, size, col, { halo, w: 800 }); }); }
/** Размеры стен комнаты внутри, вдоль каждой стены. */
function drawWallDims(g, r, V, pal, col = pal.dim) { r.pts.forEach((_, i) => { const l = Geo.wall(r.pts, i); if (l * V.s < 26) return; const F = Geo.frame(r.pts, i), m = toPx(V, Geo.at(r.pts, i, l / 2)); let an = Math.atan2(F.dy, F.dx); if (an > Math.PI / 2 + .01 || an <= -Math.PI / 2 + .01) an += Math.PI; g.save(); g.translate(m.x + F.nx * 10, m.y + F.ny * 10); g.rotate(an); txt(g, mTxt(l), 0, 0, 10.5, col, { halo: pal.halo, w: 700 }); g.restore(); }); }

/** Знак точки на её месте; e — из layoutPts. */
function drawPt(g, e, V, k, col, pal) {
  const t = e.pt; if (t.type === 'track' && t.way) { g.beginPath(); g.arc(e.X, e.Y, 4.2 * k, 0, 7); g.fillStyle = pal.halo; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); return; }
  drawSym(g, t.type, Obj.posts(t), e.X, e.Y, e.ang, k, col, pal, { off: e.off / k, feed: Led.one(t) || t.type === 'led' && t.way && t.drv, low: t.drv === 'low', ver: t.ver, len: t.way ? .01 : t.type === 'mir' ? markSize(t).W : t.ring || t.len || PT[t.type].len, cut: e.wall && t.type === 'led' ? (Math.sin(e.ang) * e.dx - Math.cos(e.ang) * e.dy > 0 ? [e.u / V.s, e.len - e.u / V.s] : [e.len - e.u / V.s, e.u / V.s]) : null, rot: t.rot, s: V.s });
}
/** Весь план. o: pal, calc, mode ('rooms' | 'pts' | 'wires' | 'view'), k — размер знаков, sel, group, nums, names. */
function drawPlan(g, w, h, p, f, V, o = {}) {
  const pal = o.pal || PAL.light, k = o.k || 1, c = o.calc; if (!o.nobg) { g.fillStyle = o.bg || pal.bg; g.fillRect(0, 0, w, h); if (!o.nogrid) drawGrid(g, V, w, h, pal); }
  drawRooms(g, p, f, V, pal, { sel: o.sel }); if (o.under) Under.draw(g, p, f, V, pal.dark); for (const t of p.pts) if (t.f === f && ptCat(t) === 'mark') drawMark(g, p, t, V, pal, o.sel === t.id); drawOpens(g, p, f, V, pal, { sel: o.sel });
  const lay = layoutPts(p, f, V, k), names = () => { if (o.names !== false) drawNames(g, p, f, V, pal, o.mode === 'rooms' ? [] : lay, { size: o.nameSize, k }); };
  if (o.mode === 'rooms' || o.nopts) { names(); return lay; }
  if (c && o.wires) drawWires(g, p, f, V, c, pal, { group: o.group, lw: o.lw, k });
  names();
  const g_ = o.group && c && c.groups.find(x => x.key === o.group), q_ = o.group && c && c.w.eq.find(x => x.key === o.group), to_ = q_ ? q_.segs.map(s => s.b.pt) : [], dim = e => o.group && !(g_ && g_.pts.includes(e.pt)) && !to_.includes(e.pt) && o.group !== 'led:' + e.pt.id && o.group !== 'low:' + e.pt.id && o.group !== 'mst:' + e.pt.id && o.group !== 'eq:' + e.pt.id && !['panel', 'lowp'].includes(e.pt.type);
  if (o.sel && c && c.links.has(o.sel)) drawLinks(g, p, f, V, c, pal, o.sel, lay);
  for (const e of lay) { e.way = e.pt.way || (Led.one(e.pt) ? Led.way(p, e.pt) : null); if (e.way && !(o.hide && o.hide(e.pt))) { g.globalAlpha = dim(e) ? .25 : 1; drawWay(g, p, e.pt, V, o.sel === e.pt.id ? pal.sel : pal.c(ptCat(e.pt)), pal, k, e.way); g.globalAlpha = 1; } }
  for (const e of lay) if ((e.lead || e.box) && !(o.hide && o.hide(e.pt))) { g.globalAlpha = dim(e) ? .2 : 1; const col = pal.c(ptCat(e.pt)); g.strokeStyle = col; g.lineWidth = 1; if (e.lead) { const a = g.globalAlpha; g.globalAlpha = a * .6; trace(g, e.lead, false); g.stroke(); g.globalAlpha = a; } if (e.box && k > .6) { const [a, , b] = e.box, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); rr(g, x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y), 3 * k); g.fillStyle = pal.halo; g.fill(); const q = g.globalAlpha; g.globalAlpha = q * .5; g.stroke(); g.globalAlpha = q; } g.globalAlpha = 1; }
  for (const e of lay) {
    const t = e.pt, on = o.sel === t.id, dead = o.dead && o.dead.has(t.id); if (o.hide && o.hide(t)) continue; g.globalAlpha = dim(e) ? .25 : 1;
    if (on) { g.beginPath(); g.arc(e.cx, e.cy, 17 * k, 0, 7); g.fillStyle = pal.selbg; g.fill(); g.strokeStyle = pal.sel; g.lineWidth = 2; g.stroke(); }
    drawPt(g, e, V, k, on ? pal.sel : dead ? pal.mark : pal.c(ptCat(t)), pal);
    if (o.nums && c && !dim(e)) { const G_ = c.byPt.get(t.id); if (G_ && !isLamp(t) || G_ && t.type === 'lamp') { const r = (e.wall ? 13 : 13) * k, x = e.cx + (e.wall ? Math.cos(e.ang) * r : r * .9), y = e.cy + (e.wall ? Math.sin(e.ang) * r : r * .9); txt(g, String(G_.no), x, y, 9.5 * Math.max(.9, k), dead ? pal.mark : pal.c(grpCat(G_)), { halo: pal.halo, w: 800 }); } }
    g.globalAlpha = 1;
  }
  return lay;
}
/** Маленькая картинка плана для карточки: вместо знаков — цветные точки. */
function drawThumb(c, p, pal) {
  const [g, w, h] = setupCanvas(c), f = p.floors[0].id; if (!w) return; g.fillStyle = pal.bg; g.fillRect(0, 0, w, h);
  if (!p.rooms.some(r => r.f === f)) { g.save(); g.translate(w / 2 - 14, h / 2 - 14); g.scale(28 / 24, 28 / 24); g.strokeStyle = pal.mut; g.lineWidth = 1.6; g.stroke(new Path2D('M3 4h18v16H3zM3 12h7M10 4v5M10 15v5M15 20v-6h6')); g.restore(); return; }
  const V = fitView(p, f, w, h, 9); drawRooms(g, p, f, V, pal); drawOpens(g, p, f, V, pal);
  for (const t of p.pts) { if (t.f !== f || ptCat(t) === 'mark') continue; const q = Obj.pos(p, t), X = toPx(V, P(q.x + q.nx * .16, q.y + q.ny * .16)); g.beginPath(); g.arc(X.x, X.y, clamp(V.s * .075, 1.3, 2.6), 0, 7); g.fillStyle = pal.c(ptCat(t)); g.fill(); }
}
