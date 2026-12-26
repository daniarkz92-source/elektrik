'use strict';
// Хранит программу на айфоне, чтобы она открывалась без интернета, и при каждом открытии сам берёт новую версию.
// files.json перечисляет файлы выпуска с контрольными суммами. Версия включается целиком, когда сошлись все файлы.
// На этом же сайте живёт «Потолок», поэтому чужие хранилища не трогаем: наши начинаются с elektrik-.
const P = 'elektrik-', NOW = P + 'now', ROOT = self.registration.scope;
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

/** Какая версия включена. Хранилище телефон мог и очистить: тогда версии нет. */
async function current() {
  if (!await caches.has(NOW)) return null;
  const r = await (await caches.open(NOW)).match(ROOT + 'now'), v = r && await r.text();
  return v && await caches.has(P + v) ? v : null;
}

async function get(url, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { cache: 'no-store', signal: c.signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return { type: r.headers.get('content-type') || '', body: await r.arrayBuffer() }; } finally { clearTimeout(t); }
}

let job = null;
/** Сверить версию с сайтом и загрузить новую. seen сообщает, есть ли что загружать. */
function refresh() {
  if (job) return job;
  let seen; const known = new Promise(ok => { seen = ok; });
  const done = (async () => {
    const list = JSON.parse(new TextDecoder().decode((await get(ROOT + 'files.json', 15000)).body)), old = await current();
    if (list.v === old) return old;
    seen(true);
    const to = await caches.open(P + list.v), from = old && await caches.open(P + old);
    await Promise.all(Object.entries(list.files).map(async ([f, sum]) => {
      const url = ROOT + f, same = from && await from.match(url);
      if (same && same.headers.get('x-sum') === sum) return to.put(url, same);
      const { type, body } = await get(`${url}?v=${list.v}`, 60000);
      if (hex(await crypto.subtle.digest('SHA-256', body)) !== sum) throw new Error('не сошлось: ' + f);
      await to.put(url, new Response(body, { headers: { 'content-type': type, 'x-sum': sum } }));
    }));
    await (await caches.open(NOW)).put(ROOT + 'now', new Response(list.v));
    const keep = [NOW, P + list.v, P + old]; // прошлую версию оставляем: её страница может быть ещё открыта
    for (const k of await caches.keys()) if (k.startsWith(P) && !keep.includes(k)) await caches.delete(k);
    return list.v;
  })().finally(() => { job = null; seen(false); });
  done.catch(() => { });
  return job = { known, done };
}

/** Открыли или перезагрузили программу. Новую версию ждём недолго: не успела, включится в следующий раз. */
async function page(e) {
  const j = refresh(); e.waitUntil(j.done.catch(() => { }));
  if (await current()) { if (await Promise.race([j.known, wait(2500)])) await Promise.race([j.done.catch(() => { }), wait(8000)]); } else await j.done.catch(() => { });
  const v = await current(), r = v && await (await caches.open(P + v)).match(ROOT + 'index.html');
  return r || fetch(e.request);
}

/** Файл берём из той версии, чья страница его просит: ?v= стоит в index.html. */
async function file(req, u) {
  const url = u.origin + u.pathname, v = u.searchParams.get('v'), now = await current();
  for (const k of [v, now]) if (k && await caches.has(P + k)) { const r = await (await caches.open(P + k)).match(url); if (r) return r; }
  return fetch(req);
}

self.addEventListener('install', e => e.waitUntil(refresh().done.then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(ROOT)) return;
  const f = u.pathname.slice(new URL(ROOT).pathname.length); if (f === 'files.json' || f === 'sw.js') return;
  if (e.request.mode === 'navigate') { if (!f || f === 'index.html') e.respondWith(page(e)); return; }
  e.respondWith(file(e.request, u));
});
// страница спрашивает, вышло ли новое, когда к ней вернулись
self.addEventListener('message', e => { if (e.data === 'fresh') { const p = refresh().done.then(v => e.ports[0].postMessage(v), () => { }); e.waitUntil(p); } });
