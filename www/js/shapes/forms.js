import { solid } from './block.js';

// Boxes stuck together, each given as [x, y, z, width, height, depth].
const boxes = list => {
  const [w, h, d] = [0, 1, 2].map(i => Math.max(...list.map(b => b[i] + b[i + 3])));
  return solid(w, h, d, (x, y, z) => list.some(b => x >= b[0] && y >= b[1] && z >= b[2] && x < b[0] + b[3] && y < b[1] + b[4] && z < b[2] + b[5]));
};
// A square tube t thick that runs through the given corners.
const tube = (t, points) => boxes(points.slice(1).map((p, i) => {
  const q = points[i];
  return [...p.map((v, a) => Math.min(v, q[a])), ...p.map((v, a) => Math.abs(v - q[a]) + t)];
}));
// How far a place is from the nearest end of a side n long.
const edge = (v, n) => Math.min(v, n - 1 - v);

export default {
  // Broad steps up to a flat top.
  ziggurat: s => {
    const [n, k, h, steps] = [[24, 3, 5, 3], [27, 3, 4, 4], [28, 4, 5, 3], [31, 4, 6, 3]][s];
    return solid(n, steps * h, n, (x, y, z) => Math.min(edge(x, n), edge(z, n)) >= Math.floor(y / h) * k);
  },
  // Only the twelve edges of a box.
  frame: s => {
    const [w, h, d, t] = [[20, 20, 20, 3], [18, 28, 18, 3], [22, 22, 22, 4], [24, 24, 24, 5]][s];
    return solid(w, h, d, (x, y, z) => (edge(x, w) < t) + (edge(y, h) < t) + (edge(z, d) < t) > 1);
  },
  // A thick block with a square tunnel each way, all off centre so every wall differs.
  tunnels: s => {
    const [w, h, d, a, b] = [[20, 16, 16, 3, 6], [17, 22, 17, 3, 6], [21, 21, 21, 4, 8], [23, 23, 22, 4, 9]][s];
    const wall = (v, n) => v < a || v >= n - b;
    return solid(w, h, d, (x, y, z) => wall(x, w) + wall(h - 1 - y, h) + wall(z, d) > 1);
  },
  // Six arms from the middle, each ending in a wide cap.
  jack: s => {
    const [n, arm, cap, t] = [[26, 6, 8, 3], [27, 7, 9, 3], [30, 8, 10, 4], [32, 8, 12, 4]][s];
    const near = (v, w) => edge(v, n) >= (n - w) / 2;
    return solid(n, n, n, (...p) => [0, 1, 2].some(i => { const w = edge(p[i], n) < t ? cap : arm; return near(p[(i + 1) % 3], w) && near(p[(i + 2) % 3], w); }));
  },
  // A square ring with a thick belt round the outside.
  donut: s => {
    const [w, d, h, r, k] = [[24, 24, 4, 7, 3], [30, 22, 4, 7, 3], [28, 28, 5, 8, 4], [31, 31, 5, 9, 4]][s];
    return solid(w, 3 * h, d, (x, y, z) => { const e = Math.min(edge(x, w), edge(z, d)); return e < r && (e >= k || (y >= h && y < 2 * h)); });
  },
  // Chain links, each passing through the next and resting on it.
  links: s => {
    const [w, n, t, many] = [[20, 20, 4, 2], [24, 18, 4, 2], [22, 26, 6, 2], [20, 24, 4, 3]][s], m = (n - t) / 2;
    return boxes(Array.from({ length: many }, (_, i) => [[0, 0, w, t], [0, n - t, w, t], [0, 0, t, n], [w - t, 0, t, n]]
      .map(([a, b, l, h]) => (i % 2 ? [a + i * (w - 2 * t), m, b, l, t, h] : [a, b, m, l, h, t].map((v, j) => (j ? v : v + i * (w - 2 * t)))))).flat());
  },
  // Blocks climbing once round a tall middle.
  spiral: s => {
    const [c, r] = [[6, 3], [6, 4], [7, 4], [8, 4]][s];
    const turn = [[0, 1, 2], [7, 9, 3], [6, 5, 4]];
    return solid(3 * c, 10 * r, 3 * c, (x, y, z) => y < (turn[x / c | 0][z / c | 0] + 1) * r);
  },
  // Wide at both ends, narrow in the middle.
  hourglass: s => {
    const [n, h, k] = [[20, 3, 4], [18, 5, 3], [22, 5, 4], [24, 5, 4]][s];
    return solid(n, 5 * h, n, (x, y, z) => Math.min(edge(x, n), edge(z, n)) >= Math.min(2, Math.floor(edge(y, 5 * h) / h)) * k);
  },
  // Slabs stacked with a quarter turn between each.
  twist: s => {
    const [n, k, h, many] = [[20, 11, 5, 4], [19, 10, 4, 6], [22, 12, 5, 5], [24, 13, 6, 5]][s];
    return solid(n, many * h, n, (x, y, z) => [z, n - 1 - x, n - 1 - z, x][(y / h | 0) % 4] < k);
  },
  // A thick bar that runs side to side, climbing and stepping back in turn.
  zigzag: s => {
    const [t, w, g, turns] = [[5, 15, 9, 7], [4, 16, 8, 11], [6, 20, 11, 7], [6, 16, 10, 11]][s], back = Math.floor((turns + 1) / 4);
    const at = i => [((i + 1) >> 1) % 2 * w, ((i + 2) >> 2) * g, (back - (i >> 2)) * g];
    return tube(t, Array.from({ length: turns + 1 }, (_, i) => at(i)));
  },
  // Four big cubes at opposite corners, joined by one in the middle.
  checker: s => {
    const [n, c, i] = [[20, 9, 4], [23, 9, 6], [25, 11, 5], [27, 12, 5]][s], f = n - c;
    return boxes([[i, i, i, n - 2 * i, n - 2 * i, n - 2 * i], ...[[0, 0, 0], [f, f, 0], [f, 0, f], [0, f, f]].map(p => [...p, c, c, c])]);
  },
  // A cube with a bite out of every corner, deep and shallow by turns.
  bitten: s => {
    const [n, a, b] = [[20, 5, 8], [22, 7, 7], [24, 6, 10], [26, 6, 11]][s];
    return solid(n, n, n, (x, y, z) => { const m = n / 2; return Math.max(edge(x, n), edge(y, n), edge(z, n)) >= ((x < m) + (y < m) + (z < m) & 1 ? a : b); });
  },
  // A cube with a blade on each side, every one pushed off centre the same way round.
  pinwheel: s => {
    const [c, a, l, o] = [[10, 5, 6, 3], [10, 5, 8, 3], [12, 6, 8, 3], [13, 6, 9, 3]][s];
    const blade = i => [0, 1].map(up => {
      const p = [l, l, l], w = [c, c, c], j = (i + 1) % 3;
      p[i] = up ? l + c : 0; w[i] = l; p[j] = up ? l - o : l + c + o - a; w[j] = a;
      return [...p, ...w];
    });
    return boxes([[l, l, l, c, c, c], ...[0, 1, 2].flatMap(blade)]);
  },
  // A present: a box, a lid and a fat bow. It sits here because everyday levels take the shapes in order.
  present: s => {
    const [w, h, lid, b] = [[16, 11, 5, 7], [16, 17, 5, 7], [20, 14, 5, 8], [22, 15, 5, 9]][s], o = 3, m = w + 2 * o, y = h + lid, d = (m - 6) / 2;
    return boxes([[o, 0, o, w, h, w], [0, h, 0, m, lid, m], [m / 2 - b - 2, y, d, b, b, 6], [m / 2 + 2, y, d, b, b, 6], [m / 2 - 2, y, d, 4, 4, 6]]);
  },
  // An H from the front and an E (or an S) from the side.
  glyph: s => {
    const [w, h, d, t] = [[20, 20, 16, 4], [18, 25, 16, 5], [24, 25, 18, 5], [25, 25, 21, 5]][s], u = [6, 5, 7, 7][s];
    return solid(w, h, d, (x, y, z) => { const r = y / t | 0; return (edge(x, w) < u || r === 2) && (r % 2 === 0 || (s % 2 && r === 3 ? z >= d - u : z < u)); });
  },
  // Nested L steps going down into one corner, and the same cut up into the opposite one.
  nested: s => {
    const [k, h, many] = [[7, 5, 3], [6, 4, 4], [6, 6, 4], [7, 5, 4]][s], n = k * many, step = (x, z) => h * (Math.min(x, z) / k | 0);
    return solid(n, h * many, n, (x, y, z) => y < h * many - step(x, z) && y >= step(n - 1 - x, n - 1 - z));
  },
  // A thick bar wound upwards like a spring.
  coil: s => {
    const [t, g, up, sides] = [[4, 16, 3, 8], [4, 15, 4, 8], [5, 16, 4, 8], [5, 18, 3, 9]][s];
    return tube(t, Array.from({ length: sides }, (_, i) => [i, i + 1].map(j => [[0, 1, 1, 0][j % 4] * g, i * up, [0, 0, 1, 1][j % 4] * g])).flat());
  },
};
