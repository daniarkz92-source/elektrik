'use strict';
// Код активации. У каждого телефона свой код из восьми знаков, мастер отправляет его продавцу и получает ответный код.
// Ответный код подписан ключом продавца, программа проверяет подпись сама, без интернета. Закрытого ключа здесь нет.
// Спрашиваем только в приложениях для Android и айфона: ссылку Claude открывает один владелец.

const Lic = {
  KEY: 'elektrik.lic', ABC: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', SELLER: '77478488463', SELLER_T: '8 747 848 84 63',
  PUB: { kty: 'EC', crv: 'P-256', x: '4XhXC8bp04viAMJfdU91nHAWzGwPH7oILwYk_K25jm0', y: 'OtbzF2EeQFMc1CXJK-evL-_3eeUB6HKdBfV26L3ZwxU' },
  d: null, state: '', end: null, // d: { dev — код телефона, code — ответный код, day — самый поздний день, который видела программа }
  today: () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000),
  show: s => s.slice(0, 4) + '-' + s.slice(4),
  /** Вторая запись, в базе: обычная память изредка пропадает, а с ней пропал бы и код. */
  base: (mode, f) => new Promise((ok, no) => {
    const q = indexedDB.open('elektrik-lic', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = () => no(q.error);
    q.onsuccess = () => { const t = q.result.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => { q.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { q.result.close(); no(t.error); }; };
  }),
  save() { try { localStorage.setItem(Lic.KEY, JSON.stringify(Lic.d)); } catch (e) { } Lic.base('readwrite', b => b.put({ ...Lic.d }, 'lic')).catch(() => { }); },
  async load() {
    let d = null; const good = x => x && typeof x.dev === 'string' && x.dev.length === 8; try { d = JSON.parse(localStorage.getItem(Lic.KEY)); } catch (e) { }
    if (!good(d)) try { d = await Promise.race([Lic.base('readonly', b => b.get('lic')), new Promise((_, no) => setTimeout(no, 1500))]); } catch (e) { d = null; }
    if (!good(d)) d = { dev: [...crypto.getRandomValues(new Uint8Array(8))].map(x => Lic.ABC[x & 31]).join('') };
    Lic.d = d; Lic.save();
  },
  /** Проверить ответный код для телефона dev: { end — последний день, 0 — навсегда, code } или null. Код можно вставить вместе со всем сообщением. */
  async check(text, dev) {
    const s = String(text || ''), m = s.match(/E([0-9a-z]+)-([\w-]{86})/) || s.replace(/\s/g, '').match(/E([0-9a-z]+)-([\w-]{86})/); if (!m) return null;
    try {
      const sig = Uint8Array.from(atob(m[2].replace(/-/g, '+').replace(/_/g, '/') + '=='), c => c.charCodeAt(0)), end = parseInt(m[1], 36), key = await crypto.subtle.importKey('jwk', Lic.PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, new TextEncoder().encode(`ELEKTRIK1|${dev}|${end}`)) ? { end, code: m[0] } : null;
    } catch (e) { return null; }
  },
  async test() {
    const d = Lic.d, now = Math.max(d.day || 0, Lic.today()); if (now !== d.day) { d.day = now; Lic.save(); }
    const r = d.code ? await Lic.check(d.code, d.dev) : null; Lic.end = r ? r.end : null; Lic.state = !r ? 'no' : r.end && r.end < now ? 'old' : 'ok'; return Lic.state === 'ok';
  },
  async start() {
    if (!Host) return; await Lic.load(); if (!await Lic.test()) Lic.lock(); else if (cur()?.t === 'settings') render();
    document.addEventListener('visibilitychange', async () => { if (!document.hidden && Lic.end && !await Lic.test()) Lic.lock(); });
  },
  wa: () => `https://wa.me/${Lic.SELLER}?text=${encodeURIComponent(tr`Здравствуйте! Нужен код активации для программы «Электрик». Код телефона: ${Lic.show(Lic.d.dev)}`)}`,
  /** Экран, который закрывает программу, пока нет кода. */
  lock() {
    if ($('.lock')) return; const d = document.createElement('div'), old = Lic.state === 'old', safari = Host.iphone && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone; d.className = 'guide lock'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', tr`Активация`);
    d.innerHTML = `<div class="gh">${mark()}<h1>${tr`Электрик`}</h1><p>${old ? tr`Срок кода закончился. Объекты и цены на месте: они откроются, как только введёте новый код.` : tr`Программа работает по коду активации. Он вводится один раз.`}</p></div>
    ${safari ? `<div class="note">${tr`Сначала поставьте программу на экран «Домой» и откройте её оттуда: в Safari код телефона другой.`}</div>` : ''}
    <div class="card stack"><b>${tr`1. Отправьте продавцу код телефона`}</b><button class="lcode" data-l="copy" aria-label="${tr`Скопировать код телефона`}">${Lic.show(Lic.d.dev)}${I.copy}</button><a class="btn p" style="text-decoration:none" href="${esc(Lic.wa())}" target="_blank" rel="noopener">${tr`Отправить в WhatsApp`}</a><span class="sm">${tr`Или напишите на номер ${Lic.SELLER_T}`}</span></div>
    <div class="card stack"><b>${tr`2. Вставьте код, который он пришлёт`}</b><textarea class="in" id="lcIn" rows="3" placeholder="E0-…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${tr`Код активации`}"></textarea><span class="sm" id="lcErr" role="alert" style="color:var(--red);font-weight:600" hidden></span><button class="btn p" data-l="ok">${tr`Активировать`}</button></div>
    <div class="chips" style="justify-content:center">${Object.entries(LANGS).map(([k, t]) => `<button class="chip ${k === LANG ? 'on' : ''}" lang="${k}" data-l="lang" data-k="${k}">${t}</button>`).join('')}</div>`;
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-l]'); if (!b) return; const k = b.dataset.l; if (k === 'copy') return void copyText(Lic.show(Lic.d.dev)); if (k === 'lang') return void setLang(b.dataset.k);
      const err = $('#lcErr'), say = t => { err.textContent = t; err.hidden = !t; }, v = $('#lcIn').value; say(''); if (!v.trim()) return say(tr`Вставьте код из сообщения`);
      const r = await Lic.check(v, Lic.d.dev); if (!r) return say(tr`Код не подошёл. Скопируйте сообщение продавца целиком. Код должен быть для телефона ${Lic.show(Lic.d.dev)}`);
      Lic.d.code = r.code; Lic.save(); if (!await Lic.test()) return say(tr`Срок этого кода уже закончился`);
      d.remove(); document.body.style.overflow = ''; render(); toast(r.end ? tr`Программа активирована` : tr`Программа активирована навсегда`);
    });
    document.body.style.overflow = 'hidden'; document.body.append(d);
  },
  /** Раздел в Настройках. */
  about: () => !Host || Lic.state !== 'ok' ? '' : `<h2>${tr`Активация`}</h2><div class="card row"><span class="ic">${I.ok}</span><span class="f1"><b>${Lic.end ? tr`Активирована до ${dayTxt(new Date(Lic.end * 86400000 + 43200000), true)}` : tr`Активирована навсегда`}</b><br><span class="sm">${tr`Код телефона ${Lic.show(Lic.d.dev)}`}</span></span></div>`,
};
