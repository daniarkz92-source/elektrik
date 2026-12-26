'use strict';
// Развёртка стены: вид изнутри комнаты, в масштабе. Снизу — расстояния от левого угла, слева — высоты от пола.

const DOORH = 2.1, WIN0 = 0.9, WIN1 = 2.3;
// Настоящий размер техники на стене, м: ширина и высота
const BODY = { ac: [0.85, 0.28], boiler: [0.45, 0.8], flow: [0.3, 0.45], towel: [0.5, 0.8], conv: [0.8, 0.4], hood: [0.6, 0.35], gasb: [0.42, 0.7], ebo: [0.42, 0.7], ev: [0.25, 0.4], lowp: [0.35, 0.45], fan: [0.17, 0.17], dom: [0.16, 0.22] };
const elevPad = { l: 38, r: 12, t: 20, b: 40 };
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
    if (win) { g.beginPath(); const n = Math.max(2, Math.round(d.w / 0.8)); for (let k = 1; k < n; k++) { g.moveTo(a + W * k / n, Y(z1)); g.lineTo(a + W * k / n, Y(z0)); } g.stroke(); } txt(g, win ? 'окно' : d.o.kind === 'pass' ? 'проём' : 'дверь', a + W / 2, Y((z0 + z1) / 2), 11, pal.mut, { w: 600 });
  }
  const list = p.pts.filter(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark').sort((a, b) => (a.u - b.u) * (cw ? 1 : -1)); if (list.some(t => t.type === 'sockk')) { g.strokeStyle = pal.wall2; g.lineWidth = 1.2; g.setLineDash([7, 4]); g.beginPath(); g.moveTo(x0, Y(0.9)); g.lineTo(x0 + L * s, Y(0.9)); g.stroke(); g.setLineDash([]); txt(g, 'столешница', x0 + L * s - 5, Y(0.9) + 8, 9.5, pal.mut, { a: 'right', w: 600 }); }
  // кабель в стене: спуски и перемычки
  if (c) { g.lineWidth = 1.6; g.globalAlpha = .75; for (const S_ of [...c.w.segs]) { const G_ = c.groups.find(x => x.key === S_.g), col = pal.c(G_ ? grpCat(G_) : S_.kind === 'ctl' ? 'light' : 'low'), on = a => a.room === r.id && a.wall === i && !a.box && !a.riser; g.strokeStyle = col; if (S_.dir) { if (on(S_.a) && on(S_.b)) { g.beginPath(); g.moveTo(X(S_.a.u), Y(S_.a.z)); g.lineTo(X(S_.b.u), Y(S_.a.z)); g.lineTo(X(S_.b.u), Y(S_.b.z)); g.stroke(); } continue; } for (const [a, flat] of [[S_.a, S_.flatA], [S_.b, S_.flatB]]) { if (!on(a) || flat) continue; const z = S_.m === 'floor' ? 0 : S_.m === 'wall' ? H - 0.2 : H; g.beginPath(); g.moveTo(X(a.u), Y(a.z)); g.lineTo(X(a.u), Y(z)); g.stroke(); } } g.globalAlpha = 1; }
  g.strokeStyle = pal.wall; g.lineWidth = 2; g.strokeRect(x0, P_.t, L * s, H * s); g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 6, y1 + 1); g.lineTo(x0 + L * s + 6, y1 + 1); g.stroke();
  // высоты
  const zs = uniq(list.filter(t => PT[t.type].h !== 'top').map(t => rnd(Obj.z(p, t), 0.01))).sort((a, b) => a - b); let ly = 1e9; for (const z of zs) { const f = list.filter(t => rnd(Obj.z(p, t), 0.01) === z).map(t => X(t.u)), e = Math.min(...f); g.strokeStyle = pal.dim; g.globalAlpha = .5; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x0, Y(z)); g.lineTo(e, Y(z)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; const yy = Math.min(Y(z), ly - 12); ly = yy; txt(g, mTxt(z), x0 - 5, yy, 10.5, pal.ink, { a: 'right', w: 700 }); }
  txt(g, mTxt(H), x0 - 5, P_.t + 4, 10.5, pal.mut, { a: 'right', w: 600 });
  // расстояния от левого угла
  let lx = -99; for (const t of list) { const x = X(t.u), v = cw ? t.u : L - t.u; g.strokeStyle = pal.dim; g.globalAlpha = .5; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x, Y(Obj.z(p, t))); g.lineTo(x, y1); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; const xx = Math.max(x, lx + 12); lx = xx; g.save(); g.translate(xx, y1 + 7); g.rotate(-Math.PI / 2); txt(g, mTxt(v), 0, 0, 10.5, pal.ink, { a: 'right', w: 700 }); g.restore(); }
  for (const t of list) { const x = X(t.u), y = Y(Obj.z(p, t)), q = elevItem(g, p, t, x, y, s, pal, o); hit.push({ pt: t, x, y: q }); const G_ = c && c.byPt.get(t.id); if (G_ && o.nums !== false) { const yy = q - 16 < P_.t + 6 ? q + 16 : q - 16; txt(g, String(G_.no), x, yy, 10, pal.c(grpCat(G_)), { halo: pal.halo, w: 800 }); } }
  return hit;
}
/** Прибор на стене: розетка, выключатель, техника. Возвращает y центра. */
function elevItem(g, p, t, x, y, s, pal, o) {
  const d = PT[t.type], n = Obj.posts(t), col = pal.c(d.cat), k = Math.max(s, 165), q = 0.074 * k, pl = pal.dark ? '#2A3138' : '#fff';
  if (isSock(t) || isSw(t) || t.type === 'net' || t.type === 'tv') {
    const m = isSw(t) ? 1 : n, W = q * m + 3, h = q + 3; g.fillStyle = pl; g.strokeStyle = col; g.lineWidth = 1.6; rr(g, x - W / 2, y - h / 2, W, h, 3.5); g.fill(); g.stroke();
    for (let i = 0; i < m; i++) { const cx = x - W / 2 + 1.5 + q * (i + .5); g.lineWidth = 1.2; if (isSock(t)) { g.beginPath(); g.arc(cx, y, q * .34, 0, 7); g.stroke(); g.fillStyle = col; for (const e of [-1, 1]) { g.beginPath(); g.arc(cx + e * q * .14, y, 1.1, 0, 7); g.fill(); } if (d.ip) { g.beginPath(); g.moveTo(cx - q * .3, y - q * .36); g.lineTo(cx + q * .3, y - q * .36); g.stroke(); } } else if (isSw(t)) { g.beginPath(); for (let j = 1; j < n; j++) { g.moveTo(cx - q / 2 + q * j / n, y - h / 2 + 2.5); g.lineTo(cx - q / 2 + q * j / n, y + h / 2 - 2.5); } if (t.type === 'dim') g.arc(cx, y, q * .25, 0, 7); g.stroke(); if (t.type === 'swp') txt(g, '2', cx, y + .5, 8, col, { w: 800 }); } else { g.save(); g.translate(cx - 5, y - 5); g.scale(10 / 24, 10 / 24); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke(glyph(t.type)); g.restore(); } } return y;
  }
  if (t.type === 'led') { const L = (t.len || d.len) * s, r = Obj.room(p, t.room), W = Geo.wall(r.pts, t.wall) * s; g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([2, 5]); g.lineCap = 'round'; g.beginPath(); g.moveTo(Math.max(elevPad.l, x - Math.min(L, W) / 2), y + 5); g.lineTo(x + Math.min(L, W) / 2, y + 5); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; return y + 5; }
  let [bw, bh] = BODY[t.type] || (t.type === 'panel' ? [0.4, 0.55] : [0, 0]); bw *= s; bh *= s; const big = bw >= 20 && bh >= 16; if (big) { g.fillStyle = pl; g.strokeStyle = col; g.lineWidth = 1.6; rr(g, x - bw / 2, y - bh / 2, bw, bh, 4); g.fill(); g.stroke(); } else { g.fillStyle = col; rr(g, x - 9.5, y - 9.5, 19, 19, 5); g.fill(); }
  const z = big ? Math.min(bw, bh, 26) * .8 : 13; g.save(); g.translate(x - z / 2, y - z / 2); g.scale(z / 24, z / 24); g.strokeStyle = big ? col : pal.dark ? '#14171B' : '#fff'; g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round'; if (d.lamp && t.type !== 'fan') { g.beginPath(); g.arc(12, 12, 8, 0, 7); g.moveTo(6.3, 6.3); g.lineTo(17.7, 17.7); g.moveTo(17.7, 6.3); g.lineTo(6.3, 17.7); g.stroke(); } else g.stroke(glyph(GL[t.type] ? t.type : 'out')); g.restore(); return y;
}

VIEWS.elev = s => {
  const p = proj(s.id), c = calc(p); if (!by(p.rooms, s.k)) s.k = (p.rooms.find(r => p.pts.some(t => t.room === r.id && t.wall != null)) || p.rooms[0] || {}).id; const r = by(p.rooms, s.k), many = p.floors.length > 1;
  hd.innerHTML = head('Развёртки стен', esc(p.name || kindT(p)), `<button class="ib" data-a="docOpen" data-k="master" aria-label="PDF мастеру">${I.share}</button>`); if (!r) { mn.innerHTML = `<div class="card empty"><b>Комнат пока нет</b></div>`; return; }
  const W = r.pts.map((_, i) => i).filter(i => Geo.wall(r.pts, i) > 0.25), n = i => p.pts.filter(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark').length, full = W.filter(i => n(i)), bare = W.filter(i => !n(i));
  mn.innerHTML = `<div class="chips sc" id="erm">${p.rooms.filter(x => ROOM[x.type]).map(x => chip('ermk', x.id, esc(x.t) + (many ? `<span class="sm" style="color:inherit;opacity:.7">${esc((by(p.floors, x.f) || {}).t || '')}</span>` : ''), x.id === r.id)).join('')}</div>
  <div class="card" style="padding:0;overflow:hidden"><canvas id="emap" style="display:block;width:100%;height:190px"></canvas></div>
  ${full.length ? full.map(i => `<div class="card" id="ew${i}" style="padding:12px 0 6px;scroll-margin-top:80px"><div class="row" style="padding:0 14px 4px"><b class="f1">Стена ${Geo.wallName(r.pts, i)}</b><span class="sm">${cnt(n(i), 'точка', 'точки', 'точек')}, ${mTxt(Geo.wall(r.pts, i))} м</span>${(L => `<button class="ib" style="margin:-6px -8px -6px 0" data-a="${L.length ? 'elPics' : 'picWall'}" data-r="${r.id}" data-k="${L.length ? L[0].id : i}" aria-label="${L.length ? 'Фото стены' : 'Снять стену'}">${I.cam}${L.length ? `<span class="cnt" style="position:absolute;margin:-22px 0 0 26px;padding:1px 6px">${L.length}</span>` : ''}</button>`)(picSort(p).filter(x => x.room === r.id && x.wall === i))}</div><div class="scx"><canvas data-w="${i}"></canvas></div></div>`).join('') : `<div class="card empty"><b>На стенах этой комнаты пусто</b><span class="sm">Поставьте розетки и выключатели на плане.</span></div>`}
  <p class="demo">Вид изнутри комнаты. Внизу расстояния от левого угла, слева высоты от чистого пола. Нажмите на точку, чтобы изменить её на плане. Буквы углов показаны на плане комнаты сверху.${bare.length && full.length ? ` Пустые стены не показаны: ${bare.map(i => Geo.wallName(r.pts, i)).join(', ')}.` : ''}</p>`;
  paint(() => { { const x = $('#erm'), b = $('#erm .on'); if (x && b) x.scrollLeft = b.offsetLeft - (x.clientWidth - b.offsetWidth) / 2; } elevMap(p, r, c, full); $$('canvas[data-w]').forEach(cv => { const i = +cv.dataset.w, w = mn.clientWidth - 24, Z = elevSize(p, r, i, w); cv.style.cssText = `display:block;width:${Z.w}px;height:${Z.h}px`; const [g] = setupCanvas(cv, Z.w, Z.h), hit = drawElev(g, Z.w, p, r, i, c, pal(), { Z }); cv.onclick = e => { const b = cv.getBoundingClientRect(), h = hit.map(h => [hyp(h.x - e.clientX + b.left, h.y - e.clientY + b.top), h]).sort((a, b) => a[0] - b[0])[0]; if (h && h[0] < 34) go({ t: 'plan', id: p.id, sel: { pt: h[1].pt.id } }); }; }); });
};
A.elPics = b => go({ t: 'photo', id: cur().id, k: b.dataset.k });
A.ermk = b => { cur().k = b.dataset.k; const x = $('#erm').scrollLeft; render(); $('#erm').scrollLeft = x; };
/** План одной комнаты с буквами углов; нажатие на стену ведёт к её развёртке. */
function elevMap(p, r, c, full) {
  const cv = $('#emap'); if (!cv) return; const [g, w, h] = setupCanvas(cv), L = pal(), one = { ...p, rooms: [r], pts: p.pts.filter(t => t.room === r.id), opens: p.opens }, V = fitView(one, r.f, w, h, 30); g.fillStyle = L.bg; g.fillRect(0, 0, w, h);
  drawRooms(g, one, r.f, V, L); for (const t of one.pts) if (ptCat(t) === 'mark') drawMark(g, p, t, V, L); drawOpens(g, { ...p, rooms: [r] }, r.f, V, L); const k = clamp(V.s / 60, .5, .9); for (const e of layoutPts(one, r.f, V, k)) drawSym(g, e.pt.type, Obj.posts(e.pt), e.X, e.Y, e.ang, k, L.c(ptCat(e.pt)), L, { off: e.off / k, len: e.pt.len || PT[e.pt.type].len, rot: e.pt.rot, s: V.s });
  drawLetters(g, r, V, 13, L.sel, L.bg, -1.15); cv.onclick = e => { const b = cv.getBoundingClientRect(), n = Geo.nearWall(r.pts, toM(V, P(e.clientX - b.left, e.clientY - b.top))); if (n && full.includes(n.i)) $('#ew' + n.i)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
