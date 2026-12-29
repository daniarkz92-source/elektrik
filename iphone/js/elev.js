'use strict';
// Развёртка стены: вид изнутри комнаты, в масштабе. Снизу — расстояния от ближайшего угла, слева — высоты от пола.

const DOORH = 2.1, WIN0 = 0.9, WIN1 = 2.3;
// Настоящий размер техники на стене, м: ширина и высота
const BODY = { ac: [0.85, 0.28], boiler: [0.45, 0.8], flow: [0.3, 0.45], towel: [0.5, 0.8], conv: [0.8, 0.4], hood: [0.6, 0.35], gasb: [0.42, 0.7], ebo: [0.42, 0.7], ev: [0.25, 0.4], lowp: [0.35, 0.45], fan: [0.17, 0.17], dom: [0.16, 0.22], bell: [0.13, 0.18], kup: [0.11, 0.11] };
/** Место на стене от ближайшего угла: v — метры, right — считать от правого. u — вдоль стены, как в плане; right можно задать. */
const fromCorner = (r, i, u, right) => { const L = Geo.wall(r.pts, i), l = Geo.signed(r.pts) >= 0 ? u : L - u; right ??= l > L - l + 0.005; return { v: right ? L - l : l, right }; };
/** Обратно: метры от угла → место вдоль стены. */
const toCorner = (r, i, v, right) => { const L = Geo.wall(r.pts, i), l = right ? L - v : v; return Geo.signed(r.pts) >= 0 ? l : L - l; };
const elevPad = { l: 38, r: 12, t: 20, b: 48 };
/** Размер картинки стены. w — ширина поля, lo и hi — пределы масштаба, точек на метр. */
function elevSize(p, r, i, w, lo = 62, hi = 92) { const L = Geo.wall(r.pts, i), H = Obj.H(p, r.f), P_ = elevPad, s = clamp((w - P_.l - P_.r) / L, lo, hi); return { s, L, H, w: Math.max(w, L * s + P_.l + P_.r), h: H * s + P_.t + P_.b }; }
/** Стена i комнаты r. Возвращает места точек: [{ pt, x, y }]. */
function drawElev(g, w, p, r, i, c, pal, o = {}) {
  const Z = o.Z || elevSize(p, r, i, w), { s, L, H } = Z, P_ = elevPad, cw = Geo.signed(r.pts) >= 0, x0 = P_.l + Math.max(0, (w - P_.l - P_.r - L * s) / 2), y1 = P_.t + H * s, X = u => x0 + (cw ? u : L - u) * s, Y = z => y1 - z * s, hit = [];
  g.fillStyle = roomWet(r) ? pal.wet : pal.floor; g.fillRect(x0, P_.t, L * s, H * s);
  // плитка в санузлах — чтобы стена читалась
  if (roomWet(r)) { g.strokeStyle = pal.dark ? 'rgba(255,255,255,.05)' : 'rgba(40,80,120,.08)'; g.lineWidth = 1; g.beginPath(); for (let z = 0.3; z < H; z += 0.3) { g.moveTo(x0, Y(z)); g.lineTo(x0 + L * s, Y(z)); } for (let u = 0.6; u < L; u += 0.6) { g.moveTo(x0 + u * s, P_.t); g.lineTo(x0 + u * s, y1); } g.stroke(); }
  for (const d of Obj.doors(p, r)) {
    if (d.wall !== i) continue; const a = Math.min(X(d.u - d.w / 2), X(d.u + d.w / 2)), W = d.w * s, win = d.o.kind === 'win', big = r.type === 'balcony' || d.w > 3, z0 = win ? (big ? 0.4 : WIN0) : 0, z1 = Math.min(H - 0.1, win ? WIN1 : d.o.kind === 'pass' ? 2.3 : DOORH);
    g.fillStyle = win ? (pal.dark ? '#22303B' : '#DCEBF6') : pal.dark ? '#14181C' : '#E9ECEF'; g.fillRect(a, Y(z1), W, (z1 - z0) * s); g.strokeStyle = win ? pal.win : pal.wall2; g.lineWidth = 1.5; g.strokeRect(a, Y(z1), W, (z1 - z0) * s);
    if (win) { g.beginPath(); const n = Math.max(2, Math.round(d.w / 0.8)); for (let k = 1; k < n; k++) { g.moveTo(a + W * k / n, Y(z1)); g.lineTo(a + W * k / n, Y(z0)); } g.stroke(); } txt(g, win ? tr`окно` : d.o.kind === 'pass' ? tr`проём` : tr`дверь`, a + W / 2, Y((z0 + z1) / 2), 11, pal.mut, { w: 600 });
  }
  const list = p.pts.filter(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark').sort((a, b) => (a.u - b.u) * (cw ? 1 : -1)); if (list.some(t => t.type === 'sockk')) { g.strokeStyle = pal.wall2; g.lineWidth = 1.2; g.setLineDash([7, 4]); g.beginPath(); g.moveTo(x0, Y(0.9)); g.lineTo(x0 + L * s, Y(0.9)); g.stroke(); g.setLineDash([]); txt(g, tr`столешница`, x0 + L * s - 5, Y(0.9) + 8, 9.5, pal.mut, { a: 'right', w: 600 }); }
  // кабель в стене: спуски и перемычки
  if (c) { g.lineWidth = 1.6; g.globalAlpha = .75; for (const S_ of [...c.w.segs]) { const G_ = c.groups.find(x => x.key === S_.g), col = S_.kind === 'eq' ? eqCol(pal) : pal.c(G_ ? grpCat(G_) : S_.kind === 'ctl' ? 'light' : 'low'), on = a => a.room === r.id && a.wall === i && !a.box && !a.riser; g.strokeStyle = col; if (S_.dir) { if (on(S_.a) && on(S_.b)) { g.beginPath(); g.moveTo(X(S_.a.u), Y(S_.a.z)); g.lineTo(X(S_.b.u), Y(S_.a.z)); g.lineTo(X(S_.b.u), Y(S_.b.z)); g.stroke(); } continue; } for (const [a, flat] of [[S_.a, S_.flatA], [S_.b, S_.flatB]]) { if (!on(a) || flat) continue; const z = S_.m === 'floor' ? 0 : S_.m === 'wall' ? H - 0.2 : H; g.beginPath(); g.moveTo(X(a.u), Y(a.z)); g.lineTo(X(a.u), Y(z)); g.stroke(); } } g.globalAlpha = 1; }
  g.strokeStyle = pal.wall; g.lineWidth = 2; g.strokeRect(x0, P_.t, L * s, H * s); g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 6, y1 + 1); g.lineTo(x0 + L * s + 6, y1 + 1); g.stroke();
  // общие рамки рисуются одним блоком; знаки крупнее настоящих, но соседние блоки не наезжают друг на друга
  const fr = Frames.of({ ...p, pts: list }), solo = list.filter(t => !Frames.can(t)), q0 = 0.074 * Math.max(s, 165), rowOf = z => Math.round(z / 0.06), rows = {}; for (const f of fr) { f.x = X(f.u); f.y = Y(f.z); f.half = f.v ? .5 : f.n / 2; f.tall = f.v ? f.n / 2 : .5; f.row = f.v ? f.pts[0].id : rowOf(f.z); }
  for (const a of fr) { let k = q0; for (const b of fr) if (b !== a && Math.abs(a.y - b.y) < q0 * (a.tall + b.tall)) k = Math.min(k, Math.max((Math.abs(a.x - b.x) - 5) / (a.half + b.half), (Math.abs(a.y - b.y) - 5) / (a.tall + b.tall))); rows[a.row] = Math.min(rows[a.row] || q0, Math.max(k, POST * s)); }
  const marks = [...fr.map(f => ({ x: f.x, z: f.z, ...fromCorner(r, i, f.u) })), ...solo.map(t => ({ x: X(t.u), z: Obj.z(p, t), ...fromCorner(r, i, t.u), top: PT[t.type].h === 'top' }))].sort((a, b) => a.x - b.x), dash = (x0, y0, x1, y1) => { g.strokeStyle = pal.dim; g.globalAlpha = .5; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; };
  // высоты
  const zs = uniq(marks.filter(m => !m.top).map(m => rnd(m.z, 0.01))).sort((a, b) => a - b); let ly = 1e9; for (const z of zs) { dash(x0, Y(z), Math.min(...marks.filter(m => rnd(m.z, 0.01) === z).map(m => m.x)), Y(z)); const yy = Math.min(Y(z), ly - 12); ly = yy; txt(g, mTxt(z), x0 - 5, yy, 10.5, pal.ink, { a: 'right', w: 700 }); }
  txt(g, mTxt(H), x0 - 5, P_.t + 4, 10.5, pal.mut, { a: 'right', w: 600 });
  // расстояния от ближайшего угла, стрелка смотрит на него; у рамки одно, до её середины
  let lx = -99; for (const m of marks) { dash(m.x, Y(m.z), m.x, y1); const xx = Math.max(m.x, lx + 12); lx = xx; const e = m.right ? 1 : -1; g.strokeStyle = pal.ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(xx - e * 4.5, y1 + 9); g.lineTo(xx + e * 4.5, y1 + 9); g.moveTo(xx + e * 1.2, y1 + 6); g.lineTo(xx + e * 4.5, y1 + 9); g.lineTo(xx + e * 1.2, y1 + 12); g.stroke(); g.save(); g.translate(xx, y1 + 16); g.rotate(-Math.PI / 2); txt(g, mTxt(m.v), 0, 0, 10.5, pal.ink, { a: 'right', w: 700 }); g.restore(); }
  const num = (t, x, y, h) => { const G_ = c && c.byPt.get(t.id); if (!G_ || o.nums === false) return; const yy = y - h < P_.t + 6 ? y + h : y - h; txt(g, String(G_.no), x, yy, 10, pal.c(grpCat(G_)), { halo: pal.halo, w: 800 }); };
  const ring = (x, y, w, h) => { g.fillStyle = pal.selbg; g.strokeStyle = pal.sel; g.lineWidth = 2; rr(g, x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10, 8); g.fill(); g.stroke(); };
  for (const t of solo) { const x = X(t.u), y = Y(Obj.z(p, t)), B = BODY[t.type] || (t.type === 'panel' ? [0.4, 0.55] : [0, 0]); if (o.sel === t.id) ring(x, y, Math.max(20, B[0] * s), Math.max(20, B[1] * s)); const yy = elevItem(g, p, t, x, y, s, pal, o); hit.push({ pt: t, x, y: yy, w: Math.max(20, B[0] * s), h: Math.max(20, B[1] * s) }); num(t, x, yy, 16); }
  for (const f of fr) {
    const q = rows[f.row], W = q * f.half * 2, T = q * f.tall * 2, l = cw || f.v ? f.pts : f.pts.slice().reverse(); if (f.v) f.y = clamp(f.y, P_.t + T / 2 + 3, Math.max(P_.t + T / 2 + 3, y1 - T / 2 - 3)); // знаки крупнее настоящих: столбик не заходит за пол и потолок
    let x = f.x - W / 2, y = f.y - T / 2, last = null; const cells = l.map(t => { const k = q * Frames.posts(t), e = f.v ? { pt: t, x: f.x, y: y + k / 2, w: q, h: k } : { pt: t, x: x + k / 2, y: f.y, w: k, h: q }; x += k; y += k; return e; });
    for (const e of cells) if (o.sel === e.pt.id) ring(e.x, e.y, e.w, e.h);
    g.fillStyle = pal.dark ? '#2A3138' : '#fff'; g.strokeStyle = pal.c(l.some(isSock) ? 'sock' : ptCat(l[0])); g.lineWidth = 1.6; rr(g, f.x - W / 2 - 1.5, f.y - T / 2 - 1.5, W + 3, T + 3, 3.5); g.fill(); g.stroke();
    for (const e of cells) { elevPost(g, e.pt, e.x, e.y, q, pal, f.v); hit.push(e); } // номер группы один на соседние посты одной линии
    for (const e of cells) { const G_ = c && c.byPt.get(e.pt.id); if (G_ && G_ !== last) { const same = cells.filter(b => c.byPt.get(b.pt.id) === G_); if (f.v) { if (o.nums !== false) txt(g, String(G_.no), f.x + q / 2 + 9, (same[0].y + same[same.length - 1].y) / 2, 10, pal.c(grpCat(G_)), { halo: pal.halo, w: 800 }); } else num(e.pt, (same[0].x + same[same.length - 1].x) / 2, f.y, q / 2 + 9); } last = G_ || last; }
  }
  return hit;
}
/** Содержимое одного места в рамке: розетка, клавиши, кнопка, разъём. q — размер поста, v — посты друг под другом. */
function elevPost(g, t, x, y0, q, pal, v) {
  const d = PT[t.type], col = pal.c(d.cat), n = Obj.posts(t), m = Frames.posts(t); g.strokeStyle = col; g.fillStyle = col;
  for (let i = 0; i < m; i++) {
    const at = q * (i - (m - 1) / 2), cx = v ? x : x + at, y = v ? y0 + at : y0; g.lineWidth = 1.2; if (m > 1 && i) { g.globalAlpha = .35; g.beginPath(); g.moveTo(cx - q / 2, y - q / 2); if (v) g.lineTo(cx + q / 2, y - q / 2); else g.lineTo(cx - q / 2, y + q / 2); g.stroke(); g.globalAlpha = 1; }
    if (isSock(t)) { g.beginPath(); g.arc(cx, y, q * .34, 0, 7); g.stroke(); for (const e of [-1, 1]) { g.beginPath(); g.arc(cx + e * q * .14, y, Math.min(q * .09, 2.4), 0, 7); g.fill(); } if (d.ip) { g.beginPath(); g.moveTo(cx - q * .3, y - q * .38); g.lineTo(cx + q * .3, y - q * .38); g.stroke(); } }
    else if (t.type === 'btn' || t.type === 'bbtn') { g.beginPath(); g.rect(cx - q * .36, y - q * .36, q * .72, q * .72); for (let j = 1; j < n; j++) { const a = cx - q * .36 + q * .72 * j / n; g.moveTo(a, y - q * .36); g.lineTo(a, y + q * .36); } g.stroke(); for (let j = 0; j < n; j++) { g.beginPath(); g.arc(cx - q * .36 + q * .72 * (j + .5) / n, y, Math.max(1, q * .09), 0, 7); g.fill(); } }
    else if (isSw(t)) { g.beginPath(); g.rect(cx - q * .36, y - q * .36, q * .72, q * .72); for (let j = 1; j < n; j++) { const a = cx - q * .36 + q * .72 * j / n; g.moveTo(a, y - q * .36); g.lineTo(a, y + q * .36); } if (t.type === 'dim') { g.moveTo(cx + q * .2, y); g.arc(cx, y, q * .2, 0, 7); } g.stroke(); if (t.type === 'swp' || t.type === 'swx') txt(g, t.type === 'swx' ? '×' : '2', cx, y + .5, Math.max(7, q * .6), col, { w: 800 }); }
    else { const z = q * .74; g.save(); g.translate(cx - z / 2, y - z / 2); g.scale(z / 24, z / 24); g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.stroke(glyph(GL[t.type] ? t.type : 'out')); g.restore(); }
  }
}
/** Прибор на стене вне рамки: техника, щит, светильник. Возвращает y центра. */
function elevItem(g, p, t, x, y, s, pal, o) {
  const d = PT[t.type], col = pal.c(d.cat), pl = pal.dark ? '#2A3138' : '#fff';
  if (t.type === 'led') { const L = (t.len || d.len) * s, r = Obj.room(p, t.room), W = Geo.wall(r.pts, t.wall) * s; g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([2, 5]); g.lineCap = 'round'; g.beginPath(); g.moveTo(Math.max(elevPad.l, x - Math.min(L, W) / 2), y + 5); g.lineTo(x + Math.min(L, W) / 2, y + 5); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; return y + 5; }
  let [bw, bh] = BODY[t.type] || (t.type === 'panel' ? [0.4, 0.55] : [0, 0]); bw *= s; bh *= s; const big = bw >= 20 && bh >= 16; if (big) { g.fillStyle = pl; g.strokeStyle = col; g.lineWidth = 1.6; rr(g, x - bw / 2, y - bh / 2, bw, bh, 4); g.fill(); g.stroke(); } else { g.fillStyle = col; rr(g, x - 9.5, y - 9.5, 19, 19, 5); g.fill(); }
  const z = big ? Math.min(bw, bh, 26) * .8 : 13; g.save(); g.translate(x - z / 2, y - z / 2); g.scale(z / 24, z / 24); g.strokeStyle = big ? col : pal.dark ? '#14171B' : '#fff'; g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round'; if (d.lamp && t.type !== 'fan') { g.beginPath(); g.arc(12, 12, 8, 0, 7); g.moveTo(6.3, 6.3); g.lineTo(17.7, 17.7); g.moveTo(17.7, 6.3); g.lineTo(6.3, 17.7); g.stroke(); } else g.stroke(glyph(GL[t.type] ? t.type : 'out')); g.restore(); return y;
}

// ---------- правка прямо на развёртке ----------
let elBig = false;
const Elv = { d: {}, drag: null }; // d: холсты стен на экране
VIEWS.elev = s => {
  const p = proj(s.id); Ed.load(p); const c = calc(p); if (!by(p.rooms, s.k)) s.k = (p.rooms.find(r => p.pts.some(t => t.room === r.id && t.wall != null)) || p.rooms[0] || {}).id; const r = by(p.rooms, s.k), many = p.floors.length > 1;
  hd.innerHTML = head(tr`Развёртки стен`, esc(p.name || kindT(p)), `<button class="ib" data-a="eundo" aria-label="${tr`Отменить`}" ${Ed.hist.length ? '' : 'disabled'}>${I.undo}</button><button class="ib" data-a="docOpen" data-k="master" aria-label="${tr`PDF мастеру`}">${I.share}</button>`); if (!r) { mn.innerHTML = `<div class="card empty"><b>${tr`Комнат пока нет`}</b></div>`; return; }
  const W = r.pts.map((_, i) => i).filter(i => Geo.wall(r.pts, i) > 0.25), n = i => p.pts.filter(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark').length, full = W.filter(i => n(i)), bare = W.filter(i => !n(i)); if (s.pt && !p.pts.some(t => t.id === s.pt && t.room === r.id && t.wall != null)) s.pt = null;
  mn.innerHTML = `<div class="chips sc" id="erm">${p.rooms.filter(x => ROOM[x.type]).map(x => chip('ermk', x.id, esc(x.t) + (many ? `<span class="sm" style="color:inherit;opacity:.7">${esc((by(p.floors, x.f) || {}).t || '')}</span>` : ''), x.id === r.id)).join('')}</div>
  <div class="card" style="padding:0;overflow:hidden"><canvas id="emap" style="display:block;width:100%;height:190px"></canvas></div>
  ${full.length ? `<div class="row"><span class="f1 sm">${tr`Нажмите на точку, потом тяните её по стене. Рядом с другой она встанет в общую рамку.`}</span>${chip('elBig', '', elBig ? tr`Мельче` : tr`Крупнее`, elBig)}</div>` + full.map(i => `<div class="card" id="ew${i}" style="padding:12px 0 6px;scroll-margin-top:80px"><div class="row" style="padding:0 14px 4px"><b class="f1">${tr`Стена ${Geo.wallName(r.pts, i)}`}</b><span class="sm">${tr`${cnt(n(i), tr`точка`, 'точки', 'точек')}, ${mTxt(Geo.wall(r.pts, i))} м`}</span>${(L => `<button class="ib" style="margin:-6px -8px -6px 0" data-a="${L.length ? 'elPics' : 'picWall'}" data-r="${r.id}" data-k="${L.length ? L[0].id : i}" aria-label="${L.length ? tr`Фото стены` : tr`Снять стену`}">${I.cam}${L.length ? `<span class="cnt" style="position:absolute;margin:-22px 0 0 26px;padding:1px 6px">${L.length}</span>` : ''}</button>`)(picSort(p).filter(x => x.room === r.id && x.wall === i))}</div><div class="scx"><canvas data-w="${i}" aria-label="${tr`Стена ${Geo.wallName(r.pts, i)}`}"></canvas></div><div class="elp" data-wp="${i}"></div></div>`).join('') : `<div class="card empty"><b>${tr`На стенах этой комнаты пусто`}</b><span class="sm">${tr`Поставьте розетки и выключатели на плане.`}</span></div>`}
  <p class="demo">${tr`Вид изнутри комнаты. Внизу расстояния от ближайшего угла: стрелка показывает, от какого.`} ${tr`Слева высоты от чистого пола. Если точек в рамке несколько, расстояние дано до середины рамки; между центрами соседних подрозетников 71 мм. Буквы углов показаны на плане комнаты сверху.`}${bare.length && full.length ? ` ${tr`Пустые стены не показаны: ${bare.map(i => Geo.wallName(r.pts, i)).join(', ')}.`}` : ''}</p>`;
  paint(() => { { const x = $('#erm'), b = $('#erm .on'); if (x && b) x.scrollLeft = b.offsetLeft - (x.clientWidth - b.offsetWidth) / 2; } elevMap(p, r, c, full); Elv.d = {}; $$('canvas[data-w]').forEach(cv => elevBind(cv, p, r, s)); elevPanel(p, r, s); });
};
/** Холст стены: рисование, выбор точки, перетаскивание. */
function elevBind(cv, p, r, s) {
  const i = +cv.dataset.w, w = mn.clientWidth - 24, Z = elBig ? elevSize(p, r, i, w, 170, 210) : elevSize(p, r, i, w), cw = Geo.signed(r.pts) >= 0, x0 = elevPad.l + Math.max(0, (Z.w - elevPad.l - elevPad.r - Z.L * Z.s) / 2), D = Elv.d[i] = { hit: [] };
  cv.style.cssText = `display:block;width:${Z.w}px;height:${Z.h}px`; const xy = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  D.draw = () => { const [g] = setupCanvas(cv, Z.w, Z.h); D.hit = drawElev(g, Z.w, p, r, i, Elv.drag ? Elv.drag.c : calc(p), pal(), { Z, sel: s.pt }); };
  const find = (q, k = 14) => { const l = D.hit.map(h => [Math.max(Math.abs(h.x - q.x) - h.w / 2, Math.abs(h.y - q.y) - h.h / 2), hyp(h.x - q.x, h.y - q.y), h]).filter(a => a[0] < k).sort((a, b) => a[0] - b[0] || a[1] - b[1]); return l.length ? l[0][2].pt : null; };
  let last = 0; const start = (q, mouse) => {
    const on = s.pt && D.hit.find(h => h.pt.id === s.pt), near = on && Math.abs(on.x - q.x) < on.w / 2 + 14 && Math.abs(on.y - q.y) < on.h / 2 + 14, t = near ? on.pt : mouse ? find(q, 4) : null; if (!t) return false;
    const F = Frames.at(p, t), mv = F ? F.pts.slice() : [t]; Elv.drag = { t, mv, q, v: F ? F.v : 0, u: F ? F.u : t.u, z: F ? F.z : Obj.z(p, t), was: mv.map(x => [x, x.u, x.h, x.x, x.y, x.vt]), n: mv.length, c: calc(p), go: false }; if (s.pt !== t.id) { s.pt = t.id; Object.values(Elv.d).forEach(d => d.draw()); elevPanel(p, r, s); } return true;
  };
  const move = q => { const d = Elv.drag; if (!d) return; if (!d.go && hyp(q.x - d.q.x, q.y - d.q.y) < 5) return; d.go = true; elevMove(p, r, i, d, d.u + (q.x - d.q.x) / Z.s * (cw ? 1 : -1), Math.abs(q.y - d.q.y) < 12 && !d.up ? null : (d.up = true, d.z - (q.y - d.q.y) / Z.s), 13 / Z.s); D.draw(); };
  const end = () => { const d = Elv.drag; Elv.drag = null; if (!d || !d.go) return; last = Date.now(); const F = Frames.at(p, d.t); if (F && F.pts.length > d.n) Frames.turn(p, F, F.v); delete s.side; Ed.save(); elevAfter(p, r, s); Ed.sayFrame(d.t, d.n); };
  const drop = () => { const d = Elv.drag; Elv.drag = null; if (d) for (const [x, u, h, a, b, v] of d.was) { x.u = u; if (h == null) delete x.h; else x.h = h; if (v) x.vt = v; else delete x.vt; x.x = a; x.y = b; } D.draw(); };
  cv.addEventListener('touchstart', e => { if (e.touches.length > 1) { if (Elv.drag) drop(); return; } if (start(xy(e.touches[0]))) e.preventDefault(); }, { passive: false });
  cv.addEventListener('touchmove', e => { if (Elv.drag) { e.preventDefault(); move(xy(e.touches[0])); } }, { passive: false }); cv.addEventListener('touchend', e => { if (Elv.drag) { e.preventDefault(); end(); } }); cv.addEventListener('touchcancel', drop);
  cv.addEventListener('mousedown', e => { if (e.button || !start(xy(e), true)) return; e.preventDefault(); const m = e => move(xy(e)), u = () => { removeEventListener('mousemove', m); removeEventListener('mouseup', u); end(); }; addEventListener('mousemove', m); addEventListener('mouseup', u); });
  cv.onclick = e => { if (Date.now() - last < 350) return; const t = find(xy(e)); s.pt = t ? t.id : null; Object.values(Elv.d).forEach(d => d.draw()); elevPanel(p, r, s); }; D.draw();
}
/** Поставить точку или всю рамку на стену: u — середина, z — высота (null — прежняя). Рядом с другой рамкой — встать в неё. */
function elevMove(p, r, i, d, u, z, tol) {
  const L = Geo.wall(r.pts, i), H = Obj.H(p, r.f), fr = d.mv.every(Frames.can), top = PT[d.t.type].h === 'top', w = !fr ? 0.1 : d.v ? POST : sum(d.mv, Frames.posts) * POST, z0 = z ?? d.z; if (z == null || top) z = d.z; else { const hs = uniq(p.pts.filter(t => t.room === r.id && t.wall != null && !d.mv.includes(t) && PT[t.type].h !== 'top' && ptCat(t) !== 'mark').map(t => rnd(Obj.z(p, t), 0.001))).sort((a, b) => Math.abs(a - z) - Math.abs(b - z)); z = hs.length && Math.abs(hs[0] - z) < Math.max(0.03, tol / 2) ? hs[0] : rnd(z, 0.05); z = clamp(z, 0.05, H - 0.05); }
  const s = fr && Frames.snap(p, d.mv, r.id, i, u, z0, Math.max(0.06, tol), Math.max(0.06, tol), false, 0.074 * Math.max(1, 165 * tol / 13)); if (s) { u = s.u; z = s.z; } else { u = rnd(u, 0.05); for (const o of Obj.doors(p, r)) if (o.wall === i && o.o.kind !== 'win' && z < 2.1 && Math.abs(o.u - u) < o.w / 2 + w / 2 + 0.03) { const l = o.u - o.w / 2 - w / 2 - 0.05, k = o.u + o.w / 2 + w / 2 + 0.05; u = u < o.u && l > w / 2 || k > L - w / 2 ? l : k; } }
  const v = s ? s.v : d.v; if (fr && v) return Frames.lay(p, d.mv, u, 1, z);
  for (const t of d.mv) if (!top && Math.abs(z - Obj.z(p, t)) > 0.0005) t.h = rnd(z, 0.001); if (fr) Frames.lay(p, d.mv, u); else { d.t.u = clamp(rnd(u, 0.01), 0.05, L - 0.05); const q = Obj.pos(p, d.t); d.t.x = rnd(q.x); d.t.y = rnd(q.y); }
}
/** После правки: перерисовать стены и кнопки, не трогая прокрутку. */
function elevAfter(p, r, s) { const b = $('[data-a="eundo"]', hd); if (b) b.disabled = !Ed.hist.length; Object.values(Elv.d).forEach(d => d.draw()); elevPanel(p, r, s); }
/** От какого угла меряем выбранную точку: ближайший в ту минуту, когда её выбрали или подвинули пальцем. Пока жмут «больше» и «меньше», угол не меняется. */
const elSide = (s, r, t, u) => { if (!s.side || s.side[0] !== t.id || s.side[1] !== t.wall) s.side = [t.id, t.wall, fromCorner(r, t.wall, u).right]; return s.side[2]; };
/** Кнопки под стеной для выбранной точки. */
function elevPanel(p, r, s) {
  $$('.elp').forEach(b => b.innerHTML = ''); const t = s.pt && by(p.pts, s.pt), box = t && $(`.elp[data-wp="${t.wall}"]`); if (!box) return; const d = PT[t.type], F = Frames.at(p, t), many = F && F.pts.length > 1, vt = !!(F && F.v), u = F ? F.u : t.u, side = elSide(s, r, t, u), st = (k, l, v) => `<div class="pf">${l}<span class="qty"><button class="qb" data-a="elStep" data-k="${k}" data-d="-1" aria-label="${tr`${l}: меньше`}">${I.minus}</button><input class="in n" inputmode="decimal" data-i="elVal" data-k="${k}" value="${numTxt(v)}" aria-label="${l}"><button class="qb" data-a="elStep" data-k="${k}" data-d="1" aria-label="${tr`${l}: больше`}">${I.plus}</button></span></div>`;
  box.innerHTML = `<div class="row"><span class="f1 cut"><b>${esc(Obj.name(t))}</b>${many ? `<br><span class="sm">${tr`Общая рамка: ${cnt(F.n, tr`пост`, 'поста', 'постов')}`}</span>` : ''}</span><button class="ib red" data-a="elDel" aria-label="${tr`Удалить`}">${I.del}</button><button class="ib" data-a="elOff" aria-label="${tr`Закрыть`}">${I.x}</button></div>
  <div class="pgrid">${d.h !== 'top' ? st('h', vt ? tr`Высота середины, м` : tr`Высота, м`, rnd(vt ? F.z : Obj.z(p, t), 0.01)) : ''}${st('u', many && !vt ? (side ? tr`Справа до середины, м` : tr`Слева до середины, м`) : side ? tr`От правого угла, м` : tr`От левого угла, м`, rnd(fromCorner(r, t.wall, u, side).v, 0.01))}</div>
  ${F && F.n > 1 ? frDir('elDir', F) : ''}<div class="chips">${F && !many && Frames.near(p, [t]) ? chip('elIn', '', `${I.frame}${tr`В общую рамку`}`) : ''}${many ? chip('elSw', '', `${I.flip}${tr`Поменять местами`}`) + chip('elOut', '', tr`Вынуть из рамки`) : ''}${chip('elPlan', '', `${I.plan}${tr`На плане`}`)}</div>`;
}
/** Как стоит рамка из нескольких постов: рядом или друг над другом. */
const frDir = (a, F) => seg(a, [[0, tr`Горизонтально`], [1, tr`Вертикально`]], F.v);
const elCur = () => { const s = cur(), p = proj(s.id); return { s, p, r: by(p.rooms, s.k), t: by(p.pts, s.pt) }; }, elDone = ({ s, p, r }) => { Ed.save(); elevAfter(p, r, s); };
/** Сдвинуть точку или её рамку кнопками или вписанным числом. */
function elSet(E, k, v) {
  const { p, r, t } = E, F = Frames.at(p, t), mv = F ? F.pts : [t], L = Geo.wall(r.pts, t.wall); if (k === 'h' && F && F.v) Frames.lay(p, mv, F.u, 1, v); else if (k === 'h') { for (const x of mv) x.h = clamp(rnd(v, 0.001), 0, Obj.H(p, t.f)); } else { const u = toCorner(r, t.wall, Math.min(v, L), elSide(E.s, r, t, F ? F.u : t.u)); if (F) Frames.lay(p, mv, u, F.v); else { t.u = clamp(rnd(u, 0.001), 0.05, L - 0.05); const q = Obj.pos(p, t); t.x = rnd(q.x); t.y = rnd(q.y); } } elDone(E); const n = Frames.at(p, t); if (n && n.pts.length > mv.length) Ed.sayFrame(t, mv.length);
}
Object.assign(A, {
  elPics: b => go({ t: 'photo', id: cur().id, k: b.dataset.k }), elBig: () => { elBig = !elBig; render(); }, elOff: () => { const E = elCur(); E.s.pt = null; delete E.s.side; elevAfter(E.p, E.r, E.s); }, elPlan: () => { const { p, t } = elCur(); go({ t: 'plan', id: p.id, sel: { pt: t.id } }); },
  elStep: b => { const E = elCur(), F = Frames.at(E.p, E.t), u = F ? F.u : E.t.u, k = b.dataset.k, v = k === 'h' ? F && F.v ? F.z : Obj.z(E.p, E.t) : fromCorner(E.r, E.t.wall, u, elSide(E.s, E.r, E.t, u)).v, d = +b.dataset.d, n = rnd(v, 0.01) / 0.05; elSet(E, k, (d > 0 ? Math.floor(n + 1.001) : Math.ceil(n - 1.001)) * 0.05); },
  elDir: b => { const E = elCur(), F = Frames.at(E.p, E.t); if (!F || !!F.v === (b.dataset.k === '1')) return; Frames.turn(E.p, F, +b.dataset.k); elDone(E); },
  elIn: () => { const E = elCur(), n = Frames.near(E.p, [E.t]); if (!n) return; Frames.join(E.p, [E.t], n); elDone(E); Ed.sayFrame(E.t, 1); }, elSw: () => { const E = elCur(); frSwap(E.p, E.t); elDone(E); }, elOut: () => { const E = elCur(); frOut(E.p, E.t); elDone(E); },
  elDel: () => { const E = elCur(); Ed.inFrame(E.t, () => { E.p.pts = E.p.pts.filter(x => x !== E.t); }); E.s.pt = null; Ed.save(); const y = scrollY; render(); scrollTo(0, y); toast(tr`Удалено. «Отменить» вернёт точку`); },
});
IN.elVal = el => { const E = elCur(), v = parseLen(el.value); if (v == null || v < 0) return elevPanel(E.p, E.r, E.s); elSet(E, el.dataset.k, v); };
A.ermk = b => { cur().k = b.dataset.k; cur().pt = null; const x = $('#erm').scrollLeft; render(); $('#erm').scrollLeft = x; };
/** План одной комнаты с буквами углов; нажатие на стену ведёт к её развёртке. */
function elevMap(p, r, c, full) {
  const cv = $('#emap'); if (!cv) return; const [g, w, h] = setupCanvas(cv), L = pal(), one = { ...p, rooms: [r], pts: p.pts.filter(t => t.room === r.id), opens: p.opens }, V = fitView(one, r.f, w, h, 30); g.fillStyle = L.bg; g.fillRect(0, 0, w, h);
  drawRooms(g, one, r.f, V, L); for (const t of one.pts) if (ptCat(t) === 'mark') drawMark(g, p, t, V, L); drawOpens(g, { ...p, rooms: [r] }, r.f, V, L); const k = clamp(V.s / 60, .5, .9); for (const e of layoutPts(one, r.f, V, k)) drawSym(g, e.pt.type, Obj.posts(e.pt), e.X, e.Y, e.ang, k, L.c(ptCat(e.pt)), L, { off: e.off / k, len: e.pt.len || PT[e.pt.type].len, rot: e.pt.rot, s: V.s });
  drawLetters(g, r, V, 13, L.sel, L.bg, -1.15); cv.onclick = e => { const b = cv.getBoundingClientRect(), n = Geo.nearWall(r.pts, toM(V, P(e.clientX - b.left, e.clientY - b.top))); if (n && full.includes(n.i)) $('#ew' + n.i)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
