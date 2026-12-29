import { solid } from './block.js';

// Everything here is built from boxes, [x from, to, y from, to, z from, to], with x = 0 in the middle.
// `k` scales them all, so boxes that touch still touch. `cut` boxes are carved out.
const build = (k, add, cut = []) => {
  const [put, gone] = [add, cut].map(l => l.map(b => b.map(v => Math.sign(v) * Math.round(Math.abs(v) * k))));
  const low = [0, 2, 4].map(i => Math.min(...put.map(b => b[i]))), size = [1, 3, 5].map((i, j) => Math.max(...put.map(b => b[i])) - low[j]);
  return solid(...size, (x, y, z) => {
    const inside = b => x + low[0] >= b[0] && x + low[0] < b[1] && y + low[1] >= b[2] && y + low[1] < b[3] && z + low[2] >= b[4] && z + low[2] < b[5];
    return put.some(inside) && !gone.some(inside);
  });
};
// The same, turned a quarter so that the front points right.
const side = (...a) => build(...a).map(([x, y, z]) => [z, y, x]);
// A box and its mirror image on the left.
const both = (a, b, ...rest) => [[a, b, ...rest], [-b, -a, ...rest]];
// A round-ish block: a square of half width r with its corners cut off by c.
const drum = (r, y, top, c = 3, x = 0, z = 0) => [[x - r, x + r, y, top, z - r + c, z + r - c], [x - r + c, x + r - c, y, top, z - r, z + r]];

export default {
  // A robot with a visor and a chest panel. Size 1 throws its arms up and has an aerial.
  robot: s => build([0.96, 0.96, 1.14, 1.16][s], [
    ...both(2, 7, 0, 8, -4, 4), ...both(2, 7, 0, 3, 4, 7), [-7, 7, 8, 18, -5, 5], [-4, 4, 11, 15, 5, 8], [-3, 3, 18, 21, -3, 3], [-6, 6, 21, 30, -5, 5],
    ...(s % 2 ? [...both(7, 11, 13, 18, -3, 3), ...both(11, 15, 13, 25, -3, 3), [-2, 2, 30, 35, -2, 2]] : [...both(7, 11, 7, 18, -3, 3), ...both(6, 9, 23, 27, -2, 2)]),
  ], [[-4, 4, 24, 27, 2, 5]]),
  // A dog with a snout and a tail in the air. Size 1 is a long low one with drooping ears.
  dog: s => { const l = [12, 17, 12, 12][s], h = [8, 5, 8, 7][s]; return side([0.92, 0.98, 1.1, 1.24][s], [
    [-6, 6, h, h + 9, -l, 6], ...both(2, 6, 0, h, -l, 4 - l), ...both(2, 6, 0, h, 2, 6), [-2, 2, h + 5, h + 16, -l - 4, -l],
    [-6, 6, h + 6, h + 17, 5, 15], [-3, 3, h + 7, h + 11, 15, 20], ...(s % 2 ? both(6, 9, h + 6, h + 15, 6, 11) : both(2, 6, h + 17, h + 21, 6, 10)),
  ]); },
  // A sitting cat, tail curled round it or, in size 1, straight up behind.
  cat: s => build([0.9, 1.02, 1.16, 1.22][s], [
    [-8, 8, 0, 9, -9, 4], [-5, 5, 9, 17, -5, 4], ...both(1.5, 5, 0, 4, 4, 8), [-7, 7, 16, 26, -5, 7], [-3, 3, 17, 20, 7, 10], ...both(3, 7, 26, 30, -1, 3),
    ...(s % 2 ? [[-2, 2, 0, 4, -13, -9], [-2, 2, 0, 22, -17, -13]] : [[4, 8, 0, 4, -13, -9], [8, 12, 0, 4, -13, 6]]),
  ]),
  // A whale with an open mouth, its tail up, blowing water.
  whale: s => { const l = [0, 4, 0, 4][s]; return side([0.94, 0.98, 1.12, 1.22][s], [
    [-6, 6, 0, 13, -7, 13], [-4, 4, 3, 11, -13 - l, -7], [-4, 4, 6, 15, -18 - l, -13 - l], [-9, 9, 15, 18, -20 - l, -13 - l], ...both(6, 11, 1, 4, -2, 4),
    [-2, 2, 13, 17, 1, 5], ...(s % 2 ? [[-2, 2, 17, 20, -3, 9]] : [[-6, 6, 17, 20, 1, 5]]),
  ], [[-6, 6, 4, 7, 8, 13]]); },
  // A bath duck. Size 1 has a longer neck.
  duck: s => { const n = [9, 13, 9, 13][s]; return side([0.98, 1.06, 1.24, 1.28][s], [
    [-7, 7, 0, 6, -10, 12], [-7, 7, 6, 9, -10, 9], [-4, 4, 5, 13, -14, -7], ...both(7, 10, 3, 7, -7, 4), [-3, 3, 6, n + 1, 1, 8], [-5, 5, n, n + 10, -1, 9], [-3, 3, n + 3, n + 6, 9, 14],
  ]); },
  // A rocket with four fins. Size 1 has two boosters instead of side fins.
  rocket: s => build([0.94, 0.96, 1.14, 1.18][s], [
    ...drum(4, 0, 4, 2), ...drum(7, 4, 23), ...drum(5, 23, 27, 2), [-2, 2, 27, 32, -2, 2], ...[-1, 1].map(i => [-2, 2, 0, 12, Math.min(7 * i, 12 * i), Math.max(7 * i, 12 * i)]),
    ...(s % 2 ? [-1, 1].flatMap(i => [[10 * i - 3, 10 * i + 3, 0, 14, -3, 3], [9 * i - 2, 9 * i + 2, 14, 18, -2, 2]]) : both(7, 12, 0, 12, -2, 2)),
  ]),
  // A car. Size 1 is a longer one with a rear wing.
  car: s => { const l = [15, 18, 15, 18][s]; return side([0.98, 0.96, 1.22, 1.16][s], [
    [-7, 7, 3, 9, -l, l], [-7, 7, 9, 15, -9, 5], ...both(4, 10, 0, 6, 5 - l, 11 - l), ...both(4, 10, 0, 6, l - 11, l - 5),
    ...(s % 2 ? [...both(3, 7, 9, 13, -l, 4 - l), [-7, 7, 13, 16, -l - 1, 5 - l]] : []),
  ]); },
  // A lorry with a box on the back. Size 1 has a long bonnet and exhaust pipes.
  truck: s => side([0.88, 0.94, 1.08, 1.14][s], [
    [-7, 7, 3, 17, -16, 3], ...[-14, -6, 8].flatMap(z => both(4, 10, 0, 6, z, z + 6)),
    ...(s % 2 ? [[-7, 7, 3, 14, 3, 9], [-7, 7, 3, 9, 9, 17], ...both(3, 7, 14, 21, 3, 7)] : [[-7, 7, 3, 9, 3, 16], [-7, 7, 9, 13, 3, 12]]),
  ]),
  // A tug with a tall bow, a wheelhouse and a funnel. Size 1 is longer, with two funnels.
  boat: s => { const l = [12, 17, 12, 17][s]; return side([1.08, 1.1, 1.34, 1.34][s], [
    [-7, 7, 0, 7, -l, 8], [-4, 4, 0, 10, 8, 12], [-4, 4, 4, 10, 12, 16], [-7, 7, 7, 10, 4, 8], ...(s % 2 ? [[-4, 4, 7, 14, -15, 0], [-2, 2, 14, 21, -13, -9], [-2, 2, 14, 21, -6, -2]] : [[-4, 4, 7, 11, -10, 1], [-4, 4, 11, 17, -4, 1], [-2, 2, 11, 21, -10, -6]]),
  ]); },
  // A teapot. Size 1 is a tall coffee pot.
  teapot: s => { const h = [14, 19, 14, 19][s], r = [9, 8, 9, 8][s]; return build([0.96, 1.04, 1.22, 1.24][s], [
    ...drum(r, 0, h), ...drum(r - 3, h, h + 3), [-2, 2, h + 3, h + 7, -2, 2], [r, r + 6, 3, 7, -2, 2], [r + 3, r + 7, 3, h - 1, -2, 2], [-r - 7, -r, 2, h - 1, -2, 2],
  ], [[-r - 4, -r, 5, h - 4, -2, 2]]); },
  // A toadstool. Size 1 has a small one growing beside it.
  mushroom: s => build([0.9, 0.92, 1.12, 1.1][s], [
    ...drum(7, 0, 3), ...drum(4, 3, 12, 2), ...drum(12, 12, 17), ...drum(9, 17, 21), ...drum(5, 21, 24, 2), ...(s % 2 ? [[7, 17, 0, 3, -4, 4], [12, 16, 3, 6, -2, 2], ...drum(5, 6, 10, 2, 14)] : []),
  ]),
  // A fir tree. Size 1 is taller and slimmer, in a pot.
  tree: s => { const h = [4, 5, 4, 5][s], y = [5, 8, 5, 8][s]; return build([1.02, 0.98, 1.24, 1.2][s], [
    [-3, 3, 0, y, -3, 3], ...(s % 2 ? drum(6, 0, 4, 2) : []),
    ...[[10, 5], [8, 4], [5, 2]].flatMap(([r, neck], i) => [...drum(r, y + i * (h + 3), y + i * (h + 3) + h, i < 2 ? 3 : 2), [-neck, neck, y + i * (h + 3) + h, y + (i + 1) * (h + 3), -neck, neck]]),
  ]); },
  // A crown with four thick points at the sides, or at the corners in size 1.
  crown: s => { const a = [17, 19, 17, 19][s], r = s % 2 ? 4 : 0; return build([0.88, 0.95, 1.04, 1.1][s], [
    ...drum(13, 0, 9), ...(r ? [...both(5, 10, 0, a, 5, 10), ...both(5, 10, 0, a, -10, -5)] : [...both(8, 13, 9, a, -4, 4), [-4, 4, 9, a, 8, 13], [-4, 4, 9, a, -13, -8]]),
  ], drum(8, 0, 9)); },
  // A chair with a slatted back. Size 1 has arms.
  chair: s => build([1.06, 1.16, 1.3, 1.28][s], [
    [-8, 8, 8, 12, -8, 8], ...both(4, 8, 0, 8, -8, -4), ...both(4, 8, 0, 8, 4, 8), [-8, 8, 12, 28, -8, -4], ...(s % 2 ? [...both(5, 8, 12, 16, 4, 8), ...both(5, 8, 16, 19, -4, 8)] : []),
  ], s % 2 ? [[-4, 4, 21, 25, -8, -4]] : [[-5, 5, 15, 18, -8, -4], [-5, 5, 21, 24, -8, -4]]),
  // An anvil. Size 1 has a longer horn and a taller waist.
  anvil: s => { const l = [0, 3, 0, 3][s]; return build([1.04, 1.1, 1.26, 1.28][s], [
    [-9, 9, 0, 4, -7, 7], [-5, 5, 4, 10 + l, -4, 4], [-9, 9, 10 + l, 17 + l, -6, 6], [-14, -9, 13 + l, 17 + l, -6, 6], [9, 14, 11 + l, 17 + l, -4, 4], [14, 18 + l, 13 + l, 17 + l, -2, 2],
  ]); },
  // A cup with two handles on a stand. Size 1 is slimmer, on a taller stand.
  trophy: s => { const r = [9, 8, 9, 8][s], h = [10, 15, 10, 15][s]; return build([0.88, 0.94, 1.04, 1.18][s], [
    ...drum(7, 0, 4, 0), [-2, 2, 4, h, -2, 2], ...drum(r - 3, h - 2, h + 2, 2), ...drum(r, h + 2, h + 14), ...both(r, r + 7, h + 2, h + 13, -2, 2),
  ], [...drum(r - 3, h + 8, h + 14, 2), ...both(r, r + 4, h + 5, h + 10, -2, 2)]); },
  // A sword stuck in a rock. Size 1 has a longer blade in a smaller rock.
  sword: s => { const [w, h] = [[9, 29], [7, 34], [9, 29], [7, 34]][s]; return build([0.9, 1.08, 1.18, 1.28][s], [
    [-w, w, 0, 6, -8, 8], [-w - 3, 1, 0, 10, -4, 5], [-5, w, 6, 14, -7, 2], [-4, 4, 12, h, -2, 2], [-10, 10, h, h + 3, -2, 2], ...both(7, 10, h - 3, h, -2, 2), [-2, 2, h + 3, h + 9, -2, 2], [-4, 4, h + 9, h + 12, -2, 2],
  ]); },
  // A heart, thick enough to stand up. Only level 210 has it, so it comes last.
  heart: s => { const [b, d] = [[4, 10], [4, 13], [5, 12], [5, 16]][s], rows = ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', '.XX.XX.'];
    return solid(7 * b, 6 * b, d, (x, y) => rows[y / b | 0][x / b | 0] === 'X'); },
};
