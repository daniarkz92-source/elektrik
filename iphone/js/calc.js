'use strict';
// Расчёт объекта: сечения и автоматы, щит, проверки по нормам, работы и материалы.

const COS = { ac: 0.85, fridge: 0.8, hood: 0.9, fan: 0.8, pump: 0.8, sept: 0.8, gate: 0.8, gasb: 0.9 };
// Через что подключается техника: своя розетка или вывод кабеля
const VIA = { oven: 'm_sock', hood: 'm_sock', fridge: 'm_sock', dish: 'm_sock', conv: 'm_sock', gasb: 'm_sock', wash: 'm_sockw', dry: 'm_sockw', boiler: 'm_sockw', pump: 'm_sockw', s380: 'm_s380' };
const BOXES = [[12, 12, 1], [18, 18, 1], [24, 12, 2], [36, 12, 3], [48, 12, 4], [54, 18, 3], [72, 18, 4], [96, 24, 4], [120, 24, 5]]; // модулей, в ряду, рядов
const nextS = s => SECT[SECT.indexOf(s) + 1] || null;

/** Кабель, автомат, УЗО каждой группы. */
function sizeGroups(p, groups) {
  const lay = p.set.gofra && p.set.route !== 'wall' ? 'pipe' : 'air';
  for (const g of groups) {
    const o = p.gs[g.key] || {}, U = U1, load = g.pts.filter(t => !isSw(t) && Obj.kw(t) > 0);
    g.ph = p.set.ph === 3 && g.pts.some(t => PT[t.type].ph3) ? 3 : 1; g.posts = sum(g.pts.filter(isSock), Obj.posts);
    const amps = t => { const kw = Obj.kw(t) * (PT[t.type].k || 1), c = COS[t.type] || 1; return El.ib(kw, g.ph, c); };
    g.kw = sum(load, Obj.kw); g.ibd = sum(load, amps);
    // что могут включить сразу: оценка или число, которое вписал мастер
    g.est0 = g.kind === 'sock' ? rnd(El.sockLoad(g.posts, uniq(g.pts.filter(isSock).map(t => t.room)).filter(id => (Obj.room(p, id) || {}).type === 'room').length) + sum(load, t => Obj.kw(t) * (PT[t.type].k || 1)), 0.01) : rnd(g.kw, 0.01);
    g.may = g.kind === 'sock' && o.kw > 0 ? +o.kw : g.est0;
    // розетки: сколько включат, неизвестно, поэтому линию считаем на полный ток автомата
    g.kwc = g.kind === 'sock' && o.kw > 0 ? +o.kw : g.kind === 'sock' ? Math.min(g.may, (g.posts ? g.kit ? 1.1 : 1 : 0) * (1 + (g.from ? [...g.from].filter(k => /^[SKWO]:/.test(k)).length : 0)) + g.kw) : sum(load, t => Obj.kw(t) * (PT[t.type].k || 1));
    const min = g.kind === 'light' ? 1.5 : g.kind === 'sock' ? 2.5 : Math.max(...g.pts.map(t => PT[t.type].min || 2.5));
    let In = g.kind === 'sock' ? 16 : Math.max(PAIR[min], El.breaker(g.ibd) || 100);
    if (o.in) In = o.in;
    let s = SECT.find(x => x >= min && PAIR[x] >= In) || 16; g.s0 = s; g.lay = o.lay || lay;
    g.ib = g.kind === 'sock' ? In : g.ibd; g.lim = El.dropMax(g.kind);
    g.ibv = g.kind === 'sock' ? 10 : g.ibd; // потеря напряжения на розетках: прибор 2,2 кВт на самой дальней
    if (o.s) s = o.s; else while (El.drop(g.ibv, g.far || 0, s, g.ph) > g.lim && s < 16) s = nextS(s);
    g.in = In; g.s = s; g.min = min; g.n = g.ph === 3 ? 5 : 3; g.ch = o.ch || 'C'; g.up = !o.s && s > g.s0; g.man = !!(o.s || o.in || o.ch || o.rcd != null || o.phase || o.lay || o.kw);
    g.iz = El.iz(s, g.lay); g.drop = El.drop(g.ibv, g.far || 0, s, g.ph); g.mark = tr`ВВГнг(А)-LS ${cabTxt(g.n, s)}`; g.cab = cabKey(g.n, s);
    g.need = g.kind !== 'light' || /:o$/.test(g.key) || !!p.set.lightRcd; g.rcd = o.rcd != null ? o.rcd : g.need;
    g.leak = El.leak((g.kind === 'sock' ? g.kwc * 1000 / U : g.ibd * 0.7), g.len || 0); g.phase = g.ph === 3 ? 'ABC' : o.phase || '';
  }
  // фазы: самую тяжёлую группу — на самую свободную фазу
  const L = { A: 0, B: 0, C: 0 };
  if (p.set.ph === 3) {
    for (const g of groups) if (g.ph === 3) for (const k of 'ABC') L[k] += g.kwc / 3; else if (g.phase) L[g.phase] += g.kwc;
    for (const g of groups.filter(g => !g.phase).sort((a, b) => b.kwc - a.kwc)) { g.phase = Object.keys(L).sort((a, b) => L[a] - L[b])[0]; L[g.phase] += g.kwc; }
  } else for (const g of groups) { g.phase = 'A'; L.A += g.kwc; }
  return L;
}

// Модульные контакторы: полюса_ток → сколько модулей занимает (каталог ABB ESB)
const KMOD = { '2_25': 1, '2_40': 3, '2_63': 3, '2_100': 3, '4_25': 2, '4_40': 3, '4_63': 3, '4_100': 6 };
const kmIn = a => [25, 40, 63, 100].find(n => n >= a) || 100;
const meterMod = s => s.meterW || (s.ph === 3 ? 8 : 6);

/** Состав щита: ввод, счётчик, реле, УЗО с группами под ним, автоматы, контакторы; раскладка по рядам.
 *  tag — номинал для списка в магазин, of — линия, которой управляет прибор. */
function makePanel(p, groups, load) {
  const S_ = p.set, ph3 = S_.ph === 3, main = S_.main || El.main(S_.kw, S_.ph) || 100, items = [], units = [];
  const it = (k, mod, t, o) => { const x = Object.assign({ k, mod, t }, o); items.push(x); return x; };
  const unit = l => units.push(l), np = ph3 ? 4 : 2;
  const km = (n, a, o) => { const i = kmIn(a); return it(o.k || 'km', KMOD[`${n}_${i}`], tr`${i} А`, Object.assign({ in: i, poles: n, pr: `k_${n}_${i}`, wk: 'w_ctl' }, o)); };
  unit([it('main', ph3 ? 3 : 2, `C${main}`, { name: tr`Вводной автомат`, in: main, pr: ph3 ? 'b_3' : 'b_2', tag: `C${main}`, wk: 'w_br3', poles: ph3 ? 3 : 2 })]);
  if (S_.meter) unit([it('meter', meterMod(S_), ph3 ? tr`3 фазы` : tr`1 фаза`, { name: tr`Счётчик электроэнергии`, pr: ph3 ? 'x_meter3' : 'x_meter1', wk: 'w_meter' })]);
  if (S_.spd) unit([it('spd', np, 'T2', { name: tr`УЗИП, защита от грозы`, pr: ph3 ? 'x_spd4' : 'x_spd2', wk: 'w_relay' })]);
  if (S_.relay) unit(ph3 ? 'ABC'.split('').map(f => it('relay', 2, '63', { name: tr`Реле напряжения, фаза ${f}`, in: 63, pr: 'x_relay', wk: 'w_relay', phase: f })) : [it('relay', 2, '63', { name: tr`Реле напряжения`, in: 63, pr: 'x_relay', wk: 'w_relay' })]);
  const rIn = El.rcdIn(main), rp = n => `r_${n}_${Math.min(80, rIn)}`;
  if (S_.fire) { const ma = ph3 ? 300 : 100; unit([it('fire', np, `${rIn}`, { name: tr`Противопожарное УЗО`, in: rIn, ma, pr: rp(np), tag: tr`${ma} мА, тип S`, wk: ph3 ? 'w_rcd4' : 'w_rcd2' })]); }
  const br = g => it('br', g.ph === 3 ? 3 : 1, `${g.ch}${g.in}`, { g, name: g.t, in: g.in, pr: g.ph === 3 ? 'b_3' : 'b_1', tag: `${g.ch}${g.in}`, wk: g.ph === 3 ? 'w_br3' : 'w_br1', phase: g.phase });
  /** Приборы управления, которые стоят сразу за автоматом линии. */
  const ctl = g => {
    const n = g.ph === 3 ? 4 : 2, t = lower(g.t);
    if (g.ctl === 'imp') return g.imp.map((q, i) => it('imp', 1, tr`16 А`, { of: g, n: i + 1, sub: q.t, name: tr`Импульсное реле: ${q.t}`, in: 16, pr: 'x_imp', wk: 'w_ctl' }));
    if (g.ctl === 'time') return [it('time', 2, tr`16 А`, { of: g, name: tr`Реле времени: ${t}`, in: 16, pr: 'x_time', wk: 'w_ctl' }), ...(g.ph === 3 || g.in > 16 ? [km(n, g.in, { of: g, name: tr`Контактор: ${t}` })] : [])]; // контакты реле времени держат 16 А, дальше нужен контактор
    return g.ctl === 'cont' ? [km(n, g.in, { of: g, name: tr`Контактор: ${t}` })] : [];
  };
  const line = (x, g) => [x, ...ctl(g)];
  const cls = g => g.ph === 3 ? 5 : g.wet || g.pts.some(t => ['wash', 'dry', 'boiler', 'flow', 'warm', 'towel'].includes(t.type)) ? 2 : g.kit || g.pts.some(t => ['hob', 'stove', 'oven', 'fridge', 'dish', 'hood'].includes(t.type)) ? 1 : g.pts.some(t => ['pump', 'sept', 'gate', 'ev', 'gasb', 's380', 'ebo'].includes(t.type)) || /^O:/.test(g.key) ? 3 : 0;
  const fits = (b, x) => b.l.length + x.l.length <= 5 && b.leak + x.leak <= 10; let rno = 0;
  const lines = list => {
    const free = list.filter(g => !g.rcd), prot = list.filter(g => g.rcd), bins = [];
    if (free.length) { if (ph3) for (const f of ['ABC', 'A', 'B', 'C']) { const l = free.filter(g => g.phase === f); if (l.length) unit(l.flatMap(g => line(br(g), g))); } else unit(free.flatMap(g => line(br(g), g))); }
    if (S_.prot === 'rcbo') { for (const g of prot) unit(line(it('rcbo', g.ph === 3 ? 4 : 2, `${g.ch}${g.in}`, { g, name: g.t, in: g.in, ma: 30, pr: g.ph === 3 ? 'd_4' : 'd_2', tag: `${g.ch}${g.in}`, wk: g.ph === 3 ? 'w_rcd4' : 'w_rcd2', phase: g.phase }), g)); return; }
    for (const g of prot) { const c = cls(g), one = { c, ph: g.phase, l: [g], leak: g.leak }, b = bins.find(b => b.c === c && b.ph === g.phase && fits(b, one)); if (b) { b.l.push(g); b.leak += g.leak; } else bins.push(one); }
    for (let again = true; again;) { again = false; for (const a of bins) { const b = bins.find(b => b !== a && b.ph === a.ph && fits(a, b)); if (b) { a.l.push(...b.l); a.leak += b.leak; bins.splice(bins.indexOf(b), 1); again = true; break; } } }
    bins.sort((a, b) => a.ph.length - b.ph.length || a.ph.localeCompare(b.ph) || a.c - b.c);
    for (const b of bins) { const n = b.ph === 'ABC' ? 4 : 2, no = ++rno, r = it('rcd', n, `${rIn}`, { no, name: tr`УЗО ${no}`, in: rIn, ma: 30, leak: b.leak, list: b.l, pr: rp(n), tag: tr`30 мА`, wk: n === 4 ? 'w_rcd4' : 'w_rcd2', phase: b.ph }); b.l.sort((x, y) => x.no - y.no); b.l.forEach(g => { g.rcdNo = no; }); unit([r, ...b.l.flatMap(g => line(br(g), g))]); }
  };
  // «Всё выключить»: сначала линии, которые остаются, потом контактор и всё, что он отключает
  const off = p.pts.some(t => t.type === 'mst') ? groups.filter(g => !g.keep) : [], master = off.length > 0;
  if (master) { lines(groups.filter(g => g.keep)); unit([it('cbr', 1, 'C6', { name: tr`Автомат кнопки «Всё выключить»`, in: 6, pr: 'b_1', tag: 'C6', wk: 'w_br1' }), km(np, main, { k: 'mst', name: tr`Контактор «Всё выключить»` })]); lines(off); } else lines(groups);
  // шины: ноль у каждого УЗО свой, земля общая
  const ns = l => l.map(g => g.no), rcds = items.filter(x => x.k === 'rcd'), open = groups.filter(g => !g.rcdNo && !(S_.prot === 'rcbo' && g.rcd));
  const buses = () => [...(open.length ? [{ k: 'N', t: tr`N, общая`, l: ns(open) }] : []), ...rcds.map(r => ({ k: 'N', t: tr`N от УЗО ${r.no}`, l: ns(r.list) })), ...(groups.length ? [{ k: 'PE', t: tr`PE, земля`, l: ns(groups) }] : [])];
  const mods = sum(items, x => x.mod), want = Math.ceil(mods * (1 + S_.spare / 100 * 0.8)); // небольшой недобор запаса лучше, чем пустой ряд в щите
  const pack = (w, rows) => { const R = [[]]; let n = 0; for (const u of units) { const m = sum(u, x => x.mod); if (n + m > w && n && m <= w) { R.push([]); n = 0; } for (const x of u) { if (n + x.mod > w) { R.push([]); n = 0; } R[R.length - 1].push(x); n += x.mod; } } return R.length <= rows ? R : null; };
  let bx = null, rows = null; for (const b of BOXES) { if (b[0] < want) continue; rows = pack(b[1], b[2]); if (rows) { bx = b; break; } }
  if (!bx) { bx = [Math.ceil(want / 24) * 24, 24, Math.ceil(want / 24)]; rows = pack(24, 99); bx[2] = Math.max(bx[2], rows.length); bx[0] = bx[2] * 24; }
  while (rows.length < bx[2]) rows.push([]);
  // нагрузка: сумма мощностей и коэффициент спроса квартиры
  const kits = uniq(groups.filter(g => g.kit).map(g => g.rooms[0] && g.rooms[0].id)).length;
  const sl = groups.filter(g => g.kind === 'sock' && !g.kit && g.posts), lines_ = S_.sep ? Math.min(sl.length, partsOf(sum(sl, g => g.posts), uniq(sl.flatMap(g => g.pts.filter(isSock).map(t => t.room))).length)) : sl.length; // свои линии у каждой комнаты не прибавляют квартире нагрузки
  const decl = sum(groups, g => g.kw) + 2.2 * kits + lines_, ks = El.ks(decl), calc = decl * ks;
  const v = Object.values(load).sort((a, b) => b - a), imb = ph3 && v[0] > 0 ? (v[0] - v[2]) / v[0] : 0;
  return { main, items, units, rows, box: bx[0], perRow: bx[1], mods, free: bx[0] - mods, decl, ks, calc, ib: El.ib(calc, S_.ph), load, imb, rcds, ph3, master, buses };
}

// ---------- проверки ----------
const hasKit = (p, r) => sum(p.pts.filter(t => t.room === r.id && (isSock(t) || (ptCat(t) === 'dev' && !['hob', 'stove', 'warm', 'fan'].includes(t.type)))), t => isSock(t) ? Obj.posts(t) : 1);
const RULES = [
  ['panel', tr`Щит стоит на плане`, '', (p, c) => c.w.panel || !p.pts.some(t => ptCat(t) !== 'mark') ? [] : [{ s: 'bad', t: tr`На плане нет щита`, d: tr`Поставьте щит: от него считаются трассы, метраж кабеля и группы.`, go: { mode: 'pan' } }]],
  ['sock', tr`Розеток не меньше нормы`, () => trRef(NR.sock.src), (p, c) => p.rooms.flatMap(r => {
    const need = sockNeed(r); if (!need) return []; const kit = r.type === 'kitchen', has = kit ? hasKit(p, r) : p.pts.filter(t => t.room === r.id && isSock(t)).length;
    return has >= need ? [] : [{ s: 'warn', t: tr`${r.t}: розеток ${has}, нужно ${need}`, d: NR.sock.d[r.type], go: { room: r.id } }];
  })],
  ['reach', tr`До розетки не дальше 4 м`, () => trRef(NR.sock.src), (p, c) => !NR.reach ? null : p.rooms.filter(r => ['room', 'kitchen'].includes(r.type)).flatMap(r => { const d = farSock(p, r); return !d || d <= NR.reach + 0.05 ? [] : [{ s: 'warn', t: tr`${r.t}: до ближайшей розетки ${num1(d)} м`, d: tr`По норме от любого места комнаты до розетки не больше ${NR.reach} м. Поставьте ещё одну у дальней стены.`, go: { room: r.id } }]; })],
  ['ip', tr`Во влажных комнатах розетки IP44`, () => tr`правило монтажа` + (ref('zone') ? `; ${tr`зоны:`} ` + ref('zone') : ''), (p, c) => p.pts.filter(t => ['sock', 'sockk', 'sockf', 'socko'].includes(t.type) && ['bath', 'wc'].includes((Obj.room(p, t.room) || {}).type)).map(t => ({ s: 'warn', t: tr`${Obj.room(p, t.room).t}: обычная розетка`, d: tr`Рядом с водой надёжнее влагозащищённая розетка IP44 с крышкой: брызги не попадут на контакты.`, go: { pt: t.id }, fix: [tr`Заменить на IP44`, 'ip44', t.id] }))],
  ['trafo', tr`Розетки в ванной через разделительный трансформатор`, () => ref('zone'), (p, c) => !NR.trafo ? null : p.rooms.filter(r => r.type === 'bath').flatMap(r => { const l = p.pts.filter(t => t.room === r.id && (isSock(t) || VIA[t.type])); return l.length ? [{ s: 'warn', t: tr`${r.t}: розетка без разделительного трансформатора`, d: tr`По нормам Узбекистана розетку в ванной ставят только через разделительный трансформатор. Вынесите её за дверь или поставьте трансформатор.`, go: { pt: l[0].id } }] : []; })],
  ['zone', tr`До ванны и душа не меньше 60 см`, () => ref('zone'), (p, c) => p.pts.filter(t => (isSock(t) || isCtl(t) || VIA[t.type]) && t.room).flatMap(t => {
    const q = Obj.pos(p, t), m = p.pts.filter(b => (b.type === 'bath' || b.type === 'shower') && b.f === t.f && b.room === t.room).map(b => distMark(b, q)).sort((a, b) => a - b)[0];
    return m == null || m >= 0.595 ? [] : [{ s: 'bad', t: tr`${Obj.room(p, t.room).t}: ${lower(PT[t.type].s)} в ${Math.round(m * 100)} см от воды`, d: tr`Ближе 60 см к ванне и двери душа ставить розетки и выключатели нельзя. Передвиньте точку.`, go: { pt: t.id } }];
  })],
  ['swwet', tr`Выключатели и щит вынесены из санузлов`, () => ref('swwet'), (p, c) => p.pts.filter(t => t.room && ['bath', 'wc'].includes((Obj.room(p, t.room) || {}).type) && (t.type === 'panel' || t.type === 'warm' || (isCtl(t) && PT[t.type].wall))).map(t => ({ s: t.type === 'panel' ? 'bad' : 'warn', t: tr`${Obj.room(p, t.room).t}: ${t.type === 'warm' ? tr`терморегулятор` : lower(PT[t.type].t)} внутри`, d: tr`В ванной, туалете и душевой щиты, выключатели и терморегуляторы не ставят. Вынесите в коридор, к двери.`, go: { pt: t.id } }))],
  ['gas', tr`До газовой трубы не меньше 50 см`, () => ref('gas'), (p, c) => p.pts.filter(t => (isSock(t) || isCtl(t) || VIA[t.type] || t.type === 'panel')).flatMap(t => { const q = Obj.pos(p, t), m = p.pts.filter(b => b.type === 'gas' && b.f === t.f).map(b => distMark(b, q)).sort((a, b) => a - b)[0]; return m == null || m >= 0.495 ? [] : [{ s: 'bad', t: tr`${Obj.name(t)} в ${Math.round(m * 100)} см от газовой трубы`, d: tr`От выключателей, розеток и щита до газовой трубы нужно не меньше 50 см.`, go: { pt: t.id } }]; })],
  ['light', tr`В каждой комнате есть свет и выключатель`, '', (p, c) => {
    const on = new Set([...c.links.values()].flat(2)), res = [], any = p.pts.some(t => ptCat(t) !== 'mark');
    for (const r of p.rooms) { if (['out', 'balcony', 'stairs'].includes(r.type)) continue; if (any && !p.pts.some(t => t.room === r.id && isLamp(t) && t.type !== 'fan')) res.push({ s: 'warn', t: tr`${r.t}: нет света`, d: tr`Поставьте светильник или люстру.`, go: { room: r.id } }); }
    const miss = p.pts.filter(t => isLamp(t) && !on.has(t.id)); for (const id of uniq(miss.map(t => t.room))) { const l = miss.filter(t => t.room === id), r = Obj.room(p, id); res.push({ s: 'warn', t: tr`${r ? r.t : tr`Без комнаты`}: ${l.length === 1 ? lower(PT[l[0].type].s) : cnt(l.length, tr`светильник`, 'светильника', 'светильников')} без выключателя`, d: tr`Поставьте выключатель в комнате или снаружи у двери: программа свяжет их сама.`, go: { pt: l[0].id } }); }
    return res;
  }],
  ['idle', tr`Каждый выключатель что-то включает`, '', (p, c) => p.pts.filter(t => isSw(t) && !(c.links.get(t.id) || []).flat().length).map(t => ({ s: 'info', t: tr`${(Obj.room(p, t.room) || { t: tr`План` }).t}: выключатель ничего не включает`, d: tr`Откройте выключатель и отметьте светильники, или уберите его.`, go: { pt: t.id } }))],
  ['btn', tr`Кнопки без фиксации работают через импульсное реле`, tr`правило монтажа`, (p, c) => c.groups.filter(g => g.ctl !== 'imp' && g.pts.some(t => t.type === 'btn')).map(g => ({ s: 'warn', t: tr`Гр. ${g.no}: кнопке нужно импульсное реле`, d: impOk(g) ? tr`Кнопка без фиксации отпускается сама и свет не держит. Реле в щите переключает его каждым нажатием. Остальные выключатели этой линии тоже станут кнопками.` : tr`Кнопка без фиксации сама свет не держит, а на этой линии есть диммер или датчик: реле с ними не работает. Перенесите кнопку и её светильники в другую группу.`, go: { g: g.key }, ...(impOk(g) ? { fix: [tr`Поставить импульсное реле`, 'imp', g.key] } : {}) }))],
  ['drv', tr`Блоку питания ленты есть место в слаботочном щите`, '', (p, c) => { const l = p.pts.filter(t => t.type === 'led' && t.drv === 'low'); return !l.length ? null : p.pts.some(t => t.type === 'lowp') ? [] : [{ s: 'warn', t: tr`Нет слаботочного щита для блока питания ленты`, d: tr`У ленты выбрано «драйвер в слаботочном щите», а щита на плане нет: кабель пока посчитан от электрощита.`, go: { pt: l[0].id }, fix: [tr`Поставить слаботочный щит`, 'lowp'] }]; }],
  ['cross', tr`Перекрёстный стоит между двумя проходными`, tr`правило монтажа`, (p, c) => {
    const seen = new Set(), res = []; for (const t of p.pts) { if ((t.type !== 'swp' && t.type !== 'swx') || seen.has(t.id)) continue; const M = mates(p, c.links, t); M.forEach(x => seen.add(x.id)); if (!(c.links.get(t.id) || []).flat().length) continue; const a = M.filter(x => x.type === 'swp'), x = M.filter(x => x.type === 'swx'), r = (Obj.room(p, t.room) || { t: tr`План` }).t;
      if (x.length && a.length < 2) res.push({ s: 'warn', t: tr`${r}: перекрёстному не хватает проходных`, d: tr`Перекрёстный выключатель работает только между двумя проходными, а на этих светильниках проходных ${a.length}. Поставьте проходные в начале и в конце.`, go: { pt: x[0].id } });
      if (a.length > 2) { const b = midSw(p, a); res.push({ s: 'warn', t: tr`${r}: проходных ${a.length}, нужен перекрёстный`, d: tr`Из трёх и больше мест свет включают так: проходные только первый и последний, между ними перекрёстные.`, go: { pt: b.id }, fix: [tr`Заменить средний на перекрёстный`, 'cross', b.id] }); } }
    return res;
  }],
  ['bell', tr`У звонка есть кнопка`, '', (p, c) => { const a = p.pts.filter(t => t.type === 'bell'), b = p.pts.filter(t => t.type === 'bbtn'); return !a.length && !b.length ? null : a.length && !b.length ? [{ s: 'warn', t: tr`У звонка нет кнопки`, d: tr`Поставьте кнопку звонка у входной двери: кабель до неё посчитается сам.`, go: { pt: a[0].id } }] : b.length && !a.length ? [{ s: 'warn', t: tr`Кнопка звонка есть, а звонка нет`, d: tr`Поставьте звонок в прихожей: он питается от линии света.`, go: { pt: b[0].id } }] : []; }],
  ['eq', tr`В ванной есть уравнивание потенциалов`, () => ref('eq'), (p, c) => !p.pts.some(t => !['mark', 'pan'].includes(ptCat(t))) ? [] : Eq.rooms(p).flatMap(r => { const k = p.pts.find(t => t.type === 'kup' && t.room === r.id); return !k ? [{ s: 'warn', t: tr`${r.t}: нет уравнивания потенциалов`, d: tr`Ванну, трубы и контакты PE соединяют проводом через коробку КУП: тогда между краном и ванной не появится опасное напряжение.`, go: { eq: 1 }, fix: [tr`Поставить коробку`, 'kup', r.id] }] : !Eq.items(p, k).some(x => x.on) ? [{ s: 'warn', t: tr`${r.t}: к коробке уравнивания ничего не присоединено`, d: tr`Отметьте, что есть в ванной: ванна, трубы, полотенцесушитель.`, go: { eq: 1 } }] : []; })],
  ['light1', tr`Свет дома не на одной линии`, tr`правило монтажа`, (p, c) => c.groups.filter(g => g.kind === 'light' && /:1$/.test(g.key)).flatMap(g => { const R = uniq(g.pts.filter(isLamp).map(t => t.room)).map(id => Obj.room(p, id)).filter(Boolean); return R.length > 3 && R.some(r => r.type === 'room') && R.some(r => r.type !== 'room') ? [{ s: 'info', t: tr`Гр. ${g.no}: весь свет на одной линии`, d: tr`Если автомат отключится, темно станет везде. Удобнее развести комнаты и кухню с коридором на две линии.`, go: { g: g.key }, fix: [tr`Разделить свет на две линии`, 'light2', g.key] }] : []; })],
  ['sockh', tr`Розетки не выше 1 м`, () => ref('sockh'), (p, c) => { const l = !NR.sockMax ? [] : p.pts.filter(t => isSock(t) && Obj.z(p, t) > 1.001); return l.length ? [{ s: 'info', t: tr`Розетки выше 1 м: ${l.length}`, d: tr`Самая высокая на ${num(Math.max(...l.map(t => Obj.z(p, t))))} м. По норме в жилых комнатах розетки ставят не выше 1 м от пола. Высоту «над столом» можно поменять в условиях объекта.`, go: { pt: l[0].id } }] : []; }],
  ['swh', () => tr`Выключатели не выше ${num(NR.swMax)} м`, () => ref('swh'), (p, c) => p.pts.filter(t => isCtl(t) && PT[t.type].wall && Obj.z(p, t) > NR.swMax + 0.001).slice(0, 1).map(t => ({ s: 'info', t: tr`Выключатель на высоте ${num(Obj.z(p, t))} м`, d: tr`По норме выключатели ставят не выше ${num(NR.swMax)} м от пола, со стороны ручки двери.`, go: { pt: t.id } }))],
  ['iz', tr`Автомат защищает кабель`, () => ref('iz') + `; ${tr`МЭК 60364-4-43`}`, (p, c) => c.groups.filter(g => g.in > g.iz + 1e-6).map(g => ({ s: 'bad', t: tr`Гр. ${g.no}: автомат ${g.in} А велик для кабеля ${cabTxt(g.n, g.s)}`, d: tr`Этот кабель держит ${num1(g.iz)} А (${trRef(LAYS[g.lay].src)}). Он перегреется раньше, чем автомат отключит линию.`, go: { g: g.key }, fix: [tr`Подобрать заново`, 'auto', g.key] }))],
  ['ib', tr`Автомат выдерживает нагрузку`, tr`МЭК 60364-4-43`, (p, c) => c.groups.filter(g => g.kind !== 'sock' && g.ib > g.in + 1e-6).map(g => ({ s: 'bad', t: tr`Гр. ${g.no}: нагрузка ${num1(g.ib)} А, автомат ${g.in} А`, d: tr`Автомат будет отключаться под нагрузкой. Нужен автомат больше и под него кабель толще.`, go: { g: g.key }, fix: [tr`Подобрать заново`, 'auto', g.key] }))],
  ['s16', tr`Розеточные линии не больше 16 А`, () => ref('s16'), (p, c) => c.groups.filter(g => g.kind === 'sock' && g.posts && g.in > 16).map(g => ({ s: 'bad', t: tr`Гр. ${g.no}: на розетках автомат ${g.in} А`, d: tr`Розетка рассчитана на 16 А. С автоматом больше она расплавится раньше, чем отключится линия.`, go: { g: g.key }, fix: [tr`Поставить 16 А`, 'auto', g.key] }))],
  ['min', tr`Сечение не меньше нормы`, () => ref('min'), (p, c) => c.groups.filter(g => g.s < g.min).map(g => ({ s: 'warn', t: tr`Гр. ${g.no}: кабель ${cabTxt(g.n, g.s)} тонковат`, d: tr`Для этой линии нужно не меньше ${num(g.min)} мм².`, go: { g: g.key }, fix: [tr`Подобрать заново`, 'auto', g.key] }))],
  ['drop', tr`Напряжение на концах линий в норме`, tr`ГОСТ Р 50571.5.52, табл. G.52.1`, (p, c) => c.groups.filter(g => g.drop > g.lim + 0.005).map(g => ({ s: 'warn', t: tr`Гр. ${g.no}: теряется ${num1(g.drop)} % напряжения`, d: tr`Линия ${Math.round(g.far)} м. Допустимо ${g.lim} %. Возьмите сечение больше или разделите группу.`, go: { g: g.key } }))],
  ['trip', tr`Автомат отключит замыкание в конце линии`, () => ref('trip'), (p, c) => c.groups.filter(g => g.far > El.lenTrip(g.in, g.s, g.ch) && !g.rcd).map(g => ({ s: 'warn', t: tr`Гр. ${g.no}: длинная линия, ${Math.round(g.far)} м`, d: tr`При замыкании в конце линии автомат ${g.ch}${g.in} может отключиться не сразу. Поставьте характеристику B или кабель толще.`, go: { g: g.key } }))],
  ['sload', tr`Розеточным линиям хватает автомата`, '', (p, c) => c.groups.filter(g => g.kind === 'sock' && g.may > SOCK_MAX + 0.05).map(g => ({ s: 'warn', t: tr`Гр. ${g.no}: на розетках до ${num1(g.may)} кВт`, d: tr`Линия с автоматом 16 А держит ${num1(SOCK_MAX)} кВт. Если включить всё сразу, автомат отключится. Разделите группу или впишите в ней свою нагрузку.`, go: { g: g.key }, ...(canSplit(p, g) ? { fix: [tr`Разделить группу`, 'split', g.key] } : {}) }))],
  ['posts', tr`На одной линии не больше 10 розеток`, tr`правило монтажа`, (p, c) => c.groups.filter(g => g.posts > 10 && g.may <= SOCK_MAX + 0.05).map(g => ({ s: 'info', t: tr`Гр. ${g.no}: розеток ${g.posts}`, d: tr`Подсказка: обычно держат до 10 розеток на линии. По нагрузке линия проходит, решайте сами.`, go: { g: g.key }, ...(canSplit(p, g) ? { fix: [tr`Разделить на две линии`, 'split', g.key] } : {}) }))],
  ['kit2', tr`Розетки кухни на двух линиях`, tr`правило монтажа`, (p, c) => c.groups.filter(g => g.kit && g.posts > 6 && g.posts <= 10 && g.may <= SOCK_MAX + 0.05).map(g => ({ s: 'info', t: tr`Гр. ${g.no}: в кухне ${g.posts} розеток на одной линии`, d: tr`Чайник и микроволновка вместе уже близки к пределу одной линии. Удобнее развести розетки кухни на две.`, go: { g: g.key }, ...(canSplit(p, g) ? { fix: [tr`Разделить на две линии`, 'split', g.key] } : {}) }))],
  ['rcd', tr`Розетки и влажные комнаты под УЗО 30 мА`, () => ref('rcd'), (p, c) => c.groups.filter(g => !g.rcd && (g.kind === 'sock' || g.pts.some(t => PT[t.type].wet))).map(g => ({ s: NR.soft ? 'warn' : 'bad', t: tr`Гр. ${g.no}: нет УЗО`, d: tr`Линии розеток, ванной и улицы защищают УЗО на 30 мА: оно спасает человека при ударе током.`, go: { g: g.key }, fix: [tr`Поставить под УЗО`, 'rcd', g.key] }))],
  ['leak', tr`УЗО не будут срабатывать зря`, () => ref('leak'), (p, c) => c.panel.rcds.filter(r => r.leak > (r.list.length > 1 ? 10.05 : 15)).map(r => ({ s: 'warn', t: tr`${r.name}: своя утечка ${num1(r.leak)} мА`, d: tr`Собственная утечка линий должна быть не больше трети от 30 мА. Перенесите часть групп под другое УЗО.`, go: { panel: 1 } }))],
  ['main', tr`Ввода хватает на всю нагрузку`, tr`СП 256.1325800.2016, табл. 7.2`, (p, c) => c.panel.calc <= p.set.kw + 0.05 ? [] : [{ s: 'warn', t: tr`Нагрузка ${num1(c.panel.calc)} кВт, выделено ${num1(p.set.kw)} кВт`, d: tr`Вводной автомат ${c.panel.main} А защитит сеть, но если включить всё сразу, он отключится. Помогут реле приоритета или заявка на большую мощность.`, go: { panel: 1 } }]],
  ['sel', tr`Вводной автомат больше групповых`, tr`правило селективности`, (p, c) => { const m = Math.max(0, ...c.groups.map(g => g.in)); return m < c.panel.main ? [] : [{ s: 'warn', t: tr`Вводной ${c.panel.main} А не больше группового ${m} А`, d: tr`При перегрузке одной линии отключится весь дом. Нужен ввод больше: уточните выделенную мощность.`, go: { panel: 1 } }]; }],
  ['phase', tr`Фазы загружены ровно`, tr`ВСН 59-88, п. 7.5`, (p, c) => c.panel.imb <= 0.3 ? [] : [{ s: 'warn', t: tr`Перекос фаз ${Math.round(c.panel.imb * 100)} %`, d: tr`Разница между фазами должна быть не больше 30 %. Перенесите часть групп на свободную фазу.`, go: { panel: 1 } }]],
  ['spd', tr`Воздушный ввод защищён от грозы`, () => ref('spd'), (p, c) => p.set.over && !p.set.spd ? [{ s: 'bad', t: tr`Нет УЗИП при воздушном вводе`, d: tr`Если кабель к дому идёт по столбам, в щите обязательно ставят защиту от грозы.`, go: { panel: 1 }, fix: [tr`Добавить УЗИП`, 'spd'] }] : []],
  ['free', tr`Все точки стоят в комнатах`, '', (p, c) => { const l = p.pts.filter(t => !t.room); return l.length ? [{ s: 'info', t: tr`${cnt(l.length, tr`точка`, 'точки', 'точек')} вне комнат`, d: tr`Передвиньте их в комнату, чтобы метраж посчитался верно.`, go: { pt: l[0].id } }] : []; }],
  ['over', tr`Комнаты не наложены друг на друга`, '', (p, c) => { for (const a of p.rooms) for (const b of p.rooms) if (a !== b && a.f === b.f && p.rooms.indexOf(a) < p.rooms.indexOf(b) && Geo.overlap(a.pts, b.pts)) return [{ s: 'warn', t: tr`${a.t} и ${lower(b.t)} наложены`, d: tr`Раздвиньте комнаты на плане, иначе площадь и трассы посчитаются неверно.`, go: { room: b.id } }]; return []; }],
];
/** Можно ли разделить группу кнопкой: она объединённая или это розетки комнат. */
const canSplit = (p, g) => Lines.parts(p, g.key).length > 0 || /^[SK]:/.test(g.key) && g.posts > 1 && g.pts.some(t => t.room);
/** Сколько розеток положено комнате по нормам страны. */
const sockNeed = r => El.sockMin(r.type, Geo.area(r.pts), Geo.per(r.pts));
/** Самое дальнее от розеток место комнаты, м. */
function farSock(p, r) { const S_ = p.pts.filter(t => t.room === r.id && (isSock(t) || VIA[t.type])).map(t => Obj.pos(p, t)), b = Geo.bounds(r.pts); if (!S_.length) return 0; let m = 0; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const q = P(b.x0 + b.w * i / 12, b.y0 + b.h * j / 12); if (Geo.inside(r.pts, q) || Geo.distEdges(r.pts, q) < 0.01) m = Math.max(m, Math.min(...S_.map(s => hyp(s.x - q.x, s.y - q.y)))); } return m; }
/** Средний из нескольких проходных: он ближе всех к остальным. */
const midSw = (p, l) => l.map(t => { const a = Obj.pos(p, t); return [sum(l, x => { const b = Obj.pos(p, x); return hyp(a.x - b.x, a.y - b.y); }), t]; }).sort((a, b) => a[0] - b[0])[0][1];
/** Расстояние от точки до края ванны, душа или трубы, м. */
function distMark(b, q) { const m = markSize(b), w = m.w / 2, h = m.d / 2; return hyp(Math.max(0, Math.abs(q.x - b.x) - w), Math.max(0, Math.abs(q.y - b.y) - h)); }
const SEV = { bad: 0, warn: 1, info: 2 };
/** Имя замечания: правило и место. Номера групп меняются, поэтому группа называется своим ключом. */
const issKey = (p, x) => [x.id, x.go.pt || x.go.room || x.go.g || ''].join('|') + (x.fix && x.fix[1] + (x.fix[2] || '') || '');
function runChecks(p, c) {
  const issues = [], ok = [];
  const V = x => typeof x === 'function' ? x() : x;
  for (const [id, t_, src_, f] of RULES) { const t = V(t_), src = V(src_), r = f(p, c); if (!r) continue; if (r.length) issues.push(...r.map(x => Object.assign({ id, src }, x))); else ok.push({ id, t, src }); }
  issues.sort((a, b) => SEV[a.s] - SEV[b.s]); for (const x of issues) x.key = issKey(p, x);
  // пропущенные мастером остаются внизу списка, но в счёт не идут
  const all = issues.splice(0), K = p.skip || {}, skip = all.filter(x => K[x.key]); issues.push(...all.filter(x => !K[x.key]));
  return { issues, skip, ok, bad: issues.filter(x => x.s === 'bad').length, warn: issues.filter(x => x.s === 'warn').length };
}

// ---------- количество работ и материалов ----------
function makeCounts(p, c) {
  const W = new Map(), M = new Map(), S_ = p.set, w = c.w, add = (T, id, q) => { if (q > 0) T.set(id, (T.get(id) || 0) + q); };
  const wall = S_.wall, loop = S_.topo === 'loop', btn = new Set(c.groups.filter(g => g.ctl === 'imp').flatMap(g => g.pts.filter(isSw).map(t => t.id))); let boxes = 0, clamps = 0;
  const kab = new Map(), lowm = new Map(), g16 = { 16: 0, 20: 0, 25: 0 };
  for (const g of c.groups) { add(kab, g.cab, g.len); const d = g.n === 5 || g.s >= 6 ? 25 : g.s >= 2.5 ? 20 : 16; for (const s of g.segs) if (!s.dir && s.m !== 'wall') g16[d] += s.plan * s.cnt; }
  for (const l of w.ctl) { add(kab, l.cab, l.len); if (l.seg.m !== 'wall') g16[16] += l.seg.plan; }
  for (const g of c.groups) if (g.ctl === 'cont' && g.segs[0]) add(kab, cabKey(3, 1.5), g.segs[0].len); // сигнал к контактору от терморегулятора или выключателя
  for (const l of w.leds) { add(kab, l.cab, l.len); if (!l.seg.dir && l.seg.m !== 'wall') g16[l.s > 1.5 ? 20 : 16] += l.seg.plan * l.cnt; }
  for (const l of w.lows) { add(lowm, 'c_' + l.cab, l.len); if (!l.seg.dir && l.seg.m !== 'wall') g16[16] += l.seg.plan * l.cnt; }
  const eqw = new Map(), M_ = Eq.main(p); for (const e of w.eq) { add(eqw, 'c_1x' + Eq.upS(e.pt), e.len); const on = e.items.filter(x => x.on); for (const x of on) add(eqw, 'c_1x' + x.s, x.len); const n = sum(on, x => x.n); add(W, 'w_kup', 1); add(W, 'w_eq', n); add(M, 'm_kup', 1); boxes++; add(M, 'm_clamp', on.filter(x => x.clamp).length); add(M, 'm_lug', 2 * n + 2); }
  if (M_.on) { const on = M_.items.filter(x => x.on); for (const x of on) add(eqw, 'c_1x' + x.s, x.len); add(eqw, 'c_1x' + M_.pen, M_.ground.len); add(W, 'w_gzsh', 1); add(W, 'w_eq', on.length + 1); add(M, 'm_gzsh', 1); add(M, 'm_clamp', on.filter(x => x.clamp).length); add(M, 'm_lug', 2 * on.length + 2); }
  for (const e of w.eq) for (const s of [e.seg, ...e.segs]) if (s && !s.dir && s.m !== 'wall') g16[16] += s.plan;
  const inS = SECT.find(x => PAIR[x] >= c.panel.main) || 25; if (w.panel) add(kab, cabKey(S_.ph === 3 ? 5 : 3, inS), S_.inLen);
  const k = 1 + S_.reserve / 100, total = sum([...kab.values()]) + sum([...lowm.values()]) + sum([...eqw.values()]);
  for (const [id, q] of [...kab].sort((a, b) => { const [n1, s1] = a[0].slice(2).split('x').map(Number), [n2, s2] = b[0].slice(2).split('x').map(Number); return n1 - n2 || s1 - s2; })) add(M, id, Math.ceil(q * k));
  for (const [id, q] of [...lowm, ...eqw]) add(M, id, Math.ceil(q * k));
  const all = sum(Object.values(g16)); if (S_.gofra) { for (const d in g16) if (g16[d]) add(M, 'm_g' + d, Math.ceil(g16[d] * k)); add(M, 'm_clip', Math.ceil(all * 2)); } else if (S_.skob) add(M, 'm_skob', Math.ceil(all * 2)); // без гофры кабель держат скобы, тоже через полметра
  for (const pt of p.pts) {
    const t = PT[pt.type], n = Obj.posts(pt), via = VIA[pt.type]; if (t.cat === 'mark') continue;
    if (t.lead) { add(W, 'w_sock', 1); add(M, 'm_kout', 1); boxes++; clamps += 3; }
    else if (isSock(pt)) { add(W, 'w_sock', n); if (t.face) add(M, `m_${pt.type}${n}`, 1); else if (pt.type === 'sockf') add(M, 'm_sockf', 1); else { add(M, t.ip ? 'm_sockw' : 'm_sock', n); boxes += n; clamps += 3 * n; } }
    else if (pt.type === 'mst') { add(W, t.wk, 1); add(M, 'm_sw1', 1); boxes++; }
    else if (isSw(pt)) { add(W, t.wk, 1); add(M, btn.has(pt.id) || pt.type === 'btn' ? 'm_btn' + n : ['sw', 'swp', 'swx'].includes(pt.type) ? 'm_' + pt.type + n : pt.type === 'dim' ? 'm_dim' : 'm_mot', 1); if (t.wall) { boxes++; clamps += 3 + n; } }
    else if (isBell(pt)) { add(W, t.wk, 1); add(M, 'm_' + pt.type, 1); if (pt.type === 'bbtn') { boxes++; clamps += 2; } }
    else if (pt.type === 'kup') continue; // коробка посчитана вместе с проводами уравнивания
    else if (pt.type === 'led') { add(W, 'w_led', pt.len || t.len); if (pt.drv) { const d = Led.drive(Obj.kw(pt) * 1000); add(W, 'w_psu', d.n); add(M, 'm_psu' + d.w, d.n); } }
    else if (pt.type === 'warm') { add(W, 'w_warm', pt.area || t.area); add(M, 'm_therm', 1); boxes++; }
    else if (t.cat === 'low') { add(W, 'w_low', n); if (pt.type === 'net' || pt.type === 'tv') { add(M, 'm_' + pt.type, n); boxes += n; } }
    else if (pt.type === 'lowp') { add(W, 'w_lowp', 1); add(M, 'x_lowp', 1); }
    else if (t.wk) { add(W, t.wk, 1); if (via) { add(M, via, 1); boxes++; clamps += 3; if (via === 'm_sock') add(M, 'm_fr1', 1); } }
  }
  for (const f of Frames.of(p)) if (f.pts.length > 1 || f.pts[0].type !== 'warm') add(M, 'm_fr' + f.n, 1); // у терморегулятора рамка своя
  const jb = w.boxes.length; add(M, loop ? 'm_boxd' : 'm_box', boxes); add(M, 'm_jbox', jb); add(M, 'm_wago', clamps + jb * 4);
  add(W, 'w_box_' + wall, boxes); add(W, 'w_jbox', jb); add(W, 'w_cable', Math.ceil(total)); add(W, 'w_hole', w.holeN + w.slab);
  if (wall !== 'gkl') { add(W, 'w_chase_' + wall, Math.ceil(w.chase)); add(M, 'm_gips', Math.ceil((boxes * 0.15 + w.chase * 1.2) / 30)); }
  if (w.panel) {
    add(W, 'w_panel', 1); for (const x of c.panel.items) { add(W, x.wk, 1); add(M, x.tag ? `${x.pr}|${x.tag}` : x.pr, 1); }
    const n = c.groups.length, open = c.panel.buses().filter(b => b.k === 'N' && b.l.length > 1).length;
    add(M, 'x_' + c.panel.box, 1); if (n > 1) add(M, S_.ph === 3 ? 'x_cross4' : 'x_cross2', 1); add(M, 'x_busn', open); add(M, 'x_buspe', n ? Math.ceil((n + 1) / 9) : 0); add(M, 'x_comb', Math.max(1, Math.ceil(c.panel.items.filter(x => x.k === 'br').length / 12)));
  }
  return { W, M, total: total, boxes, inS };
}

/** Смета объекта. prices — Map id → { t, u, p, cat }. «b_1|C16» — прибор с номиналом: цена у него по полюсам и марке. */
function makeEstimate(p, c, prices) {
  const known = id => { const [b, tag] = id.split('|'), br = p.set.brand, x = br && prices.get(`${b}:${br}`) || prices.get(b); return x ? { ...x, pid: x.id, t: x.t + (tag ? (/^[A-D]\d/.test(tag) ? ' ' : ', ') + tag + (b[0] === 'd' ? `, ${tr`30 мА`}` : '') : '') + (x.brand ? ', ' + BRANDS[x.brand][0] : '') } : { t: id, pid: id, u: tr`шт`, p: 0, cat: 'panel' }; };
  const E = p.est, line = kind => ([id, q]) => { const x = known(id), qq = E.q[id] != null ? E.q[id] : rnd(q, 0.1), pr = E.p[id] != null ? E.p[id] : x.p; return { id, pid: x.pid, kind, cat: x.cat, t: x.t, u: x.u, q: qq, q0: rnd(q, 0.1), p: pr, p0: x.p, s: E.off[id] ? 0 : coin(qq * pr), off: !!E.off[id], c: E.c?.[id] }; };
  const ord = [...prices.keys()], tagN = id => { const m = /\|\D*(\d+)/.exec(id); return m ? +m[1] : 0; }, srt = l => l.sort((a, b) => ord.indexOf(a.pid) - ord.indexOf(b.pid) || tagN(a.id) - tagN(b.id));
  const ex = k => E.extra.filter(x => x.kind === k).map(x => ({ id: x.id, kind: k, t: x.t, u: x.u || tr`шт`, q: x.q, q0: x.q, p: x.p, p0: x.p, s: coin(x.q * x.p), extra: true, eq: x.eq, c: x.c, cat: k === 'work' ? 'work' : 'dev' }));
  const work = srt([...c.cnt.W].map(line('work'))).concat(ex('work')), mat = srt([...c.cnt.M].map(line('mat'))).concat(ex('mat'));
  const sw = coin(sum(work, x => x.s)), sm = coin(sum(mat, x => x.s)), disc = coin(sw * (E.disc || 0) / 100);
  return { work, mat, sw, sm, disc, total: coin(sw - disc + (E.mat ? sm : 0)), paid: coin(sum(p.pays, x => x.sum)) };
}

const Calc = {
  memo: new Map(),
  /** Полный расчёт объекта; повторно считает, только если объект изменился. */
  get(p, prices) {
    const m = Calc.memo.get(p.id); if (m && m.stamp === p.updated && m.rev === Calc.rev) return m.c;
    const c = Calc.run(p, prices); Calc.memo.set(p.id, { stamp: p.updated, rev: Calc.rev, c }); return c;
  },
  rev: 0,
  run(p, prices) {
    const c = {}; c.links = makeLinks(p); c.groups = makeGroups(p, c.links); c.w = makeWires(p, c.groups, c.links);
    const load = sizeGroups(p, c.groups); c.panel = makePanel(p, c.groups, load);
    // номера групп идут по порядку в щите
    let no = 0; for (const x of c.panel.items) if (x.g) x.g.no = ++no; c.groups.sort((a, b) => a.no - b.no);
    c.cnt = makeCounts(p, c); c.checks = runChecks(p, c);
    c.est = makeEstimate(p, c, prices); c.byPt = new Map(); for (const g of c.groups) for (const t of g.pts) c.byPt.set(t.id, g);
    c.points = p.pts.filter(t => !['mark', 'pan'].includes(ptCat(t))).length; return c;
  },
};
