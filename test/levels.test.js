import assert from 'node:assert/strict';
import { Game, makeBoard, opposite, rng, reversed } from '../www/js/engine.js';
import { measure } from './difficulty.js';
import { levelFor, plan } from '../www/js/levels.js';

// Every step on a surface can be walked back.
// `node test/levels.test.js 0 3` checks a third of the levels, so three can run side by side.
const [part, parts] = [+(process.argv[2] ?? 0), +(process.argv[3] ?? 1)];
if (part === 0) for (const n of [1, 16, 19, 22, 25, 28, 31]) {
  const { board } = levelFor(n);
  board.steps.forEach((row, c) => row.forEach(s => {
    if (!s) return;
    const back = board.steps[s.cell][opposite(s.dir)];
    assert.equal(back.cell, c);
  }));
}

const rand = rng(7);
let slowest = 0;
// The last few are past the ready-made ones and get built on the spot.
for (let n = 1 + part; n <= 206; n += parts) {
  const t = performance.now(), level = levelFor(n);
  slowest = Math.max(slowest, performance.now() - t);
  const shortest = Math.min(...level.arrows.map(a => a.links.length));
  assert(shortest >= 5, `level ${n}: an arrow is only ${shortest} long`);
  const cells = level.arrows.flatMap(a => a.links.map(l => l.cell));
  assert.equal(new Set(cells).size, cells.length, `level ${n}: arrows overlap`);
  for (const a of level.arrows) for (const links of [a.links, reversed(a.links)])
    for (let i = 1; i < links.length; i++) {
      const s = level.board.steps[links[i - 1].cell][links[i - 1].to];
      assert.deepEqual([s.cell, s.dir], [links[i].cell, links[i].from], `level ${n}: broken arrow`);
    }
  // Following hints clears the board with no mistakes.
  const g = new Game(level);
  const open = g.arrows.filter(a => g.options(a).some(w => w.end !== 'blocked')).length;
  for (let guard = 0; g.left; guard++) {
    assert(guard < 2000, `level ${n}: hints go nowhere`);
    const id = g.hint();
    assert.notEqual(id, null, `level ${n}: no way out`);
    g.tap(id);
  }
  assert.equal(g.mistakes, 0);
  const m = measure(level), p = plan(n);
  // Hard and super hard boards let only a couple of arrows go at a time.
  if (n >= 15 && n <= 200 && p.grade) assert(m.total / m.rounds < 2.5, `level ${n}: chain of only ${m.rounds} for ${m.total} arrows`);
  if (n >= 8) assert(m.start / m.total < 0.08, `level ${n}: too easy, ${m.start} of ${m.total} free`);
  // Random legal play either clears the board or is reported as stuck.
  const r = new Game(level);
  let hintFailed = false;
  while (r.left && !r.stuck()) {
    const can = r.arrows.filter(a => !a.gone && r.options(a).some(w => w.end !== 'blocked'));
    r.tap(can[Math.floor(rand() * can.length)].id);
  }
  if (!level.dots.size) assert.equal(r.left, 0, `level ${n}: dead end without dots`);
  // Same moves replay to the same position.
  const again = new Game(level);
  for (const [id, tail] of r.log) again.tap(id, !!tail);
  assert.equal(again.left, r.left);
  if (n <= 32 || n % 20 === 0) {
    console.log(String(n).padStart(3), p.shape.padEnd(7), 'size', p.size, 'arrows', String(level.arrows.length).padStart(3),
      'open', String(open).padStart(2), 'longest chain', m.rounds, 'fill', level.fill.toFixed(2), 'grade', p.grade, r.left ? 'random play got stuck' : '');
  }
}
// Tapping the same blocked arrow twice costs one mistake.
{
  const g = new Game(levelFor(5));
  const bad = g.arrows.find(a => g.options(a).every(w => w.end === 'blocked'));
  g.tap(bad.id); g.tap(bad.id);
  assert.equal(g.mistakes, 1);
}
console.log('All checked levels can be cleared. Slowest to build:', slowest.toFixed(0), 'ms');
