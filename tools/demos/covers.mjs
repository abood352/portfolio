// Generates the 1280x720 WebP covers of the in-portfolio demos into public/projects/.
// Usage: node tools/demos/covers.mjs [id ...] [--base=http://localhost:5173]   (no ids = all of them)
// Needs a running dev server and a local Edge/Chrome (or CHROME_PATH).
// Desktop demos are one page; phone demos are two pages composed inside device frames.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const BANNER = 34; // the preview banner above every demo
const COVER = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const MAX_BYTES = 120 * 1024;
const LOADING = 'جارٍ تحميل النموذج';

// colors mirror each project's `colors` in src/data/projects.ts
const desktop = (page, ...colors) => ({ phone: false, pages: [page], colors });
const phone = (first, second, ...colors) => ({ phone: true, pages: [first, second], colors });
const covers = {
  nuqta: desktop('tables', '#b4470f', '#702c09'),
  mizan: desktop('invoice/inv-1010', '#0f47af', '#092c6d'),
  safqa: desktop('deal/d-108', '#62a878', '#3d684a'),
  jard: desktop('count', '#0b5a6e', '#073844'),
  amlak: desktop('buildings', '#ab440a', '#6a2a06'),
  injaz: desktop('board', '#b5452f', '#702b1d'),
  sanad: desktop('inbox', '#842339', '#521623'),
  rasd: desktop('content', '#b4232a', '#70161a'),
  diyafa: desktop('chart', '#9c3b22', '#612515'),
  mahara: desktop('service/identity', '#7a1f35', '#4c1321'),
  mishwar: phone('home', 'trips', '#f28c1e', '#965713'),
  azm: phone('today', 'workout', '#14586b', '#0c3742'),
  miftah: phone('browse', 'car/nasim', '#12110f', '#0b0b09'),
  rihla: phone('search', 'results', '#a3432a', '#652a1a'),
  baqala: phone('shop', 'product/banana', '#b3261e', '#6f1813'),
  fasli: phone('day', 'homework', '#a8460f', '#682b09'),
  usta: phone('services', 'history/h-2041', '#36434d', '#212a30'),
  nama: phone('portfolio', 'stock/NKHL', '#8c2f1b', '#571d11'),
  bayti: phone('home', 'climate', '#9c4326', '#612a18'),
  ataa: phone('causes', 'cause/salal', '#2f5fd0', '#1d3b81'),
};
// demos added in bulk keep their cover settings in covers.more.json: { id: { phone, pages, colors } }
const more = fileURLToPath(new URL('./covers.more.json', import.meta.url));
if (existsSync(more)) Object.assign(covers, JSON.parse(readFileSync(more, 'utf8')));
const phoneIds = Object.keys(covers).filter((id) => covers[id].phone);

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5173').replace(/\/+$/, '');
const wanted = args.filter((a) => !a.startsWith('--'));
const ids = wanted.length ? wanted : Object.keys(covers);
const unknown = ids.filter((id) => !covers[id]);
if (unknown.length) throw new Error(`Unknown demo id: ${unknown.join(', ')}. Known: ${Object.keys(covers).join(', ')}`);

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = browsers.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found — set CHROME_PATH');

const out = fileURLToPath(new URL('../../public/projects/', import.meta.url));

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Opens one demo page with fresh seed data and returns a screenshot of it without the banner. */
async function shoot(browser, id, entry, isPhone, options) {
  // a new context has empty storage, so every shot starts from the seed data
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    const size = isPhone ? PHONE : COVER;
    await page.setViewport({
      width: size.width,
      height: size.height + BANNER,
      deviceScaleFactor: isPhone ? 2 : 1,
      isMobile: isPhone,
      hasTouch: isPhone,
    });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/#demo/${id}/${entry}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('[data-demo-scroll]', { timeout: 30000 });
    // lazy images are skipped: the gallery behind the demo never loads its own
    await page.waitForFunction(
      (text) => !document.body.innerText.includes(text) && [...document.images].every((i) => i.loading === 'lazy' || i.complete),
      { timeout: 30000 },
      LOADING,
    );
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    await pause(1500);
    if (await page.$('[data-demo-error]')) errors.push('error boundary shown');
    if (errors.length) throw new Error(errors.join(' | '));
    return await page.screenshot({ ...options, clip: { x: 0, y: BANNER, ...size } });
  } finally {
    await context.close();
  }
}

/** HTML of a phone cover: two framed screenshots standing side by side on the flat brand colour. */
function composition([first, second], [from], index) {
  const flip = index % 2 ? -1 : 1;
  const lift = 12 + (index % 4) * 8;
  const shift = ((index % 5) - 2) * 24;
  const device = (src, x, y, angle, z) =>
    `<div class="device" style="left:${x}px;top:${y}px;z-index:${z};transform:rotate(${angle}deg)"><img src="data:image/png;base64,${src}"></div>`;
  // the first page stays on top; `flip` moves it between the two sides
  const center = COVER.width / 2 + shift;
  const front = center + (flip > 0 ? 4 : -300);
  const back = center + (flip > 0 ? -300 : 4);
  return `<!doctype html><meta charset="utf-8"><style>
    * { margin: 0; box-sizing: border-box; }
    body { width: ${COVER.width}px; height: ${COVER.height}px; overflow: hidden; position: relative;
      background: ${from}; }
    .device { position: absolute; width: 296px; height: 634px; padding: 9px; border-radius: 36px;
      background: #0d0d10; box-shadow: 0 2px 6px rgb(0 0 0 / 0.3), inset 0 0 0 1px #3a3a42; }
    img { display: block; width: 278px; height: 616px; border-radius: 28px; object-fit: cover; object-position: top; }
  </style>
  ${device(second, back, 43 - lift, 0, 1)}
  ${device(first, front, 43 + lift, 0, 2)}`;
}

async function render(browser, id, quality) {
  const { phone: isPhone, pages, colors } = covers[id];
  if (!isPhone) return shoot(browser, id, pages[0], false, { type: 'webp', quality });

  const shots = [];
  for (const entry of pages) shots.push(await shoot(browser, id, entry, true, { encoding: 'base64' }));
  const page = await browser.newPage();
  try {
    await page.setViewport(COVER);
    await page.setContent(composition(shots, colors, phoneIds.indexOf(id)), { waitUntil: 'load' });
    return await page.screenshot({ type: 'webp', quality });
  } finally {
    await page.close();
  }
}

await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb'] });
const failed = [];
try {
  for (const id of ids) {
    try {
      let image;
      // lower the quality only when a cover is over the size budget
      for (const quality of [82, 74, 66]) {
        image = await render(browser, id, quality);
        if (image.length <= MAX_BYTES) break;
      }
      await writeFile(path.join(out, `${id}.webp`), image);
      console.log(`✓ ${id}.webp ${(image.length / 1024).toFixed(1)} KB`);
    } catch (e) {
      failed.push(id);
      console.error(`✗ ${id}: ${e.message}`);
    }
  }
} finally {
  await browser.close();
}
if (failed.length) {
  console.error(`Failed: ${failed.join(', ')}`);
  process.exitCode = 1;
}
