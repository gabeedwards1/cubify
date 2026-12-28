// Original levels, each grown from one number (its seed). Arrows are laid down in reverse:
// each new one must be able to leave past everything already there, so the board can
// always be cleared. tangle.js then makes it hard without losing that.
import { makeBoard, lookAhead, reversed, rng, opposite } from './engine.js';
import { tangle } from './tangle.js';
import { SEEDS } from './seeds.js';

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
const LATER_SHAPES = ['cube', 'slab', 'stairs', 'cube', 'corner', 'tower', 'cube', 'cross', 'arch'];

// What each level asks for. `open` is the share of arrows that are free at the start.
export function plan(n) {
  const superHard = n % 10 === 0, hard = !superHard && n % 5 === 0;
  const grade = superHard ? 2 : hard ? 1 : 0;
  // Sizes climb quickly to a cube 14 cells wide with about 100 arrows, then vary. Super hard boards are the biggest.
  const climb = [4, 5, 6, 7, 9, 8, 9, 10, 10, 13, 11, 12, 12, 14, 14];
  let size = n <= climb.length ? climb[n - 1] : 11 + ((n * 3) % 4);
  if (n > climb.length && grade) size = grade === 2 ? 17 : 15;
  let shape = 'cube';
  if (n > 15 && !superHard && n % 3 === 1) shape = LATER_SHAPES[Math.floor(n / 3) % LATER_SHAPES.length];
  return {
    n, size, shape, grade,
    stars: n < 10 ? 5 : n < 50 ? 4 : 3,
    count: n === 1 ? 6 : n === 2 ? 14 : Infinity,
    long: n <= 2 ? 5 : n <= 5 ? 9 : grade === 2 ? 10 : Math.min(17, 8 + n),
    wrap: n >= 3,
    both: n < 16 ? 0 : n === 16 ? 0.25 : 0.08,
    slides: n === 22 ? 3 : n > 22 && n % 4 !== 2 ? 2 + grade : 0,
    dots: n === 28 ? 8 : n > 28 && n % 3 !== 0 ? 5 + grade * 2 : 0,
    turns: n === 34 ? 8 : n > 34 && n % 2 === 0 ? 6 + grade * 2 : 0,
    // What a hard board looks like: how many arrows may be free at the start, how many on
    // average while clearing it, how many arrows in all and the longest one.
    goal: cells => ({
      free: n <= 4 ? 6 : n <= 7 ? 5 : grade || n >= 20 ? 3 : 4,
      width: n <= 4 ? 5 : n <= 7 ? 4 : grade || n >= 20 ? 2.5 : 3,
      count: Math.round(cells / (n <= 4 ? 7 : grade === 2 ? 7 : grade ? 9 : 11)),
      longest: n <= 4 ? 12 : 30,
    }),
    effort: size > 14 ? 26000 : 16000,
  };
}

export function grow(p, seed) {
  const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)];
  const board = makeBoard(SHAPES[p.shape](p.size));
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
  const taken = new Map();

  const tryArrow = () => {
    const cell = pick([...free]), axis = board.cells[cell].n >> 1;
    const to = pick([0, 1, 2, 3, 4, 5].filter(d => d >> 1 !== axis));
    const ahead = lookAhead(level, taken, [{ cell, from: to, to }], true);
    if (ahead.end !== 'exit') return null;
    const avoid = new Set(ahead.path.map(l => l.cell));
    const links = [{ cell, from: to, to }];
    const want = 2 + Math.floor(rand() * (p.long - 1));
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
    return links.length > 1 ? { links, both: false, ahead: ahead.path } : null;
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

const ready = new Map();
export function levelFor(n) {
  if (!ready.has(n)) {
    if (ready.size > 3) ready.clear();
    ready.set(n, grow(plan(n), SEEDS[n - 1] ?? n * 1000));
  }
  return ready.get(n);
}
