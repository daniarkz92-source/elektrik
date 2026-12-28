'use strict';
// Приложение для Android показывает эти же страницы без браузера и даёт то, чего у браузера нет: запись на телефон
// без ограничений, камеру, отправку файлов, обновления. На айфоне похожее делает iphone.js. По ссылке Claude Host = null.

const Host = window.ElektrikApp ? (() => {
  const n = window.ElektrikApp, info = JSON.parse(n.info()), root = document.documentElement;
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  const edges = (t, b) => { root.style.setProperty('--sat', t + 'px'); root.style.setProperty('--sab', b + 'px'); };
  const notes = l => l && l.length ? `<ul class="why">${l.map(t => `<li>${I.tick}<span>${esc(t)}</span></li>`).join('')}</ul>` : '';
  const H = {
    info, dark: info.dark, up: JSON.parse(n.update()), open: false,
    read: () => n.read(), write: s => { n.write(s); return true; }, days: () => JSON.parse(n.days()), day: d => n.day(d), keepDay: () => n.keepDay(),
    paint(dark) { if (H.dark_ !== dark) n.paint(H.dark_ = dark); }, copy(t) { n.copy(t); if (info.sdk < 33) toast(tr`Скопировано`); }, // с Android 13 телефон сам показывает, что скопировано
    /** Запомнить открытый экран: сюда вернёмся после обновления, камеры или если телефон закрыл приложение. */
    place() { n.setPlace(JSON.stringify({ v: 1, at: Date.now(), tab, folder, stack })); },
    was() { try { const p = JSON.parse(n.place()); n.setPlace(''); return p.v === 1 && (info.back || Date.now() - p.at < 1800000) ? p : null; } catch (e) { return null; } }, // стираем сразу: если экран не откроется, следующий запуск начнётся с первого

    // снимки проводки лежат на телефоне файлами
    async putPic(id, blob) { return n.putPic(id, await b64(blob)); },
    async pic(id) { try { const r = await fetch('/pics/' + id); return r.ok ? await r.blob() : null; } catch (e) { return null; } },
    dropPic: id => n.dropPic(id),
    /** Камера телефона. to — стена, для которой снимаем. */
    shoot(p, to) { H.place(); n.shoot(JSON.stringify({ p, to: to || null })); },
    shot() { try { return JSON.parse(n.shot()); } catch (e) { return null; } }, shotDone: () => n.shotDone(),

    /** Готовый файл: отправить, открыть или положить в «Загрузки». Возвращает, выбрал ли мастер что-нибудь. */
    save: (name, blob) => new Promise(ok => {
      let res = false; const copy = /\.json$/.test(name), kb = Math.max(1, Math.round(blob.size / 1024)), size = kb < 1000 ? tr`${kb} КБ` : tr`${num(rnd(kb / 1024, .1))} МБ`;
      sheet(`${shHead(/\.pdf$/.test(name) ? tr`PDF готов` : copy ? tr`Копия готова` : tr`Файл готов`, `${esc(name)}, ${size}`)}<button class="btn p" data-s="send">${I.share}${tr`Отправить`}</button>${copy ? '' : `<button class="btn" data-s="open">${tr`Открыть`}</button>`}<button class="btn" data-s="keep">${tr`Сохранить в «Загрузки»`}</button>`, async (k, close) => {
        res = true; close(); if (kb > 3000) toast(tr`Готовлю файл`);
        try { if (!n.outOpen(name)) throw 0; for (let i = 0; i < blob.size; i += 786432) if (!n.outAdd(await b64(blob.slice(i, i + 786432)))) throw 0; n.outEnd(k); } catch (e) { toast(tr`Не удалось подготовить файл: проверьте, есть ли место на телефоне`); }
      }, { closed: () => setTimeout(() => ok(res)) });
    }),

    // ---------- обновления ----------
    check: () => n.check(),
    /** Перейти на загруженную версию: на секунду заставка, потом этот же экран. */
    fresh() { if (!H.up.web) return; clearTimeout(saveT); store(); H.place(); n.fresh(); },
    /** Поставить новую версию самого приложения. Один раз телефон попросит разрешить это «Электрику». */
    install() {
      const a = H.up.app; if (!a) return; const go_ = () => { clearTimeout(saveT); store(); H.place(); if (n.allowed()) n.install(); else n.allow(); };
      if (n.allowed()) return sheet(`${shHead(tr`Установить версию ${esc(a.name)}`, tr`Загрузится ${num(rnd(a.size / 1048576, .1))} МБ`)}${notes(a.notes)}<p class="sm">${tr`Приложение закроется. Через несколько секунд откройте его снова: объекты, цены и фото останутся на месте.`}</p><button class="btn p" data-s="y">${tr`Установить`}</button>`, (k, close) => { close(); go_(); });
      sheet(`${shHead(tr`Разрешите обновление`)}<p class="sm">${tr`Откроются настройки телефона. Включите там разрешение для «Электрика» и вернитесь назад: новая версия загрузится и поставится. Это нужно один раз.`}</p><button class="btn p" data-s="y">${tr`Открыть настройки`}</button>`, (k, close) => { close(); go_(); });
    },
    what: x => x.name === VER.name ? tr`Вышло обновление приложения` : tr`Вышла версия ${x.name}`, // страницы уже новые, осталось само приложение
    /** Карточка на первом экране: вышла новая версия. */
    card() {
      const u = H.up; if (u.step === 'app' || u.step === 'wait') return `<div class="card stack" id="upc"><b>${u.step === 'app' ? tr`Загружаю новую версию: ${u.pct} %` : tr`Новая версия устанавливается`}</b>${bar(u.step === 'app' ? u.pct : 100, 100)}</div>`;
      const x = u.app || u.web; return x ? `<div class="card row" id="upc"><span class="ic">${I.fresh}</span><span class="f1"><b>${esc(H.what(x))}</b><br><span class="sm cut2">${esc((x.notes || [])[0] || tr`Объекты и цены останутся на месте`)}</span></span><button class="btn p s" data-a="${u.app ? 'upApp' : 'upWeb'}">${tr`Обновить`}</button></div>` : '';
    },
    /** Раздел в Настройках. */
    about() {
      const u = H.up, x = u.app || u.web, at = u.at ? new Date(u.at) : null, busy = { check: tr`Проверяю`, load: tr`Загружаю обновление: ${u.pct} %`, app: tr`Загружаю новую версию: ${u.pct} %`, wait: tr`Новая версия устанавливается` }[u.step];
      const say = busy || (u.error && trs(u.error)) || (x ? H.what(x) : at ? tr`Последняя. Проверено ${at.toDateString() === new Date().toDateString() ? tr`сегодня` : day(at)} в ${at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : tr`Новые версии приходят сами`);
      return `<h2>${tr`Обновления`}</h2><div class="card stack" id="upa"><div class="row"><span class="ic">${I.fresh}</span><span class="f1"><b>${tr`Версия ${VER.name}`}</b><br><span class="sm">${esc(say)}</span></span></div>${x && !busy ? `<button class="btn p" data-a="${u.app ? 'upApp' : 'upWeb'}">${x.name === VER.name ? tr`Обновить приложение` : tr`Обновить до ${esc(x.name)}`}</button>` : ''}<div class="g2"><button class="btn" data-a="upCheck" ${busy ? 'disabled' : ''}>${tr`Проверить`}</button><button class="btn" data-a="upNews">${tr`Что нового`}</button></div></div>`;
    },
    news: t => sheet(`${shHead(t, tr`Версия ${VER.name} от ${day(VER.at)}`)}${notes(VER.notes)}<button class="btn p" data-s="x">${tr`Понятно`}</button>`),
    /** Первый экран готов: сообщаем приложению и забираем то, что пришло без нас. */
    start() {
      if (H.open) return; H.open = true; H.up = JSON.parse(n.update()); n.ready(); redraw();
      const v = S.settings.ver; if (v !== VER.n) { S.settings.ver = VER.n; saveSoon(); if (v && v < VER.n) H.news(tr`Приложение обновилось`); }
      hostShot();
    },
    broken: t => n.broken(info.web, String(t).slice(0, 300)),
  };
  /** Обновить только карточку обновления, чтобы экран не прыгал. */
  const redraw = () => {
    const a = $('#upa'), c = $('#upc'), put = (el, h) => { const t = document.createElement('template'); t.innerHTML = h; const x = t.content.querySelector('.card'); if (x) el.replaceWith(x); else el.remove(); };
    if (a) return put(a, H.about()); if (c) return put(c, H.card()); if (!cur() && tab === 'obj' && !$('.mask')) mn.insertAdjacentHTML('afterbegin', H.card());
  };
  // события от приложения
  window.hostEvent = (t, d) => {
    if (t === 'edges') { edges(d[0], d[1]); root.classList.toggle('keys', !!d[2]); }
    if (t === 'dark') { H.dark = d; if (S.settings.theme === 'auto') render(); }
    if (t === 'full') toast(tr`Память телефона заполнена: освободите место, иначе правки не сохранятся`);
    if (t === 'saved') toast(!d ? tr`Не удалось сохранить файл` : /^Загр/.test(d) ? `${tr`Сохранено:`} ` + trs(d) : trs(d));
    if (t === 'shot') { if (d) hostShot(); else { H.nocam = true; toast(tr`Камера не нашлась: выберите снимок из галереи`); } }
    if (t === 'update') { const e = d.error && d.error !== H.up.error; H.up = d; redraw(); if (e && !$('#upa')) toast(trs(d.error)); }
    if (t === 'stale' && !$('.mask')) H.fresh();
    if (t === 'undone') sheet(`${shHead(tr`Новая версия не открылась`)}<p class="sm">${tr`Поэтому работает прежняя. Объекты, цены и фото на месте, следующее обновление придёт само.`}</p><button class="btn p" data-s="x">${tr`Понятно`}</button>`);
  };
  /** Кнопка «Назад» телефона: закрыть лист, вернуться на экран или на первую вкладку. false — сворачиваем приложение. */
  window.hostBack = () => { const m = $$('.mask').pop(); if (m) m.close(); else if (stack.length) back(); else if (tab !== 'obj') { tab = 'obj'; render(); scrollTo(0, 0); } else return false; return true; };
  addEventListener('error', e => { if (!H.open) H.broken(e.message); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && H.open) { clearTimeout(saveT); save(); H.place(); } });
  edges(...info.edges); root.classList.add('host'); return H;
})() : document.documentElement.dataset.app === 'iphone' ? iphoneHost() : null;
