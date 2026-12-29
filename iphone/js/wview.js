'use strict';
// Экран «Щит с проводами»: щит крупно, нажатия на автоматы, неисправности, сборка по шагам и план без напряжения.

let wv = null, wRaf = 0; // состояние экрана и кадр движения
const wvNew = (p, c) => { const W = Wiring.of(p, c), S = wStart(W); return { id: p.id, c, W, S, R: wSolve(W, S), mode: 'try', step: 0, msg: null, sel: null, wire: null, V: null, PV: null, f: p.floors[0].id, hit: null }; };

VIEWS.wir = s => {
  const p = proj(s.id), c = calc(p); hd.innerHTML = head(tr`Щит с проводами`, esc(p.name || kindT(p)), `<button class="ib" data-a="docOpen" data-k="wir" aria-label="PDF">${I.share}</button>${themeBtn()}`);
  if (!c.w.panel || !c.groups.length) { mn.innerHTML = `<div class="card empty" style="margin:14px">${mark()}<b>${tr`Рисовать пока нечего`}</b><span class="sm">${tr`Поставьте на план щит и точки: линии, автоматы и провода появятся сами.`}</span></div>`; return; }
  if (!wv || wv.id !== p.id || wv.c !== c) { const o = wv && wv.id === p.id ? wv : null; wv = wvNew(p, c); if (o) Object.assign(wv, { mode: o.mode, f: p.floors.some(x => x.id === o.f) ? o.f : wv.f, V: o.W.rows.length === wv.W.rows.length ? o.V : null }); }
  let near = null; if (s.line) { near = wv.sel = wv.W.cards.find(q => q.g && q.g.key === s.line) || null; wv.msg = null; if (near) wv.mode = 'try'; s.line = null; }
  mn.innerHTML = `<div class="pmodes">${seg('wvMode', [['try', tr`Проверить`], ['steps', tr`По шагам`], ['plan', tr`План`]], wv.mode)}</div><div class="pbox"><canvas id="wcv" role="img" aria-label="${tr`Щит с проводами`}"></canvas><canvas id="wov" style="pointer-events:none"></canvas><div class="fabs"><button class="fab" data-a="wvZoom" data-k="1.45" aria-label="${tr`Крупнее`}">+</button><button class="fab" data-a="wvZoom" data-k="0.69" aria-label="${tr`Мельче`}">−</button><button class="fab" data-a="wvFit" aria-label="${tr`Показать целиком`}">${I.fit}</button></div></div><div class="dock" id="wDk" aria-live="polite"></div>`;
  wvBind($('#wcv')); wvDock(); const ro = window.ResizeObserver && new ResizeObserver(() => { if (!$('#wcv')) return ro.disconnect(); if (wv && wvV()) wvDraw(); }); if (ro) ro.observe($('.pbox')); paint(() => { if (wv.mode === 'plan' ? !wv.PV : !wv.V) wvFit(); else wvDraw(); if (near) wvNear(near); if (wv.mode === 'steps' && !wv.was) { wv.was = 1; wvLook(); } });
};

// ---------- вид: сдвиг, масштаб, рисование ----------
const wvPlan = () => wv.mode === 'plan', wvV = () => wvPlan() ? wv.PV : wv.V, wvSet = V => { if (wvPlan()) wv.PV = V; else wv.V = V; };
const wvSize = () => { const b = $('.pbox'); return [b.clientWidth, b.clientHeight]; };
function wvFit() { const [w, h] = wvSize(), p = proj(wv.id); if (!w) return; if (wvPlan()) wv.PV = fitView(p, wv.f, w, h, [26, 30, 30, 30]); else { const F = wFit(wv.W, w, 4), s = w > h ? Math.min(F.s, Math.max(1.25, (h - 8) / (F.h / F.s))) : F.s; wv.V = { s, ox: F.ox * s / F.s + (w - (w - 8) * s / F.s) / 2 - 4 * s / F.s, oy: F.oy }; const b = wBox(wv.W); wv.V.ox = (w - (b.x1 - b.x0) * WMM * s) / 2 - b.x0 * WMM * s; wv.V.oy = 4 - b.y0 * WMM * s; } wvDraw(); }
/** Не дать щиту уехать за край. */
function wvKeep(V) { if (wvPlan()) return V; const [w, h] = wvSize(), b = wBox(wv.W), k = WMM * V.s, W_ = (b.x1 - b.x0) * k, H_ = (b.y1 - b.y0) * k, m = 70, lim = (o, lo, hi) => clamp(o, Math.min(lo, hi), Math.max(lo, hi)); return { s: V.s, ox: lim(V.ox + b.x0 * k, W_ > w ? w - W_ - m : 0, W_ > w ? m : w - W_) - b.x0 * k, oy: lim(V.oy + b.y0 * k, H_ > h ? h - H_ - m : 0, H_ > h ? m : h - H_) - b.y0 * k }; }
let wvQ = 0; const wvDraw = () => { if (wvQ) return; wvQ = requestAnimationFrame(() => { wvQ = 0; wvBase(); wvLoop(); }); };
function wvBase() {
  const cv = $('#wcv'); if (!cv || !wv) return; const V = wvV(); if (!V) return; const pl = pal(), [g, w, h] = setupCanvas(cv);
  if (wvPlan()) { const p = proj(wv.id), dead = new Set(wv.R.dead.flatMap(q => q.g.pts.map(t => t.id))), sg = wv.sel && wv.sel.g; wv.lay = drawPlan(g, w, h, p, wv.f, V, { pal: pl, calc: wv.c, mode: 'view', k: clamp(V.s / 58, .62, 1.15), nums: true, dead, wires: !!sg, group: sg ? sg.key : null }); return; }
  g.fillStyle = pl.bg; g.fillRect(0, 0, w, h); const k = WMM * V.s, st = wv.mode === 'steps' ? wvSteps()[wv.step] : null, R = wv.R, ph = r => R.pot.get(r); let o;
  if (st) { const on = st.k === 'check', all = new Set(wv.W.dev.map(d => d.id)); o = { off: on ? new Set() : all, hot: () => on, seen: st.seen, imp: () => on, lit: () => on || st.k === 'line' }; }
  else o = { off: wv.hit ? wv.hit.off : wv.S.off, hot: R.hot, volt: () => wv.S.volt ? '380' : '224', clock: wv.S.eve ? '18:30' : '12:00', imp: d => wv.S.imp.has(d.id), lit: c => R.line.get(c.id), sel: wv.sel ? wv.sel.id : null, dead: (w, c) => { if (w.c === 'E') return false; const r = c ? `${c.id}.${w.n}` : w.a; return !ph(r) && !(w.b && !c && ph(w.b)); } };
  drawWired(g, wv.W, V, { pal: pl, ...o, clip: { x0: -V.ox / k, y0: -V.oy / k, x1: (w - V.ox) / k, y1: (h - V.oy) / k } });
}
/** Движение поверх щита: бегущий ток, подсветка выбранного и нового провода, вспышка замыкания. */
function wvLoop() {
  cancelAnimationFrame(wRaf); const cv = $('#wov'); if (!cv || !wv) return; const [g0, w, h] = setupCanvas(cv); if (wvPlan()) return; const q = cv.width / w, V = wv.V, still = matchMedia('(prefers-reduced-motion:reduce)').matches, W = wv.W, dk = isDark(); if (!V) return;
  const flow = new Map(), st = wv.mode === 'steps' ? wvSteps()[wv.step] : null; if (!st || st.k === 'check') { for (const c of W.cards) if (st || wv.R.line.get(c.id)) for (const f of ['L', 'N']) for (const s of c.door ? [] : wPath(W, c)[f]) { const x = s.e.w || s.e.k; if (x && !flow.has(x)) flow.set(x, (s.e.w ? s.a === s.e.w.a : true) === (f === 'L') ? 1 : -1); } }
  const line = x => x.path || (x.y0 != null ? [P(x.x, x.y0), P(x.x, x.y1)] : null), k = WMM * V.s, box = x => { const l = line(x); return l && l.some(a => a.x * k + V.ox > -20 && a.x * k + V.ox < w + 20) && Math.max(...l.map(a => a.y)) * k + V.oy > 0 && Math.min(...l.map(a => a.y)) * k + V.oy < h; }, L = [...flow].filter(([x]) => box(x)), hot = st && st.k !== 'check' ? [...st.now] : wv.wire ? [wv.wire] : [];
  const HC = { short: '#FF3B24', leak: '#FF9A1F', over: '#FF6A1F', surge: '#FF3B24' }; let last = 0;
  const frame = ms => {
    if (!cv.isConnected || $('#wov') !== cv) return; if (ms - last < 30 && last) { wRaf = requestAnimationFrame(frame); return; } last = ms; const t = ms / 1000, H = wv && wv.hit; g0.setTransform(1, 0, 0, 1, 0, 0); g0.clearRect(0, 0, cv.width, cv.height); g0.setTransform(q * V.s, 0, 0, q * V.s, q * V.ox, q * V.oy); g0.lineJoin = 'round'; g0.lineCap = 'round';
    for (const x of hot) { const l = line(x); if (!l) continue; wLine(g0, l); g0.strokeStyle = dk ? 'rgba(255,205,70,.55)' : 'rgba(255,176,0,.5)'; g0.lineWidth = wDia(x.s || 2.5) + 5 + (still ? 0 : Math.sin(t * 5) * 1.2); g0.stroke(); wWire(g0, l, x.c, wDia(x.s || 2.5), { dk }); }
    g0.setLineDash([3, 8]); g0.strokeStyle = `rgba(255,255,255,${V.s < .8 ? .6 : .82})`; g0.lineWidth = Math.max(.75, .9 / V.s); g0.lineCap = 'butt'; for (const [x, d] of L) { wLine(g0, line(x)); g0.lineDashOffset = still ? 0 : -d * t * 26; g0.stroke(); } g0.setLineDash([]); g0.lineCap = 'round';
    if (H) { const a = clamp((ms - (H.t0 = H.t0 || ms)) / H.ms, 0, 1), c = H.c, col = HC[H.k]; for (const [x, f] of c ? (H.k === 'leak' ? ['L'] : ['L', 'N']).flatMap(f => wPath(W, c)[f].map(s => [s.e.w || s.e.k, f])) : L.map(([x, d]) => [x, d > 0 ? 'L' : 'N'])) { const l = x && line(x); if (!l) continue; wLine(g0, l); g0.globalAlpha = .55 + .4 * Math.sin(ms / 45); g0.strokeStyle = col; g0.lineWidth = wDia(x.s || 2.5) + (H.k === 'over' ? 1 + 4 * a : 4); g0.stroke(); g0.globalAlpha = 1; g0.setLineDash([5, 6]); g0.strokeStyle = '#fff'; g0.lineWidth = 1.4; g0.lineDashOffset = -(f === 'L' ? 1 : -1) * t * 160; g0.stroke(); g0.setLineDash([]); }
      if (c) { const X = (c.x0 + c.x1) / 2 * WMM, Y = (W.Y.card[c.r] + .3) * WMM, r = H.k === 'short' ? 15 + 9 * Math.abs(Math.sin(ms / 60)) : 12; g0.fillStyle = H.k === 'short' ? 'rgba(255,220,60,.9)' : col; g0.beginPath(); if (H.k === 'short') for (let i = 0; i < 20; i++) { const u = i * Math.PI / 10, z = i % 2 ? r * .48 : r; g0.lineTo(X + Math.cos(u) * z, Y + Math.sin(u) * z); } else g0.arc(X, Y, r * .8, 0, 7); g0.closePath(); g0.fill(); g0.save(); g0.translate(X - 6.6, Y - 6.6); g0.scale(.55, .55); g0.strokeStyle = '#1D242C'; g0.fillStyle = '#1D242C'; g0.lineWidth = 2; if (H.k === 'leak') g0.stroke(new Path2D('M12 3a2.6 2.6 0 1 0 0 5.200a2.600 2.600 0 1 0 0-5.200M7 21l2-7V11h6v3l2 7M12 11v6')); else if (H.k === 'short') g0.fill(new Path2D('M13 2 5 14h6l-1 8 9-13h-6z')); else g0.stroke(new Path2D('M12 4v9M12 17v1M8 20h8')); g0.restore(); } if (a >= 1) { const f = H.end; wv.hit = null; return f(); } }
    if (still && !H || !L.length && !hot.length && !H) return; wRaf = requestAnimationFrame(frame);
  }; wRaf = requestAnimationFrame(frame);
}
/** Показать кусок щита [x0, y0, x1, y1] в модулях. Плавно, если движение разрешено. */
function wvZoomTo(b, max = 3.4) {
  const [w, h] = wvSize(), B = wBox(wv.W), lo = Math.min(.6, w / ((B.x1 - B.x0) * WMM)), s = clamp(Math.min((w - 36) / ((b[2] - b[0]) * WMM), (h - 60) / ((b[3] - b[1]) * WMM)), lo, max), k = WMM * s, W_ = (B.x1 - B.x0) * k, H_ = (B.y1 - B.y0) * k, to = wvKeep({ s, ox: w / 2 - (b[0] + b[2]) / 2 * k, oy: h / 2 - (b[1] + b[3]) / 2 * k });
  if (W_ <= w + 1) to.ox = (w - W_) / 2 - B.x0 * k; if (H_ <= h) to.oy = (h - H_) / 2 - B.y0 * k; else if ((b[3] - b[1]) * k > h) to.oy = 8 - b[1] * k; wvTo(to); // щит, который помещается, стоит посередине; высокий виден сверху
}
let wvAn = 0; // номер движения: новое касание останавливает прежнее
function wvTo(to) { const id = ++wvAn, from = { ...wv.V }; if (matchMedia('(prefers-reduced-motion:reduce)').matches) { wv.V = to; return wvDraw(); } const t0 = performance.now(), me = wv, go_ = () => { if (id !== wvAn || wv !== me || wvPlan() || !$('#wcv')) return; const a = clamp((performance.now() - t0) / 320, 0, 1), e = a * (2 - a); wv.V = { s: from.s * Math.pow(to.s / from.s, e), ox: 0, oy: 0 }; const r = (wv.V.s - from.s) / ((to.s - from.s) || 1), m = Math.abs(to.s - from.s) < .01 ? e : r; wv.V.ox = from.ox + (to.ox - from.ox) * m; wv.V.oy = from.oy + (to.oy - from.oy) * m; wvBase(); if (a < 1) requestAnimationFrame(go_); else { wv.V = to; wvDraw(); } }; go_(); }
/** Панель снизу выросла: то, на что нажали (от y0 до y1 в модулях), остаётся на виду. */
function wvSeen(y0, y1) { const V = wv.V, k = WMM * V.s, h = wvSize()[1], t = y0 * k + V.oy, b = y1 * k + V.oy; if (b > h - 8 && t > 8) wvTo({ ...V, oy: V.oy + Math.max(h - 8 - b, 8 - t) }); }
const wvSeenD = d => wvSeen(wv.W.Y.row[d.r], wv.W.Y.row[d.r] + WRH), wvSeenC = c => wvSeen(wv.W.Y.card[c.r] - .6, wv.W.Y.card[c.r] + Math.min(wv.W.CH, 3));
/** Показать линию крупно: её автомат, провода и карточку. */
const wvNear = c => wvZoomTo([c.x0 - 5, wv.W.Y.row[c.d.r] - 1.6, c.x1 + 5, wv.W.Y.card[c.r] + wv.W.CH + .3], 2.4);
const wvOpen = (p, key) => { if (cur() && cur().t === 'wir') { cur().line = key; return render(); } go({ t: 'wir', id: p.id, line: key }); };
function wvBind(cv) {
  const ptr = new Map(), at = e => { const b = cv.getBoundingClientRect(); return P(e.clientX - b.left, e.clientY - b.top); }, lim = s => wvPlan() ? clamp(s, 8, 340) : clamp(s, .45, 11), zoom = (V, q, s, m = q) => wvSet(wvKeep({ s, ox: m.x - (q.x - V.ox) / V.s * s, oy: m.y - (q.y - V.oy) / V.s * s })); let st = null, pin = null;
  cv.addEventListener('pointerdown', e => { e.preventDefault(); wvAn++; try { cv.setPointerCapture(e.pointerId); } catch (_) { } ptr.set(e.pointerId, at(e)); if (ptr.size === 1) st = { q: at(e), v: { ...wvV() }, m: e.pointerType === 'mouse' }; else if (ptr.size === 2) { st = null; const [a, b] = [...ptr.values()]; pin = { d: hyp(a.x - b.x, a.y - b.y) || 1, m: P((a.x + b.x) / 2, (a.y + b.y) / 2), v: { ...wvV() } }; } });
  cv.addEventListener('pointermove', e => { if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.set(e.pointerId, q); if (pin && ptr.size >= 2) { const [a, b] = [...ptr.values()]; zoom(pin.v, pin.m, lim(pin.v.s * hyp(a.x - b.x, a.y - b.y) / pin.d), P((a.x + b.x) / 2, (a.y + b.y) / 2)); return wvDraw(); } if (!st) return; if (!st.go && hyp(q.x - st.q.x, q.y - st.q.y) < (st.m ? 4 : 8)) return; st.go = 1; wvSet(wvKeep({ s: st.v.s, ox: st.v.ox + q.x - st.q.x, oy: st.v.oy + q.y - st.q.y })); wvDraw(); });
  const up = e => { if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.delete(e.pointerId); if (pin) { if (ptr.size < 2) pin = null; st = null; return; } const s = st; st = null; if (s && !s.go && e.type === 'pointerup') wvTap(q); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('touchend', e => e.preventDefault()); // панель растёт под пальцем: касание щита не должно нажать её кнопку
  cv.addEventListener('wheel', e => { e.preventDefault(); wvAn++; const V = wvV(); zoom(V, at(e), lim(V.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)))); wvDraw(); }, { passive: false });
}

// ---------- нажатия ----------
/** Что под пальцем: прибор, карточка линии или провод. */
function wvHit(q) {
  const V = wv.V, k = WMM * V.s, x = (q.x - V.ox) / k, y = (q.y - V.oy) / k, W = wv.W, d = W.dev.find(d => x >= d.x && x <= d.x + d.w && y >= W.Y.row[d.r] && y <= W.Y.row[d.r] + WRH); if (d) return { d, test: ['rcd', 'fire', 'rcbo'].includes(d.k) && k > 40 && Math.abs((x - d.x - d.w) * WMM + 11) < 7 && Math.abs((y - W.Y.row[d.r]) * WMM - 45) < 8 };
  const c = W.cards.find(c => x >= c.x0 && x <= c.x1 && y >= W.Y.card[c.r] - .3 && y <= W.Y.card[c.r] + W.CH + .2); if (c) return { c };
  let b = null; const r = 13 / k; for (const w of W.wires) for (let i = 1; i < w.path.length; i++) { const n = Geo.near(w.path[i - 1], w.path[i], P(x, y)); if (n.d < r && (!b || n.d < b[0])) b = [n.d, w]; } for (const c of W.cards) for (const w of c.con) if (w.y0 != null) { const n = Geo.near(P(w.x, w.y0), P(w.x, w.y1), P(x, y)); if (n.d < r && (!b || n.d < b[0])) b = [n.d, w, c]; } return b ? { w: b[1], wc: b[2] } : null;
}
function wvTap(q) {
  if (wv.hit) return; if (wvPlan()) { let b = null; for (const e of wv.lay || []) { const d = hyp(e.cx - q.x, e.cy - q.y); if (d < 26 && (!b || d < b[0])) b = [d, e.pt]; } const g = b && wv.c.byPt.get(b[1].id); wv.sel = g ? wv.W.cards.find(c => c.g === g) || null : null; wv.msg = null; wvDock(); return wvDraw(); }
  const h = wvHit(q); wv.wire = null; if (!h) { wv.sel = null; wv.msg = null; wvDock(); return wvDraw(); } if (h.w) { wv.wire = h.w; wv.sel = null; wv.msg = wvWire(h.w, h.wc); wvDock(); return wvDraw(); }
  if (wv.mode === 'steps') { if (h.d) modSheet(proj(wv.id), h.d.m); return; }
  if (h.c) { if (h.c.door) { wvSay(wDoor(wv.W, wv.S)); return wvSeenC(h.c); } wv.sel = h.c; wv.msg = null; wvDock(); wvDraw(); return wvSeenC(h.c); }
  if (h.test) wvTest(h.d); else { wv.sel = null; navigator.vibrate?.(12); wvSay(wTap(wv.W, wv.S, h.d)); } wvSeenD(h.d);
}
const wvSay = r => { wv.R = r.R || wSolve(wv.W, wv.S); wv.msg = r; wvDock(); wvDraw(); };
/** Кнопка «Т» на УЗО. */
function wvTest(d) { const R = wv.R, live = /^L/.test(R.pot.get(d.id + '.i0') || '') && !wv.S.off.has(d.id); if (!live) return wvSay({ d, h: tr`Кнопка «Тест»`, t: [tr`Напряжения нет, проверять нечего.`] }); const r = wTap(wv.W, wv.S, d); r.h = tr`Кнопка «Тест»: ${wNm(d)} в порядке`; r.t.unshift(tr`Прибор сам создал утечку ${d.m.ma || 30} мА и отключился. Нажимайте раз в месяц.`); wv.sel = null; wvSay(r); }
/** Провод: откуда, куда, какой. */
function wvWire(w, c) {
  const col = { L: tr`коричневый`, L2: tr`чёрный`, L3: tr`серый`, N: tr`синий`, E: tr`жёлто-зелёный`, T: tr`оранжевый`, A: tr`фиолетовый` }, nm = c ? c.g && c.g.n === 3 && w.c[0] === 'L' ? 'L' : w.c : w.c, kind = { N: tr`Ноль`, E: tr`Земля`, T: tr`Фаза после выключателя`, A: tr`Фаза от кнопки` }[w.c] || (wv.W.ph3 ? tr`Фаза ${'ABC'[wv.W.F.indexOf(w.c)]}` : tr`Фаза`);
  if (c) return { h: tr`${kind}, жила кабеля линии ${c.g ? c.g.no : ''}`, t: [tr`Кабель ${c.g ? cabTxt(c.g.n, c.g.s) : '3×1,5'}, жила: ${col[nm]}.`], wire: true }; const a = wAt(wv.W, w.a), b = wAt(wv.W, w.b);
  return { h: w.cab && /^in/.test(w.a) ? tr`${kind}, жила вводного кабеля` : tr`${kind}, ПуГВ 1×${num(w.s)}`, t: [tr`От: ${a}.`, tr`До: ${b}.`, w.cab ? tr`Жила однопроволочная, наконечник не нужен.` : tr`Цвет: ${col[w.c]}. На концах наконечники НШВИ ${num(w.s)}.`], wire: true };
}

// ---------- нижняя панель ----------
function wvDock() {
  const el = $('#wDk'); if (!el || !wv) return; const { msg: m, sel: c, S } = wv, p = proj(wv.id), btn = (a, k, t, cls = '', ic = '') => `<button class="btn s ${cls}" style="flex:1 1 auto" data-a="${a}" data-k="${k}">${ic}${t}</button>`, row = l => l.filter(Boolean).length ? `<div class="row" style="flex-wrap:wrap;gap:8px">${l.filter(Boolean).join('')}</div>` : '', par = l => l.map(t => `<span class="sm" style="color:var(--ink)">${esc(t)}</span>`).join(''), any = S.off.size || S.cold.size || S.volt || S.fault;
  if (wv.mode === 'steps') { const L = wvSteps(), s = L[wv.step]; el.innerHTML = `<div class="row"><button class="ib" data-a="wvStep" data-k="-1" ${wv.step ? '' : 'disabled'} aria-label="${tr`Предыдущий шаг`}">${I.back}</button><div class="f1" style="text-align:center"><b>${esc(s.h)}</b><br><span class="sm">${tr`Шаг ${wv.step + 1} из ${L.length}`}</span></div><button class="ib" data-a="wvStep" data-k="1" ${wv.step + 1 < L.length ? '' : 'disabled'} aria-label="${tr`Следующий шаг`}">${I.next}</button></div>${wv.wire && m ? `<b>${esc(m.h)}</b>${par(m.t)}` : par(s.t)}`; return; }
  const more = `<button class="ib" style="margin:-6px -4px -6px 0" data-a="wvMore" aria-label="${tr`Подробнее`}">${I.info}</button>`;
  const lineH = (c, x = '') => `<div class="row">${gno(c.g)}<div class="f1"><b>${esc(c.g.t)}</b><br><span class="sm">${tr`${wBr(c)}, ${cabTxt(c.g.n, c.g.s)}, ${Math.round(c.g.len)} м${c.g.rcdNo ? `, ${tr`УЗО ${c.g.rcdNo}`}` : ''}`}</span></div><span class="st ${wv.R.line.get(c.id) ? 'ok' : 'warn'}">${wv.R.line.get(c.id) ? tr`включена` : tr`выключена`}</span>${x}</div>`;
  if (wvPlan()) { const fl = p.floors.length > 1 ? `<div class="chips sc">${p.floors.map(f => chip('wvFl', f.id, esc(f.t), f.id === wv.f)).join('')}</div>` : '', n = wv.R.dead.length; el.innerHTML = fl + (c ? lineH(c) + row([btn('wvLine', c.d.id, S.off.has(c.d.id) ? tr`Включить автомат ${c.g.no}` : tr`Выключить автомат ${c.g.no}`, 'p'), btn('wvBack', '', tr`Показать в щите`)]) : `<b>${n ? tr`Без напряжения ${cnt(n, tr`линия`, 'линии', 'линий')}` : tr`Всё под напряжением`}</b>${par([n ? tr`Серые точки сейчас без напряжения: ${wLines(wv.R.dead)}.` : tr`Нажмите на розетку или светильник, чтобы увидеть его автомат.`])}${row([any && btn('wvAll', '', tr`Включить всё`, 'p')])}`); return; }
  if (m && wv.hit) { el.innerHTML = `<b style="color:var(--red)">${esc(m.h)}</b>${par(m.t)}`; return; }
  if (m) { el.innerHTML = `<div class="row"><b class="f1"${m.bad ? ' style="color:var(--red)"' : ''}>${esc(m.h)}</b>${m.d && !m.set ? more : ''}</div>${par(m.t)}${row([m.fix && S.fault && btn('wvFix', '', tr`Неисправность убрали`, 'p'), m.volt && btn('wvAll', '', tr`Напряжение вернулось`, 'p'), m.set && btn('wvMore', '', m.volt ? tr`Поставить реле` : tr`Открыть линию`, m.fix ? '' : 'p'), !m.fix && !m.volt && any && btn('wvAll', '', tr`Включить всё`, 'p'), ((m.lost || []).length || m.c && m.d) && !m.volt && btn('wvPlan', '', tr`На плане`)])}`; return; }
  if (c) { el.innerHTML = lineH(c, more) + `<div class="g3">${[['short', tr`Замыкание`], ['leak', tr`Утечка`], ['over', tr`Перегрузка`]].map(([k, t]) => btn('wvFault', k, t)).join('')}</div>` + row([btn('wvLine', c.d.id, S.off.has(c.d.id) ? tr`Включить автомат ${c.g.no}` : tr`Выключить автомат ${c.g.no}`), btn('wvPlan', '', tr`На плане`)]); return; }
  el.innerHTML = `${par([tr`Нажмите на автомат: увидите, что останется без напряжения. Нажмите на карточку линии: замыкание, утечка, перегрузка.`])}${row([btn('wvSurge', '', tr`Скачок 380 В`), any && btn('wvAll', '', tr`Включить всё`, 'p')])}`;
}
Object.assign(A, {
  wired: () => wvOpen(proj(cur().id), null),
  wvMode: b => { wv.mode = b.dataset.k; wv.wire = null; wv.msg = null; if (wv.mode === 'steps') wv.sel = null; $$('.pmodes button').forEach(x => { x.classList.toggle('on', x.dataset.k === wv.mode); x.setAttribute('aria-pressed', x.dataset.k === wv.mode); }); wvDock(); if (wv.mode === 'plan' && !wv.PV) wvFit(); else wvDraw(); if (wv.mode === 'steps') wvLook(); },
  wvZoom: b => { const V = wvV(), [w, h] = wvSize(), s = clamp(V.s * +b.dataset.k, wvPlan() ? 8 : .45, wvPlan() ? 340 : 11); wvSet(wvKeep({ s, ox: w / 2 - (w / 2 - V.ox) / V.s * s, oy: h / 2 - (h / 2 - V.oy) / V.s * s })); wvDraw(); },
  wvFit: () => wvFit(), wvFl: b => { wv.f = b.dataset.k; wv.PV = null; wv.sel = null; wvDock(); wvFit(); },
  wvAll: () => { const { imp } = wv.S; wv.S = wStart(wv.W); if (imp.size) wv.S.imp = new Set(wv.W.dev.filter(d => d.k === 'imp').map(d => d.id)); wv.R = wSolve(wv.W, wv.S); wv.msg = null; wvDock(); wvDraw(); },
  wvFix: () => { const d = wv.msg && wv.msg.d; wv.S.fault = null; if (d) { wv.S.why.delete(d.id); if (wv.S.off.has(d.id)) return wvSay(wTap(wv.W, wv.S, d)); } wv.msg = null; wvDock(); wvDraw(); },
  wvLine: b => { const r = wTap(wv.W, wv.S, wv.W.dv.get(b.dataset.k)); wv.R = r.R || wSolve(wv.W, wv.S); if (!wvPlan()) wv.msg = r; wvDock(); wvDraw(); },
  wvFault: b => { const c = wv.sel, k = b.dataset.k, live = wv.R.line.get(c.id), off = new Set(wv.S.off), r = wFault(wv.W, wv.S, c, k); if (r.none || !live) return wvSay(r); navigator.vibrate?.(k === 'short' ? [30, 40, 60] : 20); wv.msg = { h: r.h, t: [{ short: tr`Фаза коснулась нуля.`, leak: tr`Ток уходит мимо нуля.`, over: tr`Провода и автомат нагреваются.` }[k]] }; wv.hit = { c, k, off, ms: k === 'over' ? 1500 : 950, end: () => { wv.sel = null; wvSay(r); } }; wvDock(); const W = wv.W, [, h] = wvSize(), y = W.Y.row[c.d.r], V = wv.V, top = y * WMM * V.s + V.oy, bot = (W.Y.card[c.r] + W.CH) * WMM * V.s + V.oy; if (top < 0 || bot > h) wvZoomTo([c.x0 - 6, y - 2, c.x1 + 6, W.Y.card[c.r] + W.CH + .4], Math.max(V.s, 1.6)); else wvLoop(); },
  wvSurge: () => { const off = new Set(wv.S.off), r = wSurge(wv.W, wv.S); wv.sel = null; if (r.none) return wvSay(r); navigator.vibrate?.([20, 40, 20]); wv.msg = { h: r.h, t: [tr`Напряжение во всём щите растёт.`] }; wv.hit = { k: 'surge', off, ms: r.bad ? 1300 : 700, end: () => wvSay(r) }; wvDock(); wvLoop(); }, wvPlan: () => { const f = (wv.sel || wv.msg && (wv.msg.c || (wv.msg.lost || [])[0]))?.g.pts[0]; if (f && f.f !== wv.f) { wv.f = f.f; wv.PV = null; } wv.sel = wv.msg ? null : wv.sel; $(`.pmodes [data-k="plan"]`).click(); },
  wvBack: () => { const c = wv.sel; $(`.pmodes [data-k="try"]`).click(); if (c) { wv.sel = c; wvDock(); wvNear(c); } },
  wvMore: () => { const p = proj(wv.id), m = wv.msg, g = wv.sel ? wv.sel.g : m && (m.c ? m.c.g : m.d && m.d.m.g); if (m && m.volt) return condSheet(p, render, 'pan'); if (g) return groupSheet(p, g.key, render); if (m && m.d) modSheet(p, m.d.m); },
  wvStep: b => { const n = wvSteps().length; wv.step = clamp(wv.step + +b.dataset.k, 0, n - 1); wv.wire = null; wv.msg = null; wvDock(); wvLook(); },
});

// ---------- сборка по шагам ----------
const wvSteps = () => wSteps(wv.W);
function wSteps(W) {
  if (W.st) return W.st; const has = k => W.dev.some(d => d.k === k), pick = (...k) => W.wires.filter(w => k.includes(w.st)), s_ = num(W.inS), rc = W.dev.some(d => d.k === 'rcd'), rb = W.dev.some(d => d.k === 'rcbo'), L = [
    ['mount', tr`Приборы и шины`, [tr`Закрепите рейки, поставьте приборы по порядку, шины N и PE${W.X ? tr` и кросс-модуль` : ''}. Проводов ещё нет.`, tr`Щит отключён от сети: проверьте это указателем напряжения.`], []],
    ['in', tr`Ввод`, [W.ph3 ? tr`Три фазы вводного кабеля сверху на вводной автомат, ноль сразу дальше, земля на шину PE.` : tr`Фаза и ноль вводного кабеля сверху на вводной автомат, земля на шину PE.`], pick('in')],
    ['meter', tr`Счётчик`, [W.ph3 ? tr`Клеммы по порядку: 1 и 2 первая фаза, 3 и 4 вторая, 5 и 6 третья, 7 и 8 ноль. Нечётная вход, чётная выход.` : tr`Клеммы по порядку: 1 вход фазы, 2 выход, 3 вход нуля, 4 выход.`, tr`У вашей модели порядок может быть другим, он нарисован на крышке.`], pick('meter')],
    ['spd', tr`УЗИП`, [tr`Фаза и ноль сразу после ввода, земля на шину PE. Провод 6 мм² и как можно короче, до полуметра.`], pick('spd')],
    ['relay', tr`Реле напряжения`, [tr`Фаза проходит через реле. Ноль к нему отдельным проводом 1,5 мм²: по нему реле измеряет напряжение.`], pick('relay')],
    ['fire', tr`Противопожарное УЗО`, [tr`Через него проходят и фаза, и ноль всего щита.`], pick('fire')],
    ['cross', tr`Кросс-модуль`, [tr`От него фаза и ноль расходятся по щиту. Провод ПуГВ 1×${s_}, на концах наконечники.`], W.X ? pick('cross') : []],
    ['mst', tr`Контактор «Всё выключить»`, [tr`Линии, которые работают всегда, берут фазу до контактора. Остальные после него. Катушку включает кнопка у двери.`], pick('mst')],
    ['feed', rc ? tr`Питание УЗО` : tr`Питание дифавтоматов`, [rc ? tr`К каждому УЗО фаза и ноль сверху. Соседние УЗО в ряду соединяют перемычками.` : tr`Фаза и ноль сверху, на двойную гребёнку.`], pick('feed')],
    ['free', tr`Автоматы без УЗО`, [tr`Фаза на гребёнку сверху, их нули на общую шину N.`], pick('free')],
    ['comb', tr`От УЗО к автоматам`, [tr`Фаза с нижнего зажима УЗО идёт на гребёнку над его автоматами.`], pick('comb')],
    ['n', tr`Нули после УЗО`, [tr`У каждого УЗО своя шина N. Нули разных УЗО не соединяйте: они будут отключаться без причины.`], pick('n')],
    ['ctl', tr`Реле и контакторы линий`, [tr`Фаза автомата идёт через контакт реле или контактора, катушка получает свой ноль.`], pick('ctl')],
    ['line', tr`Кабели линий`, [tr`Фаза каждого кабеля под свой автомат, ноль на шину своего УЗО, земля на PE. Подпишите каждый кабель.`], [...W.cards, ...pick('line')]],
    ['check', tr`Проверка и включение`, [tr`Подтяните все винты. Прозвоните: фаза, ноль и земля нигде не соединены.`, tr`Включайте по одному: ввод, реле, УЗО, автоматы. На каждом УЗО нажмите «Тест».`], []],
  ]; const seen = new Set(); W.st = L.filter(([k, , , w]) => w.length || k === 'mount' || k === 'check').map(([k, h, t, w]) => { w.forEach(x => seen.add(x)); return { k, h, t, now: new Set(w.flatMap(x => x.con ? x.con.filter(q => q.y0 != null) : [x])), seen: new Set(k === 'check' ? [...W.wires, ...W.cards] : seen), w }; }); let n = 0; for (const s of W.st) for (const w of s.w) if (w.path) w.no = ++n; // номера проводов по порядку сборки
  return W.st;
}
/** Подвести щит к проводам шага. */
function wvLook() { const s = wvSteps()[wv.step], W = wv.W, b = wBox(W), l = s.w.flatMap(w => w.path || [P(w.x0, W.Y.row[w.r]), P(w.x1, W.Y.card[w.r] + W.CH)]); if (!l.length) return wvZoomTo([b.x0, b.y0, b.x1, s.k === 'mount' ? Math.min(b.y1, b.y0 + (b.x1 - b.x0) * 1.2) : b.y1]); const x = l.map(a => a.x), y = l.map(a => a.y); wvZoomTo([Math.min(...x) - 1.4, Math.min(...y) - 1.2, Math.max(...x) + 1.4, Math.max(...y) + 1.2], 2.6); }

/** Щит с проводами и таблица проводов: свой документ и часть листов мастера. Высокий щит режется между рейками. */
function docWired(d, p, c) {
  const W = Wiring.of(p, c), L = wSteps(W), g = d.g, w = DW - 2 * DM, b = wBox(W), k = (b.x1 - b.x0) * WMM, cuts = [b.y0, ...W.Y.end.slice(0, -1).map(y => y + .12), b.y1], H = DH - 46 - 30 - 46, H1 = d.pages.length ? H : H - 62;
  // листов поменьше, пока рисунок не мельчает сильнее чем на треть и надписи читаются; на первом листе места меньше из-за заголовка
  const Q = Math.min(w / k, 1.9), ht = (i, j) => (cuts[j] - cuts[i]) * WMM, fill = q => { const P_ = []; for (let i = 0, j; i + 1 < cuts.length; i = j) { const h = (P_.length ? H : H1) + .01; if (ht(i, j = i + 1) * q > h) return null; while (j + 1 < cuts.length && ht(i, j + 1) * q <= h) j++; P_.push([cuts[i], cuts[j]]); } return P_; };
  const qs = [Q]; for (let i = 0; i < cuts.length; i++) for (let j = i + 1; j < cuts.length; j++) qs.push(H / ht(i, j), H1 / ht(i, j)); let best = null, top = 0; for (const q of qs.filter(q => q <= Q).sort((a, b) => b - a)) { const P_ = fill(q); if (!P_) continue; top = top || q; if (q >= Math.max(top * .68, Math.min(top, .8)) && (!best || P_.length < best.P_.length)) best = { P_, q }; }
  best.P_.forEach(([a, z], i) => { d.page(); d.h(best.P_.length > 1 ? tr`Щит с проводами, часть ${i + 1}` : tr`Щит с проводами`, tr`цифра на проводе: его номер в таблице`); const h = (z - a) * WMM * best.q; g.save(); g.beginPath(); g.rect(DM - 4, d.y, w + 8, h); g.clip(); drawWired(g, W, { s: best.q, ox: DM + (w - k * best.q) / 2 - b.x0 * WMM * best.q, oy: d.y - a * WMM * best.q }, { pal: PAL.light, det: 3, tags: true, clip: { x0: b.x0 - 1, x1: b.x1 + 1, y0: a - 1, y1: z + 1 } }); g.restore(); d.y += h + 8; });
  const col = { L: tr`коричневый`, L2: tr`чёрный`, L3: tr`серый`, N: tr`синий`, E: tr`жёлто-зелёный`, T: tr`оранжевый`, A: tr`фиолетовый` }, rows = []; for (const s of L) { const l = s.w.filter(x => x.path); if (l.length) rows.push([s.h], ...l.map(x => [x.no, wAt(W, x.a), wAt(W, x.b), x.cab ? tr`жила кабеля` : tr`ПуГВ 1×${num(x.s)}`, col[x.c]])); }
  d.page(); d.h(tr`Провода в щите`, cnt(sum(L, s => s.w.filter(x => x.path).length), tr`провод`, 'провода', 'проводов')); d.para(tr`Гибкий провод ПуГВ обжимайте наконечниками НШВИ своего сечения. Два провода под один зажим вставляйте в двойной наконечник НШВИ(2).`, DM, w, 9.5, DC.ink, 600); d.y += 4; d.table([['№', 24], [tr`Откуда`, 178], [tr`Куда`, 0], [tr`Провод`, 70], [tr`Цвет`, 78]], rows, { fs: 8.8, rh: 15.5, bold: 0, fit: true });
}
