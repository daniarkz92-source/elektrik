'use strict';
// План с картинки: PDF, скриншот или фото дизайн-проекта → комнаты, двери, окна и точки. Всё считается на самом телефоне (recog.js).
// Шаги: файл → лист (PDF) → рамка вокруг плана → один известный размер → комнаты → значки. Картинка остаётся под планом (p.unders).

let Sc = null; // что разбираем сейчас: { p, f, pdf, src, q, lean, im, texts, rul, k, res, … }
const SCMAX = 1900; // длинная сторона плана в точках: стены и значки ещё чёткие, телефон считает секунду-две
/** Уменьшить картинку, усредняя точки: Safari при сильном уменьшении теряет тонкие линии, а так рамка во всех браузерах одинаковая. */
function shrink(c, k) {
  const W = c.width, H = c.height, w = Math.max(1, Math.round(W / k)), h = Math.max(1, Math.round(H / k)), s = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, data = new Uint8ClampedArray(w * h * 4), row = new Float32Array(w * 3);
  const cut = (n, m) => Array.from({ length: n + 1 }, (_, i) => Math.round(i * m / n)), X = cut(w, W), Y = cut(h, H);
  for (let y = 0; y < h; y++) { row.fill(0); const a = Math.min(Y[y], H - 1), b = Math.max(a + 1, Y[y + 1]); for (let v = a; v < b; v++) for (let x = 0, o = v * W * 4; x < w; x++) { const p = Math.min(X[x], W - 1), q = Math.max(p + 1, X[x + 1]); let r = 0, g = 0, l = 0; for (let u = o + p * 4, e = o + q * 4; u < e; u += 4) { r += s[u]; g += s[u + 1]; l += s[u + 2]; } const n = q - p; row[x * 3] += r / n; row[x * 3 + 1] += g / n; row[x * 3 + 2] += l / n; } for (let x = 0, o = y * w * 4; x < w; x++, o += 4) { data[o] = row[x * 3] / (b - a); data[o + 1] = row[x * 3 + 1] / (b - a); data[o + 2] = row[x * 3 + 2] / (b - a); data[o + 3] = 255; } }
  return { width: w, height: h, data };
}
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const breathe = () => new Promise(ok => setTimeout(ok, 16));

// ---------- PDF ----------
const PdfIn = {
  lib: null,
  async open(file) {
    PdfIn.lib = PdfIn.lib || import('./lib/pdf.start.js').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('js/lib/pdf.worker.start.js', document.baseURI).href; return m; }); let m; try { m = await PdfIn.lib; } catch (e) { PdfIn.lib = null; throw e; }
    return m.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0, isEvalSupported: false, useWasm: false, useWorkerFetch: false, enableXfa: false, wasmUrl: new URL('js/lib/', document.baseURI).href }).promise;
  },
  /** Часть листа на холсте: box — рамка в точках листа, side — длинная сторона холста. */
  async draw(page, side, box) { const v0 = page.getViewport({ scale: 1 }), b = box || [0, 0, v0.width, v0.height], s = side / Math.max(b[2], b[3]), c = cnv(b[2] * s, b[3] * s), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: g, canvas: null, viewport: page.getViewport({ scale: s, offsetX: -b[0] * s, offsetY: -b[1] * s }), background: '#fff' }).promise; return { c, s }; },
  /** Надписи листа с местом: x, y — середина в точках листа. */
  async texts(page) { const v = page.getViewport({ scale: 1 }), t = v.transform; try { return (await page.getTextContent()).items.filter(i => i.str && i.str.trim()).map(i => { const m = i.transform, l = hyp(m[0], m[1]) || 1, x = m[4] + m[0] / l * i.width / 2 - m[1] / l * i.height * .35, y = m[5] + m[1] / l * i.width / 2 + m[0] / l * i.height * .35; return { s: i.str.trim(), x: t[0] * x + t[2] * y + t[4], y: t[1] * x + t[3] * y + t[5], h: hyp(m[2], m[3]), w: i.width, up: Math.abs(t[1] * m[0] + t[3] * m[1]) > Math.abs(t[0] * m[0] + t[2] * m[1]) * .1 }; }); } catch (e) { return []; } },
};

// ---------- картинка под планом ----------
const Under = {
  mem: new Map(),
  of: (p, f) => (p.unders || []).find(u => u.f === f),
  /** Картинка этажа для рисования; пока грузится — null, потом план перерисуется. */
  img(u) { const m = Under.mem.get(u.id); if (m) return m.im; Under.mem.set(u.id, { im: null }); Pics.img(u).then(im => { if (!im) return; const d = cnv(im.naturalWidth, im.naturalHeight), g = d.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); Under.mem.set(u.id, { im, dark: d }); if (cur()?.t === 'plan') Ed.draw(); }); return null; },
  draw(g, p, f, V, dark) { const u = Under.of(p, f); if (!u || u.off) return; const im = Under.img(u); if (!im) return; const a = toPx(V, u); g.save(); g.globalAlpha = .5; g.drawImage(dark ? Under.mem.get(u.id).dark : im, a.x, a.y, u.w / u.k * V.s, u.h / u.k * V.s); g.restore(); },
  drop(p, u) { p.unders = p.unders.filter(x => x !== u); Under.mem.delete(u.id); Pics.drop(u); },
  async keep(p, f, c, k, at) { const old = Under.of(p, f), blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88)), u = { id: uid(), at: Date.now(), f, w: c.width, h: c.height, k: rnd(k, .001), x: rnd(at.x, .001), y: rnd(at.y, .001) }; if (blob) await Pics.keep(u.id, blob); if (old) Under.drop(p, old); (p.unders = p.unders || []).push(u); touch(p); Pics.sync(); return u; },
};

// ---------- холст: сдвиг и приближение двумя пальцами, перетаскивание, лупа ----------
/** o: w, h — размер картинки; paint(g, V); grab(q) — за что взялись; drag(what, q); drop(what); tap(q). q — в точках картинки. */
function stageOn(cv, o) {
  if (!cv) return o; // экран уже сменился
  const W = cv.clientWidth, H = cv.clientHeight, fit = () => { const s = Math.min((W - 24) / o.w, (H - 24) / o.h); return { s, ox: (W - o.w * s) / 2, oy: (H - o.h * s) / 2 }; }, V0 = fit(); let V = o.view || V0, st = null, pin = null, lens = null; const ptr = new Map(), at = e => { const b = cv.getBoundingClientRect(); return P(e.clientX - b.left, e.clientY - b.top); }, un = q => P((q.x - V.ox) / V.s, (q.y - V.oy) / V.s);
  const draw = () => {
    const [g] = setupCanvas(cv, W, H); g.fillStyle = pal().bg; g.fillRect(0, 0, W, H); o.view = V; g.imageSmoothingQuality = 'high'; g.drawImage(o.im, V.ox, V.oy, o.w * V.s, o.h * V.s); o.paint(g, V);
    if (lens) { const r = 58, q = toPx(V, lens), lx = q.x < W / 2 ? W - r - 12 : r + 12, ly = r + 12, z = Math.max(2.2 * V.s, 1.1), v = { s: z, ox: lx - lens.x * z, oy: ly - lens.y * z }; g.save(); g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip(); g.drawImage(o.im, v.ox, v.oy, o.w * z, o.h * z); g.strokeStyle = '#D92B2B'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx - r, ly); g.lineTo(lx - 5, ly); g.moveTo(lx + 5, ly); g.lineTo(lx + r, ly); g.moveTo(lx, ly - r); g.lineTo(lx, ly - 5); g.moveTo(lx, ly + 5); g.lineTo(lx, ly + r); g.stroke(); g.restore(); g.beginPath(); g.arc(lx, ly, r, 0, 7); g.lineWidth = 3; g.strokeStyle = pal().sel; g.stroke(); }
  };
  cv.onpointerdown = e => { e.preventDefault(); document.activeElement?.blur?.(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } ptr.set(e.pointerId, at(e)); if (ptr.size === 1) { const q = at(e), w = o.grab?.(un(q), 26 / V.s); st = { q, v: V, w: w || null, d: w && w.at ? P(w.at.x - un(q).x, w.at.y - un(q).y) : P(0, 0), go: false }; } else if (ptr.size === 2) { if (st?.go && st.w) o.drop?.(st.w, true); st = null; lens = null; const [a, b] = [...ptr.values()]; pin = { d: hyp(a.x - b.x, a.y - b.y) || 1, m: P((a.x + b.x) / 2, (a.y + b.y) / 2), v: V }; } };
  cv.onpointermove = e => {
    if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.set(e.pointerId, q);
    if (pin && ptr.size > 1) { const [a, b] = [...ptr.values()], m = P((a.x + b.x) / 2, (a.y + b.y) / 2), s = clamp(pin.v.s * hyp(a.x - b.x, a.y - b.y) / pin.d, V0.s * .6, Math.max(6, V0.s * 12)), w = toM(pin.v, pin.m); V = { s, ox: m.x - w.x * s, oy: m.y - w.y * s }; return draw(); }
    if (!st) return; if (!st.go && hyp(q.x - st.q.x, q.y - st.q.y) < (e.pointerType === 'mouse' ? 3 : 8)) return; st.go = true;
    if (st.w) { const w = un(q), t = P(clamp(w.x + st.d.x, 0, o.w), clamp(w.y + st.d.y, 0, o.h)); if (st.w.lens !== false) lens = t; o.drag(st.w, t); } else V = { s: st.v.s, ox: st.v.ox + q.x - st.q.x, oy: st.v.oy + q.y - st.q.y }; draw();
  };
  cv.onpointerup = cv.onpointercancel = e => { if (!ptr.has(e.pointerId)) return; const q = at(e); ptr.delete(e.pointerId); if (pin) { if (ptr.size < 2) pin = null; st = null; return; } const s = st; st = null; lens = null; if (!s) return; if (s.go) { if (s.w) o.drop?.(s.w); draw(); } else if (e.type === 'pointerup') o.tap?.(un(q), 22 / V.s); };
  cv.onwheel = e => { e.preventDefault(); const q = at(e), w = toM(V, q), s = clamp(V.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), V0.s * .6, Math.max(6, V0.s * 12)); V = { s, ox: q.x - w.x * s, oy: q.y - w.y * s }; draw(); };
  draw(); o.draw = draw; return o;
}
const knob = (g, q, r = 11) => { g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#D92B2B'; g.stroke(); g.beginPath(); g.arc(q.x, q.y, 1.8, 0, 7); g.fillStyle = '#D92B2B'; g.fill(); };
const scBox = dock => `<div class="pbox"><canvas aria-label="${tr`Картинка с планом`}"></canvas><div id="scB"></div></div><div class="dock">${dock}</div>`;
/** Показать, что программа занята: распознавание на телефоне идёт секунду-две. */
const scBusy = t => { const b = $('#scB'); if (b) b.innerHTML = t ? `<div class="pill" role="status"><span class="cut">${t}</span></div>` : ''; };

// ---------- выбор файла ----------
VIEWS.scan = s => {
  const p = proj(s.id); if (s.k && (!Sc || Sc.p !== p)) { stack = stack.filter(x => x.t !== 'scan'); stack.push({ t: 'scan', id: p.id }); s = cur(); } if (s.k) return SCAN[s.k](p, s);
  const f = by(p.floors, Ed.p === p && by(p.floors, Ed.f) ? Ed.f : p.floors[0].id); if (!Sc || Sc.p !== p) Sc = { p, f: f.id };
  hd.innerHTML = head(tr`План с картинки`, esc(p.name || kindT(p)) + (p.floors.length > 1 ? ', ' + esc(lower(f.t)) : ''));
  mn.innerHTML = `<div id="bkC"></div><div class="card stack"><div><b>${tr`Откройте план из дизайн-проекта`}</b><br><span class="sm">${tr`Из PDF программа сама начертит комнаты, двери, розетки, выключатели и свет. С фото и скриншота найдёт стены, комнаты, двери и окна. Вы поправите и получите кабель, щит и смету.`}</span></div>
    <button class="btn p" data-a="scPdf">${I.docs || I.layers}${tr`Файл PDF`}</button><div class="g2"><button class="btn" data-a="scPic">${I.pic}${tr`Из галереи`}</button><button class="btn" data-a="scCam">${I.cam}${tr`Снять лист`}</button></div></div>
  <div class="card stack"><b>${tr`Как получится точнее`}</b>${[tr`PDF точнее всего. Загружайте проект целиком: нужные листы программа найдёт сама.`, tr`Названия, площадь и периметр в комнатах программа прочитает сама и найдёт по ним масштаб.`, tr`Лучше план без мебели: «План стен», «Обмерный план».`, tr`Скриншот делайте крупно, чтобы план занял весь экран.`, tr`Лист снимайте прямо сверху, при ровном свете.`].map(t => `<div class="iss info">${I.info}<span class="sm">${t}</span></div>`).join('')}</div>
  <p class="demo">${tr`Всё распознаётся на вашем устройстве, бесплатно и без интернета. Файл никуда не отправляется.`}</p>`;
};
function scPick(accept, cam) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; if (cam) i.capture = 'environment'; i.hidden = true; i.className = 'pick'; i.onchange = () => { i.remove(); if (i.files[0]) scFile(i.files[0]); }; $$('.pick').forEach(x => x.remove()); document.body.append(i); i.click(); }
async function scFile(file) {
  const p = cp(), f = Sc && Sc.p === p ? Sc.f : p.floors[0].id, pdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name); toast(tr`Открываю файл`);
  try {
    if (pdf) { const d = await PdfIn.open(file); Sc = { p, f, pdf: d, pages: d.numPages }; if (cur()?.t !== 'scan') return; if (d.numPages > 1) return go({ t: 'scan', id: p.id, k: 'page' }); return await Bk.one(1); }
    const u = URL.createObjectURL(file), im = new Image(); im.src = u; try { await im.decode(); } finally { URL.revokeObjectURL(u); }
    const s = Math.min(1, 3000 / Math.max(im.naturalWidth, im.naturalHeight)), c = cnv(im.naturalWidth * s, im.naturalHeight * s), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); Sc = { p, f, src: c, texts: [] }; scFrame();
  } catch (e) { toast(''); $('.toast')?.remove(); sheet(`${shHead(tr`Файл не открылся`)}<p class="sm">${e?.name === 'PasswordException' ? tr`PDF закрыт паролем. Откройте его в другой программе и сделайте скриншот плана.` : pdf ? tr`Этот PDF здесь не читается. Откройте его в другой программе, сделайте скриншот плана и загрузите его.` : tr`Это не картинка или файл повреждён. Попробуйте другой файл или скриншот.`}</p><button class="btn p" data-s="x">${tr`Понятно`}</button>`); }
}
async function scPage(n) { const p = Sc.p; toast(tr`Открываю лист ${n}`); const page = await Sc.pdf.getPage(n), { c, s } = await PdfIn.draw(page, 1700); Object.assign(Sc, { page, src: c, ps: s, all: await PdfIn.texts(page), q: null }); $('.toast')?.remove(); if (cur()?.t === 'scan' && Sc.p === p) scFrame(); }
/** Где на листе сам план: самое большое пятно закрашенных стен. Стены двумя линиями так не отличить от таблиц, тогда рамку ставит мастер. */
function scWalls(c) {
  const s = Math.min(1, 1100 / Math.max(c.width, c.height)), t = cnv(c.width * s, c.height * s), g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); const im = Rec.prep(Rec.even(g.getImageData(0, 0, t.width, t.height))), N = Sc.page ? Rec.scale(Sc.all) : 0; let best = null;
  for (const k of [...(N ? [Sc.ps * s * 72 / .0254 / N] : []), 60, 38]) { const r = Rec.walls(im, k, 150); if (!r.fill) continue; const C = Rec.close(Rec.close(r.W, im.w, im.h, 1.4 * k, .6 * k, r.F, 1.4 * k), im.w, im.h, 0, .6 * k, r.F, 3 * k), o = Rec.comps(C, im.w, im.h).out.reduce((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? b : a, { x0: 0, x1: 0, y0: 0, y1: 0 }), w = o.x1 - o.x0, h = o.y1 - o.y0; if (w > 2.5 * k && h > 2.5 * k && w * h > im.w * im.h * .04 && o.area < w * h * .6 && o.area > (w + h) * .08 * k) { best = [o.x0 - .5 * k, o.y0 - .5 * k, o.x1 + .5 * k, o.y1 + .5 * k]; if (!Sc.page) best = scRing(im, scWhole(im, best, .5 * k), 1.3 * k); best = best.map(v => v / s); break; } }
  return best;
}
/** Стены двумя тонкими линиями: пятно закрашенного находит только часть плана. На чистом листе добираем всё, что с ним соединено, кроме рамки самого листа. */
function scWhole(im, B, m) {
  const { w, h, g } = im, I = new Uint8Array(w * h); let lit = 0; for (let i = 0; i < w * h; i++) { if (g[i] > 225) lit++; else if (g[i] < 205) I[i] = 1; } if (lit < w * h * .82) return B;
  let [x0, y0, x1, y1] = B; const { id, out } = Read.comps(I, w, h), L = out.filter(c => c.a > 20 && (c.w > m || c.h > m)); for (let n = 0; n < 4; n++) {
    const N = new Map(); for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) { const c = id[y * w + x]; if (c) N.set(c, (N.get(c) || 0) + 1); } // сколько точек пятна уже в рамке: рамка листа и таблица рядом не считаются
    const S_ = L.filter(c => N.get(c.n) > Math.max(20, m * .5)), a = Math.min(x0, ...S_.map(c => c.x0 - m * .6)), b = Math.min(y0, ...S_.map(c => c.y0 - m * .6)), c = Math.max(x1, ...S_.map(c => c.x1 + m * .6)), d = Math.max(y1, ...S_.map(c => c.y1 + m * .6)); if (a === x0 && b === y0 && c === x1 && d === y1) break; [x0, y0, x1, y1] = [a, b, c, d];
  } return [x0, y0, x1, y1];
}
/** Рядом со стенами на чистом листе бывают размерные линии с числами: берём их в рамку, по ним находится масштаб. На фото с экрана вокруг плана не чисто, там рамка остаётся как есть. */
function scRing(im, [x0, y0, x1, y1], m) {
  const { w, h, g } = im, far = (ax, ay, bx, by, out, len) => { // насколько дальше от стен идёт рисунок: до первого пустого промежутка. Одна длинная черта без чисел — это рамка листа
    ax = Math.max(2, Math.round(ax)); ay = Math.max(2, Math.round(ay)); bx = Math.min(w - 2, Math.round(bx)); by = Math.min(h - 2, Math.round(by)); let n = 0, lit = 0; const D = new Float64Array(Math.ceil(m) + 4); for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) { const v = g[y * w + x]; n++; if (v > 225) lit++; else if (v < 150) D[Math.max(0, out(x, y) | 0)]++; }
    if (!n || lit < n * .9) return 0; let end = 0, rest = 0; for (let d = 0; d < m; d++) if (D[d]) { if (end && d - end > .3 * m) break; end = d + 1; if (D[d] < len * .4) rest += D[d]; } return rest > 30 ? end + 6 : 0; };
  return [x0 - far(x0 - m, y0, x0, y1, x => x0 - x, y1 - y0), y0 - far(x0, y0 - m, x1, y0, (x, y) => y0 - y, x1 - x0), x1 + far(x1, y0, x1 + m, y1, x => x - x1, y1 - y0), y1 + far(x0, y1, x1, y1 + m, (x, y) => y - y1, x1 - x0)];
}
/** Первая рамка: всё, что нарисовано на листе, без пустых полей. На чистом листе рисунком считаем и тонкую бледную линию. */
function scFrame(B) {
  if (B) { const [a, b, c, d] = B, t = cnv(c - a, d - b); t.getContext('2d', { willReadFrequently: true }).drawImage(Sc.src, a, b, c - a, d - b, 0, 0, t.width, t.height); const W = scWalls(t), [x0, y0, x1, y1] = W ? [Math.max(0, W[0] + a), Math.max(0, W[1] + b), Math.min(Sc.src.width, W[2] + a), Math.min(Sc.src.height, W[3] + b)] : B; Sc.q = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]; return go({ t: 'scan', id: Sc.p.id, k: 'frame' }); }
  const c = Sc.src, k = Math.max(c.width, c.height) / 300, t = shrink(c, k), d = t.data; let x0 = t.width, x1 = 0, y0 = t.height, y1 = 0, H = new Uint32Array(256); for (let o = 0; o < d.length; o += 4) H[Math.min(d[o], d[o + 1], d[o + 2])]++; const bg = H.reduce((m, v, i) => i > 220 && v > H[m] ? i : m, 255), lit = sum([...H.slice(bg - 4, bg + 5)], v => v), at = lit * 4 > d.length * .6 ? bg - 11 : 215; for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) { const o = (y * t.width + x) * 4; if (Math.min(d[o], d[o + 1], d[o + 2]) < at) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  { // чёрные поля телефона и рамка монитора: оставляем самый большой светлый участок
    const lit = (n, m, at) => { let a = 0, best = [0, n], len = 0; const on = Array.from({ length: n }, (_, i) => { let q = 0; for (let j = 0; j < m; j++) if (at(i, j) > 105) q++; return q > m * .3; }); for (let i = 1; i < n - 2; i++) if (!on[i] && on[i - 1] && (on[i + 1] || on[i + 2])) on[i] = true; /* одна тёмная полоска — это стена, а не край экрана */ for (let i = 0; i <= n; i++) { if (i < n && on[i]) continue; if (i - a > len) { len = i - a; best = [a, i]; } a = i + 1; } return best; }, v = (x, y) => { const o = (y * t.width + x) * 4; return Math.max(d[o], d[o + 1], d[o + 2]); };
    const [r0, r1] = lit(t.height, t.width, (y, x) => v(x, y)), [c0, c1] = lit(t.width, r1 - r0, (x, y) => v(x, y + r0)); if (r1 - r0 > t.height * .25 && c1 - c0 > t.width * .25 && (r1 - r0 < t.height * .97 || c1 - c0 < t.width * .97)) { x0 = Math.max(x0, c0) + 5; x1 = Math.min(x1, c1) - 5; y0 = Math.max(y0, r0) + 5; y1 = Math.min(y1, r1) - 5; }
  }
  const wl = scWalls(c); if (wl) { x0 = wl[0] / k; y0 = wl[1] / k; x1 = wl[2] / k; y1 = wl[3] / k; }
  if (x1 - x0 < t.width * .2 || y1 - y0 < t.height * .2) { x0 = y0 = 0; x1 = t.width; y1 = t.height; } const m = 4, a = Math.max(0, x0 - m) * k, b = Math.min(t.width, x1 + m) * k, e = Math.max(0, y0 - m) * k, h = Math.min(t.height, y1 + m) * k; Sc.q = [P(a, e), P(b, e), P(b, h), P(a, h)]; Sc.lean = false; go({ t: 'scan', id: Sc.p.id, k: 'frame' });
}

// ---------- шаги ----------
const SCAN = {
  page(p) {
    const on = !Sc.bk || Sc.bk.st !== 'none', n = Math.min(Sc.pages, 60); hd.innerHTML = head(on ? tr`Дизайн-проект` : tr`Какой лист`, tr`Всего ${cnt(Sc.pages, tr`лист`, 'листа', 'листов')}`);
    mn.innerHTML = `<div id="bkC">${Bk.card()}</div><p class="demo" style="margin-top:0">${on ? tr`Или нажмите на один лист: программа начертит то, что на нём есть.` : tr`Нажмите на лист, где видны стены и двери. Программа начертит то, что на нём есть.`}</p><div class="pgr">${Array.from({ length: n }, (_, i) => `<button class="card tap" style="padding:0;overflow:hidden" data-a="scPg" data-k="${i + 1}"><span class="pth" style="background:#fff"><canvas data-pg="${i + 1}" style="max-width:100%;max-height:100%"></canvas></span><span class="sm b" style="display:block;padding:8px 11px">${tr`Лист ${i + 1}`}${Bk.title(i + 1) ? `<br><span style="font-weight:500">${Bk.title(i + 1)}</span>` : ''}</span></button>`).join('')}</div>`;
    const s = cur(); paint(async () => { if (!Sc.bk) { await Bk.look(); if (cur() === s && Sc) render(); return; } for (const c of $$('canvas[data-pg]')) { while (Sc?.bk?.st === 'work') await new Promise(ok => setTimeout(ok, 250)); if (cur() !== s || !Sc || !c.isConnected) return; try { const r = await PdfIn.draw(await Sc.pdf.getPage(+c.dataset.pg), 420); if (!c.isConnected) return; c.width = r.c.width; c.height = r.c.height; c.getContext('2d').drawImage(r.c, 0, 0); } catch (e) { } } });
  },
  frame(p) {
    hd.innerHTML = head(tr`Рамка вокруг плана`, tr`Шаг 1 из 3`);
    mn.innerHTML = scBox(`<p class="sm" style="margin:0">${Sc.lean ? tr`Поставьте метки на углы листа или квартиры: программа выпрямит снимок.` : Sc.warp ? tr`Снимок выпрямлен. Теперь рамка вокруг плана: все наружные стены внутри, таблицы снаружи.` : tr`Потяните за углы. В рамке должны остаться все наружные стены, а таблицы и рамка листа нет.`}</p>${Sc.pdf || Sc.warp ? '' : `<div>${swt('scLean', tr`Снято под углом`, Sc.lean)}</div>`}<div><button class="btn p" data-a="scCrop">${tr`Дальше`}</button></div>`);
    paint(() => { const c = Sc.src, q = Sc.q; Sc.st = stageOn($('.pbox canvas'), {
      im: c, w: c.width, h: c.height,
      grab: (m, r) => { let b = null; q.forEach((e, i) => { const d = hyp(e.x - m.x, e.y - m.y); if (d < r * 1.3 && (!b || d < b.d)) b = { d, i, at: e }; }); if (!b && !Sc.lean) q.forEach((e, i) => { const n = Geo.near(e, q[(i + 1) % 4], m); if (n.d < r * .8 && (!b || n.d < b.d)) b = { d: n.d, side: i, at: P(n.x, n.y) }; }); return b; },
      drag: (w, m) => { const mn_ = 60, set = (i, x, y) => { q[i] = P(x ?? q[i].x, y ?? q[i].y); }; if (Sc.lean) return set(w.i, m.x, m.y); if (w.side != null) { if (w.side === 0) { const y = Math.min(m.y, q[2].y - mn_); set(0, null, y); set(1, null, y); } if (w.side === 1) { const x = Math.max(m.x, q[0].x + mn_); set(1, x); set(2, x); } if (w.side === 2) { const y = Math.max(m.y, q[0].y + mn_); set(2, null, y); set(3, null, y); } if (w.side === 3) { const x = Math.min(m.x, q[1].x - mn_); set(3, x); set(0, x); } return; }
        const x = w.i === 0 || w.i === 3 ? Math.min(m.x, q[1].x - mn_) : Math.max(m.x, q[0].x + mn_), y = w.i < 2 ? Math.min(m.y, q[2].y - mn_) : Math.max(m.y, q[0].y + mn_); set(w.i, x, y); if (w.i === 0) { set(3, x); set(1, null, y); } if (w.i === 1) { set(2, x); set(0, null, y); } if (w.i === 2) { set(1, x); set(3, null, y); } if (w.i === 3) { set(0, x); set(2, null, y); } },
      paint: (g, V) => { const L = q.map(e => toPx(V, e)); g.save(); g.beginPath(); g.rect(0, 0, g.canvas.width, g.canvas.height); L.forEach((e, i) => i ? g.lineTo(e.x, e.y) : g.moveTo(e.x, e.y)); g.closePath(); g.fillStyle = 'rgba(14,20,30,.45)'; g.fill('evenodd'); g.restore(); trace(g, L); g.lineWidth = 2.5; g.strokeStyle = '#D92B2B'; g.stroke(); L.forEach(e => knob(g, e, 12)); },
    }); });
  },
  size(p) {
    const R = Sc.rul, two = Sc.warp; hd.innerHTML = head(tr`Один известный размер`, tr`Шаг 2 из 3`);
    mn.innerHTML = scBox(`<p class="sm" style="margin:0">${Sc.dim ? tr`Размеры прочитаны с листа. Проверьте отмеченный отрезок и идите дальше.` : Sc.auto > 0 ? tr`Масштаб 1:${Sc.auto} прочитан с листа. Сверьте отрезок с размером на плане. Не сходится: впишите правильный.` : tr`Поставьте метки на концы размера, который знаете, и впишите его. Чем длиннее отрезок, тем точнее.`}${Sc.page || Sc.warp || Sc.dim ? '' : ' ' + tr`Если на плане только площади, нажмите «Размеров нет».`}</p><div class="${two ? 'g2' : ''}"><label class="pf">${two ? tr`Первый, м` : tr`Длина отрезка, м`}<input class="in n" inputmode="decimal" data-i="scLen" data-k="0" value="${R[0].len ? numTxt(rnd(R[0].len, .01)) : ''}" placeholder="7,2"></label>${two ? `<label class="pf">${tr`Поперёк, м`}<input class="in n" inputmode="decimal" data-i="scLen" data-k="1" value="${R[1].len ? numTxt(rnd(R[1].len, .01)) : ''}"></label>` : ''}</div>${two ? `<p class="sm" style="margin:0">${tr`Второй размер можно не вписывать. С ним снимок под углом выйдет точнее.`}</p>` : ''}<div class="${Sc.page || Sc.warp ? '' : 'g2'}">${Sc.page || Sc.warp ? '' : `<button class="btn" data-a="scNoLen">${tr`Размеров нет`}</button>`}<button class="btn p" data-a="scRooms">${tr`Найти комнаты`}</button></div>`);
    paint(() => { const c = Sc.im; stageOn($('.pbox canvas'), {
      im: c, w: c.width, h: c.height,
      grab: (m, r) => { let b = null; R.slice(0, two ? 2 : 1).forEach((l, n) => ['a', 'b'].forEach(e => { const d = hyp(l[e].x - m.x, l[e].y - m.y); if (d < r * 1.4 && (!b || d < b.d)) b = { d, n, e, at: l[e] }; })); return b; },
      drag: (w, m) => { const l = R[w.n], o = l[w.e === 'a' ? 'b' : 'a']; if (Math.abs(m.x - o.x) < Math.abs(m.y - o.y) * .03) m = P(o.x, m.y); else if (Math.abs(m.y - o.y) < Math.abs(m.x - o.x) * .03) m = P(m.x, o.y); l[w.e] = m; if (Sc.auto && !l.own) { l.len = hyp(l.a.x - l.b.x, l.a.y - l.b.y) / Sc.k; const i = $(`input[data-k="${w.n}"]`); if (i) i.value = numTxt(rnd(l.len, .01)); } },
      paint: (g, V) => R.slice(0, two ? 2 : 1).forEach((l, n) => { const a = toPx(V, l.a), b = toPx(V, l.b); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.lineWidth = 2.5; g.strokeStyle = n ? '#7A3FE0' : '#D92B2B'; g.stroke(); knob(g, a); knob(g, b); if (l.len) txt(g, tr`${mTxt(rnd(l.len, .01))} м`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 14, 15, n ? '#7A3FE0' : '#D92B2B', { halo: '#fff', w: 800, hw: 5 }); }),
    }); });
  },
  rooms(p) {
    const R = Sc.res, have = Obj.rooms(p, Sc.f).length, L = R ? Sc.rooms.filter(r => !r.off) : [], bad = L.filter(scBad), lost = R && !Sc.need ? scLost() : [], read = Sc.by ? tr`Надписи прочитаны, масштаб взят с них.` + ' ' : ''; hd.innerHTML = head(tr`Проверьте комнаты`, tr`Шаг 3 из 3`, `<button class="ib" data-a="scUndo" aria-label="${tr`Отменить`}" ${Sc.hist.length ? '' : 'disabled'}>${I.undo}</button>`);
    const hint = Sc.tool === 'add' ? tr`Проведите пальцем вдоль недостающей стены или поперёк широкого проёма. Слившиеся комнаты разделятся.` : Sc.tool === 'del' ? tr`Проведите пальцем по лишней стене, она исчезнет.` : Sc.need && L.length ? tr`Нажмите на комнату, площадь которой знаете, и впишите её. По ней посчитаются остальные.` : bad.length ? tr`Красным показаны комнаты, где площадь не сошлась с планом: проверьте их стены.` : lost.length ? tr`Оранжевым обведены надписи, у которых не нашлась комната: проведите недостающую стену.` : L.length ? read + tr`Нажмите на комнату: название, вид или удалить. Стены потом можно двигать.` : tr`Замкнутых комнат не нашлось. Дочертите недостающие стены или чертите сами поверх картинки.`;
    mn.innerHTML = scBox(`<div class="chips sc">${chip('scTool', '', `${I.hand}${tr`Комнаты`}`, !Sc.tool)}${chip('scTool', 'add', `${I.plus}${tr`Провести стену`}`, Sc.tool === 'add')}${chip('scTool', 'del', `${I.del}${tr`Стереть стену`}`, Sc.tool === 'del')}</div><p class="sm" style="margin:0">${hint}</p><div class="g2">${L.length ? `<button class="btn" data-a="scOwn">${have ? tr`Оставить мои комнаты` : tr`Начерчу сам`}</button><button class="btn p" data-a="scDone">${tr`Готово`}: ${L.length}</button>` : `<button class="btn p" style="grid-column:1/3" data-a="scOwn">${tr`Чертить поверх картинки`}</button>`}</div>`);
    paint(() => {
      const c = Sc.im, k = Sc.k; let line = null; Sc.st = stageOn($('.pbox canvas'), {
        im: c, w: c.width, h: c.height, view: Sc.view,
        grab: m => Sc.tool ? { at: m, from: m } : null, drag: (w, m) => { const f = w.from; line = Math.abs(m.x - f.x) > Math.abs(m.y - f.y) * 2.5 ? [f.x, f.y, m.x, f.y] : Math.abs(m.y - f.y) > Math.abs(m.x - f.x) * 2.5 ? [f.x, f.y, f.x, m.y] : [f.x, f.y, m.x, m.y]; },
        drop: (w, no) => { const l = line; line = null; if (no || !l || hyp(l[2] - l[0], l[3] - l[1]) < .12 * k) return; Sc.view = Sc.st.view; Sc.hist.push([Sc.add.slice(), Sc.del.slice()]); if (Sc.tool !== 'del' || !scRub(l, k)) Sc[Sc.tool].push(l); scFind(); },
        tap: m => { const r = Sc.rooms.find(r => !r.off && Geo.inside(r.pts, m)); if (!r) return; Sc.view = Sc.st.view; scRoom(r); },
        paint: (g, V) => {
          const px = l => l.map(q => toPx(V, q)); Sc.rooms.forEach((r, i) => { if (r.off) return; trace(g, px(r.pts)); g.fillStyle = `hsla(${(i * 67 + 205) % 360},75%,55%,.2)`; g.fill(); g.lineWidth = scBad(r) ? 5 : 3; g.strokeStyle = scBad(r) ? '#D92B2B' : `hsl(${(i * 67 + 205) % 360},70%,42%)`; g.stroke(); });
          for (const s of lost) { const a = toPx(V, P(s.x0, s.y0)), b = toPx(V, P(s.x1, s.y1)); g.lineWidth = 3; g.strokeStyle = '#E07A10'; g.setLineDash([7, 4]); g.strokeRect(a.x - 6, a.y - 6, b.x - a.x + 12, b.y - a.y + 12); g.setLineDash([]); }
          for (const o of Sc.opens) { const r = Sc.rooms[o.n]; if (r.off) continue; const F = Geo.frame(r.pts, o.i), a = toPx(V, P(F.a.x + F.dx * (o.u - o.w / 2) * k, F.a.y + F.dy * (o.u - o.w / 2) * k)), b = toPx(V, P(F.a.x + F.dx * (o.u + o.w / 2) * k, F.a.y + F.dy * (o.u + o.w / 2) * k)); g.lineWidth = 7; g.strokeStyle = o.kind === 'win' ? '#19A7D8' : '#E07A10'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
          Sc.rooms.forEach(r => { if (r.off) return; const c_ = toPx(V, Geo.label ? Geo.label(r.pts) : Geo.center(r.pts)); txt(g, r.t, c_.x, c_.y - (Sc.need ? 0 : 8), 14, '#12181F', { halo: '#fff', w: 800, hw: 4 }); if (!Sc.need) txt(g, tr`${num(rnd(r.m2, .1))} м²` + (scBad(r) && r.want ? ` (${num(rnd(r.want, .1))})` : ''), c_.x, c_.y + 9, 12.5, scBad(r) ? '#D92B2B' : '#12181F', { halo: '#fff', w: 700, hw: 4 }); });
          for (const l of [...Sc.add, ...(line && Sc.tool === 'add' ? [line] : [])]) { const [a, b] = px([P(l[0], l[1]), P(l[2], l[3])]); g.lineWidth = Math.max(4, .1 * k * V.s); g.strokeStyle = '#D92B2B'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } if (line && Sc.tool === 'del') { const [a, b] = px([P(line[0], line[1]), P(line[2], line[3])]); g.lineWidth = Math.max(8, .32 * k * V.s); g.strokeStyle = 'rgba(217,43,43,.45)'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
        },
      }); if (!R) scFind();
    });
  },
};

/** Выпрямить снимок по четырём меткам и показать рамку ещё раз. Вокруг меток оставляем поля: наружные стены бывают толще. */
async function scLean() {
  const q = Sc.q; if (!quadOk(q)) return toast(tr`Метки перепутаны: поставьте их по углам`); scBusy(tr`Выпрямляю снимок`); await breathe(); const w = (hyp(q[1].x - q[0].x, q[1].y - q[0].y) + hyp(q[2].x - q[3].x, q[2].y - q[3].y)) / 2, h = (hyp(q[3].x - q[0].x, q[3].y - q[0].y) + hyp(q[2].x - q[1].x, q[2].y - q[1].y)) / 2, m = .05 * Math.max(w, h), s = Math.min(1.4, 2800 / (Math.max(w, h) + 2 * m));
  const c = cnv((w + 2 * m) * s, (h + 2 * m) * s), g = c.getContext('2d', { willReadFrequently: true }), S_ = Sc.src, a = S_.getContext('2d').getImageData(0, 0, S_.width, S_.height).data, o = g.createImageData(c.width, c.height), M = homo([P(m * s, m * s), P((m + w) * s, m * s), P((m + w) * s, (m + h) * s), P(m * s, (m + h) * s)], q), W = S_.width, H = S_.height;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const e = homoAt(M, x + .5, y + .5), X = e.x - .5, Y = e.y - .5, t = (y * c.width + x) * 4; o.data[t + 3] = 255; if (!(e.w > 0) || X < 0 || Y < 0 || X >= W - 1 || Y >= H - 1) { o.data[t] = o.data[t + 1] = o.data[t + 2] = 255; continue; } const i = X | 0, j = Y | 0, u = X - i, v = Y - j, p0 = (j * W + i) * 4, p1 = p0 + W * 4; for (let n = 0; n < 3; n++) o.data[t + n] = (a[p0 + n] * (1 - u) + a[p0 + 4 + n] * u) * (1 - v) + (a[p1 + n] * (1 - u) + a[p1 + 4 + n] * u) * v; }
  g.putImageData(Rec.even(o), 0, 0); Sc = { p: Sc.p, f: Sc.f, src: c, texts: [], warp: true }; scFrame([m * s, m * s, (m + w) * s, (m + h) * s]);
}
/** Вырезать план из листа: PDF рисуем заново крупнее. */
async function scCrop() {
  const q = Sc.q; if (Sc.lean) return scLean(); scBusy(tr`Готовлю план`); await breathe(); const w = (hyp(q[1].x - q[0].x, q[1].y - q[0].y) + hyp(q[2].x - q[3].x, q[2].y - q[3].y)) / 2, h = (hyp(q[3].x - q[0].x, q[3].y - q[0].y) + hyp(q[2].x - q[1].x, q[2].y - q[1].y)) / 2; let c, texts = [];
  if (Sc.page) { const b = [q[0].x / Sc.ps, q[0].y / Sc.ps, w / Sc.ps, h / Sc.ps], r = await PdfIn.draw(Sc.page, SCMAX, b); c = r.c; texts = Sc.all.map(t => ({ ...t, x: (t.x - b[0]) * r.s, y: (t.y - b[1]) * r.s, h: t.h * r.s, w: t.w * r.s })); Sc.pt = r.s; }
  else {
    const s = Math.min(1.6, SCMAX / Math.max(w, h)); c = cnv(w * s, h * s); const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(Sc.src, q[0].x, q[0].y, w, h, 0, 0, c.width, c.height);
    await breathe(); let d = Rec.even(g.getImageData(0, 0, c.width, c.height)); if (!Sc.warp) { const L = Rec.lean(Rec.small(d, 2)); if (L.some(v => Math.abs(v) > .003)) d = Rec.unlean(d, L); } g.putImageData(d.data instanceof Uint8ClampedArray && !(d instanceof ImageData) ? new ImageData(d.data, d.width, d.height) : d, 0, 0); // снято чуть криво: выравниваем стены
  }
  const N = Sc.page ? Rec.scale(texts.filter(t => t.x > 0 && t.y > 0 && t.x < c.width && t.y < c.height)) || Rec.scale(Sc.all) : 0; Object.assign(Sc, { im: c, texts, auto: N, k: N ? Sc.pt * 72 / .0254 / N : 0, res: null, pre: null, base: null, need: false, view: null, add: [], del: [], hist: [], tool: '', rooms: [], opens: [], signs: [], by: null, dim: 0 });
  const W = c.width, H = c.height; Sc.rul = [{ a: P(W * .2, H * .5), b: P(W * .8, H * .5), len: 0 }, { a: P(W * .5, H * .25), b: P(W * .5, H * .75), len: 0 }]; if (N) Sc.rul[0].len = W * .6 / Sc.k;
  if (Sc.page) { const pr = Rec.prep(c.getContext('2d').getImageData(0, 0, W, H)); const D = Rec.dims(pr, texts), kn = N ? Sc.pt * 72 / .0254 / N : 0, ok = D && (D.n > 1 || (kn ? Math.abs(kn / D.k - 1) < .03 : D.len >= 2)); Sc.dim = ok && (D.n > 1 || kn) ? D.n : 0; if (ok) { Sc.k = D.k; Sc.auto = kn && Math.abs(kn / D.k - 1) < .03 ? N : -1; Sc.rul[0] = { a: D.a, b: D.b, len: D.len }; } }
  if (await scSigns()) return; go({ t: 'scan', id: Sc.p.id, k: 'size' });
}
/** Надписи плана: названия комнат, площадь, периметр. По ним находим масштаб, и вписывать размер не нужно. true — уже ушли дальше или ушли назад. */
async function scSigns() {
  const S0 = Sc, c = Sc.im, im = Sc.pre = Rec.prep(c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height)); let L = null; const take = L => { const T = Sc.tab = Read.table(L); return Read.signs(T ? L.filter(t => t.x < T.box[0] || t.x > T.box[2] || t.y < T.box[1] || t.y > T.box[3]) : L); }; Sc.signs = take(Read.rows(Sc.texts));
  if (!Sc.signs.length) { scBusy(tr`Читаю надписи`); await breathe(); try { await Read.load(); } catch (e) { return false; } if (Sc !== S0) return true; L = await scRun(tr`Читаю надписи`, Read.plan(im)); if (!L) return true; Sc.signs = take(L); } // лист без текста (скан, буквы линиями) читаем как снимок
  if (Sc.k) return false; const r = Sc.signs.length ? await scRun(tr`Нахожу масштаб по надписям`, Rec.scaleG(im, Sc.signs)) : null; if (Sc !== S0 || cur()?.t !== 'scan') return true;
  if (!r) { // площадей нет: может быть, подписаны размеры стен. Ставим метки на концы такого размера, мастер проверит
    const D = L && Rec.dims(im, L.filter(t => t.mm && t.p > .6).map(t => ({ s: String(t.mm), x: (t.x0 + t.x1) / 2, y: (t.y0 + t.y1) / 2, h: t.y1 - t.y0 }))); if (D && (D.n > 1 || D.len >= 2)) { Sc.k = D.k; Sc.auto = -1; Sc.dim = D.n; Sc.rul[0] = { a: D.a, b: D.b, len: D.len }; } return false;
  }
  if (r.per) for (const s of Sc.signs) if (s.num != null && s.m2 == null && s.per == null) { s.per = s.num; s.num = null; } // в комнатах просто числа, и это периметры
  Sc.signs = Rec.tidy(Sc.signs, r.rooms, r.k);
  Sc.by = { n: r.n, of: r.of }; scTrim(r.k); const W = Sc.im.width, H = Sc.im.height; Sc.rul[0] = { a: P(W * .2, H * .5), b: P(W * .8, H * .5), len: W * .6 / r.k }; stack.push({ t: 'scan', id: Sc.p.id, k: 'size' }); scGo(r.k); return true; // «Назад» приведёт к размеру: его можно вписать самому
}
/** Рядом с планом на листе бывают таблица, примечания и штамп: стены среди них искать незачем. Оставляем ту часть картинки, где стоят площади комнат. */
function scTrim(k) {
  const W = Sc.im.width, H = Sc.im.height, T = Sc.tab, S = Sc.signs.filter(s => Read.area(s) > .8), b = [W, H, 0, 0]; if (S.length < 3) return; for (const s of S) { const r = (1.6 * Math.sqrt(Read.area(s)) + 1.5) * k; b[0] = Math.min(b[0], s.x - r); b[1] = Math.min(b[1], s.y - r); b[2] = Math.max(b[2], s.x + r); b[3] = Math.max(b[3], s.y + r); }
  const x = Math.max(0, Math.floor(b[0])), y = Math.max(0, Math.floor(b[1])), w = Math.min(W, Math.ceil(b[2])) - x, h = Math.min(H, Math.ceil(b[3])) - y, cut = w * h < .8 * W * H; if (!cut && !T) return; const [X, Y] = cut ? [x, y] : [0, 0], c = cnv(cut ? w : W, cut ? h : H), g = c.getContext('2d', { willReadFrequently: true }), to = t => ({ ...t, x: t.x - X, y: t.y - Y, ...(t.x0 != null ? { x0: t.x0 - X, x1: t.x1 - X } : {}), ...(t.y0 != null ? { y0: t.y0 - Y, y1: t.y1 - Y } : {}) });
  g.drawImage(Sc.im, -X, -Y); if (T && !S.some(s => s.x > T.box[0] && s.x < T.box[2] && s.y > T.box[1] && s.y < T.box[3])) { g.fillStyle = '#fff'; g.fillRect(T.box[0] - X, T.box[1] - Y, T.box[2] - T.box[0], T.box[3] - T.box[1]); } Sc.im = c; Sc.pre = null; Sc.signs = Sc.signs.map(to).filter(s => s.x > 0 && s.y > 0 && s.x < c.width && s.y < c.height); Sc.texts = Sc.texts.map(to);
}
/** Названия из таблицы: какая строка к какой комнате, узнаём по площади. Возвращает строку для каждой комнаты. */
function scTab(rooms) {
  const T = Sc.tab ? Sc.tab.rows : [], out = [], P_ = []; rooms.forEach((r, i) => { const v = r.sign ? Read.area(r.sign, r.m2) : 0; T.forEach((t, j) => { if (t.m2 == null) return; const d = Math.abs(t.m2 - (v || r.m2)); if (d <= (v ? Math.max(.11, .02 * v) : .05 * r.m2)) P_.push([d + (v ? 0 : .5), i, j]); }); }); const used = new Set(); for (const [, i, j] of P_.sort((a, b) => a[0] - b[0])) if (!out[i] && !used.has(j)) { out[i] = T[j]; used.add(j); }
  const L = T.filter((t, j) => !used.has(j) && t.m2 == null), F = rooms.map((r, i) => i).filter(i => !out[i] && rooms[i].sign && Read.area(rooms[i].sign)); if (L.length === 1 && F.length === 1) out[F[0]] = L[0]; return out;
}
/** Масштаб по отрезкам. Два отрезка на выпрямленном снимке уточняют и ширину, и высоту. */
function scScale() {
  const [a, b] = Sc.rul, px = l => hyp(l.a.x - l.b.x, l.a.y - l.b.y); if (!a.len) return 0; if (!Sc.warp || !b.len) return Sc.auto && !a.own ? Sc.k : px(a) / a.len;
  const A_ = [(a.a.x - a.b.x) ** 2, (a.a.y - a.b.y) ** 2, a.len ** 2], B_ = [(b.a.x - b.b.x) ** 2, (b.a.y - b.b.y) ** 2, b.len ** 2], D = A_[0] * B_[1] - A_[1] * B_[0], u = (A_[2] * B_[1] - A_[1] * B_[2]) / D, v = (A_[0] * B_[2] - A_[2] * B_[0]) / D, r = Math.sqrt(v / u); if (!(u > 0 && v > 0) || r < .6 || r > 1.7) return px(a) / a.len;
  const c = Sc.im, n = cnv(c.width, c.height * r), g = n.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); Sc.im = n; for (const l of Sc.rul) for (const e of ['a', 'b']) l[e] = P(l[e].x, l[e].y * r); return 1 / Math.sqrt(u);
}
/** Масштаб известен (или подобран, need: ждём площадь комнаты): ищем комнаты. */
function scGo(k, need) {
  let S1 = 1; if (k > 190) S1 = 150 / k; if (S1 < 1) { const c = cnv(Sc.im.width * S1, Sc.im.height * S1), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(Sc.im, 0, 0, c.width, c.height); Sc.im = c; for (const l of Sc.rul) for (const e of ['a', 'b']) l[e] = P(l[e].x * S1, l[e].y * S1); Sc.texts = Sc.texts.map(t => ({ ...t, x: t.x * S1, y: t.y * S1 })); Sc.signs = Sc.signs.map(t => ({ ...t, x: t.x * S1, y: t.y * S1, x0: t.x0 * S1, x1: t.x1 * S1, y0: t.y0 * S1, y1: t.y1 * S1 })); } Sc.k = k * S1; Object.assign(Sc, { pre: null, res: null, view: null, add: [], del: [], hist: [], base: null, need: !!need, rooms: [], opens: [], tool: '' }); go({ t: 'scan', id: Sc.p.id, k: 'rooms' });
}
/** Долгий поиск по шагам: видно, сколько сделано, и можно уйти назад. */
async function scRun(t, g) {
  const S0 = Sc, k = cur()?.k, J = Sc.job = (Sc.job || 0) + 1; let r, T = performance.now(); while (!(r = g.next()).done) if (performance.now() - T > 220) { scBusy(`${t}: ${Math.round(r.value * 100)} %`); await breathe(); T = performance.now(); if (Sc !== S0 || cur()?.k !== k || Sc.job !== J) return null; } // null: ушли или начали новый поиск
  return r.value;
}
/** Найти комнаты и сохранить названия, которые мастер уже поправил. */
async function scFind() {
  const S0 = Sc; scBusy(tr`Ищу комнаты`); await breathe(); await breathe(); if (Sc !== S0) return; const c = Sc.im, k = Sc.k; if (!Sc.pre) Sc.pre = Rec.prep(c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height));
  const R = Sc.base && !Sc.add.length && !Sc.del.length ? Sc.base : await scRun(tr`Ищу комнаты`, Rec.roomsG(Sc.pre, k, { add: Sc.add, del: Sc.del, photo: !Sc.page || !Sc.texts.length, signs: Sc.signs.length && !Sc.need ? Sc.signs : null, base: Sc.base && (Sc.add.length || Sc.del.length) ? Sc.base : null })); if (!R || Sc !== S0) return; if (R.tone && !Sc.add.length && !Sc.del.length) Sc.base = R; Sc.raw = R; scFit();
  if (cur()?.t === 'scan' && cur().k === 'rooms') render();
}
/** Сверить комнаты с надписями: масштаб, площади, слившиеся комнаты. */
function scFit() { const R = Sc.raw; Sc.res = R; if (Sc.signs.length && !Sc.need) { Sc.res = Rec.settle(R, Sc.signs, Sc.k, { cut: !Sc.del.length, keep: !Sc.by, exact: !!Sc.page }); Sc.k = Sc.res.k; Sc.signs = Sc.res.signs; } scName(); }
const scBad = r => r.ok === false && !r.own; // площадь или периметр на плане другие
/** «Стереть» вдоль стены, которую мастер провёл сам: убираем её или стёртую часть. true — палец шёл в основном по своим стенам, на картинке стирать нечего. */
function scRub(l, k) {
  let on = 0; const p = [l[0], l[1]], q = [l[2], l[3]]; Sc.add = Sc.add.flatMap(a => {
    const L = hyp(a[2] - a[0], a[3] - a[1]), x = (a[2] - a[0]) / L, y = (a[3] - a[1]) / L, u = v => (v[0] - a[0]) * x + (v[1] - a[1]) * y, d = v => Math.abs((v[0] - a[0]) * y - (v[1] - a[1]) * x); if (Math.max(d(p), d(q)) > .3 * k) return [a];
    const u0 = Math.max(0, Math.min(u(p), u(q)) - .15 * k), u1 = Math.min(L, Math.max(u(p), u(q)) + .15 * k); if (u1 - u0 < Math.min(L * .5, .4 * k)) return [a]; on += u1 - u0; return [[0, u0], [u1, L]].filter(v => v[1] - v[0] > .3 * k).map(([s, e]) => [a[0] + x * s, a[1] + y * s, a[0] + x * e, a[1] + y * e]);
  }); return on > hyp(q[0] - p[0], q[1] - p[1]) * .6;
}
/** Надписи внутри квартиры, вокруг которых стены не нашлись. */
function scLost() { const L = Sc.rooms.filter(r => !r.off); if (!L.length) return []; const B = Geo.bounds(L.flatMap(r => r.pts)); return Sc.signs.filter(s => (s.name && (s.m2 || s.num || s.per) || s.m2 > 1 || s.per > 4) && s.x > B.x0 && s.y > B.y0 && s.x < B.x0 + B.w && s.y < B.y0 + B.h && !Sc.rooms.some(r => Geo.inside(r.pts, s))).slice(0, 6); }
/** Проёмы, вид и названия найденных комнат при нынешнем масштабе. Что мастер уже поправил, остаётся. */
function scName() {
  const R = Sc.res, k = Sc.k, old = Sc.rooms; Sc.opens = Rec.opens(R.rooms.map(r => ({ name: r.sign?.name?.type, pts: r.pts.map(q => P(q.x / k, q.y / k)) })), ...[R.gaps, R.weak || []].map(L => L.map(g => ({ ...g, x: g.x / k, y: g.y / k, l: g.l / k }))));
  const tab = scTab(R.rooms); Sc.rooms = R.rooms.map((r, n) => { const was = old.find(o => o.own && Geo.inside(r.pts, Geo.label ? Geo.label(o.pts) : Geo.center(o.pts))); if (was) return { ...r, type: was.type, t: was.t, own: true, off: was.off }; const w = [...Sc.signs.filter(s => s.name && Geo.inside(r.pts, s)).map(s => s.name), ...Sc.texts.filter(t => Geo.inside(r.pts, t)).map(t => Rec.word(t.s)).filter(Boolean)], b = w.find(x => x.type === 'kitchen') || w[0] || tab[n]; return { ...r, type: b ? b.type : '', nm: b ? ROOM[b.type].names[Math.min(b.n, ROOM[b.type].names.length - 1)] : '' }; });
  const free = Sc.rooms.filter(r => !r.type), near = r => new Set(Sc.opens.filter(o => o.kind !== 'win').flatMap(o => { const a = Sc.rooms[o.n], b = Sc.rooms.find(x => scTouch(o, x)); return b && (a === r || b === r) ? [a === r ? b : a] : []; })).size, long = r => { const b = Geo.bounds(r.pts); return Math.max(b.w, b.h) / Math.min(b.w, b.h); };
  if (free.length && !Sc.rooms.some(r => r.type === 'hall')) { const m = free.map(r => [near(r), r]).sort((a, b) => b[0] - a[0] || a[1].m2 - b[1].m2)[0]; if (m[0] > 2) m[1].type = 'hall'; } // прихожая: двери в большее число комнат
  for (const r of free) if (!r.type) r.type = r.m2 < 2.4 ? 'wc' : r.m2 < 7 && long(r) > 2.6 && near(r) < 2 ? 'balcony' : r.m2 < 5.5 ? 'bath' : 'room'; // без надписи вид угадываем по площади и форме, мастер поправит
  for (const r of Sc.rooms.slice().sort((a, b) => b.m2 - a.m2)) if (!r.t) { const L = ROOM[r.type].names, free_ = n => !Sc.rooms.some(x => x.t === n); let t = r.nm || L.find(free_) || L[L.length - 1]; if (!free_(t)) { let i = 2; while (!free_(`${t} ${i}`)) i++; t = `${t} ${i}`; } r.t = t; }
}
/** Масштаб по площади, подписанной на плане. Комнаты уже найдены: меняются только метры. */
function scArea(r, a) {
  if (Sc.by && Sc.by.n > 1) { // масштаб уже взят с нескольких надписей: правим только эту комнату
    const q = Geo.center(r.pts), g = r.sign || { x: q.x, y: q.y, x0: q.x, x1: q.x, y0: q.y, y1: q.y, L: [] }; if (!r.sign) Sc.signs.push(g); Object.assign(g, { m2: a, num: null, per: null, alt: null, or: null, own: true }); r.own = false; scFit(); const n = Sc.rooms.find(x => Geo.inside(x.pts, q)); if (n) Object.assign(n, { type: r.type, t: r.t, own: n.ok !== false }); return;
  }
  const f = Math.sqrt(r.m2 / a); Sc.k *= f; Sc.need = false; for (const l of new Set([Sc.res.rooms, Sc.base?.rooms || []])) for (const x of l) x.m2 = Geo.area(x.pts) / Sc.k / Sc.k; Sc.rul.forEach(l => { if (l.len) l.len /= f; }); if (Sc.signs.some(s => s.m2 || s.num || s.per)) { Sc.base = null; return scFind(); } scName(); // масштаб есть: теперь комнаты можно сверить с надписями
}
const scTouch = (o, r) => { const a = Sc.rooms[o.n], F = Geo.frame(a.pts, o.i), q = P(F.a.x + F.dx * o.u * Sc.k - F.nx * .35 * Sc.k, F.a.y + F.dy * o.u * Sc.k - F.ny * .35 * Sc.k); return a !== r && Geo.inside(r.pts, q); };
/** Лист найденной комнаты: вид, название, удалить. */
function scRoom(r) {
  const f = { type: r.type, t: r.t }, body = () => `${shHead(tr`Комната`, Sc.need ? '' : tr`${num(rnd(r.m2, .1))} м², периметр ${num(rnd(Read.perim(r.pts) / Sc.k, .1))} м`)}<div class="chips">${Object.entries(ROOM).filter(([k]) => Sc.p.kind === 'house' || !['garage', 'stairs', 'out', 'tech'].includes(k) || k === f.type).map(([k, d]) => `<button class="chip ${f.type === k ? 'on' : ''}" data-s="type" data-k="${k}">${d.t}</button>`).join('')}</div><label class="fld">${tr`Название`}<input class="in" id="rN" value="${esc(f.t)}" autocomplete="off"></label><div class="chips">${ROOM[f.type].names.length > 1 ? ROOM[f.type].names.map(n => `<button class="chip ${f.t === n ? 'on' : ''}" data-s="name" data-k="${n}">${n}</button>`).join('') : ''}</div>${Sc.page ? '' : `<label class="fld">${tr`Площадь на плане, м²`}<input class="in n" id="rA" inputmode="decimal" value="${Sc.need ? '' : numTxt(rnd(r.m2, .01))}" placeholder="${Sc.need ? '20,1' : numTxt(rnd(r.m2, .1))}"></label>`}<button class="btn p" data-s="ok">${tr`Готово`}</button><button class="btn r" data-s="off">${I.del}${tr`Это не комната`}</button>`;
  sheet(body(), (k, close, box, b) => { f.t = $('#rN', box).value; if (k === 'type') { f.type = b.dataset.k; f.t = ROOM[f.type].names.find(n => !Sc.rooms.some(x => x !== r && !x.off && x.t === n)) || ROOM[f.type].names[0]; } if (k === 'name') f.t = b.dataset.k; if (k === 'ok' || k === 'off') { r.own = true; r.type = f.type; r.t = f.t.trim() || ROOM[f.type].names[0]; if (k === 'off') r.off = true; const a = parseFloat(($('#rA', box)?.value || '').replace(',', '.')); if (k === 'ok' && a > .5 && a < 500 && Math.abs(a / r.m2 - 1) > .01) scArea(r, a); close(); return render(); } const y = box.scrollTop; box.innerHTML = body(); box.scrollTop = y; });
}
/** Сдвиг новой картинки к комнатам, которые уже начерчены: стены голосуют длиной, побеждает место, где их совпало больше. */
function scAlign(have, seen, k) {
  const E = (L, m) => { const X = [], Y = []; for (const r of L) r.pts.forEach((_, i) => { const F = Geo.frame(r.pts, i); if (Math.abs(F.dy) > .99) X.push([F.a.x * m, F.len * m, F.nx > 0]); else if (Math.abs(F.dx) > .99) Y.push([F.a.y * m, F.len * m, F.ny > 0]); }); return [X, Y]; }, A_ = E(have, 1), B_ = E(seen, 1 / k);
  const pick = n => { const V = []; for (const a of A_[n]) for (const b of B_[n]) if (a[2] === b[2]) V.push([a[0] - b[0], Math.min(a[1], b[1]) * (Math.abs(a[1] - b[1]) < .15 ? 2 : 1)]); let best = [0, 0]; for (const v of V) { const N = V.filter(u => Math.abs(u[0] - v[0]) < .07), w = sum(N, u => u[1]); if (w > best[1]) best = [sum(N, u => u[0] * u[1]) / w, w]; } return best[0]; }; return P(pick(0), pick(1));
}
/** Перенести найденное в объект. own — только картинка, комнаты мастер начертит сам. */
async function scFinish(own) {
  const p = Sc.p, f = Sc.f, k = Sc.k, L = own ? [] : Sc.rooms.filter(r => !r.off), have = Obj.rooms(p, f).length;
  const run = async () => { // комнаты уже есть: новую картинку ставим по ним; второй этаж ставим по первому
    scBusy(tr`Сохраняю`); Ed.load(p); Ed.f = f; const seen = Sc.rooms.filter(r => !r.off), first = own && have ? Obj.rooms(p, f) : p.floors[0].id !== f && Obj.rooms(p, p.floors[0].id), B = seen.length ? Geo.bounds(seen.flatMap(r => r.pts)) : { x0: 0, y0: 0 }, to = first && first.length ? Geo.bounds(first.flatMap(r => r.pts)) : { x0: 0, y0: 0 }, at = own && have && seen.length ? scAlign(first, seen, k) : P(to.x0 - B.x0 / k, to.y0 - B.y0 / k);
    if (L.length) {
      const old = new Set(Obj.rooms(p, f).map(r => r.id)); p.rooms = p.rooms.filter(r => !old.has(r.id)); p.opens = p.opens.filter(o => !old.has(o.room)); p.pts = p.pts.filter(t => t.f !== f); const ids = new Map();
      for (const r of L) { const n = { id: uid(), f, type: r.type, t: r.t, pts: r.pts.map(q => P(rnd(q.x / k + at.x, .01), rnd(q.y / k + at.y, .01))) }; ids.set(r, n); p.rooms.push(n); }
      for (const o of Sc.opens) { const n = ids.get(Sc.rooms[o.n]); if (!n) continue; const W = Geo.wall(n.pts, o.i), w = rnd(Math.min(o.w, W - .04), .01); if (w > .4) p.opens.push({ id: uid(), room: n.id, wall: o.i, u: rnd(clamp(o.u, w / 2 + .01, W - w / 2 - .01), .01), w, kind: o.kind }); }
    }
    await Under.keep(p, f, Sc.im, k, at); Ed.V = null; Ed.save(); Sc = null; stack = [{ t: 'obj', id: p.id }]; if (own && !have) { go({ t: 'plan', id: p.id, mode: 'rooms' }); return toast(tr`Чертите поверх картинки`); }
    go({ t: 'plan', id: p.id, mode: 'rooms' }); const nr = Obj.rooms(p, f); sheet(`${shHead(own ? tr`Картинка под планом` : tr`Комнаты готовы`, tr`${cnt(nr.length, tr`комната`, 'комнаты', 'комнат')}, ${num(rnd(sum(nr, r => Geo.area(r.pts)), .1))} м²`)}<p class="sm">${tr`Если на картинке есть розетки и свет, найдём их по значкам. Если нет, программа расставит точки сама.`}</p><button class="btn p" data-s="marks">${I.dot}${tr`Найти розетки на картинке`}</button><button class="btn" data-s="auto">${I.wand}${tr`Расставить точки самой программе`}</button><button class="btn" data-s="x">${tr`Сначала поправлю комнаты`}</button>`, (a, close) => { close(); if (a === 'marks') go({ t: 'marks', id: p.id }); if (a === 'auto') { Ed.mode = 'pts'; Ed.view(); A.ewand(); } });
  };
  if (L.length && have) ask(tr`Заменить комнаты?`, tr`На этаже уже есть комнаты и точки. Они уберутся, на их место встанут новые. Кнопка «Отменить» вернёт всё назад.`, tr`Заменить`, run); else run();
}
Object.assign(A, {
  scPdf: () => scPick('application/pdf,.pdf'), scPic: () => scPick('image/*'), scCam: () => Host?.shoot && !Host.nocam ? Host.shoot(cur().id, { scan: 1 }) : scPick('image/*', true), scPg: b => Bk.one(+b.dataset.k), scCrop: () => scCrop(), scOwn: () => Sc.need && !Sc.rooms.some(r => !r.off) ? (back(), toast(tr`Впишите длину отрезка`)) : Sc.need ? toast(tr`Сначала впишите площадь одной комнаты`) : scFinish(true), scDone: () => Sc.need && Sc.rooms.some(r => !r.off) ? toast(tr`Сначала впишите площадь одной комнаты`) : scFinish(false),
  scTool: b => { Sc.tool = b.dataset.k; Sc.view = Sc.st?.view; render(); }, scUndo: () => { const h = Sc.hist.pop(); if (!h) return; [Sc.add, Sc.del] = h; scFind(); },
  scNoLen: async () => { const S0 = Sc; scBusy(tr`Подбираю масштаб`); await breathe(); await breathe(); if (Sc !== S0) return; const c = Sc.im; Sc.pre = Rec.prep(c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height)); const k = await scRun(tr`Подбираю масштаб`, Rec.guessG(Sc.pre)); if (k && Sc === S0 && cur()?.t === 'scan' && cur().k === 'size') scGo(k, true); },
  scRooms: () => { document.activeElement?.blur?.(); const k = scScale(); if (!k) return toast(tr`Впишите длину отрезка`); const w = Sc.im.width / k, h = Sc.im.height / k; if (Math.max(w, h) > 90 || Math.max(w, h) < 1.5) return toast(tr`Размер не похож на правду: весь план ${mTxt(rnd(w, .1))} × ${mTxt(rnd(h, .1))} м`); if (Sc.rul.some(l => l.own)) Sc.by = null; scGo(k); },
});
IN.scLen = el => { let v = parseNum(el.value); if (v > 1000) v /= 1000; else if (v > 60) v /= 100; const l = Sc.rul[+el.dataset.k]; l.len = v > .1 ? v : 0; l.own = !!l.len; el.value = l.len ? numTxt(rnd(l.len, .001)) : ''; if (l.len && +el.dataset.k === 0) Sc.auto = 0; render(); };
IN.scLean = el => { Sc.lean = el.checked; if (!Sc.lean) { const B = Geo.bounds(Sc.q); Sc.q = [P(B.x0, B.y0), P(B.x1, B.y0), P(B.x1, B.y1), P(B.x0, B.y1)]; } render(); };

// ---------- значки: мастер показывает один, программа находит такие же ----------
let Mk = null; // { p, f, u, im, pre, W, type, box, L: [{ x, y, type, z }] }
const MKT = ['sock', 'sockk', 'sockw', 'sw', 'swp', 'lamp', 'spot', 'bra', 'net', 'tv', 'panel', 'ac', 'fan', 'warm', 'hob', 'oven', 'fridge', 'dish', 'wash', 'boiler', 'out'];
VIEWS.marks = s => {
  const p = proj(s.id), f = Ed.p === p && by(p.floors, Ed.f) ? Ed.f : p.floors[0].id, u = Under.of(p, f); if (!u) { stack.pop(); return render(); } if (!Mk || Mk.p !== p || Mk.u !== u) Mk = { p, f, u, type: 'sock', post: 1, box: null, L: [], hist: [] };
  const n = Mk.L.length, T = Mk.L.filter(m => m.type === Mk.type && m.post === Mk.post).length, max = isSock({ type: Mk.type }) ? PT[Mk.type].max : 1; hd.innerHTML = head(tr`Значки на картинке`, tr`Найдено: ${n}`, `<button class="ib" data-a="mkUndo" aria-label="${tr`Отменить`}" ${Mk.hist.length ? '' : 'disabled'}>${I.undo}</button>`);
  mn.innerHTML = scBox(`<div class="items">${MKT.map(k => `<button class="item ${Mk.type === k ? 'on' : ''}" data-a="mkType" data-k="${k}"><canvas data-sym="${k}"></canvas>${PT[k].s}</button>`).join('')}</div>
    ${max > 1 ? `<div class="chips sc">${Array.from({ length: Math.min(4, max) }, (_, i) => chip('mkPost', i + 1, i ? tr`Блок ${i + 1}` : tr`Одна`, Mk.post === i + 1)).join('')}</div>` : ''}
    <p class="sm" style="margin:0">${Mk.box ? tr`Рамка должна обнять один значок. Поправьте её за углы.` : T ? tr`Лишний кружок нажмите, он уберётся. Пропущенный значок нажмите и найдите ещё раз.` : tr`Выберите, что ищете, и нажмите на такой значок на картинке.`}</p>
    <div class="g2">${Mk.box ? `<button class="btn" data-a="mkOne">${tr`Только этот`}</button><button class="btn p" data-a="mkFind">${tr`Найти такие же`}</button>` : `<button class="btn ${n ? 'p' : ''}" style="grid-column:1/3" data-a="mkPut" ${n ? '' : 'disabled'}>${n ? tr`Поставить на план: ${n}` : tr`Поставить на план`}</button>`}</div>`);
  paint(async () => {
    $$('canvas[data-sym]').forEach(c => { const [g, w, h] = setupCanvas(c), pl = pal(); drawSym(g, c.dataset.sym, 1, w / 2, PT[c.dataset.sym].wall ? h * .72 : h / 2, -Math.PI / 2, .95, pl.c(PT[c.dataset.sym].cat), pl, { len: 1, s: 14 }); }); const it = $('.items .on'); if (it) it.parentElement.scrollLeft = it.offsetLeft - 120;
    if (!Mk.im) { scBusy(tr`Открываю картинку`); const im = await Pics.img(u); if (cur() !== s) return; if (!im) { scBusy(''); return toast(tr`Картинки на этом устройстве нет`); } const c = cnv(u.w, u.h); c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, u.w, u.h); Mk.im = c; await breathe(); Mk.pre = Rec.prep(c.getContext('2d').getImageData(0, 0, u.w, u.h)); await breathe(); Mk.W = Rec.walls(Mk.pre, u.k, 140).W; scBusy(''); if (cur() !== s) return; }
    const rs = Obj.rooms(p, f), px = (V, q) => toPx(V, P((q.x - u.x) * u.k, (q.y - u.y) * u.k)); Mk.st = stageOn($('.pbox canvas'), {
      im: Mk.im, w: u.w, h: u.h, view: Mk.view, grab: (m, r) => { const b = Mk.box; if (!b) return null; const C = [[0, 0], [1, 0], [1, 1], [0, 1]]; let w = null; C.forEach(([i, j], n_) => { const q = P(b[0] + b[2] * i, b[1] + b[3] * j), d = hyp(q.x - m.x, q.y - m.y); if (d < r && (!w || d < w.d)) w = { d, i, j, at: q }; }); if (!w && m.x > b[0] && m.y > b[1] && m.x < b[0] + b[2] && m.y < b[1] + b[3]) w = { mv: 1, at: P(b[0], b[1]) }; return w; },
      drag: (w, m) => { const b = Mk.box, mi = .08 * u.k; if (w.mv) { b[0] = m.x; b[1] = m.y; return; } const x1 = b[0] + b[2], y1 = b[1] + b[3]; if (w.i) b[2] = Math.max(mi, m.x - b[0]); else { b[0] = Math.min(m.x, x1 - mi); b[2] = x1 - b[0]; } if (w.j) b[3] = Math.max(mi, m.y - b[1]); else { b[1] = Math.min(m.y, y1 - mi); b[3] = y1 - b[1]; } },
      tap: (m, r) => { Mk.view = Mk.st.view; const h = Mk.L.filter(e => hyp(e.x - m.x, e.y - m.y) < r).sort((a, b) => hyp(a.x - m.x, a.y - m.y) - hyp(b.x - m.x, b.y - m.y))[0]; if (h) { mkSave(); Mk.L = Mk.L.filter(e => e !== h); Mk.box = null; return render(); } const d = .3 * u.k; const b = Mk.box = Rec.symbol(Mk.pre, u.k, m.x, m.y, Mk.W) || [m.x - d / 2, m.y - d / 2, d, d], cv = $('.pbox canvas'), s1 = clamp(90 / Math.max(b[2], b[3]), Mk.view.s, 4); if (s1 > Mk.view.s * 1.2) { Mk.wide = Mk.view; Mk.view = { s: s1, ox: cv.clientWidth / 2 - (b[0] + b[2] / 2) * s1, oy: cv.clientHeight / 2 - (b[1] + b[3] / 2) * s1 }; } render(); }, // приблизить, чтобы рамку было удобно поправить
      paint: (g, V) => { const pl = PAL.light; g.lineWidth = 1.5; g.strokeStyle = 'rgba(21,87,192,.45)'; for (const r of rs) { trace(g, r.pts.map(q => px(V, q))); g.stroke(); } for (const m of Mk.L) { const q = toPx(V, m), R = clamp(.17 * u.k * V.s, 9, 22), col = pl.c(PT[m.type].cat), on = m.type === Mk.type && m.post === Mk.post; g.beginPath(); g.arc(q.x, q.y, R, 0, 7); g.lineWidth = on ? 3.5 : 2; g.strokeStyle = col; g.globalAlpha = on ? 1 : .55; g.stroke(); if (m.post > 1) txt(g, '×' + m.post, q.x + R + 7, q.y - R + 2, 11, col, { halo: '#fff', w: 800 }); g.globalAlpha = 1; } if (Mk.box) { const b = Mk.box, a = toPx(V, P(b[0], b[1])), w = b[2] * V.s, h = b[3] * V.s; g.lineWidth = 2.5; g.strokeStyle = '#D92B2B'; g.strokeRect(a.x, a.y, w, h); for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { g.beginPath(); g.arc(a.x + w * i, a.y + h * j, 6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); } } },
    });
  });
};
/** После поиска вернуть общий вид, который был до приближения к значку. */
const mkBack = () => { const v = Mk.wide || Mk.st.view; Mk.wide = null; return v; };
const mkSave = () => { Mk.hist.push(Mk.L.slice()); };
Object.assign(A, {
  mkOpen: () => go({ t: 'marks', id: cur().id }), mkType: b => { Mk.type = b.dataset.k; Mk.post = isSock({ type: Mk.type }) ? PT[Mk.type].n || 1 : 1; Mk.view = Mk.st?.view; render(); }, mkPost: b => { Mk.post = +b.dataset.k; Mk.view = Mk.st?.view; render(); }, mkUndo: () => { Mk.L = Mk.hist.pop() || []; Mk.box = null; Mk.view = Mk.st?.view; render(); },
  mkOne: () => { mkSave(); const b = Mk.box; Mk.L.push({ x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, type: Mk.type, post: Mk.post, z: 2 }); Mk.box = null; Mk.view = mkBack(); render(); },
  mkFind: async () => {
    const M = Mk, b = M.box, u = M.u, rs = Obj.rooms(M.p, M.f); if (M.busy) return; M.busy = true; M.view = M.st.view; scBusy(tr`Ищу такие же`); await breathe(); const R = await Rec.find(M.pre, b, .66, async v => { scBusy(tr`Ищу такие же: ${Math.round(v * 100)} %`); await breathe(); }); M.busy = false; if (Mk !== M || cur()?.t !== 'marks') return;
    const ok = R.map(([z, x, y]) => ({ z, x, y, type: M.type, post: M.post })).filter(m => { const q = P(m.x / u.k + u.x, m.y / u.k + u.y); return rs.some(r => Geo.inside(r.pts, q) || Geo.distEdges(r.pts, q) < .35); }); if (ok.length > 150) { scBusy(''); return toast(tr`Похожего слишком много. Обведите значок точнее`); }
    mkSave(); const me = { x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, type: M.type, post: M.post, z: 2 }, d = Math.max(.12 * u.k, Math.min(b[2], b[3]) * .6); let add = 0; for (const m of [me, ...ok]) { const c = M.L.filter(e => hyp(e.x - m.x, e.y - m.y) < d); if (c.some(e => e.z >= m.z)) continue; M.L = M.L.filter(e => !c.includes(e)); M.L.push(m); add++; } M.box = null; M.view = mkBack(); render(); toast(tr`Найдено: ${add}`);
  },
  mkPut: () => {
    const { p, f, u, L } = Mk; Ed.load(p); Ed.f = f; Ed.V = { s: 90, ox: 0, oy: 0 }; let n = 0; for (const m of L) { const t = Ed.put(m.type, P(m.x / u.k + u.x, m.y / u.k + u.y)); if (!t) continue; if (m.post > 1 || PT[m.type].n > 1) t.n = m.post; n++; }
    Ed.V = null; Ed.save(); Mk = null; stack = [{ t: 'obj', id: p.id }]; go({ t: 'plan', id: p.id, mode: 'pts' }); toast(tr`Поставлено: ${cnt(n, tr`точка`, 'точки', 'точек')}`);
  },
  undOn: () => { const u = Under.of(Ed.p, Ed.f); if (!u) return; u.off = !u.off; touch(Ed.p); Ed.dock(); Ed.draw(); },
});
