// Achievements, in the voice of a game announcer who is not impressed. All lines are our own.
// id -> [title, line, reward]. {N} = the owner's name (or HUMAN).
export const ACH: Record<string, [string, string, string]> = {
  hello:   ['YOU NOW HAVE A PERSONAL ASSISTANT', 'Welcome, {N}. This is {B}. It is 12 cm tall and it has no training. Good luck.', 'One (1) small robot'],
  song:    ['FIRST SONG', 'Music found. Your assistant now thinks it is a DJ.', 'Lyrics, if they exist'],
  focus:   ['FIRST FOCUS SESSION', 'You worked for one full session. The Management is as surprised as you are.', 'A short break'],
  alert:   ['FIRST ALERT', 'Somebody wants your attention. Our condolences.', 'One more thing to ignore'],
  mail:    ["YOU'VE GOT MAIL", 'Your assistant read it first. It has no comment.', 'An unread count that is not zero'],
  look:    ['GRAPHICS SNOB', 'You changed the graphics. Nothing was wrong with the graphics.', 'Different pixels'],
  train:   ['RAIL BARON', 'You control a toy train. Power changes people, {N}.', 'A small whistle sound, in your head'],
  room:    ['INTERIOR DESIGNER', 'You moved your assistant to a new room. Nobody asked the assistant.', 'New walls, same robot'],
  costume: ['DRESS CODE', '{B} found a costume box. You did not approve this.', 'Second-hand embarrassment'],
  avatar:  ['NEW FACE', 'You replaced your assistant. The old one saw everything.', 'Guilt'],
  night:   ['NIGHT OWL', 'It is after midnight. Your assistant will not tell anyone.', 'Tired eyes'],
  songs10: ['PLAYLIST GOBLIN', 'Ten songs. Your assistant knows your taste now. It is thinking about it.', 'Ten songs of judgment'],
  focus5:  ['ACTUAL PRODUCTIVITY', 'Five focus sessions. Who are you, and what did you do with {N}?', 'Respect, a small amount'],
  xmas:    ['MERRY CHRISTMAS', 'Somebody likes you enough to give you a robot. Do not waste this.', 'This robot'],
};
export const ACH_ORDER = Object.keys(ACH);
