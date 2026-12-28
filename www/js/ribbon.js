// The shape of an arrow: a flat strip lying on the surface, folded over edges.
import * as THREE from '../vendor/three.module.min.js';
import { DIRS } from './engine.js';

export const LIFT = 0.02;
const HALF = 0.2, HEAD_HALF = 0.43, HEAD_LEN = 0.74, TIP = 0.4;
export const v3 = d => new THREE.Vector3(...DIRS[d]);

// The line an arrow travels along. Position u = i is the middle of cell i, one unit per cell.
export class Route {
  constructor(board, links) {
    this.knots = [];
    links.forEach((l, i) => {
      const { p, n } = board.cells[l.cell], N = v3(n);
      const mid = new THREE.Vector3(...p).addScaledVector(N, 0.5 + LIFT);
      const T0 = v3(l.from), T1 = v3(l.to);
      if (i === 0) this.knots.push({ u: -0.5, pos: mid.clone().addScaledVector(T0, -0.5), T: T0, N });
      if (l.from !== l.to) {
        this.knots.push({ u: i, pos: mid, T: T0, T1, N, turn: true });
      }
      const s = i < links.length - 1 ? board.steps[l.cell][l.to] : null;
      const lift = s?.bend === 'out' ? LIFT : s?.bend === 'in' ? -LIFT : 0;
      const next = s && s.bend !== 'flat' ? board.cells[s.cell].n : n;
      this.knots.push({ u: i + 0.5, pos: mid.clone().addScaledVector(T1, 0.5 + lift), T: T1, N,
        after: s && s.bend !== 'flat' ? { T: v3(s.dir), N: v3(next) } : null });
    });
  }
  at(u) {
    const K = this.knots;
    let lo = 0, hi = K.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (K[m].u <= u) lo = m; else hi = m - 1; }
    const k = K[lo], T = k.after?.T ?? k.T1 ?? k.T, N = k.after?.N ?? k.N;
    return { pos: k.pos.clone().addScaledVector(T, u - k.u), T, N };
  }
  shape(tail, tip, both) {
    const pos = [], idx = [];
    const vert = v => { pos.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
    let last = null;
    const pair = (l, r) => {
      const a = vert(l), b = vert(r);
      if (last) idx.push(last[0], last[1], a, a, last[1], b);
      last = [a, b];
    };
    const across = (c, T, N, w) => {
      const B = new THREE.Vector3().crossVectors(N, T);
      pair(c.clone().addScaledVector(B, w), c.clone().addScaledVector(B, -w));
    };
    const start = both ? tail + HEAD_LEN - 0.02 : tail + HALF, end = tip - HEAD_LEN + 0.02;
    const s = this.at(start);
    if (!both) for (const t of [0.08, 0.35, 0.7, 1.05, 1.35]) // round end
      across(s.pos.clone().addScaledVector(s.T, -HALF * Math.cos(t)), s.T, s.N, HALF * Math.sin(t));
    across(s.pos, s.T, s.N, HALF);
    for (const k of this.knots) {
      if (k.u <= start + 1e-4 || k.u >= end - 1e-4) continue;
      if (!k.turn) { across(k.pos, k.T, k.N, HALF); continue; }
      // Square inside corner, rounded outside corner.
      const side = new THREE.Vector3().crossVectors(k.N, k.T).dot(k.T1) > 0 ? 1 : -1;
      const inner = k.pos.clone().addScaledVector(k.T1, HALF).addScaledVector(k.T, -HALF);
      for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * Math.PI / 2;
        const outer = k.pos.clone().addScaledVector(k.T1, -HALF * Math.cos(a)).addScaledVector(k.T, HALF * Math.sin(a));
        side > 0 ? pair(inner, outer) : pair(outer, inner);
      }
    }
    const e = this.at(end);
    across(e.pos, e.T, e.N, HALF);
    const head = (u, sign) => {
      const { pos: c, T, N } = this.at(u), B = new THREE.Vector3().crossVectors(N, T);
      const F = T.clone().multiplyScalar(sign), S = B.clone().multiplyScalar(sign), r = 0.06;
      const P = (f, x) => vert(c.clone().addScaledVector(F, f).addScaledVector(S, x));
      // A triangle with its three points softened.
      const ring = [P(0, HEAD_HALF - r), P(r, HEAD_HALF), P(r * 2.2, HEAD_HALF - r * 0.6), P(HEAD_LEN - r, r * 0.8), P(HEAD_LEN, 0),
        P(HEAD_LEN - r, -r * 0.8), P(r * 2.2, -HEAD_HALF + r * 0.6), P(r, -HEAD_HALF), P(0, -HEAD_HALF + r)];
      for (let i = 1; i < ring.length - 1; i++) idx.push(ring[0], ring[i + 1], ring[i]);
    };
    head(tip - HEAD_LEN, 1);
    if (both) head(tail + HEAD_LEN, -1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }
}
export const ends = (links, both) => [both ? -TIP : -0.42, links.length - 1 + TIP];
