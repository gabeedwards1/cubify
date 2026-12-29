// Buildings are put together from boxes. x and z are the middle of a box, y is its underside.
// Keep all widths of one building odd (with whole x and z) so that both halves match.
const box = (w, h, d, x = 0, y = 0, z = 0) => [{ w, h, d, x, y, z }];
// A box with its four upright corners cut away by k.
const round = (w, h, d, k, x = 0, y = 0, z = 0) => [...box(w, h, d - 2 * k, x, y, z), ...box(w - 2 * k, h, d, x, y, z)];
const cut = parts => parts.map(p => ({ ...p, gone: true }));
const pair = parts => [...parts, ...parts.map(p => ({ ...p, x: -p.x }))]; // also on the other side, left and right
const four = parts => [...pair(parts), ...pair(parts.map(p => ({ ...p, z: -p.z })))]; // in all four corners
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
// A pointed roof in steps of 3, its ridge running front to back.
const gable = (w, d, x, y, z) => times(Math.floor((w + 3) / 6), i => box(w - 6 * i, 3, d, x, y + 3 * i, z));
// Adds and cuts the boxes in the order given.
const build = (...parts) => {
  const all = new Map();
  for (const { w, h, d, x, y, z, gone } of parts.flat()) {
    const a = Math.ceil(x - w / 2), c = Math.ceil(z - d / 2);
    for (let i = a; i < a + w; i++) for (let j = y; j < y + h; j++) for (let k = c; k < c + d; k++)
      if (gone) all.delete(`${i},${j},${k}`); else all.set(`${i},${j},${k}`, [i, j, k]);
  }
  return [...all.values()];
};

export default {
  // Four corner towers, a tall keep in the middle and a gate.
  castle: s => {
    const b = [17, 19, 21, 23][s], t = [5, 7, 7, 9][s], k = [7, 7, 9, 9][s], h = [8, 7, 9, 8][s], o = (b - t) / 2 + 3, up = [13, 11, 15, 12][s];
    return build(box(b, h, b), pair(box(t, up, t, o, 0, o)), pair(box(t, s % 2 ? up + 5 : up, t, o, 0, -o)), box(k, [18, 16, 22, 18][s], k), cut(box(5, 5, 3, 0, 0, Math.floor(b / 2) - 1)));
  },
  // A road on two tall towers with a walkway high between them.
  bridge: s => {
    const l = [35, 39, 43, 45][s], d = [7, 7, 9, 9][s], t = [8, 9, 10, 11][s], h = [20, 22, 25, 26][s];
    return build(box(l, 3, d, 0, 7), pair(box(7, h, d + 4, t)), box(2 * t, 3, d - 2, 0, h - 6), pair(box(3, 4, d - 2, t, h)),
      s % 2 ? pair([...box(3, 8, 3, t + 5, 10), ...box(3, 4, 3, t + 8, 10)]) : []);
  },
  // Steps, a row of columns and a pointed roof.
  temple: s => {
    const w = 21, h = [8, 8, 9, 9][s], b = [4, 9, 13, 17][s], d = b + 9, m = 4.5, o = b / 2 + 7.5;
    return build(box(w, 3, d, 0, 0, m), s ? box(w - 6, 3, 3, 0, 0, o + 3) : [], box(w, h, b, 0, 3), times(4, i => box(3, h, 3, 6 * i - 9, 3, o)), gable(w, d, 0, h + 3, m));
  },
  // Wide roofs stacked on narrow floors.
  pagoda: s => {
    const w = [[19, 15, 11], [19, 17, 13, 11], [23, 19, 15, 11], [23, 19, 17, 13, 9]][s], f = [5, 4, 4, 4][s];
    return build(times(w.length, i => [...box(w[i] - 6, f, w[i] - 6, 0, i * (f + 3)), ...box(w[i], 3, w[i], 0, i * (f + 3) + f)]), box(3, 5, 3, 0, w.length * (f + 3)));
  },
  // Towers of many heights with streets between them.
  skyline: s => {
    const a = [7, 7, 9, 9][s], b = [7, 9, 9, 11][s], h = [15, 17, 18, 22][s], g = [5, 5, 5, 6][s], w = a + b + g, l = (a - w) / 2, r = (w - b) / 2;
    return build(box(w, 3, w), box(a, h, a, l, 3, l), box(a - 4, 6, a - 4, l, h + 3, l), box(b, h - 5, a, r, 3, l), box(a, s % 2 ? 3 : 6, b, l, 3, r), box(b, s % 2 ? 6 : 3, b, r, 3, r));
  },
  // A tower on a rock, with a balcony, a lamp and a small house.
  lighthouse: s => {
    const w = [21, 21, 25, 27][s], h = [8, 15, 15, 17][s], x = -4, z = -4;
    return build(round(w, 4, w, 4), round(13, 5, 13, 3, x, 4, z), round(9, h, 9, 3, x, 9, z), round(13, 3, 13, 3, x, h + 9, z), box(5, 4, 5, x, h + 12, z), box(9, 3, 9, x, h + 16, z), box(3, 3, 3, x, h + 19, z),
      s % 2 ? [...box(7, 5, 7, 6, 4, 5), ...gable(7, 7, 6, 9, 5)] : box(7, 6, 7, 5, 4, 5));
  },
  // Two rows of arches carrying a water channel.
  aqueduct: s => {
    const n = [2, 2, 3, 3][s], p = [11, 13, 11, 12][s], h = [8, 11, 8, 10][s], u = [5, 6, 5, 6][s], d = 9, l = n * p + 5;
    const row = f => times(n + 1, i => f((i - n / 2) * p));
    return build(row(x => box(5, h, d, x)), box(l, 4, d, 0, h), row(x => box(5, u, d - 4, x, h + 4)), box(l, 5, d - 2, 0, h + u + 4), cut(box(l, 3, 3, 0, h + u + 6)));
  },
  // Rows of seats around a field, with four lamp posts.
  stadium: s => {
    const w = [23, 29, 29, 33][s], d = [19, 19, 25, 25][s], n = s ? 3 : 2, ring = (i, y, h) => round(w - 6 * i, h, d - 6 * i, 4, 0, y);
    const post = [w / 2 - 2.5, d / 2 - 2.5];
    return build(ring(0, 0, 3 * n), times(n - 1, i => cut(ring(i + 1, 3 * (n - 1 - i), 3))), s % 2 ? cut(box(5, 6, d, 0, 3, d / 2)) : [],
      four([...box(3, 17, 3, post[0], 0, post[1]), ...box(5, 3, 5, post[0], 17, post[1])]));
  },
  // A house with a pointed roof, a chimney and a porch or a side wing.
  house: s => {
    const w = [15, 15, 19, 19][s], d = [15, 17, 19, 21][s], h = [9, 7, 10, 9][s];
    return build(box(w, h, d), gable(w + 6, d + 4, 0, h, 0), box(5, h + 13, 5, w / 2 - 0.5, 0, -3),
      s % 2 ? [...box(11, h - 1, 9, -w / 2 - 4.5), ...box(13, 3, 13, -w / 2 - 5.5, h - 1)] : box(9, 3, 5, 0, 0, d / 2 + 2.5), cut(box(5, 6, 3, 0, s % 2 ? 0 : 3, d / 2 - 1.5)));
  },
  // A Japanese gate: two posts, small helper posts and a roof beam with raised ends.
  torii: s => {
    const x = [8, 9, 10, 12][s], h = [14, 19, 20, 24][s], l = 2 * x + 17, d = [7, 7, 9, 9][s];
    return build(pair(box(5, h, 5, x)), four(box(3, 10, 3, x, 0, 8)), pair(box(3, 3, 17, x, 6)), box(2 * x + 11, 3, 3, 0, h - 7), box(l - 6, 3, 5, 0, h), box(l, 3, d, 0, h + 3), pair(box(6, 3, d, l / 2 - 3, h + 6)));
  },
  // Thick walls around an open yard, with corner towers and a gate.
  fortress: s => {
    const w = [19, 21, 23, 25][s], h = [7, 7, 9, 8][s], t = [7, 7, 7, 9][s], k = [5, 5, 5, 7][s], o = (w - t) / 2 + 2;
    return build(box(w, h, w), cut(box(w - 6, h, w - 6, 0, 3)), four(box(t, h + 4, t, o, 0, o)), s % 2 ? box(k, h + 6, k) : [], cut(box(5, s === 2 ? 3 : h, 5, 0, 3, w / 2 - 2.5)));
  },
  // A hall with a saw-tooth roof, chimneys and a loading bay.
  factory: s => {
    const n = [2, 3, 3, 3][s], d = [15, 13, 17, 21][s], h = [8, 7, 8, 9][s], l = 9 * n, c = [21, 22, 25, 27][s];
    return build(box(l, h, d), times(n, i => [...box(3, 6, d, 9 * i - l / 2 + 1.5, h), ...box(6, 3, d, 9 * i - l / 2 + 3, h)]),
      times(s % 2 ? 2 : 1, i => box(5, c - 5 * i, 5, l / 2 + 2.5, 0, 9 * i - d / 2 + 2.5)), s % 2 ? [] : box(5, 4, 7, l / 2 + 2.5, 0, d / 2 - 3.5));
  },
  // A round tank on four legs.
  watertower: s => {
    const w = [17, 17, 21, 23][s], t = [8, 10, 9, 11][s], h = [12, 13, 14, 15][s], o = w / 2 - 3.5;
    return build(four(box(3, h, 3, o, 0, o)), four(box(5, 3, 5, o, 0, o)), box(3, h, 3), round(w, t, w, 4, 0, h), round(w - 6, 3, w - 6, 3, 0, h + t), box(3, 3, 3, 0, h + t + 3));
  },
  // A stepped pyramid with a stair up every side and a small temple on top.
  mayan: s => {
    const w = [21, 21, 27, 27][s], h = [3, 4, 3, 4][s], n = [3, 3, 4, 4][s], q = [5, 7, 5, 7][s];
    return build(times(n, i => [...box(w - 6 * i, h, w - 6 * i, 0, h * i), ...box(q, h, w - 6 * i + 6, 0, h * i), ...box(w - 6 * i + 6, h, q, 0, h * i)]),
      box(w - 6 * n + 2, 5, w - 6 * n + 2, 0, h * n), box(w - 6 * n + 4, 3, w - 6 * n + 4, 0, h * n + 5));
  },
  // A deck on four legs in the sea, with a drill tower, a crane and a cabin or landing pad.
  oilrig: s => {
    const w = [19, 21, 23, 25][s], h = [7, 9, 11, 13][s], o = w / 2 - 3.5, y = h + 3, c = w / 2 - 2.5, m = 6 - w / 2;
    return build(four(box(5, h, 5, o, 0, o)), box(3, h, 3), box(w, 3, w, 0, h), box(11, 5, 11, m, y, m), box(7, 6, 7, m, y + 5, m), box(3, 7, 3, m, y + 11, m),
      box(3, 8, 3, c, y, c), box(13, 3, 3, c + 2, y + 8, c), s % 2 ? box(9, 3, 9, -c, y, c) : box(7, 4, 5, -c + 1, y, c));
  },
};
