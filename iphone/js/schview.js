'use strict';
// Схемы подключения на экране: рисунок, нажатия на автоматы и клавиши, сборка по шагам, разбор ошибок.

// Цвета проводов: светлая тема, тёмная тема, подпись. Фаза коричневая, ноль синий, земля жёлто-зелёная.
const SCOL = { L: ['#8A4B22', '#D0946A', tr`Фаза`], T: ['#E0701F', '#FF9A52', tr`Фаза после выключателя`], A: ['#7A4FC0', '#B79CF2', tr`Между выключателями`], B: ['#C2418E', '#F08BC4', tr`Между выключателями`], N: ['#2D7DD2', '#62A8F0', tr`Ноль`], E: ['#2E9E57', '#45B873', tr`Земля`], P: ['#D1382E', '#FF7B6E', tr`Плюс`], M: ['#3B444E', '#AEB8C2', tr`Минус`], S: ['#7C8894', '#8E9AA6', tr`Датчик`], L2: ['#2B323B', '#DCE2E8', tr`Фаза 2`], L3: ['#8E979F', '#8E979F', tr`Фаза 3`] };
const SCH_W = 37; // клеток по ширине рисунка
/** Подписи клемм там, где они не совпадают с именем в описании. */
const TLAB = { mcb: {}, mcb3: {}, mcb2: { iN: 'N', oN: 'N' }, rcd: { iN: 'N', oN: 'N' }, rcbo: { iN: 'N', oN: 'N' }, rcd4: { iN: 'N', oN: 'N' }, vr: { i: 'L', N: 'N', o: 'L' }, time: { L: 'L', N: 'N', c: 'COM', o: 'NO' }, btn: { a: 'L', a2: 'L', b: '1', b2: '1' }, sockd: { L: 'L', l: 'L', N: 'N', n: 'N', PE: 'PE' }, pir: { L: 'L', N: 'N', o: 'L′' }, psu: { L: 'L', N: 'N', PE: 'PE', p: '+', m: '−' }, led: { p: '+', m: '−' }, bell: { L: 'L', N: 'N' }, therm: { L: 'L', N: 'N', L1: 'L1', N1: 'N1', S1: tr`дат`, S2: tr`чик` }, ntc: {} };
const DNAME = { sw1: tr`выключатель`, sw2: tr`выключатель`, swp: tr`проходной`, swx: tr`перекрёстный`, btn: tr`кнопка`, bell: tr`звонок`, lamp: tr`светильник`, lamp2: tr`люстра`, sock: tr`розетка`, sockd: tr`розетка`, s380: tr`розетка 380 В`, pir: tr`датчик`, fan: tr`вентилятор`, led: tr`лента`, mat: tr`нагревательный мат`, ntc: tr`датчик пола`, hob: tr`варочная панель` };
const TAPS = new Set(['mcb', 'mcb2', 'mcb3', 'rcd', 'rcbo', 'rcd4', 'vr', 'imp', 'time', 'sw1', 'sw2', 'swp', 'swx', 'btn', 'pir', 'therm', 'sock', 'sockd', 's380', 'hob']);
const schCol = (c, dk) => (SCOL[c] || SCOL.L)[dk ? 1 : 0];

/** Рисунок схемы без движения. o: { S, r, step, wrong, dk } */
function drawSch(g, u, D, R, o) {
  const dk = o.dk, ink = dk ? '#ECEFF2' : '#1A212A', mut = dk ? '#98A2AD' : '#5E6975', card = dk ? '#171B20' : '#FFFFFF', zone = dk ? '#1F262D' : '#F0F4F9', zln = dk ? '#36414C' : '#CFD9E4', S = o.S, X = c => (c + .5) * u, lw = clamp(u * .34, 2.6, 4.6), fs = clamp(u * 1.08, 9.6, 13.5), H = (D.H + 1) * u, W = SCH_W * u;
  const T = (s, x, y, z = fs, col = ink, a = 'center', w = 700) => txt(g, s, x, y, z, col, { a, w }), W_ = R.W, st = o.step, cur = st != null ? new Set(D.steps[st].slice(1)) : null, seen = st != null ? new Set(D.steps.slice(0, st + 1).flatMap(x => x.slice(1))) : null, inZ = (x, y) => D.z.some(([, a, b, w, h]) => x > a && x < a + w && y > b && y < b + h);
  g.fillStyle = card; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [t, x, y, w, h] of D.z) { g.fillStyle = zone; rr(g, X(x), X(y), w * u, h * u, u * 1.1); g.fill(); g.strokeStyle = zln; g.lineWidth = 1.2; g.setLineDash(t === tr`Щит` ? [] : [5, 4]); g.stroke(); g.setLineDash([]); }
  const busy = new Set(); R.paths.forEach(p => p && p.forEach(q => busy.add(q.x + ',' + q.y))); for (const v of Object.values(D.dev)) { const d = devOf(v); for (let y = d.y - (d.k === 'bus' ? .5 : 0); y <= d.y + d.h + (DNAME[d.k] ? 1 : 0); y++) for (let x = d.x; x <= d.x + d.w; x++) busy.add(x + ',' + Math.round(y)); if (d.o.feed) for (const t in d.t) if (t[0] === 'i') for (let y = 0; y < d.y; y++) busy.add(d.x + d.t[t][0] + ',' + y); }
  /** Надпись на первом свободном месте: [текст, x слева, y, ширина в клетках]. */
  const spot = (L, z = fs) => { g.font = `800 ${z}px ${FONT}`; for (const [s, fx, y] of L) { const w = g.measureText(s).width / u, x = fx(w); let ok = x > .6 && x + w < SCH_W - 1.4; const rows = y % 1 ? [Math.floor(y), Math.ceil(y)] : [y]; for (const r of rows) for (let i = Math.floor(x - .1); ok && i <= Math.ceil(x + w + .1); i++) if (busy.has(i + ',' + r)) ok = false; if (ok) { T(s, X(x), X(y), z, mut, 'left', 800); for (const r of rows) for (let i = Math.floor(x); i <= Math.ceil(x + w); i++) busy.add(i + ',' + r); return true; } } return false; };
  for (const [t, x, y, w, h] of D.z) { const L = []; for (const s of t === tr`Распредкоробка` ? [t, tr`Коробка`] : [t]) for (const r of [y + 1, y + 2, y + h - 1]) for (let k = 0; k < w - 2; k++) L.push([s, tw => x + w - .8 - tw - k, r]); spot(L); }
  // ввод: провода приходят в щит сверху
  const feed = (x, y, c) => { g.strokeStyle = schCol(c, dk); g.lineWidth = lw; g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), X(y)); g.stroke(); };
  for (const v of Object.values(D.dev)) { const d = devOf(v); if (!d.o.feed) continue; for (const [t, c] of [['i', 'L'], ['iL', 'L'], ['iN', 'N'], ['i1', 'L'], ['i2', 'L2'], ['i3', 'L3']]) if (d.t[t]) feed(d.x + d.t[t][0], d.y, c); }
  // провода: у каждого своё свечение, если он под напряжением; нижний провод на пересечении прерывается
  const cells = new Map(), ord = W_.map((_, i) => i); if (cur) ord.sort((a, b) => cur.has(a) - cur.has(b));
  for (const i of ord) {
    const p = R.paths[i]; if (!p || seen && !seen.has(i)) continue; const c = W_[i].c, on = !cur && o.r && o.r.N.ph(W_[i].a), hot = cur && cur.has(i), bad = o.wrong && o.wrong.has(i);
    for (const q of p.slice(1, -1)) { const k = q.x + ',' + q.y; if (cells.has(k)) { g.fillStyle = inZ(q.x, q.y) ? zone : card; g.beginPath(); g.arc(X(q.x), X(q.y), lw * .5 + Math.max(2, u * .26), 0, 7); g.fill(); } cells.set(k, i); }
    const line = (w, col, dash) => { schPath(g, p, u); g.strokeStyle = col; g.lineWidth = w; if (dash) { g.lineCap = 'butt'; g.setLineDash(dash); } g.stroke(); g.setLineDash([]); g.lineCap = 'round'; };
    if (on) line(lw * 2.7, dk ? 'rgba(255,200,60,.36)' : 'rgba(255,190,20,.46)'); if (hot) line(lw * 3, dk ? 'rgba(95,151,245,.5)' : 'rgba(36,112,238,.3)'); if (bad) line(lw * 3, dk ? 'rgba(255,110,95,.5)' : 'rgba(209,56,46,.32)');
    line(lw, schCol(c, dk)); if (c === 'E') line(lw, dk ? '#F5DC4A' : '#F2D21F', [lw * 1.5, lw * 1.5]);
  }
  const tcol = new Map(); W_.forEach((w, i) => { if (!seen || seen.has(i)) { tcol.set(w.a, w.c); tcol.set(w.b, w.c); } });
  for (const [id, v] of Object.entries(D.dev)) {
    const d = devOf(v), k = d.k, x = X(d.x), y = X(d.y), w = d.w * u, h = d.h * u, on = o.r ? o.r.on[id] : false, live = t => !!o.r && !cur && o.r.N.ph(id + '.' + t);
    g.save(); (DRW[k] || (() => { }))({ g, u, x, y, w, h, d, id, on, live, S: S[id], dk, ink, mut, card, zone, T, fs, o, D, cur, spot, sup: !!o.r && o.r.N.on.has(id) }); g.restore();
    const nm = d.o.t && !['mcb', 'mcb2', 'mcb3', 'rcd', 'rcd4', 'rcbo', 'vr', 'bus', 'psu', 'out'].includes(k) && !['km', 'imp', 'time', 'spd'].includes(k) ? d.o.t : DNAME[k]; if (nm && k !== 'bus' && k !== 'cl') T(nm, x + w / 2, y + h + u * 1.05, fs, mut);
    for (const [t, [tx, ty]] of Object.entries(d.t)) {
      const c = tcol.get(id + '.' + t), f = d.o.feed && t[0] === 'i', cx = x + tx * u, cy = y + ty * u; if (k === 'cl' && !c) { if (ty !== 1) { g.fillStyle = dk ? '#4A545F' : '#C3CCD5'; g.beginPath(); g.arc(cx, cy + (ty ? -1 : 1) * u * .5, u * .2, 0, 7); g.fill(); } continue; } if (k === 'bus' && !c) continue;
      if (k === 'bus') { g.strokeStyle = schCol(c, dk); g.lineWidth = lw; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, y + u * .5); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.4; g.fillStyle = schCol(c, dk); g.beginPath(); g.arc(cx, y + u * .5, u * .42, 0, 7); g.fill(); g.stroke(); continue; }
      g.fillStyle = c || f ? schCol(c || (t === 'iN' ? 'N' : t === 'i2' ? 'L2' : t === 'i3' ? 'L3' : 'L'), dk) : dk ? '#5B6670' : '#AEB7BF'; g.beginPath(); g.arc(cx, cy, u * .46, 0, 7); g.fill(); g.strokeStyle = k === 'cl' || k === 'bus' ? 'rgba(255,255,255,.9)' : dk ? '#0E1114' : '#FFFFFF'; g.lineWidth = Math.max(1.2, u * .14); g.stroke();
      const lb = (TLAB[k] || (k === 'bus' || k === 'cl' ? {} : null)); const s = lb ? lb[t] : t, sd = /^(mcb2|rcd|rcbo|rcd4)$/.test(k); if (s && (k !== 'therm' || !/^S/.test(t))) T(s, cx + (sd ? u * 1.15 : 0), cy + (ty === 0 ? 1 : -1) * u * (sd ? .85 : 1.12), fs * (s.length > 2 ? .82 : .95), ['out', 'led', 'mat'].includes(k) ? ink : '#3B444E', 'center', 800);
    }
  }
  if (o.r && !cur) for (const id of o.r.danger) { const d = devOf(D.dev[id]), x = X(d.x + d.w) - u * .4, y = X(d.y) + u * 3; g.fillStyle = '#D1382E'; g.beginPath(); g.moveTo(x, y - u * 1.3); g.lineTo(x + u * 1.45, y + u * 1.1); g.lineTo(x - u * 1.45, y + u * 1.1); g.closePath(); g.fill(); T('!', x, y + u * .3, fs * 1.15, '#fff', 'center', 800); }
}
/** Линия провода со скруглёнными углами. */
function schPath(g, p, u) { const c = schCorners(p).map(q => P((q.x + .5) * u, (q.y + .5) * u)); g.beginPath(); g.moveTo(c[0].x, c[0].y); for (let i = 1; i < c.length - 1; i++) { const a = c[i - 1], b = c[i], n = c[i + 1], r = Math.min(u * .6, hyp(b.x - a.x, b.y - a.y) / 2, hyp(n.x - b.x, n.y - b.y) / 2); g.arcTo(b.x, b.y, n.x, n.y, r); } const e = c[c.length - 1]; g.lineTo(e.x, e.y); }

// ---------- приборы ----------
const shBox = (c, x, y, w, h, r, col = '#FBFCFD') => { const { g, u } = c; g.save(); g.shadowColor = c.dk ? 'rgba(0,0,0,.6)' : 'rgba(20,34,60,.28)'; g.shadowBlur = u * .5; g.shadowOffsetY = u * .12; g.fillStyle = col; rr(g, x, y, w, h, r); g.fill(); g.restore(); g.strokeStyle = 'rgba(30,45,70,.16)'; g.lineWidth = 1; rr(g, x, y, w, h, r); g.stroke(); };
/** Рычажок автомата: вверху включён. */
const shLever = (c, cx, y, w, on, col = '#2F6FB0') => { const { g, u } = c, h = u * 2; g.fillStyle = '#39424E'; rr(g, cx - w / 2, y, w, h, u * .25); g.fill(); g.fillStyle = on ? col : '#A8B2BC'; rr(g, cx - w / 2 + u * .14, y + (on ? u * .12 : h * .46), w - u * .28, h * .48, u * .2); g.fill(); c.T(on ? 'I' : 'O', cx, y + (on ? h * .31 : h * .72), u * .82, on ? '#fff' : '#2B323B', 'center', 800); };
const shBody = (c, col) => shBox(c, c.x + c.u * .1, c.y, c.w - c.u * .2, c.h, c.u * .35, col);
const DK_ = '#20262D', GR_ = '#4A545D';
/** Настенная рамка: сверху клеммы, ниже сам прибор. */
const shPlate = c => { shBox(c, c.x, c.y, c.w, c.h, c.u * .7, '#FBFCFD'); };
const shKey = (c, x, y, w, h, on) => { const { g, u } = c; g.fillStyle = on ? '#FFF3D0' : '#E9EDF1'; rr(g, x, y, w, h, u * .35); g.fill(); g.fillStyle = on ? 'rgba(200,140,0,.22)' : 'rgba(30,45,70,.10)'; g.beginPath(); if (on) g.roundRect(x, y, w, h / 2, [u * .35, u * .35, 0, 0]); else g.roundRect(x, y + h / 2, w, h / 2, [0, 0, u * .35, u * .35]); g.fill(); g.strokeStyle = on ? '#D99A00' : '#B4BEC8'; g.lineWidth = on ? 1.6 : 1.1; rr(g, x, y, w, h, u * .35); g.stroke(); };
/** Перемычка внутри выключателя: какие клеммы сейчас соединены. */
const shJoin = (c, a, b, dep, col = '#D1382E') => { const { g, u } = c, X = i => c.x + c.d.t[i][0] * u, y = c.y + u * 1.75; g.strokeStyle = '#FBFCFD'; g.lineWidth = 4; for (const f of [0, 1]) { if (f) { g.strokeStyle = col; g.lineWidth = 1.8; } g.beginPath(); g.moveTo(X(a), y); g.lineTo(X(a), y + dep * u); g.lineTo(X(b), y + dep * u); g.lineTo(X(b), y); g.stroke(); } };
/** Знак проходного: стрелки вверх и вниз. Знак перекрёстного: две линии накрест. */
const shArrow = (c, x, y) => { const { g, u } = c, a = u * .62; g.fillStyle = '#7C8894'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y + s * a * 1.5); g.lineTo(x - a * .75, y + s * a * .45); g.lineTo(x + a * .75, y + s * a * .45); g.closePath(); g.fill(); } };
const shCross = (c, x, y) => { const { g, u } = c, a = u * .8; g.strokeStyle = '#7C8894'; g.lineWidth = 1.7; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x - a * 1.5, y + s * a * .7); g.lineTo(x + a * 1.5, y - s * a * .7); g.moveTo(x + a * 1.5, y - s * a * .7); g.lineTo(x + a * .75, y - s * a * .8); g.moveTo(x + a * 1.5, y - s * a * .7); g.lineTo(x + a * 1.15, y - s * a * .02); } g.stroke(); };
const shHole = (c, x, y, r) => { const { g } = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const DRW = {
  mcb(c) { shBody(c); c.T(c.d.o.t || '', c.x + c.w / 2, c.y + c.u * 1.4, c.fs, DK_, 'center', 800); shLever(c, c.x + c.w / 2, c.y + c.u * 2.25, c.u * 1.7, c.S); },
  mcb2(c) { shBody(c); c.T(c.d.o.t || '', c.x + c.w / 2, c.y + c.u * 1.62, c.fs, DK_, 'center', 800); shLever(c, c.x + c.w / 2, c.y + c.u * 2.4, c.u * 3.2, c.S, '#C0392B'); },
  mcb3(c) { shBody(c); c.T('3P ' + (c.d.o.t || ''), c.x + c.w / 2, c.y + c.u * 1.5, c.fs, DK_, 'center', 800); shLever(c, c.x + c.w / 2, c.y + c.u * 2.3, c.u * 5.2, c.S); },
  rcd(c) { const { u, x, y, w } = c, four = c.d.k === 'rcd4'; shBody(c); c.T(c.d.k === 'rcbo' ? c.d.o.t : c.d.o.no ? `${tr`УЗО`} ` + c.d.o.no : tr`УЗО`, x + w / 2, y + u * (four ? 1.55 : 1.6), c.fs, DK_, 'center', 800); shLever(c, x + w * (four ? .36 : .33), y + u * 2.3, u * (four ? 3.6 : 1.9), c.S); c.g.fillStyle = '#F0B429'; rr(c.g, x + w * .7 - u * .75, y + u * 2.55, u * 1.5, u * 1.5, u * .3); c.g.fill(); c.T('T', x + w * .7, y + u * 3.33, c.fs * .95, DK_, 'center', 800); c.T(tr`${c.d.o.ma} мА`, x + w / 2, y + u * 4.85, c.fs * .84, GR_); },
  vr(c) { const { g, u, x, y, w } = c, ok = c.S; shBody(c, '#E9EDF0'); g.fillStyle = '#11161B'; rr(g, x + u * .7, y + u * 1.95, w - u * 1.4, u * 1.75, u * .2); g.fill(); c.T(ok ? '224' : '380', x + w / 2, y + u * 2.88, c.fs * 1.12, ok ? '#5BE08A' : '#FF5B3A', 'center', 800); c.T(ok ? tr`РН` : tr`стоп`, x + u * 4.2, y + u * 4.75, c.fs * .9, ok ? GR_ : '#C0392B', 'center', 800); },
  meter(c) { const { g, u, x, y, w } = c; shBody(c, '#E9EDF0'); c.T(tr`Счётчик`, x + w / 2, y + u * 1.05, c.fs, DK_, 'center', 800); g.fillStyle = '#C9D6C2'; rr(g, x + u, y + u * 1.9, w - 2 * u, u * 1.9, u * .25); g.fill(); g.strokeStyle = '#8E979F'; g.lineWidth = 1; g.stroke(); c.T('004821,7', x + w / 2, y + u * 2.9, c.fs * 1.02, '#1D2A1C', 'center', 800); g.fillStyle = c.live('2') ? '#D1382E' : '#B9C1CA'; shHole(c, x + u * 1.4, y + u * 4.6, u * .28); c.T(tr`кВт·ч`, x + w / 2 + u * .4, y + u * 4.65, c.fs * .82, GR_); },
  spd(c) { const { g, u, x, y, w } = c; shBody(c); for (const i of [2, 4]) { g.fillStyle = '#C0392B'; rr(g, x + i * u - u * .75, y + u * 1.75, u * 1.5, u * 1.3, u * .2); g.fill(); g.fillStyle = '#4CC27A'; g.fillRect(x + i * u - u * .4, y + u * 1.98, u * .8, u * .4); } c.T(tr`УЗИП`, x + w / 2, y + u * 3.72, c.fs * .88, GR_); },
  km(c) { const { g, u, x, y, w } = c, on = c.sup; shBody(c, '#E9EDF0'); g.fillStyle = DK_; rr(g, x + u * .9, y + u * 2.05, w - u * 1.8, u * 1.9, u * .25); g.fill(); g.fillStyle = on ? '#E53E30' : '#5B6670'; g.fillRect(x + u * 1.15, y + u * 2.3, w - u * 2.3, u * 1.4); c.T(tr`КМ`, x + w / 2, y + u * 3.05, c.fs, '#fff', 'center', 800); },
  imp(c) { const { g, u, x, y, w } = c, q = u * .7, cx = x + u * 1.75, yy = y + u * 3; shBody(c, '#E9EDF0'); g.strokeStyle = DK_; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - q * 1.4, yy + q * .5); g.lineTo(cx - q * .5, yy + q * .5); g.lineTo(cx - q * .5, yy - q * .5); g.lineTo(cx + q * .5, yy - q * .5); g.lineTo(cx + q * .5, yy + q * .5); g.lineTo(cx + q * 1.4, yy + q * .5); g.stroke(); shLever(c, x + w - u * 1.75, y + u * 2, u * 1.8, c.S, '#2E9E57'); },
  time(c) { const { g, u, x, y, w } = c; shBody(c, '#E9EDF0'); g.fillStyle = c.S ? '#22314F' : '#C9D6C2'; rr(g, x + u * .9, y + u * 1.95, w - u * 1.8, u * 1.75, u * .25); g.fill(); c.T(c.S ? '19:00' : '12:00', x + w / 2, y + u * 2.88, c.fs * 1.12, c.S ? '#FFD66B' : '#1D2A1C', 'center', 800); },
  bus(c) { const { g, u, x, y, w } = c, k = c.d.o.c, col = schCol(k, c.dk); g.fillStyle = col; rr(g, x - u * .1, y - u * .45, w + u * .2, u * 1.9, u * .3); g.fill(); if (k === 'E') { g.save(); g.clip(); g.fillStyle = c.dk ? '#F5DC4A' : '#F2D21F'; for (let i = 0; i < w / u + 3; i += 2) { g.beginPath(); g.moveTo(x + i * u, y - u); g.lineTo(x + (i + 1) * u, y - u); g.lineTo(x + (i - .9) * u, y + 2 * u); g.lineTo(x + (i - 1.9) * u, y + 2 * u); g.closePath(); g.fill(); } g.restore(); } for (let i = 0; i < c.d.o.n && !c.d.o.in; i++) { g.fillStyle = 'rgba(255,255,255,.9)'; shHole(c, x + (1 + 2 * i) * u, y + u * .5, u * .32); } const t = c.d.o.t || { N: 'N', E: 'PE', L: 'L' }[k], q = c.d; if (q.o.in) return c.T(t, x + w * .62, y + u * .55, c.fs, '#fff', 'center', 800); c.spot(t.length > 3 ? [[t, a => q.x + q.w / 2 - a / 2, q.y + 2.5], [t, a => q.x + q.w / 2 - a / 2, q.y - 1.5], [t, a => q.x + q.w - a, q.y + 2.5]] : [[t, a => q.x - 1.15 - a, q.y + .5], [t, a => q.x + q.w + .5, q.y + .5], [t, a => q.x - .2, q.y - 1.5], [t, a => q.x + q.w - a, q.y + 2.5]]); },
  cl(c) { const { g, u, x, y, w, h } = c, col = schCol(c.d.o.c, c.dk); g.fillStyle = c.dk ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.95)'; rr(g, x, y, w, h, u * .45); g.fill(); g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); g.fillStyle = col; rr(g, x + u * .5, y + h / 2 - u * .22, w - u, u * .44, u * .2); g.fill(); },
  sw1(c) { shPlate(c); if (c.S) shJoin(c, 'L', '1', .8); else { const { g, u } = c, a = c.x + 2 * u, b = c.x + 4 * u, y = c.y + u * 1.75; g.strokeStyle = '#7C8894'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(a, y); g.lineTo(a, y + u * .8); g.lineTo(a + u * 1.5, y + u * .15); g.moveTo(b, y); g.lineTo(b, y + u * .8); g.stroke(); } shKey(c, c.x + c.u * .8, c.y + c.u * 3, c.w - c.u * 1.6, c.u * 2.5, c.S); },
  sw2(c) { const { g, u } = c, s = c.S || []; shPlate(c); if (s[1]) shJoin(c, 'L', '2', .95); if (s[0]) shJoin(c, 'L', '1', .5); [0, 1].forEach(i => shKey(c, c.x + u * (.6 + i * 2.5), c.y + u * 3, u * 2.3, u * 2.5, s[i])); },
  swp(c) { shPlate(c); shJoin(c, 'L', c.S ? '2' : '1', c.S ? .9 : .55); shKey(c, c.x + c.u * .8, c.y + c.u * 3, c.w - c.u * 1.6, c.u * 2.5, c.S); shArrow(c, c.x + c.w / 2, c.y + c.u * 4.25); },
  swx(c) { shPlate(c); if (c.S) { shJoin(c, '1', '4', .95); shJoin(c, '2', '3', .5, '#2F6FB0'); } else { shJoin(c, '1', '3', .5); shJoin(c, '2', '4', .95, '#2F6FB0'); } shKey(c, c.x + c.u * 1.2, c.y + c.u * 3, c.w - c.u * 2.4, c.u * 2.5, c.S); shCross(c, c.x + c.w / 2, c.y + c.u * 4.25); },
  btn(c) { const { g, u } = c, on = c.S; shPlate(c); if (on) shJoin(c, 'a2', 'b', .7); g.fillStyle = on ? '#FFE9A8' : '#E9EDF1'; shHole(c, c.x + c.w / 2, c.y + u * 4.2, u * 1.45); g.strokeStyle = on ? '#D99A00' : '#B4BEC8'; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = '#7C8894'; g.lineWidth = 1.5; const q = u * .55, cx = c.x + c.w / 2, y = c.y + u * 4.2; g.beginPath(); g.moveTo(cx - q * 1.3, y + q * .6); g.lineTo(cx - q * .5, y + q * .6); g.lineTo(cx - q * .5, y - q * .6); g.lineTo(cx + q * .5, y - q * .6); g.lineTo(cx + q * .5, y + q * .6); g.lineTo(cx + q * 1.3, y + q * .6); g.stroke(); },
  bell(c) { const { g, u } = c, cx = c.x + c.w / 2, y = c.y + u * 4, k = u * .17; shPlate(c); if (c.on) { g.strokeStyle = '#D99A00'; g.lineWidth = 1.6; for (const s of [-1, 1]) for (const r of [2.1, 2.7]) { g.beginPath(); g.arc(cx, y, u * r, s > 0 ? -.5 : Math.PI - .5, s > 0 ? .5 : Math.PI + .5); g.stroke(); } } g.save(); g.translate(cx - 12 * k, y - 12 * k); g.scale(k, k); g.fillStyle = c.on ? '#FFDD55' : '#EEF1F4'; g.strokeStyle = c.on ? '#C98A00' : '#7C8894'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.fill(glyph('bell')); g.stroke(glyph('bell')); g.restore(); },
  lamp(c) { shBulb(c, c.x + c.w / 2, c.y + c.u * 3.85, c.u * 1.75, c.on); },
  lamp2(c) { const l = c.on || []; [0, 1].forEach(i => shBulb(c, c.x + c.u * (2.1 + i * 3.8), c.y + c.u * 3.85, c.u * 1.55, l[i], i)); },
  sock(c) { shSock(c, c.x + c.w / 2, c.y + c.u * 3.95); }, sockd(c) { shSock(c, c.x + c.w / 2, c.y + c.u * 3.95); },
  s380(c) { const { g, u } = c, cx = c.x + c.w / 2, cy = c.y + u * 4.9, r = u * 2.55; shPlate(c); g.fillStyle = c.S && c.on ? '#FFE9A8' : '#E3E8ED'; shHole(c, cx, cy, r); g.strokeStyle = c.on ? '#D99A00' : '#B4BEC8'; g.lineWidth = 1.5; g.stroke(); ['PE', 'L1', 'L2', 'L3', 'N'].forEach((k, i) => { const a = Math.PI / 2 + i * 2 * Math.PI / 5; g.fillStyle = k === 'PE' ? '#2E9E57' : '#2B323B'; shHole(c, cx + Math.cos(a) * u * 1.55, cy + Math.sin(a) * u * 1.55, u * (k === 'PE' ? .5 : .36)); }); if (c.S && c.on) shBolt(c, cx, cy, u * 1.3); },
  pir(c) { const { g, u } = c, cx = c.x + c.w / 2, y = c.y + u * 1.95, R_ = u * 1.35; shPlate(c); g.fillStyle = '#DDE4EA'; g.beginPath(); g.arc(cx, y, R_, 0, Math.PI); g.closePath(); g.fill(); g.strokeStyle = '#A8B2BC'; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = '#B9C3CC'; g.beginPath(); for (const a of [.25, .5, .75]) { g.moveTo(cx, y); g.lineTo(cx + Math.cos(Math.PI * a) * R_, y + Math.sin(Math.PI * a) * R_); } g.stroke(); if (c.S) { g.strokeStyle = '#D1382E'; g.lineWidth = 1.7; for (const r of [1.8, 2.3]) { g.beginPath(); g.arc(cx, y, u * r, Math.PI * .28, Math.PI * .72); g.stroke(); } } c.T(c.S ? tr`движение` : tr`никого`, cx, c.y + u * 5.2, c.fs * .82, c.S ? '#C0392B' : GR_); },
  fan(c) { shPlate(c); }, // лопасти рисует движение
  psu(c) { const { g, u, x, y, w } = c; shBox(c, x, y, w, c.h, u * .4, '#E9EDF0'); c.T(tr`Блок 220 → 24 В`, x + w / 2, y + u * 2.5, c.fs, DK_, 'center', 800); g.fillStyle = c.sup ? '#2E9E57' : '#B9C1CA'; shHole(c, x + w - u * 1.1, y + u * 3.75, u * .3); },
  led(c) { const { g, u, x, y, w, h } = c; if (c.on) { g.save(); g.shadowColor = '#FFC93C'; g.shadowBlur = u * 2.4; g.fillStyle = '#FFE9A8'; rr(g, x, y + u * 1.6, w, h - u * 1.4, u * .3); g.fill(); g.restore(); } g.fillStyle = c.on ? '#FFF6DA' : c.dk ? '#3A434D' : '#E3E8ED'; rr(g, x, y + u * 1.6, w, h - u * 1.4, u * .3); g.fill(); g.strokeStyle = c.on ? '#D99A00' : '#A8B2BC'; g.lineWidth = 1.1; g.stroke(); for (let i = 0; i < 9; i++) { g.fillStyle = c.on ? '#FFB400' : '#B4BEC8'; rr(g, x + u * (1 + i * 1.95) - u * .35, y + u * 2, u * .8, u * .8, u * .15); g.fill(); } },
  therm(c) { const { g, u, x, y, w } = c, on = c.S; shBox(c, x, y, w, c.h, u * .6, '#FBFCFD'); g.fillStyle = '#11161B'; rr(g, x + u * 6, y + u * .9, u * 7, u * 2.8, u * .35); g.fill(); c.T(on ? '22°' : '28°', x + u * 8.1, y + u * 2.35, c.fs * 1.35, on ? '#FFB347' : '#9FD0FF', 'center', 800); c.T(on ? tr`греет` : tr`тепло`, x + u * 11, y + u * 2.4, c.fs * .8, on ? '#FFB347' : '#9FD0FF'); c.T(tr`Терморегулятор`, x + u * 9.4, y + u * 4.4, c.fs * .92, DK_, 'center', 800); c.T(tr`датчик`, x + u * 11, y + u * 5.75, c.fs * .8, '#3B444E'); },
  mat(c) { const { g, u, x, y, w, h } = c; g.fillStyle = c.on ? (c.dk ? '#3B2418' : '#FFEDE0') : c.dk ? '#232A31' : '#EEF2F6'; rr(g, x, y, w, h, u * .5); g.fill(); g.strokeStyle = c.dk ? '#3A434D' : '#CFD8E1'; g.lineWidth = 1; g.stroke(); g.save(); if (c.on) { g.shadowColor = '#FF7A2F'; g.shadowBlur = u; } g.strokeStyle = c.on ? '#F0641E' : '#9AA4AF'; g.lineWidth = u * .3; g.beginPath(); const n = 9, s = (w - 2 * u) / n; g.moveTo(x + u, y + u * 2.2); for (let i = 0; i < n; i++) { const X = x + u + i * s, up = i % 2; g.lineTo(X, y + u * (up ? 2.2 : 5.2)); g.lineTo(X + s, y + u * (up ? 2.2 : 5.2)); } g.lineTo(x + u + n * s, y + u * 2.2); g.stroke(); g.restore(); },
  ntc(c) { const { g, u, x, y } = c; g.strokeStyle = '#7C8894'; g.lineWidth = u * .26; g.beginPath(); g.moveTo(x + u, y); g.lineTo(x + u, y + u * 1.6); g.lineTo(x + 2 * u, y + u * 2.4); g.moveTo(x + 3 * u, y); g.lineTo(x + 3 * u, y + u * 1.6); g.lineTo(x + 2 * u, y + u * 2.4); g.stroke(); g.fillStyle = '#39424E'; rr(g, x + u * 1.35, y + u * 2, u * 1.3, u * 2, u * .5); g.fill(); },
  hob(c) {
    const { g, u, x, y, w, h } = c, on = c.S && c.on; shBox(c, x, y, w, u * 3, u * .4, '#E9EDF0'); const J = c.o.jump && c.o.jump[c.id] || c.d.o.j;
    for (const [a, b] of J) { const A = x + c.d.t[a][0] * u, B = x + c.d.t[b][0] * u, bad = c.o.jump && !c.d.o.j.some(q => q[0] === a && q[1] === b), hot = c.cur && !c.cur.size; g.strokeStyle = bad ? '#D1382E' : hot ? '#2470EE' : '#B8772F'; g.lineWidth = u * (bad || hot ? .62 : .5); g.beginPath(); g.moveTo(A, y + u * 2.15); g.lineTo(B, y + u * 2.15); g.stroke(); }
    for (const t of [1, 2, 3, 4, 5]) { g.fillStyle = '#8E979F'; shHole(c, x + c.d.t[t][0] * u, y + u * 2.15, u * .42); }
    g.fillStyle = '#14181D'; rr(g, x + u * .6, y + u * 3.5, w - u * 1.2, h - u * 3.5, u * .5); g.fill(); if (c.dk) { g.strokeStyle = '#3A434D'; g.lineWidth = 1; g.stroke(); }
    for (const [X, r] of [[3.2, 1.9], [7.6, 1.5], [12.2, 1.5], [16.6, 1.9]]) { g.save(); if (on) { g.shadowColor = '#FF4A1C'; g.shadowBlur = u * 1.4; } g.strokeStyle = on ? '#FF6A3A' : '#56616C'; g.lineWidth = on ? 2.4 : 1.4; for (const q of on ? [1, .62] : [1]) { g.beginPath(); g.arc(x + X * u, y + u * 6.7, r * q * u, 0, 7); g.stroke(); } g.restore(); }
  },
  out(c) { const { g, u, x, y, w, h } = c; g.strokeStyle = c.dk ? '#4A545F' : '#B4BEC8'; g.lineWidth = 1.2; g.setLineDash([4, 3]); rr(g, x, y, w, h, u * .5); g.stroke(); g.setLineDash([]); c.T(c.d.o.t, x + w / 2, y + u * 2.7, c.fs * .95, c.ink); },
};
DRW.rcbo = DRW.rcd4 = DRW.rcd;
function shBulb(c, x, y, r, on, i = 0) {
  const { g, u } = c; if (!i) shPlate(c); if (on) { const q = g.createRadialGradient(x, y, r * .3, x, y, r * 2.6); q.addColorStop(0, 'rgba(255,205,60,.85)'); q.addColorStop(1, 'rgba(255,205,60,0)'); g.fillStyle = q; shHole(c, x, y, r * 2.6); }
  g.fillStyle = on ? '#FFDD55' : '#EEF1F4'; shHole(c, x, y, r); g.strokeStyle = on ? '#C98A00' : '#8E979F'; g.lineWidth = 1.5; g.stroke(); const k = r * .707; g.beginPath(); g.moveTo(x - k, y - k); g.lineTo(x + k, y + k); g.moveTo(x + k, y - k); g.lineTo(x - k, y + k); g.stroke();
}
function shSock(c, x, y) {
  const { g, u } = c, on = c.S && c.on; shPlate(c); g.fillStyle = on ? '#FFE9A8' : '#E9EDF1'; shHole(c, x, y, u * 1.7); g.strokeStyle = c.on ? '#D99A00' : '#B4BEC8'; g.lineWidth = 1.5; g.stroke();
  if (c.S) { g.fillStyle = '#39424E'; shHole(c, x, y, u * 1.25); shBolt(c, x, y, u * 1.15, on ? '#FFC83D' : '#7C8894'); } else { g.fillStyle = '#39424E'; shHole(c, x - u * .7, y, u * .3); shHole(c, x + u * .7, y, u * .3); g.fillStyle = '#9AA4AF'; g.fillRect(x - u * .3, y - u * 1.65, u * .6, u * .5); g.fillRect(x - u * .3, y + u * 1.15, u * .6, u * .5); }
}
const shBolt = (c, x, y, s, col = '#E0901A') => { const { g } = c; g.fillStyle = col; g.beginPath(); [[.12, -1], [-.62, .12], [-.08, .12], [-.2, 1], [.62, -.2], [.06, -.2]].forEach(([a, b], i) => i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s)); g.closePath(); g.fill(); };

/** Движение поверх рисунка: точки бегут по проводам с током, лопасти крутятся, подсказка мигает. */
function animSch(g, u, D, R, o, t) {
  const lw = clamp(u * .34, 2.6, 4.6);
  for (const [i, dir] of o.flow) { const p = R.paths[i]; if (!p) continue; schPath(g, p, u); g.strokeStyle = o.dk ? '#0E1114' : '#fff'; g.lineWidth = lw * .5; g.lineCap = 'round'; g.setLineDash([u * .05, u * 1.5]); g.lineDashOffset = -dir * t * u * 3.2; g.stroke(); g.setLineDash([]); }
  for (const [id, v] of Object.entries(D.dev)) {
    const d = devOf(v), X = c => (c + .5) * u; if (d.k === 'fan') { const cx = X(d.x + d.w / 2), cy = X(d.y) + u * 3.9, on = o.spin; g.save(); g.fillStyle = on ? '#EAF3FF' : '#E9EDF1'; g.beginPath(); g.arc(cx, cy, u * 1.75, 0, 7); g.fill(); g.strokeStyle = '#A8B2BC'; g.lineWidth = 1.3; g.stroke(); g.translate(cx, cy); g.rotate(on ? t * 7 : .3); g.fillStyle = on ? '#2F6FB0' : '#8E979F'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(u * .85, u * .22, u * .72, u * .4, .35, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0, u * .3, 0, 7); g.fillStyle = '#39424E'; g.fill(); g.restore(); }
    if (o.hint && o.hint.includes(id)) { const s = (t % 1.6) / 1.6, e = u * (.2 + s * .8); g.strokeStyle = `rgba(36,112,238,${(1 - s) * .9})`; g.lineWidth = 2.4; rr(g, X(d.x) - e, X(d.y) - e, d.w * u + 2 * e, d.h * u + 2 * e, u * .7 + e); g.stroke(); }
  }
}

// ---------- экран схемы ----------
let sv = null; // открытая схема: { k, mode, S, step, bad, msg, used, fan }
/** Исходное положение; если с ошибкой автомат сразу отключается, начинаем с отключённого. */
const schStart = () => { const D = SCHEMES[sv.k]; sv.S = schInit(D); sv.msg = ''; sv.fan = 0; if (sv.mode === 'bad') { const t = schRun(D, sv.S, sv.bad).trip; if (t) sv.S[t] = false; } };
const schR = () => { const D = SCHEMES[sv.k], b = sv.mode === 'bad' ? sv.bad : -1; return { D, b, R: schRoute(sv.k, b), r: schRun(D, sv.S, b) }; };
/** Чем заканчивается схема сейчас: светится ли, есть ли напряжение. */
function schSay(D, r) {
  const L = [], one = (on, a, b) => L.push([on ? 'ok' : 'info', on ? a : b]), dev = Object.entries(D.dev), so = dev.filter(([, d]) => d[0] === 'sock' || d[0] === 'sockd');
  for (const [id, [k, , , o = {}]] of dev) {
    const on = r.on[id]; if (k === 'lamp') one(on, o.t ? tr`${upper1(o.t)}: свет горит` : tr`Свет горит`, o.t ? tr`${upper1(o.t)}: свет не горит` : tr`Свет не горит`); if (k === 'bell') one(on, tr`Звонок звонит`, tr`Звонок молчит`); if (k === 'lamp2') one(on[0] || on[1], on[0] && on[1] ? tr`Горят обе группы` : on[0] ? tr`Горит первая группа` : tr`Горит вторая группа`, tr`Свет не горит`);
    if (k === 'vr' && !sv.S[id]) L.push(['bad', tr`Пришло 380 В: реле отключило линию`]); if (k === 'fan') one(on || sv.fan > Date.now(), on ? tr`Вентилятор работает` : tr`Вентилятор ещё крутится`, tr`Вентилятор стоит`); if (k === 'led') one(on, tr`Лента горит`, tr`Лента не горит`); if (k === 'mat') one(on, tr`Пол греется`, tr`Пол не греется`); if (k === 'hob') one(on, sv.S[id] ? tr`Конфорки греют` : tr`На панели есть напряжение`, tr`Панель без напряжения`); if (k === 's380') one(on, sv.S[id] ? tr`Станок работает` : tr`В розетке 380 В`, tr`Розетка без напряжения`); if (k === 'out') one(on, tr`Щит под напряжением`, tr`Щит без напряжения`);
  }
  if (so.length) { const n = so.filter(([id]) => r.on[id]).length; if (so.length === 1 && so[0][1][3]?.t) one(n, tr`${upper1(so[0][1][3].t)} работает`, tr`${upper1(so[0][1][3].t)} отключён`); else one(n, so.length === 1 ? sv.S[so[0][0]] ? tr`Прибор в розетке работает` : tr`В розетке 220 В` : n === so.length ? tr`Во всех розетках 220 В` : tr`220 В в ${n} из ${so.length} розеток`, so.length === 1 ? tr`Розетка без напряжения` : tr`Розетки без напряжения`); }
  return L;
}
const upper1 = s => upCase(s[0]) + s.slice(1);
VIEWS.sch = s => {
  const D = SCHEMES[s.k]; if (!sv || sv.k !== s.k) sv = { k: s.k, mode: 'try', S: schInit(D), step: 0, bad: 0, msg: '', used: false, fan: 0 };
  hd.innerHTML = head(D.t, D.d, themeBtn()); const cols = uniq((sv.mode === 'bad' ? schWires(D, sv.bad) : schWires(D)).map(w => w.c)), dk = isDark(), ph3 = cols.includes('L2'), leg = c => D.leg && D.leg[c] || (c === 'L' && ph3 ? tr`Фаза 1` : SCOL[c][2]), seen = new Set();
  mn.innerHTML = `${seg('schMode', [['try', tr`Проверить`], ['steps', tr`По шагам`], ...(D.bad ? [['bad', D.bad.length > 1 ? tr`Ошибки` : tr`Ошибка`]] : [])], sv.mode)}${sv.mode === 'bad' && D.bad.length > 1 ? `<div class="chips">${D.bad.map((b, i) => chip('schBad', i, b.t, i === sv.bad)).join('')}</div>` : ''}
  <div class="card sch"><canvas id="sch" role="img" aria-label="${tr`${esc(D.t)}: схема`}"></canvas><div id="sInf" class="stack" aria-live="polite"></div><div class="lgs">${['L', 'L2', 'L3', 'T', 'A', 'B', 'N', 'E', 'P', 'M', 'S'].filter(c => cols.includes(c)).filter(c => { const t = leg(c); if (seen.has(t) && c !== 'B') return false; seen.add(t); return c !== 'B' || !cols.includes('A'); }).map(c => `<span><i style="background:${c === 'E' ? `repeating-linear-gradient(90deg,${schCol(c, dk)} 0 5px,#F2D21F 5px 10px)` : cols.includes('B') && c === 'A' ? `linear-gradient(90deg,${schCol('A', dk)} 50%,${schCol('B', dk)} 50%)` : schCol(c, dk)}"></i>${leg(c)}</span>`).join('')}${sv.mode === 'steps' ? '' : `<span><i class="hot"></i>${tr`Есть напряжение`}</span><span><i class="flw"></i>${tr`Идёт ток`}</span>`}</div></div>
  ${D.cab ? `<div class="card stack"><b>${tr`Какой кабель`}</b><ul class="why">${D.cab.map(t => `<li>${I.wire}<span>${t}</span></li>`).join('')}</ul></div>` : ''}
  ${D.note ? `<div class="card stack"><b>${tr`Важно`}</b><span class="sm" style="color:var(--ink)">${typeof D.note === 'function' ? D.note() : D.note}</span></div>` : ''}
  ${D.z.some(z => z[0] === tr`Распредкоробка`) || s.k === 'loop' ? `<div class="card menu">${menuLn('calcO', I.sleeve, tr`Какая гильза нужна`, tr`По числу и сечению жил`, '', 'sleeve')}</div>` : ''}
  <p class="demo">${tr`Соединяйте при отключённом автомате и сначала убедитесь указателем, что напряжения нет. Порядок клемм у вашей марки сверьте с паспортом.`}</p>`;
  schInfo(); paint(() => { const c = $('#sch'); if (!c) return; const w = Math.min(520, c.parentNode.clientWidth), u = w / SCH_W; c.style.width = w + 'px'; c.style.height = (SCHEMES[sv.k].H + 1) * u + 'px'; c.onclick = e => { const b = c.getBoundingClientRect(); schTap((e.clientX - b.left) / u - .5, (e.clientY - b.top) / u - .5); }; schLoop(); });
};
/** Подпись под рисунком: что сейчас происходит, шаг сборки или разбор ошибки. */
function schInfo() {
  const box = $('#sInf'); if (!box) return; const { D, r } = schR(), pills = () => `<div class="chips">${sv.msg ? `<span class="st bad">${I.warn}${sv.msg}</span>` : ''}${r.danger.length ? `<span class="st bad">${I.warn}${tr`Свет погас, но на патроне фаза`}</span>` : ''}${(sv.msg ? [] : schSay(D, r)).map(([k, t]) => `<span class="st ${k}">${k === 'ok' ? I.bolt : k === 'bad' ? I.warn : ''}${t}</span>`).join('')}</div>`;
  if (sv.mode === 'steps') { const n = D.steps.length; box.innerHTML = `<div class="stp"><b>${tr`Шаг ${sv.step + 1} из ${n}`}</b><span>${D.steps[sv.step][0]}</span></div><div class="g2"><button class="btn" data-a="schStep" data-k="-1" ${sv.step ? '' : 'disabled'}>${I.back}${tr`Назад`}</button>${sv.step < n - 1 ? `<button class="btn p" data-a="schStep" data-k="1">${tr`Дальше`}</button>` : `<button class="btn p" data-a="schMode" data-k="try">${tr`Проверить`}</button>`}</div>`; return; }
  const ks = Object.values(D.dev).map(d => d[0]), hint = tr`${D.hint || (ks.some(k => /^sw/.test(k)) ? ks.filter(k => /^sw/.test(k)).length > 1 ? tr`Нажимайте на любой выключатель.` : tr`Нажмите на выключатель.` : ks.includes('hob') ? tr`Нажмите на варочную панель: включатся конфорки.` : ks.includes('s380') ? tr`Нажмите на розетку: включится станок.` : tr`Нажмите на розетку: включится прибор.`)} Автоматы тоже нажимаются.`;
  box.innerHTML = sv.mode === 'bad' ? `${pills()}${D.bad.length > 1 ? '' : `<b>${D.bad[0].t}</b>`}<span>${D.bad[sv.bad].say}</span><span class="sm">${tr`Красным подсвечено, где ошиблись. Нажимайте на схему и смотрите, что будет.`}</span>` : `${pills()}<span class="sm">${hint}</span>`;
}
/** Номера проводов, которые в ошибке идут не так. */
const schWrong = (D, b) => b < 0 ? null : new Set(schWires(D, b).map((w, i) => D.bad[b].set ? D.bad[b].set[i] ? i : -1 : D.w.includes(`${w.a} ${w.b} ${w.c}`) ? -1 : i).filter(i => i >= 0));
let schRaf = 0, schBase = null;
/** Рисует схему и, если есть что двигать, крутит кадры, пока экран открыт. */
function schLoop() {
  cancelAnimationFrame(schRaf); const c = $('#sch'); if (!c) return; const { D, b, R, r } = schR(), dk = isDark(), u = c.clientWidth / SCH_W, st = sv.mode === 'steps' ? sv.step : null, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const o = { S: sv.S, r: st == null ? r : null, step: st, dk, wrong: schWrong(D, b), jump: b >= 0 && D.bad[b].jump }, flow = st == null ? schFlow(D, sv.S, r) : new Map(), hint = !sv.used && sv.mode === 'try' ? Object.entries(D.dev).filter(([, d]) => /^(sw|btn|pir|time|therm)/.test(d[0]) || !Object.values(D.dev).some(x => /^(sw|btn|pir|time|therm)/.test(x[0])) && PLUG.has(d[0])).map(x => x[0]) : null;
  const [g0, w, h] = setupCanvas(c); schBase = schBase || document.createElement('canvas'); schBase.width = c.width; schBase.height = c.height; const g = schBase.getContext('2d'), q = c.width / w; g.setTransform(q, 0, 0, q, 0, 0); drawSch(g, u, D, R, o);
  const frame = ms => { if (!c.isConnected || $('#sch') !== c) return; const t = ms / 1000, spin = st == null && Object.entries(D.dev).some(([id, d]) => d[0] === 'fan' && (r.on[id] || sv.fan > Date.now())); g0.setTransform(1, 0, 0, 1, 0, 0); g0.drawImage(schBase, 0, 0); g0.setTransform(q, 0, 0, q, 0, 0); animSch(g0, u, D, R, { flow, spin, hint, dk }, still ? .4 : t); if (!still && (flow.size || spin || hint)) schRaf = requestAnimationFrame(frame); if (sv.fan && !spin && sv.fan < Date.now()) { sv.fan = 0; schInfo(); } };
  frame(performance.now());
}
const schOpen = k => { sv = null; go({ t: 'sch', k }); };
let schT = 0;
/** Нажатие на схему: x, y в клетках. */
function schTap(x, y) {
  if (sv.mode === 'steps') return; const { D, b, r } = schR(), S = sv.S, near = Object.entries(D.dev).map(([id, v]) => ({ id, d: devOf(v) })).filter(({ d }) => TAPS.has(d.k) && x > d.x - 1 && x < d.x + d.w + 1 && y > d.y - 1 && y < d.y + d.h + 1.8), hit = near.sort((a, c) => Math.abs(x - a.d.x - a.d.w / 2) + Math.abs(y - a.d.y - a.d.h / 2) - Math.abs(x - c.d.x - c.d.w / 2) - Math.abs(y - c.d.y - c.d.h / 2))[0]; if (!hit) return;
  const { id, d } = hit; sv.used = true; sv.msg = ''; clearTimeout(schT);
  if (d.k === 'sw2') { const i = x > d.x + d.w / 2 ? 1 : 0; S[id] = S[id].map((v, j) => j === i ? !v : v); }
  else if (d.k === 'btn') { S[id] = true; const n = schNet(D, S, schWires(D, b)); for (const [k, v] of Object.entries(D.dev)) if (v[0] === 'imp' && n.ph(k + '.A1') && n.n(k + '.A2')) S[k] = !S[k]; schT = setTimeout(() => { S[id] = false; if (cur()?.t === 'sch') schLoop(); }, Object.values(D.dev).some(v => v[0] === 'bell') ? 900 : 350); }
  else S[id] = !S[id];
  const n = schRun(D, S, b), fan = Object.entries(D.dev).find(([, v]) => v[0] === 'fan'); if (fan) sv.fan = r.on[fan[0]] && !n.on[fan[0]] && n.N.ph(fan[0] + '.L') ? Date.now() + 5000 : n.N.ph(fan[0] + '.L') ? sv.fan : 0;
  if (n.trip) { const t = n.trip, short = n.short; schT = setTimeout(() => { S[t] = false; sv.msg = short ? tr`Короткое замыкание: автомат отключился` : /^rcbo/.test(D.dev[t][0]) ? tr`Дифавтомат отключился` : tr`УЗО отключилось`; if (cur()?.t === 'sch') { schInfo(); schLoop(); } }, 420); }
  schInfo(); schLoop();
}
Object.assign(A, {
  schO: b => schOpen(b.dataset.k), schStep: b => { sv.step = clamp(sv.step + +b.dataset.k, 0, SCHEMES[sv.k].steps.length - 1); schInfo(); schLoop(); },
  schMode: b => { const y = scrollY; clearTimeout(schT); sv.mode = b.dataset.k; sv.step = 0; schStart(); render(); scrollTo(0, y); }, schBad: b => { const y = scrollY; clearTimeout(schT); sv.bad = +b.dataset.k; schStart(); render(); scrollTo(0, y); },
});
const SCH_IC = { sw: I.sw, swp: I.swp, bolt: I.bolt, sens: I.g_sens, fan: I.g_fan, wire: I.g_led || I.wire, box: I.jbox, sock: I.sock, hob: I.g_hob, s380: I.g_s380, warm: I.g_warm, shield: I.shield, calc: I.meter, mst: I.g_mst, clock: I.clock, bell: I.g_bell };
VIEWS.tab_sch = () => {
  hd.innerHTML = `<h1>${tr`Схемы`}</h1>${themeBtn()}<button class="ib" data-a="settings" aria-label="${tr`Настройки`}">${I.gear}</button>`;
  mn.innerHTML = `<p class="demo" style="margin-top:2px">${tr`Нажимайте на выключатели прямо на схеме: видно, где фаза и когда загорится свет.`}</p>${SCH_CATS.map(([k, t]) => `<h2>${t}</h2><div class="card menu">${Object.entries(SCHEMES).filter(([, D]) => D.k === k).map(([n, D]) => menuLn('schO', SCH_IC[D.ic] || I.wire, D.t, D.d, '', n)).join('')}</div>`).join('')}`;
};

// ---------- какая схема подходит к точке, группе и прибору в щите ----------
const SCH_PAN = { meter: 'meter', relay: 'vr', spd: 'spd', rcd: 'rcd', mst: 'mst', cbr: 'mst', time: 'time', km: 'time', imp: 'imp' };
/** Схема для точки на плане. */
function schPt(p, t, g) {
  const T_ = t.type; if (isSock(t)) return p.set.topo === 'box' ? 'box' : 'loop'; if (T_ === 'hob' || T_ === 'stove') return g && g.n === 5 ? 'hob3' : 'hob1'; if (T_ === 'mst') return 'mst'; if (T_ === 'mot') return 'pir'; if (T_ === 'swp') { if (g && g.ctl === 'imp') return 'imp'; const K = calc(p).links, m = mates(p, K, t); return (K.get(t.id) || []).flat().length && (m.filter(x => x.type === 'swp').length > 2 || m.some(x => x.type === 'swx')) ? 'way3' : 'way2'; }
  if (T_ === 'swx') return 'way3'; if (T_ === 'btn') return 'imp'; if (T_ === 'bell' || T_ === 'bbtn') return 'bell'; if (T_ === 'sw') return g && g.ctl === 'imp' ? 'imp' : Obj.posts(t) > 1 ? 'two' : 'one'; return { dim: 'one', led: 'led', fan: 'fan', warm: 'warm', s380: 's380' }[T_] || null;
}
/** Схема для группы: по самому сложному, что в ней есть. */
function schGrp(p, g) { if (g.ctl === 'imp') return 'imp'; if (g.ctl) return 'time'; const L = g.pts.map(t => schPt(p, t, g)).filter(Boolean); for (const k of ['way3', 'way2', 'pir', 'two', 'one', 'hob3', 'hob1', 's380', 'warm', 'fan', 'led', 'bell', 'box', 'loop']) if (L.includes(k)) return k; return g.kind === 'light' ? 'one' : null; }
const schLn = k => k ? `<button class="ln tap" data-s="sch:${k}"><span class="ic">${I.sch}</span><span class="f1"><b>${tr`Схема подключения`}</b><br><span class="sm">${SCHEMES[k].t}</span></span>${I.next}</button>` : '';
