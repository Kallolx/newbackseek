import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const requireModule = createRequire(import.meta.url);
const { chromium } = requireModule(process.env.BPN_PLAYWRIGHT_MODULE || path.resolve('artifacts/browser-tests/node_modules/playwright'));
const posts = Array.from({ length: 41 }, (_, index) => ({ id: String(1001 + index), title: `Fixture listing ${index + 1}`, description: 'A unique test listing for crawlable pagination.', age: 25, location: 'Auburn', created_at: '2026-12-01T12:00:00Z' }));
const api = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('content-type', 'application/json');
  if (url.pathname === '/api/seo/config') return res.end(JSON.stringify({ settings: {}, overrides: {} }));
  if (url.pathname === '/api/seo/stats') return res.end(JSON.stringify({ level: 'city', total: 41 }));
  if (url.pathname === '/api/ads') {
    const page = Number(url.searchParams.get('page') || 1);
    const list = url.searchParams.get('search') ? [posts[40]] : posts;
    return res.end(JSON.stringify({ posts: list.slice((page - 1) * 40, page * 40), hasMore: page * 40 < list.length }));
  }
  res.statusCode = 404; res.end('{}');
});
await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:3137';
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3137', '-H', '127.0.0.1'], { cwd: path.resolve('.'), env: { ...process.env, API_INTERNAL_URL: `http://127.0.0.1:${api.address().port}`, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let logs = '';
for (const stream of [app.stdout, app.stderr]) stream.on('data', data => { logs = (logs + data).slice(-6000); });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { if ((await fetch(base + '/api/not-a-route')).status) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  assert.ok(ready, logs);
  const category = '/browse/us/alabama/auburn/automotive-services';
  const first = await (await fetch(base + category)).text();
  assert.match(first, /href="[^"<>]*\?page=2"[^>]*aria-label="Next page"/);
  const second = await (await fetch(base + category + '?page=2')).text();
  assert.match(second, /Fixture listing 41/);
  assert.ok(!second.includes('Fixture listing 1<'));
  assert.match(second, /rel="canonical" href="https:\/\/backpagenew.com\/browse\/us\/alabama\/auburn\/automotive-services\?page=2"/);
  assert.equal((await fetch(base + category + '?page=999')).status, 404);
  const searched = await (await fetch(base + category + '?q=Fixture')).text();
  assert.match(searched, /name="robots" content="noindex, follow"/);
  console.log('Server HTML: real next-page links, distinct page-two ads, self canonical, search noindex, empty deep page 404.');
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + category);
  await page.getByRole('link', { name: 'Next page', exact: true }).click();
  await page.waitForURL('**?page=2');
  await page.getByRole('link', { name: 'View Fixture listing 41', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Previous page', exact: true }).getAttribute('href'), category);
  await page.goto(base + '/browse/us/alabama/auburn/women-seeking-men');
  await page.locator('.dating-warning[open]').waitFor();
  assert.equal(await page.locator('.adult-gated').evaluate(element => getComputedStyle(element).display), 'none');
  assert.ok(await page.locator('.adult-gated a[href$="/1001"]').count(), 'Ad links must remain in DOM after hydration while age-gated content stays hidden');
  assert.ok(await page.locator('.adult-gated a[href$="?page=2"]').count(), 'Pagination must remain discoverable after hydration');
  console.log('Browser: page navigation works on mobile; age dialog stays active and listings remain hidden with their links preserved.');
} catch (error) {
  console.error(logs); throw error;
} finally {
  await browser?.close(); app.kill(); api.closeAllConnections(); await new Promise(resolve => api.close(resolve));
}
