'use strict';
// Готовые планировки для нового объекта и два примера, которые видны при первом запуске.

const Demo = {
  room(p, f, type, t, x, y, w, h) { const r = { id: uid(), f, type, t, pts: Geo.rect(w, h, x, y).map(q => P(rnd(q.x, 0.001), rnd(q.y, 0.001))) }; p.rooms.push(r); return r; },
  /** Проём: стены прямоугольника 0 — верх, 1 — право, 2 — низ, 3 — лево; at — координата середины вдоль стены. */
  open(p, r, kind, wall, at, w, o) { const f = Geo.frame(r.pts, wall), u = Math.abs(f.dx) > 0.5 ? (at - f.a.x) * f.dx : (at - f.a.y) * f.dy, x = Object.assign({ id: uid(), room: r.id, wall, u: rnd(u), w, kind }, o); p.opens.push(x); return x; },
  PLANS: {
    f0(R, O) {
      const kit = R('f1', 'kitchen', tr`Кухня-гостиная`, 0, 0, 5.6, 3.9), hall = R('f1', 'hall', tr`Прихожая`, 0, 4.02, 3.3, 1.8); const bath = R('f1', 'bath', tr`Ванная`, 3.42, 4.02, 2.18, 1.8);
      O(hall, 'door', 3, 4.95, 0.9); O(kit, 'pass', 2, 1.6, 1.1); O(bath, 'door', 3, 4.6, 0.7, { flip: true }); O(kit, 'win', 0, 1.5, 1.4); O(kit, 'win', 0, 4.1, 1.8);
    },
    f1(R, O) {
      const kit = R('f1', 'kitchen', tr`Кухня`, 0, 0, 2.9, 3.6), liv = R('f1', 'room', tr`Зал`, 3.02, 0, 4.7, 3.6), hall = R('f1', 'hall', tr`Прихожая`, 0, 3.72, 4.5, 1.7), bath = R('f1', 'bath', tr`Ванная`, 4.62, 3.72, 2.0, 1.7), st = R('f1', 'store', tr`Гардероб`, 6.74, 3.72, 0.98, 1.7), bal = R('f1', 'balcony', tr`Балкон`, 3.02, -1.32, 4.7, 1.2);
      O(hall, 'door', 3, 4.6, 0.9); O(kit, 'door', 2, 2.1, 0.8); O(liv, 'door', 2, 3.75, 0.8); O(bath, 'door', 3, 4.7, 0.7, { flip: true }); O(st, 'door', 0, 7.23, 0.7); O(liv, 'door', 0, 3.9, 0.8, { flip: true }); O(liv, 'win', 0, 5.8, 1.8); O(kit, 'win', 0, 1.45, 1.4); O(bal, 'win', 0, 5.4, 3.8);
    },
    f2(R, O) {
      const kit = R('f1', 'kitchen', tr`Кухня`, 0, 0, 3.4, 3.6), liv = R('f1', 'room', tr`Зал`, 3.52, 0, 5.2, 3.6), hall = R('f1', 'hall', tr`Прихожая`, 0, 3.72, 4.9, 1.5), bed = R('f1', 'room', tr`Спальня`, 5.02, 3.72, 3.7, 3.8), bath = R('f1', 'bath', tr`Ванная`, 0, 5.34, 2.3, 2.18), wc = R('f1', 'wc', tr`Туалет`, 2.42, 5.34, 1.08, 2.18), st = R('f1', 'store', tr`Гардероб`, 3.62, 5.34, 1.28, 2.18), bal = R('f1', 'balcony', tr`Балкон`, 3.52, -1.32, 5.2, 1.2);
      O(hall, 'door', 3, 4.47, 0.9); O(kit, 'door', 2, 2.5, 0.8); O(liv, 'door', 2, 4.25, 0.9); O(bed, 'door', 3, 4.5, 0.8, { flip: true }); O(bath, 'door', 0, 1.7, 0.7); O(wc, 'door', 0, 2.96, 0.7); O(st, 'door', 0, 4.26, 0.7);
      O(liv, 'door', 0, 4.4, 0.8, { flip: true }); O(liv, 'win', 0, 6.6, 1.8); O(kit, 'win', 0, 1.7, 1.5); O(bed, 'win', 1, 5.6, 1.6); O(bal, 'win', 0, 6.1, 4.2);
    },
    f3(R, O) {
      const kit = R('f1', 'kitchen', tr`Кухня`, 0, 0, 3.2, 3.9), liv = R('f1', 'room', tr`Зал`, 3.32, 0, 5.2, 3.9), hall = R('f1', 'hall', tr`Прихожая`, 0, 4.02, 8.52, 1.5), bed = R('f1', 'room', tr`Спальня`, 8.64, 1.5, 3.4, 4.02), kid = R('f1', 'room', tr`Детская`, 4.96, 5.64, 3.56, 3.5), bath = R('f1', 'bath', tr`Ванная`, 0, 5.64, 2.3, 2.3), wc = R('f1', 'wc', tr`Туалет`, 2.42, 5.64, 1.1, 2.3), st = R('f1', 'store', tr`Гардероб`, 3.64, 5.64, 1.2, 2.3), bal = R('f1', 'balcony', tr`Балкон`, 3.32, -1.32, 5.2, 1.2);
      O(hall, 'door', 3, 4.77, 0.9); O(kit, 'door', 2, 2.3, 0.8); O(liv, 'door', 2, 4.2, 0.9); O(bed, 'door', 3, 4.7, 0.8, { flip: true }); O(kid, 'door', 0, 5.6, 0.8); O(bath, 'door', 0, 1.7, 0.7); O(wc, 'door', 0, 2.97, 0.7); O(st, 'door', 0, 4.24, 0.7);
      O(liv, 'door', 0, 4.2, 0.8, { flip: true }); O(liv, 'win', 0, 6.4, 1.8); O(kit, 'win', 0, 1.6, 1.5); O(bed, 'win', 1, 3.2, 1.8); O(kid, 'win', 2, 6.7, 1.6); O(bal, 'win', 0, 5.9, 4.2);
    },
    h1(R, O) {
      const kl = R('f1', 'kitchen', tr`Кухня-гостиная`, 0, 0, 5.4, 5.6), bath = R('f1', 'bath', tr`Санузел`, 5.52, 0, 2.4, 2.6), tech = R('f1', 'tech', tr`Котельная`, 8.04, 0, 2.28, 2.6), hall = R('f1', 'hall', tr`Холл`, 5.52, 2.72, 4.8, 2), b1 = R('f1', 'room', tr`Спальня`, 5.52, 4.84, 4.8, 3.8), b2 = R('f1', 'room', tr`Детская`, 0, 5.72, 5.4, 2.92), ter = R('f1', 'out', tr`Крыльцо`, 10.44, 2.72, 1.8, 2);
      O(hall, 'door', 1, 3.7, 1, { flip: true }); O(kl, 'pass', 1, 3.7, 1.2); O(bath, 'door', 2, 6.9, 0.8); O(tech, 'door', 2, 9.1, 0.8); O(b1, 'door', 0, 7, 0.8); O(b2, 'door', 0, 4.5, 0.8); O(kl, 'win', 3, 2.8, 2); O(kl, 'win', 0, 2.7, 1.8); O(b1, 'win', 1, 6.8, 1.8); O(b2, 'win', 2, 2.7, 1.8); O(tech, 'win', 1, 1.3, 0.8);
    },
    h2(R, O) {
      const kl = R('f1', 'kitchen', tr`Кухня-гостиная`, 0, 0, 5.6, 5.4), hall = R('f1', 'hall', tr`Холл`, 5.72, 2.72, 4.2, 2.68), bath = R('f1', 'bath', tr`Санузел`, 5.72, 0, 2.2, 2.6), tech = R('f1', 'tech', tr`Котельная`, 8.04, 0, 1.88, 2.6), cab = R('f1', 'room', tr`Кабинет`, 5.72, 5.52, 4.2, 3.2), ter = R('f1', 'out', tr`Терраса`, 0, 5.52, 5.6, 2.4);
      O(hall, 'door', 1, 3.6, 1, { flip: true }); O(kl, 'pass', 1, 3.9, 1.2); O(bath, 'door', 2, 7.2, 0.8); O(tech, 'door', 2, 9, 0.8); O(cab, 'door', 0, 7.2, 0.9); O(kl, 'door', 2, 4.2, 1.4, { two: 1 }); O(kl, 'win', 3, 2.7, 2); O(kl, 'win', 0, 2.6, 1.8); O(cab, 'win', 1, 7.1, 1.6); O(tech, 'win', 1, 1.3, 0.8);
      const h2 = R('f2', 'hall', tr`Холл 2 этажа`, 5.72, 2.72, 4.2, 2.68), b1 = R('f2', 'room', tr`Спальня`, 0, 0, 5.6, 3.6), b2 = R('f2', 'room', tr`Детская`, 0, 3.72, 5.6, 3.4), b3 = R('f2', 'room', tr`Гостевая спальня`, 5.72, 5.52, 4.2, 3.2), sb = R('f2', 'bath', tr`Ванная`, 5.72, 0, 4.2, 2.6);
      O(b1, 'door', 1, 3.1, 0.8, { flip: true }); O(b2, 'door', 1, 4.6, 0.8); O(b3, 'door', 0, 7.2, 0.8); O(sb, 'door', 2, 8.4, 0.8); O(b1, 'win', 3, 1.8, 1.8); O(b2, 'win', 3, 5.4, 1.6); O(b3, 'win', 1, 7.1, 1.6); O(sb, 'win', 0, 7.8, 0.8); O(h2, 'win', 1, 4.1, 1.2);
    },
  },
  /** Планировка без точек: f0–f3 — квартиры, h1, h2 — дома. */
  make(k) {
    const house = k[0] === 'h', p = newProject({ kind: house ? 'house' : 'flat', floors: k === 'h2' ? [{ id: 'f1', t: tr`1 этаж` }, { id: 'f2', t: tr`2 этаж` }] : [{ id: 'f1', t: tr`1 этаж` }] });
    Demo.PLANS[k]((...a) => Demo.room(p, ...a), (...a) => Demo.open(p, ...a)); return p;
  },
  flat() { const p = Object.assign(Demo.make('f2'), { id: 'demo-flat', name: tr`Квартира, пример`, demo: true }); p.client.name = tr`Заказчик, пример`; p.client.addr = tr`Астана, 2 комнаты`; Object.assign(p.set, { kw: 11, wall: 'concrete' }); Auto.all(p);
    p.stages = makeStages('p343'); const [a, b] = p.stages, x = stageCalc(p, Calc.run(p, prices()).est).list[0]; a.todo.forEach(y => { y.on = true; }); b.st = 'work'; b.todo[0].on = true; p.pays = [{ id: 'demo-pay', sum: x.sum, t: '', way: 'Kaspi', st: a.id, at: Date.now() - 4 * 864e5 }]; p.status = 'work'; return p; },
  house() { const p = Object.assign(Demo.make('h2'), { id: 'demo-house', name: tr`Дом, пример`, demo: true, status: 'wait' }); p.client.name = tr`Заказчик, пример`; p.client.addr = tr`Астана, 2 этажа`; Object.assign(p.set, { ph: 3, kw: 15, wall: 'gas', H: 2.9, over: true, spd: true, fire: true, meter: true, inLen: 18 }); Auto.all(p); Auto.master(p); p.gs['L:f1:o'] = { ctl: 'time' }; p.updated -= 1000; return p; },
};
