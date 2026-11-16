// Captures case-study screenshots of a built project with the locally installed Edge/Chrome.
// Usage: node tools/case/capture.mjs <slug> [baseUrl]
//   baseUrl defaults to http://localhost:4173 (npm run preview after npm run build)
// Shots are defined per project in tools/case/shots.mjs and written as WebP to public/cases/<slug>/.
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { shots } from './shots.mjs';

const [slug, base = 'http://localhost:4173'] = process.argv.slice(2);
if (!shots[slug]) throw new Error(`No shots defined for "${slug}" in tools/case/shots.mjs`);

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = browsers.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found — set CHROME_PATH');

const out = path.resolve('public/cases', slug);
await mkdir(out, { recursive: true });

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb'] });
try {
  for (const shot of shots[slug].map((x) => ({ defaults: shots.defaults?.[slug], ...x }))) {
    const page = await browser.newPage();
    const mobile = shot.device === 'mobile';
    await page.setViewport(mobile ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: shot.width ?? 1440, height: shot.height ?? 900, deviceScaleFactor: 1 });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const url = `${base}/projects/${slug}/`;
    await page.goto(url, { waitUntil: 'networkidle0' });
    // keep: continue from the previous shot's state (signed-in users, placed orders…)
    await page.evaluate((prefs, session, keep) => {
      if (!keep) {
        localStorage.clear();
        sessionStorage.clear();
      }
      for (const [k, v] of Object.entries(prefs)) localStorage.setItem(k, v);
      for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
    }, shot.keep ? (shot.storage ?? {}) : { ...(shot.defaults ?? {}), ...(shot.storage ?? {}) }, shot.session ?? {}, !!shot.keep);
    // leave the app first so its in-memory state can't write over the seeded storage
    await page.goto('about:blank');
    await page.goto(url + (shot.hash ?? '#/'), { waitUntil: 'networkidle0' });
    if (shot.run) await shot.run(page);
    await new Promise((r) => setTimeout(r, shot.wait ?? 1200));
    // a step that only prepares state for the next shots
    if (shot.capture === false) {
      await page.close();
      continue;
    }
    const file = path.join(out, `${shot.name}.webp`);
    await page.screenshot({ path: file, type: 'webp', quality: 82, fullPage: !!shot.fullPage });
    console.log('✓', path.relative(process.cwd(), file));
    await page.close();
  }
} finally {
  await browser.close();
}
