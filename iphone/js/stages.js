'use strict';
// Этапы работ: готовые наборы, сколько стоит каждый этап и что по нему уже оплачено. Экраны — в payview.js.

// Виды работ: по ним этап знает, какие строки сметы в него входят
const CLS = { rough: tr`Черновые`, panel: tr`Щит`, finish: tr`Чистовые` };
const ROUGH = /^(w_box_|w_chase_|w_hole|w_cable|w_jbox|c_|m_g\d|m_clip|m_skob|m_box|m_jbox|m_wago|m_gips)/, BOARD = /^(w_panel|w_br\d|w_rcd|w_relay|w_ctl|w_meter|w_lowp|b_|r_|d_|k_|x_)/;
/** Вид строки сметы. Свои строки мастера различаем по названию. */
const clsOf = x => x.c === 'rough' ? 'rough' : x.c === 'finish' ? (BOARD.test(x.id) ? 'panel' : 'finish') : x.extra ? (/демонт|дэмант|штраб|штроб|кабел|кабэл|развод|развяд|чарн|черн|разметк|гофр|бөлшект|demont|shtrob|kabel|gofr|sökül|ştrob|qofr|ապամոնտաժ|ակոս|մալուխ|գոֆր/i.test(x.t) ? 'rough' : /щит|шчыт|аўтамат|пза|лічыльн|автомат|узо|счётчик|счетчик|қалқан|калкан|есептегіш|эсептегич|shchit|avtomat|uzo|hisoblagich|lövhə|sayğac|վահանակ|ավտոմատ|ՊԱՍ|հաշվիչ/i.test(x.t) ? 'panel' : 'finish') : ROUGH.test(x.id) ? 'rough' : BOARD.test(x.id) ? 'panel' : 'finish';

// Два этапа монтажа, как их считает мастер: щит собирают в чистовом
const TWO = { rough: tr`Черновой монтаж`, finish: tr`Чистовой монтаж` };
/** Этап строки сметы: черновой или чистовой. */
const twoOf = x => clsOf(x) === 'rough' ? 'rough' : 'finish';
/** Строки по этапам: [ключ, название, строки]; пустые этапы не показываем. */
const twoList = l => Object.entries(TWO).map(([k, t]) => [k, t, l.filter(x => twoOf(x) === k)]).filter(x => x[2].length);
/** Сколько стоит каждый этап: работа со скидкой и материалы, если они в смете. Вместе ровно столько, сколько вся смета. */
function twoSum(p, e) { const r = coin(clsSum(p, e, 'rough')); return { rough: r, finish: coin(e.total - r) }; }

const TODO = {
  start: [tr`Точки и смета согласованы`, tr`Договор подписан`], buy: [tr`Кабель и подрозетники куплены`, tr`Щит и автоматы куплены`],
  rough: [tr`Штробы и подрозетники готовы`, tr`Кабель проложен и подписан`, tr`Проводка сфотографирована`, tr`Линии прозвонены`, tr`Акт скрытых работ подписан`],
  panel: [tr`Щит собран, группы подписаны`, tr`Нули разведены по своим УЗО`, tr`Каждое УЗО проверено кнопкой «Т»`],
  finish: [tr`Розетки и выключатели стоят ровно`, tr`Светильники и техника подключены`, tr`Всё проверено под нагрузкой`, tr`Гарантия и фото переданы заказчику`],
};
// by: pct — % от сметы, work — % от работ, mat — % от материалов, cls — по своим работам, sum — сумма, rest — всё, что осталось; pre — платят до начала
const STAGES = {
  cls: [tr`По видам работ`, tr`Каждый этап стоит столько, сколько работы и материалов в нём`, [[tr`Черновые работы`, 'cls', 0, ['rough'], ['rough']], [tr`Сборка щита`, 'cls', 0, ['panel'], ['panel']], [tr`Чистовые работы`, 'rest', 0, ['finish'], ['finish']]]],
  p343: [tr`Аванс 30 %, потом 40 и 30`, tr`Самый частый порядок у частных мастеров`, [[tr`Аванс`, 'pct', 30, [], ['start', 'buy'], 1], [tr`Черновые работы`, 'pct', 40, ['rough'], ['rough']], [tr`Щит и чистовые работы`, 'rest', 0, ['panel', 'finish'], ['panel', 'finish']]]],
  mat: [tr`Сначала материалы`, tr`Заказчик оплачивает материалы, потом работу по этапам`, [[tr`Материалы`, 'mat', 100, [], ['start', 'buy'], 1], [tr`Черновые работы`, 'work', 50, ['rough'], ['rough']], [tr`Щит и чистовые работы`, 'rest', 0, ['panel', 'finish'], ['panel', 'finish']]]],
  no: [tr`Без аванса`, tr`Оплата только за сделанное`, [[tr`Черновые работы`, 'pct', 60, ['rough'], ['rough']], [tr`Щит и чистовые работы`, 'rest', 0, ['panel', 'finish'], ['panel', 'finish']]]],
  half: [tr`Половина сразу, половина в конце`, tr`Для небольших объектов`, [[tr`Аванс`, 'pct', 50, [], ['start', 'buy'], 1], [tr`После сдачи`, 'rest', 0, ['rough', 'panel', 'finish'], ['rough', 'panel', 'finish']]]],
};
const makeStages = k => STAGES[k][2].map(([t, by, v, cls, todo, pre]) => ({ id: uid(), t, by, v, cls: cls.slice(), pre: !!pre, st: '', todo: todo.flatMap(x => TODO[x]).map(t => ({ t, on: false })) }));

/** Сколько стоит вид работ: работа со скидкой и материалы, если они в смете. */
function clsSum(p, e, c) { const k = e.sw ? (e.sw - e.disc) / e.sw : 1; return sum(e.work.filter(x => clsOf(x) === c), x => x.s) * k + (p.est.mat ? sum(e.mat.filter(x => clsOf(x) === c), x => x.s) : 0); }
/** Суммы этапов и что по ним оплачено. list — этапы по порядку, diff — сколько сметы не попало в этапы. */
function stageCalc(p, e) {
  const L = p.stages || [], wk = e.sw - e.disc, hasRest = L.some(s => s.by === 'rest'), step = hasRest && e.total > 1e5 ? 1000 : 1, r = v => hasRest ? Math.round(v / step) * step : coin(v); // ровные суммы, остаток собирает последний этап
  const val = s => s.by === 'pct' ? r(e.total * s.v / 100) : s.by === 'work' ? r(wk * s.v / 100) : s.by === 'mat' ? r((p.est.mat ? e.sm : 0) * s.v / 100) : s.by === 'cls' ? r(sum(s.cls || [], c => clsSum(p, e, c))) : s.by === 'sum' ? coin(s.v || 0) : 0;
  const R = L.map(s => ({ s, sum: val(s), paid: 0 })), rest = R.filter(x => x.s.by === 'rest'), used = sum(R, x => x.sum); let left = coin(Math.max(0, e.total - used));
  rest.forEach((x, i) => { x.sum = i === rest.length - 1 ? left : Math.round(left / (rest.length - i)); left = coin(left - x.sum); });
  let free = 0; for (const y of p.pays) { const x = R.find(q => q.s.id === y.st); if (x) x.paid += y.sum; else free += y.sum; }
  for (const x of R) if (x.paid > x.sum) { free += x.paid - x.sum; x.paid = x.sum; } // лишнее и платежи без этапа закрывают этапы по порядку
  for (const x of R) { const a = Math.min(free, x.sum - x.paid); if (a > 0) { x.paid += a; free -= a; } x.paid = coin(x.paid); x.left = coin(x.sum - x.paid); }
  const due = R.filter(x => x.left > 0 && (x.s.pre || x.s.st === 'done'));
  return { list: R, diff: coin(e.total - sum(R, x => x.sum)), now: R.find(x => x.left > 0 || x.s.st !== 'done' && !x.s.pre) || null, due: sum(due, x => x.left), extra: free };
}
