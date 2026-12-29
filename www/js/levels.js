// Original levels, each grown from one number (its seed). Arrows are laid down in reverse:
// each new one must be able to leave past everything already there, so the board can
// always be cleared. tangle.js then makes it hard without losing that. Making a big board
// really hard takes a while, so the first 300 are made ahead of time (test/make-levels.js)
// and kept in ready.js. Later ones are made on the spot.
import { makeBoard, lookAhead, reversed, rng, opposite } from './engine.js';
import { tangle } from './tangle.js';
import { unpack } from './pack.js';
import { READY } from './ready.js';
import { BIG, FIRST, LAST, big } from './shapes/big.js';

const box = (w, h, d, keep = () => true) => {
  const out = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++)
    if (keep(x, y, z)) out.push([x, y, z]);
  return out;
};
const SHAPES = {
  cube: n => box(n, n, n),
  slab: n => box(n + 1, n - 2, n + 1),
  tower: n => box(n - 1, n + 2, n - 1),
  stairs: n => { const k = Math.ceil(n / 3); return box(3 * k, 3 * k, n - 1, (x, y) => Math.floor(x / k) + Math.floor(y / k) < 3); },
  corner: n => { const k = Math.ceil(n / 2); return box(2 * k, 2 * k, 2 * k, (x, y, z) => !(x >= k && y >= k && z >= k)); },
  cross: n => { const k = Math.max(2, Math.round(n / 3)); const mid = v => v >= k && v < 2 * k;
    return box(3 * k, 3 * k, 3 * k, (x, y, z) => mid(x) + mid(y) + mid(z) >= 2); },
  arch: n => { const k = Math.ceil(n / 3); return box(3 * k, n, n - 2, (x, y) => !(x >= k && x < 2 * k && y < n - k)); },
};
// No arrow is shorter than this many cells, in any level.
export const SHORTEST = 5;
const LATER_SHAPES = ['cube', 'slab', 'stairs', 'cube', 'corner', 'tower', 'cube', 'cross', 'arch'];

// What each level asks for.
export function plan(n) {
  const superHard = n % 10 === 0, hard = !superHard && n % 5 === 0;
  const grade = superHard ? 2 : hard ? 1 : 0;
  // Sizes climb quickly to a cube 18 cells wide with about 170 arrows, then vary. Super hard boards are the biggest.
  const climb = [5, 6, 8, 9, 12, 11, 12, 13, 14, 17, 15, 16, 16, 18, 19];
  let size = n <= climb.length ? climb[n - 1] : 15 + ((n * 3) % 4);
  if (n > climb.length && grade) size = grade === 2 ? 22 : 20;
  let shape = 'cube';
  if (n > 15 && !superHard && n % 3 === 1) shape = LATER_SHAPES[Math.floor(n / 3) % LATER_SHAPES.length];
  // From 200 to 300 every level is a big solid of its own kind.
  let step;
  if (n >= FIRST && n <= LAST) {
    ({ shape, step } = big(n));
    size = [22, 24, 26, 28][step];
  }
  return {
    n, size, shape, step, grade,
    stars: n < 10 ? 5 : n < 50 ? 4 : 3,
    count: n === 1 ? 6 : n === 2 ? 14 : Infinity,
    long: n <= 2 ? 7 : n <= 5 ? 9 : grade === 2 ? 10 : Math.min(17, 8 + n),
    wrap: n >= 3,
    both: n < 16 ? 0 : n === 16 ? 0.25 : 0.08,
    slides: n === 22 ? 3 : n > 22 && (grade || n % 4 !== 2) ? [2, 4, 6][grade] : 0,
    dots: n === 28 ? 8 : n > 28 && n % 3 !== 0 ? 5 + grade * 2 : 0,
    turns: n === 34 ? 8 : n > 34 && n % 2 === 0 ? 6 + grade * 2 : 0,
    // What a hard board looks like: how many arrows may be free at the start, how many on
    // average while clearing it, how many arrows in all and the longest one.
    goal: cells => ({
      free: n <= 4 ? 5 : n <= 7 ? 4 : [3, 2, 1][grade],
      width: n <= 4 ? 4 : n <= 7 ? 3 : [2.4, 1.7, 1.3][grade],
      weight: [1, 3, 6][grade],
      count: Math.round(cells / (n <= 4 ? 8 : grade === 2 ? 9 : grade ? 10 : 11)),
      shortest: SHORTEST,
      longest: n <= 4 ? 14 : 34,
    }),
    effort: 60000,
  };
}

// The bare board with its special cells and edges, and no arrows yet.
function lay(p, rand) {
  const pick = a => a[Math.floor(rand() * a.length)];
  const board = makeBoard(p.step === undefined ? SHAPES[p.shape](p.size) : BIG[p.shape](p.step));
  const level = { board, plan: p, slides: new Set(), dots: new Set(), turns: new Map(), arrows: [] };
  const longRuns = board.runs.map((_, i) => i).filter(i => board.runs[i].length > 1);
  while (level.slides.size < p.slides) level.slides.add(pick(longRuns));
  const free = new Set(board.cells.keys());
  const mark = () => { const c = pick([...free]); free.delete(c); return c; };
  for (let i = 0; i < p.dots; i++) level.dots.add(mark());
  for (let i = 0; i < p.turns; i++) {
    const c = mark(), axis = board.cells[c].n >> 1;
    level.turns.set(c, pick([0, 1, 2, 3, 4, 5].filter(d => d >> 1 !== axis)));
  }
  return { level, free };
}

export function grow(p, seed) {
  const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)];
  const { level, free } = lay(p, rand), { board } = level, taken = new Map();

  const tryArrow = () => {
    const cell = pick([...free]), axis = board.cells[cell].n >> 1;
    const to = pick([0, 1, 2, 3, 4, 5].filter(d => d >> 1 !== axis));
    const ahead = lookAhead(level, taken, [{ cell, from: to, to }], true);
    if (ahead.end !== 'exit') return null;
    const avoid = new Set(ahead.path.map(l => l.cell));
    const links = [{ cell, from: to, to }];
    const want = SHORTEST + Math.floor(rand() * Math.max(1, p.long - SHORTEST + 1));
    // Walk backwards from the head, hugging what is already there to pack tightly.
    while (links.length < want) {
      const first = links[0];
      const backs = links.length === 1 ? [opposite(first.to)]
        : [0, 1, 2, 3, 4, 5].filter(d => board.steps[first.cell][d] && d !== first.to);
      const choices = [];
      for (const d of backs) {
        const s = board.steps[first.cell][d];
        if (!free.has(s.cell) || avoid.has(s.cell) || links.some(l => l.cell === s.cell)) continue;
        if (!p.wrap && s.bend !== 'flat') continue;
        let room = 0;
        for (const t of board.steps[s.cell]) if (t && free.has(t.cell)) room++;
        choices.push({ d, s, w: (4 - room) * 1.2 + rand() * 2 + (d === opposite(first.to) ? 0.8 : 0) });
      }
      if (!choices.length) break;
      const { d, s } = choices.reduce((a, b) => (b.w > a.w ? b : a));
      first.from = opposite(d);
      links.unshift({ cell: s.cell, from: opposite(s.dir), to: opposite(s.dir) });
    }
    const least = p.count === Infinity ? 2 : SHORTEST;
    return links.length >= least ? { links, both: false, ahead: ahead.path } : null;
  };

  for (let miss = 0; miss < 40 + p.size * p.size * 0.6 && level.arrows.length < p.count && free.size;) {
    let best = null;
    for (let i = 0; i < 10; i++) {
      const a = tryArrow();
      if (!a) continue;
      a.score = a.ahead.length * 0.7 + a.links.length * 0.5 + rand() * 3;
      if (!best || a.score > best.score) best = a;
    }
    if (!best) { miss++; continue; }
    miss = 0;
    if (rand() < p.both) {
      best.both = true;
      if (rand() < 0.5) best.links = reversed(best.links);
    }
    for (const l of best.links) {
      free.delete(l.cell);
      taken.set(l.cell, 1);
    }
    level.arrows.push({ links: best.links, both: best.both });
  }
  level.arrows.reverse(); // now in an order that clears the board
  level.fill = 1 - free.size / board.cells.length;
  return p.count === Infinity ? tangle(level, p.goal(board.cells.length), rand, p.effort) : level;
}

function build(n) {
  const p = plan(n), made = READY[n - 1];
  if (!made) return grow(p, n * 1000);
  const [seed, text] = made, { level } = lay(p, rng(seed)), { board } = level;
  level.arrows = unpack(text, board);
  level.fill = (level.arrows.reduce((sum, a) => sum + a.links.length, 0) + p.dots + p.turns) / board.cells.length;
  return level;
}
const recent = new Map();
export function levelFor(n) {
  if (!recent.has(n)) {
    if (recent.size > 3) recent.clear();
    recent.set(n, build(n));
  }
  return recent.get(n);
}
