import { ACH, ACH_ORDER } from './achieve';
import { vibeOf } from './vibe';
// One mutable store for the whole app. The scene reads it every frame;
// React components re-render from it with useStore().
import { useEffect, useReducer } from 'react';
import { DeskThing } from '@deskthing/client';
import { ALERT_SRC, CONTEXT } from './data';
import { makeThought, type Thought } from './thoughts';
import { pcDate, pcSynced } from './clock';

export type Alert = { id: string; src: string; title: string; body: string; time: string; held: boolean; read: boolean };
export type Tab = 'home' | 'focus' | 'alerts' | 'music';

const todayKey = pcDate().toDateString();
const saved = JSON.parse(localStorage.getItem('thingy.today') || '{"day":"","min":0,"sessions":0}');

export const S = {
  tab: 'home' as Tab, app: 'idle', title: '', help: false,
  timer: { mode: 'focus' as 'focus' | 'break', len: { focus: 25, break: 5 }, left: 25 * 60, running: false, last: 0 },
  today: saved.day === todayKey ? saved : { day: todayKey, min: 0, sessions: 0 },
  alerts: [] as Alert[], sel: 0, toastUntil: 0, toast: null as Alert | null, surpriseUntil: 0, celebrateUntil: 0,
  music: null as null | { title: string; artist: string; source: string; playing: boolean; pos: number; posAt: number; len: number; vol: number; art: string | null },
  lyrics: null as null | { title: string; lines: [number, string][]; diff: number },
  lyricOffset: 0, lyricAuto: false, lyricHow: '',                    // ms, set with the SYNC buttons on the Music tab, saved per song
  singAlong: localStorage.getItem('thingy.sing') !== '0',
  vid: { r: 0, g: 0, b: 0, motion: 0, cut: 0, at: 0 },             // main color and change of the mirrored video
  train: Math.max(0, Math.min(3, Number(localStorage.getItem('thingy.train') ?? 2) || 0)),   // toy train speed: 0 off, 1 slow, 2 medium, 3 fast
  trainVisible: 0,                                                // the scene sets this while the train is on the screen
  ach: null as null | { id: string; title: string; line: string; reward: string }, achUntil: 0, achList: false,   // the achievement banner on the screen now, and the list screen
  room: (localStorage.getItem('thingy.room') || 'cozy') as string,       // room theme: cozy, dungeon, ship, cabin
  holiday: (localStorage.getItem('thingy.holiday') || 'auto') as string,   // auto (by date), off, or one holiday all the time
  pick: (!localStorage.getItem('thingy.setupDone') && !/^#app-/.test(location.hash) || location.hash.includes('-setup') ? 'avatar' : '') as '' | 'avatar' | 'name',                              // a pick screen that is open now
  pickBots: false,                                                 // the avatar screen shows the robot colors
  botName: (localStorage.getItem('thingy.botName') || 'THINGY') as string,   // the name the owner gave the avatar
  costume: '', costumeMode: (localStorage.getItem('thingy.costume') || 'random') as string, costumeUntil: 0, nextCostume: performance.now() + (3 + Math.random() * 4) * 60000,
  mailAt: 0,                                                      // time of the newest email alert (the scene starts the read-email animation)
  lineVibe: null as any, lineVibeUntil: 0,                        // a vibe from the lyric line that plays now
  pcMedia: false, musicAuto: false, pausedSince: 0,
  bits: (Number(localStorage.getItem('thingy.bits')) || 16) as 8 | 16 | 32 | 64 | 4096,
  view: (localStorage.getItem('thingy.view') === 'front' ? 'front' : 'depth') as 'front' | 'depth',   // front view, or the same room from a raised camera
  weather: { kind: 'clear', temp: null as number | null, isDay: null as boolean | null, place: '' },
  wxTest: '', dayTest: '', tempTest: '',
  lastInput: performance.now(),
  // context: the app in front decides the tab (after it stays in front for a moment)
  appSince: 0, ctxApp: '', alertFilter: '',
  art: null as any,
  thought: null as Thought | null, thoughtUntil: 0, nextThought: performance.now() + 45000 + Math.random() * 45000,
  verse: null as [string, string] | null,
  owner: '', verses: true, greeted: false,
  avatar: (localStorage.getItem('thingy.avatar') || 'classic') as string,      // which bot: see AVATARS
  setup: !localStorage.getItem('thingy.setupDone') && !/^#app-/.test(location.hash) || location.hash.includes('-setup'),   // first run: show the pick screen (test hooks skip it)
  usage: (() => { const u = JSON.parse(localStorage.getItem('thingy.usage') || '{}'); return u.day === todayKey ? u : { day: todayKey, sec: {} as Record<string, number> }; })(),
};

/* ---------- re-render hook ---------- */
const subs = new Set<() => void>();
export const changed = () => subs.forEach(f => f());
export function useStore() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { subs.add(force); return () => { subs.delete(force); }; }, []);
  return S;
}

/* ---------- actions ---------- */
export function setTab(t: Tab) { S.tab = t; S.help = false; S.alertFilter = ''; S.musicAuto = false; if (t === 'alerts') S.sel = 0; changed(); }

/* ---------- context: follow the app in front ---------- */
// A new app in front. The switch waits 1.2 s, so a quick Alt+Tab past an app does not move the tabs.
export function setForeground(app: string, title: string) {
  if (app !== S.app) S.appSince = performance.now();
  S.app = app; S.title = title; changed();
}
export function contextTick(now: number) {
  if (S.app === S.ctxApp || now - S.appSince < 1200) return;
  S.ctxApp = S.app;
  const ctx = CONTEXT[S.app];
  if (!ctx) return;                                                    // desktop, idle, other apps: keep the tab you have
  if (S.timer.running && S.timer.mode === 'focus' && S.tab === 'focus') return;   // do not pull you out of a focus session
  // The app in front wins. The one exception: YouTube while it plays music goes to the Music tab.
  const tab = S.app === 'youtube' && S.music?.playing ? 'music' : ctx.tab;
  if (tab === 'music' && ctx.tab !== 'music') S.musicAuto = true;
  S.tab = tab; S.help = false; S.alertFilter = ctx.filter || '';
  if (tab === 'alerts') S.sel = 0;
  changed();
}
export const visibleAlerts = () => S.alertFilter ? S.alerts.filter(a => a.src === S.alertFilter) : S.alerts;
// seconds per app today, for the Home card
let lastSave = 0;
export function usageTick(now: number) {
  if (S.app === 'idle') return;
  S.usage.sec[S.app] = (S.usage.sec[S.app] || 0) + 1;
  if (now - lastSave > 30000) { lastSave = now; localStorage.setItem('thingy.usage', JSON.stringify(S.usage)); }
}
export const hm = (sec: number) => { const m = Math.floor(sec / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

export function pushAlert(a: Omit<Alert, 'held' | 'read'> & { read?: boolean }, quiet = false) {
  if (S.alerts.some(x => x.id === a.id)) return;
  const held = S.timer.running && S.timer.mode === 'focus';      // do not disturb during focus
  const alert: Alert = { ...a, held, read: !!a.read };
  S.alerts.unshift(alert); S.alerts = S.alerts.slice(0, 50);
  if (!held && !quiet) {
    S.toast = alert; S.toastUntil = performance.now() + 4000;
    unlock(isMail(alert) ? 'mail' : 'alert');
    if (isMail(alert)) S.mailAt = performance.now();                  // an email: Thingy catches an envelope and reads the letter
    else S.surpriseUntil = performance.now() + 1500;
  }
  changed();
}
// Email alerts: Gmail, and mail apps that the PC part passes through with their own name (Outlook, Mail, Thunderbird).
export const isMail = (a: { src: string; title?: string }) => /gmail|mail|outlook|thunderbird/i.test(a.src || '');
export const sourceInfo = (src: string) => ALERT_SRC[src] || ALERT_SRC.web;

export function timerAdjust(min: number) {
  const T = S.timer; if (T.running) return;
  T.len[T.mode] = Math.max(1, Math.min(90, T.len[T.mode] + min)); T.left = T.len[T.mode] * 60; changed();
}
export function timerMode(m: 'focus' | 'break') { const T = S.timer; if (T.running) return; T.mode = m; T.left = T.len[m] * 60; changed(); }
export function timerToggle() { const T = S.timer; T.running = !T.running; T.last = performance.now(); changed(); }
export function timerReset() { const T = S.timer; T.running = false; T.left = T.len[T.mode] * 60; changed(); }
function timerDone() {
  const T = S.timer; T.running = false;
  if (T.mode === 'focus') {
    S.today.min += T.len.focus; S.today.sessions++; unlock('focus'); if (count('focus') >= 5) unlock('focus5'); localStorage.setItem('thingy.today', JSON.stringify(S.today));
    S.alerts.forEach(a => { a.held = false; });
    T.mode = 'break';
  } else T.mode = 'focus';
  T.left = T.len[T.mode] * 60; S.celebrateUntil = performance.now() + 5000; changed();
}
export function timerTick(now: number) {
  const T = S.timer; if (!T.running) return;
  T.left -= (now - T.last) / 1000; T.last = now;
  if (T.left <= 0) timerDone();
}

/* ---------- music (DeskThing sends song data from the PC's audio source) ---------- */
export function music(request: 'play' | 'pause' | 'next' | 'previous' | 'volume', payload?: number) {
  if (S.pcMedia) {                                                    // our PC part controls the Windows player
    const cmd = request === 'volume' ? ((payload ?? 0) > 0 ? 'volup' : 'voldown') : request;
    DeskThing.send({ type: 'media', request: cmd } as any);
  } else DeskThing.send({ app: 'music', type: 'set', request, payload } as any);
}

// Song data from the PC part. Something starts playing -> Music tab. Paused for 30 s -> back to where you were.
export function onMedia(m: any) {
  S.pcMedia = true;
  const prev = S.music, art = m.art || (prev && prev.title === m.title ? prev.art : null);
  if (!m.title) { S.music = null; changed(); return; }
  if (m.playing && (!prev || prev.title !== m.title)) {                   // a new song: a line about its title, if a word in it has a vibe
    unlock('song'); if (count('song') >= 10) unlock('songs10');
    const v = vibeOf(m.title);
    if (v) { S.thought = { kind: 'fun', text: v.say } as any; S.thoughtUntil = performance.now() + 9000; }
  }
  // keep our running position unless the PC's differs by more than 1.5 s (a seek or a new song)
  const mine = prev && prev.title === m.title ? livePos() : -1e9, theirs = m.pos || 0;
  const keep = prev && prev.title === m.title && prev.playing === !!m.playing && Math.abs(mine - theirs) < 1500;
  S.music = { title: m.title, artist: m.artist || '', source: m.source || 'PC', playing: !!m.playing, pos: keep ? mine : theirs, posAt: performance.now(), len: m.len || 0, vol: prev?.vol ?? 50, art };
  if (S.lyrics && S.lyrics.title !== m.title) S.lyrics = null;
  const started = m.playing && (!prev || !prev.playing);          // play after a pause or nothing; not the next song in a playlist
  if (m.playing) S.pausedSince = 0; else if (!S.pausedSince) S.pausedSince = performance.now();
  if (started && S.tab !== 'music' && !(S.timer.running && S.timer.mode === 'focus')) { S.tab = 'music'; S.help = false; S.alertFilter = ''; S.musicAuto = true; }
  changed();
}
export function musicTick(now: number) {
  if (S.musicAuto && S.tab === 'music' && S.pausedSince && now - S.pausedSince > 30000) {
    S.musicAuto = false; S.tab = (CONTEXT[S.app]?.tab && CONTEXT[S.app].tab !== 'music') ? CONTEXT[S.app].tab : 'home'; changed();
  }
}

/* ---------- device input: ThingLabs keys (menu = M, knob = scroll, press = Enter, back = Backspace) ---------- */
/* Settings list: the knob moves the highlight, a press changes the row, Back closes. App.tsx fills menu.acts. */
export const menu = { sel: 0, acts: [] as (() => void)[] };
export function knob(dir: number) {
  S.lastInput = performance.now();
  if (S.help || S.pick === 'avatar') { const n = menu.acts.length || 1; menu.sel = (menu.sel + dir + n) % n; changed(); return; }
  if (S.pick) return;
  if (S.tab === 'home' && performance.now() - S.trainVisible < 2000) { setTrain(S.train + dir); return; }   // Home: the knob is the train's speed
  if (S.tab === 'focus') timerAdjust(dir);
  else if (S.tab === 'alerts') { S.sel = Math.max(0, Math.min(visibleAlerts().length - 1, S.sel + dir)); changed(); }
  else if (S.tab === 'music' && S.music) {
    if (S.pcMedia) { music('volume', dir); return; }                    // Windows volume up / down
    S.music.vol = Math.max(0, Math.min(100, S.music.vol + dir * 5)); music('volume', S.music.vol); changed();
  }
}
export function press() {
  S.lastInput = performance.now();
  if (S.help || S.pick === 'avatar') { const f = menu.acts[menu.sel]; if (f) f(); return; }
  if (S.pick === 'name') { finishName(); return; }
  if (S.thought?.link) { thoughtAction(); return; }
  if (S.tab === 'home') { S.help = true; menu.sel = 0; changed(); }      // knob press on Home opens Settings
  else if (S.tab === 'focus') timerToggle();
  else if (S.tab === 'alerts' && visibleAlerts()[S.sel]) { visibleAlerts()[S.sel].read = true; changed(); }
  else if (S.tab === 'music' && S.music) { music(S.music.playing ? 'pause' : 'play'); S.music.playing = !S.music.playing; changed(); }
  else setTab('focus');
}
export function back() {
  S.lastInput = performance.now();
  if (S.help) { S.help = false; changed(); }
  else if (S.tab === 'focus' && !S.timer.running && S.timer.left !== S.timer.len[S.timer.mode] * 60) timerReset();
  else if (S.tab === 'alerts' && S.alertFilter) { S.alertFilter = ''; S.sel = 0; changed(); }
  else if (S.tab === 'alerts' && S.alerts.length && S.alerts.every(a => a.read)) { S.alerts = []; changed(); }
  else setTab('home');
}
export function key(k: string) {
  S.lastInput = performance.now();
  if (k === '1') setTab('home'); else if (k === '2') setTab('focus');
  else if (k === '3') setTab('alerts'); else if (k === '4') setTab('music');
  else if (k === 'm' || k === 'M') { S.help = !S.help; changed(); }
  else if (k === 't' || k === 'T') showThought();
  else if (k === 'b' || k === 'B') cycleBits();
  else if (k === 'l' || k === 'L') toggleSing();
  else if (k === 'a' || k === 'A') nextArt();
  else if (k === 'Enter') press(); else if (k === 'Backspace' || k === 'Escape') back();
  else if (k === 'ArrowRight') knob(1); else if (k === 'ArrowLeft') knob(-1);
}

/* ---------- random thoughts ---------- */
export function thoughtTick(now: number) {
  if (S.thought && now > S.thoughtUntil) { S.thought = null; changed(); }
  if (now < S.nextThought) return;
  S.nextThought = now + (4 + Math.random() * 5) * 60000;           // next one in 4 to 9 minutes
  if (S.timer.running && S.timer.mode === 'focus') return;           // quiet while you focus
  if (S.app === 'idle') return;                                     // nobody is here to read it
  showThought();
}
// New picture on the wall: load it, and the bot says what it is (unless it is busy).
export function onArt(p: any) {
  if (!p?.data) return;
  const img = new Image();
  img.onload = () => {
    const first = !S.art; S.art = { ...p, data: undefined, img }; changed();
    if (first || S.thought || (S.timer.running && S.timer.mode === 'focus')) return;
    S.thought = { kind: 'art', text: `On the wall: ${p.title}, ${p.who} (${p.year})` } as any;
    S.thoughtUntil = performance.now() + 10000; changed();
  };
  img.src = p.data;
}
export function nextArt() { DeskThing.send({ type: 'art', payload: 'next' } as any); }
// Settings from the DeskThing app. The first time the name arrives, Thingy says hi.
export const AVATARS: [string, string, string][] = [
  ['classic', 'CLASSIC', 'Slate body, green screen, yellow boots'],
  ['cherry', 'CHERRY', 'Red body, amber screen, antenna'],
  ['mint', 'MINT', 'Teal body, ice screen, cat ears'],
  ['grape', 'GRAPE', 'Purple body, green screen, crown'],
  ['snow', 'SNOW', 'White body, dark screen, antenna'],
  ['midnight', 'MIDNIGHT', 'Black body, cyan screen, cat ears'],
  ['fuzz', 'FUZZ', 'A spiky soot ball with big round eyes'],
  ['blob', 'BLOB', 'A soft teal slime'],
  ['cat', 'CAT', 'An orange desk cat'],
  ['ghost', 'GHOST', 'A friendly little ghost that floats'],
  ['retro', 'RETRO', 'An old CRT monitor with a green screen face'],
  ['star', 'NOVA', 'Star mage with a moon staff'],
  ['blade', 'RIFT', 'Sky hero with a crystal sword'],
  ['drake', 'WYRM', 'Dragon knight with a winged helmet'],
  ['captain', 'CORAL', 'Pirate captain with a huge grin'],
  ['shark', 'FINN', 'Shark deckhand with a bandana'],
  ['waffle', 'SIR WAFFLE', 'Breakfast hero with a syrup cape'],
  ['neon', 'PIXEL POP', 'Party helmet with a light-up face'],
  ['soldier', 'SARGE', 'Field soldier with a helmet and headset'],
  ['bush', 'MOSS', 'Sniper scout in a leaf suit'],
  ['shield', 'BASTION', 'Masked operator with a clear shield'],
  ['drone', 'PING', 'Gadget scout with a tiny drone'],
];
export function setAvatar(k: string, save = true) { if (!AVATARS.some(a => a[0] === k)) return; S.avatar = k; if (save) localStorage.setItem('thingy.avatar', k); changed(); }
export function stepAvatar(dir: number, save = true) { if (save && !S.setup) unlock('avatar'); const i = Math.max(0, AVATARS.findIndex(a => a[0] === S.avatar)); setAvatar(AVATARS[(i + dir + AVATARS.length) % AVATARS.length][0], save); }
// The pick screens. First start: avatar, then its name. Later: from Settings, one screen at a time.
export function pickAvatar(k: string) {
  if (!S.setup && k !== S.avatar) unlock('avatar');
  setAvatar(k); S.pickBots = false; S.pick = S.setup ? 'name' : ''; changed();
}
export const NAME_IDEAS = ['THINGY', 'BEEP', 'PIXEL', 'GIZMO', 'BOLT', 'NOODLE', 'BUTTONS', 'WAFFLE', 'SPROCKET', 'TOAST', 'PICKLE', 'ZAP', 'DOT', 'MOCHI', 'CLANK', 'BISCUIT'];
export function nameKey(k: string) {
  if (k === 'DEL') S.botName = S.botName.slice(0, -1);
  else if (k === 'IDEA') S.botName = NAME_IDEAS[(NAME_IDEAS.indexOf(S.botName) + 1 + NAME_IDEAS.length) % NAME_IDEAS.length];
  else if (S.botName.length < 10) S.botName += k;
  changed();
}
export function finishName() {
  S.botName = S.botName.trim() || 'THINGY'; localStorage.setItem('thingy.botName', S.botName);
  if (S.setup) localStorage.setItem('thingy.setupDone', '1');
  S.pick = ''; S.setup = false; changed();
}
export function openPick(p: 'avatar' | 'name') { S.pick = p; S.pickBots = false; S.help = false; menu.sel = Math.max(0, AVATARS.findIndex(a => a[0] === S.avatar) - 5); changed(); }   // tile 0 is the robot card, then the others
/* ---------- costumes: now and then the avatar dresses up ---------- */
export const COSTUMES: Record<string, [string, string]> = {
  wizard: ['WIZARD', 'Ten points to this desk.'], suit: ['BLACK SUIT', 'Nobody touches the dog. Or the stapler.'], shades: ['SHADES', 'I know debugging.'],
  pirate: ['PIRATE', 'Arr. Where is the USB treasure?'], cowboy: ['COWBOY', 'This desk is not big enough for two mugs.'], detective: ['DETECTIVE', 'I have a theory. You have too many tabs open.'],
};
export const COSTUME_MODES = ['random', 'off', ...Object.keys(COSTUMES)];
export const costumeLabel = (m: string) => m === 'random' ? 'SURPRISE ME' : m === 'off' ? 'OFF' : COSTUMES[m][0];
export function cycleCostume() {
  S.costumeMode = COSTUME_MODES[(COSTUME_MODES.indexOf(S.costumeMode) + 1) % COSTUME_MODES.length]; localStorage.setItem('thingy.costume', S.costumeMode);
  S.costume = COSTUMES[S.costumeMode] ? S.costumeMode : ''; S.costumeUntil = 0; changed();
}
export const isBot = (k: string) => AVATARS.findIndex(a => a[0] === k) < 6;      // the six robots; only they can wear costumes
export function costumeTick(now: number) {
  const m = S.costumeMode;
  if (!isBot(S.avatar)) { S.costume = ''; return; }
  if (COSTUMES[m]) { S.costume = m; return; }
  if (m === 'off') { S.costume = ''; return; }
  if (S.costume && now > S.costumeUntil) { S.costume = ''; changed(); }
  if (now < S.nextCostume || S.setup || S.pick || (S.timer.running && S.timer.mode === 'focus')) return;
  S.nextCostume = now + (10 + Math.random() * 15) * 60000;         // the next one in 10 to 25 minutes
  const keys = Object.keys(COSTUMES), k = keys[Math.floor(Math.random() * keys.length)];
  S.costume = k; S.costumeUntil = now + 120000; unlock('costume');
  S.thought = { kind: 'fun', text: COSTUMES[k][1] } as any; S.thoughtUntil = now + 9000; changed();
}


/* ---------- achievements (game announcer style) ---------- */
const achGot: Record<string, number> = JSON.parse(localStorage.getItem('thingy.ach') || '{}');       // id -> time it was unlocked
const achCount: Record<string, number> = JSON.parse(localStorage.getItem('thingy.achCount') || '{}');
const achQueue: string[] = [];
const count = (k: string) => { achCount[k] = (achCount[k] || 0) + 1; localStorage.setItem('thingy.achCount', JSON.stringify(achCount)); return achCount[k]; };
export const achHas = (id: string) => !!achGot[id];
export const achTotal = () => ACH_ORDER.filter(achHas).length + ' / ' + ACH_ORDER.length;
export function unlock(id: string) {
  if (achGot[id] || !ACH[id] || achQueue.includes(id)) return;
  if (/^#app-/.test(location.hash) && !location.hash.includes('-ach')) return;      // test pictures stay clean
  achQueue.push(id);
}
export const achText = (id: string) => { const a = ACH[id], n = (S.owner || 'human').toUpperCase(); return { id, title: a[0], line: a[1].replace('{N}', n).replace('{B}', S.botName), reward: a[2] }; };
// One banner at a time, 8 s each. The first one waits for the pick screen to close, and "hello" always goes first.
export function achTick(now: number) {
  if (S.ach && now > S.achUntil) { S.ach = null; S.achUntil = now + 1500; changed(); }
  if (S.setup || S.ach || now < S.achUntil) return;
  if (!achGot.hello && !achQueue.includes('hello')) unlock('hello');
  const d = pcDate();                                                // the PC's clock: the Car Thing has no clock of its own
  if (pcSynced()) { if (d.getMonth() === 11 && d.getDate() === 25) unlock('xmas'); if (d.getHours() < 4) unlock('night'); }
  if (!achQueue.length) return;
  achQueue.sort((a, b) => (a === 'hello' ? -1 : b === 'hello' ? 1 : 0));
  const id = achQueue.shift()!;
  achGot[id] = Date.now(); localStorage.setItem('thingy.ach', JSON.stringify(achGot));
  S.ach = achText(id); S.achUntil = now + 8000; S.celebrateUntil = now + 2500; changed();
}
// For a gift: forget all picks and achievements, so the next start is the first start.
export function factoryReset() {
  Object.keys(localStorage).filter(k => k.indexOf('thingy.') === 0).forEach(k => localStorage.removeItem(k));
  location.reload();
}

export function onPrefs(p: any) {
  if (p?.avatar && p.avatar !== 'device') { setAvatar(String(p.avatar)); if (S.setup && S.pick === 'avatar') { S.pick = 'name'; S.pickBots = false; } }     // a pick in the DeskThing app wins: the first start then asks only for the name
  S.owner = String(p?.name || ''); S.verses = p?.verses !== false;
  if (S.owner && !S.greeted) { S.greeted = true; if (achHas('hello') && !S.ach) { S.thought = { kind: 'fun', text: `Hi, ${S.owner}! I am Thingy.` } as any; S.thoughtUntil = performance.now() + 9000; } changed(); }
}
export function showThought() {
  const t = makeThought(S.app, S.verse, S.owner, S.verses);
  S.thought = t; S.thoughtUntil = performance.now() + Math.max(9000, t.text.length * 110); changed();
}
// Open the thought's link on the PC, or close the bubble.
export function thoughtAction() {
  const t = S.thought; if (!t) return false;
  if (t.link) DeskThing.send({ type: 'open', payload: t.link } as any);
  S.thought = null; changed(); return true;
}

/* ---------- 8 / 16 / 32-bit look ---------- */
export function cycleBits() {
  const order = [8, 16, 32, 64, 4096]; S.bits = order[(order.indexOf(S.bits) + 1) % order.length] as any;
  localStorage.setItem('thingy.bits', String(S.bits)); unlock('look'); changed();
}

export const TRAIN_NAMES = ['OFF', 'SLOW', 'MEDIUM', 'FAST'];
export function setTrain(n: number) {
  S.train = Math.max(0, Math.min(3, n)); localStorage.setItem('thingy.train', String(S.train)); unlock('train');
  S.thought = { kind: 'fun', text: 'Train speed: ' + TRAIN_NAMES[S.train] } as any; S.thoughtUntil = performance.now() + 2500; changed();
}
export const cycleTrain = () => setTrain((S.train + 1) % 4);
export const ROOMS = ['cozy', 'dungeon', 'ship', 'cabin'];
export function cycleRoom() { S.room = ROOMS[(ROOMS.indexOf(S.room) + 1) % ROOMS.length]; localStorage.setItem('thingy.room', S.room); unlock('room'); changed(); }
export const HOLIDAYS = ['auto', 'off', 'xmas', 'newyear', 'lunar', 'valentine', 'mardigras', 'stpat', 'easter', 'earth', 'cinco', 'pride', 'july4', 'halloween', 'diwali', 'thanks', 'hanukkah'];
export const HOLIDAY_NAMES: Record<string, string> = { auto: 'BY DATE', off: 'OFF', xmas: 'CHRISTMAS', newyear: 'NEW YEAR', lunar: 'LUNAR NEW YEAR', valentine: 'VALENTINE', mardigras: 'MARDI GRAS', stpat: 'ST PATRICK', easter: 'EASTER', earth: 'EARTH DAY', cinco: 'CINCO DE MAYO', pride: 'PRIDE', july4: 'JULY 4', halloween: 'HALLOWEEN', diwali: 'DIWALI', thanks: 'THANKSGIVING', hanukkah: 'HANUKKAH' };
export function cycleHoliday() { S.holiday = HOLIDAYS[(HOLIDAYS.indexOf(S.holiday) + 1) % HOLIDAYS.length]; localStorage.setItem('thingy.holiday', S.holiday); changed(); }
export function toggleView() { S.view = S.view === 'depth' ? 'front' : 'depth'; localStorage.setItem('thingy.view', S.view); changed(); }

/* ---------- sing-along ---------- */
// Song position now: the last known position plus the time since, while playing.
export const livePos = () => { const m = S.music; if (!m) return 0; return Math.min(m.len || Infinity, m.pos + (m.playing ? performance.now() - m.posAt : 0)); };
const offsets: Record<string, number> = JSON.parse(localStorage.getItem('thingy.lyricOffsets') || '{}');
export function onLyrics(l: any) {
  S.lyrics = l && l.lines ? { title: l.title, lines: l.lines, diff: l.diff || 0 } : null;
  // The PC part already lines up video lyrics with the video's captions; your SYNC setting is added on top.
  S.lyricAuto = false; S.lyricHow = l?.how || '';
  S.lyricOffset = l && l.title in offsets ? offsets[l.title] : 0; changed();
}
export function nudgeLyrics(ms: number) {
  if (!S.lyrics) return;
  S.lyricOffset += ms; S.lyricAuto = false; offsets[S.lyrics.title] = S.lyricOffset;
  localStorage.setItem('thingy.lyricOffsets', JSON.stringify(offsets)); changed();
}
// The line to sing right now, or '' between lines.
export function lyricNow(): string {
  const m = S.music, L = S.lyrics;
  if (!S.singAlong || !m || !m.playing || !L || L.title !== m.title || !L.lines.length) return '';
  if (S.timer.running && S.timer.mode === 'focus') return '';
  const p = livePos() + 250 + S.lyricOffset;                          // a moment early, plus your sync setting
  let i = -1; for (let k = 0; k < L.lines.length && L.lines[k][0] <= p; k++) i = k;
  if (i < 0) return '';
  const end = i + 1 < L.lines.length ? L.lines[i + 1][0] : L.lines[i][0] + 6000;
  return p - L.lines[i][0] < Math.min(9000, end - L.lines[i][0] + 400) ? L.lines[i][1] : '';
}
export function toggleSing() { S.singAlong = !S.singAlong; localStorage.setItem('thingy.sing', S.singAlong ? '1' : '0'); changed(); }

export const bitsLabel = (b: number) => b === 4096 ? 'HD' : `${b}-BIT`;
