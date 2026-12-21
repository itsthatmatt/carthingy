// App and alert-source tables shared by the scene and the UI.
export const APPS: Record<string, any> = {
  vscode:   { name: 'VS CODE',  verb: 'CODING',   prop: 'laptop',  color: '#3fb950', mood: 'focus' },
  claude:   { name: 'CLAUDE',   verb: 'THINKING', prop: 'laptop',  color: '#d97757', mood: 'thinking' },
  youtube:  { name: 'YOUTUBE',  verb: 'WATCHING', prop: 'monitor', color: '#ff0000', mood: 'happy' },
  gmail:    { name: 'GMAIL',    verb: 'READING MAIL', prop: 'monitor', color: '#ea4335', mood: 'curious' },
  chrome:   { name: 'CHROME',   verb: 'BROWSING', prop: 'monitor', color: '#4c8bf5', mood: 'curious' },
  ytmusic:  { name: 'YT MUSIC', verb: 'VIBING',   prop: 'record',  color: '#ff0033', mood: 'music' },
  premiere: { name: 'PREMIERE', verb: 'EDITING',  prop: 'reel',    color: '#9999ff', mood: 'focus' },
  game:     { name: 'STEAM',    verb: 'GAMING',   prop: 'pad',     color: '#c084fc', mood: 'happy' },
  chatgpt:  { name: 'CHATGPT',  verb: 'CHATTING', prop: 'laptop',  color: '#10a37f', mood: 'thinking' },
  codex:    { name: 'CODEX',    verb: 'WORKING',  prop: 'laptop',  color: '#10a37f', mood: 'thinking' },
  other:    { name: 'PC',       verb: 'WORKING',  prop: 'monitor', color: '#8b8b9a', mood: 'normal' },
  idle:     { name: 'DESKTOP',  verb: 'IDLE',     prop: 'mug',     color: '#8b8b9a', mood: 'sleep' },
};
export const ALERT_SRC: Record<string, any> = {
  claude:  { name: 'Claude',        color: '#d97757', letter: 'C', samples: [['Reply ready', 'Your refactor plan is done.'], ['Task finished', 'Tests pass. 3 files changed.']] },
  chatgpt: { name: 'ChatGPT',       color: '#10a37f', letter: 'G', samples: [['Response ready', 'Here is the summary you asked for.']] },
  ytmusic: { name: 'YouTube Music', color: '#ff0033', letter: '▶', samples: [['Now playing', 'Night Drive · Pixel Waves'], ['New release', 'An artist you follow posted an album.']] },
  codex:   { name: 'Codex',         color: '#10a37f', letter: 'X', samples: [['Task done', 'Codex finished.']] },
  web:     { name: 'Chrome',        color: '#4c8bf5', letter: 'W', samples: [['Web', 'Notification']] },
  gmail:   { name: 'Gmail',         color: '#ea4335', letter: 'M', samples: [['Alex Kim', 'Re: Friday plans: sounds good to me'], ['GitHub', '[thingy] New issue opened']] },
};


// What Thingy shows when an app comes to the front. tab = the tab it switches to;
// card = the info card on the Home tab; filter = only alerts from this source.
export const CONTEXT: Record<string, { tab: 'home' | 'focus' | 'alerts' | 'music'; card?: 'ai' | 'work' | 'time'; filter?: string }> = {
  ytmusic:  { tab: 'music' },
  gmail:    { tab: 'alerts', filter: 'gmail' },
  claude:   { tab: 'home', card: 'ai' },
  chatgpt:  { tab: 'home', card: 'ai' },
  codex:    { tab: 'home', card: 'ai' },
  vscode:   { tab: 'home', card: 'work' },
  premiere: { tab: 'home', card: 'work' },
  chrome:   { tab: 'home', card: 'time' },
  youtube:  { tab: 'home', card: 'time' },
  game:     { tab: 'home', card: 'time' },
};
