// How hard is a level? Clears it in the order a careful player could, always taking every
// arrow that is free, and reports how few are free along the way.
import { Game } from '../www/js/engine.js';
import { levelFor, plan } from '../www/js/levels.js';
export function measure(level) {
  const g = new Game(level), total = g.left, free = () => g.arrows.filter(a => !a.gone && g.options(a, false, true).some(w => w.end === 'exit'));
  const start = free().length;
  let rounds = 0, share = 0, steps = 0;
  while (g.left) {
    const now = free();
    if (!now.length) break;
    rounds++;
    for (const a of now) { share += now.length / g.left; steps++; g.erase(a.id); }
  }
  return { total, start, rounds, fill: level.fill };
}
if (process.argv[1].endsWith('difficulty.js')) for (const n of [1, 3, 5, 7, 10, 12, 14, 15, 17, 20, 25, 30, 34, 50, 77, 100, 119]) {
  const m = measure(levelFor(n)), p = plan(n);
  console.log(String(n).padStart(3), p.shape.padEnd(6), String(p.size).padStart(2), 'arrows', String(m.total).padStart(3), 'free at start', String(m.start).padStart(2),
    `${Math.round(100 * m.start / m.total)}%`.padStart(4), 'longest chain', String(m.rounds).padStart(2), 'fill', m.fill.toFixed(2));
}
