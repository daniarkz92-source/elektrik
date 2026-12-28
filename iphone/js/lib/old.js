// Чего не хватает pdf.js на телефонах постарше: Chrome до 119, Safari до 17.4. Остальное библиотека добавляет себе сама.
Promise.withResolvers ||= function () { let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
AbortSignal.any ||= list => { const c = new AbortController(); for (const s of list) { if (s.aborted) { c.abort(s.reason); break; } s.addEventListener('abort', () => c.abort(s.reason), { once: true, signal: c.signal }); } return c.signal; };
if (!ArrayBuffer.prototype.transfer) {
  const move = function (size = this.byteLength) { if (size === this.byteLength) return structuredClone(this, { transfer: [this] }); const b = new Uint8Array(size); b.set(new Uint8Array(this, 0, Math.min(size, this.byteLength))); structuredClone(this, { transfer: [this] }); return b.buffer; };
  for (const k of ['transfer', 'transferToFixedLength']) Object.defineProperty(ArrayBuffer.prototype, k, { value: move, configurable: true, writable: true });
}
