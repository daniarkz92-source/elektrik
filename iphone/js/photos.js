'use strict';
// Фото проводки до отделки. Снимок привязан к комнате и стене; четыре метки на снимке превращают его в чертёж:
// видно сантиметры от угла и от пола, точки плана ложатся поверх, стену можно выпрямить.

// ---------- снимок и стена ----------
/** Стена на снимке: размеры, буквы левого и правого угла, пересчёт из плана (u) в расстояние от левого угла (v). */
function picWall(p, ph) {
  const r = by(p.rooms, ph.room); if (!r || ph.wall == null || !r.pts[ph.wall]) return null; const i = ph.wall, L = Geo.wall(r.pts, i), H = Obj.H(p, r.f), cw = Geo.signed(r.pts) >= 0, A_ = Geo.letter(i), B_ = Geo.letter((i + 1) % r.pts.length);
  return { r, i, L, H, a: cw ? A_ : B_, b: cw ? B_ : A_, v: u => cw ? u : L - u };
}
/** Матрицы снимка: to — стена (м) → снимок (доли 0…1), from — обратно. Метки стоят на прямоугольнике box: [v0, v1, z0, z1]. */
function picMap(p, ph) { const W = picWall(p, ph); if (!W || !quadOk(ph.q)) return null; const [v0, v1, z0, z1] = picBox(W, ph), c = [P(v0, z1), P(v1, z1), P(v1, z0), P(v0, z0)], to = homo(c, ph.q), from = homo(ph.q, c); return to && from ? { W, to, from, sg: Math.sign(homoAt(to, (v0 + v1) / 2, (z0 + z1) / 2).w) || 1 } : null; }
const picBox = (W, ph) => ph.box && ph.box.length === 4 && ph.box[1] - ph.box[0] > .05 && ph.box[3] - ph.box[2] > .05 ? ph.box : [0, W.L, 0, W.H];
/** Какая часть стены видна на снимке. */
function picView(M) { const V = [], Z = []; for (let i = 0; i <= 12; i++) for (const [x, y] of [[i / 12, 0], [i / 12, 1], [0, i / 12], [1, i / 12]]) { const q = homoAt(M.from, x, y); if (homoAt(M.to, q.x, q.y).w * M.sg > 0 && isFinite(q.x)) { V.push(q.x); Z.push(q.y); } } const { L, H } = M.W, v0 = clamp(Math.min(...V), 0, L), v1 = clamp(Math.max(...V), 0, L), z0 = clamp(Math.min(...Z), 0, H), z1 = clamp(Math.max(...Z), 0, H); return v1 - v0 > .1 && z1 - z0 > .1 ? [v0, v1, z0, z1] : [0, L, 0, H]; }

// ---------- хранение снимков ----------
// Снимок сначала ложится на устройство (работает без интернета), потом уходит в аккаунт Claude: тогда он виден и на других устройствах.
/** Все картинки объекта: фото проводки и листы под планом. */
const picAll = p => [...(p.photos || []), ...(p.unders || [])];
const Pics = {
  as: null, db: null, mem: new Map(), urls: new Map(), busy: false,
  idb() { return Pics.db || (Pics.db = new Promise((ok, no) => { const q = indexedDB.open('elektrik', 1); q.onupgradeneeded = () => q.result.createObjectStore('pics'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })); },
  async tx(mode, f) { const db = await Pics.idb(); return new Promise((ok, no) => { const t = db.transaction('pics', mode), q = f(t.objectStore('pics')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); },
  // айфон сам снимок в базу иногда не принимает, а байты принимает всегда
  async keep(id, blob) { if (Host?.putPic) { if (await Host.putPic(id, blob)) return true; Pics.mem.set(id, blob); return false; } try { const x = Host?.iphone ? { type: blob.type, bytes: await blob.arrayBuffer() } : blob; await Pics.tx('readwrite', s => s.put(x, id)); return true; } catch (e) { Pics.mem.set(id, blob); return false; } },
  async local(id) { if (Pics.mem.has(id)) return Pics.mem.get(id); if (Host?.pic) return Host.pic(id); try { const x = await Pics.tx('readonly', s => s.get(id)); return !x || x instanceof Blob ? x || null : new Blob([x.bytes], { type: x.type }); } catch (e) { return null; } },
  async start() { try { Pics.as = window.claude?.use ? await window.claude.use('assets') : null; } catch (e) { Pics.as = null; } if (Pics.as) Pics.sync(); },
  /** Файл снимка: с устройства или из аккаунта (тогда оставляем копию на устройстве). */
  async blob(ph) { let b = await Pics.local(ph.id); if (b || !ph.a) return b; try { const r = await fetch('/_blob/' + ph.a); if (!r.ok) return null; b = await r.blob(); if (!/^image\//.test(b.type)) return null; await Pics.keep(ph.id, b); return b; } catch (e) { return null; } },
  async src(ph) { if (Pics.urls.has(ph.id)) return Pics.urls.get(ph.id); const b = await Pics.blob(ph), u = b ? URL.createObjectURL(b) : ph.a && Pics.as ? '/_blob/' + ph.a : ''; if (u) Pics.urls.set(ph.id, u); return u; },
  async img(ph) { const u = await Pics.src(ph); if (!u) return null; const im = new Image(); im.src = u; try { await im.decode(); return im; } catch (e) { return null; } },
  /** Отправить в аккаунт снимки, которых там ещё нет. */
  async sync() {
    if (!Pics.as || Pics.busy) return; Pics.busy = true;
    try { for (const p of S.projects) for (const ph of picAll(p)) { if (ph.a) continue; const b = await Pics.local(ph.id); if (!b) continue; const r = await Pics.as.upload(b); ph.a = r.id; touch(p); } }
    catch (e) { if (e && e.code && e.code !== 'unavailable') toast(e.code === 'quota_exceeded' ? tr`Место для фото закончилось: снимки остались на этом устройстве` : tr`Фото остались на этом устройстве`); }
    Pics.busy = false;
  },
  async drop(ph) { Pics.mem.delete(ph.id); const u = Pics.urls.get(ph.id); if (u && u.startsWith('blob:')) URL.revokeObjectURL(u); Pics.urls.delete(ph.id); if (Host?.dropPic) return Host.dropPic(ph.id); try { await Pics.tx('readwrite', s => s.delete(ph.id)); } catch (e) { } if (ph.a && Pics.as) try { await Pics.as.delete(ph.a); } catch (e) { } },
  /** Уменьшить снимок до 1800 точек: хватает, чтобы читать сантиметры, и быстро открывается. */
  async shrink(file) {
    const u = URL.createObjectURL(file), im = new Image(); im.src = u; try { await im.decode(); } catch (e) { URL.revokeObjectURL(u); return null; }
    const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .84)); return blob && { blob, w: c.width, h: c.height };
  },
  /** Снимки для файла копии и обратно. */
  async pack() { const o = {}; for (const p of S.projects) for (const ph of picAll(p)) { const b = await Pics.blob(ph); if (b) o[ph.id] = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); } return o; },
  async unpack(o) { let have = null; try { have = Pics.as && new Set((await Pics.as.list()).assets.map(x => x.id)); } catch (e) { } for (const p of S.projects) for (const ph of picAll(p)) { const d = o[ph.id]; if (typeof d !== 'string' || !d.startsWith('data:image/')) continue; if (!await Pics.local(ph.id)) { const s = atob(d.split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); await Pics.keep(ph.id, new Blob([a], { type: 'image/jpeg' })); } if (have && ph.a && !have.has(ph.a)) delete ph.a; } Pics.sync(); },
};
addEventListener('online', () => Pics.sync());

// ---------- где снято ----------
const SPOT = { ceil: tr`Потолок`, floor: tr`Пол`, panel: tr`Щит`, '': tr`Комната` };
const picAt = (p, ph) => { const r = by(p.rooms, ph.room); return r ? ph.wall != null && r.pts[ph.wall] ? tr`Стена ${Geo.wallName(r.pts, ph.wall)}` : SPOT[ph.spot || ''] : tr`Место не указано`; };
const picRoom = (p, ph) => { const r = by(p.rooms, ph.room), f = r && p.floors.length > 1 && by(p.floors, r.f); return r ? r.t + (f ? ', ' + lower(f.t) : '') : ''; };
const picPlace = (p, ph) => { const r = picRoom(p, ph), a = picAt(p, ph); return r ? `${r}, ${lower(a)}` : a; };
/** Стены, на которых есть что снимать: на них стоят точки, у которых кабель уйдёт под отделку. */
const picWalls = p => p.rooms.filter(r => !ROOM[r.type].out).flatMap(r => r.pts.map((_, i) => ({ r, i, n: p.pts.filter(t => t.room === r.id && t.wall === i && ptCat(t) !== 'mark').length }))).filter(x => x.n);
const picHave = (p, x) => p.photos.some(ph => ph.room === x.r.id && ph.wall === x.i);
const picSort = p => { const o = new Map(p.rooms.map((r, i) => [r.id, p.floors.findIndex(f => f.id === r.f) * 1000 + i])); return p.photos.slice().sort((a, b) => (o.get(a.room) ?? 1e6) - (o.get(b.room) ?? 1e6) || (a.wall ?? 99) - (b.wall ?? 99) || a.at - b.at); };

let picIm = null; // открытый снимок: { id, im }
let picTo = null; // куда лягут снимки, которые сейчас снимают: { room, wall }
/** Открыть камеру или галерею. */
function pickPics(to, cam) { if (cam && Host?.shoot && !Host.nocam) return Host.shoot(cur().id, to); picTo = to || null; const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.capture = 'environment'; else i.multiple = true; i.hidden = true; i.className = 'pick'; i.onchange = () => { i.remove(); takePics([...i.files]); }; $$('.pick').forEach(x => x.remove()); document.body.append(i); i.click(); } // без места на странице айфон теряет выбранный снимок
/** Снимок с камеры телефона. Пока она была открыта, телефон мог закрыть программу, поэтому сначала возвращаемся к объекту. */
let shotBusy = false;
async function hostShot() {
  const s = !shotBusy && Host.shot(); if (!s) return; shotBusy = true; const p = proj(s.about.p);
  if (p && s.about.to?.scan) { if (cur()?.id !== p.id || cur().t !== 'scan') { tab = 'obj'; stack = [{ t: 'obj', id: p.id }, { t: 'scan', id: p.id }]; render(); } try { const r = await fetch(s.url); await scFile(new File([await r.blob()], 'plan.jpg', { type: 'image/jpeg' })); } catch (e) { toast(tr`Не удалось прочитать снимок`); } } // лист с планом: сразу к рамке
  else if (p) { if (cur()?.id !== p.id || !['photos', 'elev'].includes(cur().t)) { tab = 'obj'; stack = [{ t: 'obj', id: p.id }, { t: 'photos', id: p.id }]; render(); } picTo = s.about.to; try { const r = await fetch(s.url); await takePics([new File([await r.blob()], 'foto.jpg', { type: 'image/jpeg', lastModified: s.at })]); } catch (e) { toast(tr`Не удалось прочитать снимок`); } }
  Host.shotDone(); shotBusy = false;
}
async function takePics(files) {
  const p = cp(), to = picTo, L = []; if (!files.length) return; toast(files.length > 1 ? tr`Сохраняю снимки` : tr`Сохраняю снимок`);
  for (const f of files.slice(0, 40)) { const x = await Pics.shrink(f); if (!x) continue; const ph = { id: uid(), at: f.lastModified > 1e12 && f.lastModified <= Date.now() ? f.lastModified : Date.now(), room: to ? to.room : '', wall: to ? to.wall : null, t: '', w: x.w, h: x.h }; if (!await Pics.keep(ph.id, x.blob) && !Pics.as) toast(tr`Память недоступна: снимок останется, пока открыто окно`); p.photos.push(ph); L.push(ph); }
  if (!L.length) return toast(tr`Не удалось прочитать снимок`); if (L.length < files.length) toast(tr`Сохранено ${L.length} из ${files.length}, остальные добавьте ещё раз`); touch(p); Pics.sync();
  if (!to) { render(); return placeSheet(p, L); } if (cur().t === 'photos' || cur().t === 'elev') { if (L.length === 1) go({ t: 'photo', id: p.id, k: L[0].id }); else render(); }
}
/** Где снято: комната, стена на маленьком плане, подпись. */
function placeSheet(p, L, done) {
  const f = { room: L[0].room || (p.rooms.length === 1 ? p.rooms[0].id : ''), wall: L[0].wall, spot: L[0].spot || '' }, many = p.floors.length > 1;
  const body = () => { const r = by(p.rooms, f.room), W = r ? r.pts.map((_, i) => i).filter(i => Geo.wall(r.pts, i) > .25) : []; return `${shHead(L.length > 1 ? tr`Где снято: ${cnt(L.length, tr`снимок`, 'снимка', 'снимков')}` : tr`Где снято`)}<div class="chips">${p.rooms.filter(x => ROOM[x.type]).map(x => `<button class="chip ${x.id === f.room ? 'on' : ''}" data-s="room" data-k="${x.id}">${esc(x.t)}${many ? `<span class="sm" style="color:inherit;opacity:.7">${esc((by(p.floors, x.f) || {}).t || '')}</span>` : ''}</button>`).join('')}</div>
    ${r ? `<div class="col" style="gap:6px"><span class="sm b">${tr`Какая стена. Можно нажать на плане`}</span><canvas id="plm" style="display:block;width:100%;height:170px;border-radius:14px;touch-action:manipulation"></canvas><div class="chips">${W.map(i => `<button class="chip ${f.wall === i ? 'on' : ''}" data-s="wall" data-k="${i}">${Geo.wallName(r.pts, i)}</button>`).join('')}${Object.entries(SPOT).map(([k, t]) => `<button class="chip ${f.wall == null && f.spot === k ? 'on' : ''}" data-s="spot" data-k="${k}">${t}</button>`).join('')}</div></div>` : ''}
    ${L.length === 1 ? `<label class="fld">${tr`Подпись`}<input class="in" id="plT" value="${esc(L[0].t)}" placeholder="${tr`Например: до штукатурки`}"></label>` : ''}<button class="btn p" data-s="ok">${tr`Готово`}</button>`; };
  const map = box => { const r = by(p.rooms, f.room), cv = $('#plm', box); if (!r || !cv) return; const [g, w, h] = setupCanvas(cv), pl = pal(), one = { ...p, rooms: [r], pts: [] }, V = fitView(one, r.f, w, h, 26); g.fillStyle = pl.bg; g.fillRect(0, 0, w, h); drawRooms(g, one, r.f, V, pl); drawOpens(g, { ...p, rooms: [r] }, r.f, V, pl); if (f.wall != null && r.pts[f.wall]) { const a = toPx(V, r.pts[f.wall]), b = toPx(V, r.pts[(f.wall + 1) % r.pts.length]); g.strokeStyle = pl.sel; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } drawLetters(g, r, V, 13, pl.sel, pl.bg, -1.15); cv.onclick = e => { const b = cv.getBoundingClientRect(), n = Geo.nearWall(r.pts, toM(V, P(e.clientX - b.left, e.clientY - b.top))); if (n) { f.wall = n.i; re(box); } }; };
  const re = box => { const t = $('#plT', box), y = box.scrollTop; if (t) L[0].t = t.value.trim(); box.innerHTML = body(); box.scrollTop = y; map(box); };
  sheet(body(), (k, close, box, b) => { if (k === 'room') { f.room = b.dataset.k; f.wall = null; f.spot = ''; } if (k === 'wall') f.wall = +b.dataset.k; if (k === 'spot') { f.wall = null; f.spot = b.dataset.k; } if (k !== 'ok') return re(box); const t = $('#plT', box); if (t) L[0].t = t.value.trim(); for (const ph of L) { if (ph.room !== f.room || ph.wall !== f.wall) { delete ph.q; delete ph.box; } ph.room = f.room; ph.wall = f.wall; if (f.spot) ph.spot = f.spot; else delete ph.spot; } touch(p); close(); (done || render)(); }, { open: map });
}

// ---------- рисование ----------
/** Точки плана и спуски кабеля поверх снимка: тонкий пунктир и кольца, чтобы сам кабель было видно. at(v, z) → { x, y } или null; names — подписи словами. */
function picOver(g, p, W, c, at, k = 1, names = false) {
  const line = (v0, z0, v1, z1) => { const a = at(v0, z0), b = at(v1, z1); if (a && b) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }, on = a => a.room === W.r.id && a.wall === W.i && !a.box && !a.riser;
  g.save(); g.lineCap = 'round'; for (const pass of [0, 1]) { g.lineWidth = (pass ? 1.8 : 3.4) * k; g.setLineDash(pass ? [5 * k, 6 * k] : []); for (const s of c.w.segs) { const G_ = c.groups.find(x => x.key === s.g); g.strokeStyle = pass ? s.kind === 'eq' ? eqCol(PAL.dark) : PAL.dark.c(G_ ? grpCat(G_) : s.kind === 'ctl' || s.kind === 'led' ? 'light' : 'low') : 'rgba(10,14,20,.28)'; if (s.dir) { if (on(s.a) && on(s.b)) { line(W.v(s.a.u), s.a.z, W.v(s.b.u), s.a.z); line(W.v(s.b.u), s.a.z, W.v(s.b.u), s.b.z); } continue; } for (const [a, flat] of [[s.a, s.flatA], [s.b, s.flatB]]) if (on(a) && !flat) line(W.v(a.u), a.z, W.v(a.u), s.m === 'floor' ? 0 : s.m === 'wall' ? W.H - .2 : W.H); } } g.setLineDash([]);
  for (const t of p.pts.filter(t => t.room === W.r.id && t.wall === W.i && ptCat(t) !== 'mark')) {
    const q = at(W.v(t.u), Obj.z(p, t)); if (!q) continue; const col = PAL.light.c(ptCat(t)), n = isSock(t) ? Obj.posts(t) : 1; for (const [st, w] of [['#fff', 5], [col, 2.4]]) { g.strokeStyle = st; g.lineWidth = w * k; g.beginPath(); g.arc(q.x, q.y, 11 * k, 0, 7); g.stroke(); }
    if (names) { txt(g, (isSock(t) ? tr`Розетка` : PT[t.type].t.split(',')[0]) + (n > 1 ? ` ×${n}` : ''), q.x, q.y + 19 * k, 8.2 * k, '#1A212A', { halo: '#fff', w: 800, hw: 3 * k }); continue; }
    const x = q.x + 13 * k, y = q.y - 13 * k; g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(x, y, 9 * k, 0, 7); g.fill(); g.stroke(); g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = g.lineCap = 'round'; if (isSock(t)) for (const e of [-2.8, 2.8]) { g.beginPath(); g.arc(e, 0, 1.6, 0, 7); g.fill(); } else if (isSw(t)) { g.lineWidth = 1.7; g.beginPath(); g.arc(-2, 2.5, 1.7, 0, 7); g.fill(); g.beginPath(); g.moveTo(-2, 2.5); g.lineTo(3.6, -3.4); g.stroke(); } else { g.scale(.5, .5); g.translate(-12, -12); g.lineWidth = 2.8; g.stroke(glyph(GL[t.type] ? t.type : 'out')); } g.restore();
  } g.restore();
}
/** Выпрямленная стена: снимок натягивается на сетку треугольников. X, Y — метры стены → точки холста. */
function picFlat(g, im, M, view, X, Y) {
  const [v0, v1, z0, z1] = view, nx = 22, nz = 16, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, N = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const v = v0 + (v1 - v0) * i / nx, z = z0 + (z1 - z0) * j / nz, q = homoAt(M.to, v, z); N.push({ x: X(v), y: Y(z), sx: q.x * iw, sy: q.y * ih, ok: q.w * M.sg > 1e-6 }); }
  const tri = (a, b, c) => {
    if (!a.ok || !b.ok || !c.ok) return; const sx0 = clamp(Math.min(a.sx, b.sx, c.sx) - 2, 0, iw), sy0 = clamp(Math.min(a.sy, b.sy, c.sy) - 2, 0, ih), sx1 = clamp(Math.max(a.sx, b.sx, c.sx) + 2, 0, iw), sy1 = clamp(Math.max(a.sy, b.sy, c.sy) + 2, 0, ih); if (sx1 - sx0 < 1 || sy1 - sy0 < 1) return;
    const D = (b.sx - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (b.sy - a.sy); if (Math.abs(D) < 1e-6) return; const m = (p, q, r) => [((q - p) * (c.sy - a.sy) - (r - p) * (b.sy - a.sy)) / D, ((r - p) * (b.sx - a.sx) - (q - p) * (c.sx - a.sx)) / D], [xa, xb] = m(a.x, b.x, c.x), [ya, yb] = m(a.y, b.y, c.y), cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, e = q => { const l = hyp(q.x - cx, q.y - cy) || 1; return [q.x + (q.x - cx) / l * .9, q.y + (q.y - cy) / l * .9]; };
    g.save(); g.beginPath(); g.moveTo(...e(a)); g.lineTo(...e(b)); g.lineTo(...e(c)); g.closePath(); g.clip(); g.transform(xa, ya, xb, yb, a.x - xa * a.sx - xb * a.sy, a.y - ya * a.sx - yb * a.sy); g.drawImage(im, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0, sy0, sx1 - sx0, sy1 - sy0); g.restore();
  };
  g.save(); g.beginPath(); g.rect(X(v0), Y(z1), X(v1) - X(v0), Y(z0) - Y(z1)); g.clip(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = N[j * (nx + 1) + i], b = N[j * (nx + 1) + i + 1], c = N[(j + 1) * (nx + 1) + i], d = N[(j + 1) * (nx + 1) + i + 1]; tri(a, b, c); tri(b, d, c); } g.restore();
}
/** Метровая сетка по краям выпрямленной стены. */
function picGrid(g, M, view, X, Y, col, k = 1) {
  const [v0, v1, z0, z1] = view, t = (s, x, y, a) => txt(g, s, x, y, 10 * k, col, { a, w: 700 }); g.save(); g.lineWidth = .8 * k; g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); for (let v = Math.ceil(v0 * 2) / 2; v <= v1 + 1e-6; v += .5) { g.moveTo(X(v), Y(z0)); g.lineTo(X(v), Y(z1)); } for (let z = Math.ceil(z0 * 2) / 2; z <= z1 + 1e-6; z += .5) { g.moveTo(X(v0), Y(z)); g.lineTo(X(v1), Y(z)); } g.stroke(); g.restore();
  const st = (v1 - v0) * Math.abs(X(1) - X(0)) / k < 260 && v1 - v0 > 3 ? 1 : .5; for (let v = Math.ceil(v0 / st) * st; v <= v1 + 1e-6; v += st) t(num(rnd(v, .1)), X(v), Y(z0) + 9 * k, 'center'); for (let z = Math.ceil(z0 * 2) / 2; z <= z1 + 1e-6; z += .5) t(num(rnd(z, .1)), X(v0) - 5 * k, Y(z), 'right');
}

// ---------- список снимков ----------
VIEWS.photos = s => {
  const p = proj(s.id), L = picSort(p), W = picWalls(p), left = W.filter(x => !picHave(p, x)), many = p.floors.length > 1; hd.innerHTML = head(tr`Фото проводки`, esc(p.name || kindT(p)), L.length ? `<button class="ib" data-a="docOpen" data-k="pics" aria-label="${tr`PDF с фото`}">${I.share}</button>` : '');
  const groups = []; for (const ph of L) { const t = picRoom(p, ph) || tr`Место не указано`, g = groups.find(x => x[0] === t); if (g) g[1].push(ph); else groups.push([t, [ph]]); }
  mn.innerHTML = `<div class="card stack">${W.length ? `<div class="row"><span class="f1"><b>${left.length ? tr`Снято ${W.length - left.length} из ${cnt(W.length, tr`стены`, 'стен', 'стен')}` : tr`Все стены сняты`}</b><br><span class="sm">${left.length ? tr`Снимите стены с проводкой, пока их не закрыли.` : tr`Снимки войдут в акт скрытых работ.`}</span></span></div>${bar(W.length - left.length, W.length)}` : `<div><b>${tr`Снимите проводку до штукатурки`}</b><br><span class="sm">${tr`Потом по фото видно, где идёт кабель и где нельзя сверлить.`}</span></div>`}
    <div class="g2"><button class="btn p" data-a="picCam">${I.cam}${tr`Снять`}</button><button class="btn" data-a="picGal">${I.pic}${tr`Из галереи`}</button></div>
    ${left.length ? `<div class="col" style="gap:6px"><span class="sm b">${tr`Осталось снять. Нажмите стену, и откроется камера`}</span><div class="chips">${left.slice(0, s.all ? 99 : 8).map(x => `<button class="chip" data-a="picWall" data-r="${x.r.id}" data-k="${x.i}">${esc(x.r.t)}${many ? ' ' + esc((by(p.floors, x.r.f) || {}).t || '') : ''} ${Geo.wallName(x.r.pts, x.i)}</button>`).join('')}${left.length > 8 && !s.all ? `<button class="chip" data-a="picAll">${tr`Ещё ${left.length - 8}`}</button>` : ''}</div></div>` : ''}</div>
  ${groups.map(([t, l]) => `<h2>${esc(t)}<span class="cnt">${l.length}</span></h2><div class="pgr">${l.map(ph => `<button class="card tap" style="padding:0;overflow:hidden" data-a="picOpen" data-k="${ph.id}"><span class="pth"><img data-ph="${ph.id}" alt=""></span><span style="display:flex;align-items:center;gap:6px;padding:9px 11px"><span class="f1"><b style="font-size:14.5px">${esc(picAt(p, ph))}</b><br><span class="sm cut" style="display:block">${esc(ph.t || day(ph.at))}</span></span>${quadOk(ph.q) ? `<span class="pr" title="${tr`Размеры отмечены`}">${I.ruler}</span>` : ''}</span></button>`).join('')}</div>`).join('')}
  ${L.length ? `<p class="demo">${tr`${Pics.as ? tr`Снимки лежат на этом устройстве и в вашем аккаунте Claude.` : tr`Снимки лежат на этом ${Host ? tr`телефоне` : tr`устройстве`}. Сохраняйте копию с фото в Настройках.`} Знак линейки: на снимке отмечены размеры.`}</p>` : ''}`;
  paint(() => $$('img[data-ph]').forEach(async im => { const ph = by(p.photos, im.dataset.ph), u = ph && await Pics.src(ph); if (u) im.src = u; else im.parentElement.innerHTML = `<span class="sm" style="padding:12px;text-align:center">${tr`Снимок на другом устройстве`}</span>`; }));
};
Object.assign(A, {
  picCam: () => pickPics(null, true), picGal: () => pickPics(null, false), picWall: b => pickPics({ room: b.dataset.r, wall: +b.dataset.k }, true), picAll: () => { cur().all = true; keepY(() => { }); }, picOpen: b => go({ t: 'photo', id: cur().id, k: b.dataset.k }),
  picPlace: () => { const p = cp(), ph = by(p.photos, cur().k); placeSheet(p, [ph]); },
  picDel: () => { const p = cp(), ph = by(p.photos, cur().k); ask(tr`Удалить снимок?`, tr`Вернуть его не получится.`, tr`Удалить`, () => { p.photos = p.photos.filter(x => x !== ph); touch(p); Pics.drop(ph); back(); }, true); },
  picSave: async () => { const ph = by(cp().photos, cur().k), b = await Pics.blob(ph); if (b) saveFile(`foto-${ph.id}.jpg`, b, tr`Снимок сохранён`); },
  picCal: () => { const s = cur(), p = cp(), ph = by(p.photos, s.k); s.cal = { q: clone(quadOk(ph.q) ? ph.q : [P(.1, .14), P(.9, .14), P(.9, .86), P(.1, .86)]), box: ph.box ? ph.box.slice() : null }; render(); scrollTo(0, 0); },
  picCalX: () => { delete cur().cal; render(); }, picCalNo: () => { const s = cur(), p = cp(), ph = by(p.photos, s.k); delete ph.q; delete ph.box; delete s.cal; touch(p); render(); },
  picCalOk: () => { const s = cur(), p = cp(), ph = by(p.photos, s.k); if (!quadOk(s.cal.q)) return toast(tr`Метки перепутаны: поставьте их по углам`); ph.q = s.cal.q.map(q => P(rnd(q.x, .0001), rnd(q.y, .0001))); if (s.cal.box) ph.box = s.cal.box; else delete ph.box; delete s.cal; s.flat = true; touch(p); render(); toast(tr`Теперь нажмите на фото`); },
  picBox: b => { const s = cur(), W = picWall(cp(), by(cp().photos, s.k)), k = b.dataset.k, d = k !== 'all' && k !== 'own' && by(Obj.doors(cp(), W.r).map(x => ({ ...x, id: x.o.id })), k); s.cal.box = k === 'all' ? null : d ? openBox(cp(), W, d) : (s.cal.box || [0, W.L, 0, W.H]).slice(); s.cal.on = k; render(); },
  picMode: b => { cur().flat = b.dataset.k === '1'; render(); }, picPts: () => { cur().pts = cur().pts === false; render(); }, picClr: () => { cur().tap = []; render(); },
});
IN.picB = el => { const s = cur(), W = picWall(cp(), by(cp().photos, s.k)), i = +el.dataset.k, v = parseLen(el.value); if (v == null) return; (s.cal.box = s.cal.box || [0, W.L, 0, W.H])[i] = clamp(v, 0, i < 2 ? W.L : W.H); };
/** Прямоугольник двери или окна на стене: [v0, v1, z0, z1]. */
function openBox(p, W, d) { const win = d.o.kind === 'win', big = W.r.type === 'balcony' || d.w > 3, a = W.v(d.u - d.w / 2), b = W.v(d.u + d.w / 2); return [Math.min(a, b), Math.max(a, b), win ? (big ? .4 : WIN0) : 0, Math.min(W.H - .1, win ? WIN1 : d.o.kind === 'pass' ? 2.3 : DOORH)].map(x => rnd(x, .001)); }

// ---------- один снимок ----------
VIEWS.photo = s => {
  const p = proj(s.id), ph = by(p.photos, s.k); if (!ph) { stack.pop(); return render(); } const W = picWall(p, ph), M = picMap(p, ph), c = calc(p), cal = s.cal, flat = !!(M && s.flat && !cal); s.tap = s.tap || [];
  hd.innerHTML = head(cal ? tr`Метки на фото` : esc(picRoom(p, ph) || tr`Фото`), cal ? tr`Стена ${Geo.wallName(W.r.pts, W.i)}` : `${esc(picAt(p, ph))}, ${day(ph.at)}`, cal ? '' : `<button class="ib" data-a="picSave" aria-label="${tr`Сохранить снимок`}">${I.share}</button><button class="ib" data-a="picDel" aria-label="${tr`Удалить снимок`}">${I.del}</button>`);
  const doors = W ? Obj.doors(p, W.r).filter(d => d.wall === W.i) : [], bx = cal && picBox(W, cal), on = cal && (cal.on || (cal.box ? 'own' : 'all')), T = s.tap, cm = v => tr`${nf0.format(Math.round(v * 100))} см`, a = T[T.length - 1], b = T.length > 1 ? T[0] : null;
  mn.innerHTML = `${M && !cal ? seg('picMode', [['0', tr`Как снято`], ['1', tr`Ровно`]], flat ? '1' : '0') : ''}
  <div class="card" style="padding:0;overflow:hidden"><canvas id="phc" style="display:block;width:100%;touch-action:${cal || M ? 'none' : 'pan-y'};background:#101317" aria-label="${tr`Снимок`}"></canvas></div>
  ${cal ? `<div class="card stack"><div><b>${tr`Поставьте метки на углы`}</b><br><span class="sm">${tr`1 слева сверху, 2 справа сверху, 3 справа снизу, 4 слева снизу. Тяните метку, рядом появится увеличение.`}</span></div>
    <div class="col" style="gap:6px"><span class="sm b">${tr`Что отмечаете`}</span><div class="chips">${[['all', tr`Вся стена`], ...doors.map(d => [d.o.id, tr`${{ win: tr`Окно`, pass: tr`Проём` }[d.o.kind] || tr`Дверь`} ${mTxt(d.w)} м`]), ['own', tr`Свой размер`]].map(([k, t]) => `<button class="chip ${on === k ? 'on' : ''}" data-a="picBox" data-k="${k}">${t}</button>`).join('')}</div></div>
    ${on !== 'all' ? `<div class="g2">${[[0, tr`Левый край от угла ${W.a}, м`], [1, tr`Правый край от угла ${W.a}, м`], [3, tr`Верх от пола, м`], [2, tr`Низ от пола, м`]].map(([i, t]) => `<label class="fld">${t}<input class="in n" inputmode="decimal" data-i="picB" data-k="${i}" value="${numTxt(rnd(bx[i], .01))}"></label>`).join('')}</div>${on !== 'own' ? `<span class="sm">${tr`Высота двери и окна обычная. Измерили точнее, впишите своё.`}</span>` : ''}` : `<span class="sm">${tr`Стена ${mTxt(W.L)} м, потолок ${mTxt(W.H)} м. Если стена в кадре не вся, отметьте дверь, окно или любой прямоугольник, размер которого знаете.`}</span>`}
    <div class="g2"><button class="btn" data-a="picCalX">${tr`Отмена`}</button><button class="btn p" data-a="picCalOk">${I.tick}${tr`Готово`}</button></div>${ph.q ? `<button class="btn r" data-a="picCalNo">${tr`Убрать размеры с фото`}</button>` : ''}</div>`
    : `${M ? `<div class="card stack">${a ? `<div class="facts">${fact(tr`От угла ${W.a}`, cm(a.v))}${fact(tr`От угла ${W.b}`, cm(W.L - a.v))}${fact(tr`От пола`, cm(a.z))}${b ? fact(tr`Между метками`, cm(hyp(a.v - b.v, a.z - b.z))) : ''}</div>${b ? `<span class="sm">${tr`По ширине ${cm(Math.abs(a.v - b.v))}, по высоте ${cm(Math.abs(a.z - b.z))}.`}</span>` : ''}<button class="btn s" style="width:100%" data-a="picClr">${tr`Убрать метки`}</button>` : `<div class="iss info">${I.ruler}<span><b>${tr`Нажмите на фото`}</b><br><span class="sm">${tr`Увидите сантиметры от углов и от пола. Второе нажатие покажет расстояние между метками. Двумя пальцами можно приблизить.`}</span></span></div>`}</div><div class="card" style="padding:6px 14px">${swt('picP', tr`Точки и кабель по плану`, s.pts !== false, tr`Поверх фото, чтобы сравнить с планом`)}</div>` : W ? `<div class="card stack"><div class="iss info">${I.ruler}<span><b>${tr`Сделайте из фото чертёж`}</b><br><span class="sm">${tr`Отметьте углы стены, двери или окна. После этого нажимайте в любое место и видьте сантиметры от угла и от пола.`}</span></span></div><button class="btn p" data-a="picCal">${tr`Отметить углы`}</button></div>` : `<div class="card stack"><div><b>${tr`Привяжите снимок к стене`}</b><br><span class="sm">${tr`Тогда на нём можно измерять, и он встанет в акт скрытых работ на своё место.`}</span></div></div>`}
    <button class="card row tap" data-a="picPlace"><span class="ic">${I.edit}</span><span class="f1"><b>${esc(picPlace(p, ph))}</b><br><span class="sm">${esc(ph.t || tr`Изменить место или добавить подпись`)}</span></span></button>${M ? `<button class="btn" data-a="picCal">${I.ruler}${tr`Поправить метки углов`}</button>` : ''}`}`;
  paint(async () => { const im = picIm && picIm.id === ph.id ? picIm.im : await Pics.img(ph); if (cur() !== s) return; if (!im) { $('#phc').parentElement.innerHTML = `<div class="empty"><b>${tr`Снимка здесь нет`}</b><span class="sm">${tr`Он остался на устройстве, где его сняли. Откройте программу там с интернетом, и снимок появится.`}</span></div>`; return; } picIm = { id: ph.id, im }; picStage(s, p, ph, im, W, M, c, flat); });
};
IN.picP = el => { cur().pts = el.checked; keepY(() => { }); };

/** Холст снимка: приближение двумя пальцами, измерение нажатием, перетаскивание меток. */
function picStage(s, p, ph, im, W, M, c, flat) {
  const cv = $('#phc'); if (!cv) return; const cal = s.cal, w = cv.clientWidth, view = flat && picView(M), pad = flat ? { l: 34, r: 10, t: 10, b: 22 } : { l: 0, r: 0, t: 0, b: 0 }, iw = im.naturalWidth, ih = im.naturalHeight, maxH = Math.max(260, Math.min(innerHeight * (cal ? .56 : .62), 640));
  let k0, h; if (flat) { k0 = Math.min((w - pad.l - pad.r) / (view[1] - view[0]), (maxH - pad.t - pad.b) / (view[3] - view[2])); h = (view[3] - view[2]) * k0 + pad.t + pad.b; } else { k0 = Math.min(w / iw, maxH / ih); h = ih * k0; } cv.style.height = h + 'px';
  const V = s.view && s.view.flat === flat && !cal ? s.view : (s.view = { flat, k: 1, x: 0, y: 0 }), ox = flat ? pad.l + (w - pad.l - pad.r - (view[1] - view[0]) * k0) / 2 : (w - iw * k0) / 2;
  // координаты снимка (доли) или стены (м) → холст
  const px = (x, y) => P((ox + x * iw * k0) * V.k + V.x, y * ih * k0 * V.k + V.y), un = q => P(((q.x - V.x) / V.k - ox) / (iw * k0), (q.y - V.y) / V.k / (ih * k0)), X = v => (ox + (v - view[0]) * k0) * V.k + V.x, Y = z => (pad.t + (view[3] - z) * k0) * V.k + V.y;
  const at = flat ? (v, z) => P(X(v), Y(z)) : (v, z) => { const q = homoAt(M.to, v, z); return q.w * M.sg > 1e-6 ? px(q.x, q.y) : null; }, wall = flat ? q => ({ v: (((q.x - V.x) / V.k) - ox) / k0 + view[0], z: view[3] - ((q.y - V.y) / V.k - pad.t) / k0 }) : q => { const u = un(q), r = homoAt(M.from, u.x, u.y); return { v: r.x, z: r.y }; };
  let drag = -1, off = null, base = null;
  const draw = () => {
    const [g] = setupCanvas(cv, w, h); g.fillStyle = flat ? pal().bg : '#101317'; g.fillRect(0, 0, w, h);
    if (flat) { if (!base || base.k !== V.k) { const kk = Math.min(2, devicePixelRatio || 1) * Math.min(V.k, 2.5), o = document.createElement('canvas'), bw = (view[1] - view[0]) * k0, bh = (view[3] - view[2]) * k0; o.width = Math.ceil(bw * kk); o.height = Math.ceil(bh * kk); const q = o.getContext('2d'); q.setTransform(kk, 0, 0, kk, 0, 0); picFlat(q, im, M, view, v => (v - view[0]) * k0, z => (view[3] - z) * k0); base = { c: o, k: V.k }; } g.drawImage(base.c, X(view[0]), Y(view[3]), (view[1] - view[0]) * k0 * V.k, (view[3] - view[2]) * k0 * V.k); picGrid(g, M, view, X, Y, pal().ink); }
    else { const a = px(0, 0); g.drawImage(im, a.x, a.y, iw * k0 * V.k, ih * k0 * V.k); }
    if (cal) {
      const q = cal.q.map(q => px(q.x, q.y)); g.fillStyle = 'rgba(36,112,238,.16)'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); q.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = '#2470EE'; g.lineWidth = 2; g.stroke();
      q.forEach((q, i) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(q.x, q.y, 14, 0, 7); g.stroke(); g.strokeStyle = '#2470EE'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#2470EE'; g.beginPath(); g.arc(q.x, q.y, 2.5, 0, 7); g.fill(); const d = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i], tx = clamp(q.x + d[0] * 22, 11, w - 11), ty = clamp(q.y + d[1] * 22, 11, h - 11); g.beginPath(); g.arc(tx, ty, 10, 0, 7); g.fill(); txt(g, String(i + 1), tx, ty + .5, 12, '#fff', { w: 800 }); });
      if (drag >= 0) { const m = q[drag], R = 58, lx = m.x < w / 2 ? w - R - 10 : R + 10, ly = R + 10, z = 3; g.save(); g.beginPath(); g.arc(lx, ly, R, 0, 7); g.fillStyle = '#101317'; g.fill(); g.clip(); g.translate(lx - m.x * z, ly - m.y * z); g.scale(z, z); const a = px(0, 0); g.drawImage(im, a.x, a.y, iw * k0, ih * k0); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(lx, ly, R, 0, 7); g.stroke(); g.strokeStyle = '#2470EE'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx - 16, ly); g.lineTo(lx + 16, ly); g.moveTo(lx, ly - 16); g.lineTo(lx, ly + 16); g.stroke(); }
      return;
    }
    if (M && s.pts !== false) picOver(g, p, W, c, at);
    if (M) s.tap.forEach((t, i) => { const q = at(t.v, t.z); if (!q) return; if (i === s.tap.length - 1) { g.save(); g.lineWidth = 1.6; g.setLineDash([5, 4]); g.strokeStyle = '#FFC233'; for (const [v, z] of [[t.v > W.L - t.v ? W.L : 0, t.z], [t.v, 0]]) { const e = at(v, z); if (e) { g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(e.x, e.y); g.stroke(); } } g.restore(); } g.fillStyle = '#FFC233'; g.strokeStyle = '#1B222B'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 6, 0, 7); g.fill(); g.stroke(); }); if (M && s.tap.length > 1) { const [a, b] = s.tap.map(t => at(t.v, t.z)); if (a && b) { g.strokeStyle = '#FFC233'; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }
  };
  const fix = () => { V.k = clamp(V.k, 1, 6); V.x = clamp(V.x, w * (1 - V.k), 0); V.y = clamp(V.y, h * (1 - V.k), 0); if (V.k === 1) V.x = V.y = 0; }, pos = e => { const b = cv.getBoundingClientRect(); return P(e.clientX - b.left, e.clientY - b.top); }, T = new Map(); let mv = 0, st = null, raf = 0; const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  cv.onpointerdown = e => { const q = pos(e); T.set(e.pointerId, q); mv = 0; if (cal) { const L = cal.q.map((c, i) => { const m = px(c.x, c.y); return [hyp(m.x - q.x, m.y - q.y), i, m]; }).sort((a, b) => a[0] - b[0])[0]; drag = L[1]; off = P(L[2].x - q.x, L[2].y - q.y); if (L[0] > 60) off = P(0, 0); cv.setPointerCapture(e.pointerId); if (L[0] > 60) { const u = un(q); cal.q[drag] = P(clamp(u.x, 0, 1), clamp(u.y, 0, 1)); } soon(); return; } if (T.size === 2) { const [a, b] = [...T.values()]; st = { d: hyp(a.x - b.x, a.y - b.y) || 1, k: V.k, x: V.x, y: V.y, m: P((a.x + b.x) / 2, (a.y + b.y) / 2) }; mv = 99; } else st = { q, x: V.x, y: V.y }; if (M) cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => {
    if (!T.has(e.pointerId)) return; const q = pos(e), o = T.get(e.pointerId); mv += hyp(q.x - o.x, q.y - o.y); T.set(e.pointerId, q);
    if (cal) { if (drag < 0) return; const u = un(P(q.x + off.x, q.y + off.y)); cal.q[drag] = P(clamp(u.x, 0, 1), clamp(u.y, 0, 1)); return soon(); } if (!M || !st) return;
    if (T.size === 2 && st.d) { const [a, b] = [...T.values()], m = P((a.x + b.x) / 2, (a.y + b.y) / 2); V.k = clamp(st.k * hyp(a.x - b.x, a.y - b.y) / st.d, 1, 6); V.x = m.x - (st.m.x - st.x) * V.k / st.k; V.y = m.y - (st.m.y - st.y) * V.k / st.k; } else if (st.q && V.k > 1 && mv > 6) { V.x = st.x + q.x - st.q.x; V.y = st.y + q.y - st.q.y; } else return; fix(); soon();
  };
  cv.onpointerup = cv.onpointercancel = e => { const q = T.get(e.pointerId); T.delete(e.pointerId); if (cal) { drag = -1; soon(); return; } if (T.size) { st = { q: [...T.values()][0], x: V.x, y: V.y }; mv = 99; return; } if (e.type === 'pointerup' && M && q && mv < 8) { const t = wall(q); if (t.v < -.02 || t.v > W.L + .02 || t.z < -.02 || t.z > W.H + .02) return toast(tr`Это место за краем стены`); s.tap = [...s.tap, { v: clamp(t.v, 0, W.L), z: clamp(t.z, 0, W.H) }].slice(s.tap.length > 1 ? 2 : 0); keepY(() => { }); } };
  cv.onwheel = e => { if (cal || !M) return; e.preventDefault(); const q = pos(e), k = clamp(V.k * Math.exp(-e.deltaY / 400), 1, 6); V.x = q.x - (q.x - V.x) * k / V.k; V.y = q.y - (q.y - V.y) * k / V.k; V.k = k; fix(); soon(); };
  draw();
}

// ---------- фото в PDF ----------
/** Снимки по комнатам: с размерами — выпрямленная стена с сеткой и точками плана, без размеров — как снято. */
async function drawAlbum(d, p, c) {
  const { g } = d, W0 = DW - 2 * DM; let n = 0;
  for (const ph of picSort(p)) {
    const im = await Pics.img(ph); if (!im) continue; n++; const M = picMap(p, ph), t = picPlace(p, ph), sub = [ph.t, day(ph.at)].filter(Boolean).join(', ');
    if (M) { const v = picView(M), k = Math.min((W0 - 34) / (v[1] - v[0]), 272 / (v[3] - v[2])), w = (v[1] - v[0]) * k, h = (v[3] - v[2]) * k, x0 = DM + 24 + (W0 - 34 - w) / 2; d.need(h + 50); d.T(t, DM, d.y + 8, 11, DC.ink, 'left', 800); d.T(sub, DW - DM, d.y + 8, 9, DC.mut, 'right'); d.y += 20; const y0 = d.y, X = q => x0 + (q - v[0]) * k, Y = z => y0 + (v[3] - z) * k; g.fillStyle = '#EEF1F4'; g.fillRect(x0, y0, w, h); picFlat(g, im, M, v, X, Y); g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); picOver(g, p, M.W, c, (a, z) => P(X(a), Y(z)), .8, true); g.restore(); picGrid(g, M, v, X, Y, DC.mut, .82); d.y += h + 28; }
    else { const k = Math.min(W0 / im.naturalWidth, 268 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; d.need(h + 36); d.T(t, DM, d.y + 8, 11, DC.ink, 'left', 800); d.T(sub, DW - DM, d.y + 8, 9, DC.mut, 'right'); d.y += 20; g.drawImage(im, DM + (W0 - w) / 2, d.y, w, h); d.y += h + 16; }
  }
  if (!n) d.para(tr`Снимков на этом устройстве нет.`, DM, W0);
}
DOCS.pics = [tr`Фото проводки`, tr`Каждая стена: снимок, размеры, точки и кабель`];
DOCF.pics = p => { const d = newDoc(p, tr`Фото проводки до отделки`, docSub(p)); d.para(tr`Сетка на снимках через 0,5 м: снизу метры от левого угла, слева метры от чистого пола. Кружки и пунктир показывают точки и спуски кабеля по плану.`, DM, DW - 2 * DM, 9.5, DC.ink, 600); d.y += 6; return d; };
