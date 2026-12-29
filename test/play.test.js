// Plays the real game in a phone-sized browser window with real touches.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const shots = process.argv[2];
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (q, r) => {
  try {
    const p = q.url === '/' ? '/index.html' : q.url;
    const body = await readFile(new URL('../www' + p, import.meta.url));
    r.setHeader('content-type', types[p.split('.').pop()] ?? 'text/plain'); r.end(body);
  } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (save, extra = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5, ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !m.text().includes('favicon') && !m.text().includes('404') && errors.push(m.text()));
  if (save) await page.addInitScript(s => { if (!localStorage.getItem('slipcube-v1')) localStorage.setItem('slipcube-v1', s); }, JSON.stringify(save));
  await page.goto(url);
  await page.waitForTimeout(1300);
  return page;
};
const left = p => p.locator('#left').textContent().then(parseFloat);
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('slipcube-v1')));
// Turns the cube to a safe arrow and gives a screen point that really hits it.
const aim = p => p.evaluate(() => {
  const { game, view } = window.slipcube, id = game.hint();
  view.point(id);
  for (const j of [...view.jobs]) j.finish();
  view.scene.updateMatrixWorld();
  const r = view.canvas.getBoundingClientRect(), { cells } = game.level.board;
  for (const l of game.arrows[id].links) {
    const { p, n } = cells[l.cell], q = [...p];
    q[n >> 1] += n & 1 ? -0.5 : 0.5;
    const v = view.root.position.clone().set(...q);
    view.root.localToWorld(v).project(view.camera);
    const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
    if (view.pick(x, y)?.id === id) return [x, y];
  }
  return null;
});
const clearSome = async (p, count) => {
  for (let i = 0; i < count && (await left(p)) > 0; i++) {
    const at = await aim(p);
    assert(at, 'arrow cannot be reached by touch');
    await p.touchscreen.tap(...at);
  }
};
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
try {
  // Level 1: tap across the cube until it is clear, turning it with swipes.
  const p = await open();
  await snap(p, '1-first');
  let done = false;
  for (let turn = 0; turn < 12 && !done; turn++) {
    for (let y = 300; y <= 580 && !done; y += 40) for (let x = 80; x <= 320; x += 40) {
      if (await p.locator('#sheet').isVisible()) {
        const go = p.locator('#sheet-buttons button', { hasText: /Next|Start again/ });
        if ((await go.textContent()).includes('Next')) { done = true; break; }
        await go.click();
      }
      await p.touchscreen.tap(x, y);
    }
    if (done) break;
    await p.mouse.move(100, 430); await p.mouse.down(); await p.mouse.move(270, 440, { steps: 6 });
    await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(150);
  }
  await p.waitForTimeout(1800);
  assert.match(await p.locator('#sheet-head').textContent(), /Cleared/);
  await snap(p, '2-won');
  await p.locator('#sheet-buttons button').click();
  assert.equal(await p.locator('#title').textContent(), 'Level 2');
  // The cleared level gets a mark in the level list, the one being played does not, and a reload keeps it.
  await p.reload(); await p.waitForTimeout(1300);
  await p.locator('#settings').click();
  await p.locator('#sheet-buttons button', { hasText: 'Choose' }).click();
  assert.deepEqual(await p.locator('.levels .done').allTextContents(), ['1']);

  // Mistakes never end the level, coins from an old save are topped up, and every level can be opened.
  // With the limit switched on, stars count again.
  const g = await open({ level: 5, best: 5, coins: 0, test: true });
  assert.deepEqual(await saved(g).then(s => [s.coins, s.open, s.endless]), [9999, true, true]);
  const blunder = n => g.evaluate(n => {
    const { game, view } = window.slipcube;
    // Turn a blocked arrow to the front and say where to tap it.
    const a = game.arrows.filter(a => !a.gone && !a.red && game.options(a).every(w => w.end === 'blocked'))[n];
    view.point(a.id);
    for (const j of [...view.jobs]) j.finish();
    view.scene.updateMatrixWorld();
    const r = view.canvas.getBoundingClientRect(), { cells } = game.level.board;
    for (const l of a.links) {
      const { p, n } = cells[l.cell], q = [...p];
      q[n >> 1] += n & 1 ? -0.5 : 0.5;
      const v = view.root.localToWorld(view.root.position.clone().set(...q)).project(view.camera);
      const at = [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
      if (view.pick(...at)?.id === a.id) return at;
    }
  }, n);
  const mistakes = () => g.evaluate(() => window.slipcube.game.mistakes);
  for (let k = 0; k < 8; k++) await g.touchscreen.tap(...await blunder(0));
  await g.waitForTimeout(900);
  assert.equal(await mistakes(), 8);
  assert(!(await g.locator('#sheet').isVisible()), 'mistakes should not end the level');
  await snap(g, '9-test');
  await g.locator('#settings').click(); await g.waitForTimeout(400);
  await g.locator('#sheet-buttons button', { hasText: 'Choose' }).click(); await g.waitForTimeout(400); await snap(g, '9-levels');
  await g.locator('#jump').fill('137'); await g.locator('.jump button').click(); await g.waitForTimeout(1200);
  assert.equal(await g.locator('#title').textContent(), 'Level 137');
  assert.equal((await saved(g)).best, 5);
  await g.locator('#settings').click(); await g.waitForTimeout(400); await snap(g, '9-settings');
  await g.locator('#set-endless').click();
  await g.locator('#sheet-buttons button', { hasText: 'Keep' }).click();
  for (let k = 0; k < 3; k++) await g.touchscreen.tap(...await blunder(0));
  await g.waitForTimeout(1000);
  assert.equal(await g.locator('#sheet-head').textContent(), 'Out of stars');

  // Hold to preview: a resting finger lights an arrow without playing it, sliding off cancels, lifting plays.
  const h = await open({ level: 12, best: 26 });
  const hold = await h.context().newCDPSession(h);
  const finger = (type, at) => hold.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1], id: 0 }] : [] });
  const faint = () => h.evaluate(() => { const { game, view } = window.slipcube; return game.arrows.filter(a => !a.gone && view.meshes[a.id].material.uniforms.alpha.value < 1).length; });
  const all = await left(h), target = await aim(h);
  await finger('touchStart', target); await h.waitForTimeout(400);
  assert.equal(await faint(), all - 1);
  await snap(h, '10-preview');
  await finger('touchMove', [5, 120]); await finger('touchEnd'); await h.waitForTimeout(100);
  assert.deepEqual([await faint(), await left(h)], [0, all]);
  await finger('touchStart', target); await h.waitForTimeout(700); await finger('touchEnd'); await h.waitForTimeout(100);
  assert.deepEqual([await faint(), await left(h)], [0, all - 1]);
  // Switched off, a resting finger does nothing.
  await h.locator('#settings').click(); await h.waitForTimeout(300); await snap(h, '10-settings');
  await h.locator('#set-preview').click();
  await h.locator('#sheet-buttons button', { hasText: 'Keep' }).click();
  const next = await aim(h);
  await finger('touchStart', next); await h.waitForTimeout(400);
  assert.equal(await faint(), 0);
  await finger('touchEnd');
  assert.equal((await saved(h)).preview, false);

  // Two fingers: twisting rolls the cube with the fingers, dragging turns it, and neither taps an arrow.
  const f = await open({ level: 12, best: 26 });
  const touch = await f.context().newCDPSession(f);
  const send = (type, ...pts) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const pose = () => f.evaluate(() => { const { view } = window.slipcube, q = view.pivot.quaternion; return { x: q.x, y: q.y, z: q.z, w: q.w, zoom: view.zoom }; });
  // Screen direction of the cube's own up edge, in degrees clockwise.
  const lean = () => f.evaluate(() => { const { view } = window.slipcube, u = view.camera.position.clone().set(0, 1, 0).applyQuaternion(view.pivot.quaternion); return Math.atan2(u.x, u.y) * 180 / Math.PI; });
  const count = await left(f), upright = await lean(), at = a => [[196 - 80 * Math.cos(a), 430 - 80 * Math.sin(a)], [196 + 80 * Math.cos(a), 430 + 80 * Math.sin(a)]];
  await send('touchStart', at(0)[0]); await send('touchStart', ...at(0));
  for (let k = 1; k <= 10; k++) await send('touchMove', ...at(k * Math.PI / 60)); // 30 degrees clockwise
  await send('touchEnd');
  await f.waitForTimeout(200);
  const rolled = await lean() - upright;
  assert(Math.abs(rolled - 30) < 3, `twisted 30 degrees, cube rolled ${rolled}`);
  assert(Math.abs((await pose()).zoom - 1) < 0.02, 'twisting should not zoom');
  await snap(f, '8-twist');
  const p0 = await pose();
  await send('touchStart', [120, 430]); await send('touchStart', [120, 430], [270, 430]);
  for (let k = 1; k <= 10; k++) await send('touchMove', [120, 430 + k * 6], [270, 430 + k * 6]);
  await send('touchEnd');
  await f.waitForTimeout(200);
  const p1 = await pose();
  assert(Math.abs(p0.x * p1.x + p0.y * p1.y + p0.z * p1.z + p0.w * p1.w) < 0.99, 'two-finger drag should turn the cube');
  assert.equal(await left(f), count);

  // Coins never go over the top, and fill up again instead of running out.
  const c = await open({ level: 1, best: 1, coins: 9995, endless: true, hint: 0 });
  await clearSome(c, 10); await c.waitForTimeout(2200);
  assert.equal((await saved(c)).coins, 9999);
  const low = await open({ level: 1, best: 1, coins: 110, endless: true, hint: 0 });
  await low.locator('#hint').click();
  await low.locator('#sheet-buttons button', { hasText: 'Get one' }).click();
  assert.deepEqual(await saved(low).then(s => [s.coins, s.hint]), [9999, 1]);

  // Mid-level progress survives a reload.
  const q = await open({ level: 12, best: 26, coins: 9999 });
  await snap(q, '3-level12');
  const n = await left(q);
  await clearSome(q, 3);
  const now = await left(q);
  assert(now < n, 'no arrow left the cube');
  await q.waitForTimeout(700);
  await q.reload(); await q.waitForTimeout(900);
  assert.equal(await left(q), now);
  // So does every other half-played level, with the cube turned and zoomed the way it was left.
  const goTo = async n => {
    await q.locator('#settings').click();
    await q.locator('#sheet-buttons button', { hasText: 'Choose' }).click();
    await q.locator('.levels button').nth(n - 1).click();
    await q.waitForTimeout(1000);
    assert.equal(await q.locator('#title').textContent(), `Level ${n}`);
  };
  const state = () => q.evaluate(() => {
    const { game, view } = window.slipcube;
    return { arrows: game.arrows.map(a => [a.gone, a.red, a.links.map(l => l.cell)]), mistakes: game.mistakes, pose: view.pose() };
  });
  const same = (a, b) => {
    assert.deepEqual([b.arrows, b.mistakes, b.pose.zoom], [a.arrows, a.mistakes, a.pose.zoom]);
    // toFixed rounding may shift the last digit after a second save
    a.pose.turn.forEach((v, i) => assert(Math.abs(v - b.pose.turn[i]) < 0.001, 'cube came back turned differently'));
  };
  await q.mouse.move(100, 430); await q.mouse.down(); await q.mouse.move(230, 470, { steps: 6 });
  await q.waitForTimeout(120); await q.mouse.up();
  await q.mouse.move(200, 430); await q.mouse.wheel(0, -200); await q.waitForTimeout(200);
  const twelve = await state();
  assert(twelve.pose.zoom > 1);
  await goTo(9);
  await clearSome(q, 2); await q.waitForTimeout(700);
  const nine = await state();
  await goTo(12);
  same(twelve, await state());
  await q.reload(); await q.waitForTimeout(1300);
  same(twelve, await state());
  await goTo(9);
  same(nine, await state());
  // Restarting a level forgets its moves and leaves the other one alone.
  await q.locator('#settings').click();
  await q.locator('#sheet-buttons button', { hasText: 'Restart' }).click();
  await q.waitForTimeout(1000);
  assert(!(await state()).arrows.some(a => a[0]));
  await goTo(12);
  same(twelve, await state());
  assert.deepEqual(Object.keys((await saved(q)).runs), ['12']);
  // A save from before, with one half-played level, carries on. Moves from another board do not.
  const log = (await saved(q)).runs[12].log;
  const o = await open({ level: 12, best: 26, endless: true, run: { v: 5, level: 12, log, extra: 0 } });
  assert.equal(await left(o), now);
  const other = await open({ level: 12, best: 26, endless: true, runs: { 12: { mark: 1, log, extra: 0 } } });
  assert.equal(await left(other), n);
  await q.locator('#hint').click();
  assert.equal((await saved(q)).hint, 2);
  await q.waitForTimeout(700);
  await snap(q, '4-hint');
  // The hinted arrow stays blue until it is tapped: through other moves, a reload and a long wait.
  const lit = () => q.evaluate(() => {
    const { view } = window.slipcube, id = view.hinted;
    if (id === null) return null;
    const { r, b } = view.meshes[id].material.uniforms.color.value;
    return { id, blue: b > 0.7 && b > r * 1.5 };
  });
  const shown = await lit();
  assert(shown.blue);
  await q.locator('#hint').click();
  assert.equal((await saved(q)).hint, 2, 'showing the same hint again is free');
  await q.waitForTimeout(5000);
  assert.deepEqual(await lit(), shown);
  // Tap a blocked arrow: the hint carries on.
  const wrong = await q.evaluate(() => { const { game } = window.slipcube; return game.arrows.find(a => !a.gone && !a.red && game.options(a).every(w => w.end === 'blocked')).id; });
  const touchArrow = async id => q.touchscreen.tap(...await q.evaluate(id => {
    const { game, view } = window.slipcube, keep = view.hinted;
    view.point(id);
    view.glow(keep);
    for (const j of [...view.jobs]) j.finish();
    view.scene.updateMatrixWorld();
    const r = view.canvas.getBoundingClientRect(), { cells } = game.level.board;
    for (const l of game.arrows[id].links) {
      const { p, n } = cells[l.cell], s = [...p];
      s[n >> 1] += n & 1 ? -0.5 : 0.5;
      const v = view.root.localToWorld(view.root.position.clone().set(...s)).project(view.camera);
      const at = [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
      if (view.pick(...at)?.id === id) return at;
    }
  }, id));
  await touchArrow(wrong);
  await q.waitForTimeout(700);
  assert.deepEqual(await lit(), shown);
  await q.reload(); await q.waitForTimeout(900);
  assert.deepEqual(await lit(), shown, 'the hint should survive closing the game');
  const had = await left(q);
  await touchArrow(shown.id);
  assert.equal(await lit(), null);
  assert.equal(await left(q), had - 1);
  await q.locator('#settings').click(); await q.waitForTimeout(400); await snap(q, '6-settings');
  await q.locator('#sheet-buttons button', { hasText: 'Choose' }).click(); await q.waitForTimeout(400); await snap(q, '5-levels');
  assert.equal(await q.locator('.levels .done').count(), 25); // an older save: all levels before the furthest one
  await q.locator('#sheet-buttons button').click();
  // Eraser: arm it, tap an arrow, one fewer is left. Then it is used up and offers a new one.
  const before = await left(q);
  await q.locator('#erase').click();
  await clearSome(q, 1);
  assert.equal(await left(q), before - 1);
  assert.equal((await saved(q)).erase, 0);
  await q.locator('#erase').click();
  assert.match(await q.locator('#sheet-head').textContent(), /Eraser/);
  await q.locator('#sheet-buttons button', { hasText: 'Get one' }).click();
  assert.equal((await saved(q)).coins, 9949);
  // Wand: five arrows go by themselves.
  await q.locator('#wand').click(); await q.waitForTimeout(250); await snap(q, '7-wand'); await q.waitForTimeout(1200);
  assert.equal(await left(q), before - 6);

  for (const [i, extra] of [[14], [34], [204], [210], [25], [90], [22], [13, { viewport: { width: 320, height: 568 } }]]) {
    const r = await open({ level: i, best: 95, coins: 100 }, extra);
    await snap(r, `level${i}`);
    if (i > 200) await clearSome(r, 12); // big solids: every free arrow can be turned to and tapped
    if (i === 90) {
      // Big boards: a move must stay quick to compute.
      await clearSome(r, 8);
      const ms = await r.evaluate(() => { const { game } = window.slipcube, t = performance.now(); for (let k = 0; k < 10; k++) { game.stuck(); game.hint(); } return (performance.now() - t) / 10; });
      assert(ms < 20, `slow move: ${ms} ms`);
      await r.waitForTimeout(300);
      await snap(r, 'level90-mid');
    }
    if (i === 34 || i === 22) {
      // Clear the whole level by touch, markers, dots and all.
      await clearSome(r, 6);
      await r.waitForTimeout(80);
      await snap(r, `level${i}-mid`);
      await clearSome(r, 200);
      await r.waitForTimeout(2200);
      assert.equal(await r.locator('#sheet-head').textContent(), 'Cleared, no mistakes');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Played through at iPhone size with no page errors.');
} finally { await browser.close(); server.close(); }
