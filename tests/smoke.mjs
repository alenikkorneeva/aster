import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname, resolve, sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const mime = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json'};
async function serveBuild() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/aster/')) throw Error();
      const path = resolve(dist, decodeURIComponent(url.pathname.slice(7)) || 'index.html');
      if (!path.startsWith(resolve(dist) + sep)) throw Error();
      const file = await readFile(path);
      res.writeHead(200, {'Content-Type': mime[extname(path)] || 'application/octet-stream'}).end(file);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return server;
}

const server = process.env.ASTER_URL ? null : await serveBuild();
const base = new URL(process.env.ASTER_URL || `http://127.0.0.1:${server.address().port}/aster/`);
let browser;
try {
  const versionUrl = new URL('version.json', base);
  let commit;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      versionUrl.searchParams.set('check', String(Date.now()));
      const response = await fetch(versionUrl, {signal: AbortSignal.timeout(10000), cache: 'no-store'});
      if (response.ok) commit = (await response.json()).commit;
    } catch { /* Pages may still be propagating a new release. */ }
    if (commit && (!process.env.GITHUB_SHA || commit === process.env.GITHUB_SHA)) break;
    if (!process.env.ASTER_URL) break;
    await delay(4000);
  }
  assert.match(commit || '', /^[0-9a-f]{40}$/);
  if (process.env.GITHUB_SHA) assert.equal(commit, process.env.GITHUB_SHA, 'Опубликована проверяемая ревизия');
  browser = await chromium.launch({channel: 'chrome', headless: true});
  for (const width of [1280, 390]) {
    const context = await browser.newContext({viewport:{width,height:width === 390 ? 844 : 900}, reducedMotion:'reduce'});
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      page.setDefaultTimeout(15000);
      const name = 'test-' + randomUUID().slice(0,8);
      const password = randomUUID();
      const habit = 'Прочитать главу';
      const visibleText = (selector, text) => page.locator(selector).filter({hasText:text}).waitFor();
      const saved = () => visibleText('#save-status', 'Сохранено в этом браузере');
      async function enter(profile, secret) {
        await page.locator('#login-name').fill(profile);
        await page.locator('#login-password').fill(secret);
        await page.locator('#login-submit').click();
      }
      await page.goto(base.href);
      await visibleText('#login-submit', 'Создать профиль');
      await enter(name, password);
      await page.locator('#empty-add').click();
      await page.locator('#habit-name').fill(habit);
      await page.locator('#save-habit').click();
      await page.locator('[data-toggle]').click();
      await saved();
      await visibleText('.habit-value', 'Выполнено');
      await page.reload();
      await visibleText('.habit-value', 'Выполнено');
      await page.locator('.nav-item[data-view="history"]').click();
      await visibleText('#day-detail', habit);
      await visibleText('#day-detail', 'Есть звезда');
      await page.locator('.nav-item[data-view="cosmos"]').click();
      await visibleText('#weekly-detail .week-stat', '1 / 7');
      await page.locator('.nav-item[data-view="today"]').click();
      const future = await page.locator('#selected-date').evaluate(el => {
        const d = new Date(el.value + 'T12:00:00'); d.setDate(d.getDate()+1);
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
      });
      await page.locator('#selected-date').fill(future);
      await page.locator('#selected-date').dispatchEvent('change');
      await page.locator('#future-note').waitFor();
      assert.equal(await page.locator('[data-toggle]').isDisabled(), true);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Нет горизонтальной прокрутки');
      await page.locator('#logout-button').click();
      await visibleText('#login-submit','Войти');
      await enter(name,'incorrect-password');
      await visibleText('#login-error','Проверь');
      await page.locator('#switch-login').click();
      await enter(name+'-b',randomUUID());
      await page.locator('#empty-state').waitFor();
      assert.equal(await page.locator('.habit-card').count(),0);
      assert.equal(await page.getByText(habit,{exact:true}).count(),0);
      await page.locator('#logout-button').click();
      await visibleText('#login-submit','Войти');
      await enter(name,password);
      await visibleText('.habit-value','Выполнено');
      assert.deepEqual(errors,[]);
      console.log(`PASS ${width}px: создание, отметка, обновление, статистика, будущая дата, неверный пароль, изоляция, повторный вход · ${commit}`);
    } finally { await context.close(); }
  }
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
