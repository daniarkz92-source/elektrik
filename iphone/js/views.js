'use strict';
// Экраны объекта: обзор, щит, группа, смета, материалы, проверки, условия, цены и настройки.

const okMark = `<span class="pr">${I.ok.replace('<svg', '<svg width="24" height="24"')}</span>`;
const gno = (g, st = '') => `<span class="gno k-${grpCat(g)}" style="${st}">${g.no}</span>`;
const fact = (t, v, cls = '') => `<div><div class="sm">${t}</div><div class="b num ${cls}" style="font-size:17px">${v}</div></div>`;
const menuLn = (a, ic, t, sub, right = '', k = '') => `<button class="ln tap" data-a="${a}" data-k="${k}"><span class="ic">${ic}</span><span class="f1"><b>${t}</b>${sub ? `<br><span class="sm">${sub}</span>` : ''}</span>${right}${I.next}</button>`;
const cp = () => proj(cur().id); // объект текущего экрана

/** Что с уравниванием потенциалов: одна строка для меню. */
const eqSub = (p, c) => { const n = Eq.rooms(p).length, k = c.w.eq.length; return n > k ? `Нет коробки: ${lower(Eq.rooms(p).filter(r => !p.pts.some(t => t.type === 'kup' && t.room === r.id)).map(r => r.t).join(', '))}` : k ? `${cnt(k, 'коробка', 'коробки', 'коробок')} КУП${Eq.main(p).on ? ' и главная шина' : ''}` : 'Ванная, трубы, главная шина'; };

// ---------- обзор объекта ----------
VIEWS.obj = s => {
  const p = proj(s.id), c = calc(p), e = c.est, ch = c.checks, cl = p.client, empty = !p.rooms.length, bare = !empty && !c.points;
  hd.innerHTML = head(esc(p.name || kindT(p)), `${kindT(p)}, ${num(rnd(Obj.area(p), 0.1))} м² · ${FOLD[p.status][0].toLowerCase()}`, themeBtn() + `<button class="ib" data-a="cond" aria-label="Условия объекта">${I.gear}</button>`);
  mn.innerHTML = `<div class="hero">${bolt()}<span class="hl">${p.est.mat ? 'Работа и материалы' : 'Только работа'}</span><button class="hsum" data-a="hide" aria-label="Показать или скрыть суммы">${money(e.total)}</button>
    <div class="hst"><span>${I.dot}${cnt(c.points, 'точка', 'точки', 'точек')}</span><span>${I.wire}${cnt(Math.ceil(c.cnt.total), 'метр', 'метра', 'метров')}</span><span>${I.bolt}${cnt(c.groups.length, 'группа', 'группы', 'групп')}</span></div></div>
  ${empty ? `<div class="card empty">${I.plan.replace('<svg', '<svg style="color:var(--pri)"')}<b>Начните с комнат</b><span class="sm">Впишите размеры или нарисуйте комнаты пальцем. Потом программа расставит розетки и посчитает кабель.</span><button class="btn p" data-a="toPlan" data-k="rooms">Начертить комнаты</button></div>`
      : `<div class="card planpic"><button class="tap" style="background:none;padding:0" data-a="toPlan" data-k="${bare ? 'rooms' : 'pts'}" aria-label="Открыть план"><canvas id="opl"></canvas><span class="cap"><span class="ic">${I.plan}</span><span class="f1"><b>План</b><br><span class="sm">${cnt(p.rooms.length, 'комната', 'комнаты', 'комнат')}${p.floors.length > 1 ? `, ${cnt(p.floors.length, 'этаж', 'этажа', 'этажей')}` : ''}. Нажмите, чтобы изменить</span></span>${I.next.replace('<svg', '<svg width="20" height="20" style="color:var(--mut)"')}</span></button></div>`}
  ${bare ? `<div class="card stack"><div><b>Комнаты готовы. Теперь точки</b><br><span class="sm">Программа поставит розетки, свет, технику и щит по нормам. Потом всё можно передвинуть.</span></div><button class="btn p" data-a="wandAll">${I.wand}Расставить точки</button><button class="btn" data-a="toPlan" data-k="pts">Поставлю сам</button></div>` : ''}
  ${c.points ? `<button class="card row tap" data-a="toChecks"><span class="iss ${ch.bad ? 'bad' : ch.warn ? 'warn' : ''}" style="align-items:center"><svg class="${ch.bad || ch.warn ? '' : 'pr'}" style="margin:0;${ch.bad || ch.warn ? '' : 'color:var(--ok)'}" ${(ch.bad || ch.warn ? I.warn : I.ok).slice(4)}</span><span class="f1"><b>${ch.bad ? cnt(ch.bad, 'ошибка', 'ошибки', 'ошибок') + ' по нормам' : ch.warn ? cnt(ch.warn, 'замечание', 'замечания', 'замечаний') : 'Всё по нормам'}</b><br><span class="sm">${ch.issues[0] ? esc(ch.issues[0].t) : `Пройдено ${cnt(ch.ok.length, 'проверка', 'проверки', 'проверок')}`}</span></span>${I.next.replace('<svg', '<svg width="20" height="20" style="color:var(--mut);flex:none"')}</button>
  <div class="card menu">
    ${menuLn('nav', I.g_panel, 'Щит', `Ввод ${c.panel.main} А, занято ${c.panel.mods} из ${c.panel.box} модулей`, '', 'panel')}
    ${menuLn('nav', I.doc, 'Смета', `Работа ${money(e.sw - e.disc)}`, '', 'est')}
    ${menuLn('nav', I.cart, 'Материалы', `${cnt(e.mat.length, 'позиция', 'позиции', 'позиций')}, ${money(e.sm)}`, '', 'mat')}
    ${menuLn('nav', I.eqb, 'Уравнивание потенциалов', eqSub(p, c), '', 'eq')}
    ${menuLn('nav', I.elev, 'Развёртки стен', 'Высоты и расстояния для разметки', '', 'elev')}
    ${menuLn('nav', I.cam, 'Фото проводки', p.photos.length ? `${cnt(p.photos.length, 'снимок', 'снимка', 'снимков')}, снято ${picWalls(p).filter(x => picHave(p, x)).length} из ${cnt(picWalls(p).length, 'стены', 'стен', 'стен')}` : 'Снимите стены до штукатурки', '', 'photos')}
    ${menuLn('pdfs', I.share, 'Документы', 'Смета, договор, акты, гарантия')}
  </div>` : ''}
  <div class="card stack"><div class="row"><span class="ic">${I.person}</span><span class="f1"><b>${esc(cl.name || 'Заказчик')}</b><br><span class="sm">${esc([telTxt(cl.phone), cl.addr].filter(Boolean).join(' · ') || 'Имя, телефон, адрес')}</span></span><button class="ib" data-a="client" aria-label="Изменить данные заказчика">${I.edit}</button></div>
    ${cl.phone ? `<div class="g2"><a class="btn s" style="width:100%;text-decoration:none" href="tel:+${esc(telFull(cl.phone))}">${I.phone}Позвонить</a><a class="btn s" style="width:100%;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/${esc(telFull(cl.phone))}">WhatsApp</a></div>` : ''}${cl.note ? `<div class="sm">${esc(cl.note)}</div>` : ''}</div>
  ${c.points ? payCard(p, e) : ''}
  <button class="btn o" data-a="status">${p.status === 'wait' ? 'Перенести в «В работе»' : p.status === 'work' ? 'Объект сдан' : 'Вернуть в «В работе»'}</button>`;
  paint(() => { const cv = $('#opl'); if (!cv) return; const [g, w, h] = setupCanvas(cv), f = p.floors[0].id, V = fitView(p, f, w, h, 18); drawPlan(g, w, h, p, f, V, { pal: pal(), calc: c, mode: 'pts', k: clamp(V.s / 52, 0.42, 0.9), names: V.s >= 34, nameSize: 11, lw: .8 }); });
};
Object.assign(A, {
  toPlan: b => go({ t: 'plan', id: cur().id, mode: b.dataset.k }), toChecks: () => go({ t: 'checks', id: cur().id }), nav: b => go({ t: b.dataset.k, id: cur().id }),
  cond: () => condSheet(cp(), render), pdfs: () => docSheet(cp()),
  wandAll: () => { const p = cp(); Auto.all(p, false); touch(p); go({ t: 'plan', id: p.id, mode: 'pts' }); toast(`Поставлено: ${cnt(calc(p).points, 'точка', 'точки', 'точек')}`); },
  status: () => { const p = cp(); p.status = p.status === 'wait' ? 'work' : p.status === 'work' ? 'done' : 'work'; folder = p.status; touch(p); render(); toast(`Теперь в папке «${FOLD[p.status][0]}»`); },
  client: () => { const p = cp(), l = p.client; sheet(`${shHead('Объект и заказчик')}<label class="fld">Название объекта<input class="in" id="kT" value="${esc(p.name)}" autocomplete="off"></label><label class="fld">Имя заказчика<input class="in" id="kN" value="${esc(l.name)}" autocomplete="off"></label><label class="fld">Телефон<input class="in" id="kP" type="tel" inputmode="tel" value="${esc(l.phone)}" data-tel placeholder="${land.tel}"></label><label class="fld">Адрес<input class="in" id="kA" value="${esc(l.addr)}"></label><label class="fld">Заметка<textarea class="in" id="kO">${esc(l.note)}</textarea></label><button class="btn p" data-s="ok">Готово</button>`, (k, close, box) => { p.name = $('#kT', box).value.trim(); Object.assign(l, { name: $('#kN', box).value.trim(), phone: telTxt($('#kP', box).value.trim()), addr: $('#kA', box).value.trim(), note: $('#kO', box).value.trim() }); touch(p); close(); render(); }); },
});

// ---------- условия объекта ----------
let condTab = 'net';
/** Условия: сеть, стены, кабель, щит. done — после каждого изменения. */
function condSheet(p, done, tab0) {
  if (tab0) condTab = tab0; const s = p.set, pick = (n, L, on) => `<div class="chips">${L.map(([k, t]) => `<button class="chip ${String(on) === String(k) ? 'on' : ''}" data-s="set" data-n="${n}" data-k="${k}">${t}</button>`).join('')}</div>`, blk = (t, h, sub = '') => `<div class="col" style="gap:6px"><span class="sm b">${t}</span>${h}${sub ? `<span class="sm">${sub}</span>` : ''}</div>`;
  const inp = (n, t, v) => `<label class="fld">${t}<input class="in n" inputmode="decimal" data-n="${n}" value="${numTxt(v)}"></label>`, sw = (n, t, sub = '') => `<label class="swt"><span class="f1">${t}${sub ? `<br><span class="sm" style="font-weight:500">${sub}</span>` : ''}</span><input type="checkbox" role="switch" data-n="${n}" ${s[n] ? 'checked' : ''}></label>`;
  const body = () => {
    const auto = El.main(s.kw, s.ph) || 100;
    return `${shHead('Условия объекта')}${seg('tab', [['net', 'Сеть'], ['walls', 'Стены'], ['wire', 'Кабель'], ['pan', 'Щит']], condTab, 'data-s')}` + ({
      net: () => blk('Напряжение', pick('ph', [[1, '220 В, одна фаза'], [3, '380 В, три фазы']], s.ph)) + `<div class="g2">${inp('kw', 'Выделено, кВт', s.kw)}${inp('inLen', 'Кабель ввода, м', s.inLen)}</div>` + blk('Вводной автомат', pick('main', [[0, `По мощности: ${auto} А`], ...[25, 32, 40, 50, 63].map(x => [x, `${x} А`])], s.main || 0), 'Мощность и номинал указаны в техусловиях или договоре с поставщиком.') + blk('Плита', pick('stove', [['el', 'Электрическая'], ['gas', 'Газовая']], s.stove || 'el')) + sw('over', 'Ввод по воздуху, со столба', 'Тогда в щите обязательна защита от грозы'),
      walls: () => blk('Стены', pick('wall', Object.entries(WALLS).map(([k, w]) => [k, w.t]), s.wall)) + `<div class="g2">${inp('H', 'Потолок, м', s.H)}${inp('hs', 'Розетки, м', s.hs)}${inp('hw', 'Выключатели, м', s.hw)}${inp('hk', 'Над столом, м', s.hk)}</div><span class="sm">Высоты от чистого пола. У отдельной точки высоту можно изменить на плане.</span>`,
      wire: () => blk('Как вести', pick('route', Object.entries(ROUTES), s.route)) + blk('Как соединять', pick('topo', Object.entries(TOPO), s.topo), s.topo === 'loop' ? 'Без коробок: соединения в глубоких подрозетниках.' : 'Коробка на комнату, от неё луч к каждой точке.') + blk('Запас кабеля', pick('reserve', [5, 10, 15, 20].map(k => [k, `${k} %`]), s.reserve)) + sw('gofra', 'Кабель в гофре', 'Гофра и клипсы попадут в материалы'),
      pan: () => blk('Защита людей', pick('prot', [['rcd', 'УЗО и автоматы'], ['rcbo', 'Дифавтоматы']], s.prot), s.prot === 'rcd' ? 'Одно УЗО на несколько линий: дешевле и занимает меньше места.' : 'Своя защита на каждой линии: при утечке отключается только она.') + blk('Марка автоматов и УЗО', pick('brand', [['', 'Любая'], ...Object.entries(BRANDS).map(([k, [t]]) => [k, t])], s.brand || ''), s.brand ? `Автоматы ${BRANDS[s.brand].join(' ')}. Эта марка встанет в смету и в список для магазина.` : 'Выберите марку: в смете и в списке для магазина появятся её цены.')
        + sw('meter', 'Счётчик в этом щите', 'Выключите, если он на этаже, на столбе или на фасаде') + (s.meter ? blk('Сколько модулей занимает счётчик', pick('meterW', [[0, `Обычно ${s.ph === 3 ? 8 : 6}`], ...[4, 5, 6, 7, 8, 10].map(x => [x, x])], s.meterW || 0), 'Модуль 17,5 мм. Измерьте свой счётчик: они бывают разной ширины.') : '')
        + `<label class="swt"><span class="f1">Кнопка «Всё выключить» у двери<br><span class="sm" style="font-weight:500">Уходя, одним нажатием отключают весь ${p.kind === 'house' ? 'дом' : 'щит'}, кроме холодильника и котла</span></span><input type="checkbox" role="switch" data-n="mst" ${p.pts.some(t => t.type === 'mst') ? 'checked' : ''}></label>${p.pts.some(t => t.type === 'mst') ? `<button class="btn" data-s="keep">${I.check}Что остаётся включённым</button>` : ''}`
        + sw('relay', 'Реле напряжения', 'Отключит дом при скачке') + sw('fire', p.kind === 'house' ? 'Противопожарное УЗО 300 мА' : 'Противопожарное УЗО', 'Следит за утечкой во всей проводке') + sw('spd', 'УЗИП, защита от грозы') + sw('lightRcd', 'Свет тоже под УЗО') + blk('Свободное место', pick('spare', [0, 10, 20, 30].map(k => [k, `${k} %`]), s.spare)),
    })[condTab]() + '<button class="btn p" data-s="ok">Готово</button>';
  };
  const read = box => { let ch = false; $$('input[data-n]', box).forEach(x => { const n = x.dataset.n; if (x.type === 'checkbox') { if (n === 'mst') { const on = p.pts.some(t => t.type === 'mst'); if (on !== x.checked) { if (on) p.pts = p.pts.filter(t => t.type !== 'mst'); else if (!Auto.master(p)) toast('Сначала поставьте щит на план'); ch = true; } return; } if (!!s[n] !== x.checked) { s[n] = x.checked; if (n === 'over' && x.checked) s.spd = true; ch = true; } return; } let v = ['H', 'hs', 'hw', 'hk'].includes(n) ? parseLen(x.value) : parseNum(x.value); if (v == null || v < 0) return; if (n === 'H') v = clamp(v, 1.8, 12); if (n === 'kw') v = clamp(v, 0.5, 200); if (n === 'inLen') v = clamp(v, 0, 500); if (['hs', 'hw', 'hk'].includes(n)) v = clamp(v, 0, 3); if (s[n] !== v) { s[n] = v; ch = true; } }); if (ch) { touch(p); done(); } };
  const redraw = box => { const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y; };
  const m = sheet(body(), (k, close, box, b) => { read(box); if (k === 'ok') return close(); if (k === 'keep') { close(); return keepSheet(p, done); } if (k === 'tab') condTab = b.dataset.k; if (k === 'set') { const n = b.dataset.n, v = b.dataset.k; s[n] = isFinite(v) && v !== '' ? +v : v; if (n === 'brand') { S.settings.brand = v; saveSoon(); } if (n === 'ph') s.meterW = 0; if (n === 'ph' && !s.main) s.kw = s.ph === 3 ? Math.max(s.kw, 15) : Math.min(s.kw, 11); touch(p); done(); } redraw(box); });
  m.addEventListener('change', e => { read(m.firstChild); if (['mst', 'meter'].includes(e.target.dataset.n)) redraw(m.firstChild); });
}
/** Какие линии не отключает кнопка «Всё выключить». */
function keepSheet(p, done) {
  const c = calc(p); const m = sheet(`${shHead('Что остаётся включённым', 'Эти линии стоят в щите до контактора: кнопка у двери их не отключает.')}<div class="col" style="gap:0">${c.groups.map(g => `<label class="ln swt">${gno(g)}<span class="f1">${esc(g.t)}</span><input type="checkbox" role="switch" data-g="${esc(g.key)}" ${g.keep ? 'checked' : ''}></label>`).join('')}</div><button class="btn p" data-s="ok">Готово</button>`, (k, close) => close());
  m.addEventListener('change', e => { const k = e.target.dataset.g; if (!k) return; const o = p.gs[k] || (p.gs[k] = {}); o.keep = e.target.checked; touch(p); done(); });
}

// ---------- щит ----------
let panTab = 'front';
VIEWS.panel = s => {
  const p = proj(s.id), c = calc(p), P_ = c.panel, over = P_.calc > p.set.kw + 0.05;
  hd.innerHTML = head('Щит', esc(p.name || kindT(p)), `<button class="ib" data-a="docOpen" data-k="label" aria-label="Наклейка на щит">${I.tag}</button><button class="ib" data-a="condPan" aria-label="Настроить щит">${I.gear}</button>`);
  if (!c.w.panel) { mn.innerHTML = `<div class="card empty">${mark()}<b>На плане нет щита</b><span class="sm">Поставьте щит на план: от него пойдут линии, и он соберётся сам.</span><button class="btn p" data-a="putPanel">Поставить щит</button></div>`; return; }
  mn.innerHTML = `${seg('ptab', [['front', 'Вид'], ['scheme', 'Схема'], ['list', 'Группы']], panTab)}
  ${panTab === 'front' ? `<div class="card pnl"><div class="scx"><canvas id="pnl"></canvas></div></div><p class="demo">Нажмите на автомат, чтобы увидеть, почему он такой, или поменять его.</p>` : panTab === 'scheme' ? `<div class="card" style="padding:12px 10px"><canvas id="sch" class="fit"></canvas></div>` : `<div class="card menu">${c.groups.map(g => `<button class="ln tap" data-a="grp" data-k="${esc(g.key)}">${gno(g)}<span class="f1"><b>${esc(g.t)}</b><br><span class="sm">${g.ch}${g.in}, ${cabTxt(g.n, g.s)}, ${Math.round(g.len)} м${P_.ph3 ? `, фаза ${g.phase}` : ''}${g.rcd && g.rcdNo ? `, УЗО ${g.rcdNo}` : ''}${g.ctl ? `, ${{ time: 'реле времени', cont: 'контактор', imp: 'импульсное реле' }[g.ctl]}` : ''}${g.man ? ', изменено вами' : ''}</span></span>${I.next}</button>`).join('')}</div>`}
  <div class="facts">${fact('Ввод', `${P_.main} А`)}${fact('Модулей', `${P_.mods} из ${P_.box}`)}${fact('Нагрузка', `${num1(P_.calc)} кВт`, over ? 'pr' : '')}${fact('Выделено', `${num1(p.set.kw)} кВт`)}</div>
  ${P_.ph3 ? `<div class="card stack"><div class="row"><b class="f1">Нагрузка по фазам</b><span class="st ${P_.imb > 0.3 ? 'warn' : 'ok'}">перекос ${Math.round(P_.imb * 100)} %</span></div>${'ABC'.split('').map(f => { const mx = Math.max(...Object.values(P_.load), 0.1); return `<div class="row"><b style="width:18px">${f}</b><span class="f1" style="height:14px;border-radius:7px;background:var(--fld);overflow:hidden"><span style="display:block;height:100%;width:${Math.round(P_.load[f] / mx * 100)}%;background:${PHC[f]};border-radius:7px"></span></span><span class="num b r" style="width:78px">${num1(P_.load[f])} кВт</span></div>`; }).join('')}</div>` : ''}
  <div class="card stack"><b>Как посчитана нагрузка</b><span class="sm">Все линии вместе ${num1(P_.decl)} кВт. Одновременно всё не включают, поэтому берём ${num(rnd(P_.ks, 0.01))} от суммы (СП 256.1325800.2016, табл. 7.2): ${num1(P_.calc)} кВт, это ${num1(P_.ib)} А.</span>${over ? `<div class="note">Выделено только ${num1(p.set.kw)} кВт. Если включить всё сразу, вводной автомат отключится.</div>` : ''}</div>
  ${panTab === 'list' ? `<div class="card stack"><b>Шины в щите</b><span class="sm">Каждый провод под свой зажим. Нули разных УЗО между собой не соединяют, иначе УЗО будут отключаться${refIn('neutral')}.</span><div class="col" style="gap:0">${P_.buses().map(b => `<div class="ln"><span style="width:14px;height:34px;border-radius:4px;flex:none;background:${b.k === 'PE' ? 'linear-gradient(#F0C419 50%,#2E9E57 50%)' : '#2F6FD0'}"></span><span class="f1"><b>${b.t}</b><br><span class="sm">${b.l.length > 12 ? cnt(b.l.length, 'линия', 'линии', 'линий') + ': все группы' : `группы ${b.l.join(', ')}`}</span></span></div>`).join('')}</div></div>` : ''}
  <button class="btn" data-a="condPan">${I.gear}Марка, счётчик, реле, запас места</button>`;
  paint(() => {
    const a = $('#pnl'), b = $('#sch'); if (a) { const W = mn.clientWidth - 24, Z = panelSize(P_, W); a.style.width = Z.w + 'px'; a.style.height = Z.h + 'px'; const [g] = setupCanvas(a, Z.w, Z.h), R = drawPanelFront(g, W, P_, pal(), {}); a.onclick = e => { const q = a.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top, h = R.hit.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h); if (h) modSheet(p, h.m); }; }
    if (b) { const H = schemeSize(p, c); b.style.height = H + 'px'; const [g, w] = setupCanvas(b), hit = drawScheme(g, w, p, c, pal()); b.onclick = e => { const q = b.getBoundingClientRect(), y = e.clientY - q.top, h = hit.find(h => y >= h.y && y <= h.y + h.h); if (h) modSheet(p, h.m); }; }
  });
};
Object.assign(A, {
  ptab: b => { panTab = b.dataset.k; render(); }, grp: b => groupSheet(cp(), b.dataset.k, render), condPan: () => condSheet(cp(), render, 'pan'),
  putPanel: () => { const p = cp(); go({ t: 'plan', id: p.id, mode: 'pts', sel: { cat: 'pan' } }); Ed.arm = { k: 'pt', type: 'panel' }; Ed.dock(); },
});
const DEVWHY = {
  meter: p => [`Считает электричество. Перед ним вводной автомат: он снимает напряжение со всех фаз, чтобы счётчик можно было заменить${refIn('meter')}.`, `Общий автомат после счётчика не нужен: у каждой линии своя защита${refIn('after')}.`, 'Порядок проводов на клеммах нарисован на крышке счётчика. После подключения его опломбирует энергоснабжающая организация.', p.kind === 'house' ? 'Где должен стоять счётчик, написано в техусловиях: у домов его часто ставят на фасаде или на столбе.' : `В квартирах счётчик чаще стоит в щите на этаже${refIn('place')}. Перенос в квартиру согласуйте.`],
  cbr: () => ['Защищает тонкий кабель до кнопки у двери и катушку контактора.', 'Ток катушки меньше 0,1 А, поэтому хватает самого маленького номинала, 6 А.'],
  mst: (p, c) => [`Кнопка у двери подаёт напряжение на катушку, и контактор включает дом. Отпустили: ${cnt(c.groups.filter(g => !g.keep).length, 'линия', 'линии', 'линий')} без напряжения.`, `Номинал не меньше вводного автомата: ${c.panel.main} А.`, c.panel.ph3 ? 'Через контактор ведите только три фазы. Ноль идёт мимо, сразу на УЗО: если он оборвётся раньше фаз, в розетках будет до 380 В.' : 'К кнопке идёт отдельный кабель 3×1,5, он уже в плане и в материалах.', 'Холодильник, котёл, насос и ворота стоят до контактора и работают всегда.'],
  time: () => ['Включает линию по часам: например, свет на улице вечером, а водонагреватель ночью.', 'Его контакты держат 16 А. Если линия мощнее, реле управляет контактором, а нагрузка идёт через контактор.'],
  km: (p, c, m) => ['Включает линию по слабому сигналу: от реле времени, терморегулятора или выключателя.', m.of.ctl === 'cont' ? `Кабель управления 3×1,5 от терморегулятора или выключателя, ${Math.ceil((m.of.segs[0] || { len: 0 }).len)} м, уже в материалах.` : 'Сигнал приходит от реле времени, которое стоит рядом в щите.', `Держит ${m.in} А, автомат линии ${m.of.in} А.`],
  imp: () => ['Каждое нажатие кнопки переключает свет: включить и выключить можно из любого числа мест.', 'Кнопки без фиксации соединяют параллельно, к ним идёт свой кабель от щита. Светильники подключены отдельной линией.'],
  main: (p, c) => [`Отключает весь ${p.kind === 'house' ? 'дом' : 'щит'} и защищает кабель ввода.`, `Выделено ${num1(p.set.kw)} кВт, это ${num1(El.ib(p.set.kw, p.set.ph))} А. Ближайший номинал ${c.panel.main} А.`],
  relay: () => ['Отключает всё, если напряжение вышло за 180–250 В, и включает обратно, когда оно вернётся.', 'Спасает технику при обрыве нуля: тогда в розетке бывает до 380 В.'],
  fire: (p, c) => [`Следит за утечкой во всей проводке: порог ${p.set.ph === 3 ? 300 : 100} мА.`, 'Ставят перед остальными УЗО, с задержкой (тип S), чтобы оно не отключалось раньше них.'],
  spd: () => ['Гасит импульс от молнии и от включений в сети.', `Обязателен, если кабель к дому идёт по столбам${refIn('spd')}.`],
};
/** Прибор в щите: что это и зачем. Для групп — лист группы. */
function modSheet(p, m) {
  if (m.g) return groupSheet(p, m.g.key, render); const c = calc(p);
  if (m.k === 'rcd') return sheet(`${shHead(m.name, `${m.mod > 2 ? '4 полюса' : '2 полюса'}, ${m.in} А, 30 мА`)}<ul class="why"><li>${I.ok}<span>Отключает линии за 0,03 секунды, если ток уходит через человека или мокрый корпус.</span></li><li>${I.ok}<span>Номинал ${m.in} А не меньше вводного автомата ${c.panel.main} А, поэтому УЗО не перегрузится.</span></li><li class="${m.leak > 10.05 ? 'bad' : ''}">${m.leak > 10.05 ? I.warn : I.ok}<span>Своя утечка линий ${num1(m.leak)} мА. Можно до 10 мА, иначе оно будет отключаться зря${refIn('leak')}.</span></li></ul><div class="col" style="gap:0"><span class="sm b">Под ним</span>${m.list.map(g => `<button class="ln tap" data-s="${esc(g.key)}">${gno(g)}<span class="f1"><b>${esc(g.t)}</b><br><span class="sm">${g.ch}${g.in}, ${cabTxt(g.n, g.s)}</span></span></button>`).join('')}</div>${schLn('rcd')}`, (k, close) => { close(); if (k.startsWith('sch:')) return schOpen(k.slice(4)); groupSheet(p, k, render); });
  const pole = { main: `C${m.in}, ${m.poles} полюса`, mst: `${m.in} А, ${m.poles} полюса`, km: `${m.in} А, ${m.poles} полюса`, meter: `${m.t}, ${cnt(m.mod, 'модуль', 'модуля', 'модулей')}` }[m.k] || m.t;
  sheet(`${shHead(esc(m.name), pole)}<ul class="why">${DEVWHY[m.k](p, c, m).map(t => `<li>${I.ok}<span>${t}</span></li>`).join('')}</ul>${m.of ? `<button class="ln tap" data-s="of">${gno(m.of)}<span class="f1"><b>${esc(m.of.t)}</b><br><span class="sm">Открыть линию и поменять управление</span></span>${I.next}</button>` : ''}${schLn(SCH_PAN[m.k])}${m.k === 'mst' || m.k === 'cbr' ? `<button class="btn" data-s="keep">${I.check}Что остаётся включённым</button>` : ''}${m.of ? '' : `<button class="btn" data-s="set">${I.gear}Изменить</button>`}`, (k, close) => { close(); if (k.startsWith('sch:')) return schOpen(k.slice(4)); if (k === 'of') return groupSheet(p, m.of.key, render); if (k === 'keep') return keepSheet(p, render); condSheet(p, render, m.k === 'main' ? 'net' : 'pan'); });
}

// ---------- группа ----------
/** Лист группы: что стоит, почему так и что можно поменять. */
function groupSheet(p, key, done) {
  const why = g => {
    const L = [], T = El.lenTrip(g.in, g.s, g.ch), li = (ok, t, src) => L.push(`<li class="${ok ? '' : 'bad'}">${ok ? I.ok : I.warn}<span>${t}${src ? `<br><span class="src">${src}</span>` : ''}</span></li>`);
    if (g.kind === 'sock') li(g.in <= 16, `Автомат ${g.in} А: розетка держит 16 А, поэтому линия розеток не больше 16 А. Это ${num1(El.kw(g.in))} кВт на всю линию.`, ref('s16')); else li(g.ib <= g.in, `Нагрузка ${num1(g.ib)} А, автомат ${g.in} А${g.ib <= 0 ? '' : g.ib > g.in ? ': не выдержит' : g.in > g.ib * 2 ? ': хватает с большим запасом' : `: запас ${Math.round((g.in / g.ib - 1) * 100)} %`}.`, 'МЭК 60364-4-43');
    li(g.in <= g.iz, `Кабель ${cabTxt(g.n, g.s)} держит ${num1(g.iz)} А: автомат отключит линию раньше, чем кабель нагреется.`, LAYS[g.lay].src);
    li(g.drop <= g.lim + .005, `На дальней точке теряется ${num1(g.drop)} % напряжения, можно до ${g.lim} %. До неё ${Math.round(g.far)} м кабеля.${g.up ? ` Поэтому сечение ${num(g.s)} мм² вместо ${num(g.s0)}.` : ''}`, 'ГОСТ Р 50571.5.52, табл. G.52.1');
    li(g.far <= T || g.rcd, `Замыкание в конце линии отключится за доли секунды: для ${g.ch}${g.in} линия может быть до ${Math.round(T)} м.`, ref('trip') && ref('trip') + ', упрощённо');
    if (g.ctl) li(true, { time: 'Включается по часам: реле времени в щите.', cont: 'Включается через контактор в щите.', imp: `Свет включают кнопки через импульсные реле: ${cnt(g.imp.length, 'цепь', 'цепи', 'цепей')}.` }[g.ctl]);
    if (g.rcd) li(true, `УЗО 30 мА${g.rcdNo ? ` (УЗО ${g.rcdNo})` : ''} защищает от удара током.`, ref('rcd')); else if (g.need) li(false, 'Без УЗО 30 мА: для этой линии оно обязательно.', ref('rcd'));
    return L.join('');
  };
  const body = () => {
    const c = calc(p), g = c.groups.find(x => x.key === key); if (!g) return ''; const o = p.gs[key] || {}, rs = uniq(g.pts.map(t => t.room)).map(id => { const r = Obj.room(p, id), l = g.pts.filter(t => t.room === id); return `${r ? esc(r.t) : 'Без комнаты'}: ${uniq(l.map(t => t.type)).map(k => { const n = sum(l.filter(t => t.type === k), t => isSock(t) ? Obj.posts(t) : 1); return lower(PT[k].s) + (n > 1 ? ` ${n}` : ''); }).join(', ')}`; });
    const ch = (n, L, on) => `<div class="chips">${L.map(([k, t]) => `<button class="chip ${String(on) === String(k) ? 'on' : ''}" data-s="set" data-n="${n}" data-k="${k}">${t}</button>`).join('')}</div>`, blk = (t, h) => `<div class="col" style="gap:6px"><span class="sm b">${t}</span>${h}</div>`;
    return `<div class="hd">${gno(g, 'width:42px;height:42px;font-size:18px;border-radius:13px')}<div class="f1"><h3>${esc(g.t)}</h3><p class="sm">${rs.join('. ')}</p></div><button class="ib" data-s="x" aria-label="Закрыть">${I.x}</button></div>
    <div class="facts">${fact('Автомат', `${g.ch}${g.in}${g.n === 5 ? ', 3P' : ''}`)}${fact('Кабель', cabTxt(g.n, g.s))}${fact('Длина', `${Math.ceil(g.len)} м`)}${g.kw ? fact('Мощность', `${num(rnd(g.kw, 0.01))} кВт`) : fact('Розеток', g.posts)}</div>
    <b>Почему так</b><ul class="why">${why(g)}</ul>
    ${schLn(schGrp(p, g))}
    ${blk('Управление из щита', ch('ctl', [['', 'Нет'], ['time', 'Реле времени'], ['cont', 'Контактор'], ...(impOk(g) ? [['imp', 'Импульсное реле']] : [])], g.ctl))}
    <details ${g.man || body.open ? 'open' : ''}><summary class="btn" style="list-style:none">${I.edit}Поменять самому</summary><div class="stack" style="padding-top:12px">
      ${blk('Автомат, А', ch('in', [6, 10, 16, 20, 25, 32, 40, 50].map(x => [x, x]), g.in))}${blk('Кабель, мм²', ch('s', [1.5, 2.5, 4, 6, 10, 16].map(x => [x, num(x)]), g.s))}${blk('Характеристика', ch('ch', [['B', 'B'], ['C', 'C'], ['D', 'D, моторы']], g.ch))}
      ${c.panel.ph3 && g.ph === 1 ? blk('Фаза', ch('phase', [['A', 'A'], ['B', 'B'], ['C', 'C']], g.phase)) : ''}${blk('Где лежит кабель', ch('lay', [['pipe', 'В гофре'], ['air', 'Под штукатуркой'], ['ground', 'В земле']], g.lay))}
      <label class="swt"><span class="f1">Под УЗО 30 мА</span><input type="checkbox" role="switch" data-n="rcd" ${g.rcd ? 'checked' : ''}></label>
      ${c.panel.master || p.pts.some(t => t.type === 'mst') ? `<label class="swt"><span class="f1">Не отключать кнопкой «Всё выключить»</span><input type="checkbox" role="switch" data-n="keep" ${g.keep ? 'checked' : ''}></label>` : ''}
      <label class="fld">Название<input class="in" data-n="t" value="${esc(g.t)}"></label>${Object.keys(o).length ? `<button class="btn" data-s="auto">Вернуть, как посчитала программа</button>` : ''}</div></details>`;
  };
  const b0 = body(); if (!b0) return; const upd = () => { touch(p); done(); }, redraw = (box, keep) => { if (!keep) body.open = true; const y = box.scrollTop; const h = body(); if (!h) return box.parentNode.close(); box.innerHTML = h; box.scrollTop = y; };
  const m = sheet(b0, (k, close, box, b) => { if (k.startsWith('sch:')) { close(); return schOpen(k.slice(4)); } if (k === 'auto') delete p.gs[key]; if (k === 'set') { const o = p.gs[key] || (p.gs[key] = {}), n = b.dataset.n, v = b.dataset.k; o[n] = n === 'in' || n === 's' ? +v : v; if (n === 'ctl' && !v) delete o.ctl; if (!Object.keys(o).length) delete p.gs[key]; } upd(); redraw(box, k === 'set' && b.dataset.n === 'ctl'); });
  m.addEventListener('change', e => { const n = e.target.dataset.n; if (!n) return; const o = p.gs[key] || (p.gs[key] = {}); if (n === 'rcd' || n === 'keep') o[n] = e.target.checked; if (n === 't') { const v = e.target.value.trim(); if (v) o.t = v; else delete o.t; } if (!Object.keys(o).length) delete p.gs[key]; upd(); redraw(m.firstChild); });
}

// ---------- проверки ----------
VIEWS.checks = s => {
  const p = proj(s.id), ch = calc(p).checks; hd.innerHTML = head('Проверка по нормам', esc(p.name || kindT(p)));
  mn.innerHTML = (ch.issues.length ? ch.issues.map((x, i) => `<div class="card stack"><div class="iss ${x.s}">${x.s === 'info' ? I.info : I.warn}<div class="f1"><b>${esc(x.t)}</b><div class="sm" style="margin-top:2px">${esc(x.d)}</div>${x.src ? `<div class="src" style="margin-top:4px">${x.src}</div>` : ''}</div></div><div class="g2">${x.fix ? `<button class="btn s p" style="width:100%" data-a="fix" data-k="${i}">${x.fix[0]}</button>` : ''}<button class="btn s" style="width:100%" data-a="goIss" data-k="${i}">${x.go.panel ? 'Открыть щит' : x.go.eq ? 'Открыть' : x.go.g ? 'Открыть группу' : 'Показать на плане'}</button></div></div>`).join('') : `<div class="card empty">${I.ok.replace('<svg', '<svg style="color:var(--ok)"')}<b>Замечаний нет</b><span class="sm">План прошёл все проверки программы.</span></div>`) +
    `<h2>Проверено <span class="cnt">${ch.ok.length}</span></h2><div class="card"><ul class="why">${ch.ok.map(x => `<li>${I.ok}<span>${x.t}${x.src ? `<br><span class="src">${x.src}</span>` : ''}</span></li>`).join('')}</ul></div>
    <p class="demo">${land.t}. Основа проверок: ${NR.base}; расчёт нагрузки и кабеля по СП 256.1325800.2016 и МЭК 60364. ${NR.loose ? `${NR.note} ` : ''}Программа помогает не забыть важное, но не заменяет проект и подпись ответственного электрика. Местные требования уточняйте в энергоснабжающей организации.</p>`;
};
Object.assign(A, {
  goIss: b => { const p = cp(), x = calc(p).checks.issues[b.dataset.k], g = x.go; if (g.panel) return go({ t: 'panel', id: p.id }); if (g.eq) return go({ t: 'eq', id: p.id }); if (g.g) return groupSheet(p, g.g, render); go({ t: 'plan', id: p.id, mode: 'pts', sel: g.mode ? { cat: g.mode } : g }); if (g.mode === 'pan') { Ed.arm = { k: 'pt', type: 'panel' }; Ed.dock(); } },
  fix: b => {
    const p = cp(), c = calc(p), [, a, k] = c.checks.issues[b.dataset.k].fix; Ed.load(p);
    if (a === 'split') { Lines.split(p, c.groups.find(g => g.key === k)); touch(p); render(); return toast(`Теперь ${cnt(calc(p).groups.length, 'линия', 'линии', 'линий')} в щите`); }
    if (a === 'light2') { Lines.keep(p); const g = c.groups.find(g => g.key === k), R = uniq(g.pts.filter(isLamp).map(t => t.room)); let n = 0; for (const id of R.filter(id => (Obj.room(p, id) || {}).type !== 'room')) { p.lines.L[id] = 2; n++; } if (n && n < R.length) for (const id of R) p.lines.L[id] = p.lines.L[id] || 1; else R.forEach((id, i) => { p.lines.L[id] = i % 2 + 1; }); }
    if (a === 'imp') { const o = p.gs[k] || (p.gs[k] = {}); o.ctl = 'imp'; } if (a === 'cross') by(p.pts, k).type = 'swx'; if (a === 'kup') Auto.kup(p, by(p.rooms, k));
    if (a === 'ip44') { const t = by(p.pts, k); t.type = 'sockw'; t.n = Math.min(Obj.posts(t), PT.sockw.max); } if (a === 'auto') delete p.gs[k]; if (a === 'rcd') { const o = p.gs[k] || (p.gs[k] = {}); o.rcd = true; } if (a === 'spd') p.set.spd = true; Ed.save(); touch(p); render(); toast('Исправлено');
  },
});

// ---------- смета ----------
let estTab = 'work';
VIEWS.est = s => {
  const p = proj(s.id), c = calc(p), e = c.est, E = p.est, L = estTab === 'work' ? e.work : e.mat, cats = estTab === 'work' ? [['work', '']] : PRICE_CATS.slice(1);
  hd.innerHTML = head('Смета', esc(p.name || kindT(p)), `<button class="ib" data-a="hide" aria-label="Показать или скрыть суммы">${S.settings.hide ? I.hid : I.eye}</button><button class="ib" data-a="docOpen" data-k="client" aria-label="PDF заказчику">${I.share}</button>`);
  const row = x => `<button class="ln tap" data-a="estEd" data-k="${esc(x.id)}" ${x.off ? 'style="opacity:.5"' : ''}><span class="f1"><b style="font-weight:600">${esc(x.t)}</b><br><span class="sm num">${num(x.q)} ${x.u} × ${money(x.p)}${x.q !== x.q0 || x.p !== x.p0 ? ' · изменено' : ''}</span></span><b class="num nw">${x.off ? 'не в счёт' : money(x.s)}</b></button>`;
  mn.innerHTML = `${seg('etab', [['work', `Работа`], ['mat', `Материалы`]], estTab)}
  ${estTab === 'mat' ? `<div class="card">${swt('matIn', 'Материалы в смете', E.mat, 'Выключите, если их покупает заказчик')}</div>` : ''}
  ${cats.map(([k, t]) => { const l = L.filter(x => x.cat === k || (k === 'dev' && x.extra)); return l.length ? `${t ? `<h2>${t}<span class="f1"></span><span class="sm num">${money(sum(l, x => x.s))}</span></h2>` : ''}<div class="card menu">${l.map(row).join('')}</div>` : ''; }).join('')}
  <button class="btn" data-a="estAdd">${I.plus}Своя строка</button>
  ${estTab === 'work' ? `<div class="card"><label class="row"><span class="f1 b">Скидка на работу, %</span><input class="in n" style="width:92px;flex:none" inputmode="decimal" data-i="disc" value="${numTxt(E.disc || 0)}"></label></div>` : ''}
  <p class="demo">Количество посчитано по плану. ${S.prices.some(x => x.own) ? '' : land.id === 'KZ' ? 'Цены пока из образца по Астане: впишите свои на вкладке «Цены».' : 'Цены пока из образца, пересчитанного из тенге: впишите свои на вкладке «Цены».'}</p>
  <div class="card tot"><div class="row"><span class="f1 sm">Работа${e.disc ? `, скидка ${money(e.disc)}` : ''}</span><b class="num">${money(e.sw - e.disc)}</b></div>${E.mat ? `<div class="row"><span class="f1 sm">Материалы</span><b class="num">${money(e.sm)}</b></div>` : ''}<div class="row"><span class="f1 b">Итого</span><span class="big pr">${money(e.total)}</span></div></div>`;
};
const estLine = (p, id) => { const e = calc(p).est; return [...e.work, ...e.mat].find(x => x.id === id); };
Object.assign(A, {
  etab: b => { estTab = b.dataset.k; render(); scrollTo(0, 0); },
  estEd: b => {
    const p = cp(), id = b.dataset.k, x = estLine(p, id), E = p.est; if (!x) return;
    sheet(`${shHead(esc(x.t), x.extra ? 'Своя строка' : `По плану ${num(x.q0)} ${x.u}, в прайсе ${money(x.p0)}`)}${x.extra ? `<label class="fld">Название<input class="in" id="lT" value="${esc(x.t)}"></label>` : ''}<div class="g2"><label class="fld">Количество, ${x.u}<input class="in n" id="lQ" inputmode="decimal" value="${numTxt(x.q)}"></label><label class="fld">Цена, ${S.settings.cur}<input class="in n" id="lP" inputmode="decimal" value="${numTxt(x.p)}"></label></div>
      ${x.extra ? '' : `<label class="swt"><span class="f1">Запомнить цену для всех объектов</span><input type="checkbox" role="switch" id="lA"></label>`}<button class="btn p" data-s="ok">Готово</button>${x.extra ? `<button class="btn r" data-s="del">${I.del}Удалить строку</button>` : `<div class="g2"><button class="btn" data-s="off">${x.off ? 'Вернуть в смету' : 'Не считать'}</button><button class="btn" data-s="auto">Как в плане</button></div>`}`, (k, close, box) => {
      const q = parseNum($('#lQ', box).value), pr = parseNum($('#lP', box).value);
      if (k === 'ok') { if (x.extra) { const y = by(E.extra, id); y.q = q ?? y.q; y.p = pr ?? y.p; y.t = $('#lT', box).value.trim() || y.t; } else { if (q != null && q !== x.q0) E.q[id] = q; else delete E.q[id]; if ($('#lA', box).checked && pr != null) { const y = by(S.prices, x.pid); y.p = pr; y.own = true; delete E.p[id]; pricesChanged(); } else if (pr != null && pr !== x.p0) E.p[id] = pr; else delete E.p[id]; } }
      if (k === 'del') E.extra = E.extra.filter(y => y.id !== id); if (k === 'off') { if (E.off[id]) delete E.off[id]; else E.off[id] = true; } if (k === 'auto') { delete E.q[id]; delete E.p[id]; delete E.off[id]; }
      touch(p); close(); render();
    });
  },
  estAdd: () => { const p = cp(); sheet(`${shHead('Своя строка', estTab === 'work' ? 'Добавится в работу' : 'Добавится в материалы')}<label class="fld">Название<input class="in" id="lT" placeholder="${estTab === 'work' ? 'Демонтаж старой проводки' : 'Звонок'}"></label><div class="g2"><label class="fld">Количество<input class="in n" id="lQ" inputmode="decimal" value="1"></label><label class="fld">Цена, ${S.settings.cur}<input class="in n" id="lP" inputmode="decimal"></label></div><button class="btn p" data-s="ok">Добавить</button>`, (k, close, box) => { const t = $('#lT', box).value.trim(); if (!t) return toast('Впишите название'); p.est.extra.push({ id: uid(), kind: estTab, t, u: 'шт', q: parseNum($('#lQ', box).value) || 1, p: parseNum($('#lP', box).value) || 0 }); touch(p); close(); render(); }, { open: b => $('#lT', b).focus() }); },
});
Object.assign(IN, { matIn: el => { const p = cp(); p.est.mat = el.checked; touch(p); render(); }, disc: el => { const p = cp(); p.est.disc = clamp(parseNum(el.value) || 0, 0, 100); touch(p); render(); } });

// ---------- материалы ----------
const matText = (p, c) => { const e = c.est; return [`${p.name || kindT(p)}: материалы`, ...PRICE_CATS.slice(1).flatMap(([k, t]) => { const l = e.mat.filter(x => !x.off && (x.cat === k || (k === 'dev' && x.extra))); return l.length ? ['', t.toUpperCase(), ...l.map(x => `${x.t}: ${num(x.q)} ${x.u}`)] : []; })].join('\n'); };
VIEWS.mat = s => {
  const p = proj(s.id), c = calc(p), e = c.est, got = p.got || {}, L = e.mat.filter(x => !x.off), n = L.filter(x => got[x.id]).length, left = sum(L.filter(x => !got[x.id]), x => x.s);
  hd.innerHTML = head('Материалы', esc(p.name || kindT(p)), `<button class="ib" data-a="matCopy" aria-label="Скопировать список">${I.copy}</button><button class="ib" data-a="docOpen" data-k="shop" aria-label="PDF в магазин">${I.share}</button>`);
  mn.innerHTML = `<div class="card stack"><div class="row"><span class="f1"><b>Куплено ${n} из ${L.length}</b><br><span class="sm">Кабель уже с запасом ${num(p.set.reserve)} %</span></span><span class="r"><span class="sm">Осталось купить</span><br><b class="num">${money(left)}</b></span></div><span style="height:8px;border-radius:5px;background:var(--fld);overflow:hidden"><span style="display:block;height:100%;width:${L.length ? n / L.length * 100 : 0}%;background:var(--ok);border-radius:5px"></span></span></div>
  ${PRICE_CATS.slice(1).map(([k, t]) => { const l = L.filter(x => x.cat === k || (k === 'dev' && x.extra)); return l.length ? `<h2>${t}</h2><div class="card menu">${l.map(x => `<button class="ln tap" data-a="gotIt" data-k="${esc(x.id)}" aria-pressed="${!!got[x.id]}"><span style="width:26px;height:26px;border-radius:9px;flex:none;display:grid;place-items:center;${got[x.id] ? 'background:var(--ok);color:var(--card)' : 'box-shadow:inset 0 0 0 2px var(--line)'}">${got[x.id] ? I.tick.replace('<svg', '<svg width="18" height="18"') : ''}</span><span class="f1" ${got[x.id] ? 'style="opacity:.55;text-decoration:line-through"' : ''}>${esc(x.t)}</span><b class="num nw">${num(x.q)} ${x.u}</b></button>`).join('')}</div>` : ''; }).join('')}
  <div class="g2"><button class="btn" data-a="matCopy">${I.copy}Текстом</button><button class="btn" data-a="docOpen" data-k="shop">${I.share}PDF</button></div>`;
};
Object.assign(A, { gotIt: b => { const p = cp(), k = b.dataset.k; p.got = p.got || {}; if (p.got[k]) delete p.got[k]; else p.got[k] = 1; const y = scrollY; touch(p); render(); scrollTo(0, y); }, matCopy: () => { const p = cp(); copyText(matText(p, calc(p))); } });

// ---------- цены ----------
let priceTab = 'work', priceBrand = '';
VIEWS.tab_price = () => {
  hd.innerHTML = `<h1>Цены</h1>${themeBtn()}<button class="ib" data-a="settings" aria-label="Настройки">${I.gear}</button>`; const own = S.prices.filter(x => x.own).length;
  mn.innerHTML = `<div class="chips sc">${PRICE_CATS.map(([k, t]) => chip('pcat', k, t, priceTab === k)).join('')}</div>${own < S.prices.length ? `<div class="note">${own ? `Своих цен ${own}. ` : ''}${own ? 'Остальные' : 'Это'} образец: открытые прайсы Астаны и satu.kz, декабрь 2026${land.id === 'KZ' ? '' : `, пересчитано по курсу 1 ${S.settings.cur} = ${num(landRate)} ₸`}. Впишите свои: сметы пересчитаются сразу.</div>` : ''}
  ${priceTab === 'panel' ? `<div class="col" style="gap:6px"><span class="sm b">Марка автоматов и УЗО</span><div class="chips sc">${[['', 'Любая'], ...Object.entries(BRANDS).map(([k, [t]]) => [k, t])].map(([k, t]) => chip('pbr', k, t, priceBrand === k)).join('')}</div></div>` : ''}
  <div class="card menu">${S.prices.filter(x => x.cat === priceTab && (x.brand ? x.brand === priceBrand : !(priceBrand && BRANDED.includes(x.id)))).map(x => `<label class="ln"><span class="f1"><span style="font-weight:600">${esc(x.t)}${x.brand ? ', ' + BRANDS[x.brand][0] : ''}</span><br><span class="sm">за ${x.u}${x.own ? ' · ваша цена' : ''}</span></span><input class="in n num" style="width:104px;flex:none" inputmode="decimal" data-i="price" data-k="${esc(x.id)}" value="${numTxt(x.p)}" aria-label="${esc(x.t)}, цена"></label>`).join('')}</div>
  <button class="btn" data-a="pAll">Поднять или снизить все цены раздела</button>${own ? `<button class="btn r" data-a="pReset">Вернуть цены из образца</button>` : ''}`;
};
Object.assign(A, {
  pcat: b => { priceTab = b.dataset.k; render(); }, pbr: b => { priceBrand = b.dataset.k; const x = $$('.chips.sc')[1].scrollLeft; render(); $$('.chips.sc')[1].scrollLeft = x; },
  pAll: () => sheet(`${shHead('Изменить цены раздела', PRICE_CATS.find(x => x[0] === priceTab)[1])}<label class="fld">На сколько процентов<input class="in" id="pK" inputmode="text" placeholder="10 или -5"></label><button class="btn p" data-s="ok">Изменить</button>`, (k, close, box) => { const v = parseNum($('#pK', box).value); if (!v || v < -90 || v > 500) return toast('Впишите проценты, например 10 или -5'); for (const x of S.prices) if (x.cat === priceTab) { x.p = coin(x.p * (1 + v / 100)); x.own = true; } pricesChanged(); close(); render(); toast('Цены изменены'); }, { open: b => $('#pK', b).focus() }),
  pReset: () => ask('Вернуть образец?', 'Ваши цены заменятся ценами из образца. Сметы пересчитаются.', 'Вернуть', () => { S.prices = mergePrices([]); pricesChanged(); render(); }, true),
});
IN.price = el => { const x = by(S.prices, el.dataset.k), v = parseNum(el.value); if (v == null || v < 0) { el.value = numTxt(x.p); return; } x.p = v; x.own = true; el.value = numTxt(v); pricesChanged(); const s = el.parentNode.querySelector('.sm'); if (s) s.textContent = `за ${x.u} · ваша цена`; };

// ---------- настройки ----------
VIEWS.settings = () => {
  const s = S.settings; hd.innerHTML = head('Настройки'); mn.innerHTML = `
  ${Host ? Host.about() : ''}<h2>Страна</h2><div class="card menu"><button class="ln tap" data-a="landEd"><span class="ic">${I.globe}</span><span class="f1"><b>${land.t}</b><br><span class="sm">${NR.short}</span></span>${I.next}</button>${land.id === 'KZ' ? '' : `<label class="ln"><span class="f1"><span style="font-weight:600">Курс для цен образца</span><br><span class="sm">Сколько тенге в 1 ${s.cur}</span></span><input class="in n" style="width:104px;flex:none" inputmode="decimal" data-i="rate" value="${numTxt(landRate)}" aria-label="Курс"></label>`}</div>${NR.loose ? `<div class="note">${NR.note}</div>` : ''}
  <h2>Для документов</h2><div class="card stack"><label class="fld">Имя мастера или компании<input class="in" data-i="st" data-k="company" value="${esc(s.company)}" placeholder="Появится в PDF"></label><label class="fld">Телефон<input class="in" type="tel" inputmode="tel" data-tel placeholder="${land.tel}" data-i="st" data-k="phone" value="${esc(s.phone)}"></label><button class="btn" data-a="reqEd">${I.sign}Реквизиты для договоров и актов</button></div>
  <h2>Оформление</h2><div class="card stack">${seg('thm', [['light', `${I.sun}Светлая`], ['dark', `${I.moon}Тёмная`], ['auto', 'Как в телефоне']], s.theme)}${seg('clr', [['blue', '<span style="width:16px;height:16px;border-radius:50%;background:#2470EE"></span>Синяя'], ['copper', '<span style="width:16px;height:16px;border-radius:50%;background:#C4622B"></span>Медная']], s.color)}${swt('hideS', 'Скрыть суммы', s.hide, 'Чтобы показать экран заказчику')}</div>
  <h2>Копия данных</h2><div class="card stack"><span class="sm">${Cloud.on() ? 'Объекты и цены хранятся на этом устройстве и в вашем аккаунте Claude: по той же ссылке они откроются и на телефоне, и на компьютере. Копию в файле тоже делайте.' : Host ? 'Объекты, цены и фото лежат на этом телефоне. Программа сама помнит последние две недели по дням. Копию в файле делайте, чтобы не потерять данные вместе с телефоном или перенести их на другой.' + (Host.tip || '') : 'Объекты и цены хранятся только на этом устройстве. Сохраняйте копию, чтобы не потерять их и перенести на другой телефон.'}${s.backup ? ` Последняя копия: ${day(s.backup)}` : ''}</span><button class="btn p" data-a="backup">Сохранить копию</button><button class="btn" data-a="restoreF">Загрузить копию</button>${Host ? '<button class="btn" data-a="dayBack">Вернуть прежний день</button>' : ''}<input type="file" id="bkF" accept=".json,application/json" hidden></div>
  <h2>Примеры</h2><div class="card stack"><span class="sm">Готовая квартира и дом, чтобы посмотреть, как всё считается.</span><button class="btn" data-a="demos">Вернуть примеры</button></div>
  <p class="demo">Электрик, версия ${VER.name}. Страна: ${land.t}, нормы: ${NR.short}. Перед монтажом проверяйте их сами.</p>`;
  $('#bkF').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d || !Array.isArray(d.projects)) throw 0; ask('Загрузить копию?', `В копии ${cnt(d.projects.length, 'объект', 'объекта', 'объектов')}. Объекты с этого устройства останутся, одинаковые заменятся теми, что новее.`, 'Загрузить', () => { const old = S.projects; load({ ...d, settings: { ...S.settings, ...ownLook(d.settings) } }); for (const p of old) { const q = by(S.projects, p.id); if (!q) S.projects.push(p); else if (p.updated > q.updated) S.projects[S.projects.indexOf(q)] = p; } S.settings.demo = true; for (const q of S.projects) if (S.gone[q.id]) { delete S.gone[q.id]; touch(q); } Calc.memo.clear(); pricesChanged(); save(); stack = []; tab = 'obj'; render(); toast('Копия загружена'); if (d.pics && typeof d.pics === 'object') Pics.unpack(d.pics); }); } catch (_) { toast('Это не похоже на копию «Электрика»'); } e.target.value = ''; });
};
Object.assign(A, {
  thm: b => { S.settings.theme = b.dataset.k; save(); render(); }, clr: b => { S.settings.color = b.dataset.k; save(); render(); }, restoreF: () => $('#bkF').click(),
  backup: () => {
    const n = sum(S.projects, p => p.photos.length), go_ = async pics => { S.settings.backup = Date.now(); if (pics) toast('Собираю снимки'); const d = pics ? { ...S, pics: await Pics.pack() } : S; if (await saveFile(`elektrik-${stamp()}.json`, new Blob([JSON.stringify(d)], { type: 'application/json' }), 'Копия сохранена')) { save(); render(); } };
    if (!n) return go_(false); sheet(`${shHead('Копия данных', `В объектах ${cnt(n, 'снимок', 'снимка', 'снимков')} проводки.`)}<button class="btn p" data-s="yes">С фото, около ${nf0.format(Math.max(1, n * .6))} МБ</button><button class="btn" data-s="no">Без фото</button>`, (k, close) => { close(); go_(k === 'yes'); });
  },
  /** Приложение само откладывает конец каждого дня: можно вернуться, если что-то стёрли или испортили. */
  dayBack: () => {
    const L = Host.days(), t = d => new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + (d.length > 10 ? `, ${d.slice(11, 13)}:${d.slice(13)}, перед возвратом` : '');
    if (!L.length) return sheet(`${shHead('Вернуть прежний день')}<p class="sm">Прежних дней пока нет. Первый появится завтра, дальше программа помнит последние две недели.</p><button class="btn p" data-s="x">Понятно</button>`);
    sheet(`${shHead('Вернуть прежний день', 'Объекты и цены станут такими, какими были в конце этого дня.')}${L.map(d => `<button class="btn" data-s="${d}">${t(d)}</button>`).join('')}`, async (k, close) => {
      close(); let d = null; try { d = JSON.parse(await Host.day(k)); if (!Array.isArray(d.projects)) throw 0; } catch (e) { return toast('Этот день не читается, выберите другой'); }
      ask(`Вернуть ${t(k)}?`, `В записи того дня ${cnt(d.projects.length, 'объект', 'объекта', 'объектов')}. То, что есть сейчас, тоже останется в списке: к нему можно будет вернуться.`, 'Вернуть', () => { save(); Host.keepDay(); load(d); Calc.memo.clear(); pricesChanged(); save(); stack = []; tab = 'obj'; render(); toast('Готово'); });
    });
  },
  upCheck: () => Host.check(), upHome: () => Host.guide(true), upWeb: () => Host.fresh(), upApp: () => Host.install(), upNews: () => Host.news('Что нового'),
  demos: () => { for (const d of [Demo.house(), Demo.flat()]) { d.updated = Date.now(); delete S.gone[d.id]; const i = S.projects.findIndex(x => x.id === d.id); if (i < 0) S.projects.push(d); else S.projects[i] = d; Calc.memo.delete(d.id); } save(); stack = []; tab = 'obj'; folder = 'wait'; render(); toast('Примеры на месте'); },
});
/** Выбор страны: нормы, деньги и вид телефона меняются сразу во всей программе. */
function landSheet(first) {
  let id = land.id; const own = S.prices.some(x => x.own) || S.projects.some(p => !p.demo && (p.pays.length || p.est.extra.length || Object.keys(p.est.p).length || p.stages.some(q => q.by === 'sum')));
  const body = () => { const c = COUNTRY[id], n = NORMS[id]; return `${shHead('Страна', 'От неё зависят нормы в проверках, деньги и вид номера телефона.')}<div class="chips">${Object.values(COUNTRY).map(x => `<button class="chip ${x.id === id ? 'on' : ''}" data-s="to:${x.id}" aria-pressed="${x.id === id}">${x.t}</button>`).join('')}</div>
    <div class="facts">${fact('Деньги', c.cur)}${fact('Телефон', `<span style="font-size:14px">${c.tel}</span>`)}</div><div><b>${n.short}</b><br><span class="sm">${n.note}</span></div>
    ${id === land.id ? '<button class="btn p" data-s="x">Готово</button>' : own ? `<div class="note">У вас есть свои цены или суммы в объектах. Сейчас они в ${land.cur}, а курс такой: 1 ${c.cur} = ${num(c.rate)} ₸.</div><button class="btn p" data-s="conv">Поменять и пересчитать суммы</button><button class="btn" data-s="keep">Поменять, числа не трогать</button>` : '<button class="btn p" data-s="keep">Выбрать</button>'}`; };
  sheet(body(), (k, close, box) => { if (k.startsWith('to:')) { id = k.slice(3); const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y; return; } close(); changeLand(id, k === 'conv'); });
}
/** Сменить страну. conv — пересчитать по курсу свои цены и суммы, вписанные руками. */
function changeLand(id, conv) {
  const k0 = land.id === 'KZ' ? 1 : landRate, s = S.settings; s.country = id; s.rate = COUNTRY[id].rate; useLand(); const f = k0 / landRate, m = v => v ? nice(v * f) : v, x_ = v => coin(v * f);
  if (conv) { for (const x of S.prices) if (x.own) x.p = m(x.p); for (const p of S.projects) { for (const i in p.est.p) p.est.p[i] = m(p.est.p[i]); for (const x of p.est.extra) x.p = m(x.p); for (const y of p.pays) y.sum = x_(y.sum); for (const q of p.stages) if (q.by === 'sum') q.v = m(q.v); touch(p); } }
  S.prices = mergePrices(S.prices); Calc.memo.clear(); pricesChanged(); save(); render(); toast(`${land.t}: ${NR.short}`);
}
/** Поле телефона: номер встаёт в вид страны, пока его набирают. */
addEventListener('input', e => { const x = e.target; if (!x.matches?.('input[data-tel]') || e.inputType?.startsWith('delete')) return; const v = x.value, at = x.selectionStart; if (at !== v.length) return; const n = telType(v); if (n !== v) x.value = n; });
A.landEd = () => landSheet();
IN.rate = el => { const v = parseNum(el.value); if (!(v > 0)) { el.value = numTxt(landRate); return; } S.settings.rate = v; useLand(); S.prices = mergePrices(S.prices); Calc.memo.clear(); pricesChanged(); save(); toast('Цены образца пересчитаны'); };
Object.assign(IN, { st: el => { S.settings[el.dataset.k] = el.dataset.k === 'phone' ? el.value = telTxt(el.value.trim()) : el.value.trim(); save(); }, hideS: el => { S.settings.hide = el.checked; save(); } });
