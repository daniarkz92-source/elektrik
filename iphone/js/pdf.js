'use strict';
// Документы: смета заказчику, листы мастеру, список в магазин, наклейка на щит.
// Лист рисуется на холсте в пунктах A4 и ложится в PDF картинкой: шрифт и знаки такие же, как на экране.

const DW = 595, DH = 842, DM = 34, DZ = 2.5, MM = 595 / 210;
const DC = { ink: '#1A212A', mut: '#5E6975', pri: '#1650C0', line: '#DDE3E8', soft: '#EEF3FC' };
const cash = v => sumTxt(v);
const DOCS = {
  client: [tr`Заказчику`, tr`План, что будет сделано, смета с итогом`],
  master: [tr`Мастеру`, tr`Планы с размерами, трассы, щит, схема, развёртки стен`],
  shop: [tr`В магазин`, tr`Кабель, розетки и щит списком, без ваших цен`],
  wir: [tr`Щит с проводами`, tr`Рисунок щита с номерами проводов и таблица: откуда, куда, какой`],
  label: [tr`Наклейка на щит`, tr`Список групп и полоски на автоматы в натуральный размер`],
};

/** Молния — тот же знак, что в шапке приложения. x, y — середина, h — высота. */
function drawBolt(g, x, y, h) { const k = h / 319, q = new Path2D(BOLT), G_ = g.createLinearGradient(0, 164, 0, 469); G_.addColorStop(0, '#FFE257'); G_.addColorStop(1, '#FFAE00'); g.save(); g.translate(x, y); g.scale(k, k); g.translate(-288, -316.5); g.fillStyle = g.strokeStyle = G_; g.lineWidth = 14; g.lineJoin = 'miter'; g.miterLimit = 6; g.fill(q); g.stroke(q); g.restore(); }

/** Документ: листы, текущая высота, перенос. */
function newDoc(p, title, sub, o = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }), d = { p, g, y: 0, n: 0, pages: [] }; c.width = Math.round(DW * DZ); c.height = Math.round(DH * DZ);
  d.T = (s, x, y, size = 10, col = DC.ink, a = 'left', w = 600) => txt(g, s, x, y, size, col, { a, w });
  d.W = (s, size, w = 600) => { g.font = `${w} ${size}px ${FONT}`; return g.measureText(s).width; };
  d.cut = (s, max, size, w = 600) => { if (d.W(s, size, w) <= max) return s; while (s.length > 2 && d.W(s + '…', size, w) > max) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  d.wrap = (s, max, size, w = 600) => { const L = []; let l = ''; for (const q of String(s).split(' ')) { const t = l ? l + ' ' + q : q; if (l && d.W(t, size, w) > max) { L.push(l); l = q; } else l = t; } if (l) L.push(l); return L; };
  d.para = (s, x, max, size = 9.5, col = DC.mut, w = 500) => { for (const l of d.wrap(s, max, size, w)) { d.need(size * 1.45); d.T(l, x, d.y + size * .7, size, col, 'left', w); d.y += size * 1.45; } };
  d.line = (y, x0 = DM, x1 = DW - DM, col = DC.line, w = .6) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
  d.end = () => { if (!d.n) return; d.T(tr`Лист ${d.n}`, DW - DM, DH - 20, 8.5, DC.mut, 'right'); if (o.plain) { d.T(d.cut(o.foot || title, 150, 8.5), DM, DH - 20, 8.5, DC.mut); [tr`Исполнитель`, tr`Заказчик`].forEach((t, i) => { const x = DM + 176 + i * 150, x1 = x + d.W(t, 8.5) + 5; d.T(t, x, DH - 20, 8.5, DC.mut); d.line(DH - 16, x1, x1 + 72, '#A9B3BD', .7); }); d.pages.push(o.dry ? '' : c.toDataURL('image/jpeg', .9)); return; } d.T(d.cut([S.settings.company, telTxt(S.settings.phone)].filter(Boolean).join(', ') || tr`Сделано в программе «Электрик»`, 380, 8.5), DM, DH - 20, 8.5, DC.mut); d.pages.push(c.toDataURL('image/jpeg', .9)); };
  d.page = () => {
    d.end(); d.n++; g.setTransform(DZ, 0, 0, DZ, 0, 0); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = '#fff'; g.fillRect(0, 0, DW + 1, DH + 1);
    if (o.plain) {
      if (d.n === 1) { drawBolt(g, DM + 5, 27, 22); d.T(d.cut([S.settings.company, telTxt(S.settings.phone)].filter(Boolean).join('  ·  ') || tr`Электромонтажные работы`, 420, 9), DM + 18, 27, 9, DC.mut); d.line(42); d.T(title, DW / 2, 66, 18, DC.ink, 'center', 800); d.T(sub, DW / 2, 85, 10.5, DC.mut, 'center'); d.y = 106; } else d.y = 34;
    } else if (d.n === 1) {
      const G_ = g.createLinearGradient(0, 0, DW, 60); G_.addColorStop(0, '#0A2C80'); G_.addColorStop(.55, '#1650C0'); G_.addColorStop(1, '#2470EE'); g.fillStyle = G_; g.fillRect(0, 0, DW, 92); g.save(); g.beginPath(); g.rect(0, 0, DW, 92); g.clip(); drawBolt(g, DW - 74, 46, 128); g.restore();
      d.T(title, DM, 34, 21, '#fff', 'left', 800); d.T(d.cut(sub, 400, 10.5), DM, 57, 10.5, 'rgba(255,255,255,.88)'); d.T(d.cut([S.settings.company, telTxt(S.settings.phone), day(Date.now())].filter(Boolean).join('  ·  '), 400, 9.5), DM, 74, 9.5, 'rgba(255,255,255,.72)'); d.y = 108;
    } else { d.T(d.cut(`${title}. ${sub}`, 420, 9), DM, 24, 9, DC.mut); d.line(34); d.y = 46; }
  };
  d.need = h => { if (d.y + h > DH - 40) { d.page(); return true; } return false; };
  d.h = (s, r = '') => { d.need(60); d.y += 6; d.T(s, DM, d.y + 9, 14, DC.ink, 'left', 800); if (r && d.W(s, 14, 800) + d.W(r, 10) + 14 > DW - 2 * DM) { d.y += 18; d.T(d.cut(r, DW - 2 * DM, 10), DM, d.y + 7, 10, DC.mut); } else if (r) d.T(r, DW - DM, d.y + 9, 10, DC.mut, 'right'); d.y += 24; };
  /** Таблица: cols — [заголовок, ширина, выравнивание], rows — массивы строк; строка с одним элементом — подзаголовок. */
  d.table = (cols, rows, o = {}) => {
    const X = []; let x = DM; const rest = DW - 2 * DM - sum(cols, c => c[1] || 0); for (const c of cols) { X.push([x, c[1] || rest]); x += c[1] || rest; } const fs = o.fs || 9.6, fit = (DH - 42 - d.y - 15 - (o.keep || 0)) / rows.length; let rh = o.rh || 17.5; if (fit < rh && fit >= 13.8) rh = fit;
    const hdr = () => { cols.forEach((c, i) => d.T(c[0], c[2] === 'r' ? X[i][0] + X[i][1] - 3 : X[i][0] + 2, d.y + 7, 8, DC.mut, c[2] === 'r' ? 'right' : 'left', 700)); d.y += 15; d.line(d.y, DM, DW - DM, '#AEB7BF', .8); }; d.need(50); hdr();
    for (const r of rows) { if (d.need(r.length === 1 ? rh * 2 : rh)) hdr(); if (r.length === 1) { d.T(r[0], DM + 2, d.y + rh * .62, 9.6, DC.pri, 'left', 800); d.y += rh; d.line(d.y); continue; } r.forEach((v, i) => { if (v == null || v === '') return; if (typeof v === 'function') return v(X[i][0], d.y, X[i][1], rh); const w = o.bold === i ? 800 : 600, m = X[i][1] - 5, l = o.fit ? d.W(String(v), fs, w) : 0, z = l > m ? Math.max(fs * .7, fs * m / l * .995) : fs, s = d.cut(String(v), m, z, w); d.T(s, cols[i][2] === 'r' ? X[i][0] + X[i][1] - 3 : X[i][0] + 2, d.y + rh * .54, z, DC.ink, cols[i][2] === 'r' ? 'right' : 'left', w); }); d.y += rh; d.line(d.y); }
    d.y += 6;
  };
  d.box = (x, y, w, h, t, v) => { g.fillStyle = DC.soft; rr(g, x, y, w, h, 8); g.fill(); d.T(t, x + 10, y + 13, 8.5, DC.mut); d.T(d.cut(v, w - 16, 15, 800), x + 10, y + 30, 15, DC.ink, 'left', 800); };
  d.page(); return d;
}
/** План этажа на листе. */
function docPlan(d, f, h, o = {}) {
  const { g, p } = d, w = DW - 2 * DM; g.save(); g.translate(DM, d.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); const V = fitView(p, f, w, h, [10, 8, 10, 8]); V.s0 = V.s; const pal = { ...PAL.light, bg: '#fff', wall: '#2B323B' }, k = clamp(V.s / 60, 0.45, 0.82) * (o.k || 1);
  if (o.dims) {
    const lay = drawPlan(g, w, h, p, f, V, { pal, nobg: true, calc: o.c, mode: 'pts', nums: o.nums, k, nameSize: clamp(V.s * .17, 6.5, 9.5), lw: .7 }), busy = lay.map(e => ({ x: e.cx, y: e.cy, w: 10 * k + 1, h: 10 * k + 1 })).concat((V.names || []).map(e => ({ x: e.x, y: e.y, w: e.w, h: e.h })), p.pts.filter(t => t.f === f && ptCat(t) === 'mark').map(t => { const q = toPx(V, t), D = markSize(t); return { x: q.x, y: q.y, w: D.w * V.s / 2, h: D.d * V.s / 2 }; }));
    for (const r of Obj.rooms(p, f)) {
      const rect = r.pts.length === 4 && Math.abs(Geo.wall(r.pts, 0) - Geo.wall(r.pts, 2)) < .005 && Math.abs(Geo.wall(r.pts, 1) - Geo.wall(r.pts, 3)) < .005, spot = i => { const l = Geo.wall(r.pts, i); if (l * V.s < 20) return null; const F = Geo.frame(r.pts, i), up = Math.abs(F.dy) > .7; let best = null; for (const t of [.5, .4, .6, .3, .7, .2, .8]) { const m = toPx(V, Geo.at(r.pts, i, l * t)), x = m.x + F.nx * 6, y = m.y + F.ny * 6, n = busy.filter(e => Math.abs(e.x - x) < e.w + (up ? 4 : 9) && Math.abs(e.y - y) < e.h + (up ? 9 : 4)).length; if (!best || n < best.n) best = { n, x, y, F, l }; if (!n) break; } return best; };
      const put = q => { if (!q) return; let an = Math.atan2(q.F.dy, q.F.dx); if (an > Math.PI / 2 + .01 || an <= -Math.PI / 2 + .01) an += Math.PI; g.save(); g.translate(q.x, q.y); g.rotate(an); txt(g, mTxt(q.l), 0, 0, 6.8, '#7B8592', { halo: '#fff', w: 700, hw: 2 }); g.restore(); };
      if (rect) for (const [a, b] of [[0, 2], [3, 1]]) { const A_ = spot(a), B_ = spot(b); put(!A_ ? B_ : !B_ ? A_ : B_.n < A_.n ? B_ : A_); } else r.pts.forEach((_, i) => put(spot(i)));
      if (!ROOM[r.type].out) drawLetters(g, r, V, 6, '#C4562A', '#fff', .75, busy);
    }
  }
  else drawPlan(g, w, h, p, f, V, { pal, nobg: true, calc: o.c, mode: 'pts', wires: o.wires, nums: o.nums, k, nameSize: clamp(V.s * .18, 7, 10.5), lw: .7 });
  g.restore(); d.y += h + 6;
}
const planH = (d, f, max) => { const b = Geo.bounds(Obj.rooms(d.p, f).flatMap(r => r.pts)); return clamp(b.h * Math.min(56, (DW - 2 * DM - 20) / Math.max(1, b.w)) + 30, 150, max); };
/** Условные знаки, которые есть на планах, и их число. */
function docLegend(d) {
  const { g, p } = d, L = Object.keys(PT).filter(k => PT[k].cat !== 'mark').map(k => [k, p.pts.filter(t => t.type === k)]).filter(x => x[1].length), cw = (DW - 2 * DM) / 3, n3 = Math.ceil(L.length / 3); let rh = (DH - 76 - d.y) / n3; if (rh < 17.5) { d.page(); rh = 22.5; } rh = Math.min(rh, 22.5); d.h(tr`Условные знаки и количество`); d.y -= 2;
  L.forEach(([k, l], i) => { const col = i % 3; if (!col && i) d.y += rh; const x = DM + col * cw, w = PT[k].wall; drawSym(g, k, 1, x + 13, d.y + (w ? 3 : 12), Math.PI / 2, .86, PAL.light.c(PT[k].cat), { ...PAL.light, halo: '#fff' }, { len: .6, s: 24 }); const n = isSock(l[0]) ? sum(l, Obj.posts) : l.length, u = PT[k].wpm ? tr`${num(sum(l, t => t.len || PT[k].len))} м` : String(n); const L2 = d.wrap(PT[k].t, cw - 62, 9); if (L2.length > 1) L2.slice(0, 2).forEach((q, j) => d.T(d.cut(q, cw - 62, 8.4), x + 30, d.y + 7 + j * 9.6, 8.4)); else d.T(PT[k].t, x + 30, d.y + 12, 9); d.T(u, x + cw - 14, d.y + 12, 9.5, DC.ink, 'right', 800); }); d.y += rh + 6;
}
const docSub = p => [p.name || kindT(p), p.client.addr, p.client.name].filter((x, i, a) => x && a.indexOf(x) === i).join('  ·  ');

/** Смета для бумаг: сначала черновой, потом чистовой, в каждом работа и материалы подзаголовками. */
function twoEst(p, e, rows) {
  const all = Object.keys(TWO).map(k => { const f = l => l.filter(x => twoOf(x) === k), w = rows(f(e.work)), m = p.est.mat ? rows(f(e.mat)) : []; return [TWO[k], cash(sum(f(e.work), x => x.s) + (p.est.mat ? sum(f(e.mat), x => x.s) : 0)), [...(w.length && m.length ? [[tr`Работа`]] : []), ...w, ...(w.length && m.length ? [[tr`Материалы`]] : []), ...m]]; }).filter(x => x[2].length);
  return all;
}
const DOCF = {
  client(p, c) {
    const d = newDoc(p, tr`Смета на электромонтаж`, docSub(p)), e = c.est, w = (DW - 2 * DM - 24) / 4; [[tr`Площадь`, tr`${num(rnd(Obj.area(p), 0.1))} м²`], [tr`Точек`, String(c.points)], [tr`Кабеля`, tr`${nf0.format(Math.ceil(c.cnt.total))} м`], [p.est.mat ? tr`Итого` : tr`Работа`, cash(e.total)]].forEach(([t, v], i) => d.box(DM + i * (w + 8), d.y, w, 42, t, v)); d.y += 54;
    for (const f of p.floors) { if (!Obj.rooms(p, f.id).length) continue; const h = planH(d, f.id, 400); d.need(h + 40); d.h(p.floors.length > 1 ? tr`План, ${lower(f.t)}` : tr`План`); docPlan(d, f.id, h, { c }); }
    docLegend(d);
    const rows = L => L.filter(x => !x.off && x.q > 0).map((x, i) => [i + 1, x.t, `${num(x.q)} ${x.u}`, cell(x.p), cell(x.s)]), cols = [['№', 22], [tr`Наименование`, 0], [tr`Количество`, 76, 'r'], [tr`Цена`, 62, 'r'], [tr`Сумма`, 76, 'r']];
    const T_ = twoSum(p, e); for (const [h, r, L] of twoEst(p, e, rows)) { d.h(h, r); d.table(cols, L, { bold: 4 }); }
    d.need(120); d.y += 4; const tot = [...(T_.rough && T_.finish ? Object.entries(TWO).map(([k, t]) => [e.disc ? `${t}, ${tr`со скидкой`}` : t, cash(T_[k])]) : []), [tr`Работа`, cash(e.sw)], ...(e.disc ? [[tr`Скидка ${num(p.est.disc)} %`, '− ' + cash(e.disc)]] : []), ...(p.est.mat ? [[tr`Материалы`, cash(e.sm)]] : []), ...(e.paid ? [[tr`Получено`, cash(e.paid)]] : [])], fin = [e.paid ? tr`Осталось оплатить` : tr`Итого`, cash(e.paid ? e.total - e.paid : e.total)], tx = DW - DM - Math.max(190, d.W(fin[0], 13, 800) + d.W(fin[1], 15, 800) + 16); for (const [t, v] of tot) { d.T(t, tx, d.y + 8, 10.5, DC.mut); d.T(v, DW - DM, d.y + 8, 10.5, DC.ink, 'right', 700); d.y += 17; } d.line(d.y + 1, tx); d.T(fin[0], tx, d.y + 16, 13, DC.ink, 'left', 800); d.T(fin[1], DW - DM, d.y + 16, 15, DC.pri, 'right', 800); d.y += 40;
    d.para(p.est.mat ? tr`Количество посчитано по плану. Цены на материалы могут измениться к дню покупки.` : tr`Количество посчитано по плану. Материалы заказчик покупает сам по отдельному списку.`, DM, DW - 2 * DM); d.need(50); d.y += 26; for (const [x, t] of [[DM, tr`Мастер`], [DW / 2 + 10, tr`Заказчик`]]) { d.T(t, x, d.y, 10, DC.mut); d.line(d.y + 5, x + 56, x + 236, '#8A95A2'); } return d;
  },
  master(p, c) {
    const d = newDoc(p, tr`Листы мастеру`, docSub(p)), g = d.g, P_ = c.panel, s = p.set, many = p.floors.length > 1, fl = p.floors.filter(f => Obj.rooms(p, f.id).length);
    d.para(tr`Высота от чистого пола: розетки ${num(s.hs)} м, выключатели ${num(s.hw)} м, над столешницей ${num(s.hk)} м. Потолок ${num(s.H)} м. Кабель ${loCase(ROUTES[s.route])}, ${loCase(TOPO[s.topo])}${s.gofra ? `, ${tr`в гофре`}` : s.skob && s.route !== 'wall' ? `, ${tr`без гофры, на скобах`}` : ''}. Стены: ${WALLS[s.wall].t.toLowerCase()}. Цифра у точки — номер группы.`, DM, DW - 2 * DM, 9.5, DC.ink, 600); d.y += 4;
    fl.forEach((f, i) => { if (i) d.page(); d.h(tr`Точки${many ? ', ' + lower(f.t) : ''}`); docPlan(d, f.id, planH(d, f.id, i ? 640 : 560), { c, dims: true, nums: true }); });
    fl.forEach(f => { d.page(); d.h(tr`Трассы кабеля${many ? ', ' + lower(f.t) : ''}`, `${ROUTES[s.route]}, ${loCase(TOPO[s.topo])}`); docPlan(d, f.id, planH(d, f.id, 640), { c, wires: true, nums: true }); d.para(tr`Жёлтые линии — свет, синие — розетки, красные — техника, фиолетовые — слаботочка.` + (c.w.segs.some(x => x.f === f.id && x.kind === 'sw') ? ` ${tr`Пунктир — ${s.topo === 'box' ? tr`от коробки к выключателю` : tr`между проходными выключателями`}.`}` : '') + (c.w.segs.some(x => x.f === f.id && x.kind === 'ctl') ? ` ${tr`Жёлтый пунктир от щита — кабель управления к кнопкам.`}` : '') + (c.w.eq.some(x => x.pt.f === f.id && x.seg) ? ` ${tr`Зелёная — уравнивание потенциалов.`}` : '') + (c.w.leds.some(x => x.pt.f === f.id) ? ` ${tr`Жёлтый пунктир из слаботочного щита — кабель ${LEDV} В к ленте.`}` : '') + (many ? ` ${tr`Кружок со стрелкой — стояк на другой этаж.`}` : '') + (B => B.length ? ` ${tr`Распаячные коробки: ${B.map(([t, n]) => `${lower(t)} ${n}`).join(', ')}.`}` : '')(Obj.rooms(p, f.id).map(r => [r.t, c.w.boxes.filter(b => b.room === r.id).length]).filter(x => x[1])), DM, DW - 2 * DM, 9); }); docLegend(d);
    if (c.w.panel) {
      d.page(); d.h(tr`Щит`, tr`${P_.box} модулей, занято ${P_.mods}`); const W = DW - 2 * DM, Z = panelSize(P_, W), k = Math.min(1, W / Z.w); g.save(); g.translate(DM, d.y); g.scale(k, k); drawPanelFront(g, W, P_, PAL.light); g.restore(); d.y += Z.h * k + 10;
      d.table([[tr`Гр.`, 26], [tr`Что питает`, 0], [tr`Автомат`, 56], [tr`Кабель`, 58], [tr`Длина`, 48, 'r'], ...(P_.ph3 ? [[tr`Фаза`, 34, 'r']] : []), [tr`УЗО`, 34, 'r']], c.groups.map(x => [(a, y) => { g.fillStyle = PAL.light.c(grpCat(x)); rr(g, a + 1, y + 2, 20, 13.5, 4); g.fill(); d.T(String(x.no), a + 11, y + 9.2, 8.5, '#fff', 'center', 800); }, x.t + (x.ctl ? { time: `, ${tr`реле времени`}`, cont: `, ${tr`контактор`}`, imp: `, ${tr`импульсные реле`}` }[x.ctl] : ''), `${x.ch}${x.in}${x.n === 5 ? ' 3P' : ''}`, cabTxt(x.n, x.s), tr`${Math.ceil(x.len)} м`, ...(P_.ph3 ? [x.phase] : []), x.rcdNo ? String(x.rcdNo) : x.rcd ? tr`диф` : '—']));
      d.h(tr`Шины`, tr`каждый провод под свой зажим`); d.table([[tr`Шина`, 130], [tr`Группы`, 0]], P_.buses().map(b => [b.t, b.l.join(', ')]), { bold: 0 });
      const M_ = Eq.main(p), er = c.w.eq.map(e => [tr`${(Obj.room(p, e.pt.room) || {}).t || ''}: коробка КУП`, tr`к щиту ПуГВ 1×${num(Eq.upS(e.pt))}, ${num(rnd(e.len, 0.1))} м`, e.items.filter(x => x.on).map(x => x.n > 1 ? tr`${lower(x.t)} ${cnt(x.n, tr`провод`, 'провода', 'проводов')} 1×${num(x.s)}, всего ${num(x.len)} м` : tr`${lower(x.t)} 1×${num(x.s)}, ${num(x.len)} м`).join(', ') || '—']); if (M_.on) er.push([tr`Главная шина`, tr`заземлитель 1×${num(M_.pen)}, ${num(M_.ground.len)} м`, M_.items.filter(x => x.on).map(x => tr`${lower(x.t)} 1×${num(x.s)}, ${num(x.len)} м`).join(', ') || '—']);
      if (er.length) { d.h(tr`Уравнивание потенциалов`, tr`медный жёлто-зелёный провод`); for (const [a, b, l] of er) d.para(tr`${a}. ${upper1(b)}. Присоединить: ${l}.`, DM, DW - 2 * DM, 9.5); }
      const lt = p.pts.filter(t => t.type === 'led').map(t => { const D = Led.drive(Obj.kw(t) * 1000), k = c.w.leds.find(x => x.pt === t), one = Led.one(t); return [upper1((Obj.room(p, t.room) || { t: tr`Без комнаты` }).t), tr`${num(Led.len(t))} м, ${num(rnd(Obj.kw(t) * 1000, 1))} Вт` + (one ? `, ${t.ver ? (t.to === 1 ? tr`питание сверху` : tr`питание снизу`) : t.to === 1 ? tr`питание слева` : tr`питание справа`}` : ''), t.drv ? `${D.n > 1 ? D.n + ' × ' : ''}${D.w} ${tr`Вт`}, ${t.drv === 'low' ? tr`слаботочный щит` : tr`у ленты`}` : '—', k ? tr`${k.cnt > 1 ? k.cnt + ' × ' : ''}${cabTxt(2, k.s)}, ${Math.ceil(k.len)} м` : '—']; });
      if (lt.length) { d.h(tr`Светодиодные ленты`, tr`${LEDV} В, блок питания с запасом 25 %`); d.table([[tr`Комната`, 96], [tr`Лента`, 0], [tr`Блок питания`, 134], [tr`Кабель ${LEDV} В`, 88, 'r']], lt); }
      if (P_.master) d.para(tr`Кнопка «Всё выключить» отключает группы ${c.groups.filter(x => !x.keep).map(x => x.no).join(', ')}. Всегда включены: ${c.groups.filter(x => x.keep).map(x => x.no).join(', ') || tr`нет таких`}.${P_.ph3 ? ` ${tr`Через контактор идут только фазы, ноль ведите мимо него.`}` : ''}`, DM, DW - 2 * DM, 9.5, DC.ink, 600);
      if (c.groups.length) docWired(d, p, c);
      // схема режется по строкам, если не входит на лист
      d.page(); d.h(tr`Однолинейная схема`); const R = schemeRows(p, c), H = schemeSize(p, c), q = clamp((DH - 50 - d.y) / H, 0.62, 0.92), SW = W / q, tops = [0]; let yy = 40; for (const r of R) { yy += r.h; tops.push(yy); } let from = 0; while (from < H - 11) { const room = (DH - 46 - d.y) / q; let to = H; if (H - from > room) to = tops.filter(t => t <= from + room).pop(); if (!(to > from)) break; g.save(); g.beginPath(); g.rect(DM - 4, d.y, W + 8, (to - from) * q); g.clip(); g.translate(DM, d.y - from * q); g.scale(q, q); drawScheme(g, SW, p, c, PAL.light); g.restore(); d.y += (to - from) * q + 8; from = to; if (from < H - 11) { d.page(); } }
    }
    // развёртки: короткие стены по две в ряд
    const cells = []; for (const f of fl) for (const r of Obj.rooms(p, f.id)) r.pts.forEach((_, i) => { if (p.pts.some(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark') || elevLeds(p, r, i)) cells.push({ f, r, i, L: Geo.wall(r.pts, i) }); });
    if (cells.length) {
      const W = DW - 2 * DM, HW = (W - 12) / 2, pd = elevPad.l + elevPad.r; d.page(); d.h(tr`Развёртки стен`, `${tr`вид изнутри комнаты, буквы углов — на плане точек`}, ${tr`размеры от ближайшего угла`}`); d.para(tr`У выключателя возле двери есть ещё размер от дверного откоса.`, DM, DW - 2 * DM, 9); let row = [];
      const flush = () => { if (!row.length) return; const h = Math.max(...row.map(q => q.Z.h)) + 22; d.need(h); row.forEach((q, j) => { const x = DM + j * (HW + 12); d.T(d.cut(tr`${q.r.t}${many ? ', ' + lower(q.f.t) : ''}: стена ${Geo.wallName(q.r.pts, q.i)}, ${mTxt(q.L)} м`, q.w, 9.6, 800), x, d.y + 8, 9.6, DC.ink, 'left', 800); g.save(); g.translate(x, d.y + 14); drawElev(g, q.w, p, q.r, q.i, c, PAL.light, { Z: q.Z }); g.restore(); }); d.y += h; row = []; };
      for (const q of cells) { const half = q.L * 50 + pd <= HW, w = half ? HW : W, s = Math.min(62, (w - pd) / q.L, 152 / Obj.H(p, q.f.id)); q.w = w; q.Z = { ...elevSize(p, q.r, q.i, w, s, s), w }; if (!half) { const wait = row; row = [q]; flush(); row = wait; } else { row.push(q); if (row.length === 2) flush(); } } flush();
    }
    return d;
  },
  wir(p, c) { const d = newDoc(p, tr`Щит с проводами`, docSub(p)); d.n = 0; d.pages.length = 0; if (c.w.panel && c.groups.length) docWired(d, p, c); return d; },
  shop(p, c) {
    const d = newDoc(p, tr`Материалы для электрики`, docSub(p)), g = d.g; d.para(tr`Кабель уже с запасом ${num(p.set.reserve)} %. Колонки «Цена» и «Сумма» оставлены для продавца.`, DM, DW - 2 * DM); d.y += 4;
    d.table([['', 20], [tr`Наименование`, 0], [tr`Количество`, 80, 'r'], [tr`Цена`, 80, 'r'], [tr`Сумма`, 90, 'r']], twoList(c.est.mat.filter(x => !x.off && x.q > 0)).flatMap(([, t, l]) => { return l.length ? [[t], ...l.map(x => [(a, y) => { g.strokeStyle = '#8A95A2'; g.lineWidth = .9; rr(g, a + 2, y + 4, 10, 10, 2.5); g.stroke(); }, x.t, `${num(x.q)} ${x.u}`, '', ''])] : []; }), { rh: 19, fs: 10.2, bold: 2 }); return d;
  },
  label(p, c) {
    const d = newDoc(p, tr`Наклейка на щит`, docSub(p)), g = d.g, P_ = c.panel, dash = (x, y, w, h) => { g.strokeStyle = '#8A95A2'; g.lineWidth = .7; g.setLineDash([4, 3]); g.strokeRect(x, y, w, h); g.setLineDash([]); }; d.para(tr`Печатайте в масштабе 100 %, без подгонки под лист: тогда полоски совпадут с автоматами. Вырезайте по пунктиру.`, DM, DW - 2 * DM); d.y += 6;
    const L = c.groups, cols = 2, rows = Math.ceil(L.length / cols), rh = 21, w = DW - 2 * DM, h = 50 + rows * rh + 12, y0 = d.y; dash(DM, y0, w, h); d.T(d.cut(p.name || kindT(p), w - 150, 14, 800), DM + 12, y0 + 19, 14, DC.ink, 'left', 800); d.T(tr`Ввод C${P_.main}, ${p.set.ph === 3 ? '380' : '220'} В`, DM + w - 12, y0 + 19, 11, DC.ink, 'right', 800); d.T(tr`УЗО: раз в месяц нажимайте кнопку «Т»${S.settings.phone ? `. ${tr`Мастер: ${telTxt(S.settings.phone)}`}` : ''}`, DM + 12, y0 + 36, 9, DC.mut);
    L.forEach((x, i) => { const X = DM + 12 + Math.floor(i / rows) * (w - 12) / 2, Y = y0 + 50 + i % rows * rh; g.fillStyle = PAL.light.c(grpCat(x)); rr(g, X, Y, 24, 16, 4); g.fill(); d.T(String(x.no), X + 12, Y + 8.5, 10.5, '#fff', 'center', 800); d.T(d.cut(x.t, w / 2 - 88, 10.2, 700), X + 31, Y + 8.5, 10.2, DC.ink, 'left', 700); d.T(`${x.ch}${x.in}`, X + w / 2 - 24, Y + 8.5, 9.5, DC.mut, 'right', 700); }); d.y = y0 + h + 10;
    d.h(tr`Полоски над автоматами`, tr`модуль 17,5 мм`); const mw = 17.5 * MM, ten = l => { const n = sum(l, m => m.mod); if (n <= 10) return [l]; let k = 0, s = 0, best = 1; for (; k < l.length && s + l[k].mod <= 10; k++) { s += l[k].mod; best = k + 1; } for (let i = best; i > 0; i--) if (l[i] && !l[i].g && sum(l.slice(i), m => m.mod) <= 10) { best = i; break; } return [l.slice(0, best), ...ten(l.slice(best))]; };
    for (const row of P_.rows) for (const part of row.length ? ten(row) : []) {
      d.need(56); let x = DM; for (const m of part) {
        const W = m.mod * mw, y = d.y; dash(x, y, W, 44);
        if (m.g) { d.T(String(m.g.no), x + W / 2, y + 11, 14, PAL.light.c(grpCat(m.g)), 'center', 800); d.wrap(m.g.t.replace(tr`Розетки:` + " ", ""), W - 5, 5.6, 700).slice(0, 4).forEach((l, i) => d.T(d.cut(l, W - 3, 5.6, 700), x + W / 2, y + 22 + i * 6.3, 5.6, DC.ink, 'center', 700)); }
        else if (m.of) { const col = PAL.light.c(grpCat(m.of)), t = { time: tr`РЕЛЕ ВРЕМЕНИ`, km: tr`КОНТАКТОР`, imp: tr`ИМП. РЕЛЕ` }[m.k]; d.T(t, x + W / 2, y + 9, Math.min(8, W / t.length * 1.45), DC.ink, 'center', 800); d.T(tr`гр. ${m.of.no}`, x + W / 2, y + 19, 8.5, col, 'center', 800); d.wrap(m.sub || m.of.t.replace(tr`Розетки:` + " ", ""), W - 5, 5.6, 700).slice(0, 3).forEach((l, i) => d.T(d.cut(l, W - 3, 5.6, 700), x + W / 2, y + 27 + i * 6.3, 5.6, DC.ink, 'center', 700)); }
        else if (m.k === 'cbr') { d.T(tr`УПР.`, x + W / 2, y + 12, 9.5, DC.ink, 'center', 800); d.T(tr`кнопка`, x + W / 2, y + 25, 6.4, DC.mut, 'center', 700); d.T(tr`у двери`, x + W / 2, y + 33, 6.4, DC.mut, 'center', 700); }
        else { const t = m.k === 'main' ? tr`ВВОД` : m.k === 'meter' ? tr`СЧЁТЧИК` : m.k === 'mst' ? tr`ВСЁ ВЫКЛ.` : m.k === 'rcd' ? tr`УЗО ${m.no}` : m.k === 'relay' ? tr`РЕЛЕ${m.phase ? ' ' + m.phase : ''}` : m.k === 'fire' ? tr`УЗО ОБЩЕЕ` : tr`УЗИП`; d.T(t, x + W / 2, y + 17, Math.min(12, W / t.length * 1.45), DC.ink, 'center', 800); d.T(m.k === 'rcd' ? `${m.list.length > 1 ? tr`группы` : tr`группа`} ${m.list.map(q => q.no).sort((a, b) => a - b).join(', ')}` : m.k === 'main' ? `C${m.in}` : m.k === 'relay' ? tr`63 А` : m.k === 'mst' ? tr`контактор ${m.in} А` : m.k === 'meter' ? tr`кВт·ч` : m.ma ? tr`${m.ma} мА` : '', x + W / 2, y + 32, 8, DC.mut, 'center', 700); }
        x += W;
      } d.y += 52;
    } return d;
  },
};

/** Сборка PDF из картинок листов. */
function buildPdf(urls) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0; const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = (n, f) => { offs[n] = len; add(`${n} 0 obj\n`); f(); add('\nendobj\n'); }, n = urls.length;
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>')); obj(2, () => add(`<< /Type /Pages /Kids [${urls.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${n} >>`));
  urls.forEach((url, i) => { const s = atob(url.split(',')[1]), j = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) j[k] = s.charCodeAt(k); const p = 3 + i * 3, cs = `q ${DW} 0 0 ${DH} 0 0 cm /Im0 Do Q`; obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${DW} ${DH}] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`)); obj(p + 1, () => { add(`<< /Type /XObject /Subtype /Image /Width ${Math.round(DW * DZ)} /Height ${Math.round(DH * DZ)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`); add(j); add('\nendstream'); }); obj(p + 2, () => add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`)); });
  const total = 3 + n * 3, xref = len; add(`xref\n0 ${total}\n0000000000 65535 f \n`); for (let i = 1; i < total; i++) add(String(offs[i]).padStart(10, '0') + ' 00000 n \n'); add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
}
async function docPages(p, k) { const t = k.split(':')[0], d = PAPER[t] ? drawPaper(p, paperOf(p, k)) : DOCF[t](p, calc(p)); if (t === 'hid' && p.photos.length) { d.page(); d.h(tr`Фото проводки`, tr`сетка через 0,5 м`); } if (t === 'hid' && p.photos.length || t === 'pics') await drawAlbum(d, p, calc(p)); d.end(); return d.pages; }

/** Что отправить: выбор документа. */
function docSheet(p) {
  const ln = k => `<button class="ln tap" data-s="${k}"><span class="ic">${{ pics: I.cam, client: I.person, master: I.plan, wir: I.bolt, shop: I.cart, label: I.tag, deal: I.sign, act: I.tick, hid: I.wire, warr: I.shield }[k]}</span><span class="f1"><b>${DOCS[k][0]}</b><br><span class="sm">${DOCS[k][1]}</span></span></button>`, box = (t, L) => `<div class="col"><span class="sm b" style="padding-top:4px">${t}</span>${L.map(ln).join('')}</div>`;
  sheet(`${shHead(tr`Готовые документы`)}${box(tr`Проект и смета`, ['client', 'master', ...(calc(p).w.panel && calc(p).groups.length ? ['wir'] : []), 'shop', 'label', ...(p.photos.length ? ['pics'] : [])])}${box(tr`На подпись`, Object.keys(PAPERS))}`, (k, close) => { close(); go({ t: 'doc', id: p.id, k }); });
}
A.docOpen = b => go({ t: 'doc', id: cur().id, k: b.dataset.k });
let docC = null; // собранные листы: { key, pages }
VIEWS.doc = s => {
  const p = proj(s.id), t = s.k.split(':')[0], sign = !!PAPERS[t], key = [p.id, p.updated, Calc.rev, s.k, S.settings.company, S.settings.phone, S.settings.country, sign && JSON.stringify(S.settings.req || 0)].join(); hd.innerHTML = head(DOCS[t][0], esc(p.name || kindT(p)), sign ? `<button class="ib" data-a="paperCopy" aria-label="${tr`Скопировать текст`}">${I.copy}</button>` : ''); const top = sign ? paperTop(p, s.k) : '';
  const show = () => { mn.innerHTML = `${top}<div class="stack">${docC.pages.map((u, i) => `<img src="${u}" alt="${tr`Лист ${i + 1}`}" style="display:block;width:100%;border-radius:10px;box-shadow:var(--sh)">`).join('')}</div><div class="card tot"><button class="btn p" data-a="docSave">${I.share}${tr`Сохранить PDF, ${cnt(docC.pages.length, tr`лист`, 'листа', 'листов')}`}</button></div>`; };
  if (docC && docC.key === key) return show(); mn.innerHTML = `${top}<div class="card empty">${mark()}<b>${tr`Собираю листы`}</b><span class="sm">${tr`Это займёт пару секунд.`}</span></div>`;
  Promise.all(['500', '600', '700', '800'].map(w => document.fonts.load(`${w} 12px Manrope`, tr`Аа1₸×²—`).catch(() => { }))).then(() => setTimeout(async () => { if (cur() !== s) return; try { const pages = await docPages(p, s.k); if (cur() !== s) return; docC = { key, pages }; show(); } catch (e) { console.error(e); mn.innerHTML = `<div class="card empty"><b>${tr`Не удалось собрать документ`}</b><span class="sm">${tr`Откройте план и проверьте, что комнаты и щит на месте.`}</span></div>`; } }, 30));
};
A.docSave = async () => {
  const p = cp(), k = cur().k.split(':')[0], n = PAPERS[k] ? PAPERS[k][2] : { pics: 'foto-provodki', client: 'smeta', master: 'listy-mastera', wir: 'shchit-s-provodami', shop: 'materialy', label: 'nakleika-na-shchit' }[k];
  if (k === 'deal' && !p.doc.date) { const D = paperData(p); p.doc.date = D.date; p.doc.no = D.no; touch(p); docC.key = ''; } // номер и дата договора больше не меняются: на них ссылаются акты
  saveFile(`${n}-${stamp()}.pdf`, buildPdf(docC.pages), tr`PDF готов`);
};
