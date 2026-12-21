// Reads new Windows notifications (toasts) from Claude, ChatGPT/Codex and Chrome (Gmail, YouTube Music).
// Windows keeps every toast in a SQLite file. A small Python helper copies that file
// (with its -wal/-shm parts) to a temp folder and reads the copy, so the original is never touched.
import { spawn, ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export type ThingyAlert = { id: string; src: string; title: string; body: string; time: string };

const PY = String.raw`
import sqlite3, shutil, os, tempfile, time, json, re, html, sys
local = os.environ.get('LOCALAPPDATA') or os.path.join(os.path.expanduser('~'), 'AppData', 'Local')   # some launchers drop LOCALAPPDATA
src = os.path.join(local, 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db')
# One temp folder per process, so two copies of the PC part never share a file.
base = os.path.join(tempfile.gettempdir(), 'thingy-wpn')
for old in (os.listdir(base) if os.path.isdir(base) else []):   # remove folders of earlier runs (older than 1 hour only,
    f = os.path.join(base, old)                                  # so a second copy of the PC part never deletes a live one)
    try:
        if time.time() - os.path.getmtime(f) > 3600: shutil.rmtree(f, ignore_errors=True)
    except OSError: pass
tmp = os.path.join(base, str(os.getpid())); os.makedirs(tmp, exist_ok=True)
dst = os.path.join(tmp, 'wpn.db')
def read(limit):
    # Copy the database and its write-ahead log. Leave out -shm: SQLite rebuilds it from the log.
    os.makedirs(tmp, exist_ok=True)
    for ext in ('', '-wal', '-shm'):
        try: os.remove(dst + ext)
        except FileNotFoundError: pass
    shutil.copyfile(src, dst)
    if os.path.exists(src + '-wal'): shutil.copyfile(src + '-wal', dst + '-wal')
    con = sqlite3.connect(dst)
    try:
        return con.execute('SELECT n."Order", n.ArrivalTime, n.Payload, h.PrimaryId FROM Notification n '
                           'JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE n.Type = ? '
                           'ORDER BY n."Order" DESC LIMIT ?', ('toast', limit)).fetchall()
    finally:
        con.close()
def parse(row):
    order, arrival, payload, primary = row
    xml = payload.decode('utf-8', 'ignore') if isinstance(payload, (bytes, bytearray)) else str(payload or '')
    texts = [html.unescape(re.sub('<[^>]+>', '', t)).strip() for t in re.findall(r'<text[^>]*>(.*?)</text>', xml, re.S)]
    attrib = ' '.join(html.unescape(t) for t in re.findall(r'<text[^>]*placement="attribution"[^>]*>(.*?)</text>', xml, re.S))
    ms = int(arrival / 10000 - 11644473600000) if arrival else int(time.time() * 1000)
    return {'order': order, 'primary': primary or '', 'texts': [t for t in texts if t], 'attribution': attrib, 'time': ms}
last = None; fails = 0
while True:
    try:
        rows = read(40)
        fails = 0
        if last is None:
            print(json.dumps({'history': [parse(r) for r in rows[:10]]}), flush=True)
        else:
            for r in reversed(rows):
                if r[0] > last: print(json.dumps({'new': parse(r)}), flush=True)
        if rows: last = max(last or 0, rows[0][0])
        elif last is None: last = 0
    except Exception as e:
        # A copy taken while Windows writes the file can be half done. Try again quietly; report only if it keeps failing.
        fails += 1
        if fails in (5, 50): print(json.dumps({'error': str(e)}), flush=True)
    time.sleep(3)
`;

// Which of our alert sources is this toast? Unknown apps are skipped.
export function sourceOf(primary: string, texts: string[], attribution: string): string | null {
  const p = primary.toLowerCase(), all = (texts.join(' ') + ' ' + attribution).toLowerCase();
  if (p.includes('claude')) return 'claude';
  if (p.includes('codex')) return 'codex';
  if (p.includes('chatgpt') || p.includes('openai')) return 'chatgpt';
  if (p.includes('chrome') || p.includes('msedge') || p.includes('edge') || p.includes('brave')) {
    if (all.includes('mail.google.com') || all.includes('gmail')) return 'gmail';
    if (all.includes('music.youtube.com') || all.includes('youtube music')) return 'ytmusic';
    if (all.includes('claude.ai')) return 'claude';
    if (all.includes('chatgpt.com')) return 'chatgpt';
    return 'web';
  }
  return null;
}

function toAlert(n: any): ThingyAlert | null {
  const src = sourceOf(n.primary, n.texts, n.attribution);
  if (!src) return null;
  const texts = n.texts.filter((t: string) => t !== n.attribution);
  return {
    id: String(n.order), src,
    title: texts[0] || 'Notification',
    body: texts.slice(1).join(' · '),
    time: new Date(n.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

let child: ChildProcess | null = null;

export function startNotifications(onAlert: (a: ThingyAlert) => void, onHistory: (a: ThingyAlert[]) => void) {
  if (process.platform !== 'win32') return;   // Windows only: other systems do not let an app read notifications
  const run = (cmds: string[][]) => {
    const [cmd, ...args] = cmds[0];
    const env = { ...process.env, LOCALAPPDATA: process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local') };
    child = spawn(cmd, [...args, '-u', '-c', PY], { windowsHide: true, env });
    let buf = '';
    child.on('error', () => { if (cmds.length > 1) run(cmds.slice(1)); else console.error('[notifications] Python was not found.'); });
    child.stdout?.on('data', (d: Buffer) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        try {
          const j = JSON.parse(line);
          if (j.history) onHistory(j.history.map(toAlert).filter(Boolean));
          if (j.new) { const a = toAlert(j.new); if (a) onAlert(a); }
          if (j.error) console.error('[notifications]', j.error);
        } catch { /* ignore */ }
      }
    });
    child.on('exit', (code) => { if (child && code !== null) setTimeout(() => run(cmds), 5000); });
  };
  run([['py', '-3'], ['python']]);
}

export function stopNotifications() { const c = child; child = null; c?.kill(); }
