// Makes levels 1 to 200 ahead of time and writes them to www/js/ready.js. Takes several
// minutes. Work is shared between CPU cores. `node test/make-levels.js 20 35` remakes only those.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { lookAhead } from '../www/js/engine.js';
import { plan, grow } from '../www/js/levels.js';
import { pack } from '../www/js/pack.js';
import { READY } from '../www/js/ready.js';

const LEVELS = 200, EFFORT = [200000, 500000, 700000];
if (isMainThread) {
  const made = [...READY], only = process.argv.slice(2).map(Number);
  // Super hard ones take longest, so they go first.
  const todo = (only.length ? only : Array.from({ length: LEVELS }, (_, i) => i + 1)).sort((a, b) => plan(b).grade - plan(a).grade);
  const save = () => writeFileSync(new URL('../www/js/ready.js', import.meta.url),
    `// Made by test/make-levels.js: a seed and the packed arrows of each level.\nexport const READY = [\n${Array.from(made, m => `  ${JSON.stringify(m ?? null)},`).join('\n')}\n];\n`);
  let done = 0;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((ok, bad) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => (todo.length ? w.postMessage(todo.shift()) : w.terminate().then(ok));
    w.on('error', bad).on('message', ([n, level, note]) => {
      made[n - 1] = level;
      save();
      console.log(++done, note);
      next();
    });
    next();
  })));
} else parentPort.on('message', n => {
  const p = plan(n), wild = p.slides + p.dots + p.turns > 0;
  p.effort = EFFORT[p.grade];
  let best = Infinity, kept, note;
  for (let i = 0; i < (p.count < Infinity || p.grade ? 1 : 2); i++) {
    const seed = n * 1000 + i, level = grow(p, seed), { board, dots, turns } = level;
    // Levels with special cells should have arrows that really use them.
    const used = level.arrows.filter(a => lookAhead(level, new Map(), a.links, true).path.some((l, k, path) =>
      dots.has(l.cell) || turns.has(l.cell) || (k && board.cells[l.cell].n !== board.cells[path[k - 1].cell].n))).length;
    const score = (level.score ?? 0) + (wild ? Math.max(0, 6 - used) : 0);
    if (score < best) {
      best = score;
      kept = [seed, pack(level.arrows)];
      note = `level ${n} ${p.shape} ${p.size} arrows ${level.arrows.length} score ${score.toFixed(1)} using specials ${used}`;
    }
  }
  parentPort.postMessage([n, kept, note]);
});
