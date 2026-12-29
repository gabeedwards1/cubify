import { Game, boardMark } from './engine.js';
import { levelFor, plan } from './levels.js';
import { View } from './view.js';
import { sounds, setSound, wake, buzz } from './sound.js';

const $ = id => document.getElementById(id);
const KEY = 'slipcube-v1';
// Coins start full and never go over the top. If they ever run low, they fill up again.
const MAX_COINS = 9999, LOW_COINS = 100;
const RESCUE = 40, PRIZE = [10, 20, 40];
const HELP = {
  hint: { name: 'Hint', price: 30, does: 'Shows an arrow that can leave now.' },
  erase: { name: 'Eraser', price: 50, does: 'Removes any arrow you tap, even a blocked one.' },
  wand: { name: 'Wand', price: 80, does: 'Clears five arrows that are free to go.' },
};
const HOLD = 250; // how long a finger rests before the preview starts, in thousandths of a second
const GRADES = ['', 'Hard', 'Super hard'];
const TIPS = {
  1: ['Tap an arrow to slide it off', 'It leaves the way its head points. Clear them all.'],
  2: ['Swipe to turn the cube', 'Arrows hide on all six sides. Twist two fingers to tilt it, pinch to zoom.'],
  3: ['Look before you tap', 'If something is in the way, the arrow turns red and stays put.'],
  16: ['Green arrows have two heads', 'They can leave from either end.'],
  22: ['Yellow edges carry arrows over', 'Here an arrow does not fly off. It slides on to the next side.'],
  28: ['Red targets stop an arrow', 'It parks on the target. Tap it again to send it on.'],
  34: ['Blue discs turn an arrow', 'It carries on the way the white mark points.'],
};

const fresh = () => ({ level: 1, best: 1, coins: MAX_COINS, streak: 0, hint: 3, erase: 1, wand: 1, sound: true, haptics: true, ghost: true, endless: true, open: false, preview: true, done: [], runs: {} });
function pay(price) {
  save.coins -= price;
  if (save.coins < LOW_COINS) save.coins = MAX_COINS;
}
function earn(prize) {
  const before = save.coins;
  save.coins = Math.min(MAX_COINS, before + prize);
  return save.coins - before;
}
let save = fresh(), game, view, level = 1, combo = 0, lastTap = 0, over = false, erasing = false, busy = false;

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
// Every half-played level is kept, not only the last one: its moves and how the cube was held.
// The mark says which board the moves belong to, so they are never replayed on a different one.
function store() {
  if (game && !over && (game.log.length || view.hinted !== null)) save.runs[level] = { mark: boardMark(game.level), log: game.log, extra: game.extra, pose: view.pose(), hinted: view.hinted };
  else if (game) delete save.runs[level];
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: progress lasts for this visit */ }
}

// Carries on where the level was left, unless it is to start again.
function start(n, again = false) {
  if (game) store(); // the level being left
  const run = again ? null : save.runs[n];
  level = n;
  save.level = n;
  if (!save.open) save.best = Math.max(save.best, n);
  over = false;
  combo = 0;
  busy = false;
  arm(false);
  game = new Game(levelFor(n));
  game.extra = 0;
  let pose = null;
  if (run?.mark === boardMark(game.level)) {
    game.replay(run.log);
    game.extra = run.extra | 0;
    pose = run.pose;
    if (!save.endless) spare();
    if (!game.left || game.stuck()) return start(n, true);
  }
  view.load(game, pose);
  const lit = game.arrows[pose ? run.hinted : -1];
  if (lit && !lit.gone) view.glow(lit.id);
  const p = game.level.plan, tip = TIPS[n];
  $('title').textContent = `Level ${n}`;
  $('grade').textContent = GRADES[p.grade];
  $('grade').hidden = !p.grade;
  $('stage').dataset.grade = p.grade;
  $('tip').hidden = !tip;
  if (tip) [$('tip-head').textContent, $('tip-body').textContent] = tip;
  close();
  hud();
  store();
}
// Turning the limit on with every star already spent still leaves one to play with.
function spare() { game.extra = Math.max(game.extra, game.mistakes - game.level.plan.stars + 1); }
const allowed = () => (save.endless ? Infinity : game.level.plan.stars + game.extra);

function hud() {
  const total = game.level.plan.stars, lost = Math.max(0, game.mistakes - game.extra);
  const shown = save.endless ? 1 : total;
  $('stars').innerHTML = Array.from({ length: shown }, (_, i) =>
    `<svg viewBox="0 0 24 24" class="${save.endless || i < total - lost ? '' : 'lost'}"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg>`).join('') + (save.endless ? '<span>∞</span>' : '');
  $('stars').setAttribute('aria-label', save.endless ? 'Unlimited stars' : `${total - lost} of ${total} stars left`);
  $('left').textContent = game.left;
  $('count').setAttribute('aria-label', `${game.left} arrows left`);
  for (const k of Object.keys(HELP)) {
    const badge = $(k).querySelector('b');
    badge.textContent = save[k] || '+';
  }
}

const ready = () => !over && !busy && $('sheet').hidden;
function tap(hit) {
  if (!ready() || !hit) return;
  if (erasing) return wipe(hit.id);
  const move = game.tap(hit.id, hit.tail);
  if (!move) return;
  const now = performance.now();
  if (move.end === 'blocked') {
    combo = 0;
    const after = view.play(move);
    sounds.bump(after * 0.85);
    buzz('bad', save.haptics);
    if (move.counted) {
      hud();
      $('stars').classList.remove('shake');
      void $('stars').offsetWidth;
      $('stars').classList.add('shake');
      if (game.mistakes >= allowed()) { over = true; sounds.lose(); setTimeout(showLost, 650); }
    }
  } else {
    combo = now - lastTap < 2500 ? combo + 1 : 0;
    lastTap = now;
    view.play(move);
    move.end === 'stop' ? sounds.park() : sounds.slide(combo);
    settle(move.freed);
  }
  store();
}
function settle(freed) {
  for (const a of freed) view.paint(a);
  // An arrow parked in the way can spoil a hint.
  const lit = game.arrows[view.hinted];
  if (lit && game.options(lit).every(w => w.end === 'blocked')) view.glow(null);
  buzz('good', save.haptics);
  hud();
  if (!game.left) won();
  else if (game.stuck()) { over = true; setTimeout(showStuck, 600); }
}

// ---------- helpers ----------
function arm(on) {
  erasing = on;
  $('erase').classList.toggle('armed', on);
  $('stage').classList.toggle('erasing', on);
}
function wipe(id) {
  const gone = game.erase(id);
  if (!gone) return;
  arm(false);
  save.erase--;
  view.wipe(gone.arrow);
  sounds.park();
  settle(gone.freed);
  store();
}
function use(kind) {
  if (over || busy) return;
  if (kind === 'erase' && erasing) return arm(false);
  arm(false);
  if (!save[kind]) return offer(kind);
  if (kind === 'erase') { arm(true); return toast('Tap the arrow to remove'); }
  if (kind === 'hint') {
    if (view.hinted !== null) return view.point(view.hinted); // still waiting to be tapped, so show it again for free
    const id = game.hint();
    if (id === null) return toast('No way to finish from here. Use the eraser or start again.');
    save.hint--;
    view.point(id);
  } else {
    if (game.safeMove() === null) return toast('No arrow is free to go right now.');
    save.wand--;
    busy = true;
    let n = 0;
    const current = game;
    const next = () => {
      if (game !== current) return;
      const id = n < 5 ? game.safeMove() : null;
      if (id === null) { busy = false; return; }
      // Through red targets if need be: keep sending the same arrow until it is off.
      let move;
      do { move = game.tap(id); view.play(move); } while (move.end === 'stop');
      sounds.slide(n++);
      if (!game.left) busy = false;
      settle(move.freed);
      store();
      if (game.left) setTimeout(next, 170);
    };
    next();
  }
  hud();
  store();
}
function offer(kind) {
  const h = HELP[kind];
  sheet(h.name, `${h.does} You have ${save.coins} coins.`, [
    [`Get one for ${h.price} coins`, () => { pay(h.price); save[kind]++; close(); hud(); store(); }, 'go'],
    ['Not now', close],
  ]);
}

function won() {
  over = true;
  const prize = PRIZE[game.level.plan.grade];
  const earned = earn(prize);
  save.streak++;
  if (!save.done.includes(level)) save.done.push(level);
  const gift = level % 5 ? null : ['hint', 'erase', 'wand'][(level / 5 - 1) % 3];
  if (gift) save[gift]++;
  save.level = level + 1;
  if (!save.open || level === save.best) save.best = Math.max(save.best, level + 1);
  setTimeout(() => { sounds.win(); confetti(); view.leave(() => {
    sheet(game.mistakes ? 'Cleared' : 'Cleared, no mistakes', `${earned ? `${earned} coins earned. ` : ''}${gift ? `You got a free ${HELP[gift].name.toLowerCase()}. ` : ''}${save.streak} in a row.`,
      [['Next level', () => start(level + 1), 'go']]);
    hud();
    setTimeout(() => levelFor(level + 1), 350); // have it ready before it is asked for
  }); }, 450);
}
function fail() { save.streak = 0; start(level, true); }
function showLost() {
  store();
  sheet('Out of stars', 'Start this level again, or buy one more star and carry on from here.', [
    [`One more star, ${RESCUE} coins`, () => { pay(RESCUE); game.extra++; over = false; close(); hud(); store(); }, 'go'],
    ['Start again', fail],
  ]);
}
function showStuck() {
  store();
  sheet('No moves left', 'A parked arrow is blocking the way. Start again and send it on later.', [['Start again', fail, 'go']]);
}

// ---------- panels ----------
function sheet(head, body, buttons, extra) {
  $('sheet-head').textContent = head;
  $('sheet-body').textContent = body;
  $('sheet-body').hidden = !body;
  $('sheet-extra').replaceChildren(...(extra ? [extra] : []));
  $('sheet-buttons').replaceChildren(...buttons.map(([label, act, kind, off]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = kind === 'go' ? 'go' : 'plain';
    b.disabled = !!off;
    b.onclick = act;
    return b;
  }));
  $('sheet').hidden = false;
  $('sheet').firstElementChild.focus({ preventScroll: true });
}
function close() { $('sheet').hidden = true; }

function showLevels() {
  if (over) return;
  const grid = document.createElement('div');
  grid.className = 'levels';
  const all = save.open, count = all ? 300 : Math.ceil((save.best + 5) / 5) * 5;
  for (let n = 1; n <= count; n++) {
    const b = document.createElement('button');
    b.textContent = n;
    b.disabled = !all && n > save.best;
    b.dataset.grade = plan(n).grade;
    if (save.done.includes(n)) {
      b.classList.add('done');
      b.setAttribute('aria-label', `${n}, completed`);
    }
    if (n === level) b.setAttribute('aria-current', 'true');
    b.onclick = () => (n === level ? close() : start(n));
    grid.append(b);
  }
  const wrap = document.createElement('div');
  if (all) {
    const form = document.createElement('form'), box = document.createElement('input'), go = document.createElement('button');
    form.className = 'jump';
    Object.assign(box, { id: 'jump', type: 'text', inputMode: 'numeric', maxLength: 4, placeholder: 'Any level number' });
    box.setAttribute('aria-label', 'Level number');
    go.textContent = 'Go';
    form.append(box, go);
    form.onsubmit = e => {
      e.preventDefault();
      const n = parseInt(box.value, 10);
      if (n >= 1) { box.blur(); start(n); } else box.focus();
    };
    wrap.append(form);
  }
  wrap.append(grid);
  sheet('Levels', 'Red levels are hard. Purple ones are super hard.', [['Close', close]], wrap);
  grid.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
}
function showSettings() {
  if (over) return;
  const list = document.createElement('div');
  list.className = 'switches';
  for (const [key, label] of [['sound', 'Sound'], ['haptics', 'Vibration'], ['ghost', 'See-through cube'], ['endless', 'Unlimited stars'], ['preview', 'Hold to preview'], ['open', 'Open every level']]) {
    const row = document.createElement('label'), box = document.createElement('input');
    row.append(label, box);
    box.type = 'checkbox';
    box.id = `set-${key}`;
    box.setAttribute('role', 'switch');
    box.checked = save[key];
    box.onchange = () => {
      save[key] = box.checked;
      if (key === 'endless') spare();
      settings();
      hud();
      store();
    };
    list.append(row);
  }
  sheet(`Level ${level}`, `${save.coins} coins`, [
    ['Keep playing', close, 'go'],
    ['Restart level', () => (game.log.length ? fail() : start(level, true))],
    ['Choose a level', showLevels],
  ], list);
}
function settings() { setSound(save.sound); view.setGhost(save.ghost); }

function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('on'), 2200);
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#101114', '#ffc21a', '#2b4be0', '#27b45f', '#ffffff'];
  for (let i = 0; i < 36; i++) {
    const s = document.createElement('i');
    s.style.background = colors[i % 5];
    $('stage').append(s);
    const a = Math.random() * 6.28, r = 120 + Math.random() * 200;
    s.animate([
      { transform: 'translate(0,0) scale(.4)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r - 80}px) rotate(${a * 200}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${Math.cos(a) * r * 1.2}px,${Math.sin(a) * r + 220}px) rotate(${a * 400}deg)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove();
  }
}

// ---------- touch ----------
function controls(canvas) {
  const fingers = new Map();
  let moved = 0, multi = false, t0 = 0, prev = 0, pair = null;
  // Hold to preview: resting a finger on an arrow lights it up. Sliding moves on to other arrows, lifting plays it.
  let resting = 0, holding = false, lit = null;
  const light = hit => {
    if (hit?.id !== lit?.id) view.preview(hit ? hit.id : null);
    lit = hit;
  };
  const endHold = () => {
    clearTimeout(resting);
    const hit = lit;
    if (holding) light(null);
    holding = false;
    return hit;
  };
  // Two fingers as one grip: where its middle is, how wide it is and which way it leans.
  const grip = () => {
    const [a, b] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y), lean: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  canvas.addEventListener('pointerdown', e => {
    wake();
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) { moved = 0; multi = false; t0 = prev = e.timeStamp; }
    endHold();
    if (save.preview && fingers.size === 1) resting = setTimeout(() => {
      const f = fingers.get(e.pointerId), hit = f && moved < 9 && ready() ? view.pick(f.x, f.y) : null;
      if (hit) { holding = true; light(hit); }
    }, HOLD);
    if (fingers.size === 2) { multi = true; pair = grip(); $('tip').classList.add('seen'); }
    view.held = true;
    view.spin.set(0, 0);
  });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    if (fingers.size === 2) { // drag turns, twist rolls, pinch zooms, all at once
      const g = grip(), twist = g.lean - pair.lean;
      if (pair.gap > 20 && g.gap > 20) {
        view.zoomBy(g.gap / pair.gap);
        view.roll(Math.atan2(Math.sin(twist), Math.cos(twist)));
      }
      view.rotate(g.x - pair.x, g.y - pair.y);
      pair = g;
      return;
    }
    if (fingers.size > 2) return;
    if (holding) return light(ready() ? view.pick(f.x, f.y) : null);
    const before = moved;
    moved += Math.hypot(dx, dy);
    if (moved < 9 && !multi) return;
    if (before < 9) { clearTimeout(resting); $('tip').classList.add('seen'); }
    view.rotate(dx, dy);
    const dt = Math.max(8, e.timeStamp - prev) / 1000;
    prev = e.timeStamp;
    view.spin.lerp({ x: dx / dt, y: dy / dt }, 0.4);
  });
  const up = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size === 2) pair = grip();
    if (fingers.size) { prev = e.timeStamp; return; }
    view.held = false;
    const held = holding, hit = endHold();
    if (held) return e.type === 'pointerup' ? tap(hit) : undefined;
    if (e.timeStamp - prev > 70) view.spin.set(0, 0);
    if (e.type === 'pointerup' && !multi && moved < 9 && e.timeStamp - t0 < 600) tap(view.pick(e.clientX, e.clientY));
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  addEventListener('keydown', e => {
    const d = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key];
    if (d && $('sheet').hidden) { view.rotate(...d); e.preventDefault(); }
  });
  for (const type of ['gesturestart', 'dblclick']) document.addEventListener(type, e => e.preventDefault());
}

function boot() {
  const old = read();
  save = { ...fresh(), ...old };
  if (old && old.endless === undefined) { // saved before coins were topped up
    save.coins = MAX_COINS;
    save.open = !!old.test;
    delete save.test;
  }
  // Saved before finished levels were listed: every level before the furthest one was cleared to get there.
  if (old && !old.done) save.done = Array.from({ length: save.best - 1 }, (_, i) => i + 1);
  // Saved when only one half-played level was kept. Boards 1 to 199 have not changed since version 5.
  if (old?.run?.v === 5 && old.run.level < 200 && old.run.log.length && !save.runs[old.run.level]) {
    const { level, log, extra } = old.run;
    save.runs[level] = { mark: boardMark(levelFor(level)), log, extra };
  }
  delete save.run;
  try { view = new View($('board')); } catch {
    $('tip').hidden = false;
    $('tip-head').textContent = 'This device can’t draw the cube';
    $('tip-body').textContent = '3D graphics (WebGL) are off or not supported in this browser.';
    return;
  }
  settings();
  controls($('board'));
  for (const k of Object.keys(HELP)) $(k).onclick = () => use(k);
  $('settings').onclick = showSettings;
  start(save.level);
  // Turning the cube is not a move, so also save when the game is put away.
  document.addEventListener('visibilitychange', () => { if (document.hidden) store(); });
  addEventListener('pagehide', store);
  window.slipcube = { view, get game() { return game; } }; // for the play test
}
boot();
