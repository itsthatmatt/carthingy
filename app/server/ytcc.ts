// Lyrics timed to the video itself, from the video's YouTube captions (CC).
// - A caption track someone wrote (not auto-made): used as the lyrics, exactly in time with the video.
// - Only auto-made captions: their words are often wrong, but their timing is right. We use them to line up
//   the LRCLIB lyrics with the video (find where the first lines are sung).
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'CONSENT=YES+1' };

// Text of a JSON value that starts at `from` (an opening [ or {), with brackets inside strings ignored.
function jsonAt(txt: string, from: number): string | null {
  const open = txt[from], close = open === '[' ? ']' : '}'; let depth = 0, str = false;
  for (let i = from; i < txt.length && i < from + 400000; i++) {
    const ch = txt[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true; else if (ch === open) depth++; else if (ch === close && --depth === 0) return txt.slice(from, i + 1);
  }
  return null;
}
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// What the last search picked (for the log and the self test).
export let searchNote = '';
export async function findVideoId(title: string, channel: string): Promise<string | null> {
  const q = `${title} ${channel.replace(/VEVO$/i, '')}`.trim();
  const html = await (await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { headers: UA })).text();
  // Every result: its id and its title. Take the one with the same title as the video that plays; else the first.
  const found: [string, string][] = [];
  for (let i = html.indexOf('"videoRenderer"'); i >= 0 && found.length < 12; i = html.indexOf('"videoRenderer"', i + 1)) {
    const part = html.slice(i, i + 6000), id = part.match(/"videoId":"([\w-]{11})"/), t = part.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/);
    let name = ''; try { name = t ? JSON.parse('"' + t[1] + '"') : ''; } catch { name = t ? t[1] : ''; }
    if (id) found.push([id[1], name]);
  }
  if (!found.length) { const m = html.match(/"videoId":"([\w-]{11})"/); searchNote = m ? 'first id on the page' : 'no result'; return m ? m[1] : null; }
  const want = norm(title), same = found.find(f => norm(f[1]) === want) || found.find(f => norm(f[1]).includes(want) || (want.includes(norm(f[1])) && f[1].length > 8));
  const pick = same || found[0];
  searchNote = `${same ? 'same title' : 'first result, title differs'}: "${pick[1]}"`;
  return pick[0];
}

type Cue = [number, string];
// Why the last captions() call gave nothing (for the log and the self test).
export let captionNote = '';

function parseJson3(txt: string): Cue[] {
  const j = JSON.parse(txt), cues: Cue[] = [];
  for (const e of j.events || []) {
    const t = (e.segs || []).map((s: any) => s.utf8 || '').join('').replace(/[♪♫]/g, '').replace(/\s+/g, ' ').trim();
    if (t && !/^\[.*\]$/.test(t)) cues.push([e.tStartMs || 0, t]);
  }
  return cues;
}
// YouTube's player API, asked the way its own apps ask. Caption links from the watch page need a browser
// token now (the download comes back empty), so the apps are asked first. Which app YouTube accepts changes
// over time, so several are tried, and the first one whose captions really download is used.
const CLIENTS: [string, string, any, string][] = [
  ['ANDROID_VR', '28', { clientName: 'ANDROID_VR', clientVersion: '1.60.19', deviceMake: 'Oculus', deviceModel: 'Quest 3', androidSdkVersion: 32, osName: 'Android', osVersion: '12L' }, 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip'],
  ['TVHTML5', '7', { clientName: 'TVHTML5', clientVersion: '7.20250312.16.00' }, 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version'],
  ['MWEB', '2', { clientName: 'MWEB', clientVersion: '2.20250311.03.00' }, 'Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'],
  ['IOS', '5', { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' }, 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'],
  ['ANDROID', '3', { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 30, osName: 'Android', osVersion: '11' }, 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip'],
  ['TVHTML5_SIMPLY_EMBEDDED_PLAYER', '85', { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0' }, UA['User-Agent']],
  ['WEB_EMBEDDED_PLAYER', '56', { clientName: 'WEB_EMBEDDED_PLAYER', clientVersion: '1.20250310.01.00' }, UA['User-Agent']],
];
async function apiTracks(videoId: string, [name, id, client, ua]: [string, string, any, string]): Promise<{ tracks: any[]; why: string }> {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua, 'X-YouTube-Client-Name': id, 'X-YouTube-Client-Version': client.clientVersion, Origin: 'https://www.youtube.com' },
      body: JSON.stringify({ videoId, contentCheckOk: true, racyCheckOk: true, context: { client: { ...client, hl: 'en', gl: 'US' }, thirdParty: { embedUrl: 'https://www.youtube.com/' } } }),
    });
    const j: any = r.ok ? await r.json() : null;
    const t = j?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    return { tracks: t, why: t.length ? '' : r.ok ? (j?.playabilityStatus?.status === 'OK' ? 'no list' : (j?.playabilityStatus?.status || 'no list')) : 'HTTP ' + r.status };
  } catch (e: any) { return { tracks: [], why: String(e?.message || e).slice(0, 30) }; }
}
async function pageTracks(videoId: string): Promise<{ tracks: any[]; why: string }> {
  try {
    const html = await (await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, { headers: UA })).text();
    const at = html.indexOf('"captionTracks":['), raw = at >= 0 ? jsonAt(html, at + 16) : null;
    const t = raw ? JSON.parse(raw) : [];
    return { tracks: t, why: t.length ? '' : at < 0 ? (/"playabilityStatus":\{"status":"OK"/.test(html) ? 'no list' : 'blocked') : 'list not readable' };
  } catch (e: any) { return { tracks: [], why: String(e?.message || e).slice(0, 30) }; }
}
// Download one list of tracks. English tracks that a person wrote come first, auto-made ones last.
async function download(tracks: any[], ua: string): Promise<{ kind: 'manual' | 'asr'; cues: Cue[] } | string> {
  const en = (t: any) => String(t.languageCode || '').startsWith('en');
  const order = [tracks.find(t => en(t) && t.kind !== 'asr'), tracks.find(t => t.kind !== 'asr'), tracks.find(t => en(t)), tracks[0]].filter((t, i, a) => t?.baseUrl && a.indexOf(t) === i);
  let why = 'no link';
  for (const pick of order) {
    const base = String(pick.baseUrl).replace(/\\u0026/g, '&').replace(/&fmt=[^&]*/g, '');
    try {
      const r = await fetch(base + '&fmt=json3', { headers: { ...UA, 'User-Agent': ua } });
      const txt = r.ok ? await r.text() : '';
      if (!txt) { why = `empty download (HTTP ${r.status})`; continue; }
      const cues = parseJson3(txt);
      if (cues.length) return { kind: pick.kind === 'asr' ? 'asr' : 'manual', cues };
      why = 'empty track';
    } catch (e: any) { why = String(e?.message || e).slice(0, 30); }
  }
  return why;
}
// Which source gave the captions the last time: it is tried first the next time.
let lastGood = '';
export let captionFrom = '';
export async function captions(videoId: string): Promise<{ kind: 'manual' | 'asr'; cues: Cue[] } | null> {
  captionNote = ''; captionFrom = ''; let note = '', anyList = false;
  const sources: [string, () => Promise<{ tracks: any[]; why: string }>, string][] = CLIENTS.map(cl => [cl[0], () => apiTracks(videoId, cl), cl[3]] as [string, () => Promise<{ tracks: any[]; why: string }>, string]);
  sources.push(['page', () => pageTracks(videoId), UA['User-Agent']]);
  sources.sort((a, b) => (b[0] === lastGood ? 1 : 0) - (a[0] === lastGood ? 1 : 0));
  for (const [name, get, ua] of sources) {
    const { tracks, why } = await get();
    if (!tracks.length) { note += `${name}: ${why}; `; continue; }
    anyList = true;
    const got = await download(tracks, ua);
    if (typeof got !== 'string') { lastGood = name; captionFrom = name; return got; }
    note += `${name}: ${got}; `;
  }
  captionNote = (anyList ? 'YouTube has captions but refused the download (' : 'no caption list (') + note.trim() + ')';
  return null;
}

// Line up LRCLIB lines with the video line by line. A music video can add a skit or a longer break in
// the middle, so one shift for the whole song is not enough. Each line is matched to the caption that
// shares the most words with it, moving forward through the video; lines with no match take the shift
// of the line before them.
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
export function alignLines(lines: Cue[], cues: Cue[]): { lines: Cue[]; first: number } | null {
  const cw = cues.map(([t, x]) => [t, new Set(words(x))] as [number, Set<string>]);
  const shift: (number | null)[] = lines.map(() => null);
  let lastT = -1, found = 0;
  lines.forEach(([lt, text], i) => {
    const lw = words(text); if (new Set(lw).size < 2) return;
    const lo = lastT < 0 ? lt - 5000 : lastT - 1500, hi = lastT < 0 ? lt + 90000 : lastT + 45000;
    let best = 0, bt = -1;
    for (const [ct, set] of cw) {
      if (ct < lo) continue; if (ct > hi) break;
      const hit = lw.filter(w => set.has(w)).length;
      if (hit > best) { best = hit; bt = ct; }
    }
    if (best >= 2 && bt >= 0) { shift[i] = bt - lt; lastT = bt; found++; }
  });
  if (found < 3) return null;
  // fill the gaps: before the first match use the first shift, after that the last known shift
  let cur = shift.find(x => x !== null) as number;
  const out: Cue[] = lines.map(([t, x], i) => { if (shift[i] !== null) cur = shift[i] as number; return [t + cur, x]; });
  // never let a line start before the one above it
  for (let i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][0]) out[i][0] = out[i - 1][0] + 200;
  return { lines: out, first: shift.find(x => x !== null) as number };
}
