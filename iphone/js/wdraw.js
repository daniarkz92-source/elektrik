'use strict';
// Рисунок щита с проводами. Всё меряется в миллиметрах: модуль 18 мм, прибор 85 мм в высоту.
// Один и тот же код рисует экран и лист PDF.

const WMM = 18;
const WDIA = { 1.5: 2.7, 2.5: 3.1, 4: 3.5, 6: 3.9, 10: 4.4, 16: 4.7, 25: 4.9 }; // толщина провода с изоляцией на рисунке, мм
const WNSH = { 1.5: '#2A2F36', 2.5: '#2C6FC0', 4: '#8C959E', 6: '#E8C21A', 10: '#C9362B', 16: '#2C6FC0', 25: '#E8C21A' }; // цвет наконечника НШВИ по сечению
const wDia = s => WDIA[s] || 4.4;
/** Границы рисунка в модулях: щит с полями и вводной кабель сверху. */
const wBox = W => ({ x0: W.x0 - .75, y0: -1.75, x1: W.x1 + .75, y1: W.H + .45 });
/** Масштаб и сдвиг, чтобы щит вошёл по ширине w точек. */
const wFit = (W, w, pad = 0) => { const b = wBox(W), s = (w - 2 * pad) / ((b.x1 - b.x0) * WMM); return { s, ox: pad - b.x0 * WMM * s, oy: pad - b.y0 * WMM * s, w, h: (b.y1 - b.y0) * WMM * s + 2 * pad }; };

/** Линия со скруглёнными углами по точкам в модулях. */
function wLine(g, q, r = 5) { const c = q.map(a => P(a.x * WMM, a.y * WMM)); g.beginPath(); g.moveTo(c[0].x, c[0].y); for (let i = 1; i < c.length - 1; i++) { const a = c[i - 1], b = c[i], n = c[i + 1]; g.arcTo(b.x, b.y, n.x, n.y, Math.min(r, hyp(b.x - a.x, b.y - a.y) / 2, hyp(n.x - b.x, n.y - b.y) / 2)); } const e = c[c.length - 1]; g.lineTo(e.x, e.y); }
/** Провод: тёмный край, изоляция, блик. */
function wWire(g, q, c, dia, o = {}) {
  const col = schCol(c, false), go = (w, s, dash) => { g.lineWidth = w; g.strokeStyle = s; if (dash) g.setLineDash(dash); g.stroke(); g.setLineDash([]); }; g.lineCap = 'butt'; g.lineJoin = 'round'; wLine(g, q);
  go(dia + 1.5, o.dk ? 'rgba(4,8,12,.9)' : 'rgba(255,255,255,.85)'); go(dia + .5, o.dk && c === 'L2' ? 'rgba(190,202,214,.75)' : 'rgba(12,18,26,.55)'); go(dia, col); if (c === 'E') go(dia, '#F2D21F', [dia * 1.5, dia * 1.5]); if (!o.flat) { g.save(); g.translate(-dia * .2, -dia * .2); wLine(g, q); go(dia * .24, 'rgba(255,255,255,.42)'); g.restore(); }
}
/** Наконечник у зажима (x, y в мм): dir 1 — провод входит сверху вниз. */
function wTip(g, x, y, dir, s, dia, cab) {
  if (cab) { g.fillStyle = '#C98A4B'; g.fillRect(x - dia * .26, dir > 0 ? y - 3 : y, dia * .52, 3); return; }
  const a = dia + 1.5, h = 6.2; g.fillStyle = '#C9CFD5'; g.fillRect(x - dia * .3, dir > 0 ? y - 2.4 : y, dia * .6, 2.4); g.beginPath(); const y1 = y - dir * 2.2, y2 = y - dir * (2.2 + h); g.moveTo(x - dia * .38, y1); g.lineTo(x + dia * .38, y1); g.lineTo(x + a / 2, y1 - dir * 2.2); g.lineTo(x + a / 2, y2); g.lineTo(x - a / 2, y2); g.lineTo(x - a / 2, y1 - dir * 2.2); g.closePath(); g.fillStyle = WNSH[s] || '#C9362B'; g.fill(); g.strokeStyle = 'rgba(10,16,24,.5)'; g.lineWidth = .4; g.stroke();
}
/** Тень под прибором: две полупрозрачные подложки, без размытия, чтобы щит двигался под пальцем быстро. */
const wShade = (g, x, y, w, h, r, d = 1) => { g.fillStyle = 'rgba(8,14,22,.13)'; rr(g, x - .5 * d, y + .6 * d, w + d, h + 1.2 * d, r + .6 * d); g.fill(); g.fillStyle = 'rgba(8,14,22,.17)'; rr(g, x, y + .4 * d, w, h + .5 * d, r); g.fill(); };
/** Винт зажима. */
function wScrew(g, x, y, r = 4.3, col = '#D9DEE3') { g.fillStyle = '#7E8891'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r * .8, 0, 7); g.fill(); const a = (x * 7.3 + y * 3.1) % 3.14, d = r * .58; g.strokeStyle = '#59626B'; g.lineWidth = r * .24; g.beginPath(); for (const t of [a, a + 1.571]) { g.moveTo(x - Math.cos(t) * d, y - Math.sin(t) * d); g.lineTo(x + Math.cos(t) * d, y + Math.sin(t) * d); } g.stroke(); }

/** Прибор на рейке; начало координат в его левом верхнем углу. on — включён, hot — есть питание. */
function wDev(g, W, d, o) {
  const m = d.m, w = d.w * WMM, H = WRH * WMM, cx = w / 2, on = !o.off.has(d.id), T = (s, x, y, z, c = '#1D242C', wt = 800, a = 'center') => txt(g, s, x, y, z, c, { w: wt, a }), grey = ['relay', 'spd', 'meter', 'mst', 'km', 'time', 'imp'].includes(m.k), pn = Math.round(d.w);
  wShade(g, .3, 0, w - .6, H, 1.6, 1.6); g.fillStyle = grey ? '#D5DBE0' : '#E4E8EC'; rr(g, .3, 0, w - .6, H, 1.6); g.fill();
  g.strokeStyle = 'rgba(20,30,42,.32)'; g.lineWidth = .5; rr(g, .3, 0, w - .6, H, 1.6); g.stroke();
  for (let i = 1; i < pn; i++) if (!['meter', 'time'].includes(m.k)) { g.fillStyle = 'rgba(20,30,42,.16)'; g.fillRect(i * WMM - .25, 1, .5, 18); g.fillRect(i * WMM - .25, H - 19, .5, 18); }
  g.fillStyle = grey ? '#EDF0F2' : '#FFFFFF'; rr(g, .3, 19, w - .6, H - 38, 1.4); g.fill(); g.fillStyle = 'rgba(20,30,42,.22)'; g.fillRect(.3, 19, w - .6, .6); g.fillRect(.3, H - 19.6, w - .6, .6);
  // зажимы
  if (m.k === 'meter') { g.fillStyle = '#23292F'; rr(g, 2, H - 21, w - 4, 20, 1.6); g.fill(); }
  for (const [n, [x, s]] of Object.entries(d.t)) { const X = x * WMM, r = d.w === 1 && ['imp', 'km', 'mst'].includes(m.k) ? 2.9 : 4.2; g.fillStyle = '#2A3138'; g.fillRect(X - r * .7, s ? H - 3 : 0, r * 1.4, 3); wScrew(g, X, s ? H - 10 : 10, r); if (o.s > 1.9) { const t = wLab(d, n); if (t) T(t, X + (r > 3 ? 5.6 : 0), s ? H - (r > 3 ? 14.6 : 15.2) : (r > 3 ? 14.8 : 15.4), 2.7, m.k === 'meter' ? '#E9EDF0' : '#4A545D'); } }
  const slot = (x, W_, col, h = 17, y = 36) => { g.fillStyle = '#39424C'; rr(g, x - W_ / 2 - 1, y - 1, W_ + 2, h + 2, 1.4); g.fill(); const ly = on ? y : y + h * .48, lh = h * .52; g.fillStyle = on ? col : '#AAB4BE'; rr(g, x - W_ / 2, ly, W_, lh, 1); g.fill(); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x - W_ / 2 + 1, ly + 1, W_ - 2, 1.1); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - W_ / 2 + 1, ly + lh - 2, W_ - 2, 1); T(on ? 'I' : 'O', x, ly + lh / 2 + .2, 4.4, on ? '#fff' : '#2B323B'); g.fillStyle = on ? '#D1382E' : '#2E9E57'; g.fillRect(x - W_ / 2, on ? y + h - 2.6 : y + .6, W_, 2); };
  const badge = (s, col, fg = '#fff', y = 60.4) => { g.font = `800 5.6px ${FONT}`; const W_ = clamp(g.measureText(s).width + 5, 9, w - 2.4); g.fillStyle = col; rr(g, cx - W_ / 2, y - 3.9, W_, 7.8, 2.4); g.fill(); T(s, cx, y + .3, Math.min(5.6, (w - 5) / Math.max(1, s.length) * 1.7), fg); }, G_ = m.g || m.of, gc = G_ ? CAT[grpCat(G_)].c : '#4A545D', lcd = (x, y, W_, h) => { g.fillStyle = o.hot(d) ? '#CFE0C0' : '#A9B3A4'; rr(g, x, y, W_, h, 1.2); g.fill(); g.strokeStyle = '#6D7780'; g.lineWidth = .5; g.stroke(); };
  if (m.k === 'br' || m.k === 'cbr') { T(m.t, cx, 26.4, d.w > 1 ? 6.4 : 6.1); if (o.s > 1.9) { g.strokeStyle = '#6D7780'; g.lineWidth = .35; g.strokeRect(cx - 4.3, 29.9, 8.6, 3.6); T('6000', cx, 31.9, 2.7, '#4A545D'); } for (let i = 0; i < pn; i++) slot((i + .5) * WMM, 9, '#20262D'); if (pn > 1) { g.fillStyle = '#20262D'; g.fillRect(WMM / 2, on ? 38 : 47.6, w - WMM, 2.4); } badge(G_ ? String(G_.no) : tr`Упр.`, gc); }
  else if (m.k === 'main') { T(m.t, cx, 26.2, 7); if (o.s > 1.9) T(tr`ВВОД`, cx, 31.8, 2.9, '#4A545D'); for (let i = 0; i < pn; i++) slot((i + .5) * WMM, 9, '#C0392B'); g.fillStyle = on ? '#C0392B' : '#AAB4BE'; g.fillRect(WMM / 2, on ? 38 : 47.6, w - WMM, 2.6); badge(tr`Ввод`, '#C0392B'); }
  else if (['rcd', 'fire', 'rcbo'].includes(m.k)) {
    const f = m.k === 'fire'; T(m.k === 'rcbo' ? m.t : tr`${m.in} А`, cx - (o.s > 1.9 ? 8 : 0), 26.4, 6); if (o.s > 1.9) T(tr`${m.ma || 30} мА`, cx + 9, 26.6, 4.2, '#4A545D'); else T(tr`${m.ma || 30} мА`, cx, 32, 4.4, '#4A545D'); slot(11.5, 11, f ? '#C0392B' : '#2F6FB0'); const bx = w - 11; g.fillStyle = '#39424C'; rr(g, bx - 4.8, 40, 9.6, 9.6, 1.6); g.fill(); g.fillStyle = '#F0B429'; rr(g, bx - 4, 40.8, 8, 8, 1.3); g.fill(); T('T', bx, 45, 5, '#20262D'); if (o.s > 1.9) T(tr`тест`, bx, 52.6, 2.7, '#4A545D', 700); badge(m.k === 'rcbo' ? String(G_.no) : f ? tr`Пожар` : tr`УЗО ${m.no}`, m.k === 'rcbo' ? gc : f ? '#C0392B' : '#2F6FB0');
  } else if (m.k === 'meter') {
    const h = o.hot(d); T(m.t, 8, 25, 3.6, '#4A545D', 700, 'left'); lcd(8, 28.5, w - 16, 19); if (h) { T('004821,7', w - 27, 38.3, 10.5, '#1D2A1C', 800, 'right'); T(tr`кВт·ч`, w - 11, 34, 4.4, '#1D2A1C', 700, 'right'); T(tr`${W.ph3 ? '380' : '220'} В`, w - 11, 42.6, 4.4, '#1D2A1C', 700, 'right'); } g.fillStyle = h ? '#E2382C' : '#8E979F'; g.beginPath(); g.arc(12, 54.6, 1.5, 0, 7); g.fill(); T(tr`СЧЁТЧИК`, cx, 55, 4.4, '#4A545D'); g.fillStyle = '#AEB7BF'; g.beginPath(); g.arc(w - 13, 54.6, 3, 0, 7); g.fill();
  } else if (m.k === 'relay') { const h = o.hot(d); g.fillStyle = '#11161B'; rr(g, 4, 24, w - 8, 15, 1.6); g.fill(); if (h) T(o.volt ? o.volt(d) : '224', cx, 32, 11, '#FF5B3A'); T(m.phase ? `${tr`РН`} ${m.phase}` : tr`Реле`, cx, 46, 5, '#1D242C'); T(tr`${m.in || 63} А`, cx, 52, 4.2, '#4A545D', 700); for (const [x, c] of [[-6, h && on ? '#2E9E57' : '#AEB7BF'], [6, h && !on ? '#E2382C' : '#AEB7BF']]) { g.fillStyle = c; g.beginPath(); g.arc(cx + x, 59.4, 1.7, 0, 7); g.fill(); } }
  else if (m.k === 'spd') { for (let i = 0; i < pn; i++) { const x = (i + .5) * WMM; g.fillStyle = '#C0392B'; rr(g, x - 7, 23, 14, 30, 1.6); g.fill(); g.fillStyle = '#59C98A'; rr(g, x - 3, 27, 6, 4.4, .8); g.fill(); T(i === pn - 1 ? 'N' : W.ph3 ? 'L' + (i + 1) : 'L', x, 41, 5.4, '#fff'); } T(tr`УЗИП`, cx, 60, 5.2, '#1D242C'); }
  else if (m.k === 'mst' || m.k === 'km') { const h = o.hot(d); T(m.k === 'mst' ? tr`КМ` : tr`КМ`, cx, 25.6, 5.6); if (d.w > 1) T(m.t, cx, 32, 4.2, '#4A545D', 700); const W_ = Math.min(w - 8, 22); g.fillStyle = '#20262D'; rr(g, cx - W_ / 2, 37, W_, 13, 1.4); g.fill(); g.fillStyle = h ? '#D1382E' : '#59636D'; g.fillRect(cx - W_ / 2 + 1.6, h ? 39 : 43.4, W_ - 3.2, 4.8); badge(m.k === 'mst' ? tr`Всё выкл.` : String(G_.no), m.k === 'mst' ? '#4A545D' : gc); }
  else if (m.k === 'time') { const h = o.hot(d); lcd(4, 23.5, w - 8, 13); if (h) T(o.clock || '18:30', cx, 30.4, 8.4, '#1D2A1C'); for (let i = 0; i < 4; i++) { g.fillStyle = '#AEB7BF'; g.beginPath(); g.arc(w * (.2 + i * .2), 42.6, 1.9, 0, 7); g.fill(); } T(tr`РЕЛЕ ВРЕМЕНИ`, cx, 49.6, 3.3, '#4A545D', 700); badge(String(G_.no), gc); }
  else if (m.k === 'imp') { g.strokeStyle = '#20262D'; g.lineWidth = .9; g.beginPath(); g.moveTo(cx - 5, 27); g.lineTo(cx - 2, 27); g.lineTo(cx - 2, 22.6); g.lineTo(cx + 2, 22.6); g.lineTo(cx + 2, 27); g.lineTo(cx + 5, 27); g.stroke(); const im = o.imp ? o.imp(d) : false; g.fillStyle = '#39424C'; rr(g, cx - 5, 35, 10, 18, 1.4); g.fill(); g.fillStyle = im ? '#2E9E57' : '#AAB4BE'; rr(g, cx - 4, im ? 36 : 43.6, 8, 8.4, 1); g.fill(); T('16', cx, 31.4, 3.6, '#4A545D', 700); badge(String(G_.no), gc); }
  if (W.ph3 && m.phase && m.k !== 'relay' && m.k !== 'spd') m.phase.split('').forEach((f, i, l) => { g.fillStyle = PHC[f]; rr(g, cx - l.length * 2.4 + i * 4.8, 20.4, 4, 1.9, .5); g.fill(); });
  if (o.sel && o.sel === d.id) { g.strokeStyle = '#E0701F'; g.lineWidth = 1.6; rr(g, .3, 0, w - .6, H, 1.8); g.stroke(); }
}
/** Подпись зажима. */
const wLab = (d, n) => { const k = d.k, i = +n[1]; if (k === 'meter') return String(Object.keys(d.t).indexOf(n) + 1); if (n === 'iN' || n === 'oN') return 'N'; if (n === 'PE') return 'PE'; if (n[0] === 'A') return n; if (k === 'time') return { i0: 'L', c: 'COM', o: 'NO' }[n] || ''; if (k === 'relay') return n === 'i0' ? 'L' : 'L′'; if (k === 'spd') return d.f.length > 1 ? 'L' + (i + 1) : 'L'; return String(i * 2 + (n[0] === 'i' ? 1 : 2)); };

/** Весь щит. V: { s точек в мм, ox, oy }. o: pal, off (выключенные приборы), hot(d), seen (показанные провода), sel, nocards. */
function drawWired(g, W, V, o = {}) {
  const X = v => v * WMM, c_ = o.clip, vis = (x0, y0, x1, y1) => !c_ || x1 > c_.x0 && x0 < c_.x1 && y1 > c_.y0 && y0 < c_.y1, dk = !!(o.pal && o.pal.dark), ink = dk ? '#ECEFF2' : '#1A212A', mut = dk ? '#98A2AD' : '#5E6975', T = (s, x, y, z, c = ink, a = 'center', w = 700) => txt(g, s, x, y, z, c, { a, w }), q = { off: new Set(), hot: () => true, ...o, s: o.det || V.s, dk }, R = W.rows.length;
  g.save(); g.translate(V.ox, V.oy); g.scale(V.s, V.s);
  // корпус: рамка, монтажная панель, винты по углам
  const bx = X(W.x0 - .3), bw = X(W.x1 - W.x0 + .6), bh = X(W.H + .3); wShade(g, bx, 0, bw, bh, 7, 4); g.fillStyle = dk ? '#39434D' : '#F4F6F8'; rr(g, bx, 0, bw, bh, 7); g.fill(); g.strokeStyle = dk ? '#556270' : '#B9C3CC'; g.lineWidth = 1; rr(g, bx, 0, bw, bh, 7); g.stroke();
  g.fillStyle = dk ? '#1C2228' : '#E3E8EC'; rr(g, bx + 5, 5, bw - 10, bh - 10, 4); g.fill(); g.strokeStyle = dk ? '#0E1216' : '#CBD3DA'; g.lineWidth = .7; g.stroke();
  // рейки
  W.rows.forEach((row, r) => { const y = X(W.Y.row[r]) + X(WRH) / 2 - 17.5, x = X(-.35), w = X(W.rail + .7), gr = g.createLinearGradient(0, y, 0, y + 35); [[0, '#8D979F'], [.1, '#E6EAED'], [.24, '#B4BDC4'], [.5, '#CFD6DB'], [.76, '#AAB4BC'], [.9, '#E0E5E9'], [1, '#7F8A93']].forEach(([a, c]) => gr.addColorStop(a, c)); g.fillStyle = gr; rr(g, x, y, w, 35, .8); g.fill(); g.fillStyle = dk ? 'rgba(10,14,18,.5)' : 'rgba(30,42,54,.28)'; for (let i = 0; X(-.35) + 8 + i * 25 < x + w - 14; i++) { rr(g, x + 7 + i * 25, y + 14.6, 15, 5.8, 2.9); g.fill(); } });
  W.rows.forEach((row, r) => { const n = Math.floor(W.rail - W.used[r] + .001); if (n >= 5) T(tr`Запас, ${cnt(n, tr`модуль`, 'модуля', 'модулей')}`, X((W.used[r] + W.rail) / 2), X(W.Y.row[r] + WRH / 2) + 23, 5, mut); });
  // шины
  for (const b of W.bars) { const n = b.k === 'N', y = X(n ? W.Y.n[b.r] : W.Y.pe[b.r]), x = X(b.x0), w = X(b.x1 - b.x0); wShade(g, x, y, w, 8, 1.4); g.fillStyle = n ? '#2468BE' : '#2E9E57'; rr(g, x, y, w, 8, 1.4); g.fill(); if (!n) { g.save(); rr(g, x, y, w, 8, 1.4); g.clip(); g.fillStyle = '#F0CC1E'; for (let i = -8; i < w + 8; i += 10) { g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i + 5, y); g.lineTo(x + i + 1, y + 8); g.lineTo(x + i - 4, y + 8); g.closePath(); g.fill(); } g.restore(); } g.fillStyle = '#C9A24A'; g.fillRect(x + 1.6, y + 2.2, w - 3.2, 3.6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 1.6, y + 2.2, w - 3.2, .8); b.y = y; }
  // кросс-модуль
  if (W.X) { const x0 = X(W.X.x0), x1 = X(W.X.x1), n = W.X.bars.length, y0 = 3.2, h = n * 7.92 + 3; wShade(g, x0, y0, x1 - x0, h, 2, 1.4); g.fillStyle = '#2A3138'; rr(g, x0, y0, x1 - x0, h, 2); g.fill(); W.X.bars.forEach((f, i) => { const y = X(.4 + i * .44); g.fillStyle = '#C9A24A'; g.fillRect(x0 + 8.6, y - 2.1, x1 - x0 - 10.2, 4.2); T(W.ph3 && f[0] === 'L' ? 'L' + (f[1] || 1) : f, x0 + 4.6, y + .2, 4, '#fff', 'center', 800); for (let k = 0; k < 7; k++) wScrew(g, X(W.X.hole(f, k)), y, 1.75, '#EFE3BE'); }); }
  // приборы
  for (const d of W.dev) if (vis(d.x, W.Y.row[d.r], d.x + d.w, W.Y.row[d.r] + WRH)) { g.save(); g.translate(X(d.x), X(W.Y.row[d.r])); wDev(g, W, d, q); g.restore(); }
  // провода: сначала земля и ноль, потом фазы; у концов наконечники
  const dead = o.dead || (() => false), show = w => (!o.seen || o.seen.has(w)) && vis(w.b0, w.b1, w.b2, w.b3), pale = dk ? .3 : .34; for (const w of W.wires) if (w.b0 == null) { const xs = w.path.map(a => a.x), ys = w.path.map(a => a.y); w.b0 = Math.min(...xs) - .3; w.b1 = Math.min(...ys) - .3; w.b2 = Math.max(...xs) + .3; w.b3 = Math.max(...ys) + .3; } const ord = W.wires.filter(show).slice().sort((a, b) => 'ENL'.indexOf(a.c[0]) - 'ENL'.indexOf(b.c[0]));
  for (const w of ord) { g.globalAlpha = dead(w) ? pale : 1; wWire(g, w.path, w.c, wDia(w.s), { dk, flat: V.s < 1 }); } g.globalAlpha = 1;
  for (const w of ord) for (const [e, a, b] of [[w.ea, w.path[0], w.path[1]], [w.eb, w.path[w.path.length - 1], w.path[w.path.length - 2]]]) if (['dev', 'N', 'X'].includes(e.k)) { const dir = Math.sign(a.y - b.y) || 1; if (e.k === 'dev') wTip(g, X(a.x), X(a.y) - dir * .4, dir, w.s, wDia(w.s), w.cab); else if (e.k === 'N') wScrew(g, X(a.x), X(a.y), 2.3, '#F4E7BE'); }
  // гребёнки
  for (const k of W.combs) if (!o.seen || W.wires.some(w => o.seen.has(w) && (w.eb.o === k || w.ea.o === k))) { const n = k.f.length, x0 = X(k.x0), x1 = X(k.x1), y = X(W.Y.row[k.r] - .36) - n * 1.8; for (const d of k.d) for (const f of k.f) { const [dx] = d.t[k.t(f)]; g.fillStyle = '#B9803F'; g.fillRect(X(d.x + dx) - 1.7, y + 3, 3.4, X(W.Y.row[k.r]) + 4 - y - 3); } wShade(g, x0, y - 1.4, x1 - x0, n * 3.6 + 2.8, 1.4, .8); g.fillStyle = '#F1EEE4'; rr(g, x0, y - 1.4, x1 - x0, n * 3.6 + 2.8, 1.4); g.fill(); g.strokeStyle = '#A9A28C'; g.lineWidth = .4; g.stroke(); k.f.forEach((f, i) => { g.fillStyle = schCol(f, false); g.fillRect(x0 + 1.6, y + i * 3.6 + .5, x1 - x0 - 3.2, 2.4); }); }
  // линии: жилы кабеля, оболочка и карточка
  for (const c of W.cards) if ((!o.seen || o.seen.has(c)) && vis(c.x0 - 1, W.Y.row[c.r], c.x1 + 1, W.Y.card[c.r] + W.CH + .5)) {
    for (const k of c.con) if (k.y0 != null) { g.globalAlpha = dead(k, c) ? pale : 1; const f = c.g && c.g.n === 3 && k.c[0] === 'L' ? 'L' : k.c, dia = wDia(c.g ? c.g.s : 1.5); wWire(g, [P(k.x, k.y0), P(k.x, k.y1)], f, dia, { dk }); if (k.n === 'PE' || !k.v) wScrew(g, X(k.x), X(k.y0), 2.3, '#F4E7BE'); else wTip(g, X(k.x), X(k.y0) + .4, -1, 0, dia, true); } g.globalAlpha = 1;
    wCard(g, W, c, q, T, X, dk);
  }
  if (o.tags) wTags(g, W, ord, T, X);
  // вводной кабель
  { const xs = W.wires.filter(w => w.cab && /^in\./.test(w.a)).map(w => w.path[0].x), a = X(Math.min(...xs)), b = X(Math.max(...xs)), m = (a + b) / 2; if (xs.length && (!o.seen || W.wires.some(w => o.seen.has(w)))) { g.fillStyle = dk ? '#C9D1D8' : '#59636D'; rr(g, m - 7, -21, 14, 15, 3); g.fill(); for (const w of W.wires) if (w.cab && /^in\./.test(w.a)) { const p = w.path[0]; wWire(g, [P(m / WMM + (p.x - m / WMM) * .12, -.6), P(p.x, -.15), P(p.x, p.y + .05)], w.c, wDia(w.s), { dk }); } T(tr`Ввод ${W.ph3 ? '380' : '220'} В, ${cabTxt(W.ph3 ? 5 : 3, W.inS)}`, m + 12, -15, 5.6, ink, 'left', 800); } }
  g.restore();
}
/** Номера проводов для листа мастера: метка на самом длинном прямом участке, метки не налезают друг на друга. */
function wTags(g, W, ord, T, X) {
  const busy = []; for (const w of ord) {
    const S = w.path.slice(1).map((b, i) => [w.path[i], b]).sort((p, q) => hyp(q[0].x - q[1].x, q[0].y - q[1].y) - hyp(p[0].x - p[1].x, p[0].y - p[1].y)).slice(0, 4), s = String(w.no), hw = .13 + s.length * .09, hh = .16; let at = null;
    for (const [a, b] of S) { const l = hyp(a.x - b.x, a.y - b.y); if (at || l < .7) continue; for (const t of [.5, .42, .58, .34, .66, .26, .74, .18, .82]) { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; if (busy.every(q => Math.abs(q[0] - x) > hw + q[2] + .03 || Math.abs(q[1] - y) > hh * 2 + .03)) { at = [x, y]; break; } } }
    if (!at) { const [a, b] = S[0]; at = [(a.x + b.x) / 2, (a.y + b.y) / 2]; } busy.push([at[0], at[1], hw]); const x = X(at[0]), y = X(at[1]); g.fillStyle = '#fff'; rr(g, x - X(hw), y - X(hh), X(hw) * 2, X(hh) * 2, 1.4); g.fill(); g.strokeStyle = schCol(w.c, false); g.lineWidth = .6; g.stroke(); T(s, x, y + .2, 4.2, '#1A212A', 'center', 800);
  }
}
/** Карточка линии: номер, название, автомат и кабель. Выключенная линия серая. */
function wCard(g, W, c, o, T, X, dk) {
  const y = X(W.Y.card[c.r]), x = X(c.x0) + 1, w = X(c.x1 - c.x0) - 2, h = X(W.CH), off = o.lit && !o.lit(c), col = off ? '#98A2AC' : c.door ? '#5E6975' : CAT[grpCat(c.g)].c, xs = c.con.map(k => X(k.x)), a = Math.max(x + 1, Math.min(...xs) - 3), b = Math.min(x + w - 1, Math.max(...xs) + 3), ink = off ? '#7C8791' : '#1D242C', wide = w > 40;
  g.fillStyle = dk ? '#DDE3E8' : '#59636D'; rr(g, a, y - 5.6, b - a, 8, 2.4); g.fill();
  wShade(g, x, y, w, h, 2.4, 1.2); g.fillStyle = '#FFFFFF'; rr(g, x, y, w, h, 2.4); g.fill(); g.save(); rr(g, x, y, w, h, 2.4); g.clip(); g.fillStyle = col; g.fillRect(x, y, w, 12); g.restore(); g.strokeStyle = col; g.lineWidth = o.sel === c.id ? 2.4 : .7; rr(g, x, y, w, h, 2.4); g.stroke();
  T(c.door ? tr`Дверь` : String(c.g.no), x + w / 2, y + 6.3, c.door ? 5.4 : 8, '#fff', 'center', 800); const name = c.door ? tr`Кнопка «Всё выключить»` : c.g.t, bot = c.door ? 2 : 15, z = wide ? 5.4 : 4.8;
  if (wide) { const lines = wWrap(g, name, w - 6, z, 5); lines.forEach((s, i) => T(s, x + w / 2, y + 12 + (h - 12 - bot) / 2 + (i - (lines.length - 1) / 2) * z * 1.25, z, ink, 'center', 700)); }
  else { const lines = wWrap(g, name, h - 12 - bot - 4, z, Math.max(1, Math.floor((w - 1) / (z * 1.1)))); g.save(); g.translate(x + w / 2, y + h - bot - 1.5); g.rotate(-Math.PI / 2); lines.forEach((s, i) => T(s, 0, (i - (lines.length - 1) / 2) * z * 1.12, z, ink, 'left', 700)); g.restore(); }
  if (!c.door) { g.fillStyle = '#EDF0F3'; g.fillRect(x + .8, y + h - bot + 1.4, w - 1.6, bot - 2.4); T(`${c.g.ch}${c.g.in}`, x + w / 2, y + h - 9.6, 4.8, ink, 'center', 800); T(cabTxt(c.g.n, c.g.s), x + w / 2, y + h - 4.3, 3.9, off ? '#7C8791' : '#4A545D', 'center', 700); }
}
/** Разбить название на строки не длиннее max; лишнее обрезать. */
function wWrap(g, s, max, z, n) { g.font = `700 ${z}px ${FONT}`; const fit = t => g.measureText(t).width <= max, L = []; for (const w of s.split(' ')) { const l = L[L.length - 1]; if (l != null && fit(l + ' ' + w)) L[L.length - 1] = l + ' ' + w; else L.push(w); } const out = L.slice(0, n); if (L.length > n) { let l = out[n - 1] + '…'; while (l.length > 2 && !fit(l)) l = l.slice(0, -2) + '…'; out[n - 1] = l; } return out.map(l => { while (l.length > 2 && !fit(l)) l = l.slice(0, -2) + '…'; return l; }); }
