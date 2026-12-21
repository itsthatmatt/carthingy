// Synced lyrics from LRCLIB (free, no key): https://lrclib.net
// The PC part looks them up when the song changes and sends [time in ms, line] pairs to the device.

export type Lyrics = { key: string; lines: [number, string][]; trackLen: number };

// YouTube titles are messy: "Rick Astley - Never Gonna Give You Up (Official Video) [4K]"
export function cleanSong(title: string, artist: string): { track: string; artist: string } {
  let t = title.replace(/\s*[([][^)\]]*(official|video|audio|lyric|lyrics|visualizer|remaster|hd|4k|mv|live)[^)\]]*[)\]]/gi, '').trim();
  let a = artist.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  const dash = t.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (dash) { a = dash[1].trim(); t = dash[2].trim(); }
  t = t.replace(/\s*(ft\.|feat\.).*$/i, '').trim();
  return { track: t, artist: a };
}

function parseLrc(lrc: string): [number, string][] {
  const out: [number, string][] = [];
  for (const line of lrc.split(/\r?\n/)) {
    const m = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    if (m) out.push([Math.round((+m[1] * 60 + +m[2]) * 1000), m[3].trim()]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

const cache = new Map<string, Lyrics | null>();
const UA = { 'User-Agent': 'Thingy desk companion (DeskThing app)' };

export async function findLyrics(title: string, artist: string, album: string, lenMs: number): Promise<Lyrics | null> {
  const s = cleanSong(title, artist), key = `${s.artist}|${s.track}`.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  let res: Lyrics | null = null;
  try {
    const q = new URLSearchParams({ track_name: s.track, artist_name: s.artist });
    if (album) q.set('album_name', album);
    if (lenMs > 0) q.set('duration', String(Math.round(lenMs / 1000)));
    let r = await fetch(`https://lrclib.net/api/get?${q}`, { headers: UA });
    let j: any = r.ok ? await r.json() : null;
    if (!j?.syncedLyrics) {                                     // not an exact match: search, and take the closest length
      r = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ q: `${s.artist} ${s.track}` })}`, { headers: UA });
      const list: any[] = (r.ok ? await r.json() : []).filter((x: any) => x.syncedLyrics);
      const want = lenMs / 1000;
      list.sort((a, b) => Math.abs((a.duration || 0) - want) - Math.abs((b.duration || 0) - want));
      j = list[0] || null;
    }
    if (!j?.syncedLyrics) {                                     // last try: search by fields, artist must match
      const r2 = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: s.track, artist_name: s.artist })}`, { headers: UA });
      const list: any[] = (r2.ok ? await r2.json() : []).filter((x: any) => x.syncedLyrics);
      const want = lenMs / 1000;
      list.sort((a, b) => Math.abs((a.duration || 0) - want) - Math.abs((b.duration || 0) - want));
      j = list[0] || null;
    }
    if (j?.syncedLyrics) res = { key, lines: parseLrc(j.syncedLyrics), trackLen: Math.round((j.duration || 0) * 1000) };
  } catch (e) { console.error('[lyrics]', e); }
  cache.set(key, res);
  return res;
}
