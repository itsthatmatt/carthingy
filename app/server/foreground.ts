// Reads the app in front on Windows, plus how long the PC has been idle.
// Uses a small PowerShell loop (built into Windows, no .NET SDK needed).
import { spawn, ChildProcess } from 'node:child_process';
import { startMacForeground, stopMacForeground } from './mac';

export type Foreground = { app: string; process: string; title: string; idle: number };

const PS = String.raw`
$ProgressPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class ThingyWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII p);
  public static uint IdleSeconds() { var l = new LII(); l.cbSize = (uint)Marshal.SizeOf(l); GetLastInputInfo(ref l); return ((uint)Environment.TickCount - l.dwTime) / 1000; }
}
"@
$last = ''; $n = 0
while ($true) {
  $h = [ThingyWin]::GetForegroundWindow(); $p = 0; [void][ThingyWin]::GetWindowThreadProcessId($h, [ref]$p)
  $sb = New-Object System.Text.StringBuilder 512; [void][ThingyWin]::GetWindowText($h, $sb, 512)
  $name = ''; try { $name = (Get-Process -Id $p -ErrorAction Stop).ProcessName } catch {}
  $idle = [ThingyWin]::IdleSeconds()
  $key = "$name|$($sb.ToString())|$([math]::Floor($idle / 60))"
  if ($key -ne $last -or $n % 15 -eq 0) {
    $last = $key
    [Console]::Out.WriteLine((@{ process = $name; title = $sb.ToString(); idle = $idle } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  }
  $n++; Start-Sleep -Milliseconds 700
}
`;

// Process name + window title -> one of the app keys in src/data.ts
export function classify(proc: string, title: string, idle: number): string {
  const p = proc.toLowerCase(), t = title.toLowerCase();
  if (idle > 300 || p === 'lockapp') return 'idle';
  if (['code', 'cursor', 'windsurf', 'devenv', 'idea64', 'webstorm64', 'sublime_text', 'windowsterminal', 'wt'].includes(p)) return 'vscode';
  if (p === 'claude') return 'claude';
  if (p.includes('codex') || (p === 'chatgpt' && t.includes('codex'))) return 'codex';
  if (p === 'chatgpt') return 'chatgpt';
  if (['chrome', 'msedge', 'firefox', 'brave', 'opera', 'arc'].includes(p)) {
    if (t.includes('youtube music')) return 'ytmusic';
    if (t.includes('gmail') || / - .+@.+ - /.test(t) || t.startsWith('inbox')) return 'gmail';
    if (t.includes('codex')) return 'codex';
    if (/ - youtube( |$)/.test(t) || t === 'youtube') return 'youtube';
    if (t.includes('claude')) return 'claude';
    if (t.includes('chatgpt')) return 'chatgpt';
    return 'chrome';
  }
  if (['spotify', 'youtube music'].includes(p)) return 'ytmusic';
  if (p.includes('premiere') || p.includes('afterfx') || p === 'resolve' || p.includes('capcut') || p.includes('vegas')) return 'premiere';
  if (p === 'steam' || p === 'steamwebhelper' || p.includes('epicgames') || p.includes('battle.net')) return 'game';
  if (p === 'explorer' && !title) return 'idle';
  return 'other';
}

let child: ChildProcess | null = null;

export function startForeground(onChange: (f: Foreground) => void) {
  if (process.platform === 'darwin') return startMacForeground(classify, onChange);
  if (process.platform !== 'win32') return;   // other systems: no app detection yet
  const run = () => {
    const encoded = Buffer.from(PS, 'utf16le').toString('base64');
    child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    let buf = '';
    child.stdout?.on('data', (d: Buffer) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try {
          const j = JSON.parse(line);
          onChange({ app: classify(j.process || '', j.title || '', j.idle || 0), process: j.process || '', title: j.title || '', idle: j.idle || 0 });
        } catch { /* ignore a broken line */ }
      }
    });
    child.stderr?.on('data', (d: Buffer) => {
      // PowerShell sends progress records as "#< CLIXML" on stderr. They are not errors.
      const t = d.toString().trim();
      if (t && !t.startsWith('#< CLIXML') && !t.startsWith('<Objs')) console.error('[foreground]', t);
    });
    child.on('exit', () => { if (child) setTimeout(run, 3000); });   // restart if it stops
  };
  run();
}

export function stopForeground() { stopMacForeground(); const c = child; child = null; c?.kill(); }
