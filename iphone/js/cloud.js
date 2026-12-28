'use strict';
// Копия объектов и цен в аккаунте Claude. Работает, только когда программа открыта по ссылке claude.ai:
// тогда объекты видны и на телефоне, и на компьютере. Без аккаунта всё остаётся на устройстве.
// У каждого объекта своя запись { u — когда изменён, d — объект, x — удалён }; побеждает более поздняя.

const Cloud = {
  col: null, ready: false, busy: false, fails: 0, timer: 0, seen: new Map(), mark: '',
  on: () => !!Cloud.col && Cloud.ready,
  /** Общее для всех устройств: свои цены и подпись в документах. Тема и «скрыть суммы» у каждого свои. */
  common: () => ({ prices: S.prices.filter(x => x.own || x.custom), company: S.settings.company, phone: S.settings.phone, req: S.settings.req || {}, color: S.settings.color, look: 2, country: S.settings.country, rate: S.settings.rate }),
  key: () => JSON.stringify(Cloud.common()),

  async start() {
    try {
      if (!window.claude?.use) return; const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
      const id = await user.id(); if (!id) return; Cloud.col = db.collection('data/users/' + id);
      Cloud.col.onSnapshot(s => Cloud.take(s), () => { Cloud.col = null; });
    } catch (e) { Cloud.col = null; }
  },

  /** Принять записи из аккаунта: берём только то, что новее здешнего. */
  take(snap) {
    let ch = false; const gone = S.gone;
    for (const doc of snap.docs) {
      const v = doc.data(); if (!v || !(v.u > 0)) continue;
      if (doc.id === 'main') {
        Cloud.seen.set('main', v.u); if (v.u <= S.su || !v.d) continue;
        if (COUNTRY[v.d.country]) { S.settings.country = v.d.country; S.settings.rate = v.d.rate; useLand(); } S.prices = mergePrices(clone(v.d.prices || [])); for (const k of ['company', 'phone', ...(v.d.look ? ['color'] : [])]) if (typeof v.d[k] === 'string') S.settings[k] = v.d[k]; if (v.d.req && typeof v.d.req === 'object') S.settings.req = clone(v.d.req);
        S.su = v.u; Cloud.mark = Cloud.key(); priceMap = null; Calc.rev++; ch = true; continue;
      }
      if (!doc.id.startsWith('p-')) continue; const id = doc.id.slice(2), L = proj(id); Cloud.seen.set(id, v.u);
      if (v.u <= (L ? L.updated || 0 : gone[id] || 0)) continue;
      if (v.x) { if (L) { S.projects.splice(S.projects.indexOf(L), 1); ch = true; } gone[id] = v.u; continue; }
      if (!v.d || v.d.id !== id || !Array.isArray(v.d.rooms)) continue;
      // объект меняем на месте: на него ссылаются открытый план и листы
      const q = Obj.fix(clone(v.d)); if (L) { for (const k in L) delete L[k]; Object.assign(L, q); } else S.projects.push(q); delete gone[id]; Calc.memo.delete(id); ch = true;
    }
    if (ch) { store(); if (!$('.mask') && !Ed.drag && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) render(); }
    if (!snap.metadata.fromCache) { Cloud.ready = true; Cloud.push(); }
  },

  /** Что ещё не записано в аккаунт. */
  next() {
    const seen = id => Cloud.seen.get(id) || 0;
    if (S.su > seen('main')) return { doc: 'main', id: 'main', u: S.su, d: Cloud.common() };
    for (const p of S.projects) if (p.updated > 9 && p.updated > seen(p.id)) return { doc: 'p-' + p.id, id: p.id, u: p.updated, d: p };
    for (const id in S.gone) if (!proj(id) && seen(id) && S.gone[id] > seen(id)) return { doc: 'p-' + id, id, u: S.gone[id], x: true };
    return null;
  },
  /** Записать изменения по одному; если нет связи, повторить позже. */
  async push() {
    if (!Cloud.on() || Cloud.busy) return; Cloud.busy = true; clearTimeout(Cloud.timer);
    try {
      for (let w; Cloud.col && (w = Cloud.next());) {
        const body = w.x ? { u: w.u, x: true } : { u: w.u, d: clone(w.d) };
        if (new Blob([JSON.stringify(body)]).size > 250000) { Cloud.seen.set(w.id, Infinity); toast(tr`Объект очень большой: сохраните копию в Настройках`); continue; }
        await Cloud.col.doc(w.doc).set(body); if (!(Cloud.seen.get(w.id) > w.u)) Cloud.seen.set(w.id, w.u); Cloud.fails = 0;
      }
    } catch (e) {
      if (['unavailable', 'resource_exhausted'].includes(e?.code) && Cloud.fails++ < 8) Cloud.timer = setTimeout(Cloud.push, 15000 * Cloud.fails);
      else if (e?.code === 'quota_exceeded') toast(tr`Место в аккаунте закончилось: сохраните копию в Настройках`); else if (e?.code !== 'unavailable') Cloud.col = null;
    }
    Cloud.busy = false;
  },
  soon() { if (!Cloud.on()) return; clearTimeout(Cloud.timer); Cloud.timer = setTimeout(Cloud.push, 1200); },
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Cloud.push(); });
