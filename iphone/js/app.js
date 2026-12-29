'use strict';
// Электрик: данные, переходы между экранами, листы снизу, список объектов.

const KEY = 'faza.v1'; // имя записи с первой версии: не менять, иначе объекты мастера не найдутся
let S = { v: 1, prices: PRICES.map(x => ({ ...x })), settings: { theme: 'light', color: 'blue', look: 2, company: '', phone: '', cur: '₸', brand: '', hide: false, demo: false, backup: 0 }, projects: [], su: 0, gone: {} }; // su — когда меняли цены и подпись, gone — удалённые объекты
let memOnly = false; // память телефона недоступна: данные живут, пока открыто окно

// ---------- данные ----------
function mergePrices(list) { const have = new Map((Array.isArray(list) ? list : []).filter(x => x && x.id).map(x => [x.id, x])); return PRICES.map(x => { const o = have.get(x.id); have.delete(x.id); return o && o.own && isFinite(o.p) ? { ...x, p: +o.p, own: true, ...(o.m ? { m: o.m } : {}), ...(o.sure ? { sure: o.sure } : {}) } : { ...x, p: smp(x.p) }; }).concat([...have.values()].filter(x => x.custom)); }
/** Настройки первой версии: медный цвет был тогда для всех, поэтому его не переносим. */
const ownLook = s => { const o = { ...(s || {}) }; if (!o.look) delete o.color; return o; };
/** Страна из настроек: нормы, деньги, вид телефона. */
function useLand(s = S.settings) { setLand(s.country, s.rate); s.country = land.id; s.cur = land.cur; Calc.rev++; }
function load(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.projects)) throw new Error('bad');
  useLand({ country: (d.settings || {}).country || 'KZ', rate: (d.settings || {}).rate }); // цены в записи — в деньгах той страны, где её сделали
  S = { v: 1, prices: mergePrices(d.prices), settings: { ...S.settings, ...ownLook(d.settings), country: land.id, rate: landRate, cur: land.cur }, projects: d.projects.filter(x => x && typeof x === 'object' && x.id).map(Obj.fix), su: +d.su || 0, gone: d.gone && typeof d.gone === 'object' ? { ...d.gone } : {} };
}
/** Записать всё на устройство; цены и подпись помечаем временем, чтобы копия в аккаунте знала, что новее. */
function save() { const k = Cloud.mark && Cloud.key(); if (k && k !== Cloud.mark) { S.su = Date.now(); Cloud.mark = k; } Cloud.soon(); return store(); }
function store() { if (Host) return Host.write(JSON.stringify(S)); try { localStorage.setItem(KEY, JSON.stringify(S)); memOnly = false; return true; } catch (e) { if (!memOnly) { memOnly = true; setTimeout(() => toast(tr`Память недоступна: сохраните копию в Настройках`), 300); } return false; } }
let saveT; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 250); };
function restore() {
  let raw = null; try { raw = Host ? Host.read() : localStorage.getItem(KEY); } catch (e) { memOnly = true; }
  if (raw) try { load(JSON.parse(raw)); } catch (e) { try { localStorage.setItem(KEY + '.bad', raw); } catch (_) { } setTimeout(() => sheet(`<h3>${tr`Не получилось прочитать данные`}</h3><p class="sm">${tr`Приложение открылось пустым. Прежняя запись отложена на этом устройстве и не удалена. Если есть файл копии, загрузите его в Настройках.`}</p><button class="btn p" data-s="x">${tr`Понятно`}</button>`), 400); }
  else { S.settings.country = guessLand(Intl.DateTimeFormat().resolvedOptions().timeZone); useLand(); S.prices = mergePrices([]); }
  const fresh = () => [Demo.flat(), Demo.house()].map((p, i) => Object.assign(p, { updated: 2 - i }));
  const mark = VER.n + (LANG === 'ru' ? '' : LANG); // на другом языке примеры собираются заново
  if (!S.settings.demo) { S.settings.demo = mark; S.projects.push(...fresh()); save(); }
  else if (S.settings.demo !== mark) { S.settings.demo = mark; for (const d of fresh()) { const i = S.projects.findIndex(p => p.id === d.id && p.demo && p.updated < 10); if (i >= 0) S.projects[i] = d; } } // примеры, которых мастер не касался, обновляем вместе с программой
}
addEventListener('pagehide', () => { clearTimeout(saveT); save(); });
const proj = id => by(S.projects, id);
const prices = () => priceMap || (priceMap = new Map(S.prices.map(x => [x.id, x]))); let priceMap = null;
const pricesChanged = () => { priceMap = null; Calc.rev++; saveSoon(); };
const calc = p => Calc.get(p, prices());
function touch(p) { p.updated = Math.max(Date.now(), (p.updated || 0) + 1); saveSoon(); }
const sumTxt = v => { v = coin(v); return (v % 1 ? nfc : nf0).format(v) + ' ' + S.settings.cur; };
/** Цена за штуку или метр: своя цена бывает дробной в любой стране. */
const cost = v => S.settings.hide ? '••••' : (v % 1 ? nfc : nf0).format(v) + ' ' + S.settings.cur;
/** Свои цены, которые в десять раз меньше или больше образца: скорее всего ошибка. */
const oddPrices = () => S.prices.filter(x => { if (!x.own || !(x.p > 0) || x.sure === x.p) return false; const y = by(PRICES, x.id), q = y && y.p ? x.p / smp(y.p) : 1; return q < 0.1 || q > 10; });
const money = v => S.settings.hide ? '••••' : sumTxt(v);

// ---------- оформление ----------
const mq = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => S.settings.theme === 'dark' || (S.settings.theme === 'auto' && (Host ? Host.dark : mq.matches));
const pal = () => isDark() ? PAL.dark : PAL.light;
function applyTheme() { const r = document.documentElement; r.dataset.theme = isDark() ? 'dark' : 'light'; r.dataset.color = S.settings.color === 'copper' ? 'copper' : 'blue'; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = isDark() ? '#14171B' : S.settings.color === 'copper' ? '#241A17' : '#0A2C80'; Host?.paint(isDark()); }
mq.addEventListener?.('change', () => { if (S.settings.theme === 'auto') render(); });

/** Молния со знака «Опасно, высокое напряжение» (ISO 7010, W012): знак программы. */
const BOLT = 'M278 164 228 341 305 300 286 419 270 397 285 469 326 408 303 422 348 258 268 301 327 164z';
const boltG = `<linearGradient id="yb" gradientUnits="userSpaceOnUse" x1="0" y1="164" x2="0" y2="469"><stop offset="0" stop-color="#FFE257"/><stop offset="1" stop-color="#FFAE00"/></linearGradient>`;
const boltP = `<path d="${BOLT}" fill="url(#yb)" stroke="url(#yb)" stroke-width="14" stroke-miterlimit="6"/>`;
const bolt = () => `<svg class="bolt" viewBox="212 148 152 340" aria-hidden="true"><defs>${boltG}</defs>${boltP}</svg>`;
/** Значок программы: молния на синем. */
const mark = () => `<svg viewBox="0 0 1024 1024" aria-hidden="true"><defs><linearGradient id="bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F80FF"/><stop offset="1" stop-color="#0A2C80"/></linearGradient>${boltG}</defs><rect width="1024" height="1024" rx="230" fill="url(#bl)"/><g transform="translate(512 512) scale(2.5443) translate(-288 -316.5)">${boltP}</g></svg>`;

// ---------- переходы ----------
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const hd = $('#hd'), mn = $('#mn'), tb = $('#tabs');
let tab = 'obj', folder = 'wait', stack = []; const scrolls = new Map();
const cur = () => stack[stack.length - 1] || null;
const VIEWS = {}; // имя экрана → функция; заполняют остальные файлы
const here = () => { const s = cur(); return s ? s.t + ':' + (s.id || '') + ':' + (s.k || '') : 'tab:' + tab; };
function go(s) { $('.toast')?.remove(); scrolls.set(here(), scrollY); stack.push(s); render(); scrollTo(0, 0); }
function back() { $('.toast')?.remove(); const s = stack.pop(); if (s && s.t === 'plan' && window.Ed) Ed.close(); render(); scrollTo(0, scrolls.get(here()) || 0); }
const head = (t, sub, act = '') => (stack.length ? `<button class="ib" data-a="back" aria-label="${tr`Назад`}">${I.back}</button>` : '') + `<h1${t.length > 17 ? ' class="long"' : ''}><span>${t}</span>${sub ? `<small>${sub}</small>` : ''}</h1>${act}`;
const themeBtn = () => `<button class="ib" data-a="theme" aria-label="${isDark() ? tr`Светлое оформление` : tr`Тёмное оформление`}">${isDark() ? I.sun : I.moon}</button>`;
let paints = []; // рисование холстов после вставки разметки
const paint = f => paints.push(f);
function render() {
  applyTheme(); paints = []; const s = cur(); document.body.classList.toggle('planmode', !!s && (s.t === 'plan' || s.t === 'marks' || s.t === 'wir' || s.t === 'scan' && !!s.k && s.k !== 'page')); document.body.classList.toggle('hashero', !!s && s.t === 'obj');
  if (s && s.id && !proj(s.id)) { stack.pop(); return render(); }
  if (s) VIEWS[s.t](s); else VIEWS['tab_' + tab]();
  tb.innerHTML = [['obj', tr`Объекты`, I.home], ['sch', tr`Схемы`, I.sch], ['calc', tr`Расчёты`, I.calc], ['price', tr`Цены`, I.tag]].map(([k, t, ic]) => `<button data-a="tab" data-k="${k}" class="${tab === k ? 'on' : ''}"${tab === k ? ' aria-current="page"' : ''}>${ic}${t}</button>`).join('');
  const l = paints; requestAnimationFrame(() => l.forEach(f => f()));
  for (const x of $$('.chips.sc', mn)) { const b = $('.on', x); if (b && (b.offsetLeft < x.scrollLeft || b.offsetLeft + b.offsetWidth > x.scrollLeft + x.clientWidth)) x.scrollLeft = b.offsetLeft - (x.clientWidth - b.offsetWidth) / 2; } // выбранный раздел всегда виден
}
let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (cur()?.t === 'plan') Ed.draw(); else paints.forEach(f => f()); }, 120); });
document.fonts?.ready.then(() => { if (cur()?.t === 'plan') Ed.draw(); else paints.forEach(f => f()); });

// нажатия и ввод: data-a — действие, data-i — поле
const A = {}, IN = {};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const f = A[b.dataset.a]; if (f) f(b, e); });
document.addEventListener('change', e => { const f = e.target.dataset && IN[e.target.dataset.i]; if (f) f(e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input.in')) e.target.blur(); if (e.key === 'Escape') { const m = $$('.mask').pop(); if (m) m.close(); } });

// ---------- листы, подсказки ----------
/** Лист снизу. on(ключ, закрыть, лист, кнопка) — нажатия на [data-s]. */
function sheet(html, on, opt = {}) {
  $('.toast')?.remove();
  const m = document.createElement('div'), was = document.activeElement; m.className = 'mask'; m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`; const box = m.firstChild;
  m.close = () => { if (!m.isConnected) return; m.remove(); if (!$('.mask')) document.body.style.overflow = ''; opt.closed?.(); was?.focus?.({ preventScroll: true }); };
  let own = false, down = false; m.addEventListener('pointerdown', e => { own = e.target === m; down = true; }); // касание, которое открыло лист, не должно его же и закрыть
  for (const n of ['mousedown', 'click']) m.addEventListener(n, e => { if (e.detail && !down) { e.preventDefault(); e.stopPropagation(); } }, true); // и не должно нажать то, что появилось под пальцем
  m.addEventListener('click', e => { if (e.target === m) return own && m.close(); const b = e.target.closest('[data-s]'); if (!b || b.disabled || b.tagName === 'INPUT') return; e.stopPropagation(); if (b.dataset.s === 'x' || !on) return m.close(); on(b.dataset.s, m.close, box, b); });
  document.body.append(m); document.body.style.overflow = 'hidden'; box.focus({ preventScroll: true }); opt.open?.(box, m.close); return m;
}
const shHead = (t, sub = '') => `<div class="hd"><div class="f1"><h3>${t}</h3>${sub ? `<p class="sm" style="margin-top:3px">${sub}</p>` : ''}</div><button class="ib" data-s="x" aria-label="${tr`Закрыть`}">${I.x}</button></div>`;
function ask(t, d, yes, f, red) { sheet(`<h3>${t}</h3><p class="sm">${d}</p><button class="btn ${red ? 'r' : 'p'}" data-s="y"${red ? ' style="background:var(--redc)"' : ''}>${yes}</button><button class="btn" data-s="x">${tr`Отмена`}</button>`, (k, close) => { close(); if (k === 'y') f(); }); }
let toastT; function toast(t) { $('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); clearTimeout(toastT); toastT = setTimeout(() => d.remove(), 2600); }
const seg = (name, list, on, attr = 'data-a') => `<div class="seg" role="group">${list.map(([k, t]) => `<button ${attr}="${name}" data-k="${k}" class="${String(k) === String(on) ? 'on' : ''}" aria-pressed="${String(k) === String(on)}">${t}</button>`).join('')}</div>`;
const chip = (a, k, t, on, x = '') => `<button class="chip ${on ? 'on' : ''}" data-a="${a}" data-k="${k}" aria-pressed="${!!on}" ${x}>${t}</button>`;
const swt = (i, t, on, sub = '') => `<label class="swt"><span class="f1">${t}${sub ? `<br><span class="sm" style="font-weight:500">${sub}</span>` : ''}</span><input type="checkbox" role="switch" data-i="${i}" ${on ? 'checked' : ''}></label>`;

// ---------- файлы ----------
let dl = null; // сохранение файлов внутри Claude
try { window.claude?.use?.('downloads').then(x => { dl = x || null; }).catch(() => { }); } catch (e) { }
/** Отдать файл мастеру; say — что сказать, когда он сохранён. */
async function saveFile(name, blob, say) {
  if (Host) return Host.save(name, blob);
  try {
    if (dl) { await dl.save({ filename: name, data: blob }); toast(say); return true; }
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] }) && /android|iphone|ipad/i.test(navigator.userAgent)) { await navigator.share({ files: [file] }); toast(say); return true; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(say); return true;
  } catch (e) { if (e && e.name !== 'AbortError') toast(tr`Не удалось сохранить файл`); return false; }
}
async function copyText(t) { if (Host?.copy) return Host.copy(t); try { await navigator.clipboard.writeText(t); toast(tr`Скопировано`); } catch (e) { sheet(`${shHead(tr`Скопируйте текст`)}<textarea class="in" style="min-height:46vh" readonly>${esc(t)}</textarea>`, null, { open: b => { const x = $('textarea', b); x.focus(); x.select(); } }); } }
/** Открыть ссылку в другой программе: WhatsApp, браузер. */
const openLink = u => { if (Host && !Host.iphone) location.href = u; else window.open(u, '_blank', 'noopener'); };
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
/** Дата словами на языке программы: «26 декабря 2026 г.», без года — «26 декабря». */
const dayTxt = (d, y = true) => { const f = DICT['#day'], n = d.getDate(), m = (f ? f.m : MON)[d.getMonth()]; return f ? f.t(n, m, y ? d.getFullYear() : 0) : `${n} ${m}${y ? ` ${d.getFullYear()} г.` : ''}`; };
const day = t => dayTxt(new Date(t));
const stamp = () => { const d = new Date(), z = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

// ---------- объекты ----------
const FOLD = { wait: [tr`Ждут ответа`, tr`Новые объекты, пока заказчик думает.`], work: [tr`В работе`, tr`Объекты, где идёт монтаж.`], done: [tr`Сдано`, tr`Законченные объекты.`] };
const kindT = p => p.kind === 'house' ? tr`Дом` : tr`Квартира`;
const stBadge = ch => ch.bad ? `<span class="st bad">${I.warn}${cnt(ch.bad, tr`ошибка`, 'ошибки', 'ошибок')}</span>` : ch.warn ? `<span class="st warn">${I.warn}${cnt(ch.warn, tr`замечание`, 'замечания', 'замечаний')}</span>` : `<span class="st ok">${I.ok}${tr`Всё в норме`}</span>`;
VIEWS.tab_obj = () => {
  hd.innerHTML = `<h1><span class="brand">${mark()}Электрик</span></h1>${themeBtn()}<button class="ib" data-a="settings" aria-label="${tr`Настройки`}">${I.gear}</button>`;
  const L = S.projects.filter(p => p.status === folder).sort((a, b) => b.updated - a.updated || 0), n = k => S.projects.filter(p => p.status === k).length;
  mn.innerHTML = `${Host ? Host.card() : ''}<button class="btn p" data-a="newObj">${I.plus}${tr`Новый объект`}</button>
  <div class="chips sc">${Object.entries(FOLD).map(([k, [t]]) => chip('folder', k, `${t} · ${n(k)}`, folder === k)).join('')}</div>` +
  (L.length ? L.map(p => { const c = calc(p); return `<div class="card pcard"><button class="pm" data-a="open" data-id="${esc(p.id)}"><canvas data-th="${esc(p.id)}" aria-hidden="true"></canvas><span class="col f1"><span class="xb cut2">${esc(p.name || kindT(p))}</span><span class="sm">${tr`${kindT(p)}, ${num(rnd(Obj.area(p), 1))} м² · ${cnt(c.points, tr`точка`, 'точки', 'точек')}`}</span><span class="b pr num">${money(c.est.total)}</span><span>${p.pts.length ? stBadge(c.checks) : `<span class="st info">${tr`План пустой`}</span>`}</span></span></button><button class="ib" data-a="objMore" data-id="${esc(p.id)}" aria-label="${tr`Действия с объектом`}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button></div>`; }).join('')
    : `<div class="card empty">${mark()}<b>${S.projects.length ? tr`В этой папке пусто` : tr`Пока нет объектов`}</b><span class="sm">${S.projects.length ? FOLD[folder][1] : tr`Нажмите «Новый объект», начертите комнаты и расставьте розетки. Кабель, щит и смета посчитаются сами.`}</span></div>`) +
  (L.some(p => p.demo) ? `<p class="demo">${tr`Примеры показывают, как всё считается. Цены в них — образец, свои впишите на вкладке «Цены».`}</p>` : '');
  paint(() => $$('canvas[data-th]').forEach(c => { const p = proj(c.dataset.th); if (p) drawThumb(c, p, pal()); }));
};
Object.assign(A, {
  back, tab: b => { tab = b.dataset.k; stack = []; render(); scrollTo(0, 0); },
  theme: () => { S.settings.theme = isDark() ? 'light' : 'dark'; save(); render(); }, hide: () => { S.settings.hide = !S.settings.hide; save(); render(); },
  folder: b => { folder = b.dataset.k; render(); }, open: b => go({ t: 'obj', id: b.dataset.id }), settings: () => go({ t: 'settings' }),
  newObj: () => newObject(),
  objMore: b => { const p = proj(b.dataset.id); sheet(`${shHead(esc(p.name || kindT(p)))}${Object.entries(FOLD).filter(([k]) => k !== p.status).map(([k, [t]]) => `<button class="btn" data-s="mv:${k}">${tr`Перенести в «${t}»`}</button>`).join('')}<button class="btn" data-s="copy">${I.copy}${tr`Сделать копию`}</button><button class="btn r" data-s="del">${I.del}${tr`Удалить объект`}</button>`, (k, close) => {
    close(); if (k.startsWith('mv:')) { p.status = k.slice(3); touch(p); render(); toast(tr`Перенесено`); }
    if (k === 'copy') { const q = Obj.fix(clone(p)); q.id = uid(); q.name = (p.name || kindT(p)) + `, ${tr`копия`}`; q.demo = false; q.created = q.updated = Date.now(); q.pays = []; q.photos = []; q.unders = []; for (const s of q.stages) { s.id = uid(); s.st = ''; for (const y of s.todo) y.on = false; } S.projects.push(q); folder = q.status; save(); stack = []; render(); toast(tr`Копия создана`); }
    if (k === 'del') ask(tr`Удалить объект?`, tr`«${esc(p.name || kindT(p))}» удалится вместе с планом, сметой${p.photos.length ? ` ${tr`и фото`}` : ''}. Вернуть его не получится.`, tr`Удалить`, () => { [...p.photos, ...p.unders].forEach(Pics.drop); S.projects = S.projects.filter(x => x !== p); S.gone[p.id] = Date.now(); Calc.memo.delete(p.id); save(); stack = []; render(); }, true);
  }); },
});

/** Новый объект: с пустого плана или с готовой планировки. */
function newObject() {
  const f = { kind: 'flat', tpl: 'f2', wall: 'concrete', stove: 'el', ph: 1, kw: 11 };
  const PIC = ['pic', tr`С картинки`], T = { flat: [['f0', tr`Студия`], ['f1', tr`1 комната`], ['f2', tr`2 комнаты`], ['f3', tr`3 комнаты`], PIC, ['', tr`Пустой план`]], house: [['h1', tr`1 этаж`], ['h2', tr`2 этажа`], PIC, ['', tr`Пустой план`]] }, area = k => k === 'pic' ? tr`PDF, фото` : k ? tr`${Math.round(Obj.area(Demo.make(k)))} м²` : tr`начерчу сам`;
  const body = () => `${shHead(tr`Новый объект`)}
    <label class="fld">${tr`Название или адрес`}<input class="in" id="nName" autocomplete="off" placeholder="${tr`Например: Кабанбай батыра 46, кв. 12`}" value="${esc(f.name || '')}"></label>
    ${seg('kind', [['flat', tr`Квартира`], ['house', tr`Дом`]], f.kind, 'data-s')}
    <div class="col" style="gap:6px"><span class="sm b">${tr`С чего начать`}</span><div class="g3">${T[f.kind].map(([k, t]) => `<button class="item ${f.tpl === k ? 'on' : ''}" style="width:auto" data-s="tpl" data-k="${k}">${k === 'pic' ? `<span class="tpic">${I.pic}</span>` : `<canvas data-tpl="${k}" style="width:74px;height:54px"></canvas>`}${t}<span class="sm" style="font-size:12px;font-weight:600">${area(k)}</span></button>`).join('')}</div></div>
    <div class="col" style="gap:6px"><span class="sm b">${tr`Стены`}</span><div class="chips">${Object.entries(WALLS).map(([k, w]) => `<button class="chip ${f.wall === k ? 'on' : ''}" data-s="wall" data-k="${k}">${w.t}</button>`).join('')}</div></div>
    <div class="g2"><div class="col" style="gap:6px"><span class="sm b">${tr`Плита`}</span>${seg('stove', [['el', tr`Электро`], ['gas', tr`Газ`]], f.stove, 'data-s')}</div><div class="col" style="gap:6px"><span class="sm b">${tr`Сеть`}</span>${seg('ph', [[1, tr`220 В`], [3, tr`380 В`]], f.ph, 'data-s')}</div></div>
    <button class="btn p" data-s="ok">${tr`Создать`}</button>`;
  sheet(body(), (k, close, box, b) => {
    f.name = $('#nName', box).value;
    if (k === 'ok') { close(); const p = f.tpl && f.tpl !== 'pic' ? Demo.make(f.tpl) : newProject({ kind: f.kind, floors: [{ id: 'f1', t: tr`1 этаж` }] }); p.name = f.name.trim(); p.kind = f.kind; Object.assign(p.set, { wall: f.wall, stove: f.stove, ph: f.ph, kw: f.stove === 'gas' ? (f.ph === 3 ? 10 : 7) : f.ph === 3 ? 15 : 11, H: f.kind === 'house' ? 2.9 : 2.7, over: f.kind === 'house', spd: f.kind === 'house', fire: f.kind === 'house', inLen: f.kind === 'house' ? 15 : 5, brand: S.settings.brand || '' }); p.pts = []; S.projects.push(p); folder = 'wait'; save(); go({ t: 'obj', id: p.id }); go(f.tpl === 'pic' ? { t: 'scan', id: p.id } : { t: 'plan', id: p.id, mode: 'rooms' }); return; }
    const v = b.dataset.k; if (k === 'kind') { f.kind = v; f.tpl = v === 'house' ? 'h1' : 'f2'; f.wall = v === 'house' ? 'gas' : 'concrete'; f.ph = v === 'house' ? 3 : 1; } else f[k] = k === 'ph' ? +v : v;
    const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y; draw(box);
  }, { open: box => draw(box) });
  function draw(box) { $$('canvas[data-tpl]', box).forEach(c => { const p = c.dataset.tpl ? Demo.make(c.dataset.tpl) : newProject(); p.pts = []; drawThumb(c, p, { ...pal(), bg: 'transparent' }); }); }
}
