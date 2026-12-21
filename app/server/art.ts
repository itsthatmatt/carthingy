// Art for the wall: famous paintings and early pop culture that is free to use
// (public domain in the US). The PC part gets a small copy from Wikimedia Commons
// and keeps it in ~/.thingy/art, so each picture is downloaded only once.
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export type Art = { id: string; title: string; who: string; year: string; kind: 'painting' | 'pop'; data?: string };
type Item = Art & { file?: string; q?: string };

// `file` = exact Commons file name; `q` = search, used when there is no file name or it fails.
const LIST: Item[] = [
  { id: 'starry', title: 'The Starry Night', who: 'Vincent van Gogh', year: '1889', kind: 'painting', file: 'Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg' },
  { id: 'wave', title: 'The Great Wave off Kanagawa', who: 'Hokusai', year: 'c. 1831', kind: 'painting', file: 'Tsunami_by_hokusai_19th_century.jpg' },
  { id: 'mona', title: 'Mona Lisa', who: 'Leonardo da Vinci', year: 'c. 1503', kind: 'painting', file: 'Mona_Lisa,_by_Leonardo_da_Vinci,_from_C2RMF_retouched.jpg' },
  { id: 'pearl', title: 'Girl with a Pearl Earring', who: 'Johannes Vermeer', year: 'c. 1665', kind: 'painting', file: '1665_Girl_with_a_Pearl_Earring.jpg' },
  { id: 'scream', title: 'The Scream', who: 'Edvard Munch', year: '1893', kind: 'painting', file: 'Edvard_Munch,_1893,_The_Scream,_oil,_tempera_and_pastel_on_cardboard,_91_x_73_cm,_National_Gallery_of_Norway.jpg' },
  { id: 'wanderer', title: 'Wanderer above the Sea of Fog', who: 'Caspar David Friedrich', year: '1818', kind: 'painting', file: 'Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg' },
  { id: 'gothic', title: 'American Gothic', who: 'Grant Wood', year: '1930', kind: 'painting', file: 'Grant_Wood_-_American_Gothic_-_Google_Art_Project.jpg' },
  { id: 'kiss', title: 'The Kiss', who: 'Gustav Klimt', year: '1908', kind: 'painting', file: 'The_Kiss_-_Gustav_Klimt_-_Google_Cultural_Institute.jpg' },
  { id: 'lilies', title: 'Water Lilies', who: 'Claude Monet', year: '1906', kind: 'painting', file: 'Claude_Monet_-_Water_Lilies_-_1906,_Ryerson.jpg' },
  { id: 'sunflowers', title: 'Sunflowers', who: 'Vincent van Gogh', year: '1888', kind: 'painting', file: 'Vincent_Willem_van_Gogh_127.jpg' },
  { id: 'venus', title: 'The Birth of Venus', who: 'Sandro Botticelli', year: 'c. 1485', kind: 'painting', file: 'Sandro_Botticelli_-_La_nascita_di_Venere_-_Google_Art_Project_-_edited.jpg' },
  { id: 'jatte', title: 'A Sunday on La Grande Jatte', who: 'Georges Seurat', year: '1884', kind: 'painting', file: 'A_Sunday_on_La_Grande_Jatte,_Georges_Seurat,_1884.jpg' },
  { id: 'fuji', title: 'Red Fuji', who: 'Hokusai', year: 'c. 1831', kind: 'painting', q: 'Hokusai Fine Wind Clear Morning Red Fuji' },
  { id: 'cafe', title: 'Café Terrace at Night', who: 'Vincent van Gogh', year: '1888', kind: 'painting', q: 'Van Gogh Cafe Terrace at Night Kröller-Müller' },
  { id: 'nightwatch', title: 'The Night Watch', who: 'Rembrandt', year: '1642', kind: 'painting', q: 'The Night Watch Rembrandt Rijksmuseum' },
  { id: 'earthrise', title: 'Earthrise', who: 'NASA, Apollo 8', year: '1968', kind: 'pop', file: 'NASA-Apollo8-Dec24-Earthrise.jpg' },
  { id: 'marble', title: 'The Blue Marble', who: 'NASA, Apollo 17', year: '1972', kind: 'pop', file: 'The_Earth_seen_from_Apollo_17.jpg' },
  { id: 'pillars', title: 'Pillars of Creation', who: 'NASA, Hubble', year: '2014', kind: 'pop', q: 'Pillars of Creation Hubble WFC3 2014' },
  { id: 'rosie', title: 'We Can Do It!', who: 'J. Howard Miller', year: '1943', kind: 'pop', file: 'We_Can_Do_It!.jpg' },
  { id: 'unclesam', title: 'I Want You', who: 'James Montgomery Flagg', year: '1917', kind: 'pop', file: 'J. M. Flagg, I Want You for U.S. Army poster (1917).jpg', q: 'I Want You for U.S. Army Flagg' },
  { id: 'moon', title: 'A Trip to the Moon', who: 'Georges Méliès', year: '1902', kind: 'pop', q: 'Le Voyage dans la Lune Méliès rocket in the eye of the moon' },
  { id: 'chatnoir', title: 'Tournée du Chat Noir', who: 'Théophile Steinlen', year: '1896', kind: 'pop', q: 'Tournée du Chat Noir Steinlen poster' },
  { id: 'nemo', title: 'Little Nemo in Slumberland', who: 'Winsor McCay', year: '1905', kind: 'pop', q: 'Little Nemo in Slumberland Winsor McCay' },
  { id: 'gertie', title: 'Gertie the Dinosaur', who: 'Winsor McCay', year: '1914', kind: 'pop', q: 'Gertie the Dinosaur McCay' },
  { id: 'steamboat', title: 'Steamboat Willie', who: 'Walt Disney Studio', year: '1928', kind: 'pop', q: 'Steamboat Willie 1928' },
  { id: 'felix', title: 'Felix the Cat', who: 'Otto Messmer', year: '1920s', kind: 'pop', q: 'Felix the Cat 1920s cartoon' },
  { id: 'wpa', title: 'See America', who: 'WPA Federal Art Project', year: '1930s', kind: 'pop', q: 'See America WPA poster Federal Art Project' },
];

const UA = { 'User-Agent': 'Thingy/0.11 (DeskThing desk companion; art for the wall)' };
const DIR = path.join(os.homedir(), '.thingy', 'art');

async function api(params: Record<string, string>) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ ...params, format: 'json', formatversion: '2' });
  const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  return r.json() as Promise<any>;
}

// Small copy (160 px wide) of a Commons picture: by exact file name, else by search.
async function thumbUrl(it: Item): Promise<string | null> {
  const ii = { prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: '160' };
  if (it.file) {
    const j = await api({ action: 'query', titles: 'File:' + it.file, ...ii });
    const p = j?.query?.pages?.[0];
    const u = p?.imageinfo?.[0]?.thumburl;
    if (u) return u;
  }
  if (it.q) {
    const j = await api({ action: 'query', generator: 'search', gsrsearch: it.q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '3', ...ii });
    const pages = (j?.query?.pages || []).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0));
    for (const p of pages) { const i = p?.imageinfo?.[0]; if (i?.thumburl && /jpeg|png/.test(i.mime || '')) return i.thumburl; }
  }
  return null;
}

async function load(it: Item): Promise<Art | null> {
  const file = path.join(DIR, it.id + '.json');
  try { const a = JSON.parse(await fs.readFile(file, 'utf8')); if (a?.data) return a; } catch { /* not cached yet */ }
  const u = await thumbUrl(it);
  if (!u) { console.log(`[art] not found on Wikimedia Commons: ${it.title}`); return null; }
  const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`image ${r.status}`);
  const type = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
  const buf = Buffer.from(await r.arrayBuffer());
  const { file: _f, q: _q, ...meta } = it;
  const a: Art = { ...meta, data: `data:${type};base64,${buf.toString('base64')}` };
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(a));
  console.log(`[art] saved ${it.title} (${Math.round(buf.length / 1024)} KB)`);
  return a;
}

// A shuffled order, so the same pictures do not repeat until all have been shown.
let order: Item[] = [];
let current: Art | null = null;
export const currentArt = () => current;

export async function nextArt(): Promise<Art | null> {
  for (let tries = 0; tries < 6; tries++) {
    if (!order.length) order = [...LIST].sort(() => Math.random() - 0.5);
    const it = order.shift()!;
    try { const a = await load(it); if (a) { current = a; return a; } }
    catch (e: any) { console.log(`[art] ${it.title} failed: ${e?.message || e}`); }
  }
  return null;
}
