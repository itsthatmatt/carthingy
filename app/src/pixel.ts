// @ts-nocheck
// Same code as mockup/pixel.js (keep the two in sync).
const root: any = {};
/* 16-bit UI helpers shared by the mockup and the app.
   - PixelUI.text(canvas, text, opts): any text as shaded pixel letters with outline and drop shadow
   - PixelUI.icon(canvas, name, scale): small pixel icons (tabs, weather, apps)
   - PixelUI.art(canvas, seed, img?): pixelated album art (real cover or generated) */
(function (root) {
  const RAMPS = {
    //       outline     dark       base       light      top
    white:  ['#0b0d16', '#8e93ad', '#d9dcea', '#f2efe6', '#ffffff'],
    orange: ['#2a0e03', '#a83f0e', '#ff6a1f', '#ff9a5c', '#ffd0ad'],
    teal:   ['#04201d', '#1a7a6e', '#35c2b0', '#6fdccd', '#c8f5ef'],
    dim:    ['#0b0d16', '#4b4f66', '#7b809c', '#9da2bd', '#c3c7dc'],
    gold:   ['#2a1c00', '#a87a00', '#ffd23f', '#ffe27a', '#fff6cf'],
  };
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d', { willReadFrequently: true });

  // Draw text at low resolution, keep the pixels as a 1-bit mask, then shade it like a 16-bit HUD.
  function text16(cv, str, o = {}) {
    const px = o.px || 16, scale = o.scale || 1, ramp = RAMPS[o.ramp || 'white'] || o.ramp;
    const font = `${o.weight || 400} ${px}px ${o.family || '"Pixelify Sans", monospace'}`;
    mctx.font = font;
    const w = Math.ceil(mctx.measureText(str).width) + 4, h = Math.ceil(px * 1.25) + 4;
    mask.width = w; mask.height = h;
    mctx.font = font; mctx.textBaseline = 'top'; mctx.fillStyle = '#fff';
    mctx.clearRect(0, 0, w, h); mctx.fillText(str, 2, 2);
    const d = mctx.getImageData(0, 0, w, h).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 120;
    return shade(cv, on, w, h, scale, ramp, o.shadow !== false);
  }



  function shade(cv, on, w, h, scale, ramp, shadow) {
    let top = h, bot = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) { top = Math.min(top, y); bot = Math.max(bot, y); }
    const sh = shadow ? 1 : 0;
    cv.width = (w + sh) * scale; cv.height = (h + sh) * scale;
    cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
    const P = (x, y, col) => { c.fillStyle = col; c.fillRect(x * scale, y * scale, scale, scale); };
    const edge = (x, y) => !on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || on(x - 1, y - 1) || on(x + 1, y + 1) || on(x - 1, y + 1) || on(x + 1, y - 1));
    if (sh) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y) || edge(x, y)) P(x + 1, y + 1, 'rgba(0,0,0,.55)');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (on(x, y)) {
        const t = (y - top) / Math.max(1, bot - top);
        let k = t < 0.18 ? 4 : t < 0.45 ? 3 : t < 0.8 ? 2 : 1;
        if (!on(x, y - 1)) k = Math.min(4, k + 1);            // light on top edges
        if (!on(x, y + 1) && k > 1) k -= 1;                    // shade on bottom edges
        P(x, y, ramp[k]);
      } else if (edge(x, y)) P(x, y, ramp[0]);
    }
    return cv;
  }

  // Hand-made 8x12 digits (the clearest at this size), shaded the same way as text().
  const DIG = {
    '0': ['.######.', '########', '##....##', '##....##', '##...###', '##..####', '####..##', '###...##', '##....##', '##....##', '########', '.######.'],
    '1': ['...##...', '..###...', '.####...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '.######.', '.######.'],
    '2': ['.######.', '########', '##....##', '......##', '.....###', '...####.', '.####...', '###.....', '##......', '##......', '########', '########'],
    '3': ['.######.', '########', '##....##', '......##', '......##', '..#####.', '..######', '......##', '......##', '##....##', '########', '.######.'],
    '4': ['....###.', '...####.', '..##.##.', '.##..##.', '##...##.', '##...##.', '########', '########', '.....##.', '.....##.', '.....##.', '.....##.'],
    '5': ['########', '########', '##......', '##......', '#######.', '########', '......##', '......##', '......##', '##....##', '########', '.######.'],
    '6': ['.######.', '########', '##....##', '##......', '##......', '#######.', '########', '##....##', '##....##', '##....##', '########', '.######.'],
    '7': ['########', '########', '......##', '.....##.', '....##..', '...##...', '...##...', '..##....', '..##....', '..##....', '..##....', '..##....'],
    '8': ['.######.', '########', '##....##', '##....##', '##....##', '.######.', '########', '##....##', '##....##', '##....##', '########', '.######.'],
    '9': ['.######.', '########', '##....##', '##....##', '##....##', '########', '.#######', '......##', '......##', '##....##', '########', '.######.'],
    ':': ['..', '..', '..', '##', '##', '..', '..', '##', '##', '..', '..', '..'],
    ' ': ['...', '...', '...', '...', '...', '...', '...', '...', '...', '...', '...', '...'],
  };
  function digits(cv, str, o = {}) {
    const scale = o.scale || 4, ramp = RAMPS[o.ramp || 'white'] || o.ramp;
    const glyphs = [...str].map(ch => DIG[ch] || DIG[' ']);
    const w = glyphs.reduce((a, g) => a + g[0].length + 1, 0) + 3, h = 12 + 4;
    const bits = new Uint8Array(w * h);
    let x0 = 2;
    glyphs.forEach(g => { g.forEach((row, y) => [...row].forEach((b, x) => { if (b === '#') bits[(y + 2) * w + x0 + x] = 1; })); x0 += g[0].length + 1; });
    return shade(cv, (x, y) => x >= 0 && y >= 0 && x < w && y < h && bits[y * w + x] === 1, w, h, scale, ramp, o.shadow !== false);
  }

  // 16x16 icons with 16-bit shading. Each icon is a few layers; each layer is a shape drawn on a
  // 16x16 mask, then lit from the top-left with a 6-tone ramp, and the whole icon gets a dark outline.
  const IR = {
    orange: ['#2a0e03', '#a83f0e', '#e2551a', '#ff6a1f', '#ff9a5c', '#ffd0ad'],
    cream:  ['#2a1f12', '#9c8a66', '#c9b88f', '#e2d9c0', '#f2ecd9', '#ffffff'],
    wood:   ['#1e0f06', '#5a3418', '#7a4a26', '#9a6236', '#c08a52', '#e0b07a'],
    sky:    ['#0a1830', '#2c5a8c', '#3a6ea5', '#5e93c9', '#9cc3ea', '#d4e8fa'],
    gold:   ['#2a1c00', '#a87a00', '#d9a400', '#ffd23f', '#ffe27a', '#fff6cf'],
    teal:   ['#04201d', '#1a7a6e', '#27a091', '#35c2b0', '#6fdccd', '#c8f5ef'],
    cloud:  ['#0b0d16', '#7b809c', '#9da2bd', '#c3c7dc', '#e4e6f0', '#ffffff'],
    dark:   ['#0b0d16', '#2c2f44', '#3a3e57', '#4b4f66', '#6e7494', '#9da2bd'],
    slate:  ['#0b0d16', '#3a4658', '#4a5970', '#5d6f8a', '#8193ad', '#b4c3d8'],
    lcd:    ['#0f380f', '#306230', '#5f8a14', '#8bac0f', '#9bbc0f', '#c4dc5a'],
    moon:   ['#1a1d2e', '#8e93ad', '#c3c7dc', '#e8e6da', '#f6f3e6', '#ffffff'],
    rain:   ['#0a1830', '#3a6ea5', '#5e93c9', '#7fb2e5', '#b5d6f5', '#e6f2ff'],
    ink:    ['#0b0d16', '#0b0d16', '#141724', '#1d2133', '#2a2f44', '#3a3e57'],
  };
  const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const poly = (c, pts) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); };
  const cloudShape = (c, dy = 0) => { circle(c, 5.5, 8.5 + dy, 3.2); circle(c, 9, 6.5 + dy, 4); circle(c, 12, 9 + dy, 2.8); c.fillRect(3, 8.5 + dy, 10.5, 3.3); };
  const ICONS = {
    home: [['orange', c => poly(c, [8, 1, 15.5, 8, 0.5, 8])], ['cream', c => c.fillRect(2.5, 7.5, 11, 7)],
           ['wood', c => c.fillRect(6.5, 9.5, 3.2, 5)], ['sky', c => c.fillRect(10.5, 9.5, 2.2, 2.2)], ['wood', c => c.fillRect(11.5, 2, 2, 4)]],
    focus: [['wood', c => { c.fillRect(2.5, 0.5, 11, 2.2); c.fillRect(2.5, 13.3, 11, 2.2); }],
            ['sky', c => { poly(c, [3.8, 2.6, 12.2, 2.6, 8.8, 8, 12.2, 13.4, 3.8, 13.4, 7.2, 8]); }],
            ['gold', c => { poly(c, [5.5, 4.5, 10.5, 4.5, 8, 7.5]); poly(c, [8, 9.5, 11.2, 13.3, 4.8, 13.3]); }]],
    alerts: [['gold', c => { c.beginPath(); c.moveTo(3, 12.5); c.quadraticCurveTo(4.2, 11, 4.2, 7.5); c.quadraticCurveTo(4.5, 2.6, 8, 2.6); c.quadraticCurveTo(11.5, 2.6, 11.8, 7.5); c.quadraticCurveTo(11.8, 11, 13, 12.5); c.closePath(); c.fill(); circle(c, 8, 1.8, 1.2); }],
             ['wood', c => circle(c, 8, 14, 1.6)], ['orange', c => { c.fillRect(2.5, 11.8, 11, 1.6); }]],
    music: [['teal', c => { c.fillRect(5, 2.5, 1.8, 10); c.fillRect(12, 1, 1.8, 10); poly(c, [5, 2.5, 13.8, 0.5, 13.8, 3.4, 5, 5.4]); }],
            ['teal', c => { c.save(); c.translate(4, 12.8); c.rotate(-0.4); c.beginPath(); c.ellipse(0, 0, 2.7, 2, 0, 0, Math.PI * 2); c.fill(); c.restore();
                            c.save(); c.translate(11, 11.3); c.rotate(-0.4); c.beginPath(); c.ellipse(0, 0, 2.7, 2, 0, 0, Math.PI * 2); c.fill(); c.restore(); }]],
    sun: [['gold', c => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; poly(c, [8 + Math.cos(a - 0.22) * 5, 8 + Math.sin(a - 0.22) * 5, 8 + Math.cos(a) * 7.8, 8 + Math.sin(a) * 7.8, 8 + Math.cos(a + 0.22) * 5, 8 + Math.sin(a + 0.22) * 5]); } }],
          ['orange', c => circle(c, 8, 8, 4.6)], ['gold', c => circle(c, 8, 8, 3.4)]],
    moon: [['moon', c => { circle(c, 8, 8, 6.5); c.globalCompositeOperation = 'destination-out'; circle(c, 11, 5.5, 5.5); c.globalCompositeOperation = 'source-over'; }],
           ['gold', c => { c.fillRect(12, 10, 1, 1); c.fillRect(13.5, 13, 1, 1); }]],
    cloud: [['cloud', c => cloudShape(c, 1)]],
    rain: [['dark', c => cloudShape(c, -1.5)], ['rain', c => { for (const [x, y] of [[4, 12], [8, 13], [12, 12], [6, 15], [10, 15.5]]) poly(c, [x, y - 2, x + 1.2, y, x - 1.2, y]); }]],
    snow: [['cloud', c => cloudShape(c, -1.5)], ['moon', c => { for (const [x, y] of [[4, 12.5], [8, 14], [12, 12.5], [6, 15.5], [10.5, 15.5]]) { c.fillRect(x - 1, y - 0.4, 2.2, 1); c.fillRect(x - 0.4, y - 1, 1, 2.2); } }]],
    storm: [['dark', c => cloudShape(c, -1.5)], ['gold', c => poly(c, [9, 8.5, 6, 12.5, 8, 12.5, 6.5, 16, 11, 11.3, 8.8, 11.3, 10.5, 8.5])]],
    fog: [['cloud', c => { c.fillRect(1, 3, 10, 2); c.fillRect(5, 7, 10, 2); c.fillRect(1, 11, 11, 2); c.fillRect(6, 14, 8, 1.6); }]],
    prev:  [['cream', c => { c.fillRect(2.5, 3, 2.2, 10); poly(c, [13.5, 3, 13.5, 13, 5.2, 8]); }]],
    next:  [['cream', c => { c.fillRect(11.3, 3, 2.2, 10); poly(c, [2.5, 3, 2.5, 13, 10.8, 8]); }]],
    play:  [['cream', c => poly(c, [4, 2.5, 4, 13.5, 13.5, 8])]],
    pause: [['cream', c => { c.fillRect(3.5, 3, 3.2, 10); c.fillRect(9.3, 3, 3.2, 10); }]],
    bot: [['slate', c => { c.beginPath(); c.roundRect(2.5, 1, 11, 14, 2); c.fill(); }], ['slate', c => { c.fillRect(0.5, 5, 2, 4); c.fillRect(13.5, 5, 2, 4); }],
          ['lcd', c => c.fillRect(4, 2.6, 8, 6.4)], ['ink', c => { c.fillRect(5.5, 4.4, 1, 2); c.fillRect(9.5, 4.4, 1, 2); c.fillRect(6.5, 7.2, 3, 0.9); }],
          ['ink', c => { c.fillRect(4, 11, 3.2, 1); c.fillRect(5.1, 10, 1, 3.2); }], ['gold', c => circle(c, 11, 12, 1.1)]],
  };
  const imask = document.createElement('canvas'); imask.width = imask.height = 16;
  const ictx = imask.getContext('2d', { willReadFrequently: true });
  function icon16(cv, name, scale = 2) {
    const def = ICONS[name]; if (!def) { cv.width = cv.width; return cv; }
    const N = 16, owner = new Int8Array(N * N).fill(-1);
    const masks = def.map(([, draw], li) => {
      ictx.clearRect(0, 0, N, N); ictx.fillStyle = '#fff'; draw(ictx);
      const d = ictx.getImageData(0, 0, N, N).data, m = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] > 110) { m[i] = 1; owner[i] = li; }
      return m;
    });
    const any = (x, y) => x >= 0 && y >= 0 && x < N && y < N && owner[y * N + x] >= 0;
    cv.width = (N + 2) * scale; cv.height = (N + 2) * scale;
    cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
    const P = (x, y, col) => { c.fillStyle = col; c.fillRect((x + 1) * scale, (y + 1) * scale, scale, scale); };
    const edge = (x, y) => !any(x, y) && [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].some(([dx, dy]) => any(x + dx, y + dy));
    for (let y = -1; y <= N; y++) for (let x = -1; x <= N; x++) if (any(x, y) || edge(x, y)) P(x + 1, y + 1, 'rgba(0,0,0,.45)');   // drop shadow
    for (let y = -1; y <= N; y++) for (let x = -1; x <= N; x++) {
      if (!any(x, y)) { if (edge(x, y)) P(x, y, '#0b0d16'); continue; }
      const li = owner[y * N + x], ramp = IR[def[li][0]], mine = (xx, yy) => xx >= 0 && yy >= 0 && xx < N && yy < N && owner[yy * N + xx] === li;
      let k = 3;
      const litT = !mine(x, y - 1), litL = !mine(x - 1, y), shB = !mine(x, y + 1), shR = !mine(x + 1, y);
      if (litT && litL) k = 5; else if (litT || litL) k = 4;
      if (shB && shR) k = 1; else if (shB || shR) k = Math.min(k, 2);
      if (k === 3 && (x + y) % 2 === 0 && !mine(x + 1, y + 1)) k = 2;                 // dithered soft shade
      if (li > 0 && owner[y * N + x] !== owner[(y - 1) * N + x] && y > 0 && any(x, y - 1)) k = Math.max(1, k - 1); // shadow under a layer
      P(x, y, ramp[k]);
    }
    return cv;
  }

  // Album art: a real cover is pixelated to 32x32; without one, a dithered pixel sunset is made from the title.
  function art16(cv, seed = '', img = null, N = 32, s = 3, q = 32) {
    cv.width = N * s; cv.height = N * s;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    if (img) {
      const t = document.createElement('canvas'); t.width = N; t.height = N;
      const tc = t.getContext('2d'), side = Math.min(img.width, img.height) * (img.width > img.height * 1.2 ? 0.75 : 1);
      tc.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, N, N);   // center square
      const d = tc.getImageData(0, 0, N, N).data;
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, Math.round(d[i + k] / q) * q);   // fewer colors
      tc.putImageData(new ImageData(d, N, N), 0, 0);
      c.drawImage(t, 0, 0, N * s, N * s);
      return cv;
    }
    let hsh = 0; for (const ch of seed) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    const pals = [['#2e1650', '#7048b0', '#ff6a1f', '#ffd23f'], ['#062824', '#1f8a7d', '#6fdccd', '#ffe27a'], ['#13284d', '#3a6ea5', '#e0383e', '#ffb0b2']];
    const p = pals[hsh % pals.length];
    const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = y / N * 3; const i = Math.floor(t), f = (t - i) * 16;
      c.fillStyle = B[y & 3][x & 3] < f ? p[Math.min(3, i + 1)] : p[i]; c.fillRect(x * s, y * s, s, s);
    }
    c.fillStyle = '#ffe27a'; for (let y = -5; y <= 5; y++) { const w = Math.round(Math.sqrt(25 - y * y)); c.fillRect((16 - w) * s, (14 + y) * s, (2 * w) * s, s); }
    c.fillStyle = p[0]; for (let x = 0; x < N; x++) { const hh = 6 + ((x * 7 + hsh) % 5); c.fillRect(x * s, (N - hh) * s, s, hh * s); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, (N - 1) * s, N * s, s); c.fillRect((N - 1) * s, 0, s, N * s);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, N * s, s); c.fillRect(0, 0, s, N * s);
    return cv;
  }


  /* ---------- 8 / 16 / 32-bit looks ---------- */
  // MODE is the look the user picked (8, 16, 32, 64 or 4096 = HD). BITS is the pixel set the UI parts use.
  let BITS = 16, MODE = 16;
  const setBits = b => { MODE = b; BITS = b === 8 ? 8 : b >= 32 ? 32 : 16; };
  const HDFONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  // Scale2x (EPX): doubles pixel art with smooth diagonals. Used for the 32-bit look.
  function epx(src, w, h) {
    const out = new Uint32Array(w * h * 4), W2 = w * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P0 = src[y * w + x], A = y > 0 ? src[(y - 1) * w + x] : P0, B = x < w - 1 ? src[y * w + x + 1] : P0,
        C = x > 0 ? src[y * w + x - 1] : P0, D = y < h - 1 ? src[(y + 1) * w + x] : P0;
      const o = y * 2 * W2 + x * 2;
      out[o] = C === A && C !== D && A !== B ? A : P0; out[o + 1] = A === B && A !== C && B !== D ? B : P0;
      out[o + W2] = D === C && D !== B && C !== A ? C : P0; out[o + W2 + 1] = B === D && B !== A && D !== C ? D : P0;
    }
    return out;
  }
  const put = (cv, u32, w, h, cssW, cssH) => {
    cv.width = w; cv.height = h; cv.style.width = (cssW || w) + 'px'; cv.style.height = (cssH || h) + 'px';
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(u32.buffer), w, h), 0, 0);
  };
  const tmp = document.createElement('canvas');
  const grab = cv => { const c = cv.getContext('2d', { willReadFrequently: true }); return new Uint32Array(c.getImageData(0, 0, cv.width, cv.height).data.buffer); };

  // 8-bit: blocky font, one flat color and a black outline, no shading
  function text8(cv, str, o = {}) {
    const scale = Math.max(2, Math.round((o.px || 16) / 20)), ramp = RAMPS[o.ramp || 'white'] || o.ramp, px = 8;
    const font = `400 ${px}px Silkscreen, monospace`;
    mctx.font = font;
    const w = Math.ceil(mctx.measureText(str.toUpperCase()).width) + 4, h = px + 6;
    mask.width = w; mask.height = h; mctx.font = font; mctx.textBaseline = 'top'; mctx.fillStyle = '#fff';
    mctx.clearRect(0, 0, w, h); mctx.fillText(str.toUpperCase(), 2, 2);
    const d = mctx.getImageData(0, 0, w, h).data, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 140;
    cv.width = w * scale; cv.height = h * scale; cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = !on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1));
      if (on(x, y) || edge) { c.fillStyle = on(x, y) ? ramp[3] : '#000000'; c.fillRect(x * scale, y * scale, scale, scale); }
    }
    return cv;
  }
  // 32-bit: smooth letters with a gradient, a thin dark edge and a soft glow
  function text32(cv, str, o = {}) {
    const px = Math.round((o.px || 16) * (o.family && o.family.includes('VT323') ? 1 : 0.95)), ramp = RAMPS[o.ramp || 'white'] || o.ramp;
    const font = MODE === 4096 ? `600 ${px}px ${HDFONT}` : `${o.weight || 500} ${px}px ${o.family || '"Pixelify Sans", sans-serif'}`;
    mctx.font = font;
    const w = Math.ceil(mctx.measureText(str).width) + 10, h = Math.ceil(px * 1.2) + 8;
    cv.width = w; cv.height = h; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const c = cv.getContext('2d'); c.clearRect(0, 0, w, h); c.font = font; c.textBaseline = 'top';
    const g = c.createLinearGradient(0, 4, 0, h - 4); g.addColorStop(0, ramp[4]); g.addColorStop(0.45, ramp[3]); g.addColorStop(1, ramp[1]);
    c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
    c.lineWidth = Math.max(1.5, px / 28); c.strokeStyle = ramp[0]; c.lineJoin = 'round'; c.strokeText(str, 5, 4);
    c.shadowColor = 'transparent'; c.fillStyle = g; c.fillText(str, 5, 4);
    return cv;
  }
  function text(cv, str, o = {}) { return BITS === 8 ? text8(cv, str, o) : BITS === 32 ? text32(cv, str, o) : text16(cv, str, o); }

  // 64-bit and HD: the same icon shapes drawn smooth at full size, with soft light, an outline and a shadow.
  function iconHi(cv, name, scale) {
    const def = ICONS[name]; if (!def) { cv.width = cv.width; return cv; }
    const k = 2, S = 16 * scale; cv.width = cv.height = S * k; cv.style.width = cv.style.height = S + 'px'; cv.style.imageRendering = 'auto';
    const c = cv.getContext('2d'); c.setTransform(scale * k, 0, 0, scale * k, 0, 0); c.clearRect(0, 0, 16, 16);
    const drawAll = (fillFor) => def.forEach(([rk, draw], i) => { c.fillStyle = fillFor(IR[rk] || IR.ink, i); draw(c); });
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 1.4 * scale; c.shadowOffsetY = 0.6;          // outline + drop shadow
    drawAll(() => '#0b0d16'); c.restore();
    drawAll((r) => { const g = c.createLinearGradient(2, 1, 12, 15); if (MODE === 64) { g.addColorStop(0, r[5]); g.addColorStop(0.5, r[3]); g.addColorStop(1, r[1]); } else { g.addColorStop(0, r[4]); g.addColorStop(0.45, r[3]); g.addColorStop(1, r[2]); } return g; });
    c.globalCompositeOperation = 'source-atop'; const gl = c.createLinearGradient(0, 0, 0, 8); gl.addColorStop(0, `rgba(255,255,255,${MODE === 64 ? .35 : .22})`); gl.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(0, 0, 16, 8);
    c.globalCompositeOperation = 'source-over';
    return cv;
  }
  function icon(cv, name, scale = 2) {
    if (MODE >= 64) return iconHi(cv, name, scale);
    if (BITS === 16) return icon16(cv, name, scale);
    icon16(tmp, name, 1);
    const w = tmp.width, h = tmp.height, src = grab(tmp);
    if (MODE >= 64) { put(cv, epx(epx(src, w, h), w * 2, h * 2), w * 4, h * 4, w * scale, h * scale); cv.style.imageRendering = 'auto'; return cv; }
    if (BITS === 32) { put(cv, epx(src, w, h), w * 2, h * 2, w * scale, h * scale); return cv; }
    // 8-bit: half the pixels, 3 tones per color, black outline
    const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), out = new Uint32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const v = src[Math.min(h - 1, y * 2 + 1) * w + Math.min(w - 1, x * 2)] || src[y * 2 * w + x * 2];
      const a = v >>> 24; if (a < 128) continue;
      const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, q = k => k < 60 ? 0 : k < 150 ? 128 : k < 220 ? 200 : 252;
      out[y * w2 + x] = (255 << 24 | q(b) << 16 | q(g) << 8 | q(r)) >>> 0;
    }
    put(cv, out, w2, h2, w * scale, h * scale); cv.style.imageRendering = 'pixelated';
    return cv;
  }

  function art(cv, seed = '', img = null) {
    if (BITS === 16) return art16(cv, seed, img);
    if (BITS === 8) {
      art16(cv, seed, img);
      tmp.width = tmp.height = 16; const t = tmp.getContext('2d', { willReadFrequently: true }); t.imageSmoothingEnabled = false; t.drawImage(cv, 0, 0, 16, 16);
      const d = t.getImageData(0, 0, 16, 16);
      for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = d.data[i + k] < 100 ? 0 : d.data[i + k] < 190 ? 136 : 252;
      t.putImageData(d, 0, 0);
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(tmp, 0, 0, cv.width, cv.height); return cv;
    }
    if (img && MODE >= 64) {   // 64-bit and HD: the real picture, smooth, with a soft shine
      const c = cv.getContext('2d'), S2 = Math.min(img.width, img.height);
      cv.width = cv.height = 192; cv.style.imageRendering = 'auto'; c.imageSmoothingEnabled = true; (c as any).imageSmoothingQuality = 'high';
      c.drawImage(img, (img.width - S2) / 2, (img.height - S2) / 2, S2, S2, 0, 0, 192, 192);
      const g = c.createLinearGradient(0, 0, 192, 192); g.addColorStop(0, `rgba(255,255,255,${MODE === 64 ? .22 : .1})`); g.addColorStop(.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 192, 192); return cv; }
    if (img) {      // 32-bit era (PS1 / Saturn): 48x48 pixels with many more colors, plus a soft shine
      art16(cv, seed, img, 48, 2, 8); const c = cv.getContext('2d');
      const g = c.createLinearGradient(0, 0, 96, 96); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 96, 96); return cv; }
    if (MODE >= 64) {   // 64-bit and HD with no cover: a smooth sunset made from the song name
      let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
      const hue = h % 360, c = cv.getContext('2d'); cv.width = cv.height = 192; cv.style.imageRendering = 'auto';
      const sky = c.createLinearGradient(0, 0, 0, 192); sky.addColorStop(0, `hsl(${hue},55%,22%)`); sky.addColorStop(.55, `hsl(${(hue + 30) % 360},75%,55%)`); sky.addColorStop(1, `hsl(${(hue + 50) % 360},90%,72%)`);
      c.fillStyle = sky; c.fillRect(0, 0, 192, 192);
      const sun = c.createRadialGradient(96, 118, 4, 96, 118, 48); sun.addColorStop(0, 'rgba(255,245,210,1)'); sun.addColorStop(.45, 'rgba(255,220,150,.9)'); sun.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = sun; c.beginPath(); c.arc(96, 118, 48, 0, Math.PI * 2); c.fill();
      for (let k = 0; k < 2; k++) { c.fillStyle = `hsla(${(hue + 200) % 360},35%,${k ? 14 : 24}%,1)`; c.beginPath(); c.moveTo(0, 192);
        for (let x = 0; x <= 192; x += 8) c.lineTo(x, 136 + k * 18 + Math.sin(x / (26 - k * 6) + (h % 7) + k * 2) * (12 - k * 3));
        c.lineTo(192, 192); c.closePath(); c.fill(); }
      const g = c.createLinearGradient(0, 0, 192, 192); g.addColorStop(0, `rgba(255,255,255,${MODE === 64 ? .2 : .08})`); g.addColorStop(.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 192, 192);
      return cv; }
    art16(tmp, seed, null, 32, 1);
    put(cv, epx(epx(grab(tmp), 32, 32), 64, 64), 128, 128, 96, 96);
    if (MODE >= 64) cv.style.imageRendering = 'auto';
    return cv;
  }

  root.PixelUI = { text, digits, icon, art, RAMPS, setBits, bits: () => BITS, mode: () => MODE };
})(root);

export const PixelUI = root.PixelUI as {
  text: (cv: HTMLCanvasElement, s: string, o?: any) => HTMLCanvasElement;
  digits: (cv: HTMLCanvasElement, s: string, o?: any) => HTMLCanvasElement;
  icon: (cv: HTMLCanvasElement, name: string, scale?: number) => HTMLCanvasElement;
  art: (cv: HTMLCanvasElement, seed: string, img?: HTMLImageElement) => HTMLCanvasElement;
  setBits: (b: number) => void;
};
