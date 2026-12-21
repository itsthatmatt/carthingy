// Video mirror for the Music tab.
// The Car Thing has no internet, so it cannot play YouTube itself. Instead the PC part takes
// small pictures of the browser window that shows the video, finds the part of the window that
// moves (the video), and sends that part as a 160-pixel-wide JPEG about 6 times a second.
// It only runs while the Music tab is open and a browser video plays.
import { spawn, ChildProcess } from 'child_process';

const CS = String.raw`
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging;
using System.IO; using System.Runtime.InteropServices; using System.Text;
public class ThingyVid {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  const int CELL = 16;
  static float[] heat; static byte[] prev; static int gw, gh;
  static float bx = -1, by, bw, bh;

  public static IntPtr Find(string part) {
    IntPtr found = IntPtr.Zero; string p = part.ToLowerInvariant();
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      StringBuilder sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      string t = sb.ToString().ToLowerInvariant();
      if (t.Length > 0 && t.Contains(p)) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }

  // One frame: "" when there is nothing to send, else a base64 JPEG.
  public static string Frame(IntPtr h) {
    if (h == IntPtr.Zero || IsIconic(h)) return "";
    RECT r; if (!GetWindowRect(h, out r)) return "";
    int w = r.R - r.L, hh = r.B - r.T; if (w < 200 || hh < 150) return "";
    using (Bitmap bmp = new Bitmap(w, hh, PixelFormat.Format32bppArgb)) {
      using (Graphics g = Graphics.FromImage(bmp)) { IntPtr dc = g.GetHdc(); PrintWindow(h, dc, 2); g.ReleaseHdc(dc); }
      Motion(bmp);
      if (bx < 0) return "";
      Rectangle box = new Rectangle((int)bx, (int)by, Math.Max(16, (int)bw), Math.Max(16, (int)bh));
      box.Intersect(new Rectangle(0, 0, w, hh)); if (box.Width < 32 || box.Height < 32) return "";
      int ow = 160, oh = Math.Max(40, Math.Min(120, (int)Math.Round(160.0 * box.Height / box.Width)));
      using (Bitmap o = new Bitmap(ow, oh)) {
        using (Graphics g = Graphics.FromImage(o)) { g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.DrawImage(bmp, new Rectangle(0, 0, ow, oh), box, GraphicsUnit.Pixel); }
        using (MemoryStream ms = new MemoryStream()) {
          ImageCodecInfo jpg = null; foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") jpg = c;
          EncoderParameters ep = new EncoderParameters(1); ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 70L);
          o.Save(ms, jpg, ep); return Convert.ToBase64String(ms.ToArray());
        }
      }
    }
  }

  // Find the moving area: compare a coarse grey grid with the last frame, keep a "heat" per cell,
  // and take the box around the hot cells. The box moves smoothly toward each new result.
  static void Motion(Bitmap bmp) {
    int nw = Math.Max(1, bmp.Width / CELL), nh = Math.Max(1, bmp.Height / CELL);
    if (nw != gw || nh != gh || heat == null) { gw = nw; gh = nh; heat = new float[gw * gh]; prev = null; bx = -1; }
    byte[] cur = new byte[gw * gh];
    using (Bitmap s = new Bitmap(gw, gh, PixelFormat.Format32bppArgb)) {
      using (Graphics g = Graphics.FromImage(s)) { g.InterpolationMode = InterpolationMode.Bilinear; g.DrawImage(bmp, 0, 0, gw, gh); }
      BitmapData d = s.LockBits(new Rectangle(0, 0, gw, gh), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      byte[] px = new byte[d.Stride * gh]; Marshal.Copy(d.Scan0, px, 0, px.Length); s.UnlockBits(d);
      for (int y = 0; y < gh; y++) for (int x = 0; x < gw; x++) { int i = y * d.Stride + x * 4; cur[y * gw + x] = (byte)((px[i] + px[i + 1] * 2 + px[i + 2]) / 4); }
    }
    if (prev != null) for (int i = 0; i < cur.Length; i++) heat[i] = heat[i] * 0.92f + (Math.Abs(cur[i] - prev[i]) > 10 ? 1f : 0f);
    prev = cur;
    // hot cells that have hot neighbours (ignores a lone blinking cursor or spinner)
    int x0 = gw, y0 = gh, x1 = -1, y1 = -1, n = 0;
    for (int y = 1; y < gh - 1; y++) for (int x = 1; x < gw - 1; x++) {
      if (heat[y * gw + x] < 1.5f) continue;
      int nb = 0; for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) if ((dx != 0 || dy != 0) && heat[(y + dy) * gw + x + dx] >= 1.5f) nb++;
      if (nb < 3) continue;
      n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    if (n < 12) return;                       // not enough motion: keep the last box
    float nx = x0 * CELL, ny = y0 * CELL, nw2 = (x1 - x0 + 1) * CELL, nh2 = (y1 - y0 + 1) * CELL;
    if (bx < 0) { bx = nx; by = ny; bw = nw2; bh = nh2; }
    else { bx += (nx - bx) * 0.25f; by += (ny - by) * 0.25f; bw += (nw2 - bw) * 0.25f; bh += (nh2 - bh) * 0.25f; }
  }
}
`;

const script = (part: string) => String.raw`
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
${CS}
'@
$part = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(part, 'utf8').toString('base64')}'))
$h = [IntPtr]::Zero; $n = 0
while ($true) {
  if ($n % 20 -eq 0) { $h = [ThingyVid]::Find($part) }
  $f = ''; try { $f = [ThingyVid]::Frame($h) } catch { [Console]::Error.WriteLine("frame: $_") }
  if ($f) { [Console]::Out.WriteLine('F' + $f) } elseif ($n % 20 -eq 0) { [Console]::Out.WriteLine('N' + [int]($h -ne [IntPtr]::Zero)) }
  [Console]::Out.Flush(); $n++; Start-Sleep -Milliseconds 150
}
`;

let proc: ChildProcess | null = null, forTitle = '';

// Start (or keep) the mirror for this video title. onFrame gets a data URL, or null when no video shows.
export function startVideo(title: string, onFrame: (url: string | null) => void) {
  if (process.platform !== 'win32') return;   // Windows only for now
  // Chrome's window title is the active tab's title, which starts with the video title.
  const part = title.replace(/\s+/g, ' ').trim().slice(0, 28);
  if (!part) return stopVideo();
  if (proc && part === forTitle) return;
  stopVideo(); forTitle = part;
  proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script(part), 'utf16le').toString('base64')], { windowsHide: true });
  console.log(`[video] mirror on for "${part}"`);
  let buf = '', said = '';
  proc.stdout?.on('data', (d: Buffer) => {
    buf += d.toString('utf8'); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (line[0] === 'F') { onFrame('data:image/jpeg;base64,' + line.slice(1)); if (said !== 'F') { said = 'F'; console.log('[video] sending frames'); } }
      else if (line[0] === 'N') { onFrame(null); const why = line[1] === '1' ? 'window found, waiting for the video to move' : 'no browser window with that title (is the video tab in front in its window?)'; if (said !== why) { said = why; console.log('[video] ' + why); } }
    }
  });
  proc.stderr?.on('data', (d: Buffer) => { const t = d.toString().trim(); if (t && !t.startsWith('#< CLIXML') && !t.startsWith('<Objs')) console.error('[video]', t); });
  const me = proc; proc.on('exit', () => { if (proc === me) { proc = null; forTitle = ''; } });
}

export function stopVideo() {
  if (proc) { console.log('[video] mirror off'); proc.kill(); }
  proc = null; forTitle = '';
}
