// Lists the layout shifts of a built project's first screen, with the elements that moved.
// Usage: node tools/case/cls.mjs <slug> [mobile|desktop] [baseUrl]
//   baseUrl defaults to http://localhost:4173 (npm run preview after npm run build)
// Lighthouse reports the CLS number; this shows which elements caused it and when.
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [slug, form = 'desktop', base = 'http://localhost:4173'] = process.argv.slice(2);
if (!slug) throw new Error('Usage: node tools/case/cls.mjs <slug> [mobile|desktop] [baseUrl]');

const executablePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found: set CHROME_PATH');

const browser = await puppeteer.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport(form === 'mobile' ? { width: 412, height: 823, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1350, height: 940 });
  // slow the network a little so late content shows up as a shift, as it does under Lighthouse throttling
  const client = await page.createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  if (form === 'mobile') await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.evaluateOnNewDocument(() => {
    window.__shifts = [];
    const describe = (node) => {
      const el = node && (node.nodeType === 1 ? node : node.parentElement);
      if (!el) return 'removed node';
      const cls = String(el.className?.baseVal ?? el.className ?? '').split(' ')[0];
      return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''} "${(el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__shifts.push({
          value: e.value,
          at: Math.round(e.startTime),
          sources: e.sources.map((s) => `${describe(s.node)}  y ${Math.round(s.previousRect.y)}->${Math.round(s.currentRect.y)}  h ${Math.round(s.previousRect.height)}->${Math.round(s.currentRect.height)}`),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

  await page.goto(`${base}/projects/${slug}/`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 2500));
  const shifts = await page.evaluate(() => window.__shifts);
  const total = shifts.reduce((a, s) => a + s.value, 0);
  console.log(`${slug} ${form}: CLS ${total.toFixed(3)} over ${shifts.length} shift(s)`);
  for (const s of shifts.sort((a, b) => b.value - a.value).slice(0, 6)) {
    console.log(`  ${s.value.toFixed(3)} at ${s.at}ms`);
    for (const src of s.sources.slice(0, 5)) console.log(`      ${src}`);
  }
} finally {
  await browser.close();
}
