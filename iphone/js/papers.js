'use strict';
// Бумаги для подписи: договор, акт выполненных работ, акт скрытых работ, гарантия с памяткой.
// Каждая бумага — список строк: из него собирается и PDF, и текст, который можно вставить в Word или WhatsApp.
// Условия сверены с Гражданским кодексом РК (подряд: ст. 616–650). Это образцы, а не юридическая консультация.

const PAPERS = {
  deal: ['Договор', 'Цена, этапы, сроки, гарантия, смета и план', 'dogovor'],
  act: ['Акт выполненных работ', 'По каждому этапу и итоговый', 'akt-rabot'],
  hid: ['Акт скрытых работ', 'Кабель до штукатурки: линии, длины, фото', 'akt-skrytyh-rabot'],
  warr: ['Гарантия и памятка', 'Срок, что входит и как пользоваться проводкой', 'garantiya'],
};
Object.assign(DOCS, Object.fromEntries(Object.entries(PAPERS).map(([k, v]) => [k, [v[0], v[1]]])));
const KINDS = { man: 'Частный мастер', ip: 'ИП', too: 'ТОО' };

/** Число словами: 1 107 459 → «один миллион сто семь тысяч четыреста пятьдесят девять». */
function inWords(n) {
  n = Math.round(Math.abs(n)); if (!n) return 'ноль'; if (n >= 1e12) return nf0.format(n);
  const U = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'], T = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'], H = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'], N = [null, ['тысяча', 'тысячи', 'тысяч'], ['миллион', 'миллиона', 'миллионов'], ['миллиард', 'миллиарда', 'миллиардов']], out = [];
  for (let i = 3; i >= 0; i--) { const k = Math.floor(n / 1000 ** i) % 1000; if (!k) continue; const r = k % 100; out.push(H[Math.floor(k / 100)]); if (r < 20) out.push(i === 1 && r === 1 ? 'одна' : i === 1 && r === 2 ? 'две' : U[r]); else { const u = r % 10; out.push(T[Math.floor(r / 10)], i === 1 && u === 1 ? 'одна' : i === 1 && u === 2 ? 'две' : U[u]); } if (i) out.push(plural(k, ...N[i])); }
  return out.filter(Boolean).join(' ');
}
const dayOf = s => { const d = new Date(s + 'T12:00'); return isNaN(d) ? '' : day(d); };
const gap = (v, n = 24) => v ? String(v) : '_'.repeat(n);
const dot = s => s.endsWith('.') ? s : s + '.';
/** Дата через m месяцев минус один день: гарантия с 26 декабря 2026 на 12 месяцев — по 25 декабря 2027. */
function addMonths(s, m) { const [y, mo, d] = s.split('-').map(Number), k = mo - 1 + m, Y = y + Math.floor(k / 12), M = ((k % 12) + 12) % 12, last = new Date(Y, M + 1, 0).getDate(), t = new Date(Y, M, Math.min(d, last)); if (d <= last) t.setDate(t.getDate() - 1); const z = x => String(x).padStart(2, '0'); return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`; }

/** Данные для бумаг объекта: вписанное мастером или обычные значения. */
function paperData(p) {
  const d = p.doc || {}, r = S.settings.req || {}, cl = p.client, date = d.date || stamp(), done = (p.stages || []).filter(q => q.at).map(q => q.at), iso = t => { const x = new Date(t), z = v => String(v).padStart(2, '0'); return `${x.getFullYear()}-${z(x.getMonth() + 1)}-${z(x.getDate())}`; };
  const co = /^(тоо|ао|гу|кгу|гкп|кск|оси|жск|то )/i, me = { kind: r.kind || 'man', name: r.name || S.settings.company || '', bin: r.bin || '', addr: r.addr || '', acc: r.acc || '', who: r.who || '', phone: S.settings.phone || '' };
  return { date, no: d.no || `${date.slice(8)}/${date.slice(5, 7)}`, city: d.city || r.city || '', from: d.from || '', to: d.to || '', warr: d.warr ?? 12, pen: d.pen ?? 0.1, days: d.days ?? 3, fix: d.fix ?? 10, extra: d.extra || '', end: d.end || (done.length ? iso(Math.max(...done)) : stamp()), signed: !!d.date, me, binT: me.kind === 'too' ? 'БИН' : 'ИИН', cl: { name: p.demo ? '' : cl.name, iin: cl.iin || '', addr: cl.home || (p.demo ? '' : cl.addr) || '', phone: cl.phone, binT: co.test(cl.name || '') ? 'БИН' : 'ИИН' }, addr: p.client.addr };
}
const party = (x, t, who) => `${gap(x.name, 34)}, ${t} ${gap(x.bin ?? x.iin, 14)}${x.kind === 'too' ? `, в лице ${gap(x.who, 30)}` : ''}, далее «${who}»`;
/** Чего не хватает в бумаге: останутся строки, которые можно заполнить ручкой. */
function paperMiss(p, k) { const D = paperData(p), L = []; if (!D.me.name) L.push('ваше имя'); if (k !== 'warr' && !D.me.bin) L.push('ваш ' + D.binT); if (!D.cl.name) L.push('имя заказчика'); if (k === 'deal' && !D.cl.iin) L.push(`${D.cl.binT} заказчика`); if (!D.addr) L.push('адрес объекта'); if (k === 'deal') { if (!D.from) L.push('начало работ'); if (!D.to) L.push('окончание работ'); if (!D.city) L.push('город'); } if (!D.me.phone) L.push('ваш телефон'); return L; }

// Строки бумаги: ['h', раздел] ['p', абзац] ['li', пункт] ['t', столбцы, строки, настройки] ['kv', поле, значение] ['tick', текст] ['blank', сколько пустых строк]
// ['sum', [[название, сумма, главное]]] ['two', слева, справа] ['sign'] ['page', заголовок] ['draw', функция листа, текст вместо рисунка] ['note', мелкий текст]
const PAPER = {
  deal(p, c) {
    const D = paperData(p), e = c.est, mat = p.est.mat, Q = stageCalc(p, e).list, B = [['two', `г. ${gap(D.city, 16)}`, dayOf(D.date)]], end = n => cnt(n, 'дня', 'дней', 'дней');
    B.push(['p', `${party(D.me, D.binT, 'Исполнитель')}, и ${party(D.cl, D.cl.binT, 'Заказчик')}, заключили договор о следующем.`]);
    B.push(['h', 'Предмет договора'], ['p', `${dot(`Исполнитель выполняет электромонтажные работы на объекте: ${gap(D.addr, 44)}`)} Заказчик принимает эти работы и оплачивает их.`], ['p', `Состав, количество и цена работ${mat ? ' и материалов' : ''} указаны в смете (приложение 1). Места розеток, выключателей, светильников, техники и щита показаны на плане (приложение 2).`], ['p', 'Исполнитель работает по Правилам устройства электроустановок Республики Казахстан.']);
    B.push(['h', 'Цена и оплата'], ['p', `Цена договора ${cash(e.total)} (${inWords(e.total)} тенге). В неё входят ${mat ? 'работы и материалы' : 'только работы. Материалы Заказчик покупает сам'}.`], ['p', 'Цена твёрдая. Если понадобятся дополнительные работы, Исполнитель до их начала сообщает Заказчику, что нужно сделать и сколько это стоит. Без согласия Заказчика он эти работы не делает и оплаты за них не требует.']);
    if (Q.length) B.push(['p', 'Заказчик платит по этапам:'], ['t', [['№', 22], ['Этап', 0], ['Когда платить', 190], ['Сумма', 86, 'r']], Q.map((x, i) => [i + 1, x.s.t, x.s.pre ? 'до начала работ' : `${D.days ? `в течение ${end(D.days)} после приёмки` : 'в день приёмки этапа'}`, cash(x.sum)]), { bold: 3 }]);
    else B.push(['p', `Заказчик платит после приёмки всех работ, ${D.days ? `в течение ${end(D.days)}` : 'в тот же день'}.`]);
    B.push(['p', 'Деньги передаются наличными, переводом или на счёт Исполнителя. Исполнитель подтверждает каждый платёж чеком, распиской или отметкой в акте.']);
    B.push(['h', 'Сроки'], ['p', dot(`Работы начинаются ${gap(dayOf(D.from), 26)} и заканчиваются ${gap(dayOf(D.to), 26)}`)], ['p', 'Если Исполнитель не мог работать по причине, которая зависит от Заказчика (нет доступа на объект, не оплачен этап, не куплены материалы, изменился состав работ), срок сдвигается на столько же дней.']);
    B.push(['h', 'Материалы'], ...(mat ? [['p', 'Материалы из приложения 1 покупает Исполнитель. Если нужного материала нет в продаже, он предлагает замену не хуже и согласует с Заказчиком её цену.'], ['p', 'Исполнитель отвечает за качество материалов, которые купил. Остаток оплаченных материалов он передаёт Заказчику.']] : [['p', 'Материалы покупает Заказчик по списку Исполнителя.'], ['p', 'Исполнитель проверяет материалы при получении и сразу сообщает о негодных. После работ он показывает, что израсходовано, и возвращает остаток.']]));
    B.push(['h', 'Обязанности сторон'], ['p', 'Исполнитель:'], ['li', 'выполняет работы качественно и в срок, соблюдает правила безопасности;'], ['li', 'показывает Заказчику проводку до того, как её закроют штукатуркой, стяжкой или потолком, и подписывает с ним акт скрытых работ;'], ['li', 'сразу предупреждает, если что-то мешает сделать работу безопасно, качественно или в срок;'], ['li', 'при сдаче передаёт план проводки, схему щита, фотографии трасс и памятку, как пользоваться проводкой;'], ['li', 'собирает за собой строительный мусор.'],
      ['p', 'Заказчик:'], ['li', 'открывает доступ на объект, освобождает место для работы, даёт временное электричество;'], ['li', 'сообщает о трубах и кабелях в стенах, полу и потолке, о которых знает;'], ['li', 'получает согласования у обслуживающей организации и поставщика электроэнергии, если они нужны;'], ['li', 'не закрывает проводку, пока не подписан акт скрытых работ;'], ['li', 'вовремя принимает и оплачивает работы.']);
    B.push(['h', 'Приёмка работ'], ['p', `Исполнитель сообщает, что ${Q.length ? 'этап готов' : 'работы готовы'}. ${D.days ? `В течение ${end(D.days)}` : 'В тот же день'} Заказчик вместе с ним осматривает работу и подписывает акт. Недостатки записывают в акт вместе со сроком, за который их нужно устранить.`], ['p', 'Исполнитель устраняет записанные недостатки бесплатно.'], ['p', 'Если Заказчик отказался подписать акт, в нём делают отметку об этом и о причине отказа, и акт подписывает Исполнитель.']);
    B.push(['h', 'Гарантия'], ['p', `Гарантия на работы ${cnt(D.warr, 'месяц', 'месяца', 'месяцев')}. Срок идёт со дня, когда подписан итоговый акт.`], ['p', `Если за это время обнаружится недостаток работы, Исполнитель устраняет его бесплатно в течение ${end(D.fix)} после сообщения Заказчика.`], ['p', 'Гарантия не распространяется на повреждения, которые появились после сдачи не по вине Исполнителя: кабель пробили сверлом, линию перегрузили, проводку переделал другой человек, помещение залило, произошла авария в сети. На материалы и технику, которые купил Заказчик, действует гарантия продавца или изготовителя.'], ['p', 'Эта гарантия не отменяет прав, которые даёт Заказчику закон.']);
    B.push(['h', 'Ответственность'], ...(D.pen ? [['p', `За просрочку работ или оплаты виновная сторона платит пеню ${num(D.pen)} % от стоимости просроченного этапа за каждый день, но не больше 10 % этой стоимости.`]] : []), ['p', 'Исполнитель возмещает ущерб, который причинил имуществу Заказчика по своей вине.'], ['p', 'Стороны не отвечают за задержку, если её вызвали обстоятельства, на которые они не могли повлиять: стихийное бедствие, авария в городских сетях, запрет властей.']);
    B.push(['h', 'Изменение и прекращение договора'], ['p', 'Изменения договора стороны согласуют письменно. Сообщения в WhatsApp и других мессенджерах с телефонов, указанных в конце договора, считаются письменными.'], ['p', 'Заказчик может отказаться от договора в любое время до сдачи работ. Тогда он оплачивает то, что уже сделано, и возмещает расходы Исполнителя, связанные с прекращением договора.'], ['p', 'Исполнитель может приостановить работы, если этап не оплачен в срок или нет доступа на объект. Об этом он сообщает заранее.']);
    B.push(['h', 'Прочие условия'], ...D.extra.split('\n').map(x => x.trim()).filter(Boolean).map(x => ['p', /[.!?]$/.test(x) ? x : x + '.']), ['p', 'Исполнитель использует личные данные Заказчика только для этого договора и гарантии.'], ['p', 'Споры стороны решают переговорами. Если договориться не удалось, спор решает суд по законам Республики Казахстан.'], ['p', 'Договор составлен в двух экземплярах, по одному каждой стороне. Он действует со дня подписания, пока стороны не выполнят свои обязательства.']);
    B.push(['h', 'Реквизиты и подписи'], ['sign', true]);
    B.push(['page', 'Приложение 1. Смета'], ...estRows(p, e), ['sign']);
    B.push(['page', 'Приложение 2. План'], ['draw', d => { for (const f of p.floors) { if (!Obj.rooms(p, f.id).length) continue; const h = planH(d, f.id, p.floors.length > 1 ? 330 : 430); d.need(h + 30); if (p.floors.length > 1) d.h(f.t); docPlan(d, f.id, h, { c }); } docLegend(d); }, 'План приложен к договору отдельным листом.'], ['sign']);
    return { title: `Договор № ${D.no}`, sub: 'на электромонтажные работы', num: true, foot: `Договор № ${D.no}`, rows: B };
  },
  /** Акт: q — этап, без него итоговый по всему объекту. */
  act(p, c, id) {
    const D = paperData(p), e = c.est, L_ = stageCalc(p, e).list.filter(x => !x.s.pre || x.s.id === id), i = L_.findIndex(x => x.s.id === id), x = L_[i], q = x && x.s, B = [], base = D.signed ? `договору № ${D.no} от ${dayOf(D.date)}` : `договору № ${gap('', 8)} от ${gap('', 20)}`, at = q ? (q.at ? day(q.at) : dayOf(stamp())) : dayOf(D.end);
    B.push(['two', `г. ${gap(D.city, 16)}`, at], ['p', `${party(D.me, D.binT, 'Исполнитель')}, сдал, а ${party(D.cl, D.cl.binT, 'Заказчик')}, принял работы ${q ? `этапа «${q.t}» ` : ''}по ${base} на объекте: ${dot(gap(D.addr, 40))}`]);
    if (!q) B.push(...estRows(p, e), ['sum', [['Получено', cash(e.paid)], [e.total - e.paid < 0 ? 'Переплата' : 'Осталось оплатить', cash(Math.abs(e.total - e.paid)), true]]]);
    else {
      const L = k => e[k].filter(y => q.cls.includes(clsOf(y)) && !y.off && y.q > 0), own = q.by === 'cls', w = L('work'), m = p.est.mat ? L('mat') : [];
      if (w.length) B.push(['h', 'Выполнено'], ['t', own ? [['№', 22], ['Работа', 0], ['Количество', 80, 'r'], ['Цена', 64, 'r'], ['Сумма', 80, 'r']] : [['№', 22], ['Работа', 0], ['Количество', 90, 'r']], w.map((y, j) => [j + 1, y.t, `${num(y.q)} ${y.u}`, ...(own ? [nf0.format(y.p), nf0.format(y.s)] : [])]), { bold: own ? 4 : 2 }]);
      if (m.length) B.push(['h', 'Использованы материалы'], ['t', own ? [['№', 22], ['Материал', 0], ['Количество', 80, 'r'], ['Цена', 64, 'r'], ['Сумма', 80, 'r']] : [['№', 22], ['Материал', 0], ['Количество', 90, 'r']], m.map((y, j) => [j + 1, y.t, `${num(y.q)} ${y.u}`, ...(own ? [nf0.format(y.p), nf0.format(y.s)] : [])]), { bold: own ? 4 : 2 }]);
      const sw = sum(w, y => y.s), sm = sum(m, y => y.s), sd = e.sw ? sw * e.disc / e.sw : 0;
      B.push(['sum', [...(own ? [['Работы', cash(sw)], ...(sd ? [[`Скидка ${num(p.est.disc)} %`, '− ' + cash(sd)]] : []), ...(sm ? [['Материалы', cash(sm)]] : [])] : []), ['Стоимость этапа по договору', cash(x.sum)], ...(x.paid ? [['Оплачено', cash(x.paid)]] : []), ['К оплате', cash(x.left), true]]], ['p', `Стоимость этапа: ${inWords(x.sum)} тенге.`]);
    }
    B.push(['h', 'Приёмка'], ['p', 'Заказчик осмотрел работы вместе с Исполнителем.'], ['tick', 'Работы приняты, замечаний нет.'], ['tick', 'Работы приняты с замечаниями. Что исправить и к какому сроку:'], ['blank', 2]);
    if (!q) B.push(['p', `Гарантия на работы ${cnt(D.warr, 'месяц', 'месяца', 'месяцев')}, до ${dayOf(addMonths(D.end, D.warr))} включительно.`], ['p', 'Заказчику переданы план проводки, схема щита, фотографии трасс и памятка по пользованию проводкой.']);
    B.push(['sign', 'name']); return { title: q ? `Акт № ${i + 1}` : 'Итоговый акт', sub: 'приёмки выполненных работ', foot: q ? `Акт № ${i + 1}` : 'Итоговый акт', rows: B };
  },
  hid(p, c) {
    const D = paperData(p), s = p.set, way = { ceil: 'по потолку, к точкам отвесно вниз', wall: 'по стенам под потолком, к точкам отвесно вниз', floor: 'по полу, к точкам отвесно вверх' }[s.route], q = (p.stages || []).find(x => x.cls.includes('rough')), B = [['two', `г. ${gap(D.city, 16)}`, q && q.at ? day(q.at) : dayOf(stamp())]];
    B.push(['kv', 'Объект', gap(D.addr, 44)], ['kv', 'Исполнитель', gap(D.me.name, 34)], ['kv', 'Заказчик', gap(D.cl.name, 34)], ['kv', 'Договор', D.signed ? `№ ${D.no} от ${dayOf(D.date)}` : gap('', 26)]);
    B.push(['p', `Предъявлена проводка до того, как её закроют. Кабель проложен ${way}${s.gofra ? ', в гофре' : ''}. Стены: ${lower(WALLS[s.wall].t)}. Соединения: ${s.topo === 'box' ? 'в распределительных коробках' : 'в глубоких подрозетниках, без распределительных коробок'}.`]);
    B.push(['h', 'Линии'], ['t', [['Гр.', 26], ['Что питает', 0], ['Кабель', 74], ['Длина', 56, 'r'], ['Автомат', 58, 'r'], ['Изоляция, МОм', 84, 'r']], c.groups.map(g => [g.no, g.t, cabTxt(g.n, g.s), `${Math.ceil(g.len)} м`, `${g.ch}${g.in}`, '________'])], ['note', 'Изоляцию меряют мегаомметром на 500 В, приборы и УЗО отключены. Норма не меньше 0,5 МОм (ГОСТ Р 50571.16-2007, п. 612.3).']);
    const cab = c.est.mat.filter(x => /^(c_|m_g\d|m_box|m_jbox)/.test(x.id) && x.q > 0); if (cab.length) B.push(['h', 'Кабель и коробки'], ['t', [['Материал', 0], ['Количество', 90, 'r']], cab.map(x => [x.t, `${num(x.q)} ${x.u}`]), { bold: 1 }]);
    B.push(['h', 'Что проверили'], ['tick', 'Марка и сечение кабеля совпадают с проектом.'], ['tick', 'Кабель закреплён, у щита и у точек оставлен запас.'], ['tick', 'Соединения только в коробках и подрозетниках, скрутки обжаты гильзами или закрыты зажимами.'], ['tick', 'Каждый кабель подписан с двух сторон, линии прозвонены.'], ['tick', 'Трассы сфотографированы, фото переданы Заказчику.']);
    B.push(['h', 'Отступления от плана'], ['blank', 2], ['h', 'Решение'], ['tick', 'Проводку можно закрывать.'], ['tick', 'Сначала исправить:'], ['blank', 1], ['sign', 'name']);
    return { title: 'Акт скрытых работ', sub: 'электропроводка до отделки', foot: 'Акт скрытых работ', rows: B };
  },
  warr(p, c) {
    const D = paperData(p), P_ = c.panel, rcd = P_.items.filter(m => ['rcd', 'rcbo', 'fire'].includes(m.k)).length, rt = { ceil: 'Кабель спускается к розеткам и выключателям сверху отвесно, вдоль потолка он идёт по самому потолку.', wall: 'Кабель идёт по стенам под потолком и спускается к розеткам и выключателям отвесно.', floor: 'Кабель идёт по полу и поднимается к розеткам и выключателям отвесно.' }[p.set.route], B = [];
    B.push(['kv', 'Объект', gap(D.addr, 44)], ['kv', 'Работы сданы', dayOf(D.end)], ['kv', 'Гарантия', `${cnt(D.warr, 'месяц', 'месяца', 'месяцев')}, до ${dayOf(addMonths(D.end, D.warr))} включительно`], ['kv', 'Мастер', [gap(D.me.name, 30), D.me.phone].filter(Boolean).join(', ')]);
    B.push(['h', 'Что входит в гарантию'], ['p', `Кабельные линии, соединения, щит, розетки, выключатели и светильники, которые установил мастер. Недостаток своей работы он устраняет бесплатно в течение ${cnt(D.fix, 'дня', 'дней', 'дней')} после вашего звонка.`], ['h', 'Что не входит'], ['li', 'кабель, пробитый сверлом или гвоздём;'], ['li', 'линия, которую перегрузили;'], ['li', 'проводка и щит, которые после сдачи переделал другой человек;'], ['li', 'залив, пожар, удар молнии, авария в сети;'], ['li', 'лампы, техника и материалы, которые купил заказчик: на них гарантия продавца.'], ['h', 'Что делать, если что-то не работает'], ['li', 'Пахнет горелым, искрит, греется розетка: сразу отключите вводной автомат в щите и звоните мастеру.'], ['li', `Другая неисправность: позвоните или напишите мастеру${D.me.phone ? `, ${D.me.phone}` : ''}. Расскажите, что было включено, и пришлите фото щита.`], ['li', 'Не вскрывайте розетки и щит сами: после чужого вмешательства гарантия на эту линию прекращается.'], ['note', 'Права, которые даёт закон, эта гарантия не ограничивает.'], ['sign', 'name']);
    B.push(['page', 'Памятка: как пользоваться проводкой'], ...(rcd ? [['li', `Раз в месяц нажимайте кнопку «Т» на каждом УЗО${P_.items.some(m => m.k === 'rcbo') ? ' и дифавтомате' : ''} в щите, их ${rcd}. Рычаг должен опуститься. Если он не опустился, линией не пользуйтесь и звоните мастеру.`]] : []), ['li', 'Отключился автомат: выключите приборы на этой линии и поднимите рычаг один раз. Отключился снова: больше не включайте, звоните мастеру.'], ['li', 'Не ставьте автомат мощнее. Он защищает кабель, и с большим автоматом кабель перегреется.'], ['li', `Прежде чем сверлить стену, посмотрите фото и развёртки. ${rt}`], ['li', 'Обогреватель, чайник и утюг не включайте в один удлинитель.'], ['li', 'Щит не закрывайте мебелью. Раз в год зовите мастера проверить УЗО и подтянуть зажимы.']);
    B.push(['h', 'Сколько держит каждая линия', 'всё, что включено одновременно'], ['t', [['Гр.', 26], ['Что питает', 0], ['Автомат', 64], ['Не больше', 80, 'r']], c.groups.map(g => [g.no, g.t, `${g.ch}${g.in}`, `${num(rnd(El.kw(g.in, g.n === 5 ? 3 : 1), 0.1))} кВт`]), { bold: 3 }]);
    return { title: 'Гарантия', sub: 'на электромонтажные работы', foot: 'Гарантия и памятка', rows: B };
  },
};
/** Смета таблицами и итогом: приложение к договору и итоговый акт. */
function estRows(p, e) {
  const cols = [['№', 22], ['Наименование', 0], ['Количество', 78, 'r'], ['Цена', 62, 'r'], ['Сумма', 78, 'r']], T = L => L.filter(x => !x.off && x.q > 0).map((x, i) => [i + 1, x.t, `${num(x.q)} ${x.u}`, nf0.format(x.p), nf0.format(x.s)]);
  return [['h', 'Работы', cash(e.sw)], ['t', cols, T(e.work), { bold: 4 }], ...(p.est.mat ? [['h', 'Материалы', cash(e.sm)], ['t', cols, T(e.mat), { bold: 4 }]] : []), ['sum', [...(e.disc ? [[`Скидка ${num(p.est.disc)} %`, '− ' + cash(e.disc)]] : []), ['Итого', cash(e.total), true]]]];
}

/** Лист бумаги для подписи: белый верх без заливки, внизу место для подписей на каждом листе. z — размер текста, dry — только посчитать листы. */
function drawPaper(p, D, z = fitPaper(p, D), dry = false) {
  const d = newDoc(p, D.title, D.sub, { plain: true, foot: D.foot, dry }), W = DW - 2 * DM, g = d.g; let sec = 0, sub = 0, li = false, app = false, fs = 9.7 * z, lh = 13.6 * z; const num_ = () => D.num && !app;
  const text = (s, x, w, o = {}) => { for (const l of d.wrap(s, w, o.fs || fs, o.w || 500)) { d.need(o.lh || lh); d.T(l, x, d.y + (o.lh || lh) / 2, o.fs || fs, o.col || DC.ink, 'left', o.w || 500); d.y += o.lh || lh; } };
  for (const [i, [k, a, b, o]] of D.rows.entries()) {
    if (k !== 'li' && li) { d.y += 3; li = false; }
    if (k === 'h') { d.need((D.rows[i + 1] || [])[0] === 'sign' ? 178 : 52); d.y += 7 * z; sub = 0; d.T(num_() ? `${++sec}. ${a}` : a, DM, d.y + 8 * z, 11.6 * z, DC.ink, 'left', 800); if (b) d.T(b, DW - DM, d.y + 8 * z, 10 * z, DC.mut, 'right', 700); d.y += 20 * z; }
    else if (k === 'p') { const n = num_() && sec ? `${sec}.${++sub}` : ''; if (n) { d.need(lh); d.T(n, DM, d.y + lh / 2, fs, DC.mut, 'left', 700); } text(a, DM + (n ? 26 : 0), W - (n ? 26 : 0)); d.y += 3.5 * z; }
    else if (k === 'li') { li = true; const x = DM + (D.num ? 26 : 0); d.need(lh); g.fillStyle = DC.pri; g.beginPath(); g.arc(x + 3, d.y + lh / 2, 1.7, 0, 7); g.fill(); text(a, x + 12, W - (x - DM) - 12); d.y += 1.6; }
    else if (k === 'note') { text(a, DM, W, { fs: 8.4 * z, lh: 11.8 * z, col: DC.mut }); d.y += 3; }
    else if (k === 'two') { d.T(a, DM, d.y + 8, fs, DC.ink, 'left', 600); d.T(b, DW - DM, d.y + 8, fs, DC.ink, 'right', 600); d.y += 24; }
    else if (k === 'kv') { d.need(17); d.T(a, DM, d.y + 7, fs, DC.mut); const L = d.wrap(b, W - 92, fs, 700); L.forEach((l, i) => d.T(l, DM + 92, d.y + 7 + i * lh, fs, DC.ink, 'left', 700)); d.y += 17 + (L.length - 1) * lh; }
    else if (k === 't') d.table(a, b, { fs: 9.6 * z, rh: 17.5 * z, ...o });
    else if (k === 'sum') { d.need(a.length * 18 + 6); for (const [t, v, main] of a) { d.T(t, DW - DM - 210, d.y + 8, main ? 12 : 10.2, main ? DC.ink : DC.mut, 'left', main ? 800 : 600); d.T(v, DW - DM, d.y + 8, main ? 13 : 10.2, DC.ink, 'right', 800); d.y += main ? 21 : 17; } d.y += 4; }
    else if (k === 'tick') { d.need(18); g.strokeStyle = '#6F7B87'; g.lineWidth = 1; rr(g, DM + .5, d.y + 1.5, 11, 11, 2.5); g.stroke(); const y = d.y; d.y += .5; text(a, DM + 20, W - 20); d.y = Math.max(d.y, y + 14) + 3.5; }
    else if (k === 'blank') { for (let i = 0; i < a; i++) { d.need(21); d.y += 19; d.line(d.y, DM, DW - DM, '#A9B3BD', .7); d.y += 2; } d.y += 5; }
    else if (k === 'page') { d.page(); app = true; z = 1; fs = 9.7; lh = 13.6; d.h(a); }
    else if (k === 'draw') a(d);
    else if (k === 'sign') paperSign(d, p, a);
  }
  return d;
}
/** Размер текста: чуть мельче, если тогда бумага займёт на лист меньше. */
function fitPaper(p, D) { const i = D.rows.findIndex(r => r[0] === 'page'), B = { ...D, rows: i < 0 ? D.rows : D.rows.slice(0, i) }, n = z => drawPaper(p, B, z, true).n, n1 = n(1); if (n1 > 1) for (const z of [.97, .94, .91, .88]) if (n(z) < n1) return z; return 1; }
/** Подписи; full — с реквизитами обеих сторон, 'name' — только имена. */
function paperSign(d, p, full) {
  const D = paperData(p), w = (DW - 2 * DM - 26) / 2, cols = [['Исполнитель', D.me.name, D.binT, D.me.bin, D.me.addr, D.me.phone, D.me.acc], ['Заказчик', D.cl.name, D.cl.binT, D.cl.iin, D.cl.addr, D.cl.phone, '']], lines = cols.map(([, name, bt, bin, addr, ph, acc]) => full === 'name' ? [[gap(name, 36), 700]] : full ? [[gap(name, 36), 700], [`${bt} ${gap(bin, 16)}`, 500], [`Адрес: ${gap(addr, 30)}`, 500], [`Телефон: ${gap(ph, 20)}`, 500], ...(acc ? acc.split('\n').map(x => [x, 500]) : [])].flatMap(([t, b]) => d.wrap(t, w, 9.6, b).map(l => [l, b])) : []), n = Math.max(...lines.map(l => l.length)), h = 22 + n * 14 + 34;
  d.need(h + 6); d.y += 8; const y0 = d.y; cols.forEach(([t], i) => { const x = DM + i * (w + 26); d.T(t, x, y0 + 7, 10.6, DC.ink, 'left', 800); lines[i].forEach(([l, b], j) => d.T(l, x, y0 + 24 + j * 14, 9.6, DC.ink, 'left', b)); const y = y0 + 22 + n * 14 + 18; d.line(y, x, x + w * .55, '#6F7B87', .8); d.line(y, x + w * .6, x + w, '#6F7B87', .8); d.T('подпись', x, y + 8, 7.6, DC.mut); d.T('дата', x + w * .6, y + 8, 7.6, DC.mut); }); d.y = y0 + h;
}
/** Та же бумага простым текстом. */
function paperText(p, D) {
  let sec = 0, sub = 0, app = false; const X = paperData(p), out = [D.title.toUpperCase(), D.sub, ''], cell = v => typeof v === 'function' ? '' : String(v ?? '');
  for (const [k, a, b] of D.rows) {
    if (k === 'h') { sub = 0; out.push('', `${D.num && !app ? `${++sec}. ` : ''}${a}${b ? `: ${b}` : ''}`); } else if (k === 'p') out.push(`${D.num && !app && sec ? `${sec}.${++sub}. ` : ''}${a}`); else if (k === 'li') out.push(`– ${a}`); else if (k === 'note') out.push(a); else if (k === 'two') out.push(`${a}, ${b}`, ''); else if (k === 'kv') out.push(`${a}: ${b}`);
    else if (k === 't') for (const r of b) out.push(r.map(cell).filter(Boolean).join(' | ')); else if (k === 'sum') for (const [t, v] of a) out.push(`${t}: ${v}`); else if (k === 'tick') out.push(`☐ ${a}`); else if (k === 'blank') for (let i = 0; i < a; i++) out.push('_'.repeat(40)); else if (k === 'page') { app = true; out.push('', '', a.toUpperCase()); } else if (k === 'draw') out.push(b);
    else if (k === 'sign') { const L = (t, x, bt, bin, acc) => a === 'name' ? [`${t}: ${gap(x.name, 30)}`, 'Подпись ______________'] : a ? [t, gap(x.name, 30), `${bt} ${gap(bin, 16)}`, `Адрес: ${gap(x.addr, 30)}`, `Телефон: ${gap(x.phone, 20)}`, ...(acc ? [acc] : []), 'Подпись ______________'] : [`${t} ______________`]; out.push('', ...L('Исполнитель', X.me, X.binT, X.me.bin, X.me.acc), ...(a ? [''] : []), ...L('Заказчик', X.cl, X.cl.binT, X.cl.iin)); }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
/** Бумага по ключу экрана: «act:этап», «act:» — итоговый. */
const paperOf = (p, k) => { const [t, id] = k.split(':'); return PAPER[t](p, calc(p), id); };

// ---------- экран ----------
const paperTop = (p, k) => {
  const [t, id = ''] = k.split(':'), miss = paperMiss(p, t), L = p.stages.filter(q => !q.pre);
  return `${t === 'act' && L.length ? `<div class="chips sc">${L.map(q => `<button class="chip ${id === q.id ? 'on' : ''}" data-a="docSwap" data-k="act:${q.id}">${esc(q.t)}</button>`).join('')}<button class="chip ${id ? '' : 'on'}" data-a="docSwap" data-k="act">Итоговый</button></div>` : ''}
  ${miss.length ? `<button class="card row tap" data-a="paperEd"><span class="ic">${I.edit}</span><span class="f1"><b>Заполнить данные</b><br><span class="sm">Не вписано: ${esc(miss.join(', '))}. Там останутся строки для ручки.</span></span>${I.next.replace('<svg', '<svg width="20" height="20" style="color:var(--mut);flex:none"')}</button>` : `<button class="btn" data-a="paperEd">${I.edit}Изменить данные</button>`}
  ${t === 'deal' ? `<details class="card"><summary class="b" style="cursor:pointer;min-height:28px">Что важно по закону</summary><ul class="why" style="margin-top:10px">${[p.stages.some(q => q.pre) ? 'Аванс записан в договоре. Без этой записи требовать его нельзя (ГК РК, ст. 623).' : 'Аванс можно требовать, только если он записан в договоре (ГК РК, ст. 623). Добавьте этап «Аванс», если он нужен.', 'Нашли дополнительную работу: напишите заказчику до её начала. Не предупредили, значит, цена остаётся прежней (ст. 621).', 'О скрытых недостатках заказчик может заявить в течение года, а по работам в здании в течение трёх лет после приёмки (ст. 630).', 'Заказчик вправе отказаться от договора до сдачи. Тогда он платит за сделанное (ст. 627).'].map(x => `<li>${I.info}<span>${x}</span></li>`).join('')}</ul><p class="sm" style="margin:10px 0 0">Договор составлен как образец. Для большого объекта или работы с компанией покажите его юристу.</p></details>` : ''}
  ${t === 'deal' && !p.stages.length ? `<button class="card row tap" data-a="nav" data-k="stages"><span class="ic">${I.layers}</span><span class="f1"><b>Разбить оплату на этапы</b><br><span class="sm">Сейчас в договоре вся оплата после приёмки.</span></span>${I.next.replace('<svg', '<svg width="20" height="20" style="color:var(--mut);flex:none"')}</button>` : ''}`;
};
let papTab = 'deal';
/** Данные для бумаг: договор, заказчик, реквизиты мастера. Без объекта — только реквизиты. */
function paperSheet(p, tab0) {
  const solo = !p; if (solo) p = newProject(); if (tab0) papTab = tab0; const inp = (n, t, v, o = '') => `<label class="fld">${t}<input class="in" data-n="${n}" value="${esc(v ?? '')}" autocomplete="off" ${o}></label>`, R = () => S.settings.req || (S.settings.req = {}), chips = (n, L, on) => `<div class="chips">${L.map(([k, t]) => `<button class="chip ${String(on) === String(k) ? 'on' : ''}" data-s="set" data-n="${n}" data-k="${k}">${t}</button>`).join('')}</div>`, blk = (t, h, s = '') => `<div class="col" style="gap:6px"><span class="sm b">${t}</span>${h}${s ? `<span class="sm">${s}</span>` : ''}</div>`;
  const body = () => { const D = paperData(p), d = p.doc, r = R(), cl = p.client; return (solo ? shHead('Реквизиты', 'Впишите один раз: встанут во все договоры и акты.') : `${shHead('Данные для бумаг')}${seg('tab', [['deal', 'Условия'], ['cl', 'Заказчик'], ['me', 'Обо мне']], papTab, 'data-s')}`) + ({
    deal: () => `<div class="g2">${inp('d.no', 'Номер договора', D.no)}${inp('d.date', 'Дата договора', D.date, 'type="date"')}${inp('d.from', 'Начало работ', d.from, 'type="date"')}${inp('d.to', 'Окончание', d.to, 'type="date"')}</div>${blk('Гарантия', chips('d.warr', [[6, '6 мес.'], [12, '12 мес.'], [24, '24 мес.'], [36, '36 мес.']], D.warr))}${blk('Осмотреть и оплатить этап', chips('d.days', [[0, 'В тот же день'], [3, '3 дня'], [5, '5 дней'], [10, '10 дней']], D.days))}${blk('Пеня за день просрочки', chips('d.pen', [[0, 'Без пени'], [0.1, '0,1 %'], [0.5, '0,5 %']], D.pen), 'Одинаковая для вас и для заказчика.')}<label class="fld">Дополнительные условия, каждое с новой строки<textarea class="in" data-n="d.extra" placeholder="Например: штробы заделывает заказчик">${esc(d.extra || '')}</textarea></label>${inp('d.end', 'Дата сдачи: от неё идёт гарантия', D.end, 'type="date"')}`,
    cl: () => `${inp('c.name', 'Имя полностью или название компании', cl.name)}<div class="g2">${inp('c.iin', 'ИИН или БИН', cl.iin, 'inputmode="numeric" maxlength="12"')}${inp('c.phone', 'Телефон', cl.phone, 'type="tel" inputmode="tel"')}</div>${inp('c.addr', 'Адрес объекта', cl.addr)}${inp('c.home', 'Адрес заказчика', cl.home, 'placeholder="Если живёт по другому адресу"')}<span class="sm">ИИН виден только в этой программе и в бумагах, которые вы сохраните.</span>`,
    me: () => `${blk('Кто вы', chips('r.kind', Object.entries(KINDS), r.kind || 'man'))}${inp('r.name', (r.kind || 'man') === 'man' ? 'Фамилия, имя, отчество' : r.kind === 'ip' ? 'Название ИП' : 'Название ТОО', r.name || S.settings.company, `placeholder="${{ man: 'Иванов Иван Иванович', ip: 'ИП Иванов', too: 'ТОО «Название»' }[r.kind || 'man']}"`)}<div class="g2">${inp('r.bin', r.kind === 'too' ? 'БИН' : 'ИИН', r.bin, 'inputmode="numeric" maxlength="12"')}${inp('s.phone', 'Телефон', S.settings.phone, 'type="tel" inputmode="tel"')}</div>${r.kind === 'too' ? inp('r.who', 'В лице кого подписываете', r.who, 'placeholder="директора Иванова И. И., на основании устава"') : ''}<div class="g2">${inp('r.city', 'Город', r.city)}${inp('r.addr', 'Адрес', r.addr)}</div><label class="fld">Счёт и банк, если платят на счёт<textarea class="in" data-n="r.acc" style="min-height:70px" placeholder="ИИК, банк, БИК">${esc(r.acc || '')}</textarea></label>${solo ? '' : '<span class="sm">Впишите один раз: эти данные встанут во все договоры и акты.</span>'}`,
  })[papTab]() + '<button class="btn p" data-s="ok">Готово</button>'; };
  const put = (n, v) => { const [o, k] = n.split('.'); if (o === 's' || o === 'r') { (o === 's' ? S.settings : R())[k] = v; if (n === 'r.name' && !S.settings.company) S.settings.company = v; save(); return; } (o === 'd' ? p.doc : p.client)[k] = v; touch(p); };
  const read = box => { let ch = false; $$('[data-n]:not(button)', box).forEach(x => { const n = x.dataset.n, [o, k] = n.split('.'), v = x.value.trim(), D = paperData(p), old = o === 's' ? S.settings[k] : o === 'r' ? (k === 'name' ? D.me.name : R()[k]) : o === 'c' ? p.client[k] : ['no', 'date', 'end'].includes(k) ? D[k] : p.doc[k]; if ((old || '') === v) return; put(n, ['c.iin', 'r.bin'].includes(n) ? v.replace(/\D/g, '') : v); ch = true; }); return ch; };
  const m = sheet(body(), (k, close, box, b) => { read(box); if (k === 'ok') return close(); if (k === 'tab') papTab = b.dataset.k; if (k === 'set') put(b.dataset.n, isFinite(b.dataset.k) ? +b.dataset.k : b.dataset.k); const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y; }, { closed: () => { read(m.firstChild); render(); } });
}
Object.assign(A, {
  reqEd: () => paperSheet(null, 'me'),
  paperEd: () => { const [k] = cur().k.split(':'); paperSheet(cp(), k === 'deal' || k === 'warr' ? (paperData(cp()).me.name ? 'deal' : 'me') : paperData(cp()).cl.name ? 'me' : 'cl'); },
  docSwap: b => { cur().k = b.dataset.k; render(); scrollTo(0, 0); }, paperCopy: () => { const p = cp(); copyText(paperText(p, paperOf(p, cur().k))); },
});
