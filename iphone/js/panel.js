'use strict';
// Щит: вид спереди с настоящими модулями на рейке и однолинейная схема.

const PHC = { A: '#E3B505', B: '#2E9E57', C: '#D1382E' }; // цвета фаз: жёлтая, зелёная, красная
const modName = x => x.g ? tr`Гр. ${x.g.no}. ${x.g.t}` : x.name;
// Короткая подпись под прибором
const MODSH = { main: () => tr`Ввод`, meter: () => tr`Счётчик`, rcd: m => tr`УЗО ${m.no}`, fire: () => tr`Пожар`, relay: m => m.phase ? `${tr`РН`} ` + m.phase : tr`Реле`, cbr: () => tr`Упр.`, mst: () => tr`Всё выкл.` };

/** Размер картинки щита под ширину w. */
function panelSize(P_, w) { const pad = 16, mw = Math.max(w < 420 && P_.perRow > 18 ? 19 : 12, Math.min(34, (w - 2 * pad - 12) / P_.perRow)), mh = clamp(mw * 3.5, 74, 104), rh = mh + 34; return { pad, mw, mh, rh, w: Math.max(w, mw * P_.perRow + 2 * pad + 12), h: rh * P_.rows.length + 2 * pad + 6 }; }

/** Вид щита спереди. Возвращает места модулей для нажатий: [{ x, y, w, h, m }]. */
function drawPanelFront(g, w, P_, pal, o = {}) {
  const Z = panelSize(P_, w), { pad, mw, mh, rh } = Z, hit = [], dk = pal.dark, W = Z.w;
  g.fillStyle = dk ? '#242A31' : '#DDE2E7'; rr(g, 1, 1, W - 2, Z.h - 2, 16); g.fill(); g.fillStyle = dk ? '#1B2026' : '#F6F8F9'; rr(g, 7, 7, W - 14, Z.h - 14, 11); g.fill();
  P_.rows.forEach((row, ri) => {
    const y = pad + ri * rh + 6, x0 = (W - mw * P_.perRow) / 2;
    g.fillStyle = dk ? '#0E1216' : '#C9D0D6'; rr(g, x0 - 5, y - 4, mw * P_.perRow + 10, mh + 8, 6); g.fill(); // окно в пластроне
    g.fillStyle = dk ? '#3A434C' : '#AEB7BF'; g.fillRect(x0 - 5, y + mh * .36, mw * P_.perRow + 10, mh * .28); // DIN-рейка
    let i = 0; for (const m of row) { const X = x0 + i * mw, wd = m.mod * mw; drawModule(g, m, X + .6, y, wd - 1.2, mh, mw, o.sel && m.g && m.g.key === o.sel, P_.ph3); hit.push({ x: X, y: y - 4, w: wd, h: rh, m }); label(m, X + wd / 2, y + mh + 15, wd); i += m.mod; }
    for (; i < P_.perRow; i++) { const X = x0 + i * mw; g.fillStyle = dk ? '#20262D' : '#E7EBEE'; rr(g, X + .6, y + 1, mw - 1.2, mh - 2, 2); g.fill(); g.strokeStyle = dk ? '#2D353D' : '#D3D9DE'; g.lineWidth = 1; g.beginPath(); g.moveTo(X + mw * .3, y + 8); g.lineTo(X + mw * .3, y + mh - 8); g.moveTo(X + mw * .7, y + 8); g.lineTo(X + mw * .7, y + mh - 8); g.stroke(); }
  });
  function label(m, x, y, wd) {
    const G_ = m.g || m.of; if (G_) { const s = String(G_.no), r = Math.min(mw * .46, 11), z = clamp(mw * .46, 8.5, 12.5), col = pal.c(grpCat(G_)); rr(g, x - r, y - 8, 2 * r, 16, 5); if (m.of) { g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = col; g.fill(); } txt(g, s, x, y + .5, z, m.of ? col : dk ? '#14171B' : '#fff', { w: 800 }); }
    else { const s = MODSH[m.k] ? MODSH[m.k](m) : tr`УЗИП`, z = Math.min(11, wd / s.length * 1.55); txt(g, s, x, y + .5, z, pal.mut, { w: 800 }); }
  }
  return { hit, w: W, h: Z.h };
}
/** Один прибор на рейке. */
function drawModule(g, m, x, y, w, h, u, on, ph3) {
  const T = (s, X, Y, z, c = '#20262D', a = 'center', wt = 800) => txt(g, s, X, Y, z, c, { w: wt, a }), z = clamp(u * .4, 7, 12), cx = x + w / 2, poles = Math.max(1, Math.round(w / u));
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 2; g.shadowOffsetY = 1; g.fillStyle = ['relay', 'spd', 'meter', 'mst', 'km', 'time', 'imp'].includes(m.k) ? '#E3E7EA' : '#FBFCFD'; rr(g, x, y, w, h, 2.5); g.fill(); g.restore();
  g.fillStyle = 'rgba(30,40,50,.07)'; g.fillRect(x, y + h * .2, w, 1); g.fillRect(x, y + h * .8, w, 1);
  for (let i = 0; i < poles; i++) for (const Y of [y + h * .1, y + h * .9]) { const X = x + w * (i + .5) / poles; g.fillStyle = '#8E979F'; g.beginPath(); g.arc(X, Y, Math.min(u * .17, 4), 0, 7); g.fill(); g.strokeStyle = '#5E676F'; g.lineWidth = 1; g.beginPath(); g.moveTo(X - u * .1, Y); g.lineTo(X + u * .1, Y); g.stroke(); }
  const lever = (X, wd, col) => { const lh = h * .2, ly = y + h * .5; g.fillStyle = '#D4DADF'; rr(g, X - wd / 2 - 1.5, ly - 2, wd + 3, lh + 4, 2); g.fill(); g.fillStyle = col; rr(g, X - wd / 2, ly, wd, lh * .62, 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(X - wd / 2 + 1, ly + 1.5, wd - 2, 1.2); };
  if (m.k === 'meter') { // счётчик: окно с показаниями, индикатор и кнопка
    const X = x + w * .08, W = w * .84; g.fillStyle = '#FBFCFD'; rr(g, x + 2, y + h * .2, w - 4, h * .6, 4); g.fill(); g.fillStyle = '#C9D6C2'; rr(g, X, y + h * .27, W, h * .22, 3); g.fill(); g.strokeStyle = '#8E979F'; g.lineWidth = 1; g.stroke();
    T('004821,7', X + W * .44, y + h * .385, Math.min(h * .15, W * .13), '#1D2A1C'); T(tr`кВт·ч`, X + W * .87, y + h * .42, Math.min(h * .075, W * .07), '#1D2A1C'); T(m.t, cx, y + h * .58, z * .9, '#4A545D'); T(tr`СЧЁТЧИК`, cx, y + h * .7, z * .82, '#4A545D');
    g.fillStyle = '#D1382E'; g.beginPath(); g.arc(x + w * .14, y + h * .64, 2.4, 0, 7); g.fill(); g.fillStyle = '#AEB7BF'; g.beginPath(); g.arc(x + w * .86, y + h * .64, Math.min(5, u * .2), 0, 7); g.fill();
  } else if (m.k === 'mst' || m.k === 'km') { // контактор: окно с флажком «включён»
    const W = Math.min(w * .6, u * 1.3); T(tr`КМ`, cx, y + h * .28, z * 1.05, '#20262D'); g.fillStyle = '#20262D'; rr(g, cx - W / 2, y + h * .4, W, h * .16, 2); g.fill(); g.fillStyle = '#D1382E'; g.fillRect(cx - W / 2 + 2, y + h * .43, W - 4, h * .1); T(m.t, cx, y + h * .67, Math.min(z * .92, w / 3), '#4A545D');
  } else if (m.k === 'time') { // реле времени: часы и кнопки
    g.fillStyle = '#C9D6C2'; rr(g, x + w * .12, y + h * .26, w * .76, h * .24, 2); g.fill(); g.strokeStyle = '#8E979F'; g.lineWidth = 1; g.stroke(); T('18:30', cx, y + h * .385, Math.min(z * 1.2, w * .25), '#1D2A1C'); for (let i = 0; i < 4; i++) { g.fillStyle = '#AEB7BF'; g.beginPath(); g.arc(x + w * (.2 + i * .2), y + h * .59, Math.min(2.6, w * .05), 0, 7); g.fill(); } T(m.t, cx, y + h * .71, z * .85, '#4A545D');
  } else if (m.k === 'imp') { // импульсное реле: рычажок и знак импульса
    const q = Math.min(w * .24, 6), yy = y + h * .3; g.strokeStyle = '#20262D'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - q, yy + q * .6); g.lineTo(cx - q * .4, yy + q * .6); g.lineTo(cx - q * .4, yy - q * .6); g.lineTo(cx + q * .4, yy - q * .6); g.lineTo(cx + q * .4, yy + q * .6); g.lineTo(cx + q, yy + q * .6); g.stroke(); lever(cx, Math.min(u * .46, 12), '#2E9E57'); T('16', cx, y + h * .74, z * .8, '#4A545D');
  } else if (m.k === 'relay') { g.fillStyle = '#11161B'; rr(g, x + w * .14, y + h * .28, w * .72, h * .2, 2); g.fill(); T('224', cx, y + h * .385, Math.min(z * 1.15, w * .26), '#FF5B3A'); T(tr`63 А`, cx, y + h * .6, z * .85, '#4A545D'); g.fillStyle = '#2E9E57'; g.beginPath(); g.arc(cx, y + h * .71, 2, 0, 7); g.fill(); }
  else if (m.k === 'spd') { for (let i = 0; i < poles; i++) { const X = x + w * (i + .5) / poles; g.fillStyle = '#C0392B'; rr(g, X - u * .3, y + h * .26, u * .6, h * .44, 2); g.fill(); g.fillStyle = '#4CC27A'; g.fillRect(X - u * .13, y + h * .33, u * .26, h * .06); } T(tr`УЗИП`, cx, y + h * .75, z * .8, '#4A545D'); }
  else if (m.k === 'rcd' || m.k === 'fire' || m.k === 'rcbo') {
    T(m.k === 'rcbo' ? m.t : tr`${m.in} А`, cx, y + h * .27, z, '#20262D'); T(tr`${m.ma || 30} мА`, cx, y + h * .39, z * .82, '#4A545D');
    lever(x + w * .32, Math.min(u * .52, 14), m.k === 'fire' ? '#C0392B' : '#2F6FB0'); g.fillStyle = '#F0B429'; rr(g, x + w * .68 - 4, y + h * .53, 8, 8, 2); g.fill(); T('T', x + w * .68, y + h * .53 + 4.5, 6.5, '#20262D');
  } else { T(m.t, cx, y + h * .3, m.mod > 1 ? z * 1.1 : Math.min(z, w / 2.1), '#20262D'); for (let i = 0; i < poles; i++) lever(x + w * (i + .5) / poles, Math.min(u * .52, 14), m.k === 'main' ? '#C0392B' : '#20262D'); if (poles > 1) { g.fillStyle = m.k === 'main' ? '#C0392B' : '#20262D'; g.fillRect(x + w / poles / 2, y + h * .52, w - w / poles, 2.5); } }
  if (ph3 && m.phase && m.k !== 'relay') m.phase.split('').forEach((f, i, l) => { g.fillStyle = PHC[f]; g.fillRect(cx - l.length * 3 + i * 6, y + h * .165, 5, 2.6); });
  if (on) { g.strokeStyle = '#E0701F'; g.lineWidth = 2.5; rr(g, x, y, w, h, 3); g.stroke(); }
}

// ---------- однолинейная схема ----------
/** Высота схемы и список строк. */
function schemeRows(p, c) {
  const P_ = c.panel, R = [], ms = P_.items.find(x => x.k === 'mst'); for (const x of P_.items) { if (['main', 'meter', 'relay', 'spd', 'fire'].includes(x.k)) { if (x.k === 'relay' && x.phase && x.phase !== 'A') continue; R.push({ k: x.k, x, h: 40 }); } }
  const lines = on => {
    for (const x of P_.items) if (x.g && on(x.g) && (x.k === 'rcbo' || !x.g.rcd)) R.push({ k: 'g', x, lv: 0, h: 44 });
    for (const r of P_.rcds) if (on(r.list[0])) { R.push({ k: 'rcd', x: r, h: 38 }); r.list.forEach((g, i) => R.push({ k: 'g', x: P_.items.find(x => x.g === g && x.k === 'br'), lv: 1, h: 44, last: i === r.list.length - 1 })); }
  };
  if (ms) { lines(g => g.keep); R.push({ k: 'mst', x: ms, h: 46 }); lines(g => !g.keep); } else lines(() => true);
  return R;
}
function schemeSize(p, c) { return 44 + sum(schemeRows(p, c), r => r.h) + 10; }
function drawScheme(g, w, p, c, pal, o = {}) {
  const R = schemeRows(p, c), P_ = c.panel, X0 = 20, S1 = 52, ink = pal.ink, mut = pal.mut, z = o.z || 1, T = (s, x, y, size, col, a = 'left', wt = 700) => txt(g, s, x, y, size * z, col, { a, w: wt }), hit = [];
  const cutT = (s, max, size, wt = 700) => { g.font = `${wt} ${size * z}px ${FONT}`; if (g.measureText(s).width <= max) return s; while (s.length > 2 && g.measureText(s + '…').width > max) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  const L = (x1, y1, x2, y2, wd = 1.5, col = ink) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  /** Контакт автомата на горизонтальной линии: крестик и отведённый нож. */
  const sw = (x, y, rcd) => { L(x, y, x + 15, y - 7); L(x - 2.5, y - 2.5, x + 2.5, y + 2.5); L(x - 2.5, y + 2.5, x + 2.5, y - 2.5); if (rcd) { g.strokeStyle = ink; g.lineWidth = 1.3; g.beginPath(); g.ellipse(x + 25, y, 4, 7, 0, 0, 7); g.stroke(); } };
  g.lineCap = 'round'; const inS = c.cnt.inS; T(tr`Ввод ${p.set.ph === 3 ? '380' : '220'} В, ${num(p.set.kw)} кВт`, X0 - 6, 14, 13.5, ink, 'left', 800); T(tr`ВВГнг(А)-LS ${cabTxt(p.set.ph === 3 ? 5 : 3, inS)}, ${num(p.set.inLen)} м`, X0 - 6, 31, 12, mut, 'left', 600);
  let y = 40, end = y; const lastTop = R.map((r, i) => r.lv !== 1 ? i : -1).filter(i => i >= 0).pop();
  const ys = []; let yy = y; for (const r of R) { ys.push(yy + r.h / 2); yy += r.h; }
  L(X0, y, X0, ys[lastTop] ?? y, 2.6);
  R.forEach((r, i) => {
    const Y = ys[i], x = r.x; end = Y;
    if (r.k === 'meter' || r.k === 'mst') { g.fillStyle = pal.floor; rr(g, X0 - 13, Y - 11, 26, 22, 4); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); T(r.k === 'meter' ? 'Wh' : tr`КМ`, X0, Y + .5, 10.5, ink, 'center', 800); T(r.k === 'meter' ? tr`Счётчик, ${P_.ph3 ? tr`трёхфазный` : tr`однофазный`}` : tr`Контактор ${x.in} А: «Всё выключить»`, X0 + 22, r.k === 'mst' ? Y - 7 : Y, 13, ink); if (r.k === 'mst') T(tr`Ниже линии, которые он отключает`, X0 + 22, Y + 10, 11.5, mut, 'left', 600); return; }
    if (['main', 'relay', 'fire'].includes(r.k)) { g.fillStyle = pal.floor; rr(g, X0 - 9, Y - 12, 18, 24, 4); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); if (r.k === 'relay') T('U', X0, Y + .5, 11, ink, 'center', 800); else { L(X0, Y - 8, X0, Y - 4); L(X0, Y + 4, X0 - 5, Y - 5); L(X0, Y + 4, X0, Y + 8); } T(r.k === 'main' ? tr`Вводной автомат ${P_.ph3 ? '3P' : '2P'} C${P_.main}` : r.k === 'relay' ? tr`Реле напряжения${P_.ph3 ? `, ${tr`по одному на фазу`}` : ''}` : tr`Противопожарное УЗО ${x.in} А, ${x.ma} мА`, X0 + 20, Y, 13, ink); return; }
    if (r.k === 'spd') { L(X0, Y, X0 + 16, Y); g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(X0 + 16, Y - 6, 22, 12); L(X0 + 38, Y, X0 + 46, Y); for (const [q, l] of [[0, 7], [3, 4.5], [6, 2]]) L(X0 + 46 + q, Y - l, X0 + 46 + q, Y + l); T(tr`УЗИП, защита от грозы`, X0 + 62, Y, 13, ink); return; }
    if (r.k === 'rcd') { const cs = r.x.list.length; L(X0, Y, X0 + 8, Y); sw(X0 + 8, Y, true); L(X0 + 23, Y, S1, Y); T(tr`${x.name}: ${x.mod > 2 ? '4P' : '2P'} ${x.in} А, 30 мА`, S1 + 10, Y, 13, ink, 'left', 800); if (x.phase && P_.ph3) x.phase.split('').forEach((f, k) => { g.fillStyle = PHC[f]; g.beginPath(); g.arc(w - 12 - k * 13, Y, 4.5, 0, 7); g.fill(); }); L(S1, Y, S1, ys[i + cs], 2); return; }
    const G_ = x.g, bx = r.lv ? S1 : X0, sx = bx + 9, tx = sx + 34, col = pal.c(grpCat(G_)); L(bx, Y, sx, Y); sw(sx, Y, x.k === 'rcbo'); L(sx + 15, Y, tx - 4, Y); L(tx - 4, Y, w - 32, Y, 1.4, col);
    const right = tr`${cabTxt(G_.n, G_.s)}, ${Math.round(G_.len)} м${P_.ph3 && !r.lv && G_.phase.length === 1 ? `, ${tr`фаза ${G_.phase}`}` : ''}`;
    // приборы управления линией: КТ — реле времени, КМ — контактор, КИ — импульсные реле
    const dv = P_.items.filter(q => q.of === G_), im = dv.filter(q => q.k === 'imp').length, tags = [...(im ? [im > 1 ? tr`КИ×${im}` : tr`КИ`] : []), ...dv.filter(q => q.k !== 'imp').map(q => q.k === 'time' ? tr`КТ` : tr`КМ`)]; let tw = 0; for (const s of tags.reverse()) { const W_ = s.length > 2 ? 38 : 26, X = w - 36 - tw - W_; g.fillStyle = pal.floor; rr(g, X, Y - 9, W_, 18, 4); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke(); T(s, X + W_ / 2, Y + .5, 10.5, ink, 'center', 800); tw += W_ + 5; }
    T(`${G_.ch}${G_.in}`, tx, Y - 9, 13, ink, 'left', 800); T(cutT(G_.t, w - 36 - tw - tx - 40 * z, 12.5), tx + 38 * z, Y - 9, 12.5, ink); T(right, tx, Y + 10, 12, mut, 'left', 600); T(G_.kind === 'sock' && !G_.kw ? tr`розетки` : tr`${num(rnd(G_.kw, 0.01))} кВт`, w - 36 - tw, Y + 10, 12, mut, 'right', 600);
    g.fillStyle = col; rr(g, w - 30, Y - 10, 24, 20, 6); g.fill(); T(String(G_.no), w - 18, Y + .5, 12, pal.dark ? '#14171B' : '#fff', 'center', 800);
    hit.push({ x: bx, y: Y - 22, w: w - bx, h: 44, m: x });
  });
  return hit;
}
