// @ts-nocheck
// Same renderer as mockup/scene16.js (keep the two in sync).
import { APPS } from './data';
import { pcDate } from './clock';
import { vibeOf } from './vibe';
import { AV, avMood, drawAv } from './avatars';
const root: any = {};
/* Thingy 16-bit scene.
   Draws at 400x240 "game pixels" and scales 2x to the 800x480 screen.
   Uses color ramps (6 tones per material), selective outlines and dithering.
   API: ThingyScene.draw(ctx800x480, state, tick, APPS) */
(function (root) {
  const LW = 400, LH = 240, DESK = 165;          // low-res size, desk top line
  const lo = document.createElement('canvas'); lo.width = LW; lo.height = LH;
  let c = lo.getContext('2d', { willReadFrequently: true });
  const loctx = c;
  // 64-bit and HD draw every asset again at full screen size (800x480), with smooth shapes, not pixels.
  const hc = document.createElement('canvas'); hc.width = LW * 2; hc.height = LH * 2;
  const hctx = hc.getContext('2d');
  let HI = 0;            // 0 = pixel looks, 64 = N64 style, 4096 = HD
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
  const R = (x, y, w, h, col) => { c.fillStyle = col; if (HI) c.fillRect(x, y, w, h); else c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const P = (x, y, col) => R(x, y, 1, 1, col);
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  // vertical gradient between two colors with ordered dithering (classic 16-bit sky / wall)
  function ditherV(x, y, w, h, colA, colB, steps = 4) {
    if (HI) { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, colA); g.addColorStop(1, colB); c.fillStyle = g; c.fillRect(x, y, w, h); return; }
    for (let i = 0; i < h; i++) {
      const t = i / Math.max(1, h - 1) * 16;
      for (let j = 0; j < w; j++) P(x + j, y + i, BAYER[(y + i) & 3][(x + j) & 3] < t ? colB : colA);
    }
  }
  function ditherV2(x, y, w, h, cols) {          // multi-band gradient, dithered between bands
    if (HI) { const g = c.createLinearGradient(0, y, 0, y + h); cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col)); c.fillStyle = g; c.fillRect(x, y, w, h); return; }
    const band = h / (cols.length - 1);
    for (let k = 0; k < cols.length - 1; k++) ditherV(x, Math.round(y + k * band), w, Math.round(band) + 1, cols[k], cols[k + 1]);
  }
  // rounded, shaded box with a selective outline (darkest tone of its own ramp)
  function rrect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  // Smooth shaded box for 64-bit (gouraud: one soft blend, rounder) and HD (soft light, thin outline, gloss).
  function sboxHi(x, y, w, h, ramp, o) {
    const r = HI === 64 ? Math.max(1.5, (o.r ?? 1) * 1.6) : Math.max(0.8, (o.r ?? 1) * 1.3);
    const g = c.createLinearGradient(x, y, x + w * 0.25, y + h);
    if (HI === 64) { g.addColorStop(0, ramp[4]); g.addColorStop(0.5, ramp[4]); g.addColorStop(0.5, ramp[3]); g.addColorStop(0.82, ramp[3]); g.addColorStop(0.82, ramp[2]); g.addColorStop(1, ramp[2]); }
    else { g.addColorStop(0, ramp[o.shine ? 5 : 4]); g.addColorStop(0.35, ramp[3]); g.addColorStop(1, ramp[2]); }
    rrect(x, y, w, h, r); c.fillStyle = g; c.fill();
    if (o.outline !== false) { c.lineWidth = HI === 64 ? 1 : 0.5; c.strokeStyle = ramp[0]; rrect(x - 0.25, y - 0.25, w + 0.5, h + 0.5, r + 0.25); c.stroke(); }
    if (h > 3 && w > 3 && o.shine !== false) {           // gloss on the top edge
      c.save(); rrect(x, y, w, h, r); c.clip();
      const gl = c.createLinearGradient(0, y, 0, y + Math.min(h, 8)); gl.addColorStop(0, HI === 64 ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.22)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gl; c.fillRect(x, y, w, Math.min(h, 8)); c.restore();
    }
  }
  function sbox(x, y, w, h, ramp, o = {}) {
    if (HI) return sboxHi(x, y, w, h, ramp, o);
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
    if (HI) {
      const g = c.createRadialGradient(cx - rx * 0.4, cy - ry * 0.45, 0, cx, cy, Math.max(rx, ry) * 1.15);
      if (HI === 64) { g.addColorStop(0, ramp[5]); g.addColorStop(0.3, ramp[5]); g.addColorStop(0.3, ramp[4]); g.addColorStop(0.62, ramp[4]); g.addColorStop(0.62, ramp[3]); g.addColorStop(0.86, ramp[3]); g.addColorStop(0.86, ramp[2]); g.addColorStop(1, ramp[2]); }
      else { g.addColorStop(0, ramp[5]); g.addColorStop(0.3, ramp[4]); g.addColorStop(0.75, ramp[3]); g.addColorStop(1, ramp[2]); }
      c.beginPath(); c.ellipse(cx, cy, rx + 0.5, ry + 0.5, 0, 0, Math.PI * 2); c.fillStyle = g; c.fill();
      if (o.outline !== false) { c.lineWidth = HI === 64 ? 1 : 0.5; c.strokeStyle = ramp[0]; c.stroke(); }
      return;
    }
    for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d <= 1) {
        const l = (-x / rx * 0.6 - y / ry * 0.8);
        const k = l > 0.55 ? 5 : l > 0.15 ? 4 : l > -0.35 ? 3 : l > -0.75 ? 2 : 1;
        P(cx + x, cy + y, ramp[k]);
      } else if (o.outline !== false && (x * x) / ((rx + 1) * (rx + 1)) + (y * y) / ((ry + 1) * (ry + 1)) <= 1) P(cx + x, cy + y, ramp[0]);
    }
  }
  function disc(cx, cy, r, col) { if (HI) { c.beginPath(); c.arc(cx, cy, r + 0.5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); return; } for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, 2 * w + 1, 1, col); } }
  const glow = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
  // 4x5 pixel font for small "z" and "!" marks
  const GLYPH = { z: ['1111', '0001', '0010', '0100', '1111'], '!': ['1', '1', '1', '0', '1'] };
  const glyph = (ch, x, y, col, s = 1) => HI ? (c.font = `900 ${5 * s + 1}px sans-serif`, c.textBaseline = 'top', c.fillStyle = col, c.fillText(ch === 'z' ? 'z' : '!', x, y - s * 0.5)) : GLYPH[ch].forEach((row, i) => [...row].forEach((b, j) => b === '1' && R(x + j * s, y + i * s, s, s, col)));

  /* ---------- static layers, drawn once and cached ---------- */
  let bgCache = null, deskCache = null;
  function layer(fn) { const k = HI ? 2 : 1, cv = document.createElement('canvas'); cv.width = LW * k; cv.height = LH * k; const save = c; const lc = cv.getContext('2d'); lc.setTransform(k, 0, 0, k, 0, 0); swap(lc); fn(); swap(save); return cv; }
  function swap(ctx) { c = ctx; }
  let backCv = null;                                   // one reused canvas for the lighter back copy of the bot
  function backLayer(fn) {
    const k = HI ? 2 : 1; if (!backCv) backCv = document.createElement('canvas');
    if (backCv.width !== LW * k) { backCv.width = LW * k; backCv.height = LH * k; }
    const save = c, lc = backCv.getContext('2d'); lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, backCv.width, backCv.height);
    lc.setTransform(k, 0, 0, k, 0, 0); swap(lc); fn(); swap(save);
    lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalCompositeOperation = 'source-atop'; lc.fillStyle = 'rgba(255,255,255,.34)'; lc.fillRect(0, 0, backCv.width, backCv.height); lc.globalCompositeOperation = 'source-over';
    return backCv;
  }

  // Room themes: a wall pattern over the plain wall, floor colors, and a few things that move.
  const ROOMFLOOR = { dungeon: ['#3d404c', '#30323c', '#1b1c23'], ship: ['#2a3445', '#222a39', '#121824'], cabin: ['#5a3a22', '#4a2f1b', '#2c1b10'] };
  const hash2 = (a, b) => ((a * 73856093) ^ (b * 19349663)) >>> 0;
  function roomWall() {
    const r = S.room, bot = 206;
    if (r === 'dungeon') {                                                 // stone blocks
      R(0, 0, LW, bot, '#15161c');
      for (let row = 0, y = 0; y < bot; row++, y += 13) for (let x = (row % 2 ? -15 : 0); x < LW; x += 30) {
        const h = hash2(row, x + 40), w = 29, col = ['#2a2c37', '#2f313d', '#262832', '#333644'][h % 4];
        R(x, y, w, 12, col); R(x, y, w, 1, '#3d4050'); R(x, y + 11, w, 1, '#1e2028');
        if (h % 7 === 0) { P(x + 8, y + 5, '#1e2028'); P(x + 9, y + 6, '#1e2028'); P(x + 10, y + 6, '#1e2028'); }       // a crack
        if (h % 11 === 0) R(x + 16, y + 9, 5, 2, '#2f5a3a');                                                              // moss
      }
      [[112, 92], [262, 92]].forEach(([x, y]) => { R(x, y, 2, 12, '#5a4326'); R(x - 2, y - 2, 6, 3, '#6b6f80'); R(x - 3, y + 9, 8, 2, '#3a3c48'); });   // torch holders (the flames move: roomLive)
    }
    if (r === 'ship') {                                                    // metal panels and a light strip
      R(0, 0, LW, bot, '#18202d');
      for (let x = 0; x < LW; x += 50) { R(x, 0, 1, bot, '#0e141d'); R(x + 1, 0, 1, bot, '#243044'); [[4, 6], [45, 6], [4, 198], [45, 198], [4, 106], [45, 106]].forEach(([dx, dy]) => P(x + dx, dy, '#3a4a66')); }
      R(0, 102, LW, 1, '#0e141d'); R(0, 103, LW, 1, '#243044');
      R(0, 110, LW, 2, '#1f6f78'); R(0, 111, LW, 1, '#39d0c8');
      for (let x = 20; x < LW; x += 100) { R(x, 180, 18, 8, '#0e141d'); for (let k = 0; k < 4; k++) R(x + 2 + k * 4, 182, 2, 4, '#243044'); }   // vents
    }
    if (r === 'cabin') {                                                   // logs
      for (let row = 0, y = 0; y < bot; row++, y += 12) {
        R(0, y, LW, 12, row % 2 ? '#4a301c' : '#523620'); R(0, y, LW, 2, '#6a4628'); R(0, y + 10, LW, 2, '#2c1b10');
        for (let x = (row * 67) % 90; x < LW; x += 90 + (row % 3) * 20) { R(x, y + 4, 5, 3, '#2c1b10'); P(x + 2, y + 5, '#6a4628'); R(x + 9, y + 5, 14, 1, '#3a2515'); }   // knots and grain
      }
    }
  }
  function roomLive() {                                 // drawn each frame, after the cached wall
    const r = S.room;
    if (r === 'dungeon') [[112, 92], [262, 92]].forEach(([x, y], i) => {
      const k = (T + i * 2) % 4, h = [7, 9, 8, 10][k], dx = [0, 1, 0, -1][k];
      R(x - 1 + dx, y - 3 - h, 4, h, '#ff8a1f'); R(x + dx, y - 1 - h, 2, h - 2, '#ffd23f'); P(x + dx, y - 4 - h, '#ff5a1f'); R(x - 2, y - 5, 6, 3, '#ff8a1f');
    });
    if (r === 'ship') for (let i = 0; i < 5; i++) R(30 + i * 80, 111, 6, 1, (T + i * 3) % 16 < 8 ? '#b8fff8' : '#39d0c8');
  }
  function drawBackground() {
    if (HI) return drawBackgroundHi();
    // wall: dark gradient, dithered; faint wallpaper stripes; baseboard
    ditherV2(0, 0, LW, DESK + 40, ['#101016', '#14141c', '#191922', '#1d1d28']);
    for (let x = 6; x < LW; x += 24) for (let y = 0; y < DESK; y += 2) P(x, y, (y >> 1) % 3 ? '#1a1a24' : '#16161f');
    ditherV(0, DESK + 40, LW, LH - DESK - 40, '#121218', '#0c0c10');
    roomWall();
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
    if (HI) return drawDeskLayerHi();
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
    const h = pcDate().getHours(), W = S.weather || {};
    const kind = S.wxTest || W.kind || 'clear';
    const day = S.dayTest !== '' && S.dayTest != null ? S.dayTest === '1' : (W.isDay ?? (h >= 7 && h < 19));
    const temp = S.tempTest !== '' && S.tempTest != null ? +S.tempTest : W.temp;
    return { kind, day, temp };
  }
  function drawGlass() {
    if (HI) return drawGlassHi();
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
    if (M.act && M.act.kind === 'mail') return M.pose === 'catch' ? 'surprised' : 'normal';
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
    if (HI) { c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); c.fillStyle = col; c.fill(); return; }
    for (let i = 0; i < h; i++) {
      const t = (i + 0.5) / h * 2 - 1, half = Math.round((w / 2) * Math.sqrt(1 - t * t * 0.85));
      R(x + w / 2 - half, y + i, half * 2, 1, col);
    }
  }
  function arc(x, y, w, h, col, up, thick = 1) {      // smile (up=false) or ^ (up=true)
    if (HI) {
      c.beginPath(); c.lineWidth = thick * 1.1; c.lineCap = 'round'; c.strokeStyle = col;
      const y0 = up ? y + h + thick / 2 : y + thick / 2, y1 = up ? y - h + thick / 2 : y + 2 * h + thick / 2;
      c.moveTo(x + 0.5, y0); c.quadraticCurveTo(x + w / 2, y1, x + w - 0.5, y0); c.stroke(); return;
    }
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
    const line = (x1, y1, x2, y2, col, t = 2) => { if (HI) { c.beginPath(); c.lineWidth = t; c.lineCap = 'round'; c.strokeStyle = col; c.moveTo(x1 + t / 2, y1 + t / 2); c.lineTo(x2 + t / 2, y2 + t / 2); c.stroke(); return; } const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)); for (let i = 0; i <= n; i++) R(Math.round(x1 + (x2 - x1) * i / n), Math.round(y1 + (y2 - y1) * i / n), t, t, col); };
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
      water: [{ go: avNow() ? 128 : 106 }, { pose: 'water', ms: 3500 }, { pose: 'none', ms: 600, on: n => { M.plantHappy = n; } }],
      lamp: [{ go: 178 }, { pose: 'press', ms: 700, on: n => { M.lampOn = !M.lampOn; M.click = n; } }, { pose: 'none', ms: 500 }],
      charge: [{ go: lo }, { pose: 'charge', ms: 8000 }],
      // a new email: an envelope flies in, Thingy catches it, opens it, reads the letter, and is happy
      mail: [{ pose: 'catch', ms: 1100, on: n => { M.mailFly = n; } }, { pose: 'mailhold', ms: 1100 }, { pose: 'mail', ms: 5200 },
        { pose: 'none', ms: 1200, on: n => { S.celebrateUntil = n + 1200; } }],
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
  function ctxPose(mood) {
    if (mood === 'sleep') return null;
    const playing = !!(S.music && S.music.playing);
    if (playing && (S.tab === 'music' || S.app === 'ytmusic' || S.app === 'youtube')) return 'dj';
    if (S.tab === 'focus' && S.timer && S.timer.running) return 'code';
    const prop = (APPS[S.app] || {}).prop;
    if (prop === 'laptop' || S.app === 'premiere') return 'code';
    if (S.app === 'game') return 'game';
    if (playing) return 'dj';
    return null;
  }
  function brain(now, mood, onPanel) {
    const [lo, hi] = onPanel ? [-38, 10] : [-55, 16];
    const calm = mood === 'sleep' || (S.timer && S.timer.running && S.timer.mode === 'focus');   // stays put while you focus
    // a new app in front: hop twice, raise both arms, sparkles, then walk over to the prop
    if (M.lastApp !== null && S.app !== M.lastApp && mood !== 'sleep') { M.react = now; M.target = hi; M.next = now + 4000; }
    M.lastApp = S.app;
    const reacting = now - M.react < 1600;
    const focusOn = S.timer && S.timer.running && S.timer.mode === 'focus';
    if (S.mailAt && S.mailAt !== M.mailSeen) { M.mailSeen = S.mailAt; if (!focusOn && now - S.mailAt < 5000) { M.act = null; M.react = 0; startAct('mail', now, onPanel); } }
    const mailing = M.act && M.act.kind === 'mail';
    if (M.act && !mailing && (reacting || calm || ((M.act.kind === 'water' || M.act.kind === 'lamp') && onPanel))) { M.act = null; M.pose = null; }
    if (mailing && focusOn) { M.act = null; M.pose = null; }
    if (S.actTest && !M.act && !M.testDone && !reacting) { M.testDone = true; startAct(S.actTest, now, onPanel); }
    // context work: DJ while music plays, type on a keyboard in work apps, play a game pad in games
    const ctx = ctxPose(mood);
    M.phones = !!(S.music && S.music.playing) && mood !== 'sleep';
    if (M.act) runAct(now);
    else M.pose = reacting ? null : ctx;
    if (M.act) {}
    else if (!reacting && !calm && now > M.next && now - M.lastAct > (ctx ? 90000 : 25000) && Math.random() < (ctx ? 0.12 : 0.3)) pickAct(now, onPanel);
    else if (!reacting && !calm && now > M.next) {
      const r = Math.random();
      if (r < 0.45 && !ctx) M.target = Math.round(lo + Math.random() * (hi - lo));        // walk somewhere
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
    if (HI) return sparklesHi(cx, cy, col, age);
    const r = 10 + age / 40;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + age / 400, x = Math.round(cx + Math.cos(a) * r * 1.4), y = Math.round(cy + Math.sin(a) * r);
      const s = (T + i) % 2 ? 1 : 2;
      R(x - s, y, 2 * s + 1, 1, col); R(x, y - s, 1, 2 * s + 1, col); P(x, y, '#ffffff');
    }
  }

  // Costumes: now and then the bot dresses up for a short time. Plain boxes, so they are the same in every look.
  function costume(X, Y) {
    const k = S.costume; if (!k) return;
    const lx = X + 9, ly = Y + 9, K = '#0b0b10';
    if (k === 'wizard') {                                // round glasses, a scar, a striped scarf
      [lx + 6, lx + 24].forEach(gx => { R(gx + 2, ly + 5, 8, 1, K); R(gx + 2, ly + 16, 8, 1, K); R(gx, ly + 7, 1, 8, K); R(gx + 11, ly + 7, 1, 8, K); P(gx + 1, ly + 6, K); P(gx + 10, ly + 6, K); P(gx + 1, ly + 15, K); P(gx + 10, ly + 15, K); });
      R(lx + 18, ly + 10, 6, 1, K);
      [[0, 0], [-1, 1], [0, 2], [1, 2], [0, 3], [-1, 4]].forEach(([dx, dy]) => P(lx + 33 + dx, ly + 1 + dy, '#b3261e'));
      for (let i = 0; i < 10; i++) R(Math.round(X - 1 + i * 6.2), Y + 44, 7, 6, i % 2 ? '#e0a020' : '#8a1620');        // the scarf, high on the body so the desk does not hide it
      for (let i = 0; i < 4; i++) R(X - 5, Y + 46 + i * 4, 6, 4, i % 2 ? '#8a1620' : '#e0a020');
    }
    if (k === 'suit') {                                  // long dark hair, a short beard, black suit with a tie
      R(X + 3, Y - 3, BW - 6, 5, K); R(X + 8, Y - 5, BW - 16, 2, K); R(X - 1, Y, 5, 34, K); R(X + BW - 4, Y, 5, 34, K); R(X - 2, Y + 30, 3, 8, K); R(X + BW - 1, Y + 30, 3, 8, K);
      for (let y = 0; y < 7; y++) for (let x = (y % 2); x < 30 - y * 2; x += 2) P(lx + 6 + y + x, ly + 27 + y, 'rgba(10,10,16,.55)');
      R(X + 1, Y + 45, BW - 2, BH - 46, '#101016');
      for (let i = 0; i < 6; i++) { R(X + 30 - (6 - i) * 2, Y + 45 + i, (6 - i) * 4, 1, '#e8e8ee'); P(X + 29 - (6 - i) * 2, Y + 45 + i, '#3a3a48'); P(X + 30 + (6 - i) * 2, Y + 45 + i, '#3a3a48'); }
      R(X + 28, Y + 45, 4, 2, K); R(X + 29, Y + 47, 2, 4, K);
    }
    if (k === 'shades') {                                // small dark glasses, a long black coat, green code in the air
      [lx + 7, lx + 25].forEach(gx => { R(gx, ly + 9, 10, 5, K); R(gx + 1, ly + 14, 8, 1, K); R(gx + 1, ly + 10, 3, 1, '#4a4a5a'); });
      R(lx + 17, ly + 10, 8, 1, K);
      R(X + 1, Y + 45, BW - 2, BH - 46, '#0e0e13'); R(X + 29, Y + 45, 2, BH - 46, '#2a2a36'); R(X - 3, Y + 43, 10, 3, '#0e0e13'); R(X + BW - 7, Y + 43, 10, 3, '#0e0e13');   // coat with a high collar
      R(X - 4, Y + 46, 5, 46, '#0e0e13'); R(X + BW - 1, Y + 46, 5, 46, '#0e0e13'); R(X - 5, Y + 88, 3, 6, '#0e0e13'); R(X + BW + 2, Y + 88, 3, 6, '#0e0e13');
      for (let i = 0; i < 8; i++) { const cx = X - 26 + i * 16 + (i > 3 ? 8 : 0), cy = Y - 14 + ((T * 3 + i * 23) % 70); if (cx > X - 6 && cx < X + BW + 4) continue; R(cx, cy, 1, 3, '#39ff6a'); R(cx, cy - 5, 1, 3, '#1f9a3d'); R(cx, cy - 10, 1, 2, '#0f5a22'); }
    }
    if (k === 'pirate') {                                // hat with a skull, an eye patch
      R(X + 2, Y - 3, BW - 4, 5, K); R(X + 8, Y - 9, BW - 16, 6, K); R(X + 14, Y - 13, BW - 28, 4, K); R(X - 2, Y - 1, 6, 3, K); R(X + BW - 4, Y - 1, 6, 3, K);
      R(X + 27, Y - 9, 6, 5, '#e8e8ee'); P(X + 28, Y - 7, K); P(X + 31, Y - 7, K); R(X + 28, Y - 4, 4, 1, '#e8e8ee');
      R(lx + 25, ly + 7, 10, 9, K); for (let i = 0; i < 42; i++) P(lx + i, ly + 2 + Math.round(i * 0.14), K);
    }
    if (k === 'cowboy') {                                // wide hat, red bandana
      const H = ['#3a2412', '#6b4423', '#8a5a2e', '#a8733c'];
      R(X - 8, Y - 2, BW + 16, 4, H[1]); R(X - 8, Y - 2, BW + 16, 1, H[3]); R(X - 10, Y - 4, 6, 3, H[1]); R(X + BW + 4, Y - 4, 6, 3, H[1]);
      R(X + 10, Y - 14, BW - 20, 12, H[2]); R(X + 12, Y - 16, BW - 24, 3, H[2]); R(X + 24, Y - 16, 12, 2, H[1]); R(X + 10, Y - 5, BW - 20, 3, H[0]);
      for (let i = 0; i < 14; i++) R(X + 16 + i, Y + 49 + Math.min(i, 13 - i) , 28 - 2 * i > 0 ? 1 : 0, 1, '#c8242c'); for (let i = 0; i < 8; i++) R(X + 16 + i, Y + 49 + i, 28 - 2 * i, 1, '#c8242c'); P(X + 24, Y + 52, '#fff'); P(X + 34, Y + 52, '#fff'); P(X + 29, Y + 54, '#fff');
    }
    if (k === 'detective') {                             // checked cap with two peaks, a pipe
      const D = ['#4a3a24', '#7a6240', '#96794f'];
      R(X + 6, Y - 10, BW - 12, 11, D[1]); R(X + 10, Y - 13, BW - 20, 3, D[1]); R(X - 3, Y - 2, 12, 3, D[0]); R(X + BW - 9, Y - 2, 12, 3, D[0]);
      for (let y = Y - 10; y < Y; y += 3) for (let x = X + 7 + ((y - Y) % 2 ? 3 : 0); x < X + BW - 8; x += 6) R(x, y, 3, 2, D[2]);
      R(X + 27, Y - 15, 6, 2, D[0]);
      R(lx + 36, ly + 27, 9, 2, '#3a2412'); R(lx + 43, ly + 23, 5, 6, '#5a3a1c'); const sm = T % 8; P(lx + 45, ly + 20 - sm, 'rgba(200,200,210,.7)'); P(lx + 46, ly + 16 - sm, 'rgba(200,200,210,.4)');
    }
  }
  // A small picture of one avatar, for the pick screen. Drawn one time per avatar and look.
  const thumbs = {};
  function thumb(key) {
    if (!S || !c) return null;
    const id = key + '|' + (S.bits || 16); if (thumbs[id]) return thumbs[id];
    const was = S.avatar, cos = S.costume, bp = M.backPass, od = M.onDesk, hop = M.hop;
    S.avatar = key; S.costume = ''; M.backPass = 1; M.thumb = 1; M.onDesk = 1; M.hop = 0;
    let cv; try { cv = layer(() => { skinOn(); drawBot(20, 22, 'normal', '#8b8b9a'); skinOff(); }); } finally { S.avatar = was; S.costume = cos; M.backPass = bp; M.thumb = 0; M.onDesk = od; M.hop = hop; }
    const k = HI ? 2 : 1, out = document.createElement('canvas'); out.width = 100 * k; out.height = 120 * k;
    out.getContext('2d').drawImage(cv, 0, 0, 100 * k, 120 * k, 0, 0, 100 * k, 120 * k);
    return thumbs[id] = out;
  }
  function drawBot(X, Y, mood, appColor) {
    const chr = charNow(); if (chr) { if (depthOn() && !M.onDesk) { M.bx = X; M.by = Y; M.earCol = earColor(mood, appColor); return; } return drawChar(chr, X, Y, mood, appColor); }
    const B = RAMP.slate;
    const bob = (mood === 'music' || mood === 'happy') ? (T % 4 < 2 ? 0 : -2) : (T % 16 < 8 ? 0 : -1);   // breathing
    if (depthOn() && !M.backPass) {                    // raised view: the bot has depth. A lighter copy, a little higher, is its top face.
      M.backPass = 1; const cv = backLayer(() => drawBot(X, Y - 4, mood, appColor)); M.backPass = 0;
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(cv, 0, 0); c.restore();
      const fy = DESK + 39;                              // shadow on the floor under the boots
      if (HI) ell(X + 28, fy, 27, 3.2, 'rgba(0,0,0,.36)'); else { R(X + 6, fy - 1, 46, 3, 'rgba(0,0,0,.40)'); R(X + 2, fy, 54, 1, 'rgba(0,0,0,.40)'); }
    }
    Y += bob - M.hop;
    topper(X, Y - 4);
    // legs and boots under the desk
    const step = M.walking ? 3 : mood === 'happy' && T % 4 >= 2 ? 3 : 0;
    const alt = M.walking ? (T % 4 < 2) : false;
    const cap = (x1, y1, x2, y2, w, ramp) => {          // smooth limb: a round-ended tube with light on one side
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineWidth = w + 1.2; c.strokeStyle = ramp[0]; c.stroke();
      const g = c.createLinearGradient(x1 - w, y1, x1 + w, y1); g.addColorStop(0, ramp[4]); g.addColorStop(0.5, ramp[3]); g.addColorStop(1, ramp[1]);
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineWidth = w; c.strokeStyle = HI === 64 ? ramp[3] : g; c.stroke();
    };
    [[X + 16, alt ? step : 0], [X + 37, alt ? 0 : step]].forEach(([lx, st]) => {
      const top = DESK + 12, len = 26 - st - M.hop;
      if (HI) {
        cap(lx + 2, top, lx + 2, top + len, 4, B);
        sball(lx + 2, top + 11, 2.6, 2, B);                                   // knee
        const by = top + len;
        sbox(lx - 5, by, 14, 6, RAMP.yellow, { r: 3 });
        c.fillStyle = RAMP.cream[4]; rrect(lx - 5.5, by + 5.5, 15, 2.5, 1.2); c.fill();
        c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(lx + 2, by + 9, 9, 1.2, 0, 0, Math.PI * 2); c.fill();
        return;
      }
      R(lx - 1, top, 6, len, B[0]); R(lx, top, 4, len, B[2]); R(lx, top, 1, len, B[4]); R(lx + 3, top, 1, len, B[1]);
      R(lx - 1, top + 10, 6, 2, B[1]);                                  // knee joint
      const by = top + len;
      sbox(lx - 5, by, 14, 6, RAMP.yellow, { r: 1 });
      R(lx - 5, by + 6, 14, 2, RAMP.cream[4]); R(lx - 6, by + 8, 16, 1, RAMP.cream[0]);
      P(lx - 2, by + 1, RAMP.yellow[5]); P(lx, by + 2, RAMP.yellow[1]); P(lx + 2, by + 2, RAMP.yellow[1]);
    });
    // arms (behind the body), hands are round mittens
    const armL = (x, y, h) => { if (HI) return cap(x + 2, y + 1, x + 2, y + h, 4, B); R(x - 1, y, 6, h, B[0]); R(x, y, 4, h, B[2]); R(x, y, 1, h, B[4]); };
    const armH = (x, y, w) => { if (HI) return cap(x + 1, y + 2, x + w, y + 2, 4, B); R(x, y - 1, w, 6, B[0]); R(x, y, w, 4, B[2]); R(x, y, w, 1, B[4]); R(x, y + 3, w, 1, B[1]); };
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
    } else if (pose === 'catch') {                                  // both arms up to catch the envelope
      armL(X - 8, Y + 18, ay - Y - 12); hand(X - 6, Y + 14); armL(X + BW + 3, Y + 18, ay - Y - 12); hand(X + BW + 5, Y + 14);
    } else if (pose === 'book' || pose === 'mail' || pose === 'mailhold' || pose === 'charge' || pose === 'dj' || pose === 'code' || pose === 'game') {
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
    const ec = earColor(mood, appColor), er = rampOf(ec); M.earCol = ec;
    [[X + BW, 1], [X - 7, -1]].forEach(([ex, side]) => {
      if (mood !== 'sleep') glow(ex + 3.5, Y + 26, 12, ec + '55');
      sbox(ex, Y + 18, 7, 16, er, { r: 1 });
      if (HI) {                                          // smooth glowing grille
        for (let k = 0; k < 3; k++) { const on = (k + (side > 0 ? 0 : 1)) === ((T >> 1) % 3); c.fillStyle = on ? er[5] : er[2]; rrect(ex + 1.2 + k * 1.9, Y + 20.5, 1, 11, 0.5); c.fill(); }
        return;
      }
      for (let k = 0; k < 3; k++) R(ex + 1 + k * 2, Y + 20, 1, 12, (k + (side > 0 ? 0 : 1)) === ((T >> 1) % 3) ? er[5] : er[2]);
      R(ex + (side > 0 ? 5 : 1), Y + 20, 1, 3, er[5]);   // shine
    });
    // four buttons on top
    for (let i = 0; i < 4; i++) sbox(X + 7 + i * 12, Y - 3, 9, 3, B, { r: 0 });
    // body
    sbox(X, Y, BW, BH, B, { r: 3 });
    if (HI) {                                            // smooth rim light and side shade
      const rg = c.createLinearGradient(X, 0, X + BW, 0); rg.addColorStop(0, 'rgba(255,255,255,.16)'); rg.addColorStop(0.12, 'rgba(255,255,255,0)'); rg.addColorStop(0.85, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,.28)');
      c.save(); rrect(X, Y, BW, BH, HI === 64 ? 5 : 4); c.clip(); c.fillStyle = rg; c.fillRect(X, Y, BW, BH); c.restore();
    } else {
    R(X + 2, Y + 3, 1, BH - 8, B[5]);                                   // long rim light
    ditherV(X + BW - 6, Y + 4, 4, BH - 8, B[3], B[2]);                  // soft shade on the right
    }
    // screen bezel and LCD
    const sx = X + 6, sy = Y + 6, sw = 48, sh = 42;
    sbox(sx, sy, sw, sh, RAMP.ink, { r: 1, shine: false });
    R(sx + 2, sy + 2, sw - 4, 1, RAMP.ink[0]);
    const lx = sx + 3, ly = sy + 3, lw = 42, lh = 36;
    ditherV2(lx, ly, lw, lh, [LCD[4], LCD[3], LCD[3], LCD[2]]);
    R(lx, ly, lw, 1, LCD[1]); R(lx, ly, 1, lh, LCD[1]);                 // inner shadow
    if (HI) { c.fillStyle = 'rgba(15,56,15,.10)'; for (let yy = 0.5; yy < lh; yy += HI === 64 ? 2 : 1.2) c.fillRect(lx, ly + yy, lw, 0.25); }   // fine LCD lines
    else for (let yy = 1; yy < lh; yy += 2) for (let xx = 1 + (yy >> 1) % 2; xx < lw; xx += 2) if (BAYER[yy & 3][xx & 3] > 13) P(lx + xx, ly + yy, LCD[2]);  // LCD texture
    if (pose === 'charge') battery(lx, ly, lw, lh);
    else face(lx + (pose === 'mail' ? Math.round(Math.sin(T / 2.2) * 2) : (M.gazeNow || 0)), ly, pose === 'book' || pose === 'mail' ? 'calm' : mood);   // the eyes go along the lines of the letter
    if (HI) {                                            // glass reflection over the screen
      c.save(); c.beginPath(); c.rect(lx, ly, lw, lh); c.clip();
      const gg = c.createLinearGradient(lx, ly, lx + lw, ly + lh); gg.addColorStop(0, 'rgba(255,255,255,.22)'); gg.addColorStop(0.35, 'rgba(255,255,255,.05)'); gg.addColorStop(0.36, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gg; c.fillRect(lx, ly, lw, lh); c.restore();
    } else { c.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 10; i++) c.fillRect(lx + 28 + i, ly + 2 + 0, 1, 1), c.fillRect(lx + 34 + i * 0.5, ly + 1 + i, 1, 1); }  // glass glint
    P(sx + 1, sy + 1, RAMP.gray[4]); P(sx + sw - 2, sy + 1, RAMP.gray[4]);   // screws
    // back button (cross), speaker holes, status lamp
    const cx = X + 15, cy = Y + 62;
    if (HI) {                                            // rounded cross pad and round speaker holes
      sbox(cx - 5.5, cy - 1.5, 12, 4, RAMP.ink, { r: 1.5 }); sbox(cx - 1.5, cy - 5.5, 4, 12, RAMP.ink, { r: 1.5 });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(X + 39 + i * 3, Y + 58 + j * 3, 0.9, 0, Math.PI * 2); c.fillStyle = B[0]; c.fill(); c.beginPath(); c.arc(X + 39.3 + i * 3, Y + 58.4 + j * 3, 0.5, 0, Math.PI * 2); c.fillStyle = B[4]; c.fill(); }
    } else {
    R(cx - 6, cy - 2, 13, 5, RAMP.ink[0]); R(cx - 2, cy - 6, 5, 13, RAMP.ink[0]);
    R(cx - 5, cy - 1, 11, 3, RAMP.ink[3]); R(cx - 1, cy - 5, 3, 11, RAMP.ink[3]); R(cx - 1, cy - 5, 3, 1, RAMP.ink[5]); R(cx - 5, cy - 1, 4, 1, RAMP.ink[5]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { P(X + 38 + i * 3, Y + 57 + j * 3, B[0]); P(X + 39 + i * 3, Y + 58 + j * 3, B[4]); }
    }
    const lamp = mood === 'surprised' && T % 4 < 2 ? '#ff3b3b' : mood === 'sleep' ? '#3b3b48' : appColor;
    if (mood !== 'sleep') glow(X + 51, Y + 70, 7, lamp + '66');
    sball(X + 51, Y + 70, 2, 2, [RAMP.ink[0], lamp, lamp, lamp, '#ffffff', '#ffffff']);
    if (!M.backPass || M.thumb) costume(X, Y);
    // mood extras: "!" , z z z, music notes, thought dots
    if (mood === 'surprised') { glyph('!', X + BW / 2 - 1, Y - 16, RAMP.orange[0], 3); glyph('!', X + BW / 2 - 2, Y - 17, RAMP.orange[3], 3); }
    if (mood === 'sleep') { const z = T % 16; glyph('z', X + BW + 6, Y - 2 - z / 2, '#8b8b9a'); glyph('z', X + BW + 13, Y - 10 - z / 2, '#8b8b9a', 2); }
    if (mood === 'music') {
      const note = (nx, ny) => { if (HI) { ell(nx - 0.5, ny + 7.2, 2.2, 1.6, RAMP.yellow[3], -0.4); ln(nx + 1.4, ny + 7, nx + 1.4, ny, 0.9, RAMP.yellow[3]); c.beginPath(); c.moveTo(nx + 1.4, ny); c.quadraticCurveTo(nx + 5, ny + 1.5, nx + 3.6, ny + 4.5); c.lineWidth = 0.9; c.strokeStyle = RAMP.yellow[3]; c.stroke(); return; } R(nx, ny, 1, 7, RAMP.yellow[3]); R(nx + 1, ny, 3, 1, RAMP.yellow[3]); R(nx + 3, ny, 1, 2, RAMP.yellow[3]); sball(nx - 1, ny + 7, 2, 1, RAMP.yellow, { outline: false }); };
      note(X + BW + 14, Y - 2 - (T % 12)); note(X - 14, Y + 6 - ((T + 6) % 12));
    }
    if (M.reacting) sparkles(X + BW / 2, Y + 30, appColor, performance.now() - M.react);
    if (mood === 'thinking') for (let i = 0; i < 3; i++) if ((T >> 2) % 4 > i) sball(X + BW + 8 + i * 6, Y - 4 - i * 3, 1 + (i > 1), 1 + (i > 1), RAMP.cream);

    M.bx = X; M.by = Y;
  }


  /* ---------- song vibe: small things in the air around the avatar, picked from words in the song title ---------- */
  const VSPR = {
    skull: ['.WWWWW.', 'WWWWWWW', 'WkkWkkW', 'WkkWkkW', 'WWWkWWW', '.WWWWW.', '.WkWkW.'],
    bone: ['W.....W', 'WW...WW', '.WWWWW.', 'WW...WW', 'W.....W'],
    heart: ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'],
    flame: ['..O..', '.OO..', '.OYO.', 'OYYO.', 'OYYYO', '.OYO.'],
    drop: ['..B..', '..B..', '.BBB.', 'BBWBB', '.BBB.'],
    flake: ['W.W.W', '.WWW.', 'WWWWW', '.WWW.', 'W.W.W'],
    star: ['..Y..', '..Y..', 'YYWYY', '..Y..', '..Y..'],
    coin: ['.YYY.', 'YYOYY', 'YOYYY', 'YYOYY', '.YYY.'],
    sun: ['Y.Y.Y', '.YYY.', 'YYWYY', '.YYY.', 'Y.Y.Y'],
    note: ['..GGG', '..G.G', '..G..', 'GGG..', 'GGG..'],
  };
  const VCOL = { W: '#f4f0e6', k: '#16161e', R: '#ff4d6d', O: '#ff7a1a', Y: '#ffd23f', B: '#4db8ff', G: '#7dff9a' };
  function vspr(name, x, y) {
    const m = VSPR[name];
    if (!HI) { for (let r = 0; r < m.length; r++) for (let q = 0; q < m[r].length; q++) { const ch = m[r][q]; if (ch !== '.') P(Math.round(x) + q, Math.round(y) + r, VCOL[ch]); } return; }
    const cx = x + 3, cy = y + 3;                       // smooth looks: the same things as soft shapes
    if (name === 'skull') { ell(cx, cy, 3.6, 3.2, VCOL.W); R(cx - 2, cy + 2, 4, 2.4, VCOL.W); ell(cx - 1.5, cy, 1, 1.2, VCOL.k); ell(cx + 1.5, cy, 1, 1.2, VCOL.k); }
    else if (name === 'bone') { c.save(); c.translate(cx, cy); c.rotate(0.6); R(-3, -0.7, 6, 1.4, VCOL.W); for (const sx of [-3.2, 3.2]) for (const sy of [-1, 1]) ell(sx, sy, 1.2, 1.2, VCOL.W); c.restore(); }
    else if (name === 'heart') { ell(cx - 1.6, cy - 1, 1.9, 1.9, VCOL.R); ell(cx + 1.6, cy - 1, 1.9, 1.9, VCOL.R); c.beginPath(); c.moveTo(cx - 3.3, cy - 0.2); c.lineTo(cx + 3.3, cy - 0.2); c.lineTo(cx, cy + 3.6); c.closePath(); c.fillStyle = VCOL.R; c.fill(); }
    else if (name === 'flame') { ell(cx, cy + 1, 2.4, 3, VCOL.O); c.beginPath(); c.moveTo(cx - 2.2, cy); c.quadraticCurveTo(cx - 0.5, cy - 3, cx - 0.5, cy - 5); c.quadraticCurveTo(cx + 2.6, cy - 2, cx + 2.2, cy); c.closePath(); c.fillStyle = VCOL.O; c.fill(); ell(cx, cy + 1.6, 1.2, 1.7, VCOL.Y); }
    else if (name === 'drop') { c.beginPath(); c.moveTo(cx, cy - 4); c.quadraticCurveTo(cx + 3, cy + 1, cx, cy + 2.6); c.quadraticCurveTo(cx - 3, cy + 1, cx, cy - 4); c.fillStyle = VCOL.B; c.fill(); }
    else if (name === 'flake') { for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; ln(cx - Math.cos(a) * 3, cy - Math.sin(a) * 3, cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, 0.8, VCOL.W); } }
    else if (name === 'star' || name === 'sun') { if (name === 'sun') ell(cx, cy, 1.8, 1.8, VCOL.Y); for (let k = 0; k < (name === 'sun' ? 4 : 2); k++) { const a = k * Math.PI / (name === 'sun' ? 4 : 2); ln(cx - Math.cos(a) * 3.4, cy - Math.sin(a) * 3.4, cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, 0.8, VCOL.Y); } ell(cx, cy, 0.9, 0.9, '#ffffff'); }
    else if (name === 'coin') { ell(cx, cy, 2.8, 2.8, VCOL.O); ell(cx, cy, 2.1, 2.1, VCOL.Y); R(cx - 0.4, cy - 1.4, 0.8, 2.8, VCOL.O); }
    else { ell(cx - 1, cy + 2, 1.6, 1.2, VCOL.G); ln(cx + 0.4, cy + 2, cx + 0.4, cy - 3, 0.8, VCOL.G); }
  }
  // kind -> [sprites, direction: 1 = rise, -1 = fall, 0 = twinkle in place]
  const VKIND = { spooky: [['skull', 'bone'], 1], fire: [['flame'], 1], snow: [['flake'], -1], rain: [['drop'], -1], love: [['heart'], 1], money: [['coin'], -1],
    space: [['star'], 0], sun: [['sun'], 0], dance: [['note', 'star'], 1], shake: [['note'], 1] };
  function drawVibe(kind, X, Y) {
    const def = VKIND[kind]; if (!def) return;
    const names = def[0], dir = def[1], N = 6, span = 62, top = Y - 20;
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1, col = (i >> 1);                           // three columns on each side of the bot
      const x = X + BW / 2 - 3 + side * (BW / 2 + 9 + col * 9) + Math.round(Math.sin((T + i * 9) / 5) * 2);
      const ph = ((T * (dir ? 1.5 : 0) + i * 23) % span + span) % span;
      if (dir === 0 && ((T >> 2) + i) % 3 === 0) continue;                     // twinkle
      const y = dir === 1 ? top + span - ph : dir === -1 ? top + ph : top + 6 + (i * 17) % (span - 12);
      if (y > DESK - 10 && !depthOn()) continue;                               // not through the desk
      vspr(names[i % names.length], x, y);
    }
  }


  /* ---------- Christmas: a big tree at the back wall, and a toy train that brings presents to little houses ---------- */
  const TREE = { x: 214, tiers: 9, step: 11 };
  const treeLights = (() => {                           // fixed places for the lights: [dx, dy], dy from the tree top
    const out = [];
    for (let k = 0; k < TREE.tiers; k++) { const n = 2 + k; for (let i = 0; i < n; i++) {
      const dy = k * TREE.step + 7 + ((i * 7 + k * 3) % 8), hw = (2 + k * 2) + ((8 + k * 3.6) - (2 + k * 2)) * (dy - k * TREE.step) / 15 - 2;
      out.push([Math.round((((i + 0.5) / n) * 2 - 1) * hw + ((i * 5 + k) % 3) - 1), dy]); } }
    return out;
  })();
  function xmasBack() {                                 // drawn before the desk, so the desk hides the foot of the tree
    if (holiday() !== 'xmas') return;
    const tx = TREE.x, N = TREE.tiers, ty = DESK - 6 - ((N - 1) * TREE.step + 16), LC = ['#ff3b3b', '#ffd23f', '#4aa8ff', '#ff7ad1', '#ffffff'];
    if (!HI) {
      const G = ['#0f4a24', '#196b33', '#1f7a3d', '#23914a', '#3bb364'], soft = (S.bits || 16) !== 8;
      R(tx - 3, ty + N * TREE.step, 6, 14, RAMP.wood[1]); R(tx - 3, ty + N * TREE.step, 2, 14, RAMP.wood[3]);
      for (let k = 0; k < N; k++) { const y0 = ty + k * TREE.step, n = 16, w0 = 2 + k * 2, w1 = Math.round(8 + k * 3.6);
        for (let r = 0; r < n; r++) { const hw = Math.round(w0 + (w1 - w0) * r / (n - 1)), y = y0 + r;
          R(tx - hw, y, hw * 2, 1, r > n - 4 ? G[0] : G[2]); R(tx - hw, y, Math.max(1, hw >> 1), 1, r > n - 4 ? G[1] : G[3]); P(tx - hw, y, G[0]); P(tx + hw - 1, y, G[0]);
          if (r === n - 4 && soft) for (let q = -hw + 2; q < hw - 1; q += 4) P(tx + q, y - 1, G[4]); }
        for (let q = -w1 + 1; q < w1; q += 3) P(tx + q, y0 + n, G[0]);
        for (let q = -w1 + 2; q < w1 - 1; q++) if ((q + k) % 2 === 0) P(tx + q, y0 + n - 5 + Math.round((q + w1) / (2 * w1) * 3), '#f2e6b0');
      }
      treeLights.forEach(([dx, dy], i) => { const on = ((T >> 2) + i) % 3 !== 0, col = LC[i % 5]; R(tx + dx, ty + dy, 2, 2, on ? col : G[0]); if (on && soft && i % 3 === 0) glow(tx + dx + 1, ty + dy + 1, 4, col + '55'); });
      R(tx - 1, ty - 8, 2, 8, '#ffd23f'); R(tx - 5, ty - 5, 10, 2, '#ffd23f'); R(tx - 3, ty - 7, 6, 6, '#ffe98a'); P(tx - 4, ty - 1, '#ffd23f'); P(tx + 3, ty - 1, '#ffd23f');
      if (soft) glow(tx, ty - 4, 11, 'rgba(255,220,90,' + (T % 8 < 4 ? '.45' : '.25') + ')');
      return;
    }
    const flat = HI === 64;
    rf(tx - 3.5, ty + N * TREE.step, 7, 14, 1, RAMP.wood[2]);
    for (let k = N - 1; k >= 0; k--) {                  // the lowest tier first, so each tier lies over the one below
      const y0 = ty + k * TREE.step, hw = 8 + k * 3.6, hh = 17, n = 5 + k;
      c.beginPath(); c.moveTo(tx, y0 - 2); c.lineTo(tx + hw, y0 + hh);
      for (let q = 0; q < n; q++) { const xa = tx + hw - (2 * hw) * (q + 0.5) / n, xb = tx + hw - (2 * hw) * (q + 1) / n; c.quadraticCurveTo(xa, y0 + hh + 4, xb, y0 + hh); }
      c.closePath(); c.fillStyle = flat ? '#1f7a3d' : vg(y0, y0 + hh + 3, ['#3bb364', '#145a2b']); c.fill();
      c.save(); c.clip(); c.fillStyle = flat ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.18)'; c.fillRect(tx - hw - 2, y0 + hh - 4, hw * 2 + 4, 9); c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(tx - hw, y0 - 2, hw * 0.8, hh + 6); c.restore();
      c.lineWidth = OL(); c.strokeStyle = '#0d3a1c'; c.stroke();
      c.beginPath(); c.moveTo(tx - hw + 2, y0 + hh - 6); c.quadraticCurveTo(tx, y0 + hh + 1, tx + hw - 2, y0 + hh - 3); c.lineWidth = 0.9; c.strokeStyle = 'rgba(245,225,150,.85)'; c.setLineDash([1.2, 1.4]); c.stroke(); c.setLineDash([]);
    }
    treeLights.forEach(([dx, dy], i) => { const on = ((T >> 2) + i) % 3 !== 0, col = LC[i % 5]; ell(tx + dx, ty + dy, 1.5, 1.5, on ? col : '#0d3a1c'); if (on) { ell(tx + dx - 0.4, ty + dy - 0.4, 0.5, 0.5, '#ffffff'); if (!flat && i % 3 === 0) glow(tx + dx, ty + dy, 5, col + '66'); } });
    c.save(); c.translate(tx, ty - 5); c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 2.8 : 7, a = k / 10 * PI2 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = OL(); c.strokeStyle = '#b8860b'; c.stroke(); c.restore();
    glow(tx, ty - 5, 13, 'rgba(255,220,90,' + (T % 8 < 4 ? '.5' : '.28') + ')');
  }

  // The track is a flat oval on the floor. The train runs to the right on the near rail and comes back on the far rail,
  // where the houses are. It stops at each house that has no present yet and leaves one.
  const TR = { x0: 30, x1: 370, yF: 232, yB: 216, r: 8 };
  const TRL = TR.x1 - TR.x0, TRC = Math.PI * TR.r, TRT = 2 * TRL + 2 * TRC;
  const HOUSES = [[160, RAMP.red], [232, RAMP.blue], [290, RAMP.orange], [348, RAMP.purple]];
  const SPEEDS = [0, 14, 28, 52];                       // game pixels each second: off, slow, medium, fast
  const TRN = { d: 60, last: 0, stopUntil: 0, drop: null, gifts: [0, 0, 0, 0], fullAt: 0 };
  function trackPos(d) {
    d = ((d % TRT) + TRT) % TRT; const cy = (TR.yF + TR.yB) / 2;
    if (d < TRL) return { x: TR.x0 + d, y: TR.yF, dir: 1, back: 0 };
    d -= TRL; if (d < TRC) { const a = Math.PI / 2 - d / TRC * Math.PI; return { x: TR.x1 + Math.cos(a) * TR.r, y: cy + Math.sin(a) * TR.r, dir: a > 0 ? 1 : -1, back: a > 0 ? 0 : 1 }; }
    d -= TRC; if (d < TRL) return { x: TR.x1 - d, y: TR.yB, dir: -1, back: 1 };
    d -= TRL; const a = -Math.PI / 2 - d / TRC * Math.PI; return { x: TR.x0 + Math.cos(a) * TR.r, y: cy + Math.sin(a) * TR.r, dir: a > -Math.PI ? -1 : 1, back: a > -Math.PI ? 1 : 0 };
  }
  function trainStep(now) {
    const sp = SPEEDS[Math.max(0, Math.min(3, S.train == null ? 2 : S.train))], dt = Math.min(0.3, TRN.last ? (now - TRN.last) / 1000 : 0); TRN.last = now;
    if (TRN.fullAt && now - TRN.fullAt > 20000) { TRN.gifts = [0, 0, 0, 0]; TRN.fullAt = 0; }      // the presents go inside; the next round starts
    if (!sp || now < TRN.stopUntil) return;
    const wag = d => trackPos(d - 31), a = wag(TRN.d), nd = TRN.d + sp * dt, b = wag(nd);
    TRN.d = nd % TRT;
    if (a.back && b.back && a.y === TR.yB && b.y === TR.yB) for (let i = 0; i < HOUSES.length; i++) {
      const hx = HOUSES[i][0] + 2;
      if (!TRN.gifts[i] && a.x > hx && b.x <= hx) { TRN.d = TRN.d - (hx - b.x); TRN.stopUntil = now + 1700; TRN.drop = { i, t0: now + 350 }; break; }
    }
  }
  function giftBox(x, y, ramp, rb) { sbox(x, y, 5, 4, ramp, { r: 0 }); R(x + 2, y, 1, 4, rb); R(x, y + 1.5, 5, 1, rb); }
  function houseDraw(hx, ramp, lit) {
    const y = 212, wall = '#efe6d2', dark = '#b9ad94';
    if (HI) {
      rf(hx - 7, y - 9, 14, 9, 0.8, wall); c.lineWidth = OL(); c.strokeStyle = '#5b4a3a'; c.stroke();
      poly([[hx - 9, y - 9], [hx, y - 17], [hx + 9, y - 9]], ramp[3], ramp[0], OL());
      poly([[hx - 7.5, y - 10.3], [hx, y - 17], [hx + 7.5, y - 10.3], [hx + 6, y - 11.6], [hx, y - 15.2], [hx - 6, y - 11.6]], '#ffffff');      // snow on the roof
      rf(hx + 3, y - 17, 2.6, 5, 0.4, '#7a4b3a'); rf(hx + 2.5, y - 17.8, 3.6, 1.4, 0.6, '#ffffff');
      rf(hx - 5, y - 7, 4, 4, 0.5, lit ? '#ffe27a' : '#3a4a6a'); rf(hx + 1.5, y - 6, 3.2, 6, 0.5, ramp[2]);
      ell(hx, y + 0.3, 9, 1.2, 'rgba(255,255,255,.75)');
      return;
    }
    R(hx - 7, y - 9, 14, 9, wall); R(hx - 7, y - 9, 1, 9, dark); R(hx + 6, y - 9, 1, 9, dark);
    for (let k = 0; k < 8; k++) { R(hx - 9 + k, y - 10 - k, 18 - 2 * k, 1, ramp[k < 2 ? 2 : 3]); R(hx - 9 + k, y - 10 - k, 2, 1, '#ffffff'); R(hx + 7 - k, y - 10 - k, 2, 1, '#ffffff'); }
    R(hx - 1, y - 18, 2, 1, '#ffffff');
    R(hx + 3, y - 18, 3, 5, '#7a4b3a'); R(hx + 2, y - 19, 5, 1, '#ffffff');
    R(hx - 5, y - 7, 4, 4, lit ? '#ffe27a' : '#3a4a6a'); R(hx - 3, y - 7, 1, 4, dark); R(hx + 1, y - 6, 3, 6, ramp[2]); P(hx + 3, y - 3, '#ffd23f');
    R(hx - 9, y, 18, 1, '#ffffff');
  }
  function carDraw(q, kind) {
    const x = q.x, y = q.y, dir = q.dir;
    const B = (dx, dy, w, h, col, rr = 0) => { const X = x + (dir > 0 ? dx : -dx - w); if (HI && rr) rf(X, y + dy, w, h, rr, col); else R(X, y + dy, w, h, col); };
    const wheel = dx => { if (HI) { ell(x + dir * dx, y - 1.6, 1.9, 1.9, '#20242c'); ell(x + dir * dx, y - 1.6, 0.8, 0.8, '#c9ccd4'); } else { B(dx - 1.5, -3, 3, 3, '#20242c'); B(dx - 0.5, -2, 1, 1, '#c9ccd4'); } };
    if (kind === 'engine') {
      B(-8, -8, 14, 6, RAMP.red[3], 1); B(-8, -8, 14, 1, RAMP.red[4]); B(-8, -3, 16, 1, '#20242c');
      B(-8, -13, 7, 11, RAMP.green[2], 1); B(-9, -14, 9, 2, RAMP.green[0], 0.6); B(-6, -11, 3, 3, '#ffe27a');
      B(2, -12, 3, 4, '#20242c'); B(1, -13, 5, 1, '#3a3f4a'); B(-1, -8, 1, 6, '#ffd23f');
      B(6, -5, 3, 3, '#8b8f9a'); B(6, -7, 1, 2, '#ffe98a');
      wheel(-5); wheel(0); wheel(4);
      if ((S.train == null ? 2 : S.train) > 0 && performance.now() > TRN.stopUntil) for (let i = 0; i < 3; i++) {            // smoke
        const k = (T + i * 2) % 6; if (HI) ell(x + dir * (3.5 - k * 1.6), y - 14.5 - k * 1.3, 1 + k * 0.35, 1 + k * 0.35, 'rgba(240,240,250,' + (0.55 - k * 0.08).toFixed(2) + ')'); else P(x + dir * (3 - k * 2), y - 15 - k, k < 3 ? '#f4f4fa' : '#9a9ab0'); }
    } else {
      const col = kind === 'gifts' ? RAMP.green : RAMP.blue;
      B(-6, -7, 12, 5, col[3], 1); B(-6, -7, 12, 1, col[4]); B(-6, -3, 12, 1, '#20242c'); B(6, -4, 2, 1, '#8b8f9a');
      if (kind === 'gifts') { B(-5, -11, 4, 4, RAMP.red[3]); B(-3.5, -11, 1, 4, '#ffd23f'); B(0, -10, 4, 3, RAMP.purple[3]); B(1.5, -10, 1, 3, '#ffffff'); }
      else { B(-4, -9, 8, 2, '#2a2a33'); B(-3, -10, 2, 1, '#3a3a45'); B(1, -10, 2, 1, '#3a3a45'); }    // coal
      wheel(-4); wheel(4);
    }
  }
  function xmasFloor() {
    const now = performance.now(); S.trainVisible = now; trainStep(now);
    // track: sleepers, then the rail
    for (let d = 0; d < TRT; d += 6) { const q = trackPos(d); if (HI) rf(q.x - 1, q.y - 1.6, 2, 3.4, 0.4, '#8a5a36'); else R(q.x, q.y - 1, 2, 3, '#8a5a36'); }
    if (HI) { c.lineWidth = 1; c.strokeStyle = '#c3c7d2'; rrect(TR.x0 - TR.r, TR.yB, TRL + 2 * TR.r, TR.yF - TR.yB, TR.r); c.stroke(); }
    else { R(TR.x0, TR.yF, TRL, 1, '#a9adb8'); R(TR.x0, TR.yB, TRL, 1, '#a9adb8'); for (let d = TRL; d < TRL + TRC; d += 1) { const q = trackPos(d), q2 = trackPos(d + TRL + TRC); P(q.x, q.y, '#a9adb8'); P(q2.x, q2.y, '#a9adb8'); } }
    // houses, and the presents that are already there
    const GC = [[RAMP.red, '#ffd23f'], [RAMP.blue, '#ffffff'], [RAMP.green, '#ffd23f'], [RAMP.purple, '#ffffff']];
    HOUSES.forEach(([hx, ramp], i) => {
      const happy = TRN.gifts[i] && now - TRN.gifts[i] < 2500;
      houseDraw(hx, ramp, happy ? T % 2 === 0 : (T >> 3) % 4 !== i);
      if (TRN.gifts[i]) giftBox(hx + 9, 208, GC[i][0], GC[i][1]);
      if (happy) { const k = (now - TRN.gifts[i]) / 2500, sx = hx, sy = 189 - k * 8; R(sx - 2, sy, 5, 1, '#ffd23f'); R(sx, sy - 2, 1, 5, '#ffd23f'); P(sx, sy, '#ffffff'); }   // a sparkle over the house
    });
    // cars: the far rail first, so the near rail is drawn over it
    const cars = [['engine', trackPos(TRN.d)], ['coal', trackPos(TRN.d - 16)], ['gifts', trackPos(TRN.d - 31)]];
    cars.filter(k => k[1].back).forEach(k => carDraw(k[1], k[0])); 
    if (TRN.drop) {                                     // a present goes from the wagon to the door of the house
      const D = TRN.drop, k = (now - D.t0) / 700, w = cars[2][1], hx = HOUSES[D.i][0];
      if (k >= 1) { TRN.gifts[D.i] = now; TRN.drop = null; if (TRN.gifts.every(g => g)) TRN.fullAt = now; }
      else if (k > 0) giftBox(w.x - 2 + (hx + 9 - (w.x - 2)) * k, (w.y - 11) + (208 - (w.y - 11)) * k - Math.sin(k * Math.PI) * 9, GC[D.i][0], GC[D.i][1]);
    }
    cars.filter(k => !k[1].back).forEach(k => carDraw(k[1], k[0]));
  }


  /* ---------- a new email: envelope in the air, envelope in the hands, letter in the hands ---------- */
  function envelope(x, y, open) {                       // 20 x 13, x and y = top left
    const paper = '#f4efe2', edge = '#b9ad94', red = '#ea4335';
    if (HI) {
      rf(x, y, 20, 13, 1.2, paper); c.lineWidth = OL(); c.strokeStyle = '#6b5f4a'; c.stroke();
      c.beginPath(); c.moveTo(x + 0.5, y + 12.5); c.lineTo(x + 10, y + 6); c.lineTo(x + 19.5, y + 12.5); c.lineWidth = 0.5; c.strokeStyle = edge; c.stroke();
      if (open) poly([[x + 0.5, y + 0.5], [x + 10, y - 7], [x + 19.5, y + 0.5]], '#e6dfcc', '#6b5f4a', OL());
      else { c.beginPath(); c.moveTo(x + 0.5, y + 0.8); c.lineTo(x + 10, y + 7.5); c.lineTo(x + 19.5, y + 0.8); c.lineWidth = 0.6; c.strokeStyle = '#8a7d66'; c.stroke(); ell(x + 10, y + 7.2, 1.7, 1.7, red); }
      return;
    }
    R(x - 1, y - 1, 22, 15, '#4a4234'); R(x, y, 20, 13, paper);
    for (let k = 0; k < 10; k++) { P(x + k, y + 12 - Math.round(k * 0.6), edge); P(x + 19 - k, y + 12 - Math.round(k * 0.6), edge); }
    if (open) { for (let k = 0; k < 7; k++) { R(x + 1 + k * 1.4, y - 1 - k, 18 - k * 2.8, 1, '#e6dfcc'); P(x + 1 + k * 1.4, y - 1 - k, '#4a4234'); P(x + 18 - k * 1.4, y - 1 - k, '#4a4234'); } }
    else { for (let k = 0; k < 10; k++) { P(x + k, y + Math.round(k * 0.7), '#8a7d66'); P(x + 19 - k, y + Math.round(k * 0.7), '#8a7d66'); } R(x + 9, y + 6, 3, 3, red); }
  }
  function mailHeld(pose, X, Y) {
    const ex = X + BW / 2 - 10, ey = Y + 52, st = M.act ? performance.now() - M.act.st : 0;
    if (pose === 'mailhold') { envelope(ex, ey, st > 500); return; }
    // the letter comes up out of the envelope, then Thingy reads it: a marker goes down the lines
    const up = Math.min(1, st / 500), lx = X + BW / 2 - 13, ly = Y + 50 - Math.round(up * 6), lh = 19;
    envelope(ex, ey + 6, true);
    if (HI) { rf(lx, ly, 26, lh, 1, '#fffdf6'); c.lineWidth = OL(); c.strokeStyle = '#6b5f4a'; c.stroke(); }
    else { R(lx - 1, ly - 1, 28, lh + 2, '#4a4234'); R(lx, ly, 26, lh, '#fffdf6'); }
    R(lx + 3, ly + 3, 9, 2, '#ea4335');                                   // the sender line, in the red of the mail icon
    const row = Math.floor(st / 900) % 4;
    for (let k = 0; k < 4; k++) R(lx + 3, ly + 7 + k * 3, k === 3 ? 12 : 20, 1, k === row ? '#3a3a45' : '#b5b0a2');
  }
  function drawMailFly(now) {                           // the envelope comes in from the top right, in an arc, to the hands
    if (!M.mailFly || M.pose !== 'catch') return;
    const k = Math.min(1, (now - M.mailFly) / 1000), X = M.bx, Y = M.by;
    const x0 = Math.min(LW - 30, X + 170), y0 = 26, x1 = X + BW / 2 - 10, y1 = Y + 30;
    const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 26 + Math.sin(k * 14) * 2;
    for (let i = 1; i < 4; i++) { const kk = Math.max(0, k - i * 0.05); R(x0 + (x1 - x0) * kk + 22 + i * 3, y0 + (y1 - y0) * kk - Math.sin(kk * Math.PI) * 26 + 6, 4 - i, 1, 'rgba(255,255,255,' + (0.5 - i * 0.12).toFixed(2) + ')'); }   // speed lines
    envelope(x, y, false);
  }

  // Context work in front of the bot: DJ decks, a keyboard, a game pad, and headphones while music plays.
  function drawCtx() {
    const pose = M.pose, X = M.bx, Y = M.by, H = RAMP.slate;
    const chr = !!charNow(), low = chr ? (depthOn() ? 18 : 9) : 0;
    const hand = (x, y) => { if (!chr || avNow()) sball(x, y, 4, 4, H); };
    if (M.phones && pose !== 'charge' && !charNow()) {            // headphones: band over the head, cups over the ears
      const ec = M.earCol || '#7bd88f';
      if (HI) { c.lineCap = 'round'; c.strokeStyle = RAMP.ink[1]; c.lineWidth = 3.4; c.beginPath(); c.moveTo(X - 3.5, Y + 20); c.bezierCurveTo(X - 4, Y - 16, X + BW + 4, Y - 16, X + BW + 3.5, Y + 20); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X - 2.5, Y + 12); c.bezierCurveTo(X - 2, Y - 12, X + BW + 2, Y - 12, X + BW + 2.5, Y + 12); c.stroke(); }
      else { R(X - 5, Y + 2, 3, 18, RAMP.ink[1]); R(X + BW + 2, Y + 2, 3, 18, RAMP.ink[1]); R(X - 4, Y - 3, 3, 6, RAMP.ink[1]); R(X + BW + 1, Y - 3, 3, 6, RAMP.ink[1]);
        R(X - 2, Y - 7, BW + 4, 4, RAMP.ink[1]); R(X - 1, Y - 7, BW + 2, 1, RAMP.ink[3]); }
      [X - 9, X + BW - 1].forEach(cx => { sbox(cx, Y + 15, 10, 22, RAMP.ink, { r: 2 }); R(cx + 3, Y + 18, 4, 16, ec); if (HI) glow(cx + 5, Y + 26, 9, ec + '66'); });
    }
    if (pose === 'dj') {                                          // two decks and a mixer, one hand scratches, one rides the fader
      const by = Y + 52 + low, a = T * 0.55;
      sbox(X - 8, by, BW + 16, 11, RAMP.gray, { r: 1 });
      [X + 8, X + BW - 8].forEach((px, i) => {
        disc(px, by + 3, 8, RAMP.ink[0]); disc(px, by + 3, 6, RAMP.ink[1]); disc(px, by + 3, 2, i ? RAMP.orange[3] : RAMP.red[3]);
        const ang = a * (i ? 1 : -1.6); R(px + Math.cos(ang) * 4.5 - 0.5, by + 3 + Math.sin(ang) * 4.5 - 0.5, 1.4, 1.4, RAMP.cream[4]);
      });
      sbox(X + BW / 2 - 6, by + 1, 12, 8, RAMP.ink, { r: 1 }); R(X + BW / 2 - 4, by + 6, 8, 1, RAMP.ink[3]);
      const fx = X + BW / 2 + Math.sin(T * 0.35) * 3; R(fx - 1.5, by + 4.5, 3, 3, RAMP.cream[5]);
      [0, 1].forEach(k => R(X + BW / 2 - 4 + k * 6, by + 2, 2, 2, (T >> 1) % 2 === k ? RAMP.green[5] : RAMP.green[1]));
      hand(X + 8 + Math.sin(T * 0.9) * 3, by - 1); hand(fx, by + 1);
    } else if (pose === 'code') {                                 // keyboard, typing hands, code lines float up
      const by = Y + 54 + low;
      sbox(X, by, BW, 8, RAMP.ink, { r: 1 });
      for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) R(X + 3 + k * 6 + r * 2, by + 2 + r * 3, 4, 2, (k + r * 3 + T) % 11 === 0 ? RAMP.green[4] : RAMP.ink[4]);
      hand(X + 16, by - 1 - (T % 2 ? 2 : 0)); hand(X + 44, by - 1 - (T % 2 ? 0 : 2));
      const cols = [RAMP.green[4], RAMP.blue[4], RAMP.orange[4], RAMP.purple[4]];
      for (let i = 0; i < 4; i++) { const k = (T * 0.8 + i * 9) % 36, al = 1 - k / 36;
        c.globalAlpha = al; R(X + BW + 10 + (i % 2) * 3, Y + 30 - k, 5 + (i * 7) % 9, 2, cols[i]); c.globalAlpha = 1; }
    } else if (pose === 'game') {                                 // game pad, thumbs on the sticks
      const by = Y + 52 + low;
      sball(X + 16, by + 6, 7, 6, RAMP.purple); sball(X + 44, by + 6, 7, 6, RAMP.purple); sbox(X + 14, by, 32, 10, RAMP.purple, { r: 3 });
      R(X + 17, by + 4, 6, 2, RAMP.ink[1]); R(X + 19, by + 2, 2, 6, RAMP.ink[1]);
      disc(X + 40, by + 3, 1.5, RAMP.red[4]); disc(X + 44, by + 5, 1.5, RAMP.green[4]);
      hand(X + 20 + (T % 3 === 0 ? 1 : 0), by + 2); hand(X + 42, by + 3 - (T % 2));
    }
  }
  // Things the bot holds (book, watering can, charging cable), drawn in front of the desk and props.
  function drawHeld() {
    if (HI) return drawHeldHi();
    const pose = M.pose, X = M.bx, Y = M.by; if (!pose) return;
    const hand = (x, y) => sball(x, y, 4, 4, RAMP.slate);
    if (pose === 'mailhold' || pose === 'mail') { if (charNow()) mailHeld(pose, X + 38, Y + 12); else { mailHeld(pose, X, Y); hand(X + 6, Y + 57); hand(X + BW - 6, Y + 57); } }   // the characters have no hands: the letter stands at their right side, so it does not cover the face
    if (pose === 'book') {                                        // open book, a page turns now and then
      const bxx = X + 8, byy = Y + 50 + (charNow() ? (depthOn() ? 12 : 5) : 0);
      R(bxx - 1, byy - 1, 46, 16, RAMP.red[0]); R(bxx, byy, 44, 14, RAMP.red[2]);
      R(bxx + 2, byy + 1, 19, 12, RAMP.cream[4]); R(bxx + 23, byy + 1, 19, 12, RAMP.cream[5]); R(bxx + 21, byy, 2, 14, RAMP.red[1]);
      for (let k = 0; k < 4; k++) { R(bxx + 4, byy + 3 + k * 3, 15, 1, RAMP.gray[2]); R(bxx + 25, byy + 3 + k * 3, 15, 1, RAMP.gray[2]); }
      const flip = (T % 24) < 4; if (flip) { const fx = bxx + 23 - ((T % 24) * 5); R(fx, byy - 2, 3, 15, RAMP.cream[5]); }
      hand(X + 6, byy + 7); hand(X + BW - 6, byy + 7);
    }
    if (pose === 'water') {                                       // blue watering can, water drops on the plant
      const hx = X + BW + (avNow() ? 4 : 26), hy = Y + 44 + 8;
      sbox(hx - 4, hy - 4, 12, 9, RAMP.blue, { r: 1 }); R(hx + 7, hy - 6, 2, 2, RAMP.blue[3]); R(hx + 9, hy - 8, 2, 2, RAMP.blue[3]);
      R(hx - 2, hy - 7, 8, 1, RAMP.blue[1]);
      R(hx + 11, hy - 10, 4, 2, RAMP.blue[3]);
      for (let k = 0; k < 4; k++) { const dy = (T * 3 + k * 5) % 14; P(hx + 13 + (k % 2), hy - 8 + dy, '#8fd8ff'); }
    }
    if (pose === 'charge') {                                      // cable from the bot down to the wall outlet
      const sx2 = X + BW + (avNow() ? -13 : 2), sy2 = Y + 66, ex = 154, ey = 199 - outletLift();
      for (let i = 0; i <= 40; i++) { const t = i / 40, x = Math.round(sx2 + (ex - sx2) * t), y = Math.round(sy2 + (ey - sy2) * t + Math.sin(t * Math.PI) * 14); P(x, y, RAMP.ink[1]); P(x, y + 1, RAMP.ink[0]); }
      R(sx2 - 1, sy2 - 2, 4, 5, RAMP.gray[3]); R(ex - 2, ey - 2, 4, 4, RAMP.gray[3]);
    }
  }
  // Recharging: a battery fills up on the LCD instead of a face
  function battery(lx, ly, lw, lh) {
    if (HI) return batteryHi(lx, ly, lw, lh);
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
  function propSpeaker(x) {
    const y = DESK, beat = (S.music && S.music.playing) ? (T % 2) : 0;
    if (HI) floorShadow(x + 15, y, 16); else shadow(x, 30);
    sbox(x + 2, y - 40, 26, 40, RAMP.ink, { r: 2 });
    R(x + 4, y - 38, 22, 1, RAMP.ink[4]);
    disc(x + 15, y - 30, 4 + beat * 0.5, RAMP.gray[1]); disc(x + 15, y - 30, 2, RAMP.orange[3]);          // tweeter
    disc(x + 15, y - 13, 9 + beat, RAMP.gray[0]); disc(x + 15, y - 13, 7 + beat, RAMP.gray[2]); disc(x + 15, y - 13, 3, RAMP.ink[1]);   // woofer
    R(x + 23, y - 37, 2, 2, beat ? RAMP.green[5] : RAMP.green[2]);
    if (beat) { c.globalAlpha = 0.5; R(x + 31, y - 18, 1.5, 8, RAMP.cream[4]); R(x + 34, y - 21, 1.5, 14, RAMP.cream[4]); c.globalAlpha = 1; }   // sound waves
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
    const now = pcDate(), sa = (now.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2, ma = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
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
    if (HI) {
      const tw = Math.min(a.img.width, a.img.height * iw / ih), th = tw * ih / iw;
      c.save(); c.imageSmoothingEnabled = true; c.drawImage(a.img, (a.img.width - tw) / 2, (a.img.height - th) / 2, tw, th, x, y, iw, ih); c.restore();
    } else c.drawImage(a.pix, x, y);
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
    if (HI) return drawBallHi(x, y);
    sball(Math.round(x), Math.round(y), 3, 3, RAMP.cream); P(Math.round(x) - 1, Math.round(y) - 1, RAMP.gray[2]); P(Math.round(x) + 1, Math.round(y), RAMP.gray[2]);
  }
  function drawCan() {
    if (HI) return drawCanHi();
    const { x, y, w, h } = CAN;
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x - 1, y + h - 1, w + 3, 2);
    sbox(x, y + 2, w, h - 2, RAMP.gray, { r: 1 });
    for (let k = 3; k < w - 2; k += 4) R(x + k, y + 5, 1, h - 8, RAMP.gray[1]);
    R(x - 1, y, w + 2, 3, RAMP.gray[3]); R(x, y + 1, w, 1, RAMP.ink[0]);       // rim and dark opening
    P(x + 3, y + 3, '#d8d8d8'); P(x + 4, y + 2, '#ffffff');                     // crumpled paper peeking out
  }
  function drawOutlet() { if (HI) return drawOutletHi(); const ox = 150; sbox(ox, 194, 8, 10, RAMP.cream, { r: 1 }); R(ox + 2, 197, 1, 2, RAMP.ink[1]); R(ox + 5, 197, 1, 2, RAMP.ink[1]); R(ox + 3, 200, 2, 1, RAMP.ink[1]); }
  function effects(now) {
    if (HI) return effectsHi(now);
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
    if (S.holiday && S.holiday !== 'auto') return S.holiday === 'off' ? '' : S.holiday;      // a pick in Settings
    const d = pcDate(), y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate(), day = 86400000;
    const near = (tab, before, after) => { const m = tab[y]; if (!m) return false; const t = new Date(y, m[0] - 1, m[1]).getTime(), n = new Date(y, mo - 1, da).getTime(); return n >= t - before * day && n <= t + after * day; };
    if (near(LUNAR, 3, 1)) return 'lunar';
    if (near(DIWALI, 1, 1)) return 'diwali';
    if ((mo === 12 && da === 31) || (mo === 1 && da <= 1)) return 'newyear';
    if (mo === 12) return 'xmas';
    if (mo === 2 && da >= 7 && da <= 14) return 'valentine';
    if (mo === 3 && da >= 14 && da <= 17) return 'stpat';
    const ea = easter(y), mg = ea.getTime() - 47 * day; if (d.getTime() >= mg - 4 * day && d.getTime() <= mg + day) return 'mardigras';
    if (mo === 4 && da >= 20 && da <= 22) return 'earth';
    if (mo === 5 && da >= 3 && da <= 5) return 'cinco';
    if (mo === 6 && da >= 24) return 'pride';
    if (d >= new Date(ea.getTime() - 7 * day) && d <= new Date(ea.getTime() + day)) return 'easter';
    if (mo === 7 && da <= 4) return 'july4';
    if (mo === 10 && da >= 15) return 'halloween';
    if (mo === 11) { const first = new Date(y, 10, 1).getDay(), thu = 1 + ((4 - first + 7) % 7) + 21; if (da >= thu - 6 && da <= thu) return 'thanks'; }
    return '';
  }
  // Holidays whose date changes each year: [month, day]. Hanukkah is not in the automatic list (it is in December, with Christmas); pick it in Settings.
  const LUNAR = { 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3] }, DIWALI = { 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26] };
  const HOLS = {
    lunar: ['#ff3b3b', '#ffd23f', '#ff3b3b', '#ffb347'], mardigras: ['#9b4dff', '#3bdc5a', '#ffd23f', '#9b4dff'], earth: ['#3bdc5a', '#4aa8ff', '#8ff08f', '#2f7fd0'],
    cinco: ['#ff3b3b', '#ffffff', '#1f9a4d', '#ffd23f'], pride: ['#ff3b3b', '#ff8a1f', '#ffd23f', '#3bdc5a', '#4aa8ff', '#9b4dff'],
    diwali: ['#ff8a1f', '#ffd23f', '#ff4f8b', '#ffd23f'], hanukkah: ['#4aa8ff', '#ffffff', '#c0d8ff', '#2f6fd0'],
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
  function holidayProp(h) {
    const fl = (x, y) => { const k = T % 4 < 2 ? 0 : 1; R(x, y - 3 - k, 2, 3 + k, '#ffb347'); R(x, y - 2, 2, 2, '#ffe27a'); };      // a small flame
    if (h === 'lunar') [[118, 14], [252, 14]].forEach(([x, y]) => {       // two red lanterns on the wall
      R(x + 4, y, 1, 5, '#6b4a1a'); sbox(x, y + 5, 9, 11, RAMP.red, { r: 1 }); R(x + 1, y + 5, 7, 1, '#ffd23f'); R(x + 1, y + 15, 7, 1, '#ffd23f'); R(x + 4, y + 7, 1, 7, '#ffd23f'); R(x + 3, y + 16, 3, 4, '#ffd23f');
    });
    if (h === 'diwali') [226, 238, 250].forEach(x => { sbox(x, DESK - 4, 8, 4, RAMP.orange, { r: 1 }); fl(x + 3, DESK - 4); });          // three oil lamps on the desk
    if (h === 'hanukkah') {                                              // a menorah on the desk
      const x = 226, y = DESK - 3; R(x, y, 28, 3, '#c8b060'); R(x + 13, y - 14, 2, 14, '#c8b060');
      for (let k = 0; k < 9; k++) { const cx = x + 1 + k * 3 + (k > 4 ? 1 : 0), top = k === 4 ? y - 16 : y - 11; R(cx, top, 2, y - top, k === 4 ? '#c8b060' : '#e0cc80'); fl(cx, top); }
    }
    if (h === 'mardigras') { sball(245, DESK - 8, 6, 5, RAMP.purple); R(238, DESK - 12, 14, 2, '#ffd23f'); R(241, DESK - 9, 3, 2, '#101018'); R(246, DESK - 9, 3, 2, '#101018'); }   // a mask
    if (h === 'earth') { sball(245, DESK - 8, 7, 7, RAMP.blue); R(241, DESK - 12, 4, 3, '#3bdc5a'); R(246, DESK - 8, 4, 4, '#3bdc5a'); R(242, DESK - 5, 2, 2, '#3bdc5a'); }   // a globe
    if (h === 'cinco') { sbox(238, DESK - 5, 14, 5, RAMP.orange, { r: 1 }); for (let k = 0; k < 6; k++) R(240 + k * 2, DESK - 7 - (k % 3), 1, 2 + (k % 3), ['#1f9a4d', '#ff3b3b', '#ffd23f'][k % 3]); }   // a bowl of peppers
  }
  function decorations() {
    if (HI) return decorationsHi();
    const h = holiday(); if (!h) return;
    holidayProp(h);
    const cols = HOLS[h] || HOLS.xmas, kind = { july4: 'flag', cinco: 'flag', pride: 'flag', mardigras: 'flag', valentine: 'heart', thanks: 'leaf', stpat: 'shamrock', earth: 'shamrock' }[h] || 'bulb';
    garland(16, 21, 108, 6, cols, kind);                            // over the window
    garland(10, DESK + 6, 200, 6, cols, kind); garland(200, DESK + 6, 390, 6, cols, kind);   // along the desk front
    if (h === 'xmas') {                                              // stocking on the shelf
      sbox(330, 77, 7, 10, RAMP.red, { r: 0 }); R(330, 77, 7, 2, '#ffffff'); sbox(330, 85, 11, 5, RAMP.red, { r: 1 });
      xmasFloor();                                                   // houses, track and toy train (the tree is at the back wall: xmasBack)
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

  /* ====================================================================================
     64-bit and HD: every asset drawn again with smooth shapes (paths, curves, gradients).
     Same places and sizes as the pixel scene (game units, the canvas is scaled 2x).
     64-bit = N64 style (rounder, blended shading, thicker outlines); HD = soft modern light.
     ==================================================================================== */
  const PI2 = Math.PI * 2;
  function ell(x, y, rx, ry, fill, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, PI2); c.fillStyle = fill; c.fill(); }
  function ln(x1, y1, x2, y2, w, col) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineWidth = w; c.lineCap = 'round'; c.strokeStyle = col; c.stroke(); }
  function rf(x, y, w, h, r, fill) { rrect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }
  function vg(y0, y1, cols) { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1), s)); return g; }
  function hg(x0, x1, cols) { const g = c.createLinearGradient(x0, 0, x1, 0); cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1), s)); return g; }
  function poly(pts, fill, stroke, lw = 0.6) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.stroke(); } }
  const OL = () => (HI === 64 ? 1 : 0.45);                                // outline width
  const cyl = (k) => HI === 64 ? [RAMP[k][4], RAMP[k][3], RAMP[k][1]] : [RAMP[k][2], RAMP[k][4], RAMP[k][3], RAMP[k][2]];   // round object shading, left to right
  function floorShadow(cx, y, rx) { ell(cx, y, rx, 1.6, 'rgba(0,0,0,.35)'); }
  function star4(x, y, r, col) { c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fillStyle = col; c.fill(); }

  /* ---------- room ---------- */
  function drawBackgroundHi() {
    c.fillStyle = vg(0, DESK + 40, ['#0f0f16', '#15151e', '#1b1b26', '#1f1f2b']); c.fillRect(0, 0, LW, DESK + 40);
    c.fillStyle = 'rgba(255,255,255,.025)'; for (let x = 6; x < LW; x += 24) c.fillRect(x, 0, 1.2, DESK);      // wallpaper stripes
    c.fillStyle = vg(DESK + 40, LH, ['#121218', '#0b0b10']); c.fillRect(0, DESK + 40, LW, LH - DESK - 40);
    roomWall();
    rf(0, 205, LW, 3.5, 0.5, vg(205, 208.5, ['#2c2c3a', '#16161e']));            // baseboard
    // window: frame, sill, rod, curtains
    const wx = 26, wy = 30, ww = 72, wh = 46;
    sbox(wx - 4, wy - 4, ww + 8, wh + 8, RAMP.gray, { r: 2 });
    rf(wx - 1, wy - 1, ww + 2, wh + 2, 1, RAMP.gray[1]);
    sbox(wx - 8, wy + wh + 4, ww + 16, 4, RAMP.cream, { r: 1 });
    ln(wx - 11, wy - 8, wx + ww + 11, wy - 8, 1.6, RAMP.ink[5]); sball(wx - 12, wy - 8, 1.8, 1.8, RAMP.gray); sball(wx + ww + 12, wy - 8, 1.8, 1.8, RAMP.gray);
    [[wx - 11, 1], [wx + ww + 2, -1]].forEach(([cx, dir]) => {
      const top = wy - 8, bot = wy + wh + 10, w = 9;
      c.beginPath(); c.moveTo(cx, top); c.lineTo(cx + w, top);
      c.bezierCurveTo(cx + w + dir * 1, top + 20, cx + w - (dir > 0 ? 3 : -1), bot - 12, cx + w - (dir > 0 ? 1 : 0), bot);
      for (let i = 4; i >= 0; i--) c.quadraticCurveTo(cx + i * w / 5 + w / 10, bot + 2, cx + i * w / 5, bot);
      c.bezierCurveTo(cx, bot - 14, cx + (dir > 0 ? 1 : 0), top + 18, cx, top); c.closePath();
      c.fillStyle = hg(cx, cx + w, [RAMP.teal[1], RAMP.teal[3], RAMP.teal[2], RAMP.teal[4], RAMP.teal[2], RAMP.teal[3], RAMP.teal[1]]); c.fill();
      c.lineWidth = OL(); c.strokeStyle = RAMP.teal[0]; c.stroke();
      for (let k = 1; k < 4; k++) ln(cx + k * w / 4, top + 3, cx + k * w / 4 + dir * 0.6, bot - 2, 0.35, 'rgba(0,0,0,.25)');      // folds
      rf(cx - 0.5, wy + wh - 6, w + 1, 2, 1, RAMP.yellow[2]);                                                       // tie-back
    });
    drawOutletHi();
    // framed picture (under the real wall art)
    sbox(124, 38, 34, 24, RAMP.wood, { r: 1 });
    c.fillStyle = vg(41, 59, ['#ff9a5c', '#c4569a', '#7048b0']); c.fillRect(127, 41, 28, 18);
    c.save(); c.beginPath(); c.rect(127, 41, 28, 18); c.clip();
    ell(147, 48, 3.6, 3.6, '#ffe27a');
    c.beginPath(); c.moveTo(127, 59); for (let x = 127; x <= 155; x += 3) { const hh = 4 + ((x * 7) % 4); c.lineTo(x, 53 - hh + 4); c.lineTo(x + 2, 53 - hh + 4); } c.lineTo(155, 59); c.closePath(); c.fillStyle = '#2e1650'; c.fill();
    c.restore();
    // shelf, brackets, books, speaker, plant
    const sx = 270, sy = 72;
    sbox(sx, sy, 96, 4, RAMP.wood, { r: 1 });
    [sx + 8, sx + 84].forEach(bx => poly([[bx - 2, sy + 4], [bx + 4, sy + 4], [bx + 1, sy + 11]], RAMP.wood[1], RAMP.wood[0], OL()));
    let bx = sx + 4;
    [['orange', 7, 22], ['teal', 6, 18], ['cream', 8, 24], ['blue', 5, 16], ['yellow', 7, 20], ['purple', 6, 19]].forEach(([k, w, h]) => {
      sbox(bx, sy - h, w, h, RAMP[k], { r: 0.8 });
      rf(bx + 0.8, sy - h + 3.5, w - 1.6, 1, 0.4, RAMP[k][1]); rf(bx + 0.8, sy - 6, w - 1.6, 1, 0.4, RAMP[k][1]);
      rf(bx + 1.6, sy - h + 6.5, w - 3.2, 3, 0.6, RAMP[k][4]);
      bx += w + 2;
    });
    c.save(); c.translate(bx + 4, sy); c.rotate(0.18); sbox(-2, -12, 4, 12, RAMP.red, { r: 0.8 }); c.restore();       // leaning book
    sbox(sx + 64, sy - 14, 12, 14, RAMP.ink, { r: 2 }); sball(sx + 70, sy - 7, 3.4, 3.4, RAMP.gray); ell(sx + 70, sy - 7, 1.2, 1.2, RAMP.ink[1]);
    potHi(sx + 84, sy, 8, 8); leafHi(sx + 82, sy - 11, 4, 1.6, -0.9); leafHi(sx + 86, sy - 13, 4.5, 1.8, -0.3); leafHi(sx + 88, sy - 10, 3.5, 1.4, 0.6);
  }
  function potHi(cx, baseY, w, h) {
    poly([[cx - w / 2, baseY - h], [cx + w / 2, baseY - h], [cx + w / 2 - 1.2, baseY], [cx - w / 2 + 1.2, baseY]], hg(cx - w / 2, cx + w / 2, cyl('orange')), RAMP.orange[0], OL());
    sbox(cx - w / 2 - 1, baseY - h - 2, w + 2, 2.5, RAMP.orange, { r: 1 });
  }
  function leafHi(x, y, rx, ry, rot) { ell(x, y, rx, ry, vg(y - ry, y + ry, [RAMP.green[4], RAMP.green[2]]), rot); c.lineWidth = OL() * 0.7; c.strokeStyle = RAMP.green[0]; c.stroke(); ln(x - Math.cos(rot) * rx * 0.8, y - Math.sin(rot) * rx * 0.8, x + Math.cos(rot) * rx * 0.8, y + Math.sin(rot) * rx * 0.8, 0.3, RAMP.green[1]); }
  function drawOutletHi() { const ox = 150; sbox(ox, 194, 8, 10, RAMP.cream, { r: 1.5 }); rf(ox + 1.8, 196.8, 1, 2.4, 0.5, RAMP.ink[1]); rf(ox + 5.2, 196.8, 1, 2.4, 0.5, RAMP.ink[1]); ell(ox + 4, 200.8, 1, 0.8, RAMP.ink[1]); }

  /* ---------- desk and what stands on it ---------- */
  function drawDeskLayerHi() {
    // top, front edge, apron, legs, floor shadow
    rf(8, DESK - 1, 384, 6.5, 1.2, vg(DESK - 1, DESK + 5.5, [RAMP.wood[5], RAMP.wood[4], RAMP.wood[3]]));
    c.lineWidth = OL(); c.strokeStyle = RAMP.wood[0]; rrect(8, DESK - 1, 384, 6.5, 1.2); c.stroke();
    c.strokeStyle = 'rgba(74,47,32,.35)'; c.lineWidth = 0.3;
    for (let k = 0; k < 5; k++) { c.beginPath(); const yy = DESK + 0.8 + k * 0.9; c.moveTo(12, yy); for (let x = 12; x < 388; x += 24) c.quadraticCurveTo(x + 12, yy + Math.sin(x * 0.07 + k) * 0.6, x + 24, yy); c.stroke(); }
    rf(10, DESK + 5.5, 380, 6, 0.8, vg(DESK + 5.5, DESK + 11.5, [RAMP.wood[2], RAMP.wood[3], RAMP.wood[2]]));
    for (let x = 24; x < 380; x += 52) rf(x, DESK + 7.6, 22, 0.8, 0.4, RAMP.wood[2]);
    ln(10, DESK + 11.6, 390, DESK + 11.6, OL(), RAMP.wood[0]);
    [18, 374].forEach(x => { rf(x - 0.5, DESK + 12, 9, 33, 1.5, hg(x, x + 8, cyl('wood'))); c.lineWidth = OL(); c.strokeStyle = RAMP.wood[0]; rrect(x - 0.5, DESK + 12, 9, 33, 1.5); c.stroke(); });
    floorShadow(200, DESK + 46.5, 190);
    drawCanHi();
    // book stack
    floorShadow(30, DESK, 18);
    sbox(14, DESK - 6, 32, 6, RAMP.teal, { r: 1 }); rf(16, DESK - 3.8, 28, 0.8, 0.4, RAMP.cream[4]);
    sbox(17, DESK - 11, 27, 5, RAMP.cream, { r: 1 }); for (let k = 0; k < 3; k++) ln(19, DESK - 9.8 + k * 1.1, 42, DESK - 9.8 + k * 1.1, 0.25, RAMP.cream[2]);
    sbox(15, DESK - 15, 29, 4, RAMP.orange, { r: 1 }); rf(36, DESK - 14.3, 2, 2.6, 0.5, RAMP.yellow[3]);
    // plant
    floorShadow(306, DESK, 11);
    potHi(306.5, DESK, 13, 12);
    c.beginPath(); c.moveTo(306.5, DESK - 14); c.quadraticCurveTo(305, DESK - 20, 306.5, DESK - 26); c.lineWidth = 0.9; c.strokeStyle = RAMP.green[1]; c.stroke();
    const sway = Math.sin(T / 8) * 0.06;
    leafHi(301, DESK - 24.5, 4, 1.8, -0.5 + sway); leafHi(309.5, DESK - 29.5, 4.2, 1.8, 0.4 + sway); leafHi(303.5, DESK - 20, 3, 1.4, -0.9 + sway); leafHi(311, DESK - 21.5, 3.6, 1.6, 0.7 + sway);
    // pencil cup
    floorShadow(331, DESK, 9);
    [[327, 'yellow', 9, -0.12], [331, 'red', 7, 0.05], [335, 'teal', 11, 0.16]].forEach(([x, k, h, rot]) => {
      c.save(); c.translate(x, DESK - 14); c.rotate(rot);
      rf(-1, -h, 2, h, 0.4, hg(-1, 1, [RAMP[k][4], RAMP[k][3], RAMP[k][2]]));
      poly([[-1, -h], [1, -h], [0, -h - 2.4]], RAMP.cream[3]); ell(0, -h - 2.2, 0.35, 0.35, RAMP.ink[1]);
      c.restore();
    });
    rf(324, DESK - 14, 14, 14, 1.5, hg(324, 338, cyl('blue'))); c.lineWidth = OL(); c.strokeStyle = RAMP.blue[0]; rrect(324, DESK - 14, 14, 14, 1.5); c.stroke();
    ell(331, DESK - 14, 7, 1.2, RAMP.blue[1]);
    for (let y = DESK - 10.5; y < DESK - 2; y += 3) ln(325.5, y, 336.5, y, 0.4, RAMP.blue[2]);
    // lamp (shade and bulb are drawn every frame in effects, so the light can switch)
    floorShadow(364, DESK, 12);
    ell(364, DESK - 1.5, 10, 2.2, vg(DESK - 3.7, DESK + 0.7, [RAMP.ink[5], RAMP.ink[2]])); c.lineWidth = OL(); c.strokeStyle = RAMP.ink[0]; c.stroke();
    ln(363, DESK - 3, 371, DESK - 29, 1.5, RAMP.ink[4]); ln(371, DESK - 29, 356, DESK - 34, 1.5, RAMP.ink[4]);
    sball(371, DESK - 29, 1.6, 1.6, RAMP.gray); sball(363, DESK - 3, 1.4, 1.4, RAMP.gray);
  }
  function lampShadeHi() {
    poly([[350, DESK - 41], [358, DESK - 41], [362, DESK - 33], [346, DESK - 33]], hg(346, 362, cyl('orange')), RAMP.orange[0], OL());
    ell(354, DESK - 41, 4, 1, RAMP.orange[4]);
  }
  function drawCanHi() {
    const { x, y, w, h } = CAN;
    floorShadow(x + w / 2 + 1, y + h, w / 2 + 2);
    poly([[x - 0.5, y + 1.5], [x + w + 0.5, y + 1.5], [x + w - 1.5, y + h], [x + 1.5, y + h]], hg(x, x + w, cyl('gray')), RAMP.gray[0], OL());
    for (let k = 3; k < w - 2; k += 3.5) ln(x + k, y + 5, x + k + (k - w / 2) * -0.06, y + h - 2, 0.5, 'rgba(0,0,0,.25)');
    ell(x + w / 2, y + 1.5, w / 2 + 1, 1.8, RAMP.gray[4]); ell(x + w / 2, y + 1.6, w / 2 - 0.4, 1.1, RAMP.ink[0]);
    sball(x + 5, y + 0.5, 2, 1.6, RAMP.cream);                                            // crumpled paper peeking out
  }

  /* ---------- window glass: weather, day and night, frost ---------- */
  function drawGlassHi() {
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
    c.fillStyle = flash ? '#d8e0ff' : vg(y, y + h, SKY); c.fillRect(x, y, w, h);
    if (kind === 'clear' || kind === 'cloudy') {
      if (day) { glow(x + 54, y + 12, 16, 'rgba(255,226,122,.5)'); sball(x + 54, y + 12, 5, 5, RAMP.yellow, { outline: false }); }
      else { glow(x + 54, y + 11, 10, 'rgba(220,230,255,.25)'); ell(x + 54, y + 11, 4.5, 4.5, RAMP.cream[4]); ell(x + 56.2, y + 9.8, 3.6, 3.6, SKY[0]); }
    }
    if (!day && kind === 'clear') [[6, 6], [18, 14], [30, 4], [40, 18], [62, 26], [10, 22], [48, 8]].forEach(([sx, sy], i) => { const tw = (T + i * 3) % 12 < 2; star4(x + sx, y + sy, tw ? 1.6 : 0.9, tw ? '#cfe2ff' : '#f2efe6'); });
    // hills and pines
    const hill = kind === 'snow' ? ['#c9d4e0', '#e8eef5'] : day ? ['#3b6e48', '#2f5d3a'] : ['#0d1a26', '#0a1420'];
    c.beginPath(); c.moveTo(x, y + h); for (let i = 0; i <= w; i += 2) c.lineTo(x + i, y + h - (8 + Math.sin(i / 9) * 3 + Math.sin(i / 4))); c.lineTo(x + w, y + h); c.closePath(); c.fillStyle = hill[0]; c.fill();
    c.beginPath(); c.moveTo(x, y + h); for (let i = 0; i <= w; i += 2) c.lineTo(x + i, y + h - (4 + Math.sin(i / 6 + 2) * 2)); c.lineTo(x + w, y + h); c.closePath(); c.fillStyle = hill[1]; c.fill();
    [[8, 9], [26, 11], [60, 8]].forEach(([tx, th]) => {
      const tc = kind === 'snow' ? '#f4f8fc' : day ? '#24492e' : '#060d14', by = y + h - 5;
      for (let k = 0; k < 3; k++) poly([[x + tx, by - th + k * th / 4 - 1], [x + tx + 2 + k * 1.2, by - th / 2 + k * th / 4 + 1], [x + tx - 2 - k * 1.2, by - th / 2 + k * th / 4 + 1]], tc);
    });
    // house
    const hx = x + 44, hy = y + h - 15;
    const wall = kind === 'snow' ? '#b9a48a' : day ? '#a8794f' : '#3a2a20';
    rf(hx, hy, 12, 8, 0.4, hg(hx, hx + 12, [day ? '#c99a6a' : '#4a3628', wall, wall]));
    rf(hx + 8.8, hy - 8, 2.2, 5, 0.3, day ? '#5a3a26' : '#24160e');
    poly([[hx - 1.5, hy + 0.3], [hx + 6, hy - 7], [hx + 13.5, hy + 0.3]], kind === 'snow' ? '#f4f8fc' : (day ? '#7a2a0a' : '#2a1208'));
    const lit = !day; rf(hx + 2.6, hy + 2.6, 3.4, 3.4, 0.4, day ? '#22457a' : (T % 50 < 48 ? '#ffd27a' : '#e0b060'));
    if (lit) glow(hx + 4.3, hy + 4.3, 6, 'rgba(255,210,122,.4)');
    rf(hx + 7, hy + 3.6, 2.2, 4.4, 0.5, day ? '#4a2f20' : '#1a0f08');
    if (temp != null && temp < 55) for (let k = 0; k < 6; k++) {
      const sy = hy - 10 - k * 2.2 - (T % 4) * 0.5, sx = hx + 10 + Math.sin((T + k * 3) / 3) * 1.5 + k * 0.5;
      ell(sx, sy, 1 + k * 0.35, 1 + k * 0.3, `rgba(210,215,225,${0.5 - k * 0.07})`);
    }
    const hot = temp != null && temp >= 88;
    if (hot && day && (kind === 'clear' || kind === 'cloudy')) { glow(x + 54, y + 12, 24, 'rgba(255,170,60,.4)'); sball(x + 54, y + 12, 7, 7, RAMP.orange, { outline: false }); }
    if (hot && day) { c.strokeStyle = 'rgba(255,240,200,.14)'; c.lineWidth = 0.6; for (let r = 0; r < 3; r++) { c.beginPath(); for (let i = 0; i <= w; i += 2) { const yy = y + h - 12 + r * 2 + Math.sin((i + T) / 3) * 0.8; i ? c.lineTo(x + i, yy) : c.moveTo(x + i, yy); } c.stroke(); } }
    // clouds
    const nC = { clear: 1, cloudy: 3, rain: 4, storm: 4, snow: 3, fog: 0 }[kind];
    const dark = kind === 'rain' || kind === 'storm';
    const cr = dark ? (day ? ['#2a3038', '#353c47', '#46505e'] : ['#151a22', '#1d2430', '#283244']) : (day ? ['#aab9cc', '#d8e6f5', '#ffffff'] : ['#1a2440', '#25335a', '#34467a']);
    for (let i = 0; i < nC; i++) {
      const cx = x + ((T * (1 + i % 2) * 0.5 + i * 29) % (w + 40)) - 20, cy = y + 6 + (i * 7) % 16;
      const g = vg(cy - 8, cy + 10, [cr[2], cr[1], cr[0]]);
      c.beginPath(); [[0, 4, 7], [7, 0, 8], [15, 3, 6], [20, 5, 5]].forEach(([dx, dy, r]) => { c.moveTo(cx + dx + r, cy + dy); c.arc(cx + dx, cy + dy, r, 0, PI2); });
      c.rect(cx - 6, cy + 5, 32, 5); c.fillStyle = g; c.fill();
    }
    if (dark) {
      c.strokeStyle = 'rgba(159,195,230,.8)'; c.lineWidth = 0.5; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i < 26; i++) { const rx = x + (Math.floor(Math.abs(Math.sin(i * 91.7)) * 997) + T * 2) % w, ry = y + (Math.floor(Math.abs(Math.sin(i * 47.3)) * 991) + T * 7) % h; c.moveTo(rx, ry); c.lineTo(rx - 2, ry + 3.5); }
      c.stroke();
      for (let i = 0; i < 5; i++) {                                     // drops running down the glass
        const dx = x + 6 + i * 14 + (i % 2) * 3, dy = y + ((T * (1 + i % 3) + i * 17) % (h + 6)) - 4;
        c.fillStyle = vg(dy - 5, dy, ['rgba(200,225,250,0)', 'rgba(200,225,250,.35)']); c.fillRect(dx - 0.3, dy - 5, 0.6, 5);
        ell(dx, dy, 0.9, 1.1, 'rgba(225,242,255,.85)');
      }
    }
    if (kind === 'storm' && T % 37 < 2) { c.beginPath(); [[30, 4], [28, 12], [31, 12], [26, 26], [24, 26]].forEach(([lx, ly], i) => i ? c.lineTo(x + lx, y + ly) : c.moveTo(x + lx, y + ly)); c.lineWidth = 1.2; c.strokeStyle = '#fff3c4'; c.lineJoin = 'round'; c.stroke(); }
    if (kind === 'snow') for (let i = 0; i < 24; i++) {
      const sx = x + ((i * 73) % w + Math.sin((T + i * 5) / 4) * 2 + w) % w, sy = y + (i * 47 + T) % h;
      ell(sx, sy, i % 3 === 0 ? 1.1 : 0.6, i % 3 === 0 ? 1.1 : 0.6, '#ffffff');
    }
    if (kind === 'fog') for (let i = 0; i < 5; i++) rf(x + ((T * 0.5 + i * 22) % (w + 40)) - 30, y + 8 + i * 9, 46, 4, 2, 'rgba(220,225,230,.28)');
    // glass reflection
    const rg = c.createLinearGradient(x, y, x + w, y + h); rg.addColorStop(0, 'rgba(255,255,255,.12)'); rg.addColorStop(0.3, 'rgba(255,255,255,.03)'); rg.addColorStop(0.31, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.fillRect(x, y, w, h);
    if (temp != null && temp <= 32) {                                    // icicles
      [5, 3, 7, 2, 4, 6, 3, 5, 2, 6, 4, 3, 7, 2, 5].forEach((len, i) => {
        const ix = x + 3 + i * 5; poly([[ix - 1.2, y], [ix + 1.2, y], [ix, y + len]], vg(y, y + len, ['#ffffff', '#cfe8f7', '#9cc3ea']));
        if ((T + i * 7) % 60 < 3) ell(ix, y + len + ((T + i * 7) % 60) * 3, 0.5, 0.7, '#cfe8f7');
      });
    }
    if (temp != null && temp <= 36) {                                    // frost grows in from the edges
      const amount = Math.min(1, (36 - temp) / 36), reach = 4 + amount * 18;
      [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([fx, fy]) => { const g = c.createRadialGradient(fx, fy, 0, fx, fy, reach * 1.6); g.addColorStop(0, 'rgba(235,248,255,.85)'); g.addColorStop(0.5, 'rgba(190,226,245,.45)'); g.addColorStop(1, 'rgba(160,205,235,0)'); c.fillStyle = g; c.fillRect(x, y, w, h); });
      c.lineWidth = 0.4; c.strokeStyle = 'rgba(255,255,255,.85)';
      if (amount > 0.25) [[2, 2, 1, 1], [w - 2, 2, -1, 1], [2, h - 2, 1, -1], [w - 2, h - 2, -1, -1]].forEach(([sx, sy, dx, dy]) => {
        const len = 6 + amount * 10; c.beginPath(); c.moveTo(x + sx, y + sy); c.lineTo(x + sx + dx * len, y + sy + dy * len);
        for (let i = 3; i < len; i += 3) { const px = x + sx + dx * i, py = y + sy + dy * i; c.moveTo(px, py); c.lineTo(px + dx * 3, py - dy * 3); c.moveTo(px, py); c.lineTo(px - dx * 3, py + dy * 3); }
        c.stroke();
      });
    }
    c.restore();
    rf(x + w / 2 - 1.2, y, 2.4, h, 0.6, hg(x + w / 2 - 1.2, x + w / 2 + 1.2, [RAMP.gray[4], RAMP.gray[2]]));
    rf(x, y + h / 2 - 1.2, w, 2.4, 0.6, vg(y + h / 2 - 1.2, y + h / 2 + 1.2, [RAMP.gray[4], RAMP.gray[2]]));
  }

  /* ---------- props ---------- */
  function propLaptopHi(x, appColor) {
    const y = DESK; floorShadow(x + 22, y, 24);
    sbox(x + 4, y - 30, 36, 25, RAMP.gray, { r: 2 });
    rf(x + 6.5, y - 27.5, 31, 20, 1, vg(y - 27.5, y - 7.5, ['#111823', '#0b0f17']));
    for (let i = 0; i < 6; i++) {
      const n = (i + (T >> 2)) % 9, ind = [0, 2, 4, 4, 2, 0, 2, 4, 2][n], len = 6 + (n * 7) % 14;
      rf(x + 9 + ind, y - 25.4 + i * 3, len, 1.2, 0.6, i % 3 === 1 ? RAMP.orange[3] : appColor);
      rf(x + 9 + ind + len + 2, y - 25.4 + i * 3, 3 + n % 4, 1.2, 0.6, '#8b8b9a');
    }
    if ((T >> 2) % 2) rf(x + 9, y - 25.6 + 5 * 3, 1, 1.8, 0.3, '#f2efe6');
    c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x + 24, y - 27.5, 13, 20);
    poly([[x + 2, y - 5], [x + 42, y - 5], [x + 45, y], [x - 1, y]], vg(y - 5, y, [RAMP.gray[4], RAMP.gray[2]]), RAMP.gray[0], OL());
    for (let i = 0; i < 9; i++) rf(x + 4.5 + i * 4, y - 3.6, 2.6, 1.2, 0.4, RAMP.gray[2]);
  }
  function propMonitorHi(x) {
    const y = DESK; floorShadow(x + 23, y, 14);
    sbox(x + 2, y - 36, 42, 28, RAMP.gray, { r: 2 });
    rf(x + 5, y - 33, 36, 22, 1, vg(y - 33, y - 11, ['#24456e', '#1d3557']));
    rf(x + 5, y - 33, 36, 4, 1, '#2a2a33');
    [['#ff5f56', 7.5], ['#ffbd2e', 10], ['#27c93f', 12.5]].forEach(([col, dx]) => ell(x + dx, y - 31, 0.9, 0.9, col));
    rf(x + 15, y - 32, 14, 2, 1, '#4b4b5c');
    rf(x + 7, y - 27, 32, 3, 0.8, '#a8c5e6'); rf(x + 7, y - 22, 14, 9, 1, '#5e93c9'); rf(x + 23, y - 22, 16, 2, 0.8, '#a8c5e6'); rf(x + 23, y - 18, 12, 2, 0.8, '#7a9bc0'); rf(x + 23, y - 14, 14, 1.2, 0.6, '#7a9bc0');
    rf(x + 7, y - 22 + ((T >> 1) % 9), 14, 0.8, 0.4, '#9cc3ea');
    poly([[x + 20, y - 8], [x + 26, y - 8], [x + 27.5, y - 3], [x + 18.5, y - 3]], hg(x + 18, x + 28, cyl('gray')), RAMP.gray[0], OL());
    ell(x + 23, y - 1.6, 10, 1.8, vg(y - 3.4, y, [RAMP.gray[4], RAMP.gray[2]]));
  }
  function propRecordHi(x) {
    const y = DESK; floorShadow(x + 23, y, 26);
    sbox(x, y - 9, 46, 9, RAMP.wood, { r: 2 });
    ell(x + 20, y - 11.5, 16.5, 4.4, '#0b0b10'); ell(x + 20, y - 12, 16, 4, hg(x + 4, x + 36, ['#1c1c24', '#2c2c36', '#16161b']));
    c.lineWidth = 0.25; c.strokeStyle = 'rgba(255,255,255,.12)'; for (let r = 5; r < 15; r += 2.5) { c.beginPath(); c.ellipse(x + 20, y - 12, r, r / 4, 0, 0, PI2); c.stroke(); }
    ell(x + 20, y - 12, 4, 1.1, RAMP.red[3]); ell(x + 20, y - 12, 0.6, 0.25, '#fff');
    const a = (T % 8) / 8 * PI2; ell(x + 20 + Math.cos(a) * 10, y - 12 + Math.sin(a) * 2.5, 1.2, 0.4, 'rgba(255,255,255,.7)');
    ln(x + 41, y - 22, x + 41, y - 11, 1.2, RAMP.gray[4]); ln(x + 41, y - 22, x + 32, y - 20.5, 1.2, RAMP.gray[4]); rf(x + 30.5, y - 21.5, 3, 2.6, 0.6, RAMP.gray[3]);
    sball(x + 41, y - 22, 2.2, 2.2, RAMP.gray);
  }
  function propReelHi(x) {
    const y = DESK, cx = x + 22, cy = y - 22; floorShadow(cx, y, 16);
    sball(cx, cy, 20, 20, RAMP.gray);
    const rot = (T % 10) / 10 * PI2 / 5;
    for (let k = 0; k < 5; k++) { const a = rot + k * PI2 / 5; ell(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 4.4, 4.4, vg(cy - 15, cy + 15, [RAMP.ink[1], RAMP.ink[3]])); }
    sball(cx, cy, 3, 3, RAMP.orange);
    for (let i = 0; i < 6; i++) { sbox(x + 46 + i * 9, y - 8, 8, 8, RAMP.ink, { r: 1 }); rf(x + 47.8 + i * 9, y - 6.2, 4.4, 4.4, 0.8, [RAMP.orange[3], RAMP.teal[3], RAMP.yellow[3]][(i + (T >> 1)) % 3]); }
  }
  function propPadHi(x) {
    const y = DESK; floorShadow(x + 20, y, 19);
    c.beginPath(); c.moveTo(x + 6, y - 14); c.lineTo(x + 34, y - 14); c.quadraticCurveTo(x + 41, y - 13, x + 39, y - 3); c.quadraticCurveTo(x + 36, y + 1, x + 30, y - 4); c.lineTo(x + 10, y - 4); c.quadraticCurveTo(x + 4, y + 1, x + 1, y - 3); c.quadraticCurveTo(x - 1, y - 13, x + 6, y - 14); c.closePath();
    c.fillStyle = vg(y - 14, y, [RAMP.purple[4], RAMP.purple[3], RAMP.purple[1]]); c.fill(); c.lineWidth = OL(); c.strokeStyle = RAMP.purple[0]; c.stroke();
    rf(x + 7, y - 11.5, 2, 6.5, 0.6, RAMP.ink[1]); rf(x + 4.8, y - 9.2, 6.5, 2, 0.6, RAMP.ink[1]);
    [[29, -11, 'red'], [32, -8.5, 'yellow'], [26, -8.5, 'teal'], [29, -6, 'green']].forEach(([dx, dy, k]) => sball(x + dx, y + dy, 1.2, 1.2, RAMP[k], { outline: false }));
  }
  function propMugHi(x) {
    const y = DESK; floorShadow(x + 9, y, 9);
    c.beginPath(); c.arc(x + 15, y - 8.5, 3.4, -1.4, 1.4); c.lineWidth = 1.6; c.strokeStyle = RAMP.cream[2]; c.stroke();
    rf(x + 2, y - 15, 13, 15, 1.6, hg(x + 2, x + 15, cyl('cream'))); c.lineWidth = OL(); c.strokeStyle = RAMP.cream[0]; rrect(x + 2, y - 15, 13, 15, 1.6); c.stroke();
    rf(x + 4, y - 10, 9, 4, 1, RAMP.orange[3]);
    ell(x + 8.5, y - 14.6, 5.6, 1.2, '#3a1d0e');
    c.lineWidth = 0.6; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const o = ((T + i * 3) % 8) * 0.6; c.beginPath(); c.moveTo(x + 5.5 + i * 3, y - 17 - o); c.bezierCurveTo(x + 3.5 + i * 3, y - 20 - o, x + 7.5 + i * 3, y - 23 - o, x + 5.5 + i * 3, y - 27 - o); c.strokeStyle = `rgba(210,210,230,${0.45 - o * 0.08})`; c.stroke(); }
  }
  function propClockHi(x) {
    const y = DESK, cx = x + 17, cy = y - 17; floorShadow(cx, y, 12);
    ln(cx - 10, y - 4, cx - 8, y - 1, 1.6, RAMP.orange[1]); ln(cx + 10, y - 4, cx + 8, y - 1, 1.6, RAMP.orange[1]);
    sball(cx - 9, cy - 12, 4, 3, RAMP.gray); sball(cx + 9, cy - 12, 4, 3, RAMP.gray); rf(cx - 1, cy - 17, 2, 4, 0.8, RAMP.gray[3]);
    sball(cx, cy, 13, 13, RAMP.orange);
    ell(cx, cy, 10, 10, vg(cy - 10, cy + 10, [RAMP.cream[5], RAMP.cream[3]]));
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI2; ln(cx + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6, cx + Math.cos(a) * 8.8, cy + Math.sin(a) * 8.8, k % 3 ? 0.4 : 0.8, RAMP.cream[1]); }
    const now = pcDate(), sa = (now.getSeconds() / 60) * PI2 - Math.PI / 2, ma = (now.getMinutes() / 60) * PI2 - Math.PI / 2, ha = ((now.getHours() % 12 + now.getMinutes() / 60) / 12) * PI2 - Math.PI / 2;
    ln(cx, cy, cx + Math.cos(ha) * 4.5, cy + Math.sin(ha) * 4.5, 1.2, '#121218'); ln(cx, cy, cx + Math.cos(ma) * 7, cy + Math.sin(ma) * 7, 0.8, '#121218');
    ln(cx, cy, cx + Math.cos(sa) * 8, cy + Math.sin(sa) * 8, 0.4, RAMP.red[3]); ell(cx, cy, 0.9, 0.9, RAMP.red[3]);
  }
  const PROPS_HI = { laptop: propLaptopHi, monitor: propMonitorHi, record: propRecordHi, reel: propReelHi, pad: propPadHi, mug: propMugHi, clock: propClockHi };

  /* ---------- bot extras, held things, effects ---------- */
  function sparklesHi(cx, cy, col, age) {
    const r = 10 + age / 40;
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI2 + age / 400, x = cx + Math.cos(a) * r * 1.4, y = cy + Math.sin(a) * r, s = (T + i) % 2 ? 1.8 : 2.8; glow(x, y, s * 2, col + '55'); star4(x, y, s, col); ell(x, y, 0.5, 0.5, '#fff'); }
  }
  function batteryHi(lx, ly, lw, lh) {
    const t = ((performance.now() - (M.act ? M.act.st : 0)) / 8000), fill = Math.min(1, 0.15 + t);
    const bx = lx + 7, by = ly + 9, bw = 26, bh = 16;
    rrect(bx, by, bw, bh, 2.5); c.lineWidth = 1.4; c.strokeStyle = LCD[0]; c.stroke(); rf(bx + bw + 0.8, by + 5, 2.2, 6, 1, LCD[0]);
    rf(bx + 2.2, by + 2.2, (bw - 4.4) * fill, bh - 4.4, 1.2, LCD[0]);
    if (T % 8 < 5) poly([[bx + 14, by + 2.5], [bx + 9.5, by + 9], [bx + 13, by + 9], [bx + 11.5, by + 13.5], [bx + 16.5, by + 7], [bx + 13, by + 7]], LCD[5]);
  }
  function drawHeldHi() {
    const pose = M.pose, X = M.bx, Y = M.by; if (!pose) return;
    const hand = (x, y) => sball(x, y, 4, 4, RAMP.slate);
    if (pose === 'mailhold' || pose === 'mail') { if (charNow()) mailHeld(pose, X + 38, Y + 12); else { mailHeld(pose, X, Y); hand(X + 6, Y + 57); hand(X + BW - 6, Y + 57); } }   // the characters have no hands: the letter stands at their right side, so it does not cover the face
    if (pose === 'book') {
      const bx = X + 8, by = Y + 50 + (charNow() ? (depthOn() ? 12 : 5) : 0);
      rf(bx - 1, by, 46, 15, 2, RAMP.red[2]);
      [[bx + 1, 1], [bx + 43, -1]].forEach(([px, d]) => { c.beginPath(); c.moveTo(bx + 22, by + 1); c.quadraticCurveTo(bx + 22 - d * 10, by - 1.5, px, by + 1); c.lineTo(px, by + 13.5); c.quadraticCurveTo(bx + 22 - d * 10, by + 11.5, bx + 22, by + 13.5); c.closePath(); c.fillStyle = vg(by, by + 14, [RAMP.cream[5], RAMP.cream[4]]); c.fill(); });
      ln(bx + 22, by + 1, bx + 22, by + 13.5, 0.6, RAMP.cream[1]);
      for (let k = 0; k < 4; k++) { ln(bx + 4, by + 4 + k * 2.6, bx + 19, by + 4 + k * 2.6, 0.35, RAMP.gray[2]); ln(bx + 25, by + 4 + k * 2.6, bx + 40, by + 4 + k * 2.6, 0.35, RAMP.gray[2]); }
      if ((T % 24) < 4) { const f = (T % 24) / 4; c.beginPath(); c.moveTo(bx + 22, by + 1); c.quadraticCurveTo(bx + 22 - f * 12, by - 6, bx + 22 - f * 20, by + 1); c.lineTo(bx + 22 - f * 20, by + 13); c.quadraticCurveTo(bx + 22 - f * 12, by + 7, bx + 22, by + 13.5); c.closePath(); c.fillStyle = RAMP.cream[5]; c.fill(); }
      hand(X + 6, by + 7); hand(X + BW - 6, by + 7);
    }
    if (pose === 'water') {
      const hx = X + BW + (avNow() ? 4 : 26), hy = Y + 52;
      c.beginPath(); c.arc(hx + 2, hy - 5, 4, Math.PI, 0); c.lineWidth = 1.2; c.strokeStyle = RAMP.blue[2]; c.stroke();
      rf(hx - 4, hy - 4, 12, 9, 2.5, hg(hx - 4, hx + 8, cyl('blue'))); c.lineWidth = OL(); c.strokeStyle = RAMP.blue[0]; rrect(hx - 4, hy - 4, 12, 9, 2.5); c.stroke();
      ln(hx + 7, hy - 1, hx + 13, hy - 8, 1.4, RAMP.blue[3]); ell(hx + 13.5, hy - 8.5, 1.8, 1, RAMP.blue[4], -0.6);
      for (let k = 0; k < 4; k++) { const dy = (T * 3 + k * 5) % 14; ell(hx + 13.5 + (k % 2), hy - 7 + dy, 0.5, 0.8, '#8fd8ff'); }
    }
    if (pose === 'charge') {
      const sx2 = X + BW + (avNow() ? -13 : 2), sy2 = Y + 66, ex = 154, ey = 199 - outletLift();
      c.beginPath(); c.moveTo(sx2, sy2); c.bezierCurveTo(sx2 + 8, sy2 + 30, ex - 20, ey + 12, ex, ey); c.lineWidth = 1.3; c.lineCap = 'round'; c.strokeStyle = RAMP.ink[1]; c.stroke();
      rf(sx2 - 1.5, sy2 - 2, 4, 5, 1, RAMP.gray[3]); rf(ex - 2, ey - 2, 4, 4, 1, RAMP.gray[3]);
    }
  }
  function drawBallHi(x, y) { sball(x, y, 3, 3, RAMP.cream); c.lineWidth = 0.3; c.strokeStyle = RAMP.gray[2]; c.beginPath(); c.moveTo(x - 2, y - 0.5); c.lineTo(x, y + 0.5); c.lineTo(x + 1.5, y - 1); c.moveTo(x - 1, y + 1.8); c.lineTo(x + 1, y + 1); c.stroke(); }
  function effectsHi(now) {
    if (now - M.swish < 1400) sparklesHi(CAN.x + CAN.w / 2, CAN.y - 6, '#ffd23f', now - M.swish);
    if (now - M.plantHappy < 1600) sparklesHi(306, DESK - 26, '#6fdc6f', now - M.plantHappy);
    if (now - M.click < 300) star4(364, DESK - 7, 2.4, '#ffffff');
    if (M.lampOn) { glow(354, DESK - 31, 12, 'rgba(255,220,140,.55)'); ell(354, DESK - 33, 4, 1.4, '#fff6c8'); } else ell(354, DESK - 33, 4, 1.4, RAMP.ink[2]);
    lampShadeHi();
  }

  /* ---------- holidays ---------- */
  function heartPath(x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.3, x, y - s * 0.4); c.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); c.closePath(); }
  function garlandHi(x0, y0, x1, sag, cols, kind) {
    c.beginPath(); for (let x = x0; x <= x1; x += 2) { const t = (x - x0) / (x1 - x0), y = y0 + Math.sin(t * Math.PI) * sag; x === x0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.lineWidth = 0.5; c.strokeStyle = '#1c2a1c'; c.stroke();
    let n = 0;
    for (let x = x0 + 4; x < x1 - 2; x += 9, n++) {
      const t = (x - x0) / (x1 - x0), y = y0 + Math.sin(t * Math.PI) * sag + 1, col = cols[n % cols.length];
      if (kind === 'flag') poly([[x - 3.5, y], [x + 3.5, y], [x, y + 5]], col, 'rgba(0,0,0,.3)', 0.3);
      else if (kind === 'heart') { heartPath(x, y + 2.6, 2.2); c.fillStyle = col; c.fill(); }
      else if (kind === 'leaf') { ell(x, y + 3, 1.6, 2.6, col, 0.3); ln(x, y + 0.5, x + 0.4, y + 6, 0.3, '#5a3a1a'); }
      else if (kind === 'shamrock') { [[-1.2, 2], [1.2, 2], [0, 0.6]].forEach(([dx, dy]) => ell(x + dx, y + dy + 1.4, 1.3, 1.3, '#3bdc5a')); ln(x, y + 3, x + 0.6, y + 6, 0.4, '#1f8a3d'); }
      else { const on = ((T >> 2) + n) % 3 !== 0; rf(x - 0.8, y, 1.6, 1.4, 0.3, '#2a2a2a'); if (on) glow(x, y + 3, 5, col + '66'); ell(x, y + 3, 1.4, 2, on ? col : '#3a3a48'); if (on) ell(x - 0.4, y + 2.3, 0.4, 0.6, 'rgba(255,255,255,.8)'); }
    }
  }
  function pumpkinHi(px, py, rx, ry, lit) {
    [[-rx * 0.45, rx * 0.6], [rx * 0.45, rx * 0.6], [0, rx * 0.62]].forEach(([dx, r]) => { ell(px + dx, py, r, ry, vg(py - ry, py + ry, [RAMP.orange[4], RAMP.orange[3], RAMP.orange[1]])); c.lineWidth = 0.35; c.strokeStyle = RAMP.orange[1]; c.stroke(); });
    rf(px - 0.8, py - ry - 2.5, 1.6, 3, 0.6, RAMP.green[1]);
    if (lit) { glow(px, py, rx * 1.8, 'rgba(255,170,60,.4)'); const L = T % 6 < 5 ? '#ffe27a' : '#ffb347'; poly([[px - 4.5, py - 1], [px - 1.5, py - 1], [px - 3, py - 3.5]], L); poly([[px + 1.5, py - 1], [px + 4.5, py - 1], [px + 3, py - 3.5]], L);
      c.beginPath(); c.moveTo(px - 4.5, py + 1.5); c.quadraticCurveTo(px, py + 5.5, px + 4.5, py + 1.5); c.lineTo(px + 2, py + 2.8); c.lineTo(px, py + 2); c.lineTo(px - 2, py + 2.8); c.closePath(); c.fillStyle = L; c.fill(); }
  }
  function decorationsHi() {
    const h = holiday(); if (!h) return;
    holidayProp(h);
    const cols = HOLS[h] || HOLS.xmas, kind = { july4: 'flag', cinco: 'flag', pride: 'flag', mardigras: 'flag', valentine: 'heart', thanks: 'leaf', stpat: 'shamrock', earth: 'shamrock' }[h] || 'bulb';
    garlandHi(16, 21, 108, 6, cols, kind); garlandHi(10, DESK + 6, 200, 6, cols, kind); garlandHi(200, DESK + 6, 390, 6, cols, kind);
    if (h === 'xmas') {
      c.beginPath(); c.moveTo(330, 79); c.lineTo(337, 79); c.lineTo(337, 85); c.quadraticCurveTo(342, 85, 341, 89); c.quadraticCurveTo(340, 91.5, 335, 90.5); c.lineTo(331, 89.5); c.quadraticCurveTo(329.5, 88, 330, 85); c.closePath();
      c.fillStyle = vg(79, 91, [RAMP.red[4], RAMP.red[2]]); c.fill(); rf(329.4, 77, 8.2, 3, 1.4, '#ffffff');
      xmasFloor();
    }
    if (h === 'halloween') {
      pumpkinHi(245, DESK - 6, 8, 6, true);
      for (let i = 0; i < 2; i++) { const bx = 130 + i * 50 + Math.sin(T / 6 + i) * 12, by = 100 + Math.cos(T / 5 + i) * 6, up = (T + i * 3) % 4 < 2 ? -1 : 1;
        c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - 3, by + up * 3, bx - 6, by + up); c.quadraticCurveTo(bx - 4, by + 1, bx - 2, by + 1.5); c.lineTo(bx + 2, by + 1.5); c.quadraticCurveTo(bx + 4, by + 1, bx + 6, by + up); c.quadraticCurveTo(bx + 3, by + up * 3, bx, by); c.fillStyle = '#1a1020'; c.fill(); ell(bx, by + 0.8, 1.4, 1.4, '#1a1020'); }
      c.lineWidth = 0.3; c.strokeStyle = 'rgba(160,160,200,.6)'; c.beginPath();
      for (let k = 0; k < 4; k++) { const a = k / 3 * Math.PI / 2; c.moveTo(0, 22); c.lineTo(Math.cos(a) * 18, 22 + Math.sin(a) * 18); }
      for (let r = 5; r < 18; r += 4) { c.moveTo(r, 22); c.quadraticCurveTo(r * 0.75, 22 + r * 0.5, 0, 22 + r); } c.stroke();
    }
    if (h === 'easter') {
      const bx = 238, by = 198;
      c.beginPath(); c.arc(bx, by + 1, 9, Math.PI, 0); c.lineWidth = 1; c.strokeStyle = RAMP.wood[3]; c.stroke();
      [['#ffb0d8', -6], ['#b0e0ff', -1], ['#fff2a0', 4]].forEach(([col, dx]) => { ell(bx + dx, by - 0.5, 2.4, 3.2, col); ln(bx + dx - 2, by - 0.5, bx + dx + 2, by - 0.5, 0.5, 'rgba(255,255,255,.8)'); });
      poly([[bx - 10, by], [bx + 10, by], [bx + 8, by + 10], [bx - 8, by + 10]], hg(bx - 10, bx + 10, cyl('wood')), RAMP.wood[0], OL());
      for (let k = -7; k < 8; k += 2.5) ln(bx + k, by + 1.5, bx + k * 0.85, by + 9, 0.4, RAMP.wood[2]);
    }
    if (h === 'thanks') pumpkinHi(245, DESK - 5, 7, 5, false);
    if (h === 'newyear') for (let i = 0; i < 18; i++) { const x = (i * 53 + T * (1 + i % 3)) % 400, y = (i * 37 + T * 2) % 200; c.save(); c.translate(x, y); c.rotate((T + i) * 0.3); c.fillStyle = cols[i % cols.length]; c.fillRect(-1.2, -0.5, 2.4, 1); c.restore(); }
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
  // Reading pixels straight from the scene canvas makes Chrome 69 (the Car Thing) use about 3 MB more memory each
  // second, until the device stops the browser. The scene is first copied to two small canvases (the browser keeps
  // small canvases in plain memory), and the pixels are read from those into one buffer that is used again each frame.
  const rdC = [0, 1].map(() => { const k = document.createElement('canvas'); k.width = LW; k.height = LH / 2; const x = k.getContext('2d'); x.globalCompositeOperation = 'copy'; return x; });
  const rdBuf = new Uint32Array(LW * LH), rdBytes = new Uint8ClampedArray(rdBuf.buffer);
  function readScene() {
    for (let k = 0; k < 2; k++) {
      rdC[k].drawImage(lo, 0, -k * LH / 2);
      const im = rdC[k].getImageData(0, 0, LW, LH / 2);
      rdBytes.set(im.data, k * LW * (LH / 2) * 4);
      (window as any).__freeBuf(im.data.buffer);
    }
    return rdBuf;
  }
  const lo8 = document.createElement('canvas'); lo8.width = LW; lo8.height = LH;
  const c8 = lo8.getContext('2d', { willReadFrequently: true });
  const out8 = c8.createImageData(LW, LH), out8u = new Uint32Array(out8.data.buffer);
  function finish8(ctx) {
    // NES-style: same pixel grid as the 16-bit scene, but only NES colors. In-between shades become a 2-color
    // checker dither (as NES games did), and the darkest wall tones lift to deep navy instead of flat black.
    const d = rdBytes, u = out8u; readScene();
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const i = y * LW + x, o = i * 4;
      const e = nes2(d[o], d[o + 1], d[o + 2]);
      u[i] = e.t > BAYER8[(y & 3) * 4 + (x & 3)] ? e.b : e.a;
    }
    c8.putImageData(out8, 0, 0);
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
    const src = readScene(), W = LW, W2 = LW * 2;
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
    // (A bloom pass was here. Chrome 69 on the Car Thing lost memory on each enlarged draw of the small canvas.)
    // soft top light and a smoother vignette
    const g = ctx.createLinearGradient(0, 0, 0, LH * 2); g.addColorStop(0, 'rgba(120,150,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.10)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, LW * 2, LH * 2);
  }

  // 64-bit and HD: the scene is already full size. Add the look's light on top.
  // N64 look: the scene is drawn at half size, put through a 15-bit color buffer with ordered dither
  // (like the N64 frame buffer), colors pushed a little, then stretched with bilinear blur, plus distance fog.
  const n64 = document.createElement('canvas'); n64.width = LW; n64.height = LH; const n64c = n64.getContext('2d');
  let n64Slow = 0;
  function finishHi(ctx) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (HI === 64) {        // crisp at full size; the 64-bit character comes from flat shading, bold outlines and a little fog
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(hc, 0, 0); ctx.restore();
      const f = ctx.createLinearGradient(0, 0, 0, LH * 2); f.addColorStop(0, 'rgba(120,140,200,.06)'); f.addColorStop(.4, 'rgba(120,140,200,0)'); f.addColorStop(1, 'rgba(20,10,40,.10)');
      ctx.fillStyle = f; ctx.fillRect(0, 0, LW * 2, LH * 2);
      return;
    }
    // HD: crisp at full size, with a gentle vignette
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(hc, 0, 0);
    // No bloom pass here: drawing a small glow canvas enlarged over the screen on every frame made Chrome 69 on the Car Thing
    // use more memory each second until the system stopped the browser (measured 2026-12-20).
    ctx.restore();
    const v = ctx.createRadialGradient(LW, LH * 0.9, LH * 0.5, LW, LH, LW * 1.15); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, LW * 2, LH * 2);
  }

  const lastBot = { x: 92, y: 93 };     // low-res position, read by the thought bubble

  /* ---------- avatars: the same bot in other colors, with a small topper on the head ----------
     body = 6 tones dark to light, lcd = screen tones (ink, mid, -, background, -, highlight), boots = 6 tones. */
  const SKINS = {
    classic:  { top: '' },
    cherry:   { top: 'antenna', body: ['#1c0507', '#3d0c10', '#6b1419', '#9a2027', '#c43a40', '#e8686c'], lcd: ['#3b1d00', '#7a4a08', '#e0a020', '#f0b838', '#f8cc60', '#ffe49a'], boots: ['#2c2820', '#6b6352', '#b3a98f', '#e2d9c0', '#f2efe6', '#ffffff'] },
    mint:     { top: 'cat', body: ['#04201c', '#0c3b35', '#15655a', '#239482', '#4fbfae', '#8fe3d6'], lcd: ['#0b2a3a', '#2b5d78', '#a8d8ea', '#bfe6f2', '#d6f1f8', '#f0fbff'], boots: ['#3a1405', '#7a2a0a', '#c45216', '#ff6a1f', '#ff9a5c', '#ffc9a3'] },
    grape:    { top: 'crown', body: ['#130822', '#27124a', '#3f2270', '#5d3a9c', '#8562c8', '#b79cea'], lcd: null, boots: ['#062824', '#0f4f48', '#1f8a7d', '#35c2b0', '#6fdccd', '#b5f0e8'] },
    snow:     { top: 'antenna', body: ['#2a2c36', '#5c6072', '#9296a8', '#c3c7d6', '#e2e5ee', '#ffffff'], lcd: ['#bff5c9', '#5fbf7a', '#123524', '#0c2418', '#184a30', '#e8fff0'], boots: ['#2a0505', '#6b0f12', '#a81d22', '#e0383e', '#ff6b6f', '#ffb0b2'] },
    midnight: { top: 'cat', body: ['#5a5a86', '#15151f', '#21212e', '#303044', '#474764', '#6e6e96'], lcd: ['#00181f', '#04505f', '#19b5cf', '#2fd0e8', '#7fe6f5', '#d4fbff'], boots: ['#160a26', '#2e1650', '#4a2a7a', '#7048b0', '#9a78d6', '#c8b4f0'] },
  };
  const SKIN0 = { body: RAMP.slate, lcd: LCD.slice(), boots: RAMP.yellow };
  function skinNow() { return SKINS[S && S.avatar] || SKINS.classic; }
  function skinOn() { const ch0 = charNow(); if (ch0) { RAMP.slate = rampOf(ch0.body); return; } const k = skinNow(); RAMP.slate = k.body || SKIN0.body; RAMP.yellow = k.boots || SKIN0.boots; const l = k.lcd || SKIN0.lcd; for (let i = 0; i < 6; i++) LCD[i] = l[i]; }
  function skinOff() { RAMP.slate = SKIN0.body; RAMP.yellow = SKIN0.boots; for (let i = 0; i < 6; i++) LCD[i] = SKIN0.lcd[i]; }
  function tri(xl, xr, xp, yb, yt, col, line) {          // a triangle with a flat base, on the pixel grid in the pixel looks
    if (HI) return dpoly([[xl, yb], [xr, yb], [xp, yt]], col, line);
    for (let y = yt; y < yb; y++) { const t = (y - yt) / (yb - yt), a = Math.round(xp + (xl - xp) * t), b = Math.round(xp + (xr - xp) * t); R(a - 1, y, b - a + 2, 1, line); R(a, y, Math.max(1, b - a), 1, col); }
  }
  function topper(X, Y) {                                // drawn before the body, so its base sits behind the head
    const kind = skinNow().top, B = RAMP.slate, cx = X + BW / 2;
    if (kind === 'antenna') {
      const ec = M.earCol || '#7bd88f';
      const up = HI ? 6 : 0;                                // the smooth head has taller bumps, so the antenna is longer there
      R(cx - 1, Y - 9 - up, 2, 12 + up, B[1]); R(cx - 1, Y - 9 - up, 1, 12 + up, B[4]);
      if (HI) { if (mixOk()) glow(cx, Y - 11 - up, 8, ec + '66'); sball(cx, Y - 11 - up, 3, 3, rampOf(ec)); } else { R(cx - 3, Y - 13, 6, 5, B[0]); R(cx - 2, Y - 14, 4, 7, B[0]); R(cx - 2, Y - 13, 4, 5, ec); P(cx - 1, Y - 12, '#ffffff'); }
    } else if (kind === 'cat') {
      tri(X + 5, X + 21, X + 9, Y + 3, Y - 10, B[3], B[0]); tri(X + 9, X + 18, X + 11, Y + 3, Y - 5, RAMP.red[4], RAMP.red[4]);
      tri(X + BW - 21, X + BW - 5, X + BW - 9, Y + 3, Y - 10, B[3], B[0]); tri(X + BW - 18, X + BW - 9, X + BW - 11, Y + 3, Y - 5, RAMP.red[4], RAMP.red[4]);
    } else if (kind === 'crown') {
      const G = ['#3d2b00', '#c79a12', '#ffd23f', '#fff3c4'];
      [X + 19, X + 30, X + 41].forEach((px, i) => tri(px - 5, px + 5, px, Y + 1, Y - (i === 1 ? 11 : 8), G[2], G[0]));
      R(X + 13, Y - 2, BW - 26, 5, G[0]); R(X + 14, Y - 1, BW - 28, 3, G[1]); R(X + 14, Y - 1, BW - 28, 1, G[3]);
      [X + 19, X + 30, X + 41].forEach((px, i) => R(px - 1, Y, 2, 2, i === 1 ? RAMP.red[3] : RAMP.teal[3]));
    }
  }
  function mixOk() { return (S.bits || 16) !== 8; }

  /* ---------- character avatars (from the first avatar sheet): Fuzz, Blob, Cat, Ghost, Retro ----------
     Pixel looks draw the sprite map (one cell = 3 game pixels). Smooth looks draw the same shape with curves. */
  const CHARS = {
    fuzz: { body: '#3a3a48', big: true, eyes: [[4, 5], [10, 5]], fg: '#f2efe6', pupil: '#000000', pal: { W: '#f2efe6', K: '#111116' },
      map: ['.......W.....W......', '...W...WW...WW..W...', '...WW.WKKW.WKKWWW...', '....WWKKKKWKKKKW....', '.WWWKKKKKKKKKKKKKWW.', '..WKKKKKKKKKKKKKKKW.', 'WWKKKKKKKKKKKKKKKKWW', '.WKKKKKKKKKKKKKKKKW.',
            'WWKKKKKKKKKKKKKKKKKW', '.WKKKKKKKKKKKKKKKKWW', 'WWKKKKKKKKKKKKKKKKW.', '.WKKKKKKKKKKKKKKKKKW', '..WKKKKKKKKKKKKKKWW.', '.WWWKKKKKKKKKKKKKW..', '...WWKKKWWWKKKKWWW..', '....W.WW...WW..W....'] },
    blob: { body: '#35c2b0', light: true, eyes: [[5, 5], [11, 5]], fg: '#0c0c14', pupil: '#f2efe6', pal: { O: '#0b3b36', T: '#35c2b0', W: '#bff5ee', D: '#279283' },
      map: ['......OOOOOOOO......', '....OOTTTTTTTTOO....', '...OTTWTTTTTTTTTO...', '..OTTWTTTTTTTTTTTO..', '..OTTTTTTTTTTTTTTO..', '.OTTTTTTTTTTTTTTTTO.', '.OTTTTTTTTTTTTTTTTO.', 'OTTTTTTTTTTTTTTTTTTO',
            'OTTTTTTTTTTTTTTTTTTO', 'OTTTTTTTTTTTTTTTTTTO', 'OTTTTTTTTTTTTTTTTTTO', 'ODDDDDDDDDDDDDDDDDDO', '.OOOOOOOOOOOOOOOOOO.'] },
    cat: { body: '#e8892f', light: true, eyes: [[5, 5], [11, 5]], fg: '#1a1a1a', pupil: '#ffd23f', pal: { O: '#000000', K: '#e8892f', P: '#f4a6a6', W: '#f2efe6' },
      map: ['.OO..............OO.', '.OKO............OKO.', '.OKKO..........OKKO.', '.OKPKOOOOOOOOOOKPKO.', '.OKKKKKKKKKKKKKKKKO.', 'OKKKKKKKKKKKKKKKKKKO', 'OKKKKKKKKKKKKKKKKKKO', 'OKKKKKKKKKKKKKKKKKKO',
            'OKKKKKKKKKKKKKKKKKKO', 'WKKKKKKKKPPKKKKKKKKW', 'OKKKKKKKKKKKKKKKKKKO', '.OKKKKKKKKKKKKKKKKO.', '..OKKKKKKKKKKKKKKO..', '...OOOOOOOOOOOOOO...'] },
    ghost: { body: '#d8d5cc', light: true, float: true, eyes: [[5, 5], [11, 5]], fg: '#0c0c14', pupil: '#f2efe6', pal: { O: '#9a9ab0', W: '#f2efe6' },
      map: ['......OOOOOOOO......', '....OOWWWWWWWWOO....', '...OWWWWWWWWWWWWO...', '..OWWWWWWWWWWWWWWO..', '..OWWWWWWWWWWWWWWO..', '.OWWWWWWWWWWWWWWWWO.', '.OWWWWWWWWWWWWWWWWO.', '.OWWWWWWWWWWWWWWWWO.',
            '.OWWWWWWWWWWWWWWWWO.', '.OWWWWWWWWWWWWWWWWO.', '.OWWWWWWWWWWWWWWWWO.', '.OWWWWWWWWWWWWWWWWO.', '.OWWOOWWWOOWWWOOWWO.', '..OO..OOO..OOO..OO..'] },
    retro: { body: '#cfc6b0', eyes: [[4, 6], [11, 6]], fg: '#46e06a', pupil: '#0d2b14', pal: { A: '#8b8b9a', G: '#cfc6b0', S: '#0d2b14', R: '#ff5f56', Y: '#ffbd2e' },
      map: ['......A.......A.....', '.......A.....A......', '........A...A.......', 'GGGGGGGGGGGGGGGGGGGG', 'GSSSSSSSSSSSSSSSSGGG', 'GSSSSSSSSSSSSSSSSGRG', 'GSSSSSSSSSSSSSSSSGGG', 'GSSSSSSSSSSSSSSSSGYG',
            'GSSSSSSSSSSSSSSSSGGG', 'GSSSSSSSSSSSSSSSSGGG', 'GSSSSSSSSSSSSSSSSGGG', 'GGGGGGGGGGGGGGGGGGGG', '......GGGGGGGG......', '....GGGGGGGGGGGG....'] },
  };
  Object.keys(AV).forEach(id => { CHARS[id] = { body: AV[id].hand, av: AV[id] }; });      // the anime and game avatars: see avatars.ts
  function charNow() { return CHARS[S && S.avatar] || null; }
  function avNow() { const ch = charNow(); return ch && ch.av ? ch : null; }                // these have hands
  let TOPF = 0;                                         // 1 while the lighter top face of a character is drawn
  function charShapeHi(id, x, y, w, h) {                 // the smooth body, in the same box as the sprite
    const cx = x + w / 2, flat = HI === 64, lw = OL() * 1.6;
    const fillOf = (a, b) => { if (flat) return b; const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    c.lineJoin = 'round';
    // Light on the body, inside its outline. 64-bit: two hard bands. HD: a soft glow from the top left and a soft dark base.
    const shade = () => { c.save(); c.clip();
      if (TOPF) { c.fillStyle = 'rgba(255,255,255,.40)'; c.fillRect(x - 12, y - 12, w + 24, h + 24); c.restore(); return; }
      if (flat) { c.fillStyle = 'rgba(255,255,255,.17)'; c.fillRect(x - 12, y - 12, w + 24, h * 0.30 + 12); c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(x - 12, y + h * 0.66, w + 24, h); }
      else { const g = c.createRadialGradient(x + w * 0.3, y + h * 0.2, 1, x + w * 0.3, y + h * 0.2, w * 0.75); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - 12, y - 12, w + 24, h + 24);
        const d = c.createLinearGradient(0, y + h * 0.55, 0, y + h); d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(1, 'rgba(0,0,0,.30)'); c.fillStyle = d; c.fillRect(x - 12, y + h * 0.55, w + 24, h); }
      c.restore(); };
    if (id === 'blob') {
      c.beginPath(); c.moveTo(x + 1, y + h - 2); c.bezierCurveTo(x - 1, y + h * 0.35, x + w * 0.22, y, cx, y); c.bezierCurveTo(x + w * 0.78, y, x + w + 1, y + h * 0.35, x + w - 1, y + h - 2); c.quadraticCurveTo(cx, y + h + 1, x + 1, y + h - 2); c.closePath();
      c.fillStyle = fillOf('#5fdccb', '#279283'); c.fill(); shade(); c.lineWidth = lw; c.strokeStyle = '#0b3b36'; c.stroke();
      ell(x + w * 0.27, y + h * 0.22, 4.5, 2.6, 'rgba(255,255,255,.55)', -0.6);
    } else if (id === 'ghost') {
      const l = x + 4, r = x + w - 4, b = y + h - 2, n = 4, sw = (r - l) / n;
      c.beginPath(); c.moveTo(l, b); c.lineTo(l, y + h * 0.42); c.bezierCurveTo(l, y - 1, r, y - 1, r, y + h * 0.42); c.lineTo(r, b);
      for (let i = 0; i < n; i++) c.quadraticCurveTo(r - sw * (i + 0.5), b - 12, r - sw * (i + 1), b);
      c.closePath(); c.fillStyle = fillOf('#ffffff', '#dcd8cf'); c.fill(); shade(); c.lineWidth = lw; c.strokeStyle = '#9a9ab0'; c.stroke();
    } else if (id === 'cat') {
      const ear = (ex, dir) => { dpoly([[ex, y + 15], [ex + dir * 2, y], [ex + dir * 14, y + 11]], fillOf('#f5a04a', '#e8892f'), '#000000', lw); dpoly([[ex + dir * 2.5, y + 12], [ex + dir * 3.5, y + 4.5], [ex + dir * 9.5, y + 11]], '#f4a6a6'); };
      ear(x + 4, 1); ear(x + w - 4, -1);
      rrect(x, y + 10, w, h - 10, 12); c.fillStyle = fillOf('#f5a04a', '#d9771f'); c.fill(); shade(); c.lineWidth = lw; c.strokeStyle = '#000000'; c.stroke();
      ell(cx, y + 28.5, 2.6, 1.6, '#f4a6a6');
      [[-1, 0], [1, 0], [-1, 3], [1, 3]].forEach(([d, dy]) => ln(cx + d * (w / 2 - 13), y + 27 + dy, cx + d * (w / 2 - 3), y + 26 + dy * 1.5, 0.5, '#f2efe6'));
    } else if (id === 'retro') {
      ln(cx, y + 9, cx - 12, y, 1, '#8b8b9a'); ln(cx, y + 9, cx + 12, y, 1, '#8b8b9a'); ell(cx - 12, y, 1.3, 1.3, '#c9c9d4'); ell(cx + 12, y, 1.3, 1.3, '#c9c9d4');
      rf(cx - 12, y + 34, 24, 4, 1, '#b3a98f'); rf(cx - 18, y + 38, 36, 4, 1.5, fillOf('#e2d9c0', '#b3a98f'));
      rrect(x, y + 9, w, 27, 4); c.fillStyle = fillOf('#e6dec9', '#bdb49c'); c.fill(); shade(); c.lineWidth = lw; c.strokeStyle = '#5c5645'; c.stroke();
      rf(x + 3, y + 12, 48, 21, 3, '#0d2b14'); if (!flat) { c.fillStyle = 'rgba(120,255,160,.07)'; for (let k = 0; k < 7; k++) c.fillRect(x + 3, y + 13 + k * 3, 48, 1); }
      ell(x + 55.5, y + 16.5, 1.6, 1.6, '#ff5f56'); ell(x + 55.5, y + 22.5, 1.6, 1.6, '#ffbd2e');
    } else {                                              // fuzz: a spiky ball
      const cy = y + h / 2, n = 22; c.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * PI2 - Math.PI / 2, jig = i % 2 ? 0 : 3 + 2.5 * Math.abs(Math.sin(i * 7.3)), rx = w / 2 - 5 + jig, ry = h / 2 - 5 + jig; const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.closePath(); c.fillStyle = flat ? '#111116' : fillOf('#1d1d26', '#0a0a0e'); c.fill(); shade(); c.lineWidth = 1.3; c.strokeStyle = '#f2efe6'; c.stroke();
    }
  }
  const FINE = {};
  function charFine(id, ch) {                           // list of [x, y, color], one entry per screen pixel
    if (FINE[id]) return FINE[id];
    const m = ch.map, H = m.length, W = m[0].length, at = (r, k) => (r < 0 || k < 0 || r >= H || k >= W) ? ' ' : (ch.pal[m[r][k]] ? m[r][k] : ' ');
    const main = ch.pal.K || ch.pal.T || ch.pal.W || ch.pal.G, out = [];
    for (let r = 0; r < H; r++) for (let k = 0; k < W; k++) {
      const A = at(r - 1, k - 1), B = at(r - 1, k), C = at(r - 1, k + 1), D = at(r, k - 1), E = at(r, k), F = at(r, k + 1), G = at(r + 1, k - 1), Hh = at(r + 1, k), I = at(r + 1, k + 1);
      let e = [E, E, E, E, E, E, E, E, E];
      if (B !== Hh && D !== F) e = [D === B ? D : E, ((D === B && E !== C) || (B === F && E !== A)) ? B : E, B === F ? F : E,
        ((D === B && E !== G) || (D === Hh && E !== A)) ? D : E, E, ((B === F && E !== I) || (Hh === F && E !== C)) ? F : E,
        D === Hh ? D : E, ((D === Hh && E !== I) || (Hh === F && E !== G)) ? Hh : E, Hh === F ? F : E];
      e.forEach((v, n) => { let col = ch.pal[v]; if (!col) return; const py = r * 3 + ((n / 3) | 0);
        if (col === main) col = mix(col, [0.26, 0.12, 0, -0.14, -0.28][Math.min(4, (py / (H * 3) * 5) | 0)]);
        out.push([k * 3 + n % 3, py, col]); });
    }
    return (FINE[id] = out);
  }
  function drawAvatar(ch, X, Y, mood, appColor) {
    const dep = depthOn(), th = !!M.thumb, pose = th ? null : M.pose, bob = th ? 0 : (mood === 'music' || mood === 'happy') ? (T % 4 < 2 ? 0 : -2) : (T % 16 < 8 ? 0 : -1);
    const onProp = pose === 'dj' || pose === 'code' || pose === 'game', base = Y + 72 + (dep ? (onProp ? 2 : 7) : (onProp ? -8 : 0));      // same place as the other characters
    M.earCol = earColor(mood, appColor);
    if (HI) ell(X + BW / 2, base - 0.5, 26, 3.4, 'rgba(0,0,0,.38)'); else if (dep) { R(X + 4, base - 2, 52, 3, RAMP.wood[1]); R(X + 9, base + 1, 42, 1, RAMP.wood[1]); }
    let look = avMood(mood); if (!th && look === 'normal' && T % 40 < 2) look = 'calm';                          // blink
    const cheer = M.reacting || pose === 'catch' || (mood === 'happy' && !pose);
    const arms = th ? 'rest' : onProp || pose === 'book' ? 'none' : pose === 'water' || pose === 'press' ? 'left' : cheer ? 'cheer' : pose === 'aim' || pose === 'throw' || (M.waving && T % 4 < 2) ? 'up' : 'rest';
    const y = base - 72 - (th ? 0 : M.hop) + bob;
    drawAv(c, S.avatar, X, y, S.bits || 16, look, arms, th);
    M.bx = X; M.by = Y; if (th) return;
    if (M.phones && !ch.av.cans && pose !== 'charge') [X + 3, X + 48].forEach(px => { sbox(px, y + 27, 9, 16, RAMP.ink, { r: 2 }); R(px + 3, y + 30, 3, 10, M.earCol); });   // ear cups, light in the mood color
    if (pose === 'aim') { if (HI) drawBallHi(X + 57, y + 34); else sball(X + 57, y + 34, 3, 3, RAMP.cream); }
    if (arms === 'left') {                                // the right arm reaches for the watering can or the lamp switch
      const hx = X + BW + (pose === 'press' ? 20 : 4), hy = y + (pose === 'press' ? 62 : 52), sl = ch.av.sleeve;
      if (HI) { ln(X + 42, y + 54, hx, hy, 6, mix(sl, -0.7)); ln(X + 42, y + 54, hx, hy, 5, sl); } else for (let i = 0; i <= 20; i++) { const ax = Math.round(X + 42 + (hx - X - 42) * i / 20), ay = Math.round(y + 54 + (hy - y - 54) * i / 20); R(ax, ay - 3, 2, 1, mix(sl, -0.7)); R(ax, ay - 2, 2, 5, sl); R(ax, ay + 3, 2, 1, mix(sl, -0.7)); }
      sball(hx, hy, 4, 4, RAMP.slate);
    }
    if (mood === 'surprised') { glyph('!', X + BW / 2 - 1, y - 24, RAMP.orange[0], 3); glyph('!', X + BW / 2 - 2, y - 25, RAMP.orange[3], 3); }
    if (mood === 'sleep') { const z = T % 16; glyph('z', X + BW + 6, y + 6 - z / 2, '#8b8b9a'); glyph('z', X + BW + 13, y - 2 - z / 2, '#8b8b9a', 2); }
    if (M.reacting) sparkles(X + BW / 2, y + 30, appColor, performance.now() - M.react);
    if (pose === 'charge') {                              // a battery over the head fills up
      const f = Math.min(1, 0.15 + (performance.now() - (M.act ? M.act.st : 0)) / 8000), bx = X + 18, by = y - 22;
      R(bx, by, 24, 12, RAMP.ink[0]); R(bx + 24, by + 3, 2, 6, RAMP.ink[0]); R(bx + 1, by + 1, 22, 10, RAMP.cream[4]); R(bx + 2, by + 2, Math.round(20 * f), 8, f < 0.4 ? RAMP.orange[3] : RAMP.green[3]);
    }
  }
  function drawChar(ch, X, Y, mood, appColor) {
    if (ch.av) return drawAvatar(ch, X, Y, mood, appColor);
    const id = S.avatar, CS = 3, w = ch.map[0].length * CS, h = ch.map.length * CS;
    const bob = (mood === 'music' || mood === 'happy') ? (T % 4 < 2 ? 0 : -2) : (T % 16 < 8 ? 0 : -1);
    const fl = ch.float ? Math.round(Math.sin(T / 6) * 2) - 5 : 0;
    const x = X + Math.round((BW - w) / 2), dep = depthOn(), hasProp = M.pose === 'dj' || M.pose === 'code' || M.pose === 'game', base = Y + 72 + (dep ? (hasProp ? 2 : 7) : (hasProp ? -8 : 0)), y = base - h + bob - M.hop + fl;       // stands at the desk line, in the box of the bot
    M.earCol = earColor(mood, appColor);
    if (ch.float && mixOk()) { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + w / 2, Y + 71, w / 2 - 6, 2, 0, 0, PI2); c.fill(); }
    if (dep) {                                          // on the desk: a shadow under it, and its top face (it has depth)
      const D = 4, sw = ch.float ? w - 22 : w - 4, sx = x + (w - sw) / 2;
      if (HI) ell(x + w / 2, base - 0.5, sw / 2 + 2, ch.float ? 2.2 : 3.4, 'rgba(0,0,0,.38)');
      else { R(sx, base - 2, sw, 3, RAMP.wood[1]); R(sx + 4, base + 1, sw - 8, 1, RAMP.wood[1]); R(sx - 3, base - 1, sw + 6, 1, RAMP.wood[2]); }
      const lite = col => (mixOk() ? mix(col, 0.34) : col);
      if (HI) { TOPF = 1; charShapeHi(id, x, y - D, w, h); TOPF = 0; }
      else if ((S.bits || 16) === 32) charFine(id, ch).forEach(q => R(x + q[0], y + q[1] - D, 1, 1, lite(q[2])));
      else ch.map.forEach((row, r) => { for (let k = 0; k < row.length; k++) { const col = ch.pal[row[k]]; if (col) R(x + k * CS, y + r * CS - D, CS, CS, lite(col)); } });
    }
    if (HI) charShapeHi(id, x, y, w, h);
    else if ((S.bits || 16) === 32) charFine(id, ch).forEach(q => R(x + q[0], y + q[1], 1, 1, q[2]));
    else ch.map.forEach((row, r) => { for (let k = 0; k < row.length; k++) { const col = ch.pal[row[k]]; if (!col) continue;
      R(x + k * CS, y + r * CS, CS, CS, col);
      if ((S.bits || 16) !== 8 && col === (ch.pal.K || ch.pal.T || ch.pal.W || ch.pal.G)) {      // soft light from above on the main body color
        if (ch.pal[(ch.map[r - 1] || '')[k]] !== col) R(x + k * CS, y + r * CS, CS, 1, mix(col, 0.3));
        if (ch.pal[(ch.map[r + 1] || '')[k]] !== col) R(x + k * CS, y + r * CS + CS - 1, CS, 1, mix(col, -0.25));
      } } });
    // eyes: five expressions
    const E = (cc, rr, ww, hh, col) => { if (HI) rf(x + cc * CS, y + rr * CS, ww * CS, hh * CS, Math.min(1.6, ww * CS / 2, hh * CS / 2), col); else R(x + cc * CS, y + rr * CS, ww * CS, hh * CS, col); };
    const ew = ch.big ? 3 : 2, eh = ch.big ? 4 : 3, blink = T % 40 < 2;
    const look = mood === 'sleep' ? 'sleep' : (mood === 'happy' || mood === 'music' || mood === 'calm') ? 'happy' : (mood === 'surprised' || mood === 'curious') ? 'alert' : (mood === 'focus' || mood === 'ready') ? 'focus' : 'normal';
    ch.eyes.forEach(([cc, rr]) => {
      if (look === 'sleep') E(cc, rr + eh - 1, ew + 1, 1, ch.fg);
      else if (look === 'happy') { E(cc, rr + 2, 1, 1, ch.fg); E(cc + 1, rr + 1, ew - 1, 1, ch.fg); E(cc + ew, rr + 2, 1, 1, ch.fg); }
      else if (look === 'alert') { E(cc - 1, rr - 1, ew + 2, eh + 2, ch.fg); E(cc + 1, rr + 1, ew - 1, eh - 1, ch.pupil); }
      else if (blink) E(cc, rr + eh - 1, ew, 1, ch.fg);
      else if (look === 'focus') { E(cc, rr + 1, ew, eh - 1, ch.fg); E(cc + ew - 1, rr + eh - 2, 1, 1, ch.pupil); E(cc - 1, rr, ew + 1, 1, ch.light ? '#000000' : '#ff6a1f'); }
      else { E(cc, rr, ew, eh, ch.fg); if (ch.big) E(cc + 1, rr + 1, 2, 2, ch.pupil); else if (ch.light) E(cc, rr, 1, 1, ch.pupil); }
    });
    if (look === 'sleep') { const zx = x + w + 2, zy = y - 2 - (T % 12) * 0.5; R(zx, zy, 3, 1, '#8b8b9a'); R(zx + 1, zy + 1, 1, 1, '#8b8b9a'); R(zx, zy + 2, 3, 1, '#8b8b9a'); }
    if (look === 'alert') { R(x + w / 2 - 1, y - 9, 2, 5, '#ff6a1f'); R(x + w / 2 - 1, y - 3, 2, 2, '#ff6a1f'); }
    if (M.phones) {                                       // headphones that fit this head
      const ec = M.earCol, top = y - 3;
      if (HI) { c.lineCap = 'round'; c.strokeStyle = RAMP.ink[1]; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 2, y + h * 0.5); c.bezierCurveTo(x - 2, top - 8, x + w + 2, top - 8, x + w + 2, y + h * 0.5); c.stroke(); }
      else { R(x - 3, top + 2, 3, h / 2, RAMP.ink[1]); R(x + w, top + 2, 3, h / 2, RAMP.ink[1]); R(x - 1, top - 1, w + 2, 3, RAMP.ink[1]); }
      [x - 7, x + w - 2].forEach(px => { sbox(px, y + h * 0.36, 9, 16, RAMP.ink, { r: 2 }); R(px + 3, y + h * 0.36 + 3, 3, 10, ec); });
    }
    M.bx = X; M.by = Y;
  }

  /* ---------- raised camera (Settings > VIEW: RAISED). The front room, seen from a little higher:
     a floor in perspective, side walls, a desk top with depth, and the top of the bot. ---------- */
  const FLOORY = 190, VPX = 200, VPY = 96, DESKBACK = 15, BOTLIFT = 13;
  function depthOn() { return S && S.view === 'depth'; }
  function outletLift() { return depthOn() ? 16 : 0; }
  function dpoly(pts, fill, line, lw) {
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = lw || (HI ? 0.6 : 1); c.stroke(); }
  }
  // Pixel looks draw row by row on the pixel grid (no smooth edges). The smooth looks use paths.
  function trapRows(y0, y1, xl0, xr0, xl1, xr1, colAt) {          // a four-sided shape with flat top and bottom, one pixel row at a time
    for (let y = Math.round(y0); y < Math.round(y1); y++) { const t = (y - y0) / Math.max(1, y1 - y0), xl = Math.round(xl0 + (xl1 - xl0) * t), xr = Math.round(xr0 + (xr1 - xr0) * t); R(xl, y, xr - xl, 1, colAt(y, t)); }
  }
  function drawDepthRoom() {
    const yb = FLOORY, sw = 12, drop = 14, bits = S.bits || 16, soft = bits !== 8;
    const fx = (x, y) => VPX + (x - VPX) * (y - VPY) / (yb - VPY);                 // where a floor line that starts at x on the back wall is at height y
    const FL = ROOMFLOOR[S.room] || (bits === 8 ? ['#2c1a08', '#1c1004', '#000000'] : ['#4a3324', '#3c291d', '#2b1d14']);   // plank, far plank, seam
    if (!HI) {
      for (let y = yb; y < LH; y++) { const t = Math.min(1, (y - yb) / drop), xl = Math.round(sw * (1 - t)), xr = Math.round(LW - sw * (1 - t)); R(xl, y, xr - xl, 1, y < yb + 10 ? FL[1] : FL[0]); }
      for (let x = sw - 66, k = 0; x <= LW - sw + 66; x += 22, k++) {
        for (let y = yb; y < LH; y++) { const px = Math.round(fx(x, y)); if (px >= 0 && px < LW) P(px, y, FL[2]); }
        [8, 21, 37].forEach((dy, n) => { if ((k + n) % 3) return; const y = yb + dy + (k % 2) * 4, a = Math.round(fx(x, y)), b = Math.round(fx(x + 22, y)); R(a, y, b - a, 1, FL[2]); });
      }
      const SWc = bits === 8 ? '#000000' : '#0c0c13';
      for (let x = 0; x < sw; x++) { const h = Math.round(yb + drop * (1 - x / sw)); R(x, 0, 1, h, SWc); R(LW - 1 - x, 0, 1, h, SWc); if (x < sw - 1) { P(x, h - 1, '#2c2c3a'); P(x, h - 2, '#2c2c3a'); P(LW - 1 - x, h - 1, '#2c2c3a'); P(LW - 1 - x, h - 2, '#2c2c3a'); } }
      R(sw, 0, 1, yb, '#1c1c28'); R(LW - sw - 1, 0, 1, yb, '#1c1c28');
      R(sw, yb - 3, LW - 2 * sw, 2, '#2c2c3a'); R(sw, yb - 1, LW - 2 * sw, 1, '#16161e');
    } else {
      const floor = [[sw, yb], [LW - sw, yb], [LW, yb + drop], [LW, LH], [0, LH], [0, yb + drop]];
      c.save(); dpoly(floor, FL[0]); c.clip();
      const g = c.createLinearGradient(0, yb, 0, LH); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(0.5, 'rgba(0,0,0,.10)'); g.addColorStop(1, 'rgba(255,200,140,.06)'); c.fillStyle = g; c.fillRect(0, yb, LW, LH - yb);
      for (let x = sw - 66, k = 0; x <= LW - sw + 66; x += 22, k++) {              // planks run toward the viewer
        c.beginPath(); c.moveTo(x, yb); c.lineTo(fx(x, LH), LH); c.strokeStyle = 'rgba(0,0,0,.40)'; c.lineWidth = 0.7; c.stroke();
        [8, 21, 37].forEach((dy, n) => { if ((k + n) % 3) return; const y = yb + dy + (k % 2) * 4; c.beginPath(); c.moveTo(fx(x, y), y); c.lineTo(fx(x + 22, y), y); c.strokeStyle = 'rgba(0,0,0,.30)'; c.stroke(); });
      }
      c.restore();
      dpoly([[0, 0], [sw, 0], [sw, yb], [0, yb + drop]], '#0c0c13'); dpoly([[LW, 0], [LW - sw, 0], [LW - sw, yb], [LW, yb + drop]], '#0a0a10');
      c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(sw, 0, 1, yb); c.fillRect(LW - sw - 1, 0, 1, yb);
      c.fillStyle = '#2c2c3a'; c.fillRect(sw, yb - 3, LW - 2 * sw, 3); c.fillStyle = '#16161e'; c.fillRect(sw, yb - 1, LW - 2 * sw, 1);
      dpoly([[0, yb + drop - 4], [sw, yb - 3], [sw, yb], [0, yb + drop]], '#232330'); dpoly([[LW, yb + drop - 4], [LW - sw, yb - 3], [LW - sw, yb], [LW, yb + drop]], '#1e1e2a');
    }
    c.save(); c.translate(0, -outletLift()); drawOutlet(); c.restore();
  }
  function drawDepthDesk(bx) {
    const yb = DESK - DESKBACK, ins = 10, W = RAMP.wood, bits = S.bits || 16, soft = bits !== 8;
    if (!HI) {
      // light at the front, darker toward the wall, in clean bands
      trapRows(yb, DESK - 1, 8 + ins, 392 - ins, 8, 392, (y, t) => (t < 0.3 ? W[3] : t < 0.7 ? W[4] : W[5]));
      for (let k = 0; k < 4; k++) { const y = yb + 2 + k * 3, t = (y - yb) / DESKBACK, x0 = Math.round(8 + ins * (1 - t)); R(x0 + 8 + k * 17, y, 120 - k * 14, 1, W[2]); R(236 - k * 11, y, 96, 1, W[2]); P(x0 + 150 + k * 9, y + 1, W[2]); }
      R(8 + ins, yb, 392 - 8 - 2 * ins, 1, W[5]); R(8 + ins, yb - 1, 392 - 8 - 2 * ins, 1, W[0]);                    // far edge
      for (let y = yb; y < DESK - 1; y++) { const t = (y - yb) / (DESK - 1 - yb); P(Math.round(8 + ins * (1 - t)) - 1, y, W[0]); P(Math.round(392 - ins * (1 - t)), y, W[0]); }   // side edges
      for (let dy = 0; dy < 4; dy++) { const w = [BW - 6, BW + 6, BW + 2, BW - 12][dy]; if (!charNow()) R(Math.round(bx + BW / 2 - w / 2), yb + dy, w, 1, dy < 3 ? W[1] : W[2]); }   // shadow of the bot
      if (soft && M.lampOn) { const g = c.createRadialGradient(356, yb + 9, 2, 356, yb + 9, 60); g.addColorStop(0, 'rgba(255,200,120,.22)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.fillRect(290, yb, 92, DESKBACK - 1); }
      return;
    }
    const yf = DESK - 0.5, top = [[8, yf], [392, yf], [392 - ins, yb], [8 + ins, yb]];
    const g0 = c.createLinearGradient(0, yb, 0, yf); g0.addColorStop(0, W[3]); g0.addColorStop(1, W[5]);
    c.save(); dpoly(top, g0, W[0]); c.clip();
    for (let k = 1; k < 5; k++) { const y = yb + k * 3, t = (yf - y) / (yf - yb); c.fillStyle = 'rgba(74,47,32,.28)'; c.fillRect(8 + ins * t + 6 + k * 13, y, 150 - k * 12, 0.5); c.fillRect(230 - k * 9, y, 120, 0.5); }
    c.fillStyle = 'rgba(0,0,0,.30)'; c.beginPath(); c.ellipse(bx + BW / 2, yb + 1, BW / 2 + 6, 4, 0, 0, Math.PI * 2); c.fill();      // the bot stands behind the desk: its shadow falls on the back edge
    if (M.lampOn) { const g = c.createRadialGradient(356, yb + 9, 2, 356, yb + 9, 60); g.addColorStop(0, 'rgba(255,200,120,.30)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.fillRect(280, yb, 112, DESKBACK); }
    c.restore();
    c.fillStyle = W[5]; c.fillRect(8 + ins, yb, 392 - 8 - 2 * ins, 0.6);                                                           // light on the far edge
  }
  function drawDepthTops() {                    // tops of the things that stand on the desk
    if (!HI) { trapRows(DESK - 19, DESK - 15, 18, 42, 15, 44, () => RAMP.orange[4]); R(18, DESK - 20, 24, 1, RAMP.orange[0]); return; }
    dpoly([[15, DESK - 15], [44, DESK - 15], [41, DESK - 19], [18, DESK - 19]], RAMP.orange[4], RAMP.orange[0]);
  }
  function botTop(X, Y) {                       // the top of the bot, seen from above
    if (!HI) { trapRows(Y - 5, Y + 3, X + 9, X + BW - 9, X + 3, X + BW - 3, (y, t) => (t < 0.25 ? RAMP.slate[0] : RAMP.slate[5])); return; }
    dpoly([[X + 2, Y + 4], [X + BW - 2, Y + 4], [X + BW - 9, Y - 5], [X + 9, Y - 5]], RAMP.slate[5], RAMP.slate[0]);
    dpoly([[X + 14, Y + 1], [X + BW - 14, Y + 1], [X + BW - 17, Y - 3], [X + 17, Y - 3]], RAMP.slate[4]);
  }

  let roomWas = '';
  function draw(ctx, state, tick, apps) {
    S = state; T = tick; APPS = apps;
    const bits0 = S.bits || 16, hiNow = bits0 >= 64 ? bits0 : 0;
    if (hiNow !== HI || roomWas !== S.room) { HI = hiNow; roomWas = S.room; bgCache = deskCache = null; }
    c = HI ? hctx : loctx; const K = HI ? 2 : 1; c.setTransform(K, 0, 0, K, 0, 0);   // both smooth looks draw at full screen size
    if (!bgCache) { bgCache = layer(drawBackground); deskCache = layer(drawDeskLayer); }
    c.drawImage(bgCache, 0, 0, LW, LH);
    roomLive();
    const depth = depthOn(); if (depth) drawDepthRoom();
    drawGlass();
    drawArt();
    xmasBack();
    const mood = moodNow(), onPanel = S.tab !== 'home';
    const app = APPS[S.app] || APPS.other || { color: '#8b8b9a', prop: 'mug' };
    brain(performance.now(), mood, onPanel);
    const nowV = performance.now();
    // the lyric line that plays now wins for a few seconds; otherwise the song title sets the vibe
    const vb = (S.music && S.music.playing && mood !== 'sleep' && !M.act) ? ((S.lineVibe && nowV < S.lineVibeUntil) ? S.lineVibe : vibeOf(S.music.title)) : null;
    const vidOn = S.vid && S.music && S.music.playing && nowV - S.vid.at < 3000;
    const vdx = !vb ? 0 : vb.move === 'shake' ? (T % 2 ? 1 : -1) : vb.move === 'sway' ? Math.round(Math.sin(T / 2.5) * 2) : 0;
    const bx = (onPanel ? 62 : 92) + Math.round(M.x) + vdx, by = DESK - BH + 8 - (depth ? BOTLIFT : 0) - (vidOn && nowV - S.vid.cut < 260 && mood !== 'sleep' ? 3 : 0);   // a small jump on a scene change
    lastBot.x = bx; lastBot.y = by;
    skinOn(); drawBot(bx, by, mood, app.color); skinOff();
    if (depth) drawDepthDesk(bx);
    if (depth && charNow()) { M.onDesk = 1; drawBot(bx, by, mood, app.color); M.onDesk = 0; }   // characters stand on the desk top
    c.drawImage(deskCache, 0, 0, LW, LH);
    if (depth) drawDepthTops();
    let prop = app.prop;
    if (S.tab === 'focus') prop = 'clock';
    if (S.tab === 'music') prop = 'record';
    // The bot has its own decks when it DJs, so the record player becomes a speaker that pumps with the music.
    if (prop === 'record' && M.pose === 'dj') propSpeaker(onPanel ? 150 : 196);
    else ((HI ? PROPS_HI : PROPS)[prop] || (HI ? propMugHi : propMug))(onPanel ? 150 : 196, app.color);
    const nowE = performance.now();
    effects(nowE); decorations(); skinOn(); drawCtx(); drawHeld(); skinOff(); drawBall(nowE); drawMailFly(nowE);
    if (vb) drawVibe(vb.kind, bx, by);
    if (vidOn) {                                           // the room takes a little of the video's main color
      const v = S.vid, q = k => Math.round(k / 16) * 16;
      c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(' + q(v.r) + ',' + q(v.g) + ',' + q(v.b) + ',0.14)'; c.fillRect(0, 0, HI ? LW : LW, LH); c.restore();
    }
    // warm lamp light and a soft vignette
    if ((S.bits || 16) !== 8) {           // 8-bit has no soft light: it would turn into brown blocks
      if (M.lampOn) {
      const lg = c.createRadialGradient(355, 128, 2, 355, 150, 70); lg.addColorStop(0, 'rgba(255,190,110,.20)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = lg; c.fillRect(284, 79, 142, 142);   // the whole circle, so no hard edges
      }
      const vg = c.createRadialGradient(200, 110, 120, 200, 120, 260); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
      c.fillStyle = vg; c.fillRect(0, 0, LW, LH);
    }
    const bits = S.bits || 16;
    if (bits === 8) finish8(ctx);
    else if (bits === 32) finish32(ctx);
    else if (HI) finishHi(ctx);
    else { ctx.imageSmoothingEnabled = false; ctx.drawImage(lo, 0, 0, LW * 2, LH * 2); }
  }
  root.ThingyScene = { thumb, draw, wxNow, bot: () => lastBot, artLayout: a => (a && a.img && a.img.width ? artLayout(a) : null) };
})(root);

export const drawScene = (ctx: CanvasRenderingContext2D, state: any, tick: number) => root.ThingyScene.draw(ctx, state, tick, APPS);
export const wxNow = (state: any) => root.ThingyScene.wxNow(state);
export const artBox = (a: any): null | { x: number; y: number; iw: number; ih: number; lx: number; ly: number; lw: number } => root.ThingyScene.artLayout(a);
export const botPos = (): { x: number; y: number } => root.ThingyScene.bot();
export const avatarThumb = (key: string): HTMLCanvasElement | null => root.ThingyScene.thumb(key);
