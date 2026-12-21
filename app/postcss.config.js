// The Car Thing runs Chrome 69. This makes the CSS work there:
// - `inset: a b c d` (Chrome 87+) becomes top / right / bottom / left
// - `:where(x)` (Chrome 88+) becomes plain `x`, else the whole rule is dropped
// - gradient stops with two positions, `red 0 2px` (Chrome 71+), become `red 0, red 2px`.
//   Chrome 69 drops the whole background when it sees one, so bars and buttons lost their fill.
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// Split on a separator at paren depth 0.
function splitTop(str, sep) {
  const out = []; let depth = 0, cur = '';
  for (const ch of str) {
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (depth === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) { if (cur.trim() || sep !== ' ') out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim() || sep !== ' ') out.push(cur);
  return out.map(x => x.trim());
}
const isPos = t => /^(-?[\d.]+(px|%|em|rem|deg|turn)?|calc\(.*\))$/.test(t);
export function fixStops(value) {
  let out = '', i = 0;
  const re = /(repeating-)?(linear|radial)-gradient\(/g; let m;
  while ((m = re.exec(value))) {
    let depth = 1, j = re.lastIndex;
    while (j < value.length && depth) { if (value[j] === '(') depth++; else if (value[j] === ')') depth--; j++; }
    const inner = value.slice(re.lastIndex, j - 1);
    const stops = splitTop(inner, ',').map(stop => {
      const t = splitTop(stop, ' ');
      if (t.length === 3 && isPos(t[1]) && isPos(t[2]) && !isPos(t[0])) return `${t[0]} ${t[1]}, ${t[0]} ${t[2]}`;
      return stop;
    });
    out += value.slice(i, re.lastIndex) + stops.join(', ') + ')'; i = j; re.lastIndex = j;
  }
  return out + value.slice(i);
}

const chrome69 = () => ({
  postcssPlugin: 'chrome69',
  Rule(rule) {
    if (!rule.selector.includes(':where(')) return;
    let sel = rule.selector, prev;
    do { prev = sel; sel = sel.replace(/:where\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '$1'); } while (sel !== prev);
    rule.selector = sel;
  },
  Once(root) {
    root.walkDecls(decl => { if (decl.value.includes('gradient(')) { const v = fixStops(decl.value); if (v !== decl.value) decl.value = v; } });
  },
  Declaration: {
    inset(decl) {
      const v = decl.value.trim().split(/\s+/);
      const [t, r = t, b = t, l = r] = v;
      [['top', t], ['right', r], ['bottom', b], ['left', l]].forEach(([prop, value]) => decl.cloneBefore({ prop, value }));
      decl.remove();
    },
  },
});
chrome69.postcss = true;

export default {
  plugins: [tailwindcss(), chrome69(), autoprefixer({ overrideBrowserslist: ['chrome >= 69'] })],
};
