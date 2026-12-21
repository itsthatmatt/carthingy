// The Car Thing runs Chrome 69. Fill in what it lacks, and show any crash on screen
// (a blank screen tells us nothing).
const P = CanvasRenderingContext2D.prototype as any;
if (!P.roundRect) {
  P.roundRect = function (x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    const rr = Math.max(0, Math.min(Array.isArray(r) ? (r[0] || 0) : r, w / 2, h / 2));
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
  };
}

/* Gradients, made once and used again.
   The room asks for the same color gradients on every frame. Chrome 69 on the Car Thing frees old gradients
   too slowly: memory filled up in 3 to 4 minutes and the system stopped the browser (found 2026-12-20).
   So createLinearGradient / createRadialGradient now give back a small note of what was asked for.
   When the note is set as fillStyle or strokeStyle, the real gradient comes from a cache. */
const GRAD_MAX = 3000;
const gradCache = new Map<string, CanvasGradient>();
export const gradStats = { made: 0, used: 0 };
// Values are rounded a little (half a pixel, 1/50 of the opacity), so that a moving glow uses a small set of gradients again and again.
const half = (v: number) => Math.round(v * 2) / 2;
const coarse = (col: string) => String(col).replace(/\d*\.\d{3,}/g, m => String(Math.round(Number(m) * 50) / 50));
function Note(this: any, kind: string, args: number[]) { this.args = args.map(half); this.k = kind + this.args.join(','); this.kind = kind; this.stops = []; }
Note.prototype.addColorStop = function (o: number, col: string) { this.stops.push(Math.round(o * 200) / 200, coarse(col)); };
const realLinear = P.createLinearGradient, realRadial = P.createRadialGradient;
function realGradient(ctx: CanvasRenderingContext2D, n: any): CanvasGradient {
  const key = n.k + '|' + n.stops.join(',');
  let gr = gradCache.get(key);
  gradStats.used++;
  if (gr) { gradCache.delete(key); gradCache.set(key, gr); return gr; }      // move to the newest end
  gr = (n.kind === 'L' ? realLinear : realRadial).apply(ctx, n.args) as CanvasGradient;
  for (let i = 0; i < n.stops.length; i += 2) gr.addColorStop(n.stops[i], n.stops[i + 1]);
  gradCache.set(key, gr); gradStats.made++;
  if (gradCache.size > GRAD_MAX) gradCache.delete(gradCache.keys().next().value as string);   // drop the oldest
  return gr;
}
P.createLinearGradient = function (...a: number[]) { return new (Note as any)('L', a); };
P.createRadialGradient = function (...a: number[]) { return new (Note as any)('R', a); };
for (const prop of ['fillStyle', 'strokeStyle']) {
  const d = Object.getOwnPropertyDescriptor(P, prop)!;
  Object.defineProperty(P, prop, { configurable: true, enumerable: d.enumerable, get: d.get,
    set(v: any) { d.set!.call(this, v instanceof (Note as any) ? realGradient(this, v) : v); } });
}
(window as any).__gradStats = gradStats;

const g = window as any;
if (!g.globalThis) g.globalThis = window;
if (!(Object as any).fromEntries) (Object as any).fromEntries = (it: any) => { const o: any = {}; for (const [k, v] of it) o[k] = v; return o; };
if (!(String.prototype as any).replaceAll) (String.prototype as any).replaceAll = function (a: any, b: any) { return this.split(a).join(b); };
if (!(Array.prototype as any).at) (Array.prototype as any).at = function (i: number) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; };

function showError(msg: string) {
  let box = document.getElementById('thingy-error');
  if (!box) {
    box = document.createElement('pre'); box.id = 'thingy-error';
    box.style.cssText = 'position:fixed;left:0;top:0;right:0;z-index:99999;margin:0;padding:8px;background:#400;color:#fdd;font:12px monospace;white-space:pre-wrap;max-height:240px;overflow:auto';
    document.body.appendChild(box);
  }
  box.textContent += msg + '\n';
}
window.addEventListener('error', e => showError('Error: ' + (e.message || e.error) + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno));
window.addEventListener('unhandledrejection', (e: any) => showError('Promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
export {};

// Hide DeskThing's own mini player ("Loading Song Name" bar) over Thingy.
// The SDK has no switch for it, so when the device page lets us in (same origin),
// we find that bar in the page around our frame and hide it. If we can't, nothing happens;
// the device setting Global Settings > Miniplayer > Hidden does the same.
function hideMiniPlayer() {
  try {
    if (window.parent === window) return;
    const pd = window.parent.document; const pw = window.parent as any;
    const frame = Array.from(pd.querySelectorAll('iframe')).find(f => f.contentWindow === window);
    if (!frame) return;
    const fr = frame.getBoundingClientRect();
    pd.querySelectorAll('body *').forEach((el: any) => {
      if (el.contains(frame) || el.dataset.thingyHidden) return;
      const cs = pw.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
      const r = el.getBoundingClientRect();
      const bar = r.height > 40 && r.height < 220 && r.width > fr.width * 0.5 && r.top > fr.top + fr.height * 0.45;
      if (bar && el.querySelectorAll('svg, img').length >= 2) { el.style.display = 'none'; el.dataset.thingyHidden = '1'; }
    });
  } catch (e) { /* other origin: leave it */ }
}
setInterval(hideMiniPlayer, 2000); setTimeout(hideMiniPlayer, 300);

// Chrome 69 keeps the pixel buffer of each getImageData() until a full garbage collection. At 8 frames each second
// that is about 3 MB each second, and the Car Thing has little memory. A buffer that is moved into a closed
// message port is freed at once, so the scene gives each used buffer to this function.
let sinkPort: MessagePort | null = null;
export function freeBuffer(buf: ArrayBuffer) {
  try {
    if (!sinkPort) { const mc = new MessageChannel(); mc.port2.close(); sinkPort = mc.port1; }
    sinkPort.postMessage(0, [buf]);
  } catch (e) { sinkPort = null; }
}
(window as any).__freeBuf = freeBuffer;
