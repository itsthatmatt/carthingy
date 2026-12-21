// Thingy reads the song title and picks a "vibe": small effects around the avatar and one line in the thought bubble.
// The first group with a word in the title wins. Words match whole words, and also plurals and -ing / -ed / -s forms.
export type Vibe = { kind: string; move: '' | 'shake' | 'sway'; say: string };
const GROUPS: [string, Vibe['move'], string, string[]][] = [
  ['spooky', 'shake', 'Bones? I am all plastic. Still scary.', ['bone', 'skeleton', 'skull', 'ghost', 'zombie', 'monster', 'haunt', 'grave', 'spooky', 'halloween', 'thriller', 'creep', 'witch', 'vampire', 'dead']],
  ['fire', '', 'This song is hot. Keep it away from my battery.', ['fire', 'flame', 'burn', 'blaze', 'inferno', 'hot', 'heat', 'lava', 'hell']],
  ['snow', 'shake', 'Brrr. My screen is cold.', ['snow', 'ice', 'frozen', 'freeze', 'cold', 'winter', 'christmas', 'xmas', 'frost', 'blizzard']],
  ['rain', '', 'Rain in a song is fine. Rain on me is not.', ['rain', 'storm', 'thunder', 'lightning', 'tear', 'cry', 'flood']],
  ['love', 'sway', 'A love song. Do not look at me.', ['love', 'heart', 'kiss', 'crush', 'lover', 'valentine', 'darling', 'romance']],
  ['money', '', 'I work for free. This song does not.', ['money', 'cash', 'gold', 'rich', 'dollar', 'diamond', 'bank', 'million', 'billion']],
  ['space', '', 'Next stop: the moon.', ['star', 'space', 'moon', 'galaxy', 'rocket', 'planet', 'mars', 'cosmic', 'night', 'midnight', 'sky', 'alien']],
  ['sun', 'sway', 'Sun is out. Screen brightness: maximum.', ['sun', 'sunshine', 'summer', 'beach', 'shine', 'sunny', 'holiday', 'island']],
  ['dance', 'sway', 'I can not stop my boots.', ['dance', 'party', 'boogie', 'disco', 'groove', 'jump', 'bounce', 'funk', 'twist']],
  ['shake', 'shake', 'Shake it? I can do that.', ['shake', 'shiver', 'tremble', 'quake', 'rattle', 'earthquake', 'thunderstruck']],
];
const cache: { [t: string]: Vibe | null } = {};
export function vibeOf(title: string | null | undefined): Vibe | null {
  if (!title) return null;
  if (title in cache) return cache[title];
  const words = title.toLowerCase().replace(/\(official[^)]*\)|\[official[^\]]*\]/g, ' ').split(/[^a-z]+/).filter(Boolean);
  const has = (k: string) => words.some(w => w === k || w === k + 's' || w === k + 'es' || w === k + 'ing' || w === k + 'ed' || w === k + 'y' || (k.endsWith('e') && (w === k + 'd' || w === k.slice(0, -1) + 'ing')));
  let out: Vibe | null = null;
  // "shake" + another group (for example "Bones Shake"): the other group sets the effect, and the bot shakes too
  const shake = GROUPS[GROUPS.length - 1][3].some(has);
  for (const [kind, move, say, keys] of GROUPS) if (keys.some(has)) { out = { kind, move: shake ? 'shake' : move, say }; break; }
  return (cache[title] = out);
}
