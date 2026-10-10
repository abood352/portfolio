// Captures the project covers into public/projects (dev server must be running):
//   <playwright runner> http://localhost:5173/tools/mockups/index.html --script tools/mockups/capture.mjs
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../../public/projects/', import.meta.url));

export default async function run(page) {
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const id of ['jamiaty', 'kawader', 'sarraf', 'manhal', 'masar', 'nabd']) {
    await page.goto(`http://localhost:5173/tools/mockups/index.html?p=${id}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}${id}.jpg`, type: 'jpeg', quality: 86 });
  }
  return 'ok';
}
