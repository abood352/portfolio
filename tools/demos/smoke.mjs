// Smoke-checks interactive demos on a running dev server with the locally installed Edge/Chrome.
// Usage: node tools/demos/smoke.mjs <id> <page,page:param,...> [base=http://localhost:5173]
//        node tools/demos/smoke.mjs --all <file.json> [base]   file: { "<id>": ["page", "page:param"] }
// Pages open as <base>/#demo/<id>/<page>/<param>; "page:param" and "page/param" are both accepted.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const DEFAULT_BASE = 'http://localhost:5173';
const LOADING = 'جارٍ تحميل النموذج';
const USAGE = 'Usage: node tools/demos/smoke.mjs <id> <page,page,...> [base] | --all <file.json> [base]';
const viewports = [
  { name: '390x844', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: '1440x900', width: 1440, height: 900 },
];

const [first, second, base = DEFAULT_BASE] = process.argv.slice(2);
if (!first || !second) {
  console.error(USAGE);
  process.exit(1);
}
const plan = first === '--all' ? JSON.parse(await readFile(second, 'utf8')) : { [first]: second.split(',').filter(Boolean) };

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = browsers.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found — set CHROME_PATH');

const root = base.replace(/\/+$/, '');
const hashFor = (id, entry) => {
  const [name, ...param] = entry.split(/[:/]/);
  return `#demo/${id}/${name}${param.length ? `/${encodeURIComponent(param.join('/'))}` : ''}`;
};

async function check(browser, url, viewport) {
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url?.includes('favicon')) problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  try {
    const { name: _name, ...size } = viewport;
    await page.setViewport(size);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('[data-demo-scroll]', { timeout: 8000 });
    await page
      .waitForFunction((text) => !document.body.innerText.includes(text), { timeout: 8000 }, LOADING)
      .catch(() => problems.push('still loading after 8s'));
    await new Promise((r) => setTimeout(r, 800));
    problems.push(
      ...(await page.evaluate(() => {
        const found = [];
        if (document.querySelector('[data-demo-error]')) found.push('error boundary shown ([data-demo-error])');
        const targets = [document.documentElement, ...document.querySelectorAll('[data-demo-scroll]')];
        for (const el of targets) {
          if (el.scrollWidth > el.clientWidth + 1) {
            const where = el === document.documentElement ? 'document' : '[data-demo-scroll]';
            found.push(`horizontal overflow in ${where}: ${el.scrollWidth} > ${el.clientWidth}`);
          }
        }
        return found;
      })),
    );
  } catch (e) {
    problems.push(e.message);
  } finally {
    await page.close();
  }
  return problems;
}

const browser = await puppeteer.launch({ executablePath, headless: true });
let failed = 0;
let total = 0;
try {
  for (const [id, entries] of Object.entries(plan)) {
    for (const entry of entries) {
      for (const viewport of viewports) {
        const problems = await check(browser, `${root}/${hashFor(id, entry)}`, viewport);
        total++;
        if (problems.length) failed++;
        console.log(`${problems.length ? 'FAIL' : 'PASS'} ${id}/${entry} ${viewport.name}${problems.length ? ` — ${[...new Set(problems)].join(' | ')}` : ''}`);
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`${total - failed}/${total} passed`);
if (failed || !total) process.exitCode = 1;
