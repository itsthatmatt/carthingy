// What is playing on the PC, from Windows' media controls (the same info as the volume pop-up).
// Works for Chrome tabs (YouTube, YouTube Music), Spotify, and most players. No install needed:
// Windows PowerShell 5.1 can call the Windows media API directly.
import { spawn, ChildProcess } from 'node:child_process';
import { startMacMedia, stopMacMedia, macMediaCommand } from './mac';

export type Media = { app: string; source: string; title: string; artist: string; album: string; playing: boolean; pos: number; len: number; art: string | null; rawPos?: number; age?: number };

const PRE = String.raw`
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + "`" + String.raw`1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); [void]$task.Wait(-1); $task.Result }
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
# the session that is playing, else the one Windows calls current
function Pick() {
  $all = @($mgr.GetSessions())
  $p = $all | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Select-Object -First 1
  if ($p) { return $p }; return $mgr.GetCurrentSession()
}
`;

const POLL = PRE + String.raw`
Add-Type -AssemblyName System.Drawing
[void][Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$last = ''; $lastArt = ''; $artTries = 0; $artDone = New-Object System.Collections.Generic.HashSet[string]; $n = 0
while ($true) {
  $out = @{ playing = $false; title = '' }
  try {
    $s = Pick
    if ($s) {
      $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $i = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
      $out = @{ app = $s.SourceAppUserModelId; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle
                playing = ($i.PlaybackStatus -eq 'Playing'); pos = [int]$tl.Position.TotalMilliseconds; len = [int]$tl.EndTime.TotalMilliseconds
                upd = [long]$tl.LastUpdatedTime.ToUnixTimeMilliseconds(); now = [long][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
      $artKey = "$($p.Title)|$($p.Artist)"
      if ($artKey -ne $lastArt) { $artTries = 0; $lastArt = $artKey }
      if (-not $artDone.Contains($artKey) -and $artTries -lt 4) {
        $artTries++
        if (-not $p.Thumbnail) { $out.artErr = 'no cover from the player yet' }
        else {
          try {
            $ras = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
            $bytes = $null; $errs = @()
            # Way 1: WinRT DataReader (no .NET stream bridge needed)
            try {
              $size = [uint32]$ras.Size
              $rd = [Windows.Storage.Streams.DataReader]::new($ras)
              [void](Await ($rd.LoadAsync($size)) ([uint32]))
              $buf = New-Object byte[] $size; $rd.ReadBytes($buf); $rd.Dispose()
              if ($size -gt 0) { $bytes = $buf } else { $errs += 'DataReader: empty' }
            } catch { $errs += "DataReader: $($_.Exception.Message)" }
            # Way 2: call AsStreamForRead by reflection, so PowerShell's overload lookup is skipped
            if (-not $bytes) {
              try {
                $m = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
                $st = $m.Invoke($null, @($ras)); $ms = New-Object System.IO.MemoryStream; $st.CopyTo($ms)
                if ($ms.Length -gt 0) { $bytes = $ms.ToArray() } else { $errs += 'AsStreamForRead: empty' }
              } catch { $errs += "AsStreamForRead: $($_.Exception.Message)" }
            }
            if (-not $bytes) { throw ($errs -join ' | ') }
            # shrink to 160x160 JPEG so the message stays small
            $img = [System.Drawing.Image]::FromStream((New-Object System.IO.MemoryStream(,$bytes)))
            $side = [Math]::Min($img.Width, $img.Height); $sx = [int](($img.Width - $side) / 2); $sy = [int](($img.Height - $side) / 2)
            $bmp = New-Object System.Drawing.Bitmap 160, 160; $gr = [System.Drawing.Graphics]::FromImage($bmp)
            $gr.InterpolationMode = 'HighQualityBicubic'
            $gr.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, 160, 160), (New-Object System.Drawing.Rectangle $sx, $sy, $side, $side), [System.Drawing.GraphicsUnit]::Pixel)
            $jm = New-Object System.IO.MemoryStream; $bmp.Save($jm, [System.Drawing.Imaging.ImageFormat]::Jpeg)
            $gr.Dispose(); $bmp.Dispose(); $img.Dispose()
            $out.art = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($jm.ToArray()); [void]$artDone.Add($artKey)
          } catch { $out.artErr = "$_" }
        }
      }
    }
  } catch {}
  $key = "$($out.app)|$($out.title)|$($out.playing)"
  if ($key -ne $last -or $out.art -or $out.artErr -or $n % 3 -eq 0) { $last = $key; [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
  $n++; Start-Sleep -Milliseconds 1000
}
`;

// Reads one command per line: toggle, play, pause, next, previous, volup, voldown, mute.
const CONTROL = PRE + String.raw`
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class ThingyKeys { [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public static void Tap(byte k) { keybd_event(k, 0, 0, UIntPtr.Zero); keybd_event(k, 0, 2, UIntPtr.Zero); } }
"@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $s = Pick
    switch ($line.Trim()) {
      'toggle'   { if ($s) { [void](Await ($s.TryTogglePlayPauseAsync()) ([bool])) } }
      'play'     { if ($s) { [void](Await ($s.TryPlayAsync()) ([bool])) } }
      'pause'    { if ($s) { [void](Await ($s.TryPauseAsync()) ([bool])) } }
      'next'     { if ($s) { [void](Await ($s.TrySkipNextAsync()) ([bool])) } }
      'previous' { if ($s) { [void](Await ($s.TrySkipPreviousAsync()) ([bool])) } }
      'volup'    { [ThingyKeys]::Tap(0xAF) }
      'voldown'  { [ThingyKeys]::Tap(0xAE) }
      'mute'     { [ThingyKeys]::Tap(0xAD) }
    }
  } catch { [Console]::Error.WriteLine("control: $_") }
}
`;

// A friendly name for the player. YouTube Music fills in the album; plain YouTube does not.
export function sourceName(app: string, album: string): string {
  const a = (app || '').toLowerCase();
  if (a.includes('spotify')) return 'Spotify';
  if (a.includes('chrome') || a.includes('msedge') || a.includes('firefox') || a.includes('brave') || a.includes('opera')) return album ? 'YouTube Music' : 'YouTube';
  if (a.includes('zune') || a.includes('media')) return 'Media Player';
  return app ? app.replace(/\.exe$/i, '').split(/[!\\]/).pop() || 'PC' : 'PC';
}

const ps = (script: string) => spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true });
const quiet = (t: string) => t.startsWith('#< CLIXML') || t.startsWith('<Objs');

let poll: ChildProcess | null = null, control: ChildProcess | null = null, running = false;
let clock = { key: '', raw: -1, pos: 0, at: 0, playing: false };

export function startMedia(onMedia: (m: Media) => void) {
  if (process.platform === 'darwin') return startMacMedia(onMedia);
  if (process.platform !== 'win32') return;
  running = true;
  let lastArt: string | null = null, artFor = '';
  const runPoll = () => {
    poll = ps(POLL);
    let buf = '';
    poll.stdout?.on('data', (d: Buffer) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try {
          const j = JSON.parse(line);
          if (`${j.title}|${j.artist}` !== artFor) { artFor = `${j.title}|${j.artist}`; lastArt = null; }   // new song: forget the old cover
          if (j.art) { lastArt = j.art; console.log(`[media] cover ok (${Math.round(j.art.length * 0.75 / 1024)} KB)`); }
          if (j.artErr) console.error('[media] cover failed:', j.artErr);
          // Song position. Chrome only tells Windows the position now and then (play, pause, seek),
          // and Windows repeats that old number. So we keep our own clock: a new number from Windows
          // resets it, and while playing it runs on by itself.
          const now = Date.now(), raw = j.pos || 0, key = `${j.title}|${j.artist}`;
          if (key !== clock.key || raw !== clock.raw) {
            const age = j.upd > 0 && j.now >= j.upd && j.now - j.upd < 15000 ? j.now - j.upd : 0;
            clock = { key, raw, pos: raw + (j.playing ? age : 0), at: now, playing: !!j.playing };
          } else if (!!j.playing !== clock.playing) {                 // play/pause without a new number: freeze or restart the clock
            clock.pos += clock.playing ? now - clock.at : 0; clock.at = now; clock.playing = !!j.playing;
          }
          const pos = Math.min(j.len || Infinity, clock.pos + (clock.playing ? now - clock.at : 0));
          onMedia({ app: j.app || '', source: sourceName(j.app || '', j.album || ''), title: j.title || '', artist: j.artist || '', album: j.album || '',
            playing: !!j.playing, pos, len: j.len || 0, art: j.title ? lastArt : null, rawPos: j.pos || 0, age: j.upd > 0 ? j.now - j.upd : -1 });
        } catch { /* ignore a broken line */ }
      }
    });
    poll.stderr?.on('data', (d: Buffer) => { const t = d.toString().trim(); if (t && !quiet(t)) console.error('[media]', t); });
    poll.on('exit', () => { if (running) setTimeout(runPoll, 3000); });
  };
  const runControl = () => {
    control = ps(CONTROL);
    control.stderr?.on('data', (d: Buffer) => { const t = d.toString().trim(); if (t && !quiet(t)) console.error('[media]', t); });
    control.on('exit', () => { if (running) setTimeout(runControl, 3000); });
  };
  runPoll(); runControl();
}

export function mediaCommand(cmd: string) {
  if (process.platform === 'darwin') return macMediaCommand(cmd);
  if (!['toggle', 'play', 'pause', 'next', 'previous', 'volup', 'voldown', 'mute'].includes(cmd)) return;
  control?.stdin?.write(cmd + '\n');
}

export function stopMedia() { stopMacMedia(); running = false; poll?.kill(); control?.kill(); poll = control = null; }
