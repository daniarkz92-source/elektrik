'use strict';
// Электрические расчёты для квартир и домов. Только медь, сети 220 и 380 В.
// Каждая таблица подписана источником: электрик должен видеть, откуда число. Ссылки и числа, которые у стран разные, лежат в country.js.
//
// Источники:
//  ПУЭ РК — Правила устройства электроустановок Республики Казахстан, приказ № 230 от 20.03.2015, редакция 2022 года:
//    прил. 1, табл. 3, 4, 6 — поправка на температуру и длительные токи, табл. 139 — наименьшие сечения;
//    пп. 2069–2070, 2082, 2096, 2106–2111 — розетки, выключатели, ванная; пп. 2122–2124 — счётчик; пп. 2131–2147 — УЗО и уравнивание;
//  СН РК 4.04-23-2004 — пп. 9.6 (номиналы автоматов), 12.27 (сколько розеток), прим. к табл. 5 (плита 5,8 кВт);
//  СП 256.1325800.2016, табл. 7.2 — коэффициент спроса квартиры по заявленной мощности;
//  ГОСТ Р 50571.5.52, табл. G.52.1 — потеря напряжения, табл. B.52.17 — кабели пучком;
//  ВСН 59-88, п. 7.5 — перекос фаз в щитке;
//  МЭК 60364-4-43 — условие Iрасч ≤ Iавт ≤ Iкаб.

const U1 = 220, U3 = 380, SQ3 = Math.sqrt(3);
const SECT = [1.5, 2.5, 4, 6, 10, 16, 25, 35];
const BR = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100];

// Допустимый ток, А. Берём столбец трёхжильного кабеля: он строже двухжильного и годится для 3 и 5 жил.
const LAYS = {
  air: { t: tr`Под штукатуркой или за потолком`, get src() { return ref('air'); }, t0: 25, i: { 1.5: 19, 2.5: 25, 4: 35, 6: 42, 10: 55, 16: 75, 25: 95, 35: 120 } },
  pipe: { t: tr`В трубе или гофре`, get src() { return ref('pipe'); }, t0: 25, i: { 1.5: 15, 2.5: 21, 4: 27, 6: 34, 10: 50, 16: 70, 25: 85, 35: 100 } },
  ground: { t: tr`В земле`, get src() { return ref('ground'); }, t0: 15, i: { 1.5: 27, 2.5: 38, 4: 49, 6: 60, 10: 90, 16: 115, 25: 150, 35: 180 } },
};
// ПУЭ РК, прил. 1, табл. 3, жила 65 °C
const KT = { 25: { 5: 1.22, 10: 1.17, 15: 1.12, 20: 1.06, 25: 1, 30: 0.94, 35: 0.87, 40: 0.79, 45: 0.71, 50: 0.61 }, 15: { 5: 1.10, 10: 1.05, 15: 1, 20: 0.95, 25: 0.89, 30: 0.84, 35: 0.77, 40: 0.71, 45: 0.63, 50: 0.55 } };
// ГОСТ Р 50571.5.52, табл. B.52.17, строка 1: столько нагруженных кабелей лежит вплотную
const KB = { 1: 1, 2: 0.8, 3: 0.7, 4: 0.65, 5: 0.6, 6: 0.57, 7: 0.54, 8: 0.52, 9: 0.5 };
// Какой автомат ставим на какой кабель, если мастер не выбрал сам. Пары проходят по всем трём таблицам выше.
const PAIR = { 1.5: 10, 2.5: 16, 4: 25, 6: 32, 10: 50, 16: 63 };
// СП 256.1325800.2016, табл. 7.2
const KS = [[14, 0.8], [20, 0.65], [30, 0.6], [40, 0.55], [50, 0.5], [60, 0.48], [70, 0.45]];
// Верхняя граница мгновенного расцепления, кратность к номиналу
const TRIP = { B: 5, C: 10, D: 20 };
// Медные гильзы ГМЛ: номер (сечение) и диаметр отверстия, мм. Плотная укладка одинаковых жил в круг: во сколько раз пучок толще жилы
const SLEEVE = [[4, 3], [6, 4], [10, 5], [16, 6]], PACK = { 1: 1, 2: 2, 3: 2.1547, 4: 2.4142, 5: 2.7013, 6: 3, 7: 3, 8: 3.3048 };
const RHO = 0.0225, LAM = 0.00008; // Ом·мм²/м (нагретая медь) и Ом/м

const El = {
  /** Расчётный ток, А. */
  ib: (kw, ph = 1, cos = 1) => kw * 1000 / (ph === 3 ? SQ3 * U3 * cos : U1 * cos),
  /** Мощность по току, кВт. */
  kw: (a, ph = 1, cos = 1) => a * (ph === 3 ? SQ3 * U3 * cos : U1 * cos) / 1000,
  /** Сколько держит кабель, А. */
  iz(s, lay = 'air', temp = null, bundle = 1) {
    const L = LAYS[lay], base = L.i[s]; if (!base) return 0;
    const kt = temp == null ? 1 : El.kt(L.t0, temp), kb = KB[clamp(Math.round(bundle), 1, 9)];
    return base * kt * kb;
  },
  kt(t0, temp) { const T = KT[t0], ks = Object.keys(T).map(Number), t = clamp(temp, ks[0], ks[ks.length - 1]); for (let i = 0; i + 1 < ks.length; i++) if (t <= ks[i + 1]) return T[ks[i]] + (T[ks[i + 1]] - T[ks[i]]) * (t - ks[i]) / (ks[i + 1] - ks[i]); return T[ks[ks.length - 1]]; },
  breaker: ib => BR.find(n => n >= ib - 1e-6) || null,
  /** Наименьшее сечение, которое держит автомат In. */
  sect: (inom, lay = 'air', temp = null, bundle = 1, min = 1.5) => SECT.find(s => s >= min && El.iz(s, lay, temp, bundle) >= inom - 1e-6) || null,
  /** Пара «автомат + кабель» с запасом для домашней линии. */
  pair(ib, min = 1.5) {
    for (const s of SECT) { if (s < min || !PAIR[s]) continue; if (PAIR[s] >= ib - 1e-6) return { s, in: PAIR[s] }; }
    return null;
  },
  /** Наибольший автомат, который разрешает кабель. */
  maxBr: (s, lay = 'air') => [...BR].reverse().find(n => n <= El.iz(s, lay) + 1e-6) || 0,
  /** Потеря напряжения, % от 220 В: ГОСТ Р 50571.5.52, прил. G. */
  drop(ib, len, s, ph = 1, cos = 1) { const sin = Math.sqrt(Math.max(0, 1 - cos * cos)), b = ph === 3 ? 1 : 2; return 100 * b * (RHO * len / s * cos + LAM * len * sin) * ib / U1; },
  dropMax: kind => kind === 'light' ? 3 : 5,
  lenMax: (ib, s, ph, lim, cos = 1) => lim / El.drop(ib, 1, s, ph, cos),
  /** Своя утечка линии, мА: ПУЭ РК, п. 2142 — 0,4 мА на 1 А и 0,01 мА на 1 м фазного провода. */
  leak: (ib, len) => 0.4 * ib + 0.01 * len,
  leakMax: ma => ma / 3,
  /** Коэффициент спроса квартиры по сумме мощностей. */
  ks(kw) { if (kw <= KS[0][0]) return KS[0][1]; for (let i = 0; i + 1 < KS.length; i++) { const [a, ka] = KS[i], [b, kb] = KS[i + 1]; if (kw <= b) return ka + (kb - ka) * (kw - a) / (b - a); } return KS[KS.length - 1][1]; },
  /** Вводной автомат по выделенной мощности. */
  main: (kw, ph) => El.breaker(El.ib(kw, ph)),
  /** Самая длинная линия, на которой автомат сработает при замыкании на PE за 0,4 с (упрощённо, без сопротивления сети). */
  lenTrip: (inom, s, ch = 'C') => 0.8 * U1 * s / (RHO * 2 * TRIP[ch] * inom),
  /** Диаметр однопроволочной жилы, мм. */
  dia: s => Math.sqrt(4 * s / Math.PI),
  /** Диаметр круга, в который войдёт пучок жил с диаметрами ds: раздвигаем кружки, пока не перестанут налезать друг на друга. */
  bundle(ds) {
    const d = [...ds].sort((a, b) => b - a), n = d.length; if (!n) return 0; if (d[0] - d[n - 1] < 1e-9 && PACK[n]) return d[0] * PACK[n];
    let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, r = d.map(x => x / 2);
    const fits = R => { for (let k = 0; k < 12; k++) { const p = r.map(q => { const a = rand() * 6.2832, l = Math.sqrt(rand()) * (R - q); return [l * Math.cos(a), l * Math.sin(a)]; }); for (let it = 0; it < 160; it++) { let bad = 0; for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) { const x = p[i][0] - p[j][0], y = p[i][1] - p[j][1], l = Math.hypot(x, y) || 1e-6, o = r[i] + r[j] - l; if (o > 0) { bad = Math.max(bad, o); const m = o / l / 2; p[i][0] += x * m; p[i][1] += y * m; p[j][0] -= x * m; p[j][1] -= y * m; } } const l = Math.hypot(p[i][0], p[i][1]), o = l + r[i] - R; if (o > 0) { bad = Math.max(bad, o); p[i][0] *= 1 - o / l; p[i][1] *= 1 - o / l; } } if (bad < d[0] * .004) return true; } } return false; };
    let a = Math.max(d[0] + (d[1] || 0), Math.sqrt(sum(d, x => x * x))) / 2, b = sum(d) / 2; for (let i = 0; i < 9 && b - a > d[0] * .005; i++) { const m = (a + b) / 2; if (fits(m)) b = m; else a = m; } return b * 2;
  },
  /** Гильза под жилы: k = { сечение: сколько жил }. fill — какую часть отверстия займёт медь. */
  sleeve(k) { const L = Object.entries(k).flatMap(([s, n]) => Array(Math.max(0, Math.round(n) || 0)).fill(+s)); if (L.length < 2 || L.length > 8) return { n: L.length }; const d = El.bundle(L.map(El.dia)), s = sum(L), g = SLEEVE.find(x => x[1] >= d - 0.005); return { n: L.length, d, s, no: g && g[0], hole: g && g[1], fill: g && s / (Math.PI * g[1] * g[1] / 4) }; },
  /** Номинал УЗО: не меньше вводного автомата. */
  rcdIn: inom => [25, 40, 63, 80, 100].find(n => n >= inom) || 100,
  /** Сколько розеток положено в комнате по нормам страны: country.js. per — периметр, м. */
  sockMin(type, area, per) { const f = NR.sock[type]; return typeof f === 'function' ? f(area, per != null ? per : 4 * Math.sqrt(area)) : 0; },
};

if (typeof module !== 'undefined') module.exports = { U1, U3, SECT, BR, LAYS, KT, KB, PAIR, KS, TRIP, El };
