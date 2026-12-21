import { pcDate } from './clock';
// Random thoughts for the bubble over the bot's head. Some have a link: a knob press
// (or a tap on the bubble) asks the PC part to open it in the PC's browser.
export type Thought = { text: string; link?: string; kind: string };

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const ytm = (q: string) => `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

const QUOTES: [string, string][] = [
  ['We are all in the gutter, but some of us are looking at the stars.', 'Oscar Wilde'],
  ['Hope is the thing with feathers that perches in the soul.', 'Emily Dickinson'],
  ['Not until we are lost do we begin to understand ourselves.', 'Henry David Thoreau'],
  ['So it goes.', 'Kurt Vonnegut'],
  ["Don't Panic.", 'Douglas Adams'],
  ['All that is gold does not glitter, not all those who wander are lost.', 'J.R.R. Tolkien'],
  ['It was the best of times, it was the worst of times.', 'Charles Dickens'],
  ['To be, or not to be: that is the question.', 'William Shakespeare'],
  ['Call me Ishmael.', 'Herman Melville'],
  ['Tomorrow is another day.', 'Margaret Mitchell'],
  ['It does not do to dwell on dreams and forget to live.', 'J.K. Rowling'],
  ['The report of my death was an exaggeration.', 'Mark Twain'],
  ['Two roads diverged in a wood, and I, I took the one less traveled by.', 'Robert Frost'],
  ['Do I contradict myself? Very well then I contradict myself.', 'Walt Whitman'],
  ['Any sufficiently advanced technology is indistinguishable from magic.', 'Arthur C. Clarke'],
  ['Simplicity is prerequisite for reliability.', 'Edsger W. Dijkstra'],
  ['I have not failed. I have just found 10,000 ways that will not work.', 'attributed to Thomas Edison'],
];

// King James Version (public domain). Used when the PC cannot get the verse of the day.
export const VERSES: [string, string][] = [
  ['For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', 'John 3:16'],
  ['The LORD is my shepherd; I shall not want.', 'Psalm 23:1'],
  ['I can do all things through Christ which strengtheneth me.', 'Philippians 4:13'],
  ['Trust in the LORD with all thine heart; and lean not unto thine own understanding.', 'Proverbs 3:5'],
  ['This is the day which the LORD hath made; we will rejoice and be glad in it.', 'Psalm 118:24'],
  ['Blessed are the peacemakers: for they shall be called the children of God.', 'Matthew 5:9'],
  ['To every thing there is a season, and a time to every purpose under the heaven.', 'Ecclesiastes 3:1'],
  ['A merry heart doeth good like a medicine.', 'Proverbs 17:22'],
];

const SONGS = ['Take On Me a-ha', 'Mr. Blue Sky Electric Light Orchestra', 'September Earth Wind & Fire', 'Africa Toto',
  "Don't Stop Me Now Queen", 'Here Comes the Sun The Beatles', 'Superstition Stevie Wonder', 'Dreams Fleetwood Mac',
  'Hey Ya! OutKast', 'Uptown Funk Mark Ronson Bruno Mars', 'Never Gonna Give You Up Rick Astley', 'Bohemian Rhapsody Queen'];
const VIDEOS: [string, string][] = [
  ['Me at the zoo, the first video on YouTube (2005).', 'me at the zoo'],
  ['Double Rainbow. All the way across the sky.', 'double rainbow all the way'],
  ['Keyboard Cat. Play him off.', 'keyboard cat'],
  ['Charlie bit my finger. A classic.', 'charlie bit my finger'],
  ['The whole history of the world in 20 minutes, by bill wurtz.', 'bill wurtz history of the entire world i guess'],
  ['A man builds a hut in the woods with no tools. Primitive Technology.', 'primitive technology mud hut'],
  ['Evolution of Dance. Six minutes of pure 2006.', 'evolution of dance'],
];
const FUN = [
  'I counted the pixels on my face. 1,512. No, wait...', 'If I had a cat, I would name it Ctrl+Z.', 'Do clouds know they are clouds?',
  'A desk is just a table with a job.', 'I tried to stretch. My joints are screws.', 'Fun fact: octopuses have three hearts.',
  'Fun fact: a group of flamingos is called a flamboyance.', 'Fun fact: bananas are berries. Strawberries are not.',
  'Fun fact: honey found in old Egyptian tombs was still good to eat.', 'What if the moon is just a big night light?',
  'I am 87% sure I left the oven on. I do not have an oven.', 'Beep boop. That is robot for "nice shirt".',
];
const DAYS = ['Sunday. Rest those hands.', 'Monday again. Be brave.', 'Tuesday. The most ordinary day. Make it weird.',
  'Wednesday. Halfway there.', 'Thursday. Almost Friday. That counts.', 'Friday! You made it.', 'Saturday. No meetings. Probably.'];
const APP_LINES: Record<string, string[]> = {
  vscode: ['Have you tried turning it off and on again?', 'It works on my machine. I am the machine.', 'Remember to commit. Small steps.'],
  claude: ['Say hi to Claude for me.', 'Two robots, one desk. Nice.'],
  codex: ['Codex is cooking. Watch the pot.', 'Waiting on Codex? Stretch your legs.'],
  chatgpt: ['Ask it for a joke. Tell me if it is better than mine.'],
  ytmusic: ['This one is a banger.', 'Turn it up. Just a little.'],
  gmail: ['Inbox zero is a myth. Like dragons.'],
};

const hour12 = (d: Date) => d.getHours() % 12 || 12;
const time = (d: Date) => `${hour12(d)}:${String(d.getMinutes()).padStart(2, '0')}`;

export function makeThought(app: string, verse: [string, string] | null, owner = '', verses = true): Thought {
  const d = pcDate(), h = d.getHours();
  const kinds = ['time', 'quote', 'quote', 'verse', 'song', 'video', 'fun', 'fun', 'app'];
  if (owner) kinds.push('hi');
  if (!verses) kinds.splice(kinds.indexOf('verse'), 1);
  const kind = pick(kinds);
  if (kind === 'hi') return { kind: 'fun', text: pick([`You are doing great, ${owner}.`, `Hey ${owner}, drink some water.`, `${owner}, I like this desk.`, `Psst, ${owner}. Stretch your legs.`, `${hour12(d) === 3 ? 'It is 3. Snack time' : 'Good to see you'}, ${owner}.`]) };
  if (kind === 'time') {
    if (h >= 23 || h < 5) return { kind, text: `It's ${time(d)}. Even robots need sleep.` };
    if (h === 12) return { kind, text: "It's noon. Lunch is a feature, not a bug." };
    return { kind, text: pick([
      `It's ${hour12(d)} o'clock. Do you know where your kids are?`,
      `It's ${time(d)}. Have you had any water lately?`,
      `It's ${DAYS[d.getDay()]}`,
      `It's ${time(d)}. Stand up. Sit down. Good job.`,
    ]) };
  }
  if (kind === 'quote') { const [q, who] = pick(QUOTES); return { kind, text: `"${q}" ${who}` }; }
  if (kind === 'verse') {
    const [v, ref] = verse || pick(VERSES);
    return { kind, text: `Verse of the day: "${v}" (${ref}). ${pick(['Means what?', 'What do you think it means?', 'Chew on that.'])}` };
  }
  if (kind === 'song') { const s = pick(SONGS); return { kind, text: `Song for right now: ${s}. Press the knob to play it.`, link: ytm(s) }; }
  if (kind === 'video') { const [t, q] = pick(VIDEOS); return { kind, text: `Classic internet: ${t} Press the knob to watch.`, link: yt(q) }; }
  if (kind === 'app' && APP_LINES[app]) return { kind, text: pick(APP_LINES[app]) };
  return { kind: 'fun', text: pick(FUN) };
}
