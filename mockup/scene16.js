/* Thingy 16-bit scene.
   Draws at 400x240 "game pixels" and scales 2x to the 800x480 screen.
   Uses color ramps (6 tones per material), selective outlines and dithering.
   API: ThingyScene.draw(ctx800x480, state, tick, APPS) */
(function (root) {
  const LW = 400, LH = 240, DESK = 165;          // low-res size, desk top line
  const lo = document.createElement('canvas'); lo.width = LW; lo.height = LH;
  let c = lo.getContext('2d', { willReadFrequently: true });
  let S, T = 0, APPS;
  const S0 = () => S;

  /* ---------- color ramps: [outline, darkest, dark, base, light, lightest] ---------- */
  const RAMP = {
    slate:  ['#0b0f15', '#1b222d', '#2a3341', '#3d4a5c', '#55667e', '#7489a6'],
    wood:   ['#1d1009', '#4a2f20', '#6b4630', '#8a5a3b', '#b07a4f', '#d39a68'],
    yellow: ['#3d2b00', '#8a6a00', '#c79a12', '#ffd23f', '#ffe27a', '#fff3c4'],
    orange: ['#3a1405', '#7a2a0a', '#c45216', '#ff6a1f', '#ff9a5c', '#ffc9a3'],
    teal:   ['#062824', '#0f4f48', '#1f8a7d', '#35c2b0', '#6fdccd', '#b5f0e8'],
    blue:   ['#08142a', '#13284d', '#22457a', '#3a6ea5', '#5e93c9', '#9cc3ea'],
    cream:  ['#2c2820', '#6b6352', '#b3a98f', '#e2d9c0', '#f2efe6', '#ffffff'],
    gray:   ['#0c0c10', '#2a2a33', '#4b4b5c', '#6c6c7c', '#9a9aa8', '#c9c9d4'],
    green:  ['#06200b', '#14451c', '#1f6e2e', '#2f9e44', '#5cc46a', '#9be3a2'],
    red:    ['#2a0505', '#6b0f12', '#a81d22', '#e0383e', '#ff6b6f', '#ffb0b2'],
    ink:    ['#000000', '#0d0d10', '#16161b', '#1f1f26', '#2c2c36', '#3d3d4a'],
    purple: ['#160a26', '#2e1650', '#4a2a7a', '#7048b0', '#9a78d6', '#c8b4f0'],
  };
  const LCD = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f', '#b4cf2a', '#d0e65a'];

  /* ---------- low-res drawing helpers ---------- */
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const P = (x, y, col) => R(x, y, 1, 1, col);
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  // vertical gradient between two colors with ordered dithering (classic 16-bit sky / wall)
  function ditherV(x, y, w, h, colA, colB, steps = 4) {
    for (let i = 0; i < h; i++) {
      const t = i / Math.max(1, h - 1) * 16;
      for (let j = 0; j < w; j++) P(x + j, y + i, BAYER[(y + i) & 3][(x + j) & 3] < t ? colB : colA);
    }
  }
  function ditherV2(x, y, w, h, cols) {          // multi-band gradient, dithered between bands
    const band = h / (cols.length - 1);
    for (let k = 0; k < cols.length - 1; k++) ditherV(x, Math.round(y + k * band), w, Math.round(band) + 1, cols[k], cols[k + 1]);
  }
  // rounded, shaded box with a selective outline (darkest tone of its own ramp)
  function sbox(x, y, w, h, ramp, o = {}) {
    const r = o.r ?? 1;
    const inset = (i, hh, rr) => Math.max(0, rr - Math.min(i, hh - 1 - i));
    if (o.outline !== false) for (let i = 0; i < h + 2; i++) { const s = inset(i, h + 2, r + 1); R(x - 1 + s, y - 1 + i, w + 2 - 2 * s, 1, ramp[0]); }
    for (let i = 0; i < h; i++) {
      const s = inset(i, h, r), yy = y + i;
      const base = i === 0 ? ramp[o.shine ? 5 : 4] : i === h - 1 ? ramp[1] : (i >= h - 3 && h > 8) ? ramp[2] : ramp[3];
      R(x + s, yy, w - 2 * s, 1, base);
      if (i > 0 && i < h - 1) { P(x + s, yy, ramp[4]); P(x + w - 1 - s, yy, ramp[2]); if (w > 10 && o.shine !== false) P(x + s + 1, yy, i < h / 2 ? ramp[4] : ramp[3]); }
    }
  }
  // shaded disc / ellipse, light from the top-left
  function sball(cx, cy, rx, ry, ramp, o = {}) {
    for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d <= 1) {
        const l = (-x / rx * 0.6 - y / ry * 0.8);
        const k = l > 0.55 ? 5 : l > 0.15 ? 4 : l > -0.35 ? 3 : l > -0.75 ? 2 : 1;
        P(cx + x, cy + y, ramp[k]);
      } else if (o.outline !== false && (x * x) / ((rx + 1) * (rx + 1)) + (y * y) / ((ry + 1) * (ry + 1)) <= 1) P(cx + x, cy + y, ramp[0]);
    }
  }
  function disc(cx, cy, r, col) { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, 2 * w + 1, 1, col); } }
  const glow = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
  // 4x5 pixel font for small "z" and "!" marks
  const GLYPH = { z: ['1111', '0001', '0010', '0100', '1111'], '!': ['1', '1', '1', '0', '1'] };
  const glyph = (ch, x, y, col, s = 1) => GLYPH[ch].forEach((row, i) => [...row].forEach((b, j) => b === '1' && R(x + j * s, y + i * s, s, s, col)));

  /* ---------- static layers, drawn once and cached ---------- */
  let bgCache = null, deskCache = null;
  function layer(fn) { const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; const save = c; const lc = cv.getContext('2d'); swap(lc); fn(); swap(save); return cv; }
  function swap(ctx) { c = ctx; }

  function drawBackground() {
    // wall: dark gradient, dithered; faint wallpaper stripes; baseboard
    ditherV2(0, 0, LW, DESK + 40, ['#101016', '#14141c', '#191922', '#1d1d28']);
    for (let x = 6; x < LW; x += 24) for (let y = 0; y < DESK; y += 2) P(x, y, (y >> 1) % 3 ? '#1a1a24' : '#16161f');
    ditherV(0, DESK + 40, LW, LH - DESK - 40, '#121218', '#0c0c10');
    R(0, 206, LW, 2, '#24242f'); R(0, 208, LW, 1, '#0a0a0e');
    // window frame + sill + curtains (glass is drawn every frame)
    const wx = 26, wy = 30, ww = 72, wh = 46;
    sbox(wx - 4, wy - 4, ww + 8, wh + 8, RAMP.gray, { r: 1 });
    R(wx - 1, wy - 1, ww + 2, wh + 2, RAMP.gray[1]);
    sbox(wx - 7, wy + wh + 4, ww + 14, 4, RAMP.cream, { r: 0 });
    R(wx - 9, wy - 9, ww + 18, 2, RAMP.ink[4]); P(wx - 10, wy - 9, RAMP.ink[5]); P(wx + ww + 9, wy - 9, RAMP.ink[5]);   // curtain rod
    [[wx - 10, 1], [wx + ww + 1, -1]].forEach(([cx, dir]) => {
      for (let i = 0; i < 9; i++) {                      // curtain with folds
        const col = [RAMP.teal[1], RAMP.teal[2], RAMP.teal[3], RAMP.teal[2]][(i + (dir > 0 ? 0 : 2)) % 4];
        R(cx + i, wy - 7, 1, wh + 16 - (i % 3), col);
      }
      R(cx, wy + wh + 9, 9, 1, RAMP.teal[0]);
    });
    drawOutlet();
    // framed picture
    sbox(124, 38, 34, 24, RAMP.wood, { r: 0 });
    ditherV(127, 41, 28, 18, '#ff9a5c', '#7048b0'); disc(147, 48, 3, '#ffe27a');
    R(127, 53, 28, 6, '#2e1650'); for (let x = 127; x < 155; x += 3) R(x, 52 - ((x * 7) % 4), 2, 4, '#2e1650');
    // shelf with brackets, books, a small plant and a speaker
    const sx = 270, sy = 72;
    sbox(sx, sy, 96, 4, RAMP.wood, { r: 0 });
    [sx + 8, sx + 84].forEach(bx => { R(bx, sy + 4, 2, 6, RAMP.wood[1]); R(bx - 2, sy + 4, 6, 1, RAMP.wood[1]); });
    let bx = sx + 4;
    [['orange', 7, 22], ['teal', 6, 18], ['cream', 8, 24], ['blue', 5, 16], ['yellow', 7, 20], ['purple', 6, 19]].forEach(([k, w, h]) => {
      sbox(bx, sy - h, w, h, RAMP[k], { r: 0 });
      R(bx + 1, sy - h + 4, w - 2, 1, RAMP[k][1]); R(bx + 1, sy - 6, w - 2, 1, RAMP[k][1]); R(bx + 2, sy - h + 7, w - 4, 3, RAMP[k][4]);
      bx += w + 2;
    });
    sbox(bx + 2, sy - 12, 4, 12, RAMP.red, { r: 0 }); P(bx + 2, sy - 12, RAMP.red[0]);   // leaning book
    sbox(sx + 64, sy - 14, 12, 14, RAMP.ink, { r: 1 }); sball(sx + 70, sy - 7, 3, 3, RAMP.gray); P(sx + 69, sy - 8, '#fff');  // speaker
    sbox(sx + 80, sy - 8, 8, 8, RAMP.orange, { r: 0 }); R(sx + 81, sy - 13, 2, 5, RAMP.green[3]); R(sx + 84, sy - 15, 2, 7, RAMP.green[4]); R(sx + 86, sy - 12, 2, 4, RAMP.green[2]);
  }

  function drawDeskLayer() {
    // desk top (5 px), apron, legs, floor shadow
    R(8, DESK - 1, 384, 1, RAMP.wood[0]);
    R(8, DESK, 384, 1, RAMP.wood[5]);
    R(8, DESK + 1, 384, 4, RAMP.wood[4]);
    for (let x = 14; x < 390; x += 37) { R(x, DESK + 2, 14 + (x % 9), 1, RAMP.wood[3]); P(x + 20, DESK + 3, RAMP.wood[3]); }
    R(8, DESK + 5, 384, 1, RAMP.wood[1]);
    R(10, DESK + 6, 380, 5, RAMP.wood[3]); R(10, DESK + 6, 380, 1, RAMP.wood[2]);
    for (let x = 24; x < 380; x += 52) R(x, DESK + 8, 22, 1, RAMP.wood[2]);
    R(10, DESK + 11, 380, 1, RAMP.wood[0]);
    [18, 374].forEach(x => { R(x - 1, DESK + 12, 10, 34, RAMP.wood[0]); R(x, DESK + 12, 8, 33, RAMP.wood[3]); R(x, DESK + 12, 2, 33, RAMP.wood[4]); R(x + 6, DESK + 12, 2, 33, RAMP.wood[2]); });
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(14, DESK + 45, 372, 3);
    drawCan();
    // books stack (left)
    const sh = (x, w) => { c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x, DESK - 1, w, 2); };
    sh(12, 36);
    sbox(14, DESK - 6, 32, 6, RAMP.teal, { r: 0 }); R(16, DESK - 4, 28, 1, RAMP.cream[4]);
    sbox(17, DESK - 11, 27, 5, RAMP.cream, { r: 0 }); R(19, DESK - 9, 23, 1, RAMP.cream[2]);
    sbox(15, DESK - 15, 29, 4, RAMP.orange, { r: 0 });
    // plant
    sh(296, 22);
    sbox(300, DESK - 12, 13, 12, RAMP.orange, { r: 0 }); sbox(298, DESK - 15, 17, 3, RAMP.orange, { r: 0 });
    R(306, DESK - 24, 1, 9, RAMP.green[1]);
    [[298, DESK - 26, 6, 3], [306, DESK - 31, 7, 3], [301, DESK - 21, 5, 2], [308, DESK - 23, 6, 3]].forEach(([x, y, w, h]) => { sball(x + w / 2, y + h / 2, w / 2, h / 2, RAMP.green); });
    // pencil cup
    sh(322, 18);
    [[326, 'yellow', 9], [330, 'red', 7], [334, 'teal', 11]].forEach(([x, k, h]) => { R(x, DESK - 14 - h, 2, h, RAMP[k][3]); R(x, DESK - 14 - h, 1, h, RAMP[k][4]); P(x, DESK - 15 - h, RAMP.cream[4]); P(x + 1, DESK - 15 - h, RAMP.cream[3]); });
    sbox(324, DESK - 14, 14, 14, RAMP.blue, { r: 0 }); for (let y = DESK - 11; y < DESK - 2; y += 3) R(326, y, 10, 1, RAMP.blue[2]);
    // desk lamp (right): base, arm, shade
    sh(352, 24);
    sbox(354, DESK - 3, 20, 3, RAMP.ink, { r: 1 });
    for (let i = 0; i < 26; i++) P(363 + Math.round(i * 0.3), DESK - 4 - i, RAMP.ink[4]);
    for (let i = 0; i < 16; i++) P(371 - i, DESK - 30 - Math.round(i * 0.3), RAMP.ink[4]);
    sbox(348, DESK - 41, 14, 8, RAMP.orange, { r: 2 });
  }

  /* ---------- window glass: weather, day/night, frost ---------- */
  function wxNow(st) {
    const S = st || S0();
    const h = new Date().getHours(), W = S.weather || {};
    const kind = S.wxTest || W.kind || 'clear';
    const day = S.dayTest !== '' && S.dayTest != null ? S.dayTest === '1' : (W.isDay ?? (h >= 7 && h < 19));
    const temp = S.tempTest !== '' && S.tempTest != null ? +S.tempTest : W.temp;
    return { kind, day, temp };
  }
  function drawGlass() {
    const x = 26, y = 30, w = 72, h = 46, { kind, day, temp } = wxNow();
    const SKY = {
      clear:  day ? ['#2f5f9a', '#4f86c4', '#8cbbe6'] : ['#070b1a', '#0f1a33', '#1c2c52'],
      cloudy: day ? ['#566a82', '#72869e', '#97a8ba'] : ['#0e1320', '#1a2233', '#242e44'],
      rain:   day ? ['#3a4450', '#4a5563', '#5f6b79'] : ['#0b0f17', '#141a24', '#1d2532'],
      storm:  day ? ['#22262f', '#2e3440', '#3b4250'] : ['#06080c', '#0b0e14', '#141924'],
      snow:   day ? ['#8090a3', '#9aa8b8', '#c1ccd8'] : ['#1c2230', '#2a3242', '#3a4458'],
      fog:    day ? ['#7f868e', '#8f969e', '#a9afb5'] : ['#20242a', '#2b2f36', '#383d45'] }[kind];
    const flash = kind === 'storm' && T % 37 < 2;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    if (flash) R(x, y, w, h, '#d8e0ff'); else ditherV2(x, y, w, h, SKY);
    // sun / moon / stars
    if (kind === 'clear' || kind === 'cloudy') {
      if (day) { glow(x + 54, y + 12, 14, 'rgba(255,226,122,.45)'); sball(x + 54, y + 12, 5, 5, RAMP.yellow, { outline: false }); }
      else { sball(x + 54, y + 11, 4, 4, RAMP.cream, { outline: false }); disc(x + 56, y + 10, 3, SKY[0]); }
    }
    if (!day && kind === 'clear') [[6, 6], [18, 14], [30, 4], [40, 18], [62, 26], [10, 22], [48, 8]].forEach(([sx, sy], i) => P(x + sx, y + sy, (T + i * 3) % 12 < 2 ? '#9cc3ea' : '#f2efe6'));
    // far hills and trees
    const hill = kind === 'snow' ? ['#c9d4e0', '#e8eef5'] : day ? ['#3b6e48', '#2f5d3a'] : ['#0d1a26', '#0a1420'];
    for (let i = 0; i < w; i++) { const hh = 8 + Math.round(Math.sin(i / 9) * 3 + Math.sin(i / 4) * 1); R(x + i, y + h - hh, 1, hh, hill[0]); }
    for (let i = 0; i < w; i++) { const hh = 4 + Math.round(Math.sin(i / 6 + 2) * 2); R(x + i, y + h - hh, 1, hh, hill[1]); }
    [[8, 9], [26, 11], [60, 8]].forEach(([tx, th]) => { const tc = kind === 'snow' ? '#f4f8fc' : day ? '#24492e' : '#060d14';
      for (let k = 0; k < th; k++) R(x + tx - Math.floor(k / 3), y + h - 6 - th + k, 1 + 2 * Math.floor(k / 3), 1, tc); });
    // small house on the hill: window lights up at night, chimney smoke when it is cool
    const hx = x + 44, hy = y + h - 15;
    const wall = kind === 'snow' ? '#b9a48a' : day ? '#a8794f' : '#3a2a20';
    R(hx, hy, 12, 8, wall); R(hx, hy, 1, 8, day ? '#c99a6a' : '#4a3628');
    for (let i = 0; i < 7; i++) R(hx - 1 + i, hy - 1 - i, 14 - 2 * i, 1, kind === 'snow' ? (i < 2 ? '#e8eef5' : '#ffffff') : (day ? '#7a2a0a' : '#2a1208'));
    R(hx + 9, hy - 8, 2, 4, day ? '#5a3a26' : '#24160e');
    R(hx + 3, hy + 3, 3, 3, day ? '#22457a' : (T % 50 < 48 ? '#ffd27a' : '#e0b060'));
    if (!day) glow(hx + 4, hy + 4, 5, 'rgba(255,210,122,.35)');
    R(hx + 7, hy + 4, 2, 4, day ? '#4a2f20' : '#1a0f08');
    if (temp != null && temp < 55) for (let k = 0; k < 7; k++) {
      const sy = hy - 10 - k * 2 - (T % 4) * 0.5, sx = hx + 10 + Math.round(Math.sin((T + k * 3) / 3) * 1.5) + Math.floor(k / 2);
      c.fillStyle = `rgba(210,215,225,${0.55 - k * 0.07})`; c.fillRect(sx, sy, 2, 2);
    }
    // heat: bigger sun and shimmer near the ground
    const hot = temp != null && temp >= 88;
    if (hot && day && (kind === 'clear' || kind === 'cloudy')) { glow(x + 54, y + 12, 22, 'rgba(255,170,60,.35)'); sball(x + 54, y + 12, 7, 7, RAMP.orange, { outline: false }); }
    if (hot && day) for (let i = 0; i < w; i += 2) { const o = Math.round(Math.sin((i + T) / 3)); c.fillStyle = 'rgba(255,240,200,.10)'; c.fillRect(x + i, y + h - 12 + o, 2, 1); }
    // clouds: puffy, lit from the top
    const nC = { clear: 1, cloudy: 3, rain: 4, storm: 4, snow: 3, fog: 0 }[kind];
    const dark = kind === 'rain' || kind === 'storm';
    const cr = dark ? (day ? ['#2a3038', '#353c47', '#46505e'] : ['#151a22', '#1d2430', '#283244']) : (day ? ['#aab9cc', '#d8e6f5', '#ffffff'] : ['#1a2440', '#25335a', '#34467a']);
    for (let i = 0; i < nC; i++) {
      const cx = x + ((T * (1 + i % 2) * 0.5 + i * 29) % (w + 40)) - 20, cy = y + 6 + (i * 7) % 16;
      [[0, 4, 7], [7, 0, 8], [15, 3, 6], [20, 5, 5]].forEach(([dx, dy, r]) => { disc(cx + dx, cy + dy + 2, r, cr[0]); disc(cx + dx, cy + dy, r, cr[1]); disc(cx + dx - 1, cy + dy - 1, r - 2, cr[2]); });
      R(cx - 6, cy + 6, 32, 4, cr[1]);
    }
    // precipitation
    if (kind === 'rain' || kind === 'storm') for (let i = 0; i < 26; i++) {
      const rx = x + (Math.floor(Math.abs(Math.sin(i * 91.7)) * 997) + T * 2) % w, ry = y + (Math.floor(Math.abs(Math.sin(i * 47.3)) * 991) + T * 7) % h;
      P(rx, ry, '#9fc3e6'); P(rx - 1, ry + 1, '#7fa3c6'); P(rx - 2, ry + 2, '#5f83a6');
    }
    if (kind === 'rain' || kind === 'storm') for (let i = 0; i < 5; i++) {      // drops running down the glass
      const dx = x + 6 + i * 14 + (i % 2) * 3, dy = y + ((T * (1 + i % 3) + i * 17) % (h + 6)) - 4;
      c.fillStyle = 'rgba(200,225,250,.25)'; c.fillRect(dx, dy - 4, 1, 4);
      P(dx, dy, 'rgba(220,240,255,.8)'); P(dx + 1, dy, 'rgba(160,200,235,.6)'); P(dx, dy + 1, 'rgba(160,200,235,.6)');
    }
    if (kind === 'storm' && T % 37 < 2) { [[30, 4], [29, 5], [28, 6], [29, 7], [30, 8], [27, 9], [26, 10], [27, 11], [25, 12], [24, 13]].forEach(([lx, ly]) => R(x + lx, y + ly * 2, 2, 2, '#fff3c4')); }
    if (kind === 'snow') for (let i = 0; i < 24; i++) {
      const sx = x + ((i * 73) % w + Math.round(Math.sin((T + i * 5) / 4) * 2) + w) % w, sy = y + (i * 47 + T) % h;
      if (i % 3 === 0) { P(sx, sy, '#fff'); P(sx - 1, sy, '#dfe8f2'); P(sx + 1, sy, '#dfe8f2'); P(sx, sy - 1, '#dfe8f2'); P(sx, sy + 1, '#dfe8f2'); } else P(sx, sy, '#fff');
    }
    if (kind === 'fog') for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(220,225,230,.30)'; c.fillRect(x + ((T * 0.5 + i * 22) % (w + 40)) - 30, y + 8 + i * 9, 46, 4); }
    // glass reflection
    c.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 20; i++) c.fillRect(x + 6 + i, y + 26 - i, 2, 1);
    for (let i = 0; i < 10; i++) c.fillRect(x + 14 + i, y + 26 - i, 1, 1);
    if (temp != null && temp <= 32) {
      const lens = [5, 3, 7, 2, 4, 6, 3, 5, 2, 6, 4, 3, 7, 2, 5];
      lens.forEach((len, i) => { const ix = x + 2 + i * 5; for (let k = 0; k < len; k++) R(ix + (k > len - 3 ? 0 : 0), y + k, k < len - 2 ? 2 : 1, 1, k === 0 ? '#ffffff' : k < len - 2 ? '#cfe8f7' : '#9cc3ea');
        if ((T + i * 7) % 60 < 3) P(ix, y + len + ((T + i * 7) % 60) * 3, '#cfe8f7'); });
    }
    drawFrost(x, y, w, h, temp);
    c.restore();
    // window bars on top of the glass
    R(x + w / 2 - 1, y, 2, h, RAMP.gray[2]); R(x + w / 2 - 1, y, 1, h, RAMP.gray[4]);
    R(x, y + h / 2 - 1, w, 2, RAMP.gray[2]); R(x, y + h / 2 - 1, w, 1, RAMP.gray[4]);
  }
  // Frost grows in from the corners and edges. Colder = more frost. Starts at 36°F.
  function drawFrost(x, y, w, h, temp) {
    if (temp == null || temp > 36) return;
    const amount = Math.min(1, (36 - temp) / 36);            // 36°F -> 0, 0°F -> 1
    const reach = 4 + amount * 18;
    const rnd = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const dEdge = Math.min(xx, yy, w - 1 - xx, h - 1 - yy);
      const dCorner = Math.min(Math.hypot(xx, yy), Math.hypot(w - xx, yy), Math.hypot(xx, h - yy), Math.hypot(w - xx, h - yy)) * 0.55;
      const d = Math.min(dEdge * 1.4, dCorner);
      const n = rnd(xx * 131 + yy * 71);
      if (d < reach * (0.55 + n * 0.6)) {
        const edge = d / reach;
        c.fillStyle = edge < 0.35 ? 'rgba(235,248,255,.85)' : edge < 0.7 ? 'rgba(190,226,245,.55)' : 'rgba(160,205,235,.35)';
        if (edge < 0.35 || BAYER[yy & 3][xx & 3] < 10) c.fillRect(x + xx, y + yy, 1, 1);
      }
    }
    // a few fern-like ice crystals
    if (amount > 0.25) [[2, 2, 1, 1], [w - 3, 2, -1, 1], [2, h - 3, 1, -1], [w - 3, h - 3, -1, -1]].forEach(([sx, sy, dx, dy]) => {
      const len = Math.round(6 + amount * 10);
      for (let i = 0; i < len; i++) {
        P(x + sx + dx * i, y + sy + dy * i, '#ffffff');
        if (i % 3 === 0 && i > 1) for (let k = 1; k < 4; k++) { P(x + sx + dx * (i + k), y + sy + dy * (i - k), 'rgba(255,255,255,.8)'); P(x + sx + dx * (i - k), y + sy + dy * (i + k), 'rgba(255,255,255,.8)'); }
      }
    });
  }

  /* ---------- mood ---------- */
  function moodNow() {
    const now = performance.now(), TM = S.timer;
    if (now < S.celebrateUntil) return 'happy';
    if (now < S.surpriseUntil) return 'surprised';
    if (TM.running) return TM.mode === 'focus' ? 'focus' : 'calm';
    if (S.tab === 'focus') return 'ready';
    if (S.tab === 'alerts') return S.alerts.some(a => !a.read) ? 'curious' : 'calm';
    if (S.tab === 'music') return (S.music && S.music.playing) ? 'music' : 'normal';
    if (now - S.lastInput > 60000 && S.app === 'idle') return 'sleep';
    return (APPS[S.app] || APPS.other || { mood: 'normal' }).mood;
  }


  // 6-tone ramp from one color (for the ear lights)
  function mix(hex, t) { const n = parseInt(hex.slice(1, 7), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; const m = t < 0 ? 0 : 255, k = Math.abs(t);
    return '#' + [r, g, b].map(v => Math.round(v + (m - v) * k).toString(16).padStart(2, '0')).join(''); }
  const rampOf = (hex) => [mix(hex, -0.8), mix(hex, -0.55), mix(hex, -0.3), hex, mix(hex, 0.35), mix(hex, 0.7)];
  // Ear light color for each mood. Some moods pulse or blink.
  function earColor(mood, appColor) {
    const pulse = (a, b) => ((T >> 2) % 2 ? a : b);
    switch (mood) {
      case 'surprised': return pulse('#ff3b3b', '#ffd23f');
      case 'happy':     return pulse('#ffd23f', '#ff9a5c');
      case 'music':     return ['#ff6a1f', '#ffd23f', '#35c2b0', '#5e93c9', '#9a78d6'][(T >> 2) % 5];
      case 'focus':     return '#ff6a1f';
      case 'ready':     return '#5cc46a';
      case 'curious':   return '#9a78d6';
      case 'thinking':  return pulse('#5e93c9', '#3a6ea5');
      case 'calm':      return '#35c2b0';
      case 'sleep':     return '#2a2a33';
      default:          return appColor || '#8b8b9a';
    }
  }

  /* ---------- the bot ---------- */
  const BW = 60, BH = 80;
  function oval(x, y, w, h, col) {          // filled pixel oval
    for (let i = 0; i < h; i++) {
      const t = (i + 0.5) / h * 2 - 1, half = Math.round((w / 2) * Math.sqrt(1 - t * t * 0.85));
      R(x + w / 2 - half, y + i, half * 2, 1, col);
    }
  }
  function arc(x, y, w, h, col, up, thick = 1) {      // smile (up=false) or ^ (up=true)
    for (let i = 0; i < w; i++) {
      const t = (i + 0.5) / w * 2 - 1, dy = Math.round(h * (1 - t * t));
      R(x + i, up ? y + h - dy : y + dy, 1, thick, col);
    }
  }
  function face(X, Y, mood) {
    // LCD area: 42 x 36 at (X, Y). F = dark tone, M = mid tone, L = highlight.
    const F = LCD[0], M = LCD[1], L = LCD[5], BG = LCD[3];
    const look = S.tab === 'home' && mood !== 'sleep' ? 2 : 0;
    const blink = T % 40 === 0 || T % 40 === 1;
    const eye = (ex, ey, w, h) => { oval(ex + 1, ey + 1, w, h, M); oval(ex, ey, w, h, F); P(ex + 1, ey + 1, L); P(ex + 2, ey + 1, L); P(ex + 1, ey + 2, L); };
    const closed = (ex, ey, w) => { arc(ex + 1, ey + 1, w, 2, M, false, 2); arc(ex, ey, w, 2, F, false, 2); };
    const happyEye = (ex, ey, w) => { arc(ex + 1, ey + 1, w, 3, M, true, 2); arc(ex, ey, w, 3, F, true, 2); };
    const line = (x1, y1, x2, y2, col, t = 2) => { const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)); for (let i = 0; i <= n; i++) R(Math.round(x1 + (x2 - x1) * i / n), Math.round(y1 + (y2 - y1) * i / n), t, t, col); };
    const mouth = (fn) => { c.save(); c.translate(1, 1); fn(M); c.restore(); fn(F); };
    const lx = X + 9 + look, rx = X + 25 + look, ey = Y + 9;
    switch (blink && !['sleep', 'happy', 'music', 'calm', 'surprised'].includes(mood) ? 'blink' : mood) {
      case 'blink': closed(lx, ey + 4, 7); closed(rx, ey + 4, 7); mouth(col => arc(X + 16, Y + 26, 10, 2, col, false, 1)); break;
      case 'sleep': closed(lx, ey + 5, 8); closed(rx, ey + 5, 8); mouth(col => { R(X + 19, Y + 26, 4, 1, col); }); break;
      case 'happy':
      case 'music':
        happyEye(lx - 1, ey + 2, 9); happyEye(rx - 1, ey + 2, 9);
        mouth(col => { for (let i = 0; i < 6; i++) { const half = Math.round(6 * Math.sqrt(1 - (i / 6) ** 2)); R(X + 21 - half, Y + 23 + i, half * 2, 1, col); } });
        R(X + 18, Y + 26, 6, 2, M);                                      // tongue
        if (mood === 'music' && (T >> 2) % 2) R(X + 15, Y + 22, 12, 1, BG);
        break;
      case 'surprised':
        for (const ex of [lx - 1, rx - 1]) { oval(ex + 1, ey - 1, 10, 11, M); oval(ex, ey - 2, 10, 11, F); oval(ex + 2, ey, 6, 7, BG); oval(ex + 4, ey + 2, 2, 3, F); P(ex + 2, ey - 1, L); }
        mouth(col => { oval(X + 18, Y + 23, 6, 7, col); }); oval(X + 20, Y + 25, 2, 3, BG);
        break;
      case 'focus':
        line(lx - 1, ey - 2, lx + 7, ey, F); line(rx + 8, ey - 2, rx, ey, F);
        for (const ex of [lx, rx]) { oval(ex + 1, ey + 3, 7, 6, M); oval(ex, ey + 2, 7, 6, F); R(ex, ey + 2, 7, 2, BG); P(ex + 1, ey + 4, L); }
        mouth(col => R(X + 16, Y + 26, 10, 2, col));
        break;
      case 'ready':
        arc(lx - 1, ey - 4, 9, 2, F, true, 2); arc(rx - 1, ey - 4, 9, 2, F, true, 2);
        eye(lx, ey, 7, 8); eye(rx, ey, 7, 8);
        mouth(col => { arc(X + 14, Y + 24, 14, 3, col, false, 2); R(X + 27, Y + 22, 2, 3, col); });
        break;
      case 'curious':
        eye(lx, ey + 2, 6, 7); eye(rx - 1, ey - 1, 9, 10);
        arc(rx - 2, ey - 6, 11, 2, F, true, 2); line(lx - 1, ey - 1, lx + 6, ey - 1, F);
        mouth(col => { oval(X + 19, Y + 25, 5, 5, col); }); P(X + 21, Y + 27, BG);
        break;
      case 'thinking':
        eye(lx + 1, ey - 2, 6, 7); eye(rx + 1, ey - 2, 6, 7);
        mouth(col => { line(X + 15, Y + 27, X + 22, Y + 26, col, 2); line(X + 22, Y + 26, X + 26, Y + 27, col, 2); });
        break;
      case 'calm':
        closed(lx, ey + 4, 8); closed(rx, ey + 4, 8);
        mouth(col => arc(X + 16, Y + 25, 10, 2, col, false, 2));
        break;
      default:
        eye(lx, ey, 7, 9); eye(rx, ey, 7, 9);
        mouth(col => arc(X + 15, Y + 24, 12, 3, col, false, 2));
    }
    if (['normal', 'happy', 'ready', 'music'].includes(mood)) { R(X + 5, Y + 22, 4, 2, '#7aa00c'); R(X + 33, Y + 22, 4, 2, '#7aa00c'); }   // cheeks
  }

  /* ---------- the bot moves around on its own ---------- */
  const M = { act: null, pose: null, lastAct: 0, ball: null, swish: 0, lampOn: true, click: 0, plantHappy: 0, x: 0, target: 0, hop: 0, hopT: 0, gaze: 0, gazeUntil: 0, wave: 0, next: 0, lastApp: null, react: 0, walking: false, face: 1 };
  /* ---------- activities: free throw, read, water the plant, lamp, recharge ---------- */
  // Each activity is a list of steps: walk to x ({ go }), or hold a pose for some ms ({ pose, ms }); `on` runs when a step starts.
  const CAN = { x: 188, y: 192, w: 18, h: 18 };         // trash can on the floor
  function homeOnly() { return S.tab === 'home'; }
  function startAct(kind, now, onPanel) {
    const lo = onPanel ? -38 : -55, mid = onPanel ? -6 : 0;
    const steps = {
      shoot: [{ go: lo }, { pose: 'grab', ms: 700 }, { go: mid }, { pose: 'aim', ms: 900 },
        { pose: 'throw', ms: 1000, on: n => { const X = (onPanel ? 62 : 92) + M.x; M.ball = { x0: X + BW + 5, y0: DESK - BH + 8 - 16, t0: n, miss: Math.random() < 0.3 }; } },
        { pose: 'none', ms: 1500, on: n => { if (M.ball && M.ball.miss) S.surpriseUntil = n + 1400; else { S.celebrateUntil = n + 1400; M.swish = n; } } }],
      read: [{ pose: 'book', ms: 7000 }],
      water: [{ go: 106 }, { pose: 'water', ms: 3500 }, { pose: 'none', ms: 600, on: n => { M.plantHappy = n; } }],
      lamp: [{ go: 178 }, { pose: 'press', ms: 700, on: n => { M.lampOn = !M.lampOn; M.click = n; } }, { pose: 'none', ms: 500 }],
      charge: [{ go: lo }, { pose: 'charge', ms: 8000 }],
    }[kind];
    M.act = { kind, steps, i: -1, st: now }; nextStep(now);
  }
  function nextStep(now) {
    const A = M.act; A.i++; A.st = now;
    if (A.i >= A.steps.length) { M.act = null; M.pose = null; M.next = now + 3000; M.lastAct = now; return; }
    const s = A.steps[A.i]; M.pose = s.pose || null; if (s.on) s.on(now);
  }
  function runAct(now) {
    const A = M.act, s = A.steps[A.i];
    if (s.go !== undefined) { M.target = s.go; if (M.x === s.go) nextStep(now); }
    else if (now - A.st > s.ms) nextStep(now);
  }
  function pickAct(now, onPanel) {
    const all = ['shoot', 'shoot', 'read', 'charge'];
    if (!onPanel) all.push('water', 'lamp');                 // the plant and the lamp are hidden behind the panels
    startAct(all[Math.floor(Math.random() * all.length)], now, onPanel);
  }
  function brain(now, mood, onPanel) {
    const [lo, hi] = onPanel ? [-38, 10] : [-55, 16];
    const calm = mood === 'sleep' || (S.timer && S.timer.running && S.timer.mode === 'focus');   // stays put while you focus
    // a new app in front: hop twice, raise both arms, sparkles, then walk over to the prop
    if (M.lastApp !== null && S.app !== M.lastApp && mood !== 'sleep') { M.react = now; M.target = hi; M.next = now + 4000; }
    M.lastApp = S.app;
    const reacting = now - M.react < 1600;
    if (M.act && (reacting || calm || ((M.act.kind === 'water' || M.act.kind === 'lamp') && onPanel))) { M.act = null; M.pose = null; }
    if (S.actTest && !M.act && !M.testDone && !reacting) { M.testDone = true; startAct(S.actTest, now, onPanel); }
    if (M.act) runAct(now);
    else if (!reacting && !calm && now > M.next && now - M.lastAct > 25000 && Math.random() < 0.3) pickAct(now, onPanel);
    else if (!reacting && !calm && now > M.next) {
      const r = Math.random();
      if (r < 0.45) M.target = Math.round(lo + Math.random() * (hi - lo));        // walk somewhere
      else if (r < 0.65) { M.gaze = Math.random() < 0.5 ? -2 : 2; M.gazeUntil = now + 1800; }   // look around
      else if (r < 0.8) M.hopT = now;                                              // little hop
      else M.wave = now;                                                           // wave
      M.next = now + 2200 + Math.random() * 3800;
    }
    if (calm) M.target = M.x;
    // walk 1 px per frame toward the target
    const d = M.target - M.x;
    M.walking = Math.abs(d) > 0;
    const dt = Math.min(0.5, (now - (M.lastT || now)) / 1000); M.lastT = now;          // walk by time, not by frames
    if (M.walking) { const st = (reacting || M.act ? 16 : 8) * dt; M.face = Math.sign(d); M.x = Math.abs(d) <= st ? M.target : M.x + Math.sign(d) * st; }
    if (!M.act) M.x = Math.max(lo, Math.min(hi, M.x));
    // hop height
    const hopAge = reacting ? (now - M.react) % 800 : now - M.hopT;
    M.hop = (reacting && now - M.react < 1600) || hopAge < 500 ? Math.round(Math.sin(Math.min(1, hopAge / 500) * Math.PI) * (reacting ? 9 : 5)) : 0;
    // gaze follows the walk direction, or a look-around
    M.gazeNow = now < M.gazeUntil ? M.gaze : M.walking ? 2 * M.face : 0;
    M.reacting = reacting; M.waving = now - M.wave < 1600;
  }
  function sparkles(cx, cy, col, age) {
    const r = 10 + age / 40;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + age / 400, x = Math.round(cx + Math.cos(a) * r * 1.4), y = Math.round(cy + Math.sin(a) * r);
      const s = (T + i) % 2 ? 1 : 2;
      R(x - s, y, 2 * s + 1, 1, col); R(x, y - s, 1, 2 * s + 1, col); P(x, y, '#ffffff');
    }
  }

  function drawBot(X, Y, mood, appColor) {
    const B = RAMP.slate;
    const bob = (mood === 'music' || mood === 'happy') ? (T % 4 < 2 ? 0 : -2) : (T % 16 < 8 ? 0 : -1);   // breathing
    Y += bob - M.hop;
    // legs and boots under the desk
    const step = M.walking ? 3 : mood === 'happy' && T % 4 >= 2 ? 3 : 0;
    const alt = M.walking ? (T % 4 < 2) : false;
    [[X + 16, alt ? step : 0], [X + 37, alt ? 0 : step]].forEach(([lx, st]) => {
      const top = DESK + 12, len = 26 - st - M.hop;
      R(lx - 1, top, 6, len, B[0]); R(lx, top, 4, len, B[2]); R(lx, top, 1, len, B[4]); R(lx + 3, top, 1, len, B[1]);
      R(lx - 1, top + 10, 6, 2, B[1]);                                  // knee joint
      const by = top + len;
      sbox(lx - 5, by, 14, 6, RAMP.yellow, { r: 1 });
      R(lx - 5, by + 6, 14, 2, RAMP.cream[4]); R(lx - 6, by + 8, 16, 1, RAMP.cream[0]);
      P(lx - 2, by + 1, RAMP.yellow[5]); P(lx, by + 2, RAMP.yellow[1]); P(lx + 2, by + 2, RAMP.yellow[1]);
    });
    // arms (behind the body), hands are round mittens
    const armL = (x, y, h) => { R(x - 1, y, 6, h, B[0]); R(x, y, 4, h, B[2]); R(x, y, 1, h, B[4]); };
    const armH = (x, y, w) => { R(x, y - 1, w, 6, B[0]); R(x, y, w, 4, B[2]); R(x, y, w, 1, B[4]); R(x, y + 3, w, 1, B[1]); };
    const hand = (x, y) => sball(x, y, 4, 4, B);
    const ay = Y + 44;
    const pose = M.pose;
    if (pose === 'grab') {                                          // reach down to the paper on the books
      armL(X - 10, ay + 2, 16); hand(X - 9, ay + 20); armL(X + BW + 2, ay, 16); hand(X + BW + 4, ay + 18);
    } else if (pose === 'aim') {                                    // paper ball held high, ready to shoot
      armL(X - 6, ay, 16); hand(X - 4, ay + 18); armL(X + BW + 3, Y - 4, ay - Y + 6); hand(X + BW + 5, Y - 6);
      sball(X + BW + 5, Y - 13, 4, 4, RAMP.cream); P(X + BW + 4, Y - 14, RAMP.gray[2]); P(X + BW + 7, Y - 12, RAMP.gray[2]);
    } else if (pose === 'throw') {                                  // follow-through
      armL(X - 6, ay, 16); hand(X - 4, ay + 18); armH(X + BW - 2, ay - 22, 22); hand(X + BW + 22, ay - 21);
    } else if (pose === 'water' || pose === 'press') {
      armL(X - 6, ay, 16); hand(X - 4, ay + 18);
      const dy = pose === 'press' ? 16 : 6, reach = pose === 'press' ? 30 : 26;
      armH(X + BW - 2, ay + dy, reach); hand(X + BW + reach, ay + dy + 2);
    } else if (pose === 'book' || pose === 'charge') {
      armL(X - 6, ay, 16); armL(X + BW + 2, ay, 16);
      if (pose === 'charge') { hand(X - 4, ay + 18); hand(X + BW + 4, ay + 18); }
    } else if (M.waving && !M.reacting && mood !== 'happy' && mood !== 'surprised') {
      armL(X - 6, ay, 16); hand(X - 4, ay + 18);
      const wx = X + BW + 4 + (T % 2 ? 2 : -1); armL(X + BW + 3, ay - 18, 20); hand(wx, ay - 20);
    } else if (mood === 'happy' || mood === 'surprised' || M.reacting) {
      armL(X - 7, ay - 18, 20); armL(X + BW + 3, ay - 18, 20); hand(X - 5, ay - 20); hand(X + BW + 5, ay - 20);
    } else {
      armL(X - 6, ay, 16); hand(X - 4, ay + 18);
      const reach = S.tab === 'home' ? 26 : 12;
      armH(X + BW - 2, ay + 10, reach); hand(X + BW + reach, ay + 12 - (T % 2));
    }
    // two knob "ears" that light up with the mood
    const ec = earColor(mood, appColor), er = rampOf(ec);
    [[X + BW, 1], [X - 7, -1]].forEach(([ex, side]) => {
      if (mood !== 'sleep') glow(ex + 3.5, Y + 26, 12, ec + '55');
      sbox(ex, Y + 18, 7, 16, er, { r: 1 });
      for (let k = 0; k < 3; k++) R(ex + 1 + k * 2, Y + 20, 1, 12, (k + (side > 0 ? 0 : 1)) === ((T >> 1) % 3) ? er[5] : er[2]);
      R(ex + (side > 0 ? 5 : 1), Y + 20, 1, 3, er[5]);   // shine
    });
    // four buttons on top
    for (let i = 0; i < 4; i++) sbox(X + 7 + i * 12, Y - 3, 9, 3, B, { r: 0 });
    // body
    sbox(X, Y, BW, BH, B, { r: 3 });
    R(X + 2, Y + 3, 1, BH - 8, B[5]);                                   // long rim light
    ditherV(X + BW - 6, Y + 4, 4, BH - 8, B[3], B[2]);                  // soft shade on the right
    // screen bezel and LCD
    const sx = X + 6, sy = Y + 6, sw = 48, sh = 42;
    sbox(sx, sy, sw, sh, RAMP.ink, { r: 1, shine: false });
    R(sx + 2, sy + 2, sw - 4, 1, RAMP.ink[0]);
    const lx = sx + 3, ly = sy + 3, lw = 42, lh = 36;
    ditherV2(lx, ly, lw, lh, [LCD[4], LCD[3], LCD[3], LCD[2]]);
    R(lx, ly, lw, 1, LCD[1]); R(lx, ly, 1, lh, LCD[1]);                 // inner shadow
    for (let yy = 1; yy < lh; yy += 2) for (let xx = 1 + (yy >> 1) % 2; xx < lw; xx += 2) if (BAYER[yy & 3][xx & 3] > 13) P(lx + xx, ly + yy, LCD[2]);  // LCD texture
    if (pose === 'charge') battery(lx, ly, lw, lh);
    else face(lx + (M.gazeNow || 0), ly, pose === 'book' ? 'calm' : mood);
    c.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 10; i++) c.fillRect(lx + 28 + i, ly + 2 + 0, 1, 1), c.fillRect(lx + 34 + i * 0.5, ly + 1 + i, 1, 1);  // glass glint
    P(sx + 1, sy + 1, RAMP.gray[4]); P(sx + sw - 2, sy + 1, RAMP.gray[4]);   // screws
    // back button (cross), speaker holes, status lamp
    const cx = X + 15, cy = Y + 62;
    R(cx - 6, cy - 2, 13, 5, RAMP.ink[0]); R(cx - 2, cy - 6, 5, 13, RAMP.ink[0]);
    R(cx - 5, cy - 1, 11, 3, RAMP.ink[3]); R(cx - 1, cy - 5, 3, 11, RAMP.ink[3]); R(cx - 1, cy - 5, 3, 1, RAMP.ink[5]); R(cx - 5, cy - 1, 4, 1, RAMP.ink[5]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { P(X + 38 + i * 3, Y + 57 + j * 3, B[0]); P(X + 39 + i * 3, Y + 58 + j * 3, B[4]); }
    const lamp = mood === 'surprised' && T % 4 < 2 ? '#ff3b3b' : mood === 'sleep' ? '#3b3b48' : appColor;
    if (mood !== 'sleep') glow(X + 51, Y + 70, 7, lamp + '66');
    sball(X + 51, Y + 70, 2, 2, [RAMP.ink[0], lamp, lamp, lamp, '#ffffff', '#ffffff']);
    // mood extras: "!" , z z z, music notes, thought dots
    if (mood === 'surprised') { glyph('!', X + BW / 2 - 1, Y - 16, RAMP.orange[0], 3); glyph('!', X + BW / 2 - 2, Y - 17, RAMP.orange[3], 3); }
    if (mood === 'sleep') { const z = T % 16; glyph('z', X + BW + 6, Y - 2 - z / 2, '#8b8b9a'); glyph('z', X + BW + 13, Y - 10 - z / 2, '#8b8b9a', 2); }
    if (mood === 'music') {
      const note = (nx, ny) => { R(nx, ny, 1, 7, RAMP.yellow[3]); R(nx + 1, ny, 3, 1, RAMP.yellow[3]); R(nx + 3, ny, 1, 2, RAMP.yellow[3]); sball(nx - 1, ny + 7, 2, 1, RAMP.yellow, { outline: false }); };
      note(X + BW + 14, Y - 2 - (T % 12)); note(X - 14, Y + 6 - ((T + 6) % 12));
    }
    if (M.reacting) sparkles(X + BW / 2, Y + 30, appColor, performance.now() - M.react);
    if (mood === 'thinking') for (let i = 0; i < 3; i++) if ((T >> 2) % 4 > i) sball(X + BW + 8 + i * 6, Y - 4 - i * 3, 1 + (i > 1), 1 + (i > 1), RAMP.cream);

    M.bx = X; M.by = Y;
  }

  // Things the bot holds (book, watering can, charging cable), drawn in front of the desk and props.
  function drawHeld() {
    const pose = M.pose, X = M.bx, Y = M.by; if (!pose) return;
    const hand = (x, y) => sball(x, y, 4, 4, RAMP.slate);
    if (pose === 'book') {                                        // open book, a page turns now and then
      const bxx = X + 8, byy = Y + 50;
      R(bxx - 1, byy - 1, 46, 16, RAMP.red[0]); R(bxx, byy, 44, 14, RAMP.red[2]);
      R(bxx + 2, byy + 1, 19, 12, RAMP.cream[4]); R(bxx + 23, byy + 1, 19, 12, RAMP.cream[5]); R(bxx + 21, byy, 2, 14, RAMP.red[1]);
      for (let k = 0; k < 4; k++) { R(bxx + 4, byy + 3 + k * 3, 15, 1, RAMP.gray[2]); R(bxx + 25, byy + 3 + k * 3, 15, 1, RAMP.gray[2]); }
      const flip = (T % 24) < 4; if (flip) { const fx = bxx + 23 - ((T % 24) * 5); R(fx, byy - 2, 3, 15, RAMP.cream[5]); }
      hand(X + 6, byy + 7); hand(X + BW - 6, byy + 7);
    }
    if (pose === 'water') {                                       // blue watering can, water drops on the plant
      const hx = X + BW + 26, hy = Y + 44 + 8;
      sbox(hx - 4, hy - 4, 12, 9, RAMP.blue, { r: 1 }); R(hx + 7, hy - 6, 2, 2, RAMP.blue[3]); R(hx + 9, hy - 8, 2, 2, RAMP.blue[3]);
      R(hx - 2, hy - 7, 8, 1, RAMP.blue[1]);
      R(hx + 11, hy - 10, 4, 2, RAMP.blue[3]);
      for (let k = 0; k < 4; k++) { const dy = (T * 3 + k * 5) % 14; P(hx + 13 + (k % 2), hy - 8 + dy, '#8fd8ff'); }
    }
    if (pose === 'charge') {                                      // cable from the bot down to the wall outlet
      const sx2 = X + BW + 2, sy2 = Y + 66, ex = 154, ey = 199;
      for (let i = 0; i <= 40; i++) { const t = i / 40, x = Math.round(sx2 + (ex - sx2) * t), y = Math.round(sy2 + (ey - sy2) * t + Math.sin(t * Math.PI) * 14); P(x, y, RAMP.ink[1]); P(x, y + 1, RAMP.ink[0]); }
      R(sx2 - 1, sy2 - 2, 4, 5, RAMP.gray[3]); R(ex - 2, ey - 2, 4, 4, RAMP.gray[3]);
    }
  }
  // Recharging: a battery fills up on the LCD instead of a face
  function battery(lx, ly, lw, lh) {
    const t = ((performance.now() - (M.act ? M.act.st : 0)) / 8000), fill = Math.min(1, 0.15 + t);
    const bx = lx + 7, by = ly + 9, bw = 26, bh = 16;
    R(bx - 1, by - 1, bw + 2, bh + 2, LCD[0]); R(bx, by, bw, bh, LCD[3]); R(bx + bw + 1, by + 5, 2, 6, LCD[0]);
    const fw = Math.round((bw - 4) * fill); for (let i = 0; i < fw; i += 1) R(bx + 2 + i, by + 2, 1, bh - 4, i % 4 === 3 ? LCD[2] : LCD[0]);
    if (T % 8 < 5) { const zx = bx + 11, zy = by + 3; R(zx + 2, zy, 2, 4, LCD[5]); R(zx, zy + 4, 6, 2, LCD[5]); R(zx + 1, zy + 6, 2, 4, LCD[5]); }
  }

  /* ---------- props on the desk ---------- */
  function shadow(x, w) { c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x, DESK - 1, w, 2); }
  function propLaptop(x, appColor) {
    const y = DESK; shadow(x - 2, 48);
    sbox(x + 4, y - 30, 36, 25, RAMP.gray, { r: 1 });                  // lid
    R(x + 7, y - 27, 30, 19, '#0d1117');
    for (let i = 0; i < 6; i++) {                                       // code lines, scroll
      const n = (i + (T >> 2)) % 9, ind = [0, 2, 4, 4, 2, 0, 2, 4, 2][n], len = 6 + (n * 7) % 14;
      R(x + 9 + ind, y - 25 + i * 3, len, 1, i % 3 === 1 ? RAMP.orange[3] : appColor);
      R(x + 9 + ind + len + 2, y - 25 + i * 3, 3 + n % 4, 1, '#8b8b9a');
    }
    if ((T >> 2) % 2) R(x + 9, y - 25 + 5 * 3, 3, 1, '#f2efe6');        // cursor
    c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x + 24, y - 27, 13, 19);
    sbox(x, y - 5, 44, 5, RAMP.gray, { r: 1 });                         // base
    for (let i = 0; i < 9; i++) P(x + 5 + i * 4, y - 3, RAMP.gray[2]);
  }
  function propMonitor(x) {
    const y = DESK; shadow(x + 10, 26);
    sbox(x + 2, y - 36, 42, 28, RAMP.gray, { r: 1 });
    R(x + 5, y - 33, 36, 22, '#1d3557'); R(x + 5, y - 33, 36, 4, '#2a2a33');
    P(x + 7, y - 31, '#ff5f56'); P(x + 9, y - 31, '#ffbd2e'); P(x + 11, y - 31, '#27c93f');
    R(x + 14, y - 32, 14, 2, '#4b4b5c');
    R(x + 7, y - 27, 32, 3, '#a8c5e6'); R(x + 7, y - 22, 14, 9, '#5e93c9'); R(x + 23, y - 22, 16, 2, '#a8c5e6'); R(x + 23, y - 18, 12, 2, '#7a9bc0'); R(x + 23, y - 14, 14, 1, '#7a9bc0');
    R(x + 7, y - 22 + ((T >> 1) % 9), 14, 1, '#9cc3ea');
    sbox(x + 19, y - 8, 8, 5, RAMP.gray, { r: 0 }); sbox(x + 13, y - 3, 20, 3, RAMP.gray, { r: 1 });
  }
  function propRecord(x) {
    const y = DESK; shadow(x - 2, 50);
    sbox(x, y - 9, 46, 9, RAMP.wood, { r: 1 });
    sball(x + 20, y - 12, 16, 4, RAMP.ink);
    for (let r = 4; r < 15; r += 3) { c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.ellipse(x + 20.5, y - 11.5, r, r / 4, 0, 0, 7); c.stroke(); }
    sball(x + 20, y - 12, 4, 1, RAMP.red, { outline: false });
    const a = (T % 8) / 8 * Math.PI * 2; P(x + 20 + Math.round(Math.cos(a) * 10), y - 12 + Math.round(Math.sin(a) * 2.5), '#ffffff');
    R(x + 40, y - 22, 2, 12, RAMP.gray[4]); R(x + 33, y - 22, 8, 2, RAMP.gray[4]); R(x + 31, y - 21, 3, 3, RAMP.gray[3]);
    sball(x + 41, y - 22, 2, 2, RAMP.gray);
  }
  function propReel(x) {
    const y = DESK, cx = x + 22, cy = y - 22; shadow(x + 6, 34);
    sball(cx, cy, 20, 20, RAMP.gray);
    const rot = (T % 10) / 10 * Math.PI * 2 / 5;
    for (let k = 0; k < 5; k++) { const a = rot + k * Math.PI * 2 / 5; sball(cx + Math.round(Math.cos(a) * 11), cy + Math.round(Math.sin(a) * 11), 4, 4, RAMP.ink); }
    sball(cx, cy, 3, 3, RAMP.orange);
    for (let i = 0; i < 6; i++) { sbox(x + 46 + i * 9, y - 8, 8, 8, RAMP.ink, { r: 0 }); R(x + 48 + i * 9, y - 6, 4, 4, [RAMP.orange[3], RAMP.teal[3], RAMP.yellow[3]][(i + (T >> 1)) % 3]); }
  }
  function propPad(x) {
    const y = DESK; shadow(x, 40);
    sbox(x + 2, y - 14, 36, 11, RAMP.purple, { r: 3 });
    sball(x + 6, y - 5, 5, 4, RAMP.purple); sball(x + 33, y - 5, 5, 4, RAMP.purple);
    R(x + 7, y - 11, 2, 6, RAMP.ink[1]); R(x + 5, y - 9, 6, 2, RAMP.ink[1]);
    [[29, -11, 'red'], [32, -9, 'yellow'], [26, -9, 'teal'], [29, -7, 'green']].forEach(([dx, dy, k]) => sball(x + dx, y + dy, 1, 1, RAMP[k], { outline: false }));
  }
  function propMug(x) {
    const y = DESK; shadow(x, 20);
    sbox(x + 2, y - 15, 13, 15, RAMP.cream, { r: 1 }); R(x + 4, y - 10, 9, 4, RAMP.orange[3]);
    R(x + 15, y - 12, 4, 2, RAMP.cream[0]); R(x + 17, y - 11, 2, 6, RAMP.cream[0]); R(x + 15, y - 6, 4, 2, RAMP.cream[0]); R(x + 16, y - 11, 2, 5, RAMP.cream[3]);
    R(x + 4, y - 15, 9, 2, '#3a1d0e');
    for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { const sy = y - 18 - k * 2 - ((T + i * 3) % 8); P(x + 5 + i * 3 + Math.round(Math.sin((sy + T) / 2)), sy, `rgba(200,200,220,${0.5 - k * 0.07})`); }
  }
  function propClock(x) {
    const y = DESK, cx = x + 17, cy = y - 17; shadow(x + 4, 28);
    sball(cx - 9, cy - 12, 4, 3, RAMP.gray); sball(cx + 9, cy - 12, 4, 3, RAMP.gray);
    R(cx - 1, cy - 17, 2, 3, RAMP.gray[3]);
    sball(cx, cy, 13, 13, RAMP.orange);
    disc(cx, cy, 10, RAMP.cream[4]); disc(cx + 1, cy + 1, 9, RAMP.cream[3]); disc(cx, cy, 9, RAMP.cream[4]);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; P(cx + Math.round(Math.cos(a) * 8), cy + Math.round(Math.sin(a) * 8), RAMP.cream[1]); }
    const now = new Date(), sa = (now.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2, ma = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    for (let i = 0; i < 7; i++) P(cx + Math.round(Math.cos(ma) * i), cy + Math.round(Math.sin(ma) * i), '#121218');
    for (let i = 0; i < 5; i++) P(cx + Math.round(Math.cos(ma + 1.2) * i * 0.8), cy + Math.round(Math.sin(ma + 1.2) * i * 0.8), '#121218');
    for (let i = 0; i < 8; i++) P(cx + Math.round(Math.cos(sa) * i), cy + Math.round(Math.sin(sa) * i), RAMP.red[3]);
    P(cx, cy, RAMP.red[3]);
    R(cx - 10, y - 4, 3, 4, RAMP.orange[1]); R(cx + 8, y - 4, 3, 4, RAMP.orange[1]);
  }
  const PROPS = { laptop: propLaptop, monitor: propMonitor, record: propRecord, reel: propReel, pad: propPad, mug: propMug, clock: propClock };


  // Real art on the wall (sent by the PC part): famous paintings and early pop culture.
  // The picture is shrunk to a few dozen pixels here, so it fits the pixel scene; the 8 / 32-bit passes finish it like everything else.
  // Where the picture and its museum label go: centered as a group between the window (x 108) and the cards (x 223).
  function artLayout(a) {
    const ar = a.img.width / a.img.height;
    let iw, ih;
    if (ar >= 1) { iw = 46; ih = Math.max(28, Math.min(36, Math.round(46 / ar))); }
    else { ih = 44; iw = Math.max(30, Math.min(36, Math.round(44 * ar))); }
    const LABEL = 46, GAP = 7, total = iw + 6 + GAP + LABEL, x0 = Math.round(165 - total / 2);
    const x = x0 + 3, y = 32;
    return { x, y, iw, ih, lx: x + iw + 3 + GAP, ly: y + Math.round(ih / 2) - 12, lw: LABEL };
  }
  function drawArt() {
    const a = S.art; if (!a || !a.img || !a.img.width) return;
    const { x, y, iw, ih } = artLayout(a);
    if (!a.pix || a.pix.width !== iw || a.pix.height !== ih) {
      const big = document.createElement('canvas'); big.width = iw * 4; big.height = ih * 4;
      const bc = big.getContext('2d'); bc.imageSmoothingEnabled = true; bc.imageSmoothingQuality = 'high';
      const tw = Math.min(a.img.width, a.img.height * iw / ih), th = tw * ih / iw;        // crop to the frame's shape
      bc.drawImage(a.img, (a.img.width - tw) / 2, (a.img.height - th) / 2, tw, th, 0, 0, iw * 4, ih * 4);
      const pc = document.createElement('canvas'); pc.width = iw; pc.height = ih;
      const pcx = pc.getContext('2d', { willReadFrequently: true }); pcx.imageSmoothingEnabled = true; pcx.drawImage(big, 0, 0, iw, ih);
      const d = pcx.getImageData(0, 0, iw, ih);
      for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = Math.min(255, Math.round(d.data[i + k] / 16) * 16);   // fewer colors
      pcx.putImageData(d, 0, 0); a.pix = pc;
    }
    R(x - 2, y + ih + 4, iw + 6, 2, 'rgba(0,0,0,.35)');                               // shadow on the wall
    if (a.kind === 'pop') { sbox(x - 2, y - 2, iw + 4, ih + 4, RAMP.ink, { r: 0 }); R(x - 1, y - 1, iw + 2, ih + 2, '#e8e2d0'); }   // thin black frame, white mat
    else { sbox(x - 3, y - 3, iw + 6, ih + 6, RAMP.yellow, { r: 0 }); R(x - 1, y - 1, iw + 2, ih + 2, RAMP.wood[1]); }      // gold frame
    c.drawImage(a.pix, x, y);
    R(x, y, iw, 1, 'rgba(255,255,255,.18)');                                          // a little glare at the top
  }

  /* ---------- free throw ball, small effects ---------- */
  function drawBall(now) {
    const b = M.ball; if (!b) return;
    const t = (now - b.t0) / 900;
    if (t > 3.2) { M.ball = null; return; }
    const tx = b.miss ? CAN.x + CAN.w + 1 : CAN.x + CAN.w / 2, ty = CAN.y - 1;
    let x, y;
    if (t <= 1) { x = b.x0 + (tx - b.x0) * t; y = b.y0 + (ty - b.y0) * t - 46 * 4 * t * (1 - t); }
    else if (!b.miss) return;                                     // swish: it is in the can
    else { const u = Math.min(1, (t - 1) / 0.6); x = tx + 16 * u; y = ty + (209 - ty) * u - 10 * 4 * u * (1 - u); if (t > 1.6) x = tx + 16 + Math.min(10, (t - 1.6) * 8); }
    sball(Math.round(x), Math.round(y), 3, 3, RAMP.cream); P(Math.round(x) - 1, Math.round(y) - 1, RAMP.gray[2]); P(Math.round(x) + 1, Math.round(y), RAMP.gray[2]);
  }
  function drawCan() {
    const { x, y, w, h } = CAN;
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x - 1, y + h - 1, w + 3, 2);
    sbox(x, y + 2, w, h - 2, RAMP.gray, { r: 1 });
    for (let k = 3; k < w - 2; k += 4) R(x + k, y + 5, 1, h - 8, RAMP.gray[1]);
    R(x - 1, y, w + 2, 3, RAMP.gray[3]); R(x, y + 1, w, 1, RAMP.ink[0]);       // rim and dark opening
    P(x + 3, y + 3, '#d8d8d8'); P(x + 4, y + 2, '#ffffff');                     // crumpled paper peeking out
  }
  function drawOutlet() { const ox = 150; sbox(ox, 194, 8, 10, RAMP.cream, { r: 1 }); R(ox + 2, 197, 1, 2, RAMP.ink[1]); R(ox + 5, 197, 1, 2, RAMP.ink[1]); R(ox + 3, 200, 2, 1, RAMP.ink[1]); }
  function effects(now) {
    if (now - M.swish < 1400) sparkles(CAN.x + CAN.w / 2, CAN.y - 6, '#ffd23f', now - M.swish);
    if (now - M.plantHappy < 1600) sparkles(306, DESK - 26, '#6fdc6f', now - M.plantHappy);
    if (now - M.click < 300) { R(364, DESK - 8, 2, 2, '#ffffff'); }
    // lamp bulb: lit or dark
    if (M.lampOn) { R(351, DESK - 33, 8, 2, '#fff2b0'); glow(355, DESK - 30, 9, 'rgba(255,220,140,.5)'); }
    else R(351, DESK - 33, 8, 2, RAMP.ink[2]);
  }
  /* ---------- holidays: decorations around the room ---------- */
  function easter(y) {                                              // Easter Sunday (Gregorian, anonymous algorithm)
    const a = y % 19, b = Math.floor(y / 100), c2 = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c2 / 4), k = c2 % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da);
  }
  function holiday() {
    if (S.holidayTest) return S.holidayTest;
    const d = new Date(), y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate(), day = 86400000;
    if ((mo === 12 && da === 31) || (mo === 1 && da <= 1)) return 'newyear';
    if (mo === 12) return 'xmas';
    if (mo === 2 && da >= 7 && da <= 14) return 'valentine';
    if (mo === 3 && da >= 14 && da <= 17) return 'stpat';
    const ea = easter(y); if (d >= new Date(ea.getTime() - 7 * day) && d <= new Date(ea.getTime() + day)) return 'easter';
    if (mo === 7 && da <= 4) return 'july4';
    if (mo === 10 && da >= 15) return 'halloween';
    if (mo === 11) { const first = new Date(y, 10, 1).getDay(), thu = 1 + ((4 - first + 7) % 7) + 21; if (da >= thu - 6 && da <= thu) return 'thanks'; }
    return '';
  }
  const HOLS = {
    xmas: ['#ff3b3b', '#3bdc5a', '#ffd23f', '#4aa8ff'], newyear: ['#ffd23f', '#ffffff', '#f2c14e', '#c0c0ff'],
    valentine: ['#ff4f8b', '#ff9ac0', '#ff3b3b', '#ffffff'], stpat: ['#3bdc5a', '#8ff08f', '#1f8a3d', '#ffd23f'],
    easter: ['#ffb0d8', '#b0e0ff', '#fff2a0', '#c8f0b0'], july4: ['#ff3b3b', '#ffffff', '#3b6bff', '#ffffff'],
    halloween: ['#ff8a1f', '#9b4dff', '#ff8a1f', '#7cff4f'], thanks: ['#ff8a1f', '#c0392b', '#ffd23f', '#a0522d'],
  };
  // a string of lights (or flags, hearts, leaves) that sags between two points
  function garland(x0, y0, x1, sag, cols, kind) {
    for (let x = x0; x <= x1; x++) { const t = (x - x0) / (x1 - x0), y = Math.round(y0 + Math.sin(t * Math.PI) * sag); P(x, y, '#1c2a1c'); }
    let n = 0;
    for (let x = x0 + 4; x < x1 - 2; x += 9, n++) {
      const t = (x - x0) / (x1 - x0), y = Math.round(y0 + Math.sin(t * Math.PI) * sag) + 1, col = cols[n % cols.length];
      if (kind === 'flag') { for (let k = 0; k < 4; k++) R(x - 3 + k, y, 7 - 2 * k, 1, col); }
      else if (kind === 'heart') { R(x - 2, y + 1, 2, 2, col); R(x + 1, y + 1, 2, 2, col); R(x - 2, y + 2, 5, 2, col); R(x - 1, y + 4, 3, 1, col); P(x, y + 5, col); }
      else if (kind === 'leaf') { R(x - 1, y + 1, 3, 4, col); P(x - 2, y + 2, col); P(x + 2, y + 2, col); P(x, y + 5, '#5a3a1a'); }
      else if (kind === 'shamrock') { const g = '#3bdc5a'; R(x - 2, y + 1, 2, 2, g); R(x + 1, y + 1, 2, 2, g); R(x - 1, y + 3, 2, 2, g); P(x, y + 5, '#1f8a3d'); }
      else {                                                         // light bulb that twinkles
        const on = ((T >> 2) + n) % 3 !== 0;
        R(x, y + 1, 1, 1, '#2a2a2a'); R(x - 1, y + 2, 3, 3, on ? col : '#3a3a48');
        if (on) { P(x - 1, y + 2, '#ffffff'); if ((S.bits || 16) !== 8) glow(x, y + 3, 5, col + '55'); }
      }
    }
  }
  function decorations() {
    const h = holiday(); if (!h) return;
    const cols = HOLS[h], kind = { july4: 'flag', valentine: 'heart', thanks: 'leaf', stpat: 'shamrock' }[h] || 'bulb';
    garland(16, 21, 108, 6, cols, kind);                            // over the window
    garland(10, DESK + 6, 200, 6, cols, kind); garland(200, DESK + 6, 390, 6, cols, kind);   // along the desk front
    if (h === 'xmas') {                                              // stocking on the shelf, small tree on the floor
      sbox(330, 77, 7, 10, RAMP.red, { r: 0 }); R(330, 77, 7, 2, '#ffffff'); sbox(330, 85, 11, 5, RAMP.red, { r: 1 });
      const tx = 240, ty = 182;
      for (let k = 0; k < 4; k++) { const w = 4 + k * 4; R(tx - w / 2, ty + k * 6, w, 7, ['#1f7a3d', '#23914a', '#1f7a3d', '#196b33'][k]); }
      R(tx - 2, ty + 24, 4, 4, RAMP.wood[1]); P(tx, ty - 2, '#ffd23f'); R(tx - 1, ty - 1, 3, 1, '#ffd23f');
      [[tx - 3, ty + 8, '#ff3b3b'], [tx + 3, ty + 14, '#4aa8ff'], [tx - 5, ty + 20, '#ffd23f'], [tx + 5, ty + 21, '#ff3b3b']].forEach(([x, y, col], i) => P(x, y, ((T >> 2) + i) % 2 ? col : '#ffffff'));
      R(tx + 7, ty + 22, 6, 6, RAMP.red[2]); R(tx + 9, ty + 22, 2, 6, '#ffd23f');   // gift
    }
    if (h === 'halloween') {                                         // glowing jack-o'-lantern, bats, cobweb
      const px = 245, py = DESK - 11;
      sball(px, py + 5, 8, 6, RAMP.orange); R(px - 1, py - 3, 2, 3, RAMP.green[1]);
      const lit = T % 6 < 5 ? '#ffe27a' : '#ffb347'; R(px - 5, py + 2, 2, 2, lit); R(px + 3, py + 2, 2, 2, lit); R(px - 4, py + 7, 8, 1, lit); P(px - 2, py + 8, lit); P(px + 1, py + 8, lit);
      if ((S.bits || 16) !== 8) glow(px, py + 5, 12, 'rgba(255,170,60,.35)');
      for (let i = 0; i < 2; i++) { const bx = 130 + i * 50 + Math.round(Math.sin(T / 6 + i) * 12), by = 100 + Math.round(Math.cos(T / 5 + i) * 6), up = (T + i * 3) % 4 < 2;
        R(bx - 1, by, 3, 2, '#1a1020'); R(bx - 4, by + (up ? -1 : 1), 3, 1, '#1a1020'); R(bx + 2, by + (up ? -1 : 1), 3, 1, '#1a1020'); }
      for (let k = 0; k < 12; k++) { P(k, 24 + k, '#8888aa'); P(k * 2, 24, '#8888aa'); P(0, 24 + k * 2, '#8888aa'); }
    }
    if (h === 'easter') {                                            // basket of eggs on the floor
      const bx = 238, by = 198;
      sbox(bx - 10, by, 20, 10, RAMP.wood, { r: 1 }); for (let k = -9; k < 10; k += 3) R(bx + k, by + 2, 1, 7, RAMP.wood[2]);
      for (let k = 0; k < 13; k++) P(bx - 10 + k + 3, by - 8 + Math.abs(k - 6), RAMP.wood[3]);
      [['#ffb0d8', -6], ['#b0e0ff', -1], ['#fff2a0', 4]].forEach(([col, dx]) => { sball(bx + dx, by - 1, 2, 3, [col, col, col, col, '#ffffff', '#ffffff']); });
    }
    if (h === 'thanks') { sball(245, DESK - 6, 7, 5, RAMP.orange); R(244, DESK - 13, 2, 3, RAMP.wood[1]); }
    if (h === 'newyear') for (let i = 0; i < 18; i++) {             // falling confetti
      const x = (i * 53 + T * (1 + i % 3)) % 400, y = (i * 37 + T * 2) % 200; P(x, y, cols[i % cols.length]); P(x + 1, y + 1, cols[(i + 1) % cols.length]);
    }
  }

  /* ---------- frame ---------- */

  /* ---------- 8 / 16 / 32-bit looks: the same scene, finished three ways ---------- */
  // NES-style palette for 8-bit
  const NES = ['#000000','#fcfcfc','#bcbcbc','#7c7c7c','#a4e4fc','#3cbcfc','#0078f8','#0000fc','#b8b8f8','#6888fc','#0058f8','#0000bc',
    '#d8b8f8','#9878f8','#6844fc','#4428bc','#f8b8f8','#f878f8','#d800cc','#940084','#f8a4c0','#f85898','#e40058','#a80020',
    '#f0d0b0','#f87858','#f83800','#a81000','#fce0a8','#fca044','#e45c10','#881400','#f8d878','#f8b800','#ac7c00','#503000',
    '#d8f878','#b8f818','#00b800','#007800','#b8f8b8','#58d854','#00a800','#006800','#b8f8d8','#58f898','#00a844','#005800',
    '#00fcfc','#00e8d8','#008888','#004058','#f8d8f8','#787878'].map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const nesCache = new Map();
  function nesNearest(r, g, b) {
    const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
    let v = nesCache.get(key); if (v !== undefined) return v;
    let best = 0, bd = 1e9;
    for (let i = 0; i < NES.length; i++) { const [R2, G2, B2] = NES[i], d = (r - R2) ** 2 * 3 + (g - G2) ** 2 * 4 + (b - B2) ** 2 * 2; if (d < bd) { bd = d; best = i; } }
    const [R2, G2, B2] = NES[best]; v = 255 << 24 | B2 << 16 | G2 << 8 | R2; nesCache.set(key, v); return v;
  }
  const lo8 = document.createElement('canvas'); lo8.width = LW; lo8.height = LH;
  const c8 = lo8.getContext('2d', { willReadFrequently: true });
  function finish8(ctx) {
    // NES-style: same pixel grid as the 16-bit scene, but only NES colors. In-between shades become a 2-color
    // checker dither (as NES games did), and the darkest wall tones lift to deep navy instead of flat black.
    const img = c.getImageData(0, 0, LW, LH), d = img.data, u = new Uint32Array(d.buffer);
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const i = y * LW + x, o = i * 4;
      const e = nes2(d[o], d[o + 1], d[o + 2]);
      u[i] = e.t > BAYER8[(y & 3) * 4 + (x & 3)] ? e.b : e.a;
    }
    c8.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(lo8, 0, 0, LW * 2, LH * 2);
  }
  const BAYER8 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const NES8 = NES.filter(([r, g, b]) => !(r === 0 && g === 0 && b === 0)).concat([[0, 0, 0], [16, 16, 40], [28, 28, 60]]);   // + two deep navies for the night wall
  const nes2Cache = new Map();
  // the two closest palette colors and how far the color sits between them (0 = first, 1 = second)
  function nes2(r, g, b) {
    const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
    let v = nes2Cache.get(key); if (v) return v;
    const lum = (r * 3 + g * 4 + b * 2) / 9, m = (r + g + b) / 3, k = 1.2;     // a little more color, like NES art
    const R0 = Math.max(0, Math.min(255, m + (r - m) * k)), G0 = Math.max(0, Math.min(255, m + (g - m) * k)), B0 = Math.max(0, Math.min(255, m + (b - m) * k));
    let a = 0, ad = 1e9, bb = 0, bd = 1e9;
    for (let j = 0; j < NES8.length; j++) {
      const [R2, G2, B2] = NES8[j], dd = (R0 - R2) ** 2 * 3 + (G0 - G2) ** 2 * 4 + (B0 - B2) ** 2 * 2;
      if (dd < ad) { bd = ad; bb = a; ad = dd; a = j; } else if (dd < bd) { bd = dd; bb = j; }
    }
    const pa = NES8[a], pb = NES8[bb];
    // only dither when the color is truly in between (stops noise on flat areas)
    const t = bd > ad * 4 ? 0 : Math.sqrt(ad) / (Math.sqrt(ad) + Math.sqrt(bd));
    const pack = p => (255 << 24 | p[2] << 16 | p[1] << 8 | p[0]) >>> 0;
    v = { a: pack(pa), b: pack(pb), t: lum < 0 ? 0 : t }; nes2Cache.set(key, v); return v;
  }
  // 32-bit: Scale2x (EPX) doubles every sprite with smooth diagonal edges, then a soft bloom and richer light
  const hi = document.createElement('canvas'); hi.width = LW * 2; hi.height = LH * 2;
  const ch = hi.getContext('2d');
  const hiImg = ch.createImageData(LW * 2, LH * 2), hu = new Uint32Array(hiImg.data.buffer);
  const bl = document.createElement('canvas'); bl.width = LW / 4; bl.height = LH / 4;
  const cb = bl.getContext('2d');
  function finish32(ctx) {
    const src = new Uint32Array(c.getImageData(0, 0, LW, LH).data.buffer), W = LW, W2 = LW * 2;
    for (let y = 0; y < LH; y++) for (let x = 0; x < W; x++) {
      const P0 = src[y * W + x];
      const A = y > 0 ? src[(y - 1) * W + x] : P0, B = x < W - 1 ? src[y * W + x + 1] : P0;
      const C = x > 0 ? src[y * W + x - 1] : P0, D = y < LH - 1 ? src[(y + 1) * W + x] : P0;
      let e1 = P0, e2 = P0, e3 = P0, e4 = P0;
      if (C === A && C !== D && A !== B) e1 = A;
      if (A === B && A !== C && B !== D) e2 = B;
      if (D === C && D !== B && C !== A) e3 = C;
      if (B === D && B !== A && D !== C) e4 = D;
      const o = y * 2 * W2 + x * 2;
      hu[o] = e1; hu[o + 1] = e2; hu[o + W2] = e3; hu[o + W2 + 1] = e4;
    }
    ch.putImageData(hiImg, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(hi, 0, 0);
    // soften: a smooth (bilinear) copy on top, so it looks pre-rendered instead of pixel-sharp
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.35; ctx.drawImage(lo, 0, 0, LW * 2, LH * 2); ctx.restore();
    // bloom: a tiny blurred copy of the bright parts, added on top
    cb.imageSmoothingEnabled = true; cb.clearRect(0, 0, bl.width, bl.height); cb.drawImage(lo, 0, 0, bl.width, bl.height);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.3;
    ctx.drawImage(bl, 0, 0, LW * 2, LH * 2); ctx.restore();
    // soft top light and a smoother vignette
    const g = ctx.createLinearGradient(0, 0, 0, LH * 2); g.addColorStop(0, 'rgba(120,150,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.10)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, LW * 2, LH * 2);
  }

  const lastBot = { x: 92, y: 93 };     // low-res position, read by the thought bubble
  function draw(ctx, state, tick, apps) {
    S = state; T = tick; APPS = apps;
    if (!bgCache) { bgCache = layer(drawBackground); deskCache = layer(drawDeskLayer); }
    c.drawImage(bgCache, 0, 0);
    drawGlass();
    drawArt();
    const mood = moodNow(), onPanel = S.tab !== 'home';
    const app = APPS[S.app] || APPS.other || { color: '#8b8b9a', prop: 'mug' };
    brain(performance.now(), mood, onPanel);
    const bx = (onPanel ? 62 : 92) + Math.round(M.x), by = DESK - BH + 8;
    lastBot.x = bx; lastBot.y = by;
    drawBot(bx, by, mood, app.color);
    c.drawImage(deskCache, 0, 0);
    let prop = app.prop;
    if (S.tab === 'focus') prop = 'clock';
    if (S.tab === 'music') prop = 'record';
    (PROPS[prop] || propMug)(onPanel ? 150 : 196, app.color);
    const nowE = performance.now();
    effects(nowE); decorations(); drawHeld(); drawBall(nowE);
    // warm lamp light and a soft vignette
    if ((S.bits || 16) !== 8) {           // 8-bit has no soft light: it would turn into brown blocks
      if (M.lampOn) {
      const lg = c.createRadialGradient(355, 128, 2, 355, 150, 70); lg.addColorStop(0, 'rgba(255,190,110,.20)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = lg; c.fillRect(280, 120, 120, 60);
      }
      const vg = c.createRadialGradient(200, 110, 120, 200, 120, 260); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
      c.fillStyle = vg; c.fillRect(0, 0, LW, LH);
    }
    const bits = S.bits || 16;
    if (bits === 8) finish8(ctx);
    else if (bits === 32) finish32(ctx);
    else { ctx.imageSmoothingEnabled = false; ctx.drawImage(lo, 0, 0, LW * 2, LH * 2); }
  }
  root.ThingyScene = { draw, wxNow, bot: () => lastBot, artLayout: a => (a && a.img && a.img.width ? artLayout(a) : null) };
})(window);
