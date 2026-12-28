'use strict';
// Запуск: прочитать данные и показать первый экран. После обновления страницы возвращаемся туда, где были.
window.Ed = Ed;
let booted = false;
function boot(was) {
  if (booted) return; booted = true; restore();
  if (was && was.v === 1) { if (was.S) load(was.S); tab = VIEWS['tab_' + was.tab] ? was.tab : 'obj'; folder = FOLD[was.folder] ? was.folder : 'wait'; stack = (was.stack || []).filter(s => s && VIEWS[s.t] && (!s.id || proj(s.id))); }
  try { if (sessionStorage.getItem(LANG_KEY)) { sessionStorage.removeItem(LANG_KEY); stack = [{ t: 'settings' }]; } } catch (e) { }
  Cloud.mark = Cloud.key(); try { render(); } catch (e) { if (!stack.length) throw e; stack = []; tab = 'obj'; render(); } Cloud.start(); Pics.start(); Lic.start();
}
{
  const hot = window.claude?.hot; // страницу обновили, пока она открыта: передаём, где стоял мастер
  hot?.snapshot?.(() => { store(); return { v: 1, tab, folder, stack, S: memOnly ? S : null }; });
  const app = () => { boot(Host.was()); requestAnimationFrame(() => setTimeout(Host.start)); setTimeout(Host.start, 400); };
  if (Host) Host.ready ? Host.ready.then(() => Host.guide()).then(app) : app(); else if (hot?.ready) { hot.ready(boot); setTimeout(boot, 1500); } else boot(hot?.data);
}
