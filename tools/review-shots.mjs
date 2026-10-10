// Visual review: drives the 3D tour in a headless browser and saves screenshots.
//   node <browser-automation>/browser.mjs http://localhost:5173/ --script tools/review-shots.mjs
// The app's dev hooks live in the page's main world, so they are reached through
// injected script tags; results come back via a data attribute on <html>.
const OUT = process.env.SHOT_DIR || 'C:/Users/Orbit/Downloads/بروتفوليو/artifacts/review';
const SHOTS = (process.env.SHOTS || 'entrance:0,hall:0.14,about:0.25,projects:0.5,studio_wide:0.585,studio:0.75,studio_side:0.9,contact:1')
  .split(',')
  .map((s) => s.split(':'))
  .map(([name, p]) => [name, Number(p)]);
const THEMES = (process.env.THEMES || 'light,dark').split(',');

export default async function run(page) {
  await page.setViewportSize({ width: Number(process.env.SHOT_W || 1280), height: Number(process.env.SHOT_H || 720) });
  const result = { shots: [] };
  const main = (code) => page.addScriptTag({ content: `(() => { ${code} })();` });
  const read = async (code) => {
    await main(`document.documentElement.dataset.probe = JSON.stringify((() => { ${code} })());`);
    return JSON.parse(await page.evaluate(() => document.documentElement.dataset.probe));
  };

  for (const theme of THEMES) {
    await page.evaluate((t) => {
      localStorage.setItem('pf-theme', t);
      localStorage.setItem('pf-mode', '3d');
    }, theme);
    await page.reload();
    for (let i = 0; i < 120; i++) {
      if (await read('return !!(window.__motion && window.__gl);')) break;
      await page.waitForTimeout(1000);
    }
    await main('window.__motion.snap = true; window.__motion.skipIntro = true;');
    await page.waitForTimeout(3500);
    // hide the HTML overlay without entering free-roam (which detaches the scroll camera)
    await page.addStyleTag({ content: '[class*="_overlay_"]{display:none !important}' });
    for (const [name, progress] of SHOTS) {
      await page.evaluate((p) => window.scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), progress);
      await page.waitForTimeout(2400);
      await page.screenshot({ path: `${OUT}/${theme}_${name}.png` });
      result.shots.push(`${theme}_${name}`);
    }
    result[theme] = await read(`
      const g = window.__gl;
      return {
        landscapeIssues: window.__cameraReport.issues.length,
        portraitIssues: window.__cameraReportPortrait.issues.length,
        calls: g.info.render.calls, tris: g.info.render.triangles, programs: g.info.programs.length,
        textures: g.info.memory.textures, geometries: g.info.memory.geometries, shadows: g.shadowMap.enabled,
      };`);
  }
  return result;
}
