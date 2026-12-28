// Draws the app icon and launch image from the game itself.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (q, r) => {
  try { const p = q.url === '/' ? '/index.html' : q.url; const b = await readFile(new URL('../www' + p, import.meta.url));
    r.setHeader('content-type', types[p.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.goto(`http://localhost:${server.address().port}/`);
await page.addStyleTag({ content: 'header,#count,footer,#tip{display:none!important}#board{inset:60px!important;width:904px!important;height:904px!important}#stage{background:#2b4be0!important}' });
await page.waitForTimeout(1500);
await page.evaluate(() => window.slipcube.view.setGhost(false));
await page.waitForTimeout(200);
const set = 'ios/App/App/Assets.xcassets/';
await page.screenshot({ path: set + 'AppIcon.appiconset/AppIcon-512@2x.png' });
await browser.close(); server.close();
