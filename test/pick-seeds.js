// Tries many seeds for each of the first 120 levels and keeps the one that best fits its plan.
// Work is shared between CPU cores.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { lookAhead } from '../www/js/engine.js';
import { plan, grow } from '../www/js/levels.js';
const LEVELS = 120, CORES = 3;
if (isMainThread) {
  const seeds = [];
  await Promise.all(Array.from({ length: CORES }, (_, id) => new Promise((ok, bad) => {
    new Worker(new URL(import.meta.url), { workerData: id }).on('message', ([n, s]) => { seeds[n - 1] = s; }).on('exit', ok).on('error', bad);
  })));
  writeFileSync(new URL('../www/js/seeds.js', import.meta.url),
    `// Made by test/pick-seeds.js\nexport const SEEDS = [${seeds.join(', ')}];\n`);
} else for (let n = 1 + workerData; n <= LEVELS; n += CORES) {
  const p = plan(n);
  let best = Infinity, seed = n * 1000;
  for (let i = 0; i < (p.count === Infinity ? 5 : 1); i++) {
    const s = n * 1000 + i, level = grow(p, s), { board, dots, turns } = level;
    // Levels with special cells should have arrows that really use them.
    const used = level.arrows.filter(a => lookAhead(level, new Map(), a.links, true).path.some((l, k, path) =>
      dots.has(l.cell) || turns.has(l.cell) || (k && board.cells[l.cell].n !== board.cells[path[k - 1].cell].n))).length;
    const m = level.score + (p.slides + p.dots + p.turns ? Math.max(0, 6 - used) : 0);
    if (m < best) { best = m; seed = s; }
  }
  parentPort.postMessage([n, seed]);
}
