// The solids of levels 200 to 300, and which level gets which. Every shape comes in four sizes:
// 0 and 1 for everyday levels, 2 for hard ones and 3 for super hard ones.
import things from './things.js';
import buildings from './buildings.js';
import forms from './forms.js';

export const FIRST = 200, LAST = 300;
export const BIG = { ...things, ...buildings, ...forms };

// One thing, one building, one abstract form, and round again.
const lists = [things, buildings, forms].map(Object.keys), names = [];
for (let i = 0; i < 17; i++) for (const l of lists) if (l[i]) names.push(l[i]);
const HARD = ['trophy', 'crown', 'pinwheel', 'robot', 'links', 'aqueduct', 'house', 'boat', 'glyph', 'pagoda'];
const SUPER = ['mushroom', 'heart', 'chair', 'temple', 'jack', 'dog', 'checker', 'oilrig', 'castle', 'tunnels', 'fortress'];

export function big(n) {
  const at = n - FIRST;
  if (at % 10 === 0) return { shape: SUPER[at / 10], step: 3 };
  if (at % 5 === 0) return { shape: HARD[(at - 5) / 10], step: 2 };
  const k = at - 1 - Math.floor(at / 5); // counts everyday levels only
  return { shape: names[k % names.length], step: Math.floor(k / names.length) };
}
