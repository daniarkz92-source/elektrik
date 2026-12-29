'use strict';
// Уравнивание потенциалов: коробки КУП в ванных и главная шина дома. Что присоединено, каким проводом, сколько метров.

/** Строки сметы, которые относятся к уравниванию. */
const eqLine = x => x.eq || /^(w_kup|w_eq|w_gzsh|m_kup|m_clamp|m_lug|m_gzsh|c_1x[\d.]+)$/.test(x.id);
VIEWS.eq = s => {
  const p = proj(s.id); Ed.load(p); const c = calc(p), rooms = Eq.rooms(p), many = p.floors.length > 1, M = Eq.main(p); hd.innerHTML = head(tr`Уравнивание потенциалов`, esc(p.name || kindT(p)));
  // список присоединений: слева зелёная шина, от неё отводы к тому, что включено
  const row = (x, name, on, len, id, sec, n = 1) => `<div class="eqr ${on ? 'on' : ''}"><i></i><button class="eqn f1" data-a="eqEd" data-id="${id}" data-k="${x}">${esc(name)}<br><span class="sm">${n > 1 ? cnt(n, tr`провод`, 'провода', 'проводов') + ' ' : ''}1×${num(sec)} · <u>${tr`изменить`}</u></span></button>${on ? `<input class="in n" inputmode="decimal" data-i="eqLen" data-id="${id}" data-k="${x}" value="${numTxt(len)}" aria-label="${tr`${esc(name)}: длина провода, м`}"><span class="sm">${tr`м`}</span>` : ''}<input type="checkbox" role="switch" data-i="eqOn" data-id="${id}" data-k="${x}" ${on ? 'checked' : ''} aria-label="${esc(name)}"></div>`;
  const more = (id, n) => `<div class="g2"><button class="btn s" style="width:100%" data-a="eqEd" data-id="${id}" data-k="">${I.plus}${tr`Добавить`}</button>${n ? `<button class="btn s" style="width:100%" data-a="eqBack" data-id="${id}">${tr`Вернуть удалённые: ${n}`}</button>` : ''}</div>`;
  const bath = r => {
    const e = c.w.eq.find(e => e.pt.room === r.id), t = p.pts.find(t => t.type === 'kup' && t.room === r.id), name = esc(r.t) + (many ? `, ${esc(lower((by(p.floors, r.f) || {}).t || ''))}` : ''); if (!t) return `<div class="card stack"><div class="iss warn">${I.warn}<div class="f1"><b>${tr`${name}: коробки нет`}</b><div class="sm" style="margin-top:2px">${tr`Программа поставит её низко на стене, подальше от воды.`}</div></div></div><button class="btn p" data-a="eqPut" data-k="${r.id}">${tr`Поставить коробку`}</button></div>`;
    const it = e ? e.items : Eq.items(p, t), n = it.filter(x => x.on).length; return `<div class="card stack"><div class="row"><span class="ic">${I.g_kup}</span><span class="f1"><b>${name}</b><br><span class="sm">${n ? tr`Присоединено: ${n}` : tr`Ничего не присоединено`}</span></span><button class="btn s" data-a="eqPlan" data-k="${t.id}">${tr`На плане`}</button></div>
    <div class="eqb"><div class="eqr top"><i></i><button class="eqn f1" data-a="eqEd" data-id="${t.id}" data-k="up"><b>${c.w.panel ? tr`К щиту, на шину PE` : tr`К щиту: щита на плане ещё нет`}</b><br><span class="sm">${tr`Медный провод ${num(Eq.upS(t))} мм²${e && e.len ? `, ${tr`${num(rnd(e.len, 0.1))} м`}` : ''}`} · <u>${tr`изменить`}</u></span></button></div>${it.map(x => row(x.k, x.t, x.on, x.len, t.id, x.s, x.n)).join('')}</div>${more(t.id, Object.keys(t.eqH || {}).length)}<span class="sm">${tr`От коробки к каждому месту и к каждой розетке идёт свой жёлто-зелёный провод. Длина до розеток посчитана по трассе кабеля.`} ${tr`Медь 2,5 мм² кладут в стене или в гофре, открыто берут не меньше 4 мм². На трубы ставят хомуты.`}</span></div>`;
  };
  mn.innerHTML = `<div class="card stack"><b>${tr`Зачем это нужно`}</b><span class="sm">${tr`Ванну, трубы и контакты PE розеток соединяют проводом. Тогда при пробое между краном и ванной не появится опасное напряжение.`}${ref('eq') ? ` <span class="src">${ref('eq')}</span>` : ''}</span></div>
  <h2>${tr`Ванные`} <span class="cnt">${rooms.length}</span></h2>${rooms.length ? rooms.map(bath).join('') : `<div class="card empty"><b>${tr`На плане нет ванной`}</b><span class="sm">${tr`Начертите ванную, и программа предложит поставить коробку.`}</span></div>`}
  <h2>${tr`Главная шина ${p.kind === 'house' ? tr`дома` : tr`на вводе`}`}</h2><div class="card stack">${swt('eqMain', tr`Считать главную шину`, M.on, p.kind === 'house' ? tr`К ней сходятся заземление, трубы на вводе и PEN или PE кабеля` : tr`В квартирном доме она уже стоит на вводе, её делает не квартирный электрик`)}
  ${M.on ? `<div class="eqb"><div class="eqr on"><i></i><button class="eqn f1" data-a="eqEd" data-id="main" data-k="ground">${tr`Заземлитель`}<br><span class="sm">1×${num(M.pen)} · <u>${tr`изменить`}</u></span></button><input class="in n" inputmode="decimal" data-i="eqMLen" data-k="ground" value="${numTxt(M.ground.len)}" aria-label="${tr`Заземлитель: длина провода, м`}"><span class="sm">${tr`м`}</span></div>${M.items.map(x => row(x.k, x.t, x.on, x.len, 'main', x.s)).join('')}</div>${more('main', EQM.filter(([k]) => p.set.eqm?.['h_' + k]).length)}<span class="sm">${tr`К трубам: медь ${num(M.s)} мм². Это половина сечения ввода, но не меньше 6 мм².`}</span>` : ''}</div>
  ${c.w.eq.length || M.on ? `<h2>${tr`В смете`}</h2><div class="card menu">${[...c.est.work, ...c.est.mat].filter(eqLine).map(x => `<button class="ln tap" data-a="estEd" data-k="${esc(x.id)}" ${x.off ? 'style="opacity:.5"' : ''}><span class="f1">${esc(x.t)}<br><span class="sm num">${num(x.q)} ${x.u} × ${cost(x.p)}${x.q !== x.q0 || x.p !== x.p0 ? ` · ${tr`изменено`}` : ''}</span></span><b class="num nw">${x.off ? tr`не в счёт` : money(x.s)}</b></button>`).join('')}</div><button class="btn" data-a="eqMat">${I.plus}${tr`Добавить материал`}</button><p class="sm" style="margin:0">${tr`Нажмите на строку, чтобы поменять количество и цену или убрать её из сметы.`}</p>` : ''}
  <p class="demo">${tr`Металлические трубы присоединяют, а пластиковые не нужно: снимите их здесь. Если в доме старая проводка без PE, коробку подключать не к чему: сначала нужен отдельный защитный проводник от щита дома.`}</p>`;
};
const eqSave = p => { Ed.save(); touch(p); const y = scrollY; render(); scrollTo(0, y); };
/** Где лежат правки строки: у коробки — в самой точке, у главной шины — в условиях объекта. */
const eqStore = (p, id) => {
  if (id === 'main') { const e = p.set.eqm = p.set.eqm || {}; return { own: () => e.x || (e.x = []), set: (n, k, v) => { const q = { eq: '', eqL: 'l_', eqS: 's_', eqT: 't_', eqC: 'c_', eqH: 'h_' }[n] + k; if (v == null) delete e[q]; else e[q] = v; } }; }
  const t = by(p.pts, id); return { own: () => t.eqX || (t.eqX = []), set: (n, k, v) => { const o = t[n] || (t[n] = {}); if (v == null) delete o[k]; else o[k] = v; if (!Object.keys(o).length) delete t[n]; } };
};
/** Лист одной строки: название, длина, сечение, хомут, удалить. k пустой — новая строка, up и ground — провод к щиту и заземлитель. */
function eqSheet(p, id, k) {
  const main = id === 'main', t = main ? null : by(p.pts, id), M = main && Eq.main(p), fix = k === 'up' || k === 'ground', x = k === 'up' ? { t: tr`К щиту, на шину PE`, s: Eq.upS(t) } : k === 'ground' ? { t: tr`Заземлитель`, s: M.pen, len: M.ground.len } : k ? (main ? M.items : (calc(p).w.eq.find(e => e.pt.id === id) || { items: Eq.items(p, t) }).items).find(x => x.k === k) : { t: '', s: main ? M.s : Eq.s, len: 3, clamp: false, own: true }; if (!x) return; let sec = x.s;
  sheet(`${shHead(k ? esc(x.t) : tr`Что присоединить`)}${fix ? '' : `<label class="fld">${tr`Название`}<input class="in" id="qT" value="${esc(x.t)}" placeholder="${tr`Например: стальная мойка`}"></label>`}
    ${x.len == null ? '' : `<label class="fld">${x.n > 1 ? tr`Длина всех проводов, м` : tr`Длина провода, м`}<input class="in n" id="qL" inputmode="decimal" value="${numTxt(x.len)}"></label>`}
    <div class="col" style="gap:6px"><span class="sm b">${tr`Провод ПуГВ, мм²`}</span><div class="chips">${[2.5, 4, 6, 10, 16].map(v => `<button class="chip ${v === sec ? 'on' : ''}" data-s="sec" data-k="${v}">1×${num(v)}</button>`).join('')}</div></div>
    ${fix ? '' : `<label class="swt"><span class="f1">${tr`Нужен хомут на трубу`}</span><input type="checkbox" role="switch" id="qC" ${x.clamp ? 'checked' : ''}></label>`}
    <button class="btn p" data-s="ok">${k ? tr`Готово` : tr`Добавить`}</button>${k && !fix ? `<button class="btn r" data-s="del">${I.del}${tr`Удалить строку`}</button>` : ''}`, (a, close, box, b) => {
    if (a === 'sec') { sec = +b.dataset.k; return $$('[data-s=sec]', box).forEach(y => y.classList.toggle('on', y === b)); }
    if (a !== 'ok' && a !== 'del') return close(); const st = eqStore(p, id);
    if (a === 'del') { if (x.own) { const X = st.own(); X.splice(X.findIndex(y => y.id === k), 1); for (const n of ['eq', 'eqL', 'eqS']) st.set(n, k, null); } else st.set('eqH', k, 1); close(); eqSave(p); return toast(tr`Строка удалена`); }
    const name = fix ? '' : $('#qT', box).value.trim(), len = x.len == null ? null : parseNum($('#qL', box).value), c = !fix && $('#qC', box).checked; if (!fix && !name) return toast(tr`Впишите название`); let q = k;
    if (!k) { q = 'x' + uid(); st.own().push({ id: q, t: name, c: c ? 1 : 0 }); } else if (x.own) Object.assign(by(st.own(), k), { t: name, c: c ? 1 : 0 }); else if (!fix) { if (name !== x.t) st.set('eqT', k, name); if (c !== x.clamp) st.set('eqC', k, c ? 1 : 0); }
    if (sec !== x.s || !k) st.set('eqS', q, sec); if (len > 0 && (len !== x.len || !k)) st.set('eqL', q, Math.min(len, 200)); close(); eqSave(p);
  }, k ? {} : { open: b => $('#qT', b).focus() });
}
Object.assign(A, {
  eqEd: b => eqSheet(cp(), b.dataset.id, b.dataset.k), eqMat: () => { estTab = 'mat'; A.estAdd({ dataset: { eq: 1 } }); },
  eqBack: b => { const p = cp(); if (b.dataset.id === 'main') { for (const k in p.set.eqm) if (k.startsWith('h_')) delete p.set.eqm[k]; } else delete by(p.pts, b.dataset.id).eqH; eqSave(p); },
  eqPut: b => { const p = cp(), r = by(p.rooms, b.dataset.k); Auto.kup(p, r); eqSave(p); toast(tr`Коробка поставлена`); },
  eqPlan: b => go({ t: 'plan', id: cp().id, sel: { pt: b.dataset.k } }),
});
Object.assign(IN, {
  eqOn: el => { const p = cp(), k = el.dataset.k; if (el.dataset.id === 'main') (p.set.eqm = p.set.eqm || {})[k] = el.checked; else { const t = by(p.pts, el.dataset.id); (t.eq = t.eq || {})[k] = el.checked ? 1 : 0; } eqSave(p); },
  eqLen: el => { const p = cp(), v = parseNum(el.value), k = el.dataset.k; if (v > 0) { if (el.dataset.id === 'main') (p.set.eqm = p.set.eqm || {})['l_' + k] = Math.min(v, 200); else { const t = by(p.pts, el.dataset.id); (t.eqL = t.eqL || {})[k] = Math.min(v, 200); } } eqSave(p); },
  eqMLen: el => { const p = cp(), v = parseNum(el.value); if (v > 0) (p.set.eqm = p.set.eqm || {}).l_ground = Math.min(v, 200); eqSave(p); },
  eqMain: el => { const p = cp(); (p.set.eqm = p.set.eqm || {}).on = el.checked; eqSave(p); },
});
