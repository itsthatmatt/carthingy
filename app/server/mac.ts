// macOS versions of the PC parts: the app in front, and the song that plays in Spotify or Music.
// These use tools that come with macOS (lsappinfo, ioreg, osascript). No extra install is necessary.
// The first music check makes macOS ask for permission to control Spotify or Music.
// Not available on macOS yet: window titles (so browser tabs are not told apart), notifications, video mirror.
import { execFile } from 'node:child_process';
import type { Foreground } from './foreground';
import type { Media } from './media';

const run = (cmd: string, args: string[]) => new Promise<string>(res => {
  execFile(cmd, args, { timeout: 4000 }, (err, out) => res(err ? '' : String(out).trim()));
});

// macOS app name -> the Windows process name that classify() in foreground.ts knows
const NAMES: Record<string, string> = {
  'code': 'code', 'visual studio code': 'code', 'cursor': 'cursor', 'windsurf': 'windsurf', 'xcode': 'devenv',
  'terminal': 'windowsterminal', 'iterm2': 'windowsterminal', 'iterm': 'windowsterminal', 'warp': 'windowsterminal', 'ghostty': 'windowsterminal',
  'claude': 'claude', 'chatgpt': 'chatgpt', 'codex': 'codex',
  'google chrome': 'chrome', 'safari': 'chrome', 'microsoft edge': 'msedge', 'firefox': 'firefox', 'brave browser': 'brave', 'arc': 'arc', 'opera': 'opera',
  'spotify': 'spotify', 'music': 'spotify', 'youtube music': 'youtube music',
  'final cut pro': 'premiere', 'adobe premiere pro': 'premiere', 'davinci resolve': 'resolve', 'capcut': 'capcut',
  'steam': 'steam', 'loginwindow': 'lockapp',
};
export const macProcess = (name: string) => NAMES[name.toLowerCase()] || name.toLowerCase();

let fgTimer: ReturnType<typeof setInterval> | null = null;
export function startMacForeground(classify: (p: string, t: string, idle: number) => string, onChange: (f: Foreground) => void) {
  let last = '', n = 0;
  const tick = async () => {
    const front = await run('lsappinfo', ['front']);
    const info = front ? await run('lsappinfo', ['info', '-only', 'name', front]) : '';
    const name = (info.match(/="(.*)"/) || [])[1] || '';
    const io = await run('ioreg', ['-c', 'IOHIDSystem', '-d', '4']);
    const idle = Math.floor(Number((io.match(/"HIDIdleTime" = (\d+)/) || [])[1] || 0) / 1e9);
    const key = `${name}|${Math.floor(idle / 60)}`;
    if (key !== last || n % 15 === 0) { last = key; const p = macProcess(name); onChange({ app: classify(p, '', idle), process: name, title: '', idle }); }
    n++;
  };
  tick(); fgTimer = setInterval(tick, 1000);
}
export function stopMacForeground() { if (fgTimer) clearInterval(fgTimer); fgTimer = null; }

// One AppleScript for both players. It never starts a player that is not open.
const SONG = (app: string, ms: boolean) => `
if application "${app}" is running then
  tell application "${app}"
    if player state is playing or player state is paused then
      set t to current track
      return "${app}" & tab & (player state as string) & tab & (name of t) & tab & (artist of t) & tab & (album of t) & tab & (player position as string) & tab & ((duration of t) as string) & tab & "${ms ? 'ms' : 's'}"
    end if
  end tell
end if
return ""`;

let mediaTimer: ReturnType<typeof setInterval> | null = null, player = '';
export function startMacMedia(onMedia: (m: Media) => void) {
  let had = false;
  const tick = async () => {
    let out = await run('osascript', ['-e', SONG('Spotify', true)]);
    if (!out) out = await run('osascript', ['-e', SONG('Music', false)]);
    const f = out.split('\t');
    if (f.length < 8) { if (had) { had = false; onMedia({ app: '', source: '', title: '', artist: '', album: '', playing: false, pos: 0, len: 0, art: null }); } return; }
    had = true; player = f[0];
    const num = (s: string) => Number(String(s).replace(',', '.')) || 0;
    const len = f[7] === 'ms' ? num(f[6]) : num(f[6]) * 1000;
    onMedia({ app: f[0], source: f[0] === 'Music' ? 'Apple Music' : f[0], title: f[2], artist: f[3], album: f[4], playing: f[1] === 'playing', pos: num(f[5]) * 1000, len, art: null });
  };
  tick(); mediaTimer = setInterval(tick, 2000);
}
export function stopMacMedia() { if (mediaTimer) clearInterval(mediaTimer); mediaTimer = null; }
export function macMediaCommand(cmd: string) {
  const vol = (d: number) => run('osascript', ['-e', `set volume output volume ((output volume of (get volume settings)) + ${d})`]);
  if (cmd === 'volup') return void vol(6);
  if (cmd === 'voldown') return void vol(-6);
  if (cmd === 'mute') return void run('osascript', ['-e', 'set volume output muted (not (output muted of (get volume settings)))']);
  if (!player) return;
  const verb = ({ toggle: 'playpause', play: 'play', pause: 'pause', next: 'next track', previous: 'previous track' } as Record<string, string>)[cmd];
  if (verb) run('osascript', ['-e', `if application "${player}" is running then tell application "${player}" to ${verb}`]);
}
