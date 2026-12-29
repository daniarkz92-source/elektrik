'use strict';
// Редактор плана: комнаты, двери и окна, точки, кабель. Рассчитан на палец; мышь и колесо тоже работают.

const GAP = 0.12; // перегородка между комнатами
const Ed = {
  p: null, f: 'f1', mode: 'pts', V: null, sel: null, arm: null, cat: 'sock', group: null, hist: [], redo: [], lay: [], drag: null, cv: null, last: 'room',

  // ---------- открыть, закрыть, история ----------
  /** Взять объект в работу: история правок общая для плана и развёрток. */
  load(p) { if (Ed.p !== p) Object.assign(Ed, { p, f: p.floors[0].id, V: null, sel: null, arm: null, group: null, hist: [], redo: [] }); if (!p.lines && p.pts.length) Lines.keep(p); Ed.snap0 = Ed.shot(); },
  open(s) {
    const p = proj(s.id); Ed.load(p);
    if (s.mode) { Ed.mode = s.mode; s.mode = null; Ed.sel = Ed.arm = null; } if (s.sel) { Ed.focus(s.sel); s.sel = null; } if (!by(p.floors, Ed.f)) Ed.f = p.floors[0].id;
    Ed.view();
  },
  close() { Ed.sel = Ed.arm = Ed.drag = null; },
  shot: () => { const { rooms, opens, pts, floors, gs, ug, mg, lines } = Ed.p; return JSON.stringify({ rooms, opens, pts, floors, gs, ug, mg: mg || {}, lines: lines || null }); },
  /** Запомнить изменение: история, пересчёт, перерисовка. */
  commit() { Ed.save(); Ed.bar(); Ed.dock(); Ed.draw(); },
  save() {
    if (Ed.shot() !== Ed.snap0) { const old = Calc.memo.get(Ed.p.id)?.c, ln = c => c.groups.filter(g => g.kind !== 'dev' && !/^U:/.test(g.key)); Lines.keep(Ed.p); if (old && ln(old).length) { const was = new Set(ln(old).map(g => g.key)), add = makeGroups(Ed.p, makeLinks(Ed.p)).filter(g => g.kind !== 'dev' && !/^U:/.test(g.key) && !was.has(g.key)); if (add.length && !Ed.p.set.sep) setTimeout(() => toast(tr`В щите новая линия: ${lower(add[0].t)}`), 60); } } // линия появилась не просто так: сказать об этом
    const n = Ed.shot(); if (n !== Ed.snap0) { Ed.hist.push(Ed.snap0); if (Ed.hist.length > 80) Ed.hist.shift(); Ed.redo = []; Ed.snap0 = n; touch(Ed.p); }
  },
  step(from, to) { if (!from.length) return; to.push(Ed.snap0); Ed.snap0 = from.pop(); Object.assign(Ed.p, JSON.parse(Ed.snap0)); if (!by(Ed.p.floors, Ed.f)) Ed.f = Ed.p.floors[0].id; Ed.sel = null; touch(Ed.p); if (cur()?.t === 'elev') return render(); Ed.bar(); Ed.dock(); Ed.draw(); },
  focus(sel) { const pt = by(Ed.p.pts, sel.pt), r = by(Ed.p.rooms, sel.room || (pt && pt.room)); if (pt) { Ed.mode = 'pts'; Ed.f = pt.f; Ed.sel = pt.id; Ed.cat = secOf(pt.type); } else if (r) { Ed.mode = sel.mode || 'pts'; Ed.f = r.f; Ed.sel = r.id; } if (sel.group) { Ed.mode = 'wires'; Ed.group = sel.group; const g = calc(Ed.p).groups.find(x => x.key === sel.group); if (g) Ed.f = g.f; } if (sel.cat) { Ed.mode = 'pts'; Ed.cat = sel.cat; } Ed.V = null; },
  obj: () => { const p = Ed.p, id = Ed.sel; if (!id) return null; let o = by(p.pts, id); if (o) return { k: ptCat(o) === 'mark' ? 'mark' : 'pt', o }; o = by(p.opens, id); if (o) return { k: 'open', o }; o = by(p.rooms, id); return o ? { k: 'room', o } : null; },

  // ---------- разметка экрана ----------
  view() {
    const p = Ed.p; hd.innerHTML = ''; Ed.bar();
    mn.innerHTML = `<div class="pmodes">${seg('emode', [['rooms', `${I.plan}${tr`Комнаты`}`], ['pts', `${I.dot}${tr`Точки`}`], ['wires', `${I.wire}${tr`Кабель`}`]], Ed.mode)}</div><div class="pbox"><canvas aria-label="${tr`План объекта. Нажимайте, чтобы ставить и выбирать точки`}"></canvas><div id="eov"></div></div><div class="dock"></div>`;
    Ed.cv = $('.pbox canvas'); Ed.bind(Ed.cv); Ed.dock(); requestAnimationFrame(() => { if (!Ed.V) Ed.fit(); else Ed.draw(); });
  },
  bar() { hd.innerHTML = head(esc(Ed.p.name || kindT(Ed.p)), '', `<button class="ib" data-a="eundo" aria-label="${tr`Отменить`}" ${Ed.hist.length ? '' : 'disabled'}>${I.undo}</button><button class="ib" data-a="eredo" aria-label="${tr`Вернуть`}" ${Ed.redo.length ? '' : 'disabled'}>${I.redo}</button><button class="ib" data-a="emenu" aria-label="${tr`Ещё`}">${I.gear}</button>`); },
  size() { return [Ed.cv.clientWidth, Ed.cv.clientHeight]; },
  fit() { const [w, h] = Ed.size(), u = !Obj.rooms(Ed.p, Ed.f).length && Under.of(Ed.p, Ed.f); if (u) { const s = Math.min((w - 40) / (u.w / u.k), (h - 90) / (u.h / u.k)); Ed.V = { s, ox: (w - u.w / u.k * s) / 2 - u.x * s, oy: (h - u.h / u.k * s) / 2 - u.y * s }; return Ed.draw(); } Ed.V = fitView(Ed.p, Ed.f, w, h, [26, 24, 58, 24]); Ed.draw(); },
  over() {
    const p = Ed.p, c = Ed.mode === 'rooms' ? null : calc(p), o = $('#eov'); if (!o) return; const a = Ed.arm, many = p.floors.length > 1 || p.kind === 'house';
    const pill = !a ? '' : a.k === 'pt' ? tr`Ставлю: ${lower(PT[a.type].s)}. Нажмите на план` : a.k === 'open' ? (a.kind === 'win' ? tr`Нажмите на стену: окно` : a.kind === 'pass' ? tr`Нажмите на стену: проём` : tr`Нажмите на стену: дверь`) : a.k === 'draw' ? tr`Проведите по диагонали комнаты` : tr`Нажмите на светильники`;
    const st = Ed.mode === 'rooms' ? (p.rooms.length ? `<span class="pstat">${tr`${num(rnd(Obj.area(p), 0.1))} м²`}</span>` : '') : Ed.mode === 'wires' ? `<span class="pstat">${tr`${cnt(Math.ceil(c.cnt.total), tr`метр`, 'метра', 'метров')} кабеля`}</span>` : p.pts.length ? `<button class="pstat ${c.checks.bad ? 'bad' : c.checks.warn ? 'warn' : ''}" data-a="echecks">${c.checks.bad || c.checks.warn ? I.warn + cnt(c.checks.bad + c.checks.warn, tr`замечание`, 'замечания', 'замечаний') : I.ok + tr`По нормам`}</button>` : '';
    o.innerHTML = `${pill ? `<div class="pill" role="status"><span class="cut">${pill}</span><button data-a="edisarm" aria-label="${tr`Закончить`}">${I.x}</button></div>` : ''}${st}${many ? `<div class="fabs top"><button class="fab" data-a="efloors" aria-label="${tr`Этажи`}">${esc((by(p.floors, Ed.f) || {}).t || '')}</button></div>` : ''}<div class="fabs"><button class="fab" data-a="efit" aria-label="${tr`Показать весь план`}">${I.fit}</button></div>`;
  },

  // ---------- рисование ----------
  draw() {
    if (!Ed.cv || !Ed.cv.isConnected) return; if (!Ed.V) return Ed.fit();
    const [g, w, h] = setupCanvas(Ed.cv), p = Ed.p, V = Ed.V, L = pal(), m = Ed.mode, c = m === 'rooms' ? null : Ed.drag ? Calc.memo.get(p.id)?.c || calc(p) : calc(p), ob = Ed.obj();
    Ed.lay = drawPlan(g, w, h, p, Ed.f, V, { pal: L, calc: c, mode: m, under: true, wires: m === 'wires', nums: m === 'wires' && V.s > 26, group: m === 'wires' ? Ed.group : null, sel: Ed.sel, names: !(Ed.arm && Ed.arm.k === 'link'), k: clamp(V.s / 46, 0.62, 1.15) * (m === 'wires' ? .92 : 1) * Ed.dense() });
    if (m === 'rooms') Ed.drawRoomTools(g, V, L);
    if (ob && (ob.k === 'pt' || ob.k === 'mark') && m === 'pts' && !Ed.arm) Ed.drawPtDims(g, ob.o, V, L);
    if (Ed.arm && Ed.arm.k === 'link') { const K = c.links.get(Ed.arm.sw) || [], on = K[Ed.arm.gang] || []; for (const e of Ed.lay) if (isLamp(e.pt)) { g.beginPath(); g.arc(e.cx, e.cy, 15, 0, 7); g.lineWidth = 2.5; g.setLineDash(on.includes(e.pt.id) ? [] : [4, 4]); g.strokeStyle = on.includes(e.pt.id) ? '#E0A100' : L.mut; g.stroke(); g.setLineDash([]); } }
    if (Ed.drag && Ed.drag.guides) { g.strokeStyle = L.sel; g.lineWidth = 1; g.setLineDash([5, 4]); for (const l of Ed.drag.guides) { const a = toPx(V, l[0]), b = toPx(V, l[1]); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } g.setLineDash([]); }
    if (Ed.drag && Ed.drag.rect) { const r = Ed.drag.rect, a = toPx(V, P(r.x0, r.y0)), b = toPx(V, P(r.x1, r.y1)); g.fillStyle = L.selbg; g.strokeStyle = L.sel; g.lineWidth = 2; g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); txt(g, tr`${mTxt(r.x1 - r.x0)} × ${mTxt(r.y1 - r.y0)} м`, (a.x + b.x) / 2, (a.y + b.y) / 2, 15, L.ink, { halo: L.halo, w: 800 }); }
    Ed.over();
  },
  handles(r) { return r.pts.map((_, i) => { const l = Geo.wall(r.pts, i), f = Geo.frame(r.pts, i), q = toPx(Ed.V, Geo.at(r.pts, i, l / 2)); return { i, x: q.x - f.nx * 2, y: q.y - f.ny * 2, f, len: l * Ed.V.s }; }).filter(h => h.len > 30); },
  drawRoomTools(g, V, L) {
    const p = Ed.p, ob = Ed.obj(); Ed.dims = [];
    for (const r of Obj.rooms(p, Ed.f)) {
      const on = ob && ob.o === r, rect = r.pts.length === 4; if (!on && V.s < 30) continue;
      r.pts.forEach((_, i) => { if (!on && rect && i !== 0 && i !== 3) return; const l = Geo.wall(r.pts, i); if (l * V.s < 34) return; const F = Geo.frame(r.pts, i), q = toPx(V, Geo.at(r.pts, i, l / 2)), k = on ? 24 : 11; let an = Math.atan2(F.dy, F.dx); if (an > Math.PI / 2 + .01 || an <= -Math.PI / 2 + .01) an += Math.PI; const X = q.x + F.nx * k, Y = q.y + F.ny * k, up = Math.abs(F.dy) > .7; if (!on && (V.names || []).some(e => Math.abs(e.x - X) < e.w + (up ? 6 : 15) && Math.abs(e.y - Y) < e.h + (up ? 15 : 6))) return; g.save(); g.translate(X, Y); g.rotate(an); if (on) { const s = mTxt(l); g.font = `800 13px ${FONT}`; const tw = g.measureText(s).width + 14; g.fillStyle = L.sel; rr(g, -tw / 2, -11, tw, 22, 8); g.fill(); txt(g, s, 0, .5, 13, L.dark ? '#1B0F08' : '#fff', { w: 800 }); Ed.dims.push({ x: X, y: Y, i, r }); } else txt(g, mTxt(l), 0, 0, 11, L.dim, { halo: L.halo, w: 700 }); g.restore(); });
    }
    if (ob && ob.k === 'room') { trace(g, ob.o.pts.map(q => toPx(V, q))); g.strokeStyle = L.sel; g.lineWidth = 2.5; g.stroke(); for (const h of Ed.handles(ob.o)) { g.beginPath(); g.arc(h.x, h.y, 8, 0, 7); g.fillStyle = L.floor; g.fill(); g.lineWidth = 2.5; g.strokeStyle = L.sel; g.stroke(); } }
    if (ob && ob.k === 'open') { const r = Obj.room(p, ob.o.room), l = Geo.wall(r.pts, ob.o.wall), F = Geo.frame(r.pts, ob.o.wall), a = toPx(V, Geo.at(r.pts, ob.o.wall, 0)), b = toPx(V, Geo.at(r.pts, ob.o.wall, ob.o.u - ob.o.w / 2)), c = toPx(V, Geo.at(r.pts, ob.o.wall, ob.o.u + ob.o.w / 2)), d = toPx(V, Geo.at(r.pts, ob.o.wall, l)), s = F.nx * -F.dy + F.ny * F.dx > 0 ? 1 : -1; dimLine(g, a, b, mTxt(ob.o.u - ob.o.w / 2), 20 * s, L.sel, 12, L.halo); dimLine(g, c, d, mTxt(l - ob.o.u - ob.o.w / 2), 20 * s, L.sel, 12, L.halo); }
  },
  /** Расстояния от точки до углов стены или до двух стен комнаты. */
  drawPtDims(g, t, V, L) {
    const r = Obj.room(Ed.p, t.room); if (!r) return; const e = Ed.lay.find(x => x.pt === t); if (!e && ptCat(t) !== 'mark') return;
    if (ptCat(t) === 'mark') { // мебель: от края до ближней стены в обе стороны
      const M_ = markSize(t), B = Geo.bounds(r.pts); for (const [ax, o, h] of [['x', 'y', M_.w / 2], ['y', 'x', M_.d / 2]]) { const a = t[ax] - h - B[ax + '0'], b = B[ax + '1'] - t[ax] - h, near = a <= b, v = near ? a : b; if (v < 0.03) continue; const Q = q => toPx(V, ax === 'x' ? P(q, t.y) : P(t.x, q)); dimLine(g, Q(near ? B[ax + '0'] : t[ax] + h), Q(near ? t[ax] - h : B[ax + '1']), mTxt(v), 0, L.sel, 12.5, L.halo); }
    } else if (t.wall != null) { // у выключателя рядом с дверью один размер от дверного откоса
      const l = Geo.wall(r.pts, t.wall), F = Geo.frame(r.pts, t.wall), at = u => toPx(V, Geo.at(r.pts, t.wall, u)), s = F.nx * -F.dy + F.ny * F.dx > 0 ? 1 : -1, k = 40 * s, fr = Frames.at(Ed.p, t), R = wallRef(Ed.p, r, t.wall, t.u, fr ? fr.pts : [t]);
      if (!R.door || R.k < 0) dimLine(g, at(0), at(t.u), mTxt(t.u), k, L.sel, 12.5, L.halo); if (!R.door || R.k > 0) dimLine(g, at(t.u), at(l), mTxt(l - t.u), k, L.sel, 12.5, L.halo);
      if (R.door) { // размер от откоса короткий, поэтому число стоит рядом, на стороне проёма
        const q = at(R.e), m = at(t.u), dx = F.dx * -R.k, dy = F.dy * -R.k, A = P(q.x + F.nx * 40, q.y + F.ny * 40), B = P(m.x + F.nx * 40, m.y + F.ny * 40), d = Math.abs(dx) * 17 + Math.abs(dy) * 9 + 7;
        g.strokeStyle = L.sel; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(A.x + F.nx * 6, A.y + F.ny * 6); g.stroke(); g.setLineDash([]); g.lineWidth = 1.4; g.beginPath(); g.moveTo(B.x, B.y); g.lineTo(A.x + dx * 6, A.y + dy * 6); for (const a of [A, B]) { g.moveTo(a.x - (dx + F.nx) * 4, a.y - (dy + F.ny) * 4); g.lineTo(a.x + (dx + F.nx) * 4, a.y + (dy + F.ny) * 4); } g.stroke();
        txt(g, mTxt(R.v), A.x + dx * d, A.y + dy * d, 13.5, L.sel, { halo: L.halo, hw: 4, w: 800 });
      }
    }
    else { const b = Geo.bounds(r.pts), m = toPx(V, t), x = toPx(V, P(b.x0, t.y)), y = toPx(V, P(t.x, b.y0)); dimLine(g, x, m, mTxt(t.x - b.x0), 0, L.sel, 12.5, L.halo); dimLine(g, y, m, mTxt(t.y - b.y0), 0, L.sel, 12.5, L.halo); }
  },

  // ---------- касания ----------
  bind(cv) {
    const ptr = new Map(), at = e => { const b = cv.getBoundingClientRect(); return P(e.clientX - b.left, e.clientY - b.top); }; let st = null, pin = null;
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); document.activeElement?.blur?.(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } ptr.set(e.pointerId, at(e));
      if (ptr.size === 1) st = { q: at(e), v: { ...Ed.V }, act: null, mouse: e.pointerType === 'mouse' }; else if (ptr.size === 2) { if (st && st.act && st.act !== 'pan') Ed.cancel(); st = null; const [a, b] = [...ptr.values()]; pin = { d: hyp(a.x - b.x, a.y - b.y) || 1, m: P((a.x + b.x) / 2, (a.y + b.y) / 2), v: { ...Ed.V } }; }
    });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.set(e.pointerId, q);
      if (pin && ptr.size >= 2) { const [a, b] = [...ptr.values()], m = P((a.x + b.x) / 2, (a.y + b.y) / 2), s = clamp(pin.v.s * hyp(a.x - b.x, a.y - b.y) / pin.d, 8, 340), w = toM(pin.v, pin.m); Ed.V = { s, ox: m.x - w.x * s, oy: m.y - w.y * s }; return Ed.draw(); }
      if (!st) return; if (!st.act) { if (hyp(q.x - st.q.x, q.y - st.q.y) < (st.mouse ? 4 : 8)) return; st.act = Ed.begin(st.q, st.mouse); }
      if (st.act === 'pan') { Ed.V = { s: st.v.s, ox: st.v.ox + q.x - st.q.x, oy: st.v.oy + q.y - st.q.y }; Ed.draw(); } else { Ed.move(q, st.q); Ed.draw(); }
    });
    const up = e => { if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.delete(e.pointerId); if (pin) { if (ptr.size < 2) pin = null; st = null; return; } if (!st) return; const s = st; st = null; if (e.type === 'pointercancel') { Ed.cancel(); return; } if (!s.act) Ed.tap(q); else if (s.act !== 'pan') Ed.drop(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const q = at(e), w = toM(Ed.V, q), s = clamp(Ed.V.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), 8, 340); Ed.V = { s, ox: q.x - w.x * s, oy: q.y - w.y * s }; Ed.draw(); }, { passive: false });
  },
  /** Много точек на метр: издалека знаки мельче, вблизи обычные. */
  dense() { const n = Ed.p.pts.filter(t => t.f === Ed.f).length, a = sum(Obj.rooms(Ed.p, Ed.f), r => Geo.area(r.pts)) || 1; return Math.min(1, Math.max(clamp(1.5 - .45 * n / a, .66, 1), clamp((Ed.V.s - 40) / 40, 0, 1))); },
  hitPt(q, r = 24) { let b = null; for (const e of Ed.lay) { const d = hyp(e.cx - q.x, e.cy - q.y); if (d < r && (!b || d < b[0])) b = [d, e.pt]; } return b && b[1]; },
  hitMark(q) { const m = toM(Ed.V, q), near = t => t.type === 'gas' ? 14 / Ed.V.s : Math.max(0.02, (t.type === 'tele' ? 12 : 3) / Ed.V.s); return Ed.p.pts.filter(t => t.f === Ed.f && ptCat(t) === 'mark' && distMark(t, m) < near(t)).map(t => { const s = markSize(t); return [s.w * s.d, t]; }).sort((a, b) => a[0] - b[0]).map(x => x[1])[0]; }, // из лежащих друг на друге берём меньшее
  hitOpen(q) { const m = toM(Ed.V, q); let b = null; for (const o of Ed.p.opens) { const r = Obj.room(Ed.p, o.room); if (!r || r.f !== Ed.f) continue; const n = Geo.near(Geo.at(r.pts, o.wall, o.u - o.w / 2, -.07), Geo.at(r.pts, o.wall, o.u + o.w / 2, -.07), m); if (n.d * Ed.V.s < 16 && (!b || n.d < b[0])) b = [n.d, o]; } return b && b[1]; },
  tap(q) {
    const a = Ed.arm, m = toM(Ed.V, q), p = Ed.p;
    if (a && a.k === 'pt') { const near = PT[a.type].cat !== 'mark' && Ed.hitPt(q, 13); if (near) { Ed.sel = near.id; Ed.arm = null; Ed.cat = secOf(near.type); } else { const t = Ed.put(a.type, m); if (!t) return toast(tr`Нажмите внутри комнаты`); navigator.vibrate?.(12); Ed.sel = null; Ed.commit(); return Ed.sayFrame(t, 1); } return Ed.commit(); }
    if (a && a.k === 'open') { const o = Ed.putOpen(a.kind, m); if (!o) return toast(tr`Нажмите ближе к стене`); Ed.sel = o.id; Ed.arm = null; return Ed.commit(); }
    if (a && a.k === 'link') { const t = Ed.hitPt(q); if (t && isLamp(t)) Ed.toggleLink(t); return; }
    if (a && a.k === 'draw') return toast(tr`Проведите пальцем: от угла к углу комнаты`);
    if (Ed.mode === 'rooms') { const d = (Ed.dims || []).find(d => hyp(d.x - q.x, d.y - q.y) < 22); if (d) return Ed.askWall(d.r, d.i); const o = Ed.hitOpen(q), r = Obj.roomAt(p, Ed.f, m); Ed.sel = o ? o.id : r ? (Ed.sel === r.id ? null : r.id) : null; }
    else if (Ed.mode === 'pts') { const t = Ed.hitPt(q) || Ed.hitMark(q), r = Obj.roomAt(p, Ed.f, m); if (t) { Ed.sel = t.id; Ed.cat = secOf(t.type); } else Ed.sel = r && Ed.sel !== r.id && !Ed.obj() ? r.id : null; }
    else { const t = Ed.hitPt(q), c = calc(p), g = t && (Ed.group !== 'led:' + t.id && c.byPt.get(t.id) && Ed.group === c.byPt.get(t.id).key && c.w.leds.find(l => l.pt === t) || c.byPt.get(t.id) || c.w.lows.find(l => l.pt === t) || c.w.ctl.find(l => l.pt === t) || c.w.eq.find(l => l.pt === t)); Ed.group = g ? (Ed.group === g.key ? null : g.key) : null; }
    Ed.dock(); Ed.draw(); Ed.reveal();
  },
  /** Если выбранное ушло под нижнюю панель — подвинуть план. */
  reveal() { const e = Ed.lay.find(x => x.pt.id === Ed.sel); if (!e) return; const [w, h] = Ed.size(), dy = e.cy > h - 70 ? h - 90 - e.cy : e.cy < 56 ? 70 - e.cy : 0, dx = e.cx > w - 40 ? w - 60 - e.cx : e.cx < 34 ? 50 - e.cx : 0; if (dx || dy) { Ed.V.ox += dx; Ed.V.oy += dy; Ed.draw(); } },
  /** Что делать с начавшимся движением. */
  begin(q, mouse) {
    const ob = Ed.obj(), p = Ed.p, m = toM(Ed.V, q); if (Ed.arm && Ed.arm.k === 'draw') { Ed.drag = { k: 'rect', a: m }; return 'rect'; }
    if (Ed.mode === 'wires') return 'pan';
    if (Ed.mode === 'rooms') {
      if (ob && ob.k === 'room') { const hs = Ed.handles(ob.o), h = hs.filter(h => hyp(h.x - q.x, h.y - q.y) < 24).sort((a, b) => hyp(a.x - q.x, a.y - q.y) - hyp(b.x - q.x, b.y - q.y))[0]; if (h) { Ed.drag = { k: 'wall', r: ob.o, i: h.i, from: Ed.p.rooms.map(r => [r, clone(r.pts)]), m, pos: Ed.holdAll() }; return 'wall'; } }
      const o = Ed.hitOpen(q); if (o && (mouse || Ed.sel === o.id)) { Ed.sel = o.id; Ed.drag = { k: 'open', o, r: Obj.room(p, o.room), u: o.u, m, wall: o.wall, room: o.room }; return 'open'; }
      const r = Obj.roomAt(p, Ed.f, m); if (r && (Ed.sel === r.id)) { Ed.drag = { k: 'room', r, m, from: clone(r.pts), free: p.pts.filter(t => t.room === r.id && t.wall == null).map(t => [t, t.x, t.y]) }; return 'room'; }
      return 'pan';
    }
    const t = Ed.hitPt(q, 26) || Ed.hitMark(q); if (t && !(Ed.arm && !mouse) && (mouse || Ed.sel === t.id)) { Ed.sel = t.id; const s = Obj.pos(p, t), F = Frames.at(p, t); Ed.drag = { k: 'pt', t, fr: F && F.pts.length > 1 ? F.pts : null, m, from: P(s.x, s.y), was: { room: t.room, wall: t.wall, u: t.u, x: t.x, y: t.y } }; Ed.dock(); return 'pt'; }
    return 'pan';
  },
  move(q) {
    const d = Ed.drag, m = toM(Ed.V, q); if (!d) return; const p = Ed.p, sn = 9 / Ed.V.s;
    if (d.k === 'rect') { let x0 = Math.min(d.a.x, m.x), x1 = Math.max(d.a.x, m.x), y0 = Math.min(d.a.y, m.y), y1 = Math.max(d.a.y, m.y); const S_ = Ed.edges(null), sx = v => Ed.snapTo(v, S_.x, sn * 1.4), sy = v => Ed.snapTo(v, S_.y, sn * 1.4); d.rect = { x0: sx(x0), x1: sx(x1), y0: sy(y0), y1: sy(y1) }; }
    if (d.k === 'room') { const b0 = Geo.bounds(d.from), S_ = Ed.edges(d.r), pick = (a, b, L) => { let best = null; for (const v of L) for (const e of [a, b]) { const k = v - e; if (Math.abs(k) < sn * 1.5 && (!best || Math.abs(k) < Math.abs(best))) best = k; } return best; }; let dx = m.x - d.m.x, dy = m.y - d.m.y; const kx = pick(b0.x0 + dx, b0.x1 + dx, S_.x), ky = pick(b0.y0 + dy, b0.y1 + dy, S_.y); dx = kx != null ? dx + kx : rnd(dx, 0.05); dy = ky != null ? dy + ky : rnd(dy, 0.05); d.r.pts = Geo.move(d.from, dx, dy); for (const [t, x, y] of d.free) { t.x = rnd(x + dx); t.y = rnd(y + dy); } }
    if (d.k === 'wall') { const old = d.from.find(x => x[0] === d.r)[1], F = Geo.frame(old, d.i); let k = (m.x - d.m.x) * F.nx + (m.y - d.m.y) * F.ny; const ax = Math.abs(F.nx) > .99 ? 'x' : Math.abs(F.ny) > .99 ? 'y' : null, base = ax && F.a[ax]; if (ax) { const sg = F['n' + ax], S_ = Ed.edges(d.r, true), v = Ed.snapTo(base + k * sg, S_[ax], sn); k = (v - base) / sg; } else k = rnd(k, 0.01); Ed.shiftWall(d, k); }
    if (d.k === 'open') { const w = Ed.nearWall(m, d.o.room); if (w) { const L_ = Geo.wall(w.r.pts, w.i); if (L_ >= d.o.w + 0.04) { d.o.room = w.r.id; d.o.wall = w.i; d.o.u = clamp(rnd(w.u, 0.05), d.o.w / 2 + 0.02, L_ - d.o.w / 2 - 0.02); } } }
    if (d.k === 'pt') { const to = P(d.from.x + m.x - d.m.x, d.from.y + m.y - d.m.y); d.guides = d.fr ? Ed.moveFrame(d.fr, m) : Ed.attach(d.t, PT[d.t.type].wall ? m : to, null, m); }
  },
  drop() {
    const d = Ed.drag; Ed.drag = null; if (!d) return;
    if (d.k === 'rect') { const r = d.rect; if (!r || r.x1 - r.x0 < 0.5 || r.y1 - r.y0 < 0.5) { Ed.draw(); return toast(tr`Слишком маленькая комната`); } Ed.arm = null; return Ed.roomSheet(null, r); }
    if (d.k === 'room' || d.k === 'wall') for (const r of p_rooms()) Ed.pullIn(r); Ed.commit(); if (d.k === 'pt') Ed.sayFrame(d.t, d.fr ? d.fr.length : 1);
    function p_rooms() { return Obj.rooms(Ed.p, Ed.f); }
  },
  cancel() { if (Ed.drag) { Object.assign(Ed.p, JSON.parse(Ed.snap0)); Ed.drag = null; Ed.draw(); } },

  // ---------- комнаты ----------
  /** Линии, к которым прилипают стены: край соседа через перегородку и вровень с соседом. */
  edges(skip, wall) { const x = [], y = []; for (const r of Obj.rooms(Ed.p, Ed.f)) { if (r === skip) continue; const b = Geo.bounds(r.pts); x.push(b.x0, b.x1, b.x1 + GAP, b.x0 - GAP); y.push(b.y0, b.y1, b.y1 + GAP, b.y0 - GAP); } return { x, y }; },
  snapTo(v, L, d) { let b = null; for (const e of L) if (Math.abs(e - v) < d && (b == null || Math.abs(e - v) < Math.abs(b - v))) b = e; return b != null ? b : rnd(v, 0.05); },
  /** Запомнить место точек и проёмов, чтобы после сдвига стен они остались на месте. */
  holdAll() { const m = new Map(); for (const t of Ed.p.pts) if (t.wall != null) m.set(t, Obj.pos(Ed.p, t)); for (const o of Ed.p.opens) { const r = Obj.room(Ed.p, o.room); m.set(o, Geo.at(r.pts, o.wall, o.u)); } return m; },
  place(m, r) { for (const [t, q] of m) { if (t.room !== r.id) continue; const f = Geo.frame(r.pts, t.wall), u = (q.x - f.a.x) * f.dx + (q.y - f.a.y) * f.dy, h = t.w && t.kind ? Math.min(t.w / 2, f.len / 2) : 0.05; t.u = rnd(clamp(u, h, Math.max(h, f.len - h))); } },
  /** Сдвинуть стену: вместе с ней — стены соседей, которые к ней прижаты. */
  shiftWall(d, k) {
    for (const [r, pts] of d.from) r.pts = clone(pts); const F = Geo.frame(d.r.pts, d.i), mv = (r, i, k) => { const f = Geo.frame(r.pts, i), n = r.pts.length, a = r.pts[i], b = r.pts[(i + 1) % n]; a.x = rnd(a.x + f.nx * k, 0.001); a.y = rnd(a.y + f.ny * k, 0.001); b.x = rnd(b.x + f.nx * k, 0.001); b.y = rnd(b.y + f.ny * k, 0.001); };
    const nb = []; for (const r of Obj.rooms(Ed.p, d.r.f)) if (r !== d.r) r.pts.forEach((_, j) => { const g = Geo.frame(r.pts, j); if (F.dx * g.dx + F.dy * g.dy > -.99) return; const off = -((g.a.x - F.a.x) * F.nx + (g.a.y - F.a.y) * F.ny); if (off < -0.02 || off > 0.32) return; const u0 = (g.b.x - F.a.x) * F.dx + (g.b.y - F.a.y) * F.dy, u1 = u0 + g.len; if (Math.min(u1, F.len) - Math.max(u0, 0) > g.len * 0.8) nb.push([r, j]); });
    const room = (r, i) => { const f = Geo.frame(r.pts, i); let m = Infinity; r.pts.forEach(q => { const t = (q.x - f.a.x) * f.nx + (q.y - f.a.y) * f.ny; if (t > 0.01) m = Math.min(m, t); }); return Math.max(0, m - 0.6); };
    k = Math.min(k, room(d.r, d.i)); for (const [r, j] of nb) k = Math.max(k, -room(r, j)); mv(d.r, d.i, k); for (const [r, j] of nb) mv(r, j, -k); for (const r of [d.r, ...nb.map(x => x[0])]) Ed.place(d.pos, r);
  },
  /** Точки, оказавшиеся за стеной, вернуть в комнату; комнату точек — уточнить. */
  pullIn(r) { for (const t of Ed.p.pts) if (t.f === r.f && t.wall == null) { if (t.room === r.id && !Geo.inside(r.pts, t)) { const o = Obj.roomAt(Ed.p, r.f, t); if (o) t.room = o.id; else { const n = Geo.nearWall(r.pts, t), q = Geo.at(r.pts, n.i, n.u, 0.2); t.x = rnd(q.x); t.y = rnd(q.y); } } else if (!t.room && Geo.inside(r.pts, t)) t.room = r.id; } },
  /** Новый размер стены с клавиатуры: комната растёт, соседи отодвигаются и сохраняют свои размеры. */
  setWall(r, i, len) {
    const pos = Ed.holdAll(), n = r.pts.length, F = Geo.frame(r.pts, i), k = len - F.len; if (Math.abs(k) < 0.001) return; const B = Geo.bounds(r.pts);
    // двигаем всё, что дальше по направлению стены от её начала (вправо или вниз)
    const fwd = F.dx + F.dy > 0, o = fwd ? F.a : F.b, dir = fwd ? P(F.dx, F.dy) : P(-F.dx, -F.dy), lim = F.len / 2; const M = r.pts.map(q => (q.x - o.x) * dir.x + (q.y - o.y) * dir.y > lim); r.pts = r.pts.map((q, j) => M[j] ? P(rnd(q.x + dir.x * k, 0.001), rnd(q.y + dir.y * k, 0.001)) : q);
    if (Geo.selfCross(r.pts) || Geo.area(r.pts) < 0.3) { toast(tr`Такой размер не получится`); Object.assign(Ed.p, JSON.parse(Ed.snap0)); return false; } Ed.place(pos, r); Ed.push(r, Math.abs(dir.x) > .5 ? 'x' : 'y', k, B); for (const q of Obj.rooms(Ed.p, r.f)) Ed.pullIn(q); return true;
  },
  shiftRoom(r, dx, dy) { r.pts = Geo.move(r.pts, dx, dy); for (const t of Ed.p.pts) if (t.room === r.id && t.wall == null) { t.x = rnd(t.x + dx); t.y = rnd(t.y + dy); } },
  /** Раздвинуть комнаты по оси, если новая на них наехала; при уменьшении — подтянуть прижатых соседей. */
  push(r, ax, k, was) {
    const rs = Obj.rooms(Ed.p, r.f), a0 = ax + '0', a1 = ax + '1', mv = (q, d) => Ed.shiftRoom(q, ax === 'x' ? d : 0, ax === 'y' ? d : 0);
    if (k > 0) { const Q = [r]; let n = 0; while (Q.length && n++ < 80) { const a = Q.shift(), A_ = Geo.bounds(a.pts); for (const b of rs) { if (b === a || b === r) continue; const B_ = Geo.bounds(b.pts), g = P(Math.min(A_.x1, B_.x1) - Math.max(A_.x0, B_.x0), Math.min(A_.y1, B_.y1) - Math.max(A_.y0, B_.y0)), cross = ax === 'x' ? g.y : g.x, along = ax === 'x' ? g.x : g.y; if (cross > 0.03 && along > -GAP + 0.01 && B_[a0] + B_[a1] > A_[a0] + A_[a1]) { mv(b, A_[a1] + GAP - B_[a0]); Q.push(b); } } } }
    else { const mvd = rs.filter(b => b !== r && Geo.bounds(b.pts)[a0] >= was[a1] - 0.01), rest = rs.filter(b => !mvd.includes(b)); const touch_ = mvd.some(b => { const B_ = Geo.bounds(b.pts); return Math.abs(B_[a0] - was[a1] - GAP) < 0.03; }); if (!touch_) return; const old = mvd.map(b => clone(b.pts)); mvd.forEach(b => mv(b, k)); if (mvd.some(b => rest.some(c => Geo.overlap(b.pts, c.pts, 0.02)))) mvd.forEach((b, i) => { mv(b, -k); b.pts = old[i]; }); }
  },
  /** Свободное место рядом с уже начерченными комнатами. */
  spot(w, h) {
    const rs = Obj.rooms(Ed.p, Ed.f); if (!rs.length) return P(0, 0); const all = Geo.bounds(rs.flatMap(r => r.pts)); let best = null;
    for (const r of rs) { const b = Geo.bounds(r.pts); for (const [x, y] of [[b.x1 + GAP, b.y0], [b.x1 + GAP, b.y1 - h], [b.x0, b.y1 + GAP], [b.x1 - w, b.y1 + GAP], [b.x0 - GAP - w, b.y0], [b.x0, b.y0 - GAP - h]]) { const q = Geo.rect(w, h, x, y); if (rs.some(o => { const c = Geo.bounds(o.pts); return Math.min(c.x1, x + w) - Math.max(c.x0, x) > 0.02 - GAP * .5 && Math.min(c.y1, y + h) - Math.max(c.y0, y) > 0.02 - GAP * .5; })) continue; const n = Geo.bounds(q.concat(P(all.x0, all.y0), P(all.x1, all.y1))), k = n.w * n.h + Math.abs(n.w - n.h) * .3; if (!best || k < best[0] - 1e-6) best = [k, x, y]; } }
    return best ? P(rnd(best[1], .001), rnd(best[2], .001)) : P(all.x1 + GAP, all.y0);
  },
  freeName(type) { const L = ROOM[type].names, used = Ed.p.rooms.map(r => r.t); return L.find(n => !used.includes(n)) || `${L[L.length - 1]} ${used.filter(n => n.startsWith(L[L.length - 1])).length + 1}`; },
  /** Лист комнаты: тип, имя, размеры. rect — уже нарисованный прямоугольник. */
  roomSheet(r, rect) {
    const f = { type: r ? r.type : Ed.last, t: r ? r.t : '', w: rect ? rect.x1 - rect.x0 : 0, h: rect ? rect.y1 - rect.y0 : 0 }; if (!r && !rect) { f.w = ROOM[f.type].w; f.h = ROOM[f.type].h; } if (!r) f.t = Ed.freeName(f.type);
    const body = () => `${shHead(r ? tr`Комната` : tr`Новая комната`)}<div class="chips">${Object.entries(ROOM).filter(([k]) => Ed.p.kind === 'house' || !['garage', 'stairs', 'out', 'tech'].includes(k) || k === f.type).map(([k, d]) => `<button class="chip ${f.type === k ? 'on' : ''}" data-s="type" data-k="${k}">${d.t}</button>`).join('')}</div>
      <label class="fld">${tr`Название`}<input class="in" id="rN" value="${esc(f.t)}" autocomplete="off"></label><div class="chips">${ROOM[f.type].names.length > 1 ? ROOM[f.type].names.map(n => `<button class="chip ${f.t === n ? 'on' : ''}" data-s="name" data-k="${n}">${n}</button>`).join('') : ''}</div>
      ${r ? '' : `<div class="g2"><label class="fld">${tr`Ширина, м`}<input class="in n" id="rW" inputmode="decimal" value="${numTxt(rnd(f.w, 0.01))}"></label><label class="fld">${tr`Длина, м`}<input class="in n" id="rH" inputmode="decimal" value="${numTxt(rnd(f.h, 0.01))}"></label></div><p class="sm">${tr`Можно в метрах «3,45» или в сантиметрах «345».`}</p>`}<button class="btn p" data-s="ok">${r ? tr`Готово` : tr`Добавить`}</button>`;
    sheet(body(), (k, close, box, b) => {
      f.t = $('#rN', box).value; if (!r) { f.w = parseLen($('#rW', box).value) || f.w; f.h = parseLen($('#rH', box).value) || f.h; }
      if (k === 'type') { const was = f.type; f.type = b.dataset.k; if (!f.t || ROOM[was].names.some(n => f.t.startsWith(n))) f.t = Ed.freeName(f.type); if (!r && !rect) { f.w = ROOM[f.type].w; f.h = ROOM[f.type].h; } } if (k === 'name') f.t = b.dataset.k;
      if (k === 'ok') {
        close(); Ed.last = f.type; if (r) { r.type = f.type; r.t = f.t.trim() || ROOM[f.type].names[0]; return Ed.commit(); }
        const w = clamp(f.w, 0.4, 40), h = clamp(f.h, 0.4, 40), q = rect ? P(rect.x0, rect.y0) : Ed.spot(w, h), n = { id: uid(), f: Ed.f, type: f.type, t: f.t.trim() || ROOM[f.type].names[0], pts: Geo.rect(w, h, q.x, q.y).map(a => P(rnd(a.x, 0.001), rnd(a.y, 0.001))) };
        Ed.p.rooms.push(n); Ed.sel = n.id; Ed.commit(); if (!rect) Ed.fit(); return;
      } const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y;
    }, { closed: () => Ed.draw() });
  },
  askWall(r, i) { const l = Geo.wall(r.pts, i); sheet(`${shHead(tr`Стена ${Geo.wallName(r.pts, i)}`, esc(r.t))}<label class="fld">${tr`Длина, м`}<input class="in" id="wL" inputmode="decimal" value="${numTxt(rnd(l, 0.001))}"></label><p class="sm">${tr`Соседние комнаты подвинутся, их размеры не изменятся.`}</p><button class="btn p" data-s="ok">${tr`Готово`}</button>`, (k, close, box) => { const v = parseLen($('#wL', box).value); close(); if (v && v >= 0.2 && v <= 60) { if (Ed.setWall(r, i, v) !== false) Ed.commit(); else Ed.draw(); } }, { open: b => { const x = $('#wL', b); x.focus(); x.select(); } }); },
  /** Вырезать угол: комната становится Г-образной. */
  cutSheet(r) {
    const B = Geo.bounds(r.pts), f = { c: 2, w: rnd(B.w / 3, 0.05), h: rnd(B.h / 3, 0.05) }, body = () => `${shHead(tr`Вырезать угол`, tr`Комната станет Г-образной.`)}<div class="g2">${[[0, tr`Верхний левый`], [1, tr`Верхний правый`], [3, tr`Нижний левый`], [2, tr`Нижний правый`]].map(([k, t]) => `<button class="btn ${f.c === k ? 'p' : ''}" data-s="c" data-k="${k}">${t}</button>`).join('')}</div><div class="g2"><label class="fld">${tr`По ширине, м`}<input class="in n" id="cW" inputmode="decimal" value="${numTxt(f.w)}"></label><label class="fld">${tr`По длине, м`}<input class="in n" id="cH" inputmode="decimal" value="${numTxt(f.h)}"></label></div><button class="btn p" data-s="ok">${tr`Вырезать`}</button>`;
    sheet(body(), (k, close, box, b) => {
      f.w = parseLen($('#cW', box).value) || f.w; f.h = parseLen($('#cH', box).value) || f.h; if (k === 'c') { f.c = +b.dataset.k; box.innerHTML = body(); return; }
      const w = Math.min(f.w, B.w - 0.4), h = Math.min(f.h, B.h - 0.4), i = f.c, q = r.pts[i], sx = i === 0 || i === 3 ? 1 : -1, sy = i < 2 ? 1 : -1, H = P(q.x + sx * w, q.y), V_ = P(q.x, q.y + sy * h), I_ = P(q.x + sx * w, q.y + sy * h), pos = Ed.holdAll(), old = r.pts.map(a => ({ ...a }));
      r.pts = r.pts.flatMap((a, j) => j !== i ? [a] : i % 2 === 0 ? [V_, I_, H] : [H, I_, V_]).map(a => P(rnd(a.x, .001), rnd(a.y, .001))); close(); Ed.rebind(r, old, pos); Ed.commit();
    });
  },
  /** Номера стен изменились: найти каждой точке и проёму ближайшую стену того же направления. */
  rebind(r, old, pos) { for (const [t, q] of pos) { if (t.room !== r.id) continue; const F = Geo.frame(old, t.wall); let b = null; r.pts.forEach((_, i) => { const f = Geo.frame(r.pts, i), n = Geo.near(f.a, f.b, q), k = n.d + (Math.abs(f.dx * F.dx + f.dy * F.dy) > .9 ? 0 : 1.5); if (!b || k < b[0]) b = [k, i, n.t * f.len]; }); t.wall = b[1]; t.u = rnd(b[2]); } Ed.pullIn(r); },

  // ---------- проёмы ----------
  nearWall(m, prefer) { let b = null; for (const r of Obj.rooms(Ed.p, Ed.f)) { const n = Geo.nearWall(r.pts, m); if (!n) continue; const k = n.d - (r.id === prefer ? 0.1 : 0) + (r.type === 'balcony' ? .02 : 0); if (!b || k < b.k) b = { k, d: n.d, r, i: n.i, u: n.u }; } return b && b.d < Math.max(0.5, 26 / Ed.V.s) ? b : null; },
  putOpen(kind, m) { const w = Ed.nearWall(m); if (!w) return null; const L = Geo.wall(w.r.pts, w.i); let wd = kind === 'win' ? 1.5 : kind === 'pass' ? 1 : ROOM[w.r.type].wet ? 0.7 : 0.8; wd = Math.min(wd, L - 0.1); if (wd < 0.3) return null; const o = { id: uid(), room: w.r.id, wall: w.i, u: rnd(clamp(w.u, wd / 2 + 0.05, L - wd / 2 - 0.05), 0.01), w: rnd(wd), kind }; Ed.p.opens.push(o); return o; },

  // ---------- точки ----------
  /** Поставить точку: стенная прилипает к ближайшей стене комнаты, потолочная — туда, куда нажали. */
  put(type, m) {
    const p = Ed.p, d = PT[type], r = Obj.roomAt(p, Ed.f, m) || (Ed.nearWall(m) || {}).r; if (!r) return null; const old = d.one && p.pts.find(t => t.type === type), t = old || { id: uid(), type, f: Ed.f, room: r.id, wall: null, u: 0, x: m.x, y: m.y }; if (old) t.f = Ed.f;
    t.room = r.id; if (!old) p.pts.push(t); Ed.attach(t, m, r); if (type === 'warm') t.area = rnd(Math.max(1, Geo.area(r.pts) * 0.7), 0.5); if (type === 'led') Led.fresh(p, t); if (d.cat === 'mark' && !d.fur) { const n = Geo.nearWall(r.pts, m), F = Geo.frame(r.pts, n.i); t.rot = Math.abs(F.dx) < .5; Ed.attach(t, m, r); } return t;
  },
  /** Прижать мебель и ориентиры к стенам комнаты и друг к другу: край, который почти у стены или за ней, встаёт вплотную. */
  hug(t, tight = 0.12) {
    const p = Ed.p, r = Obj.room(p, t.room); if (!r) return; const gap = PT[t.type].fur ? 0.01 : 0.02, e = Math.max(tight, 9 / (Ed.V ? Ed.V.s : 46)), M_ = markSize(t);
    for (const ax of ['x', 'y']) {
      const o = ax === 'x' ? 'y' : 'x', a = (ax === 'x' ? M_.w : M_.d) / 2, b = (ax === 'x' ? M_.d : M_.w) / 2; let best = null; const add = (c, d) => { if (!best || d < best[0]) best = [d, c]; };
      r.pts.forEach((_, i) => { const F = Geo.frame(r.pts, i), n = F['n' + ax]; if (Math.abs(n) < 0.99 || Math.min(Math.max(F.a[o], F.b[o]), t[o] + b) - Math.max(Math.min(F.a[o], F.b[o]), t[o] - b) < 0.05) return; const s = Math.sign(n), c = F.a[ax] + s * (a + gap), k = (t[ax] - c) * s; if (k < e && k > -2 * a - 0.4) add(c, Math.abs(k)); });
      if (!best) for (const q of p.pts) { if (q === t || q.room !== t.room || ptCat(q) !== 'mark' || q.type === 'gas') continue; const m = markSize(q), h = (ax === 'x' ? m.w : m.d) / 2, w = (ax === 'x' ? m.d : m.w) / 2; if (Math.abs(q[o] - t[o]) > b + w + 0.02) continue; for (const c of [q[ax] - h - a, q[ax] + h + a, q[ax]]) if (Math.abs(t[ax] - c) < 0.07) add(c, Math.abs(t[ax] - c)); } // бок к боку или середина к середине
      if (best) t[ax] = rnd(best[1], 0.001);
    }
  },
  /** Привязать точку к плану под пальцем m. Возвращает направляющие для показа. fg — где сам палец, если m — середина предмета. */
  attach(t, m, room, fg = m) {
    const p = Ed.p, d = PT[t.type], sn = 8 / Ed.V.s, G = [];
    if (d.wall) {
      const r = room || Obj.roomAt(p, Ed.f, m) || (Ed.nearWall(m, t.room) || {}).r || Obj.room(p, t.room); if (!r) return G; const n = Geo.nearWall(r.pts, m), L = Geo.wall(r.pts, n.i), F = Geo.frame(r.pts, n.i); let u = n.u, s = null; const c = [[L / 2, 1]];
      for (const x of p.pts) if (x !== t && x.f === t.f) { const q = Obj.pos(p, x); if (x.room === r.id && x.wall === n.i) c.push([x.u, 0]); else if (x.room === r.id || x.wall != null) { const v = (q.x - F.a.x) * F.dx + (q.y - F.a.y) * F.dy; if (v > 0 && v < L && x.room === r.id) c.push([v, 0]); } }
      const fr = Frames.snap(p, [t], r.id, n.i, n.u, Obj.z(p, { ...t, f: r.f }), Math.max(0.1, 14 / Ed.V.s), 0.031, true); // рядом рамка на той же высоте — встаём в неё
      if (fr) { t.room = r.id; t.wall = n.i; t.f = r.f; t.u = fr.u; const w = Frames.posts(t) * POST / 2; if (fr.u - w > 0 && fr.u + w < L) { t.u = rnd(fr.u, 0.001); const q = Obj.pos(p, t); t.x = rnd(q.x, 0.001); t.y = rnd(q.y, 0.001); return G; } }
      for (const [v] of c) if (Math.abs(v - u) < sn && (s == null || Math.abs(v - u) < Math.abs(s - u))) s = v; u = s != null ? s : rnd(u, 0.05);
      for (const o of Obj.doors(p, r)) if (o.wall === n.i && o.o.kind !== 'win' && Math.abs(o.u - u) < o.w / 2 + 0.08) u = o.u + (u < o.u && o.u - o.w / 2 > 0.2 || o.u + o.w / 2 > L - 0.2 ? -1 : 1) * (o.w / 2 + 0.15);
      if (Frames.can(t)) { const z = Obj.z(p, { ...t, f: r.f }), k = Frames.posts(t); for (const f of Frames.of({ ...p, pts: p.pts.filter(x => x !== t) })) { const w = (k + 1) / 2 * POST; if (f.v && f.room === r.id && f.wall === n.i && Math.abs(f.z - z) < (f.n + 1) / 2 * POST - 0.01 && Math.abs(f.u - u) < w) { u = f.u + (n.u < f.u && f.u - w - k * POST / 2 > 0.05 || f.u + w + k * POST / 2 > L - 0.05 ? -1 : 1) * (w + 0.05); s = null; } } } // на вертикальную рамку не ложимся, встаём рядом
      t.room = r.id; t.wall = n.i; t.u = rnd(clamp(u, 0.05, Math.max(0.05, L - 0.05))); const q = Obj.pos(p, t); t.x = rnd(q.x); t.y = rnd(q.y); t.f = r.f; if (s != null) { const a = Geo.at(r.pts, n.i, u, 0), b = Geo.at(r.pts, n.i, u, 40), h = Geo.bounds(r.pts); G.push([a, P(clamp(b.x, h.x0, h.x1), clamp(b.y, h.y0, h.y1))]); }
    } else if (d.cat === 'mark') {
      const r = room || Obj.roomAt(p, Ed.f, fg) || Obj.roomAt(p, Ed.f, m); t.x = rnd(m.x, 0.001); t.y = rnd(m.y, 0.001); if (r) {
        t.room = r.id; if (!d.fur) { Ed.hug(t, 0.18); return G; }
        // мебель встаёт спинкой к стене, у которой палец; повёрнутую руками не трогаем
        const back = () => { const M_ = markSize(t), k = t.dir || 0, B = P(t.x + [0, 1, 0, -1][k] * M_.w / 2, t.y + [-1, 0, 1, 0][k] * M_.d / 2); return r.pts.some((_, i) => { const F = Geo.frame(r.pts, i), n = Geo.near(F.a, F.b, B); return n.d < 0.03 && Math.abs(F.nx - [0, -1, 0, 1][k]) + Math.abs(F.ny - [1, 0, -1, 0][k]) < 0.1; }); };
        if (t.dir == null) t.dir = 0; else Ed.hug(t); const n = Geo.nearWall(r.pts, fg), F = Geo.frame(r.pts, n.i); if (!t.fix && (room || n.d < 0.5 && !back())) { t.dir = Math.abs(F.nx) > Math.abs(F.ny) ? (F.nx < 0 ? 1 : 3) : F.ny > 0 ? 0 : 2; t.x = rnd(m.x, 0.001); t.y = rnd(m.y, 0.001); } Ed.hug(t);
      }
    } else {
      const r = room || Obj.roomAt(p, Ed.f, m); let x = rnd(m.x, 0.05), y = rnd(m.y, 0.05); if (r) { const b = Geo.bounds(r.pts), X = [[(b.x0 + b.x1) / 2, null]], Y = [[(b.y0 + b.y1) / 2, null]]; for (const q of p.pts) if (q !== t && q.f === t.f && q.wall == null && ptCat(q) !== 'mark' && q.room === r.id) { X.push([q.x, q]); Y.push([q.y, q]); } const pick = (v, L) => { let s = null; for (const e of L) if (Math.abs(e[0] - v) < sn && (!s || Math.abs(e[0] - v) < Math.abs(s[0] - v))) s = e; return s; }, sx = pick(m.x, X), sy = pick(m.y, Y); if (sx) { x = sx[0]; G.push([P(x, b.y0), P(x, b.y1)]); } if (sy) { y = sy[0]; G.push([P(b.x0, y), P(b.x1, y)]); } t.room = r.id; } else if (Ed.drag) t.room = null; t.x = rnd(x); t.y = rnd(y);
    }
    return G;
  },
  /** Двигать рамку целиком: вдоль стены или на другую стену. */
  moveFrame(l, m) {
    const p = Ed.p, r = Obj.roomAt(p, Ed.f, m) || (Ed.nearWall(m, l[0].room) || {}).r || Obj.room(p, l[0].room), n = Geo.nearWall(r.pts, m), L = Geo.wall(r.pts, n.i), v = l.every(t => t.vt) ? 1 : 0, w = v ? POST : sum(l, Frames.posts) * POST; if (w > L) return [];
    let u = rnd(n.u, 0.05); for (const o of Obj.doors(p, r)) if (o.wall === n.i && o.o.kind !== 'win' && Math.abs(o.u - u) < o.w / 2 + 0.08) u = o.u + (u < o.u && o.u - o.w / 2 > 0.2 || o.u + o.w / 2 > L - 0.2 ? -1 : 1) * (o.w / 2 + 0.05 + w / 2);
    const s = !v && Frames.snap(p, l, r.id, n.i, n.u, Obj.z(p, l[0]), Math.max(0.1, 14 / Ed.V.s), 0.031, true); for (const t of l) { t.room = r.id; t.wall = n.i; t.f = r.f; } Frames.lay(p, l, s ? s.u : u, v); return [];
  },
  /** Сказать, что точка встала в общую рамку. */
  sayFrame(t, was) { const F = Frames.at(Ed.p, t); if (F && F.pts.length > was) toast(tr`Общая рамка: ${cnt(F.n, tr`пост`, 'поста', 'постов')}`); },
  /** Изменить точку, не разорвав рамку: соседи подвинутся. Возвращает false, если рамка вышла бы длиннее пяти постов. */
  inFrame(t, f) {
    const p = Ed.p, F = Frames.at(p, t); if (!F || F.pts.length < 2) { f(); return true; } const left = F.u - F.n * POST / 2, up = F.z + F.n * POST / 2, was = clone(t); f(); const l = F.pts.filter(x => p.pts.includes(x)), n = sum(l, Frames.posts);
    if (n > FRMAX) { for (const k in t) delete t[k]; Object.assign(t, was); toast(tr`В рамке не больше ${FRMAX} постов`); return false; } if (l.length && l.every(Frames.can)) { if (F.v && n > 1) Frames.lay(p, l, F.u, 1, up - n * POST / 2); else Frames.lay(p, l, F.v ? F.u : left + n * POST / 2); } return true;
  },
  toggleLink(lamp) {
    const p = Ed.p, a = Ed.arm, sw = by(p.pts, a.sw), c = calc(p), mine = mates(p, c.links, sw).slice(); if (!mine.includes(sw)) mine.push(sw);
    // у остальных выключателей закрепить то, что уже есть, чтобы связи не перескочили
    for (const s of p.pts.filter(isSw)) if (!s.links) { s.links = {}; (c.links.get(s.id) || []).forEach((l, i) => l.forEach(id => { s.links[id] = i; })); }
    const has = sw.links[lamp.id] === a.gang; for (const s of mine) { if (has) delete s.links[lamp.id]; else s.links[lamp.id] = a.gang; } if (!has) for (const s of p.pts.filter(isSw)) if (!mine.includes(s) && !isMulti(s)) delete s.links[lamp.id]; Ed.commit();
  },
};
VIEWS.plan = s => Ed.open(s);
