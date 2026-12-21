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
