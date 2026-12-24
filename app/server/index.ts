// Thingy PC part. DeskThing runs this on the PC and passes data to the device.
import { DeskThing } from '@deskthing/server';
import { DESKTHING_EVENTS, SETTING_TYPES, AppSettings } from '@deskthing/types';
import { startForeground, stopForeground, Foreground } from './foreground';
import { startNotifications, stopNotifications, ThingyAlert } from './notifications';
import { getWeather, Weather } from './weather';
import { startMedia, stopMedia, mediaCommand, Media } from './media';
import { startVideo, stopVideo } from './video';
import { findLyrics } from './lyrics';
import { channelPic } from './ytpic';
import { findVideoId, captions, alignLines, captionNote, searchNote } from './ytcc';
import { spawn } from 'node:child_process';
import { nextArt, currentArt } from './art';

let fg: Foreground | null = null;
let media: Media | null = null;
let lastLyrics: any = null;
let weather: Weather | null = null;
let history: ThingyAlert[] = [];
let zip = '';
let stopWeatherLoop: (() => void) | null = null;
let verse: { text: string; ref: string } | null = null, verseDay = '';

// Verse of the day from labs.bible.org (NET Bible). If it fails, the device uses its own short list.
async function refreshVerse() {
  const day = new Date().toDateString(); if (verseDay === day) return;
  try {
    const r = await fetch('https://labs.bible.org/api/?passage=votd&type=json');
    const j: any[] = await r.json();
    if (j?.length) {
      const text = j.map(v => String(v.text)).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const ref = `${j[0].bookname} ${j[0].chapter}:${j[0].verse}${j.length > 1 ? '-' + j[j.length - 1].verse : ''}`;
      verse = { text, ref }; verseDay = day;
      DeskThing.send({ type: 'verse', payload: verse });
    }
  } catch (e) { console.error('Verse failed', e); }
}

// Open a link from a thought bubble in the PC's default browser. Only YouTube links are allowed.
function openOnPc(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !['music.youtube.com', 'www.youtube.com'].includes(u.hostname)) return;
    const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', u.toString()]] : process.platform === 'darwin' ? ['open', [u.toString()]] : ['xdg-open', [u.toString()]];
    spawn(cmd as string, args as string[], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    console.log('[open]', u.toString());
  } catch (e) { console.error('Open failed', e); }
}

const sendClock = () => DeskThing.send({ type: 'clock', payload: { now: Date.now(), tz: new Date().getTimezoneOffset() } });
const clockTimer = setInterval(sendClock, 60000);
// Owner settings from the DeskThing app: name, which apps may send alerts, verses on or off.
const prefs = { name: '', verses: true, avatar: 'device', off: new Set<string>() };
const ALERT_KEYS: Record<string, string[]> = { alertsClaude: ['claude'], alertsChatgpt: ['chatgpt', 'codex'], alertsGmail: ['gmail'], alertsMusic: ['ytmusic'], alertsWeb: ['web'] };
function readPrefs(s: any) {
  if (!s) return;
  if (s.name) prefs.name = String(s.name.value ?? '').trim().slice(0, 16);
  if (s.verses) prefs.verses = s.verses.value !== false;
  if (s.avatar) prefs.avatar = String(s.avatar.value || 'device');
  for (const k in ALERT_KEYS) if (s[k]) ALERT_KEYS[k].forEach(src => s[k].value === false ? prefs.off.add(src) : prefs.off.delete(src));
}
const alertOk = (a: ThingyAlert) => !prefs.off.has(a.src);
const sendPrefs = () => DeskThing.send({ type: 'prefs', payload: { name: prefs.name, verses: prefs.verses, avatar: prefs.avatar } });
const sendAll = () => {
  sendClock(); sendPrefs();
  if (fg) DeskThing.send({ type: 'foreground', payload: fg });
  if (weather) DeskThing.send({ type: 'weather', payload: weather });
  if (history.length) DeskThing.send({ type: 'history', payload: history.filter(alertOk) });
  if (verse) DeskThing.send({ type: 'verse', payload: verse });
  if (media) DeskThing.send({ type: 'media', payload: media });
  if (lastLyrics && media && lastLyrics.title === media.title) DeskThing.send({ type: 'lyrics', payload: lastLyrics });   // the device may have restarted mid-song
  const a = currentArt(); if (a) DeskThing.send({ type: 'art', payload: a });
};

// A new picture on the wall every 20 minutes, or when the device asks.
async function showArt() {
  const a = await nextArt();
  if (a) { console.log(`[art] on the wall: ${a.title}, ${a.who}`); DeskThing.send({ type: 'art', payload: a }); }
}
let stopArtLoop: (() => void) | undefined;

async function refreshWeather() {
  try {
    const w = await getWeather(zip);
    if (w) { weather = w; DeskThing.send({ type: 'weather', payload: w }); }
  } catch (e) { console.error('Weather failed', e); }
}

// Lyrics for a song. Videos: the video's own captions if someone wrote them; else LRCLIB lyrics lined up
// with the video's auto captions; else plain LRCLIB. YouTube Music / Spotify: LRCLIB (same timing as the song).
async function songLyrics(m: Media): Promise<{ lines: [number, string][]; how: string }> {
  const lrc = await findLyrics(m.title, m.artist, m.album, m.len);
  if (m.source !== 'YouTube') return { lines: lrc?.lines || [], how: 'LRCLIB' };
  // A "Topic" channel plays the album track with a still picture: album timing is right, and a search would find another video.
  if (/ - Topic$/i.test(m.artist) && lrc?.lines.length) return { lines: lrc.lines, how: 'LRCLIB' };
  try {
    const id = await findVideoId(m.title, m.artist);
    const cc = id ? await captions(id) : null;
    console.log(`[lyrics] video ${id || 'not found'} (${searchNote}) captions: ${cc ? cc.kind + ', ' + cc.cues.length + ' lines' : 'none'}`);
    if (cc?.kind === 'manual') return { lines: cc.cues, how: 'video captions' };
    if (cc && lrc) {
      const al = alignLines(lrc.lines, cc.cues);
      if (al) return { lines: al.lines, how: `LRCLIB lined up line by line with auto captions (starts ${(al.first / 1000).toFixed(1)}s later)` };
      console.log('[lyrics] auto captions did not match the lyrics');
    }
    // No lyrics anywhere else: show the auto-made captions. Some words can be wrong, but they are in time with the video.
    if (cc && !lrc?.lines.length && cc.cues.length >= 6) return { lines: cc.cues, how: 'video auto captions' };
    if (!cc) console.log(`[lyrics] no captions${id ? ` (${id}): ${captionNote}` : ': video not found'}`);
  } catch (e) { console.error('[lyrics] captions failed', e); }
  return { lines: lrc?.lines || [], how: 'LRCLIB (album timing, use SYNC to adjust)' };
}

const start = async () => {
  const settings: AppSettings = {
    zip: { id: 'zip', label: 'Weather ZIP code', description: 'US ZIP code for the window weather. Leave empty and Thingy finds your city by itself.', type: SETTING_TYPES.STRING, value: '' },
    name: { id: 'name', label: 'Your name', description: 'Thingy says hi to you by name. Leave empty for no name.', type: SETTING_TYPES.STRING, value: '' },
    alertsClaude: { id: 'alertsClaude', label: 'Alerts: Claude', description: 'Show Claude notifications', type: SETTING_TYPES.BOOLEAN, value: true },
    alertsChatgpt: { id: 'alertsChatgpt', label: 'Alerts: ChatGPT and Codex', description: 'Show ChatGPT and Codex notifications', type: SETTING_TYPES.BOOLEAN, value: true },
    alertsGmail: { id: 'alertsGmail', label: 'Alerts: Gmail', description: 'Show Gmail notifications from the browser', type: SETTING_TYPES.BOOLEAN, value: true },
    alertsMusic: { id: 'alertsMusic', label: 'Alerts: YouTube Music', description: 'Show YouTube Music notifications', type: SETTING_TYPES.BOOLEAN, value: true },
    alertsWeb: { id: 'alertsWeb', label: 'Alerts: other websites', description: 'Show notifications from other websites in the browser', type: SETTING_TYPES.BOOLEAN, value: true },
    avatar: { id: 'avatar', label: 'Avatar', description: 'Which Thingy to show. "Pick on the device" lets the owner choose on the first start.', type: SETTING_TYPES.SELECT, value: 'device', options: [
      { label: 'Pick on the device', value: 'device' }, { label: 'Classic (slate, green screen)', value: 'classic' }, { label: 'Cherry (red, antenna)', value: 'cherry' }, { label: 'Mint (teal, cat ears)', value: 'mint' },
      { label: 'Grape (purple, crown)', value: 'grape' }, { label: 'Snow (white, antenna)', value: 'snow' }, { label: 'Midnight (black, cat ears)', value: 'midnight' },
      { label: 'Fuzz (spiky soot ball)', value: 'fuzz' }, { label: 'Blob (teal slime)', value: 'blob' }, { label: 'Cat (orange desk cat)', value: 'cat' }, { label: 'Ghost (floats)', value: 'ghost' }, { label: 'Retro (old monitor)', value: 'retro' },
      { label: 'Nova (star mage)', value: 'star' }, { label: 'Rift (sword hero)', value: 'blade' }, { label: 'Wyrm (dragon knight)', value: 'drake' }, { label: 'Coral (pirate captain)', value: 'captain' }, { label: 'Finn (shark deckhand)', value: 'shark' },
      { label: 'Sir Waffle (breakfast hero)', value: 'waffle' }, { label: 'Pixel Pop (party helmet)', value: 'neon' }, { label: 'Sarge (soldier)', value: 'soldier' }, { label: 'Moss (leaf suit scout)', value: 'bush' }, { label: 'Bastion (shield operator)', value: 'shield' }, { label: 'Ping (drone scout)', value: 'drone' }] },
    verses: { id: 'verses', label: 'Verse of the day', description: 'Thingy sometimes shows a Bible verse in its thought bubble', type: SETTING_TYPES.BOOLEAN, value: true },
  };
  await DeskThing.initSettings(settings);
  const s = await DeskThing.getSettings();
  if (s?.zip) zip = String(s.zip.value || '');
  readPrefs(s);

  startForeground(f => {
    if (f.app !== fg?.app) console.log(`[foreground] ${f.process || '?'} -> ${f.app}`);   // shows in the terminal on each app change
    fg = f; DeskThing.send({ type: 'foreground', payload: f });
  });
  const pics = new Map<string, string>();      // song -> picture found on YouTube
  let songSeen = { key: '', at: 0 };
  startMedia(m => {
    const songKey = `${m.title}|${m.artist}`;
    // Plain YouTube videos: use the channel's picture. Others: the cover from Windows.
    if (songKey !== songSeen.key) songSeen = { key: songKey, at: Date.now() };
    // Plain YouTube videos: the channel picture. Others: the cover from Windows, or after 4 s without one,
    // the song's YouTube thumbnail (for songs that is the album cover).
    const want = m.source === 'YouTube' ? 'channel' : !m.art && Date.now() - songSeen.at > 4000 ? 'thumb' : null;
    if (m.title && want) {
      if (pics.has(songKey)) m = { ...m, art: pics.get(songKey)! };
      else if (!pics.has(songKey + '?')) {
        pics.set(songKey + '?', '');
        channelPic(m.title, m.artist, want).then(pic => {
          if (!pic) return;
          pics.set(songKey, pic); console.log(`[media] ${want === 'channel' ? 'channel picture' : 'YouTube cover'} for ${m.title}`);
          if (media && `${media.title}|${media.artist}` === songKey) { media = { ...media, art: pic }; DeskThing.send({ type: 'media', payload: media }); }
        });
      }
    }
    if (m.title !== media?.title || m.playing !== media?.playing) console.log(`[media] ${m.playing ? 'playing' : 'paused'}: ${m.title || '(nothing)'} · ${m.source} · at ${(m.pos / 1000).toFixed(1)}s (Windows says ${((m.rawPos ?? 0) / 1000).toFixed(1)}s, updated ${((m.age ?? 0) / 1000).toFixed(1)}s ago)`);
    // send the cover only when it changes, to keep messages small
    const send = { ...m, art: m.art && m.art !== media?.art ? m.art : undefined };
    const newSong = m.title && (m.title !== media?.title || m.artist !== media?.artist);
    media = m; DeskThing.send({ type: 'media', payload: send });
    syncVideo();
    if (newSong) songLyrics(m).then(l => {
      if (media?.title !== m.title) return;                         // the song changed meanwhile
      console.log(`[lyrics] ${l.lines.length ? l.lines.length + ' lines' : 'none found'} for ${m.title} · ${l.how}`);
      lastLyrics = { title: m.title, lines: l.lines, diff: 0, how: l.how };
      DeskThing.send({ type: 'lyrics', payload: lastLyrics });
    });
  });
  startNotifications(
    a => { history = [a, ...history].slice(0, 20); if (alertOk(a)) DeskThing.send({ type: 'alert', payload: a }); },
    h => { history = h; console.log(`[notifications] ok, ${h.length} recent alerts`); DeskThing.send({ type: 'history', payload: h.filter(alertOk) }); },
  );
  await refreshWeather();
  await refreshVerse();
  stopWeatherLoop = DeskThing.setInterval(async () => { await refreshWeather(); await refreshVerse(); }, 15 * 60 * 1000);
  await showArt();
  stopArtLoop = DeskThing.setInterval(showArt, 20 * 60 * 1000);
  console.log('Thingy PC part started');
};

// Video mirror: only while the device shows the Music tab and a browser video plays.
let wantVideo = false, lastFrameAt = 0;
function syncVideo() {
  const browser = !!media && /chrome|msedge|firefox|brave|opera/i.test(media.app || '');
  if (wantVideo && browser && media!.playing && media!.title) {
    startVideo(media!.title, url => {
      if (!url) return;
      const now = Date.now(); if (now - lastFrameAt < 140) return; lastFrameAt = now;
      DeskThing.send({ type: 'frame', payload: url });
    });
  } else stopVideo();
}
DeskThing.on('video' as any, (d: any) => { wantVideo = !!d?.payload; syncVideo(); });

const stop = async () => {
  stopForeground();
  stopNotifications();
  stopMedia();
  stopVideo();
  clearInterval(clockTimer);
  stopWeatherLoop?.();
  stopArtLoop?.();
  console.log('Thingy PC part stopped');
};

// The device asks for everything when it starts or reconnects.
DeskThing.on('hello' as any, sendAll);
DeskThing.on('media' as any, (d: any) => mediaCommand(String(d?.request || d?.payload || '')));
DeskThing.on('art' as any, () => { showArt(); });
DeskThing.on('open' as any, (d: any) => openOnPc(String(d?.payload || '')));
// New ZIP code in the DeskThing settings -> new weather.
DeskThing.on(DESKTHING_EVENTS.SETTINGS, async (data: any) => {
  const zs = data?.payload?.zip, z = String(zs?.value || '');
  if (zs && z !== zip) { zip = z; await refreshWeather(); }
  readPrefs(data?.payload); sendPrefs();
});
DeskThing.on(DESKTHING_EVENTS.START, start);
DeskThing.on(DESKTHING_EVENTS.STOP, stop);
