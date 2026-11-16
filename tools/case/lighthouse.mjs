// Runs Lighthouse (mobile + desktop) against a built project and records the scores.
// Usage: node tools/case/lighthouse.mjs <slug> [baseUrl]
// Writes apps/<slug>/docs/lighthouse.json (summary) and prints a table.
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';

const [slug, base = 'http://localhost:4173'] = process.argv.slice(2);
const url = `${base}/projects/${slug}/`;
const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => p && existsSync(p));

const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-first-run'] });
const results = {};
try {
  for (const [form, config] of [
    ['mobile', undefined],
    ['desktop', desktopConfig],
  ]) {
    const run = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error' }, config);
    const lhr = run.lhr;
    const score = (k) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
    const metric = (k) => lhr.audits[k]?.displayValue;
    results[form] = {
      performance: score('performance'),
      accessibility: score('accessibility'),
      bestPractices: score('best-practices'),
      seo: score('seo'),
      lcp: metric('largest-contentful-paint'),
      fcp: metric('first-contentful-paint'),
      tbt: metric('total-blocking-time'),
      cls: metric('cumulative-layout-shift'),
      lcpElement: lhr.audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.snippet,
      lcpPhases: lhr.audits['largest-contentful-paint-element']?.details?.items?.[1]?.items?.map((i) => `${i.phase}: ${Math.round(i.timing)}ms`),
      failing: Object.values(lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable' && a.scoreDisplayMode !== 'manual')
        .map((a) => a.id),
    };
  }
} finally {
  await chrome.kill();
}

const summary = { url: url.replace(base, 'https://abdulhadi.review'), measuredAt: new Date().toISOString(), note: 'Measured locally with `vite preview`, Lighthouse 12, simulated throttling.', ...results };
await writeFile(`apps/${slug}/docs/lighthouse.json`, JSON.stringify(summary, null, 2) + '\n');
console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { perf: v.performance, a11y: v.accessibility, bp: v.bestPractices, seo: v.seo, LCP: v.lcp, TBT: v.tbt, CLS: v.cls }])));
for (const [k, v] of Object.entries(results)) console.log(k, '| LCP element:', v.lcpElement, '|', v.lcpPhases?.join(', '), '| below 0.9:', v.failing.join(', '));
