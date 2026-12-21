// Self test for the Windows parts of Thingy. Run:  npm run selftest
// Play a YouTube video in the browser first (window not minimized), so media, cover and video can be tested.
import { startForeground, stopForeground } from './foreground';
import { startNotifications, stopNotifications } from './notifications';
import { startMedia, stopMedia, Media } from './media';
import { startVideo, stopVideo } from './video';
import { findLyrics } from './lyrics';
import { channelPic } from './ytpic';
import { findVideoId, captions, captionNote, captionFrom, searchNote } from './ytcc';
import { nextArt } from './art';
import { getWeather } from './weather';

const out: string[] = [];
const say = (name: string, ok: boolean | null, info: string) => { const l = `${ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL'}  ${name}: ${info}`; out.push(l); console.log('>>> ' + l); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const short = (e: any) => String(e?.message || e).slice(0, 200);

async function main() {
  // 1. app in front
  let fg: any = null; startForeground(f => { fg = f; }); await wait(4000); stopForeground();
  say('foreground', !!fg, fg ? `${fg.process} -> ${fg.app}` : 'no answer from PowerShell');

  // 2. notifications
  let hist: any[] | null = null; startNotifications(() => {}, h => { hist = h; }); await wait(6000); stopNotifications();
  say('notifications', !!hist, hist ? `${(hist as any[]).length} recent alerts` : 'no history (see errors above)');

  // 3. media + cover
  let m: Media | null = null, cover = false; startMedia(x => { m = x; if (x.art) cover = true; }); await wait(12000); stopMedia();
  const mm = m as Media | null;
  if (!mm || !mm.title) say('media', null, 'nothing is playing on the PC');
  else { say('media', true, `${mm.playing ? 'playing' : 'paused'}: ${mm.title} · ${mm.artist} · ${mm.source} · ${Math.round(mm.pos / 1000)}s of ${Math.round(mm.len / 1000)}s`);
    say('cover from Windows', cover, cover ? 'ok' : 'no cover (see [media] cover lines above)'); }

  // 4. video mirror
  if (mm?.title) { let frames = 0, bytes = 0; startVideo(mm.title, u => { if (u) { frames++; bytes = u.length; } }); await wait(9000); stopVideo();
    say('video mirror', frames > 0, frames ? `${frames} frames in 9 s, about ${Math.round(bytes / 1024)} KB each` : 'no frames (see [video] lines above)'); }
  else say('video mirror', null, 'needs a playing video');

  // 5. internet parts
  const T = mm?.title || 'Rick Astley - Never Gonna Give You Up (Official Video)', A = mm?.artist || 'Rick Astley';
  try { const l = await findLyrics(T, A, mm?.album || '', mm?.len || 213000); say('lyrics (LRCLIB)', l?.lines.length ? true : null, l ? `${l.lines.length} lines` : 'LRCLIB has no timed lyrics for this song'); } catch (e) { say('lyrics (LRCLIB)', false, short(e)); }
  try { const id = await findVideoId(T, A); say('YouTube search', !!id, id ? `${id} (${searchNote})` : 'video not found');
    if (id) { const c = await captions(id); say('YouTube captions', c ? true : /^no caption list.*: no list;/.test(captionNote) ? null : false, c ? `${c.kind}, ${c.cues.length} cues` : /^no caption list.*: no list;/.test(captionNote) ? 'this video has no captions (YouTube answered, the list is empty)' : captionNote); } } catch (e) { say('YouTube search/captions', false, short(e)); }
  // A well-known video with lyrics and captions: shows if the service works when your song has none.
  try { const l = await findLyrics('Rick Astley - Never Gonna Give You Up (Official Video)', 'Rick Astley', '', 213000); say('lyrics, reference song', !!l?.lines.length, l ? `${l.lines.length} lines` : 'none found'); } catch (e) { say('lyrics, reference song', false, short(e)); }
  // npm run selftest -- <video id or link>: test the captions of one video
  const arg = (process.argv[2] || '').match(/([\w-]{11})(?:[&?#]|$)/);
  if (arg) { try { const c = await captions(arg[1]); say(`captions of ${arg[1]}`, !!c, c ? `${c.kind}, ${c.cues.length} lines from ${captionFrom}, first: "${c.cues[0][1]}"` : captionNote); } catch (e) { say(`captions of ${arg[1]}`, false, short(e)); } }
  try { const c = await captions('dQw4w9WgXcQ'); say('captions, reference video', !!c, c ? `${c.kind}, ${c.cues.length} cues from ${captionFrom}` : captionNote); } catch (e) { say('captions, reference video', false, short(e)); }
  try { const p = await channelPic(T, A, 'channel'); say('channel picture', !!p, p ? `${Math.round(p.length / 1024)} KB` : 'not found'); } catch (e) { say('channel picture', false, short(e)); }
  try { const a = await nextArt(); say('wall art (Wikimedia)', !!a?.data, a ? `${a.title} · ${a.who}${a.data ? '' : ' (no image data)'}` : 'nothing'); } catch (e) { say('wall art (Wikimedia)', false, short(e)); }
  try { const w = await getWeather('10001'); say('weather', !!w, w ? `${w.place}: ${w.kind}, ${w.temp}°` : 'no answer'); } catch (e) { say('weather', false, short(e)); }

  console.log('\n===== THINGY SELF TEST =====\n' + out.join('\n') + '\n============================');
  process.exit(0);
}
main();
