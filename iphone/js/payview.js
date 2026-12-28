'use strict';
// Экраны этапов и оплаты: карточка на объекте, список этапов, платёж, сообщение заказчику.

const stTxt = x => x.s.pre ? (x.left > 0 ? ['warn', x.paid ? tr`оплачен частично` : tr`ждёт оплаты`] : ['ok', tr`оплачен`]) : x.s.st === 'done' ? (x.left > 0 ? ['warn', x.paid ? tr`сделан, доплатить` : tr`сделан, ждёт оплаты`] : ['ok', tr`закрыт`]) : x.s.st === 'work' ? ['info', tr`в работе`] : x.left > 0 ? ['info', tr`не начат`] : ['ok', tr`оплачен вперёд`];
const stBy = (s, p) => ({ pct: tr`${num(s.v)} % от сметы`, work: tr`${num(s.v)} % от работы`, mat: s.v === 100 ? tr`все материалы` : tr`${num(s.v)} % от материалов`, cls: tr`работы: ${(s.cls || []).map(c => lower(CLS[c])).join(', ') || tr`не выбраны`}`, sum: tr`своя сумма`, rest: tr`всё, что осталось` }[s.by]);
const bar = (a, b) => `<span style="display:block;height:8px;border-radius:5px;background:var(--fld);overflow:hidden"><span style="display:block;height:100%;width:${b > 0 ? clamp(a / b * 100, 0, 100) : 0}%;background:var(--ok);border-radius:5px"></span></span>`;
const stNo = (x, i) => `<span class="gno" style="background:${stTxt(x)[0] === 'ok' ? 'var(--ok)' : x.s.st || x.s.pre && x.left > 0 ? 'var(--pri)' : 'var(--mut)'};color:${stTxt(x)[0] === 'ok' ? 'var(--card)' : 'var(--onpri)'}">${stTxt(x)[0] === 'ok' ? I.tick.replace('<svg', '<svg width="20" height="20"') : i + 1}</span>`;

/** Карточка оплаты на экране объекта. */
function payCard(p, e) {
  const left = e.total - e.paid, Q = stageCalc(p, e), has = Q.list.length;
  const top = `<div class="row"><span class="ic">${I.pay}</span><span class="f1"><b>${has ? tr`Этапы и оплата` : tr`Оплата`}</b><br><span class="sm">${e.paid ? tr`Получено ${money(e.paid)}` : tr`Пока ничего не получено`}</span></span><span class="r"><span class="sm">${left < 0 ? tr`Переплата` : tr`Осталось`}</span><br><b class="num">${money(Math.abs(left))}</b></span></div>`;
  if (!has) return `<div class="card stack">${top}${p.pays.map(payLn).join('')}<div class="g2"><button class="btn" data-a="payAdd">${I.plus}${tr`Платёж`}</button><button class="btn" data-a="nav" data-k="stages">${I.layers}${tr`По этапам`}</button></div></div>`;
  return `<div class="card stack">${top}${bar(e.paid, e.total)}<div class="col menu" style="gap:0;padding:0">${Q.list.map((x, i) => `<button class="ln tap" data-a="nav" data-k="stages">${stNo(x, i)}<span class="f1"><b style="font-weight:600">${esc(x.s.t)}</b><br><span class="sm">${stTxt(x)[1]}</span></span><b class="num nw">${money(x.sum)}</b></button>`).join('')}</div><button class="btn" data-a="nav" data-k="stages">${I.layers}${tr`Открыть этапы`}</button></div>`;
}
const payLn = x => `<div class="ln"><span class="f1"><b class="num">${money(x.sum)}</b><br><span class="sm">${day(x.at)}${x.way ? ', ' + ({ 'Наличные': tr`наличными`, 'На счёт': tr`на счёт` }[x.way] || esc(x.way)) : ''}${x.t ? ', ' + esc(x.t) : ''}</span></span><button class="ib red" data-a="payDel" data-k="${esc(x.id)}" aria-label="${tr`Удалить платёж`}">${I.del}</button></div>`;

VIEWS.stages = s => {
  const p = proj(s.id), e = calc(p).est, Q = stageCalc(p, e), n = Q.now;
  hd.innerHTML = head(tr`Этапы и оплата`, esc(p.name || kindT(p)), `<button class="ib" data-a="hide" aria-label="${tr`Показать или скрыть суммы`}">${S.settings.hide ? I.hid : I.eye}</button>${Q.list.length ? `<button class="ib" data-a="stSet" aria-label="${tr`Заменить этапы`}">${I.gear}</button>` : ''}`);
  if (!Q.list.length) { mn.innerHTML = `<div class="card stack"><div><b>${tr`Разбейте смету на этапы`}</b><br><span class="sm">${tr`Видно, что сделано, за что уже заплатили и сколько осталось. Этапы попадут в договор, по каждому можно сделать акт.`}</span></div></div>${stPick(p, e)}`; return; }
  mn.innerHTML = `<div class="card stack"><div class="row"><span class="f1"><span class="sm">${tr`Получено`}</span><br><b class="big num">${money(e.paid)}</b></span><span class="r"><span class="sm">${tr`из ${money(e.total)}`}</span><br><b class="num">${tr`осталось ${money(Math.max(0, e.total - e.paid))}`}</b></span></div>${bar(e.paid, e.total)}${Q.due > 0 ? `<div class="note">${tr`Сейчас к оплате`} <b class="nw">${money(Q.due)}</b>: ${Q.list.filter(x => x.left > 0 && (x.s.pre || x.s.st === 'done')).map(x => esc(lower(x.s.t))).join(', ')}.</div>` : !n ? `<span class="st ok" style="width:max-content">${I.ok}${tr`Все этапы закрыты и оплачены`}</span>` : ''}</div>
  ${Q.diff ? `<div class="note">${Q.diff > 0 ? tr`Этапы меньше сметы на ${money(Q.diff)}.` : tr`Этапы больше сметы на ${money(-Q.diff)}.`} <button class="btn s" style="margin-top:8px;width:100%" data-a="stFix">${tr`Последний этап сделать «всё, что осталось»`}</button></div>` : ''}
  ${Q.list.map((x, i) => { const [cls, t] = stTxt(x), q = x.s, done = q.todo.filter(y => y.on).length; return `<div class="card stack" id="st${i}"><div class="row">${stNo(x, i)}<span class="f1"><b>${esc(q.t)}</b><br><span class="sm">${stBy(q, p)}${q.pre ? `, ${tr`до начала работ`}` : ''}</span></span><b class="num nw" style="font-size:17px">${money(x.sum)}</b></div>
    <div class="row"><span class="st ${cls}">${t}</span>${x.paid && x.left > 0 ? `<span class="sm">${tr`получено ${money(x.paid)}`}</span>` : ''}<span class="f1"></span><button class="ib" style="margin:-8px" data-a="stEdit" data-k="${q.id}" aria-label="${tr`Изменить этап`}">${I.edit}</button></div>
    ${q.todo.length ? `<details ${!q.pre && q.st === 'work' || s.open === q.id ? 'open' : ''}><summary class="sm b" style="cursor:pointer;padding:6px 0">${tr`Что сделать: ${done} из ${q.todo.length}`}</summary>${q.todo.map((y, j) => `<button class="ln tap" data-a="stTick" data-k="${q.id}" data-j="${j}" aria-pressed="${!!y.on}">${tickBox(y.on)}<span class="f1" ${y.on ? 'style="color:var(--mut)"' : ''}>${esc(y.t)}</span></button>`).join('')}</details>` : ''}
    ${p.pays.filter(y => y.st === q.id).map(payLn).join('')}
    <div class="g2">${x.left > 0 ? `<button class="btn ${q.pre || q.st === 'done' ? 'p' : ''}" data-a="payAdd" data-k="${q.id}">${I.pay}${tr`Оплата`}</button>` : q.pre ? '' : `<button class="btn" data-a="docOpen" data-k="act:${q.id}">${I.doc}${tr`Акт`}</button>`}${q.pre ? (x.left > 0 ? `<button class="btn" data-a="stMsg" data-k="${q.id}">${I.share}${tr`Напомнить`}</button>` : '') : q.st === 'done' ? (x.left > 0 ? `<button class="btn" data-a="docOpen" data-k="act:${q.id}">${I.doc}${tr`Акт`}</button>` : `<button class="btn" data-a="stGo" data-k="${q.id}">${tr`Вернуть в работу`}</button>`) : `<button class="btn ${q.st === 'work' ? 'p' : ''}" data-a="stGo" data-k="${q.id}">${q.st === 'work' ? I.tick + tr`Сделано` : tr`Начать этап`}</button>`}</div></div>`; }).join('')}
  ${p.pays.some(y => !Q.list.some(x => x.s.id === y.st)) ? `<h2>${tr`Платежи без этапа`}</h2><div class="card">${p.pays.filter(y => !Q.list.some(x => x.s.id === y.st)).map(payLn).join('')}</div>` : ''}
  <button class="btn" data-a="stAdd">${I.plus}${tr`Добавить этап`}</button>
  <p class="demo">${tr`Суммы считаются от сметы и меняются вместе с ней${Q.list.some(x => x.s.by === 'rest') && e.total > 1e5 ? `, ${tr`они округлены до тысячи`}` : ''}. Чтобы сумма не менялась, поставьте у этапа «своя сумма».`}</p>`;
};
const tickBox = on => `<span style="width:26px;height:26px;border-radius:9px;flex:none;display:grid;place-items:center;${on ? 'background:var(--ok);color:var(--card)' : 'box-shadow:inset 0 0 0 2px var(--line)'}">${on ? I.tick.replace('<svg', '<svg width="18" height="18"') : ''}</span>`;
/** Готовые наборы этапов с суммами этого объекта. */
const stPick = (p, e) => Object.entries(STAGES).filter(([k]) => k !== 'mat' || p.est.mat).map(([k, [t, d]]) => { const q = stageCalc({ ...p, stages: makeStages(k), pays: [] }, e).list; return `<button class="card tap stack" data-a="stPreset" data-s="set:${k}" data-k="${k}"><div><b>${t}</b><br><span class="sm">${d}</span></div><div class="col" style="gap:4px">${q.map(x => `<span class="row"><span class="f1 sm" style="color:var(--ink)">${x.s.t}</span><b class="num nw">${money(x.sum)}</b></span>`).join('')}</div></button>`; }).join('');
const stageOf = id => by(cp().stages, id);
/** Текст заказчику: этап готов или нужен аванс. */
function stageText(p, x) { const n = p.client.name && !p.demo ? ', ' + p.client.name.split(' ')[0] : '', sum_ = sumTxt(x.left); return x.s.pre ? tr`Здравствуйте${n}! Чтобы начать работы, нужна оплата «${x.s.t}»: ${sum_}. После неё закупаю материалы и выхожу на объект.` : tr`Здравствуйте${n}! Этап «${x.s.t}» готов, можно принимать работу. К оплате ${sum_}.`; }
function sendText(p, t) {
  const ph = telFull(p.client.phone);
  sheet(`${shHead(tr`Сообщение заказчику`, ph ? tr`Откроется WhatsApp, отправите сами.` : tr`Телефона заказчика нет: скопируйте текст.`)}<textarea class="in" id="mT" style="min-height:130px">${esc(t)}</textarea>${ph ? `<button class="btn p" data-s="wa">${tr`Открыть WhatsApp`}</button>` : ''}<button class="btn ${ph ? '' : 'p'}" data-s="copy">${I.copy}${tr`Скопировать`}</button>`, (k, close, box) => { const v = $('#mT', box).value; close(); if (k === 'copy') return copyText(v); openLink(`https://wa.me/${ph}?text=${encodeURIComponent(v)}`); });
}
const keepY = f => { const y = scrollY; f(); render(); scrollTo(0, y); };
Object.assign(A, {
  stPreset: b => { const p = cp(); p.stages = makeStages(b.dataset.k); touch(p); render(); scrollTo(0, 0); toast(tr`Этапы готовы`); },
  stSet: () => { const p = cp(), e = calc(p).est; sheet(`${shHead(tr`Заменить этапы`, tr`Отметки и названия пропадут, платежи останутся.`)}${stPick(p, e).replaceAll('class="card tap stack"', 'class="tap stack" style="background:var(--fld);border-radius:16px;padding:12px 14px"').replaceAll('data-a="stPreset"', '')}<button class="btn r" data-s="none">${I.del}${tr`Убрать этапы`}</button>`, (k, close) => { close(); p.stages = k === 'none' ? [] : makeStages(k.slice(4)); touch(p); render(); scrollTo(0, 0); }); },
  stFix: () => keepY(() => { const p = cp(), L = p.stages; L.forEach((s, i) => { if (i < L.length - 1 && s.by === 'rest') s.by = 'sum'; }); L[L.length - 1].by = 'rest'; touch(p); }),
  stTick: b => { const q = stageOf(b.dataset.k), y = q.todo[b.dataset.j]; y.on = !y.on; cur().open = q.id; keepY(() => { if (y.on && !q.st && !q.pre) q.st = 'work'; touch(cp()); }); },
  stGo: b => {
    const p = cp(), q = stageOf(b.dataset.k), set = v => keepY(() => { q.st = v; if (v === 'done') q.at = Date.now(); if (v === 'work' && p.status === 'wait') p.status = folder = 'work'; touch(p); });
    if (q.st === 'done') return set('work'); if (!q.st) return set('work');
    const miss = q.todo.filter(y => !y.on), fin = () => { set('done'); const x = stageCalc(p, calc(p).est).list.find(x => x.s === q); if (x.left > 0) sheet(`${shHead(tr`Этап сделан`, tr`«${esc(q.t)}»: к оплате ${money(x.left)}`)}<button class="btn p" data-s="msg">${I.share}${tr`Написать заказчику`}</button><button class="btn" data-s="act">${I.doc}${tr`Акт по этапу`}</button><button class="btn" data-s="pay">${I.pay}${tr`Записать оплату`}</button>`, (k, close) => { close(); if (k === 'msg') sendText(p, stageText(p, x)); if (k === 'act') go({ t: 'doc', id: p.id, k: 'act:' + q.id }); if (k === 'pay') A.payAdd({ dataset: { k: q.id } }); }); };
    if (miss.length) ask(tr`Закрыть этап?`, tr`Не отмечено: ${miss.map(y => esc(lower(y.t))).join('; ')}.`, tr`Всё сделано`, () => { q.todo.forEach(y => { y.on = true; }); fin(); }); else fin();
  },
  stMsg: b => { const p = cp(), x = stageCalc(p, calc(p).est).list.find(x => x.s.id === b.dataset.k); sendText(p, stageText(p, x)); },
  stAdd: () => { const p = cp(), L = p.stages, q = { id: uid(), t: tr`Этап ${L.length + 1}`, by: 'sum', v: 0, cls: [], pre: false, st: '', todo: [] }; const r = L.findIndex(s => s.by === 'rest'); if (r >= 0 && r === L.length - 1) L.splice(r, 0, q); else L.push(q); touch(p); render(); stageSheet(p, q); },
  stEdit: b => stageSheet(cp(), stageOf(b.dataset.k)),
  payDel: b => ask(tr`Удалить платёж?`, tr`Запись исчезнет из объекта.`, tr`Удалить`, () => { const p = cp(); p.pays = p.pays.filter(x => x.id !== b.dataset.k); keepY(() => touch(p)); }, true),
  /** Записать платёж; k — этап, за который платят. */
  payAdd: b => {
    const p = cp(), e = calc(p).est, Q = stageCalc(p, e), L = Q.list, at = L.find(x => x.s.id === b?.dataset?.k) || Q.now, f = { st: at ? at.s.id : '', way: S.settings.way || tr`Наличные`, at: stamp() }, left = () => { const x = L.find(x => x.s.id === f.st); return x ? x.left : Math.max(0, e.total - e.paid); };
    const body = () => `${shHead(tr`Платёж`, tr`Осталось получить ${money(Math.max(0, e.total - e.paid))}`)}${L.length ? `<div class="col" style="gap:6px"><span class="sm b">${tr`За какой этап`}</span><div class="chips">${L.map(x => `<button class="chip ${f.st === x.s.id ? 'on' : ''}" data-s="st" data-k="${x.s.id}">${esc(x.s.t)}</button>`).join('')}<button class="chip ${f.st ? '' : 'on'}" data-s="st" data-k="">${tr`Без этапа`}</button></div></div>` : ''}
      <div class="g2"><label class="fld">${tr`Сумма, ${S.settings.cur}`}<input class="in n" id="yS" inputmode="decimal" value="${f.sum ?? (L.length && left() > 0 ? numTxt(left()) : '')}"></label><label class="fld">${tr`Дата`}<input class="in" type="date" id="yD" value="${f.at}"></label></div>
      <div class="col" style="gap:6px"><span class="sm b">${tr`Как заплатили`}</span><div class="chips">${[tr`Наличные`, 'Kaspi', tr`На счёт`].map(k => `<button class="chip ${f.way === k ? 'on' : ''}" data-s="way" data-k="${k}">${k}</button>`).join('')}</div></div>
      <label class="fld">${tr`Заметка`}<input class="in" id="yT" value="${esc(f.t || '')}" placeholder="${tr`Необязательно`}"></label><button class="btn p" data-s="ok">${tr`Записать`}</button>`;
    sheet(body(), (k, close, box, b) => {
      const v = parseNum($('#yS', box).value); f.t = $('#yT', box).value; f.at = $('#yD', box).value || f.at;
      if (k === 'ok') { if (!v || v < 0) return toast(tr`Впишите сумму`); S.settings.way = f.way; const d = new Date(f.at + 'T12:00'); p.pays.push({ id: uid(), sum: v, t: f.t.trim(), way: f.way, st: f.st || undefined, at: isNaN(d) || f.at === stamp() ? Date.now() : +d }); keepY(() => touch(p)); close(); return toast(tr`Платёж записан`); }
      if (k === 'st') { f.st = b.dataset.k; delete f.sum; } if (k === 'way') { f.way = b.dataset.k; f.sum = $('#yS', box).value; } box.innerHTML = body();
    }, L.length ? {} : { open: b => $('#yS', b).focus() });
  },
});
/** Изменить этап: название, как считать сумму, какие работы, список дел. */
function stageSheet(p, q) {
  const upd = () => keepY(() => touch(p)), i = () => p.stages.indexOf(q);
  const body = () => `${shHead(tr`Этап`)}<label class="fld">${tr`Название`}<input class="in" data-n="t" value="${esc(q.t)}"></label>
    <div class="col" style="gap:6px"><span class="sm b">${tr`Как считать сумму`}</span><div class="chips">${[['pct', tr`% от сметы`], ['work', tr`% от работы`], ...(p.est.mat ? [['mat', tr`% от материалов`]] : []), ['cls', tr`По видам работ`], ['sum', tr`Своя сумма`], ['rest', tr`Всё, что осталось`]].map(([k, t]) => `<button class="chip ${q.by === k ? 'on' : ''}" data-s="by" data-k="${k}">${t}</button>`).join('')}</div></div>
    ${['pct', 'work', 'mat', 'sum'].includes(q.by) ? `<label class="fld">${q.by === 'sum' ? tr`Сумма, ${S.settings.cur}` : tr`Процентов`}<input class="in n" data-n="v" inputmode="decimal" value="${numTxt(q.v)}"></label>` : ''}
    <div class="col" style="gap:6px"><span class="sm b">${tr`Какие работы сюда входят`}</span><div class="chips">${Object.entries(CLS).map(([k, t]) => `<button class="chip ${q.cls.includes(k) ? 'on' : ''}" data-s="cls" data-k="${k}">${t}</button>`).join('')}</div><span class="sm">${tr`Они попадут в акт по этому этапу.`}</span></div>
    <label class="swt"><span class="f1">${tr`Платят до начала работ`}</span><input type="checkbox" role="switch" data-n="pre" ${q.pre ? 'checked' : ''}></label>
    <label class="fld">${tr`Что сделать, каждое с новой строки`}<textarea class="in" data-n="todo" style="min-height:120px">${esc(q.todo.map(y => y.t).join('\n'))}</textarea></label>
    <button class="btn p" data-s="ok">${tr`Готово`}</button><div class="g2"><button class="btn" data-s="up" ${i() > 0 ? '' : 'disabled'}>${tr`Раньше`}</button><button class="btn r" data-s="del">${I.del}${tr`Удалить`}</button></div>`;
  const m = sheet(body(), (k, close, box, b) => {
    if (k === 'ok') return close(); if (k === 'del') { close(); p.stages = p.stages.filter(x => x !== q); return upd(); }
    if (k === 'by') { q.by = b.dataset.k; if (q.by === 'rest') p.stages.forEach(x => { if (x !== q && x.by === 'rest') { x.by = 'sum'; x.v = (stageCalc(p, calc(p).est).list.find(y => y.s === x) || {}).sum || 0; } }); if (['pct', 'work', 'mat'].includes(q.by) && !(q.v > 0 && q.v <= 100)) q.v = q.by === 'mat' ? 100 : 30; }
    if (k === 'cls') q.cls = q.cls.includes(b.dataset.k) ? q.cls.filter(x => x !== b.dataset.k) : [...q.cls, b.dataset.k];
    if (k === 'up') { const j = i(); p.stages.splice(j, 1); p.stages.splice(j - 1, 0, q); } upd(); const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y;
  });
  m.addEventListener('change', e => { const n = e.target.dataset.n, v = e.target.value; if (!n) return; if (n === 't') q.t = v.trim() || q.t; if (n === 'v') q.v = Math.max(0, parseNum(v) || 0); if (n === 'pre') q.pre = e.target.checked; if (n === 'todo') q.todo = v.split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ t, on: !!(q.todo.find(y => y.t === t) || {}).on })); upd(); });
}
