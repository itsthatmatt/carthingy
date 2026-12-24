// @ts-nocheck
/* Anime and game avatars: Nova, Rift, Wyrm, Coral, Finn, Sir Waffle, Pixel Pop, Sarge, Moss, Bastion, Ping.
   Own designs. One drawing per character makes all five looks. Box: 60 wide, 72 high, feet at y = 72.
   Each picture (character, mood, look, arms) is drawn one time on its own canvas and used again:
   Chrome 69 on the Car Thing must not make gradients or read pixels on every frame. */
import { freeBuffer } from './compat';
const PI2 = Math.PI * 2;
function mix(hex, t) { const n = parseInt(hex.slice(1, 7), 16), m = t < 0 ? 0 : 255, k = Math.abs(t); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (m - v) * k).toString(16).padStart(2, '0')).join(''); }
// ---- drawing kit: every part is one closed shape with a color; the look decides light and outline
function kit(g, look) {
  const hi = look >= 64, K = { g, look, hi };
  function paint(b, col, o = {}) {
    const [x0, y0, x1, y1] = b, h = y1 - y0, w = x1 - x0;
    g.fillStyle = col;
    if (look === 4096 && !o.flat) { const q = g.createLinearGradient(x0, y0, x0 + w * .35, y1); q.addColorStop(0, mix(col, .28)); q.addColorStop(.45, col); q.addColorStop(1, mix(col, o.skin ? -.17 : -.32)); g.fillStyle = q; }
    g.fill();
    if (!o.flat && look !== 4096 && look !== 8) {
      g.save(); g.clip();
      const band = (a, z, t) => { g.fillStyle = mix(col, t); g.fillRect(x0 - 3, y0 + h * a, w + 6, h * (z - a) + (z === 1 ? 3 : 0)); };
      if (o.skin) { band(.84, 1, -.16); g.restore(); if (look >= 32) { g.lineJoin = 'round'; g.lineWidth = look === 32 ? 1 : 1.5; g.strokeStyle = mix(col, look === 32 ? -.5 : -.74); g.stroke(); } return; }
      if (look === 16) { band(.72, 1, -.24); if (h > 12) band(-.1, .16, .22); }
      if (look === 32) { band(-.1, .14, .32); band(.14, .34, .14); band(.62, .82, -.15); band(.82, 1, -.3); }
      if (look === 64) { band(-.1, .27, .2); band(.68, 1, -.27); }
      g.restore();
    }
    if (o.line !== false && look >= 32) { g.lineJoin = 'round'; g.lineWidth = look === 32 ? 1 : look === 64 ? 1.5 : .7; g.strokeStyle = mix(col, look === 32 ? -.5 : -.74); g.stroke(); }
  }
  K.P = (pts, col, o = {}) => {              // polygon; o.s = smooth corners
    g.beginPath(); const n = pts.length;
    if (o.s) { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let s = m(pts[n - 1], pts[0]); g.moveTo(...s); pts.forEach((p, i) => g.quadraticCurveTo(...p, ...m(p, pts[(i + 1) % n]))); }
    else pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p));
    g.closePath(); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); paint([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], col, o); };
  K.E = (x, y, rx, ry, col, o = {}) => { g.beginPath(); g.ellipse(x, y, rx, ry, o.rot || 0, 0, PI2); paint([x - rx, y - ry, x + rx, y + ry], col, o); };
  K.B = (x, y, w, h, r, col, o = {}) => { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); paint([x, y, x + w, y + h], col, o); };
  K.L = (pts, w, col) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.lineCap = g.lineJoin = 'round'; if (hi) { g.lineWidth = w + (look === 64 ? 1.8 : 1); g.strokeStyle = mix(col, -.74); g.stroke(); } g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  K.mir = f => { f(); g.save(); g.translate(60, 0); g.scale(-1, 1); f(); g.restore(); };
  K.glow = (x, y, r, col) => { if (look !== 4096) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col + 'aa'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  return K;
}
const SKIN = '#f6c9a0', TAN = '#c98a5e', PALE = '#fbdcc4', DARK = '#8a5636';
const feet = (k, col) => k.mir(() => k.B(17, 65, 11, 7, 3, col));
const body = (k, col, o = {}) => k.P([[20, 48], [40, 48], [45, 67], [15, 67]], col, o);
const arms = (k, sleeve) => k.mir(() => k.P([[21, 49], [13, 54], [10, 61], [16, 63], [22, 57]], sleeve));
const head = (k, col) => { k.mir(() => k.E(11.5, 36, 3, 4, col)); k.E(30, 33, 19, 16, col, { skin: 1 }); };

/* Each character: hand and sleeve colors, eye = iris, cans = has its own headset, draw = back to front, front = over the hands, and face settings. Names are in store.ts. */
const C = {
  /* ---- anime ---- */
  star: { hand: PALE, sleeve: '#4d50ba', eye: '#8b5cf6', skin: PALE,
    draw(k) {
      k.L([[57, 70], [57, 26]], 2, '#8a5a3b');
      k.P([[13, 28], [7, 44], [9, 60], [18, 62], [42, 62], [51, 60], [53, 44], [47, 28]], '#f3a6c8', { s: 1 });
      feet(k, '#5b3a86'); k.P([[21, 47], [39, 47], [49, 69], [11, 69]], '#3d3f9e'); k.P([[27, 49], [33, 49], [35, 69], [25, 69]], '#f2e6c8'); arms(k, '#4d50ba');
      head(k, PALE);
      k.P([[11, 34], [11, 22], [30, 14], [49, 22], [49, 34], [44, 27], [38, 30], [33, 25], [26, 30], [20, 26]], '#f7b8d4');
      k.P([[2, 24], [16, 18], [44, 18], [58, 24], [46, 27], [30, 25], [14, 27]], '#34368c', { s: 1 });
      k.P([[14, 22], [21, 5], [36, -7], [50, -5], [41, 2], [46, 22]], '#4447ad');
      k.P([[14, 22], [16, 17], [44, 17], [46, 22]], '#f4c542');
      star(k, 29, 9, 4.2, '#ffe27a');
      k.glow(57, 20, 13, '#ffe27a'); k.P([[59, 13], [52, 14], [49, 20], [52, 27], [60, 28], [55, 24], [54, 19]], '#ffd84d');
    } },
  blade: { hand: '#4a4f63', sleeve: '#2f6f8f', eye: '#22b8cf', skin: SKIN,
    draw(k) {
      k.glow(58, 24, 18, '#5ef0ff'); k.P([[55, 50], [51, 12], [57, -2], [64, 11], [61, 50]], '#7fe8f5'); k.P([[57, 48], [57, 4], [62, 12], [60, 48]], '#d6fbff', { flat: 1, line: false }); k.B(49, 49, 17, 4, 1.5, '#e0a83a'); k.L([[58, 54], [58, 61]], 3, '#5a3b2a');
      k.P([[16, 46], [2, 52], [-6, 47], [-3, 57], [6, 60], [20, 54]], '#e5484d');
      feet(k, '#3a3f52'); body(k, '#2f6f8f'); k.B(15, 59, 30, 4, 1, '#7a4a2a'); k.B(27, 58, 6, 6, 1, '#f0c24a'); arms(k, '#2f6f8f'); k.E(47, 51, 6, 5, '#b8c0d0');
      head(k, SKIN);
      k.P([[10, 37], [3, 30], [9, 27], [1, 17], [11, 17], [7, 5], [18, 9], [21, -6], [31, 6], [42, -5], [43, 8], [55, 5], [50, 16], [60, 20], [51, 27], [55, 33], [49, 37], [46, 27], [40, 31], [36, 23], [29, 31], [24, 23], [18, 31], [14, 27]], '#e4e9f5');
      k.P([[17, 46], [30, 50], [43, 46], [45, 52], [30, 56], [15, 52]], '#e5484d', { s: 1 });
    } },
  drake: { hand: '#c9982f', sleeve: '#1f6f5c', eye: '#f59f00', skin: TAN,
    draw(k) {
      k.P([[17, 48], [6, 68], [54, 68], [43, 48]], '#8f2436'); feet(k, '#1c5a4c'); body(k, '#2a8a72'); k.P([[24, 50], [36, 50], [33, 62], [27, 62]], '#e9bd4c'); arms(k, '#1f6f5c'); k.mir(() => k.E(14, 52, 6, 5, '#e9bd4c'));
      head(k, TAN);
      k.mir(() => k.P([[12, 24], [-3, 16], [-7, 0], [1, 7], [2, -3], [9, 7], [17, 14]], '#f0e3c4'));
      k.P([[9, 42], [8, 24], [14, 11], [30, 4], [46, 11], [52, 24], [51, 42], [46, 45], [45, 30], [30, 27], [15, 30], [14, 45]], '#2a8a72', {});
      k.P([[24, 27], [26, 6], [30, -5], [34, 6], [36, 27], [30, 31]], '#e9bd4c');
      k.mir(() => k.P([[15, 20], [23, 18], [23, 23]], '#ffdf6b', { flat: 1 }));
    } },
  captain: { hand: TAN, sleeve: '#2d4a96', eye: '#1d7a46', skin: TAN, grin: 1, patch: 1,
    draw(k) {
      k.P([[12, 26], [5, 44], [8, 56], [20, 56], [40, 56], [52, 56], [55, 44], [48, 26]], '#17857a', { s: 1 });
      feet(k, '#4b2c1c'); body(k, '#f5efe0'); k.B(17, 58, 26, 5, 1, '#e8b23a'); k.P([[20, 47], [26, 48], [23, 68], [10, 68]], '#243b7a'); k.P([[40, 47], [34, 48], [37, 68], [50, 68]], '#243b7a'); arms(k, '#2d4a96');
      head(k, TAN);
      k.P([[11, 34], [11, 20], [49, 20], [49, 34], [44, 26], [37, 29], [30, 24], [22, 29], [16, 26]], '#1fa394');
      k.P([[-2, 14], [8, 20], [30, 25], [52, 20], [62, 14], [58, 24], [46, 27], [30, 29], [14, 27], [2, 24]], '#e8b23a', { s: 1 });
      k.P([[0, 15], [14, 10], [20, -2], [30, -6], [40, -2], [46, 10], [60, 15], [46, 24], [30, 26], [14, 24]], '#d9483b', { s: 1 });
      k.L([[30, 5], [30, 18]], 2, '#fff3d6'); k.L([[25, 9], [35, 9]], 2, '#fff3d6'); k.L([[23, 14], [26, 18], [30, 19], [34, 18], [37, 14]], 2, '#fff3d6');
      k.E(9, 43, 2.4, 2.8, '#ffd23f');
      k.P([[42, 12], [52, -4], [60, -8], [58, 2], [48, 14]], '#fff0d8', { s: 1 });
    } },
  shark: { hand: '#5a8fb8', sleeve: '#5a8fb8', eye: '#1c2a3a', skin: '#5a8fb8', teeth: 1,
    draw(k) {
      k.P([[42, 60], [56, 58], [66, 46], [64, 60], [68, 69], [56, 66], [42, 68]], '#4a7da6');
      feet(k, '#4a7da6'); body(k, '#f7f3e8'); [52, 58, 64].forEach(y => k.B(18 - (y - 52) * .25, y - 1, 24 + (y - 52) * .5, 3, 0, '#d2443c', { flat: 1, line: false })); arms(k, '#5a8fb8');
      k.P([[17, 15], [24, 4], [33, -4], [46, -9], [41, -1], [40, 7], [43, 15]], '#4a7da6');
      k.mir(() => k.P([[13, 34], [2, 32], [-2, 42], [13, 43]], '#4a7da6', { s: 1 }));
      k.E(30, 32, 20, 17, '#5a8fb8', { skin: 1 }); k.E(30, 41, 15.5, 7.8, '#eef3f6', { line: false });
      k.P([[9, 27], [12, 16], [30, 10], [48, 16], [51, 27], [30, 22]], '#f08c2e', { s: 1 }); k.P([[49, 22], [58, 18], [57, 25], [61, 31], [50, 27]], '#f08c2e');
      [[20, 19], [30, 16.5], [40, 19]].forEach(([x, y]) => k.E(x, y, 1.7, 1.7, '#fff3d6', { flat: 1, line: false }));
    } },
  /* ---- games ---- */
  waffle: { hand: '#ffffff', sleeve: '#2b9fe0', eye: '#5a2d0c', skin: '#e9a94b',
    draw(k) {
      k.P([[17, 46], [4, 68], [56, 68], [43, 46]], '#8a3f12'); feet(k, '#e5484d'); body(k, '#2b9fe0'); k.P([[30, 51], [36, 57], [30, 64], [24, 57]], '#ffd84d'); arms(k, '#2b9fe0');
      k.B(9, 11, 42, 38, 9, '#e9a94b');
      k.g.save(); k.g.beginPath(); k.g.rect(11, 13, 38, 34); k.g.clip();
      [18, 30, 42].forEach(x => k.B(x - 1, 12, 2, 36, 0, '#bf7826', { flat: 1, line: false })); [18, 30, 42].forEach(y => k.B(10, y - 1, 40, 2, 0, '#bf7826', { flat: 1, line: false })); k.g.restore();
      k.B(14.5, 29.5, 31, 17, 6, '#f2bd68', { line: false });
      k.P([[9, 20], [9, 11], [18, 7], [42, 7], [51, 11], [51, 22], [48, 28], [45, 21], [39, 18], [35, 24], [31, 18], [24, 18], [20, 25], [15, 19], [12, 27]], '#9c4a14', { s: 1 });
      k.P([[21, 4], [33, 0], [41, 4], [40, 11], [29, 15], [21, 11]], '#ffe680');
    } },
  neon: { cans: 1, hand: '#2a2340', sleeve: '#7c4dff', eye: '#5ef0ff', skin: '#171326', led: 1,
    draw(k) {
      feet(k, '#ffffff'); body(k, '#ff4fa3'); k.P([[27, 49], [33, 49], [34, 67], [26, 67]], '#2a2340'); arms(k, '#7c4dff'); k.mir(() => k.B(18, 62, 10, 3, 1, '#ffe14d'));
      k.mir(() => { k.P([[14, 20], [8, 0], [14, -4], [25, 12]], '#ff4fa3'); k.P([[15, 15], [12, 3], [20, 12]], '#ffe14d', { flat: 1 }); });
      k.B(8, 11, 44, 39, 15, '#7c4dff'); k.mir(() => k.E(8, 32, 5, 8, '#ffe14d'));
      k.B(13, 20, 34, 25, 8, '#171326'); k.glow(30, 33, 22, '#5ef0ff');
      if (k.hi) k.P([[17, 24], [27, 22], [22, 27], [17, 31]], '#4a3f78', { flat: 1, line: false, s: 1 });
    } },
  soldier: { cans: 1, hand: '#3f4436', sleeve: '#7a7d4c', eye: '#3b7a3b', skin: SKIN, paint: 1,
    draw(k) {
      k.B(8, 47, 44, 18, 4, '#5c5a3a'); feet(k, '#4a3a28'); body(k, '#7a7d4c'); k.B(18, 50, 24, 13, 2, '#4d5236'); [19.5, 27, 34.5].forEach(x => k.B(x, 56, 6.4, 7, 1, '#6d7048')); arms(k, '#7a7d4c');
      head(k, SKIN);
      k.P([[8, 29], [9, 15], [19, 5], [30, 3], [41, 5], [51, 15], [52, 29], [44, 26], [30, 25], [16, 26]], '#6b7443');
      const spot = (x, y, a, b, c) => k.E(x, y, a, b, c, { flat: 1, line: false, rot: .3 }); spot(18, 14, 5, 3, '#474d2c'); spot(33, 9, 5.5, 2.8, '#8f8f58'); spot(43, 19, 5, 3.2, '#474d2c'); spot(27, 20, 4.5, 2.2, '#8f8f58');
      k.B(24, 8, 12, 7, 1.5, '#33372a'); k.L([[14, 28], [15, 44], [30, 50], [45, 44], [46, 28]], 1.2, '#33372a');
      k.mir(() => k.B(5, 27, 8, 14, 3.5, '#2b2e2a')); k.L([[9, 40], [13, 46], [22, 46]], 1.4, '#2b2e2a'); k.E(23, 46, 2.2, 1.7, '#15171a'); k.E(9, 34, 1.6, 1.6, '#69db7c', { flat: 1, line: false });
    } },
  bush: { hand: '#4a6b2e', sleeve: '#5f8a38', eye: '#ffd43b', skin: '#2a2a1c', nomouth: 1, glowEye: 1,
    draw(k) {
      feet(k, '#4b3a26');
      const ring = (cx, cy, rx, ry, n, col, j) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * PI2 - Math.PI / 2, m = i % 2 ? .82 : 1.04 + .13 * Math.sin(i * 5.7 + j); p.push([cx + Math.cos(a) * rx * m, Math.min(69, cy + Math.sin(a) * ry * m)]); } k.P(p, col); };
      ring(30, 53, 25, 17, 15, '#4a6b2e', 1); ring(30, 30, 25, 23, 17, '#5f8a38', 2); ring(30, 28, 20, 17, 13, '#7aa747', 4);
      k.E(30, 36, 16.5, 9.5, '#2a2a1c');
      [[15, 14, -.6], [42, 10, .5], [48, 24, .9], [28, 8, 0], [14, 52, .5], [45, 55, -.5], [30, 57, .2]].forEach(([x, y, r], i) => k.E(x, y, 5, 2.3, i % 2 ? '#a3c55f' : '#3b5a24', { rot: r }));
      k.L([[37, 7], [42, -5]], 1.6, '#7a5a34'); k.E(45, -6, 4.5, 2.2, '#a3c55f', { rot: -.4 }); k.E(38, -3, 3.6, 1.9, '#7aa747', { rot: .7 });
    } },
  shield: { cans: 1, hand: '#20242c', sleeve: '#34455e', eye: '#3aa0e8', skin: PALE, nomouth: 1,
    draw(k) {
      feet(k, '#20242c'); body(k, '#34455e'); k.B(19, 50, 22, 14, 2, '#222b3a'); arms(k, '#34455e');
      k.E(30, 33, 20, 17, '#2b3342'); k.B(13.5, 28.5, 33, 14, 6, PALE);
      k.P([[8, 29], [9, 14], [19, 5], [41, 5], [51, 14], [52, 29], [30, 26]], '#46597a'); k.B(8, 23, 44, 4.5, 1, '#20242c'); k.B(15, 12, 30, 10, 4, '#f29f38'); k.P([[18, 14], [28, 14], [23, 20], [18, 20]], '#ffd9a0', { flat: 1, line: false });
      k.mir(() => k.B(5, 28, 7, 12, 3, '#20242c'));
    },
    front(k) {
      const g = k.g; g.save(); g.globalAlpha = k.hi ? .5 : 1;
      if (k.hi) { k.B(36, 45, 28, 26, 4, '#8fc7ea', { line: false }); }
      g.restore();
      const f = '#1c222c'; k.B(35, 43, 30, 3.4, 1, f); k.B(35, 68, 30, 4, 1, f); k.B(35, 43, 3.4, 29, 1, f); k.B(61.6, 43, 3.4, 29, 1, f);
      if (!k.hi) k.B(38.4, 46.4, 23.2, 21.6, 0, '#7fb4d8');
      k.P([[42, 47], [50, 47], [43, 62], [40, 62]], '#d8f0ff', { flat: 1, line: false }); k.B(41, 60, 18, 6, 1, '#f29f38');
    } },
  drone: { cans: 1, hand: '#3a3f46', sleeve: '#6b7280', eye: '#7b5136', skin: DARK, nomouth: 1,
    draw(k) {
      feet(k, '#2b2f36'); body(k, '#6b7280'); k.P([[25, 48], [35, 48], [33, 60], [27, 60]], '#3a3f46'); arms(k, '#6b7280'); k.B(10, 55, 8, 6, 1, '#1c1f24'); k.B(11.5, 56.5, 5, 3, 0, '#4be3a0', { flat: 1, line: false });
      head(k, DARK); k.P([[12, 41], [30, 39.5], [48, 41], [45, 49], [36, 53], [24, 53], [15, 49]], '#2b2f36', { s: 1 }); k.P([[11, 40], [30, 38.5], [49, 40], [46, 48], [30, 52], [14, 48]], '#343a43');
      k.P([[10, 28], [10, 15], [19, 6], [30, 4], [41, 6], [50, 15], [50, 28]], '#b23a48', { s: 1 }); k.B(9, 21, 42, 7.5, 3, '#8f2c39'); k.E(30, 2, 5, 4.4, '#e8dfd0');
      k.mir(() => k.B(5, 27, 7, 12, 3, '#1c1f24')); k.L([[8, 28], [6, 8]], 1.4, '#1c1f24'); k.E(6, 7, 1.8, 1.8, '#4be3a0');
    },
    front(k) { k.B(51, 63, 11, 5, 2, '#3a3f46'); k.L([[56, 63], [56, 57]], 1, '#1c1f24'); k.E(56, 56, 1.6, 1.6, '#ff5f56'); k.E(50, 67, 4.6, 4.8, '#1c1f24'); k.E(63, 67, 4.6, 4.8, '#1c1f24'); k.E(50, 67, 1.7, 1.7, '#8b93a0', { line: false }); k.E(63, 67, 1.7, 1.7, '#8b93a0', { line: false }); k.glow(56, 65, 6, '#4be3a0'); k.E(56.5, 65.5, 1.6, 1.4, '#4be3a0', { flat: 1, line: false }); } },
};
function star(k, x, y, r, col) { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * PI2 - Math.PI / 2, q = i % 2 ? r * .45 : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } k.P(p, col, { flat: 1 }); }

/* ---- faces ---- */
const INK = '#1a1420';
function faceHi(g, ch, mood, look) {
  const calm = mood === 'calm'; if (calm) mood = 'sleep';
  const s = (pts, w, col) => { g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]); g.lineWidth = w; g.lineCap = 'round'; g.strokeStyle = col; g.stroke(); };
  const el = (x, y, a, b, col) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, PI2); g.fillStyle = col; g.fill(); };
  const ink = ch.led || ch.glowEye ? ch.eye : INK, lw = look === 64 ? 1.8 : 1.4;
  if (ch.led || ch.glowEye) { g.shadowColor = ch.eye; g.shadowBlur = look === 4096 ? 9 : 0; }
  const eye = (cx, i) => {
    if (ch.patch && i === 1) { g.beginPath(); g.moveTo(33, 31); g.lineTo(44.5, 31); g.quadraticCurveTo(45, 41, 39, 41); g.quadraticCurveTo(33.5, 41, 33, 31); g.fillStyle = '#1c1a22'; g.fill(); s([[14, 27], [48, 33]], 1.3, '#1c1a22'); if (look === 4096) s([[35.5, 33], [36, 37]], .9, '#55506a'); return; }
    if (mood === 'happy' || mood === 'music') return s([[cx - 4, 38], [cx, 30], [cx + 4, 38]], lw + .3, ink);
    if (mood === 'sleep') return s([[cx - 4, 36], [cx, 41], [cx + 4, 36]], lw, ink);
    if (ch.led) { g.fillStyle = ink; if (mood === 'surprised') { g.beginPath(); g.ellipse(cx, 35, 3.4, 4.2, 0, 0, PI2); g.lineWidth = 2; g.strokeStyle = ink; g.stroke(); } else if (mood === 'focus') { g.beginPath(); g.moveTo(cx - 3.5, i ? 35 : 33); g.lineTo(cx + 3.5, i ? 33 : 35); g.lineTo(cx + 3.5, 39); g.lineTo(cx - 3.5, 39); g.fill(); } else { g.beginPath(); g.ellipse(cx, 35, 3, 4.6, 0, 0, PI2); g.fill(); } return; }
    const big = mood === 'surprised';
    g.save(); g.beginPath(); g.ellipse(cx, 36, big ? 4.6 : 4, big ? 6 : 5.2, 0, 0, PI2); g.clip();
    g.fillStyle = ch.glowEye ? ch.eye : '#ffffff'; g.fillRect(cx - 6, 29, 12, 14);
    if (ch.glowEye) el(cx, 36, big ? 1.2 : 1.7, big ? 1.8 : 3.4, INK);
    else { const r = big ? .55 : 1, q = look === 64 ? ch.eye : (() => { const z = g.createLinearGradient(0, 32, 0, 41); z.addColorStop(0, mix(ch.eye, -.55)); z.addColorStop(1, mix(ch.eye, .35)); return z; })();
      el(cx, 36.4, 3.2 * r, 4.7 * r, q); el(cx, 36.2, 1.6 * r, 2.5 * r, INK); if (look === 64) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(cx - 5, 30, 10, 3.4); } el(cx - 1.2, 34, 1.3 * (big ? .7 : 1), 1.6 * (big ? .7 : 1), '#fff'); if (!big) el(cx + 1.2, 38.8, .75, .9, 'rgba(255,255,255,.9)'); }
    if (mood === 'focus') { g.fillStyle = ch.skin; g.beginPath(); g.moveTo(cx - 6, 29); g.lineTo(cx + 6, 29); g.lineTo(cx + 6, i ? 32 : 35.5); g.lineTo(cx - 6, i ? 35.5 : 32); g.fill(); }
    g.restore();
    g.shadowBlur = 0;
    const lash = ch.glowEye ? mix(ch.eye, -.4) : INK;
    if (mood === 'focus') s([[cx - 4.6, i ? 34.9 : 32.4], [cx + 4.6, i ? 32.4 : 34.9]], lw + .3, lash);
    else s([[cx - 4.3, big ? 32.4 : 34], [cx, big ? 27.8 : 28.6], [cx + 4.3, big ? 32.4 : 34]], lw + .1, lash);
  };
  eye(21, 0); eye(39, 1); g.shadowBlur = 0;
  if (ch.paint) { s([[17, 43.2], [22.5, 43.2]], 1.5, '#3c4a2a'); s([[37.5, 43.2], [43, 43.2]], 1.5, '#3c4a2a'); }
  if (ch.nomouth) return;
  if (calm) mood = 'normal';
  const m = 44;
  if (ch.led) { g.shadowColor = ch.eye; g.shadowBlur = look === 4096 ? 6 : 0; if (mood === 'surprised') el(30, 41.5, 1.8, 2, ink); else if (mood === 'focus' || mood === 'sleep') s([[27.5, 41.5], [32.5, 41.5]], 1.3, ink); else s([[25.5, 39.5], [30, 44], [34.5, 39.5]], 1.4, ink); g.shadowBlur = 0; return; }
  if (!ch.paint) { el(16.6, 42.4, 2.4, 1.3, 'rgba(255,90,90,.36)'); el(43.4, 42.4, 2.4, 1.3, 'rgba(255,90,90,.36)'); }
  const open = (w, h) => { g.beginPath(); g.moveTo(30 - w, 41); g.quadraticCurveTo(30, 42.4, 30 + w, 41); g.quadraticCurveTo(30 + w * .8, 41 + h, 30, 41 + h); g.quadraticCurveTo(30 - w * .8, 41 + h, 30 - w, 41); g.fillStyle = '#7a1d28'; g.fill(); g.save(); g.clip(); if (ch.grin && mood !== 'happy' && mood !== 'music') { g.fillStyle = '#fff'; g.fillRect(20, 40, 20, 9); s([[24, 44], [36, 44]], .5, '#a99'); } else { g.fillStyle = '#fff'; if (ch.teeth) for (let i = -3; i < 3; i++) { g.beginPath(); g.moveTo(30 + i * 2.6, 40.6); g.lineTo(31.3 + i * 2.6, 44); g.lineTo(32.6 + i * 2.6, 40.6); g.fill(); } else g.fillRect(20, 40, 20, 2.8); el(30, 41 + h, w * .5, 2, '#f2777f'); } g.restore(); g.lineWidth = .8; g.strokeStyle = INK; g.stroke(); };
  if (mood === 'happy' || mood === 'music') open(6, 6.4);
  else if (mood === 'surprised') { el(30, 44.4, 2.3, 2.9, INK); el(30, 45, 1.4, 1.8, '#b5404a'); }
  else if (mood === 'sleep') el(30, 44, 1.3, 1, INK);
  else if (mood === 'focus') s([[27, 44.4], [33, 44]], 1.1, INK);
  else if (ch.grin || ch.teeth) open(6.4, 5);
  else s([[27, m - 1], [30, m + 1.6], [33, m - 1]], 1.1, INK);
}
function facePx(px, ch, mood, n) {          // px(x,y,w,h,col) in box units; everything sits on the n grid
  const calm = mood === 'calm'; if (calm) mood = 'sleep';
  const ink = ch.led || ch.glowEye ? ch.eye : INK, lt = mix(ch.eye, .15), Y = n === 3 ? 33 : 32;
  [18, 36].forEach((x, i) => {
    if (ch.patch && i) { px(x - (n === 3 ? 0 : 2), Y, n === 3 ? 6 : 10, n === 3 ? 6 : 6, INK); px(x, Y + 6, 6, n === 3 ? 0 : 2, INK); if (n < 3) { px(x - 6, Y - 2, 6, n, INK); px(x + 6, Y, 4, n, INK); } return; }
    if (mood === 'happy' || mood === 'music') { if (n === 3) { px(x - 3, 36, 3, 3, ink); px(x, 33, 6, 3, ink); px(x + 6, 36, 3, 3, ink); } else { px(x - 2, 36, 2, 2, ink); px(x, 34, 2, 2, ink); px(x + 2, 32, 2, 2, ink); px(x + 4, 34, 2, 2, ink); px(x + 6, 36, 2, 2, ink); } return; }
    if (mood === 'sleep') { px(x - (n === 3 ? 0 : 2), n === 3 ? 36 : 36, n === 3 ? 6 : 2, n, ink); if (n < 3) { px(x, 38, 6, 2, ink); px(x + 6, 36, 2, 2, ink); } return; }
    if (mood === 'surprised') { if (n === 3) { px(x - (i ? 0 : 3), 30, 9, 9, ch.led ? ink : '#ffffff'); px(x + (i ? 3 : 0), 33, 3, 3, ch.led ? ch.skin : INK); } else { if (ch.led) { px(x - 2, 30, 10, 10, ink); px(x, 32, 6, 6, ch.skin); } else { px(x, 26, 6, 2, INK); px(x - 2, 32, 10, 6, '#ffffff'); px(x, 30, 6, 10, '#ffffff'); px(x + 2, 33, 2, 4, INK); } } return; }
    if (ch.led) { px(x, mood === 'focus' ? 36 : Y, 6, mood === 'focus' ? n * 1 : n === 3 ? 6 : 8, ink); if (mood === 'focus' && n < 3) px(i ? x + 2 : x, 34, 4, 2, ink); return; }
    if (ch.glowEye) { const t = mood === 'focus' ? (n === 3 ? 36 : 36) : Y; px(x, t, 6, (n === 3 ? 39 : 40) - t, ch.eye); if (n < 3) px(x + 2, t, 2, 40 - t, INK); return; }
    if (n === 3) { if (mood === 'focus') { px(i ? x : x + 3, 33, 3, 3, INK); px(x, 36, 6, 3, INK); px(i ? x + 3 : x, 30, 3, 3, INK); } else { px(x, 33, 6, 6, INK); px(x, 33, 3, 3, '#ffffff'); px(x, 39, 6, 3, lt); } return; }
    if (n === 2) { if (mood === 'focus') { px(i ? x + 2 : x - 2, 30, 6, 2, INK); px(i ? x - 2 : x + 4, 32, 4, 2, INK); px(x, 34, 6, 4, INK); px(x, 36, 6, 2, ch.eye); px(x + 2, 34, 2, 4, INK); return; } px(x - 1, 30, 8, 2, INK); px(x, 32, 6, 8, ch.eye); px(x, 32, 2, 2, '#ffffff'); px(x + 2, 32, 4, 2, INK); px(x + 2, 34, 2, 4, INK); px(x, 38, 6, 2, lt); return; }
    const t = mood === 'focus' ? 34 : 31; px(x - 1, t + 1, 8, 40 - t, '#ffffff'); px(x, t + 1, 6, 40 - t, ch.eye); px(x + 1, t + 1, 4, 2, mix(ch.eye, -.5)); px(x + 2, t + 2, 2, 5, INK); px(x, t + 2, 2, 2, '#ffffff'); px(x + 4, 38, 1, 2, '#ffffff'); px(x + 1, 40, 4, 1, mix(ch.eye, .4)); px(x, 41, 6, 1, mix(ch.eye, -.4));
    if (mood === 'focus') { for (let q = 0; q < 10; q++) px(x - 2 + q, 34 - Math.round((i ? q : 9 - q) / 4), 1, 2, INK); } else { px(x, 29, 6, 1, INK); px(x - 1, 30, 8, 2, INK); px(x - 2, 31, 1, 3, INK); px(x + 7, 31, 1, 3, INK); }
  });
  if (ch.paint) { px(n === 3 ? 15 : 16, 42, 6, n === 1 ? 1.5 : n, '#3c4a2a'); px(n === 3 ? 39 : 38, 42, 6, n === 1 ? 1.5 : n, '#3c4a2a'); }
  if (ch.nomouth) return;
  if (calm) mood = 'normal';
  const my = 42; if (!ch.led && !ch.paint && n < 3) { px(14, 42, 4, n === 1 ? 2 : 2, mix(ch.skin, 0) === '#5a8fb8' ? '#e8a0a8' : '#ee8a7c'); px(42, 42, 4, 2, mix(ch.skin, 0) === '#5a8fb8' ? '#e8a0a8' : '#ee8a7c'); }
  const mc = ch.led ? ink : INK;
  if (mood === 'happy' || mood === 'music') { px(24, my, 12, n === 3 ? 3 : 2, ch.led ? ink : n < 3 && !ch.led ? '#ffffff' : INK); px(26 - (n === 3 ? -1 : 0), my + (n === 3 ? 3 : 2), n === 3 ? 6 : 8, n === 3 ? 0 : 2, ch.led ? ink : '#a82838'); return; }
  if (mood === 'surprised') return px(n === 3 ? 27 : 28, my, n === 3 ? 6 : 4, n === 3 ? 3 : 4, mc);
  if (mood === 'focus' || mood === 'sleep') return px(n === 3 ? 27 : 28, my + (n === 3 ? 0 : 2), n === 3 ? 6 : 4, n === 1 ? 1 : n, mc);
  if (ch.grin || ch.teeth) { px(24, my, 12, n === 3 ? 3 : 4, '#ffffff'); if (n < 3) { px(22, my, 2, 2, mc); px(36, my, 2, 2, mc); if (ch.teeth) for (let q = 0; q < 3; q++) px(26 + q * 4, my + (n === 1 ? 1 : 0), n === 1 ? 1 : 2, n === 1 ? 3 : 2, mc); else px(24, my + 2, 12, n === 1 ? 1 : 0, mc); } return; }
  if (n === 3) return px(27, my, 6, 3, mc);
  px(26, my, 2, n, mc); px(28, my + 2 - (n === 1 ? 1 : 0), 4, n, mc); px(32, my, 2, n, mc);
}

/* ---- arms: 'rest' = hands at the sides, 'none' = the room draws the hands on a prop, 'up' = right arm up, 'cheer' = both up ---- */
function hands(k, ch, arms) {
  const rest = () => k.E(12.5, 62, 4, 4, ch.hand), up = () => { k.L([[18, 54], [5, 45]], 5, ch.sleeve); k.E(3, 42, 4, 4, ch.hand); };
  const other = f => { k.g.save(); k.g.translate(60, 0); k.g.scale(-1, 1); f(); k.g.restore(); };
  if (arms === 'none') return;
  if (arms === 'cheer') up(); else rest();
  if (arms === 'rest') other(rest); else if (arms !== 'left') other(up);
  if (ch.front) ch.front(k);
}

/* ---- one picture. The canvas covers x -24..84 and y -24..84 of the box, at 1 (pixel looks) or 2 (smooth looks) pixels per unit. ---- */
const OFF = 24, SZ = 108;
function make(id, look, mood, arms) {
  const ch = C[id], out = document.createElement('canvas'), hi = look >= 64;
  out.width = out.height = SZ * (hi ? 2 : 1);
  const o = out.getContext('2d');
  if (hi) { o.setTransform(2, 0, 0, 2, OFF * 2, OFF * 2); const k = kit(o, look); ch.draw(k); faceHi(o, ch, mood, look); hands(k, ch, arms); return out; }
  // Pixel looks: draw it larger, then give each cell (3, 2 or 1 units) the color that fills most of it.
  const n = look === 8 ? 3 : look === 16 ? 2 : 1, Q = n === 1 ? 3 : 2, W = SZ * Q, N = SZ / n, step = n * Q;
  const cv = document.createElement('canvas'); cv.width = cv.height = W;
  const g = cv.getContext('2d'); g.setTransform(Q, 0, 0, Q, OFF * Q, OFF * Q);
  const k = kit(g, look); ch.draw(k); if (n === 1) faceHi(g, ch, mood, 64); hands(k, ch, arms);
  const im = g.getImageData(0, 0, W, W), d = im.data, cell = new Array(N * N).fill(''), vals = new Int32Array(step * step);
  for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
    let solid = 0;
    for (let y = 0; y < step; y++) for (let x = 0; x < step; x++) { const i = ((r * step + y) * W + q * step + x) * 4; if (d[i + 3] >= 128) vals[solid++] = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; }
    if (solid * 2 < step * step) continue;
    let best = 0, bn = 0;
    for (let a = 0; a < solid && bn <= solid - a; a++) { let m = 0; for (let b = a; b < solid; b++) if (vals[b] === vals[a]) m++; if (m > bn) { bn = m; best = vals[a]; } }
    cell[r * N + q] = '#' + best.toString(16).padStart(6, '0');
  }
  freeBuffer(d.buffer); cv.width = cv.height = 0;
  const px = (x, y, w, h, col) => { if (w > 0 && h > 0) { o.fillStyle = col; o.fillRect(Math.round(x) + OFF, Math.round(y) + OFF, Math.ceil(w), Math.ceil(h)); } };
  const at = (r, q) => (r >= 0 && q >= 0 && r < N && q < N ? cell[r * N + q] : '');
  for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
    const v = at(r, q), x = q * n - OFF, y = r * n - OFF;
    if (v) px(x, y, n, n, v);
    else if (y < 72) { const e = at(r - 1, q) || at(r + 1, q) || at(r, q - 1) || at(r, q + 1); if (e) px(x, y, n, n, look === 8 ? '#000000' : mix(e, -.72)); }   // outline around the whole figure
  }
  if (n > 1) facePx(px, ch, mood, n);
  return out;
}
// The pictures of the avatar in use, at most 24 (moods x arms). A new avatar or look starts again.
let keep = {}, keepFor = '', count = 0;
export const AV = C;
export const avMood = m => ({ ready: 'normal', thinking: 'normal', curious: 'surprised', music: 'happy' }[m] || (['happy', 'surprised', 'focus', 'sleep', 'calm'].includes(m) ? m : 'normal'));
export function drawAv(c, id, x, y, look, mood, arms, once) {
  let cv;
  if (once) cv = make(id, look, mood, arms);
  else {
    if (keepFor !== id + look || count >= 24) { keep = {}; count = 0; keepFor = id + look; }
    const key = mood + arms; cv = keep[key]; if (!cv) { cv = keep[key] = make(id, look, mood, arms); count++; }
  }
  c.drawImage(cv, Math.round(x) - OFF, Math.round(y) - OFF, SZ, SZ);
}
