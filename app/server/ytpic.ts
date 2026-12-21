// Picture for a YouTube video when Windows gives no cover: the channel's profile picture,
// or else the video thumbnail. Found through the normal YouTube search page (no API key).
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9' };
const cache = new Map<string, string | null>();

async function toDataUrl(url: string): Promise<string | null> {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) return null;
  const type = r.headers.get('content-type') || 'image/jpeg', buf = Buffer.from(await r.arrayBuffer());
  return buf.length < 300000 ? `data:${type};base64,${buf.toString('base64')}` : null;
}

// want = 'channel': the channel picture first. want = 'thumb': the video thumbnail (for songs this is the album cover).
export async function channelPic(title: string, channel: string, want: 'channel' | 'thumb' = 'channel'): Promise<string | null> {
  const key = `${want}|${channel}|${title}`.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  let out: string | null = null;
  try {
    const q = `${title} ${channel.replace(/VEVO$/i, '')}`.trim();
    const html = await (await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { headers: UA })).text();
    const first = html.indexOf('"videoRenderer"'), part = first >= 0 ? html.slice(first, first + 40000) : html;
    const fix = (u: string) => u.replace(/\\u0026/g, '&').replace(/\\\//g, '/');
    if (want === 'channel') {                                    // the avatar of the first result's channel
      const avatars = part.match(/https:(?:\\?\/){2}yt3\.(?:ggpht|googleusercontent)\.com(?:\\?\/)[^"\s]+/g) || [];
      for (const av of avatars.slice(0, 2)) {
        const u = fix(av);
        out = await toDataUrl(u.replace(/=s\d+[^"]*$/, '=s176-c-k-c0x00ffffff-no-rj')) || await toDataUrl(u);
        if (out) break;
      }
    }
    if (!out) {
      const vid = part.match(/"videoId":"([\w-]{11})"/);
      if (vid) for (const size of ['hqdefault', 'mqdefault', 'default']) { out = await toDataUrl(`https://i.ytimg.com/vi/${vid[1]}/${size}.jpg`); if (out) break; }
      if (!vid) console.log('[media] picture: no video in the YouTube search result');
    }
  } catch (e) { console.error('[media] channel picture failed', e); }
  cache.set(key, out);
  return out;
}
