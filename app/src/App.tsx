import { vibeOf } from './vibe';
import { useEffect, useRef, useState } from 'react';
import { DeskThing } from '@deskthing/client';
import { DEVICE_CLIENT } from '@deskthing/types';
import { APPS, CONTEXT } from './data';
import { drawScene, wxNow, botPos, artBox, avatarThumb } from './scene';
import { PixelUI } from './pixel';
import { ACH_ORDER } from './achieve';
import { S, useStore, changed, setTab, pushAlert, sourceInfo, pickAvatar, nameKey, finishName, openPick, costumeLabel, isBot, cycleCostume, costumeTick, cycleRoom, cycleHoliday, HOLIDAY_NAMES, achTick, achTotal, achHas, achText, factoryReset, timerAdjust, timerMode, timerToggle, timerTick, music, key, knob, press, setForeground, contextTick, usageTick, visibleAlerts, hm, thoughtTick, thoughtAction, showThought, onMedia, musicTick, cycleBits, toggleView, cycleTrain, TRAIN_NAMES, AVATARS, stepAvatar, menu, finishSetup, onLyrics, lyricNow, livePos, toggleSing, nudgeLyrics, bitsLabel, type Tab, onArt, nextArt, onPrefs } from './store';
import { pcDate, setPcClock } from './clock';

const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/* ---------- 16-bit pixel canvas: redraws when `k` changes ---------- */
function Px({ draw, k, className = '', style }: { draw: (cv: HTMLCanvasElement) => void; k: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fonts, setFonts] = useState(false);
  useEffect(() => { Promise.all([document.fonts.load('400 16px "Pixelify Sans"'), document.fonts.load('600 16px "Pixelify Sans"'), document.fonts.load('16px VT323'), document.fonts.load('8px Silkscreen')]).then(() => setFonts(true)).catch(() => setFonts(true)); }, []);
  const bits = useStore().bits;
  useEffect(() => { if (ref.current) { PixelUI.setBits(bits); draw(ref.current); } }, [k, fonts, bits]);
  return <canvas ref={ref} className={`px ${className}`} style={style} />;
}

/* Pixel album art: the real cover (pixelated) or a made-up pixel sunset */
function Art({ url, seed }: { url?: string; seed: string }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImg(null); if (!url) return;
    const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => setImg(im); im.src = url;
  }, [url]);
  return <Px k={seed + (img ? '1' : '0')} draw={cv => PixelUI.art(cv, seed, img || undefined)}
    style={{ width: 96, height: 96, flex: 'none', boxShadow: '0 0 0 2px #0b0d16,0 0 0 4px #6e7494,0 0 0 6px #0b0d16' }} />;
}

/* ---------- video mirror (frames from the PC part) ---------- */
const video = { img: null as HTMLImageElement | ImageBitmap | null, at: 0, subs: new Set<() => void>() };
// Each frame comes as a data: link. The old browser on the Car Thing keeps every picture that is loaded through an
// Image element for a long time (about 0.4 MB each second). So the bytes are decoded with createImageBitmap, and
// the picture before it is closed by hand, which frees its memory at once.
const vidProbe = document.createElement('canvas'); vidProbe.width = 8; vidProbe.height = 4;
const vidProbeCtx = vidProbe.getContext('2d')!; let vidPrev: Uint8ClampedArray | null = null;
let vidBusy = false;
function dataUrlBlob(url: string): Blob {
  const k = url.indexOf(','), bin = atob(url.slice(k + 1)), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: (url.slice(5, k).split(';')[0]) || 'image/jpeg' });
}
function onFrame(url: string) {
  if (typeof createImageBitmap === 'function' && url.slice(0, 5) === 'data:') {
    if (vidBusy) return;                                  // the frame before this one is still in work: skip this one
    vidBusy = true;
    let p: Promise<ImageBitmap>;
    try { p = createImageBitmap(dataUrlBlob(url)); } catch (e) { vidBusy = false; return; }
    p.then(bmp => { vidBusy = false; const old: any = video.img; gotFrame(bmp); if (old && old.close) old.close(); }, () => { vidBusy = false; });
    return;
  }
  const im = new Image(); im.onload = () => gotFrame(im); im.src = url;
}
function gotFrame(im: any) {
    video.img = im;
    const was = video.at; video.at = performance.now(); if (!was || video.at - was > 3000) changed();
    // main color and amount of change of the picture, for the room light and Thingy's moves
    try {
      vidProbeCtx.drawImage(im, 0, 0, 8, 4); const d = vidProbeCtx.getImageData(0, 0, 8, 4).data;
      let r = 0, g = 0, b = 0, diff = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; if (vidPrev) diff += Math.abs(d[i] - vidPrev[i]) + Math.abs(d[i + 1] - vidPrev[i + 1]) + Math.abs(d[i + 2] - vidPrev[i + 2]); }
      const n = d.length / 4, motion = vidPrev ? diff / (n * 3 * 255) : 0;
      if (!vidPrev) vidPrev = new Uint8ClampedArray(d.length); vidPrev.set(d);
      const o = S.vid as any;
      o.r += (r / n - o.r) * 0.3; o.g += (g / n - o.g) * 0.3; o.b += (b / n - o.b) * 0.3; o.motion += (motion - o.motion) * 0.4; o.at = video.at;
      if (motion > 0.16) o.cut = video.at;                // a scene change
    } catch (e) { /* a frame we can not read: no color cue */ }
    video.subs.forEach(f => f());
}
const videoLive = () => !!video.img && performance.now() - video.at < 6000;   // hold a while, so a slow frame does not swap the layout
// Draws each frame in the current look: 8-bit = 64 px wide with 4 shades per color,
// 16-bit = 128 px with 32 shades, 32-bit and up = smooth.
/* Can this screen draw 3D? Shown in Settings, so we can read it off the Car Thing. */
let gl3dText = '';
function gl3d(): string {
  if (gl3dText) return gl3dText;
  try {
    const c = document.createElement('canvas');
    const g2 = c.getContext('webgl2') as any, g: any = g2 || c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!g) return (gl3dText = 'NO WEBGL');
    const ext = g.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)).slice(0, 28);
    gl3dText = (g2 ? 'WEBGL 2' : 'WEBGL 1') + ' · ' + name;
  } catch (e) { gl3dText = 'NO WEBGL'; }
  return gl3dText;
}

function VideoView() {
  const ref = useRef<HTMLCanvasElement>(null);
  const bits = useStore().bits;
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!;
    const draw = () => {
      const im = video.img; if (!im) return;
      // The frame is always 16:9. The picture is fitted inside it (black bars), so the frame never changes size.
      const W = bits === 8 ? 64 : bits === 16 ? 128 : 160, H = Math.round(W * 9 / 16);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const k = Math.min(W / im.width, H / im.height), dw = Math.round(im.width * k), dh = Math.round(im.height * k);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(im, Math.round((W - dw) / 2), Math.round((H - dh) / 2), dw, dh);
      if (bits <= 16) {
        const d = ctx.getImageData(0, 0, W, H), p = d.data, step = bits === 8 ? 85 : 8;
        for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, Math.round(p[i + c] / step) * step);
        ctx.putImageData(d, 0, 0);
        (window as any).__freeBuf(p.buffer);
      }
    };
    draw(); video.subs.add(draw); return () => { video.subs.delete(draw); };
  }, [bits]);
  return <canvas ref={ref} className="video16" style={{ width: '82%', margin: '0 auto', display: 'block', imageRendering: bits <= 16 ? 'pixelated' : 'auto' } as any} />;
}

/* ---------- data from the PC part (server/index.ts) ---------- */
function useDeskThing() {
  useEffect(() => {
    const offs = [
      DeskThing.on('foreground' as any, (d: any) => { if (d.payload.app !== 'idle') S.lastInput = performance.now(); setForeground(d.payload.app, d.payload.title || ''); }),
      DeskThing.on('alert' as any, (d: any) => pushAlert(d.payload)),
      DeskThing.on('history' as any, (d: any) => { (d.payload as any[]).forEach(a => pushAlert({ ...a, read: true }, true)); }),
      DeskThing.on('verse' as any, (d: any) => { if (d.payload?.text) S.verse = [d.payload.text, d.payload.ref]; }),
      DeskThing.on('weather' as any, (d: any) => { S.weather = d.payload; changed(); }),
      DeskThing.on('media' as any, (d: any) => onMedia(d.payload || {})),
      DeskThing.on('lyrics' as any, (d: any) => onLyrics(d.payload)),
      DeskThing.on('art' as any, (d: any) => onArt(d.payload)),
      DeskThing.on('prefs' as any, (d: any) => onPrefs(d.payload)),
      DeskThing.on('clock' as any, (d: any) => { setPcClock(d.payload || {}); changed(); }),
      DeskThing.on('frame' as any, (d: any) => { if (d.payload) onFrame(d.payload); }),
      DeskThing.on(DEVICE_CLIENT.MUSIC, (d: any) => {
        const m = d.payload; if (!m || S.pcMedia) return;          // the PC part's media info wins
        S.music = { title: m.track_name, artist: m.artist || '', source: m.source || '', playing: m.is_playing,
          pos: m.track_progress || 0, posAt: performance.now(), len: m.track_duration || 0, vol: m.volume ?? 50, art: m.thumbnail };
        changed();
      }),
    ];
    DeskThing.send({ type: 'hello' } as any);          // ask the PC part for the current state
    DeskThing.getMusic().then(() => {}).catch(() => {});
    // The Car Thing's top buttons 1-4 pick the tabs, and the knob turns and presses go to Thingy, not to DeskThing.
    try { DeskThing.overrideKeys(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Enter', 'Scroll', 'Escape']); } catch (e) {}
    return () => offs.forEach(off => off());
  }, []);
}

/* ---------- canvas scene + timers, 8 frames per second ---------- */
function Scene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    let tick = 0, lastSec = performance.now();
    // logic runs on a timer (keeps going even when the page is not drawing)
    const logic = setInterval(() => {
      { const ln = lyricNow(), lv = ln ? vibeOf(ln) : null; if (lv) { (S as any).lineVibe = lv; (S as any).lineVibeUntil = performance.now() + 7000; } }
      const now = performance.now();
      timerTick(now); contextTick(now); achTick(now); costumeTick(now); thoughtTick(now); musicTick(now);
      if (now - lastSec >= 1000) {
        lastSec = now;
        usageTick(now);
        changed();
      } else if (S.timer.running || S.lyrics) changed();
      if (S.toast && now > S.toastUntil) { S.toast = null; changed(); }
    }, 250);
    // drawing: 8 frames per second
    const frames = setInterval(() => { tick++; drawScene(ctx, S, tick); }, 125);
    return () => { clearInterval(frames); clearInterval(logic); };
  }, []);
  return <canvas ref={ref} width={800} height={480} className="absolute inset-0 [image-rendering:pixelated]" />;
}

function TopBar() {
  const s = useStore(), T = s.timer, br = T.mode === 'break';
  const held = s.alerts.filter(a => !a.read && a.held).length;
  const w = wxNow(s), temp = w.temp;
  const icon = w.kind === 'clear' ? (w.day ? 'sun' : 'moon') : w.kind;
  const d = pcDate(), time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`, ampm = d.getHours() < 12 ? 'AM' : 'PM';
  return (
    <div className="absolute top-0 inset-x-0 h-[46px] flex items-center justify-between pl-[108px] pr-[18px]">
      <div className="flex items-center space-x-2">
        <span className="cursor-pointer setbtn" onClick={() => { S.help = !S.help; menu.sel = 0; changed(); }}><Px k="bot" draw={cv => PixelUI.icon(cv, 'bot', 2)} /></span>
        <TabDots />
      </div>
      <div className="flex space-x-[12px] items-center text-[14px]">
        {T.running && <span className={`badge ${br ? 'break' : ''}`}>{br ? 'BREAK' : 'FOCUS'} <span className="num">{fmt(Math.max(0, T.left))}</span>{!br && held ? ` · ${held} HELD` : ''}</span>}
        {temp != null && <><Px k={icon} draw={cv => PixelUI.icon(cv, icon, 2)} />
          <Px k={`${temp}`} draw={cv => PixelUI.text(cv, `${temp}°`, { px: 30, family: 'VT323, monospace', ramp: temp <= 32 ? 'teal' : 'white' })} /></>}
        <span className="bitsw" onClick={cycleBits}>{bitsLabel(s.bits)}</span>
        <Px k={time} draw={cv => PixelUI.text(cv, time, { px: 34, family: 'VT323, monospace', ramp: 'white' })} />
        <Px k={ampm} draw={cv => PixelUI.text(cv, ampm, { px: 15, ramp: 'dim' })} />
      </div>
    </div>
  );
}

function Status() {
  const s = useStore(); if (s.tab !== 'home') return null;
  const app = APPS[s.app] || APPS.other;
  return (
    <div className="absolute status16">
      <b className="block text-dim font-normal">NOW</b>
      <span className="inline-block w-2 h-2 mr-[6px]" style={{ background: app.color }} />{app.name}<br />{app.verb}
    </div>
  );
}

/* Home card for the app in front: AI apps show their latest updates, work apps show time + a focus button */
/* First run: pick your Thingy. The bot in the room changes as you step through the choices. */
function AvThumb({ k, i = 0 }: { k: string; i?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), bits = useStore().bits;
  useEffect(() => {
    let t: any, n = 0;
    const go = () => { const src = avatarThumb(k), cv = ref.current; if (!cv) return; if (!src) { if (n++ < 20) t = setTimeout(go, 200); return; }
      cv.width = src.width; cv.height = src.height; cv.getContext('2d')!.drawImage(src, 0, 0); };
    t = setTimeout(go, i * 40); return () => clearTimeout(t);          // one picture at a time, so the screen does not freeze
  }, [k, bits]);
  return <canvas ref={ref} className="avthumb" />;
}
/* All avatars together, with pictures. Tap one, or turn the knob and press. More than 12: pages. */
function AvatarPick() {
  const s = useStore();
  if (s.pick !== 'avatar') return null;
  // The six robots are one card. A tap on it opens their colors. All the other avatars are on the same page.
  const BOTS = AVATARS.slice(0, 6), REST = AVATARS.slice(6), bot = isBot(s.avatar);
  const tiles: { key: string; thumb: string; label: string; cur: boolean; act: () => void }[] = s.pickBots
    ? [...BOTS.map(a => ({ key: a[0], thumb: a[0], label: a[1], cur: s.avatar === a[0], act: () => pickAvatar(a[0]) })),
       { key: 'back', thumb: '', label: '< BACK', cur: false, act: () => { S.pickBots = false; menu.sel = 0; changed(); } }]
    : [{ key: 'robot', thumb: bot ? s.avatar : 'classic', label: 'ROBOT', cur: bot, act: () => { S.pickBots = true; menu.sel = Math.max(0, BOTS.findIndex(a => a[0] === s.avatar)); changed(); } },
       ...REST.map(a => ({ key: a[0], thumb: a[0], label: a[1], cur: s.avatar === a[0], act: () => pickAvatar(a[0]) }))];
  menu.acts = tiles.map(t => t.act); if (menu.sel >= tiles.length) menu.sel = 0;
  return (
    <div className="help pick16" onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
      <div className="label"><span>{s.pickBots ? 'ROBOT: PICK A COLOR' : s.setup ? 'PICK YOUR ASSISTANT' : 'AVATAR'}</span><span>TAP ONE · OR TURN THE KNOB AND PRESS</span></div>
      <div className={`avgrid ${s.pickBots ? '' : 'small'}`}>
        {tiles.map((t, n) => (
          <div key={t.key} className={`avtile ${menu.sel === n ? 'sel' : ''} ${t.cur && !s.setup ? 'cur' : ''}`} onClick={() => { menu.sel = n; t.act(); }}>
            {t.thumb ? <AvThumb k={t.thumb} i={n} /> : <div className="avthumb avback">&lt;</div>}
            <span>{t.label}</span>
            {t.key === 'robot' && <i className="avdots">{['#5c6072', '#9a2027', '#1f8a7d', '#5d3a9c', '#e2e5ee', '#1c1c27'].map(c => <u key={c} style={{ background: c }} />)}</i>}
          </div>))}
      </div>
    </div>
  );
}
/* Name the avatar: a touch keyboard. IDEA gives a name from a list. */
const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
function NamePick() {
  const s = useStore();
  if (s.pick !== 'name') return null;
  return (
    <div className="help pick16" onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
      <div className="label"><span>NAME YOUR ASSISTANT</span><span>IT WILL ANSWER TO ANYTHING</span></div>
      <div className="namerow"><AvThumb k={s.avatar} /><div className="namebox">{s.botName}<i>_</i></div></div>
      <div className="keys">
        {KEYS.map(k => <span key={k} className="kb" onClick={() => nameKey(k)}>{k}</span>)}
        <span className="kb wide" onClick={() => nameKey('DEL')}>DEL</span>
        <span className="kb wide" onClick={() => nameKey('IDEA')}>IDEA</span>
        <span className="kb wide go" onClick={finishName}>DONE</span>
      </div>
    </div>
  );
}

function ContextCard() {
  const s = useStore();
  if (s.tab !== 'home' || s.setup) return null;
  const ctx = CONTEXT[s.app]; if (!ctx?.card) return null;
  const app = APPS[s.app], used = hm(s.usage.sec[s.app] || 0);
  const mine = s.alerts.filter(a => a.src === s.app);
  return (
    <div className="ctx16">
      <div className="label"><span><i className="inline-block w-2 h-2 mr-2" style={{ background: app.color }} />{app.name}</span><span className="num">TODAY {used}</span></div>
      {ctx.card === 'ai' && <>
        <div className="text-[13px] text-dim mt-2">{mine.length ? `LAST UPDATE ${mine[0].time}` : 'NO UPDATES YET. I WILL TELL YOU WHEN IT IS DONE.'}</div>
        {mine.slice(0, 2).map(a => <div key={a.id} className="atext mt-2"><b>{a.title}</b><span>{a.body}</span></div>)}
      </>}
      {ctx.card === 'work' && <>
        <div className="text-[13px] text-dim mt-2 num">FOCUS TODAY {s.today.min} MIN · {s.today.sessions} SESSIONS</div>
        {!s.timer.running && <button className="go small" onClick={() => { setTab('focus'); timerToggle(); }}>START FOCUS</button>}
      </>}
      {ctx.card === 'time' && <div className="text-[13px] text-dim mt-2">{app.verb} FOR <span className="num">{used}</span> TODAY</div>}
    </div>
  );
}

function FocusPanel() {
  const s = useStore(), T = s.timer, br = T.mode === 'break';
  return (
    <div className="panel">
      <div className="label"><span>{br ? 'BREAK' : 'FOCUS'}</span>
        <div className="flex space-x-[6px]">
          <span onClick={() => timerMode('focus')} className={`seg ${!br ? 'bg-orange text-black' : ''}`}>FOCUS</span>
          <span onClick={() => timerMode('break')} className={`seg ${br ? 'bg-teal text-black' : ''}`}>BREAK</span>
        </div>
      </div>
      <div className="flex justify-center mt-[14px] mb-[10px]">
        <Px k={fmt(Math.max(0, T.left)) + br + T.running} draw={cv => PixelUI.text(cv, fmt(Math.max(0, T.left)), { px: 112, family: 'VT323, monospace', ramp: br ? 'teal' : T.running ? 'orange' : 'white' })} />
      </div>
      <div className="row"><span className="chip" onClick={() => timerAdjust(-5)}>-5</span><span>DIAL ±1 MIN</span><span className="chip" onClick={() => timerAdjust(5)}>+5</span></div>
      <button onClick={timerToggle} className={`go ${T.running ? 'pause' : br ? 'break' : ''}`}>{T.running ? 'PAUSE' : br ? 'START BREAK' : 'START FOCUS'}</button>
      <div className="text-center text-[11px] text-dim mt-3 num">TODAY {s.today.min} MIN · {s.today.sessions} SESSIONS</div>
    </div>
  );
}

function AlertsPanel() {
  const s = useStore();
  const list = visibleAlerts(), start = Math.max(0, s.sel - 4);
  const only = s.alertFilter ? sourceInfo(s.alertFilter).name.toUpperCase() : '';
  return (
    <div className="panel">
      <div className="label"><span>ALERTS{only && ` · ${only}`}</span><span>{only ? 'BACK = ALL' : 'KNOB SCROLL · PRESS READ'}</span></div>
      <div className="mt-[10px] flex flex-col space-y-2 overflow-hidden h-[300px]">
        {list.length === 0 && <div className="text-dim text-[13px] text-center mt-[90px]">{only ? `NO ${only} ALERTS.` : 'NO ALERTS. ALL QUIET.'}</div>}
        {list.slice(start, start + 6).map(a => {
          const src = sourceInfo(a.src), i = list.indexOf(a);
          return (
            <div key={a.id} onClick={() => { s.sel = i; a.read = true; changed(); }}
              className={`aitem relative flex space-x-[10px] ${i === s.sel ? 'sel' : ''} ${a.read ? 'opacity-45' : ''}`}>
              <div className="aico" style={{ background: src.color }}>{src.letter}</div>
              <div className="atext"><b>{src.name} · {a.title}</b><span>{a.body}</span><span>{a.time}</span></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MusicPanel() {
  const s = useStore(), m = s.music;
  if (!m) return <div className="panel"><div className="label"><span>NOW PLAYING</span></div>
    <div className="text-dim text-[13px] text-center mt-[120px]">NOTHING PLAYING.<br /><br />PLAY MUSIC OR A VIDEO ON YOUR PC.</div></div>;
  return (
    <div className="panel">
      <div className="label"><span>NOW PLAYING</span><span>{m.source.toUpperCase()}</span></div>
      {/* Same height with video or cover, so the panel never jumps. */}
      <div className="mediabox">
      {videoLive() ? <>
        <div className="videobox"><VideoView /></div>
        <div className="min-w-0 mt-[4px]"><b className="block text-[14px] font-normal truncate">{m.title}</b></div>
      </> :
      <div className="flex space-x-4 items-center h-full">
        <Art url={m.art ? (m.art.startsWith('data:') ? m.art : DeskThing.formatImageUrl(m.art)) : undefined} seed={m.title || ''} />
        <div className="min-w-0"><b className="block text-[18px] font-normal truncate">{m.title}</b><span className="text-dim text-[13px]">{m.artist}</span></div>
      </div>}
      </div>
      <div className="bar16"><i style={{ width: m.len ? `${(livePos() / m.len) * 100}%` : '0%' }} /></div>
      <div className="row"><span>{mmss(livePos())}</span><span>{mmss(m.len)}</span></div>
      <div className="flex justify-center space-x-[18px] mt-[8px]">
        <span className="chip mbtn" onClick={() => music('previous')}><Px k={'prev' + s.bits} draw={cv => PixelUI.icon(cv, 'prev', 2)} /></span>
        <span className="chip mbtn big" onClick={press}><Px k={(m.playing ? 'pause' : 'play') + s.bits} draw={cv => PixelUI.icon(cv, m.playing ? 'pause' : 'play', 2)} /></span>
        <span className="chip mbtn" onClick={() => music('next')}><Px k={'next' + s.bits} draw={cv => PixelUI.icon(cv, 'next', 2)} /></span>
      </div>
      {<div className="text-center text-[11px] text-dim mt-[8px] num">{s.pcMedia ? 'KNOB = PC VOLUME' : `KNOB = VOLUME ${m.vol}%`} · MENU = SETTINGS</div>}
    </div>
  );
}

/* Thought bubble over the bot's head. It follows the bot as it walks. */
function ThoughtBubble() {
  const s = useStore(), t = s.thought;
  if (!t) return null;
  const b = botPos();
  const left = Math.max(12, Math.min(120, b.x * 2 - 40));       // stays left of the cards and panels (x < 440)
  return (
    <div className="bubble16" style={{ left, bottom: 480 - b.y * 2 + 26 }} onClick={thoughtAction}>
      {t.text}
      {t.link && <div className="hint">KNOB PRESS OR TAP = OPEN ON PC</div>}
      <i className="dot1" style={{ left: b.x * 2 + 60 - left }} /><i className="dot2" style={{ left: b.x * 2 + 52 - left }} />
    </div>
  );
}

/* Speech bubble to the right of the bot's face: the lyric line it is singing now */
function SingBubble() {
  const s = useStore(), line = lyricNow();
  if (!line) return null;
  const b = botPos(), left = b.x * 2 + 138, right = s.tab === 'home' ? 790 : 436;
  // On Home the info card sits to the right: keep the bubble below it, and not too wide, so it never covers the card.
  let top = b.y * 2 + 14;
  const card = s.tab === 'home' ? document.querySelector('.ctx16') : null;
  if (card) { const r = card.getBoundingClientRect(), root = card.parentElement!.getBoundingClientRect(); top = Math.max(top, Math.round(r.bottom - root.top) + 10); }
  return (
    <div className="bubble16 sing" style={{ left, top, maxWidth: Math.min(right - left, 330) }} onClick={toggleSing}>
      <span className="note">♪</span> {line} <span className="note">♪</span>
      <i className="tail" />
    </div>
  );
}

function Toast() {
  const s = useStore(), a = s.toast;
  const src = a ? sourceInfo(a.src) : null;
  return (
    <div className={`toast ${a ? 'on' : ''}`}>
      {a && src && <><div className="aico" style={{ background: src.color }}>{src.letter}</div>
        <div className="atext"><b>{src.name}</b><span>{a.title}</span><span>{a.body}</span></div></>}
    </div>
  );
}

// MENU button (or M key, or tap the bot icon): settings first, then the controls.
// Museum label beside the wall picture: title, artist, year.
function ArtLabel() {
  const s = useStore(), b = artBox(s.art);
  if (!b || s.help) return null;
  return <div className="artlabel" style={{ left: b.lx * 2, top: b.ly * 2, width: b.lw * 2 }}>
    <b>{s.art.title}</b><span>{s.art.who}</span><i>{s.art.year}</i></div>;
}
/* Start screen: the name and who made it. 3.5 seconds on each start, a tap closes it. */
function Splash() {
  const H = location.hash, [on, setOn] = useState(!/^#app-/.test(H) || H.includes('-splash'));
  useEffect(() => { if (!on || H.includes('-splash')) return; const t = setTimeout(() => setOn(false), 3500); return () => clearTimeout(t); }, []);
  if (!on) return null;
  return (
    <div className="splash16" onClick={e => { e.stopPropagation(); setOn(false); }} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
      <div className="splogo">THINGY<sup>TM</sup></div>
      <div className="spline" />
      <div className="spby">MADE BY MATT</div>
      <div className="spsub">A SMALL ROBOT FOR YOUR DESK</div>
    </div>
  );
}
let resetArm = false;
/* The achievement banner: gold frame, top center, 8 seconds. */
function AchBanner() {
  const s = useStore(), a = s.ach; if (!a) return null;
  return (
    <div className="ach16" onClick={() => { S.achUntil = 0; }}>
      <div className="achhead">ACHIEVEMENT UNLOCKED!</div>
      <div className="achtitle">{a.title}</div>
      <div className="achline">{a.line}</div>
      <div className="achrew">REWARD: {a.reward}</div>
    </div>
  );
}
/* The list: what is unlocked, and ??? for the rest. A tap closes it. */
function AchList() {
  const s = useStore(); if (!s.achList) return null;
  return (
    <div className="help" onClick={e => { e.stopPropagation(); S.achList = false; changed(); }}>
      <div className="label"><span>ACHIEVEMENTS {achTotal()}</span><span>TAP TO CLOSE</span></div>
      <div className="setgrid">
        {ACH_ORDER.map(id => { const got = achHas(id), a = achText(id); return (
          <div key={id} className={`achrow ${got ? 'got' : ''}`}><b>{got ? a.title : '? ? ?'}</b><span>{got ? a.line : 'Locked. Do something.'}</span></div>); })}
      </div>
    </div>
  );
}
function Help() {
  const s = useStore(); if (!s.help) return null;
  const m = s.music, hasLyrics = !!(m && s.lyrics && s.lyrics.title === m.title && s.lyrics.lines.length);
  const close = () => { S.help = false; changed(); };
  // One row = name, value, and what a tap (or a knob press) does. The whole row is the button.
  const rows: [string, any, () => void][] = [
    ['CLOSE', 'X', close],                                   // first, at the top: DeskThing keeps the bottom edge of the screen for its play bar
    ['AVATAR', (AVATARS.find(a => a[0] === s.avatar) || AVATARS[0])[1], () => openPick('avatar')],
    ['NAME', s.botName, () => openPick('name')],
    ['COSTUME', isBot(s.avatar) ? costumeLabel(s.costumeMode) : 'ROBOTS ONLY', () => { if (isBot(s.avatar)) cycleCostume(); }],
    ['PIXEL LOOK', bitsLabel(s.bits), cycleBits],
    ['VIEW', s.view === 'depth' ? 'RAISED' : 'FRONT', toggleView],
    ['ROOM', s.room.toUpperCase(), cycleRoom],
    ['HOLIDAY', HOLIDAY_NAMES[s.holiday] || 'BY DATE', cycleHoliday],
    ['SING-ALONG', s.singAlong ? 'ON' : 'OFF', toggleSing],
    ['TOY TRAIN', TRAIN_NAMES[s.train], cycleTrain],
    ['WALL PICTURE', 'NEXT', nextArt],
    ['ACHIEVEMENTS', achTotal(), () => { S.achList = true; S.help = false; }],
  ];
  if (hasLyrics) rows.push(['LYRICS LATER', (s.lyricOffset >= 0 ? '+' : '') + (s.lyricOffset / 1000).toFixed(1) + 's', () => nudgeLyrics(500)], ['LYRICS SOONER', '-0.5s', () => nudgeLyrics(-500)]);
  rows.push(['RELOAD THINGY', 'RELOAD', () => location.reload()], ['NEW OWNER', resetArm ? 'SURE? TAP AGAIN' : 'RESET', () => { if (resetArm) factoryReset(); else { resetArm = true; setTimeout(() => { resetArm = false; changed(); }, 4000); } }]);
  menu.acts = rows.map(r => r[2]); if (menu.sel >= rows.length) menu.sel = 0;
  return (
    <div className="help" onClick={e => e.stopPropagation()}>
      <div className="label"><span>SETTINGS</span><span>TAP A ROW · OR TURN THE KNOB AND PRESS</span></div>
      <div className="setgrid">
        {rows.map(([k, v, f], i) => (
          <div key={k} className={`setrow ${rows.length > 10 ? 'three' : ''} ${rows.length > 15 ? 'tight' : ''} ${k === 'CLOSE' ? 'closerow' : ''} ${menu.sel === i ? 'sel' : ''}`} onClick={() => { menu.sel = i; f(); changed(); }}>
            <span>{k}</span><b>{v}</b>
          </div>
        ))}
      </div>
      <div className="setfoot">3D: {gl3d()}</div>
    </div>
  );
}

/* Tab dots in the top bar. The bottom tab bar is gone: DeskThing keeps the bottom edge for its own play bar.
   Change tabs with a swipe left or right, the top buttons 1 to 4, or a tap on a dot. */
const TAB_ORDER: Tab[] = ['home', 'focus', 'alerts', 'music'];
function TabDots() {
  const s = useStore();
  const unread = s.alerts.filter(a => !a.read).length;
  return (
    <div className="tabdots">
      {TAB_ORDER.map(t => (
        <span key={t} onClick={() => setTab(t)} className={`tabdot ${s.tab === t ? 'active' : ''}`}>
          <Px k={t} draw={cv => PixelUI.icon(cv, t, 2)} />
          {t === 'alerts' && unread > 0 && <span className="count">{unread}</span>}
        </span>
      ))}
    </div>
  );
}
function stepTab(dir: number) { const i = TAB_ORDER.indexOf(S.tab as Tab); setTab(TAB_ORDER[(i + dir + TAB_ORDER.length) % TAB_ORDER.length]); }
/* Swipe left or right anywhere on the screen to go to the next or the last tab. */
const swipe = { x: 0, y: 0, on: false };
function swipeStart(x: number, y: number) { swipe.x = x; swipe.y = y; swipe.on = true; }
function swipeEnd(x: number, y: number) {
  if (!swipe.on) return; swipe.on = false;
  const dx = x - swipe.x, dy = y - swipe.y;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2 && !S.help) stepTab(dx < 0 ? 1 : -1);
}

export default function App() {
  const s = useStore();
  useDeskThing();
  // Ask the PC part for video only while the Music tab shows. Repeat now and then, in case the PC part restarted.
  useEffect(() => {
    const on = s.tab === 'music', tell = () => DeskThing.send({ type: 'video', payload: on } as any);
    tell(); let live = videoLive();
    const t = setInterval(() => { const l = videoLive(); if (l !== live) { live = l; changed(); } }, 1000);
    const r = setInterval(tell, 10000);
    return () => { clearInterval(t); clearInterval(r); };
  }, [s.tab]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { key(e.key); if (['Backspace', 'Enter', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) e.preventDefault(); };
    // On the device the knob arrives as horizontal scroll (deltaX). In a desktop browser the normal wheel also works.
    const onWheel = (e: WheelEvent) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (d) knob(d > 0 ? 1 : -1); e.preventDefault(); };
    // test hook: index.html#app-codex acts as if Codex came to the front
    const h = location.hash.match(/^#app-(\w+)/); if (h) setForeground(h[1], '');
    if (location.hash.includes('-think')) setTimeout(showThought, 1500);
    if (location.hash.includes('-vid')) {           // test hook: fake video frames
      const fc = document.createElement('canvas'); fc.width = 160; fc.height = 90; const fx = fc.getContext('2d')!; let t = 0;
      setInterval(() => { t++; const g = fx.createLinearGradient(0, 0, 160, 90); g.addColorStop(0, `hsl(${t * 6 % 360},80%,55%)`); g.addColorStop(1, '#123');
        fx.fillStyle = g; fx.fillRect(0, 0, 160, 90); fx.fillStyle = '#ffd34d'; fx.beginPath(); fx.arc(30 + (t * 4) % 100, 45, 14, 0, 7); fx.fill(); onFrame(fc.toDataURL('image/jpeg')); }, 160);
    }
    { const tm = location.hash.match(/-train-(\d)/); if (tm) S.train = Number(tm[1]); }
    const bh = location.hash.match(/-b(8|16|32|64|hd)\b/); if (bh) { S.bits = (bh[1] === 'hd' ? 4096 : Number(bh[1])) as any; }
    if (location.hash.includes('-sing')) setTimeout(() => onLyrics({ title: 'Test Song', lines: [[0, 'La la la, this is a test line'], [60000, 'Second line']] }), 1600);
    if (location.hash.includes('-sing')) setTimeout(showThought, 1700);
    if (location.hash.includes('-sing')) setTimeout(() => onMedia({ title: 'Test Song', artist: 'Test', source: 'YouTube Music', playing: true, pos: 5000, len: 200000 }), 1500);
    { const sm = location.hash.match(/-song-([a-z+]+)/); if (sm) setTimeout(() => onMedia({ title: sm[1].replace(/\+/g, ' '), artist: 'Test', source: 'YouTube', playing: true, pos: 4000, len: 200000 }), 1500); }
    { const sm = location.hash.match(/-song-([a-z+]+)/), lm = location.hash.match(/-line-([a-z+]+)/); if (sm && lm) setTimeout(() => onLyrics({ title: sm[1].replace(/\+/g, ' '), lines: [[0, lm[1].replace(/\+/g, ' ')]] }), 1700); }
    if (location.hash.includes('-play')) setTimeout(() => onMedia({ title: 'Never Gonna Give You Up', artist: 'Rick Astley', album: 'Whenever You Need Somebody', source: 'YouTube Music', playing: true, pos: 43000, len: 213000 }), 1500);
    if (location.hash.includes('-depth')) S.view = 'depth';
    if (location.hash.includes('-front')) S.view = 'front';
    const avh = location.hash.match(/-av-(\w+)/); if (avh) S.avatar = avh[1];
    if (location.hash.includes('-mail')) setTimeout(() => pushAlert({ id: 'test-mail', src: 'gmail', title: 'Alex Kim', body: 'Re: Friday plans: sounds good to me', time: 'now' } as any), Number((location.hash.match(/-mailat(\d+)/) || [0, 2500])[1]));
    const acth = location.hash.match(/-act-(\w+)/); if (acth) (S as any).actTest = acth[1];
    const holh = location.hash.match(/-hol-(\w+)/); if (holh) (S as any).holidayTest = holh[1];
    const cosh = location.hash.match(/-cos-(\w+)/); if (cosh) { S.costumeMode = cosh[1]; }
    if (location.hash.includes('-pickav')) setTimeout(() => { S.pick = 'avatar'; S.pickBots = location.hash.includes('-pickbots'); changed(); }, 1900);
    if (location.hash.includes('-pickname')) setTimeout(() => { S.pick = 'name'; changed(); }, 1900);
    const rmh = location.hash.match(/-room-(\w+)/); if (rmh) S.room = rmh[1];
    if (location.hash.includes('-achlist')) setTimeout(() => { S.achList = true; changed(); }, 1900);
    if (location.hash.includes('-menu')) setTimeout(() => { S.help = true; changed(); }, 1900);
    const ah = location.hash.match(/-art(pop)?/); if (ah) setTimeout(() => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d')!.drawImage(im, 0, 0); onArt({ title: 'Test Painting', who: 'Test', year: '1889', kind: ah[1] ? 'pop' : 'painting', data: cv.toDataURL() }); }; im.src = 'test-art.png'; }, 800);
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('wheel', onWheel); };
  }, []);
  return (
    <div className="w-screen h-screen bg-black flex items-center justify-center overflow-hidden">
      <div className={`relative w-[800px] h-[480px] overflow-hidden bg-bg text-ink font-pixel select-none screen16 bits${s.bits >= 32 ? 32 : s.bits} look${s.bits}`}
        onTouchStart={e => swipeStart(e.changedTouches[0].clientX, e.changedTouches[0].clientY)} onTouchEnd={e => swipeEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}
        onMouseDown={e => swipeStart(e.clientX, e.clientY)} onMouseUp={e => swipeEnd(e.clientX, e.clientY)}>
        <Scene />
        <TopBar />
        <Status />
        <ContextCard />
        {!s.setup && !s.pick && s.tab === 'focus' && <FocusPanel />}
        {!s.setup && !s.pick && s.tab === 'alerts' && <AlertsPanel />}
        {!s.setup && !s.pick && s.tab === 'music' && <MusicPanel />}
        <AvatarPick />
        <NamePick />
        <SingBubble />
        <ThoughtBubble />
        <ArtLabel />
        <Toast />
        <Help />
        <AchList />
        <AchBanner />
        <Splash />
      </div>
    </div>
  );
}
