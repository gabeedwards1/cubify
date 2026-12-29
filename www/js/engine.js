// Puzzle rules. No drawing in here, so the same file runs in the game and in the tests.
//
// A board is the surface of a solid made of unit blocks. A cell is one exposed
// block face: a block position plus the direction that face looks (its normal).

export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const opposite = d => d ^ 1;
const axis = d => d >> 1;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the solid ----------

export function makeBoard(blocks) {
  const solid = new Set(blocks.map(b => b.join()));
  const has = (p, ...ds) => {
    const q = [...p];
    for (const d of ds) for (let i = 0; i < 3; i++) q[i] += DIRS[d][i];
    return solid.has(q.join());
  };
  const cells = [], index = new Map();
  for (const p of blocks) for (let n = 0; n < 6; n++) {
    if (has(p, n)) continue;
    index.set(p.join() + '/' + n, cells.length);
    cells.push({ p, n });
  }
  const at = (p, ds, n) => {
    const q = [...p];
    for (const d of ds) for (let i = 0; i < 3; i++) q[i] += DIRS[d][i];
    return index.get(q.join() + '/' + n);
  };
  // steps[cell][dir] = where you land when you leave the cell that way
  const steps = cells.map(({ p, n }) => DIRS.map((_, d) => {
    if (axis(d) === axis(n)) return null;
    if (has(p, n, d)) return { cell: at(p, [n, d], opposite(d)), dir: n, bend: 'in' };
    if (has(p, d)) return { cell: at(p, [d], n), dir: d, bend: 'flat' };
    return { cell: at(p, [], d), dir: opposite(n), bend: 'out' };
  }));
  // Outer edges, grouped into whole straight runs so that one run can be a "slide" edge.
  const runOf = new Map(), runs = [];
  cells.forEach(({ p, n }, c) => DIRS.forEach((_, d) => {
    const s = steps[c][d];
    if (!s || s.bend !== 'out' || runOf.has(c * 6 + d)) return;
    const along = [0, 2, 4].find(a => a >> 1 !== axis(n) && a >> 1 !== axis(d));
    const run = [];
    const q = [...p];
    const ok = () => index.has(q.join() + '/' + n) && index.has(q.join() + '/' + d);
    while (ok()) q[along >> 1]--;
    for (q[along >> 1]++; ok(); q[along >> 1]++) {
      const c1 = index.get(q.join() + '/' + n), c2 = index.get(q.join() + '/' + d);
      runOf.set(c1 * 6 + d, runs.length);
      runOf.set(c2 * 6 + n, runs.length);
      run.push({ cell: c1, dir: d });
    }
    runs.push(run);
  }));
  return { blocks, cells, steps, runOf, runs };
}

// ---------- arrows ----------
// An arrow is a list of links from tail to head: { cell, from, to }.
// `from` is the direction it was travelling on arrival, `to` the direction it leaves.

export const reversed = links =>
  links.map(l => ({ cell: l.cell, from: opposite(l.to), to: opposite(l.from) })).reverse();

// Follows the way ahead of an arrow's head.
// Result: { end: 'exit' | 'stop' | 'blocked', path: links passed over, last: head link, by: blocker id }
export function lookAhead(level, taken, links, throughDots = false) {
  const { board, slides, dots, turns } = level;
  const last = links[links.length - 1];
  const path = [], seen = new Set(links.map(l => l.cell));
  let cell = last.cell, dir = last.to;
  for (;;) {
    const s = board.steps[cell][dir];
    if (s.bend === 'out' && !slides.has(board.runOf.get(cell * 6 + dir))) return { end: 'exit', path };
    if (seen.has(s.cell)) return { end: 'blocked', path, by: taken.get(s.cell) ?? -1 };
    if (taken.has(s.cell)) return { end: 'blocked', path, by: taken.get(s.cell) };
    const turn = turns.get(s.cell);
    if (turn === opposite(s.dir)) return { end: 'blocked', path, by: -1 };
    seen.add(s.cell);
    path.push({ cell: s.cell, from: s.dir, to: turn ?? s.dir });
    cell = s.cell; dir = turn ?? s.dir;
    if (dots.has(cell) && !throughDots) return { end: 'stop', path };
  }
}

// ---------- a game in progress ----------

// A short number that is the same only for the same board with the same arrows.
export function boardMark({ board, arrows, slides, dots, turns }) {
  let h = 7;
  const add = v => { h = (Math.imul(h, 31) + v + 1) | 0; };
  add(board.cells.length);
  for (const a of arrows) { add(a.both ? 1 : 0); for (const l of a.links) { add(l.cell); add(l.to); } }
  for (const set of [slides, dots]) { add(-7); for (const v of set) add(v); }
  for (const [cell, dir] of turns) { add(cell); add(dir); }
  return h;
}

export class Game {
  constructor(level) {
    this.level = level;
    this.arrows = level.arrows.map((a, id) => ({ id, both: a.both, links: a.links, gone: false, red: false }));
    this.taken = new Map();
    for (const a of this.arrows) for (const l of a.links) this.taken.set(l.cell, a.id);
    this.left = this.arrows.length;
    this.mistakes = 0;
    this.log = [];
  }
  options(a, preferTail = false, throughDots = false) {
    const ways = [a.links];
    if (a.both) ways[preferTail ? 'unshift' : 'push'](reversed(a.links));
    return ways.map(links => ({ links, ...lookAhead(this.level, this.taken, links, throughDots) }));
  }
  // Tapping an arrow. Returns what happened, for the drawing code to act out.
  tap(id, preferTail = false) {
    const a = this.arrows[id];
    if (a.gone) return null;
    this.log.push([id, preferTail ? 1 : 0]);
    const ways = this.options(a, preferTail);
    const way = ways.find(w => w.end === 'exit') ?? ways.find(w => w.end === 'stop') ?? ways[0];
    if (way.end === 'blocked') {
      const counted = !a.red;
      if (counted) this.mistakes++;
      a.red = true;
      return { ...way, arrow: a, counted };
    }
    for (const l of a.links) this.taken.delete(l.cell);
    if (way.end === 'exit') {
      a.gone = true;
      this.left--;
    } else {
      a.links = [...way.links, ...way.path].slice(-a.links.length);
      for (const l of a.links) this.taken.set(l.cell, id);
    }
    a.red = false;
    return { ...way, arrow: a, freed: this.calm() };
  }
  // Red arrows go back to normal once their way is open.
  calm() {
    const freed = this.arrows.filter(b => !b.gone && b.red && this.options(b).some(w => w.end !== 'blocked'));
    for (const b of freed) b.red = false;
    return freed;
  }
  // The eraser takes an arrow away even when it is blocked.
  erase(id) {
    const a = this.arrows[id];
    if (a.gone) return null;
    this.log.push([id, 2]);
    for (const l of a.links) this.taken.delete(l.cell);
    a.gone = true;
    a.red = false;
    this.left--;
    return { arrow: a, freed: this.calm() };
  }
  replay(log) {
    for (const [id, how] of log) if (this.arrows[id]) how === 2 ? this.erase(id) : this.tap(id, how === 1);
  }
  // An arrow that can leave for good is always a safe move: taking it only opens space.
  safeMove() {
    for (const a of this.arrows) {
      if (a.gone) continue;
      if (this.options(a, false, true).some(w => w.end === 'exit')) return a.id;
    }
    return null;
  }
  // Red dots can park an arrow in the way of others, so look a few moves deep.
  hint() {
    const safe = this.safeMove();
    if (safe !== null) return safe;
    let budget = 3000;
    const search = game => {
      if (game.left === 0 || game.safeMove() !== null) return true;
      if (--budget < 0) return false;
      return game.arrows.some(a => {
        if (a.gone || game.options(a).every(w => w.end === 'blocked')) return false;
        const next = game.clone();
        next.tap(a.id);
        return search(next);
      });
    };
    for (const a of this.arrows) {
      if (a.gone || this.options(a).every(w => w.end === 'blocked')) continue;
      const next = this.clone();
      next.tap(a.id);
      if (search(next)) return a.id;
    }
    return null;
  }
  stuck() {
    return this.left > 0 && this.arrows.every(a => a.gone || this.options(a).every(w => w.end === 'blocked'));
  }
  clone() {
    const g = Object.create(Game.prototype);
    return Object.assign(g, this, {
      arrows: this.arrows.map(a => ({ ...a })), taken: new Map(this.taken), log: [...this.log],
    });
  }
}
