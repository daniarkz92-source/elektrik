'use strict';
// Язык программы. Русский текст пишется прямо в коде как tr`Комната ${n}`, перевод лежит в js/lang/<язык>.js
// по ключу «Комната {0}». Перевода нет — показывается русский. Файл стоит первым: на этих словах собираются все списки.
// Язык меняется с перезапуском страницы, поэтому он хранится отдельно от объектов.
const LANGS = { ru: 'Русский', kk: 'Қазақша', ky: 'Кыргызча', uz: 'O‘zbekcha', az: 'Azərbaycanca', hy: 'Հայերեն', be: 'Беларуская' };
const LANG_KEY = 'elektrik.lang', DICT = {};
/** Язык нового телефона: если он стоит на языке одной из наших стран, начинаем с него, иначе с русского. */
const LANG = (() => {
  let v = null; try { v = localStorage.getItem(LANG_KEY); if (!v && (localStorage.getItem('faza.v1') || (window.ElektrikApp && window.ElektrikApp.read()))) v = 'ru'; } catch (e) { v = 'ru'; }
  if (!v) v = String((typeof navigator === 'undefined' ? '' : navigator.language) || '').slice(0, 2).toLowerCase();
  return LANGS[v] ? v : 'ru';
})();
const trKeys = new Map(); // строки шаблона → ключ: шаблон один и тот же при каждой отрисовке
function tr(s, ...v) {
  if (LANG === 'ru') { let o = s[0]; for (let i = 0; i < v.length; i++) o += v[i] + s[i + 1]; return o; }
  let k = trKeys.get(s); if (k === undefined) { k = s[0]; for (let i = 1; i < s.length; i++) k += `{${i - 1}}${s[i]}`; trKeys.set(s, k); }
  const t = DICT[k] ?? k; return v.length ? t.replace(/\{(\d+)\}/g, (m, i) => v[i]) : t;
}
/** Перевод готовой строки, которая пришла не из шаблона. */
const trs = s => LANG === 'ru' ? s : DICT[s] ?? s;
/** Ссылка на норму: названия документов остаются узнаваемыми, переводятся «п.», «табл.» и страна. */
const trRef = s => { if (LANG === 'ru' || !s) return s; for (const [a, b] of DICT['#ref'] || []) s = s.replace(a, b); return s; };
const loCase = s => s.toLocaleLowerCase(LANG), upCase = s => s.toLocaleUpperCase(LANG);
/** Запомнить язык и открыть программу заново. */
function setLang(v) { if (!LANGS[v] || v === LANG) return false; try { localStorage.setItem(LANG_KEY, v); } catch (e) { return false; } location.reload(); return true; }
if (typeof document !== 'undefined') { document.documentElement.lang = LANG; if (LANG !== 'ru') document.write(`<script src="${document.currentScript.src.replace('i18n.js', `lang/${LANG}.js`)}"><\/script>`); }
