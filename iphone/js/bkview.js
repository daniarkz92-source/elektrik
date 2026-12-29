'use strict';
// Дизайн-проект из PDF: карточка «Весь проект сразу» над списком листов и чтение одного листа.
// Что на каком листе и как читать чертёж, знает book.js. Здесь показ, выбор листов мастером и перенос на план.
/** Sc.bk — { st: look (смотрю листы) | ready | work | fail | none, n из of — просмотрено листов, f и t — доля и что делаю сейчас, L — все листы с надписями,
 *  S — что на каком листе, fl — этаж, R — листы, где искать комнаты, K — строки выбора [{ k — вид, i — номер листа }], ed — выбор открыт, own — лист с комнатами мастер выбрал сам }. */
const Bk = {
  ORDER: ['rooms', 'sock', 'light', 'outs', 'links', 'ac', 'warm'],
  /** Прочитать надписи листов и понять, на каком что. */
  async look() {
    const S0 = Sc, b = S0.bk = { st: 'look', n: 0, of: Math.min(S0.pages, 120), f: 0, t: '', L: [], S: null, K: [] }; Bk.show();
    try {
      for (let i = 1; i <= b.of; i++) { const page = await S0.pdf.getPage(i), T = await PdfIn.texts(page); if (Sc !== S0) return; b.L.push({ i, page, T }); b.n = i; b.f = i / b.of; if (i % 3 === 0) { Bk.show(); await breathe(); } }
      b.S = Book.sort(b.L);
    } catch (e) { b.st = 'none'; return Bk.show(); }
    const F = b.S.floors, no = S0.p.floors.findIndex(f => f.id === S0.f) + 1; b.fl = F.includes(no) ? no : F[0]; Bk.fill(b); b.st = b.K[0].i && b.K.some(r => ['sock', 'light', 'outs'].includes(r.k)) ? 'ready' : 'none'; Bk.show();
  },
  /** Разложить листы по строкам. Если в проекте несколько этажей, берём выбранный и листы, где этаж не назван. */
  fill(b) { const ok = s => !b.S.floors.length || s.floor == null || s.floor === b.fl; b.own = false; b.R = b.S.rooms.filter(ok); b.K = Bk.ORDER.flatMap(k => k === 'rooms' ? [{ k, i: b.R[0] ? b.R[0].i : 0 }] : (b.S[k] || []).filter(ok).slice(0, 4).map(s => ({ k, i: s.i }))); },
  show() { const c = $('#bkC'); if (c && Sc) c.innerHTML = Bk.card(); },
  /** Название листа с самого листа. */
  title: i => { const s = Sc.bk && Sc.bk.L[i - 1]; return s && s.title ? esc(s.title) : ''; },
  floor: n => n === 0 ? tr`Цоколь` : n === 9 ? tr`Мансарда` : tr`${n} этаж`,
  card() {
    const b = Sc.bk; if (!b || b.st === 'none') return '';
    if (b.st === 'look' || b.st === 'work') return `<div class="card stack"><div role="status"><b>${b.st === 'look' ? tr`Смотрю, что есть в проекте` : tr`Черчу план`}</b><br><span class="sm">${b.st === 'look' ? tr`Лист ${b.n} из ${b.of}` : esc(b.t)}</span></div><div style="height:8px;border-radius:4px;background:var(--fld);overflow:hidden"><div style="height:100%;border-radius:4px;width:${Math.round(b.f * 100)}%;background:var(--pri)"></div></div></div>`;
    const by_ = new Map(); for (const r of b.K) if (r.i) by_.set(r.k, [...(by_.get(r.k) || []), r.i]);
    const list = [...by_].map(([k, N]) => `<div class="ln" style="min-height:0;padding:7px 0"><span class="f1">${Book.NAMES[k]}</span><span class="sm num">${N.length > 1 ? tr`Листы ${N.sort((x, y) => x - y).join(', ')}` : tr`Лист ${N[0]}`}</span></div>`).join('');
    const pick = b.K.map((r, n) => `<label class="fld">${Book.NAMES[r.k]}<select class="in" data-i="bkSel" data-k="${n}"><option value="0">${tr`Нет такого листа`}</option>${b.L.map(s => `<option value="${s.i}" ${s.i === r.i ? 'selected' : ''}>${tr`Лист ${s.i}`}${s.title ? '. ' + esc(s.title) : ''}</option>`).join('')}</select></label>`).join('');
    return `<div class="card stack"><div><b>${tr`Весь проект сразу`}</b><br><span class="sm">${tr`Программа прочитает эти листы и начертит план сама: комнаты, двери, розетки, выключатели и свет. Всё можно будет двигать и править.`}</span></div>${b.st === 'fail' ? `<div class="iss warn">${I.info}<span class="sm">${tr`На этих листах комнаты не прочитались. Укажите другой лист с комнатами или нажмите ниже на один лист: программа найдёт стены по картинке.`}</span></div>` : ''}${b.S.floors.length ? `<div class="chips">${b.S.floors.map(n => chip('bkFl', n, Bk.floor(n), n === b.fl)).join('')}</div>` : ''}${b.ed ? pick : `<div>${list}</div>`}<button class="btn p" data-a="bkGo">${I.wand}${tr`Начертить план`}</button>${b.ed ? '' : `<button class="btn" data-a="bkEd">${tr`Выбрать другие листы`}</button>`}</div>`;
  },
  /** Чтение помечает лист своими находками, поэтому каждый раз берём чистый. */
  fresh: ({ i, page, T, kind, title, best }) => ({ i, page, T, kind, title, best }),
  /** Собрать план из листов, которые стоят в строках. */
  go() {
    const b = Sc && Sc.bk; if (!b || !b.S || b.st === 'work') return; if (!b.K.some(r => r.k === 'rooms' && r.i)) return toast(tr`Выберите лист с комнатами`);
    const M = new Map(), of = i => { if (!M.has(i)) M.set(i, Bk.fresh(b.L[i - 1])); return M.get(i); }, L = { help: b.L }; for (const r of b.K) if (r.i) { const Q = L[r.k] = L[r.k] || [], s = of(r.i); if (!Q.includes(s)) Q.push(s); } if (!b.own) L.rooms = b.R.map(s => of(s.i)); Bk.draw(L);
  },
  /** Один лист: чертим то, что на нём есть. Комнаты по линиям не нашлись — ищем стены по картинке. */
  async one(n) {
    const S0 = Sc, b = S0.bk; if (b && b.st === 'work') return; const page = await S0.pdf.getPage(n), T = await PdfIn.texts(page); if (Sc !== S0 || cur()?.t !== 'scan') return; const s = { i: n, page, T, ...Book.kind(T) }, L = { rooms: [s], help: b ? b.L : [] }; L[Bk.ORDER.slice(1).includes(s.kind) ? s.kind : 'any'] = [s]; Bk.draw(L, n);
  },
  /** Прочитать листы L и поставить на план. n — номер листа, если мастер выбрал один. */
  async draw(L, n) {
    const S0 = Sc, v0 = cur(), keep = S0.bk || { L: [], K: [], st: 'none' }, b = S0.bk = { ...keep, st: 'work', f: 0, t: tr`Открываю листы` }, p = S0.p, f = S0.f, here = () => Sc === S0 && cur() === v0; Bk.show(); scrollTo(0, 0); await breathe(); let d = null;
    try { d = await Book.read(L, (await PdfIn.lib).OPS, async (v, s) => { if (!here()) throw new Error('left'); b.f = v; b.t = s ? tr`Читаю лист ${s.i}` + (s.title ? '. ' + s.title : '') : tr`Ставлю всё на план`; Bk.show(); await breathe(); }); } catch (e) { if (here()) console.warn(e); }
    S0.bk = keep; if (!here()) return; $('.toast')?.remove(); if (!d || !d.rooms.length || n && d.fill < .3) { if (n) return scPage(n); keep.st = 'fail'; keep.ed = true; return Bk.show(); } Bk.show();
    const have = Obj.rooms(p, f).length, W = have ? Book.match(p, f, d) : { same: 0 }, same = W.same > .8, any = d.frames.length + d.lamps.length + d.rails.length + d.leds.length + d.outs.length + d.free.length, put = add => { if (here()) Bk.put(S0, d, same ? W.at : null, add, n); };
    if (!have) return put(false); if (!same || !any) return ask(tr`Заменить комнаты?`, tr`На этаже уже есть комнаты и точки. Они уберутся, на их место встанут новые. Кнопка «Отменить» вернёт всё назад.`, tr`Заменить`, () => put(false));
    sheet(`${shHead(tr`Этот план уже начерчен`, tr`Комнаты на листе те же, что в объекте.`)}<button class="btn p" data-s="add">${I.plus}${tr`Добавить точки с листа`}</button><button class="btn" data-s="new">${tr`Начертить заново`}</button><p class="sm">${tr`Точки, которые уже стоят на плане, второй раз не добавятся. Если чертить заново, прежние комнаты и точки уберутся.`}</p>`, (k, close) => { close(); if (k === 'add') put(true); if (k === 'new') put(false); });
  },
  /** Перенести прочитанное в объект. at — куда ставить, add — только точки. */
  put(S0, d, at, add, n) {
    const p = S0.p, f = S0.f; Ed.load(p); Ed.f = f; if (!at && p.floors[0].id !== f) { const one = Obj.rooms(p, p.floors[0].id); if (one.length) { const B = Geo.bounds(one.flatMap(r => r.pts)), D = Geo.bounds(d.rooms.flatMap(r => r.pts)); at = P(B.x0 - D.x0, B.y0 - D.y0); } } // второй этаж ставим по первому
    const m = Book.make(p, f, d, at || undefined, add), u = Under.of(p, f); if (u) u.off = true; Calc.memo.delete(p.id); Ed.V = null; Ed.save(); Sc = null; stack = [{ t: 'obj', id: p.id }]; go({ t: 'plan', id: p.id, mode: 'pts' });
    Bk.done(d, m, add, n && !add ? () => { A.eundo(); Sc = S0; stack = [{ t: 'obj', id: p.id }, { t: 'scan', id: p.id }, ...(S0.pages > 1 ? [{ t: 'scan', id: p.id, k: 'page' }] : [])]; render(); scPage(n); } : null, !n);
  },
  /** Что получилось и что проверить. d — прочитанное, m — что встало на план, back — искать стены этого листа по картинке, whole — читали весь проект. */
  done(d, m, add, back, whole) {
    const L = [[tr`Комнаты`, m.rooms], [tr`Двери и окна`, m.opens], [tr`Рамки`, m.frames && tr`${m.frames}, в них механизмов ${m.posts}`], [tr`Светильники`, m.lamps], [tr`Трек`, m.rail > .1 && tr`${num(rnd(m.rail, .1))} м`], [tr`Светодиодная лента`, m.led > .1 && tr`${num(rnd(m.led, .1))} м`], [tr`Выводы, техника, щит`, m.outs], [tr`Уже стояли на плане`, m.same]].filter(r => r[1]), Q = [], no = d.frames.filter(f => f.h == null).length, lost = m.lost.length + d.lost.length, pts = m.frames + m.lamps + m.outs + m.led + m.rail;
    if (!add && !pts) Q.push(tr`На этом листе только стены и двери. Розетки и свет возьмите с других листов: откройте файл ещё раз и нажмите на лист, точки добавятся на этот план.`); else if (whole && !Ed.p.pts.some(t => t.type === 'panel')) Q.push(tr`Щита на листах нет. Поставьте его сами: от него считается кабель.`);
    if (!add && d.fill < .3) Q.push(tr`Прочиталась только часть комнат. Сверьте план с листом.`); if (d.miss.length) Q.push(tr`Не прочиталось: ${d.miss.map(k => lower(Book.NAMES[k])).join(', ')}. Эти точки поставьте сами.`); if (d.other.length) Q.push(tr`На других листах другой план: ${d.other.map(s => s.i).sort((x, y) => x - y).join(', ')}. Точки с них не взяты.`); if (lost) Q.push(tr`Не нашлось места: ${cnt(lost, tr`знак`, 'знака', 'знаков')}. Сверьте план с листами.`); if (no) Q.push(tr`Без высоты на листе: ${cnt(no, tr`рамка`, 'рамки', 'рамок')}. Взята высота из настроек объекта.`); if (d.ask.has('n')) Q.push(tr`Одинарная и двойная розетка на листе нарисованы одинаково: проверьте, сколько мест в рамках.`); if (d.ask.has('tv')) Q.push(tr`ТВ и интернет нарисованы на листе одинаково: проверьте, где что.`); if (!m.links && m.lamps && d.frames.some(f => f.P.some(q => Sign.SW.has(q.type)))) Q.push(tr`На листах не показано, какой выключатель что включает. Программа связала их сама по комнатам.`);
    sheet(`${shHead(add ? tr`Точки добавлены` : tr`План начерчен`, tr`Всё можно двигать и править, будто чертили сами.`)}<div>${L.map(([t, v]) => `<div class="ln" style="min-height:0;padding:8px 0"><span class="f1">${t}</span><b class="num">${v}</b></div>`).join('')}</div>${Q.map(t => `<div class="iss info">${I.info}<span class="sm">${t}</span></div>`).join('')}<button class="btn p" data-s="x">${tr`Смотреть план`}</button>${back ? `<button class="btn" data-s="pic">${tr`Стены не те: найти по картинке`}</button>` : ''}`, (k, close) => { close(); if (k === 'pic') back(); });
  },
};
Object.assign(A, {
  bkGo: () => Bk.go(), bkFl: b => { Sc.bk.fl = +b.dataset.k; Bk.fill(Sc.bk); Bk.show(); },
  bkEd: () => { const b = Sc.bk; b.ed = true; for (const k of ['sock', 'light', 'outs', 'links']) if (!b.K.some(r => r.k === k)) b.K.push({ k, i: 0 }); b.K.sort((x, y) => Bk.ORDER.indexOf(x.k) - Bk.ORDER.indexOf(y.k)); Bk.show(); },
});
IN.bkSel = el => { const r = Sc.bk.K[+el.dataset.k]; r.i = +el.value; if (r.k === 'rooms') Sc.bk.own = true; };
