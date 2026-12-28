// Turns an easy board into a hard one. It keeps making small random changes to the arrows
// (turn one round, trade a cell, split, join) and keeps those that leave fewer arrows free
// at any moment. A change that would make the board impossible to clear is always undone.
import { opposite, reversed } from './engine.js';

export function tangle(level, goal, rand, turns) {
  const { board, slides, dots, turns: discs } = level, size = board.cells.length;
  const owner = new Int32Array(size).fill(-1);
  const arrows = level.arrows.map(a => ({ links: a.links, both: a.both }));
  const blockedCell = c => dots.has(c) || discs.has(c);
  arrows.forEach((a, i) => a.links.forEach(l => { owner[l.cell] = i; }));
  let empty = 0;
  for (let c = 0; c < size; c++) if (owner[c] < 0 && !blockedCell(c)) empty++;

  // Every cell passed on the way off the board, or null when it never gets off.
  const memo = new Map();
  const wayOff = (cell, dir) => {
    const key = cell * 6 + dir;
    if (memo.has(key)) return memo.get(key);
    const cells = [], seen = new Set([cell]);
    let result = null;
    for (let c = cell, d = dir; ;) {
      const s = board.steps[c][d];
      if (s.bend === 'out' && !slides.has(board.runOf.get(c * 6 + d))) { result = cells; break; }
      const disc = discs.get(s.cell);
      if (seen.has(s.cell) || disc === opposite(s.dir)) break;
      seen.add(s.cell);
      cells.push(s.cell);
      c = s.cell; d = disc ?? s.dir;
    }
    memo.set(key, result);
    return result;
  };
  const ways = a => {
    const head = a.links[a.links.length - 1], tail = a.links[0], out = [wayOff(head.cell, head.to)];
    if (a.both) out.push(wayOff(tail.cell, opposite(tail.from)));
    return out;
  };

  // Clears the board in rounds, everything free at once. Few per round means hard.
  const judge = () => {
    const n = arrows.length, waits = [], unlocks = Array.from({ length: n }, () => []);
    let round = [], alive = 0;
    const gone = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!arrows[i]) continue;
      alive++;
      const counts = ways(arrows[i]).map((cells, w) => {
        if (!cells) return Infinity;
        let k = 0, last = -1;
        for (const c of cells) {
          const o = owner[c];
          if (o === i) return Infinity;
          if (o < 0 || o === last) continue;
          last = o; k++;
          unlocks[o].push(i, w);
        }
        return k;
      });
      waits[i] = counts;
      if (counts.includes(0)) { round.push(i); gone[i] = 1; }
    }
    const start = round.length;
    let rounds = 0, left = alive;
    while (round.length) {
      rounds++;
      left -= round.length;
      const next = [];
      for (const i of round) for (let k = 0; k < unlocks[i].length; k += 2) {
        const j = unlocks[i][k];
        if (--waits[j][unlocks[i][k + 1]] === 0 && !gone[j]) { gone[j] = 1; next.push(j); }
      }
      round = next;
    }
    if (left) return Infinity;
    return Math.max(0, start - goal.free) + 0.8 * Math.max(0, alive / rounds - goal.width)
      + 0.3 * empty + 0.25 * Math.abs(alive - goal.count);
  };

  // ---------- changes ----------
  let undo = [];
  const set = (i, links, both = arrows[i]?.both ?? false) => {
    undo.push([i, arrows[i]]);
    if (arrows[i]) for (const l of arrows[i].links) if (owner[l.cell] === i) { owner[l.cell] = -1; empty++; }
    arrows[i] = links && { links, both };
    if (links) for (const l of links) { if (owner[l.cell] < 0) empty--; owner[l.cell] = i; }
  };
  const restore = () => {
    // Clear everything touched first, then put the old arrows back.
    const first = new Map();
    for (const [i, a] of undo) if (!first.has(i)) first.set(i, a);
    for (const i of first.keys()) if (arrows[i]) for (const l of arrows[i].links) if (owner[l.cell] === i) { owner[l.cell] = -1; empty++; }
    for (const [i, a] of first) { arrows[i] = a; if (a) for (const l of a.links) { owner[l.cell] = i; empty--; } }
  };
  const straightHead = links => { const l = links[links.length - 1]; return [...links.slice(0, -1), { ...l, to: l.from }]; };
  const straightTail = links => [{ ...links[0], from: links[0].to }, ...links.slice(1)];
  const pickArrow = () => { for (;;) { const i = Math.floor(rand() * arrows.length); if (arrows[i]) return i; } };

  const change = () => {
    const i = pickArrow(), a = arrows[i], kind = rand();
    if (kind < 0.3) { if (a.both) return false; set(i, reversed(a.links)); return true; }
    if (kind < 0.36) {
      if (a.links.length < 5) return false;
      const k = 2 + Math.floor(rand() * (a.links.length - 3)), { links } = a;
      set(i, straightHead(links.slice(0, k)), false);
      set(arrows.length, straightTail(links.slice(k)), false);
      return true;
    }
    // Reach out from one end into the next cell.
    const flip = rand() < 0.5, mine = flip ? reversed(a.links) : a.links, end = mine[mine.length - 1];
    const d = Math.floor(rand() * 6), s = board.steps[end.cell][d];
    if (!s || d === opposite(end.from) || blockedCell(s.cell)) return false;
    const j = owner[s.cell];
    if (j === i) return false;
    const reach = [...mine.slice(0, -1), { ...end, to: d }];
    const back = l => (flip ? reversed(l) : l);
    if (j < 0) {
      if (mine.length >= goal.longest) return false;
      set(i, back([...reach, { cell: s.cell, from: s.dir, to: s.dir }]));
      return true;
    }
    let other = arrows[j].links;
    const last = other.length - 1;
    if (other[last].cell === s.cell) other = reversed(other);
    else if (other[0].cell !== s.cell) return false;
    const turned = other !== arrows[j].links;
    if (kind > 0.88 || other.length === 2) { // join
      if (mine.length + other.length > goal.longest) return false;
      const both = a.both || arrows[j].both;
      set(j, null);
      const joined = [...reach, { ...other[0], from: s.dir }, ...other.slice(1)];
      // A one-cell turn back on itself is not a shape an arrow can have.
      if (other[0].to === opposite(s.dir)) return null;
      set(i, rand() < 0.5 ? joined : reversed(joined), both);
      return true;
    }
    if (mine.length >= goal.longest) return false;
    const rest = straightTail(other.slice(1));
    set(j, turned ? reversed(rest) : rest);
    set(i, back([...reach, { cell: s.cell, from: s.dir, to: s.dir }]));
    return true;
  };

  let now = judge();
  for (let t = 0; t < turns && now > 0.5; t++) {
    const heat = 1.2 * (1 - t / turns) ** 2 + 0.03;
    undo = [];
    const did = change();
    if (did === false) continue;
    const then = did ? judge() : Infinity;
    if (then <= now || rand() < Math.exp((now - then) / heat)) now = then;
    else restore();
  }
  level.arrows = arrows.filter(Boolean);
  level.fill = 1 - empty / size;
  level.score = now;
  return level;
}
