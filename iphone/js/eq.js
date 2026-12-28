'use strict';
// Уравнивание потенциалов: коробки КУП в ванных и главная шина дома. Что присоединено, каким проводом, сколько метров.

VIEWS.eq = s => {
  const p = proj(s.id); Ed.load(p); const c = calc(p), rooms = Eq.rooms(p), many = p.floors.length > 1, M = Eq.main(p); hd.innerHTML = head('Уравнивание потенциалов', esc(p.name || kindT(p)));
  // список присоединений: слева зелёная шина, от неё отводы к тому, что включено
  const row = (x, name, on, len, id) => `<div class="eqr ${on ? 'on' : ''}"><i></i><span class="f1">${name}</span>${on ? `<input class="in n" inputmode="decimal" data-i="eqLen" data-id="${id}" data-k="${x}" value="${numTxt(len)}" aria-label="${esc(name)}: длина провода, м"><span class="sm">м</span>` : ''}<input type="checkbox" role="switch" data-i="eqOn" data-id="${id}" data-k="${x}" ${on ? 'checked' : ''} aria-label="${esc(name)}"></div>`;
  const bath = r => {
    const e = c.w.eq.find(e => e.pt.room === r.id), t = p.pts.find(t => t.type === 'kup' && t.room === r.id), name = esc(r.t) + (many ? `, ${esc(lower((by(p.floors, r.f) || {}).t || ''))}` : ''); if (!t) return `<div class="card stack"><div class="iss warn">${I.warn}<div class="f1"><b>${name}: коробки нет</b><div class="sm" style="margin-top:2px">Программа поставит её низко на стене, подальше от воды.</div></div></div><button class="btn p" data-a="eqPut" data-k="${r.id}">Поставить коробку</button></div>`;
    const it = Eq.items(p, t), n = it.filter(x => x.on).length; return `<div class="card stack"><div class="row"><span class="ic">${I.g_kup}</span><span class="f1"><b>${name}</b><br><span class="sm">${n ? `Присоединено: ${n}` : 'Ничего не присоединено'}</span></span><button class="btn s" data-a="eqPlan" data-k="${t.id}">На плане</button></div>
    <div class="eqb"><div class="eqr top"><i></i><span class="f1"><b>${c.w.panel ? 'К щиту, на шину PE' : 'К щиту: щита на плане ещё нет'}</b><br><span class="sm">Медный провод ${num(Eq.up)} мм²${e && e.len ? `, ${num(rnd(e.len, 0.1))} м` : ''}</span></span></div>${it.map(x => row(x.k, x.t, x.on, x.len, t.id)).join('')}</div><span class="sm">От коробки к каждому месту идёт свой провод: медь ${num(Eq.s)} мм², жёлто-зелёный. На трубы ставят хомуты.</span></div>`;
  };
  mn.innerHTML = `<div class="card stack"><b>Зачем это нужно</b><span class="sm">Ванну, трубы и контакты PE розеток соединяют проводом. Тогда при пробое между краном и ванной не появится опасное напряжение.${ref('eq') ? ` <span class="src">${ref('eq')}</span>` : ''}</span></div>
  <h2>Ванные <span class="cnt">${rooms.length}</span></h2>${rooms.length ? rooms.map(bath).join('') : `<div class="card empty"><b>На плане нет ванной</b><span class="sm">Начертите ванную, и программа предложит поставить коробку.</span></div>`}
  <h2>Главная шина ${p.kind === 'house' ? 'дома' : 'на вводе'}</h2><div class="card stack">${swt('eqMain', 'Считать главную шину', M.on, p.kind === 'house' ? 'К ней сходятся заземление, трубы на вводе и PEN или PE кабеля' : 'В квартирном доме она уже стоит на вводе, её делает не квартирный электрик')}
  ${M.on ? `<div class="eqb"><div class="eqr on"><i></i><span class="f1">Заземлитель<br><span class="sm">Медь ${num(M.pen)} мм²</span></span><input class="in n" inputmode="decimal" data-i="eqMLen" data-k="ground" value="${numTxt(M.ground.len)}" aria-label="Заземлитель: длина провода, м"><span class="sm">м</span></div>${M.items.map(x => row(x.k, x.t, x.on, x.len, 'main')).join('')}</div><span class="sm">К трубам: медь ${num(M.s)} мм². Это половина сечения ввода, но не меньше 6 мм².</span>` : ''}</div>
  ${c.w.eq.length || M.on ? `<h2>В смете</h2><div class="card menu">${[...c.est.work, ...c.est.mat].filter(x => /^(w_kup|w_eq|w_gzsh|m_kup|m_clamp|m_lug|m_gzsh|c_1x\d+)$/.test(x.id)).map(x => `<div class="ln"><span class="f1">${esc(x.t)}<br><span class="sm num">${num(x.q)} ${x.u} × ${money(x.p)}</span></span><b class="num nw">${money(x.s)}</b></div>`).join('')}</div>` : ''}
  <p class="demo">Металлические трубы присоединяют, а пластиковые не нужно: снимите их здесь. Если в доме старая проводка без PE, коробку подключать не к чему: сначала нужен отдельный защитный проводник от щита дома.</p>`;
};
const eqSave = p => { Ed.save(); touch(p); const y = scrollY; render(); scrollTo(0, y); };
Object.assign(A, {
  eqPut: b => { const p = cp(), r = by(p.rooms, b.dataset.k); Auto.kup(p, r); eqSave(p); toast('Коробка поставлена'); },
  eqPlan: b => go({ t: 'plan', id: cp().id, sel: { pt: b.dataset.k } }),
});
Object.assign(IN, {
  eqOn: el => { const p = cp(), k = el.dataset.k; if (el.dataset.id === 'main') (p.set.eqm = p.set.eqm || {})[k] = el.checked; else { const t = by(p.pts, el.dataset.id); (t.eq = t.eq || {})[k] = el.checked ? 1 : 0; } eqSave(p); },
  eqLen: el => { const p = cp(), v = parseNum(el.value), k = el.dataset.k; if (v > 0) { if (el.dataset.id === 'main') (p.set.eqm = p.set.eqm || {})['l_' + k] = Math.min(v, 200); else { const t = by(p.pts, el.dataset.id); (t.eqL = t.eqL || {})[k] = Math.min(v, 200); } } eqSave(p); },
  eqMLen: el => { const p = cp(), v = parseNum(el.value); if (v > 0) (p.set.eqm = p.set.eqm || {}).l_ground = Math.min(v, 200); eqSave(p); },
  eqMain: el => { const p = cp(); (p.set.eqm = p.set.eqm || {}).on = el.checked; eqSave(p); },
});
