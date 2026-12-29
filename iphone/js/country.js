'use strict';
// Страна мастера: нормы и ссылки на них, язык, деньги, телефон. Выбирается в настройках.
// Число в проверке и пункт рядом с ним берутся отсюда, поэтому новая страна добавляется одной записью.
// Что именно удалось сверить по каждой стране, написано в note: мастер видит это в настройках и на экране проверок.

const P7 = 'ПУЭ-7';
// Пункты ПУЭ седьмого издания: Россия, и по ним же страны, чей текст открыть не удалось
const REF7 = {
  zone: `${P7}, пп. 7.1.47, 7.1.48`, swwet: `${P7}, п. 7.1.52`, gas: `${P7}, п. 7.1.50`, sockh: `${P7}, п. 6.6.30`, swh: `${P7}, п. 7.1.51`, iz: `${P7}, табл. 1.3.4 и 1.3.6`, air: `${P7}, табл. 1.3.6, в воздухе`, pipe: `${P7}, табл. 1.3.4, в одной трубе`, ground: `${P7}, табл. 1.3.6, в земле`,
  s16: 'МЭК 60364-4-43', min: `${P7}, табл. 7.1.1`, trip: `${P7}, п. 1.7.79`, rcd: `${P7}, пп. 7.1.71, 7.1.79`, leak: `${P7}, п. 7.1.83`, spd: `${P7}, п. 7.1.22`, neutral: `${P7}, п. 7.1.36`, meter: `${P7}, п. 7.1.64`, after: `${P7}, п. 7.1.65`, eq: `${P7}, пп. 7.1.87, 7.1.88`,
};
const per_ = (n, src) => ({
  room: (a, per) => Math.ceil(per / n - 1e-9), hall: a => Math.ceil(a / 10 - 1e-9), kitchen: () => 4, src,
  d: { room: tr`В жилой комнате одна розетка на каждые ${n} м периметра, даже неполные. Блок из двух считается за одну.`, hall: tr`В коридоре и прихожей одна розетка на каждые 10 м², даже неполные.`, kitchen: tr`В кухне не меньше четырёх розеток: считается каждая розетка в блоке и розетки техники.` },
});
const NORMS = {
  KZ: {
    base: tr`ПУЭ Республики Казахстан (приказ № 230 от 20.03.2015, редакция 2022 года) и СН РК 4.04-23-2004`, short: 'ПУЭ РК и СН РК 4.04-23-2004', note: tr`Пункты сверены с текстом документов.`, swMax: 1, sockMax: 1,
    ref: { zone: 'ПУЭ РК, пп. 2106, 2107', swwet: 'ПУЭ РК, п. 2111', gas: 'ПУЭ РК, п. 2109', sockh: 'ПУЭ РК, п. 2069', swh: 'ПУЭ РК, п. 2110', iz: 'ПУЭ РК, прил. 1, табл. 4 и 6', air: 'ПУЭ РК, прил. 1, табл. 6, в воздухе', pipe: 'ПУЭ РК, прил. 1, табл. 4, в одной трубе', ground: 'ПУЭ РК, прил. 1, табл. 6, в земле', s16: 'СН РК 4.04-23-2004, п. 9.6', min: 'ПУЭ РК, прил. 1, табл. 139', trip: 'ПУЭ РК, п. 2131', rcd: 'ПУЭ РК, пп. 2138, 2141', leak: 'ПУЭ РК, п. 2142', spd: 'ПУЭ РК, п. 2082', neutral: 'ПУЭ РК, п. 2096', meter: 'ПУЭ РК, п. 2123', after: 'ПУЭ РК, п. 2124', place: 'ПУЭ РК, п. 2122', eq: 'ПУЭ РК, пп. 2146, 2147' },
    sock: { room: a => Math.ceil(a / 6 - 1e-9), hall: a => Math.ceil(a / 10 - 1e-9), kitchen: a => (a > 8 ? 3 : 2) + 3, src: 'СН РК 4.04-23-2004, п. 12.27', // кухня: бытовые, две с заземлением и одна на 2,2 кВт
      d: { room: tr`В жилой комнате по норме одна розетка на каждые 6 м², даже неполные. Блок из двух считается за одну.`, hall: tr`В коридоре и прихожей по норме одна розетка на каждые 10 м², даже неполные.`, kitchen: tr`В кухне до 8 м² по норме 5 розеток, в большей 6: считается каждая розетка в блоке и розетки техники.` } },
  },
  KG: { base: tr`ПУЭ седьмого издания и СП 31-110-2003`, short: 'ПУЭ-7 и СП 31-110-2003', note: tr`Отдельного открытого документа Кыргызстана о проводке в квартирах найти не удалось. Проверки идут по ПУЭ-7 и СП 31-110-2003: сверьте их с местным электриком.`, loose: 1, swMax: 1, sockMax: 1, ref: { ...REF7 }, sock: per_(4, tr`СП 31-110-2003`) },
  RU: { base: tr`ПУЭ седьмого издания и СП 256.1325800.2016`, short: 'ПУЭ-7 и СП 256.1325800.2016', note: tr`Пункты ПУЭ сверены по гл. 7.1. Число розеток взято из СП 256, пп. 15.28 и 15.29, по пересказу.`, swMax: 1, sockMax: 1, ref: { ...REF7, rcd: `СП 256.1325800.2016, п. 10.13; ${P7}, п. 7.1.79` }, sock: per_(3, tr`СП 256.1325800.2016, пп. 15.28, 15.29`) },
  BY: {
    base: tr`СН 4.04.01-2019 и ТКП 339-2022, числа из ПУЭ шестого издания и статей белорусских электриков`, short: 'СН 4.04.01-2019 и ТКП 339-2022', note: tr`Самих документов Беларуси в открытом виде прочитать не удалось. Подтверждён только пункт об УЗО, числа розеток на комнату в нормах не нашли. Сверьте проверки с местным электриком.`, loose: 1, swMax: 1, sockMax: 1,
    ref: { zone: 'ТКП 339-2022, разд. 701', swwet: 'ТКП 339-2022', gas: 'ТКП 339-2022', sockh: 'СН 4.04.01-2019', swh: 'СН 4.04.01-2019', iz: 'ПУЭ-6, табл. 1.3.4 и 1.3.6', air: 'ПУЭ-6, табл. 1.3.6, в воздухе', pipe: 'ПУЭ-6, табл. 1.3.4, в одной трубе', ground: 'ПУЭ-6, табл. 1.3.6, в земле', s16: 'МЭК 60364-4-43', min: 'СН 4.04.01-2019', trip: 'ТКП 339-2022', rcd: 'ТКП 339-2022, п. 4.3.18.5', leak: 'СН 4.04.01-2019', spd: 'ТКП 339-2022', neutral: 'ТКП 339-2022', meter: 'ТКП 339-2022', after: 'ТКП 339-2022', eq: 'ТКП 339-2022, п. 4.3.5.8' },
    sock: { room: () => 1, hall: () => 0, kitchen: () => 1, src: tr`здравый смысл: число в нормах не найдено`, d: { room: tr`В жилой комнате нужна хотя бы одна розетка. Сколько именно требуют нормы Беларуси, прочитать не удалось.`, hall: '', kitchen: tr`В кухне нужна хотя бы одна розетка. Сколько именно требуют нормы Беларуси, прочитать не удалось.` } },
  },
  UZ: {
    base: tr`ПУЭ Республики Узбекистан (раздел VII, приказ № 105 от 23.06.2006) и СанПиН № 0146-04`, short: 'ПУЭ Узбекистана и СанПиН № 0146-04', note: tr`Пункты взяты с lex.uz. Не проверено, менялись ли они позже: перед работой уточните у местного надзора.`, loose: 1, swMax: 1.5, sockMax: 0, soft: 1, trafo: 1,
    ref: { ...REF7, zone: 'ПУЭ Узбекистана, п. 7.1.37', swwet: 'ПУЭ Узбекистана, п. 7.1.39', gas: 'ПУЭ Узбекистана, п. 7.1.22', swh: 'ПУЭ Узбекистана, п. 7.1.40; СанПиН № 0146-04, п. 7.16', iz: 'ПУЭ, табл. 1.3.4 и 1.3.6', air: 'ПУЭ, табл. 1.3.6, в воздухе', pipe: 'ПУЭ, табл. 1.3.4, в одной трубе', ground: 'ПУЭ, табл. 1.3.6, в земле', min: 'ПУЭ Узбекистана, табл. 7.1.1', trip: '', rcd: 'МЭК 60364-4-41', leak: '', spd: '', neutral: '', meter: 'ПУЭ Узбекистана, п. 7.1.53', after: 'ПУЭ Узбекистана, п. 7.1.52', eq: 'ПУЭ Узбекистана, п. 7.1.56' },
    sock: { room: a => Math.ceil(a / 10 - 1e-9), hall: () => 0, kitchen: () => 0, src: 'СанПиН № 0146-04, п. 7.15', d: { room: tr`В жилой комнате по норме одна розетка на каждые 10 м², даже неполные. Блок из двух считается за одну.`, hall: '', kitchen: '' } },
  },
  AZ: { base: tr`«Правила устройства электроустановок» Азербайджана (действуют с 1 января 2025 года), числа по ПУЭ-7 и СП 31-110-2003`, short: 'ПУЭ Азербайджана, числа по ПУЭ-7', note: tr`Главу о жилых домах в правилах Азербайджана открыть не удалось. Числа и пункты взяты из ПУЭ-7: сверьте их с местным электриком.`, loose: 1, swMax: 1, sockMax: 1, ref: { ...REF7 }, sock: per_(4, tr`СП 31-110-2003`) },
  AM: {
    base: tr`строительные нормы Армении ՀՀՇՆ 31-01-2014 и технический регламент № 75-Н от 15.01.2009`, short: 'ՀՀՇՆ 31-01-2014 и регламент № 75-Н', note: tr`Пункты взяты с arlis.am. Регламент № 75-Н там помечен как утративший силу с 23.04.2023, замену найти не удалось: уточните у местного надзора.`, loose: 1, swMax: 1, sockMax: 0, reach: 4,
    ref: { ...REF7, zone: 'регламент № 75-Н, п. 41', gas: 'регламент № 75-Н, п. 43', swh: 'регламент № 75-Н, п. 44', min: 'регламент № 75-Н, табл. 1', trip: 'регламент № 75-Н, п. 64', rcd: 'ՀՀՇՆ 31-01-2014, п. 116; регламент № 75-Н, пп. 71, 74', neutral: 'регламент № 75-Н, п. 29', meter: 'регламент № 75-Н, п. 57', after: 'регламент № 75-Н, п. 58', eq: 'регламент № 75-Н, пп. 79, 80' },
    sock: { room: () => 1, hall: () => 0, kitchen: () => 1, src: 'ՀՀՇՆ 31-01-2014, п. 182', d: { room: tr`В жилой комнате нужны розетки: от любого места до ближайшей не больше 4 м.`, hall: '', kitchen: tr`В кухне нужны розетки: от любого места до ближайшей не больше 4 м.` } },
  },
};

// Страны: язык, код и вид номера, деньги, сколько тенге в одной единице (курсы Нацбанка РК, октябрь и декабрь 2026), пример номера и что набирают перед номером внутри страны
const COUNTRY = {
  KZ: { t: tr`Казахстан`, lang: 'kk', word: ['тенге', 'тенге', 'тенге'], dial: '7', mask: '+7 (___) ___-__-__', cur: '₸', rate: 1, tel: '+7 (701) 000-00-00', trunk: '', city: tr`Астана` },
  KG: { t: tr`Кыргызстан`, lang: 'ky', word: ['сом', 'сома', 'сомов'], dial: '996', mask: '+996 ___ ___ ___', cur: tr`сом`, rate: 5.3, tel: '+996 700 000 000', trunk: '0', city: tr`Бишкек` },
  RU: { t: tr`Россия`, lang: 'ru', word: ['рубль', 'рубля', 'рублей'], dial: '7', mask: '+7 (___) ___-__-__', cur: '₽', rate: 5.6, tel: '+7 (900) 000-00-00', trunk: '', city: tr`Москва` },
  BY: { t: tr`Беларусь`, lang: 'be', word: ['белорусский рубль', 'белорусских рубля', 'белорусских рублей'], word2: ['копейка', 'копейки', 'копеек'], dial: '375', mask: '+375 (__) ___-__-__', cur: 'Br', rate: 151, cent: 1, tel: '+375 (29) 000-00-00', trunk: '80', city: tr`Минск` },
  UZ: { t: tr`Узбекистан`, lang: 'uz', word: ['сум', 'сума', 'сумов'], dial: '998', mask: '+998 __ ___ __ __', cur: tr`сум`, lat: 'so‘m', rate: 0.0377, tel: '+998 90 000 00 00', trunk: '', city: tr`Ташкент` },
  AZ: { t: tr`Азербайджан`, lang: 'az', word: ['манат', 'маната', 'манатов'], word2: ['гяпик', 'гяпика', 'гяпиков'], dial: '994', mask: '+994 __ ___ __ __', cur: '₼', rate: 264, cent: 1, tel: '+994 50 000 00 00', trunk: '0', city: tr`Баку` },
  AM: { t: tr`Армения`, lang: 'hy', word: ['драм', 'драма', 'драмов'], dial: '374', mask: '+374 __ ______', cur: '֏', rate: 1.25, tel: '+374 77 000000', trunk: '0', city: tr`Ереван` },
};
// Бумаги: чьи законы, как называются номера человека и компании, формы работы и реквизиты счёта
const PAPLAND = {
  KZ: { law: tr`Республики Казахстан`, man: tr`ИИН`, firm: tr`БИН`, ip: tr`ИП`, too: tr`ТОО`, bank: tr`ИИК, банк, БИК`, digits: 12 },
  KG: { law: tr`Кыргызской Республики`, man: tr`ИНН`, firm: tr`ИНН`, ip: tr`ИП`, too: tr`ОсОО`, bank: tr`Расчётный счёт, банк, БИК`, digits: 14 },
  RU: { law: tr`Российской Федерации`, man: tr`ИНН`, firm: tr`ИНН`, ip: tr`ИП`, too: tr`ООО`, bank: tr`Расчётный счёт, банк, БИК`, digits: 12 },
  BY: { law: tr`Республики Беларусь`, man: tr`УНП`, firm: tr`УНП`, ip: tr`ИП`, too: tr`ООО`, bank: tr`IBAN, банк, БИК`, digits: 9 },
  UZ: { law: tr`Республики Узбекистан`, man: tr`ПИНФЛ`, firm: tr`ИНН`, ip: tr`ИП`, too: tr`ООО`, bank: tr`Расчётный счёт, банк, МФО`, digits: 14 },
  AZ: { law: tr`Азербайджанской Республики`, man: tr`ФИН`, firm: 'VÖEN', ip: tr`ИП`, too: tr`ООО`, bank: tr`IBAN, банк, код банка`, digits: 10 },
  AM: { law: tr`Республики Армения`, man: tr`Номер соцкарты`, firm: 'ՀՎՀՀ', ip: tr`ИП`, too: tr`ООО`, bank: tr`Счёт, банк`, digits: 10 },
};
for (const k in COUNTRY) COUNTRY[k].doc = PAPLAND[k];
for (const k in COUNTRY) Object.assign(COUNTRY[k], { id: k, len: COUNTRY[k].mask.split('_').length - 1, head: COUNTRY[k].mask.split('_')[0] });
const ZONES = { KZ: 'Almaty Qyzylorda Qostanay Aqtobe Aqtau Atyrau Oral', KG: 'Bishkek', BY: 'Minsk', UZ: 'Tashkent Samarkand', AZ: 'Baku', AM: 'Yerevan', RU: 'Moscow Kaliningrad Samara Saratov Volgograd Astrakhan Ulyanovsk Kirov Yekaterinburg Omsk Novosibirsk Barnaul Tomsk Novokuznetsk Krasnoyarsk Irkutsk Chita Yakutsk Vladivostok Khandyga Ust-Nera Sakhalin Magadan Srednekolymsk Kamchatka Anadyr' };
/** Страна нового телефона по часовому поясу; не узнали — Казахстан. */
const guessLand = zone => { const z = String(zone || '').split('/').pop(); return Object.keys(ZONES).find(k => ZONES[k].split(' ').includes(z)) || 'KZ'; };

let land = COUNTRY.KZ, NR = NORMS.KZ, landRate = 1; // landRate: сколько тенге в одной единице местных денег
/** Цена из образца в деньгах страны. */
const smp = p => land.id === 'KZ' ? p : nice(p / landRate);
/** Поставить страну: нормы и деньги меняются сразу во всех расчётах. */
function setLand(id, rate) { land = COUNTRY[id] || COUNTRY.KZ; NR = NORMS[land.id]; landRate = land.id === 'KZ' ? 1 : rate > 0 ? +rate : land.rate; }
/** Ссылка на норму страны; пустая, если пункта для неё нет. */
const ref = k => trRef(NR.ref[k] || '');
/** Та же ссылка в скобках после текста. */
const refIn = k => ref(k) ? ` (${ref(k)})` : '';

// ---------- деньги ----------
/** Округлить цену после пересчёта по курсу: две значащие цифры, без хвостов. */
const nice = v => { if (!v) return 0; const k = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 1), r = Math.round(v / k) * k; return land.cent ? Math.max(0.01, rnd(r, 0.01)) : Math.max(1, Math.round(r)); };
/** Сумма строки сметы: целая, а где деньги «дорогие» — с сотыми. */
const coin = v => land.cent ? rnd(v, 0.01) : Math.round(v);
/** Своя цена после пересчёта: три значащие цифры, чтобы не уйти далеко от вписанной. */
const near = v => { if (!v) return 0; const k = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 2), r = Math.round(v / k) * k, s = land.cent ? 0.01 : 0.1; return Math.max(s, rnd(r, s)); };
/** Вписанная цена: не мельче копейки. */
const cents = v => v > 0 ? Math.max(0.01, rnd(v, 0.01)) : v;
/** Число в колонке «Цена» или «Сумма»: где деньги «дорогие», всегда с копейками, иначе — только если они есть. */
const cell = v => (land.cent ? nfc : nf2).format(v);
const rateOf = id => id === 'KZ' ? 1 : id === land.id ? landRate : COUNTRY[id].rate;
// Память вписанной суммы: в какой стране и сколько вписал мастер ({ l, p, r }), чему равна сейчас (v, at). was — та же сумма до «числа не трогать».
// Каждый пересчёт идёт от вписанного числа, поэтому смена страны туда и обратно ничего не портит. Число поправили — память начинается заново.
const memOf = (v, m) => m && m.v === v && m.at === land.id && m.p > 0 && m.r > 0 && COUNTRY[m.l] ? m : { l: land.id, p: v, r: rateOf(land.id) };
/** Надо ли спрашивать про число при переезде в страну id: спрашиваем, только если его вписали здесь. */
const carryAsk = (v, m, id) => { if (!v) return false; const s = memOf(v, m); return s.l === land.id && !(s.was && s.was.l === id); };
/** Перенести число в страну id. Возвращает [число, память]. conv — пересчитать по курсу, round — как округлять (в деньгах новой страны). */
function carry(v, m, id, conv) {
  if (!v) return () => [v, null]; let s = memOf(v, m), r = round => round(s.p * s.r / (id === 'KZ' ? 1 : COUNTRY[id].rate)); const o = ({ l, p, r, was }) => ({ l, p, r, ...(was ? { was } : {}) });
  if (s.l === id) r = () => s.p; else if (s.was && s.was.l === id) { s = s.was; r = () => s.p; } else if (!conv && s.l === land.id) { s = { l: id, p: v, r: id === 'KZ' ? 1 : COUNTRY[id].rate, was: { l: s.l, p: s.p, r: s.r } }; r = () => v; }
  return round => { const n = r(round); return [n, { ...o(s), v: n, at: id }]; };
}

// ---------- телефон ----------
const telDial = c => Object.values(COUNTRY).find(x => x.id === c);
/** Цифры номера в виде страны: «7011234567» → «+7 (701) 123-45-67». */
function telFmt(c, d) { if (!d) return ''; let o = '', i = 0; for (const ch of c.mask) { if (ch !== '_') o += ch; else { if (i >= d.length) break; o += d[i++]; if (i === d.length) break; } } return o; }
/** Разобрать номер из любой записи: { c — страна, d — цифры без кода }. Не похоже на номер — null. */
function telParse(s, home = land) {
  s = String(s || '').trim(); const d = s.replace(/\D/g, ''); if (!d) return null; const seven = n => n.length > 10 ? null : { c: home.dial === '7' ? home : COUNTRY[n[0] === '7' ? 'KZ' : 'RU'], d: n }, ab = Object.values(COUNTRY).find(c => c.dial !== '7' && d.startsWith(c.dial));
  if (s[0] === '+') return d[0] === '7' ? seven(d.slice(1)) : ab && d.length - ab.dial.length <= ab.len ? { c: ab, d: d.slice(ab.dial.length) } : null;
  if (home.dial !== '7') { if (d.length === home.len) return { c: home, d }; if (home.trunk && d.length === home.len + home.trunk.length && d.startsWith(home.trunk)) return { c: home, d: d.slice(home.trunk.length) }; }
  if (d.length === 11 && /^[78]/.test(d)) return seven(d.slice(1)); if (ab && d.length === ab.dial.length + ab.len) return { c: ab, d: d.slice(ab.dial.length) }; if (home.dial === '7' && d.length === 10) return seven(d);
  return null;
}
/** Для показа: полный номер в виде своей страны, непонятный — как записан. */
const telTxt = s => { const p = telParse(s); return p && p.d.length === p.c.len ? telFmt(p.c, p.d) : String(s || ''); };
/** Для звонка и WhatsApp: только цифры с кодом страны. */
const telFull = s => { const p = telParse(s); return p ? p.c.dial + p.d : String(s || '').replace(/\D/g, ''); };
/** Поле ввода приводит номер к виду страны, пока его набирают. Непонятный или чужой номер не трогаем. */
function telType(v, home = land) {
  let raw = String(v || '').trim(); if (!raw) return ''; const only = raw.replace(/\D/g, ''); if (!only) return raw[0] === '+' ? '+' : ''; if (home.trunk && home.trunk !== only && home.trunk.startsWith(only)) return raw;
  if (raw[0] === '+') { const codes = Object.values(COUNTRY).filter(c => c.dial.startsWith(only) || only.startsWith(c.dial)), c = codes.find(c => only.startsWith(c.dial)); if (!c) return '+' + only; const k = c.dial === '7' && home.dial === '7' ? home : c, d = only.slice(c.dial.length); return !d ? k.head.trimEnd() : d.length > k.len ? '+' + only : telFmt(k, d); }
  let d = only; if (home.dial === '7' && /^8/.test(d)) d = d.slice(1); else if (home.dial === '7' && d.length === 11 && d[0] === '7') d = d.slice(1); else if (home.trunk && d.startsWith(home.trunk)) d = d.slice(home.trunk.length); else if (home.dial !== '7' && d.length > home.len && d.startsWith(home.dial)) d = d.slice(home.dial.length);
  return !d ? raw : d.length > home.len ? raw : telFmt(home, d);
}
