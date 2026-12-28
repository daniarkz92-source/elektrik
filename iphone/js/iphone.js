'use strict';
// Программа на экране «Домой» айфона: те же страницы с сайта, но без строки Safari и без интернета.
// Файлы держит sw.js. Он же при каждом открытии сам берёт новую версию с сайта, спрашивать мастера не о чем.
// Данные пишем дважды, в обычную память и в базу, и при запуске берём то, что новее.
// Подключается, только когда на странице стоит data-app="iphone"; в приложении для Android и по ссылке Claude этого нет.

function iphoneHost() {
  const KEY = 'faza.v1', AT = KEY + '.at', PLACE = KEY + '.place', SKIP = KEY + '.skip', KEEP = 14, HALF = 1800000; // KEY тот же, что в app.js
  const ua = navigator.userAgent, root = document.documentElement, sw = navigator.serviceWorker;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), alone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const z = x => String(x).padStart(2, '0'), dstr = t => { const d = new Date(t); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

  // ---------- данные ----------
  let raw = null, at = 0, days = [], db = null, busy = false, again = false, ls = true, told = false;
  const base = () => db || (db = new Promise((ok, no) => { const q = indexedDB.open('elektrik-data', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
  const tx = async (mode, f) => { const d = await base(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(tr`долго`)), ms))]); // база на айфоне изредка не отвечает: открываемся и без неё
  const putDay = (d, s) => { days = [d, ...days.filter(x => x !== d)].sort().reverse(); const old = days.splice(KEEP); return tx('readwrite', b => { for (const x of old) b.delete('day:' + x); return b.put(s, 'day:' + d); }).catch(() => { }); };
  /** Вторая запись, в базу. Пока пишется одна, следующие ждут и ложатся одной, последней. */
  const flush = async () => {
    if (busy) { again = true; return; } busy = true; let ok = false;
    try { await tx('readwrite', b => b.put({ at, s: raw }, 'now')); ok = true; } catch (e) { }
    if (ok) told = false; else if (!ls && !told) { told = true; toast(tr`Память телефона заполнена: освободите место, иначе правки не сохранятся`); }
    busy = false; if (again) { again = false; flush(); }
  };

  /** Программа простояла открытой: берём новую версию, когда к ней вернулись, пока мастер ничего не нажал. */
  let away = 0, hands = 0; addEventListener('pointerdown', () => { hands = Date.now(); }, true);
  const back = () => {
    const w = sw && sw.controller; if (!w || !away || Date.now() - away < HALF) return; const from = Date.now(), c = new MessageChannel();
    c.port1.onmessage = e => { if (e.data && e.data !== root.dataset.v && hands < from && !$('.mask') && !document.hidden) { H.leave(); location.reload(); } }; w.postMessage('fresh', [c.port2]);
  };

  const H = {
    iphone: true, open: false, get dark() { return mq.matches; }, paint() { },
    /** Прочитать базу до первого экрана: она бывает новее обычной памяти, когда телефон закрыл программу раньше времени. Отставшую запись догоняем. */
    ready: (async () => {
      raw = get(KEY); at = +get(AT) || (raw ? 1 : 0);
      try { const [now, keys] = await soon(Promise.all([tx('readonly', b => b.get('now')), tx('readonly', b => b.getAllKeys())]), 2500); if (now && now.at > at) { raw = now.s; at = now.at; ls = put(KEY, raw) && put(AT, String(at)); } else if (raw && !(now && now.at === at)) flush(); days = keys.filter(k => k.startsWith('day:')).map(k => k.slice(4)).sort().reverse(); } catch (e) { db = null; }
    })(),
    read: () => raw,
    write(s) { if (s === raw && ls) return true; const t = Date.now(); if (raw && at > 1 && dstr(at) !== dstr(t)) putDay(dstr(at), raw); raw = s; at = t; ls = put(KEY, s) && put(AT, String(t)); flush(); return true; },
    days: () => days.slice(), day: d => tx('readonly', b => b.get('day:' + d)), keepDay() { const t = new Date(); return putDay(`${dstr(t)}-${z(t.getHours())}${z(t.getMinutes())}`, raw); },
    /** Записать всё и запомнить открытый экран: вернёмся сюда, если телефон закроет программу. */
    leave() { clearTimeout(saveT); save(); put(PLACE, JSON.stringify({ v: 1, at: Date.now(), tab, folder, stack })); },
    was() { try { const p = JSON.parse(get(PLACE)); localStorage.removeItem(PLACE); return p && p.v === 1 && Date.now() - p.at < HALF ? p : null; } catch (e) { return null; } },

    /** Готовый файл отдаём через «Поделиться». Safari открывает его только сразу после нажатия, поэтому нужна своя кнопка. */
    save: (name, blob) => new Promise(ok => {
      const file = new File([blob], name, { type: blob.type }), can = !!navigator.canShare?.({ files: [file] }), copy = /\.json$/.test(name), kb = Math.max(1, Math.round(blob.size / 1024)); let done = false, going = false;
      sheet(`${shHead(/\.pdf$/.test(name) ? tr`PDF готов` : copy ? tr`Копия готова` : tr`Снимок готов`, `${esc(name)}, ${kb < 1000 ? tr`${kb} КБ` : tr`${(kb / 1024).toFixed(1).replace('.', ',')} МБ`}`)}<p class="sm">${!can ? tr`Файл ляжет в «Загрузки».` : copy ? tr`Выберите «Сохранить в Файлы» или отправьте копию себе в WhatsApp.` : tr`Дальше выберите WhatsApp, почту, печать или «Сохранить в Файлы».`}</p><button class="btn p" data-s="send">${can ? tr`Отправить или сохранить` : tr`Сохранить`}</button>`, async (k, close) => {
        if (going) return; going = true;
        try { if (can) await navigator.share({ files: [file] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } done = true; close(); } catch (e) { if (e?.name !== 'AbortError') toast(tr`Не получилось. Нажмите ещё раз`); } going = false;
      }, { closed: () => ok(done) });
    }),

    /** Первый экран: открыли в Safari и пропустили установку, значит, объекты могут пропасть. */
    card: () => ios && !alone ? `<div class="card row"><span class="f1"><b>${tr`Поставьте на экран «Домой»`}</b><br><span class="sm">${tr`Safari хранит объекты недолго`}</span></span><button class="btn p s" data-a="upHome">${tr`Как поставить`}</button></div>` : '',
    about: () => '', tip: alone ? ` ${tr`Не удаляйте значок «Электрика» с экрана: вместе с ним айфон сотрёт и объекты.`}` : '',
    guide,
    start() {
      if (H.open) return; H.open = true; root.dataset.open = '1'; navigator.storage?.persist?.().catch(() => { });
      sw?.register('sw.js').catch(() => { });
      document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); H.leave(); } else back(); });
    },
  };

  // ---------- как поставить ----------
  /** Страница открыта в браузере: сначала просим поставить программу, потому что объекты из браузера в неё не перейдут. */
  function guide(force) {
    if (!force && (!ios || alone || get(SKIP) || raw)) return Promise.resolve();
    root.dataset.open = '1'; if (!force) root.dataset.theme = mq.matches ? 'dark' : 'light';
    const other = /CriOS|YaBrowser|OPT\/|OPiOS|FxiOS|EdgiOS/.test(ua), inner = !other && !/Safari\//.test(ua), v26 = !other && +(ua.match(/Version\/(\d+)/) || [])[1] >= 26;
    const g = p => `<span class="gi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg></span>`;
    const L = inner ? [[g('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'), tr`Откройте эту страницу в Safari`, tr`Отсюда поставить программу нельзя. Скопируйте ссылку и вставьте её в Safari.`]] : [
      ...(v26 ? [[g('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.6"/>'), tr`Нажмите три точки`, tr`Они рядом с адресом сайта. Если вместо них квадрат со стрелкой, нажмите сразу его.`]] : []),
      [g('<path d="M12 15V3M8 6.5 12 3l4 3.5M7 10H5v11h14V10h-2"/>'), tr`Нажмите «Поделиться»`, other ? tr`Квадрат со стрелкой вверх рядом с адресом или в меню.` : v26 ? tr`Эта строка в открывшемся меню.` : tr`Квадрат со стрелкой вверх внизу экрана.`],
      [g('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'), tr`Выберите «На экран „Домой“»`, tr`Пролистайте список вниз. Если строки нет, нажмите «Ещё».`],
      [g('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), tr`Нажмите «Добавить»`, tr`Если увидите переключатель «Открыть как веб-приложение», оставьте его включённым.`]];
    return new Promise(ok => {
      const d = document.createElement('div'); d.className = 'guide'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', tr`Как поставить программу`);
      d.innerHTML = `<div class="gh">${mark()}<h1>${tr`Электрик`}</h1><p>${tr`Поставьте программу на экран «Домой». Она откроется на весь экран и будет работать без интернета.`}</p></div><ol>${L.map(([i, t, s]) => `<li>${i}<span class="f1"><b>${t}</b><br><span class="sm">${s}</span></span></li>`).join('')}</ol>${inner ? `<button class="btn p" data-g="copy">${tr`Скопировать ссылку`}</button>` : `<p class="sm">${tr`Потом открывайте «Электрик» синим значком с молнией. Первый раз нужен интернет.`}</p>`}<button class="btn o" data-g="go">${force ? tr`Закрыть` : tr`Открыть без установки`}</button>`;
      d.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; if (b.dataset.g === 'copy') return copyText(location.href.split(/[?#]/)[0]); if (!force) put(SKIP, '1'); d.remove(); document.body.style.overflow = ''; ok(); });
      document.body.style.overflow = 'hidden'; document.body.append(d);
    });
  }
  return H;
}
