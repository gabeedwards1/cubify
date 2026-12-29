// Draws the board and acts out moves.
import * as THREE from '../vendor/three.module.min.js';
import { Route, ends, v3 } from './ribbon.js';

const COLORS = {
  ink: 0x101114, both: 0x0f9d58, red: 0xe5203a, blue: 0x2470f0, ghost: 0xffffff,
  glass: 0xffffff, edge: 0xb9c0dc, slide: 0xffc21a, dot: 0xe5203a, turn: 0x2470f0,
};
const LIGHT = new THREE.Color(0x8fc0ff); // the hint pulse swings between blue and this
const ease = t => 1 - (1 - t) ** 3;
// Drawn in this order: ghosts of the far side, glass, then the arrows facing you.
const GHOST = 1, GLASS = 2, INK = 3, FLYING = 4;

// Black arrows fade a little with distance, which helps tell near sides from far ones.
const inkMaterial = (color, near, far) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(color) }, near, far, sky: { value: new THREE.Color(0xdfeaf3) }, alpha: { value: 1 } },
  vertexShader: 'varying float d; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); d = -v.z; gl_Position = projectionMatrix * v; }',
  fragmentShader: `uniform vec3 color, sky; uniform float near, far, alpha; varying float d;
    void main(){ gl_FragColor = vec4(mix(color, sky, .75 * smoothstep(near, far, d)), alpha);
    #include <colorspace_fragment>
    }`,
  transparent: true, side: THREE.FrontSide,
});

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2.5));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 400);
    this.near = { value: 0 };
    this.far = { value: 1 };
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.spin = new THREE.Vector2();
    this.zoom = 1;
    this.jobs = new Set();
    this.dirty = true;
    this.ghost = true;
    this.hinted = null;
    this.last = performance.now();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = now => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
    };
    requestAnimationFrame(loop);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.frame();
  }
  // Cubes come a little closer to fill the width. Other shapes reach out further, so they get their full room.
  frame() {
    const r = this.radius ?? 4, half = (this.camera.fov / 2) * Math.PI / 180;
    const close = this.game?.level.plan.shape === 'cube' ? 0.92 : 1;
    const fit = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    this.camera.position.set(0, 0, close * r / Math.sin(fit) / this.zoom);
    const z = this.camera.position.z;
    this.near.value = z + r * 0.05;
    this.far.value = z + r * 1.05;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  // How the cube is held: its turn and zoom. While it spins in, the turn it will end on.
  pose() {
    return { turn: (this.settling ?? this.pivot.quaternion).toArray().map(v => +v.toFixed(4)), zoom: +this.zoom.toFixed(3) };
  }
  load(game, pose) {
    this.jobs.clear();
    this.hinted = null;
    this.pivot.clear();
    this.game = game;
    const { board } = game.level;
    this.root = new THREE.Group();
    const box = new THREE.Box3();
    for (const p of board.blocks) { box.expandByPoint(new THREE.Vector3(...p)); }
    const mid = box.getCenter(new THREE.Vector3());
    // Reach of the farthest corner, so plus shapes fill the screen as well as cubes do.
    this.radius = Math.max(...board.blocks.map(b =>
      Math.hypot(...b.map((v, i) => Math.abs(v - mid.getComponent(i)) + 0.5))));
    this.root.position.copy(mid).negate();
    this.pivot.add(this.root);
    this.pivot.quaternion.setFromEuler(new THREE.Euler(0.3, -0.785, 0));
    if (pose) this.pivot.quaternion.fromArray(pose.turn).normalize();
    this.pivot.scale.setScalar(1);
    this.zoom = pose?.zoom ?? 1;
    this.spin.set(0, 0);
    this.buildBody(game.level);
    this.ghostInk = new THREE.MeshBasicMaterial({ color: COLORS.ghost, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    this.meshes = game.arrows.map(a => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), inkMaterial(this.colorOf(a), this.near, this.far));
      const ghost = new THREE.Mesh(mesh.geometry, this.ghostInk);
      mesh.renderOrder = INK;
      ghost.renderOrder = GHOST;
      ghost.visible = this.ghost;
      mesh.userData.ghost = ghost;
      mesh.frustumCulled = ghost.frustumCulled = false;
      mesh.add(ghost);
      mesh.visible = !a.gone;
      this.root.add(mesh);
      if (!a.gone) this.rest(a, mesh);
      return mesh;
    });
    this.frame();
    this.appear();
  }

  buildBody({ board, slides, dots, turns }) {
    const pos = [], nrm = [], idx = [], grid = [];
    board.cells.forEach(({ p, n }, c) => {
      const N = v3(n), U = v3((n + 2) % 6 & ~1), V = new THREE.Vector3().crossVectors(N, U);
      const o = new THREE.Vector3(...p).addScaledVector(N, 0.5), base = c * 4;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(...o.clone().addScaledVector(U, a / 2).addScaledVector(V, b / 2).toArray());
        nrm.push(...N.toArray());
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      board.steps[c].forEach((s, d) => {
        if (!s || s.bend === 'flat') return;
        const D = v3(d), A = new THREE.Vector3().crossVectors(N, D), e = o.clone().addScaledVector(D, 0.5);
        grid.push(...e.clone().addScaledVector(A, 0.5).toArray(), ...e.clone().addScaledVector(A, -0.5).toArray());
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    this.body = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COLORS.glass, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    this.body.renderOrder = GLASS;
    this.root.add(this.body);
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    const frame = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: COLORS.edge, transparent: true, opacity: 0.6 }));
    frame.renderOrder = GLASS;
    this.root.add(frame);
    this.setGhost(this.ghost);

    const Z = new THREE.Vector3(0, 0, 1), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    const place = (c, lift) => {
      const { p, n } = board.cells[c], N = v3(n);
      return M.compose(new THREE.Vector3(...p).addScaledVector(N, 0.5 + lift), new THREE.Quaternion().setFromUnitVectors(Z, N), one);
    };
    const flat = (shape, color, order = GLASS) => {
      const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.renderOrder = order + 0.5;
      this.root.add(m);
      return m;
    };
    for (const c of dots) {
      flat(new THREE.RingGeometry(0.28, 0.4, 28), COLORS.dot).applyMatrix4(place(c, 0.01));
      flat(new THREE.CircleGeometry(0.15, 24), COLORS.dot).applyMatrix4(place(c, 0.01));
    }
    for (const [c, d] of turns) {
      const N = v3(board.cells[c].n), D = v3(d), S = new THREE.Vector3().crossVectors(N, D);
      flat(new THREE.CircleGeometry(0.42, 32), COLORS.turn).applyMatrix4(place(c, 0.01));
      const s = new THREE.Shape();
      [[-0.2, -0.16], [0.02, 0], [-0.2, 0.16], [0, 0.16], [0.25, 0], [0, -0.16]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      flat(new THREE.ShapeGeometry(s), 0xffffff, GLASS + 0.1).applyMatrix4(new THREE.Matrix4().makeBasis(D, S, N)
        .setPosition(new THREE.Vector3(...board.cells[c].p).addScaledVector(N, 0.515)));
    }
    for (const r of slides) {
      const run = board.runs[r], { dir } = run[0];
      const N = v3(board.cells[run[0].cell].n), D = v3(dir), A = new THREE.Vector3().crossVectors(N, D);
      const a = new THREE.Vector3(...board.cells[run[0].cell].p), b = new THREE.Vector3(...board.cells[run[run.length - 1].cell].p);
      const len = a.distanceTo(b) + 1;
      flat(new THREE.BoxGeometry(1, 1, 1), COLORS.slide).applyMatrix4(new THREE.Matrix4().makeBasis(
        A.clone().multiplyScalar(len), D.clone().multiplyScalar(0.24), N.clone().multiplyScalar(0.24))
        .setPosition(a.add(b).multiplyScalar(0.5).addScaledVector(N, 0.39).addScaledVector(D, 0.39)));
    }
  }

  setGhost(on) {
    this.ghost = on;
    if (this.body) this.body.material.opacity = on ? 0.14 : 0.94;
    for (const m of this.meshes ?? []) m.userData.ghost.visible = on;
    this.dirty = true;
  }
  colorOf(a) { return a.red ? COLORS.red : a.both ? COLORS.both : COLORS.ink; }
  tint(mesh, color) { mesh.material.uniforms.color.value.set(color); this.dirty = true; }
  paint(a) { this.tint(this.meshes[a.id], this.colorOf(a)); }
  setShape(mesh, route, tail, tip, both) {
    mesh.geometry.dispose();
    mesh.geometry = mesh.userData.ghost.geometry = route.shape(tail, tip, both);
    this.dirty = true;
  }
  rest(a, mesh) {
    this.setShape(mesh, new Route(this.game.level.board, a.links), ...ends(a.links, a.both), a.both);
  }

  // ---------- motion ----------
  animate(seconds, step, done) {
    let t = 0;
    const job = dt => {
      t = Math.min(1, t + dt / seconds);
      step(t);
      if (t < 1) return;
      this.jobs.delete(job);
      done?.();
    };
    job.finish = () => { step(1); this.jobs.delete(job); done?.(); };
    this.jobs.add(job);
    return job;
  }
  // Acts out a result from Game.tap.
  play(move) {
    const { arrow, links, path, end } = move, mesh = this.meshes[arrow.id];
    if (this.hinted === arrow.id) this.glow(null);
    mesh.userData.job?.finish();
    const board = this.game.level.board, route = new Route(board, [...links, ...path]);
    const [tail, tip] = ends(links, arrow.both), size = Math.max(7, this.radius * 1.15);
    const at = s => this.setShape(mesh, route, tail + s, tip + s, arrow.both);
    if (end === 'blocked') {
      this.tint(mesh, COLORS.red);
      const reach = path.length + 0.14, time = 0.07 + 0.014 * path.length;
      mesh.userData.job = this.animate(time * 2.6, t => at(reach * (t < 0.38 ? t / 0.38 : 1 - ease((t - 0.38) / 0.62))), () => this.rest(arrow, mesh));
      return time;
    }
    if (end === 'stop') {
      this.tint(mesh, this.colorOf(arrow));
      mesh.userData.job = this.animate(0.1 + 0.016 * path.length, t => at(path.length * ease(t)), () => this.rest(arrow, mesh));
      return 0;
    }
    // Leaving: a blue flash for the first tenth of a second, then black, speeding up off the screen.
    mesh.renderOrder = FLYING;
    mesh.material.side = THREE.DoubleSide;
    mesh.material.uniforms.near = { value: 1e6 };
    mesh.material.uniforms.far = { value: 2e6 };
    mesh.userData.ghost.visible = false;
    const base = new THREE.Color(arrow.both ? COLORS.both : COLORS.ink), blue = new THREE.Color(COLORS.blue);
    const total = path.length + links.length + size * 3.2, seconds = 0.95;
    mesh.userData.job = this.animate(seconds, t => {
      const now = t * seconds;
      at(total * (0.42 * t + 0.58 * t * t));
      mesh.material.uniforms.color.value.copy(base).lerp(blue, Math.max(0, now < 0.09 ? now / 0.09 : 1 - (now - 0.09) / 0.14));
    }, () => { mesh.visible = false; });
    return 0;
  }
  // The eraser: the arrow fades where it lies.
  wipe(arrow) {
    const mesh = this.meshes[arrow.id];
    if (this.hinted === arrow.id) this.glow(null);
    mesh.userData.job?.finish();
    this.tint(mesh, COLORS.blue);
    mesh.userData.ghost.visible = false;
    mesh.userData.job = this.animate(0.35, t => { mesh.material.uniforms.alpha.value = 1 - t; }, () => { mesh.visible = false; });
  }
  appear() {
    const q = this.pivot.quaternion.clone(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.settling = q;
    this.animate(0.7, t => {
      const e = ease(t);
      this.pivot.scale.setScalar(0.6 + 0.4 * e);
      this.pivot.quaternion.copy(q).premultiply(turn.setFromAxisAngle(up, (1 - e) * -1.4));
    }, () => { this.settling = null; });
  }
  leave(done) {
    const up = new THREE.Vector3(0.2, 1, 0).normalize();
    this.animate(0.75, t => {
      this.pivot.rotateOnWorldAxis(up, 0.05 + t * 0.25);
      this.pivot.scale.setScalar(Math.max(0.001, t < 0.3 ? 1 + t * 0.4 : 1.12 * (1 - ((t - 0.3) / 0.7) ** 2)));
    }, done);
  }
  // While a finger rests on the cube: the arrow it would play is blue and the rest step back. null ends it.
  preview(id) {
    for (const a of this.game.arrows) if (!a.gone) {
      this.paint(a);
      this.meshes[a.id].material.uniforms.alpha.value = id === null || id === a.id ? 1 : 0.22;
    }
    if (id !== null) this.tint(this.meshes[id], COLORS.blue);
  }
  // Brings an arrow round to the front and starts it pulsing blue.
  point(id) {
    const a = this.game.arrows[id], cells = this.game.level.board.cells;
    const head = cells[a.links[a.links.length - 1].cell];
    const mid = new THREE.Vector3();
    for (const l of a.links) mid.add(v3(cells[l.cell].n));
    mid.multiplyScalar(0.5 / a.links.length).add(v3(head.n)).normalize();
    // On stepped shapes another part may be in the way: pick the side that shows most of the arrow.
    const sides = [mid.clone()];
    if (this.game.level.plan.shape !== 'cube') for (let i = 0; i < 160; i++) { // evenly spread over a sphere
      const y = 1 - (i + 0.5) / 80, turn = i * 2.39996;
      sides.push(new THREE.Vector3(Math.cos(turn) * Math.sqrt(1 - y * y), y, Math.sin(turn) * Math.sqrt(1 - y * y)));
    }
    // Looks along a line for blocks in the way. Much quicker than asking three.js on big shapes.
    const key = (x, y, z) => (x * 128 + y) * 128 + z, solid = new Set(this.game.level.board.blocks.map(b => key(...b)));
    const covered = (from, way) => {
      for (let t = 0.1; t < this.radius * 2; t += 0.1)
        if (solid.has(key(Math.round(from.x + way.x * t), Math.round(from.y + way.y * t), Math.round(from.z + way.z * t)))) return true;
      return false;
    };
    const seen = side => a.links.reduce((sum, l, i) => {
      const { p, n } = cells[l.cell], N = v3(n), spot = new THREE.Vector3(...p).addScaledVector(N, 0.52);
      const toEye = side.clone().multiplyScalar(this.camera.position.z).sub(spot).sub(this.root.position).normalize();
      const tilt = N.dot(toEye);
      if (tilt < 0.12) return sum;
      return sum + (covered(spot, toEye) ? 0 : tilt * (i === a.links.length - 1 ? 3 : 1));
    }, 0);
    const scores = sides.map((side, i) => seen(side) * (i ? 1 : 1.15));
    mid.copy(sides[scores.indexOf(Math.max(...scores))]);
    const now = mid.clone().applyQuaternion(this.pivot.quaternion);
    const goal = new THREE.Vector3(0, 0, 1);
    const from = this.pivot.quaternion.clone();
    const to = from.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(now, goal));
    this.spin.set(0, 0);
    this.turning = this.animate(0.5, t => this.pivot.quaternion.slerpQuaternions(from, to, ease(t)));
    this.glow(id);
  }
  // Keeps one arrow pulsing blue until it is tapped, or until told to stop with null.
  glow(id) {
    if (this.hinted !== null && this.hinted !== id) this.paint(this.game.arrows[this.hinted]);
    this.hinted = id;
    this.beat = 0;
  }

  rotate(dx, dy) {
    const k = 0.0085 / Math.sqrt(this.zoom);
    if (this.turning) { this.jobs.delete(this.turning); this.turning = null; }
    this.pivot.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), dx * k);
    this.pivot.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), dy * k);
    this.dirty = true;
  }
  // Turns the cube like a dial, clockwise for positive angles, following the fingers.
  roll(angle) {
    if (this.turning) { this.jobs.delete(this.turning); this.turning = null; }
    this.pivot.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -angle);
    this.dirty = true;
  }
  zoomBy(f) { this.zoom = Math.min(Math.max(2.8, (this.radius ?? 4) / 3), Math.max(0.6, this.zoom * f)); this.frame(); }

  // Which arrow is under the finger? Near misses count, empty space does nothing.
  pick(x, y) {
    const r = this.canvas.getBoundingClientRect(), { board } = this.game.level;
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    const ray = new THREE.Raycaster();
    this.scene.updateMatrixWorld();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObject(this.body)[0];
    if (!hit) return null;
    const cell = Math.floor(hit.faceIndex / 2), spot = this.root.worldToLocal(hit.point.clone());
    let id = this.game.taken.get(cell), near = cell;
    if (id === undefined) {
      let best = 0.95;
      for (const s of board.steps[cell]) {
        if (!s || !this.game.taken.has(s.cell)) continue;
        const { p, n } = board.cells[s.cell];
        const d = new THREE.Vector3(...p).addScaledVector(v3(n), 0.5).distanceTo(spot);
        if (d < best) { best = d; id = this.game.taken.get(s.cell); near = s.cell; }
      }
    }
    if (id === undefined) return null;
    const a = this.game.arrows[id], i = a.links.findIndex(l => l.cell === near);
    return { id, tail: i < (a.links.length - 1) / 2 };
  }

  tick(dt) {
    for (const job of [...this.jobs]) { job(dt); this.dirty = true; }
    if (this.hinted !== null) { // always blue, swinging between deep and light
      this.beat += dt;
      this.tint(this.meshes[this.hinted], COLORS.blue);
      this.meshes[this.hinted].material.uniforms.color.value.lerp(LIGHT, 0.5 - 0.5 * Math.cos(this.beat * 7));
    }
    if (!this.held && this.spin.lengthSq() > 1) {
      this.rotate(this.spin.x * dt, this.spin.y * dt);
      this.spin.multiplyScalar(Math.exp(-4.5 * dt));
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  }
}
