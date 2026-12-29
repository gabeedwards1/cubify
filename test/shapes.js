// Checks the big shapes of levels 200 to 300, and draws them.
// `node test/shapes.js` checks all of them, `node test/shapes.js things robot` one file or shape.
// Add `--draw out.png` for a picture: one row per shape, sizes 0 to 3 from left to right.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { makeBoard, DIRS } from '../www/js/engine.js';

// Fewest and most squares for each size: two everyday ones, hard, super hard.
// pack.js cannot number more than 4096.
export const ROOM = [[1700, 2500], [2100, 3000], [2700, 3600], [3300, 4096]];
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const AROUND = Array.from({ length: 240 }, (_, i) => { // evenly spread over a sphere
  const y = 1 - (i + 0.5) / 120, r = Math.sqrt(1 - y * y), t = i * 2.39996;
  return [Math.cos(t) * r, y, Math.sin(t) * r];
});

function grid(blocks) {
  const low = [0, 1, 2].map(i => blocks.reduce((m, b) => Math.min(m, b[i]), 1e9));
  const size = [0, 1, 2].map(i => blocks.reduce((m, b) => Math.max(m, b[i]), -1e9) - low[i] + 1);
  const full = new Uint8Array(size[0] * size[1] * size[2]);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= size[0] || y >= size[1] || z >= size[2] ? -1 : (x * size[1] + y) * size[2] + z);
  for (const b of blocks) full[at(b[0] - low[0], b[1] - low[1], b[2] - low[2])] = 1;
  return { low, size, has: (x, y, z) => { const i = at(x, y, z); return i >= 0 && full[i] === 1; } };
}
// Walks a straight line through the blocks. Returns the first one hit and the side entered by.
function walk(g, from, dir, far = 200) {
  const c = from.map(Math.floor), step = dir.map(Math.sign);
  const next = dir.map((d, i) => (d ? ((d > 0 ? c[i] + 1 : c[i]) - from[i]) / d : Infinity)), add = dir.map(d => (d ? 1 / Math.abs(d) : Infinity));
  let side = -1;
  for (let t = 0; t < far;) {
    if (g.has(...c)) return { c, side, t };
    if (c.some((v, i) => (dir[i] >= 0 && v >= g.size[i]) || (dir[i] <= 0 && v < 0))) return null;
    const i = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    c[i] += step[i]; t = next[i]; next[i] += add[i]; side = i * 2 + (step[i] > 0 ? 1 : 0);
  }
  return null;
}

export function check(blocks, s) {
  const bad = [], g = grid(blocks), board = makeBoard(blocks), n = board.cells.length;
  const sides = [...g.size].sort((a, b) => b - a), [least, most] = ROOM[s];
  if (new Set(blocks.map(b => b.join())).size !== blocks.length) bad.push('a block is listed twice');
  if (n < least || n > most) bad.push(`${n} squares, wanted ${least} to ${most}`);
  if (sides[0] < 20 || sides[1] < 15) bad.push('too small: one side must be 20 or more and a second 15 or more');
  // One piece, joined face to face.
  const rest = new Set(blocks.map(b => b.join())), todo = [blocks[0]];
  rest.delete(blocks[0].join());
  while (todo.length) { const p = todo.pop(); for (const d of DIRS) { const q = p.map((v, i) => v + d[i]); if (rest.delete(q.join())) todo.push(q); } }
  if (rest.size) bad.push(`${rest.size} blocks not joined to the rest`);
  // Two blocks that touch along one edge only would let an arrow squeeze through a gap of no width.
  let pinched = 0;
  const [X, Y, Z] = g.size;
  for (let x = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (const [a, b] of [[[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1]]]) {
    const h = (i, j) => g.has(x + a[0] * i + b[0] * j, y + a[1] * i + b[1] * j, z + a[2] * i + b[2] * j);
    if (h(0, 0) === h(1, 1) && h(1, 0) === h(0, 1) && h(0, 0) !== h(1, 0)) pinched++;
  }
  if (pinched) bad.push(`${pinched} edges where blocks touch only along the edge`);
  // Arrows fly off at the first outer edge, so tiny steps make a level trivial. Ways off must be long.
  let ways = 0, total = 0;
  for (let c = 0; c < n; c++) for (let d = 0; d < 6; d++) {
    if (!board.steps[c][d]) continue;
    ways++;
    for (let at = c, dir = d, k = 0; k < 200; k++) { const t = board.steps[at][dir]; if (t.bend === 'out') break; total++; at = t.cell; dir = t.dir; }
  }
  const way = total / ways;
  if (way < 4) bad.push(`the average way off is only ${way.toFixed(1)} squares, wanted 4 or more: use bigger flat faces`);
  // Every square must be easy to see, and so to tap, from somewhere outside.
  const dark = board.cells.filter(({ p, n: d }) => {
    const N = DIRS[d], from = p.map((v, i) => v - g.low[i] + 0.5 + N[i] * 0.52);
    let seen = 0;
    return !AROUND.some(a => a[0] * N[0] + a[1] * N[1] + a[2] * N[2] > 0.3 && !walk(g, from, a) && ++seen === 4);
  });
  if (dark.length) bad.push(`${dark.length} squares hard to see from outside, first ${JSON.stringify(dark[0])}`);
  return { bad, cells: n, size: g.size, way };
}

// ---------- pictures ----------
function draw(rows, file) {
  const S = 300, W = S * Math.max(...rows.map(r => r.length)), H = S * rows.length, px = Buffer.alloc((W * 3 + 1) * H, 255);
  const eye = unit([0.75, 0.55, 1]), right = unit([eye[2], 0, -eye[0]]);
  const up = [eye[1] * right[2] - eye[2] * right[1], eye[2] * right[0] - eye[0] * right[2], eye[0] * right[1] - eye[1] * right[0]];
  for (let y = 0; y < H; y++) px[y * (W * 3 + 1)] = 0;
  rows.forEach((row, r) => row.forEach((blocks, q) => {
    const g = grid(blocks), mid = g.size.map(v => v / 2), reach = Math.hypot(...mid), k = 2 * reach / S;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = (i - S / 2) * k, b = (S / 2 - j) * k;
      const from = mid.map((m, e) => m + right[e] * a + up[e] * b + eye[e] * (reach + 2));
      const hit = walk(g, from, eye.map(v => -v), 4 * reach + 8);
      if (!hit) continue;
      const shade = [205, 175, 245, 245, 140, 140][hit.side ^ 1] - ((hit.c[0] + hit.c[1] + hit.c[2]) & 1) * 14;
      const o = (r * S + j) * (W * 3 + 1) + 1 + (q * S + i) * 3;
      px[o] = shade * 0.8; px[o + 1] = shade * 0.9; px[o + 2] = shade;
    }
  }));
  const part = (name, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length); b.write(name, 4); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(px)), part('IEND', Buffer.alloc(0))]));
}

if (process.argv[1].endsWith('shapes.js')) {
  const args = process.argv.slice(2), d = args.indexOf('--draw'), out = d >= 0 ? args.splice(d, 2)[1] : null;
  const rows = [];
  let failed = 0;
  for (const file of ['things', 'buildings', 'forms']) {
    const { default: shapes } = await import(`../www/js/shapes/${file}.js`);
    for (const [name, make] of Object.entries(shapes)) {
      if (args.length && !args.includes(file) && !args.includes(name)) continue;
      const row = [0, 1, 2, 3].map(make);
      rows.push(row);
      row.forEach((blocks, s) => {
        const { bad, cells, size, way } = check(blocks, s);
        failed += bad.length > 0;
        console.log(bad.length ? 'BAD' : 'ok ', name.padEnd(12), s, size.join('x').padEnd(9), cells, 'way off', way.toFixed(1), bad.join('; '));
      });
    }
  }
  if (out) draw(rows, out);
  console.log(`${rows.length} shapes, ${failed} problems`);
  process.exitCode = failed ? 1 : 0;
}
