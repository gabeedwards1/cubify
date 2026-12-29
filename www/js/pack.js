// Writes a level's arrows as a short piece of text and reads them back.
// Each arrow is its length (30 higher when it has two heads), its first cell, then the
// direction of every step, two to a letter.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = Object.fromEntries([...LETTERS].map((c, i) => [c, i]));
const LEAST = 5;

export function pack(arrows) {
  let text = '';
  for (const { links, both } of arrows) {
    const steps = links.slice(0, -1).map(l => l.to), first = links[0].cell;
    text += LETTERS[links.length - LEAST + (both ? 30 : 0)] + LETTERS[first >> 6] + LETTERS[first & 63];
    for (let i = 0; i < steps.length; i += 2) text += LETTERS[steps[i] * 6 + (steps[i + 1] ?? 0)];
  }
  return text;
}
export function unpack(text, board) {
  const arrows = [];
  for (let at = 0; at < text.length;) {
    const kind = VALUE[text[at]], count = kind % 30 + LEAST, both = kind >= 30;
    let cell = VALUE[text[at + 1]] * 64 + VALUE[text[at + 2]], from = null;
    at += 3;
    const links = [];
    for (let i = 0; i < count; i++) {
      const pair = VALUE[text[at + (i >> 1)]];
      const to = i === count - 1 ? from : i % 2 ? pair % 6 : Math.floor(pair / 6);
      links.push({ cell, from: from ?? to, to });
      if (i < count - 1) ({ cell, dir: from } = board.steps[cell][to]);
    }
    at += count >> 1;
    arrows.push({ links, both });
  }
  return arrows;
}
