'use strict';
// Щит под напряжением: что включено, что отключится при замыкании, утечке, перегрузке и скачке напряжения.
// Расчёт идёт по тем же проводам, что нарисованы: ток доходит до линии, только если замкнуты все приборы на его пути.

/** Соединения щита: провода, гребёнки, жилы кабелей, контакты приборов и две кнопки снаружи. */
function wGraph(W) {
  if (W.G) return W.G; const G = new Map(), put = (a, b, e) => { for (const [p, q] of [[a, b], [b, a]]) { let l = G.get(p); if (!l) G.set(p, l = []); l.push({ to: q, e }); } };
  for (const w of W.wires) put(w.a, w.b, { w });
  for (const q of W.combs) for (const d of q.d) for (const f of q.f) put(`${q.id}.${f}`, `${d.id}.${q.t(f)}`, { q, d0: d, f });
  for (const d of W.dev) { if (d.k === 'spd') continue; if (d.k === 'time') put(`${d.id}.c`, `${d.id}.o`, { d }); else for (const t in d.t) if (t[0] === 'o') put(`${d.id}.${t === 'oN' ? 'iN' : 'i' + t[1]}`, `${d.id}.${t}`, { d }); }
  for (const c of W.cards) { for (const k of c.con) { const id = `${c.id}.${k.n}`; if (k.n === 'PE') put('E' + c.r, id, { k, c }); else if (k.a && (k.v || /^N\d+$/.test(k.a))) put(k.a, id, { k, c }); } if (c.door) put('CD.L', 'CD.T', { sw: c }); else if (c.con.some(k => k.n === 'Tc')) put(`${c.id}.Lc`, `${c.id}.Tc`, { sw: c }); }
  return W.G = G;
}
/** Начало: всё включено, вечер, терморегуляторы просят тепло. off — выключенные приборы, cold — где управление снято. */
const wStart = W => ({ off: new Set(), why: new Map(), cold: new Set(), imp: new Set(W.dev.filter(d => d.k === 'imp').map(d => d.id)), volt: 0, eve: true, fault: null });
/** Что под напряжением. pot: зажим → фаза, N или PE; line: карточка → работает ли линия. */
function wSolve(W, S) {
  const G = wGraph(W), coil = new Set(); let pot = new Map(), old;
  const fed = (m, d) => /^L/.test(m.get(d.id + '.i0') || '') && m.get(d.id + '.iN') === 'N', shut = d => d.k === 'km' || d.k === 'mst' ? coil.has(d.id) : d.k === 'relay' ? !S.volt && !S.off.has(d.id) : d.k === 'time' ? S.eve && !!old && fed(old, d) : d.k === 'imp' ? S.imp.has(d.id) : !S.off.has(d.id), pass = e => (!e.d || shut(e.d)) && (!e.sw || !S.cold.has(e.sw.id));
  for (let n = 0; n < 8; n++) {
    old = pot; pot = new Map(); for (const f of [...W.F, 'N', 'PE']) { const q = ['in.' + f]; pot.set(q[0], f); while (q.length) for (const { to, e } of G.get(q.pop()) || []) if (!pot.has(to) && pass(e)) { pot.set(to, f); q.push(to); } }
    const on = W.dev.filter(d => (d.k === 'km' || d.k === 'mst') && /^L/.test(pot.get(d.id + '.A1') || '') && pot.get(d.id + '.A2') === 'N').map(d => d.id), same = on.length === coil.size && on.every(x => coil.has(x)); coil.clear(); on.forEach(x => coil.add(x)); if (same && n > 1) break;
  }
  const line = new Map(); for (const c of W.cards) line.set(c.id, pot.get(c.id + '.N') === 'N' && wOut(c).some(n => /^L/.test(pot.get(`${c.id}.${n}`) || '')) || c.door && /^L/.test(pot.get('CD.L') || ''));
  return { pot, coil, line, shut, pass, hot: d => d.k === 'km' || d.k === 'mst' ? coil.has(d.id) : ['relay', 'time'].includes(d.k) ? fed(pot, d) : d.k === 'meter' ? /^L/.test(pot.get(d.id + '.i0') || '') : true, dead: W.cards.filter(c => !c.door && !line.get(c.id)) };
}
/** Жилы, по которым ток идёт к потребителям. */
const wOut = c => { const t = c.con.filter(k => /^T\d/.test(k.n)); return (t.length ? t : c.con.filter(k => /^L\d?$/.test(k.n))).map(k => k.n); };
/** Путь тока от ввода до зажима: [{ a, b, e }]. */
function wWay(W, to, f) {
  const G = wGraph(W), from = 'in.' + f, prev = new Map([[from, null]]), q = [from]; for (let i = 0; i < q.length && !prev.has(to); i++) for (const x of G.get(q[i]) || []) if (!prev.has(x.to)) { prev.set(x.to, { a: q[i], b: x.to, e: x.e }); q.push(x.to); }
  const L = []; for (let s = prev.get(to); s; s = prev.get(s.a)) L.unshift(s); return L;
}
/** Фаза, от которой питается линия. */
const wPh = (W, c) => W.ph3 && c.g ? W.F['ABC'.indexOf((c.g.phase || 'A')[0])] : 'L';
const wPath = (W, c) => c.way || (c.way = { L: wWay(W, `${c.id}.${wOut(c)[0]}`, wPh(W, c)), N: wWay(W, `${c.id}.N`, 'N') });
/** Прибор, который не пускает ток к линии. */
function wStop(W, R, S, c) { for (const s of wPath(W, c).L) { if (s.e.d && !R.shut(s.e.d)) return s.e.d; if (s.e.sw && S.cold.has(s.e.sw.id)) return null; } for (const s of wPath(W, c).N) if (s.e.d && !R.shut(s.e.d)) return s.e.d; return null; }

/** Имя прибора. */
function wNm(d) { const g = d.m.g || d.m.of; return { main: () => tr`Вводной автомат`, meter: () => tr`Счётчик`, spd: () => tr`УЗИП`, relay: () => d.m.phase ? tr`Реле напряжения, фаза ${d.m.phase}` : tr`Реле напряжения`, fire: () => tr`Противопожарное УЗО`, rcd: () => tr`УЗО ${d.m.no}`, br: () => tr`Автомат ${g.no}`, rcbo: () => tr`Дифавтомат ${g.no}`, cbr: () => tr`Автомат управления`, mst: () => tr`Контактор «Всё выключить»`, km: () => tr`Контактор линии ${g.no}`, time: () => tr`Реле времени линии ${g.no}`, imp: () => tr`Импульсное реле линии ${g.no}` }[d.k](); }
/** Откуда или куда идёт провод. */
function wAt(W, ref) {
  const [id, t] = ref.split('.'), d = W.dv.get(id), q = W.kb.get(id), b = W.br.get(id), c = W.cd.get(id); if (d) { const l = wLab(d, t); return wNm(d) + (l ? `, ${tr`зажим ${l}`}` : ''); }
  if (q) { const l = q.d.map(d => d.m.g.no); return tr`гребёнка автоматов ${l[0]}–${l[l.length - 1]}`; } if (b) { const r = W.bars.filter(x => x.k === b.k && !x.u).length > 1 ? `, ${tr`ряд ${b.r + 1}`}` : ''; return b.k === 'PE' ? tr`шина PE` + r : b.u ? tr`шина N, УЗО ${b.u.m.no}` : tr`шина N` + r; }
  if (c) return c.door ? tr`кнопка у двери` : tr`кабель линии ${c.g.no}`; return id === 'X' ? tr`кросс-модуль, шина ${W.ph3 && t[0] === 'L' ? 'L' + (t[1] || 1) : t}` : tr`вводной кабель`;
}
const wLines = l => { const s = l.slice(0, 5).map(c => `${c.g.no} ${c.g.t}`).join(', '); return l.length > 5 ? `${s} ${tr`и ещё ${l.length - 5}`}` : s; };
const wBr = c => `${c.g.ch}${c.g.in}`;

/** Нажатие на прибор. Меняет состояние и говорит, что вышло: { h, t: [предложения], bad, d }. */
function wTap(W, S, d) {
  const R0 = wSolve(W, S), g = d.m.g || d.m.of, k = d.k, flip = (s, x) => { if (s.has(x)) { s.delete(x); return false; } s.add(x); return true; }, res = (h, t = []) => { const R = wSolve(W, S), lost = R.dead.filter(c => R0.line.get(c.id)), back = W.cards.filter(c => !c.door && R.line.get(c.id) && !R0.line.get(c.id)); return { d, h, t: [...t, ...(lost.length ? [tr`Без напряжения: ${wLines(lost)}.`] : []), ...(back.length ? [tr`Снова под напряжением: ${wLines(back)}.`] : [])], lost, back, R }; };
  if (k === 'spd') return res(tr`УЗИП`, [tr`Ждёт импульс от молнии: пропускает его в землю, мимо приборов. От долгого повышенного напряжения не спасает, для этого реле.`]);
  if (k === 'meter') return res(tr`Счётчик`, [R0.hot(d) ? tr`Считает всё, что включено после него.` : tr`Ввод выключен, счётчик без напряжения.`]);
  if (k === 'relay') return res(wNm(d), [S.volt ? tr`Напряжение 380 В, реле держит щит отключённым.` : R0.hot(d) ? tr`Напряжение 224 В, это норма. Реле отключит щит, если оно выйдет за 180–250 В.` : tr`Ввод выключен, реле без напряжения.`]);
  if (k === 'time') { S.eve = !S.eve; return res(S.eve ? tr`Реле времени: 18:30, вечер` : tr`Реле времени: 12:00, день`, [S.eve ? tr`Контакт замкнут, линия ${g.no} включена по часам.` : tr`Контакт разомкнут до вечера.`]); }
  if (k === 'imp') { if (!R0.line.get('C' + g.no) && !/^L/.test(R0.pot.get(d.id + '.i0') || '')) return res(wNm(d), [tr`Линия без напряжения, реле не переключается.`]); return res(flip(S.imp, d.id) ? tr`Нажали кнопку: свет включился` : tr`Нажали кнопку: свет погас`, [tr`Импульсное реле меняет положение от каждого нажатия и помнит его.`]); }
  if (k === 'km') { const t = W.dev.find(q => q.k === 'time' && q.m.of === d.m.of); if (t) return wTap(W, S, t); const off = flip(S.cold, 'C' + g.no); return res(off ? tr`Сигнал управления снят` : tr`Сигнал управления пришёл`, [off ? tr`Катушка отпустила, контактор разомкнул линию ${g.no}.` : tr`Катушка притянула контакты, контактор включил линию ${g.no}.`]); }
  if (k === 'mst') return wDoor(W, S);
  const off = flip(S.off, d.id), f = S.fault; S.why.delete(d.id);
  if (!off && f && wGuard(W, S, f.k, W.cd.get(f.c)) === d && wSolve(W, S).line.get(f.c)) { S.off.add(d.id); S.why.set(d.id, f.k); return { ...res(tr`${wNm(d)}: снова отключение`), t: [{ short: tr`Замыкание на линии ${W.cd.get(f.c).g.no} не убрали.`, leak: tr`Утечку на линии ${W.cd.get(f.c).g.no} не убрали.`, over: tr`Лишнюю нагрузку на линии ${W.cd.get(f.c).g.no} не сняли.` }[f.k], tr`Сначала найдите причину, потом включайте.`], bad: true, fix: true }; }
  const r = res(k === 'rcd' || k === 'fire' ? off ? tr`${wNm(d)} выключено` : tr`${wNm(d)} включено` : off ? tr`${wNm(d)} выключен` : tr`${wNm(d)} включён`);
  if (!off && !r.back.length && !r.t.length) { const c = g && W.cd.get('C' + g.no), s = c && wStop(W, r.R, S, c); r.t.push(s ? tr`Напряжения всё равно нет, выше по щиту выключено: ${wNm(s)}.` : tr`За ним пока ничего не включено.`); }
  if (off && !r.lost.length) r.t.push(tr`За ним и так не было напряжения.`); return r;
}
/** Кнопка у двери. */
function wDoor(W, S) {
  const R0 = wSolve(W, S), off = !S.cold.has('CD'); if (off) S.cold.add('CD'); else S.cold.delete('CD'); const R = wSolve(W, S), kept = W.cards.filter(c => !c.door && R.line.get(c.id)), d = W.dev.find(d => d.k === 'mst');
  return { d, R, h: off ? tr`Вышли из дома: всё выключено` : tr`Вернулись: всё включено`, t: off ? [tr`Кнопка у двери отпустила контактор.`, kept.length ? tr`Работают только: ${wLines(kept)}.` : ''].filter(Boolean) : [tr`Кнопка у двери подала напряжение на катушку, контактор включил линии.`], lost: R.dead.filter(c => R0.line.get(c.id)), back: [] };
}
/** Какой прибор должен отключить неисправность. */
function wGuard(W, S, k, c) { if (k === 'leak') return c.d.k === 'rcbo' ? c.d : c.g.rcdNo ? W.dev.find(d => d.k === 'rcd' && d.m.no === c.g.rcdNo) : null; return c.d; }
/** Ток замыкания в конце линии, А. Сеть до щита взята 0,25 Ом. */
function wShort(g) { const r = 2 * RHO * Math.max(1, g.far || g.len || 1) / g.s, thr = TRIP[g.ch] * g.in, i = U1 / (r + Math.max(.25, .25 * r)), ok = (g.far || g.len) <= El.lenTrip(g.in, g.s, g.ch); return { thr, ok, i: (ok ? Math.ceil(Math.max(i, thr * 1.03) / 10) : Math.floor(Math.min(i, thr * .97) / 10)) * 10 }; }
/** Неисправность на линии. Возвращает, что сработает и почему. */
function wFault(W, S, c, k) {
  const g = c.g, d = wGuard(W, S, k, c), R0 = wSolve(W, S), no = g.no, br = wBr(c), main = W.P_.main, L = Math.max(1, Math.round(g.far || g.len)); let t = [], h;
  if (!R0.line.get(c.id)) { const s = wStop(W, R0, S, c); return { h: tr`Линия ${no} сейчас без напряжения`, t: [s ? tr`Сначала включите: ${wNm(s)}.` : tr`Сначала включите её.`], none: true }; }
  if (k === 'short') {
    const q = wShort(g); h = tr`Короткое замыкание, линия ${no}`; t.push(q.ok ? tr`В конце линии (${L} м) ток замыкания около ${q.i} А. ${br} отключается мгновенно от ${q.thr} А, поэтому сработал за сотые доли секунды.` : tr`В конце линии (${L} м) ток замыкания только около ${q.i} А, а мгновенно ${br} отключается от ${q.thr} А. Он сработает по нагреву через несколько секунд, кабель за это время перегреется. Нужен автомат с характеристикой B или кабель толще.`);
    if (q.i >= 10 * main) t.push(tr`Вводной C${main} видит тот же ток и может отключиться вместе с ним (порог ${10 * main} А).`); if (g.rcd && c.d.k !== 'rcbo') t.push(tr`УЗО замыкание фазы на ноль не замечает, оно ищет только утечку.`);
  } else if (k === 'leak') {
    h = tr`Утечка тока, линия ${no}`; if (d) t.push(tr`Человек коснулся корпуса, через него пошло 30 мА. Обратно вернулось меньше тока, чем ушло. Отключилось: ${wNm(d)}, по норме не дольше чем за 0,3 секунды.`); else { t.push(tr`Через человека идёт 30 мА, а УЗО 30 мА у этой линии нет. Автомат ${br} такой ток не видит, ему нужны десятки ампер. Линия осталась под напряжением: это опасно.`); const f = W.dev.find(d => d.k === 'fire'); if (f) t.push(tr`Противопожарное УЗО ${f.m.ma} мА защищает от пожара, 30 мА для него мало.`); }
  } else { h = tr`Перегрузка, линия ${no}`; t.push(tr`Включили слишком много: ${num1(g.in * 1.45)} А при автомате на ${g.in} А. ${br} нагрелся и отключил линию, на это даётся не больше часа.`, tr`При ${num1(g.in * 2.55)} А он отключит за 1–${g.in > 32 ? 120 : 60} секунд, а до ${num1(g.in * 1.13)} А не отключит и за час (ГОСТ IEC 60898-1).`); }
  if (d) { S.off.add(d.id); S.why.set(d.id, k); S.fault = { k, c: c.id }; } const R = wSolve(W, S), lost = R.dead.filter(q => R0.line.get(q.id) && q !== c); if (lost.length) t.push(tr`Вместе с ней без напряжения: ${wLines(lost)}.`);
  return { h, t, d, bad: !d || k === 'short' && !wShort(g).ok, lost, R, c, k, set: !d, fix: !!d };
}
/** Обрыв нуля на вводе: до 380 вольт. */
function wSurge(W, S) {
  const R0 = wSolve(W, S), r = W.dev.filter(d => d.k === 'relay'), live = W.cards.some(c => !c.door && R0.line.get(c.id)); if (!live) return { h: tr`Щит сейчас без напряжения`, t: [tr`Сначала включите ввод.`], none: true }; S.volt = 1; const R = wSolve(W, S);
  return r.length ? { d: r[0], h: tr`Скачок до 380 В`, t: [tr`Оборвался ноль на линии к дому. Реле напряжения отключило щит за доли секунды, техника цела.`, tr`Когда напряжение вернётся в норму, реле включит щит само.`], R, volt: true, lost: R.dead } : { h: tr`Скачок до 380 В`, t: [tr`Оборвался ноль на линии к дому, в розетках до 380 В. Реле напряжения в щите нет, а автоматы и УЗО этого не видят: техника сгорит.`], R, volt: true, bad: true, set: true, lost: [] };
}
